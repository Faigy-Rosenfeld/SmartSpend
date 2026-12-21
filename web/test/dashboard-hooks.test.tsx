import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, errorMessage, setToken } from "../src/api/client";
import { useCategories, useDashboard, useMonthFigures } from "../src/api/dashboard";
import { he } from "../src/i18n/he";
import "../src/i18n";
import { CATEGORIES, DASHBOARD } from "./fixtures";

const fetchMock = vi.fn();

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const answer = (dashboardStatus = 200, categoriesStatus = 200) =>
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.startsWith("/api/v1/dashboard")
        ? json(dashboardStatus, dashboardStatus === 200 ? DASHBOARD : { code: "X", message: "x" })
        : json(
            categoriesStatus,
            categoriesStatus === 200 ? CATEGORIES : { code: "X", message: "x" },
          ),
    ),
  );

const urls = () => fetchMock.mock.calls.map((call) => call[0] as string);

function wrapper() {
  const client = new QueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  setToken("synthetic-token");
});
afterEach(() => {
  vi.unstubAllGlobals();
  clearToken();
});

describe("AC-A2 dashboard hook", () => {
  it("requests ?month= with the bearer, and nothing without a month", async () => {
    answer();
    const { Wrapper } = wrapper();
    const withMonth = renderHook(() => useDashboard("2026-11"), { wrapper: Wrapper });
    await waitFor(() => expect(withMonth.result.current.isSuccess).toBe(true));
    expect(urls()).toEqual(["/api/v1/dashboard?month=2026-11"]);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer synthetic-token");
    const without = renderHook(() => useDashboard(), { wrapper: Wrapper });
    await waitFor(() => expect(without.result.current.isSuccess).toBe(true));
    expect(urls().at(-1)).toBe("/api/v1/dashboard");
  });

  it("keeps one cache entry per month", async () => {
    answer();
    const { client, Wrapper } = wrapper();
    for (const m of ["2026-10", "2026-11"]) {
      const { result } = renderHook(() => useDashboard(m), { wrapper: Wrapper });
      await waitFor(() => expect(result.current.isSuccess).toBe(true));
    }
    expect(urls()).toHaveLength(2);
    expect(client.getQueryCache().findAll({ queryKey: ["dashboard"] })).toHaveLength(2);
  });
});

describe("AC-A3 categories hook", () => {
  it("requests /categories with the bearer and returns the items", async () => {
    answer();
    const { result } = renderHook(() => useCategories(), { wrapper: wrapper().Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(urls()).toEqual(["/api/v1/categories"]);
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer synthetic-token");
    expect(result.current.data?.items).toEqual(CATEGORIES.items);
  });
});

describe("AC-A4 hook states", () => {
  it("is loading while pending", () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useDashboard("2026-11"), { wrapper: wrapper().Wrapper });
    expect(result.current.isLoading).toBe(true);
  });

  it("gives the generic error at once on 500, then recovers on refetch", async () => {
    answer(500);
    const { result } = renderHook(() => useDashboard("2026-11"), { wrapper: wrapper().Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(errorMessage(result.current.error)).toBe(he.errorGeneric);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    answer();
    await result.current.refetch();
    await waitFor(() => expect(result.current.data?.firstMonth).toBe("2026-09"));
  });

  it("gives the network error text on a network failure", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { result } = renderHook(() => useDashboard("2026-11"), { wrapper: wrapper().Wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(errorMessage(result.current.error)).toBe(he.errorNetwork);
  });
});

describe("AC-A12 combined hook", () => {
  it("returns figures with names resolved and passes the rest through", async () => {
    answer();
    const { result } = renderHook(() => useMonthFigures("2026-11"), { wrapper: wrapper().Wrapper });
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.data).toBeDefined());
    const { figures, firstMonth, change } = result.current.data!;
    expect(figures.spending.map((r) => r.label)).toEqual([
      "סופר ומכולת",
      "קניות",
      "Synthetic pets",
    ]);
    expect(firstMonth).toBe("2026-09");
    expect(change).toEqual(DASHBOARD.change);
  });

  it("has one error state when categories fail, and one refetch for both", async () => {
    answer(200, 500);
    const { result } = renderHook(() => useMonthFigures("2026-11"), { wrapper: wrapper().Wrapper });
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.data).toBeUndefined();
    answer();
    fetchMock.mockClear();
    await result.current.refetch();
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(urls().sort()).toEqual(["/api/v1/categories", "/api/v1/dashboard?month=2026-11"]);
  });
});
