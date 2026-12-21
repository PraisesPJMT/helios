const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});

function crc32(data: Uint8Array): number {
  let crc = -1;
  for (const byte of data) crc = CRC[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  return ~crc >>> 0;
}

export interface ZipFile {
  path: string;
  data: string | Uint8Array<ArrayBuffer>;
}

/** Packs files into one zip, without making them smaller. */
export function zip(files: ZipFile[], now: Date): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const list: Uint8Array<ArrayBuffer>[] = [];
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  let listSize = 0;

  const record = (size: number, fields: [at: number, bytes: 2 | 4, value: number][]) => {
    const view = new DataView(new ArrayBuffer(size));
    for (const [at, bytes, value] of fields) bytes === 2 ? view.setUint16(at, value, true) : view.setUint32(at, value, true);
    return new Uint8Array(view.buffer);
  };

  for (const { path, data } of files) {
    const name = new TextEncoder().encode(path);
    const content = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const crc = crc32(content);
    // 0x0800 says that the names are UTF-8.
    const head = record(30, [
      [0, 4, 0x04034b50], [4, 2, 20], [6, 2, 0x0800], [10, 2, time], [12, 2, date],
      [14, 4, crc], [18, 4, content.length], [22, 4, content.length], [26, 2, name.length],
    ]);
    const entry = record(46, [
      [0, 4, 0x02014b50], [4, 2, 20], [6, 2, 20], [8, 2, 0x0800], [12, 2, time], [14, 2, date],
      [16, 4, crc], [20, 4, content.length], [24, 4, content.length], [28, 2, name.length], [42, 4, offset],
    ]);
    parts.push(head, name, content);
    list.push(entry, name);
    offset += head.length + name.length + content.length;
    listSize += entry.length + name.length;
  }
  const end = record(22, [[0, 4, 0x06054b50], [8, 2, files.length], [10, 2, files.length], [12, 4, listSize], [16, 4, offset]]);
  return new Blob([...parts, ...list, end], { type: 'application/zip' });
}
