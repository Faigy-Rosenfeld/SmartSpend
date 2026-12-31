// ADR-0029 §1 (unpacked-size limit) and §3 (read options) through POST /api/v1/imports: §7 tests 1
// to 3, 11 to 13, 19 and 20. Every file is synthetic and built here (ADR-0003).

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { MAX_FILE_BYTES } from "../../src/import/upload.js";
import { validatesAgainst } from "../helpers/contract.js";
import { inProcessParser } from "../helpers/parser.js";
import { HEADERS, tx, workbookBuffer } from "../import/isracard/helpers.js";
import {
  buildZip,
  entriesOf,
  exportEntries,
  type ZipEntry,
} from "../import/isracard/zip-builder.js";
import { useImportsApp, type ImportBody } from "./helpers.js";

vi.mock("xlsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("xlsx")>();
  return { ...actual, read: vi.fn(actual.read) };
});

// In this process, where the mock of the library applies.
const setup = useImportsApp({ fileParser: inProcessParser });

beforeEach(() => {
  vi.mocked(XLSX.read).mockClear();
});

const LIMIT = 20_000_000;
const entries = exportEntries();
const bytesOf = (list: ZipEntry[]): number =>
  list.reduce((sum, entry) => sum + Buffer.from(entry.data ?? "").length, 0);

/** An unused entry of zero bytes: it compresses well, so the upload stays small. */
const filler = (size: number, name = "unused/filler"): ZipEntry => ({
  name,
  data: Buffer.alloc(size),
});

/** The export with one unused entry, `total` unpacked bytes in all. */
const unpackingTo = (total: number): ZipEntry[] => [...entries, filler(total - bytesOf(entries))];

async function send(file: Buffer) {
  expect(file.length).toBeLessThan(MAX_FILE_BYTES);
  const harness = await setup();
  const { first, createSource, upload } = harness;
  const response = await upload(first, await createSource(first), file);
  return { ...harness, response };
}

async function expectRejected(file: Buffer, code = "IMPORT_FILE_UNREADABLE") {
  const { response, imports, rows } = await send(file);
  expect(response.status).toBe(422);
  expect(response.body).toMatchObject({ code });
  expect(validatesAgainst("Error", response.body)).toBe(true);
  expect(await imports.countDocuments()).toBe(0);
  expect(await rows.countDocuments()).toBe(0);
}

async function expectAccepted(file: Buffer): Promise<ImportBody> {
  const { response } = await send(file);
  expect(response.status).toBe(201);
  return response.body;
}

describe("the unpacked-size limit of 20,000,000 bytes", () => {
  it("rejects a total of one byte over it, without calling the library", async () => {
    const list = unpackingTo(LIMIT + 1);
    expect(bytesOf(list)).toBe(LIMIT + 1);
    await expectRejected(buildZip(list));
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  it("accepts a total of exactly the limit", async () => {
    const list = unpackingTo(LIMIT);
    expect(bytesOf(list)).toBe(LIMIT);
    const body = await expectAccepted(buildZip(list));
    expect(body.counts).toMatchObject({ accepted: 1 });
  });

  it("adds up entries that are each under the limit", async () => {
    const parts = [1, 2, 3, 4].map((n) => filler(6_000_000, `unused/${n}`));
    await expectRejected(buildZip([...entries, ...parts]));
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  it("reports a macro file over the limit as a macro file", async () => {
    const macro = { name: "xl/vbaProject.bin", data: "invented" };
    await expectRejected(buildZip([...unpackingTo(LIMIT + 1), macro]), "IMPORT_MACRO_ENABLED_FILE");
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  it("rejects 60,000 rows over the limit for size, not for the row count", async () => {
    const rows = Array.from({ length: 60_000 }, (_, i) =>
      tx("02.01.00", "sample shop ".repeat(6), 5, { voucher: `${i + 1}` }),
    );
    const list = entriesOf(workbookBuffer({ rows }));
    expect(bytesOf(list)).toBeGreaterThan(LIMIT);
    await expectRejected(buildZip(list));
    expect(XLSX.read).not.toHaveBeenCalled();
  }, 120_000);
});

describe("a worksheet that claims 20,000,000 rows", () => {
  const sheet = "xl/worksheets/sheet1.xml";
  const withSheet = (change: (xml: string) => string): ZipEntry[] =>
    entries.map((entry) => {
      if (entry.name !== sheet) return entry;
      const xml = String(entry.data);
      const result = change(xml);
      expect(result).not.toBe(xml);
      return { ...entry, data: result };
    });
  const byRange = (xml: string): string =>
    xml.replace(/<dimension ref="[^"]*"\/>/, '<dimension ref="A1:H20000000"/>');
  const byAddress = (xml: string): string =>
    xml.replace(
      "</sheetData>",
      '<row r="20000000"><c r="A20000000" t="str"><v>x</v></c></row></sheetData>',
    );

  it.each([
    ["its range", byRange],
    ["a cell address", byAddress],
  ])("by %s still gives its valid rows", async (_case, change) => {
    const file = buildZip(withSheet(change));
    const started = Date.now();
    const body = await expectAccepted(file);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(body.counts).toMatchObject({ totalRows: 1, accepted: 1 });
  });
});

describe("a worksheet whose part is missing", () => {
  /** A workbook with these sheets, packed again without the part of the first one. */
  const withoutFirstPart = (...names: string[]): Buffer => {
    const workbook = XLSX.utils.book_new();
    for (const name of names) {
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([HEADERS]), name);
    }
    const file = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
    const all = entriesOf(file);
    const rest = all.filter((entry) => entry.name !== "xl/worksheets/sheet1.xml");
    expect(rest).toHaveLength(all.length - 1);
    return buildZip(rest);
  };

  it("as the only sheet gives IMPORT_FILE_UNREADABLE", async () => {
    await expectRejected(withoutFirstPart("Other"));
  });

  it("for the transactions sheet, beside a readable one, gives IMPORT_UNSUPPORTED_TEMPLATE", async () => {
    await expectRejected(withoutFirstPart("פירוט עסקאות", "Other"), "IMPORT_UNSUPPORTED_TEMPLATE");
  });
});
