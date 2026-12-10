// Rewrites ZIP entry timestamps so .xlsx exports built with the same SOURCE_DATE_EPOCH are
// bit-identical (#141). Kept apart from the workbook layout because it works on raw ZIP bytes.

/**
 * Overwrites DOS and Info-ZIP Extended Timestamp headers inside a ZIP/XLSX buffer
 * with `date` so `.xlsx` exports are bit-reproducible across builds (#141).
 */
export function normalizeZipTimestamps(buf: Buffer, date: Date): Buffer {
  const out = Buffer.from(buf);
  const year = Math.min(2107, Math.max(1980, date.getUTCFullYear()));
  const dosTime =
    ((date.getUTCHours() & 0x1f) << 11) |
    ((date.getUTCMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getUTCSeconds() / 2) & 0x1f) << 0);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getUTCMonth() + 1) & 0x0f) << 5) |
    (date.getUTCDate() & 0x1f);
  const unixSeconds = Math.floor(date.getTime() / 1000) >>> 0;

  const patchExtraTimestamp = (extraStart: number, extraLen: number) => {
    let pos = extraStart;
    const end = Math.min(out.length, extraStart + extraLen);
    while (pos + 4 <= end) {
      const headerId = out.readUInt16LE(pos);
      const dataSize = out.readUInt16LE(pos + 2);
      if (headerId === 0x5455 && dataSize >= 5 && pos + 4 + dataSize <= end) {
        const flags = out[pos + 4]!;
        let fieldPos = pos + 5;
        for (const bit of [1, 2, 4]) {
          if ((flags & bit) !== 0 && fieldPos + 4 <= pos + 4 + dataSize) {
            out.writeUInt32LE(unixSeconds, fieldPos);
            fieldPos += 4;
          }
        }
      }
      pos += 4 + dataSize;
    }
  };

  let eocdOffset = -1;
  for (let i = out.length - 22; i >= Math.max(0, out.length - 65557); i--) {
    if (out.readUInt32LE(i) === 0x06054b50 && out.readUInt16LE(i + 20) === out.length - i - 22) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error("Neplatný ZIP/XLSX soubor: chybí záznam End of Central Directory.");
  }

  const cdCount = out.readUInt16LE(eocdOffset + 10);
  let cdOffset = out.readUInt32LE(eocdOffset + 16);
  if (cdCount === 0xffff || cdOffset === 0xffffffff) {
    throw new Error("ZIP64 archivy nejsou v normalizeZipTimestamps podporovány.");
  }
  for (let i = 0; i < cdCount; i++) {
    if (cdOffset + 46 > out.length || out.readUInt32LE(cdOffset) !== 0x02014b50) {
      throw new Error("Neplatný ZIP/XLSX soubor: poškozený Central Directory záznam.");
    }
    out.writeUInt16LE(dosTime, cdOffset + 12);
    out.writeUInt16LE(dosDate, cdOffset + 14);
    const nameLen = out.readUInt16LE(cdOffset + 28);
    const extraLen = out.readUInt16LE(cdOffset + 30);
    const commentLen = out.readUInt16LE(cdOffset + 32);
    const lfhOffset = out.readUInt32LE(cdOffset + 42);
    if (lfhOffset === 0xffffffff) {
      throw new Error("ZIP64 Local File Header offset není podporován.");
    }
    patchExtraTimestamp(cdOffset + 46 + nameLen, extraLen);

    if (lfhOffset + 30 > out.length || out.readUInt32LE(lfhOffset) !== 0x04034b50) {
      throw new Error(
        `Neplatný ZIP/XLSX soubor: neplatný Local File Header na pozici ${lfhOffset}.`
      );
    }
    out.writeUInt16LE(dosTime, lfhOffset + 10);
    out.writeUInt16LE(dosDate, lfhOffset + 12);
    const lfhNameLen = out.readUInt16LE(lfhOffset + 26);
    const lfhExtraLen = out.readUInt16LE(lfhOffset + 28);
    patchExtraTimestamp(lfhOffset + 30 + lfhNameLen, lfhExtraLen);

    cdOffset += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}
