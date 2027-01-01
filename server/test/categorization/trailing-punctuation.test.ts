// S1-55: punctuation after a trailing number (AC-03.5, AC-03.7, AC-03.14). Synthetic names (ADR-0003).
import { describe, expect, it } from "vitest";
import { normalizeForCategorization } from "../../src/categorization/normalize.js";
import { useTransactionsApp } from "../transactions/helpers.js";

const setup = useTransactionsApp();

const PLAIN = "מכולת הדוגמה 123";
const DOTTED = "מכולת הדוגמה 123.";

describe("S1-55 normalization", () => {
  it.each([DOTTED, "מכולת הדוגמה 123)", "מכולת הדוגמה -123-"])(
    "AC1 removes a trailing number followed by punctuation: %j",
    (input) => {
      expect(normalizeForCategorization(input)).toBe("מכולת הדוגמה");
    },
  );

  it("AC2 removes a branch suffix followed by punctuation", () => {
    expect(normalizeForCategorization("מכולת הדוגמה סניף 5.")).toBe("מכולת הדוגמה");
  });
});

describe("S1-55 through import and correction", () => {
  it.each([
    [PLAIN, DOTTED],
    [DOTTED, PLAIN],
  ])("AC3 a correction made on %j applies to a later %j", async (corrected, later) => {
    const { first, correct, importRows } = await setup();
    const [row] = await importRows(first, [["02.01.00", corrected, 30]]);
    expect(row).toMatchObject({ description: corrected, categoryId: "uncategorized" });
    expect((await correct(first, row?.id ?? "", { categoryId: "restaurants" })).status).toBe(200);

    const items = await importRows(first, [["03.01.00", later, 40]]);

    expect(items.find((item) => item.id !== row?.id)).toMatchObject({
      description: later,
      categoryId: "restaurants",
      categorySource: "rule",
      needsReview: false,
    });
  });

  it("AC4 a transfer keyword followed by a number and a dot is a transfer", async () => {
    const { first, importRows } = await setup();

    const [row] = await importRows(first, [["02.01.00", "העברה 12345.", 30]]);

    expect(row).toMatchObject({
      description: "העברה 12345.",
      categoryId: "transfers",
      categorySource: "system",
      needsReview: false,
    });
  });
});
