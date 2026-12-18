import { ObjectId } from "mongodb";
import { API_PREFIX } from "../../src/app.js";
import { credentials, useAuthApp, type AuthResponseBody } from "../helpers/auth-app.js";
import type { ApiResponse } from "../helpers/http.js";

export const CATEGORIES = `${API_PREFIX}/categories`;

export interface CategoryBody {
  id: string;
  kind: string;
  type: string;
  name?: string;
  color?: string;
  archived: boolean;
}

export interface ListBody {
  items: CategoryBody[];
}

export const useCategoriesApp = () => {
  const authApp = useAuthApp();
  return async () => {
    const harness = await authApp();
    const { client, mongoClient, dbName } = harness;
    const first = (await harness.register()).body;
    const second = (await harness.register(credentials(2))).body;
    const db = mongoClient.db(dbName);
    const categories = db.collection("categories");
    const transactions = db.collection("transactions");
    const owner = (session: AuthResponseBody) => new ObjectId(session.user.id);

    return {
      ...harness,
      first,
      second,
      categories,
      list: (session: AuthResponseBody) =>
        client.call<ListBody>("GET", CATEGORIES, { token: session.token }),
      create: (session: AuthResponseBody, body: unknown) =>
        client.call<CategoryBody & Record<string, unknown>>("POST", CATEGORIES, {
          token: session.token,
          body,
        }),
      patch: (session: AuthResponseBody, id: string, body: unknown) =>
        client.call<CategoryBody & Record<string, unknown>>("PATCH", `${CATEGORIES}/${id}`, {
          token: session.token,
          body,
        }),
      remove: (session: AuthResponseBody, id: string) =>
        client.call<Record<string, unknown>>("DELETE", `${CATEGORIES}/${id}`, {
          token: session.token,
        }),
      insertCustom: async (
        session: AuthResponseBody,
        name: string,
        extra: Record<string, unknown> = {},
      ): Promise<string> => {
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
      },
      insertTransaction: (session: AuthResponseBody, categoryId: string) =>
        transactions.insertOne({ userId: owner(session), categoryId }),
      customOf: async (session: AuthResponseBody) =>
        (
          await client.call<ListBody>("GET", CATEGORIES, { token: session.token })
        ).body.items.filter((item) => item.kind === "custom"),
    };
  };
};

export type CategoriesHarness = Awaited<ReturnType<ReturnType<typeof useCategoriesApp>>>;

export const VALIDATION_FIELDS = (response: ApiResponse): { field: string; code: string }[] =>
  response.body["details"] as { field: string; code: string }[];
