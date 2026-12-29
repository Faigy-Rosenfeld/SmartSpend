// S1-47 acceptance criterion 26: an import whose distinct business names are very large in total is
// uploaded and confirmed. Every name and value is synthetic (ADR-0003).

import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { MAX_FILE_BYTES } from "../../src/import/upload.js";
import { tx, workbookBuffer } from "../import/isracard/helpers.js";
import { useImportsApp } from "./helpers.js";

const setup = useImportsApp();

const ROWS = 1_000;
// ADR-0029 §4 allows 5,000,000 characters for every text of the parser's answer. 64 characters per
// row are left for dates, voucher and currency, so the names stay inside that limit.
const NAME_LENGTH = 5_000 - 64;

const names = Array.from({ length: ROWS }, (_, i) =>
  String.fromCodePoint(0x4e00 + i).padEnd(NAME_LENGTH, "字"),
);

// The shared builder stores its entries uncompressed; compressed, the file is inside the 5 MB limit.
const compressed = (file: Buffer): Buffer =>
  XLSX.write(XLSX.read(file, { type: "buffer" }), {
    type: "buffer",
    bookType: "xlsx",
    compression: true,
  }) as Buffer;

describe("S1-47 AC26 very large distinct business names", () => {
  it("uploads with 201, then confirms with 200 and imports every row", async () => {
    const { first, createSource, upload, commit, transactions, owner } = await setup();
    const file = compressed(
      workbookBuffer({
        rows: names.map((name, n) => tx("02.01.00", name, 5, { voucher: `${n + 1}` })),
      }),
    );
    expect(file.length).toBeLessThan(MAX_FILE_BYTES);
    expect(Buffer.byteLength(names.join(""))).toBe(ROWS * NAME_LENGTH * 3);

    const preview = await upload(first, await createSource(first), file);
    expect(preview.status).toBe(201);
    expect(preview.body.counts).toMatchObject({ totalRows: ROWS, accepted: ROWS });

    const committed = await commit(first, preview.body.id);
    expect(committed.status).toBe(200);
    expect(committed.body.counts).toMatchObject({ accepted: ROWS, imported: ROWS });

    const stored = await transactions.find({ userId: owner(first) }).toArray();
    expect(stored).toHaveLength(ROWS);
    const descriptions = stored.map((row) => String(row["description"])).sort();
    expect(descriptions.every((value, i) => value === names[i])).toBe(true);
  }, 120_000);
});
