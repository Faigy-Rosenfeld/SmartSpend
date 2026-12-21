import { formatIls, LOCALE } from "../format";
import i18n from "../i18n";
import type { ImportSampleRow, RowReason } from "../api/imports";

export interface SampleAmount {
  text: string;
  credit: boolean;
}

export function sampleAmount({ amountMinor }: Pick<ImportSampleRow, "amountMinor">): SampleAmount {
  return { text: formatIls(Math.abs(amountMinor)), credit: amountMinor > 0 };
}

export function groupRejected(rows: { rowNumber: number; reason: RowReason }[]) {
  const groups = new Map<RowReason, number[]>();
  for (const { rowNumber, reason } of rows) {
    groups.set(reason, [...(groups.get(reason) ?? []), rowNumber]);
  }
  return [...groups].map(([reason, rowNumbers]) => ({
    reason,
    label: i18n.t(`rowReasons.${reason}`),
    rowNumbers,
  }));
}

export function formatDateOnly(value: string): string {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC" }).format(
    new Date(Date.UTC(year!, month! - 1, day)),
  );
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: "short", timeStyle: "short" }).format(
    new Date(value),
  );
}
