import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, setToken } from "../src/api/client";
import { createQueryClient } from "../src/queryClient";
import { he } from "../src/i18n/he";
import { CATEGORIES, CUSTOM_ID, DASHBOARD, EMPTY_DASHBOARD, month } from "./fixtures";
import {
  apiError,
  authResponse,
  button,
  currentPath,
  fetchMock,
  fillLogin,
  json,
  queryClient,
  renderAt,
  settle,
  submit,
} from "./helpers";

const LRM = "‎";

const view = (current: Record<string, unknown>, firstMonth: string | null = "2026-09") => ({
  ...DASHBOARD,
  current,
  firstMonth,
});

// A total or a row is split into spans (label, hidden ": ", amount); its textContent is unchanged,
// so the query matches the whole element text instead of one text node.
const whole = (text: string) => (_content: string, element: Element | null) =>
  element !== null && element.matches("p, li") && element.textContent === text;

const dashboardUrls = () =>
  fetchMock.mock.calls.map((call) => call[0] as string).filter((url) => url.includes("/dashboard"));

type Answer = Response | Promise<Response>;

function serve(
  dashboard: (url: string) => Answer,
  categories: () => Answer = () => json(200, CATEGORIES),
) {
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(url.includes("/categories") ? categories() : dashboard(url)),
  );
}

const byMonth = (months: Record<string, unknown>) => (url: string) => {
  const requested = /month=(\d{4}-\d{2})/.exec(url)?.[1] ?? "current";
  return json(200, months[requested]);
};

async function open() {
  setToken("synthetic-token");
  renderAt("/dashboard");
  await screen.findByRole("heading", { level: 2 });
}

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  clearToken();
});

describe("AC-B2 first load and month label", () => {
  it("requests no month, shows the Hebrew month, and asks again on a new visit", async () => {
    serve(() => json(200, DASHBOARD));
    await open();
    expect(dashboardUrls()).toEqual(["/api/v1/dashboard"]);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("נובמבר 2026");
    document.body.innerHTML = "";
    await open();
    expect(dashboardUrls()).toEqual(["/api/v1/dashboard", "/api/v1/dashboard"]);
  });
});

describe("AC-B3 totals", () => {
  it("shows the figures next to their labels", async () => {
    serve(() => json(200, DASHBOARD));
    await open();
    expect(screen.getByText(whole(`${he.dashboardTotalIncome}: ${LRM}₪10000.00`))).toBeTruthy();
    expect(screen.getByText(whole(`${he.dashboardTotalExpenses}: ${LRM}₪250.50`))).toBeTruthy();
    expect(screen.getByText(whole(`${he.dashboardNetCashFlow}: ${LRM}₪9749.50`))).toBeTruthy();
  });

  it("shows a negative total of expenses as a credit and keeps the net sign", async () => {
    serve(() =>
      json(
        200,
        view(
          month({
            totalExpensesMinor: -1200,
            netCashFlowMinor: -5000,
            totalIncomeMinor: 1,
            spendingByCategory: [{ categoryId: "fees", amountMinor: -1200 }],
          }),
        ),
      ),
    );
    await open();
    const expenses = screen.getByText(
      (_content, element) =>
        element?.matches("p") === true &&
        element.textContent.startsWith(`${he.dashboardTotalExpenses}:`),
    );
    expect(expenses.textContent).toBe(
      `${he.dashboardTotalExpenses}: ${LRM}₪12.00 ${he.dashboardCredit}`,
    );
    expect(expenses.textContent).not.toContain("-");
    expect(screen.getByText(whole(`${he.dashboardNetCashFlow}: ${LRM}-₪50.00`))).toBeTruthy();
  });
});

describe("AC-B4 chart on the screen", () => {
  it("shows one chart for spending and none for an income-only month", async () => {
    serve(() => json(200, DASHBOARD));
    await open();
    expect(screen.getAllByRole("img", { name: he.dashboardChartDescription })).toHaveLength(1);
    document.body.innerHTML = "";
    serve(() =>
      json(200, view(month({ incomeByCategory: [{ categoryId: "income", amountMinor: 500 }] }))),
    );
    await open();
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("AC-B6 category list", () => {
  const rows = [
    { categoryId: "groceries", amountMinor: -10000 },
    { categoryId: "health", amountMinor: 0 },
    { categoryId: CUSTOM_ID, amountMinor: 300 },
  ];

  it("lists sections in order with credit labels only on spending", async () => {
    serve(() =>
      json(
        200,
        view(
          month({
            spendingByCategory: rows,
            incomeByCategory: [{ categoryId: "income", amountMinor: -5000 }],
          }),
        ),
      ),
    );
    await open();
    const items = screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(items).toEqual([
      `${he.categories.groceries}: ${LRM}₪100.00 ${he.dashboardCredit}`,
      `Synthetic pets: ${LRM}₪3.00`,
      `${he.categories.health}: ${LRM}₪0.00`,
      `${he.categories.income}: ${LRM}-₪50.00`,
    ]);
    expect(screen.getByRole("heading", { name: he.dashboardSpendingTitle })).toBeTruthy();
    expect(screen.getByRole("heading", { name: he.dashboardIncomeTitle })).toBeTruthy();
  });

  it("hides a section without rows and shows a name as literal text", async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes("/categories")
          ? json(200, { items: [{ ...CATEGORIES.items[2]!, name: "<b>x</b>" }] })
          : json(
              200,
              view(month({ spendingByCategory: [{ categoryId: CUSTOM_ID, amountMinor: 100 }] })),
            ),
      ),
    );
    await open();
    expect(screen.queryByRole("heading", { name: he.dashboardIncomeTitle })).toBeNull();
    expect(screen.getByText(whole(`<b>x</b>: ${LRM}₪1.00`))).toBeTruthy();
    expect(document.querySelector("li b")).toBeNull();
  });
});

describe("AC-B7 previous and next arrows", () => {
  const months = {
    current: view(
      month({ month: "2026-11", spendingByCategory: [{ categoryId: "fees", amountMinor: 1 }] }),
    ),
    "2026-10": view(
      month({ month: "2026-10", spendingByCategory: [{ categoryId: "fees", amountMinor: 1 }] }),
    ),
    "2026-09": view(
      month({ month: "2026-09", spendingByCategory: [{ categoryId: "fees", amountMinor: 1 }] }),
    ),
    "2026-11": view(
      month({ month: "2026-11", spendingByCategory: [{ categoryId: "fees", amountMinor: 1 }] }),
    ),
  };
  const previous = () => button(he.dashboardPreviousMonth);
  const next = () => button(he.dashboardNextMonth);
  const click = async (control: HTMLButtonElement, label: string) => {
    fireEvent.click(control);
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(label);
      expect(screen.queryByText(he.loading)).toBeNull();
    });
  };

  it("walks between the first month and the current month", async () => {
    serve(byMonth(months));
    await open();
    expect(next().disabled).toBe(true);
    expect(previous().disabled).toBe(false);
    expect(previous().textContent).toBe("→");
    expect(next().textContent).toBe("←");
    await click(previous(), "אוקטובר 2026");
    expect(dashboardUrls().at(-1)).toBe("/api/v1/dashboard?month=2026-10");
    expect(next().disabled).toBe(false);
    await click(previous(), "ספטמבר 2026");
    expect(previous().disabled).toBe(true);
    await click(next(), "אוקטובר 2026");
    await click(next(), "נובמבר 2026");
    expect(dashboardUrls().at(-1)).toBe("/api/v1/dashboard?month=2026-11");
    expect(next().disabled).toBe(true);
  });

  it("disables previous when there is no first month", async () => {
    serve(() =>
      json(
        200,
        view(month({ spendingByCategory: [{ categoryId: "fees", amountMinor: 1 }] }), null),
      ),
    );
    await open();
    expect(previous().disabled).toBe(true);
    expect(next().disabled).toBe(true);
  });

  it("disables both arrows while a month loads", async () => {
    let answer: (response: Response) => void = () => undefined;
    serve((url) =>
      url.includes("month=")
        ? new Promise<Response>((resolve) => (answer = resolve))
        : json(200, months.current),
    );
    await open();
    fireEvent.click(previous());
    await screen.findByText(he.loading);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("אוקטובר 2026");
    expect(previous().disabled).toBe(true);
    expect(next().disabled).toBe(true);
    await settle(() => answer(json(200, months["2026-10"])));
    await waitFor(() => expect(screen.queryByText(he.loading)).toBeNull());
  });
});

describe("AC-B8 screen states", () => {
  it("shows only the loading text while pending", () => {
    setToken("synthetic-token");
    fetchMock.mockReturnValue(new Promise(() => undefined));
    renderAt("/dashboard");
    expect(screen.getByRole("status").textContent).toBe(he.loading);
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("shows the empty text with the header and no totals or chart", async () => {
    serve(() => json(200, EMPTY_DASHBOARD));
    await open();
    expect(screen.getByText(he.dashboardEmpty)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("דצמבר 2026");
    expect(screen.queryByText(new RegExp(he.dashboardTotalIncome))).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the error and retry, not the loading text, when one request fails and one is pending", async () => {
    setToken("synthetic-token");
    serve(
      () => apiError(500, "INTERNAL_ERROR"),
      () => new Promise<Response>(() => undefined),
    );
    renderAt("/dashboard");
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toBe(he.errorInternal);
    expect(screen.getByRole("button", { name: he.retryButton })).toBeTruthy();
    expect(screen.queryByText(he.loading)).toBeNull();
  });

  it("shows the error when categories fail", async () => {
    setToken("synthetic-token");
    serve(
      () => json(200, DASHBOARD),
      () => apiError(503, "SERVICE_UNAVAILABLE"),
    );
    renderAt("/dashboard");
    expect((await screen.findByRole("alert")).textContent).toBe(he.errorServiceUnavailable);
  });

  it("shows the network text on a network failure and never the server message", async () => {
    setToken("synthetic-token");
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderAt("/dashboard");
    expect((await screen.findByRole("alert")).textContent).toBe(he.errorNetwork);
    expect(document.body.textContent).not.toContain("server text");
  });
});

describe("AC-B9 retry", () => {
  it("re-requests after a first failure and shows the content", async () => {
    setToken("synthetic-token");
    let failing = true;
    serve(() => (failing ? apiError(500, "INTERNAL_ERROR") : json(200, DASHBOARD)));
    renderAt("/dashboard");
    await screen.findByRole("alert");
    failing = false;
    fireEvent.click(button(he.retryButton));
    await screen.findByText(whole(`${he.dashboardTotalIncome}: ${LRM}₪10000.00`));
    expect(dashboardUrls()).toEqual(["/api/v1/dashboard", "/api/v1/dashboard"]);
  });

  it("re-requests the same month after a failed month, with the arrows of the last month", async () => {
    const shown = view(
      month({ month: "2026-11", spendingByCategory: [{ categoryId: "fees", amountMinor: 1 }] }),
    );
    let failing = true;
    serve((url) =>
      url.includes("month=2026-10") && failing ? apiError(500, "INTERNAL_ERROR") : json(200, shown),
    );
    await open();
    fireEvent.click(button(he.dashboardPreviousMonth));
    await screen.findByRole("alert");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("נובמבר 2026");
    expect(button(he.dashboardPreviousMonth)).toBeTruthy();
    failing = false;
    fireEvent.click(button(he.retryButton));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(dashboardUrls().filter((url) => url.endsWith("month=2026-10"))).toHaveLength(2);
  });

  it("gives every control an accessible name", async () => {
    serve(() => json(200, DASHBOARD));
    await open();
    for (const name of [he.dashboardPreviousMonth, he.dashboardNextMonth, he.logoutButton]) {
      expect(button(name)).toBeTruthy();
    }
    expect(
      within(screen.getByRole("main")).getByRole("img", { name: he.dashboardChartDescription }),
    ).toBeTruthy();
  });
});

describe("AC-B10 cache is cleared when the session ends", () => {
  const forToken = (answers: Record<string, unknown>) => (url: string, init: RequestInit) => {
    const bearer = (init.headers as Record<string, string>).Authorization;
    if (url.includes("/auth/logout")) return Promise.resolve(new Response(null, { status: 204 }));
    if (url.includes("/auth/login")) return Promise.resolve(authResponse("token-b"));
    if (url.includes("/categories")) return Promise.resolve(json(200, CATEGORIES));
    return Promise.resolve(json(200, answers[bearer ?? ""]));
  };
  const a = view(
    month({
      totalIncomeMinor: 111100,
      spendingByCategory: [{ categoryId: CUSTOM_ID, amountMinor: 100 }],
    }),
  );
  const b = view(
    month({
      totalIncomeMinor: 222200,
      spendingByCategory: [{ categoryId: "fees", amountMinor: 100 }],
    }),
  );

  it("shows nothing of account A to account B after logout", async () => {
    fetchMock.mockImplementation(forToken({ "Bearer synthetic-token": a, "Bearer token-b": b }));
    await open();
    await screen.findByText(whole(`${he.dashboardTotalIncome}: ${LRM}₪1111.00`));
    await submit(he.logoutButton);
    expect(currentPath()).toBe("/login");
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    const requestsBefore = dashboardUrls().length;
    fillLogin();
    await submit(he.loginButton);
    await screen.findByText(whole(`${he.dashboardTotalIncome}: ${LRM}₪2222.00`));
    expect(dashboardUrls().length).toBeGreaterThan(requestsBefore);
    expect(document.body.textContent).not.toContain("Synthetic pets");
    expect(document.body.textContent).not.toContain("1111.00");
  });

  it("does not show account A while B loads", async () => {
    fetchMock.mockImplementation(forToken({ "Bearer synthetic-token": a }));
    await open();
    await submit(he.logoutButton);
    fetchMock.mockImplementation((url: string) =>
      url.includes("/auth/login")
        ? Promise.resolve(authResponse("token-b"))
        : new Promise<Response>(() => undefined),
    );
    fillLogin();
    await submit(he.loginButton);
    expect(screen.getByText(he.loading)).toBeTruthy();
    expect(document.body.textContent).not.toContain("1111.00");
  });

  it("clears the cache when a 401 ends the session", async () => {
    fetchMock.mockImplementation(forToken({ "Bearer synthetic-token": a, "Bearer token-b": b }));
    await open();
    await screen.findByText(whole(`${he.dashboardTotalIncome}: ${LRM}₪1111.00`));
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes("/auth/login")
          ? authResponse("token-b")
          : apiError(401, "AUTH_UNAUTHENTICATED"),
      ),
    );
    await settle(() => void queryClient.refetchQueries({ queryKey: ["dashboard"] }));
    await screen.findByText(he.sessionExpired);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    fetchMock.mockImplementation(forToken({ "Bearer token-b": b }));
    fillLogin();
    await submit(he.loginButton);
    await screen.findByText(whole(`${he.dashboardTotalIncome}: ${LRM}₪2222.00`));
    expect(document.body.textContent).not.toContain("1111.00");
  });
});

describe("AC-B12 no refetch on window focus", () => {
  it("sets refetchOnWindowFocus to false on the client", () => {
    expect(createQueryClient().getDefaultOptions().queries?.refetchOnWindowFocus).toBe(false);
  });

  it("makes no new request when the window gets focus", async () => {
    serve(() => json(200, DASHBOARD));
    await open();
    const before = fetchMock.mock.calls.length;
    await settle(() => {
      window.dispatchEvent(new Event("focus"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(fetchMock.mock.calls.length).toBe(before);
  });
});
