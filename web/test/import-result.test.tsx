import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setToken } from "../src/api/client";
import { currentMonth, formatDateOnly } from "../src/format";
import { he } from "../src/i18n/he";
import { apiError, button, currentPath, fetchMock, json, renderAt, settle } from "./helpers";
import { CATEGORIES, DASHBOARD } from "./fixtures";
import { detail, serve, sources, toPreview } from "./importHelpers";

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  setToken("synthetic-token");
});

const counts = (overrides: Record<string, number> = {}) => ({
  totalRows: 6,
  accepted: 3,
  rejected: 2,
  duplicates: 1,
  imported: 0,
  ...overrides,
});

const summary = (id: string, overrides: Record<string, unknown> = {}) => ({
  ...detail({ id, ...overrides }),
  sample: undefined,
  rejectedRows: undefined,
});

async function confirm(overrides: Record<string, unknown> = {}) {
  await toPreview(overrides, {
    "POST /imports/i1/commit": () =>
      json(
        200,
        detail({
          ...overrides,
          status: "completed",
          sample: undefined,
          counts: counts({ imported: 3 }),
        }),
      ),
  });
  await settle(() => fireEvent.click(button(he.importConfirm)));
  await screen.findByRole("heading", { name: he.importCompleted });
}

const dashboardLink = () => screen.getByRole("link", { name: he.importToDashboard });

describe("success card", () => {
  it("shows the imported and duplicate counts and replaces the preview", async () => {
    await confirm();
    const card = screen.getByRole("heading", { name: he.importCompleted }).parentElement!;
    expect(within(card).getByText(he.importResultImported.replace("{{count}}", "3"))).toBeTruthy();
    expect(
      within(card).getByText(he.importResultDuplicates.replace("{{count}}", "1")),
    ).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("heading", { name: he.importPreviewTitle })).toBeNull();
  });

  it("opens the dashboard on the month of dateRange.to", async () => {
    await confirm();
    expect(dashboardLink().getAttribute("href")).toBe("/dashboard?month=2026-11");
  });

  it("caps a month after the current one at the current month", async () => {
    await confirm({ dateRange: { from: "2099-01-02", to: "2099-05-20" } });
    expect(dashboardLink().getAttribute("href")).toBe(`/dashboard?month=${currentMonth()}`);
  });

  it("opens the current month when dateRange is null", async () => {
    await confirm({ dateRange: null });
    expect(dashboardLink().getAttribute("href")).toBe(`/dashboard?month=${currentMonth()}`);
  });

  it("lands on the dashboard showing that month", async () => {
    await confirm();
    serve({
      "GET /dashboard": () => json(500, {}),
      "GET /categories": () => json(500, {}),
    });
    await settle(() => fireEvent.click(dashboardLink()));
    expect(currentPath()).toBe("/dashboard");
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some((c) => String(c[0]).endsWith("/dashboard?month=2026-11")),
      ).toBe(true),
    );
  });

  it("restarts the flow with another import", async () => {
    await confirm();
    fireEvent.click(screen.getByRole("button", { name: he.importAnother }));
    expect(screen.getByRole("heading", { name: he.importSourcesTitle })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: he.importCompleted })).toBeNull();
  });
});

describe("restart after a 409 on confirm", () => {
  it.each(["IMPORT_NOT_PENDING", "IMPORT_EXPIRED"])(
    "offers upload again after %s",
    async (code) => {
      await toPreview({}, { "POST /imports/i1/commit": () => apiError(409, code) });
      await settle(() => fireEvent.click(button(he.importConfirm)));
      await screen.findByRole("alert");
      fireEvent.click(button(he.importUploadAgain));
      expect(screen.getByText(he.importDropHint)).toBeTruthy();
      expect(screen.queryByRole("heading", { name: he.importPreviewTitle })).toBeNull();
    },
  );

  it("does not offer it for other errors", async () => {
    await toPreview({}, { "POST /imports/i1/commit": () => apiError(500, "INTERNAL_ERROR") });
    await settle(() => fireEvent.click(button(he.importConfirm)));
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: he.importUploadAgain })).toBeNull();
  });

  it("disables confirm while upload again is shown", async () => {
    await toPreview({}, { "POST /imports/i1/commit": () => apiError(409, "IMPORT_EXPIRED") });
    await settle(() => fireEvent.click(button(he.importConfirm)));
    await screen.findByRole("button", { name: he.importUploadAgain });
    expect(button(he.importConfirm).disabled).toBe(true);
  });
});

describe("preview edge cases", () => {
  it("says there are no new rows when the import has no date range", async () => {
    await toPreview({
      dateRange: null,
      sample: [],
      counts: counts({ accepted: 0, duplicates: 6, rejected: 0 }),
      rejectedRows: [],
    });
    expect(screen.getByText(he.importNoAccepted)).toBeTruthy();
    expect(screen.queryByText(/טווח תאריכים/)).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("tells the user when the rejected rows list is cut short", async () => {
    await toPreview({ counts: counts({ rejected: 150, totalRows: 154 }) });
    expect(
      screen.getByText(
        he.importRejectedTruncated.replace("{{shown}}", "2").replace("{{total}}", "150"),
      ),
    ).toBeTruthy();
  });

  it("shows no notice when every rejected row is listed", async () => {
    await toPreview();
    expect(screen.queryByText(/מוצגות רק/)).toBeNull();
  });
});

describe("top bar", () => {
  it.each([["/dashboard"], ["/import"], ["/import/history"]])(
    "has the import link, history link and logout together on %s",
    async (path) => {
      serve({
        "GET /dashboard": () => json(500, {}),
        "GET /categories": () => json(500, {}),
        "GET /import-sources": sources(),
        "GET /imports": () => json(200, { items: [], nextCursor: null }),
      });
      renderAt(path);
      const bar = screen.getByRole("banner");
      expect(within(bar).getByRole("link", { name: he.importLink })).toBeTruthy();
      expect(within(bar).getByRole("link", { name: he.historyButton })).toBeTruthy();
      expect(within(bar).getByRole("button", { name: he.logoutButton })).toBeTruthy();
      expect(screen.getAllByRole("link", { name: he.importLink })).toHaveLength(1);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      await settle(() => undefined);
    },
  );

  it("opens the history from the top bar of the import page", async () => {
    serve({
      "GET /import-sources": sources(),
      "GET /imports": () => json(200, { items: [], nextCursor: null }),
    });
    renderAt("/import");
    fireEvent.click(screen.getByRole("link", { name: he.historyButton }));
    expect(currentPath()).toBe("/import/history");
    expect(await screen.findByText(he.historyEmpty)).toBeTruthy();
  });
});

const page = (items: unknown[], nextCursor: string | null) => json(200, { items, nextCursor });

describe("history", () => {
  it("lists imports newest first with a status badge, date range and counts", async () => {
    serve({
      "GET /imports": () =>
        page(
          [
            summary("i2", { status: "completed", counts: counts({ imported: 3 }) }),
            summary("i1", { status: "cancelled", dateRange: null }),
          ],
          null,
        ),
    });
    renderAt("/import/history");
    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText(he.importStatus.completed)).toBeTruthy();
    expect(within(items[1]!).getByText(he.importStatus.cancelled)).toBeTruthy();
    expect(items[0]!.textContent).toContain(formatDateOnly("2026-11-20"));
    expect(items[0]!.textContent).toContain(
      he.historyItemCounts
        .replace("{{total}}", "6")
        .replace("{{accepted}}", "3")
        .replace("{{rejected}}", "2")
        .replace("{{duplicates}}", "1"),
    );
    expect(screen.queryByRole("button", { name: he.historyLoadMore })).toBeNull();
  });

  it.each(["previewed", "expired"] as const)("shows the %s badge", async (status) => {
    serve({ "GET /imports": () => page([summary("i1", { status })], null) });
    renderAt("/import/history");
    expect(await screen.findByText(he.importStatus[status])).toBeTruthy();
  });

  it("loads the next page by cursor and hides the button at the end", async () => {
    serve({
      "GET /imports": () => page([summary("i2")], "cursor-1"),
      "GET /imports?cursor=cursor-1": () => page([summary("i1")], null),
    });
    renderAt("/import/history");
    await screen.findAllByRole("listitem");
    await settle(() => fireEvent.click(button(he.historyLoadMore)));
    await waitFor(() => expect(screen.getAllByRole("listitem")).toHaveLength(2));
    expect(screen.queryByRole("button", { name: he.historyLoadMore })).toBeNull();
  });

  it("says there are no new rows for an import without a date range", async () => {
    serve({ "GET /imports": () => page([summary("i1", { dateRange: null })], null) });
    renderAt("/import/history");
    const item = (await screen.findAllByRole("listitem"))[0]!;
    expect(within(item).getByText(he.importNoAccepted)).toBeTruthy();
    expect(item.textContent).not.toContain("טווח תאריכים");
  });

  it("shows the empty text when there are no imports", async () => {
    serve({ "GET /imports": () => page([], null) });
    renderAt("/import/history");
    expect(await screen.findByText(he.historyEmpty)).toBeTruthy();
  });

  it("shows a Hebrew message when the list fails", async () => {
    serve({ "GET /imports": () => apiError(500, "INTERNAL_ERROR") });
    renderAt("/import/history");
    expect((await screen.findByRole("alert")).textContent).toBe(he.errorInternal);
  });
});

describe("import detail", () => {
  it("opens one import from the history and shows counts and rejected rows", async () => {
    serve({
      "GET /imports": () => page([summary("i1", { status: "completed" })], null),
      "GET /imports/i1": () =>
        json(
          200,
          detail({ status: "completed", sample: undefined, counts: counts({ imported: 3 }) }),
        ),
    });
    renderAt("/import/history");
    fireEvent.click(await screen.findByRole("link", { name: he.historyOpen }));
    await screen.findByRole("heading", { name: he.detailTitle });
    expect(currentPath()).toBe("/import/history/i1");
    expect(await screen.findByText(he.importStatus.completed)).toBeTruthy();
    expect(screen.getByText(he.importResultImported.replace("{{count}}", "3"))).toBeTruthy();
    expect(screen.getByText(he.rowReasons.ROW_INVALID_DATE).closest("li")?.textContent).toContain(
      "7, 9",
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("renders a previewed import's sample as text with credits labelled and no minus", async () => {
    serve({ "GET /imports/i1": () => json(200, detail()) });
    renderAt("/import/history/i1");
    const rows = within(await screen.findByRole("table"))
      .getAllByRole("row")
      .slice(1);
    expect(rows[0]?.textContent).toContain("<b>Synthetic Shop</b>");
    expect(rows[0]?.querySelector("b")).toBeNull();
    expect(rows[1]?.textContent).toContain(he.dashboardCredit);
    expect(screen.getByRole("table").textContent).not.toContain("-₪");
  });

  it("shows a Hebrew message for an unknown import", async () => {
    serve({ "GET /imports/nope": () => apiError(404, "IMPORT_NOT_FOUND") });
    renderAt("/import/history/nope");
    expect((await screen.findByRole("alert")).textContent).toBe(he.importErrorNotFound);
    expect(screen.getByRole("link", { name: he.historyBack })).toBeTruthy();
  });
});

describe("month URL parameter", () => {
  const requested = () =>
    fetchMock.mock.calls.map((c) => String(c[0])).filter((url) => url.includes("/dashboard"));

  async function openAt(path: string) {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url.includes("/categories") ? json(200, CATEGORIES) : json(200, DASHBOARD)),
    );
    renderAt(path);
    await screen.findByRole("heading", { level: 2 });
  }

  it("shows the month from ?month=YYYY-MM", async () => {
    await openAt("/dashboard?month=2026-10");
    expect(requested()).toEqual(["/api/v1/dashboard?month=2026-10"]);
  });

  it.each(["2026-13", "2026-1", "abc", "2026-10-05", "", "2099-01"])(
    "falls back to the current month for %j",
    async (value) => {
      await openAt(`/dashboard?month=${value}`);
      expect(requested()).toEqual(["/api/v1/dashboard"]);
    },
  );

  it("falls back to the current month when the month is before the first month with data", async () => {
    await openAt("/dashboard?month=2020-01");
    await waitFor(() =>
      expect(requested()).toEqual(["/api/v1/dashboard?month=2020-01", "/api/v1/dashboard"]),
    );
  });

  it("keeps the arrow limits: the next month is not available after the current one", async () => {
    await openAt(`/dashboard?month=${currentMonth()}`);
    expect(button(he.dashboardNextMonth).disabled).toBe(true);
  });
});
