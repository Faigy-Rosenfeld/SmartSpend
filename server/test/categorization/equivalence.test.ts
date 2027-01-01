import { describe, expect, it } from "vitest";
import { findMerchantMatch, matchesWholeWords } from "../../src/categorization/matching.js";
import { normalizeForCategorization } from "../../src/categorization/normalize.js";
import {
  MATCH_TYPES,
  MERCHANT_ENTRIES,
  TRANSFER_KEYWORDS,
  type MatchType,
  type MerchantEntry,
} from "../../src/categorization/seed.js";

// Verbatim copy of the categorization code of main 75dae23, the reference for S1-48 AC6.
// It is quadratic on long input, so only short strings may be passed to it.
const INVISIBLE_BIDI = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;
const NIQQUD = /[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/gu;
const PUNCTUATION = /[^\p{L}\p{N}\s]/gu;
const WHITESPACE_RUN = /\s+/gu;
const BRANCH_SUFFIX = /(^|\s)סניף \d+$/u;
const TRAILING_NUMBERS = /(^|\s)\d+(\s\d+)*$/u;

function oldNormalize(value: string): string {
  return value
    .replace(INVISIBLE_BIDI, "")
    .trim()
    .toLowerCase()
    .replace(NIQQUD, "")
    .replace(PUNCTUATION, " ")
    .replace(WHITESPACE_RUN, " ")
    .replace(BRANCH_SUFFIX, "")
    .replace(TRAILING_NUMBERS, "")
    .trim();
}

const wordsOf = (normalized: string): string[] => (normalized === "" ? [] : normalized.split(" "));

const startsWithWords = (description: string[], entry: string[]): boolean =>
  entry.length <= description.length && entry.every((word, index) => description[index] === word);

const containsWords = (description: string[], entry: string[]): boolean =>
  description.some((_, start) => startsWithWords(description.slice(start), entry));

const MATCHERS: Record<MatchType, (description: string[], entry: string[]) => boolean> = {
  equals: (description, entry) =>
    description.length === entry.length && startsWithWords(description, entry),
  startsWith: startsWithWords,
  contains: containsWords,
};

function oldMatchesWholeWords(description: string, match: string, matchType: MatchType): boolean {
  const entry = wordsOf(match);
  return entry.length > 0 && MATCHERS[matchType](wordsOf(description), entry);
}

function oldFindMerchantMatch(
  description: string,
  entries: readonly MerchantEntry[],
): MerchantEntry | undefined {
  let best: MerchantEntry | undefined;
  for (const entry of entries) {
    const longer = best === undefined || entry.match.length > best.match.length;
    if (longer && oldMatchesWholeWords(description, entry.match, entry.matchType)) best = entry;
  }
  return best;
}
// End of the copy.

function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

const random = seededRandom(48);
const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;

const MATCHES = [...MERCHANT_ENTRIES.map((entry) => entry.match), ...TRANSFER_KEYWORDS];
const TOKENS = [
  ...MATCHES,
  ...["abc", "ABC", "a", "b", "market", "shop", "x12", "12a", "שלום", "תל", "אביב"],
  ...["1", "5", "12", "4455", "007", "٣", "סניף", "שׁוּפֶרְסָל", "סָנִיף"],
  ...[".", ",", "-", "!!!", "'", "\u05BE", "\u05C0", "\u05C3", "\u200E", "\u200F", "\u2067"],
];
const SEPARATORS = [" ", " ", " ", " ", "  ", "", "\t", "\n", "\u00A0", "-", ". "];

function randomText(): string {
  let text = random() < 0.2 ? pick(SEPARATORS) : "";
  const length = Math.floor(random() * 7);
  for (let i = 0; i < length; i += 1) text += pick(TOKENS) + pick(SEPARATORS);
  return random() < 0.5 ? text.trimEnd() : text;
}

const SAMPLES = Array.from({ length: 3_000 }, randomText);

const EXTRA_ENTRIES: MerchantEntry[] = ["a", "a b", "abc", "abc market", "12", "סניף"].flatMap(
  (match) => MATCH_TYPES.map((matchType) => ({ match, matchType, category: "other" })),
);
const ENTRIES = [...MERCHANT_ENTRIES, ...EXTRA_ENTRIES];

describe("S1-48 AC6 same results as main 75dae23", () => {
  // S1-55 changes one thing: a number followed by punctuation is now removed. The old code left
  // such a number at the end of its result, so a second old pass removes it, and changes nothing else.
  it("normalizes every sample the same way", () => {
    expect(new Set(SAMPLES).size).toBeGreaterThanOrEqual(2_000);
    let changed = 0;
    for (const sample of SAMPLES) {
      const old = oldNormalize(sample);
      const actual = normalizeForCategorization(sample);
      expect([sample, actual]).toEqual([sample, oldNormalize(old)]);
      if (actual !== old) {
        changed += 1;
        expect([sample, old]).toEqual([sample, expect.stringMatching(/(^| )\d+$/u)]);
      }
    }
    expect(changed).toBeGreaterThan(0);
  });

  it("matches whole words the same way for all match types", { timeout: 30_000 }, () => {
    let hits = 0;
    for (const sample of SAMPLES) {
      const normalized = oldNormalize(sample);
      const words = normalized.split(" ");
      const from = Math.floor(random() * words.length);
      const part = words.slice(from, from + 1 + Math.floor(random() * 3)).join(" ");
      for (const description of [normalized, sample]) {
        for (const match of [part, words[0] ?? "", pick(MATCHES), pick(TOKENS), "", " "]) {
          for (const matchType of MATCH_TYPES) {
            const expected = oldMatchesWholeWords(description, match, matchType);
            if (expected) hits += 1;
            expect([description, match, matchType, expected]).toEqual([
              description,
              match,
              matchType,
              matchesWholeWords(description, match, matchType),
            ]);
          }
        }
      }
    }
    expect(hits).toBeGreaterThan(1_000);
  });

  it("finds the same merchant entry", () => {
    let hits = 0;
    for (const sample of SAMPLES) {
      const description = oldNormalize(sample);
      for (const entries of [MERCHANT_ENTRIES, ENTRIES]) {
        const expected = oldFindMerchantMatch(description, entries);
        if (expected) hits += 1;
        expect(findMerchantMatch(description, entries)).toBe(expected);
      }
    }
    expect(hits).toBeGreaterThan(500);
  });
});
