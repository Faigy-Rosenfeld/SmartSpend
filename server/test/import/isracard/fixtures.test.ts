// Parser result against the hand-written *.expected.json files (AC-S1-10.2/.3/.4/.10/.17/.18). The
// expected files are read only; they are never produced from the parser output.

import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ImportFileError, type ImportAdapter } from "../../../src/import/adapter.js";
import { isracardAdapter } from "../../../src/import/templates/isracard/index.js";
import { expectedOf, fixtureBytes } from "./helpers.js";

interface Expected {
  result: "preview" | "rejected";
  chargeDate?: string;
  importAfter?: string[];
  counts?: { totalRows: number; accepted: number; rejected: number; duplicates: number };
  dateRange?: { from: string; to: string } | null;
  rows?: { rowNumber: number; outcome: string; transactionDate: string }[];
  rejectedRows?: { rowNumber: number; reason: string }[];
  error?: { code: string };
}

// The imports API (S1-11) calls the adapter only through the interface.
const adapter: ImportAdapter = isracardAdapter;

const dir = fileURLToPath(new URL("../../fixtures/isracard/", import.meta.url));
const scenarios = readdirSync(dir)
  .filter((f) => f.endsWith(".expected.json"))
  .map((f) => f.replace(".expected.json", ""));
const exp = (s: string) => expectedOf(s) as Expected;
const preview = scenarios.filter((s) => exp(s).result === "preview");
const rejected = scenarios.filter((s) => exp(s).result === "rejected");
// R4: duplicate classification is S1-11, so a re-import is compared without outcome, accepted and dateRange.
const reimports = preview.filter((s) => s.endsWith("-reimport"));

const withoutOutcome = (rows: unknown[] | undefined) =>
  (rows ?? []).map((r) => ({ ...(r as Record<string, unknown>), outcome: undefined }));

describe("every fixture is covered", () => {
  it("lists 15 preview and 7 rejected scenarios", () => {
    expect(preview).toHaveLength(15);
    expect(rejected).toHaveLength(7);
    expect(reimports).toEqual(["installment-month-2-reimport", "normal-month-reimport"]);
  });
});

describe.each(preview)("%s", (scenario) => {
  const e = exp(scenario);
  const result = adapter.parse(fixtureBytes(scenario));

  it("rows, rejected rows and counts equal the expected file", () => {
    expect(result.rows).toEqual(withoutOutcome(e.rows));
    expect(result.rejectedRows).toEqual(e.rejectedRows);
    expect(result.counts.totalRows).toBe(e.counts?.totalRows);
    expect(result.counts.rejected).toBe(e.counts?.rejected);
    expect(result.counts.totalRows).toBe(result.counts.accepted + result.counts.rejected);
    expect(result.chargeDate).toBe(e.chargeDate);
  });

  if (!reimports.includes(scenario)) {
    it("accepted count, zero duplicates and date range equal the expected file", () => {
      expect(result.counts.accepted).toBe(e.counts?.accepted);
      expect(e.counts?.duplicates).toBe(0);
      const dates = result.rows.map((r) => r.transactionDate).sort();
      expect(e.dateRange).toEqual(
        dates.length === 0 ? null : { from: dates[0], to: dates[dates.length - 1] },
      );
    });
  }

  it("holds integer agorot, never -0, and omits empty optional fields", () => {
    for (const row of result.rows) {
      expect(Number.isInteger(row.amountMinor)).toBe(true);
      expect(Object.is(row.amountMinor, -0)).toBe(false);
      expect(row.currency).toBe("ILS");
      if ("reference" in row) expect(row.reference).not.toBe("");
    }
    expect(Object.keys(result.rejectedRows[0] ?? { rowNumber: 0, reason: "" }).sort()).toEqual([
      "reason",
      "rowNumber",
    ]);
  });

  it("holds no card digits, cardholder name, card line or file name", () => {
    const text = JSON.stringify(result);
    expect(text).not.toMatch(/(?<!\d)0000(?!\d)/);
    expect(text).not.toContain("ישראלה");
    expect(text).not.toContain("כרטיס לדוגמה - ");
    expect(text).not.toContain(".xlsx");
  });
});

describe.each(rejected)("%s", (scenario) => {
  it("is rejected with the code of its expected file and returns no rows", () => {
    const code = exp(scenario).error?.code;
    let thrown: unknown;
    let returned: unknown;
    try {
      returned = adapter.parse(fixtureBytes(scenario));
    } catch (error) {
      thrown = error;
    }
    expect(returned).toBeUndefined();
    expect(thrown).toBeInstanceOf(ImportFileError);
    expect((thrown as ImportFileError).code).toBe(code);
    expect(Object.keys(thrown as object).sort()).toEqual(["code", "name"]); // no cause, no library text
  });
});

describe("identical rows and the total row", () => {
  it("identical-rows returns two identical accepted rows in file order", () => {
    const { rows } = adapter.parse(fixtureBytes("identical-rows"));
    expect(rows.map((r) => r.rowNumber)).toEqual([11, 12, 13]);
    const [first, second] = rows.map((r) => ({ ...r, rowNumber: 0 }));
    expect(second).toEqual(first);
    expect(first).not.toHaveProperty("reference");
    expect(rows.every((r) => !("occurrenceIndex" in r) && !("fingerprint" in r))).toBe(true);
  });

  it("foreign-currency fills the original fields only for $ and € (ADR-0022 §3/§4)", () => {
    const { rows } = adapter.parse(fixtureBytes("foreign-currency"));
    expect(rows.map((r) => [r.originalCurrency, r.originalAmountMinor])).toEqual([
      [undefined, undefined],
      ["USD", -2000],
      ["EUR", -1550],
      [undefined, undefined],
    ]);
    expect(rows.map((r) => r.amountMinor)).toEqual([-4500, -7250, -6025, -3600]);
  });
});
