import { wordsOf } from "./normalize.js";
import type { MatchType, MerchantEntry } from "./seed.js";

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

export function matchesWholeWords(
  normalizedDescription: string,
  match: string,
  matchType: MatchType,
): boolean {
  const description = wordsOf(normalizedDescription);
  const entry = wordsOf(match);
  return entry.length > 0 && MATCHERS[matchType](description, entry);
}

export function findMerchantMatch(
  normalizedDescription: string,
  entries: readonly MerchantEntry[],
): MerchantEntry | undefined {
  let best: MerchantEntry | undefined;
  for (const entry of entries) {
    const longer = best === undefined || entry.match.length > best.match.length;
    if (longer && matchesWholeWords(normalizedDescription, entry.match, entry.matchType)) {
      best = entry;
    }
  }
  return best;
}

export const isTransferKeyword = (
  normalizedDescription: string,
  keywords: readonly string[],
): boolean => normalizedDescription !== "" && keywords.includes(normalizedDescription);
