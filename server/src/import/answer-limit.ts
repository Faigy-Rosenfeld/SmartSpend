// ADR-0029 §4: the limit on the text in the parser's answer.

import type { ParseResult } from "./adapter.js";

/** Characters (JavaScript string length) of all the answer's texts together. */
export const MAX_ANSWER_CHARS = 5_000_000;

/** The length of every string value in `value`, at any depth, so a new text field is counted too. */
function textLength(value: unknown): number {
  if (typeof value === "string") return value.length;
  if (typeof value !== "object" || value === null) return 0;
  return Object.values(value).reduce<number>((sum, item) => sum + textLength(item), 0);
}

/** Exactly the limit is within it. No text is ever shortened. */
export const answerWithinLimit = (answer: ParseResult): boolean =>
  textLength(answer) <= MAX_ANSWER_CHARS;
