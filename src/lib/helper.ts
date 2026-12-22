import { browser } from 'wxt/browser';

/**
 * The Helios helper: a small program that lets Helios in Firefox keep its files in a folder, which Firefox
 * does not let extensions do. Firefox starts it when Helios connects, and stops it when the tab closes.
 */
export const HELPER_VERSION = '1.0.0';
const NAME = 'helios_helper';
const PERMISSION = { permissions: ['nativeMessaging'] } as Parameters<typeof browser.permissions.request>[0];

export const usesHelper = () => import.meta.env.BROWSER === 'firefox';

export interface Hello {
  version: string;
  home: string;
  /** The person's Documents folder, as a whole path. */
  documents: string;
  separator: string;
}

/** Named as browsers name file errors, so the folder code handles both the same way. */
export class HelperError extends Error {
  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

interface Port {
  postMessage(message: unknown): void;
  disconnect(): void;
  onMessage: { addListener(listener: (message: never) => void): void };
  onDisconnect: { addListener(listener: (port: { error?: { message?: string } }) => void): void };
}
type Connect = () => Port;
let connect: Connect = () => browser.runtime.connectNative(NAME) as unknown as Port;
/** For tests, which talk to the real helper without a browser. */
export const setConnect = (c: Connect) => {
  connect = c;
  port = undefined;
};

let port: Port | undefined;
let nextId = 1;
const waiting = new Map<number, { resolve: (value: never) => void; reject: (error: Error) => void }>();

function open(): Port {
  if (port) return port;
  const p = connect();
  p.onMessage.addListener((message: { id: number; ok?: unknown; error?: { name: string; message: string } }) => {
    const w = waiting.get(message.id);
    if (!w) return;
    waiting.delete(message.id);
    if (message.error) w.reject(new HelperError(message.error.name, message.error.message));
    else w.resolve(message.ok as never);
  });
  p.onDisconnect.addListener((gone) => {
    if (port === p) port = undefined;
    // "No such native application helios_helper" when it is not installed.
    const why = gone.error?.message ?? browser.runtime.lastError?.message ?? 'The helper stopped';
    for (const w of waiting.values()) w.reject(new HelperError('HelperGone', why));
    waiting.clear();
  });
  port = p;
  return p;
}

/** Sends one request to the helper. A helper that is missing or stops rejects with HelperGone. */
export function ask<T>(op: string, args: Record<string, unknown> = {}, wait = 60_000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      waiting.delete(id);
      reject(new HelperError('TimeoutError', 'The helper did not answer'));
    }, wait);
    const done = <V>(f: (v: V) => void) => (v: V) => {
      clearTimeout(timer);
      f(v);
    };
    waiting.set(id, { resolve: done(resolve), reject: done(reject) });
    try {
      open().postMessage({ id, op, ...args });
    } catch (error) {
      waiting.delete(id);
      clearTimeout(timer);
      reject(new HelperError('HelperGone', (error as Error).message));
    }
  });
}

export const hasPermission = () => browser.permissions.contains(PERMISSION).catch(() => false);
/** Firefox asks the person. Call it straight from a click, before anything else is awaited. */
export const askPermission = () => browser.permissions.request(PERMISSION).catch(() => false);

/** Whether the helper is installed and answers. Never asks the person anything. */
export async function findHelper(): Promise<Hello | undefined> {
  if (!(await hasPermission())) return undefined;
  return ask<Hello>('hello', {}, 5000).catch(() => undefined);
}

/** Where to get it, for this computer. */
export function download(platform = navigator.userAgent) {
  const file = /Windows/i.test(platform)
    ? 'helios-helper-windows-x64.exe'
    : /Mac/i.test(platform)
      ? 'helios-helper-macos'
      : /aarch64|arm64/i.test(platform)
        ? 'helios-helper-linux-arm64'
        : 'helios-helper-linux-x64';
  const command = file.endsWith('.exe') ? `${file} install` : `chmod +x ${file} && ./${file} install`;
  return { file, command, url: `https://github.com/PraisesPJMT/helios/releases/download/helper-v${HELPER_VERSION}/${file}` };
}

/** A folder as typed: "~" is the home folder, and anything else must be a whole path. */
export function wholePath(typed: string, hello: Pick<Hello, 'home' | 'separator'>): string | undefined {
  let path = typed.trim();
  if (path === '~' || /^~[/\\]/.test(path)) path = hello.home + path.slice(1);
  const whole = hello.separator === '\\' ? /^[A-Za-z]:[\\/]|^\\\\/.test(path) : path.startsWith('/');
  if (!whole) return undefined;
  // A slash at the end, or two together, changes nothing but how it reads.
  const cleaned = path.replace(/[/\\]+/g, hello.separator).replace(/(.)[/\\]$/, '$1');
  return cleaned.split(/[/\\]/).some((part) => part === '..' || part === '.') ? undefined : cleaned;
}
