# ADR-0029 — Excel Upload: Unpacked-Size Limit, SheetJS Read Options and Parser Memory

- **Status:** Proposed
- **Date:** 2026-12-25, revised 2026-12-26 after review
- **Resolves:** ADR-0026 §"Known gaps" (decompressed size, SheetJS read options, parser memory). **Refines** ADR-0020 §2 (adds two read options, changes none of its values) and ADR-0007 §Limits. ADR-0021 §1 (check order and error codes) is **unchanged**. The 5 MB (5,000,000 bytes) upload limit of ADR-0026 is **unchanged**.

## Context
An `.xlsx` file is a ZIP archive. ADR-0026 limits the uploaded bytes, but nothing limits what they unpack to. The 10,000-row limit (ADR-0007) is checked only after `XLSX.read` has returned. `XLSX.read` is synchronous: while it runs, the server answers no other request, and if the Node.js heap runs out the whole server stops, for all users.

What the installed SheetJS CE 0.20.3 does (read in `node_modules/xlsx/xlsx.mjs`; items marked M were also measured with synthetic files):
1. **It unpacks every ZIP entry**, used or not, and no read option limits this. A 99,125-byte upload unpacked to 100 MB (M).
2. **It does not check the unpacked bytes against the sizes in the headers.** A file declaring 1,000 or 0 bytes for a 100 MB entry was read without an error (M).
3. **Small files can be very expensive to parse**, so a byte limit alone is not enough. With a 512 MB heap and a 30-second limit (M):
   - one hyperlink over the whole sheet, 1,882 bytes uploaded: heap exhausted, process ended;
   - 33,000 comments on one cell, listed 20 times under names that differ only in letter case, 8,487 bytes uploaded: did not finish in 30 s;
   - one 2 MB worksheet listed 20 times: 8.1 s and 445 MB.
4. **The worksheet range is taken from the file.** A 1,864-byte file claiming 20,000,000 rows did not finish in 10 s with today's options, because of the header search in `layout.ts` (M).
5. **A ZIP that is not an `.xlsx` is also parsed** (OpenDocument, Numbers, a nested `Index.zip`). SheetJS takes names from the **local** headers, treats `\` as `/`, and ignores letter case, a leading `Root Entry/`, a leading `/` and one doubled `//`. The backslash, leading-slash and double-slash forms of `META-INF/manifest.xml` were each parsed as OpenDocument (M).
6. **An entry with a data descriptor and a local size of 0 gets a 262,144-byte buffer**, however small it is.

**Size of a legitimate file.** A synthetic Excel-style sheet with 10,002 rows unpacks to **4,076,401 bytes** (measured). No real export was measured (ADR-0003); S1-23 can check one by hand.

## Decision (proposed)
Two layers: **input rules** (§1, §2) that reject cheaply what can be recognized, and **isolation** (§4) for everything else. The review and our own attacks showed that input rules alone are not complete.

### 1. Unpacked-size limit (owners choose one)
The same in every option:
- **What is counted:** the sum of the **actual** unpacked bytes of **all** entries, used or not. 1 MB = 1,000,000 bytes, as in ADR-0026. Exactly the limit is accepted; one byte more is rejected.
- **When:** after the ZIP signature and macro checks and **before `XLSX.read`**. Each entry is unpacked with `node:zlib` and an output cap (`maxOutputLength`), the output is discarded, and the check stops at the limit.

| Option | Limit | Compared with 10,000 rows (4.1 MB) | Trade-off (measurements in §5) |
|---|---|---|---|
| **A (recommended)** | **20,000,000 bytes** | about 4.9 times | All four size-test files fit a 256 MB heap and 10 s. Least room for a file with verbose XML or large images. |
| B | 50,000,000 bytes | about 12 times | More room, but three of the four files exhausted a 256 MB heap, and one a 512 MB heap. |
| C | 100,000,000 bytes | about 25 times | Most room, but three of the four files exhausted a 512 MB heap. |

**Recommendation: A.** If S1-23 shows larger real exports, a later ADR can raise it.

### 2. Input rules around the limit
One directory reader serves the macro check and these rules. It uses the last end-of-directory signature in the whole file, as SheetJS does. In each case below the library is not called. Order:
1. **Macro check first**, as today: `xl/vbaProject.bin` gives `IMPORT_MACRO_ENABLED_FILE`.
2. **At most 200 entries**, otherwise `IMPORT_FILE_UNREADABLE`. The committed fixtures have 10. At 200, the buffers of Context item 6 add up to at most 52,428,800 bytes (calculated); a 200-entry file built this way peaked at 50 MB for the whole process.
3. **Headers must agree**, otherwise `IMPORT_FILE_UNREADABLE`: complete directory; the same name, method and sizes in the central and local headers (a local size of 0 only with a data descriptor); no encryption; method 0 or 8. ZIP64 sizes are read as SheetJS reads them.
4. **Names are normalized as SheetJS does** (Context item 5). Two entries with the same normalized name give `IMPORT_FILE_UNREADABLE`.
5. **Only `.xlsx`** (ADR-0020 §2): `META-INF/manifest.xml`, `objectdata.xml` or `Index/Document.iwa` gives `IMPORT_UNSUPPORTED_TEMPLATE`. **This comes before** the next rule, because an OpenDocument file normally also lacks the next entry.
6. No `[Content_Types].xml` gives `IMPORT_FILE_UNREADABLE`.
7. **Unpacking and counting** (§1). Over the limit gives the §6 result. An entry that does not unpack, has bytes after its compressed data, or whose actual size differs from the declared one gives `IMPORT_FILE_UNREADABLE`.

**Effect on users.** Broken and unsupported workbooks keep today's codes, except that an OpenDocument file SheetJS cannot read gets `IMPORT_UNSUPPORTED_TEMPLATE` instead of `IMPORT_FILE_UNREADABLE`. Some unusual files that SheetJS tolerates today would now be rejected: more than 200 entries, duplicate names, headers or sizes that disagree, extra bytes after an entry's data, a file that needs more than the §4 time or memory, or an Isracard sheet re-saved as OpenDocument (an edited export, which AC-02.9 already excludes). All 21 readable fixtures pass, and so do synthetic files with data descriptors and with ZIP64 fields.

### 3. SheetJS read options
**One call**, as today, with the ADR-0020 §2 options plus two:

| Option | Value | Compared with ADR-0020 §2 | Effect on parser memory |
|---|---|---|---|
| `type` | `"buffer"` | unchanged (already in code) | none |
| `cellFormula`, `cellHTML`, `cellStyles`, `cellDates`, `bookVBA`, `sheetStubs` | `false` | unchanged | formulas, HTML, styles, macros and empty cells are not kept (not measured separately) |
| `cellText` | `false` | **added** | the unused formatted text `w` is not created; no difference in peak on the 10,002-row file (112 MB both ways) |
| `sheetRows` | `1048576` (Excel's maximum) | **added** | no saving on a normal file; it caps a claimed range. The file of Context item 4 took 0.1 s and 46 MB |

- `sheetRows` must **not** be set near 10,000: SheetJS drops later rows silently, so transactions could be lost without an error. The 10,000-row check stays after parsing.
- **Error codes stay as in ADR-0021 §1**, because all sheets are still read in one call: no readable worksheet gives `IMPORT_FILE_UNREADABLE`; a matching name whose sheet cannot be read, beside a readable sheet, gives `IMPORT_UNSUPPORTED_TEMPLATE`.
- With these options, all 21 readable committed fixtures gave the same sheet names, ranges, cell types and values as today.
- **Not used: `dense`.** In review, 100,000 rows with one cell in column ALM peaked at 1,405 MB with it and 104 MB without it.
- **Not used: `sheets`** (read one sheet only). It would change the two error results above. The cost of repeated sheets is contained by §4 instead.

### 4. Isolation of the parser (owners choose one)
| Option | What it does | Result in our tests |
|---|---|---|
| **P1 (recommended): separate process** | A Node.js child process runs §2 rules 2 to 7, `XLSX.read` and the Isracard parsing. Heap limit **256 MB**, timeout **10 s**, then it is killed. | The parent survived every run, including all files that exhausted memory or ran out of time. |
| P2: worker thread | The same work in a `worker_threads` worker with the same two limits. | **Does not protect the server.** In 3 of 4 runs of the two hyperlink files the whole process died with "JavaScript heap out of memory"; in the fourth, stopping the worker took 1.8 s after the timeout. It did contain the other files we tried. |
| P3: input rules only | No isolation. | Hyperlinks, comments and style records still crash or block the server. |

**Recommendation: P1.** The review suggested a worker thread; we tested one, and it failed on a 1,882-byte upload. Details of P1:
- A new process per upload, with an empty environment (no secrets), the file and the parsed rows passed as messages. It enforces the 10,000-row limit before it answers.
- **One parse at a time** per server process; other uploads wait. Otherwise the memory of §5 multiplies.
- A timeout, exhausted memory or a killed process gives `IMPORT_FILE_UNREADABLE`, and nothing is stored. A failure to start the process is a server error (500), not a file error.
- Cost: starting the process took up to 0.26 s in our final runs. `adapter.parse` becomes asynchronous.
- 10 s is about nine times the slowest 10,002-row run (1.1 s). A slower host needs a new check.

### 5. Parser memory
**Under option A, the §3 options and P1, the highest peak measured was 454 MB for the parser process.** This is the highest among files that finished. It is **not a proven maximum**: when a run is killed or crashes, its peak is not measured.

**The 256 MB limit covers only the JavaScript heap.** Buffers and other memory outside the heap are not limited by it, which is why peaks are above 256 MB. In other test setups, runs that ended normally or with a contained worker failure reached 767 MB. A hard bound on total memory needs an operating-system or container limit (hosting decision, ADR-0005).

**How it was measured (2026-12-26):** a prototype of §2 to §4; Node.js 26.14.0, Windows 11, 16 GB RAM, SheetJS 0.20.3; one file at a time, a new process each. Peak is `process.resourceUsage().maxRSS`, recorded by the parser process when it finishes. Times exclude process start. All files were generated from invented values outside the repository; none is committed.

| Synthetic input, just under the limit | A: 20 MB, heap 256 MB, 10 s (highest of 4 or more runs) | B: 50 MB, heap 512 MB, 30 s (one run) | C: 100 MB, heap 512 MB, 30 s (one run) |
|---|---|---|---|
| Ordinary rows, Excel-style | 245 MB, 4.4 s | 473 MB, 11.4 s | 804 MB, 14.2 s |
| Very small number cells | 327 MB, 8.8 s | heap exhausted | heap exhausted |
| Empty shared strings | 371 MB, 1.8 s | 754 MB, 4.1 s | heap exhausted |
| One-letter shared strings | 318 MB, 4.0 s | 625 MB, 6.9 s | heap exhausted |

- With heap 256 MB and 10 s, only the ordinary-rows file completed under option B (453 MB, 8.3 s).
- The 10,002-row file peaked at 112 MB in at most 1.1 s, also when written with data descriptors.
- With a 128 MB heap, three of the four option A files exhausted it; the 10,002-row file completed.
- The §1 check took at most 86 ms.

**Attempts to break the design** (option A, P1). The parent process survived all of them and its event loop was never held for more than 79 ms in the final runs:

| Synthetic attack (all under 20 MB unpacked) | Result |
|---|---|
| Hyperlink over the whole sheet, once or many times; many style records; one text of 3 to 5 million XML entities, in a cell, a shared string or a comment | Heap exhausted within 7 s; only the parser process ended |
| 66,000 comments on one cell; 33,000 comments listed 3 or 20 times; one sheet listed 20 times; 300,000 sheets; 480,000 rows with one cell in column ALM | Did not finish in 10 s; killed |
| 537,837 one-character text cells | 454 MB; 2 of 4 runs did not finish in 10 s |
| Repeated merges, rich text, attributes, defined names, content types, relationships, external links; unclosed tags; cells in the last column | Finished, at most 350 MB and 8.6 s |
| False sizes, 1,000 or more entries, nested ZIP, six OpenDocument name variants | Rejected by §2 before the library |

### 6. What the user sees when the size limit is passed (owners choose one)
In every option nothing is stored and no import record is created.

| Option | Status and code | Hebrew | English (proposed; no English strings exist until S1-26) | Changes needed |
|---|---|---|---|---|
| **1 (recommended)** | 422 `IMPORT_FILE_UNREADABLE` | לא ניתן לקרוא את הקובץ. ודאו שהוא תקין והורידו אותו מחדש מישראכרט (existing text) | The file could not be read. Make sure it is valid and download it again from Isracard | **Reuses an existing code.** No new code, schema or app change. One sentence each in the 422 description of `api/openapi.yaml` and in Spec 02 AC-02.11 |
| 2 | 413 `IMPORT_FILE_TOO_LARGE` | הקובץ גדול מ-5 מגה-בייט, ולכן אי אפשר לייבא אותו (existing text) | The file is larger than 5 MB, so it cannot be imported | Reuses an existing code, but the text is wrong for a small file. A correct text changes both clients, the 413 description and Spec 02 |
| 3 | 422 `IMPORT_FILE_CONTENT_TOO_LARGE` (new) | תוכן הקובץ גדול מדי, ולכן אי אפשר לייבא אותו | The file's contents are too large to import | **New code:** `api/openapi.yaml` enum, server, regenerated client types, new texts and Spec 02. Older Android versions do not know the code |

**Recommendation: 1.** A genuine export is not expected to reach the limit, and downloading it again is the right advice for a damaged file. Its weakness: if a genuine file did reach the size, time or memory limit, the message would not say why. The Spec 02 sentence needs the owners' approval; this ADR changes neither file.

### 7. Tests the implementation card must have
All files are synthetic and built in the test (ADR-0003). "Rejected for size" means the §6 result. Every rejection stores nothing and creates no import record. LIMIT is the value chosen in §1.

| # | Input | Expected |
|---|---|---|
| 1 | Valid export plus an unused entry, total LIMIT + 1 bytes, upload under 5 MB | Rejected for size through `POST /api/v1/imports`; `XLSX.read` not called |
| 2 | The same file with a total of exactly LIMIT bytes | 201 |
| 3 | Several entries, each under LIMIT, total over LIMIT | Rejected for size; `XLSX.read` not called |
| 4 | Entry over LIMIT whose headers all declare 1,000 bytes, and one declaring 0 | Rejected for size; `XLSX.read` not called |
| 5 | Small entry whose headers declare 1,000,000,000 bytes | `IMPORT_FILE_UNREADABLE`; `XLSX.read` not called |
| 6 | Valid export with 200 entries, and with 201 | 201; `IMPORT_FILE_UNREADABLE` |
| 7 | OpenDocument ZIP, plain and with the manifest named with `\`, `Root Entry/`, a leading `/` and `//` | `IMPORT_UNSUPPORTED_TEMPLATE`; `XLSX.read` not called |
| 8 | Entry whose local name differs from its central name; two entries with the same normalized name; no `[Content_Types].xml` but a nested `Index.zip` | `IMPORT_FILE_UNREADABLE`; `XLSX.read` not called |
| 9 | Valid export with data descriptors, and with ZIP64 size fields | 201 |
| 10 | Export with 10,000 transaction rows, and with 10,001 | 201 with all rows counted; 422 `IMPORT_TOO_MANY_ROWS` |
| 11 | Worksheet claiming 20,000,000 rows, by its range and by a cell address | Finishes within the timeout; valid rows are still read |
| 12 | One sheet named `Other` whose part is missing | `IMPORT_FILE_UNREADABLE` |
| 13 | `פירוט עסקאות` whose part is missing, beside a readable sheet | `IMPORT_UNSUPPORTED_TEMPLATE` |
| 14 | One hyperlink over `A1:XFD1048576` | `IMPORT_FILE_UNREADABLE`; the server still answers the next request |
| 15 | 33,000 comments on one cell, listed 20 times by letter case | `IMPORT_FILE_UNREADABLE` within the timeout plus a margin; another request is answered meanwhile; no parser process is left |
| 16 | Two uploads at once | Never more than one parser process; both get their own correct result |
| 17 | Every committed Isracard fixture | Same result as its `*.expected.json` |
| 18 | Any valid export | `XLSX.read` receives exactly the §3 options, once |
| 19 | Macro-enabled file over LIMIT, and one with more than 200 entries | `IMPORT_MACRO_ENABLED_FILE` |

`format-gate.test.ts` counts `XLSX.read` calls, including for `corrupted-file.xlsx`; the card updates it.

## Consequences
- **Implementation is a separate card, and it starts only after this ADR is Accepted.** S1-30 changes no code, test, contract or spec file.
- The host needs room for the server plus one parser process. The hosting choice (ADR-0005) must allow for it and should set a container memory limit.
- A new SheetJS version (new ADR, ADR-0020) must repeat the source check and the measurements.

### Known gaps that remain
- **Total memory has no hard bound.** Only the heap, the unpacked bytes, the entry count and the time are limited (§5).
- **Attack files still cost up to 10 s each**, and uploads wait for one another. One user may send 20 uploads an hour (ADR-0007), so other users' imports can be delayed. The number of waiting uploads, each up to 5 MB, is not limited here.
- **The files we built are not all possible attacks.** `.xlsb` content (a binary workbook inside a ZIP) passes §2 and was not tested; isolation applies to it too.
- **Tested on one computer**, not on Linux, a hosting platform or Node.js 22. The queue, the macro-first order and the row limit inside the parser process were not part of the prototype.
- If the server itself stops during a parse, its timeout no longer applies to the parser process.

## Decisions for the owners
1. The unpacked-size limit: A (recommended), B or C (§1).
2. Isolation: P1 separate process (recommended), P2 or P3 (§4).
3. What the user sees: 1 (recommended), 2 or 3 (§6).
4. The input rules of §2, including the 200-entry cap and the unusual files they newly reject (recommended: accept).

## Alternatives considered
- **Trust the sizes declared in the ZIP headers:** cheaper, but the headers can be false (Context item 2).
- **Limit the compression ratio:** ordinary sheets also compress well (the 10,002-row file about 11 to 1), and a ratio does not bound memory.
- **More input rules** (reject hyperlinks, comments or styles): each needs its own reading of the XML that matches SheetJS exactly, and the next expensive feature would still get through.
- **Lower the 5 MB upload limit:** outside this card, and a file under 2 KB can exhaust the heap.
- **`nodim: true` instead of `sheetRows`:** ignores the claimed range, but a forged cell address still gives a huge one.
- **Another library with streaming:** would reopen ADR-0020.
