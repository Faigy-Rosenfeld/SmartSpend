// The personal note of a transaction (ADR-0031; AC-08.24 to 08.27, AC-09.1, 09.3, 09.4, 09.13, 09.14).
import { Collection, MongoNetworkError, MongoServerError } from "mongodb";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthResponseBody } from "../helpers/auth-app.js";
import { validatesAgainst } from "../helpers/contract.js";
import { captureLogs } from "../helpers/log-capture.js";
import { tx, workbookBuffer } from "../import/isracard/helpers.js";
import { useImportsApp } from "../imports/helpers.js";
import { TRANSACTIONS, useTransactionsApp, type TransactionBody } from "./helpers.js";

const setup = useTransactionsApp();
const importsApp = useImportsApp();

afterEach(() => {
  vi.restoreAllMocks();
});

const NOTE = "Sample note";
const HEBREW = "מתנה לדוגמה\nSample gift 42 ₪";
const RULES = "categorization_rules";

type Method = "updateOne" | "findOneAndUpdate" | "deleteOne";

/** The first call on each collection runs `before` and then fails; every other call goes through. */
function failOnce(
  method: Method,
  collections: string | string[],
  before: () => Promise<unknown> = () => Promise.resolve(),
  error: Error = new MongoNetworkError("synthetic failure"),
) {
  const original = Reflect.get(Collection.prototype, method) as (
    this: Collection,
    ...args: unknown[]
  ) => unknown;
  const pending = new Set([collections].flat());
  const replacement = function (this: Collection, ...args: unknown[]) {
    if (!pending.delete(this.collectionName)) return original.apply(this, args);
    return before().then(() => Promise.reject(error));
  };
  vi.spyOn(Collection.prototype, method as "updateOne").mockImplementation(replacement as never);
}

const withNote = async (note = NOTE) => {
  const harness = await setup();
  const id = await harness.seed(harness.first);
  expect((await harness.correct(harness.first, id, { note })).status).toBe(200);
  return { ...harness, id };
};

describe("AC-08.24 a note is stored, returned, changed and cleared", () => {
  it("is returned by PATCH and the list, can be replaced, and null removes the field", async () => {
    const { first, seed, correct, list, stored, time } = await setup();
    const id = await seed(first);
    expect((await list(first)).body.items[0]).not.toHaveProperty("note");
    time.now = new Date(time.now.getTime() + 60_000);

    const added = await correct(first, id, { note: NOTE });

    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({ note: NOTE, updatedAt: time.now.toISOString() });
    expect(validatesAgainst("Transaction", added.body)).toBe(true);
    expect((await list(first)).body.items[0]).toEqual(added.body);
    expect(added.body).not.toHaveProperty("noteChange");

    const changed = await correct(first, id, { note: "$amountMinor" });
    expect(changed.body["note"]).toBe("$amountMinor");

    const cleared = await correct(first, id, { note: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body).not.toHaveProperty("note");
    expect((await list(first)).body.items[0]).not.toHaveProperty("note");
    expect(await stored(id)).not.toHaveProperty("note");
  });

  it("trims outer whitespace and keeps line breaks", async () => {
    const { first, seed, correct } = await setup();
    const response = await correct(first, await seed(first), { note: "  \n one\n\n two \t\n " });
    expect(response.body["note"]).toBe("one\n\n two");
  });

  it("Hebrew text with a line break, Latin and digits is returned exactly", async () => {
    const { list, first, stored, id } = await withNote(HEBREW);
    expect((await list(first)).body.items[0]).toMatchObject({ note: HEBREW });
    expect(await stored(id)).toMatchObject({ note: HEBREW });
  });
});

describe("AC-08.25 maximum length, counted in code points after trimming", () => {
  it.each([
    ["Latin", "a"],
    ["Hebrew", "ש"],
    ["emoji outside the BMP", "😀"],
  ])("%s: 200 are accepted, 201 are TOO_LONG and nothing is cut", async (_name, character) => {
    const { first, seed, correct, stored } = await setup();
    const id = await seed(first);

    const longest = await correct(first, id, { note: `  ${character.repeat(200)}\n` });
    expect(longest.status).toBe(200);
    expect(longest.body["note"]).toBe(character.repeat(200));
    const before = await stored(id);

    const tooLong = await correct(first, id, { note: character.repeat(201) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body).toMatchObject({
      code: "VALIDATION_FAILED",
      details: [{ field: "note", code: "TOO_LONG" }],
    });
    expect(await stored(id)).toEqual(before);
  });
});

describe("AC-08.25 empty note, whitespace-only note and empty body", () => {
  it.each([
    ["an empty note", { note: "" }, [{ field: "note", code: "TOO_SHORT" }]],
    ["a whitespace-only note", { note: " \n\t " }, [{ field: "note", code: "TOO_SHORT" }]],
    ["an empty body", {}, []],
    ["a note that is not a string", { note: 5 }, [{ field: "note", code: "INVALID_FORMAT" }]],
  ])("%s -> VALIDATION_FAILED, unchanged", async (_name, body, details) => {
    const { first, correct, stored, id } = await withNote();
    const before = await stored(id);

    const response = await correct(first, id, body);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED", details });
    expect(await stored(id)).toEqual(before);
  });
});

describe("AC-09.1 / AC-09.3 another user's transaction", () => {
  it("is 404 for a note, changes nothing and shows no user another's note", async () => {
    const { first, second, correct, list, stored, rules, id } = await withNote();
    const before = await stored(id);

    for (const body of [
      { note: "Sample other" },
      { note: null },
      { note: "Sample other", categoryId: "groceries" },
    ]) {
      const response = await correct(second, id, body);
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "TRANSACTION_NOT_FOUND", details: [] });
      expect(JSON.stringify(response.body)).not.toContain(NOTE);
    }

    expect(await stored(id)).toEqual(before);
    expect(await rules.countDocuments()).toBe(0);
    expect((await list(second)).body.items).toEqual([]);
    expect((await list(first)).body.items[0]).toMatchObject({ note: NOTE });
  });
});

describe("AC-08.26 a note-only change", () => {
  it.each(["restaurants", "uncategorized"])(
    "of a %s transaction keeps the category fields and touches no merchant rule",
    async (categoryId) => {
      const { first, seed, correct, rules, owner } = await setup();
      const id = await seed(first, {
        description: "Sample Cafe",
        categoryId,
        categorySource: "system",
        needsReview: true,
      });
      await rules.insertOne({
        userId: owner(first),
        match: "sample cafe",
        matchType: "equals",
        categoryId: "shopping",
        origin: "correction",
        createdAt: new Date(0),
        updatedAt: new Date(0),
      });
      const before = await rules.find({}).toArray();

      for (const note of [NOTE, null]) {
        const response = await correct(first, id, { note });
        expect(response.body).toMatchObject({
          categoryId,
          categorySource: "system",
          needsReview: true,
        });
      }

      expect(await rules.find({}).toArray()).toEqual(before);
    },
  );
});

describe("AC-08.27 both fields, and a category-only change", () => {
  it("applies the category and the note together, with the rule", async () => {
    const { first, seed, correct, rules } = await setup();
    const response = await correct(first, await seed(first), {
      categoryId: "groceries",
      note: NOTE,
    });
    expect(response.body).toMatchObject({
      categoryId: "groceries",
      categorySource: "user",
      note: NOTE,
    });
    expect(await rules.countDocuments()).toBe(1);
  });

  it("a rejected category leaves the note unchanged", async () => {
    const { first, correct, stored, insertCustom, id } = await withNote();
    const archived = await insertCustom(first, "Sample Old", { archived: true });
    const before = await stored(id);

    for (const [categoryId, status] of [
      ["nonsense", 404],
      [archived, 409],
    ] as const) {
      expect((await correct(first, id, { categoryId, note: "Sample new" })).status).toBe(status);
    }

    expect(await stored(id)).toEqual(before);
  });

  it("a category-only change keeps the note", async () => {
    const { first, correct, id } = await withNote();
    const response = await correct(first, id, { categoryId: "groceries" });
    expect(response.body).toMatchObject({ categoryId: "groceries", note: NOTE });
  });
});

const UNCHANGED_CATEGORY = {
  categoryId: "uncategorized",
  categorySource: "none",
  needsReview: true,
};

describe("ADR-0031 rollback when saving the merchant rule fails", () => {
  it.each([
    ["replaced", { note: "Sample new" }],
    ["cleared", { note: null }],
    ["kept", {}],
  ])("restores the whole transaction when the note was %s", async (_name, body) => {
    const { first, correct, stored, rules, time, id } = await withNote();
    const before = await stored(id);
    time.now = new Date(time.now.getTime() + 60_000);
    failOnce("updateOne", RULES);

    const response = await correct(first, id, { categoryId: "groceries", ...body });

    expect(response.status).toBe(503);
    const after = await stored(id);
    expect(after).toMatchObject({ ...UNCHANGED_CATEGORY, note: NOTE });
    expect(after?.["updatedAt"]).toEqual(before?.["updatedAt"]);
    expect(await rules.countDocuments()).toBe(0);
  });

  it("removes the note of a request with both fields when there was no previous note", async () => {
    const { first, seed, correct, stored } = await setup();
    const id = await seed(first);
    const before = await stored(id);
    failOnce("updateOne", RULES);

    expect((await correct(first, id, { categoryId: "groceries", note: NOTE })).status).toBe(503);

    expect(await stored(id)).toEqual(before);
  });

  it.each([
    ["with its own note", { note: "Sample mine" }],
    ["without a note", {}],
  ])("a request %s keeps a concurrent note and updatedAt", async (_name, body) => {
    const { first, correct, stored, time, id } = await withNote();
    let concurrent: unknown;
    failOnce("updateOne", RULES, async () => {
      time.now = new Date(time.now.getTime() + 60_000);
      await correct(first, id, { note: "Sample concurrent" });
      concurrent = (await stored(id))?.["updatedAt"];
    });

    expect((await correct(first, id, { categoryId: "groceries", ...body })).status).toBe(503);

    const after = await stored(id);
    expect(after).toMatchObject({ ...UNCHANGED_CATEGORY, note: "Sample concurrent" });
    expect(after?.["updatedAt"]).toEqual(concurrent);
  });

  it("keeps a later correction, also to the same category, and restores only the note", async () => {
    const { first, correct, stored, rules, id } = await withNote();
    let later: unknown;
    failOnce("updateOne", RULES, async () => {
      await correct(first, id, { categoryId: "groceries" });
      later = (await stored(id))?.["updatedAt"];
    });

    const response = await correct(first, id, { categoryId: "groceries", note: "Sample mine" });

    expect(response.status).toBe(503);
    const after = await stored(id);
    expect(after).toMatchObject({ categoryId: "groceries", categorySource: "user", note: NOTE });
    expect(after?.["updatedAt"]).toEqual(later);
    expect(await rules.countDocuments()).toBe(1);
  });
});

describe("ADR-0031 §5 / AC-09.13 deleting a transaction with a note", () => {
  it("removes the note and the deletion record holds none", async () => {
    const { first, seed, correct, send, stored, db } = await setup();
    const id = await seed(first, { extra: { fingerprint: "sample-noted" } });
    await correct(first, id, { note: NOTE });

    expect((await send("DELETE", `${TRANSACTIONS}/${id}`, first)).status).toBe(204);

    expect(await stored(id)).toBeNull();
    const records = await db.collection("transaction_deletions").find({}).toArray();
    expect(records).toHaveLength(1);
    expect(Object.keys(records[0] ?? {}).sort()).toEqual([
      "_id",
      "fingerprint",
      "importId",
      "userId",
    ]);
    expect(JSON.stringify(records)).not.toContain(NOTE);
  });
});

describe("ADR-0031 / ADR-0030 importing the same file again", () => {
  const FILE = workbookBuffer({
    rows: [tx("02.01.00", "Sample Cafe", 30), tx("03.01.00", "Sample Store", 40)],
  });

  const imported = async () => {
    const harness = await setup();
    const { first, createSource, upload, commit, list, correct } = harness;
    const sourceId = await createSource(first);
    const importFile = async (session: AuthResponseBody) =>
      (await commit(session, (await upload(session, sourceId, FILE)).body.id)).body;
    await importFile(first);
    const items = async () => (await list(first)).body.items;
    const target = (await items()).find((item) => item.description === "Sample Cafe");
    const id = target?.id ?? "";
    expect((await correct(first, id, { note: HEBREW })).status).toBe(200);
    return { ...harness, id, importFile, items };
  };

  it("leaves an existing note unchanged", async () => {
    const { first, importFile, items, stored, id } = await imported();
    const before = await stored(id);

    expect((await importFile(first)).counts).toMatchObject({ duplicates: 2, imported: 0 });

    expect(await stored(id)).toEqual(before);
    expect((await items()).map((item: TransactionBody & { note?: string }) => item.note)).toContain(
      HEBREW,
    );
  });

  it("does not create a deleted transaction with a note again", async () => {
    const { first, importFile, items, send, id } = await imported();
    await send("DELETE", `${TRANSACTIONS}/${id}`, first);

    expect((await importFile(first)).counts).toMatchObject({ duplicates: 2, imported: 0 });

    const remaining = await items();
    expect(remaining.map((item) => item.description)).toEqual(["Sample Store"]);
    expect(remaining[0]).not.toHaveProperty("note");
  });
});

describe("AC-09.4 / AC-09.14 the note text is in no log line and no error response", () => {
  it("holds for accepted, rejected and failing requests", async () => {
    const secret = "SYNTHETIC_NOTE_TEXT";
    const note = `${secret}\n    at ${secret} הערה_סודית`;
    const logs = captureLogs();
    const harness = await importsApp({ logLevel: "trace", logStream: logs.stream });
    const { first, second, createSource, importFixture, client, transactions } = harness;
    await importFixture(first, await createSource(first), "normal-month");
    const id = (await transactions.findOne({}))?._id.toHexString() ?? "";
    const patch = (body: unknown, session = first, headers?: Record<string, string>) =>
      client.call("PATCH", `${TRANSACTIONS}/${id}`, {
        ...(headers ? { headers } : { token: session.token }),
        body,
      });

    const accepted = [await patch({ note }), await patch({ note, categoryId: "groceries" })];
    const rejected = [
      await patch({ note: note.repeat(10) }),
      await patch({ note, amountMinor: 1 }),
      await patch({ note: [note] }),
      await patch({ note, categoryId: "nonsense" }),
      await patch({ note }, second),
      await patch({ note }, first, {}),
      await patch(`{"note": "${secret}`),
    ];
    failOnce("updateOne", RULES);
    rejected.push(await patch({ note, categoryId: "health" }));
    vi.restoreAllMocks();
    const driverError = new MongoServerError({ message: note });
    failOnce("updateOne", [RULES, "transactions"], undefined, driverError);
    rejected.push(await patch({ note, categoryId: "health" }));
    vi.restoreAllMocks();
    failOnce("findOneAndUpdate", "transactions", undefined, driverError);
    rejected.push(await patch({ note }));

    expect(accepted.map((response) => response.status)).toEqual([200, 200]);
    expect(rejected.map((response) => response.status)).toEqual([
      400, 400, 400, 404, 404, 401, 400, 503, 500, 500,
    ]);
    expect(logs.text()).toContain("request failed");
    expect(logs.text()).toContain("correction rollback failed");
    const exposed = logs.text() + JSON.stringify(rejected.map((response) => response.body));
    expect(exposed).not.toContain(secret);
    expect(exposed).not.toContain("הערה_סודית");
  });
});
