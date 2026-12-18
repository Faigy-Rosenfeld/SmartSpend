import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SYSTEM_CATEGORIES = [
  "housing_utilities",
  "groceries",
  "restaurants",
  "shopping",
  "transportation",
  "health",
  "education",
  "insurance",
  "entertainment",
  "travel",
  "income",
  "transfers",
  "fees",
  "savings",
  "other",
  "uncategorized",
];
const MATCH_TYPES = ["contains", "startsWith", "equals"];
const INVISIBLE_BIDI = /[؜‎‏‪-‮⁦-⁩]/u;

function normalizeForCheck(value: string): string {
  return value
    .replace(INVISIBLE_BIDI, "")
    .trim()
    .toLowerCase()
    .replace(/[֑-ׇ]/gu, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/gu, " ")
    .replace(/(^|\s)סניף \d+$/u, "")
    .replace(/(\s\d+)+$/u, "")
    .trim();
}

function loadJson(name: string): Record<string, unknown>[] {
  const url = new URL(`../src/categorization/${name}`, import.meta.url);
  const parsed: unknown = JSON.parse(readFileSync(url, "utf8"));
  expect(Array.isArray(parsed)).toBe(true);
  return parsed as Record<string, unknown>[];
}

function expectNormalizedUnique(entries: Record<string, unknown>[], typed: boolean): void {
  const seen = new Set<string>();
  for (const entry of entries) {
    const match = entry.match;
    expect(typeof match).toBe("string");
    expect(match).not.toBe("");
    expect(INVISIBLE_BIDI.test(match as string)).toBe(false);
    expect(match).toBe(normalizeForCheck(match as string));
    const key = typed ? `${match as string}|${entry.matchType as string}` : (match as string);
    expect(seen.has(key)).toBe(false);
    seen.add(key);
  }
}

describe("S1-12 seed data files", () => {
  const merchants = loadJson("merchant-map.json");
  const keywords = loadJson("transfer-keywords.json");

  it("merchant-map.json has valid entries", () => {
    expect(merchants.length).toBeGreaterThanOrEqual(45);
    for (const entry of merchants) {
      expect(Object.keys(entry).sort()).toEqual(["category", "match", "matchType"]);
      expect(MATCH_TYPES).toContain(entry.matchType);
      expect(SYSTEM_CATEGORIES).toContain(entry.category);
    }
    expectNormalizedUnique(merchants, true);
  });

  it("merchant-map.json maps delek to transportation", () => {
    expect(merchants).toContainEqual({
      match: "delek",
      matchType: "contains",
      category: "transportation",
    });
  });

  it("transfer-keywords.json has valid, unique, normalized keywords including the initial three", () => {
    for (const entry of keywords) expect(Object.keys(entry)).toEqual(["match"]);
    expectNormalizedUnique(keywords, false);
    const matches = keywords.map((entry) => entry.match);
    expect(matches).toEqual(expect.arrayContaining(["העברה", "bit", "paybox"]));
  });
});
