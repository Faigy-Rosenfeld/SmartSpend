import type { components } from "../src/api/schema";

export const CUSTOM_ID = "c_64b7f0a1c2d3e4f5a6b7c8d9";

export function month(overrides: Record<string, unknown> = {}) {
  return {
    month: "2026-11",
    currency: "ILS" as const,
    totalIncomeMinor: 0,
    totalExpensesMinor: 0,
    netCashFlowMinor: 0,
    transfersTotalMinor: 0,
    spendingByCategory: [],
    incomeByCategory: [],
    ...overrides,
  };
}

export const DASHBOARD = {
  current: month({
    totalIncomeMinor: 1000000,
    totalExpensesMinor: 25050,
    netCashFlowMinor: 974950,
    spendingByCategory: [
      { categoryId: "shopping", amountMinor: 5000 },
      { categoryId: "groceries", amountMinor: 20000 },
      { categoryId: CUSTOM_ID, amountMinor: 50 },
    ],
    incomeByCategory: [{ categoryId: "income", amountMinor: 1000000 }],
  }),
  previous: month({ month: "2026-10" }),
  change: { totalIncome: null, totalExpenses: null, netCashFlow: null },
  firstMonth: "2026-09",
};

export const EMPTY_DASHBOARD = {
  ...DASHBOARD,
  current: month({ month: "2026-12" }),
  previous: month(),
  firstMonth: null,
};

export const CATEGORIES: components["schemas"]["CategoryList"] = {
  items: [
    { id: "groceries", kind: "system", type: "expense", archived: false, color: "green" },
    { id: "income", kind: "system", type: "income", archived: false, color: "green" },
    {
      id: CUSTOM_ID,
      kind: "custom",
      type: "expense",
      archived: false,
      name: "Synthetic pets",
      color: "teal",
    },
  ],
};
