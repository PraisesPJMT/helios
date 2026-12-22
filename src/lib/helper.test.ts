import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ask, download, setConnect, wholePath } from './helper';
import { NativeDirectory } from './native-folder';

describe('helper paths', () => {
  const unix = { home: '/home/ada', separator: '/' };
  const windows = { home: 'C:\\Users\\Ada', separator: '\\' };

  it('takes whole paths and the home folder', () => {
    expect(wholePath('/home/ada/Documents/Helios/', unix)).toBe('/home/ada/Documents/Helios');
    expect(wholePath(' ~/Notes ', unix)).toBe('/home/ada/Notes');
    expect(wholePath('~', unix)).toBe('/home/ada');
    expect(wholePath('C:/Users/Ada/Helios', windows)).toBe('C:\\Users\\Ada\\Helios');
    expect(wholePath('~\\Helios', windows)).toBe('C:\\Users\\Ada\\Helios');
  });

  it('refuses part of a path', () => {
    expect(wholePath('Documents/Helios', unix)).toBeUndefined();
    expect(wholePath('/home/ada/../bob', unix)).toBeUndefined();
    expect(wholePath('/home/ada', windows)).toBeUndefined();
    expect(wholePath('', unix)).toBeUndefined();
  });

  it('offers the download for this computer', () => {
    expect(download('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0').file).toBe('helios-helper-linux-x64');
    expect(download('Mozilla/5.0 (X11; Linux aarch64; rv:140.0)').file).toBe('helios-helper-linux-arm64');
    expect(download('Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:140.0)').file).toBe('helios-helper-macos');
    const win = download('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0)');
    expect(win.command).toBe('helios-helper-windows-x64.exe install');
    expect(win.url).toMatch(/releases\/download\/helper-v\d+\.\d+\.\d+\/helios-helper-windows-x64\.exe$/);
    expect(download('Linux x86_64').command).toBe('chmod +x helios-helper-linux-x64 && ./helios-helper-linux-x64 install');
  });
});

// The real helper, talked to the way Firefox does. Build it first with `cargo build --release` in helper/.
const program = join(__dirname, '../../helper/target/release/helios-helper');

/** Firefox's side of native messaging: a length in four bytes, then JSON. */
function connectTo(child: ChildProcess) {
  const listeners: ((m: never) => void)[] = [];
  const gone: ((p: { error?: { message?: string } }) => void)[] = [];
  let buffer = Buffer.alloc(0);
  child.stdout!.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4 && buffer.length >= 4 + buffer.readUInt32LE(0)) {
      const size = buffer.readUInt32LE(0);
      const message = JSON.parse(buffer.subarray(4, 4 + size).toString('utf8'));
      buffer = buffer.subarray(4 + size);
      listeners.forEach((l) => l(message as never));
    }
  });
  const end = (why: string) => () => gone.forEach((g) => g({ error: { message: why } }));
  child.on('exit', end('exited'));
  child.on('error', end('No such native application helios_helper'));
  return {
    postMessage(message: unknown) {
      const body = Buffer.from(JSON.stringify(message), 'utf8');
      const size = Buffer.alloc(4);
      size.writeUInt32LE(body.length);
      child.stdin!.write(Buffer.concat([size, body]));
    },
    disconnect: () => child.kill(),
    onMessage: { addListener: (l: (m: never) => void) => void listeners.push(l) },
    onDisconnect: { addListener: (g: (p: { error?: { message?: string } }) => void) => void gone.push(g) },
  };
}

describe.skipIf(!existsSync(program))('the helper, for real', () => {
  let child: ChildProcess;
  let root: string;
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'helios-folder-'));
    setConnect(() => {
      child = spawn(program, ['/manifest/helios_helper.json', 'helios@praisespjmt']);
      return connectTo(child);
    });
  });
  afterAll(() => {
    child?.kill();
    rmSync(root, { recursive: true, force: true });
  });

  it('says hello', async () => {
    const hello = await ask<{ version: string; documents: string; home: string }>('hello');
    expect(hello.version).toBe('1.0.0');
    expect(hello.documents.startsWith(hello.home)).toBe(true);
  });

  it('acts like a folder handle', async () => {
    const dir = new NativeDirectory(join(root, 'Helios'));
    await dir.ensure();
    const notes = await dir.getDirectoryHandle('notes', { create: true });
    const handle = await notes.getFileHandle('Hello é.md', { create: true });
    const out = await handle.createWritable();
    await out.write('# Hello é\n');
    await out.close();
    expect(readFileSync(join(root, 'Helios/notes/Hello é.md'), 'utf8')).toBe('# Hello é\n');

    const listed = [];
    for await (const entry of notes.values()) listed.push([entry.kind, entry.name]);
    expect(listed).toEqual([['file', 'Hello é.md']]);

    const file = await (await notes.getFileHandle('Hello é.md')).getFile();
    expect(file.size).toBe(Buffer.byteLength('# Hello é\n'));
    expect(file.lastModified).toBeGreaterThan(Date.now() - 60_000);
    expect(await file.text()).toBe('# Hello é\n');
    expect(file.type).toBe('text/markdown');
  });

  it('keeps pictures whole, read in parts', async () => {
    const bytes = Buffer.alloc(1_300_000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 7) % 256;
    const dir = new NativeDirectory(root);
    const images = await dir.getDirectoryHandle('images', { create: true });
    const out = await (await images.getFileHandle('a.png', { create: true })).createWritable();
    await out.write(new Blob([bytes]));
    await out.close();
    const file = await (await images.getFileHandle('a.png')).getFile();
    expect(file.type).toBe('image/png');
    expect(Buffer.from(await file.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it('answers like a browser when something is missing', async () => {
    const dir = new NativeDirectory(root);
    await expect(dir.getFileHandle('nothing.json')).rejects.toMatchObject({ name: 'NotFoundError' });
    await expect(dir.getDirectoryHandle('nowhere')).rejects.toMatchObject({ name: 'NotFoundError' });
    await expect(dir.removeEntry('nothing.json')).rejects.toBeInstanceOf(DOMException);
    expect(await dir.isSameEntry(new NativeDirectory(root))).toBe(true);
  });

  it('never leaves the folder', async () => {
    writeFileSync(join(root, '..', 'outside-helios.txt'), 'x');
    const dir = new NativeDirectory(root);
    await expect(dir.getFileHandle('../outside-helios.txt')).rejects.toMatchObject({ name: 'TypeError' });
    await expect(ask('read', { root: 'relative/path', path: 'a' })).rejects.toMatchObject({ name: 'TypeError' });
    rmSync(join(root, '..', 'outside-helios.txt'));
  });

  it('says when it is gone', async () => {
    child.kill();
    await new Promise((r) => setTimeout(r, 100));
    setConnect(() => {
      const c = spawn(join(root, 'not-a-program'));
      return connectTo(c);
    });
    await expect(ask('hello', {}, 2000)).rejects.toMatchObject({ name: 'HelperGone' });
  });
});
