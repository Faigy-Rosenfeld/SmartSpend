import { LRM } from "../format";
import { he } from "../i18n/he";
import type { CategoryRow } from "./figures";

export interface ChartPoint {
  label: string;
  value: number;
}

const MINOR_PER_UNIT = 100;

export function chartData(spending: CategoryRow[]): ChartPoint[] {
  return spending
    .filter((row) => row.amountMinor !== 0)
    .map((row) => ({
      label: row.amount.credit ? `${row.label} ${he.dashboardCredit}` : row.label,
      value: row.amountMinor / MINOR_PER_UNIT,
    }));
}

// The length of a pill bar (0 to 100) relative to the largest amount of its section. A zero amount,
// a zero largest amount and a credit (negative) amount never give NaN or more than 100.
export function barPercent(amountMinor: number, largestMinor: number): number {
  if (!(largestMinor > 0)) return 0;
  return Math.min(100, Math.max(0, (Math.abs(amountMinor) / largestMinor) * 100));
}

export function axisTick(value: number): string {
  return `${LRM}${Math.round(value * 100) / 100 + 0}`;
}
