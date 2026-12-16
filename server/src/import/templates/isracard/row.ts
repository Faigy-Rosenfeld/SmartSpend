// One transaction row (Spec 02 AC-02.3/.12, ADR-0006, ADR-0018 §1-§6, ADR-0022). Column layout:
// server/test/fixtures/isracard/TEMPLATE.md §3. Reasons are checked in the order of R6:
// missing field, invalid date, non-ILS charge, invalid amount, invalid installment.

import type { ImportRow, RowReason } from "../../adapter.js";
import { convertAmount, flipSign } from "./amount.js";
import { clean, COL, isRealDate, iso, textAt, trimmedAt, type Sheet, cellAt } from "./layout.js";

// ADR-0022 §1; a Map, so inherited names such as "constructor" are never symbols
const SYMBOLS = new Map([
  ["₪", "ILS"],
  ["$", "USD"],
  ["€", "EUR"],
]);
const INSTALLMENT = /^תשלום (\d+) מתוך (\d+)$/;
const DATE = /^(\d{2})\.(\d{2})\.(\d{2})$/;

export type RowOutcome = { row: ImportRow } | { reason: RowReason };

const reject = (reason: RowReason): RowOutcome => ({ reason });

export function isEmptyRow(sheet: Sheet, row: number): boolean {
  return [0, 1, 2, 3, 4, 5, 6, 7].every((c) => textAt(sheet, row, c) === "");
}

export function parseRow(sheet: Sheet, rowNumber: number, chargeDate: string): RowOutcome {
  const text = (col: number): string => textAt(sheet, rowNumber, col);
  if ([COL.date, COL.merchant, COL.c, COL.e, COL.f].some((c) => text(c) === "")) {
    return reject("ROW_MISSING_FIELD");
  }

  // Column A is text DD.MM.YY, never converted (ADR-0020 §2); a non-text cell is invalid (R7).
  const dateCell = cellAt(sheet, rowNumber, COL.date);
  const date = dateCell?.t === "s" ? DATE.exec(text(COL.date)) : null;
  if (date === null || !isRealDate(2000 + Number(date[3]), Number(date[2]), Number(date[1]))) {
    return reject("ROW_INVALID_DATE");
  }
  const purchaseDate = iso(2000 + Number(date[3]), Number(date[2]), Number(date[1]));

  if (SYMBOLS.get(text(COL.f)) !== "ILS") return reject("ROW_NON_ILS_CHARGE");

  const cell = (col: number): number | null => {
    const c = cellAt(sheet, rowNumber, col);
    return c === undefined ? null : convertAmount(c);
  };
  const charged = cell(COL.e);
  const transacted = cell(COL.c);
  if (charged === null || transacted === null) return reject("ROW_INVALID_AMOUNT");

  const firstLine = clean(text(COL.details).split(/\r?\n/)[0] ?? "");
  const installment = INSTALLMENT.exec(firstLine);
  const number = Number(installment?.[1]);
  const count = Number(installment?.[2]);
  if (
    installment !== null &&
    !(
      Number.isSafeInteger(number) &&
      Number.isSafeInteger(count) &&
      number >= 1 &&
      count >= 1 &&
      number <= count
    )
  ) {
    return reject("ROW_INVALID_INSTALLMENT");
  }

  const row: ImportRow = {
    rowNumber,
    transactionDate: installment === null ? purchaseDate : chargeDate,
    purchaseDate,
    description: trimmedAt(sheet, rowNumber, COL.merchant),
    amountMinor: flipSign(charged),
    currency: "ILS",
    installmentNumber: installment === null ? null : number,
    installmentCount: installment === null ? null : count,
  };
  if (text(COL.voucher) !== "") row.reference = trimmedAt(sheet, rowNumber, COL.voucher);
  // ADR-0022 §3/§4: D = $ or € fills the original fields; D = ₪, unknown or empty fills none
  const original = SYMBOLS.get(text(COL.d));
  if (original !== undefined && original !== "ILS") {
    row.originalAmountMinor = flipSign(transacted);
    row.originalCurrency = original;
  }
  return { row };
}
