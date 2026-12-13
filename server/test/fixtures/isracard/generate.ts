// Synthetic Isracard fixture generator (S1-02, ADR-0020 §4, ADR-0003, ADR-0014).
//
// Source of truth for every Excel fixture in this folder. Run it with
//   npm run fixtures:isracard -w server
// It builds every workbook from invented literals below (it never reads an input file) and writes
// `<scenario>.xlsx` next to this file. The `<scenario>.expected.json` files are written by hand from
// the spec and the ADRs; this script never writes or reads them.
//
// Layout: see TEMPLATE.md in this folder. Every value here is invented (card digits are the `0000`
// placeholder, names, merchants, vouchers and amounts are made up).
//
// Run without any extra package: Node strips the TypeScript types (`--experimental-strip-types`),
// so this file uses only erasable TypeScript syntax and no relative imports.

import * as XLSX from "xlsx";
import { mkdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface FixtureFile {
  /** File name, lowercase kebab-case scenario name + extension (ADR-0014). */
  name: string;
  /** `xlsx` = compared cell by cell, `binary` = compared byte for byte (ADR-0020 §4). */
  kind: "xlsx" | "binary";
  data: Buffer;
}

const AMOUNT_FORMAT = "#,##0.00";
const SHEET_NAME = "פירוט עסקאות";
const HEADERS = [
  "תאריך רכישה",
  "שם בית עסק",
  "סכום עסקה",
  "מטבע עסקה",
  "סכום חיוב",
  "מטבע חיוב",
  "מס' שובר",
  "פירוט נוסף",
];
const SECTION_HEADER = "עסקאות למועד חיוב";
const TOTAL_LABEL = 'סה"כ לחיוב החודש בכרטיס בש"ח';
const LEGAL_NOTES = "תנאים משפטיים\nטקסט לדוגמה בלבד, ללא משמעות.";
const FOREIGN_SITE = 'אתר חו"ל';
const SHEKEL = "₪";
// Unicode right-to-left embedding marks that wrap the card line in a real export (TEMPLATE.md §1).
const RLE = "‫";
const PDF = "‬";
// Invented card line and cardholder: `0000` placeholder digits, invented name.
const CARD_LINE = `${RLE}כרטיס לדוגמה - 0000${PDF}`;
const CARDHOLDER = "על שם ישראלה לדוגמה";

type Cell = XLSX.CellObject;
type Line = Cell[];

const s = (v: string): Cell => ({ t: "s", v });
const n = (v: number): Cell => ({ t: "n", v, z: AMOUNT_FORMAT });
const amount = (v: number | string): Cell => (typeof v === "number" ? n(v) : s(v));

interface TxRow {
  /** Column A, text `DD.MM.YY`. */
  date: string;
  /** Column B. */
  merchant: string;
  /** Column C (transaction amount). */
  c: number | string;
  /** Column D (transaction currency). */
  d: string;
  /** Column E (charged amount). */
  e: number | string;
  /** Column F (charged currency). */
  f: string;
  /** Column G, text; `""` when the row has no voucher. */
  voucher: string;
  /** Column H. */
  h: string;
}

/** A regular row: C = E, D = F = ₪. Overrides change single columns. */
function tx(
  date: string,
  merchant: string,
  value: number | string,
  voucher = "",
  overrides: Partial<TxRow> = {},
): TxRow {
  return { date, merchant, c: value, d: SHEKEL, e: value, f: SHEKEL, voucher, h: "", ...overrides };
}

function blank(): Line {
  return Array.from({ length: 8 }, () => s(""));
}

function line(cells: Record<number, Cell>): Line {
  const row = blank();
  for (const [col, cell] of Object.entries(cells)) row[Number(col)] = cell;
  return row;
}

function money(value: number): string {
  return `${SHEKEL} ${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

interface Layout {
  lines: Line[];
  merges: string[];
}

interface MonthOptions {
  /** Cell C2, `<Hebrew month name> <YYYY>`; `""` = missing. */
  c2: string;
  /** Cell H6, `לחיוב ב-DD.MM`; `""` = missing. */
  h6: string;
  txs: TxRow[];
  /** The total row's E cell (a number), also written as text in H5. */
  total: number;
  /** An optional second section (assumed layout, see TEMPLATE.md §2 and ADR-0018 §2). */
  second?: {
    /** Charge-date line of the second section (its H cell); `null` = no charge-date line. */
    chargeLine: string | null;
    txs: TxRow[];
    total: number;
  };
}

function txLine(t: TxRow): Line {
  return line({
    0: s(t.date),
    1: s(t.merchant),
    2: amount(t.c),
    3: s(t.d),
    4: amount(t.e),
    5: s(t.f),
    6: s(t.voucher),
    7: s(t.h),
  });
}

/** One monthly Isracard export, rows from top to bottom as in TEMPLATE.md §2. */
function isracardLayout(o: MonthOptions): Layout {
  const lines: Line[] = [];
  const merges: string[] = [];
  const add = (l: Line): number => lines.push(l); // returns the 1-based row number

  add(blank()); // row 1
  merges.push(`A${add(line({ 0: s(SHEET_NAME), 2: s(o.c2) }))}:B${lines.length}`); // row 2
  add(blank());
  add(blank());
  merges.push(`A${add(line({ 0: s(CARD_LINE), 7: s(money(o.total)) }))}:E${lines.length}`); // row 5
  merges.push(`A${add(line({ 0: s(CARDHOLDER), 7: s(o.h6) }))}:B${lines.length}`); // row 6
  add(blank()); // row 7 spacer
  add(blank());
  merges.push(`A${add(line({ 0: s(SECTION_HEADER) }))}:H${lines.length}`); // row 9
  add(HEADERS.map(s)); // row 10
  for (const t of o.txs) add(txLine(t));
  merges.push(
    `B${add(line({ 1: s(TOTAL_LABEL), 4: n(o.total), 5: s(SHEKEL) }))}:C${lines.length}`,
  );

  if (o.second) {
    add(blank());
    merges.push(`A${add(line({ 0: s(SECTION_HEADER) }))}:H${lines.length}`);
    if (o.second.chargeLine !== null) add(line({ 7: s(o.second.chargeLine) }));
    add(HEADERS.map(s));
    for (const t of o.second.txs) add(txLine(t));
    merges.push(
      `B${add(line({ 1: s(TOTAL_LABEL), 4: n(o.second.total), 5: s(SHEKEL) }))}:C${lines.length}`,
    );
  }

  add(blank());
  add(blank());
  merges.push(`A${add(line({ 0: s(LEGAL_NOTES) }))}:H${lines.length}`);
  return { lines, merges };
}

function toWorkbook(sheetName: string, layout: Layout, width = 8): XLSX.WorkBook {
  const ws: XLSX.WorkSheet = {};
  layout.lines.forEach((cells, r) => {
    cells.slice(0, width).forEach((cell, c) => {
      ws[XLSX.utils.encode_cell({ r, c })] = cell;
    });
  });
  ws["!ref"] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: layout.lines.length - 1, c: width - 1 },
  });
  if (layout.merges.length > 0) ws["!merges"] = layout.merges.map((m) => XLSX.utils.decode_range(m));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  // A fixed creation date keeps the written file the same on every run.
  const fixed = new Date(Date.UTC(2000, 0, 1));
  wb.Props = { Title: "Synthetic fixture", CreatedDate: fixed, ModifiedDate: fixed };
  return wb;
}

function xlsxBuffer(wb: XLSX.WorkBook): Buffer {
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

function month(o: MonthOptions): Buffer {
  return xlsxBuffer(toWorkbook(SHEET_NAME, isracardLayout(o)));
}

const JAN_2000 = { c2: "ינואר 2000", h6: "לחיוב ב-15.01" };

// ---------------------------------------------------------------------------------------------
// Scenario data (every value invented)
// ---------------------------------------------------------------------------------------------

const NORMAL_MONTH: MonthOptions = {
  ...JAN_2000,
  txs: [
    tx("02.01.00", "חנות לדוגמה", 50, "310250111"),
    tx("03.01.00", "סופר דוגמה", 123.45, "310250112"),
    tx("05.01.00", "קפה לדוגמה", 18.9, "310250113"),
    tx("09.01.00", "מסעדת דוגמה", 210, "310250114"),
    tx("12.01.00", "EXAMPLE FUEL", 250.5, "310250115"),
  ],
  total: 652.85,
};

// A purchase in 3 installments, one voucher, charged in three consecutive months (ADR-0018 §1).
const INSTALLMENT_VOUCHER = "350250201";
function installmentRow(number: number, last = false): TxRow {
  return tx("28.12.00", "חנות תשלומים לדוגמה", 300, INSTALLMENT_VOUCHER, {
    e: 100,
    h: `תשלום ${number} מתוך 3${last ? "\nתשלום אחרון" : ""}`,
  });
}
const INSTALLMENT_MONTH_1: MonthOptions = {
  c2: "ינואר 2001",
  h6: "לחיוב ב-15.01",
  txs: [installmentRow(1), tx("03.01.01", "סופר דוגמה", 64.9, "350250202")],
  total: 164.9,
};
const INSTALLMENT_MONTH_2: MonthOptions = {
  c2: "פברואר 2001",
  h6: "לחיוב ב-15.02",
  txs: [installmentRow(2), tx("05.02.01", "קפה לדוגמה", 31, "350250203")],
  total: 131,
};
const INSTALLMENT_MONTH_3: MonthOptions = {
  c2: "מרץ 2001",
  h6: "לחיוב ב-15.03",
  txs: [installmentRow(3, true), tx("09.03.01", "חנות לדוגמה", 48.75, "350250204")],
  total: 148.75,
};

const REJECTED_BASE_TXS = [
  tx("04.01.00", "חנות לדוגמה", 40, "370250101"),
  tx("06.01.00", "קפה לדוגמה", 22.5, "370250102"),
];
const REJECTED_BASE_TOTAL = 62.5;
const SECOND_SECTION_TXS = [tx("08.01.00", "סופר דוגמה", 30, "370250103")];

function otherCompany(): Buffer {
  const layout: Layout = {
    lines: [
      ["Date", "Merchant", "Amount", "Currency"].map(s),
      [s("2000-01-02"), s("Example Store"), n(50), s("USD")],
      [s("2000-01-03"), s("Example Market"), n(12.3), s("USD")],
    ],
    merges: [],
  };
  return xlsxBuffer(toWorkbook("Transactions", layout, 4));
}

function corrupted(): Buffer {
  // The ZIP signature followed by bytes that are not a valid archive: passes a magic-byte check
  // and fails when the workbook is read.
  return Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x03, 0x04]),
    Buffer.from("corrupted synthetic fixture, not a valid archive", "utf8"),
  ]);
}

export function buildFixtures(): FixtureFile[] {
  const x = (name: string, data: Buffer): FixtureFile => ({ name: `${name}.xlsx`, kind: "xlsx", data });
  return [
    // Valid files
    x("normal-month", month(NORMAL_MONTH)),
    x(
      "domestic-and-foreign",
      month({
        ...JAN_2000,
        txs: [
          tx("02.01.00", "סופר דוגמה", 80, "320250111"),
          tx("04.01.00", "PAYPAL *EXAMPLESHOP", 36.9, "320250112", { h: FOREIGN_SITE }),
          tx("06.01.00", "חנות לדוגמה", 15.5, "320250113"),
          tx("08.01.00", "EXAMPLE-STREAM.COM", 29.9, "320250114", { h: FOREIGN_SITE }),
        ],
        total: 162.3,
      }),
    ),
    // Assumed format until S1-23 verifies it: a refund is a negative amount in C and E.
    x(
      "refund",
      month({
        ...JAN_2000,
        txs: [
          tx("03.01.00", "חנות לדוגמה", 120, "330250111"),
          tx("07.01.00", "קפה לדוגמה", 22, "330250112"),
          tx("10.01.00", "חנות לדוגמה", -45.5, "330250113"),
        ],
        total: 96.5,
      }),
    ),
    // Assumed format until S1-23 verifies it: another currency symbol in D and F.
    x(
      "non-ils-charge",
      month({
        ...JAN_2000,
        txs: [
          tx("02.01.00", "סופר דוגמה", 60, "380250111"),
          tx("05.01.00", "EXAMPLE ABROAD SHOP", 20, "380250112", { d: "$", f: "$" }),
          tx("08.01.00", "קפה לדוגמה", 14.5, "380250113"),
        ],
        total: 74.5,
      }),
    ),
    // Assumed format until S1-23 verifies it (ADR-0022): charged in ILS (F = ₪) while D holds $, € or
    // an invented unknown symbol (¤, not in the ADR-0022 table).
    x(
      "foreign-currency",
      month({
        ...JAN_2000,
        txs: [
          tx("02.01.00", "סופר דוגמה", 45, "430250111"),
          tx("04.01.00", "EXAMPLE ABROAD SHOP", 20, "430250112", { d: "$", e: 72.5, h: FOREIGN_SITE }),
          tx("06.01.00", "EXAMPLE EURO SHOP", 15.5, "430250113", { d: "€", e: 60.25, h: FOREIGN_SITE }),
          tx("08.01.00", "EXAMPLE OTHER SHOP", 10, "430250114", { d: "¤", e: 36, h: FOREIGN_SITE }),
        ],
        total: 213.75,
      }),
    ),
    x(
      "identical-rows",
      month({
        ...JAN_2000,
        txs: [
          tx("04.01.00", "קפה לדוגמה", 12),
          tx("04.01.00", "קפה לדוגמה", 12),
          tx("06.01.00", "סופר דוגמה", 75.2, "340250113"),
        ],
        total: 99.2,
      }),
    ),
    // The same content as normal-month: an exact re-import.
    x("normal-month-reimport", month(NORMAL_MONTH)),
    x("installment-month-1", month(INSTALLMENT_MONTH_1)),
    x("installment-month-2", month(INSTALLMENT_MONTH_2)),
    x("installment-month-3", month(INSTALLMENT_MONTH_3)),
    // The same content as installment-month-2: a re-import of one month of the series.
    x("installment-month-2-reimport", month(INSTALLMENT_MONTH_2)),
    x(
      "installment-invalid",
      month({
        ...JAN_2000,
        txs: [
          tx("03.01.00", "חנות לדוגמה", 40, "390250111"),
          tx("05.01.00", "חנות תשלומים לדוגמה", 300, "390250112", {
            e: 100,
            h: "תשלום 4 מתוך 3",
          }),
          tx("08.01.00", "קפה לדוגמה", 20, "390250113"),
        ],
        // The rejected row's E (100) is an ILS number, so the total includes it (owner decision
        // 2026-12-11, TEMPLATE.md §2, ADR-0018 §6): 40 + 100 + 20.
        total: 160,
      }),
    ),
    x(
      "waived-fee",
      month({
        ...JAN_2000,
        txs: [
          tx("03.01.00", "חנות לדוגמה", 85, "360250111"),
          tx("03.01.00", "דמי כרטיס לדוגמה", 10, "360250112", { e: 0, h: "הנחה ₪10.00 " }),
          tx("07.01.00", "קפה לדוגמה", 16, "360250113"),
        ],
        total: 101,
      }),
    ),
    x(
      "amount-precision",
      month({
        ...JAN_2000,
        txs: [
          tx("02.01.00", "פריט לדוגמה א", 12.3, "410250111"),
          tx("03.01.00", "פריט לדוגמה ב", 0.1, "410250112"),
          tx("04.01.00", "פריט לדוגמה ג", 50, "410250113"),
          tx("05.01.00", "פריט לדוגמה ד", 0.125, "410250114"),
          tx("06.01.00", "פריט לדוגמה ה", -0.125, "410250115"),
          tx("07.01.00", "פריט לדוגמה ו", 12.345, "410250116"),
          tx("08.01.00", "פריט לדוגמה ז", "1,234.50", "410250117"),
        ],
        total: 1309.25,
      }),
    ),
    x(
      "amount-invalid-text",
      month({
        ...JAN_2000,
        txs: [
          tx("02.01.00", "חנות לדוגמה", 30, "420250111"),
          tx("03.01.00", "פריט לדוגמה", "n/a", "420250112"),
          tx("04.01.00", "קפה לדוגמה", 25, "420250113"),
        ],
        total: 55,
      }),
    ),
    // Files rejected as a whole (IMPORT_FILE_UNREADABLE, ADR-0018 §2)
    x(
      "rejected-missing-h6",
      month({ c2: JAN_2000.c2, h6: "", txs: REJECTED_BASE_TXS, total: REJECTED_BASE_TOTAL }),
    ),
    x(
      "rejected-missing-c2",
      month({ c2: "", h6: JAN_2000.h6, txs: REJECTED_BASE_TXS, total: REJECTED_BASE_TOTAL }),
    ),
    x(
      "rejected-month-mismatch",
      month({
        c2: JAN_2000.c2,
        h6: "לחיוב ב-15.02",
        txs: REJECTED_BASE_TXS,
        total: REJECTED_BASE_TOTAL,
      }),
    ),
    // Assumed layout of a second section until S1-23 (TEMPLATE.md §2): section header, an optional
    // charge-date line (text in column H), the column header row, rows and a total row.
    x(
      "rejected-two-sections-different-charge-dates",
      month({
        ...JAN_2000,
        txs: REJECTED_BASE_TXS,
        total: REJECTED_BASE_TOTAL,
        second: { chargeLine: "לחיוב ב-15.02", txs: SECOND_SECTION_TXS, total: 30 },
      }),
    ),
    x(
      "rejected-second-section-no-charge-date",
      month({
        ...JAN_2000,
        txs: REJECTED_BASE_TXS,
        total: REJECTED_BASE_TOTAL,
        second: { chargeLine: null, txs: SECOND_SECTION_TXS, total: 30 },
      }),
    ),
    // Files rejected by the template check or because they cannot be read
    x("other-company", otherCompany()),
    { name: "corrupted-file.xlsx", kind: "binary", data: corrupted() },
  ];
}

/** Writes every fixture next to this file. Runs only when this file is started directly. */
function main(): void {
  const dir = dirname(fileURLToPath(import.meta.url));
  mkdirSync(dir, { recursive: true });
  for (const fixture of buildFixtures()) {
    writeFileSync(join(dir, fixture.name), fixture.data);
    console.log(`wrote ${fixture.name} (${fixture.data.length} bytes)`);
  }
}

/** True when this file is the script node was started with (robust to drive-letter case and symlinks). */
function isMain(): boolean {
  const entry = process.argv[1];
  if (entry === undefined) return false;
  try {
    const self = realpathSync(fileURLToPath(import.meta.url));
    return pathToFileURL(realpathSync(entry)).href === pathToFileURL(self).href;
  } catch {
    return false;
  }
}

if (isMain()) {
  main();
}
