import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { createCategoriesRepository } from "../../src/categories/repository.js";
import { createCategoryService } from "../../src/categories/service.js";
import { createCategoriesStore } from "../../src/categories/store.js";
import { createDbAccess } from "../../src/db.js";
import { validatesAgainst } from "../helpers/contract.js";
import { useCategoriesApp, VALIDATION_FIELDS } from "./helpers.js";

const setup = useCategoriesApp();

const MISSING_ID = `c_${"0".repeat(24)}`;

describe("AC8 POST creates a custom category", () => {
  it("returns 201 with the trimmed name, kind custom, archived false and no color when none is sent", async () => {
    const { first, create, categories } = await setup();

    const response = await create(first, { name: "  Sample Hobby  ", type: "expense" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: expect.stringMatching(/^c_[0-9a-f]{24}$/) as string,
      kind: "custom",
      type: "expense",
      name: "Sample Hobby",
      archived: false,
    });
    expect(validatesAgainst("Category", response.body)).toBe(true);
    expect((await categories.findOne({}))?.["name"]).toBe("Sample Hobby");
  });

  it("returns the color when one is sent", async () => {
    const { first, create } = await setup();

    const response = await create(first, { name: "Sample", type: "income", color: "teal" });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ type: "income", color: "teal" });
  });
});

describe("AC9 POST validation", () => {
  const invalid: [string, Record<string, unknown>, string][] = [
    ["missing name", { type: "expense" }, "name"],
    ["missing type", { name: "Sample" }, "type"],
    ["empty name", { name: "", type: "expense" }, "name"],
    ["whitespace-only name", { name: "   ", type: "expense" }, "name"],
    ["name over 40 characters", { name: "x".repeat(41), type: "expense" }, "name"],
    ["type transfers", { name: "Sample", type: "transfers" }, "type"],
    ["unknown color", { name: "Sample", type: "expense", color: "violet" }, "color"],
    ["null color", { name: "Sample", type: "expense", color: null }, "color"],
    ["unknown field", { name: "Sample", type: "expense", kind: "system" }, "kind"],
  ];

  it.each(invalid)("returns 400 VALIDATION_FAILED for %s", async (_label, body, field) => {
    const { first, create, categories } = await setup();

    const response = await create(first, body);

    expect(response.status).toBe(400);
    expect(response.body["code"]).toBe("VALIDATION_FAILED");
    expect(VALIDATION_FIELDS(response).map((detail) => detail.field)).toContain(field);
    expect(await categories.countDocuments()).toBe(0);
  });

  it("accepts a 40-character name after trimming", async () => {
    const { first, create } = await setup();

    const response = await create(first, { name: ` ${"x".repeat(40)} `, type: "expense" });

    expect(response.status).toBe(201);
  });
});

describe("AC10 name uniqueness on POST", () => {
  it("returns 409 CATEGORY_NAME_TAKEN for the same name ignoring case and surrounding spaces", async () => {
    const { first, create } = await setup();
    await create(first, { name: "Sample Hobby", type: "expense" });

    const response = await create(first, { name: " SAMPLE hobby ", type: "income" });

    expect(response.status).toBe(409);
    expect(response.body["code"]).toBe("CATEGORY_NAME_TAKEN");
  });

  it("allows the same name for another user and equal to an archived category", async () => {
    const { first, second, create, patch } = await setup();
    const created = await create(first, { name: "Sample Hobby", type: "expense" });

    expect((await create(second, { name: "Sample Hobby", type: "expense" })).status).toBe(201);

    await patch(first, created.body.id, { archived: true });
    expect((await create(first, { name: "sample hobby", type: "expense" })).status).toBe(201);
  });
});

describe("AC11 category limit", () => {
  it("returns 409 CATEGORY_LIMIT_REACHED after 50 categories, archived included, per user", async () => {
    const { first, second, create, insertCustom } = await setup();
    for (let index = 0; index < 49; index += 1) await insertCustom(first, `Sample ${index}`);
    await insertCustom(first, "Sample archived", { archived: true });

    const response = await create(first, { name: "Sample extra", type: "expense" });

    expect(response.status).toBe(409);
    expect(response.body["code"]).toBe("CATEGORY_LIMIT_REACHED");
    expect((await create(second, { name: "Sample extra", type: "expense" })).status).toBe(201);
  });

  it("accepts the 50th category", async () => {
    const { first, create, insertCustom } = await setup();
    for (let index = 0; index < 49; index += 1) await insertCustom(first, `Sample ${index}`);

    expect((await create(first, { name: "Sample 50th", type: "expense" })).status).toBe(201);
  });
});

describe("AC12 PATCH changes fields", () => {
  it("changes name, type, color and archived alone and combined, keeping the id and other fields", async () => {
    const { first, create, patch } = await setup();
    const created = (await create(first, { name: "Sample", type: "expense", color: "teal" })).body;

    const renamed = await patch(first, created.id, { name: "  Renamed  " });
    expect(renamed.status).toBe(200);
    expect(renamed.body).toEqual({ ...created, name: "Renamed" });

    const retyped = await patch(first, created.id, { type: "income" });
    expect(retyped.body).toEqual({ ...created, name: "Renamed", type: "income" });

    const grey = await patch(first, created.id, { color: "grey" });
    expect(grey.body).toMatchObject({ color: "grey", name: "Renamed", type: "income" });

    const combined = await patch(first, created.id, {
      name: "Combined",
      type: "expense",
      color: "pink",
      archived: true,
    });
    expect(combined.body).toEqual({
      id: created.id,
      kind: "custom",
      type: "expense",
      name: "Combined",
      color: "pink",
      archived: true,
    });
    expect(validatesAgainst("Category", combined.body)).toBe(true);
  });
});

describe("AC13 PATCH validation", () => {
  const invalid: [string, Record<string, unknown>][] = [
    ["an empty body", {}],
    ["null color", { color: null }],
    ["unknown color", { color: "violet" }],
    ["empty name", { name: "  " }],
    ["name over 40 characters", { name: "x".repeat(41) }],
    ["invalid type", { type: "transfers" }],
    ["unknown field", { kind: "system" }],
  ];

  it.each(invalid)("returns 400 VALIDATION_FAILED for %s", async (_label, body) => {
    const { first, create, patch } = await setup();
    const created = (await create(first, { name: "Sample", type: "expense", color: "teal" })).body;

    const response = await patch(first, created.id, body);

    expect(response.status).toBe(400);
    expect(response.body["code"]).toBe("VALIDATION_FAILED");
    expect((await patch(first, created.id, { archived: false })).body).toEqual(created);
  });
});

describe("AC14 name uniqueness on PATCH", () => {
  it("returns 409 when renaming to another non-archived name, ignoring case", async () => {
    const { first, create, patch } = await setup();
    await create(first, { name: "Sample One", type: "expense" });
    const other = (await create(first, { name: "Sample Two", type: "expense" })).body;

    const response = await patch(first, other.id, { name: "SAMPLE one" });

    expect(response.status).toBe(409);
    expect(response.body["code"]).toBe("CATEGORY_NAME_TAKEN");
  });

  it("returns 409 when restoring an archived category whose name is now used", async () => {
    const { first, create, patch } = await setup();
    const archived = (await create(first, { name: "Sample One", type: "expense" })).body;
    await patch(first, archived.id, { archived: true });
    await create(first, { name: "sample one", type: "expense" });

    const response = await patch(first, archived.id, { archived: false });

    expect(response.status).toBe(409);
    expect(response.body["code"]).toBe("CATEGORY_NAME_TAKEN");
  });

  it("allows renaming to its own name or another case of its own name", async () => {
    const { first, create, patch } = await setup();
    const created = (await create(first, { name: "Sample One", type: "expense" })).body;

    expect((await patch(first, created.id, { name: "Sample One" })).status).toBe(200);
    const recased = await patch(first, created.id, { name: "SAMPLE ONE" });
    expect(recased.status).toBe(200);
    expect(recased.body.name).toBe("SAMPLE ONE");
  });
});

describe("AC15 archive keeps transactions", () => {
  it("keeps the transaction categoryId and the category in GET, and restores it", async () => {
    const { first, create, patch, list, insertTransaction, mongoClient, dbName } = await setup();
    const created = (await create(first, { name: "Sample", type: "expense" })).body;
    await insertTransaction(first, created.id);

    const archived = await patch(first, created.id, { archived: true });

    expect(archived.body.archived).toBe(true);
    const stored = await mongoClient.db(dbName).collection("transactions").find().toArray();
    expect(stored.map((transaction) => transaction["categoryId"] as string)).toEqual([created.id]);
    const listed = (await list(first)).body.items.find((item) => item.id === created.id);
    expect(listed?.archived).toBe(true);

    expect((await patch(first, created.id, { archived: false })).body.archived).toBe(false);
  });
});

describe("AC16 system categories are read-only", () => {
  it("returns 403 CATEGORY_READ_ONLY for PATCH and DELETE with a system key", async () => {
    const { first, patch, remove } = await setup();

    const patched = await patch(first, "groceries", { name: "Renamed" });
    const removed = await remove(first, "groceries");

    for (const response of [patched, removed]) {
      expect(response.status).toBe(403);
      expect(response.body["code"]).toBe("CATEGORY_READ_ONLY");
    }
  });
});

describe("AC17 not found without information leak", () => {
  it("returns an identical 404 for malformed, unknown and another user's ids, leaving the other user's category unchanged", async () => {
    const { first, second, patch, remove, insertCustom, customOf } = await setup();
    const foreign = await insertCustom(second, "Sample B");
    const before = await customOf(second);

    for (const id of ["not-a-category", MISSING_ID, foreign]) {
      const patched = await patch(first, id, { name: "Hijacked", archived: true });
      const removed = await remove(first, id);

      for (const response of [patched, removed]) {
        expect(response.status).toBe(404);
        expect(response.body).toEqual({
          code: "CATEGORY_NOT_FOUND",
          message: "Category not found",
          details: [],
        });
      }
    }
    expect(await customOf(second)).toEqual(before);
  });
});

describe("AC18 DELETE removes an unused category", () => {
  it("returns 204 with no body and removes the category from GET", async () => {
    const { first, create, remove, customOf } = await setup();
    const created = (await create(first, { name: "Sample", type: "expense" })).body;

    const response = await remove(first, created.id);

    expect(response.status).toBe(204);
    expect(response.body).toBeUndefined();
    expect(await customOf(first)).toEqual([]);
  });
});

describe("AC19 DELETE of a used category", () => {
  it("returns 409 CATEGORY_IN_USE and keeps the category, also when archived", async () => {
    const { first, create, patch, remove, insertTransaction, customOf } = await setup();
    const created = (await create(first, { name: "Sample", type: "expense" })).body;
    await insertTransaction(first, created.id);

    const active = await remove(first, created.id);
    await patch(first, created.id, { archived: true });
    const archived = await remove(first, created.id);

    for (const response of [active, archived]) {
      expect(response.status).toBe(409);
      expect(response.body["code"]).toBe("CATEGORY_IN_USE");
    }
    expect(await customOf(first)).toHaveLength(1);
  });

  it("ignores transactions of another user and works when the transactions collection is absent", async () => {
    const { first, second, create, remove, insertTransaction } = await setup();
    const created = (await create(first, { name: "Sample", type: "expense" })).body;
    expect((await remove(first, created.id)).status).toBe(204);

    const again = (await create(first, { name: "Sample", type: "expense" })).body;
    await insertTransaction(second, again.id);

    expect((await remove(first, again.id)).status).toBe(204);
  });
});

describe("category lookup for other cards", () => {
  it("finds system categories and own custom categories only, and reports usage per user", async () => {
    const { first, second, mongoClient, dbName, insertCustom, insertTransaction } = await setup();
    const service = createCategoryService(
      createCategoriesRepository(createCategoriesStore(createDbAccess(mongoClient, dbName))),
      () => new Date(),
    );
    const own = await insertCustom(first, "Sample A");
    const foreign = await insertCustom(second, "Sample B");
    await insertTransaction(first, own);
    const firstId = new ObjectId(first.user.id);

    expect((await service.findVisible(firstId, "groceries"))?.kind).toBe("system");
    expect((await service.findVisible(firstId, own))?.name).toBe("Sample A");
    expect(await service.findVisible(firstId, foreign)).toBeUndefined();
    expect(await service.findVisible(firstId, "not-a-category")).toBeUndefined();
    expect(await service.isUsed(firstId, own)).toBe(true);
    expect(await service.isUsed(new ObjectId(second.user.id), own)).toBe(false);
  });
});
