import type { MatchType, MerchantEntry } from "./seed.js";

// With a space on both sides of the description and of the entry, a plain string search can only
// match whole words. It never copies the rest of the description, so long names stay fast.
const padded = (value: string): string => ` ${value} `;

const MATCHERS: Record<MatchType, (description: string, entry: string) => boolean> = {
  equals: (description, entry) => description === entry,
  startsWith: (description, entry) => description.startsWith(entry),
  contains: (description, entry) => description.includes(entry),
};

const matchesPadded = (description: string, match: string, matchType: MatchType): boolean =>
  match !== "" && MATCHERS[matchType](description, padded(match));

export function matchesWholeWords(
  normalizedDescription: string,
  match: string,
  matchType: MatchType,
): boolean {
  return matchesPadded(padded(normalizedDescription), match, matchType);
}

export function findMerchantMatch(
  normalizedDescription: string,
  entries: readonly MerchantEntry[],
): MerchantEntry | undefined {
  const description = padded(normalizedDescription);
  let best: MerchantEntry | undefined;
  for (const entry of entries) {
    const longer = best === undefined || entry.match.length > best.match.length;
    if (longer && matchesPadded(description, entry.match, entry.matchType)) {
      best = entry;
    }
  }
  return best;
}

export const isTransferKeyword = (
  normalizedDescription: string,
  keywords: readonly string[],
): boolean => normalizedDescription !== "" && keywords.includes(normalizedDescription);
