import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, setToken } from "../src/api/client";
import { barPercent } from "../src/dashboard/chartData";
import { he } from "../src/i18n/he";
import { CATEGORIES, DASHBOARD, month } from "./fixtures";
import { fetchMock, json, renderAt } from "./helpers";
import { serve, sources, toUploadStep } from "./importHelpers";

// S1-42 PR A: jsdom has no layout, so these check the DOM the new look relies on.
beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  clearToken();
});

async function openDashboard(current: unknown, path = "/dashboard") {
  setToken("synthetic-token");
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.includes("/categories") ? json(200, CATEGORIES) : json(200, { ...DASHBOARD, current }),
    ),
  );
  renderAt(path);
  await screen.findByRole("heading", { level: 2 });
}

describe("S1-42 top bar", () => {
  it.each([
    ["/dashboard", he.dashboardTitle],
    ["/import", he.importLink],
    ["/import/history", he.historyButton],
  ])("underlines only the current page link on %s", async (path, current) => {
    setToken("synthetic-token");
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes("/imports")
          ? json(200, { items: [], nextCursor: null })
          : json(200, DASHBOARD),
      ),
    );
    renderAt(path);
    const nav = within(
      (await screen.findByRole("button", { name: he.logoutButton })).closest("nav")!,
    );
    const links = nav.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      he.dashboardTitle,
      he.importLink,
      he.historyButton,
    ]);
    for (const link of links)
      expect(link.getAttribute("aria-current")).toBe(link.textContent === current ? "page" : null);
  });
});

describe("S1-42 dashboard", () => {
  it("puts the expenses first as the main card and shows pill bars for income only", async () => {
    await openDashboard(
      month({
        totalExpensesMinor: 7000,
        spendingByCategory: [{ categoryId: "groceries", amountMinor: 7000 }],
        incomeByCategory: [
          { categoryId: "income", amountMinor: 4000 },
          { categoryId: "salary", amountMinor: 0 },
          { categoryId: "other", amountMinor: -1000 },
        ],
      }),
    );
    const totals = screen.getByText(he.dashboardTotalExpenses).closest("div")!.parentElement!;
    expect(totals.firstElementChild!.textContent).toContain(he.dashboardTotalExpenses);
    const income = screen
      .getByRole("heading", { name: he.dashboardIncomeTitle })
      .closest("section")!;
    const spending = screen
      .getByRole("heading", { name: he.dashboardSpendingTitle })
      .closest("section")!;
    const widths = Array.from(income.querySelectorAll("svg rect:nth-child(2)")).map((rect) =>
      rect.getAttribute("width"),
    );
    expect(widths).toEqual(["100%", "25%", "0%"]);
    expect(spending.querySelector("svg")).toBeNull();
    expect(income.innerHTML).not.toContain("NaN");
  });

  it("does not break with one income row or only zero amounts", async () => {
    await openDashboard(
      month({
        totalIncomeMinor: 0,
        incomeByCategory: [{ categoryId: "income", amountMinor: 0 }],
        spendingByCategory: [{ categoryId: "groceries", amountMinor: -500 }],
        totalExpensesMinor: -500,
      }),
    );
    const income = screen
      .getByRole("heading", { name: he.dashboardIncomeTitle })
      .closest("section")!;
    expect(income.querySelector("svg rect:nth-child(2)")!.getAttribute("width")).toBe("0%");
    expect(document.body.innerHTML).not.toContain("NaN");
  });

  it("barPercent is 0 to 100 for any amount", () => {
    expect(barPercent(50, 100)).toBe(50);
    expect(barPercent(-50, 100)).toBe(50);
    expect(barPercent(0, 100)).toBe(0);
    expect(barPercent(0, 0)).toBe(0);
    expect(barPercent(5, Number.NaN)).toBe(0);
    expect(barPercent(500, 100)).toBe(100);
  });
});

describe("S1-42 PR B round 2 texts", () => {
  it("shows the net cash flow hint under its label", async () => {
    await openDashboard(DASHBOARD.current);
    const hint = screen.getByText(he.dashboardNetCashFlowHint);
    expect(hint.textContent).toBe("הכנסות פחות הוצאות");
    expect(hint.parentElement!.textContent).toContain(he.dashboardNetCashFlow);
  });

  it("shows the same continue hint when there are no sources yet", async () => {
    setToken("synthetic-token");
    serve({ "GET /import-sources": sources([]) });
    renderAt("/import");
    const hint = await screen.findByText(he.importNextHint);
    expect(hint.textContent).toBe("כדי להמשיך, יש לבחור מקור או ליצור מקור חדש.");
    const next = screen.getByRole("button", { name: he.importNextButton });
    expect(next.getAttribute("aria-describedby")).toBe(hint.id);
  });

  it("shows the expenses hint under the label and before the amount, also for a credit", async () => {
    await openDashboard(DASHBOARD.current);
    const hint = screen.getByText(he.dashboardTotalExpensesHint);
    expect(hint.textContent).toBe("לאחר קיזוז החזרים בקטגוריות הוצאה");
    const card = hint.parentElement!;
    expect(card.firstElementChild!.textContent).toContain(he.dashboardTotalExpenses);
    expect(card.lastElementChild).toBe(hint);
    cleanup();
    await openDashboard(
      month({
        totalExpensesMinor: -1200,
        spendingByCategory: [{ categoryId: "fees", amountMinor: -1200 }],
      }),
    );
    expect(screen.getAllByText(he.dashboardCredit).length).toBeGreaterThan(0);
    expect(screen.getByText(he.dashboardTotalExpensesHint)).toBeTruthy();
  });

  it("shows the source help always and the continue hint only while no source is selected", async () => {
    setToken("synthetic-token");
    serve({ "GET /import-sources": sources() });
    renderAt("/import");
    const radio = await screen.findByLabelText<HTMLInputElement>("Card A");
    expect(screen.getByText(he.importSourceHelp)).toBeTruthy();
    const next = screen.getByRole("button", { name: he.importNextButton });
    expect((next as HTMLButtonElement).disabled).toBe(true);
    const hint = screen.getByText(he.importNextHint);
    expect(hint.textContent).toBe("כדי להמשיך, יש לבחור מקור או ליצור מקור חדש.");
    expect(next.getAttribute("aria-describedby")).toBe(hint.id);
    fireEvent.click(radio);
    expect(screen.queryByText(he.importNextHint)).toBeNull();
    expect((next as HTMLButtonElement).disabled).toBe(false);
    expect(next.getAttribute("aria-describedby")).toBeNull();
    expect(screen.getByText(he.importSourceHelp)).toBeTruthy();
  });

  it("makes the whole source row one label around a radio", async () => {
    setToken("synthetic-token");
    serve({ "GET /import-sources": sources() });
    renderAt("/import");
    const radio = await screen.findByLabelText<HTMLInputElement>("Card A");
    const label = radio.closest("label")!;
    expect(label.firstElementChild).toBe(radio);
    fireEvent.click(label);
    expect(radio.checked).toBe(true);
  });
});

describe("S1-42 import", () => {
  it("marks the drag state on the drop area and clears it on leave and drop", async () => {
    setToken("synthetic-token");
    serve({ "GET /import-sources": sources() });
    await toUploadStep();
    const zone = screen.getByText(he.importDropHint).closest("button")!;
    const before = zone.className;
    fireEvent.dragOver(zone);
    expect(zone.className).not.toBe(before);
    fireEvent.dragLeave(zone);
    expect(zone.className).toBe(before);
    fireEvent.dragOver(zone);
    fireEvent.drop(zone, { dataTransfer: { files: [] } });
    expect(zone.className).toBe(before);
  });

  it("distinguishes the current step from the done and upcoming steps", async () => {
    setToken("synthetic-token");
    serve({ "GET /import-sources": sources() });
    await toUploadStep();
    const steps = within(screen.getByRole("list", { name: he.importSteps })).getAllByRole(
      "listitem",
    );
    expect(steps.map((step) => step.getAttribute("aria-current"))).toEqual([null, "step", null]);
    expect(new Set(steps.map((step) => step.className)).size).toBe(3);
  });
});
