import { isSystemCategoryId } from "../categories/system.js";
import merchantMapFile from "./merchant-map.json" with { type: "json" };
import transferKeywordsFile from "./transfer-keywords.json" with { type: "json" };
import { normalizeForCategorization } from "./normalize.js";

export const MATCH_TYPES = ["contains", "startsWith", "equals"] as const;
export type MatchType = (typeof MATCH_TYPES)[number];

export interface MerchantEntry {
  match: string;
  matchType: MatchType;
  category: string;
}

export interface TransferKeyword {
  match: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isMatchType = (value: unknown): value is MatchType =>
  MATCH_TYPES.some((type) => type === value);

const invalid = (file: string, index: number, reason: string): Error =>
  new Error(`${file}[${index}]: ${reason}`);

function normalizedMatch(file: string, index: number, entry: Record<string, unknown>): string {
  if (typeof entry["match"] !== "string") throw invalid(file, index, "match must be a string");
  const match = normalizeForCategorization(entry["match"]);
  if (match === "") throw invalid(file, index, "match is empty after normalization");
  return match;
}

function entriesOf(file: string, raw: unknown): Record<string, unknown>[] {
  if (!Array.isArray(raw)) throw new Error(`${file}: must be an array`);
  return raw.map((entry: unknown, index) => {
    if (!isRecord(entry)) throw invalid(file, index, "entry must be an object");
    return entry;
  });
}

export function parseMerchantEntries(raw: unknown): MerchantEntry[] {
  const file = "merchant-map.json";
  return entriesOf(file, raw).map((entry, index) => {
    const match = normalizedMatch(file, index, entry);
    const { matchType, category } = entry;
    if (!isMatchType(matchType)) throw invalid(file, index, "unknown matchType");
    if (typeof category !== "string" || !isSystemCategoryId(category)) {
      throw invalid(file, index, "category must be a system category key");
    }
    return { match, matchType, category };
  });
}

export function parseTransferKeywords(raw: unknown): TransferKeyword[] {
  const file = "transfer-keywords.json";
  return entriesOf(file, raw).map((entry, index) => ({
    match: normalizedMatch(file, index, entry),
  }));
}

export const MERCHANT_ENTRIES: readonly MerchantEntry[] = parseMerchantEntries(merchantMapFile);
export const TRANSFER_KEYWORDS: readonly string[] = parseTransferKeywords(transferKeywordsFile).map(
  (keyword) => keyword.match,
);
