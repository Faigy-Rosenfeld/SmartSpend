// PATCH /transactions/{id} (AC-08.7 to 08.12, 08.15, AC-03.7 to 03.10, 03.17, 03.18).
import { describe, expect, it, vi } from "vitest";
import { AppError } from "../../src/errors.js";
import { validatesAgainst } from "../helpers/contract.js";
import { useTransactionsApp } from "./helpers.js";

const setup = useTransactionsApp();

const CAFE = "Sample Cafe 12";

describe("AC-08.7 correction sets the user's category", () => {
  it.each(["groceries", "transfers", "uncategorized"])(
    "a system category (%s) sets source user and needsReview false",
    async (categoryId) => {
      const { first, seed, correct, list, time } = await setup();
      const id = await seed(first);
      time.now = new Date(time.now.getTime() + 60_000);

      const response = await correct(first, id, { categoryId });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id,
        categoryId,
        categorySource: "user",
        needsReview: false,
      });
      expect(validatesAgainst("Transaction", response.body)).toBe(true);
      expect(new Date(response.body.updatedAt).getTime()).toBe(time.now.getTime());
      expect((await list(first)).body.items[0]).toEqual(response.body);
    },
  );

  it("the caller's own custom category works and persists", async () => {
    const { first, seed, correct, list, insertCustom } = await setup();
    const custom = await insertCustom(first, "Sample Custom");
    const id = await seed(first);

    const response = await correct(first, id, { categoryId: custom });

    expect(response.status).toBe(200);
    expect(response.body.categoryId).toBe(custom);
    expect((await list(first, `?categoryId=${custom}`)).body.items.map((item) => item.id)).toEqual([
      id,
    ]);
  });

  it("correcting to the category it already has still sets user, needsReview false and the rule", async () => {
    const { first, seed, correct, rules } = await setup();
    const id = await seed(first, {
      description: CAFE,
      categoryId: "groceries",
      categorySource: "system",
      needsReview: true,
    });

    const response = await correct(first, id, { categoryId: "groceries" });

    expect(response.body).toMatchObject({ categorySource: "user", needsReview: false });
    expect(await rules.countDocuments()).toBe(1);
  });
});

describe("AC-08.8 rejected categories change nothing", () => {
  it("another user's, unknown and malformed category -> 404 CATEGORY_NOT_FOUND", async () => {
    const { first, second, seed, correct, stored, rules, insertCustom } = await setup();
    const others = await insertCustom(second, "Sample Other");
    const id = await seed(first);
    const before = await stored(id);

    for (const categoryId of [others, "c_000000000000000000000000", "c_zz", "", "nonsense"]) {
      const response = await correct(first, id, { categoryId });
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "CATEGORY_NOT_FOUND" });
    }
    expect(await stored(id)).toEqual(before);
    expect(await rules.countDocuments()).toBe(0);
  });

  it("an archived custom category -> 409 CATEGORY_ARCHIVED", async () => {
    const { first, seed, correct, stored, rules, insertCustom } = await setup();
    const archived = await insertCustom(first, "Sample Old", { archived: true });
    const id = await seed(first);
    const before = await stored(id);

    const response = await correct(first, id, { categoryId: archived });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "CATEGORY_ARCHIVED" });
    expect(await stored(id)).toEqual(before);
    expect(await rules.countDocuments()).toBe(0);
  });
});

describe("AC-08.9 category is the only editable field", () => {
  it.each(["description", "amountMinor", "transactionDate", "needsReview", "categorySource"])(
    "a body with %s -> 400 VALIDATION_FAILED, UNKNOWN_FIELD",
    async (field) => {
      const { first, seed, correct, stored, rules } = await setup();
      const id = await seed(first);
      const before = await stored(id);

      const response = await correct(first, id, { categoryId: "groceries", [field]: "x" });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        code: "VALIDATION_FAILED",
        details: [{ field, code: "UNKNOWN_FIELD" }],
      });
      expect(await stored(id)).toEqual(before);
      expect(await rules.countDocuments()).toBe(0);
    },
  );

  it("a body without categoryId -> 400 REQUIRED", async () => {
    const { first, seed, correct } = await setup();
    const response = await correct(first, await seed(first), {});
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ details: [{ field: "categoryId", code: "REQUIRED" }] });
  });
});

describe("AC-08.10 (server) there is no undo", () => {
  it("exposes no undo, single-get, put or delete operation on a transaction", async () => {
    const { first, seed, client } = await setup();
    const id = await seed(first);
    const url = `/api/v1/transactions/${id}`;
    for (const [method, path] of [
      ["GET", url],
      ["DELETE", url],
      ["POST", `${url}/undo`],
      ["POST", "/api/v1/transactions/undo"],
    ] as const) {
      const response = await client.call(method, path, { token: first.token });
      expect([404, 405]).toContain(response.status);
    }
  });
});

describe("AC-08.11 / AC-03.7 the correction creates or replaces the user rule", () => {
  it("creates a rule (normalized, equals, correction) that a later import applies", async () => {
    const { first, importRows, correct, rules, owner, list } = await setup();
    const [row] = await importRows(first, [["02.01.00", CAFE, 30]]);
    expect(row).toMatchObject({ categoryId: "uncategorized", needsReview: true });

    await correct(first, row?.id ?? "", { categoryId: "restaurants" });

    expect(await rules.find({}).toArray()).toMatchObject([
      {
        userId: owner(first),
        match: "sample cafe",
        matchType: "equals",
        categoryId: "restaurants",
        origin: "correction",
      },
    ]);
    const imported = await importRows(first, [
      ["03.01.00", "SAMPLE CAFE", 11],
      ["04.01.00", "Sample, Cafe!", 12],
      ["05.01.00", "sample cafe 7788", 13],
      ["06.01.00", "Sample Cafe סניף 5", 14],
    ]);
    const added = imported.filter((item) => item.id !== row?.id);
    expect(added).toHaveLength(4);
    for (const item of added) {
      expect(item).toMatchObject({
        categoryId: "restaurants",
        categorySource: "rule",
        needsReview: false,
      });
    }
    expect((await list(first)).body.items).toHaveLength(5);
  });
});

describe("AC-03.8 a correction changes exactly one transaction", () => {
  it("past transactions of the same merchant keep their category", async () => {
    const { first, importRows, correct, stored } = await setup();
    const items = await importRows(first, [
      ["02.01.00", CAFE, 10],
      ["03.01.00", CAFE, 20],
      ["04.01.00", CAFE, 30],
    ]);
    const target = items[0];
    const others = items.slice(1);
    const before = await Promise.all(others.map((item) => stored(item.id)));

    await correct(first, target?.id ?? "", { categoryId: "restaurants" });

    expect(await Promise.all(others.map((item) => stored(item.id)))).toEqual(before);
    for (const item of others)
      expect(await stored(item.id)).toMatchObject({ categoryId: "uncategorized" });
  });
});

describe("AC-03.17 rule lifecycle", () => {
  it("a second correction replaces the rule: one per merchant, latest wins, custom allowed", async () => {
    const { first, seed, correct, rules, insertCustom } = await setup();
    const custom = await insertCustom(first, "Sample Custom");
    const one = await seed(first, { description: "Sample Cafe 1" });
    const two = await seed(first, { description: "SAMPLE CAFE" });

    await correct(first, one, { categoryId: "restaurants" });
    await correct(first, two, { categoryId: custom });

    expect(await rules.find({}).toArray()).toMatchObject([
      { match: "sample cafe", categoryId: custom },
    ]);
  });

  it("a correction to uncategorized deletes the rule", async () => {
    const { first, seed, correct, rules } = await setup();
    const id = await seed(first, { description: CAFE });
    await correct(first, id, { categoryId: "restaurants" });
    expect(await rules.countDocuments()).toBe(1);

    const response = await correct(first, id, { categoryId: "uncategorized" });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      categoryId: "uncategorized",
      categorySource: "user",
      needsReview: false,
    });
    expect(await rules.countDocuments()).toBe(0);
  });

  it("a correction to uncategorized with no rule succeeds and deletes nothing else", async () => {
    const { first, seed, correct, rules, owner } = await setup();
    await rules.insertOne({
      userId: owner(first),
      match: "other shop",
      matchType: "equals",
      categoryId: "shopping",
      origin: "correction",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const id = await seed(first, { description: CAFE });

    expect((await correct(first, id, { categoryId: "uncategorized" })).status).toBe(200);
    expect(await rules.countDocuments()).toBe(1);
  });

  it("exposes no endpoint to list, edit or delete rules", async () => {
    const { first, client } = await setup();
    for (const method of ["GET", "POST", "DELETE"] as const) {
      for (const path of [
        "/api/v1/rules",
        "/api/v1/categorization-rules",
        "/api/v1/transactions/rules",
      ]) {
        expect([404, 405]).toContain(
          (await client.call(method, path, { token: first.token })).status,
        );
      }
    }
  });
});

describe("AC-03.18 / AC-08.12 / AC-03.9 transfers and user-owned transactions", () => {
  it("a transaction is corrected into and out of transfers; the rule follows", async () => {
    const { first, importRows, correct, rules } = await setup();
    const [row] = await importRows(first, [["02.01.00", CAFE, 30]]);

    expect((await correct(first, row?.id ?? "", { categoryId: "transfers" })).body.categoryId).toBe(
      "transfers",
    );
    expect(await rules.findOne({})).toMatchObject({ categoryId: "transfers" });
    const [later] = (await importRows(first, [["03.01.00", "sample cafe", 5]])).filter(
      (item) => item.id !== row?.id,
    );
    expect(later).toMatchObject({ categoryId: "transfers", categorySource: "rule" });

    expect(
      (await correct(first, row?.id ?? "", { categoryId: "restaurants" })).body.categoryId,
    ).toBe("restaurants");
    expect(await rules.findOne({})).toMatchObject({ categoryId: "restaurants" });
    const added = (await importRows(first, [["04.01.00", "sample cafe", 6]])).find(
      (item) => item.transactionDate === "2000-01-04",
    );
    expect(added).toMatchObject({ categoryId: "restaurants", categorySource: "rule" });
  });

  it("a corrected transaction is not changed by a later import of the same file, a rule or system mapping", async () => {
    const {
      first,
      importFixture,
      createSource,
      list,
      correct,
      stored,
      patchCategory,
      insertCustom,
    } = await setup();
    const sourceId = await createSource(first);
    await importFixture(first, sourceId, "normal-month");
    const [target] = (await list(first)).body.items.slice(-1);
    await correct(first, target?.id ?? "", { categoryId: "transfers" });
    const before = await stored(target?.id ?? "");

    await importFixture(first, sourceId, "normal-month-reimport");
    await correct(first, (await list(first)).body.items[0]?.id ?? "", { categoryId: "health" });
    const custom = await insertCustom(first, "Sample Custom");
    await patchCategory(first, custom, { archived: true });

    expect(await stored(target?.id ?? "")).toEqual(before);
    expect((await list(first)).body.items).toHaveLength(5);
  });
});

describe("AC-03.10 rules are per user", () => {
  it("a rule created by A never affects B's imports", async () => {
    const { first, second, importRows, correct } = await setup();
    const [row] = await importRows(first, [["02.01.00", CAFE, 30]]);
    await correct(first, row?.id ?? "", { categoryId: "restaurants" });

    const [theirs] = await importRows(second, [["02.01.00", "Sample Cafe", 30]]);

    expect(theirs).toMatchObject({
      categoryId: "uncategorized",
      categorySource: "none",
      needsReview: true,
    });
  });
});

describe("AC-08.15 404 for foreign, unknown and malformed ids", () => {
  it("another user's, unknown and malformed transaction ids -> 404 TRANSACTION_NOT_FOUND, never 403", async () => {
    const { first, second, seed, correct, stored, rules } = await setup();
    const theirs = await seed(second);
    const before = await stored(theirs);
    const bodies: unknown[] = [];

    for (const id of [
      theirs,
      "0123456789abcdef01234567",
      "not-an-id",
      "ABCDEF0123456789ABCDEF01",
    ]) {
      const response = await correct(first, id, { categoryId: "groceries" });
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "TRANSACTION_NOT_FOUND", details: [] });
      bodies.push(response.body);
    }
    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
    expect(await stored(theirs)).toEqual(before);
    expect(await rules.countDocuments()).toBe(0);
  });

  it("requires authentication", async () => {
    const { client } = await setup();
    const response = await client.call("PATCH", "/api/v1/transactions/0123456789abcdef01234567", {
      body: { categoryId: "groceries" },
    });
    expect(response.status).toBe(401);
  });
});

describe("the transaction update and the rule write do not fail separately", () => {
  it("a failing rule write puts the transaction back and surfaces the error", async () => {
    const { createTransactionService } = await import("../../src/transactions/service.js");
    const { ObjectId } = await import("mongodb");
    const userId = new ObjectId();
    const id = new ObjectId();
    let doc = {
      _id: id,
      userId,
      sourceId: new ObjectId(),
      importId: new ObjectId(),
      transactionDate: "2026-01-15",
      description: CAFE,
      amountMinor: -100,
      currency: "ILS",
      categoryId: "uncategorized",
      categorySource: "none",
      needsReview: true,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    } as never as import("../../src/import/store.js").ImportedTransactionDocument;
    const service = createTransactionService({
      repository: {
        list: vi.fn(),
        findOne: () => Promise.resolve(doc),
        setCategory: (_user, _id, state) => {
          doc = { ...doc, ...state };
          return Promise.resolve(doc);
        },
      },
      categories: {
        findVisible: () =>
          Promise.resolve({ id: "groceries", kind: "system", type: "expense", archived: false }),
      },
      rules: {
        saveRule: () => Promise.reject(new AppError({ status: 503, code: "SERVICE_UNAVAILABLE" })),
        deleteRule: vi.fn(),
      },
      clock: () => new Date(1000),
    });

    await expect(service.correct(userId, id.toHexString(), "groceries")).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
    });

    expect(doc).toMatchObject({
      categoryId: "uncategorized",
      categorySource: "none",
      needsReview: true,
      updatedAt: new Date(0),
    });
  });
});
