// Checks the committed Isracard fixtures (S1-02, ADR-0020 §4, ADR-0003, ADR-0014):
//  - every committed fixture matches what generate.ts produces now (cell by cell for .xlsx, byte for
//    byte for non-Excel files), so a stale or hand-edited fixture fails the build;
//  - every fixture has a hand-written `<name>.expected.json`, and the expected files are consistent
//    with the workbook and with each other (counts, signs, dates, totals, no card data).
// The expected files are never produced by the generator; this test only reads them.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { buildFixtures } from "./generate.js";

const dir = fileURLToPath(new URL(".", import.meta.url));
const fixtures = buildFixtures();
const scenarios = fixtures.map((f) => f.name.replace(/\.xlsx$/, ""));

// ---------------------------------------------------------------------------------------------
// Workbook description (what is compared)
// ---------------------------------------------------------------------------------------------

interface CellInfo {
  t: string;
  v: string | number | boolean | undefined;
  z: string | undefined;
}
interface SheetInfo {
  ref: string | undefined;
  merges: string[];
  cells: Record<string, CellInfo>;
}
interface WorkbookInfo {
  sheetNames: string[];
  sheets: Record<string, SheetInfo>;
}

function readWorkbook(data: Buffer): XLSX.WorkBook {
  return XLSX.read(data, {
    type: "buffer",
    cellNF: true,
    cellFormula: false,
    cellHTML: false,
    cellStyles: false,
    cellDates: false,
    bookVBA: false,
    sheetStubs: false,
  });
}

function describeWorkbook(wb: XLSX.WorkBook): WorkbookInfo {
  const sheets: Record<string, SheetInfo> = {};
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    if (ws === undefined) throw new Error(`missing sheet ${name}`);
    const cells: Record<string, CellInfo> = {};
    for (const addr of Object.keys(ws).filter((k) => !k.startsWith("!"))) {
      const cell = ws[addr] as XLSX.CellObject;
      const v = cell.v instanceof Date ? cell.v.toISOString() : cell.v;
      cells[addr] = { t: cell.t, v, z: cell.t === "n" && cell.z !== undefined ? String(cell.z) : undefined };
    }
    sheets[name] = {
      ref: ws["!ref"],
      merges: (ws["!merges"] ?? []).map((m) => XLSX.utils.encode_range(m)).sort(),
      cells,
    };
  }
  return { sheetNames: wb.SheetNames, sheets };
}

const committed = (name: string): Buffer => readFileSync(join(dir, name));
const expectedOf = (scenario: string): Expected =>
  JSON.parse(readFileSync(join(dir, `${scenario}.expected.json`), "utf8")) as Expected;

// ---------------------------------------------------------------------------------------------
// Fixture files match the generator
// ---------------------------------------------------------------------------------------------

describe("committed fixture files", () => {
  it("are exactly the files generate.ts produces, each with an expected.json", () => {
    const files = readdirSync(dir);
    expect(files.filter((f) => /\.(xlsx|xls|csv)$/.test(f)).sort()).toEqual(
      fixtures.map((f) => f.name).sort(),
    );
    expect(files.filter((f) => f.endsWith(".expected.json")).sort()).toEqual(
      scenarios.map((s) => `${s}.expected.json`).sort(),
    );
  });

  it("use lowercase kebab-case names that do not follow the Isracard export name pattern", () => {
    for (const s of scenarios) {
      expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(s).not.toMatch(/^\d{4}_\d{2}_\d{4}$/);
    }
  });

  for (const fixture of fixtures) {
    it(`${fixture.name} matches the regenerated fixture`, () => {
      const file = committed(fixture.name);
      if (fixture.kind === "binary") {
        expect(file.equals(fixture.data)).toBe(true);
      } else {
        expect(describeWorkbook(readWorkbook(file))).toEqual(
          describeWorkbook(readWorkbook(fixture.data)),
        );
      }
    });
  }

  it("the comparison fails for a changed cell, a changed number format and a changed merge", () => {
    const fixture = fixtures.find((f) => f.name === "normal-month.xlsx");
    if (fixture === undefined) throw new Error("normal-month fixture missing");
    const original = describeWorkbook(readWorkbook(fixture.data));

    const edit = (change: (ws: XLSX.WorkSheet) => void): WorkbookInfo => {
      const wb = readWorkbook(fixture.data);
      const ws = wb.Sheets[wb.SheetNames[0] as string] as XLSX.WorkSheet;
      change(ws);
      return describeWorkbook(readWorkbook(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer));
    };

    expect(edit((ws) => ((ws["A11"] as XLSX.CellObject).v = "03.01.00"))).not.toEqual(original);
    expect(edit((ws) => ((ws["C11"] as XLSX.CellObject).v = 51))).not.toEqual(original);
    expect(edit((ws) => ((ws["C11"] as XLSX.CellObject).z = "0.0"))).not.toEqual(original);
    expect(edit((ws) => ((ws["!merges"] as XLSX.Range[]).length = 1))).not.toEqual(original);
  });
});

// ---------------------------------------------------------------------------------------------
// Workbook structure (TEMPLATE.md) of every Isracard-shaped fixture
// ---------------------------------------------------------------------------------------------

const HEADERS = [
  "תאריך רכישה",
  "שם בית עסק",
  "סכום עסקה",
  "מטבע עסקה",
  "סכום חיוב",
  "מטבע חיוב",
  "מס' שובר",
  "פירוט נוסף",
];
const MONTHS = [
  "ינואר",
  "פברואר",
  "מרץ",
  "אפריל",
  "מאי",
  "יוני",
  "יולי",
  "אוגוסט",
  "ספטמבר",
  "אוקטובר",
  "נובמבר",
  "דצמבר",
];
const NOT_ISRACARD_SHAPED = ["other-company", "corrupted-file"];
const isracardShaped = scenarios.filter((s) => !NOT_ISRACARD_SHAPED.includes(s));

function sheetOf(scenario: string): XLSX.WorkSheet {
  const wb = readWorkbook(committed(`${scenario}.xlsx`));
  return wb.Sheets[wb.SheetNames[0] as string] as XLSX.WorkSheet;
}

function cellAt(ws: XLSX.WorkSheet, row: number, col: number): XLSX.CellObject | undefined {
  return ws[XLSX.utils.encode_cell({ r: row - 1, c: col })] as XLSX.CellObject | undefined;
}

function text(ws: XLSX.WorkSheet, row: number, col: number): string {
  const cell = cellAt(ws, row, col);
  return cell === undefined || cell.v === undefined ? "" : String(cell.v);
}

/** Row numbers of the first section's transaction rows: after the header row, before the total. */
function transactionRows(ws: XLSX.WorkSheet): { header: number; rows: number[]; total: number } {
  const lastRow = XLSX.utils.decode_range(ws["!ref"] as string).e.r + 1;
  let header = 0;
  for (let r = 1; r <= lastRow && header === 0; r++) {
    if (HEADERS.every((h, c) => text(ws, r, c) === h)) header = r;
  }
  expect(header).toBeGreaterThan(0);
  const rows: number[] = [];
  let r = header + 1;
  while (r <= lastRow && !text(ws, r, 1).startsWith('סה"כ')) rows.push(r++);
  return { header, rows, total: r };
}

/** Integer agorot of an amount cell, rounded half away from zero on the shortest decimal text. */
function agorot(cell: XLSX.CellObject): number {
  const raw = typeof cell.v === "number" ? String(cell.v) : String(cell.v).replace(/,/g, "");
  expect(raw).toMatch(/^-?\d+(\.\d+)?$/);
  const negative = raw.startsWith("-");
  const [whole = "0", frac = ""] = raw.replace("-", "").split(".");
  const cents = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  const up = Number((frac + "00").charAt(2)) >= 5 ? 1 : 0;
  const value = cents + up;
  return negative ? -value : value;
}

describe("Isracard-shaped fixtures follow TEMPLATE.md", () => {
  for (const scenario of isracardShaped) {
    it(`${scenario}: worksheet, headers, section header, total row and cell types`, () => {
      const wb = readWorkbook(committed(`${scenario}.xlsx`));
      expect(wb.SheetNames).toEqual(["פירוט עסקאות"]);
      const ws = sheetOf(scenario);
      expect(ws["!ref"]).toMatch(/^A1:H\d+$/);
      expect(text(ws, 2, 0)).toBe("פירוט עסקאות");
      expect(text(ws, 9, 0)).toBe("עסקאות למועד חיוב");

      const { rows, total } = transactionRows(ws);
      expect(text(ws, total, 1)).toBe('סה"כ לחיוב החודש בכרטיס בש"ח');
      expect(text(ws, total, 5)).toBe("₪");
      expect(cellAt(ws, total, 4)?.t).toBe("n");
      expect(cellAt(ws, total, 4)?.z).toBe("#,##0.00");
      expect(text(ws, 5, 0)).toMatch(/^‫.* - 0000‬$/);

      for (const r of rows) {
        expect(text(ws, r, 0)).toMatch(/^\d{2}\.\d{2}\.\d{2}$/);
        expect(cellAt(ws, r, 0)?.t).toBe("s");
        expect(cellAt(ws, r, 6)?.t).toBe("s");
        expect(text(ws, r, 6)).toMatch(/^(\d{9})?$/);
        for (const col of [2, 4]) {
          const cell = cellAt(ws, r, col) as XLSX.CellObject;
          if (cell.t === "n") expect(cell.z).toBe("#,##0.00");
        }
      }
    });
  }

  it("amount-precision has numeric cells and a plain-text amount cell; amount-invalid-text an invalid one", () => {
    const precision = sheetOf("amount-precision");
    const numeric = [12.3, 0.1, 50, 0.125, -0.125, 12.345];
    numeric.forEach((value, i) => {
      expect(cellAt(precision, 11 + i, 4)).toMatchObject({ t: "n", v: value });
      expect(cellAt(precision, 11 + i, 2)).toMatchObject({ t: "n", v: value });
    });
    expect(cellAt(precision, 17, 4)).toMatchObject({ t: "s", v: "1,234.50" });
    expect(cellAt(sheetOf("amount-invalid-text"), 12, 4)).toMatchObject({ t: "s", v: "n/a" });
  });

  it("installment fixtures: one voucher, installments 1, 2, 3 with the last-installment line", () => {
    const h = (scenario: string) => text(sheetOf(scenario), 11, 7);
    expect(h("installment-month-1")).toBe("תשלום 1 מתוך 3");
    expect(h("installment-month-2")).toBe("תשלום 2 מתוך 3");
    expect(h("installment-month-3")).toBe("תשלום 3 מתוך 3\nתשלום אחרון");
    expect(h("installment-invalid")).toBe("");
    expect(text(sheetOf("installment-invalid"), 12, 7)).toBe("תשלום 4 מתוך 3");
    for (const s of ["installment-month-1", "installment-month-2", "installment-month-3"]) {
      expect(text(sheetOf(s), 11, 6)).toBe("350250201");
    }
  });

  it("waived-fee row: C > 0, E = 0, H has a trailing space", () => {
    const ws = sheetOf("waived-fee");
    expect(cellAt(ws, 12, 2)).toMatchObject({ t: "n", v: 10 });
    expect(cellAt(ws, 12, 4)).toMatchObject({ t: "n", v: 0 });
    expect(text(ws, 12, 7)).toBe("הנחה ₪10.00 ");
  });

  it("file-rejection fixtures hold the cells their scenario removes or changes", () => {
    expect(text(sheetOf("rejected-missing-h6"), 6, 7)).toBe("");
    expect(text(sheetOf("rejected-missing-c2"), 2, 2)).toBe("");
    expect(text(sheetOf("rejected-month-mismatch"), 2, 2)).toBe("ינואר 2000");
    expect(text(sheetOf("rejected-month-mismatch"), 6, 7)).toBe("לחיוב ב-15.02");
    const headerRows = (s: string) =>
      Array.from({ length: 30 }, (_, i) => i + 1).filter((r) =>
        HEADERS.every((hd, c) => text(sheetOf(s), r, c) === hd),
      );
    expect(headerRows("rejected-two-sections-different-charge-dates")).toHaveLength(2);
    expect(headerRows("rejected-second-section-no-charge-date")).toHaveLength(2);
    const two = sheetOf("rejected-two-sections-different-charge-dates");
    const none = sheetOf("rejected-second-section-no-charge-date");
    const chargeLines = (ws: XLSX.WorkSheet) =>
      Array.from({ length: 30 }, (_, i) => i + 1).filter((r) => /^לחיוב ב-/.test(text(ws, r, 7)));
    expect(chargeLines(two)).toEqual([6, 16]);
    expect(chargeLines(none)).toEqual([6]);
  });

  it("the other-company workbook is not an Isracard export; the corrupted file is not a workbook", () => {
    const wb = readWorkbook(committed("other-company.xlsx"));
    expect(wb.SheetNames).toEqual(["Transactions"]);
    const bytes = committed("corrupted-file.xlsx");
    expect(bytes.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
    expect(() => readWorkbook(bytes)).toThrow();
  });
});

// ---------------------------------------------------------------------------------------------
// expected.json files
// ---------------------------------------------------------------------------------------------

interface ExpectedRow {
  rowNumber: number;
  outcome: "accepted" | "duplicate";
  transactionDate: string;
  purchaseDate: string;
  description: string;
  amountMinor: number;
  currency: string;
  reference?: string;
  originalAmountMinor?: number;
  originalCurrency?: string;
  installmentNumber: number | null;
  installmentCount: number | null;
}
interface Expected {
  scenario: string;
  description: string;
  result: "preview" | "rejected";
  assumed: boolean;
  assumedNote?: string;
  chargeDate?: string;
  importAfter?: string[];
  counts?: { totalRows: number; accepted: number; rejected: number; duplicates: number };
  dateRange?: { from: string; to: string } | null;
  totalRowAgorot?: number;
  rows?: ExpectedRow[];
  rejectedRows?: { rowNumber: number; reason: string }[];
  error?: { code: string; httpStatus: number };
  importRecordCreated?: boolean;
  rowsImported?: number;
}

const ROW_REASONS = [
  "ROW_NON_ILS_CHARGE",
  "ROW_INVALID_DATE",
  "ROW_INVALID_AMOUNT",
  "ROW_MISSING_FIELD",
  "ROW_INVALID_INSTALLMENT",
];
const FILE_ERRORS = ["IMPORT_UNSUPPORTED_TEMPLATE", "IMPORT_FILE_UNREADABLE"];
const previewScenarios = scenarios.filter((s) => expectedOf(s).result === "preview");
const rejectedScenarios = scenarios.filter((s) => expectedOf(s).result === "rejected");

describe("expected.json files", () => {
  it("cover every ADR-0007 / ADR-0018 / Spec 02 AC-02.14 case", () => {
    expect(previewScenarios.sort()).toEqual(
      [
        "normal-month",
        "domestic-and-foreign",
        "refund",
        "non-ils-charge",
        "foreign-currency",
        "identical-rows",
        "normal-month-reimport",
        "installment-month-1",
        "installment-month-2",
        "installment-month-3",
        "installment-month-2-reimport",
        "installment-invalid",
        "waived-fee",
        "amount-precision",
        "amount-invalid-text",
      ].sort(),
    );
    expect(rejectedScenarios.sort()).toEqual(
      [
        "other-company",
        "corrupted-file",
        "rejected-missing-h6",
        "rejected-missing-c2",
        "rejected-month-mismatch",
        "rejected-two-sections-different-charge-dates",
        "rejected-second-section-no-charge-date",
      ].sort(),
    );
  });

  it("name their own scenario and mark the assumed refund, non-ILS and foreign-currency formats", () => {
    for (const s of scenarios) expect(expectedOf(s).scenario).toBe(s);
    expect(expectedOf("refund").assumed).toBe(true);
    expect(expectedOf("non-ils-charge").assumed).toBe(true);
    expect(expectedOf("refund").assumedNote).toMatch(/S1-23/);
    expect(expectedOf("non-ils-charge").assumedNote).toMatch(/S1-23/);
    expect(expectedOf("foreign-currency").assumed).toBe(true);
    expect(expectedOf("foreign-currency").assumedNote).toMatch(/S1-23/);
  });

  it("hold card digits and the cardholder name nowhere", () => {
    for (const s of scenarios) {
      const raw = readFileSync(join(dir, `${s}.expected.json`), "utf8");
      expect(raw).not.toMatch(/(?<!\d)0000(?!\d)/);
      expect(raw).not.toContain("ישראלה");
      expect(raw).not.toContain("כרטיס לדוגמה - ");
      expect(raw).not.toContain("‫");
    }
  });

  for (const scenario of rejectedScenarios) {
    it(`${scenario}: a rejected file holds an error code and status, no rows`, () => {
      const e = expectedOf(scenario);
      expect(FILE_ERRORS).toContain(e.error?.code);
      expect(e.error?.httpStatus).toBe(422);
      expect(e.importRecordCreated).toBe(false);
      expect(e.rowsImported).toBe(0);
      expect(e.rows).toBeUndefined();
      expect(e.counts).toBeUndefined();
      expect(e.error?.code).toBe(
        scenario === "other-company" ? "IMPORT_UNSUPPORTED_TEMPLATE" : "IMPORT_FILE_UNREADABLE",
      );
    });
  }

  for (const scenario of previewScenarios) {
    it(`${scenario}: counts, rows, amounts, dates and total agree with each other and the workbook`, () => {
      const e = expectedOf(scenario);
      const rows = e.rows as ExpectedRow[];
      const rejected = e.rejectedRows as { rowNumber: number; reason: string }[];
      const counts = e.counts as NonNullable<Expected["counts"]>;

      // counts
      expect(counts.accepted).toBe(rows.filter((r) => r.outcome === "accepted").length);
      expect(counts.duplicates).toBe(rows.filter((r) => r.outcome === "duplicate").length);
      expect(counts.rejected).toBe(rejected.length);
      expect(counts.totalRows).toBe(counts.accepted + counts.rejected + counts.duplicates);

      // rejected rows hold only a row number and a reason
      for (const r of rejected) {
        expect(Object.keys(r).sort()).toEqual(["reason", "rowNumber"]);
        expect(ROW_REASONS).toContain(r.reason);
      }

      // date range of the accepted rows (null when none is accepted)
      const acceptedDates = rows
        .filter((r) => r.outcome === "accepted")
        .map((r) => r.transactionDate)
        .sort();
      expect(e.dateRange ?? null).toEqual(
        acceptedDates.length === 0
          ? null
          : { from: acceptedDates[0], to: acceptedDates[acceptedDates.length - 1] },
      );

      // integer agorot, never -0, currency ILS, only the fields of ADR-0013 and ADR-0018
      for (const r of rows) {
        expect(Number.isInteger(r.amountMinor)).toBe(true);
        expect(Object.is(r.amountMinor, -0)).toBe(false);
        expect(r.currency).toBe("ILS");
        expect(r.transactionDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(r.purchaseDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        // original fields only where ADR-0022 §3 fills them (foreign-currency); checked below
        expect(r.originalAmountMinor === undefined).toBe(r.originalCurrency === undefined);
        if (r.originalCurrency !== undefined) expect(r.originalCurrency).toMatch(/^[A-Z]{3}$/);
        if (scenario !== "foreign-currency") expect(r.originalAmountMinor).toBeUndefined();
        expect(typeof r.reference === "string" ? r.reference : "").toMatch(/^(\d{9})?$/);
      }

      // against the workbook: row by row
      const ws = sheetOf(scenario);
      const { rows: txRows, total } = transactionRows(ws);
      const c2 = text(ws, 2, 2).split(" ");
      const h6 = /^לחיוב ב-(\d{2})\.(\d{2})$/.exec(text(ws, 6, 7));
      expect(h6).not.toBeNull();
      const month = String(MONTHS.indexOf(c2[0] as string) + 1).padStart(2, "0");
      expect(h6?.[2]).toBe(month);
      expect(e.chargeDate).toBe(`${c2[1]}-${month}-${h6?.[1]}`);

      expect([...rows.map((r) => r.rowNumber), ...rejected.map((r) => r.rowNumber)].sort((a, b) => a - b)).toEqual(
        txRows,
      );
      for (const r of rows) {
        expect(r.description).toBe(text(ws, r.rowNumber, 1));
        expect(r.reference ?? "").toBe(text(ws, r.rowNumber, 6));
        const [dd, mm, yy] = text(ws, r.rowNumber, 0).split(".");
        expect(r.purchaseDate).toBe(`20${yy}-${mm}-${dd}`);
        expect(r.amountMinor).toBe(-agorot(cellAt(ws, r.rowNumber, 4) as XLSX.CellObject) + 0);
        if (scenario === "foreign-currency") {
          // ADR-0022 §3/§4: F = ₪; D = $ or € fills the original fields from column C, any other D none
          expect(text(ws, r.rowNumber, 5)).toBe("₪");
          const code = { "₪": undefined, $: "USD", "€": "EUR" }[text(ws, r.rowNumber, 3)];
          expect(r.originalCurrency).toBe(code);
          expect(r.originalAmountMinor).toBe(
            code === undefined ? undefined : -agorot(cellAt(ws, r.rowNumber, 2) as XLSX.CellObject) + 0,
          );
        }
        const installment = /^תשלום (\d+) מתוך (\d+)(\n|$)/.exec(text(ws, r.rowNumber, 7));
        if (installment === null) {
          expect(r.installmentNumber).toBeNull();
          expect(r.installmentCount).toBeNull();
          expect(r.transactionDate).toBe(r.purchaseDate);
        } else {
          expect(r.installmentNumber).toBe(Number(installment[1]));
          expect(r.installmentCount).toBe(Number(installment[2]));
          expect(r.transactionDate).toBe(e.chargeDate);
        }
      }

      // the total row equals the integer sum of column E over every transaction row whose E is an
      // ILS number, rejected rows included (owner decision 2026-12-11, TEMPLATE.md §2, ADR-0018 §6)
      expect(e.totalRowAgorot).toBe(agorot(cellAt(ws, total, 4) as XLSX.CellObject));
      // accepted and duplicate rows count by their amount; a rejected row counts only when its E
      // is an ILS number (a non-ILS charge or text such as "n/a" is left out)
      let sumE = rows.reduce((sum, r) => sum - r.amountMinor, 0);
      for (const r of rejected) {
        const cell = cellAt(ws, r.rowNumber, 4);
        if (text(ws, r.rowNumber, 3) === "₪" && cell?.t === "n") sumE += agorot(cell);
      }
      expect(e.totalRowAgorot).toBe(sumE);
      if (scenario === "installment-invalid") expect(e.totalRowAgorot).toBe(16000);
    });
  }

  it("a re-import repeats the rows of the file it names, all as duplicates, with no accepted row", () => {
    for (const [reimport, original] of [
      ["normal-month-reimport", "normal-month"],
      ["installment-month-2-reimport", "installment-month-2"],
    ] as const) {
      const again = expectedOf(reimport);
      expect(again.importAfter).toEqual([original]);
      expect(again.counts?.accepted).toBe(0);
      expect(again.counts?.duplicates).toBe(again.counts?.totalRows);
      expect(again.dateRange).toBeNull();
      const strip = (rs: ExpectedRow[]) => rs.map((r) => ({ ...r, outcome: "" }));
      expect(strip(again.rows as ExpectedRow[])).toEqual(strip(expectedOf(original).rows as ExpectedRow[]));
      expect(committed(`${reimport}.xlsx`).length).toBeGreaterThan(0);
    }
  });

  it("the installment series, the identical rows and the waived fee are expressed as the spec says", () => {
    const series = ["installment-month-1", "installment-month-2", "installment-month-3"].map((s) => {
      const e = expectedOf(s);
      const row = (e.rows as ExpectedRow[]).find((r) => r.installmentNumber !== null) as ExpectedRow;
      return { e, row };
    });
    expect(series.map((x) => x.row.installmentNumber)).toEqual([1, 2, 3]);
    expect(new Set(series.map((x) => x.row.reference)).size).toBe(1);
    for (const x of series) {
      expect(x.row.outcome).toBe("accepted");
      expect(x.row.transactionDate).toBe(x.e.chargeDate);
      expect(x.row.purchaseDate).toBe("2000-12-28");
      expect(x.e.counts?.duplicates).toBe(0);
    }
    expect(expectedOf("identical-rows").counts).toEqual({
      totalRows: 3,
      accepted: 3,
      rejected: 0,
      duplicates: 0,
    });
    expect(
      (expectedOf("waived-fee").rows as ExpectedRow[]).filter((r) => r.amountMinor === 0),
    ).toHaveLength(1);
    expect(expectedOf("refund").rows?.some((r) => r.amountMinor > 0)).toBe(true);
    expect(expectedOf("non-ils-charge").rejectedRows).toEqual([
      { rowNumber: 12, reason: "ROW_NON_ILS_CHARGE" },
    ]);
    expect(expectedOf("installment-invalid").rejectedRows).toEqual([
      { rowNumber: 12, reason: "ROW_INVALID_INSTALLMENT" },
    ]);
    expect(expectedOf("amount-invalid-text").rejectedRows).toEqual([
      { rowNumber: 12, reason: "ROW_INVALID_AMOUNT" },
    ]);
  });

  it("amount-precision holds the AC-02.28 values (flipped to the ADR-0006 sign)", () => {
    const amounts = (expectedOf("amount-precision").rows as ExpectedRow[]).map((r) => r.amountMinor);
    expect(amounts).toEqual([-1230, -10, -5000, -13, 13, -1235, -123450]);
    expect(expectedOf("amount-precision").totalRowAgorot).toBe(130925);
  });
});
