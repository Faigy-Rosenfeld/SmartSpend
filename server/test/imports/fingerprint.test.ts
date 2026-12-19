// Fingerprints of ADR-0018 §1 (AC-02.22): the encoding is fixed here.
import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import type { ImportRow } from "../../src/import/adapter.js";
import { fingerprintRows, NO_INSTALLMENT } from "../../src/import/fingerprint.js";

const user = new ObjectId("a".repeat(24));
const source = new ObjectId("b".repeat(24));

const row = (overrides: Partial<ImportRow> = {}): ImportRow => ({
  rowNumber: 11,
  transactionDate: "2000-01-02",
  purchaseDate: "2000-01-02",
  description: "Sample Shop",
  amountMinor: -500,
  currency: "ILS",
  installmentNumber: null,
  installmentCount: null,
  ...overrides,
});

const one = (r: ImportRow, u = user, s = source): string => fingerprintRows(u, s, [r])[0] ?? "";

describe("fingerprint with a voucher number", () => {
  it("depends on user, source, reference and installment number only", () => {
    const base = one(row({ reference: "123" }));
    expect(
      one(
        row({
          reference: "123",
          description: "Other",
          amountMinor: 1,
          transactionDate: "2001-05-05",
        }),
      ),
    ).toBe(base);
    expect(one(row({ reference: "123", installmentNumber: 2, installmentCount: 3 }))).not.toBe(
      base,
    );
    expect(one(row({ reference: "124" }))).not.toBe(base);
    expect(one(row({ reference: "123" }), new ObjectId("c".repeat(24)))).not.toBe(base);
    expect(one(row({ reference: "123" }), user, new ObjectId("c".repeat(24)))).not.toBe(base);
  });

  it("does not include the number of installments (M)", () => {
    expect(one(row({ reference: "9", installmentNumber: 2, installmentCount: 3 }))).toBe(
      one(row({ reference: "9", installmentNumber: 2, installmentCount: 12 })),
    );
  });

  it("gives a regular row the fixed no-installment value", () => {
    expect(NO_INSTALLMENT).toBe(0);
    expect(one(row({ reference: "9" }))).toBe(
      one(row({ reference: "9", installmentNumber: null })),
    );
  });
});

describe("fallback fingerprint without a voucher number", () => {
  it("keeps transactionDate, amount, normalized description and installment number", () => {
    const base = one(row());
    expect(one(row({ description: "  sample   SHOP " }))).toBe(base);
    expect(one(row({ purchaseDate: "1999-01-01" }))).toBe(base);
    expect(one(row({ transactionDate: "2000-01-03" }))).not.toBe(base);
    expect(one(row({ amountMinor: -501 }))).not.toBe(base);
    expect(one(row({ description: "Other Shop" }))).not.toBe(base);
    expect(one(row({ installmentNumber: 1, installmentCount: 3 }))).not.toBe(base);
  });

  it("numbers identical rows of one file so genuine repeats stay distinct and stable", () => {
    const rows = [row(), row({ rowNumber: 12 }), row({ rowNumber: 13, amountMinor: -1 })];
    const first = fingerprintRows(user, source, rows);
    expect(new Set(first).size).toBe(3);
    expect(fingerprintRows(user, source, rows)).toEqual(first);
    expect(first[0]).toBe(one(row()));
  });

  it("is a hex SHA-256 string and differs from the voucher form", () => {
    expect(one(row())).toMatch(/^[0-9a-f]{64}$/);
    expect(one(row({ reference: "5" }))).not.toBe(one(row()));
  });
});
