import type { components } from "../api/schema";
import { he } from "../i18n/he";

type DashboardMonth = components["schemas"]["DashboardMonth"];
type CategoryAmount = components["schemas"]["CategoryAmount"];
type Category = components["schemas"]["Category"];

export interface AmountText {
  text: string;
  credit: boolean;
}

export interface CategoryRow {
  categoryId: string;
  label: string;
  amountMinor: number;
  amount: AmountText;
}

export interface MonthFigures {
  month: string;
  totalIncome: string;
  totalExpenses: AmountText;
  netCashFlow: string;
  spending: CategoryRow[];
  income: CategoryRow[];
  isEmpty: boolean;
}

export function formatIls(amountMinor: number): string {
  const sign = amountMinor < 0 ? "-" : "";
  const absolute = Math.abs(amountMinor);
  const agorot = String(absolute % 100).padStart(2, "0");
  return `‎${sign}₪${Math.floor(absolute / 100)}.${agorot}`;
}

const creditAware = (amountMinor: number): AmountText => ({
  text: formatIls(Math.abs(amountMinor)),
  credit: amountMinor < 0,
});

const plainAmount = (amountMinor: number): AmountText => ({
  text: formatIls(amountMinor),
  credit: false,
});

const systemNames: Record<string, string> = he.categories;

export function categoryLabel(categoryId: string, categories: Category[]): string {
  const custom = categories.find((c) => c.id === categoryId)?.name;
  if (custom !== undefined) return custom;
  return Object.hasOwn(systemNames, categoryId) ? systemNames[categoryId]! : he.categoryUnknown;
}

const collator = new Intl.Collator("he-IL");

function sortedRows(
  amounts: CategoryAmount[],
  categories: Category[],
  toAmount: (amountMinor: number) => AmountText,
): CategoryRow[] {
  return amounts
    .map(({ categoryId, amountMinor }) => ({
      categoryId,
      label: categoryLabel(categoryId, categories),
      amountMinor,
      amount: toAmount(amountMinor),
    }))
    .sort(
      (a, b) =>
        Math.abs(b.amountMinor) - Math.abs(a.amountMinor) || collator.compare(a.label, b.label),
    );
}

export function toFigures(current: DashboardMonth, categories: Category[]): MonthFigures {
  const spending = sortedRows(current.spendingByCategory, categories, creditAware);
  const income = sortedRows(current.incomeByCategory, categories, plainAmount);
  return {
    month: current.month,
    totalIncome: formatIls(current.totalIncomeMinor),
    totalExpenses: creditAware(current.totalExpensesMinor),
    netCashFlow: formatIls(current.netCashFlowMinor),
    spending,
    income,
    isEmpty: spending.length === 0 && income.length === 0,
  };
}
