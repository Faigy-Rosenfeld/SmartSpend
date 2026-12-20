// GET /dashboard (AC-04.1 to 04.9, 04.12, 04.14 to 04.23, 04.26, 04.27). Amounts are agorot.
import { describe, expect, it } from "vitest";
import { validatesAgainst } from "../helpers/contract.js";
import { amountsOf, useDashboardApp } from "./helpers.js";

const setup = useDashboardApp();

describe("AC-04.1 request and response shape", () => {
  it("returns both months, the change and firstMonth, valid against the contract", async () => {
    const { first, seed, dashboard } = await setup();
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
  });

  it("defaults to the current Jerusalem month", async () => {
    const { first, dashboard } = await setup();

    const response = await dashboard(first);

    expect(response.status).toBe(200);
    expect(response.body.current.month).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
  });

  it.each(["2026-3", "2026-13", "2026-00", "march", "2026-03-01"])(
    "rejects the malformed month %s with 400 VALIDATION_FAILED",
    async (month) => {
      const { first, client } = await setup();
      const response = await client.call<{ code: string }>(
        "GET",
        `/api/v1/dashboard?month=${month}`,
        { token: first.token },
      );
      expect(response.status).toBe(400);
      expect(response.body.code).toBe("VALIDATION_FAILED");
    },
  );

  it("requires authentication", async () => {
    const { client } = await setup();
    expect((await client.call("GET", "/api/v1/dashboard")).status).toBe(401);
  });
});

describe("AC-04.2 and AC-04.3 calendar months by transactionDate", () => {
  it("counts a first or last day of a month in that month only", async () => {
    const { first, seed, dashboard } = await setup();
    for (const [transactionDate, amountMinor] of [
      ["2026-02-28", -100],
      ["2026-03-01", -200],
      ["2026-03-31", -400],
      ["2026-04-01", -800],
    ] as const) {
      await seed(first, { transactionDate, amountMinor, categoryId: "groceries" });
    }

    const body = (await dashboard(first, "?month=2026-03")).body;

    expect(body.current.totalExpensesMinor).toBe(600);
    expect(body.previous.totalExpensesMinor).toBe(100);
  });

  it("steps the previous month across the year boundary", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, {
      transactionDate: "2025-12-31",
      amountMinor: -700,
      categoryId: "groceries",
    });

    const body = (await dashboard(first, "?month=2026-01")).body;

    expect(body.previous.month).toBe("2025-12");
    expect(body.previous.totalExpensesMinor).toBe(700);
  });
});

describe("AC-04.4 uncategorized sides", () => {
  it("lists a side only when it has a transaction, and puts a zero row on the spending side", async () => {
    const { first, seed, dashboard } = await setup();
    const date = "2026-03-05";
    await seed(first, { transactionDate: date, amountMinor: 0 });

    const zeroOnly = (await dashboard(first, "?month=2026-03")).body.current;
    expect(zeroOnly.spendingByCategory).toEqual([{ categoryId: "uncategorized", amountMinor: 0 }]);
    expect(zeroOnly.incomeByCategory).toEqual([]);

    await seed(first, { transactionDate: date, amountMinor: 4000 });
    const both = (await dashboard(first, "?month=2026-03")).body.current;
    expect(amountsOf(both.incomeByCategory)).toEqual({ uncategorized: 4000 });
    expect(amountsOf(both.spendingByCategory)).toEqual({ uncategorized: 0 });
  });
});

describe("AC-04.5 transfers", () => {
  it("changes no income, expense or net figure and returns the signed transfers total", async () => {
    const { first, seed, dashboard } = await setup();
    const date = "2026-03-05";
    await seed(first, { transactionDate: date, amountMinor: -50000, categoryId: "transfers" });
    await seed(first, { transactionDate: date, amountMinor: 20000, categoryId: "transfers" });

    const month = (await dashboard(first, "?month=2026-03")).body.current;

    expect(month.transfersTotalMinor).toBe(-30000);
    expect(month.totalIncomeMinor).toBe(0);
    expect(month.totalExpensesMinor).toBe(0);
    expect(month.netCashFlowMinor).toBe(0);
    expect(month.spendingByCategory).toEqual([]);
    expect(month.incomeByCategory).toEqual([]);
  });
});

describe("AC-04.6 custom categories", () => {
  it("lists the user's own archived custom category and never another user's", async () => {
    const { first, second, seed, insertCustom, dashboard } = await setup();
    const pets = await insertCustom(first, "Pets", { archived: true });
    await seed(first, { transactionDate: "2026-03-05", amountMinor: -5000, categoryId: pets });

    const own = (await dashboard(first, "?month=2026-03")).body.current;
    const other = (await dashboard(second, "?month=2026-03")).body.current;

    expect(amountsOf(own.spendingByCategory)).toEqual({ [pets]: 5000 });
    expect(other.spendingByCategory).toEqual([]);
    expect(other.totalExpensesMinor).toBe(0);
  });
});

describe("AC-04.7 percentage change", () => {
  const changeFor = async (previousAmount: number, currentAmount: number) => {
    const { first, seed, dashboard } = await setup();
    await seed(first, {
      transactionDate: "2026-02-10",
      amountMinor: previousAmount,
      categoryId: "income",
    });
    await seed(first, {
      transactionDate: "2026-03-10",
      amountMinor: currentAmount,
      categoryId: "income",
    });
    return (await dashboard(first, "?month=2026-03")).body.change;
  };

  it("is (current - previous) / previous: 20000 to 30000 is +50%", async () => {
    expect((await changeFor(20000, 30000)).totalIncome).toBeCloseTo(0.5, 10);
  });

  it("is null when the previous value is 0", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, { transactionDate: "2026-03-10", amountMinor: 30000, categoryId: "income" });
    const body = (await dashboard(first, "?month=2026-03")).body;
    expect(body.change).toEqual({ totalIncome: null, totalExpenses: null, netCashFlow: null });
  });

  it("is null when the previous value is below 0 (-5000)", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, {
      transactionDate: "2026-02-10",
      amountMinor: -5000,
      categoryId: "groceries",
    });
    await seed(first, { transactionDate: "2026-03-10", amountMinor: 30000, categoryId: "income" });
    const body = (await dashboard(first, "?month=2026-03")).body;
    expect(body.previous.netCashFlowMinor).toBe(-5000);
    expect(body.change.netCashFlow).toBeNull();
    expect(body.change.totalExpenses).toBe((0 - 5000) / 5000);
  });
});

describe("AC-04.8 empty months", () => {
  it("returns zero totals for a month with no transactions, also far outside the picker range", async () => {
    const { first, dashboard } = await setup();

    for (const month of ["2026-03", "1999-01", "2099-12"]) {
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

describe("AC-04.12 category correction", () => {
  it("shows the changed category totals on the next request", async () => {
    const { first, seed, correct, dashboard } = await setup();
    const id = await seed(first, { transactionDate: "2026-03-05", amountMinor: -9000 });
    expect(
      amountsOf((await dashboard(first, "?month=2026-03")).body.current.spendingByCategory),
    ).toEqual({
      uncategorized: 9000,
    });

    await correct(first, id, { categoryId: "groceries" });

    const month = (await dashboard(first, "?month=2026-03")).body.current;
    expect(amountsOf(month.spendingByCategory)).toEqual({ groceries: 9000 });
  });
});

describe("AC-04.14 to AC-04.16, AC-04.19 to AC-04.21 refund netting", () => {
  it("nets a refund into the category: -300.00 and +100.00 is 20000, and the refund is not income", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, {
      transactionDate: "2026-03-05",
      amountMinor: -30000,
      categoryId: "shopping",
    });
    await seed(first, {
      transactionDate: "2026-03-06",
      amountMinor: 10000,
      categoryId: "shopping",
    });

    const month = (await dashboard(first, "?month=2026-03")).body.current;

    expect(amountsOf(month.spendingByCategory)).toEqual({ shopping: 20000 });
    expect(month.totalExpensesMinor).toBe(20000);
    expect(month.totalIncomeMinor).toBe(0);
    expect(month.incomeByCategory).toEqual([]);
    expect(month.netCashFlowMinor).toBe(-20000);
  });

  it("returns negative spending and negative total expenses as plain negative numbers", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, {
      transactionDate: "2026-03-06",
      amountMinor: 10000,
      categoryId: "shopping",
    });

    const month = (await dashboard(first, "?month=2026-03")).body.current;

    expect(amountsOf(month.spendingByCategory)).toEqual({ shopping: -10000 });
    expect(month.totalExpensesMinor).toBe(-10000);
    expect(month.netCashFlowMinor).toBe(10000);
    expect(month.totalIncomeMinor).toBe(0);
  });

  it("reduces income by a negative amount in an income-type category", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, { transactionDate: "2026-03-05", amountMinor: 50000, categoryId: "income" });
    await seed(first, { transactionDate: "2026-03-06", amountMinor: -12000, categoryId: "income" });

    const month = (await dashboard(first, "?month=2026-03")).body.current;

    expect(amountsOf(month.incomeByCategory)).toEqual({ income: 38000 });
    expect(month.totalIncomeMinor).toBe(38000);
    expect(month.totalExpensesMinor).toBe(0);
    expect(month.spendingByCategory).toEqual([]);
  });
});

describe("AC-04.18 uncategorized split by sign", () => {
  it("adds +40.00 to income and -70.00 to expenses", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, { transactionDate: "2026-03-05", amountMinor: 4000 });
    await seed(first, { transactionDate: "2026-03-06", amountMinor: -7000 });

    const month = (await dashboard(first, "?month=2026-03")).body.current;

    expect(month.totalIncomeMinor).toBe(4000);
    expect(month.totalExpensesMinor).toBe(7000);
    expect(month.netCashFlowMinor).toBe(-3000);
  });
});

describe("AC-04.22 refund in its own month", () => {
  it("counts the refund in its month and uses the purchase month as the previous figure", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, {
      transactionDate: "2026-02-20",
      amountMinor: -30000,
      categoryId: "shopping",
    });
    await seed(first, {
      transactionDate: "2026-03-02",
      amountMinor: 10000,
      categoryId: "shopping",
    });

    const february = (await dashboard(first, "?month=2026-02")).body.current;
    const march = (await dashboard(first, "?month=2026-03")).body;

    expect(amountsOf(february.spendingByCategory)).toEqual({ shopping: 30000 });
    expect(amountsOf(march.current.spendingByCategory)).toEqual({ shopping: -10000 });
    expect(amountsOf(march.previous.spendingByCategory)).toEqual({ shopping: 30000 });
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

describe("AC-04.27 installments count in their billing month", () => {
  it("shows an installment of the purchase month M-1 in the month M it is charged", async () => {
    const { first, seed, dashboard } = await setup();
    await seed(first, {
      transactionDate: "2026-03-02",
      amountMinor: -10000,
      categoryId: "shopping",
      extra: { purchaseDate: "2026-02-25", installmentNumber: 1, installmentCount: 3 },
    });
    await seed(first, {
      transactionDate: "2026-02-27",
      amountMinor: -2500,
      categoryId: "groceries",
    });

    const body = (await dashboard(first, "?month=2026-03")).body;

    expect(amountsOf(body.current.spendingByCategory)).toEqual({ shopping: 10000 });
    expect(amountsOf(body.previous.spendingByCategory)).toEqual({ groceries: 2500 });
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
