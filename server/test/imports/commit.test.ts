// Commit, cancel, duplicates and lazy expiry (AC-02.2, .4-.8, .21, .22, .24, .25).
import { ObjectId } from "mongodb";
import { describe, expect, it, vi } from "vitest";
import type { Categorizer } from "../../src/categorization/index.js";
import { validatesAgainst } from "../helpers/contract.js";
import { tx, workbookBuffer } from "../import/isracard/helpers.js";
import { expected, fixtureBytes, useImportsApp } from "./helpers.js";

const setup = useImportsApp();
const DAY_MS = 24 * 60 * 60 * 1000;

describe("AC-02.2 commit stores the transactions", () => {
  it("stores nothing at preview; commit creates the accepted rows with importId and sourceId", async () => {
    const { first, createSource, upload, commit, transactions, rows, owner } = await setup();
    const sourceId = await createSource(first);
    const preview = await upload(first, sourceId, fixtureBytes("normal-month"));
    expect(await transactions.countDocuments()).toBe(0);
    expect(await rows.countDocuments()).toBe(5);

    const response = await commit(first, preview.body.id);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("completed");
    expect(response.body.counts).toEqual({
      totalRows: 5,
      accepted: 5,
      rejected: 0,
      duplicates: 0,
      imported: 5,
    });
    expect(response.body.committedAt).toEqual(expect.any(String));
    expect(response.body).not.toHaveProperty("sample");
    expect(response.body).not.toHaveProperty("expiresAt");
    expect(validatesAgainst("ImportDetail", response.body)).toBe(true);
    expect(await rows.countDocuments()).toBe(0);
    const stored = await transactions.find({}).sort({ transactionDate: 1 }).toArray();
    expect(stored).toHaveLength(5);
    expect(stored[0]).toMatchObject({
      userId: owner(first),
      importId: expect.anything() as unknown,
      transactionDate: "2000-01-02",
      description: "חנות לדוגמה",
      amountMinor: -5000,
      currency: "ILS",
      reference: "310250111",
      installmentNumber: null,
      installmentCount: null,
    });
    expect(String(stored[0]?.["importId"])).toBe(preview.body.id);
    expect(String(stored[0]?.["sourceId"])).toBe(sourceId);
  });

  it("categorizes through the categorizer port, one result per new row", async () => {
    const categorizeRows = vi.fn((_userId: unknown, rows: readonly unknown[]) =>
      Promise.resolve(
        rows.map(() => ({
          categoryId: "groceries",
          categorySource: "system" as const,
          needsReview: false,
        })),
      ),
    );
    const categorizer = { categorizeRows } as unknown as Categorizer;
    const { first, createSource, upload, commit, transactions } = await setup({ categorizer });
    const preview = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    await commit(first, preview.body.id);

    expect(categorizeRows).toHaveBeenCalledTimes(1);
    expect(categorizeRows.mock.calls[0]?.[1]).toHaveLength(5);
    expect(await transactions.countDocuments({ categoryId: "groceries", needsReview: false })).toBe(
      5,
    );
  });

  it("uses the real categorization pipeline by default: every transaction has a category state", async () => {
    const { first, createSource, upload, commit, transactions } = await setup();
    const preview = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    await commit(first, preview.body.id);
    for (const transaction of await transactions.find({}).toArray()) {
      expect(typeof transaction["categoryId"]).toBe("string");
      expect(typeof transaction["needsReview"]).toBe("boolean");
      expect(transaction["categorySource"]).toBeDefined();
    }
  });

  it("stores the original amount and currency only where the file has them (ADR-0022)", async () => {
    const { first, createSource, upload, commit, transactions } = await setup();
    const preview = await upload(
      first,
      await createSource(first),
      fixtureBytes("foreign-currency"),
    );
    await commit(first, preview.body.id);
    expect(
      await transactions.countDocuments({ originalCurrency: "USD", originalAmountMinor: -2000 }),
    ).toBe(1);
    expect(await transactions.countDocuments({ originalCurrency: { $exists: false } })).toBe(2);
  });
});

describe("AC-02.4 commit is idempotent", () => {
  it("returns the same 200 result and creates nothing the second time", async () => {
    const { first, createSource, upload, commit, transactions } = await setup();
    const preview = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    const one = await commit(first, preview.body.id);
    const two = await commit(first, preview.body.id);
    expect(two.status).toBe(200);
    expect(two.body).toEqual(one.body);
    expect(two.body.status).toBe("completed");
    expect(await transactions.countDocuments()).toBe(5);
  });

  it("two commits sent together still create each transaction once", async () => {
    const { first, createSource, upload, commit, transactions } = await setup();
    const preview = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    const [a, b] = await Promise.all([
      commit(first, preview.body.id),
      commit(first, preview.body.id),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.status).toBe("completed");
    expect(b.body.status).toBe("completed");
    expect(a.body).toEqual(b.body);
    expect(a.body.counts.imported).toBe(5);
    expect(await transactions.countDocuments()).toBe(5);
  });

  it("a retry after a commit stored its transactions but did not complete counts them as imported", async () => {
    const { first, createSource, upload, commit, transactions, rows, owner } = await setup();
    const sourceId = await createSource(first);
    const preview = await upload(first, sourceId, fixtureBytes("normal-month"));
    // The state a failed commit leaves behind: transactions stored, the import still previewed.
    const stored = await rows.find({}).toArray();
    const now = new Date();
    await transactions.insertMany(
      stored.map((row) => {
        const {
          rowNumber: _rowNumber,
          isDuplicate: _isDuplicate,
          expiresAt: _expiresAt,
          ...rest
        } = row;
        return {
          ...rest,
          _id: new ObjectId(),
          userId: owner(first),
          sourceId: new ObjectId(sourceId),
          categoryId: "uncategorized",
          categorySource: "none",
          needsReview: true,
          createdAt: now,
          updatedAt: now,
        };
      }),
    );

    const response = await commit(first, preview.body.id);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("completed");
    expect(response.body.counts).toEqual({
      totalRows: 5,
      accepted: 5,
      rejected: 0,
      duplicates: 0,
      imported: 5,
    });
    expect(response.body.dateRange).not.toBeNull();
    expect(response.body.dateRange).toEqual(preview.body.dateRange);
    expect(await transactions.countDocuments()).toBe(5);
    expect(await rows.countDocuments()).toBe(0);
  });
});

describe("AC-02.5 / AC-02.6 / AC-02.22 duplicates", () => {
  it("re-uploading an imported file yields zero new transactions; none is deleted", async () => {
    const { first, createSource, upload, commit, importFixture, transactions } = await setup();
    const sourceId = await createSource(first);
    await importFixture(first, sourceId, "normal-month");
    const again = await upload(first, sourceId, fixtureBytes("normal-month"));
    expect(again.body.counts).toEqual({
      totalRows: 5,
      accepted: 0,
      rejected: 0,
      duplicates: 5,
      imported: 0,
    });
    expect(again.body.dateRange).toBeNull();
    expect(again.body.sample).toEqual([]);

    const done = await commit(first, again.body.id);

    expect(done.body.counts).toEqual({
      totalRows: 5,
      accepted: 0,
      rejected: 0,
      duplicates: 5,
      imported: 0,
    });
    expect(done.body.dateRange).toBeNull();
    expect(await transactions.countDocuments()).toBe(5);
  });

  it("the same file is not a duplicate in another source", async () => {
    const { first, createSource, upload, importFixture } = await setup();
    await importFixture(first, await createSource(first, "One"), "normal-month");
    const other = await upload(
      first,
      await createSource(first, "Two"),
      fixtureBytes("normal-month"),
    );
    expect(other.body.counts).toMatchObject({ accepted: 5, duplicates: 0 });
  });

  it("two genuine identical purchases are both imported, and a re-import adds nothing", async () => {
    const { first, createSource, upload, commit, importFixture, transactions } = await setup();
    const sourceId = await createSource(first);
    await importFixture(first, sourceId, "identical-rows");
    expect(await transactions.countDocuments()).toBe(3);

    const again = await upload(first, sourceId, fixtureBytes("identical-rows"));
    await commit(first, again.body.id);

    expect(again.body.counts.duplicates).toBe(3);
    expect(await transactions.countDocuments()).toBe(3);
  });

  it("two installment rows without a voucher that differ only in the installment number are both imported", async () => {
    const { first, createSource, upload, commit, transactions } = await setup();
    const file = workbookBuffer({
      rows: [
        tx("02.01.00", "חנות תשלומים", 30, { e: 10, h: "תשלום 1 מתוך 3" }),
        tx("02.01.00", "חנות תשלומים", 30, { e: 10, h: "תשלום 2 מתוך 3" }),
      ],
    });
    const preview = await upload(first, await createSource(first), file);
    expect(preview.body.counts).toMatchObject({ accepted: 2, duplicates: 0 });
    await commit(first, preview.body.id);
    expect(await transactions.countDocuments()).toBe(2);
  });

  it("a voucher that appears twice in one file is one transaction, the second row a duplicate", async () => {
    const { first, createSource, upload } = await setup();
    const file = workbookBuffer({
      rows: [
        tx("02.01.00", "א", 5, { voucher: "555" }),
        tx("03.01.00", "ב", 6, { voucher: "555" }),
      ],
    });
    const preview = await upload(first, await createSource(first), file);
    expect(preview.body.counts).toMatchObject({ totalRows: 2, accepted: 1, duplicates: 1 });
  });

  it("three monthly installment files create one new transaction from each; re-importing month 2 adds none", async () => {
    const { first, createSource, upload, commit, importFixture, transactions } = await setup();
    const sourceId = await createSource(first);
    const months = ["installment-month-1", "installment-month-2", "installment-month-3"];
    for (const month of months) {
      const before = await transactions.countDocuments();
      const spec = expected(month);
      const installment = spec.rows.find((row) => row.installmentNumber !== null);
      const done = await importFixture(first, sourceId, month);
      expect(done.counts.imported).toBe(spec.rows.length);
      expect(done.counts.duplicates).toBe(0);
      expect(await transactions.countDocuments()).toBe(before + spec.rows.length);
      expect(
        await transactions.countDocuments({
          reference: installment?.reference,
          installmentNumber: installment?.installmentNumber,
          amountMinor: installment?.amountMinor,
        }),
      ).toBe(1);
    }
    const total = await transactions.countDocuments();

    const again = await upload(first, sourceId, fixtureBytes("installment-month-2"));
    expect(again.body.counts).toMatchObject({ accepted: 0, duplicates: 2 });
    await commit(first, again.body.id);

    expect(await transactions.countDocuments()).toBe(total);
  });

  it("re-checks duplicates at commit: rows imported meanwhile move from accepted to duplicates", async () => {
    const { first, createSource, upload, commit, transactions } = await setup();
    const sourceId = await createSource(first);
    const one = await upload(first, sourceId, fixtureBytes("normal-month"));
    const two = await upload(first, sourceId, fixtureBytes("normal-month"));
    expect(two.body.counts).toMatchObject({ accepted: 5, duplicates: 0 });
    await commit(first, one.body.id);

    const second = await commit(first, two.body.id);

    expect(second.body.status).toBe("completed");
    expect(second.body.counts).toEqual({
      totalRows: 5,
      accepted: 0,
      rejected: 0,
      duplicates: 5,
      imported: 0,
    });
    expect(second.body.dateRange).toBeNull();
    expect(await transactions.countDocuments()).toBe(5);
  });
});

describe("AC-02.24 / AC-02.25 / AC-02.21 stored fields after commit", () => {
  it("dates an installment row with the charge date and keeps its purchaseDate and installment fields", async () => {
    const { first, createSource, importFixture, transactions } = await setup();
    await importFixture(first, await createSource(first), "installment-month-2");
    const installment = await transactions.findOne({ installmentNumber: 2 });
    expect(installment).toMatchObject({
      transactionDate: "2001-02-15",
      purchaseDate: "2000-12-28",
      installmentCount: 3,
      amountMinor: -10000,
    });
    const regular = await transactions.findOne({ installmentNumber: null });
    expect(regular?.["purchaseDate"]).toBe(regular?.["transactionDate"]);
  });

  it("imports a waived-fee row with amountMinor the integer 0, never -0, and counts it on re-import", async () => {
    const { first, createSource, upload, commit, transactions } = await setup();
    const sourceId = await createSource(first);
    const preview = await upload(first, sourceId, fixtureBytes("waived-fee"));
    expect(preview.body.counts).toMatchObject({ accepted: 3, rejected: 0 });
    await commit(first, preview.body.id);

    const zero = await transactions.findOne({ amountMinor: 0 });
    expect(zero).not.toBeNull();
    expect(Object.is(zero?.["amountMinor"], 0)).toBe(true);
    expect(Object.is(zero?.["amountMinor"], -0)).toBe(false);

    const again = await upload(first, sourceId, fixtureBytes("waived-fee"));
    expect(again.body.counts).toMatchObject({ accepted: 0, duplicates: 3 });
    expect(await transactions.countDocuments()).toBe(3);
  });

  it("never returns purchaseDate or installment fields from commit, get or list", async () => {
    const { first, createSource, importFixture, list, get } = await setup();
    const done = await importFixture(first, await createSource(first), "installment-month-2");
    const bodies = JSON.stringify([
      done,
      (await get(first, done.id)).body,
      (await list(first)).body,
    ]);
    for (const forbidden of ["purchaseDate", "installment", "reference"]) {
      expect(bodies).not.toContain(forbidden);
    }
  });
});

describe("AC-02.7 cancel", () => {
  it("cancels a previewed import: 200 cancelled, pending rows deleted, record kept, no transaction", async () => {
    const { first, createSource, upload, cancel, get, transactions, rows, imports } = await setup();
    const preview = await upload(first, await createSource(first), fixtureBytes("normal-month"));

    const response = await cancel(first, preview.body.id);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("cancelled");
    expect(response.body).not.toHaveProperty("sample");
    expect(response.body).not.toHaveProperty("expiresAt");
    expect(validatesAgainst("ImportDetail", response.body)).toBe(true);
    expect(await rows.countDocuments()).toBe(0);
    expect(await transactions.countDocuments()).toBe(0);
    expect(await imports.countDocuments()).toBe(1);
    expect((await get(first, preview.body.id)).body.status).toBe("cancelled");
  });

  it("answers 409 IMPORT_NOT_PENDING to commit or cancel after cancelling, and to cancelling a completed import", async () => {
    const { first, createSource, upload, cancel, commit, importFixture } = await setup();
    const sourceId = await createSource(first);
    const preview = await upload(first, sourceId, fixtureBytes("normal-month"));
    await cancel(first, preview.body.id);
    for (const attempt of [commit, cancel]) {
      const response = await attempt(first, preview.body.id);
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: "IMPORT_NOT_PENDING", details: [] });
    }
    const done = await importFixture(first, sourceId, "identical-rows");
    const response = await cancel(first, done.id);
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "IMPORT_NOT_PENDING" });
  });
});

describe("AC-02.8 lazy 24-hour expiry (controlled clock)", () => {
  it("treats a previewed import past 24 hours as expired: rows removed, record kept, 409 IMPORT_EXPIRED", async () => {
    const {
      first,
      createSource,
      upload,
      get,
      commit,
      cancel,
      list,
      rows,
      imports,
      transactions,
      time,
    } = await setup();
    const preview = await upload(first, await createSource(first), fixtureBytes("normal-month"));
    expect(preview.body.expiresAt).toBe(new Date(time.now.getTime() + DAY_MS).toISOString());

    time.now = new Date(time.now.getTime() + DAY_MS - 1000);
    expect((await get(first, preview.body.id)).body.status).toBe("previewed");

    time.now = new Date(time.now.getTime() + 1000);
    const fetched = await get(first, preview.body.id);
    expect(fetched.status).toBe(200);
    expect(fetched.body.status).toBe("expired");
    expect(fetched.body).not.toHaveProperty("sample");
    expect(fetched.body).not.toHaveProperty("expiresAt");
    expect(await rows.countDocuments()).toBe(0);
    expect((await imports.findOne({}))?.["status"]).toBe("expired");
    for (const attempt of [commit, cancel]) {
      const response = await attempt(first, preview.body.id);
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: "IMPORT_EXPIRED", details: [] });
    }
    expect((await list(first)).body.items[0]?.status).toBe("expired");
    expect(await transactions.countDocuments()).toBe(0);
  });

  it("expires on commit and on cancel without a read first", async () => {
    for (const act of ["commit", "cancel"] as const) {
      const harness = await setup();
      const { first, createSource, upload, imports, rows, time } = harness;
      const preview = await upload(first, await createSource(first), fixtureBytes("normal-month"));
      time.now = new Date(time.now.getTime() + DAY_MS + 1);
      const response = await harness[act](first, preview.body.id);
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ code: "IMPORT_EXPIRED" });
      expect((await imports.findOne({}))?.["status"]).toBe("expired");
      expect(await rows.countDocuments()).toBe(0);
    }
  });
});
