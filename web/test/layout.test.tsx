import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, setToken } from "../src/api/client";
import { he } from "../src/i18n/he";
import { CATEGORIES, CUSTOM_ID, DASHBOARD, EMPTY_DASHBOARD, month } from "./fixtures";
import { apiError, button, fetchMock, json, renderAt, submit, type } from "./helpers";

// jsdom has no layout and CSS modules are not processed, so these tests check the DOM structure
// the styling relies on (AC-4, AC-5, AC-13, AC-14, AC-16, AC-17); the look is a manual check (AC-8).

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  clearToken();
});

const position = (a: Node, b: Node) => a.compareDocumentPosition(b);

describe.each(["/login", "/register"])("AC-13 and AC-14 on %s", (path) => {
  it("shows the wordmark and subtitle above the single h1, as plain text", () => {
    renderAt(path);
    const wordmark = screen.getByText(he.appName);
    const subtitle = screen.getByText(he.authSubtitle);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(position(wordmark, subtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(position(subtitle, heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(wordmark.closest("h1, h2, h3, a")).toBeNull();
  });

  it("puts the brand block first in main, outside the card, with the logo, wordmark and subtitle once", () => {
    renderAt(path);
    const main = screen.getByRole("main");
    const brand = main.firstElementChild!;
    const card = screen.getByRole("heading", { level: 1 }).parentElement!;
    expect(brand).not.toBe(card);
    expect(card.contains(brand)).toBe(false);
    expect(position(brand, card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(brand.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
    expect(within(brand as HTMLElement).getAllByText(he.appName)).toHaveLength(1);
    expect(within(brand as HTMLElement).getAllByText(he.authSubtitle)).toHaveLength(1);
  });

  it("puts the toggle in the same wrapper as the password input, before the error", async () => {
    renderAt(path);
    const field = screen.getByLabelText<HTMLInputElement>(he.passwordLabel);
    const toggle = screen.getByRole<HTMLButtonElement>("button", { name: he.showPasswordLabel });
    expect(toggle.parentElement).toBe(field.parentElement);
    expect(toggle.type).toBe("button");
    expect(toggle.textContent).toBe(he.showPasswordText);
    expect(position(field, toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(toggle);
    expect(field.type).toBe("text");
    expect(toggle.getAttribute("aria-label")).toBe(he.hidePasswordLabel);
    expect(toggle.textContent).toBe(he.hidePasswordText);
    expect(fetchMock).not.toHaveBeenCalled();

    await submit(path === "/login" ? he.loginButton : he.registerButton);
    const error = await screen.findByText(he.fieldPasswordRequired);
    expect(error.id).toBe("password-error");
    expect(field.getAttribute("aria-describedby")).toBe("password-error");
    expect(position(field.parentElement!, error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field.parentElement!.contains(error)).toBe(false);
  });

  it("disables the toggle together with the input while pending", async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => undefined));
    renderAt(path);
    type(he.emailLabel, "a@example.com");
    type(he.passwordLabel, "synthetic-long-pass");
    await submit(path === "/login" ? he.loginButton : he.registerButton);
    expect(button(he.showPasswordLabel).disabled).toBe(true);
  });
});

async function openDashboard(body: unknown) {
  setToken("synthetic-token");
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(url.includes("/categories") ? json(200, CATEGORIES) : json(200, body)),
  );
  renderAt("/dashboard");
  await screen.findByRole("heading", { level: 2 });
}

const view = (current: Record<string, unknown>) => ({ ...DASHBOARD, current });

describe("AC-4 dashboard layout", () => {
  it("has the wordmark and logout in the top bar and the h1 in the content", async () => {
    await openDashboard(DASHBOARD);
    const logout = button(he.logoutButton);
    const bar = logout.closest("header")!;
    expect(within(bar).getByText(he.appName)).toBeTruthy();
    expect(within(bar).queryByRole("heading")).toBeNull();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(bar.contains(screen.getByRole("heading", { level: 1 }))).toBe(false);
    expect(bar.closest("header")).not.toBeNull();
  });

  it("shows each total as one container with a label and an amount", async () => {
    await openDashboard(DASHBOARD);
    const income = screen.getByText(he.dashboardTotalIncome).parentElement!;
    const totals = income.parentElement!;
    expect(totals.children).toHaveLength(3);
    // The net card wraps its label: amount paragraph and the hint under the label (S1-42 PR B).
    for (const total of Array.from(totals.children))
      expect((total.querySelector(":scope > p") ?? total).children).toHaveLength(3);
    expect(income.children[2]!.textContent).toBe("‎₪10000.00");
  });

  it("keeps the arrows in one row around the month name", async () => {
    await openDashboard(DASHBOARD);
    const header = screen.getByRole("heading", { level: 2 }).parentElement!;
    expect(Array.from(header.children).map((child) => child.tagName)).toEqual([
      "BUTTON",
      "H2",
      "BUTTON",
    ]);
  });
});

describe("AC-5 chart card", () => {
  it("puts the chart in its own card with no totals and no list", async () => {
    await openDashboard(DASHBOARD);
    const card = screen.getByRole("img", { name: he.dashboardChartDescription }).parentElement!;
    expect(card.parentElement).toBe(screen.getByRole("heading", { level: 1 }).parentElement);
    expect(within(card).queryByText(he.dashboardTotalIncome)).toBeNull();
    expect(within(card).queryByRole("list")).toBeNull();
  });
});

describe("AC-16 credit badge", () => {
  it("shows the badge only on the credit row and the credit total", async () => {
    await openDashboard(
      view(
        month({
          totalExpensesMinor: -1200,
          spendingByCategory: [
            { categoryId: "fees", amountMinor: -1200 },
            { categoryId: "health", amountMinor: 300 },
            { categoryId: CUSTOM_ID, amountMinor: 0 },
          ],
        }),
      ),
    );
    const badges = screen.getAllByText(he.dashboardCredit);
    expect(badges).toHaveLength(2);
    const expenses = screen.getByText(he.dashboardTotalExpenses).parentElement!;
    expect(expenses.contains(badges[0]!)).toBe(true);
    const rows = screen.getAllByRole("listitem");
    const creditRows = rows.filter((row) => row.textContent.endsWith(he.dashboardCredit));
    expect(creditRows).toHaveLength(1);
    expect(creditRows[0]!.contains(badges[1]!)).toBe(true);
    expect(creditRows[0]!.textContent).not.toContain("-");
    expect(expenses.textContent).not.toContain("-");
  });

  it("shows no badge when nothing is a credit", async () => {
    await openDashboard(DASHBOARD);
    expect(screen.queryByText(he.dashboardCredit)).toBeNull();
  });
});

describe("AC-17 empty and error cards", () => {
  it("shows the empty message alone in its own card below the month header", async () => {
    await openDashboard(EMPTY_DASHBOARD);
    const message = screen.getByText(he.dashboardEmpty);
    const card = message.parentElement!;
    expect(card.children).toHaveLength(1);
    const header = screen.getByRole("heading", { level: 2 }).parentElement!;
    expect(card.parentElement).toBe(header.parentElement);
    expect(position(header, card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows the error and the retry button together in one card", async () => {
    setToken("synthetic-token");
    fetchMock.mockImplementation(() => Promise.resolve(apiError(500, "INTERNAL_ERROR")));
    renderAt("/dashboard");
    const alert = await screen.findByRole("alert");
    const card = alert.parentElement!;
    expect(card.children).toHaveLength(2);
    expect(within(card).getByRole("button", { name: he.retryButton })).toBeTruthy();
  });
});
