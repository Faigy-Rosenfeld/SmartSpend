// Content-based file checks that run before any spreadsheet library is called
// (ADR-0021 §1 step 1, ADR-0020 §2 format gate). No dependency: reads the ZIP signature and the
// central directory entry names only.

/** True when the bytes start with the ZIP local-file signature (PK\x03\x04). */
export function isZip(file: Buffer): boolean {
  return file.length >= 4 && file.readUInt32LE(0) === 0x04034b50;
}

/** Entry names of the ZIP central directory; an unreadable directory gives what was read so far. */
export function zipEntryNames(file: Buffer): string[] {
  const names: string[] = [];
  const earliest = Math.max(0, file.length - 22 - 0xffff);
  let eocd = -1;
  for (let i = file.length - 22; i >= earliest; i--) {
    if (file.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return names;
  try {
    let pos = file.readUInt32LE(eocd + 16);
    for (let n = file.readUInt16LE(eocd + 10); n > 0; n--) {
      if (file.readUInt32LE(pos) !== 0x02014b50) break;
      const nameLength = file.readUInt16LE(pos + 28);
      const extraLength = file.readUInt16LE(pos + 30);
      const commentLength = file.readUInt16LE(pos + 32);
      names.push(file.toString("utf8", pos + 46, pos + 46 + nameLength));
      pos += 46 + nameLength + extraLength + commentLength;
    }
  } catch {
    // a truncated directory: keep the names read so far
  }
  return names;
}

/** A macro-enabled workbook (.xlsm) carries xl/vbaProject.bin (R2); decided by content, not name. */
export function hasVbaProject(file: Buffer): boolean {
  return zipEntryNames(file).some((name) => name.toLowerCase() === "xl/vbaproject.bin");
}
