// Isracard workbook layout: opening the file, template detection and the file-level checks.
// Layout and rules: server/test/fixtures/isracard/TEMPLATE.md (not copied here); check order:
// docs/decisions/0021-isracard-template-detection-and-total-row.md §1.
// Only each cell's type `t` and raw value `v` are used (ADR-0020 §2): never `w`, no conversion.
// Read options: ADR-0020 §2 and ADR-0029 §3.

import * as XLSX from "xlsx";
import { ImportFileError } from "../../adapter.js";
import { isZip, zipRejection } from "../../zip.js";

export const SHEET_NAME = "פירוט עסקאות";
export const HEADERS = [
  "תאריך רכישה",
  "שם בית עסק",
  "סכום עסקה",
  "מטבע עסקה",
  "סכום חיוב",
  "מטבע חיוב",
  "מס' שובר",
  "פירוט נוסף",
];
// The month names of the S1-02 fixtures (R8); other spellings are unverified until S1-23.
const MONTHS = [
  "ינואר",
  "פברואר",
  "מרץ",
  "אפריל",
  "מאי",
  "יוני",
  "יולי",
  "אוגוסט",
  "ספטמבר",
  "אוקטובר",
  "נובמבר",
  "דצמבר",
];
const CHARGE_LINE = /^לחיוב ב-(\d{2})\.(\d{2})$/;

export const COLUMNS = 8;
export const COL = {
  date: 0,
  merchant: 1,
  c: 2,
  d: 3,
  e: 4,
  f: 5,
  voucher: 6,
  details: 7,
} as const;

/** Strips Unicode direction marks, then trims (TEMPLATE.md §1). */
export function clean(text: string): string {
  return text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim();
}

export interface Sheet {
  ws: XLSX.WorkSheet;
  lastRow: number;
}

export function cellAt(sheet: Sheet, row: number, col: number): XLSX.CellObject | undefined {
  return sheet.ws[XLSX.utils.encode_cell({ r: row - 1, c: col })] as XLSX.CellObject | undefined;
}

/** Cleaned text of a cell; a missing cell and "" are the same (TEMPLATE.md §1). */
export function textAt(sheet: Sheet, row: number, col: number): string {
  const cell = cellAt(sheet, row, col);
  return cell?.v === undefined || cell.v === null ? "" : clean(String(cell.v));
}

/** Stored text of a cell: trimmed only, direction marks kept (Spec 02 R10). */
export function trimmedAt(sheet: Sheet, row: number, col: number): string {
  const cell = cellAt(sheet, row, col);
  return cell?.v === undefined || cell.v === null ? "" : String(cell.v).trim();
}

export function isRealDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export const iso = (year: number, month: number, day: number): string =>
  `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

const unreadable = (): ImportFileError => new ImportFileError("IMPORT_FILE_UNREADABLE");
const unsupported = (): ImportFileError => new ImportFileError("IMPORT_UNSUPPORTED_TEMPLATE");

export interface Opened {
  sheet: Sheet;
  headerRows: number[];
}

/** Steps 1-3 of ADR-0021 §1 (magic bytes, readable workbook, template) with ADR-0029 §2. */
export function openWorkbook(file: Buffer): Opened {
  if (!isZip(file)) throw unsupported();
  const rejection = zipRejection(file);
  if (rejection !== undefined) throw new ImportFileError(rejection);

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(file, {
      type: "buffer",
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      cellDates: false,
      bookVBA: false,
      sheetStubs: false,
      cellText: false,
      // Excel's maximum. Never lower: later rows would be dropped without an error.
      sheetRows: 1_048_576,
    });
  } catch {
    throw unreadable(); // the library message is never returned or logged (ADR-0020 §2)
  }
  if (wb.SheetNames.every((name) => wb.Sheets[name] === undefined)) throw unreadable();

  const name = wb.SheetNames.find((n) => clean(n) === SHEET_NAME);
  const ws = name === undefined ? undefined : wb.Sheets[name];
  if (ws === undefined) throw unsupported();
  const ref = ws["!ref"];
  const sheet: Sheet = {
    ws,
    lastRow: ref === undefined ? 0 : XLSX.utils.decode_range(ref).e.r + 1,
  };

  const headerRows: number[] = [];
  for (let r = 1; r <= sheet.lastRow; r++) {
    if (HEADERS.every((h, c) => textAt(sheet, r, c) === h)) headerRows.push(r);
  }
  if (headerRows.length === 0) throw unsupported();
  return { sheet, headerRows };
}

export interface Section {
  /** Transaction rows: first..last, inclusive (the total row, when present, ends them). */
  first: number;
  last: number;
}

export interface FileInfo {
  chargeDate: string;
  sections: Section[];
}

const isTotalRow = (sheet: Sheet, row: number): boolean =>
  textAt(sheet, row, COL.merchant).startsWith('סה"כ');

/** Step 4 of ADR-0021 §1 (ADR-0018 §2, Spec 02 AC-02.26/.27): C2, H6 and the later sections. */
export function readFileInfo({ sheet, headerRows }: Opened): FileInfo {
  const c2 = /^(\S+)\s+(\d{4})$/.exec(textAt(sheet, 2, COL.c));
  const month = MONTHS.indexOf(c2?.[1] ?? "") + 1;
  if (c2 === null || month === 0) throw unreadable();
  const year = Number(c2[2]);

  const charge = (text: string): { day: number; month: number } => {
    const m = CHARGE_LINE.exec(text);
    if (m === null) throw unreadable();
    const [day, mm] = [Number(m[1]), Number(m[2])];
    if (!isRealDate(year, mm, day)) throw unreadable();
    return { day, month: mm };
  };
  const first = charge(textAt(sheet, 6, COL.details));
  if (first.month !== month) throw unreadable();

  const sections: Section[] = [];
  let previousEnd = 0;
  headerRows.forEach((header, i) => {
    if (i > 0) {
      // a later section needs its own charge-date line (assumed layout, column H), R9
      let line = "";
      for (let r = previousEnd + 1; r < header && line === ""; r++) {
        if (CHARGE_LINE.test(textAt(sheet, r, COL.details))) line = textAt(sheet, r, COL.details);
      }
      const own = charge(line);
      if (own.day !== first.day || own.month !== first.month) throw unreadable();
    }
    let end = header + 1;
    while (end <= sheet.lastRow && !isTotalRow(sheet, end) && !headerRows.includes(end)) end++;
    sections.push({ first: header + 1, last: end - 1 });
    previousEnd = end;
  });
  return { chargeDate: iso(year, first.month, first.day), sections };
}
