import { describe, expect, it } from "vitest";
import { categoryLabel, formatIls, toFigures } from "../src/dashboard/figures";
import { he } from "../src/i18n/he";
import { CATEGORIES, CUSTOM_ID, DASHBOARD, EMPTY_DASHBOARD, month } from "./fixtures";

type Current = Parameters<typeof toFigures>[0];
type Items = Parameters<typeof toFigures>[1];

const items = CATEGORIES.items as Items;
const figures = (overrides: Record<string, unknown>) =>
  toFigures(month(overrides) as Current, items);
const spendingOf = (...amounts: [string, number][]) =>
  figures({
    spendingByCategory: amounts.map(([categoryId, amountMinor]) => ({ categoryId, amountMinor })),
  }).spending;

describe("AC-A5 totals as text", () => {
  it("shows agorot as shekels in the Android format", () => {
    const result = toFigures(DASHBOARD.current as Current, items);
    expect(result.month).toBe("2026-11");
    expect(result.totalIncome).toBe("‎₪10000.00");
    expect(result.totalExpenses).toEqual({ text: "‎₪250.50", credit: false });
    expect(result.netCashFlow).toBe("‎₪9749.50");
    expect(result.isEmpty).toBe(false);
  });
});

describe("AC-A6 credit rule on spending", () => {
  it("makes negative spending a credit without a minus sign", () => {
    const [row] = spendingOf(["groceries", -3690]);
    expect(row!.amount).toEqual({ text: "‎₪36.90", credit: true });
    expect(row!.amount.text).not.toContain("-");
  });

  it("never makes zero or positive amounts a credit", () => {
    const [five, zero] = spendingOf(["health", 0], ["fees", 5]);
    expect(five!.amount).toEqual({ text: "‎₪0.05", credit: false });
    expect(zero!.amount).toEqual({ text: "‎₪0.00", credit: false });
  });

  it("makes negative total expenses a credit", () => {
    expect(figures({ totalExpensesMinor: -1200 }).totalExpenses).toEqual({
      text: "‎₪12.00",
      credit: true,
    });
  });
});

describe("AC-A7 credit rule is not applied to income", () => {
  it("keeps the income sign and never marks a credit", () => {
    const [row] = figures({
      incomeByCategory: [{ categoryId: "income", amountMinor: -5000 }],
    }).income;
    expect(row!.amount).toEqual({ text: "‎-₪50.00", credit: false });
  });

  it("marks a negative spending row as a credit", () => {
    const [row] = spendingOf(["groceries", -10000]);
    expect(row!.amount).toEqual({ text: "‎₪100.00", credit: true });
  });
});

describe("AC-A8 sort", () => {
  it("orders by absolute amount, largest first", () => {
    const rows = spendingOf(["shopping", 300], ["groceries", -900], ["health", 0], ["fees", 500]);
    expect(rows.map((r) => r.categoryId)).toEqual(["groceries", "fees", "shopping", "health"]);
    expect(rows.map((r) => r.amount.credit)).toEqual([true, false, false, false]);
  });

  it("keeps spending and income as separate lists", () => {
    const result = toFigures(DASHBOARD.current as Current, items);
    expect(result.spending.map((r) => r.categoryId)).toEqual(["groceries", "shopping", CUSTOM_ID]);
    expect(result.income.map((r) => r.categoryId)).toEqual(["income"]);
  });
});

describe("AC-A9 ties", () => {
  it("breaks ties by the Hebrew name, not the key", () => {
    const rows = spendingOf(["shopping", 100], ["groceries", 100], ["health", 100]);
    expect(rows.map((r) => r.categoryId)).toEqual(["health", "groceries", "shopping"]);
  });
});

describe("AC-A10 names by key", () => {
  it("uses the custom name as typed", () => {
    expect(categoryLabel(CUSTOM_ID, items)).toBe("Synthetic pets");
  });

  it("translates system keys from the resource file", () => {
    expect(categoryLabel("groceries", items)).toBe("סופר ומכולת");
    expect(categoryLabel("uncategorized", items)).toBe("לא מסווג");
    for (const key of Object.keys(he.categories)) {
      expect(categoryLabel(key, [])).toBe(he.categories[key as keyof typeof he.categories]);
    }
    expect(Object.keys(he.categories)).toHaveLength(16);
  });

  it("gives the generic label to unknown ids", () => {
    for (const id of ["c_unknown_to_this_user", "a_future_system_key", "toString"]) {
      expect(categoryLabel(id, items)).toBe("קטגוריה לא מוכרת");
    }
  });
});

describe("AC-A11 empty and edge rows", () => {
  it("flags an empty month", () => {
    expect(toFigures(EMPTY_DASHBOARD.current as Current, items).isEmpty).toBe(true);
  });

  it("keeps uncategorized on both sides and zero rows in the list", () => {
    const result = figures({
      spendingByCategory: [
        { categoryId: "uncategorized", amountMinor: 700 },
        { categoryId: "health", amountMinor: 0 },
      ],
      incomeByCategory: [{ categoryId: "uncategorized", amountMinor: 900 }],
    });
    expect(result.spending.map((r) => [r.label, r.amountMinor])).toEqual([
      ["לא מסווג", 700],
      ["בריאות", 0],
    ]);
    expect(result.income.map((r) => [r.label, r.amountMinor])).toEqual([["לא מסווג", 900]]);
  });
});

describe("formatIls", () => {
  it("has no thousands separator and pads agorot", () => {
    expect(formatIls(123456789)).toBe("‎₪1234567.89");
    expect(formatIls(-5)).toBe("‎-₪0.05");
  });
});
