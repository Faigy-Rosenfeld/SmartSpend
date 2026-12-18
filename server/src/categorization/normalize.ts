const INVISIBLE_BIDI = /[؜‎‏‪-‮⁦-⁩]/gu;
const NIQQUD = /[֑-ׇֽֿׁׂׅׄ]/gu;
const PUNCTUATION = /[^\p{L}\p{N}\s]/gu;
const WHITESPACE_RUN = /\s+/gu;
const BRANCH_SUFFIX = /(^|\s)סניף \d+$/u;
const TRAILING_NUMBERS = /(^|\s)\d+(\s\d+)*$/u;

export function normalizeForCategorization(value: string): string {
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

export const wordsOf = (normalized: string): string[] =>
  normalized === "" ? [] : normalized.split(" ");
