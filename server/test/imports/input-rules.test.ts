// ADR-0029 §7 tests 6 to 9 and 19 (more than 200 entries) through POST /api/v1/imports: the status
// and code, XLSX.read not called and nothing stored for a rejected file. Synthetic files only.

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { validatesAgainst } from "../helpers/contract.js";
import { inProcessParser } from "../helpers/parser.js";
import { buildZip, exportEntries, paddedExport } from "../import/isracard/zip-builder.js";
import { useImportsApp } from "./helpers.js";

vi.mock("xlsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("xlsx")>();
  return { ...actual, read: vi.fn(actual.read) };
});

// In this process, where the mock of the library applies.
const setup = useImportsApp({ fileParser: inProcessParser });

beforeEach(() => {
  vi.mocked(XLSX.read).mockClear();
});

const macro = { name: "xl/vbaProject.bin", data: "invented" };
const entries = exportEntries();
const differentName = entries.map((e, i) => (i === 0 ? { ...e, centralName: "other.xml" } : e));

const rejected: [string, () => Buffer, string][] = [
  ["201 entries", () => buildZip(paddedExport(201)), "IMPORT_FILE_UNREADABLE"],
  [
    "an OpenDocument ZIP",
    () => buildZip([{ name: "META-INF/manifest.xml" }]),
    "IMPORT_UNSUPPORTED_TEMPLATE",
  ],
  ...["META-INF\\", "Root Entry/META-INF/", "/META-INF/", "META-INF//"].map(
    (prefix): [string, () => Buffer, string] => [
      `an OpenDocument manifest under ${prefix}`,
      () => buildZip([{ name: `${prefix}manifest.xml` }]),
      "IMPORT_UNSUPPORTED_TEMPLATE",
    ],
  ),
  ["a local name unlike the central one", () => buildZip(differentName), "IMPORT_FILE_UNREADABLE"],
  [
    "two entries with the same normalized name",
    () => buildZip([...entries, { name: "/[content_types].xml" }]),
    "IMPORT_FILE_UNREADABLE",
  ],
  [
    "only a nested Index.zip",
    () => buildZip([{ name: "Index.zip", data: "invented" }]),
    "IMPORT_FILE_UNREADABLE",
  ],
  [
    "a macro and more than 200 entries",
    () => buildZip([...paddedExport(201), macro]),
    "IMPORT_MACRO_ENABLED_FILE",
  ],
  [
    "a macro that only the count at offset 8 covers",
    () => buildZip([...entries, macro], { total: entries.length }),
    "IMPORT_MACRO_ENABLED_FILE",
  ],
];

describe("ADR-0029 §2 input rules on upload", () => {
  it.each(rejected)("%s -> 422, nothing stored", async (_case, file, code) => {
    const { first, createSource, upload, imports, rows } = await setup();
    const response = await upload(first, await createSource(first), file());

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code });
    expect(validatesAgainst("Error", response.body)).toBe(true);
    expect(XLSX.read).not.toHaveBeenCalled();
    expect(await imports.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(0);
  });

  it.each([
    ["200 entries", () => paddedExport(200)],
    ["data descriptors", () => entries.map((e) => ({ ...e, descriptor: true }))],
    ["ZIP64 size fields", () => entries.map((e) => ({ ...e, zip64: true }))],
  ])("a valid export with %s -> 201", async (_case, file) => {
    const { first, createSource, upload } = await setup();
    const response = await upload(first, await createSource(first), buildZip(file()));

    expect(response.status).toBe(201);
    expect(response.body.counts).toMatchObject({ accepted: 1 });
  });
});
