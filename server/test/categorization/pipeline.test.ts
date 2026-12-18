import { ObjectId } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import { createCategorization } from "../../src/categorization/index.js";
import { createCategorizer } from "../../src/categorization/pipeline.js";
import { MERCHANT_ENTRIES, type MerchantEntry } from "../../src/categorization/seed.js";
import { createCategoriesRepository } from "../../src/categories/repository.js";
import { createCategoryService } from "../../src/categories/service.js";
import { createCategoriesStore } from "../../src/categories/store.js";
import { createDbAccess } from "../../src/db.js";
import { useCategoriesApp } from "../categories/helpers.js";

const setupApp = useCategoriesApp();

async function setup(merchants?: readonly MerchantEntry[]) {
  const harness = await setupApp();
  const database = createDbAccess(harness.mongoClient, harness.dbName);
  const clock = () => new Date();
  const categories = createCategoryService(
    createCategoriesRepository(createCategoriesStore(database)),
    clock,
  );
  const { categorizer, rules } = createCategorization(database, categories, clock);
  const custom = merchants ? createCategorizer({ rules, categories, merchants }) : categorizer;
  const userA = new ObjectId(harness.first.user.id);
  const userB = new ObjectId(harness.second.user.id);
  const one = async (user: ObjectId, description: string, amount = -10) =>
    (await custom.categorizeRows(user, [{ description, amount }]))[0];
  const rulesCollection = harness.mongoClient.db(harness.dbName).collection("categorization_rules");
  return { ...harness, categories, rules, userA, userB, one, custom, rulesCollection };
}

const SYSTEM = { categorySource: "system", needsReview: false };
const entry = (match: string, category: string, matchType = "contains"): MerchantEntry => ({
  match,
  matchType: matchType as MerchantEntry["matchType"],
  category,
});

describe("AC4 merchant list whole-word matching", () => {
  it("categorizes a synthetic row for every delivered entry", async () => {
    const { one, userA } = await setup();
    for (const merchant of MERCHANT_ENTRIES) {
      const description =
        merchant.matchType === "equals" ? merchant.match : `${merchant.match} 12 tel aviv`.trim();
      const description2 =
        merchant.matchType === "contains" ? `xx ${merchant.match.toUpperCase()} yy` : description;
      expect(await one(userA, description2)).toMatchObject({
        categoryId: merchant.category,
        ...SYSTEM,
      });
    }
  });

  it("does not match part of a longer word", async () => {
    const { one, userA } = await setup([
      entry("abc", "shopping"),
      entry("delek", "transportation"),
    ]);
    expect(await one(userA, "delekx")).toMatchObject({ categoryId: "uncategorized" });
    expect(await one(userA, "abcd store")).toMatchObject({ categoryId: "uncategorized" });
    expect(await one(userA, "Delek, Ramat Gan")).toMatchObject({ categoryId: "transportation" });
  });

  it("honours startsWith and equals on whole words", async () => {
    const { one, userA } = await setup([
      entry("abc", "shopping", "startsWith"),
      entry("xyz", "fees", "equals"),
    ]);
    expect(await one(userA, "ABC store")).toMatchObject({ categoryId: "shopping" });
    expect(await one(userA, "store abc")).toMatchObject({ categoryId: "uncategorized" });
    expect(await one(userA, "xyz")).toMatchObject({ categoryId: "fees" });
    expect(await one(userA, "xyz store")).toMatchObject({ categoryId: "uncategorized" });
  });
});

describe("AC5 longest match wins", () => {
  it("prefers the longer entry and the earlier entry on equal length", async () => {
    const { one, userA } = await setup([
      entry("abc", "shopping"),
      entry("abc market", "groceries"),
      entry("aaa", "fees"),
      entry("bbb", "health"),
    ]);
    expect(await one(userA, "ABC Market 12")).toMatchObject({ categoryId: "groceries" });
    expect(await one(userA, "bbb aaa")).toMatchObject({ categoryId: "fees" });
  });
});

describe("AC6 transfer keywords", () => {
  it.each(["העברה", "BIT", "PayBox 12345", "ביט", "פייבוקס", "העברה בנקאית"])(
    "treats %j as a transfer in both directions",
    async (description) => {
      const { one, userA } = await setup();
      for (const amount of [-50, 50]) {
        expect(await one(userA, description, amount)).toMatchObject({
          categoryId: "transfers",
          ...SYSTEM,
        });
      }
    },
  );

  it("does not treat a keyword inside a longer description as a transfer", async () => {
    const { one, userA } = await setup([entry("paybox pizza", "restaurants")]);
    expect(await one(userA, "PayBox Pizza")).toMatchObject({ categoryId: "restaurants" });
    expect(await one(userA, "bitx store")).toMatchObject({ categoryId: "uncategorized" });
    expect(await one(userA, "my bit shop")).toMatchObject({ categoryId: "uncategorized" });
  });
});

describe("AC7 fallback", () => {
  it("returns uncategorized, none, needsReview for no match, positive amounts and cash", async () => {
    const { one, userA } = await setup();
    const expected = { categoryId: "uncategorized", categorySource: "none", needsReview: true };
    expect(await one(userA, "zzz unknown", 99)).toEqual(expected);
    expect(await one(userA, "משיכת מזומן")).toEqual(expected);
  });

  it("handles an empty normalized description without creating a rule", async () => {
    const { one, userA, rules, rulesCollection } = await setup();
    expect(await one(userA, "12345")).toMatchObject({ categoryId: "uncategorized" });
    expect(await rules.saveRule(userA, "12345", "groceries")).toBe(false);
    expect(await rulesCollection.countDocuments()).toBe(0);
    expect(await one(userA, "‏‎")).toMatchObject({ categoryId: "uncategorized" });
  });
});

describe("AC8 precedence and AI stub", () => {
  it("follows rule, then transfer, then merchant, then uncategorized", async () => {
    const { custom, userA, rules } = await setup([entry("bit", "shopping")]);
    const row = [{ description: "BIT 0501234567", amount: -5 }];
    const first = async () => (await custom.categorizeRows(userA, row))[0];

    expect(await first()).toMatchObject({ categoryId: "transfers", categorySource: "system" });
    await rules.saveRule(userA, "bit", "groceries");
    expect(await first()).toEqual({
      categoryId: "groceries",
      categorySource: "rule",
      needsReview: false,
    });
    await rules.deleteRule(userA, "bit");
    expect(await first()).toMatchObject({ categoryId: "transfers" });
  });

  it("falls to the merchant and then uncategorized when the transfer does not apply", async () => {
    const { one, userA } = await setup([entry("bit shop", "shopping")]);
    expect(await one(userA, "Bit Shop 3")).toMatchObject({ categoryId: "shopping" });
    expect(await one(userA, "other")).toMatchObject({ categoryId: "uncategorized" });
  });

  it("calls the AI stage only after the system stages and never for matched rows", async () => {
    const { rules, categories, userA } = await setup();
    const suggest = vi.fn().mockResolvedValue(undefined);
    const categorizer = createCategorizer({ rules, categories, ai: { suggest } });
    await categorizer.categorizeRows(userA, [
      { description: "שופרסל", amount: -1 },
      { description: "nothing known", amount: -1 },
    ]);
    expect(suggest).toHaveBeenCalledTimes(1);
  });
});

describe("AC9 batch entry point", () => {
  it("returns one result per row, in order, and logs nothing", async () => {
    const { custom, userA } = await setup();
    const spy = vi.spyOn(console, "log");
    const results = await custom.categorizeRows(userA, [
      { description: "העברה", amount: -1 },
      { description: "zzz", amount: "12.50" },
      { description: "העברה", amount: 1 },
    ]);
    expect(results.map((result) => result.categoryId)).toEqual([
      "transfers",
      "uncategorized",
      "transfers",
    ]);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("never modifies transactions", async () => {
    const { custom, userA, mongoClient, dbName, insertTransaction, first } = await setup();
    await insertTransaction(first, "groceries");
    await custom.categorizeRows(userA, [{ description: "העברה", amount: 1 }]);
    const stored = await mongoClient.db(dbName).collection("transactions").find().toArray();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ categoryId: "groceries" });
  });
});

describe("AC10 user-rule stage and collection", () => {
  it("applies an equals rule to differently written descriptions", async () => {
    const { one, userA, rules, rulesCollection } = await setup();
    await rules.saveRule(userA, "Sample Cafe, סניף 12", "restaurants");
    for (const description of ["SAMPLE CAFE", "sample-cafe 77", "Sample  Café".replace("é", "e")]) {
      expect(await one(userA, description)).toEqual({
        categoryId: "restaurants",
        categorySource: "rule",
        needsReview: false,
      });
    }
    const stored = await rulesCollection.findOne({});
    expect(stored).toMatchObject({
      userId: userA,
      match: "sample cafe",
      matchType: "equals",
      categoryId: "restaurants",
      origin: "correction",
    });
    expect(stored?.["createdAt"]).toBeInstanceOf(Date);
    expect(stored?.["updatedAt"]).toBeInstanceOf(Date);
    const indexes = await rulesCollection.indexes();
    expect(indexes.some((index) => index.unique === true)).toBe(true);
  });
});

describe("AC11 rule scoping", () => {
  it("never applies a rule of one user to another", async () => {
    const { one, userA, userB, rules } = await setup();
    await rules.saveRule(userA, "sample cafe", "restaurants");
    expect(await one(userB, "sample cafe")).toMatchObject({ categoryId: "uncategorized" });
    await rules.deleteRule(userB, "sample cafe");
    expect(await one(userA, "sample cafe")).toMatchObject({ categoryId: "restaurants" });
  });
});

describe("AC12 rule write functions", () => {
  it("keeps one rule per merchant, latest wins, and deleting falls back", async () => {
    const { one, userA, rules, rulesCollection } = await setup();
    await rules.saveRule(userA, "Sample Cafe 1", "restaurants");
    await rules.saveRule(userA, "sample cafe", "shopping");
    expect(await rulesCollection.countDocuments()).toBe(1);
    expect(await one(userA, "sample cafe")).toMatchObject({ categoryId: "shopping" });

    expect(await rules.deleteRule(userA, "SAMPLE CAFE")).toBe(true);
    expect(await rules.deleteRule(userA, "SAMPLE CAFE")).toBe(false);
    expect(await one(userA, "sample cafe")).toMatchObject({ categoryId: "uncategorized" });
  });
});

describe("AC13 rules targeting custom categories", () => {
  it("applies a custom target, skips it while archived and applies it again when restored", async () => {
    const { one, userA, rules, first, create, patch } = await setup();
    const category = (await create(first, { name: "Sample Hobby", type: "expense" })).body;
    await rules.saveRule(userA, "sample club", category.id);
    expect(await one(userA, "Sample Club 5")).toEqual({
      categoryId: category.id,
      categorySource: "rule",
      needsReview: false,
    });

    await patch(first, category.id, { archived: true });
    expect(await one(userA, "Sample Club 5")).toMatchObject({ categoryId: "uncategorized" });

    await patch(first, category.id, { archived: false });
    expect(await one(userA, "Sample Club 5")).toMatchObject({ categoryId: category.id });
  });

  it("skips a rule whose custom category belongs to another user", async () => {
    const { one, userA, rules, insertCustom, second } = await setup();
    const foreign = await insertCustom(second, "Sample Other");
    await rules.saveRule(userA, "sample club", foreign);
    expect(await one(userA, "sample club")).toMatchObject({ categoryId: "uncategorized" });
  });
});

describe("AC14 cascade on custom category delete", () => {
  it("deletes only the user's rules that target the deleted category", async () => {
    const { userA, userB, rules, first, second, create, remove, rulesCollection } = await setup();
    const doomed = (await create(first, { name: "Sample Doomed", type: "expense" })).body;
    const kept = (await create(first, { name: "Sample Kept", type: "expense" })).body;
    await rules.saveRule(userA, "one", doomed.id);
    await rules.saveRule(userA, "two", doomed.id);
    await rules.saveRule(userA, "three", kept.id);
    await rules.saveRule(userB, "one", doomed.id);

    expect((await remove(first, doomed.id)).status).toBe(204);

    const left = await rulesCollection.find().toArray();
    const remaining = left.map((rule) => `${String(rule["userId"])}:${String(rule["match"])}`);
    expect(remaining.sort()).toEqual(
      [`${userA.toString()}:three`, `${userB.toString()}:one`].sort(),
    );
    expect(second.user.id).toBe(userB.toString());
  });

  it("does not make a category in use and keeps CATEGORY_IN_USE for transactions", async () => {
    const { userA, rules, first, create, remove, insertTransaction } = await setup();
    const withRule = (await create(first, { name: "Sample Ruled", type: "expense" })).body;
    await rules.saveRule(userA, "one", withRule.id);
    expect((await remove(first, withRule.id)).status).toBe(204);

    const used = (await create(first, { name: "Sample Used", type: "expense" })).body;
    await insertTransaction(first, used.id);
    await rules.saveRule(userA, "two", used.id);
    expect((await remove(first, used.id)).status).toBe(409);
  });
});
