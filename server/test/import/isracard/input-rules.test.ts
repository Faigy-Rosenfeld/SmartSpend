// ZIP input rules 1 to 6 (S1-47, ADR-0029 §2, Spec 02 AC-02.9). XLSX.read is wrapped in a spy; a
// rejected file must never reach it. Every file is synthetic and built here (ADR-0003).

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { ImportFileError } from "../../../src/import/adapter.js";
import { isracardAdapter } from "../../../src/import/templates/isracard/index.js";
import { buildZip, exportEntries, paddedExport, type ZipEntry } from "./zip-builder.js";

vi.mock("xlsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("xlsx")>();
  return { ...actual, read: vi.fn(actual.read) };
});

beforeEach(() => {
  vi.mocked(XLSX.read).mockClear();
});

/** The error code of a rejected file, after checking the library was not called. */
function rejection(file: Buffer): string {
  try {
    isracardAdapter.parse(file);
  } catch (error) {
    expect(error).toBeInstanceOf(ImportFileError);
    expect(XLSX.read).not.toHaveBeenCalled();
    return (error as ImportFileError).code;
  }
  throw new Error("the file was accepted");
}

const accepted = (entries: ZipEntry[]): number =>
  isracardAdapter.parse(buildZip(entries)).counts.accepted;

/** The export with one change to its first entry. */
const changed = (change: Partial<ZipEntry>): ZipEntry[] =>
  exportEntries().map((entry, i) => (i === 0 ? { ...entry, ...change } : entry));

const macro: ZipEntry = { name: "xl/vbaProject.bin", data: "invented" };
const manifest: ZipEntry = { name: "META-INF/manifest.xml", data: "<manifest/>" };

describe("rule 1: the macro check comes first", () => {
  it.each([
    "xl/vbaProject.bin",
    "XL\\VBAPROJECT.BIN",
    "/xl/vbaProject.bin",
    "xl//vbaProject.bin",
    "Root Entry/xl/vbaProject.bin",
  ])("finds an entry named %s", (name) => {
    expect(rejection(buildZip([...exportEntries(), { name }]))).toBe("IMPORT_MACRO_ENABLED_FILE");
  });

  it.each([
    ["only the local header", { name: macro.name, centralName: "xl/other.bin" }],
    ["only the central header", { name: "xl/other.bin", centralName: macro.name }],
    ["an entry with a bad central signature", { ...macro, badSignature: "central" as const }],
  ])("finds a macro named in %s", (_case, entry) => {
    expect(rejection(buildZip([entry, ...exportEntries()]))).toBe("IMPORT_MACRO_ENABLED_FILE");
  });

  it("finds a macro after an entry with a bad central signature", () => {
    const file = buildZip([...changed({ badSignature: "central" }), macro]);
    expect(rejection(file)).toBe("IMPORT_MACRO_ENABLED_FILE");
  });

  it("wins over more than 200 entries", () => {
    expect(rejection(buildZip([...paddedExport(201), macro]))).toBe("IMPORT_MACRO_ENABLED_FILE");
  });

  // SheetJS reads the count at offset 8 of the end record, so a smaller count at offset 10 must not
  // hide an entry.
  it.each([
    ["offset 10 is the smaller count", { total: exportEntries().length }],
    ["offset 8 is the smaller count", { onDisk: exportEntries().length }],
  ])("finds a macro when the two entry counts differ: %s", (_case, counts) => {
    const file = buildZip([...exportEntries(), macro], counts);
    expect(rejection(file)).toBe("IMPORT_MACRO_ENABLED_FILE");
  });
});

describe("rule 2: at most 200 entries", () => {
  it("accepts a valid export with 200 entries", () => {
    expect(paddedExport(200)).toHaveLength(200);
    expect(accepted(paddedExport(200))).toBe(1);
  });

  it("rejects 201 entries with IMPORT_FILE_UNREADABLE", () => {
    expect(rejection(buildZip(paddedExport(201)))).toBe("IMPORT_FILE_UNREADABLE");
  });

  it("counts the entries SheetJS would read when offset 10 says fewer", () => {
    const file = buildZip(paddedExport(201), { total: 10 });
    expect(rejection(file)).toBe("IMPORT_FILE_UNREADABLE");
  });
});

describe("rule 3: a complete directory and headers that agree", () => {
  const entries = exportEntries();
  const size = Buffer.from(entries[0]?.data ?? "").length;

  it.each<[string, Partial<ZipEntry>]>([
    ["another name", { centralName: "other.xml" }],
    ["another method", { centralMethod: 0 }],
    ["another compressed size", { centralSizes: { csz: 1 } }],
    ["another unpacked size", { centralSizes: { usz: size + 1 } }],
    ["another local unpacked size", { localSizes: { usz: size + 1 } }],
    ["a local size of 0 without a data descriptor", { localSizes: { csz: 0, usz: 0 } }],
    ["a wrong local size with a data descriptor", { descriptor: true, localSizes: { usz: 1 } }],
    ["another ZIP64 size", { zip64: true, centralSizes: { usz: size + 1 } }],
    ["encryption in the local header", { localFlags: 1, centralFlags: 0 }],
    ["encryption in the central header", { centralFlags: 0x40 }],
    ["method 12", { method: 12 }],
    ["a bad central signature", { badSignature: "central" }],
  ])("rejects an entry with %s", (_case, change) => {
    expect(rejection(buildZip(changed(change)))).toBe("IMPORT_FILE_UNREADABLE");
  });

  // Not the first entry: without its signature the file would not be a ZIP at all.
  it("rejects an entry with a bad local signature", () => {
    const later = entries.map((e, i) => (i === 1 ? { ...e, badSignature: "local" as const } : e));
    expect(rejection(buildZip(later))).toBe("IMPORT_FILE_UNREADABLE");
  });

  it.each([
    ["two counts that differ", { total: entries.length - 1 }],
    ["more entries counted than listed", { onDisk: entries.length + 1, total: entries.length + 1 }],
  ])("rejects %s", (_case, counts) => {
    expect(rejection(buildZip(entries, counts))).toBe("IMPORT_FILE_UNREADABLE");
  });

  it("rejects a file without an end record, and one cut inside it", () => {
    const file = buildZip(entries);
    expect(rejection(file.subarray(0, file.length - 22))).toBe("IMPORT_FILE_UNREADABLE");
    expect(rejection(file.subarray(0, file.length - 1))).toBe("IMPORT_FILE_UNREADABLE");
  });

  it("uses the last end record signature, as SheetJS does", () => {
    const file = Buffer.concat([buildZip(entries), Buffer.from([0x50, 0x4b, 0x05, 0x06])]);
    expect(rejection(file)).toBe("IMPORT_FILE_UNREADABLE");
  });

  it.each<[string, Partial<ZipEntry>]>([
    ["data descriptors", { descriptor: true }],
    ["ZIP64 size fields", { zip64: true }],
    ["stored entries", { method: 0 }],
  ])("accepts a valid export with %s", (_case, change) => {
    expect(accepted(entries.map((entry) => ({ ...entry, ...change })))).toBe(1);
  });
});

// SheetJS reads a ZIP64 value even when the field is too short for it, missing bytes as zero.
describe("rule 3: a short ZIP64 extra field is read as SheetJS reads it", () => {
  /** A ZIP64 extra field holding only these bytes. */
  const short = (...bytes: number[]): Buffer => Buffer.from([1, 0, bytes.length, 0, ...bytes]);
  const unpacked = short(7, 0, 0, 0);
  const compressed = short(0, 0, 0, 0, 0, 0, 0, 0, 7, 0, 0, 0);

  it.each<[string, Partial<ZipEntry>]>([
    ["4 bytes in the central header only", { centralExtra: unpacked }],
    ["4 bytes in the local header only", { localExtra: unpacked }],
    ["a short second value in the central header only", { centralExtra: compressed }],
    ["a short second value in the local header only", { localExtra: compressed }],
  ])("rejects %s", (_case, change) => {
    expect(rejection(buildZip(changed(change)))).toBe("IMPORT_FILE_UNREADABLE");
  });
});

describe("rule 4: no two entries with the same normalized name", () => {
  it.each([
    "[Content_Types].xml",
    "[CONTENT_TYPES].XML",
    "/[Content_Types].xml",
    "Root Entry/[Content_Types].xml",
    "xl\\workbook.xml",
    "xl//workbook.xml",
  ])("rejects a second entry named %s", (name) => {
    expect(rejection(buildZip([...exportEntries(), { name }]))).toBe("IMPORT_FILE_UNREADABLE");
  });

  it("comes before the OpenDocument rule", () => {
    expect(rejection(buildZip([manifest, manifest]))).toBe("IMPORT_FILE_UNREADABLE");
  });
});

describe("rule 5: only .xlsx", () => {
  it.each([
    "META-INF/manifest.xml",
    "meta-inf/MANIFEST.XML",
    "META-INF\\manifest.xml",
    "Root Entry/META-INF/manifest.xml",
    "/META-INF/manifest.xml",
    "META-INF//manifest.xml",
    "objectdata.xml",
    "Index/Document.iwa",
  ])("rejects a ZIP with %s, with or without [Content_Types].xml", (name) => {
    expect(rejection(buildZip([{ name }, { name: "content.xml" }]))).toBe(
      "IMPORT_UNSUPPORTED_TEMPLATE",
    );
    expect(rejection(buildZip([...exportEntries(), { name }]))).toBe("IMPORT_UNSUPPORTED_TEMPLATE");
  });
});

describe("rule 6: [Content_Types].xml is required", () => {
  it("rejects a ZIP whose contents are in a nested Index.zip", () => {
    const nested = { name: "Index.zip", data: buildZip([{ name: "Index/Document.iwa" }]) };
    expect(rejection(buildZip([nested]))).toBe("IMPORT_FILE_UNREADABLE");
  });

  it("rejects an export without it", () => {
    const rest = exportEntries().filter((entry) => entry.name !== "[Content_Types].xml");
    expect(rejection(buildZip(rest))).toBe("IMPORT_FILE_UNREADABLE");
  });
});
