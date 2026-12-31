// Content-based file checks that run before any spreadsheet library is called
// (ADR-0021 §1 step 1, ADR-0020 §2 format gate, ADR-0029 §1 and §2 input rules 1 to 7). Only Node's
// zlib: reads the ZIP end record, central directory and local headers, and unpacks each entry.
// The reader follows SheetJS CE 0.20.3 (the library's parse_zip), so that it sees every entry the
// library would read; a new library version must check this again.

import { inflateRawSync } from "node:zlib";
import type { ImportFileErrorCode } from "./adapter.js";

const END_SIGNATURE = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const MAX_ENTRIES = 200;
/** ADR-0029 §1: what all entries together may unpack to; exactly this much is accepted. */
const MAX_UNPACKED_BYTES = 20_000_000;
const DATA_DESCRIPTOR = 0x0008;
const ENCRYPTED = 0x2041;
// Longer than any name the rules look for, with the prefixes that normalizing removes.
const LONGEST_MATCHED_NAME = 64;
const FOREIGN_ENTRIES = ["meta-inf/manifest.xml", "objectdata.xml", "index/document.iwa"];

interface Entry {
  /** The name in the local header: the one SheetJS uses. */
  name: Buffer;
  centralName: Buffer;
  /** Call only after the entry limit: it may walk two 64 KB extra fields. */
  headersAgree: () => boolean;
  /** Call only for an entry whose headers agree. */
  contents: () => Contents;
}

/** An entry's bytes as stored, and the sizes declared for it. */
interface Contents {
  method: number;
  data: Buffer;
  compressed: number;
  unpacked: number;
}

interface Directory {
  entries: Entry[];
  complete: boolean;
}

/** True when the bytes start with the ZIP local-file signature (PK\x03\x04). */
export function isZip(file: Buffer): boolean {
  return file.length >= 4 && file.readUInt32LE(0) === LOCAL_SIGNATURE;
}

/** [compressed, unpacked]: as in SheetJS, a non-zero ZIP64 extra value replaces the header one. */
function sizes(compressed: number, unpacked: number, extra: Buffer): [number, number] {
  let zip64: Buffer | undefined;
  for (let p = 0; p + 4 <= extra.length; p += 4 + extra.readUInt16LE(p + 2)) {
    if (extra.readUInt16LE(p) === 0x0001) zip64 = extra.subarray(p + 4);
  }
  // A short field still counts: SheetJS reads the missing bytes as zero.
  const value = (at: number): number =>
    zip64 === undefined
      ? 0
      : Number(Buffer.concat([zip64.subarray(at, at + 8)], 8).readBigUInt64LE(0));
  return [value(8) || compressed, value(0) || unpacked];
}

/** One central directory record and its local header; `end` is where the next record starts. */
function readEntry(file: Buffer, pos: number): { entry: Entry; end: number } {
  const nameLength = file.readUInt16LE(pos + 28);
  const extraLength = file.readUInt16LE(pos + 30);
  const extraStart = pos + 46 + nameLength;
  const end = extraStart + extraLength + file.readUInt16LE(pos + 32);
  const centralName = file.subarray(pos + 46, extraStart);
  const offset = file.readUInt32LE(pos + 42);
  if (offset + 30 > file.length) {
    const missing = { method: 0, data: file.subarray(0, 0), compressed: 0, unpacked: 0 };
    const entry = { name: centralName, centralName, headersAgree: () => false };
    return { entry: { ...entry, contents: () => missing }, end };
  }

  const flags = file.readUInt16LE(offset + 6);
  const method = file.readUInt16LE(offset + 8);
  const localNameEnd = offset + 30 + file.readUInt16LE(offset + 26);
  const localExtraEnd = localNameEnd + file.readUInt16LE(offset + 28);
  const name = file.subarray(offset + 30, localNameEnd);
  // The declared sizes: the central ones, because a local size may be 0 (data descriptor).
  const declared = (): [number, number] =>
    sizes(
      file.readUInt32LE(pos + 20),
      file.readUInt32LE(pos + 24),
      file.subarray(extraStart, extraStart + extraLength),
    );
  const contents = (): Contents => {
    const [compressed, unpacked] = declared();
    const data = file.subarray(localExtraEnd, localExtraEnd + compressed);
    return { method, data, compressed, unpacked };
  };
  const headersAgree = (): boolean => {
    const central = declared();
    const local = sizes(
      file.readUInt32LE(offset + 18),
      file.readUInt32LE(offset + 22),
      file.subarray(localNameEnd, localExtraEnd),
    );
    return (
      file.readUInt32LE(pos) === CENTRAL_SIGNATURE &&
      file.readUInt32LE(offset) === LOCAL_SIGNATURE &&
      end <= file.length &&
      localExtraEnd <= file.length &&
      name.equals(centralName) &&
      method === file.readUInt16LE(pos + 10) &&
      (method === 0 || method === 8) &&
      ((flags | file.readUInt16LE(pos + 8)) & ENCRYPTED) === 0 &&
      local.every(
        (size, i) => size === central[i] || (size === 0 && (flags & DATA_DESCRIPTOR) !== 0),
      )
    );
  };
  return { entry: { name, centralName, headersAgree, contents }, end };
}

/**
 * The entries of the directory named by the last end-of-directory signature, as SheetJS takes it.
 * A bad signature does not stop the walk, because SheetJS does not check it either.
 */
function readDirectory(file: Buffer): Directory {
  const entries: Entry[] = [];
  const endRecord = file.lastIndexOf(END_SIGNATURE);
  if (endRecord < 0 || endRecord + 22 > file.length) return { entries, complete: false };

  // SheetJS reads the count at offset 8; walking the larger of the two misses nothing.
  const onDisk = file.readUInt16LE(endRecord + 8);
  const total = file.readUInt16LE(endRecord + 10);
  let pos = file.readUInt32LE(endRecord + 16);
  for (let n = Math.max(onDisk, total); n > 0; n--) {
    if (pos + 46 > file.length) return { entries, complete: false };
    const { entry, end } = readEntry(file, pos);
    entries.push(entry);
    pos = end;
  }
  return { entries, complete: onDisk === total };
}

/** The name as SheetJS looks it up: `\` is `/`; letter case, `Root Entry/`, `/`, `//` ignored. */
function normalizedName(raw: Buffer): string {
  const name = raw.toString("latin1");
  const path = name.startsWith("Root Entry/") ? name : `Root Entry/${name}`.replace("//", "/");
  return path
    .replace(/^Root Entry\//, "")
    .replaceAll("\\", "/")
    .toLowerCase();
}

/** A macro-enabled workbook (.xlsm) carries xl/vbaProject.bin (R2); decided by content, not name. */
const isVbaProject = (name: Buffer): boolean =>
  name.length <= LONGEST_MATCHED_NAME && normalizedName(name) === "xl/vbaproject.bin";

/**
 * The unpacked length of a deflate stream that takes up all of `data` and unpacks to at most
 * `declared` bytes; otherwise `undefined`. The output is thrown away.
 */
function inflatedLength(data: Buffer, declared: number): number | undefined {
  try {
    // `info` adds the engine, which counts the input bytes used; the types do not know it.
    const options = { info: true, maxOutputLength: Math.max(declared, 1) };
    const { buffer, engine } = inflateRawSync(data, options) as unknown as {
      buffer: Buffer;
      engine: { bytesWritten: number };
    };
    return engine.bytesWritten === data.length ? buffer.length : undefined;
  } catch {
    return undefined;
  }
}

/** Rule 7: every entry unpacks to its declared size, and all of them together stay in the limit. */
function unpacksAsDeclared(entries: Entry[]): boolean {
  let total = 0;
  return entries.every((entry) => {
    const { method, data, compressed, unpacked } = entry.contents();
    total += unpacked;
    // A declared total over the limit needs no unpacking: the real one is over it too, or differs.
    if (total > MAX_UNPACKED_BYTES || data.length !== compressed) return false;
    return (method === 0 ? data.length : inflatedLength(data, unpacked)) === unpacked;
  });
}

/**
 * ADR-0029 §2 rules 1 to 7, in that order: the error code of a ZIP file that must not reach the
 * library, or `undefined` for one that may.
 */
export function zipRejection(file: Buffer): ImportFileErrorCode | undefined {
  const { entries, complete } = readDirectory(file);
  if (entries.some((e) => isVbaProject(e.name) || isVbaProject(e.centralName))) {
    return "IMPORT_MACRO_ENABLED_FILE";
  }
  if (entries.length > MAX_ENTRIES || !complete || entries.some((e) => !e.headersAgree())) {
    return "IMPORT_FILE_UNREADABLE";
  }
  const names = new Set(entries.map((e) => normalizedName(e.name)));
  if (names.size !== entries.length) return "IMPORT_FILE_UNREADABLE";
  if (FOREIGN_ENTRIES.some((name) => names.has(name))) return "IMPORT_UNSUPPORTED_TEMPLATE";
  if (!names.has("[content_types].xml")) return "IMPORT_FILE_UNREADABLE";
  return unpacksAsDeclared(entries) ? undefined : "IMPORT_FILE_UNREADABLE";
}
