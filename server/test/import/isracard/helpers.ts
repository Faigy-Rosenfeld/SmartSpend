// Test helpers for the Isracard parser tests (S1-10, R13): in-memory workbooks built with the same
// xlsx package, and a tiny stored-ZIP writer. Every value is invented (ADR-0003).

import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import * as XLSX from "xlsx";

export type V = string | number;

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
export const TOTAL_LABEL = 'סה"כ לחיוב החודש בכרטיס בש"ח';
const blank = (): V[] => Array.from({ length: 8 }, () => "");

/** A transaction row: C = E unless overridden, D = F = ₪. */
export function tx(
  date: V,
  merchant: V,
  c: V,
  o: { e?: V; d?: V; f?: V; voucher?: V; h?: V } = {},
): V[] {
  return [date, merchant, c, o.d ?? "₪", o.e ?? c, o.f ?? "₪", o.voucher ?? "", o.h ?? ""];
}

export const totalRow = (e: V): V[] => ["", TOTAL_LABEL, "", "", e, "₪", "", ""];

export interface BookOptions {
  sheetName?: string;
  c2?: string;
  h6?: string;
  headers?: string[];
  rows?: V[][];
  /** The total row's E cell; `null` = no total row. */
  total?: V | null;
  /** Rows written after the first total row (for example a second section). */
  after?: V[][];
}

export const FIRST_ROW = 11; // worksheet row of the first transaction row

export function workbookBuffer(o: BookOptions = {}): Buffer {
  const at = (col: number, v: V): V[] => {
    const r = blank();
    r[col] = v;
    return r;
  };
  const rows: V[][] = [
    blank(),
    blank(), // row 2, set below
    blank(),
    blank(),
    at(0, "‫כרטיס לדוגמה - 0000‬"),
    at(7, o.h6 ?? "לחיוב ב-15.01"),
    blank(),
    blank(),
    at(0, "עסקאות למועד חיוב"),
    o.headers ?? HEADERS,
    ...(o.rows ?? []),
  ];
  rows[1] = ["פירוט עסקאות", "", o.c2 ?? "ינואר 2000", "", "", "", "", ""];
  if (o.total !== null) rows.push(totalRow(o.total ?? 0));
  rows.push(...(o.after ?? []), blank(), at(0, "תנאים משפטיים"));
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, o.sheetName ?? "פירוט עסקאות");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

/** A second section in the assumed layout of generate.ts: header, optional charge line, rows, total. */
export function secondSection(chargeLine: string | null, rows: V[][], total: V): V[][] {
  const line = blank();
  if (chargeLine !== null) line[7] = chargeLine;
  const header = blank();
  header[0] = "עסקאות למועד חיוב";
  return [
    blank(),
    header,
    ...(chargeLine === null ? [] : [line]),
    HEADERS,
    ...rows,
    totalRow(total),
  ];
}

/** A ZIP archive with stored (uncompressed) entries. */
export function zip(entries: Record<string, string>): Buffer {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBytes = Buffer.from(name, "utf8");
    const data = Buffer.from(content, "utf8");
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(33, 12); // date 1980-01-01
    head.writeUInt32LE(crc32(data), 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(nameBytes.length, 26);
    const entry = Buffer.concat([head, nameBytes, data]);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(33, 14);
    dir.writeUInt32LE(crc32(data), 16);
    dir.writeUInt32LE(data.length, 20);
    dir.writeUInt32LE(data.length, 24);
    dir.writeUInt16LE(nameBytes.length, 28);
    dir.writeUInt32LE(offset, 42);
    local.push(entry);
    central.push(Buffer.concat([dir, nameBytes]));
    offset += entry.length;
  }
  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, centralBytes, end]);
}

const fixturesDir = new URL("../../fixtures/isracard/", import.meta.url);
export const fixtureBytes = (scenario: string): Buffer =>
  readFileSync(new URL(`${scenario}.xlsx`, fixturesDir));
export const expectedOf = (scenario: string): unknown =>
  JSON.parse(readFileSync(new URL(`${scenario}.expected.json`, fixturesDir), "utf8"));
