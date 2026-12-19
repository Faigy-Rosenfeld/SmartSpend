// Shared harness of the transactions API tests (S1-13). Every value is synthetic (ADR-0003).

import { ObjectId } from "mongodb";
import { API_PREFIX } from "../../src/app.js";
import type { AuthResponseBody } from "../helpers/auth-app.js";
import { tx, workbookBuffer } from "../import/isracard/helpers.js";
import { START, useImportsApp } from "../imports/helpers.js";

export const TRANSACTIONS = `${API_PREFIX}/transactions`;

export interface TransactionBody {
  id: string;
  transactionDate: string;
  description: string;
  amountMinor: number;
  currency: string;
  originalAmountMinor?: number;
  originalCurrency?: string;
  categoryId: string;
  categorySource: string;
  needsReview: boolean;
  sourceId: string;
  importId: string;
  createdAt: string;
  updatedAt: string;
}

export interface PageBody {
  items: TransactionBody[];
  nextCursor: string | null;
}

export interface SeedOptions {
  transactionDate?: string;
  description?: string;
  amountMinor?: number;
  categoryId?: string;
  categorySource?: string;
  needsReview?: boolean;
  extra?: Record<string, unknown>;
}

export const useTransactionsApp = () => {
  const setup = useImportsApp();
  return async () => {
    const harness = await setup();
    const { client, db, owner, createSource, upload, commit } = harness;
    const rules = db.collection("categorization_rules");
    let counter = 0;

    const seed = async (session: AuthResponseBody, options: SeedOptions = {}) => {
      counter += 1;
      const _id = new ObjectId();
      await harness.transactions.insertOne({
        _id,
        userId: owner(session),
        sourceId: new ObjectId(),
        importId: new ObjectId(),
        transactionDate: options.transactionDate ?? "2026-01-15",
        purchaseDate: options.transactionDate ?? "2026-01-15",
        description: options.description ?? `Sample Store ${counter}`,
        amountMinor: options.amountMinor ?? -1000,
        currency: "ILS",
        installmentNumber: null,
        installmentCount: null,
        categoryId: options.categoryId ?? "uncategorized",
        categorySource: options.categorySource ?? "none",
        needsReview: options.needsReview ?? true,
        createdAt: START,
        updatedAt: START,
        ...options.extra,
      });
      return _id.toHexString();
    };

    const list = (session: AuthResponseBody, query = "") =>
      client.call<PageBody>("GET", `${TRANSACTIONS}${query}`, { token: session.token });
    const correct = (session: AuthResponseBody, id: string, body: unknown) =>
      client.call<TransactionBody & Record<string, unknown>>("PATCH", `${TRANSACTIONS}/${id}`, {
        token: session.token,
        body,
      });
    const stored = (id: string) => harness.transactions.findOne({ _id: new ObjectId(id) });

    const sources = new Map<string, Promise<string>>();
    const sourceOf = (session: AuthResponseBody) => {
      const known = sources.get(session.user.id) ?? createSource(session, "Sample Card");
      sources.set(session.user.id, known);
      return known;
    };

    /** Imports a one-file statement of (date, description, amount) rows and returns the stored list. */
    const importRows = async (
      session: AuthResponseBody,
      rows: [string, string, number][],
      voucherBase?: number,
    ) => {
      const file = workbookBuffer({
        rows: rows.map(([date, description, amount], index) =>
          tx(date, description, amount, {
            ...(voucherBase === undefined ? {} : { voucher: voucherBase + index }),
          }),
        ),
      });
      const sourceId = await sourceOf(session);
      const preview = await upload(session, sourceId, file);
      await commit(session, preview.body.id);
      return (await list(session)).body.items;
    };

    const categories = db.collection("categories");
    const insertCustom = async (
      session: AuthResponseBody,
      name: string,
      extra: Record<string, unknown> = {},
    ) => {
      const _id = new ObjectId();
      await categories.insertOne({
        _id,
        userId: owner(session),
        name,
        nameKey: name.toLowerCase(),
        type: "expense",
        archived: false,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...extra,
      });
      return `c_${_id.toHexString()}`;
    };
    const patchCategory = (session: AuthResponseBody, id: string, body: unknown) =>
      client.call("PATCH", `${API_PREFIX}/categories/${id}`, { token: session.token, body });

    return {
      ...harness,
      rules,
      categories,
      seed,
      list,
      correct,
      stored,
      importRows,
      insertCustom,
      patchCategory,
    };
  };
};
