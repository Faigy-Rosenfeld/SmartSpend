// Check order steps 1-3 (AC-S1-10.5/.6/.7/.9/.10, ADR-0021 §1). XLSX.read is wrapped in a spy.

import { beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import { ImportFileError } from "../../../src/import/adapter.js";
import { isracardAdapter } from "../../../src/import/templates/isracard/index.js";
import { fixtureBytes, HEADERS, tx, workbookBuffer, zip } from "./helpers.js";

// The library adds defaults to the options object it receives, so a copy is taken at call time.
const optionsSeen = vi.hoisted(() => [] as unknown[]);
vi.mock("xlsx", async (importOriginal) => {
  const actual = await importOriginal<typeof import("xlsx")>();
  const read = vi.fn(
    (data: Parameters<typeof actual.read>[0], options?: import("xlsx").ParsingOptions) => {
      optionsSeen.push({ ...options });
      return actual.read(data, options);
    },
  );
  return { ...actual, read };
});

function codeOf(file: Buffer): string | undefined {
  try {
    isracardAdapter.parse(file);
  } catch (error) {
    expect(error).toBeInstanceOf(ImportFileError);
    return (error as ImportFileError).code;
  }
  return undefined;
}

beforeEach(() => {
  vi.mocked(XLSX.read).mockClear();
  optionsSeen.length = 0;
});

describe("step 1: magic bytes, decided from content before the library is called", () => {
  const notZip: [string, Buffer][] = [
    ["a text file named .xlsx", Buffer.from("this is plain text, not a workbook\n")],
    ["a CSV", Buffer.from("date,merchant,amount\n2000-01-02,Example,5\n")],
    ["an OLE2 .xls", Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0])],
    ["an empty buffer", Buffer.alloc(0)],
    ["three bytes", Buffer.from([0x50, 0x4b, 0x03])],
  ];
  it.each(notZip)("%s -> IMPORT_UNSUPPORTED_TEMPLATE without calling XLSX.read", (_name, bytes) => {
    expect(codeOf(bytes)).toBe("IMPORT_UNSUPPORTED_TEMPLATE");
    expect(isracardAdapter.detect(bytes)).toBe(false);
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  it("a macro-enabled workbook (xl/vbaProject.bin in the ZIP), whatever its name -> IMPORT_MACRO_ENABLED_FILE", () => {
    const macro = zip({ "[Content_Types].xml": "<Types/>", "xl/vbaProject.bin": "invented" });
    expect(codeOf(macro)).toBe("IMPORT_MACRO_ENABLED_FILE");
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  it("a ZIP without a vbaProject entry is not a macro file", () => {
    expect(codeOf(zip({ "notes/vbaProject.bin.txt": "x", "a.txt": "y" }))).not.toBe(
      "IMPORT_MACRO_ENABLED_FILE",
    );
  });
});

describe("step 2: unreadable", () => {
  it("corrupted-file.xlsx (ZIP signature, invalid archive) -> IMPORT_FILE_UNREADABLE", () => {
    expect(codeOf(fixtureBytes("corrupted-file"))).toBe("IMPORT_FILE_UNREADABLE");
    expect(XLSX.read).not.toHaveBeenCalled();
  });

  it("a workbook with no worksheet -> IMPORT_FILE_UNREADABLE", () => {
    const empty = zip({
      "[Content_Types].xml":
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/></Types>',
      "_rels/.rels":
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      "xl/workbook.xml":
        '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets/></workbook>',
    });
    expect(codeOf(empty)).toBe("IMPORT_FILE_UNREADABLE");
  });

  it("the library message is neither returned nor logged", () => {
    const secret = "SECRET-CELL-CONTENT-123";
    vi.mocked(XLSX.read).mockImplementationOnce(() => {
      throw new Error(secret);
    });
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined),
    );
    let thrown: unknown;
    try {
      isracardAdapter.parse(fixtureBytes("normal-month"));
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ImportFileError);
    const error = thrown as ImportFileError;
    expect(error.code).toBe("IMPORT_FILE_UNREADABLE");
    expect(JSON.stringify(error) + error.message + String(error.stack)).not.toContain(secret);
    expect(error.cause).toBeUndefined();
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    spies.forEach((spy) => spy.mockRestore());
  });
});

describe("step 3: template detection", () => {
  it("other-company.xlsx -> IMPORT_UNSUPPORTED_TEMPLATE", () => {
    expect(codeOf(fixtureBytes("other-company"))).toBe("IMPORT_UNSUPPORTED_TEMPLATE");
    expect(isracardAdapter.detect(fixtureBytes("other-company"))).toBe(false);
  });

  it("a renamed worksheet -> IMPORT_UNSUPPORTED_TEMPLATE", () => {
    const file = workbookBuffer({ sheetName: "Sheet1", rows: [tx("02.01.00", "חנות", 5)] });
    expect(codeOf(file)).toBe("IMPORT_UNSUPPORTED_TEMPLATE");
  });

  it("a missing header row -> IMPORT_UNSUPPORTED_TEMPLATE", () => {
    const file = workbookBuffer({
      headers: HEADERS.map(() => ""),
      rows: [tx("02.01.00", "חנות", 5)],
    });
    expect(codeOf(file)).toBe("IMPORT_UNSUPPORTED_TEMPLATE");
  });

  it.each(HEADERS.map((_h, i) => i))(
    "one changed header text (column %i) -> IMPORT_UNSUPPORTED_TEMPLATE",
    (i) => {
      const headers = HEADERS.map((h, c) => (c === i ? `${h} x` : h));
      expect(codeOf(workbookBuffer({ headers }))).toBe("IMPORT_UNSUPPORTED_TEMPLATE");
    },
  );

  it("matches the worksheet name and headers after trimming and stripping direction marks", () => {
    const headers = HEADERS.map((h, c) => (c === 0 ? `\u202b ${h}\u202c ` : h));
    const file = workbookBuffer({ headers, rows: [tx("02.01.00", "חנות", 5)] });
    expect(isracardAdapter.detect(file)).toBe(true);
    expect(isracardAdapter.parse(file).counts.totalRows).toBe(1);
  });

  it("the template check runs before the C2/H6 checks", () => {
    const file = workbookBuffer({ c2: "", h6: "", headers: HEADERS.map(() => "") });
    expect(codeOf(file)).toBe("IMPORT_UNSUPPORTED_TEMPLATE");
  });

  it("detect is true for a valid export and never throws", () => {
    expect(isracardAdapter.detect(fixtureBytes("normal-month"))).toBe(true);
    expect(isracardAdapter.detect(fixtureBytes("corrupted-file"))).toBe(false);
  });
});

describe("reading rules (AC-S1-10.9)", () => {
  it("calls XLSX.read on the buffer with the ADR-0020 and ADR-0029 options", () => {
    isracardAdapter.parse(fixtureBytes("normal-month"));
    expect(Buffer.isBuffer(vi.mocked(XLSX.read).mock.calls[0]?.[0])).toBe(true);
    expect(optionsSeen).toEqual([
      {
        type: "buffer",
        cellFormula: false,
        cellHTML: false,
        cellStyles: false,
        cellDates: false,
        bookVBA: false,
        sheetStubs: false,
        cellText: false,
        sheetRows: 1048576,
      },
    ]);
  });
});
