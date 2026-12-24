import { MongoClient, ObjectId } from "mongodb";
import { afterEach, describe, expect, it } from "vitest";
import { createCategoriesRepository } from "../../src/categories/repository.js";
import { createCategoryService } from "../../src/categories/service.js";
import {
  createCategoriesStore,
  type CategoryCollections,
  type CategoryDocument,
} from "../../src/categories/store.js";
import { createDbAccess } from "../../src/db.js";
import { sharedMongo } from "../helpers/mongo.js";
import { useCategoriesApp } from "./helpers.js";

const setup = useCategoriesApp();
const mongo = sharedMongo();

const document = (userId: ObjectId, name: string, archived = false): CategoryDocument => ({
  _id: new ObjectId(),
  userId,
  name,
  nameKey: name.toLowerCase(),
  type: "expense",
  archived,
  createdAt: new Date(),
  updatedAt: new Date(),
});

const duplicateKeyError = () => Object.assign(new Error("E11000 duplicate key"), { code: 11000 });

const repositoryFailingWith = (error: Error) =>
  createCategoriesRepository({
    collections: () =>
      Promise.resolve({
        categories: {
          insertOne: () => Promise.reject(error),
          findOneAndUpdate: () => Promise.reject(error),
        },
      } as unknown as CategoryCollections),
  });

const activeNamed = async (harness: Awaited<ReturnType<typeof setup>>, name: string) =>
  (await harness.categories.find({ nameKey: name.toLowerCase(), archived: false }).toArray())
    .length;

describe("AC1 partial unique index", () => {
  it("is created on { userId, nameKey } with unique and archived: false", async () => {
    const { first, create, categories } = await setup();
    await create(first, { name: "Sample", type: "expense" });

    const index = (await categories.indexes()).find(
      (candidate) => JSON.stringify(candidate.key) === JSON.stringify({ userId: 1, nameKey: 1 }),
    );

    expect(index?.unique).toBe(true);
    expect(index?.partialFilterExpression).toEqual({ archived: false });
  });
});

describe("AC2-AC4 duplicate-key mapping", () => {
  const service = (error: Error) =>
    repositoryFailingWith(error).insert(document(new ObjectId(), "Sample"));

  it("maps E11000 on insert to 409 CATEGORY_NAME_TAKEN", async () => {
    await expect(service(duplicateKeyError())).rejects.toMatchObject({
      status: 409,
      code: "CATEGORY_NAME_TAKEN",
    });
  });

  it("maps E11000 on update (rename or restore) to 409 CATEGORY_NAME_TAKEN", async () => {
    const repository = repositoryFailingWith(duplicateKeyError());
    const changes = { name: "Sample", nameKey: "sample", updatedAt: new Date() };
    await expect(repository.update(new ObjectId(), new ObjectId(), changes)).rejects.toMatchObject({
      status: 409,
      code: "CATEGORY_NAME_TAKEN",
    });
    await expect(
      repository.update(new ObjectId(), new ObjectId(), { archived: false, updatedAt: new Date() }),
    ).rejects.toMatchObject({ status: 409, code: "CATEGORY_NAME_TAKEN" });
  });

  it("keeps the 409 body shape of the service-level check over HTTP", async () => {
    const { first, create } = await setup();
    await create(first, { name: "Sample", type: "expense" });
    const response = await create(first, { name: "SAMPLE", type: "expense" });
    expect(response.status).toBe(409);
    expect(response.body["code"]).toBe("CATEGORY_NAME_TAKEN");
  });

  it("does not map a non-11000 error to a 409", async () => {
    const other = Object.assign(new Error("boom"), { code: 50 });
    await expect(service(other)).rejects.toBe(other);
    await expect(
      repositoryFailingWith(other).update(new ObjectId(), new ObjectId(), {
        updatedAt: new Date(),
      }),
    ).rejects.toBe(other);
  });
});

describe("AC5 parallel create/create", () => {
  it("lets the index decide when the service check is bypassed", async () => {
    const { first, mongoClient, dbName } = await setup();
    const store = createCategoriesStore(createDbAccess(mongoClient, dbName));
    const repository = createCategoriesRepository(store);
    const userId = new ObjectId(first.user.id);

    const results = await Promise.allSettled([
      repository.insert(document(userId, "Pets")),
      repository.insert(document(userId, "pets")),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected?.reason).toMatchObject({ status: 409, code: "CATEGORY_NAME_TAKEN" });
  });

  it("returns one 201 and the rest 409, leaving one active category, over HTTP", async () => {
    const harness = await setup();
    const { first, create } = harness;
    for (let round = 0; round < 5; round += 1) {
      const name = `Pets ${round}`;
      const responses = await Promise.all([
        create(first, { name, type: "expense" }),
        create(first, { name: name.toLowerCase(), type: "expense" }),
        create(first, { name: name.toUpperCase(), type: "expense" }),
      ]);
      const statuses = responses.map((response) => response.status).sort();
      expect(statuses).toEqual([201, 409, 409]);
      for (const response of responses.filter((candidate) => candidate.status === 409)) {
        expect(response.body["code"]).toBe("CATEGORY_NAME_TAKEN");
      }
      expect(await activeNamed(harness, name)).toBe(1);
    }
  });
});

describe("AC6 parallel rename", () => {
  it("rename vs create to the same name: exactly one succeeds", async () => {
    const harness = await setup();
    const { first, create, patch } = harness;
    const other = (await create(first, { name: "Other", type: "expense" })).body.id;

    const [renamed, created] = await Promise.all([
      patch(first, other, { name: "Target" }),
      create(first, { name: "target", type: "expense" }),
    ]);

    const outcomes = [renamed.status, created.status].sort();
    expect(outcomes[1]).toBe(409);
    expect([200, 201]).toContain(outcomes[0]);
    expect(await activeNamed(harness, "Target")).toBe(1);
  });

  it("two renames of different categories to the same name: exactly one succeeds", async () => {
    const harness = await setup();
    const { first, create, patch } = harness;
    const one = (await create(first, { name: "One", type: "expense" })).body.id;
    const two = (await create(first, { name: "Two", type: "expense" })).body.id;

    const responses = await Promise.all([
      patch(first, one, { name: "Target" }),
      patch(first, two, { name: "TARGET" }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await activeNamed(harness, "Target")).toBe(1);
  });
});

describe("AC7 different users", () => {
  it("lets two users create the same name in parallel", async () => {
    const { first, second, create } = await setup();
    const responses = await Promise.all([
      create(first, { name: "Shared", type: "expense" }),
      create(second, { name: "Shared", type: "expense" }),
    ]);
    expect(responses.map((response) => response.status)).toEqual([201, 201]);
  });
});

describe("AC8 archived name reuse", () => {
  it("allows create and rename to an archived name, and archiving a second same-named category", async () => {
    const { first, create, patch } = await setup();
    const archivedId = (await create(first, { name: "Pets", type: "expense" })).body.id;
    expect((await patch(first, archivedId, { archived: true })).status).toBe(200);

    const again = await create(first, { name: "PETS", type: "expense" });
    expect(again.status).toBe(201);
    expect((await patch(first, again.body.id, { archived: true })).status).toBe(200);
  });

  it("lets a rename reuse the name of an archived category", async () => {
    const { first, create, patch } = await setup();
    const archivedId = (await create(first, { name: "Pets", type: "expense" })).body.id;
    await patch(first, archivedId, { archived: true });
    const other = (await create(first, { name: "Other", type: "expense" })).body.id;

    expect((await patch(first, other, { name: "pets" })).status).toBe(200);
    expect((await patch(first, other, { archived: true })).status).toBe(200);
  });
});

describe("AC9 restore", () => {
  it("returns 409 and stays archived when the name is now active, 200 when free", async () => {
    const { first, create, patch, customOf } = await setup();
    const archivedId = (await create(first, { name: "Pets", type: "expense" })).body.id;
    await patch(first, archivedId, { archived: true });
    const active = (await create(first, { name: "Pets", type: "expense" })).body.id;

    const blocked = await patch(first, archivedId, { archived: false });
    expect(blocked.status).toBe(409);
    expect(blocked.body["code"]).toBe("CATEGORY_NAME_TAKEN");
    expect((await customOf(first)).find((item) => item.id === archivedId)?.archived).toBe(true);

    await patch(first, active, { archived: true });
    const restored = await patch(first, archivedId, { archived: false });
    expect(restored.status).toBe(200);
    expect(restored.body.archived).toBe(false);
  });

  it("maps the index rejection of a restore that bypasses the service check", async () => {
    const { first, mongoClient, dbName, create, patch } = await setup();
    const archivedId = (await create(first, { name: "Pets", type: "expense" })).body.id;
    await patch(first, archivedId, { archived: true });
    await create(first, { name: "Pets", type: "expense" });
    const repository = createCategoriesRepository(
      createCategoriesStore(createDbAccess(mongoClient, dbName)),
    );

    await expect(
      repository.update(new ObjectId(first.user.id), new ObjectId(archivedId.slice(2)), {
        archived: false,
        updatedAt: new Date(),
      }),
    ).rejects.toMatchObject({ status: 409, code: "CATEGORY_NAME_TAKEN" });
  });

  it("parallel restore vs create with the same name: exactly one succeeds", async () => {
    const harness = await setup();
    const { first, create, patch } = harness;
    const archivedId = (await create(first, { name: "Pets", type: "expense" })).body.id;
    await patch(first, archivedId, { archived: true });

    const [restored, created] = await Promise.all([
      patch(first, archivedId, { archived: false }),
      create(first, { name: "pets", type: "expense" }),
    ]);

    const outcomes = [restored.status, created.status].sort();
    expect(outcomes[1]).toBe(409);
    expect([200, 201]).toContain(outcomes[0]);
    expect(await activeNamed(harness, "Pets")).toBe(1);
  });
});

describe("AC10 existing active duplicates when the index is built", () => {
  const clients: MongoClient[] = [];
  afterEach(async () => {
    await Promise.all(clients.splice(0).map((client) => client.close()));
  });

  it("changes no data, logs a count only, and keeps the service check working", async () => {
    const client = new MongoClient(mongo.uri, { serverSelectionTimeoutMS: 2000 });
    clients.push(client);
    const dbName = mongo.database("categories_dup");
    const userId = new ObjectId();
    const seeded = [
      document(userId, "Sample A"),
      document(userId, "sample a"),
      document(userId, "Sample B"),
    ];
    const raw = client.db(dbName).collection<CategoryDocument>("categories");
    await raw.insertMany(seeded);
    const before = await raw.find().sort({ _id: 1 }).toArray();

    const logged: { details: object; message: string }[] = [];
    const store = createCategoriesStore(createDbAccess(client, dbName), {
      error: (details, message) => logged.push({ details, message }),
    });
    const repository = createCategoriesRepository(store);
    const service = createCategoryService(repository, () => new Date());

    await store.collections();

    expect(logged).toHaveLength(1);
    expect(logged[0]?.details).toEqual({ duplicateGroups: 1 });
    expect(JSON.stringify(logged)).not.toMatch(/sample/i);
    expect(await raw.find().sort({ _id: 1 }).toArray()).toEqual(before);
    await expect(
      service.create(userId, { name: "SAMPLE B", type: "expense" }),
    ).rejects.toMatchObject({
      status: 409,
      code: "CATEGORY_NAME_TAKEN",
    });
    const created = await service.create(userId, { name: "Fresh", type: "expense" });
    expect(created.name).toBe("Fresh");
    expect(await raw.countDocuments()).toBe(4);
  });
});

describe("AC11-AC12 behavior unchanged", () => {
  it("still answers the service-level 409 for a sequential duplicate and keeps the limit check", async () => {
    const { first, create, patch, insertCustom } = await setup();
    await create(first, { name: "Sample", type: "expense" });
    const other = (await create(first, { name: "Other", type: "expense" })).body.id;
    expect((await create(first, { name: " sample ", type: "expense" })).status).toBe(409);
    expect((await patch(first, other, { name: "SAMPLE" })).status).toBe(409);

    for (let index = 0; index < 48; index += 1) await insertCustom(first, `Filler ${index}`);
    const limit = await create(first, { name: "One more", type: "expense" });
    expect(limit.status).toBe(409);
    expect(limit.body["code"]).toBe("CATEGORY_LIMIT_REACHED");
  });
});
