// Harness of the dashboard API tests (S1-14). Every value is synthetic (ADR-0003).

import { API_PREFIX } from "../../src/app.js";
import type { AuthResponseBody } from "../helpers/auth-app.js";
import { useTransactionsApp } from "../transactions/helpers.js";

export const DASHBOARD = `${API_PREFIX}/dashboard`;

export interface CategoryAmountBody {
  categoryId: string;
  amountMinor: number;
}

export interface MonthBody {
  month: string;
  currency: string;
  totalIncomeMinor: number;
  totalExpensesMinor: number;
  netCashFlowMinor: number;
  transfersTotalMinor: number;
  spendingByCategory: CategoryAmountBody[];
  incomeByCategory: CategoryAmountBody[];
}

export interface DashboardBody {
  current: MonthBody;
  previous: MonthBody;
  change: { totalIncome: number | null; totalExpenses: number | null; netCashFlow: number | null };
  firstMonth: string | null;
}

export const amountsOf = (entries: CategoryAmountBody[]) =>
  Object.fromEntries(entries.map((entry) => [entry.categoryId, entry.amountMinor]));

export const useDashboardApp = () => {
  const setup = useTransactionsApp();
  return async () => {
    const harness = await setup();
    const dashboard = (session: AuthResponseBody, query = "") =>
      harness.client.call<DashboardBody>("GET", `${DASHBOARD}${query}`, { token: session.token });
    return { ...harness, dashboard };
  };
};
