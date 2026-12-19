// Shared harness of the imports API tests (S1-11). Every file, name and value is synthetic (ADR-0003).

import { ObjectId } from "mongodb";
import { vi } from "vitest";
import { API_PREFIX } from "../../src/app.js";
import { credentials, useAuthApp, type AuthResponseBody } from "../helpers/auth-app.js";
import type { TestAppOptions } from "../helpers/app.js";
import { fixtureBytes, expectedOf } from "../import/isracard/helpers.js";

// Parsing workbooks and 5 MB bodies is slow when the whole suite runs in parallel.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

export const IMPORTS = `${API_PREFIX}/imports`;
export const SOURCES = `${API_PREFIX}/import-sources`;

export interface Counts {
  totalRows: number;
  accepted: number;
  rejected: number;
  duplicates: number;
  imported: number;
}

export interface ImportBody {
  id: string;
  sourceId: string;
  status: string;
  createdAt: string;
  expiresAt?: string;
  committedAt?: string;
  dateRange: { from: string; to: string } | null;
  counts: Counts;
  rejectedRows: { rowNumber: number; reason: string }[];
  sample?: Record<string, unknown>[];
}

export interface Reply<T = Record<string, unknown>> {
  status: number;
  body: T;
  headers: Record<string, unknown>;
}

export interface Part {
  name: string;
  value?: string;
  file?: Buffer;
  filename?: string;
}

/** A multipart/form-data body written by hand (no extra package). */
export function multipartBody(parts: Part[], boundary = "----sample-boundary-7f3a") {
  const chunks: Buffer[] = [];
  for (const part of parts) {
    const disposition =
      part.file === undefined
        ? `form-data; name="${part.name}"`
        : `form-data; name="${part.name}"; filename="${part.filename ?? "sample-statement.xlsx"}"`;
    const type = part.file === undefined ? "" : "\r\nContent-Type: application/octet-stream";
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: ${disposition}${type}\r\n\r\n`));
    chunks.push(part.file ?? Buffer.from(part.value ?? ""), Buffer.from("\r\n"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

export interface ExpectedRow {
  outcome: "accepted" | "duplicate";
  transactionDate: string;
  purchaseDate: string;
  description: string;
  amountMinor: number;
  currency: string;
  reference?: string;
  originalAmountMinor?: number;
  originalCurrency?: string;
  installmentNumber: number | null;
  installmentCount: number | null;
}

export interface Expected {
  scenario: string;
  result: "preview" | "rejected";
  importAfter: string[];
  counts: Omit<Counts, "imported">;
  dateRange: { from: string; to: string } | null;
  rows: ExpectedRow[];
  rejectedRows: { rowNumber: number; reason: string }[];
  error?: { code: string; httpStatus: number };
}

export const expected = (scenario: string): Expected => expectedOf(scenario) as Expected;
export { fixtureBytes };

/** What the preview sample must show for an accepted row (no category, no purchase date). */
export const sampleOf = (row: ExpectedRow) => ({
  transactionDate: row.transactionDate,
  description: row.description,
  amountMinor: row.amountMinor,
  currency: row.currency,
  ...(row.originalAmountMinor === undefined
    ? {}
    : { originalAmountMinor: row.originalAmountMinor }),
  ...(row.originalCurrency === undefined ? {} : { originalCurrency: row.originalCurrency }),
  isDuplicate: false,
});

// Real time at load, not a fixed date: sessions and pending rows have TTL indexes that Mongo applies in real time.
export const START = new Date();

export const useImportsApp = (defaults: TestAppOptions = {}) => {
  const authApp = useAuthApp();
  return async (overrides: TestAppOptions = {}) => {
    const time = { now: START };
    const harness = await authApp({ clock: () => new Date(time.now), ...defaults, ...overrides });
    const { app, client, mongoClient, dbName } = harness;
    const first = (await harness.register()).body;
    const second = (await harness.register(credentials(2))).body;
    const db = mongoClient.db(dbName);
    const authorization = (session: AuthResponseBody) => `Bearer ${session.token}`;
    let sequence = 0;

    const send = async <T>(
      method: "GET" | "POST" | "DELETE",
      url: string,
      session: AuthResponseBody | undefined,
      body?: { payload: Buffer; contentType: string },
    ): Promise<Reply<T>> => {
      sequence += 1;
      const response = await app.inject({
        method,
        url,
        remoteAddress: `10.9.${Math.floor(sequence / 250)}.${(sequence % 250) + 1}`,
        headers: {
          ...(session ? { authorization: authorization(session) } : {}),
          ...(body ? { "content-type": body.contentType } : {}),
        },
        ...(body ? { payload: body.payload } : {}),
      });
      return {
        status: response.statusCode,
        body: (response.body ? JSON.parse(response.body) : undefined) as T,
        headers: response.headers,
      };
    };

    const createSource = async (session: AuthResponseBody, name = "Sample Card") => {
      const response = await client.call<{ id: string }>("POST", SOURCES, {
        token: session.token,
        body: { name },
      });
      return response.body.id;
    };

    const upload = <T = ImportBody>(
      session: AuthResponseBody | undefined,
      sourceId: string | undefined,
      file: Buffer | undefined,
      filename?: string,
    ) =>
      send<T>(
        "POST",
        IMPORTS,
        session,
        multipartBody([
          ...(sourceId === undefined ? [] : [{ name: "sourceId", value: sourceId }]),
          ...(file === undefined
            ? []
            : [{ name: "file", file, ...(filename ? { filename } : {}) }]),
        ]),
      );

    const owner = (session: AuthResponseBody) => new ObjectId(session.user.id);

    return {
      ...harness,
      first,
      second,
      db,
      time,
      send,
      upload,
      createSource,
      owner,
      sourceFor: (session: AuthResponseBody, name?: string) => createSource(session, name),
      get: (session: AuthResponseBody, id: string) =>
        send<ImportBody>("GET", `${IMPORTS}/${id}`, session),
      commit: (session: AuthResponseBody, id: string) =>
        send<ImportBody>("POST", `${IMPORTS}/${id}/commit`, session),
      cancel: (session: AuthResponseBody, id: string) =>
        send<ImportBody>("DELETE", `${IMPORTS}/${id}`, session),
      list: (session: AuthResponseBody, query = "") =>
        send<{ items: ImportBody[]; nextCursor: string | null }>(
          "GET",
          `${IMPORTS}${query}`,
          session,
        ),
      imports: db.collection("imports"),
      rows: db.collection("import_rows"),
      transactions: db.collection("transactions"),
      sources: db.collection("import_sources"),
      /** Uploads and commits a fixture; returns the committed import. */
      importFixture: async (session: AuthResponseBody, sourceId: string, scenario: string) => {
        const preview = await upload(session, sourceId, fixtureBytes(scenario));
        if (preview.status !== 201) throw new Error(`preview of ${scenario} failed`);
        return (await send<ImportBody>("POST", `${IMPORTS}/${preview.body.id}/commit`, session))
          .body;
      },
    };
  };
};

export type ImportsHarness = Awaited<ReturnType<ReturnType<typeof useImportsApp>>>;
