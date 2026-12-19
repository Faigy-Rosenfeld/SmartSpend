// GET /transactions (AC-08.1 to 08.6, 08.18, 08.19, 08.15).
import { describe, expect, it } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { useTransactionsApp } from "./helpers.js";

const setup = useTransactionsApp();

describe("AC-08.1 ordering and scope", () => {
  it("returns only the caller's transactions, by date descending then id descending", async () => {
    const { first, second, seed, list } = await setup();
    const a = await seed(first, { transactionDate: "2026-01-10" });
    const b = await seed(first, { transactionDate: "2026-01-12" });
    const c = await seed(first, { transactionDate: "2026-01-10" });
    await seed(second, { transactionDate: "2026-01-11" });

    const response = await list(first);

    expect(response.status).toBe(200);
    expect(response.body.items.map((item) => item.id)).toEqual([b, c, a]);
    expect(response.body.nextCursor).toBeNull();
    expect(validatesAgainst("TransactionPage", response.body)).toBe(true);
  });

  it("requires authentication", async () => {
    const { client } = await setup();
    const response = await client.call("GET", "/api/v1/transactions");
    expect(response.status).toBe(401);
  });
});

describe("AC-08.2 pagination", () => {
  it("pages by 50 by default and follows the cursor without repeats or skips", async () => {
    const { first, seed, list } = await setup();
    const ids: string[] = [];
    for (let day = 0; day < 55; day += 1) {
      ids.push(
        await seed(first, {
          transactionDate: `2026-01-${String((day % 28) + 1).padStart(2, "0")}`,
        }),
      );
    }

    const page1 = await list(first);
    expect(page1.body.items).toHaveLength(50);
    expect(page1.body.nextCursor).toEqual(expect.any(String));
    const page2 = await list(first, `?cursor=${page1.body.nextCursor}`);
    expect(page2.body.items).toHaveLength(5);
    expect(page2.body.nextCursor).toBeNull();

    const seen = [...page1.body.items, ...page2.body.items].map((item) => item.id);
    expect(new Set(seen).size).toBe(55);
    expect(new Set(seen)).toEqual(new Set(ids));
  });

  it("walks pages of 2 over ties on the date and ends with nextCursor null", async () => {
    const { first, seed, list } = await setup();
    for (let index = 0; index < 5; index += 1) await seed(first, { transactionDate: "2026-02-01" });
    const all = (await list(first)).body.items.map((item) => item.id);
    const walked: string[] = [];
    let cursor: string | null = null;
    do {
      const page = await list(first, `?limit=2${cursor ? `&cursor=${cursor}` : ""}`);
      expect(page.body.items.length).toBeLessThanOrEqual(2);
      walked.push(...page.body.items.map((item) => item.id));
      cursor = page.body.nextCursor;
    } while (cursor);
    expect(walked).toEqual(all);
  });

  it("an exact multiple of the limit has no extra page", async () => {
    const { first, seed, list } = await setup();
    await seed(first);
    await seed(first);
    expect((await list(first, "?limit=2")).body.nextCursor).toBeNull();
  });

  it.each([
    "limit=0",
    "limit=51",
    "limit=abc",
    "cursor=not-a-cursor",
    "cursor=W10",
    "cursor=WyJ4IiwieSJd",
  ])("rejects ?%s with 400 VALIDATION_FAILED", async (query) => {
    const { first, list } = await setup();
    const response = await list(first, `?${query}`);
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
  });

  it("names the cursor field for an undecodable cursor", async () => {
    const { first, list } = await setup();
    const response = await list(first, "?cursor=garbage");
    expect(response.body).toMatchObject({ details: [{ field: "cursor", code: "INVALID_FORMAT" }] });
  });
});

describe("AC-08.3 month filter", () => {
  it("returns only that calendar month, including the first and last day", async () => {
    const { first, seed, list } = await setup();
    await seed(first, { transactionDate: "2025-12-31" });
    const firstDay = await seed(first, { transactionDate: "2026-01-01" });
    const lastDay = await seed(first, { transactionDate: "2026-01-31" });
    await seed(first, { transactionDate: "2026-02-01" });

    const response = await list(first, "?month=2026-01");

    expect(response.body.items.map((item) => item.id)).toEqual([lastDay, firstDay]);
  });

  it.each(["2026-13", "2026-1", "2026-00", "january", "2026-01-15"])(
    "rejects month=%s with 400 VALIDATION_FAILED",
    async (month) => {
      const { first, list } = await setup();
      const response = await list(first, `?month=${month}`);
      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({ code: "VALIDATION_FAILED" });
    },
  );
});

describe("AC-08.4 category filter", () => {
  it("filters by a system key and by a custom id, archived included", async () => {
    const { first, seed, list, insertCustom } = await setup();
    const groceries = await seed(first, { categoryId: "groceries" });
    const custom = await insertCustom(first, "Sample Custom");
    const archived = await insertCustom(first, "Sample Old", { archived: true });
    const inCustom = await seed(first, { categoryId: custom });
    const inArchived = await seed(first, { categoryId: archived });

    expect((await list(first, "?categoryId=groceries")).body.items.map((i) => i.id)).toEqual([
      groceries,
    ]);
    expect((await list(first, `?categoryId=${custom}`)).body.items.map((i) => i.id)).toEqual([
      inCustom,
    ]);
    expect((await list(first, `?categoryId=${archived}`)).body.items.map((i) => i.id)).toEqual([
      inArchived,
    ]);
  });

  it("returns 404 CATEGORY_NOT_FOUND for another user's, unknown and malformed categories", async () => {
    const { first, second, list, insertCustom } = await setup();
    const others = await insertCustom(second, "Sample Other");
    for (const value of [others, "c_000000000000000000000000", "c_xyz", "nonsense"]) {
      const response = await list(first, `?categoryId=${value}`);
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "CATEGORY_NOT_FOUND" });
    }
  });
});

describe("AC-08.5 uncategorized filter", () => {
  it("returns only uncategorized transactions", async () => {
    const { first, seed, list } = await setup();
    const none = await seed(first);
    await seed(first, { categoryId: "groceries", categorySource: "system", needsReview: false });

    expect((await list(first, "?categoryId=uncategorized")).body.items.map((i) => i.id)).toEqual([
      none,
    ]);
  });
});

describe("AC-08.18 filters combine with AND", () => {
  it("month + category, month + uncategorized, and no filter includes transfers", async () => {
    const { first, seed, list } = await setup();
    const janGroceries = await seed(first, {
      transactionDate: "2026-01-05",
      categoryId: "groceries",
    });
    await seed(first, { transactionDate: "2026-02-05", categoryId: "groceries" });
    const janNone = await seed(first, { transactionDate: "2026-01-06" });
    await seed(first, { transactionDate: "2026-02-06" });
    const transfer = await seed(first, { transactionDate: "2026-03-01", categoryId: "transfers" });

    expect(
      (await list(first, "?month=2026-01&categoryId=groceries")).body.items.map((i) => i.id),
    ).toEqual([janGroceries]);
    expect(
      (await list(first, "?month=2026-01&categoryId=uncategorized")).body.items.map((i) => i.id),
    ).toEqual([janNone]);
    const everything = (await list(first)).body.items.map((i) => i.id);
    expect(everything).toHaveLength(5);
    expect(everything).toContain(transfer);
  });

  it("keeps the filters across pages", async () => {
    const { first, seed, list } = await setup();
    for (let i = 0; i < 3; i += 1)
      await seed(first, { transactionDate: "2026-01-05", categoryId: "groceries" });
    await seed(first, { transactionDate: "2026-01-05" });
    const page1 = await list(first, "?month=2026-01&categoryId=groceries&limit=2");
    const page2 = await list(
      first,
      `?month=2026-01&categoryId=groceries&limit=2&cursor=${page1.body.nextCursor}`,
    );
    expect(page1.body.items).toHaveLength(2);
    expect(page2.body.items).toHaveLength(1);
    expect(page2.body.nextCursor).toBeNull();
  });
});

describe("AC-08.19 item fields", () => {
  it("returns the contract fields, the original amount when present, and no voucher reference", async () => {
    const { first, seed, list } = await setup();
    await seed(first, {
      extra: { reference: "310250111", originalAmountMinor: -2500, originalCurrency: "USD" },
    });
    await seed(first);

    const items = (await list(first)).body.items;

    for (const item of items) expect(validatesAgainst("Transaction", item)).toBe(true);
    const withOriginal = items.find((item) => item.originalCurrency !== undefined);
    expect(withOriginal).toMatchObject({ originalAmountMinor: -2500, originalCurrency: "USD" });
    const plain = items.find((item) => item.originalCurrency === undefined);
    expect(plain).not.toHaveProperty("originalAmountMinor");
    for (const item of items) {
      expect(Object.keys(item).sort()).toEqual(
        expect.arrayContaining([
          "id",
          "transactionDate",
          "description",
          "amountMinor",
          "currency",
          "categoryId",
          "categorySource",
          "needsReview",
          "sourceId",
          "importId",
          "createdAt",
          "updatedAt",
        ]),
      );
      for (const hidden of [
        "reference",
        "purchaseDate",
        "installmentNumber",
        "installmentCount",
        "fingerprint",
        "userId",
        "_id",
      ]) {
        expect(item).not.toHaveProperty(hidden);
      }
    }
  });
});

describe("AC-08.6 archived categories", () => {
  it("keeps the categoryId of a transaction whose category was archived; the flag comes from GET /categories", async () => {
    const { first, seed, list, insertCustom, patchCategory, categories } = await setup();
    const custom = await insertCustom(first, "Sample Custom");
    const id = await seed(first, {
      categoryId: custom,
      categorySource: "user",
      needsReview: false,
    });
    const before = (await list(first)).body.items[0];

    expect((await patchCategory(first, custom, { archived: true })).status).toBe(200);

    const after = (await list(first)).body.items[0];
    expect(after).toEqual(before);
    expect(after?.id).toBe(id);
    expect(after?.categoryId).toBe(custom);
    expect((await categories.findOne({}))?.["archived"]).toBe(true);
  });
});
