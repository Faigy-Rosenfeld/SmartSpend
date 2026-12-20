import { describe, expect, it } from "vitest";
import { currentMonth, previousMonth } from "../../src/dashboard/months.js";

describe("AC-04.1 default month in Asia/Jerusalem", () => {
  it("uses the Jerusalem calendar month, not the UTC one", () => {
    expect(currentMonth(new Date("2026-03-31T21:30:00Z"))).toBe("2026-04");
    expect(currentMonth(new Date("2026-03-31T20:30:00Z"))).toBe("2026-03");
    expect(currentMonth(new Date("2026-12-31T22:30:00Z"))).toBe("2027-01");
  });
});

describe("previousMonth", () => {
  it("steps back one month and crosses the year boundary", () => {
    expect(previousMonth("2026-03")).toBe("2026-02");
    expect(previousMonth("2026-01")).toBe("2025-12");
    expect(previousMonth("2026-12")).toBe("2026-11");
  });
});
