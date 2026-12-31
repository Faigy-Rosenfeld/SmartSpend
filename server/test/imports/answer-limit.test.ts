// ADR-0029 §4 (limit on the parser's answer) through POST /api/v1/imports: §7 tests 22 to 24.
// Every file, name and value is synthetic and built here (ADR-0003).

import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { MAX_FILE_BYTES } from "../../src/import/upload.js";
import { validatesAgainst } from "../helpers/contract.js";
import { tx, workbookBuffer, type V } from "../import/isracard/helpers.js";
import { buildZip, entriesOf } from "../import/isracard/zip-builder.js";
import { useImportsApp } from "./helpers.js";

const setup = useImportsApp();

const LIMIT = 5_000_000;
const PLACEHOLDER = "SHARED-TEXT";

const compressed = (file: Buffer, bookSST = false): Buffer =>
  XLSX.write(XLSX.read(file, { type: "buffer" }), {
    type: "buffer",
    bookType: "xlsx",
    compression: true,
    bookSST,
  }) as Buffer;

/** A file in which every `PLACEHOLDER` cell holds `text`, stored once as a shared string. */
function withSharedText(rows: V[][], text: string): Buffer {
  const entries = entriesOf(compressed(workbookBuffer({ rows }), true)).map((entry) =>
    entry.name === "xl/sharedStrings.xml"
      ? { ...entry, data: entry.data.toString("utf8").replace(PLACEHOLDER, text) }
      : entry,
  );
  return buildZip(entries);
}

async function send(file: Buffer) {
  expect(file.length).toBeLessThan(MAX_FILE_BYTES);
  const harness = await setup();
  const { first, createSource, upload } = harness;
  const sourceId = await createSource(first);
  const response = await upload(first, sourceId, file);
  return { ...harness, sourceId, response };
}

async function expectRejected(file: Buffer, code: string) {
  const result = await send(file);
  const { response, imports, rows } = result;
  expect(response.status).toBe(422);
  expect(response.body).toMatchObject({ code, details: [] });
  expect(validatesAgainst("Error", response.body)).toBe(true);
  expect(await imports.countDocuments()).toBe(0);
  expect(await rows.countDocuments()).toBe(0);
  return result;
}

// A file with every kind of text in the answer. Each accepted row has two dates of 10 characters,
// a currency of 3, a name and a voucher number; the foreign row also has an original currency.
const NAMED_ROWS = 200;
const DATE_AND_CURRENCY = 10 + 10 + 3;
const vouchers = Array.from({ length: NAMED_ROWS }, (_, n) => `${n + 1}`);
const ORIGINAL_CURRENCY = "USD";
const REJECTION = "ROW_NON_ILS_CHARGE";
const CHARGE_DATE = 10;

const otherText =
  CHARGE_DATE +
  NAMED_ROWS * DATE_AND_CURRENCY +
  vouchers.join("").length +
  ORIGINAL_CURRENCY.length +
  REJECTION.length;

/** Distinct names that bring the whole answer to exactly the limit. */
function namesFillingTheLimit(): string[] {
  const total = LIMIT - otherText;
  const each = Math.floor(total / NAMED_ROWS);
  return Array.from({ length: NAMED_ROWS }, (_, n) => {
    const length = n === 0 ? total - each * (NAMED_ROWS - 1) : each;
    return `name-${n}-`.padEnd(length, "x");
  });
}

function fileOf(names: string[], references: string[]): Buffer {
  const accepted = names.map((name, n) =>
    tx("02.01.00", name, 5, { voucher: references[n] ?? "", ...(n === 0 ? { d: "$" } : {}) }),
  );
  const rejected = tx("02.01.00", "rejected", 5, { f: "$" });
  return compressed(workbookBuffer({ rows: [...accepted, rejected] }));
}

describe("the limit of 5,000,000 characters on the parser's answer", () => {
  it("accepts an answer of exactly the limit and stores every text in full", async () => {
    const names = namesFillingTheLimit();
    expect(otherText + names.join("").length).toBe(LIMIT);

    const { response, rows } = await send(fileOf(names, vouchers));

    expect(response.status).toBe(201);
    expect(response.body.counts).toMatchObject({ accepted: NAMED_ROWS, rejected: 1 });
    expect(response.body.rejectedRows).toMatchObject([{ reason: REJECTION }]);
    const stored = await rows.find().sort({ rowNumber: 1 }).toArray();
    expect(stored).toHaveLength(NAMED_ROWS);
    expect(stored.every((row, n) => row["description"] === names[n])).toBe(true);
    expect(stored.map((row) => row["reference"] as unknown)).toEqual(vouchers);
    expect(stored[0]?.["originalCurrency"]).toBe(ORIGINAL_CURRENCY);
  }, 60_000);

  // The one extra character is in a voucher number, and the names are those of the accepted file:
  // every kind of text is part of the total.
  it("rejects an answer of one character over the limit", async () => {
    const longer = vouchers.map((voucher, n) => (n === 1 ? `${voucher}0` : voucher));

    await expectRejected(fileOf(namesFillingTheLimit(), longer), "IMPORT_FILE_UNREADABLE");
  }, 60_000);

  it.each([
    ["merchant name", tx("02.01.00", PLACEHOLDER, 5, { voucher: "1" })],
    ["voucher number", tx("02.01.00", "name", 5, { voucher: PLACEHOLDER })],
  ])(
    "rejects a file whose text exceeds the limit (%s), and answers the next request",
    async (_field, row) => {
      const file = withSharedText(
        Array.from({ length: 9_900 }, () => row),
        "x".repeat(100_000),
      );

      const { first, sourceId, upload } = await expectRejected(file, "IMPORT_FILE_UNREADABLE");

      const next = await upload(first, sourceId, workbookBuffer({ rows: [row] }));
      expect(next.status).toBe(201);
    },
    60_000,
  );

  it("reports a file over both limits as one with too many rows", async () => {
    const row = tx("02.01.00", PLACEHOLDER, 5);
    const file = withSharedText(
      Array.from({ length: 10_001 }, () => row),
      "x".repeat(5_000),
    );

    await expectRejected(file, "IMPORT_TOO_MANY_ROWS");
  }, 60_000);
});
