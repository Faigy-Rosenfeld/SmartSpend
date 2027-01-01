import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { findMerchantMatch, matchesWholeWords } from "../../src/categorization/matching.js";
import { normalizeForCategorization } from "../../src/categorization/normalize.js";
import { createCategorizer } from "../../src/categorization/pipeline.js";
import type { MerchantEntry } from "../../src/categorization/seed.js";

const LIMIT_MS = 5_000;
const TIMEOUT = { timeout: 30_000 };

const categorizer = createCategorizer({
  rules: {
    findEqualsRules: () => Promise.resolve([]),
    saveRule: () => Promise.resolve(false),
    deleteRule: () => Promise.resolve(false),
  },
  categories: { findVisible: () => Promise.resolve(undefined) },
});

async function categorizeWithinLimit(label: string, descriptions: readonly string[]) {
  const rows = descriptions.map((description) => ({ description, amount: -1 }));
  const start = performance.now();
  const results = await categorizer.categorizeRows(new ObjectId(), rows);
  const elapsed = performance.now() - start;
  process.stdout.write(`${label}: ${elapsed.toFixed(0)} ms\n`);
  expect(elapsed).toBeLessThan(LIMIT_MS);
  return results;
}

const UNCATEGORIZED = { categoryId: "uncategorized", categorySource: "none", needsReview: true };
const WORDS = "q ".repeat(49_999) + "q";
const NUMBERS = "1 ".repeat(49_999) + "a";

describe("S1-48 very long names stay fast", () => {
  it("AC1 one row of 99,999 characters made of words", TIMEOUT, async () => {
    expect(WORDS).toHaveLength(99_999);
    expect(await categorizeWithinLimit("AC1 words", [WORDS])).toEqual([UNCATEGORIZED]);
  });

  it("AC2 one row of 99,999 characters made of numbers", TIMEOUT, async () => {
    expect(NUMBERS).toHaveLength(99_999);
    expect(await categorizeWithinLimit("AC2 numbers", [NUMBERS])).toEqual([UNCATEGORIZED]);
    expect(normalizeForCategorization(NUMBERS)).toBe(NUMBERS);
  });

  it("AC3 10,000 rows of long names", TIMEOUT, async () => {
    const words = "q ".repeat(249) + "q";
    const numbers = "1 ".repeat(249) + "a";
    const rows = Array.from({ length: 10_000 }, (_, i) => (i % 2 === 0 ? words : numbers));
    const results = await categorizeWithinLimit("AC3 10,000 rows", rows);
    expect(results).toHaveLength(10_000);
    expect(results.filter((result) => result.categorySource !== "none")).toEqual([]);
  });

  it("AC4 does not cap or truncate a long name", TIMEOUT, async () => {
    const description = "q ".repeat(49_996) + "שופרסל";
    expect(description).toHaveLength(99_998);
    expect(await categorizeWithinLimit("AC4 merchant at the end", [description])).toEqual([
      { categoryId: "groceries", categorySource: "system", needsReview: false },
    ]);
    const start = performance.now();
    expect(normalizeForCategorization("abc" + " 1".repeat(49_999))).toBe("abc");
    expect(performance.now() - start).toBeLessThan(LIMIT_MS);
  });
});

describe("S1-48 AC5 normalized strings are unchanged", () => {
  it.each([
    ["123", ""],
    ["abc 12 34", "abc"],
    ["12 abc 34", "12 abc"],
    ["1 2 a", "1 2 a"],
    ["abc12", "abc12"],
    ["abc 12a", "abc 12a"],
    // S1-55: punctuation after the number no longer keeps it.
    ["abc 12.", "abc"],
    ["abc סניף 5", "abc"],
    ["abc סניף 5.", "abc"],
    ["abc סניף 5 12", "abc סניף"],
    ["abc 12 סניף 5", "abc"],
    ["abc ٣", "abc ٣"],
    ["", ""],
    ["!!!", ""],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeForCategorization(input)).toBe(expected);
  });
});

describe("S1-48 AC7 matching edge cases", () => {
  const entry = (
    match: string,
    matchType: MerchantEntry["matchType"] = "contains",
    category = "shopping",
  ): MerchantEntry => ({ match, matchType, category });

  it("prefers the longer entry, then the earlier one", () => {
    const short = entry("abc");
    const long = entry("abc market", "contains", "groceries");
    expect(findMerchantMatch("abc market", [short, long])).toBe(long);
    const first = entry("aaa");
    expect(findMerchantMatch("bbb aaa", [first, entry("bbb")])).toBe(first);
  });

  it.each([
    ["abcd", "abc", "contains", false],
    ["xabc", "abc", "contains", false],
    ["abc", "abc", "equals", true],
    ["abc x", "abc", "equals", false],
    ["abc x", "abc", "startsWith", true],
    ["x abc", "abc", "startsWith", false],
    ["abcd x", "abc", "startsWith", false],
    ["x abc y", "abc", "contains", true],
    ["x abc", "abc", "contains", true],
    ["a a b", "a b", "contains", true],
    ["abc", "", "contains", false],
    ["", "abc", "contains", false],
    ["", "", "equals", false],
  ] as const)("matches %j against %j (%s): %s", (description, match, matchType, expected) => {
    expect(matchesWholeWords(description, match, matchType)).toBe(expected);
  });
});
