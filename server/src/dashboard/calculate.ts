// Dashboard rules of ADR-0016 §3 (amending ADR-0009), on integer agorot.

import type { CategoryType } from "../categories/system.js";

export interface CategorySum {
  categoryId: string;
  positive: boolean;
  sumMinor: number;
}

export interface CategoryAmount {
  categoryId: string;
  amountMinor: number;
}

export interface DashboardMonth {
  month: string;
  currency: "ILS";
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  netCashFlowMinor: number;
  transfersTotalMinor: number;
  spendingByCategory: CategoryAmount[];
  incomeByCategory: CategoryAmount[];
}

export interface DashboardChange {
  totalIncome: number | null;
  totalExpenses: number | null;
  netCashFlow: number | null;
}

const UNCATEGORIZED = "uncategorized";
const TRANSFERS = "transfers";

const add = (amounts: Map<string, number>, categoryId: string, amountMinor: number) =>
  amounts.set(categoryId, (amounts.get(categoryId) ?? 0) + amountMinor);

const entriesOf = (amounts: Map<string, number>): CategoryAmount[] =>
  [...amounts]
    .map(([categoryId, amountMinor]) => ({ categoryId, amountMinor }))
    .sort((a, b) => b.amountMinor - a.amountMinor || a.categoryId.localeCompare(b.categoryId));

const sumOf = (entries: CategoryAmount[]): number =>
  entries.reduce((total, entry) => total + entry.amountMinor, 0);

export function buildDashboardMonth(
  month: string,
  sums: CategorySum[],
  typeOf: (categoryId: string) => CategoryType,
): DashboardMonth {
  const spending = new Map<string, number>();
  const income = new Map<string, number>();
  let transfersTotalMinor = 0;

  for (const { categoryId, positive, sumMinor } of sums) {
    if (categoryId === TRANSFERS) transfersTotalMinor += sumMinor;
    else if (categoryId === UNCATEGORIZED && positive) add(income, categoryId, sumMinor);
    else if (categoryId === UNCATEGORIZED || typeOf(categoryId) === "expense") {
      add(spending, categoryId, 0 - sumMinor);
    } else add(income, categoryId, sumMinor);
  }

  const spendingByCategory = entriesOf(spending);
  const incomeByCategory = entriesOf(income);
  const totalIncomeMinor = sumOf(incomeByCategory);
  const totalExpensesMinor = sumOf(spendingByCategory);
  return {
    month,
    currency: "ILS",
    totalIncomeMinor,
    totalExpensesMinor,
    netCashFlowMinor: totalIncomeMinor - totalExpensesMinor,
    transfersTotalMinor,
    spendingByCategory,
    incomeByCategory,
  };
}

const changeOf = (current: number, previous: number): number | null =>
  previous > 0 ? (current - previous) / previous : null;

export const buildChange = (
  current: DashboardMonth,
  previous: DashboardMonth,
): DashboardChange => ({
  totalIncome: changeOf(current.totalIncomeMinor, previous.totalIncomeMinor),
  totalExpenses: changeOf(current.totalExpensesMinor, previous.totalExpensesMinor),
  netCashFlow: changeOf(current.netCashFlowMinor, previous.netCashFlowMinor),
});
