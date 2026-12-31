// ADR-0029 §2 rule 7 through POST /api/v1/imports: an entry that does not unpack to what its headers
// declare is rejected before the library. XLSX.read is replaced by a stub that only records calls,
// so none of these files ever reaches the library. Small synthetic files only (ADR-0003).

import { deflateRawSync } from "node:zlib";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { validatesAgainst } from "../helpers/contract.js";
import { inProcessParser } from "../helpers/parser.js";
import { buildZip, exportEntries, type ZipEntry } from "../import/isracard/zip-builder.js";
import { useImportsApp } from "./helpers.js";

vi.mock("xlsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("xlsx")>();
  const read = vi.fn(() => {
    throw new Error("XLSX.read must not be called");
  });
  return { ...actual, read };
});

// In this process, where the mock of the library applies.
const setup = useImportsApp({ fileParser: inProcessParser });

beforeEach(() => {
  vi.mocked(XLSX.read).mockClear();
});

const entries = exportEntries();
const content = Buffer.from(entries[0]?.data ?? "");
const stream = deflateRawSync(content);

/** The export with one change to its first entry. */
const changed = (change: Partial<ZipEntry>): ZipEntry[] =>
  entries.map((entry, i) => (i === 0 ? { ...entry, ...change } : entry));

/** A ZIP64 extra field holding only these bytes. */
const short = (...bytes: number[]): Buffer => Buffer.from([1, 0, bytes.length, 0, ...bytes]);
const unpacked7 = short(7, 0, 0, 0);
const compressed7 = short(0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0);
const billion = short(0x00, 0xca, 0x9a, 0x3b);

/** The first block of the stream gets the reserved block type. */
const reserved = Buffer.from(stream);
reserved.writeUInt8(reserved.readUInt8(0) | 0x06, 0);

const declaring = (usz: number): Partial<ZipEntry> => ({
  localSizes: { usz },
  centralSizes: { usz },
});
const large = (usz: number): ZipEntry => ({
  name: "unused/large",
  data: Buffer.alloc(20_000_001),
  ...declaring(usz),
});

const cases: [string, ZipEntry[]][] = [
  // ADR-0029 §7 tests 4 and 5.
  ["an entry over the limit that declares 1,000 bytes", [...entries, large(1_000)]],
  ["an entry over the limit that declares 0 bytes", [...entries, large(0)]],
  ["a small entry that declares 1,000,000,000 bytes", changed(declaring(1_000_000_000))],
  // Data descriptors: the local sizes are 0, so only the central size is false.
  [
    "a data descriptor and a false unpacked size in a short ZIP64 field",
    changed({ descriptor: true, centralExtra: unpacked7 }),
  ],
  [
    "a data descriptor and a false compressed size in a short ZIP64 field",
    changed({ descriptor: true, centralExtra: compressed7 }),
  ],
  [
    "a data descriptor and a false 32-bit unpacked size",
    changed({ descriptor: true, centralSizes: { usz: 7 } }),
  ],
  [
    "a data descriptor and a false 32-bit compressed size",
    changed({ descriptor: true, centralSizes: { csz: 7 } }),
  ],
  [
    "a data descriptor and a compressed size past the end of the file",
    changed({ descriptor: true, centralSizes: { csz: 1_000_000 } }),
  ],
  // The same 4-byte ZIP64 field in both headers, so the headers agree.
  [
    "the same false size in a 4-byte ZIP64 field in both headers",
    changed({ localExtra: unpacked7, centralExtra: unpacked7 }),
  ],
  [
    "1,000,000,000 bytes in a 4-byte ZIP64 field in both headers",
    changed({ localExtra: billion, centralExtra: billion }),
  ],
  ["a corrupted deflate stream", changed({ compressed: reserved })],
  ["a deflate stream that is cut short", changed({ compressed: stream.subarray(0, -4) })],
  [
    "bytes after the compressed data",
    changed({ compressed: Buffer.concat([stream, Buffer.from("extra")]) }),
  ],
  ["one byte more than the declared size", changed(declaring(content.length - 1))],
  ["one byte less than the declared size", changed(declaring(content.length + 1))],
  ["a stored entry with a false unpacked size", changed({ method: 0, ...declaring(7) })],
];

describe("ADR-0029 §2 rule 7 on upload", () => {
  it.each(cases)("%s -> 422, nothing stored", async (_case, file) => {
    const { first, createSource, upload, imports, rows } = await setup();
    const response = await upload(first, await createSource(first), buildZip(file));

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: "IMPORT_FILE_UNREADABLE" });
    expect(validatesAgainst("Error", response.body)).toBe(true);
    expect(XLSX.read).not.toHaveBeenCalled();
    expect(await imports.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(0);
  });
});
