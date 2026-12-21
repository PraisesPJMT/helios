/** Made from the passphrase. They cannot be read back out of the browser. */
export interface Keys {
  data: CryptoKey;
  names: CryptoKey;
}

/** Kept beside the encrypted files. It says how to make the keys, but not what the passphrase is. */
export interface Lock {
  version: 1;
  salt: string;
  rounds: number;
  /** A known text, to tell whether a passphrase is right. */
  check: string;
}

const ROUNDS = 600_000;
const utf8 = new TextEncoder();

export function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
export const fromBase64 = (text: string) => Uint8Array.from(atob(text.replace(/\s/g, '')), (c) => c.charCodeAt(0));

export const toHex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function makeKeys(passphrase: string, salt: Uint8Array<ArrayBuffer>, rounds: number): Promise<Keys> {
  // Accents can be typed in two ways that look the same.
  const typed = await crypto.subtle.importKey('raw', utf8.encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, typed, 512);
  return {
    data: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
    names: await crypto.subtle.importKey('raw', bits.slice(32), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
  };
}

/** One file as text, with its name inside, so neither can be read. */
export async function encrypt(keys: Keys, path: string, content: Uint8Array): Promise<string> {
  const name = utf8.encode(path);
  const plain = new Uint8Array(2 + name.length + content.length);
  new DataView(plain.buffer).setUint16(0, name.length);
  plain.set(name, 2);
  plain.set(content, 2 + name.length);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, keys.data, plain));
  const all = new Uint8Array(iv.length + secret.length);
  all.set(iv);
  all.set(secret, iv.length);
  return toBase64(all);
}

export async function decrypt(keys: Keys, text: string): Promise<{ path: string; content: Uint8Array<ArrayBuffer> }> {
  const all = fromBase64(text);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, keys.data, all.slice(12));
  const length = new DataView(plain).getUint16(0);
  return { path: new TextDecoder().decode(plain.slice(2, 2 + length)), content: new Uint8Array(plain.slice(2 + length)) };
}

/** What a file is called where others could see it. Always the same for the same file. */
export const secretName = async (keys: Keys, path: string) =>
  toHex(await crypto.subtle.sign('HMAC', keys.names, utf8.encode(path))).slice(0, 40);

export async function newLock(passphrase: string): Promise<{ keys: Keys; lock: Lock }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keys = await makeKeys(passphrase, salt, ROUNDS);
  return { keys, lock: { version: 1, salt: toBase64(salt), rounds: ROUNDS, check: await encrypt(keys, 'check', new Uint8Array()) } };
}

/** Undefined when the passphrase is wrong. */
export async function openLock(passphrase: string, lock: Lock): Promise<Keys | undefined> {
  const keys = await makeKeys(passphrase, fromBase64(lock.salt), lock.rounds);
  return decrypt(keys, lock.check).then(() => keys, () => undefined);
}
