# ADR-0029 — Excel Upload: Unpacked-Size Limit, SheetJS Read Options and Parser Memory

- **Status:** Proposed
- **Date:** 2026-12-25
- **Resolves:** ADR-0026 §"Known gaps" (decompressed size, SheetJS read options, parser memory). **Refines** ADR-0020 §2 (adds read options, changes none of its values) and ADR-0007 §Limits. The 5 MB (5,000,000 bytes) upload limit of ADR-0026 is **unchanged**.

## Context
An `.xlsx` file is a ZIP archive. ADR-0026 limits the uploaded bytes, but nothing limits what they unpack to. The 10,000-row limit (ADR-0007) is checked only after `XLSX.read` has returned.

What the installed SheetJS CE 0.20.3 does (read in `node_modules/xlsx/xlsx.mjs`, the file the server imports, and confirmed by the runs marked M):
1. **It unpacks every ZIP entry before looking at any of them**, including entries it never uses. No read option limits this. A 99,125-byte synthetic upload unpacked to 100 MB (M).
2. **The sizes in the ZIP headers cannot be trusted.** The unpacked bytes are not checked against the declared size. A file declaring 1,000 bytes or 0 bytes for a 100 MB entry was read without an error (M).
3. **Every worksheet in the workbook list is parsed**, even when several list entries point to the same part. A workbook of 2.0 MB unpacked that lists one sheet 20 times took 8.3 s and 495 MB, against 0.5 s and 105 MB when listed once (M). A byte limit alone does not stop this.
4. **The worksheet range is taken from the file.** A file under 2 KB can claim 20,000,000 rows; a loop over that range like the header search in `layout.ts` took 16 s (M).
5. **A ZIP that is not an `.xlsx` is also parsed** (OpenDocument, Numbers), and so is an `Index.zip` nested inside a ZIP. A 543-byte OpenDocument file with repeat counts produced 1,000,000 cells (2.8 s, 271 MB) (M).

`XLSX.read` is synchronous: while it runs, the server answers no other request. If the Node.js heap runs out, the whole process stops, for all users.

At the ratio measured in item 1 (about 1,000 to 1), a 5,000,000-byte upload could unpack to about 5 GB. That is an **estimate**, not a measurement.

**Size of a legitimate file.** A synthetic Excel-style sheet with 10,002 rows unpacks to **4,076,401 bytes** (measured). No real export was measured (ADR-0003); S1-23 can compare the unpacked size of a real one, by hand.

## Decision (proposed)

### 1. Unpacked-size limit (owners choose one)
The same in every option:
- **What is counted:** the sum of the **actual** unpacked bytes of **all** entries in the archive, used or not. 1 MB = 1,000,000 bytes, as in ADR-0026. Exactly the limit is accepted; one byte more is rejected.
- **When:** after the ZIP signature and macro checks, and **before the first `XLSX.read` call**. The server unpacks each entry with Node's `node:zlib` and an output cap (`maxOutputLength`), discards the output, and stops at the limit.

| Option | Limit | Compared with 10,000 rows (4.1 MB) | Highest peak memory measured (§4) | Trade-off |
|---|---|---|---|---|
| **A (recommended)** | **20,000,000 bytes** | about 4.9 times | 420 MB | Lowest memory and shortest blocking. A legitimate file with unusually verbose XML or large images has the least room. |
| B | 50,000,000 bytes | about 12 times | 896 MB | More room. A crafted file needs more than a 256 MB heap. |
| C | 100,000,000 bytes | about 25 times | 1,396 MB | Most room. A crafted file crashes a 512 MB heap and can block the server for about 17 s. |

**Recommendation: A.** It leaves almost five times the size of a file at the row limit, and crafted files at the limit still completed with a 256 MB heap. If S1-23 shows larger real exports, a later ADR can raise it.

### 2. Checks around the limit
These make the count match what SheetJS will read. In every case the library is not called.
- The check uses the same end-of-directory record as SheetJS (the last signature in the file). A missing or incomplete directory, an entry that does not unpack, an unsupported compression method, or sizes that disagree (central header, local header, actual) give `IMPORT_FILE_UNREADABLE`. A local size of 0 is allowed only when the entry has a data descriptor. ZIP64 sizes are read as SheetJS reads them.
- A ZIP without `[Content_Types].xml` gives `IMPORT_FILE_UNREADABLE`. A ZIP with `META-INF/manifest.xml`, `objectdata.xml` or `Index/Document.iwa` (names compared without case) gives `IMPORT_UNSUPPORTED_TEMPLATE`. This applies the ADR-0020 §2 rule that only `.xlsx` reaches the library.

### 3. SheetJS read options
Two calls instead of one:
1. **Names only:** `XLSX.read(file, { type: "buffer", bookSheets: true })`. No names gives `IMPORT_FILE_UNREADABLE`; no name matching `פירוט עסקאות` gives `IMPORT_UNSUPPORTED_TEMPLATE` (ADR-0021).
2. **One sheet:** the ADR-0020 §2 options plus the additions below. If that sheet cannot be read, the result is `IMPORT_FILE_UNREADABLE`.

| Option | Value | Compared with ADR-0020 §2 | Effect on parser memory |
|---|---|---|---|
| `type` | `"buffer"` | unchanged (already in code) | none |
| `cellFormula`, `cellHTML`, `cellStyles`, `cellDates`, `bookVBA`, `sheetStubs` | `false` | unchanged | formulas, HTML, styles, macros and empty cells are not kept (not measured separately) |
| `bookSheets` | `true`, first call only | **added** | no worksheet is parsed: 51 MB peak on the 20-times workbook |
| `sheets` | index of the first matching name | **added** | only that sheet is parsed: 104 MB instead of 495 MB on the 20-times workbook |
| `dense` | `true` | **added** | rows are arrays instead of one key per cell: 285 MB instead of 356 MB (small cells, 20 MB) |
| `cellText` | `false` | **added** | the unused formatted text `w` is not created: little or no change in peak memory measured |
| `sheetRows` | `1048576` (Excel's maximum) | **added** | no saving on a normal file; it caps the claimed range of Context item 4 |

- `dense` changes where cells are stored, so `cellAt` in `layout.ts` must read `ws["!data"]`.
- `sheetRows` must **not** be set near 10,000: SheetJS drops later rows silently, so transactions could be lost without an error. The 10,000-row check stays after parsing.
- With these options the first sheet of all 21 readable committed synthetic fixtures gave the same cell types, values and range as today (checked for this ADR).

This **refines** ADR-0020: its six values and its rule of using only `t` and `v` stay as they are.

### 4. Parser memory
**Under option A with the §3 options, the highest peak measured was 420 MB for the whole Node.js process**, of which about 47 MB was in use before parsing.

**How it was measured (2026-12-25):** Node.js 26.14.0, Windows 11, 16 GB RAM, installed SheetJS 0.20.3, a new process per file, second call of §3 only. Peak is the process's maximum resident memory (`process.resourceUsage().maxRSS`). Option A figures are the highest of three runs; the others are single runs. All files were generated from invented values, outside the repository, and none is committed.

| Synthetic input, unpacked to just under the limit | A: 20 MB | B: 50 MB | C: 100 MB |
|---|---|---|---|
| Ordinary rows, Excel-style | 231 MB, 2.8 s | 365 MB, 6.1 s | 610 MB, 11.9 s |
| Very small number cells | 286 MB, 3.6 s | 541 MB, 8.4 s | 958 MB, 16.9 s |
| Empty shared strings | 357 MB, 1.2 s | 896 MB, 3.0 s | 1,396 MB, 6.0 s |
| One-letter shared strings | 420 MB, 3.1 s | 866 MB, 7.9 s | 1,281 MB, 14.4 s |

- For comparison, the 10,002-row file peaked at 107 MB in 0.7 s (115 MB and 0.9 s with today's options).
- **Smallest heap that worked** (`--max-old-space-size`; 128, 256, 512 and 1,024 tried; ordinary rows not tried, one-letter strings tried for A only): A 256 MB, B 512 MB, C 1,024 MB. Below that the process crashed.
- A prototype of the §1 check took 24 to 42 ms on a 20 MB file and stopped a 100 MB one in 12 to 232 ms (two runs).
- These are the worst inputs we built, not a proven maximum. The upload itself (up to 5 MB each) and other requests add to them.

### 5. What the user sees when the limit is passed (owners choose one)
In every option nothing is stored and no import record is created.

| Option | Status and code | Hebrew | English (proposed; no English strings exist until S1-26) | Changes needed |
|---|---|---|---|---|
| **1 (recommended)** | 422 `IMPORT_FILE_UNREADABLE` | לא ניתן לקרוא את הקובץ. ודאו שהוא תקין והורידו אותו מחדש מישראכרט (existing text) | The file could not be read. Make sure it is valid and download it again from Isracard | **Reuses an existing code.** No new code, schema or app change. One sentence each in the 422 description of `api/openapi.yaml` and in Spec 02 AC-02.11 |
| 2 | 413 `IMPORT_FILE_TOO_LARGE` | הקובץ גדול מ-5 מגה-בייט, ולכן אי אפשר לייבא אותו (existing text) | The file is larger than 5 MB, so it cannot be imported | Reuses an existing code, but the text is wrong for a small file. A correct text changes both clients, the 413 description and Spec 02 |
| 3 | 422 `IMPORT_FILE_CONTENT_TOO_LARGE` (new) | תוכן הקובץ גדול מדי, ולכן אי אפשר לייבא אותו | The file's contents are too large to import | **New code:** `api/openapi.yaml` enum, server, regenerated client types, new texts and Spec 02. Older Android versions do not know the code |

**Recommendation: 1.** A genuine export is not expected to reach the limit, and downloading it again is the right advice for a damaged file. Its weakness: if a genuine file ever did reach the limit, the message would not say why. The Spec 02 sentence needs the owners' approval; this ADR changes neither file.

### 6. Tests the implementation card must have
All files are synthetic and built in the test (ADR-0003). "Rejected" means the §5 result, nothing stored and no import record. LIMIT is the value chosen in §1.

| # | Input | Expected |
|---|---|---|
| 1 | Valid export plus an unused entry, total LIMIT + 1 bytes, upload under 5 MB | Rejected through `POST /api/v1/imports`; `XLSX.read` not called |
| 2 | The same file with a total of exactly LIMIT bytes | 201, not rejected for size |
| 3 | Several entries, each under LIMIT, total over LIMIT | Rejected; `XLSX.read` not called |
| 4 | Entry over LIMIT whose headers declare 1,000 bytes, and one declaring 0 | Rejected or `IMPORT_FILE_UNREADABLE`; `XLSX.read` not called |
| 5 | Export with 10,000 transaction rows, and one with 10,001 | 201 with all 10,000 rows counted; 422 `IMPORT_TOO_MANY_ROWS` |
| 6 | Workbook listing the same worksheet part 20 times | Only the matching sheet is parsed; its rows are read once |
| 7 | Worksheet claiming 20,000,000 rows, by its range and by a cell address | Range is at most 1,048,576 rows; valid rows are still read |
| 8 | ZIP without `[Content_Types].xml` holding a nested `Index.zip`; OpenDocument ZIP | `IMPORT_FILE_UNREADABLE`; `IMPORT_UNSUPPORTED_TEMPLATE`; `XLSX.read` not called |
| 9 | Valid export whose ZIP entries use data descriptors | 201 |
| 10 | Every committed Isracard fixture | Same result as its `*.expected.json` |
| 11 | Any valid export | `XLSX.read` receives exactly the §3 options in both calls |
| 12 | Macro-enabled file over LIMIT | `IMPORT_MACRO_ENABLED_FILE` (that check stays first) |

`format-gate.test.ts` now expects one `XLSX.read` call, including for `corrupted-file.xlsx`; the card updates those expectations.

## Consequences
- **Implementation is a separate card, and it starts only after this ADR is Accepted.** S1-30 changes no code, test, contract or spec file.
- Parser input is bounded by unpacked bytes, one worksheet and Excel's row maximum. An accepted file is unpacked three times (the check and two reads), which is short compared with parsing.
- The server needs a heap of at least 256 MB for parsing under option A, plus room for other requests. The hosting choice (ADR-0005) must allow for it.
- A new SheetJS version (new ADR, ADR-0020) must repeat the source check and the measurements.

### Known gaps that remain
- **Blocking and crash isolation.** Parsing still blocks the server for up to about 4 s on the option A files we built, and a heap failure would still stop the process. Running the parser in a worker thread with its own memory limit and a timeout would contain both. **Recommended as a follow-up decision**, before real users.
- **`.xlsb` content** (a binary workbook inside a ZIP) passes these checks and was not measured.

## Decisions for the owners
1. The unpacked-size limit: A (recommended), B or C (§1).
2. What the user sees: 1 (recommended), 2 or 3 (§5).
3. Whether to plan the worker-thread follow-up (recommended).

## Alternatives considered
- **Trust the sizes declared in the ZIP headers:** cheaper, but the headers can be false (Context item 2).
- **Limit the compression ratio:** ordinary sheets also compress well (the 10,002-row file about 11 to 1), and a ratio does not bound memory.
- **Rely on read options only:** none limits unpacking (Context item 1).
- **Lower the 5 MB upload limit:** outside this card, and even a 100 KB file can unpack to 100 MB.
- **`nodim: true` instead of `sheetRows`:** ignores the claimed range, but a forged cell address still gives a huge one.
- **Another library with streaming:** would reopen ADR-0020.
