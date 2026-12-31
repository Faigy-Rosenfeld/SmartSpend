// Test helper for the ZIP input rules (S1-47, ADR-0029 §2): a ZIP writer whose headers can be made
// wrong on purpose, and the entries of a synthetic export so it can be packed again (ADR-0003).

import { crc32, deflateRawSync } from "node:zlib";
import * as XLSX from "xlsx";
import { tx, workbookBuffer } from "./helpers.js";

interface CfbReader {
  read(
    file: Buffer,
    options: { type: "buffer" },
  ): { FullPaths: string[]; FileIndex: { content?: Uint8Array }[] };
}

interface Sizes {
  csz?: number;
  usz?: number;
}

export interface ZipEntry {
  name: string;
  data?: Buffer | string;
  method?: number;
  /** Written as the entry's bytes instead of `data` compressed; the declared size stays that of `data`. */
  compressed?: Buffer;
  /** Writes sizes after the data, and zeros in the local header. */
  descriptor?: boolean;
  /** Puts the sizes in ZIP64 extra fields. */
  zip64?: boolean;
  // Overrides that make one header disagree with the other.
  centralName?: string;
  centralMethod?: number;
  localFlags?: number;
  centralFlags?: number;
  localSizes?: Sizes;
  centralSizes?: Sizes;
  badSignature?: "local" | "central";
  /** Raw extra-field bytes, used when `zip64` is not set. */
  localExtra?: Buffer;
  centralExtra?: Buffer;
}

export interface ZipCounts {
  /** The entry count at offset 8 of the end record: the one SheetJS reads. */
  onDisk?: number;
  /** The entry count at offset 10. */
  total?: number;
}

function zip64Extra(usz: number, csz: number): Buffer {
  const extra = Buffer.alloc(20);
  extra.writeUInt16LE(1, 0);
  extra.writeUInt16LE(16, 2);
  extra.writeBigUInt64LE(BigInt(usz), 4);
  extra.writeBigUInt64LE(BigInt(csz), 12);
  return extra;
}

export function buildZip(entries: ZipEntry[], counts: ZipCounts = {}): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const raw = Buffer.from(entry.data ?? "");
    const method = entry.method ?? 8;
    const data = entry.compressed ?? (method === 8 ? deflateRawSync(raw) : raw);
    const descriptorFlag = entry.descriptor === true ? 8 : 0;
    const real = { csz: data.length, usz: raw.length };
    const inLocal = {
      ...(entry.descriptor === true ? { csz: 0, usz: 0 } : real),
      ...entry.localSizes,
    } as Required<Sizes>;
    const inCentral = { ...real, ...entry.centralSizes };
    const localName = Buffer.from(entry.name, "latin1");
    const centralName = Buffer.from(entry.centralName ?? entry.name, "latin1");
    const wide = entry.zip64 === true;
    const localExtra = wide
      ? zip64Extra(inLocal.usz, inLocal.csz)
      : (entry.localExtra ?? Buffer.alloc(0));
    const centralExtra = wide
      ? zip64Extra(inCentral.usz, inCentral.csz)
      : (entry.centralExtra ?? Buffer.alloc(0));

    const head = Buffer.alloc(30);
    head.writeUInt32LE(entry.badSignature === "local" ? 0 : 0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(entry.localFlags ?? descriptorFlag, 6);
    head.writeUInt16LE(method, 8);
    head.writeUInt16LE(33, 12); // date 1980-01-01
    head.writeUInt32LE(entry.descriptor === true ? 0 : crc32(raw), 14);
    head.writeUInt32LE(wide ? 0xffffffff : inLocal.csz, 18);
    head.writeUInt32LE(wide ? 0xffffffff : inLocal.usz, 22);
    head.writeUInt16LE(localName.length, 26);
    head.writeUInt16LE(localExtra.length, 28);
    let tail = Buffer.alloc(0);
    if (entry.descriptor === true) {
      tail = Buffer.alloc(16);
      tail.writeUInt32LE(0x08074b50, 0);
      tail.writeUInt32LE(crc32(raw), 4);
      tail.writeUInt32LE(data.length, 8);
      tail.writeUInt32LE(raw.length, 12);
    }
    const block = Buffer.concat([head, localName, localExtra, data, tail]);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(entry.badSignature === "central" ? 0 : 0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(entry.centralFlags ?? entry.localFlags ?? descriptorFlag, 8);
    dir.writeUInt16LE(entry.centralMethod ?? method, 10);
    dir.writeUInt16LE(33, 14);
    dir.writeUInt32LE(crc32(raw), 16);
    dir.writeUInt32LE(wide ? 0xffffffff : inCentral.csz, 20);
    dir.writeUInt32LE(wide ? 0xffffffff : inCentral.usz, 24);
    dir.writeUInt16LE(centralName.length, 28);
    dir.writeUInt16LE(centralExtra.length, 30);
    dir.writeUInt32LE(offset, 42);

    local.push(block);
    central.push(Buffer.concat([dir, centralName, centralExtra]));
    offset += block.length;
  }
  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(counts.onDisk ?? entries.length, 8);
  end.writeUInt16LE(counts.total ?? entries.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBytes, end]);
}

/** The entries of a small, valid, synthetic Isracard export. */
export function exportEntries(): ZipEntry[] {
  return entriesOf(workbookBuffer({ rows: [tx("02.01.00", "חנות", 5)], total: 5 }));
}

/** The entries of a synthetic workbook, to be packed again. */
export function entriesOf(file: Buffer): (ZipEntry & { data: Buffer })[] {
  // The package types its ZIP reader as `any`.
  const cfb = (XLSX.CFB as CfbReader).read(file, { type: "buffer" });
  return cfb.FullPaths.flatMap((path, i) => {
    const name = path.replace(/^Root Entry\//, "");
    const content = cfb.FileIndex[i]?.content;
    if (name === "" || name.endsWith("/") || name.includes("\u0001") || !content) return [];
    return [{ name, data: Buffer.from(content) }];
  });
}

/** The export plus unused entries, `count` entries in all. */
export function paddedExport(count: number): ZipEntry[] {
  const entries = exportEntries();
  const extra = Array.from({ length: count - entries.length }, (_, i) => ({ name: `unused/${i}` }));
  return [...entries, ...extra];
}
