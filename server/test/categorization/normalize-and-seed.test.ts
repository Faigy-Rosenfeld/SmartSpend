import { describe, expect, it } from "vitest";
import { normalizeForCategorization } from "../../src/categorization/normalize.js";
import {
  MERCHANT_ENTRIES,
  TRANSFER_KEYWORDS,
  parseMerchantEntries,
  parseTransferKeywords,
} from "../../src/categorization/seed.js";

describe("AC1 normalization steps 1-8", () => {
  it.each([
    ["  ABC Shop  ", "abc shop"],
    ["abc-shop,  ltd.", "abc shop ltd"],
    ["שופרסל סניף 123", "שופרסל"],
    ["שופרסל דיל, סניף 123", "שופרסל דיל"],
    ["paybox 4455", "paybox"],
    ["abc 12 34", "abc"],
    ["123", ""],
    ["סניף 5", ""],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeForCategorization(input)).toBe(expected);
  });

  it("treats a description with niqqud as equal to the same text without", () => {
    expect(normalizeForCategorization("שׁוּפֶרְסָל")).toBe(normalizeForCategorization("שופרסל"));
  });
});

describe("Hebrew punctuation versus combining marks", () => {
  it("treats the maqaf like a hyphen", () => {
    expect(normalizeForCategorization("תל\u05BEאביב")).toBe("תל אביב");
    expect(normalizeForCategorization("תל\u05BEאביב")).toBe(normalizeForCategorization("תל-אביב"));
  });

  it.each([
    ["paseq", "\u05C0"],
    ["sof pasuq", "\u05C3"],
    ["nun hafukha", "\u05C6"],
  ])("turns the %s into a space", (_name, mark) => {
    expect(normalizeForCategorization(`א${mark}ב`)).toBe("א ב");
  });
});

describe("AC2 invisible bidi characters are stripped first", () => {
  it("normalizes equal with and without direction marks", () => {
    const marks = "؜‎‏‪‫‬‭‮⁦⁧⁨⁩";
    expect(normalizeForCategorization(`${marks}שופרסל${marks} דיל ${marks}`)).toBe("שופרסל דיל");
    expect(normalizeForCategorization(`‏abc‎ shop`)).toBe("abc shop");
    expect(normalizeForCategorization("‎‏")).toBe("");
  });
});

describe("AC3 seed validation at load", () => {
  it("loads the delivered files with normalized matches", () => {
    expect(MERCHANT_ENTRIES.length).toBeGreaterThanOrEqual(45);
    expect(TRANSFER_KEYWORDS).toEqual(expect.arrayContaining(["העברה", "bit", "paybox"]));
  });

  it("rejects an unknown category key or matchType", () => {
    expect(() =>
      parseMerchantEntries([{ match: "abc", matchType: "contains", category: "nope" }]),
    ).toThrow(/system category/);
    expect(() =>
      parseMerchantEntries([{ match: "abc", matchType: "regex", category: "groceries" }]),
    ).toThrow(/matchType/);
  });

  it("rejects entries without a usable match", () => {
    expect(() => parseMerchantEntries([{ matchType: "equals", category: "other" }])).toThrow(
      /match/,
    );
    expect(() => parseTransferKeywords([{ match: "123" }])).toThrow(/empty/);
    expect(() => parseTransferKeywords({})).toThrow(/array/);
    expect(parseTransferKeywords([{ match: "BIT" }])).toEqual([{ match: "bit" }]);
  });
});
