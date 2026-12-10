import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { deflateRawSync } from "node:zlib";
import { listZipEntries, openZipEntry, readZipEntryBuffer } from "../../src/zip-entry.ts";

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
}

type Spec = { name: string; data: Buffer; method?: number; flags?: number };

function buildZip(specs: Spec[], opts?: { zip64?: boolean }): Buffer {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const s of specs) {
    const method = s.method ?? 8;
    const body = method === 8 ? deflateRawSync(s.data) : s.data;
    const name = Buffer.from(s.name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(s.flags ?? 0, 6);
    lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(crc32(s.data), 14);
    lh.writeUInt32LE(body.length, 18);
    lh.writeUInt32LE(s.data.length, 22);
    lh.writeUInt16LE(name.length, 26);
    const local = Buffer.concat([lh, name, body]);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(s.flags ?? 0, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt32LE(crc32(s.data), 16);
    ch.writeUInt32LE(opts?.zip64 ? 0xffffffff : body.length, 20);
    ch.writeUInt32LE(s.data.length, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([ch, name]));
    locals.push(local);
    offset += local.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(specs.length, 8);
  eocd.writeUInt16LE(specs.length, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, eocd]);
}

async function tmpZip(buf: Buffer): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "zip-entry-"));
  const file = path.join(dir, "t.zip");
  await writeFile(file, buf);
  return file;
}

test("reads deflated and stored entries by name suffix", async () => {
  const text = Buffer.from("a,b\n1,2\n".repeat(500));
  const file = await tmpZip(
    buildZip([
      { name: "dir/data.csv", data: text },
      { name: "note.txt", data: Buffer.from("hello"), method: 0 },
    ])
  );
  assert.deepEqual(await readZipEntryBuffer(file, "data.csv"), text);
  assert.equal((await readZipEntryBuffer(file, "note.txt")).toString(), "hello");
  assert.equal((await listZipEntries(file)).length, 2);
});

test("rejects missing, ambiguous, encrypted, zip64 and unknown-method entries", async () => {
  const one = await tmpZip(buildZip([{ name: "a.csv", data: Buffer.from("x") }]));
  await assert.rejects(openZipEntry(one, "b.csv"), /neobsahuje/);
  const two = await tmpZip(
    buildZip([
      { name: "a/x.csv", data: Buffer.from("x") },
      { name: "b/x.csv", data: Buffer.from("y") },
    ])
  );
  await assert.rejects(openZipEntry(two, "x.csv"), /více položek/);
  const enc = await tmpZip(buildZip([{ name: "a.csv", data: Buffer.from("x"), flags: 1 }]));
  await assert.rejects(openZipEntry(enc, "a.csv"), /Šifrovaná/);
  const z64 = await tmpZip(buildZip([{ name: "a.csv", data: Buffer.from("x") }], { zip64: true }));
  await assert.rejects(openZipEntry(z64, "a.csv"), /ZIP64/);
  const odd = await tmpZip(buildZip([{ name: "a.csv", data: Buffer.from("x"), method: 0 }]));
  const bad = Buffer.from(await (await import("node:fs/promises")).readFile(odd));
  bad.writeUInt16LE(12, bad.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 10);
  await assert.rejects(openZipEntry(await tmpZip(bad), "a.csv"), /Nepodporovaná komprese/);
  await assert.rejects(
    openZipEntry(await tmpZip(Buffer.from("not a zip at all, long enough......")), "a"),
    /koncového záznamu/
  );
});
