// GET /dashboard (AC-04.1 to 04.9, 04.12, 04.14 to 04.23, 04.26, 04.27). Amounts are agorot.
import { describe, expect, it } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { amountsOf, useDashboardApp } from "./helpers.js";

const setup = useDashboardApp();

describe("AC-04.1 request and response shape", () => {
  it("defaults to the current Jerusalem month", async () => {
    const { first, dashboard } = await setup();

    const response = await dashboard(first);

    expect(response.status).toBe(200);
    expect(response.body.current.month).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
  });

  it("rejects malformed months with 400 VALIDATION_FAILED", async () => {
    const { first, client } = await setup();
    for (const month of ["2026-3", "2026-13", "2026-00", "march", "2026-03-01"]) {
      const response = await client.call<{ code: string }>(
        "GET",
        `/api/v1/dashboard?month=${month}`,
        { token: first.token },
      );
      expect(response.status, month).toBe(400);
      expect(response.body.code, month).toBe("VALIDATION_FAILED");
    }
  });

  it("rejects month=0000-01 (year 0000) with 400 VALIDATION_FAILED", async () => {
    const { first, client } = await setup();
    const response = await client.call<{ code: string }>("GET", "/api/v1/dashboard?month=0000-01", {
      token: first.token,
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("VALIDATION_FAILED");
  });

  it("requires authentication", async () => {
    const { client } = await setup();
    expect((await client.call("GET", "/api/v1/dashboard")).status).toBe(401);
  });
});

describe("AC-04.9 and AC-04.17 required dataset with hand-computed totals", () => {
  it("equals the expected totals of income, expenses, refunds, a transfer, uncategorized rows and a custom category", async () => {
    const { first, seed, insertCustom, dashboard } = await setup();
    const pets = await insertCustom(first, "Pets", { archived: true });
    const freelance = await insertCustom(first, "Freelance", { type: "income" });
    const march = "2026-03-12";
    const rows: [string, string, number][] = [
      ["income", march, 100000],
      ["groceries", march, -30000],
      ["groceries", march, 10000],
      ["restaurants", march, 10000],
      ["transfers", march, -50000],
      ["transfers", march, 20000],
      ["uncategorized", march, 4000],
      ["uncategorized", march, -7000],
      [pets, march, -5000],
      [freelance, march, 20000],
      [freelance, march, -2000],
      ["restaurants", "2026-02-20", -30000],
      ["income", "2026-02-20", 50000],
    ];
    for (const [categoryId, transactionDate, amountMinor] of rows) {
      await seed(first, { categoryId, transactionDate, amountMinor });
    }

    const body = (await dashboard(first, "?month=2026-03")).body;

    expect(body.current.totalIncomeMinor).toBe(122000);
    expect(body.current.totalExpensesMinor).toBe(22000);
    expect(body.current.netCashFlowMinor).toBe(100000);
    expect(body.current.transfersTotalMinor).toBe(-30000);
    expect(amountsOf(body.current.incomeByCategory)).toEqual({
      income: 100000,
      [freelance]: 18000,
      uncategorized: 4000,
    });
    expect(amountsOf(body.current.spendingByCategory)).toEqual({
      groceries: 20000,
      restaurants: -10000,
      [pets]: 5000,
      uncategorized: 7000,
    });
    expect(body.previous.totalIncomeMinor).toBe(50000);
    expect(body.previous.totalExpensesMinor).toBe(30000);
    expect(body.previous.netCashFlowMinor).toBe(20000);
    expect(body.change.totalIncome).toBeCloseTo(1.44, 10);
    expect(body.change.totalExpenses).toBeCloseTo(-8000 / 30000, 10);
    expect(body.change.netCashFlow).toBeCloseTo(4, 10);
  });
});

describe("AC-04.23 firstMonth", () => {
  it("is the earliest transaction's month, independent of the month parameter", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, { transactionDate: "2025-12-31", amountMinor: 0 });
    await seed(first, { transactionDate: "2026-03-10", amountMinor: -100 });

    expect((await dashboard(first, "?month=2026-03")).body.firstMonth).toBe("2025-12");
    expect((await dashboard(first, "?month=2030-01")).body.firstMonth).toBe("2025-12");
  });

  it("counts an installment row by its billing date, and is null without transactions", async () => {
    const { first, second, seed, dashboard } = await setup();
    await seed(second, { transactionDate: "2026-01-10", amountMinor: -100 });
    await seed(first, {
      transactionDate: "2026-04-02",
      amountMinor: -100,
      extra: { purchaseDate: "2026-01-02", installmentNumber: 2, installmentCount: 3 },
    });

    expect((await dashboard(first)).body.firstMonth).toBe("2026-04");
    const empty = await setup();
    expect((await empty.dashboard(empty.first)).body.firstMonth).toBeNull();
  });
});

describe("AC-04.26 zero-amount rows", () => {
  it("adds 0 to every total and lists the category with 0", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, { transactionDate: "2026-03-05", amountMinor: 0, categoryId: "fees" });

    const body = (await dashboard(first, "?month=2026-03")).body;

    expect(body.current).toMatchObject({
      totalIncomeMinor: 0,
      totalExpensesMinor: 0,
      netCashFlowMinor: 0,
      transfersTotalMinor: 0,
      spendingByCategory: [{ categoryId: "fees", amountMinor: 0 }],
      incomeByCategory: [],
    });
    expect(body.firstMonth).toBe("2026-03");
  });
});

describe("userId scoping", () => {
  it("never mixes in another user's transactions", async () => {
    const { first, second, seed, dashboard } = await setup();
    await seed(second, {
      transactionDate: "2026-03-05",
      amountMinor: -9999,
      categoryId: "groceries",
    });

    const body = (await dashboard(first, "?month=2026-03")).body;

    expect(body.current.totalExpensesMinor).toBe(0);
    expect(body.firstMonth).toBeNull();
  });
});

describe("AC-04.1 to AC-04.8, AC-04.12, AC-04.14 to AC-04.16, AC-04.18 to AC-04.22, AC-04.27 scenarios", () => {
  it("returns the hand-computed figures of every scenario (one app, one year per scenario)", async () => {
    const h = await setup();
    // returns both months, the change
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2026-03-10",
        amountMinor: -1000,
        categoryId: "groceries",
      });

      const response = await dashboard(first, "?month=2026-03");

      expect(response.status).toBe(200);
      expect(validatesAgainst("Dashboard", response.body)).toBe(true);
      expect(response.body.current.month).toBe("2026-03");
      expect(response.body.current.currency).toBe("ILS");
      expect(response.body.previous.month).toBe("2026-02");
    }
    // counts a first or last day
    {
      const { first, seed, dashboard } = h;
      for (const [transactionDate, amountMinor] of [
        ["2036-02-28", -100],
        ["2036-03-01", -200],
        ["2036-03-31", -400],
        ["2036-04-01", -800],
      ] as const) {
        await seed(first, { transactionDate, amountMinor, categoryId: "groceries" });
      }

      const body = (await dashboard(first, "?month=2036-03")).body;

      expect(body.current.totalExpensesMinor).toBe(600);
      expect(body.previous.totalExpensesMinor).toBe(100);
    }
    // steps the previous month
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2045-12-31",
        amountMinor: -700,
        categoryId: "groceries",
      });

      const body = (await dashboard(first, "?month=2046-01")).body;

      expect(body.previous.month).toBe("2045-12");
      expect(body.previous.totalExpensesMinor).toBe(700);
    }
    // lists a side only
    {
      const { first, seed, dashboard } = h;
      const date = "2056-03-05";
      await seed(first, { transactionDate: date, amountMinor: 0 });

      const zeroOnly = (await dashboard(first, "?month=2056-03")).body.current;
      expect(zeroOnly.spendingByCategory).toEqual([
        { categoryId: "uncategorized", amountMinor: 0 },
      ]);
      expect(zeroOnly.incomeByCategory).toEqual([]);

      await seed(first, { transactionDate: date, amountMinor: 4000 });
      const both = (await dashboard(first, "?month=2056-03")).body.current;
      expect(amountsOf(both.incomeByCategory)).toEqual({ uncategorized: 4000 });
      expect(amountsOf(both.spendingByCategory)).toEqual({ uncategorized: 0 });
    }
    // changes no income, expense
    {
      const { first, seed, dashboard } = h;
      const date = "2066-03-05";
      await seed(first, { transactionDate: date, amountMinor: -50000, categoryId: "transfers" });
      await seed(first, { transactionDate: date, amountMinor: 20000, categoryId: "transfers" });

      const month = (await dashboard(first, "?month=2066-03")).body.current;

      expect(month.transfersTotalMinor).toBe(-30000);
      expect(month.totalIncomeMinor).toBe(0);
      expect(month.totalExpensesMinor).toBe(0);
      expect(month.netCashFlowMinor).toBe(0);
      expect(month.spendingByCategory).toEqual([]);
      expect(month.incomeByCategory).toEqual([]);
    }
    // lists the user's own archived
    {
      const { first, second, seed, insertCustom, dashboard } = h;
      const pets = await insertCustom(first, "Pets", { archived: true });
      await seed(first, { transactionDate: "2076-03-05", amountMinor: -5000, categoryId: pets });

      const own = (await dashboard(first, "?month=2076-03")).body.current;
      const other = (await dashboard(second, "?month=2076-03")).body.current;

      expect(amountsOf(own.spendingByCategory)).toEqual({ [pets]: 5000 });
      expect(other.spendingByCategory).toEqual([]);
      expect(other.totalExpensesMinor).toBe(0);
    }
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2081-02-10",
        amountMinor: 20000,
        categoryId: "income",
      });
      await seed(first, {
        transactionDate: "2081-03-10",
        amountMinor: 30000,
        categoryId: "income",
      });
      const plus = (await dashboard(first, "?month=2081-03")).body.change;
      expect(plus.totalIncome).toBeCloseTo(0.5, 10);
      await seed(first, {
        transactionDate: "2081-05-10",
        amountMinor: 30000,
        categoryId: "income",
      });
      const zero = (await dashboard(first, "?month=2081-05")).body.change;
      expect(zero).toEqual({ totalIncome: null, totalExpenses: null, netCashFlow: null });
      await seed(first, {
        transactionDate: "2081-07-10",
        amountMinor: -5000,
        categoryId: "groceries",
      });
      await seed(first, {
        transactionDate: "2081-08-10",
        amountMinor: 30000,
        categoryId: "income",
      });
      const negative = (await dashboard(first, "?month=2081-08")).body;
      expect(negative.previous.netCashFlowMinor).toBe(-5000);
      expect(negative.change.netCashFlow).toBeNull();
      expect(negative.change.totalExpenses).toBe(-1);
    }
    // returns zero totals for a month
    {
      const { first, dashboard } = h;

      for (const month of ["2086-03", "1999-01", "2099-12"]) {
        const response = await dashboard(first, `?month=${month}`);
        expect(response.status).toBe(200);
        expect(response.body.current).toMatchObject({
          totalIncomeMinor: 0,
          totalExpensesMinor: 0,
          netCashFlowMinor: 0,
          transfersTotalMinor: 0,
          spendingByCategory: [],
          incomeByCategory: [],
        });
        expect(response.body.change).toEqual({
          totalIncome: null,
          totalExpenses: null,
          netCashFlow: null,
        });
      }
    }
    // shows the changed category totals
    {
      const { first, seed, correct, dashboard } = h;
      const id = await seed(first, { transactionDate: "2096-03-05", amountMinor: -9000 });
      expect(
        amountsOf((await dashboard(first, "?month=2096-03")).body.current.spendingByCategory),
      ).toEqual({
        uncategorized: 9000,
      });

      await correct(first, id, { categoryId: "groceries" });

      const month = (await dashboard(first, "?month=2096-03")).body.current;
      expect(amountsOf(month.spendingByCategory)).toEqual({ groceries: 9000 });
    }
    // nets a refund into the category
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2106-03-05",
        amountMinor: -30000,
        categoryId: "shopping",
      });
      await seed(first, {
        transactionDate: "2106-03-06",
        amountMinor: 10000,
        categoryId: "shopping",
      });

      const month = (await dashboard(first, "?month=2106-03")).body.current;

      expect(amountsOf(month.spendingByCategory)).toEqual({ shopping: 20000 });
      expect(month.totalExpensesMinor).toBe(20000);
      expect(month.totalIncomeMinor).toBe(0);
      expect(month.incomeByCategory).toEqual([]);
      expect(month.netCashFlowMinor).toBe(-20000);
    }
    // returns negative spending and negative
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2116-03-06",
        amountMinor: 10000,
        categoryId: "shopping",
      });

      const month = (await dashboard(first, "?month=2116-03")).body.current;

      expect(amountsOf(month.spendingByCategory)).toEqual({ shopping: -10000 });
      expect(month.totalExpensesMinor).toBe(-10000);
      expect(month.netCashFlowMinor).toBe(10000);
      expect(month.totalIncomeMinor).toBe(0);
    }
    // reduces income by a negative
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2126-03-05",
        amountMinor: 50000,
        categoryId: "income",
      });
      await seed(first, {
        transactionDate: "2126-03-06",
        amountMinor: -12000,
        categoryId: "income",
      });

      const month = (await dashboard(first, "?month=2126-03")).body.current;

      expect(amountsOf(month.incomeByCategory)).toEqual({ income: 38000 });
      expect(month.totalIncomeMinor).toBe(38000);
      expect(month.totalExpensesMinor).toBe(0);
      expect(month.spendingByCategory).toEqual([]);
    }
    // adds +40.00
    {
      const { first, seed, dashboard } = h;
      await seed(first, { transactionDate: "2136-03-05", amountMinor: 4000 });
      await seed(first, { transactionDate: "2136-03-06", amountMinor: -7000 });

      const month = (await dashboard(first, "?month=2136-03")).body.current;

      expect(month.totalIncomeMinor).toBe(4000);
      expect(month.totalExpensesMinor).toBe(7000);
      expect(month.netCashFlowMinor).toBe(-3000);
    }
    // counts the refund in its month
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2146-02-20",
        amountMinor: -30000,
        categoryId: "shopping",
      });
      await seed(first, {
        transactionDate: "2146-03-02",
        amountMinor: 10000,
        categoryId: "shopping",
      });

      const february = (await dashboard(first, "?month=2146-02")).body.current;
      const march = (await dashboard(first, "?month=2146-03")).body;

      expect(amountsOf(february.spendingByCategory)).toEqual({ shopping: 30000 });
      expect(amountsOf(march.current.spendingByCategory)).toEqual({ shopping: -10000 });
      expect(amountsOf(march.previous.spendingByCategory)).toEqual({ shopping: 30000 });
    }
    // shows an installment of the purchase
    {
      const { first, seed, dashboard } = h;
      await seed(first, {
        transactionDate: "2156-03-02",
        amountMinor: -10000,
        categoryId: "shopping",
        extra: { purchaseDate: "2156-02-25", installmentNumber: 1, installmentCount: 3 },
      });
      await seed(first, {
        transactionDate: "2156-02-27",
        amountMinor: -2500,
        categoryId: "groceries",
      });

      const body = (await dashboard(first, "?month=2156-03")).body;

      expect(amountsOf(body.current.spendingByCategory)).toEqual({ shopping: 10000 });
      expect(amountsOf(body.previous.spendingByCategory)).toEqual({ groceries: 2500 });
    }
  });
});
