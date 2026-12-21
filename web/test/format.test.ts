import { describe, expect, it } from "vitest";
import {
  currentMonth,
  formatDate,
  formatIls,
  formatMonth,
  formatNumber,
  LOCALE,
  shiftMonth,
} from "../src/format";

describe("he-IL formats (AC-W3)", () => {
  it("uses the he-IL locale", () => {
    expect(LOCALE).toBe("he-IL");
    expect(formatNumber(1234567.5)).toBe(new Intl.NumberFormat("he-IL").format(1234567.5));
    const date = new Date(Date.UTC(2026, 11, 21, 12));
    expect(formatDate(date)).toBe(new Intl.DateTimeFormat("he-IL").format(date));
  });
});

describe("AC-B11 formatIls", () => {
  it("has no thousands separator, pads agorot and starts with the LRM escape", () => {
    expect(formatIls(1234567)).toBe("‎₪12345.67");
    expect(formatIls(-5000)).toBe("‎-₪50.00");
    expect(formatIls(123456789)).toBe("‎₪1234567.89");
    expect(formatIls(-5)).toBe("‎-₪0.05");
  });
});

describe("AC-B2 month helpers", () => {
  it("shows the Hebrew month name and year without a time-zone shift", () => {
    expect(formatMonth("2026-11")).toBe("נובמבר 2026");
    expect(formatMonth("2026-01")).toBe("ינואר 2026");
  });

  it("shifts across a year boundary", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2025-12", 1)).toBe("2026-01");
    expect(shiftMonth("2026-10", 1)).toBe("2026-11");
  });
});

describe("currentMonth uses the Israel month boundary", () => {
  it.each([
    ["2026-12-31T21:59:00Z", "2026-12"],
    ["2026-12-31T22:01:00Z", "2027-01"],
  ])("%s gives %s", (instant, month) => {
    expect(currentMonth(new Date(instant))).toBe(month);
  });
});
