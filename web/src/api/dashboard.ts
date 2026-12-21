import { useQuery } from "@tanstack/react-query";
import { request } from "./client";
import type { components } from "./schema";
import { toFigures, type MonthFigures } from "../dashboard/figures";

export type Dashboard = components["schemas"]["Dashboard"];
export type CategoryList = components["schemas"]["CategoryList"];

export interface MonthView {
  figures: MonthFigures;
  firstMonth: Dashboard["firstMonth"];
  previous: Dashboard["previous"];
  change: Dashboard["change"];
}

export function useDashboard(month?: string) {
  return useQuery({
    queryKey: ["dashboard", month ?? null],
    queryFn: () => request<Dashboard>("GET", month ? `/dashboard?month=${month}` : "/dashboard"),
    retry: false,
  });
}

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: () => request<CategoryList>("GET", "/categories"),
    retry: false,
  });
}

export function useMonthFigures(month?: string) {
  const dashboard = useDashboard(month);
  const categories = useCategories();
  const data: MonthView | undefined =
    dashboard.data && categories.data
      ? {
          figures: toFigures(dashboard.data.current, categories.data.items),
          firstMonth: dashboard.data.firstMonth,
          previous: dashboard.data.previous,
          change: dashboard.data.change,
        }
      : undefined;
  return {
    data,
    isLoading: dashboard.isLoading || categories.isLoading,
    error: dashboard.error ?? categories.error,
    refetch: () => Promise.all([dashboard.refetch(), categories.refetch()]),
  };
}
