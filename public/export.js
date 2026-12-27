// ZIP32, stored entries. Images stay in their original format.
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return value;
});

async function checksum(blob) {
  let crc = 0xffffffff;
  const chunkSize = 1024 * 1024;
  for (let start = 0; start < blob.size; start += chunkSize) {
    const bytes = new Uint8Array(await blob.slice(start, start + chunkSize).arrayBuffer());
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function safeName(name, used) {
  const path = String(name ?? '').replaceAll('\\', '/').replace(/^[a-z]:/i, '')
    .replace(/[\x00-\x1f]/g, '_').split('/')
    .filter(part => part && part !== '.' && part !== '..').join('/') || 'ficheiro';
  const dot = path.lastIndexOf('.');
  const split = dot > path.lastIndexOf('/') + 1 ? dot : path.length;
  let candidate = path;
  for (let i = 2; used.has(candidate); i++) {
    candidate = path.slice(0, split) + ' (' + i + ')' + path.slice(split);
  }
  used.add(candidate);
  return new TextEncoder().encode(candidate);
}

export async function makeZip(files) {
  const local = [];
  const directory = [];
  const names = new Set();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  let directorySize = 0;
  if (files.length >= 0xffff) throw new RangeError('Demasiados ficheiros para um ZIP.');
  for (const { name, blob } of files) {
    const filename = safeName(name, names);
    if (filename.length > 0xffff) throw new RangeError('O nome de um ficheiro é demasiado longo.');
    directorySize += 46 + filename.length;
    const end = offset + 30 + filename.length + blob.size;
    if (end + directorySize + 22 >= 0xffffffff) {
      throw new RangeError('O ZIP excede 4 GB. Exporta menos fotografias de cada vez.');
    }
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x0800, true); // UTF-8
    header.setUint16(10, time, true);
    header.setUint16(12, date, true);
    header.setUint32(14, await checksum(blob), true);
    header.setUint32(18, blob.size, true);
    header.setUint32(22, blob.size, true);
    header.setUint16(26, filename.length, true);
    local.push(header, filename, blob);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 0x0314, true); // Unix, ZIP 2.0
    central.setUint32(38, 0o100644 << 16, true);
    new Uint8Array(central.buffer).set(new Uint8Array(header.buffer, 4), 6);
    central.setUint32(42, offset, true);
    directory.push(central, filename);
    offset = end;
  }

  const footer = new DataView(new ArrayBuffer(22));
  footer.setUint32(0, 0x06054b50, true);
  footer.setUint16(8, files.length, true);
  footer.setUint16(10, files.length, true);
  footer.setUint32(12, directorySize, true);
  footer.setUint32(16, offset, true);
  return new Blob([...local, ...directory, footer], { type: 'application/zip' });
}
