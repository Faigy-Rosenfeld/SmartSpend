// Synthetic files of ADR-0029 §7 for the parser process, built in the test (ADR-0003).

import * as XLSX from "xlsx";
import { tx, workbookBuffer, type V } from "./isracard/helpers.js";
import { buildZip, entriesOf, exportEntries, type ZipEntry } from "./isracard/zip-builder.js";

const SHEET = "xl/worksheets/sheet1.xml";

function withSheetLink(entries: ZipEntry[]): ZipEntry[] {
  const link = '<hyperlinks><hyperlink ref="A1:XFD1048576" location="A1"/></hyperlinks>';
  return entries.map((entry) =>
    entry.name === SHEET
      ? { ...entry, data: String(entry.data).replace("</sheetData>", `</sheetData>${link}`) }
      : entry,
  );
}

/** ADR-0029 §7 #14. */
export const file14 = (): Buffer => buildZip(withSheetLink(exportEntries()));

/** ADR-0029 §7 #15. */
export function file15(): Buffer {
  const comment = '<comment ref="A1" authorId="0"><text><t>invented</t></text></comment>';
  const comments =
    '<comments xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<authors><author>invented</author></authors><commentList>${comment.repeat(33_000)}` +
    "</commentList></comments>";
  const type = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments";
  const name = (n: number): string =>
    [..."comments"].map((c, i) => ((n >> i) & 1 ? c.toUpperCase() : c)).join("");
  const relations = Array.from(
    { length: 20 },
    (_, n) => `<Relationship Id="rId${n + 1}" Type="${type}" Target="../${name(n)}1.xml"/>`,
  ).join("");
  return buildZip([
    ...exportEntries(),
    { name: "xl/comments1.xml", data: comments },
    {
      name: "xl/worksheets/_rels/sheet1.xml.rels",
      data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relations}</Relationships>`,
    },
  ]);
}

/** ADR-0029 §7 #21. */
export function file21(): Buffer {
  const rows = Array.from({ length: 12_000 }, (_, n) =>
    tx("02.01.00", "name", 5, { voucher: `${n + 1}` }),
  );
  return buildZip(withSheetLink(entriesOf(workbookBuffer({ rows }))));
}

const ROWS = 9_900;

/**
 * ADR-0029 §7 #22: every row is `row`, and its `SHARED-TEXT` cell holds one text of 100,000
 * characters, stored once in the file.
 */
export function file22(row: V[]): Buffer {
  const book = workbookBuffer({ rows: Array.from({ length: ROWS }, () => row) });
  const shared = XLSX.write(XLSX.read(book, { type: "buffer" }), {
    type: "buffer",
    bookType: "xlsx",
    compression: true,
    bookSST: true,
  }) as Buffer;
  return buildZip(
    entriesOf(shared).map((entry) =>
      entry.name === "xl/sharedStrings.xml"
        ? {
            ...entry,
            data: entry.data.toString("utf8").replace("SHARED-TEXT", "x".repeat(100_000)),
          }
        : entry,
    ),
  );
}
