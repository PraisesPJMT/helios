import { ask, askPermission, hasPermission, HelperError } from './helper';

/**
 * A folder reached through the Helios helper, shaped like the part of Chrome's folder handles that
 * folder.ts uses, so the same code keeps both in step.
 */

interface Stat {
  kind: 'file' | 'directory';
  size: number;
  modified: number;
}

const join = (a: string, b: string) => (a ? `${a}/${b}` : b);

/** Browsers throw DOMExceptions for files, and folder.ts looks at their names. */
function asDom(error: unknown): never {
  if (error instanceof HelperError) throw new DOMException(error.message, error.name);
  throw error;
}

const TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', avif: 'image/avif', md: 'text/markdown', json: 'application/json' };
const typeOf = (name: string) => TYPES[name.split('.').pop()!.toLowerCase()] ?? '';

function fromBase64(text: string) {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
function toBase64(bytes: Uint8Array) {
  let raw = '';
  // In steps, as a whole picture at once is too many arguments for one call.
  for (let i = 0; i < bytes.length; i += 0x8000) raw += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(raw);
}

/** The helper answers in parts of half a megabyte at most. */
async function readAll(root: string, path: string): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const r = await ask<{ data: string; end: boolean }>('read', { root, path, offset: length }).catch(asDom);
    const part = fromBase64(r.data);
    parts.push(part);
    length += part.length;
    if (r.end || part.length === 0) break;
  }
  const all = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  return all;
}

/** What getFile gives: its size and time at once, and what it holds only when asked. */
export interface NativeFile {
  name: string;
  size: number;
  lastModified: number;
  type: string;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export class NativeFileHandle {
  readonly kind = 'file';
  constructor(
    private root: string,
    private path: string,
    readonly name: string,
    private stat?: Stat,
  ) {}

  async getFile(): Promise<NativeFile> {
    const stat = this.stat ?? (await ask<Stat>('stat', { root: this.root, path: this.path }).catch(asDom));
    const { root, path } = this;
    return {
      name: this.name,
      size: stat.size,
      lastModified: stat.modified,
      type: typeOf(this.name),
      text: async () => new TextDecoder().decode(await readAll(root, path)),
      arrayBuffer: async () => (await readAll(root, path)).slice().buffer,
    };
  }

  async createWritable() {
    const parts: (string | Blob)[] = [];
    return {
      write: async (data: string | Blob) => void parts.push(data),
      close: async () => {
        const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
        this.stat = await ask<Stat>('write', { root: this.root, path: this.path, data: toBase64(bytes) }).catch(asDom);
      },
    };
  }
}

export class NativeDirectory {
  readonly kind = 'directory';
  readonly name: string;
  /**
   * @param root the folder Helios chose, as a whole path
   * @param path a folder inside it, written with "/"
   */
  constructor(
    readonly root: string,
    private path = '',
  ) {
    this.name = (path || root).split(/[/\\]/).filter(Boolean).pop() ?? root;
  }

  /** Makes the folder if it is not there yet. */
  ensure() {
    return ask('mkdir', { root: this.root, path: this.path }).catch(asDom);
  }

  async getFileHandle(name: string, options?: { create?: boolean }) {
    const path = join(this.path, name);
    if (options?.create) return new NativeFileHandle(this.root, path, name);
    const stat = await ask<Stat>('stat', { root: this.root, path }).catch(asDom);
    if (stat.kind !== 'file') throw new DOMException(`${name} is a folder`, 'TypeMismatchError');
    return new NativeFileHandle(this.root, path, name, stat);
  }

  async getDirectoryHandle(name: string, options?: { create?: boolean }) {
    const path = join(this.path, name);
    if (options?.create) await ask('mkdir', { root: this.root, path }).catch(asDom);
    else if ((await ask<Stat>('stat', { root: this.root, path }).catch(asDom)).kind !== 'directory') throw new DOMException(`${name} is a file`, 'TypeMismatchError');
    return new NativeDirectory(this.root, path);
  }

  async removeEntry(name: string) {
    await ask('remove', { root: this.root, path: join(this.path, name) }).catch(asDom);
  }

  async *values(): AsyncIterable<NativeFileHandle | NativeDirectory> {
    const { entries } = await ask<{ entries: (Stat & { name: string })[] }>('list', { root: this.root, path: this.path }).catch(asDom);
    for (const { name, ...stat } of entries) {
      const path = join(this.path, name);
      yield stat.kind === 'directory' ? new NativeDirectory(this.root, path) : new NativeFileHandle(this.root, path, name, stat);
    }
  }

  async isSameEntry(other: unknown) {
    return other instanceof NativeDirectory && other.root === this.root && other.path === this.path;
  }

  /** Firefox keeps the permission, so this only changes when the person takes it back. */
  queryPermission = async (): Promise<PermissionState> => ((await hasPermission()) ? 'granted' : 'prompt');
  requestPermission = async (): Promise<PermissionState> => ((await askPermission()) ? 'granted' : 'denied');

  open() {
    return ask('open', { root: this.root, path: this.path }).catch(asDom);
  }
}
