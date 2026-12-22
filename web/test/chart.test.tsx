import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryChart } from "../src/dashboard/CategoryChart";
import { axisTick, chartData } from "../src/dashboard/chartData";
import { toFigures } from "../src/dashboard/figures";
import { wrapLabel } from "../src/dashboard/wrapLabel";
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

describe("ADR-0028 highest column colour", () => {
  const fills = (rows: { categoryId: string; amountMinor: number }[]) => {
    const { container } = render(<CategoryChart rows={spendingRows(rows)} />);
    return [...container.querySelectorAll(".recharts-bar-rectangle path")].map((p) =>
      p.getAttribute("fill"),
    );
  };

  it("marks the highest column of the mixed fixture chart-bar-1 and the others chart-bar-2", () => {
    expect(fills(MIXED)).toEqual(["var(--chart-bar-2)", "var(--chart-bar-1)"]);
  });

  it("marks only the first of two equal maxima chart-bar-1", () => {
    expect(
      fills([
        { categoryId: "groceries", amountMinor: 500 },
        { categoryId: "shopping", amountMinor: 500 },
        { categoryId: "health", amountMinor: 100 },
      ]),
    ).toEqual(["var(--chart-bar-1)", "var(--chart-bar-2)", "var(--chart-bar-2)"]);
  });

  it("marks the only column chart-bar-1", () => {
    expect(fills([{ categoryId: "groceries", amountMinor: 500 }])).toEqual(["var(--chart-bar-1)"]);
  });
});

describe("ADR-0028 chart track", () => {
  it("draws a chart-track behind every column with the same rounded top as the columns", () => {
    const { container } = render(<CategoryChart rows={spendingRows(MIXED)} />);
    const tracks = [...container.querySelectorAll(".recharts-bar-background-rectangle")];
    expect(tracks).toHaveLength(2);
    for (const track of tracks) {
      expect(track.getAttribute("fill")).toBe("var(--chart-track)");
      expect(track.getAttribute("d")).toMatch(/A/);
    }
  });

  it("softens the track with opacity, keeping the token color", () => {
    const { container } = render(<CategoryChart rows={spendingRows(MIXED)} />);
    for (const track of container.querySelectorAll(".recharts-bar-background-rectangle"))
      expect(track.getAttribute("fill-opacity")).toBe("0.35");
  });
});

describe("chart X axis labels", () => {
  it("wraps short, long and very long names without changing the words", () => {
    expect(wrapLabel("הכנסות")).toEqual(["הכנסות"]);
    expect(wrapLabel("קטגוריה לא מוכרת")).toEqual(["קטגוריה לא", "מוכרת"]);
    expect(wrapLabel("a b c d e f g h i j k l m n")).toEqual(["a b c d e f", "g h i j k l", "m n"]);
    expect(wrapLabel("x".repeat(25))).toEqual(["x".repeat(11), "x".repeat(11), "xxx"]);
    expect(wrapLabel("")).toEqual([""]);
  });

  it("draws the label as tspans centered under the column, with the same text", () => {
    const { container } = render(<CategoryChart rows={spendingRows(MIXED)} />);
    const ticks = [...container.querySelectorAll(".recharts-xAxis-tick-labels text")];
    expect(ticks).toHaveLength(2);
    for (const tick of ticks) expect(tick.getAttribute("text-anchor")).toBe("middle");
    const texts = ticks.map((tick) => tick.textContent);
    expect(texts).toContain(he.categories.shopping);
    expect(ticks.some((tick) => tick.querySelectorAll("tspan").length >= 2)).toBe(true);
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
