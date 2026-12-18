import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { API_PREFIX } from "../../src/app.js";
import { credentials, useAuthApp } from "../helpers/auth-app.js";
import { validatesAgainst } from "../helpers/contract.js";

const authApp = useAuthApp();

const CATEGORIES = `${API_PREFIX}/categories`;

const SYSTEM_KEYS = [
  "housing_utilities",
  "groceries",
  "restaurants",
  "shopping",
  "transportation",
  "health",
  "education",
  "insurance",
  "entertainment",
  "travel",
  "income",
  "transfers",
  "fees",
  "savings",
  "other",
  "uncategorized",
];

const SYSTEM_COLORS: Record<string, string> = {
  housing_utilities: "indigo",
  groceries: "green",
  restaurants: "orange",
  shopping: "pink",
  transportation: "blue",
  health: "red",
  education: "purple",
  insurance: "indigo",
  entertainment: "amber",
  travel: "teal",
  income: "green",
  transfers: "grey",
  fees: "red",
  savings: "purple",
  other: "grey",
  uncategorized: "grey",
};

interface ListBody {
  items: Record<string, unknown>[];
}

async function setup() {
  const harness = await authApp();
  const first = await harness.register();
  const second = await harness.register(credentials(2));
  const list = (token: string) => harness.client.call<ListBody>("GET", CATEGORIES, { token });
  const categories = harness.mongoClient.db(harness.dbName).collection("categories");
  const insertCustom = (token: string, name: string, extra: Record<string, unknown> = {}) =>
    categories.insertOne({
      _id: new ObjectId(),
      userId: new ObjectId((token === first.body.token ? first : second).body.user.id),
      name,
      nameKey: name.toLowerCase(),
      type: "expense",
      archived: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...extra,
    });
  return { ...harness, first, second, list, insertCustom };
}

describe("AC1 system categories", () => {
  it("returns exactly the 16 system keys, kind system, not archived, no name", async () => {
    const { first, list } = await setup();

    const response = await list(first.body.token);

    expect(response.status).toBe(200);
    expect(response.body.items.map((item) => item["id"])).toEqual(SYSTEM_KEYS);
    for (const item of response.body.items) {
      expect(item["kind"]).toBe("system");
      expect(item["archived"]).toBe(false);
      expect(item).not.toHaveProperty("name");
    }
  });
});

describe("AC2 system category types", () => {
  it("makes income the only income-type category", async () => {
    const { first, list } = await setup();

    const { items } = (await list(first.body.token)).body;

    expect(items.filter((item) => item["type"] === "income").map((item) => item["id"])).toEqual([
      "income",
    ]);
    expect(items.filter((item) => item["type"] === "expense")).toHaveLength(15);
  });
});

describe("AC3 system category colors", () => {
  it("returns the fixed ADR-0017 color of all 16 categories", async () => {
    const { first, list } = await setup();

    const { items } = (await list(first.body.token)).body;

    expect(Object.fromEntries(items.map((item) => [item["id"], item["color"]]))).toEqual(
      SYSTEM_COLORS,
    );
  });
});

describe("AC4 authentication", () => {
  it("returns 401 with the error envelope without a valid bearer token", async () => {
    const { client } = await setup();

    for (const [method, url] of [["GET", CATEGORIES]] as const) {
      const missing = await client.call(method, url, { body: { name: "Sample", type: "expense" } });
      const invalid = await client.call(method, url, {
        token: "invalid-token",
        body: { name: "Sample", type: "expense" },
      });

      for (const response of [missing, invalid]) {
        expect(response.status).toBe(401);
        expect(response.body).toEqual({
          code: "AUTH_UNAUTHENTICATED",
          message: "Authentication required.",
          details: [],
        });
      }
    }
  });
});

describe("AC5 userId scoping", () => {
  it("never shows user B's custom categories to user A", async () => {
    const { first, second, list, insertCustom } = await setup();
    await insertCustom(first.body.token, "Sample A");
    await insertCustom(second.body.token, "Sample B");

    const names = (token: string) =>
      list(token).then(({ body }) =>
        body.items.filter((i) => i["kind"] === "custom").map((i) => i["name"]),
      );

    expect(await names(first.body.token)).toEqual(["Sample A"]);
    expect(await names(second.body.token)).toEqual(["Sample B"]);
  });
});

describe("AC6 contract conformance of GET", () => {
  it("validates the list against CategoryList", async () => {
    const { first, list, insertCustom } = await setup();
    await insertCustom(first.body.token, "Sample A", { color: "teal" });

    const response = await list(first.body.token);

    expect(validatesAgainst("CategoryList", response.body)).toBe(true);
  });
});

describe("AC7 custom categories in the list", () => {
  it("returns custom categories with archived ones, id c_<24-hex>, and color only when set", async () => {
    const { first, list, insertCustom } = await setup();
    await insertCustom(first.body.token, "Sample A", { color: "teal" });
    await insertCustom(first.body.token, "Sample B", { type: "income", archived: true });

    const custom = (await list(first.body.token)).body.items.filter((i) => i["kind"] === "custom");

    expect(custom).toHaveLength(2);
    expect(custom[0]).toEqual({
      id: expect.stringMatching(/^c_[0-9a-f]{24}$/) as string,
      kind: "custom",
      type: "expense",
      name: "Sample A",
      color: "teal",
      archived: false,
    });
    expect(custom[1]).toEqual({
      id: expect.stringMatching(/^c_[0-9a-f]{24}$/) as string,
      kind: "custom",
      type: "income",
      name: "Sample B",
      archived: true,
    });
  });
});
