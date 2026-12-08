// Reads one entry of a local zip with Node stdlib only (no new dependency, #236).
// Sizes come from the central directory, so streaming never needs a data descriptor.
import { createReadStream } from "node:fs";
import { open } from "node:fs/promises";
import { Readable } from "node:stream";
import zlib from "node:zlib";

export type ZipEntryInfo = {
  name: string;
  method: 0 | 8;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
};

const EOCD_SIG = 0x06054b50;
const CEN_SIG = 0x02014b50;
const LOC_SIG = 0x04034b50;
const MAX_COMMENT = 0xffff;

/** Central directory listing of a local zip; rejects zip64 and anything not stored or deflated. */
export async function listZipEntries(zipPath: string): Promise<ZipEntryInfo[]> {
  const fh = await open(zipPath, "r");
  try {
    const { size } = await fh.stat();
    const tailLen = Math.min(size, 22 + MAX_COMMENT);
    const tail = Buffer.alloc(tailLen);
    await fh.read(tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i--) {
      if (tail.readUInt32LE(i) === EOCD_SIG) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error(`ZIP bez koncového záznamu: ${zipPath}`);
    const count = tail.readUInt16LE(eocd + 10);
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOffset = tail.readUInt32LE(eocd + 16);
    if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
      throw new Error(`ZIP64 se nepodporuje: ${zipPath}`);
    }
    const cd = Buffer.alloc(cdSize);
    await fh.read(cd, 0, cdSize, cdOffset);
    const entries: ZipEntryInfo[] = [];
    let pos = 0;
    for (let n = 0; n < count; n++) {
      if (pos + 46 > cd.length || cd.readUInt32LE(pos) !== CEN_SIG) {
        throw new Error(`Poškozený adresář ZIP: ${zipPath}`);
      }
      const flags = cd.readUInt16LE(pos + 8);
      const method = cd.readUInt16LE(pos + 10);
      const compressedSize = cd.readUInt32LE(pos + 20);
      const uncompressedSize = cd.readUInt32LE(pos + 24);
      const nameLen = cd.readUInt16LE(pos + 28);
      const extraLen = cd.readUInt16LE(pos + 30);
      const commentLen = cd.readUInt16LE(pos + 32);
      const localHeaderOffset = cd.readUInt32LE(pos + 42);
      const name = cd.toString("utf8", pos + 46, pos + 46 + nameLen);
      pos += 46 + nameLen + extraLen + commentLen;
      if (flags & 0x1) throw new Error(`Šifrovaná položka ZIP se nepodporuje: ${name}`);
      if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
        throw new Error(`ZIP64 se nepodporuje (velikost položky ${name})`);
      }
      if (method !== 0 && method !== 8) {
        throw new Error(`Nepodporovaná komprese ZIP (${method}) u položky ${name}`);
      }
      entries.push({ name, method, compressedSize, uncompressedSize, localHeaderOffset });
    }
    return entries;
  } finally {
    await fh.close();
  }
}

/** Opens the single entry whose name ends with `nameSuffix` as a Readable of its bytes. */
export async function openZipEntry(zipPath: string, nameSuffix: string): Promise<Readable> {
  const entries = (await listZipEntries(zipPath)).filter((e) => e.name.endsWith(nameSuffix));
  if (entries.length === 0) throw new Error(`ZIP ${zipPath} neobsahuje položku *${nameSuffix}`);
  if (entries.length > 1) {
    throw new Error(
      `ZIP ${zipPath} obsahuje více položek *${nameSuffix}: ${entries.map((e) => e.name).join(", ")}`
    );
  }
  const entry = entries[0]!;
  const fh = await open(zipPath, "r");
  let start: number;
  try {
    const local = Buffer.alloc(30);
    await fh.read(local, 0, 30, entry.localHeaderOffset);
    if (local.readUInt32LE(0) !== LOC_SIG)
      throw new Error(`Poškozená hlavička položky ${entry.name}`);
    start = entry.localHeaderOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  } finally {
    await fh.close();
  }
  if (entry.compressedSize === 0) return Readable.from([]);
  const raw = createReadStream(zipPath, { start, end: start + entry.compressedSize - 1 });
  if (entry.method === 0) return raw;
  const inflate = zlib.createInflateRaw();
  raw.on("error", (err) => inflate.destroy(err));
  return raw.pipe(inflate);
}

/** Whole entry in memory, for small codebooks only. */
export async function readZipEntryBuffer(zipPath: string, nameSuffix: string): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of await openZipEntry(zipPath, nameSuffix)) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}
