import { describe, expect, it } from "vitest";
import { convertAmount, flipSign } from "../../../src/import/templates/isracard/amount.js";

const n = (v: number) => convertAmount({ t: "n", v });
const s = (v: string) => convertAmount({ t: "s", v });

describe("amount conversion (AC-S1-10.14, ADR-0018 §6)", () => {
  it.each([
    [12.3, 1230],
    [0.1, 10],
    [50, 5000],
    [0.125, 13],
    [-0.125, -13],
    [12.345, 1235],
    [12.300000000000001, 1230],
    [1.005, 101],
    [0, 0],
    [0.004, 0],
  ])("%s -> %i agorot", (value, expected) => {
    expect(n(value)).toBe(expected);
  });

  it("never returns -0", () => {
    expect(Object.is(n(-0), -0)).toBe(false);
    expect(Object.is(n(-0.001), -0)).toBe(false);
    expect(Object.is(flipSign(0), -0)).toBe(false);
    expect(flipSign(5000)).toBe(-5000);
    expect(flipSign(-4550)).toBe(4550);
  });

  it("accepts plain decimal text, with optional minus and thousands commas", () => {
    expect(s("1,234.50")).toBe(123450);
    expect(s("12.3")).toBe(1230);
    expect(s("-0.125")).toBe(-13);
    expect(s("50")).toBe(5000);
    expect(s(" 7.5 ")).toBe(750);
  });

  it.each(["n/a", "", "1,23", "12,34.5", "1e3", "₪ 5", ".5", "5.", "+5", "--5", "1 000"])(
    "text %j is not a plain decimal",
    (text) => {
      expect(s(text)).toBeNull();
    },
  );

  it("rejects non-finite numbers, huge numbers and other cell types", () => {
    expect(n(Number.NaN)).toBeNull();
    expect(n(Infinity)).toBeNull();
    expect(n(1e14)).toBeNull();
    expect(convertAmount({ t: "b", v: true })).toBeNull();
    expect(convertAmount({ t: "e", v: 15 })).toBeNull();
    expect(convertAmount({ t: "n" })).toBeNull();
  });
});
