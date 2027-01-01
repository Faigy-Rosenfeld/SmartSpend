const INVISIBLE_BIDI = /[؜‎‏‪-‮⁦-⁩]/gu;
const NIQQUD = /[֑-ׇֽֿׁׂׅׄ]/gu;
const PUNCTUATION = /[^\p{L}\p{N}\s]/gu;
const WHITESPACE_RUN = /\s+/gu;
const BRANCH_SUFFIX = /(^|\s)סניף \d+$/u;
const NUMBER = /^\d+$/u;

// Word by word, because an end-anchored regex takes quadratic time on a long run of numbers.
// Expects words separated by single spaces.
function removeTrailingNumbers(value: string): string {
  const words = value.split(" ");
  let end = words.length;
  while (end > 0 && NUMBER.test(words[end - 1] ?? "")) end -= 1;
  return words.slice(0, end).join(" ");
}

export function normalizeForCategorization(value: string): string {
  const spaced = value
    .replace(INVISIBLE_BIDI, "")
    .trim()
    .toLowerCase()
    .replace(NIQQUD, "")
    .replace(PUNCTUATION, " ")
    .replace(WHITESPACE_RUN, " ")
    // Punctuation at the end became a space, which would hide a number from the two steps below.
    .trim()
    .replace(BRANCH_SUFFIX, "");
  return removeTrailingNumbers(spaced).trim();
}
