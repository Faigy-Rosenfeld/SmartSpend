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

export function axisTick(value: number): string {
  return `${LRM}${Math.round(value * 100) / 100 + 0}`;
}
