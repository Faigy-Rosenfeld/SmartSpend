// Import history and detail (AC-02.16, ADR-0013, ADR-0019 §2 and §3, ADR-0012 pagination).
import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { fixtureBytes, IMPORTS, START, useImportsApp, type ImportsHarness } from "./helpers.js";

const setup = useImportsApp();

const record = (harness: ImportsHarness, sourceId: string, createdAt: Date, extra = {}) => ({
  _id: new ObjectId(),
  userId: harness.owner(harness.first),
  sourceId: new ObjectId(sourceId),
  status: "completed",
  createdAt,
  expiresAt: new Date(createdAt.getTime() + 86_400_000),
  committedAt: createdAt,
  dateRange: null,
  counts: { totalRows: 0, accepted: 0, rejected: 0, duplicates: 0, imported: 0 },
  rejectedRows: [],
  ...extra,
});

describe("AC-02.16 GET /imports", () => {
  it("lists newest first (createdAt desc, then id desc), 50 per page, with a cursor", async () => {
    const harness = await setup();
    const { first, createSource, imports, list } = harness;
    const sourceId = await createSource(first);
    const docs = Array.from({ length: 60 }, (_, n) =>
      record(harness, sourceId, new Date(START.getTime() + Math.floor(n / 2) * 1000)),
    );
    await imports.insertMany(docs);
    const newestFirst = [...docs]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (b._id > a._id ? 1 : -1))
      .map((doc) => doc._id.toHexString());

    const page1 = await list(first);

    expect(page1.status).toBe(200);
    expect(page1.body.items.map((item) => item.id)).toEqual(newestFirst.slice(0, 50));
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    expect(validatesAgainst("ImportPage", page1.body)).toBe(true);
    const page2 = await list(first, `?cursor=${page1.body.nextCursor}`);
    expect(page2.body.items.map((item) => item.id)).toEqual(newestFirst.slice(50));
    expect(page2.body.nextCursor).toBeNull();
  });

  it("walks every item once with a small limit and never splits a createdAt tie", async () => {
    const harness = await setup();
    const { first, createSource, imports, list } = harness;
    const sourceId = await createSource(first);
    const docs = Array.from({ length: 7 }, () => record(harness, sourceId, START));
    await imports.insertMany(docs);
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof list>> = await list(
        first,
        `?limit=3${cursor ? `&cursor=${cursor}` : ""}`,
      );
      expect(page.body.items.length).toBeLessThanOrEqual(3);
      seen.push(...page.body.items.map((item) => item.id));
      cursor = page.body.nextCursor;
    } while (cursor);
    expect(seen).toEqual(
      docs
        .map((doc) => doc._id.toHexString())
        .sort()
        .reverse(),
    );
  });

  it("returns an empty list for a user without imports and never lists another user's import", async () => {
    const harness = await setup();
    const { first, second, createSource, upload, list } = harness;
    expect((await list(first)).body).toEqual({ items: [], nextCursor: null });
    const created = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    expect((await list(second)).body.items).toEqual([]);
    expect((await list(first)).body.items.map((item) => item.id)).toEqual([created.body.id]);
  });

  it("shows status, dateRange and counts, and only the fields of ImportSummary", async () => {
    const { first, createSource, upload, list } = await setup();
    await upload(first, await createSource(first), fixtureBytes("normal-month"));
    const item = (await list(first)).body.items[0];
    expect(item).toMatchObject({
      status: "previewed",
      dateRange: { from: "2000-01-02", to: "2000-01-12" },
      counts: { totalRows: 5, accepted: 5, rejected: 0, duplicates: 0, imported: 0 },
    });
    expect(item).not.toHaveProperty("rejectedRows");
    expect(item).not.toHaveProperty("sample");
  });

  it("filters by sourceId and by status", async () => {
    const { first, createSource, upload, cancel, list } = await setup();
    const a = await createSource(first, "A");
    const b = await createSource(first, "B");
    const one = await upload(first, a, fixtureBytes("normal-month"));
    const two = await upload(first, b, fixtureBytes("identical-rows"));
    await cancel(first, two.body.id);
    const empty = await createSource(first, "Empty");

    expect((await list(first, `?sourceId=${a}`)).body.items.map((i) => i.id)).toEqual([
      one.body.id,
    ]);
    expect((await list(first, `?status=cancelled`)).body.items.map((i) => i.id)).toEqual([
      two.body.id,
    ]);
    expect((await list(first, `?status=previewed&sourceId=${a}`)).body.items).toHaveLength(1);
    expect((await list(first, `?status=completed`)).body.items).toEqual([]);
    expect((await list(first, `?sourceId=${empty}`)).body).toEqual({ items: [], nextCursor: null });
  });

  it("returns an expired previewed import as expired and filters it as expired, not previewed", async () => {
    const { first, createSource, upload, list, time } = await setup();
    const created = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    time.now = new Date(time.now.getTime() + 25 * 3_600_000);
    expect((await list(first, "?status=previewed")).body.items).toEqual([]);
    const expired = await list(first, "?status=expired");
    expect(expired.body.items.map((item) => [item.id, item.status])).toEqual([
      [created.body.id, "expired"],
    ]);
    expect(expired.body.items[0]).not.toHaveProperty("expiresAt");
  });

  it.each([
    ["a malformed", "not-an-id"],
    ["an unknown", "0".repeat(24)],
  ])("returns 404 IMPORT_SOURCE_NOT_FOUND for %s sourceId filter", async (_label, id) => {
    const { first, list } = await setup();
    const response = await list(first, `?sourceId=${id}`);
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: "IMPORT_SOURCE_NOT_FOUND", details: [] });
  });

  it("returns 404 IMPORT_SOURCE_NOT_FOUND for another user's sourceId filter", async () => {
    const { first, second, createSource, list } = await setup();
    const others = await createSource(second);
    expect((await list(first, `?sourceId=${others}`)).status).toBe(404);
  });

  it.each([
    ["an undecodable cursor", "?cursor=!!!not-a-cursor"],
    ["a cursor of the wrong shape", `?cursor=${Buffer.from('{"a":1}').toString("base64url")}`],
  ])("returns 400 VALIDATION_FAILED with detail cursor for %s", async (_label, query) => {
    const { first, list } = await setup();
    const response = await list(first, query);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: "VALIDATION_FAILED",
      details: [{ field: "cursor", code: "INVALID_FORMAT" }],
    });
  });

  it.each(["?limit=0", "?limit=51", "?limit=x", "?status=failed"])(
    "returns 400 VALIDATION_FAILED for %s",
    async (query) => {
      const { first, list } = await setup();
      expect((await list(first, query)).status).toBe(400);
    },
  );

  it("requires authentication", async () => {
    const { send } = await setup();
    expect((await send("GET", IMPORTS, undefined)).status).toBe(401);
  });
});

describe("AC-02.16 GET /imports/{id}", () => {
  it("returns the detail with the lifecycle fields only where they apply", async () => {
    const { first, createSource, upload, get, commit } = await setup();
    const created = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    const previewed = (await get(first, created.body.id)).body;
    expect(previewed).toMatchObject({
      status: "previewed",
      expiresAt: expect.any(String) as string,
    });
    expect(previewed).not.toHaveProperty("committedAt");
    expect(previewed.sample).toHaveLength(5);

    const done = (await commit(first, created.body.id)).body;
    const completed = (await get(first, created.body.id)).body;
    expect(completed).toEqual(done);
    expect(completed.committedAt).toEqual(expect.any(String));
    expect(completed).not.toHaveProperty("sample");
    expect(completed).not.toHaveProperty("expiresAt");
  });

  it.each([
    ["a malformed", () => "not-an-id"],
    ["an unknown", () => "0".repeat(24)],
  ])("returns 404 IMPORT_NOT_FOUND for %s id on get, commit and cancel", async (_label, id) => {
    const { first, get, commit, cancel } = await setup();
    for (const act of [get, commit, cancel]) {
      const response = await act(first, id());
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "IMPORT_NOT_FOUND", details: [] });
    }
  });

  it("returns 404 IMPORT_NOT_FOUND for another user's import and leaves it untouched", async () => {
    const { first, second, createSource, upload, get, commit, cancel, imports, transactions } =
      await setup();
    const created = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    for (const act of [get, commit, cancel]) {
      const response = await act(second, created.body.id);
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "IMPORT_NOT_FOUND" });
    }
    expect((await imports.findOne({}))?.["status"]).toBe("previewed");
    expect(await transactions.countDocuments()).toBe(0);
  });
});
