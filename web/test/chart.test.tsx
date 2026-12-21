import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryChart } from "../src/dashboard/CategoryChart";
import { axisTick, chartData } from "../src/dashboard/chartData";
import { toFigures } from "../src/dashboard/figures";
import { he } from "../src/i18n/he";
import "../src/i18n";
import { CATEGORIES, DASHBOARD, month } from "./fixtures";

const spendingRows = (spendingByCategory: { categoryId: string; amountMinor: number }[]) =>
  toFigures(month({ spendingByCategory }), CATEGORIES.items).spending;

const MIXED = [
  { categoryId: "groceries", amountMinor: -10000 },
  { categoryId: "shopping", amountMinor: 300 },
  { categoryId: "health", amountMinor: 0 },
];

describe("AC-B4 chart data", () => {
  it("keeps the list order, drops zero rows, signs credits in shekels and labels them", () => {
    expect(chartData(spendingRows(MIXED))).toEqual([
      { label: `${he.categories.groceries} ${he.dashboardCredit}`, value: -100 },
      { label: he.categories.shopping, value: 3 },
    ]);
  });

  it("has nothing for income rows or an empty list", () => {
    const figures = toFigures(DASHBOARD.current, CATEGORIES.items);
    expect(chartData(figures.income).map((p) => p.label)).toEqual([he.categories.income]);
    expect(chartData(figures.spending).map((p) => p.value)).toEqual([200, 50, 0.5]);
    expect(chartData([])).toEqual([]);
  });
});

describe("AC-B4 chart render", () => {
  it("draws one chart with one bar per drawn row and an accessible name", () => {
    const { container } = render(<CategoryChart rows={spendingRows(MIXED)} />);
    expect(screen.getAllByRole("img", { name: he.dashboardChartDescription })).toHaveLength(1);
    expect(container.querySelectorAll(".recharts-wrapper")).toHaveLength(1);
    expect(container.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(2);
  });

  it.each([
    ["no rows", []],
    ["only a zero row", [{ categoryId: "health", amountMinor: 0 }]],
  ])("draws no chart for %s", (_name, rows) => {
    const { container } = render(<CategoryChart rows={spendingRows(rows)} />);
    expect(container.querySelector(".recharts-wrapper")).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("AC-B5 chart in RTL", () => {
  it("prefixes ticks with the LRM escape and never shows -0", () => {
    expect(axisTick(-5)).toBe("‎-5");
    expect(axisTick(0)).toBe("‎0");
    expect(axisTick(-0)).toBe("‎0");
    expect(axisTick(-12.5)).toBe("‎-12.5");
    expect(axisTick(1300)).toBe("‎1300");
  });

  it("puts the value axis on the right and lists the first category at the right", () => {
    const { container } = render(<CategoryChart rows={spendingRows(MIXED)} />);
    const tick = container.querySelector(".recharts-yAxis .recharts-cartesian-axis-tick-line")!;
    expect(Number(tick.getAttribute("x1"))).toBeGreaterThan(150);
    const bars = [...container.querySelectorAll(".recharts-bar-rectangle path")].map((path) =>
      Number(/M\s*([\d.]+)/.exec(path.getAttribute("d") ?? "")?.[1]),
    );
    expect(bars).toHaveLength(2);
    expect(bars[0]).toBeGreaterThan(bars[1]!);
  });
});
