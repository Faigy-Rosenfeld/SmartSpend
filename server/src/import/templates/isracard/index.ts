// Isracard Excel adapter (S1-10). Template structure and rules: server/test/fixtures/isracard/TEMPLATE.md
// (linked, not copied). Check order: ADR-0021 §1. The parser has no storage and logs nothing: no
// description, cell content, card digits, cardholder name or file name leaves it (AC-02.17/.20).

import type { ImportAdapter, ImportRow, ParseResult, RejectedRow } from "../../adapter.js";
import { openWorkbook, readFileInfo } from "./layout.js";
import { isEmptyRow, parseRow } from "./row.js";

export const isracardAdapter: ImportAdapter = {
  detect(file: Buffer): boolean {
    try {
      openWorkbook(file);
      return true;
    } catch {
      return false;
    }
  },

  parse(file: Buffer): ParseResult {
    const opened = openWorkbook(file);
    const { chargeDate, sections } = readFileInfo(opened);
    const rows: ImportRow[] = [];
    const rejectedRows: RejectedRow[] = [];
    for (const { first, last } of sections) {
      for (let r = first; r <= last; r++) {
        if (isEmptyRow(opened.sheet, r)) continue; // empty rows are skipped, not counted
        const outcome = parseRow(opened.sheet, r, chargeDate);
        if ("row" in outcome) rows.push(outcome.row);
        else rejectedRows.push({ rowNumber: r, reason: outcome.reason });
      }
    }
    return {
      chargeDate,
      rows,
      rejectedRows,
      counts: {
        totalRows: rows.length + rejectedRows.length,
        accepted: rows.length,
        rejected: rejectedRows.length,
      },
    };
  },
};
