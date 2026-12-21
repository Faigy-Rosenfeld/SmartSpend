import { describe, expect, it } from "vitest";
import { formatDate, formatNumber, LOCALE } from "../src/format";

describe("he-IL formats (AC-W3)", () => {
  it("uses the he-IL locale", () => {
    expect(LOCALE).toBe("he-IL");
    expect(formatNumber(1234567.5)).toBe(new Intl.NumberFormat("he-IL").format(1234567.5));
    const date = new Date(Date.UTC(2026, 11, 21, 12));
    expect(formatDate(date)).toBe(new Intl.DateTimeFormat("he-IL").format(date));
  });
});
