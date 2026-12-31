// DELETE /transactions/{id} (ADR-0030; AC-02.31, AC-08.20 to 08.22, AC-09.1 to 09.5, 09.12, 09.13).
import { Collection, MongoNetworkError, ObjectId } from "mongodb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { API_PREFIX } from "../../src/app.js";
import { createDbAccess } from "../../src/db.js";
import { createImportsRepository } from "../../src/import/repository.js";
import { createImportStore } from "../../src/import/store.js";
import { createTransactionsRepository } from "../../src/transactions/repository.js";
import { amountsOf, useDashboardApp } from "../dashboard/helpers.js";
import type { AuthResponseBody } from "../helpers/auth-app.js";
import { contract } from "../helpers/contract.js";
import { captureLogs } from "../helpers/log-capture.js";
import { useImportsApp } from "../imports/helpers.js";
import { TRANSACTIONS } from "./helpers.js";

const dashboardApp = useDashboardApp();
const importsApp = useImportsApp();

afterEach(() => {
  vi.restoreAllMocks();
});

const DELETIONS = "transaction_deletions";
const CAFE = "Sample Cafe 12";
const UNKNOWN_ID = "0123456789abcdef01234567";

const setup = async () => {
  const harness = await dashboardApp();
  const remove = (session: AuthResponseBody, id: string) =>
    harness.send<Record<string, unknown> | undefined>("DELETE", `${TRANSACTIONS}/${id}`, session);
  const deletions = harness.db.collection(DELETIONS);
  const listedIds = async (session: AuthResponseBody, query = "") =>
    (await harness.list(session, query)).body.items.map((item) => item.id);
  return { ...harness, remove, deletions, listedIds };
};

type Method = "insertOne" | "deleteOne" | "find";

function onCollection(method: Method, hook: (name: string, args: unknown[]) => Error | void) {
  const original = Reflect.get(Collection.prototype, method) as (
    this: Collection,
    ...args: unknown[]
  ) => unknown;
  const replacement = function (this: Collection, ...args: unknown[]) {
    const failure = hook(this.collectionName, args);
    return failure ? Promise.reject(failure) : original.apply(this, args);
  };
  return vi
    .spyOn(Collection.prototype, method as "insertOne")
    .mockImplementation(replacement as never);
}

const failFor = (method: Method, collection: string) =>
  onCollection(method, (name) =>
    name === collection ? new MongoNetworkError("synthetic failure") : undefined,
  );

describe("contract (AC-S1-49.1, 49.7)", () => {
  it("defines DELETE with no body, 204 without content and 404, and no undo or restore", () => {
    const operation = contract.operations.get("deleteTransaction");

    expect(operation).toMatchObject({
      method: "delete",
      path: `${API_PREFIX}/transactions/{id}`,
      requiresAuth: true,
    });
    expect(Object.keys(operation?.responses ?? {})).toEqual(
      expect.arrayContaining(["204", "401", "404"]),
    );
    expect(operation?.responses["204"]).not.toHaveProperty("content");
    expect([...contract.operations.keys()].filter((id) => /undo|restore/i.test(id))).toEqual([]);
  });

  it("serves no undo or restore route for a deleted transaction", async () => {
    const { first, seed, remove, client, stored } = await setup();
    const id = await seed(first);
    await remove(first, id);

    for (const [method, path] of [
      ["GET", `${TRANSACTIONS}/${id}`],
      ["POST", `${TRANSACTIONS}/${id}/undo`],
      ["POST", `${TRANSACTIONS}/${id}/restore`],
    ] as const) {
      const response = await client.call(method, path, { token: first.token });
      expect(response.status).toBe(404);
    }
    expect(await stored(id)).toBeNull();
  });
});

describe("AC-08.20 deleting a transaction removes it (AC-S1-49.2, 49.3)", () => {
  it.each([
    ["a charge", { amountMinor: -1000 }],
    ["a credit", { amountMinor: 2500 }],
    ["a transfers row", { categoryId: "transfers" }],
    ["an installment row", { extra: { installmentNumber: 2, installmentCount: 3 } }],
    ["an amount of 0", { amountMinor: 0 }],
  ])("%s: 204 without a body and gone from every filter", async (_name, options) => {
    const { first, seed, remove, stored, listedIds } = await setup();
    const id = await seed(first, options);
    const kept = await seed(first);
    const category = (await stored(id))?.["categoryId"] as string;

    const response = await remove(first, id);

    expect(response.status).toBe(204);
    expect(response.body).toBeUndefined();
    expect(await stored(id)).toBeNull();
    for (const query of ["", "?month=2026-01", `?categoryId=${category}`]) {
      expect(await listedIds(first, query)).not.toContain(id);
    }
    expect(await listedIds(first, "?categoryId=uncategorized")).toEqual([kept]);
  });

  it("deleting one installment leaves the other installments unchanged", async () => {
    const { first, seed, remove, stored } = await setup();
    const installment = (installmentNumber: number) =>
      seed(first, {
        description: "Sample Installments",
        extra: { installmentNumber, installmentCount: 3 },
      });
    const ids = [await installment(1), await installment(2), await installment(3)];
    const others = [ids[0] ?? "", ids[2] ?? ""];
    const before = await Promise.all(others.map(stored));

    await remove(first, ids[1] ?? "");

    expect(await Promise.all(others.map(stored))).toEqual(before);
  });
});

describe("AC-08.21 not found (AC-S1-49.4, 49.5, 49.19)", () => {
  it("another user's, unknown, malformed and deleted ids give the same 404 and write nothing", async () => {
    const { first, second, seed, remove, stored, transactions, deletions } = await setup();
    const theirs = await seed(second, { extra: { fingerprint: "sample-theirs" } });
    const gone = await seed(first, { extra: { fingerprint: "sample-gone" } });
    expect((await remove(first, gone)).status).toBe(204);
    const before = await stored(theirs);
    const records = await deletions.find({}).toArray();
    const bodies: unknown[] = [];

    for (const id of [theirs, UNKNOWN_ID, "not-an-id", gone]) {
      const response = await remove(first, id);
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "TRANSACTION_NOT_FOUND", details: [] });
      bodies.push(response.body);
    }

    expect(new Set(bodies.map((body) => JSON.stringify(body))).size).toBe(1);
    expect(await stored(theirs)).toEqual(before);
    expect(await transactions.countDocuments()).toBe(1);
    expect(await deletions.find({}).toArray()).toEqual(records);
  });

  it("two deletes at the same time: one 204 and one 404", async () => {
    const { first, seed, remove, deletions } = await setup();
    const id = await seed(first, { extra: { fingerprint: "sample-twice" } });

    const statuses = (await Promise.all([remove(first, id), remove(first, id)])).map(
      (response) => response.status,
    );

    expect(statuses.sort()).toEqual([204, 404]);
    expect(await deletions.countDocuments()).toBe(1);
  });

  it("a category correction of a deleted transaction is 404 and creates no rule", async () => {
    const { first, seed, remove, correct, rules, transactions } = await setup();
    const id = await seed(first, { description: CAFE });
    await remove(first, id);

    const response = await correct(first, id, { categoryId: "restaurants" });

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: "TRANSACTION_NOT_FOUND" });
    expect(await transactions.countDocuments()).toBe(0);
    expect(await rules.countDocuments()).toBe(0);
  });
});

describe("AC-09.2 authentication (AC-S1-49.6)", () => {
  it("a missing, malformed, unknown or expired token is 401 and deletes nothing", async () => {
    const { first, seed, client, stored, deletions, time } = await setup();
    const id = await seed(first, { extra: { fingerprint: "sample-auth" } });
    const call = (headers: Record<string, string>) =>
      client.call("DELETE", `${TRANSACTIONS}/${id}`, { headers });

    const responses = [
      await call({}),
      await call({ authorization: "Sample" }),
      await call({ authorization: `Bearer ${"a".repeat(43)}` }),
    ];
    time.now = new Date(time.now.getTime() + 1000 * 24 * 60 * 60 * 1000);
    responses.push(await call({ authorization: `Bearer ${first.token}` }));

    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(response.body).toMatchObject({ code: "AUTH_UNAUTHENTICATED" });
    }
    expect(await stored(id)).not.toBeNull();
    expect(await deletions.countDocuments()).toBe(0);
  });
});

describe("AC-08.20 / AC-08.22 what else changes (AC-S1-49.8 to 49.11)", () => {
  it("the next dashboard counts the deleted transactions in no figure", async () => {
    const { first, seed, remove, dashboard } = await setup();
    const old = await seed(first, {
      transactionDate: "2025-11-10",
      amountMinor: -700,
      categoryId: "health",
    });
    const previous = await seed(first, {
      transactionDate: "2025-12-10",
      amountMinor: -400,
      categoryId: "groceries",
    });
    await seed(first, { amountMinor: -1000, categoryId: "groceries" });
    const expense = await seed(first, { amountMinor: -2000, categoryId: "restaurants" });
    const before = (await dashboard(first, "?month=2026-01")).body;
    expect(before).toMatchObject({
      firstMonth: "2025-11",
      current: { totalExpensesMinor: 3000 },
      previous: { totalExpensesMinor: 400 },
    });

    for (const id of [old, previous, expense]) await remove(first, id);
    const after = (await dashboard(first, "?month=2026-01")).body;

    expect(after).toMatchObject({
      firstMonth: "2026-01",
      current: { totalExpensesMinor: 1000, netCashFlowMinor: -1000 },
      previous: { totalExpensesMinor: 0, netCashFlowMinor: 0 },
      change: { totalExpenses: null },
    });
    expect(amountsOf(after.current.spendingByCategory)).toEqual({ groceries: 1000 });
    expect(amountsOf(after.previous.spendingByCategory)).toEqual({});
  });

  it("merchant rules stay and categorize a later row of the same merchant", async () => {
    const { first, importRows, correct, remove, rules } = await setup();
    const [row] = await importRows(first, [["02.01.00", CAFE, 30]]);
    await correct(first, row?.id ?? "", { categoryId: "restaurants" });
    const before = await rules.find({}).toArray();

    await remove(first, row?.id ?? "");

    expect(await rules.find({}).toArray()).toEqual(before);
    expect(await importRows(first, [["03.01.00", CAFE, 11]])).toMatchObject([
      { categoryId: "restaurants", categorySource: "rule", needsReview: false },
    ]);
  });

  it("the import's status, date range and counts do not change (AC-02.31)", async () => {
    const { first, createSource, importFixture, get, listedIds, remove } = await setup();
    const committed = await importFixture(first, await createSource(first), "normal-month");
    const ids = await listedIds(first);

    await remove(first, ids[0] ?? "");

    expect((await get(first, committed.id)).body).toEqual(committed);
    expect(committed.counts.imported).toBe(ids.length);
    expect(await listedIds(first)).toHaveLength(ids.length - 1);
  });

  it("a custom category is deletable only after its last transaction is deleted", async () => {
    const { first, seed, remove, insertCustom, client } = await setup();
    const custom = await insertCustom(first, "Sample Custom");
    const one = await seed(first, { categoryId: custom });
    const two = await seed(first, { categoryId: custom });
    const removeCategory = () =>
      client.call("DELETE", `${API_PREFIX}/categories/${custom}`, { token: first.token });

    await remove(first, one);
    const used = await removeCategory();
    await remove(first, two);

    expect(used.status).toBe(409);
    expect(used.body).toMatchObject({ code: "CATEGORY_IN_USE" });
    expect((await removeCategory()).status).toBe(204);
  });
});

describe("ADR-0030 §5 the deletion record (AC-S1-49.12, 49.13)", () => {
  it("holds only userId, fingerprint and importId, is unique and never expires", async () => {
    const { first, seed, remove, stored, owner, deletions } = await setup();
    const id = await seed(first, { extra: { fingerprint: "sample-record" } });
    const importId = (await stored(id))?.["importId"] as ObjectId;

    await remove(first, id);

    const [record, ...others] = await deletions.find({}).toArray();
    expect(others).toEqual([]);
    expect(record).toEqual({
      _id: expect.any(ObjectId) as unknown,
      userId: owner(first),
      fingerprint: "sample-record",
      importId,
    });
    const indexes = await deletions.indexes();
    expect(indexes.find((index) => index.name === "userId_1_fingerprint_1")?.unique).toBe(true);
    expect(indexes.filter((index) => "expireAfterSeconds" in index)).toEqual([]);
  });

  it("a record that already exists is not an error and is not duplicated", async () => {
    const { first, seed, remove, stored, owner, deletions } = await setup();
    await remove(first, await seed(first, { extra: { fingerprint: "sample-other" } }));
    const id = await seed(first, { extra: { fingerprint: "sample-again" } });
    await deletions.insertOne({
      userId: owner(first),
      fingerprint: "sample-again",
      importId: new ObjectId(),
    });

    expect((await remove(first, id)).status).toBe(204);
    expect(await stored(id)).toBeNull();
    expect(await deletions.countDocuments({ fingerprint: "sample-again" })).toBe(1);
  });

  it("a transaction without a fingerprint is removed and no record is written", async () => {
    const { first, seed, remove, stored, deletions } = await setup();
    const id = await seed(first);

    expect((await remove(first, id)).status).toBe(204);
    expect(await stored(id)).toBeNull();
    expect(await deletions.countDocuments()).toBe(0);
  });
});

describe("ADR-0030 §8 a failure in the middle of a delete (AC-S1-49.14)", () => {
  it("a failing record write keeps the transaction and writes no record", async () => {
    const { first, seed, remove, stored, listedIds, deletions } = await setup();
    const id = await seed(first, { extra: { fingerprint: "sample-write-fail" } });
    const before = await stored(id);
    failFor("insertOne", DELETIONS);

    const response = await remove(first, id);

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(await stored(id)).toEqual(before);
    expect(await listedIds(first)).toEqual([id]);
    expect(await deletions.countDocuments()).toBe(0);
  });

  it("a failing removal leaves the transaction visible and a second delete succeeds", async () => {
    const { first, seed, remove, listedIds, deletions } = await setup();
    const id = await seed(first, { extra: { fingerprint: "sample-remove-fail" } });
    const failure = failFor("deleteOne", "transactions");

    const failed = await remove(first, id);

    expect(failed.status).toBe(503);
    expect(await listedIds(first)).toEqual([id]);
    expect(await deletions.countDocuments()).toBe(1);

    failure.mockRestore();
    expect((await remove(first, id)).status).toBe(204);
    expect(await listedIds(first)).toEqual([]);
    expect(await deletions.countDocuments()).toBe(1);
  });

  it("the duplicate check reads transactions first, then deletion records", async () => {
    const { first, createSource, importFixture } = await setup();
    const sourceId = await createSource(first);
    const reads: string[] = [];
    onCollection("find", (name) => {
      if (name === "transactions" || name === DELETIONS) reads.push(name);
    });

    await importFixture(first, sourceId, "normal-month");

    expect(reads.slice(0, 4)).toEqual(["transactions", DELETIONS, "transactions", DELETIONS]);
  });
});

describe("AC-09.3 deletion records are scoped by userId (AC-S1-49.19, 49.22)", () => {
  it("every query and write on the collection carries the caller's userId", async () => {
    const { first, createSource, importFixture, listedIds, remove, owner } = await setup();
    const sourceId = await createSource(first);
    const scopes: unknown[] = [];
    const record = (name: string, [argument]: unknown[]) => {
      if (name === DELETIONS) scopes.push((argument as { userId?: unknown }).userId);
    };
    onCollection("find", record);
    onCollection("insertOne", record);

    await importFixture(first, sourceId, "normal-month");
    await remove(first, (await listedIds(first))[0] ?? "");

    expect(scopes).toHaveLength(3);
    for (const scope of scopes) expect(scope).toEqual(owner(first));
  });

  it("the repositories require a userId and do not reach another user's data", async () => {
    const { first, second, seed, stored, owner, mongoClient, dbName } = await setup();
    const store = createImportStore(createDbAccess(mongoClient, dbName));
    const transactions = createTransactionsRepository(store);
    const imports = createImportsRepository(store);
    const id = await seed(first, { extra: { fingerprint: "sample-scope" } });
    const found = await transactions.findOne(owner(first), new ObjectId(id));
    if (!found) throw new Error("seed failed");
    const unscoped = () => {
      // @ts-expect-error a delete cannot be called without a userId
      void transactions.remove(found);
      // @ts-expect-error the duplicate check cannot be called without a userId
      void imports.existingFingerprints(["sample-scope"]);
    };

    expect(unscoped).toBeTypeOf("function");
    expect(await transactions.remove(owner(second), { ...found, fingerprint: "other" })).toBe(
      false,
    );
    expect(await stored(id)).not.toBeNull();
    expect(await transactions.remove(owner(first), found)).toBe(true);
    expect(await imports.existingFingerprints(owner(first), ["sample-scope"])).toEqual(
      new Set(["sample-scope"]),
    );
    expect(await imports.existingFingerprints(owner(second), ["sample-scope"])).toEqual(new Set());
  });
});

describe("AC-09.4 / AC-09.5 nothing private leaves the delete (AC-S1-49.23)", () => {
  it("logs and responses hold no fingerprint and no description", async () => {
    const logs = captureLogs();
    const harness = await importsApp({ logLevel: "trace", logStream: logs.stream });
    const { first, createSource, importFixture, client, send, transactions } = harness;
    await importFixture(first, await createSource(first), "normal-month");
    const docs = await transactions.find({}).toArray();
    const [one, two] = docs.map((doc) => doc._id.toHexString());
    const secrets = docs.flatMap((doc) => [
      doc["fingerprint"] as string,
      doc["description"] as string,
    ]);
    const page = await client.call("GET", TRANSACTIONS, { token: first.token });
    expect(JSON.stringify(page.body)).not.toContain("fingerprint");

    const remove = (id = "") => send("DELETE", `${TRANSACTIONS}/${id}`, first);
    const deleted = await remove(one);
    const missing = await remove(one);
    failFor("deleteOne", "transactions");
    const failed = await remove(two);

    expect([deleted.status, missing.status, failed.status]).toEqual([204, 404, 503]);
    const exposed = logs.text() + JSON.stringify([missing.body, failed.body]);
    expect(logs.text()).toContain("request failed");
    for (const secret of secrets) expect(exposed).not.toContain(secret);
  });
});
