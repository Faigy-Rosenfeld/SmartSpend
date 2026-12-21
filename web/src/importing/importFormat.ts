import { formatIls } from "../format";
import type { AmountText } from "../dashboard/figures";
import i18n from "../i18n";
import type { ImportSampleRow, RowReason } from "../api/imports";

export function sampleAmount({ amountMinor }: Pick<ImportSampleRow, "amountMinor">): AmountText {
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
