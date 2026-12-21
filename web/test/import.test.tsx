import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearToken, setToken } from "../src/api/client";
import { he } from "../src/i18n/he";
import { apiError, button, currentPath, fetchMock, json, renderAt, settle } from "./helpers";

const SOURCE = {
  id: "s1",
  name: "Card A",
  provider: "isracard",
  createdAt: "2026-01-01T00:00:00Z",
};

const detail = (overrides: Record<string, unknown> = {}) => ({
  id: "i1",
  sourceId: "s1",
  status: "previewed",
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2026-12-02T10:00:00.000Z",
  dateRange: { from: "2026-11-02", to: "2026-11-20" },
  counts: { totalRows: 6, accepted: 3, rejected: 2, duplicates: 1, imported: 0 },
  rejectedRows: [
    { rowNumber: 7, reason: "ROW_INVALID_DATE" },
    { rowNumber: 9, reason: "ROW_INVALID_DATE" },
  ],
  sample: [
    {
      transactionDate: "2026-11-02",
      description: "<b>Synthetic Shop</b>",
      amountMinor: -4590,
      currency: "ILS",
      isDuplicate: false,
    },
    {
      transactionDate: "2026-11-03",
      description: "Synthetic Refund",
      amountMinor: 1200,
      currency: "ILS",
      isDuplicate: false,
    },
  ],
  ...overrides,
});

type Route = (init: RequestInit) => Response | Promise<Response>;

function serve(routes: Record<string, Route>) {
  fetchMock.mockImplementation((url: string, init: RequestInit) => {
    const key = `${init.method} ${url.replace("/api/v1", "")}`;
    const route = routes[key];
    if (!route) throw new Error(`unexpected ${key}`);
    return Promise.resolve(route(init));
  });
}

const sources =
  (items: unknown[] = [SOURCE]) =>
  () =>
    json(200, { items });

const fileOf = (size: number, name = "synthetic.xlsx") => {
  const file = new File(["x"], name);
  Object.defineProperty(file, "size", { value: size });
  return file;
};

async function toUploadStep() {
  renderAt("/import");
  fireEvent.click(await screen.findByLabelText("Card A"));
  fireEvent.click(button(he.importNextButton));
}

const posts = () =>
  fetchMock.mock.calls.filter((call) => (call[1] as RequestInit).method === "POST");

const pick = (file: File) =>
  settle(() => {
    fireEvent.change(screen.getByLabelText(he.importPickFile), { target: { files: [file] } });
  });

beforeEach(() => {
  vi.unstubAllGlobals();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  setToken("synthetic-token");
});

describe("entry and stepper", () => {
  it("is reachable from the dashboard link and needs a session", () => {
    serve({ "GET /dashboard": () => json(500, {}), "GET /categories": () => json(500, {}) });
    renderAt("/dashboard");
    fireEvent.click(screen.getByRole("link", { name: he.importLink }));
    expect(currentPath()).toBe("/import");
    clearToken();
    renderAt("/import");
    expect(currentPath()).toBe("/login");
  });

  it("shows three steps and marks the current one", async () => {
    serve({ "GET /import-sources": sources() });
    await toUploadStep();
    const steps = screen.getAllByRole("listitem").filter((li) => li.closest("ol"));
    expect(steps).toHaveLength(3);
    expect(steps[1]?.getAttribute("aria-current")).toBe("step");
  });
});

describe("source picker", () => {
  it("creates a source and selects it", async () => {
    let created = false;
    serve({
      "GET /import-sources": () => json(200, { items: created ? [SOURCE] : [] }),
      "POST /import-sources": (init) => {
        created = true;
        expect(JSON.parse(init.body as string)).toEqual({ name: "Card A" });
        return json(201, SOURCE);
      },
    });
    renderAt("/import");
    await screen.findByText(he.importNoSources);
    fireEvent.change(screen.getByLabelText(he.importSourceNameLabel), {
      target: { value: "Card A" },
    });
    await settle(() => fireEvent.click(button(he.importCreateSource)));
    const radio = await screen.findByLabelText<HTMLInputElement>("Card A");
    await waitFor(() => expect(radio.checked).toBe(true));
  });

  it.each([
    ["IMPORT_SOURCE_NAME_TAKEN", he.importErrorSourceNameTaken],
    ["IMPORT_SOURCE_LIMIT_REACHED", he.importErrorSourceLimitReached],
  ])("shows a Hebrew message for %s", async (code, text) => {
    serve({
      "GET /import-sources": sources(),
      "POST /import-sources": () => apiError(409, code),
    });
    renderAt("/import");
    await screen.findByLabelText("Card A");
    fireEvent.change(screen.getByLabelText(he.importSourceNameLabel), { target: { value: "X" } });
    await settle(() => fireEvent.click(button(he.importCreateSource)));
    expect((await screen.findByRole("alert")).textContent).toBe(text);
  });
});

describe("upload", () => {
  it("sends multipart file and sourceId once and shows the preview", async () => {
    let sent: FormData | undefined;
    serve({
      "GET /import-sources": sources(),
      "POST /imports": (init) => {
        sent = init.body as FormData;
        expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
        return json(201, detail());
      },
    });
    await toUploadStep();
    await pick(fileOf(5_000_000));
    await screen.findByRole("heading", { name: he.importPreviewTitle });
    expect(sent?.get("sourceId")).toBe("s1");
    expect((sent?.get("file") as File).name).toBe("synthetic.xlsx");
    expect(posts()).toHaveLength(1);
  });

  it("accepts a dropped file and opens the picker on click", async () => {
    serve({ "GET /import-sources": sources(), "POST /imports": () => json(201, detail()) });
    await toUploadStep();
    const zone = screen.getByText(he.importDropHint);
    const click = vi.spyOn(screen.getByLabelText<HTMLInputElement>(he.importPickFile), "click");
    fireEvent.click(zone);
    expect(click).toHaveBeenCalled();
    await settle(() => fireEvent.drop(zone, { dataTransfer: { files: [fileOf(10, "any.bin")] } }));
    await screen.findByRole("heading", { name: he.importPreviewTitle });
  });

  it("does not send a file over 5,000,000 bytes", async () => {
    serve({ "GET /import-sources": sources() });
    await toUploadStep();
    await pick(fileOf(5_000_001));
    expect((await screen.findByRole("alert")).textContent).toBe(he.importErrorFileTooLarge);
    expect(posts().length > 0).toBe(false);
  });

  it.each([
    [413, "IMPORT_FILE_TOO_LARGE", he.importErrorFileTooLarge],
    [422, "IMPORT_TOO_MANY_ROWS", he.importErrorTooManyRows],
    [422, "IMPORT_UNSUPPORTED_TEMPLATE", he.importErrorUnsupportedTemplate],
    [422, "IMPORT_MACRO_ENABLED_FILE", he.importErrorMacroFile],
    [422, "IMPORT_FILE_UNREADABLE", he.importErrorFileUnreadable],
    [404, "IMPORT_SOURCE_NOT_FOUND", he.importErrorSourceNotFound],
  ])("maps %i %s to a Hebrew message", async (status, code, text) => {
    serve({ "GET /import-sources": sources(), "POST /imports": () => apiError(status, code) });
    await toUploadStep();
    await pick(fileOf(100));
    expect((await screen.findByRole("alert")).textContent).toBe(text);
  });

  it("shows the import rate-limit text without Retry-After", async () => {
    serve({
      "GET /import-sources": sources(),
      "POST /imports": () => apiError(429, "RATE_LIMITED"),
    });
    await toUploadStep();
    await pick(fileOf(100));
    expect((await screen.findByRole("alert")).textContent).toBe(he.importErrorRateLimited);
  });

  it("shows the import rate-limit text with the Retry-After seconds", async () => {
    serve({
      "GET /import-sources": sources(),
      "POST /imports": () =>
        new Response(JSON.stringify({ code: "RATE_LIMITED", message: "m", details: [] }), {
          status: 429,
          headers: { "Content-Type": "application/json", "Retry-After": "42" },
        }),
    });
    await toUploadStep();
    await pick(fileOf(100));
    expect((await screen.findByRole("alert")).textContent).toBe(
      he.importErrorRateLimitedSeconds.replace("{{seconds}}", "42"),
    );
  });

  it("shows the network error when the connection resets", async () => {
    serve({
      "GET /import-sources": sources(),
      "POST /imports": () => {
        throw new TypeError("reset");
      },
    });
    await toUploadStep();
    await pick(fileOf(100));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(he.errorNetwork));
  });
});

async function toPreview(
  overrides: Record<string, unknown> = {},
  extra: Record<string, Route> = {},
) {
  serve({
    "GET /import-sources": sources(),
    "POST /imports": () => json(201, detail(overrides)),
    ...extra,
  });
  await toUploadStep();
  await pick(fileOf(100));
  await screen.findByRole("heading", { name: he.importPreviewTitle });
}

describe("preview", () => {
  it("shows counters equal to the response and the date range", async () => {
    await toPreview();
    const value = (label: string) =>
      screen.getAllByText(label)[0]?.parentElement?.querySelector("dd");
    await waitFor(() => {
      expect(value(he.importCountTotal)?.textContent).toBe("6");
      expect(value(he.importCountAccepted)?.textContent).toBe("3");
      expect(value(he.importCountDuplicates)?.textContent).toBe("1");
      expect(value(he.importCountRejected)?.textContent).toBe("2");
    });
    expect(screen.getByText(/טווח תאריכים/).textContent).toBe(
      he.importDateRange.replace("{{from}}", "2.11.2026").replace("{{to}}", "20.11.2026"),
    );
  });

  it("shows credits with the label and no minus, and descriptions as text", async () => {
    await toPreview();
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.textContent).toContain("<b>Synthetic Shop</b>");
    expect(rows[0]?.querySelector("b")).toBeNull();
    expect(rows[0]?.textContent).not.toContain(he.dashboardCredit);
    expect(rows[1]?.textContent).toContain(he.dashboardCredit);
    expect(rows[1]?.textContent).not.toContain("-");
    expect(screen.getByRole("table").textContent).not.toContain("-₪");
  });

  it("groups rejected rows by reason with row numbers only", async () => {
    await toPreview();
    const item = screen.getByText(he.rowReasons.ROW_INVALID_DATE).closest("li");
    expect(item?.textContent).toContain("7, 9");
    expect(screen.getAllByText(he.rowReasons.ROW_INVALID_DATE)).toHaveLength(1);
  });

  it("shows when the preview expires", async () => {
    await toPreview();
    const expected = new Intl.DateTimeFormat("he-IL", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date("2026-12-02T10:00:00.000Z"));
    expect(screen.getByText(/התצוגה המקדימה תפוג ב-/).textContent).toBe(
      he.importExpiresAt.replace("{{when}}", expected),
    );
  });

  it("confirms with a plain confirmation", async () => {
    await toPreview(
      {},
      { "POST /imports/i1/commit": () => json(200, detail({ status: "completed" })) },
    );
    await settle(() => fireEvent.click(button(he.importConfirm)));
    expect((await screen.findByRole("status")).textContent).toBe(he.importCompleted);
    expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith("/imports/i1/commit"))).toBe(
      true,
    );
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("cancels, creates nothing and returns to the start", async () => {
    await toPreview({}, { "DELETE /imports/i1": () => json(200, detail({ status: "cancelled" })) });
    await settle(() => fireEvent.click(button(he.importCancel)));
    expect((await screen.findByRole("status")).textContent).toBe(he.importCancelled);
    expect(screen.getByRole("heading", { name: he.importSourcesTitle })).toBeTruthy();
    expect(fetchMock.mock.calls.some((c) => String(c[0]).endsWith("/commit"))).toBe(false);
  });

  it.each([
    ["IMPORT_NOT_PENDING", he.importErrorNotPending],
    ["IMPORT_EXPIRED", he.importErrorExpired],
  ])("shows %s on confirm", async (code, text) => {
    await toPreview({}, { "POST /imports/i1/commit": () => apiError(409, code) });
    await settle(() => fireEvent.click(button(he.importConfirm)));
    expect((await screen.findByRole("alert")).textContent).toBe(text);
  });
});

describe("client persistence", () => {
  it("never writes to web storage", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    await toPreview();
    expect(setItem).not.toHaveBeenCalled();
  });
});
