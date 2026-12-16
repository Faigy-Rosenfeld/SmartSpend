// File-level checks (step 4), skipped rows, field mapping, installments, currency symbols and row
// reasons on in-memory workbooks (AC-S1-10.8/.11/.12/.13/.15/.16). All values are invented.

import * as XLSX from "xlsx";
import { describe, expect, it, vi } from "vitest";
import { ImportFileError, type ParseResult } from "../../../src/import/adapter.js";
import { isracardAdapter } from "../../../src/import/templates/isracard/index.js";
import {
  FIRST_ROW,
  fixtureBytes,
  secondSection,
  tx,
  workbookBuffer,
  type BookOptions,
  type V,
} from "./helpers.js";

const parse = (o: BookOptions): ParseResult => isracardAdapter.parse(workbookBuffer(o));
const parseRows = (...rows: V[][]): ParseResult => parse({ rows });
const code = (o: BookOptions): string | undefined => {
  try {
    parse(o);
  } catch (error) {
    return (error as ImportFileError).code;
  }
  return undefined;
};
const only = (...rows: V[][]) => {
  const r = parseRows(...rows);
  return { rows: r.rows, rejected: r.rejectedRows };
};
const one = [tx("02.01.00", "חנות", 5)];

describe("file-level checks, step 4 (ADR-0018 §2, AC-02.26/.27)", () => {
  it("accepts C2 and H6 of a leap-year date", () => {
    const r = parse({ c2: "פברואר 2000", h6: "לחיוב ב-29.02", rows: one });
    expect(r.chargeDate).toBe("2000-02-29");
  });

  it.each([
    ["C2 with an unknown month name", { c2: "Janvier 2000" }],
    ["C2 without a year", { c2: "ינואר" }],
    ["C2 with a two-digit year", { c2: "ינואר 00" }],
    ["empty C2", { c2: "" }],
    ["H6 in another format", { h6: "לחיוב ב-15/01" }],
    ["H6 without the day", { h6: "לחיוב ב-.01" }],
    ["empty H6", { h6: "" }],
    ["H6 that is not a real date (31.02)", { c2: "פברואר 2000", h6: "לחיוב ב-31.02" }],
    ["H6 29.02 in a non-leap C2 year", { c2: "פברואר 2001", h6: "לחיוב ב-29.02" }],
    ["H6 month different from the C2 month", { h6: "לחיוב ב-15.02" }],
  ] as [string, BookOptions][])("%s -> IMPORT_FILE_UNREADABLE", (_name, o) => {
    expect(code({ ...o, rows: one })).toBe("IMPORT_FILE_UNREADABLE");
  });

  it("a second section with an equal charge date is parsed with the first (R9)", () => {
    const r = parse({
      rows: one,
      total: 5,
      after: secondSection("לחיוב ב-15.01", [tx("08.01.00", "קפה", 7)], 7),
    });
    expect(r.rows.map((x) => x.rowNumber)).toEqual([11, 17]);
    expect(r.counts).toEqual({ totalRows: 2, accepted: 2, rejected: 0 });
  });

  it.each([
    ["a different charge date", "לחיוב ב-16.01"],
    ["a different charge month", "לחיוב ב-15.02"],
    ["no charge-date line", null],
    ["a charge-date line that is not a real date", "לחיוב ב-31.02"],
  ])("a second section with %s -> IMPORT_FILE_UNREADABLE", (_name, line) => {
    expect(
      code({ rows: one, total: 5, after: secondSection(line, [tx("08.01.00", "קפה", 7)], 7) }),
    ).toBe("IMPORT_FILE_UNREADABLE");
  });
});

describe("skipped rows and the total row (AC-S1-10.11)", () => {
  it("skips empty rows, the total row, the legal notes and the card lines: only transaction rows count", () => {
    const r = parseRows(
      tx("02.01.00", "א", 5),
      Array.from({ length: 8 }, () => ""),
      tx("03.01.00", "ב", 6),
    );
    expect(r.rows.map((x) => x.rowNumber)).toEqual([11, 13]);
    expect(r.counts).toEqual({ totalRows: 2, accepted: 2, rejected: 0 });
  });

  it("a wrong total-row E gives exactly the same result, with no error", () => {
    const rows = [tx("02.01.00", "א", 5), tx("03.01.00", "ב", 6)];
    const right = parse({ rows, total: 11 });
    expect(parse({ rows, total: 999999 })).toEqual(right);
    expect(parse({ rows, total: "n/a" })).toEqual(right);
    expect(parse({ rows, total: "" })).toEqual(right);
    const wb = XLSX.read(fixtureBytes("normal-month"), { type: "buffer" });
    const ws = wb.Sheets[wb.SheetNames[0] as string] as XLSX.WorkSheet;
    (ws["E16"] as XLSX.CellObject).v = 1;
    const changed = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    expect(isracardAdapter.parse(changed)).toEqual(
      isracardAdapter.parse(fixtureBytes("normal-month")),
    );
  });

  it("rows after the total row are not transaction rows", () => {
    const r = parse({ rows: one, after: [tx("04.01.00", "ג", 9)] });
    expect(r.counts.totalRows).toBe(1);
  });
});

describe("field mapping and sign (AC-S1-10.12)", () => {
  it("maps columns, flips the sign, reads G as text and omits an empty reference", () => {
    const { rows } = only(
      tx("05.03.01", "חנות", 12.5, { voucher: "000123456", h: 'אתר חו"ל' }),
      tx("06.03.01", "קפה", "1,000.40"),
      tx("07.03.01", "החזר", -45.5),
    );
    // the file's own charge date is 15.01.2000; a regular row carries its own date
    expect(rows[0]).toEqual({
      rowNumber: FIRST_ROW,
      transactionDate: "2001-03-05",
      purchaseDate: "2001-03-05",
      description: "חנות",
      amountMinor: -1250,
      currency: "ILS",
      reference: "000123456",
      installmentNumber: null,
      installmentCount: null,
    });
    expect(rows[1]?.amountMinor).toBe(-100040);
    expect(rows[1]).not.toHaveProperty("reference");
    expect(rows[2]).toMatchObject({ amountMinor: 4550, transactionDate: "2001-03-07" });
  });

  it("trims the description and the reference, with no other change", () => {
    const { rows } = only(tx("02.01.00", "  Example *Shop  ", 5, { voucher: " 12345 " }));
    expect(rows[0]).toMatchObject({ description: "Example *Shop", reference: "12345" });
  });
});

describe("installments and waived fees (AC-S1-10.13)", () => {
  const h = (text: string) => only(tx("28.12.00", "חנות", 300, { e: 100, h: text }));

  it("an installment row is dated with the file's charge date; purchaseDate is column A", () => {
    const { rows } = h("תשלום 2 מתוך 3");
    expect(rows[0]).toMatchObject({
      transactionDate: "2000-01-15",
      purchaseDate: "2000-12-28",
      installmentNumber: 2,
      installmentCount: 3,
      amountMinor: -10000,
    });
  });

  it("ignores the last-installment line and direction marks; trims the first line", () => {
    expect(h("\u202b תשלום 3 מתוך 3 \u202c\nתשלום אחרון").rows[0]).toMatchObject({
      installmentNumber: 3,
      installmentCount: 3,
    });
  });

  it.each([
    "תשלום 1 מתוך 3 נוסף",
    "תשלום  1 מתוך 3",
    "תשלום א מתוך 3",
    "תשלום 1 מתוך",
    "הנחה ₪10.00 ",
    "x",
  ])("H %j is a regular row", (text) => {
    expect(h(text).rows[0]).toMatchObject({ installmentNumber: null, installmentCount: null });
    expect(h(text).rows[0]?.transactionDate).toBe("2000-12-28");
  });

  it.each(["תשלום 0 מתוך 3", "תשלום 1 מתוך 0", "תשלום 4 מתוך 3", "תשלום 0 מתוך 0"])(
    "H %j -> ROW_INVALID_INSTALLMENT and the other rows stay accepted",
    (text) => {
      const r = parseRows(
        tx("02.01.00", "א", 5),
        tx("28.12.00", "ב", 300, { e: 100, h: text }),
        tx("03.01.00", "ג", 6),
      );
      expect(r.rejectedRows).toEqual([{ rowNumber: 12, reason: "ROW_INVALID_INSTALLMENT" }]);
      expect(r.rows.map((x) => x.rowNumber)).toEqual([11, 13]);
    },
  );

  it("H with a number beyond the safe integer range -> ROW_INVALID_INSTALLMENT", () => {
    const big = "9".repeat(20);
    for (const text of [`תשלום 1 מתוך ${big}`, `תשלום ${big} מתוך ${big}`]) {
      expect(h(text).rejected).toEqual([{ rowNumber: 11, reason: "ROW_INVALID_INSTALLMENT" }]);
    }
  });

  it("an installment row with D = $ and F = ₪ also fills the original fields (R12)", () => {
    const { rows } = only(tx("28.12.00", "חנות", 30, { d: "$", e: 100, h: "תשלום 1 מתוך 2" }));
    expect(rows[0]).toMatchObject({
      originalCurrency: "USD",
      originalAmountMinor: -3000,
      installmentNumber: 1,
    });
  });

  it("a row with E = 0 and F = ₪ is accepted with amountMinor exactly 0, whatever H says", () => {
    const r = only(
      tx("03.01.00", "דמי כרטיס", 10, { e: 0, h: "הנחה ₪10.00 " }),
      tx("03.01.00", "דמי כרטיס", 10, { e: 0, h: "הנחה ₪99.00" }),
      tx("03.01.00", "דמי כרטיס", 10, { e: 0 }),
      tx("03.01.00", "דמי כרטיס", 0, { e: -0 }),
    );
    expect(r.rejected).toEqual([]);
    for (const row of r.rows) {
      expect(row.amountMinor).toBe(0);
      expect(Object.is(row.amountMinor, -0)).toBe(false);
    }
  });
});

describe("stored text keeps direction marks (R10)", () => {
  it("description and reference are trimmed only", () => {
    const { rows } = only(tx("02.01.00", "ab‏cd ", 5, { voucher: " 12‎3 " }));
    expect(rows[0]?.description).toBe("ab‏cd");
    expect(rows[0]?.reference).toBe("12‎3");
  });

  it.each(["", "  ", "‏"])("an empty voucher (%j) omits the reference", (voucher) => {
    expect(only(tx("02.01.00", "חנות", 5, { voucher })).rows[0]).not.toHaveProperty("reference");
  });
});

describe("currency symbols (AC-S1-10.15, ADR-0022)", () => {
  const sym = (d: V, f: V) => only(tx("02.01.00", "חנות", 20, { d, e: 72.5, f }));

  it.each([
    ["₪", undefined],
    ["$", "USD"],
    ["€", "EUR"],
  ])("D = %s with F = ₪ -> original currency %s", (d, currency) => {
    const { rows, rejected } = sym(d, "₪");
    expect(rejected).toEqual([]);
    expect(rows[0]?.amountMinor).toBe(-7250);
    expect(rows[0]?.currency).toBe("ILS");
    expect(rows[0]?.originalCurrency).toBe(currency);
    expect(rows[0]?.originalAmountMinor).toBe(currency === undefined ? undefined : -2000);
    if (currency === undefined) {
      expect(rows[0]).not.toHaveProperty("originalCurrency");
      expect(rows[0]).not.toHaveProperty("originalAmountMinor");
    }
  });

  it("matches symbols after trimming and stripping direction marks", () => {
    expect(sym("\u202b $ \u202c", " ₪\u200f ").rows[0]?.originalCurrency).toBe("USD");
  });

  it.each(["¤", "USD", "דולר", "£", ""])(
    "an unknown or empty D (%j) keeps the row on its ILS charge",
    (d) => {
      const { rows, rejected } = sym(d, "₪");
      expect(rejected).toEqual([]);
      expect(rows[0]).toMatchObject({ amountMinor: -7250 });
      expect(rows[0]).not.toHaveProperty("originalCurrency");
      expect(rows[0]).not.toHaveProperty("originalAmountMinor");
    },
  );

  it.each(["toString", "constructor", "__proto__", "hasOwnProperty"])(
    "an inherited object name as D (%s) is unknown, not a symbol",
    (d) => {
      const { rows, rejected } = sym(d, "₪");
      expect(rejected).toEqual([]);
      expect(rows[0]).toMatchObject({ amountMinor: -7250 });
      expect(rows[0]).not.toHaveProperty("originalCurrency");
      expect(rows[0]).not.toHaveProperty("originalAmountMinor");
    },
  );

  it.each(["toString", "constructor", "__proto__"])(
    "an inherited object name as F (%s) -> ROW_NON_ILS_CHARGE",
    (f) => {
      expect(sym("₪", f).rejected).toEqual([{ rowNumber: 11, reason: "ROW_NON_ILS_CHARGE" }]);
    },
  );

  it("D = $ with a refund keeps the sign flip on the original amount", () => {
    const { rows } = only(tx("02.01.00", "חנות", -20, { d: "$", e: -72.5 }));
    expect(rows[0]).toMatchObject({
      amountMinor: 7250,
      originalAmountMinor: 2000,
      originalCurrency: "USD",
    });
  });

  it("D = $ with an unconvertible C -> ROW_INVALID_AMOUNT", () => {
    expect(only(tx("02.01.00", "חנות", "n/a", { d: "$", e: 72.5 })).rejected).toEqual([
      { rowNumber: 11, reason: "ROW_INVALID_AMOUNT" },
    ]);
  });

  it.each(["$", "€", "¤", "USD"])("F = %s -> ROW_NON_ILS_CHARGE", (f) => {
    expect(sym("$", f).rejected).toEqual([{ rowNumber: 11, reason: "ROW_NON_ILS_CHARGE" }]);
  });

  it("an empty F -> ROW_MISSING_FIELD", () => {
    expect(sym("₪", "").rejected).toEqual([{ rowNumber: 11, reason: "ROW_MISSING_FIELD" }]);
  });

  it("an unknown D is never logged", () => {
    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const error = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    sym("¤SECRET¤", "₪");
    const output = [...write.mock.calls, ...error.mock.calls].join("");
    write.mockRestore();
    error.mockRestore();
    expect(output).not.toContain("SECRET");
  });
});

describe("row reasons and partial failure (AC-S1-10.16)", () => {
  const reason = (row: V[]) => only(row).rejected[0]?.reason;

  it("produces each reason", () => {
    expect(reason(tx("32.01.00", "חנות", 5))).toBe("ROW_INVALID_DATE");
    expect(reason(tx("02.01.00", "חנות", "n/a"))).toBe("ROW_INVALID_AMOUNT");
    expect(reason(tx("02.01.00", "חנות", 5, { e: "n/a" }))).toBe("ROW_INVALID_AMOUNT");
    expect(reason(tx("02.01.00", "", 5))).toBe("ROW_MISSING_FIELD");
    expect(reason(tx("02.01.00", "חנות", 5, { f: "$" }))).toBe("ROW_NON_ILS_CHARGE");
    expect(reason(tx("02.01.00", "חנות", 5, { h: "תשלום 5 מתוך 2" }))).toBe(
      "ROW_INVALID_INSTALLMENT",
    );
  });

  it.each([
    ["A", tx("", "חנות", 5)],
    ["B", tx("02.01.00", "", 5)],
    ["C", tx("02.01.00", "חנות", "")],
    ["E", tx("02.01.00", "חנות", 5, { e: "" })],
    ["F", tx("02.01.00", "חנות", 5, { f: "" })],
  ])("an empty required column %s -> ROW_MISSING_FIELD", (_col, row) => {
    expect(reason(row)).toBe("ROW_MISSING_FIELD");
  });

  it("D, G and H are optional", () => {
    const { rows, rejected } = only(tx("02.01.00", "חנות", 5, { d: "", voucher: "", h: "" }));
    expect(rejected).toEqual([]);
    expect(rows).toHaveLength(1);
  });

  it.each([
    "2.1.00",
    "02/01/00",
    "02.01.2000",
    "02-01-00",
    "31.04.00",
    "00.01.00",
    "29.02.01",
    "5",
  ])("column A %j -> ROW_INVALID_DATE", (date) => {
    expect(reason(tx(date, "חנות", 5))).toBe("ROW_INVALID_DATE");
  });

  it("a non-text column A (a number) -> ROW_INVALID_DATE; 29.02.00 (a leap year) is valid", () => {
    expect(reason(tx(20000102, "חנות", 5))).toBe("ROW_INVALID_DATE");
    expect(only(tx("29.02.00", "חנות", 5)).rows).toHaveLength(1);
  });

  it("one reason per row, in the order missing, date, non-ILS, amount, installment (R6)", () => {
    expect(reason(tx("32.01.00", "", 5))).toBe("ROW_MISSING_FIELD");
    expect(reason(tx("32.01.00", "חנות", "n/a", { f: "$" }))).toBe("ROW_INVALID_DATE");
    expect(reason(tx("02.01.00", "חנות", "n/a", { f: "$" }))).toBe("ROW_NON_ILS_CHARGE");
    expect(reason(tx("02.01.00", "חנות", "n/a", { h: "תשלום 5 מתוך 2" }))).toBe(
      "ROW_INVALID_AMOUNT",
    );
  });

  it("a rejected row never stops the others; every row is counted exactly once, none is capped", () => {
    const rows: V[][] = [];
    for (let i = 0; i < 150; i++) rows.push(tx("32.01.00", `x${i}`, 5)); // 150 rejected rows
    rows.push(tx("02.01.00", "חנות", 5));
    const r = parseRows(...rows);
    expect(r.rejectedRows).toHaveLength(150);
    expect(r.rows).toHaveLength(1);
    expect(r.counts).toEqual({ totalRows: 151, accepted: 1, rejected: 150 });
    expect(r.rows[0]?.rowNumber).toBe(FIRST_ROW + 150);
  });

  it("a rejected row holds only rowNumber and reason", () => {
    const r = parseRows(tx("32.01.00", "SECRET-NAME", 123.45, { voucher: "987654321" }));
    expect(r.rejectedRows).toEqual([{ rowNumber: 11, reason: "ROW_INVALID_DATE" }]);
    expect(JSON.stringify(r)).not.toMatch(/SECRET|123|987654321/);
  });
});
