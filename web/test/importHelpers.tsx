import { fireEvent, screen } from "@testing-library/react";
import { button, fetchMock, json, renderAt, settle } from "./helpers";
import { he } from "../src/i18n/he";

export const SOURCE = {
  id: "s1",
  name: "Card A",
  provider: "isracard",
  createdAt: "2026-01-01T00:00:00Z",
};

export const detail = (overrides: Record<string, unknown> = {}) => ({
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

export type Route = (init: RequestInit) => Response | Promise<Response>;

export function serve(routes: Record<string, Route>) {
  fetchMock.mockImplementation((url: string, init: RequestInit) => {
    const key = `${init.method} ${url.replace("/api/v1", "")}`;
    const route = routes[key];
    if (!route) throw new Error(`unexpected ${key}`);
    return Promise.resolve(route(init));
  });
}

export const sources =
  (items: unknown[] = [SOURCE]) =>
  () =>
    json(200, { items });

export const fileOf = (size: number, name = "synthetic.xlsx") => {
  const file = new File(["x"], name);
  Object.defineProperty(file, "size", { value: size });
  return file;
};

export async function toUploadStep() {
  renderAt("/import");
  fireEvent.click(await screen.findByLabelText("Card A"));
  fireEvent.click(button(he.importNextButton));
}

export const posts = () =>
  fetchMock.mock.calls.filter((call) => (call[1] as RequestInit).method === "POST");

export const pick = (file: File) =>
  settle(() => {
    fireEvent.change(screen.getByLabelText(he.importPickFile), { target: { files: [file] } });
  });

export async function toPreview(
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
