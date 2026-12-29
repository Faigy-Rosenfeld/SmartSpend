# ADR-0029 — Excel Upload: Unpacked-Size Limit, SheetJS Read Options and Parser Memory

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-29, relayed by ceo: "I accept ADR-0029 with the recommended option for all seven decisions." (Odelia Nakache, comment on PR #108, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/108#issuecomment-8180004830)
- **Accepted-by:** owner, 2026-12-29, relayed by ceo: "I accept ADR-0029 with the recommended option for all seven decisions." (Faigy Rosenfeld, comment on PR #108, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/108#issuecomment-8180006035)
- **Date:** 2026-12-25, revised twice on 2026-12-26 after review
- **Resolves:** ADR-0026 §"Known gaps" (decompressed size, SheetJS read options, parser memory). **Refines** ADR-0020 §2 (adds two read options, changes none of its values). **Changes:** ADR-0007 §Limits, ADR-0012 and Spec 02 AC-02.11 for some files over 10,000 rows (§6), the ADR-0012 meaning of `SERVICE_UNAVAILABLE` (§4), and the ADR-0021 §1 result of two kinds of non-Excel file (§2, "Effect on users"); the rest of ADR-0021 §1 is unchanged. The 5 MB (5,000,000 bytes) upload limit of ADR-0026 is **unchanged**.

## Context
An `.xlsx` file is a ZIP archive. ADR-0026 limits the uploaded bytes, but nothing limits what they unpack to. The 10,000-row limit (ADR-0007) is checked only after `XLSX.read` has returned. `XLSX.read` is synchronous: while it runs, the server answers no other request, and if the Node.js heap runs out the whole server stops, for all users.

What the installed SheetJS CE 0.20.3 does (read in `node_modules/xlsx/xlsx.mjs`; items marked M were also measured with synthetic files):
1. **It unpacks every ZIP entry**, used or not, and no read option limits this. A 99,125-byte upload unpacked to 100 MB (M).
2. **It does not check the unpacked bytes against the sizes in the headers.** A 100 MB entry declared as 0 bytes was unpacked in full, and one declared as 1,000 bytes was silently cut to 1,000; neither gave an error (M).
3. **Small files can be very expensive to parse**, so a byte limit alone is not enough. With a 512 MB heap and a 30-second limit (M):
   - one hyperlink over the whole sheet, 1,882 bytes uploaded: heap exhausted, process ended;
   - 33,000 comments on one cell, listed 20 times under names that differ only in letter case, 8,487 bytes uploaded: did not finish in 30 s;
   - one 2 MB worksheet listed 20 times: 8.1 s and 445 MB.
4. **The worksheet range is taken from the file.** A 1,864-byte file claiming 20,000,000 rows did not finish in 10 s with today's options, because of the header search in `layout.ts` (M).
5. **A ZIP that is not an `.xlsx` is also parsed** (OpenDocument, Numbers, a nested `Index.zip`). SheetJS takes names from the **local** headers, treats `\` as `/`, and ignores letter case, a leading `Root Entry/`, a leading `/` and one doubled `//`. The backslash, leading-slash and double-slash forms of `META-INF/manifest.xml` were each parsed as OpenDocument (M).
6. **An entry with a data descriptor and a local size of 0 gets a 262,144-byte buffer**, however small it is.

**Size of a legitimate file.** A synthetic Excel-style sheet with 10,002 rows unpacks to **4,076,401 bytes** (measured). No real export was measured (ADR-0003); S1-23 can check one by hand.

## Decision
Two layers: **input rules** (§1, §2) that reject cheaply what can be recognized, and **isolation** (§4) for everything else. The review and our own attacks showed that input rules alone are not complete.

### 1. Unpacked-size limit (owners chose A)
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

**Effect on users.** Broken and unsupported workbooks keep today's codes, with two exceptions:
- an OpenDocument file that SheetJS cannot read gets `IMPORT_UNSUPPORTED_TEMPLATE` instead of `IMPORT_FILE_UNREADABLE`;
- an Apple Numbers file whose contents are in a nested `Index.zip` gets `IMPORT_FILE_UNREADABLE` instead of `IMPORT_UNSUPPORTED_TEMPLATE` (rule 6; measured with a synthetic file). Adding `Index.zip` to rule 5 would keep today's code.

A file over 10,000 rows can also get another code than today (§6). Some unusual files that SheetJS tolerates today would now be rejected: more than 200 entries, duplicate names, headers or sizes that disagree, extra bytes after an entry's data, a file that needs more than the §4 time or memory or passes its answer limit, or an Isracard sheet re-saved as OpenDocument (an edited export, which AC-02.9 already excludes). All 21 readable fixtures pass, and so do synthetic files with data descriptors and with ZIP64 fields.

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

### 4. Isolation of the parser (owners chose P1)
| Option | What it does | Result in our tests |
|---|---|---|
| **P1 (recommended): separate process** | A Node.js child process runs §2 rules 2 to 7, `XLSX.read` and the Isracard parsing. Heap limit **256 MB**, timeout **10 s**, then it is killed. | The server process survived every file that exhausted the parser's memory or time. **It needs the answer limit below:** without one, a 231 KB file ended the server process. |
| P2: worker thread | The same work in a `worker_threads` worker with the same two limits. | **Does not protect the server.** In 3 of 4 runs of the two hyperlink files the whole process died with "JavaScript heap out of memory"; in the fourth, stopping the worker took 1.8 s after the timeout. It did contain the other files we tried. |
| P3: input rules only | No isolation. | Hyperlinks, comments and style records still crash or block the server. |

**Recommendation: P1.** The review suggested a worker thread; we tested one, and it failed on a 1,882-byte upload. Details of P1:
- A new process per upload, with an empty environment (no secrets), the file and the parsed rows passed as messages. It enforces the 10,000-row limit, then the answer limit, before it answers.
- **One parse at a time** per server process; other uploads wait in a limited queue (below). Otherwise the memory of §5 multiplies.
- A timeout, exhausted memory or a killed process gives `IMPORT_FILE_UNREADABLE`, and nothing is stored. A failure to start the process is a server error (500), not a file error.
- Cost: starting the process took up to 0.26 s in our final runs. `adapter.parse` becomes asynchronous.
- 10 s is about eight times the slowest 10,000-row parse (1.3 s, with the real Isracard parser). A slower host needs a new check.

**Limit on the parser's answer (owners chose 5,000,000 characters).** Many rows can share one text. Inside the parser that text exists once, but the message to the server holds a copy per row. In review, 9,900 rows sharing one 100,000-character merchant name ended a server process with a 512 MB heap.
- **What is counted:** the characters (JavaScript string length) of every text in the answer: dates, merchant names, voucher numbers, currency codes and rejection reasons. Exactly the limit is accepted.
- **When:** inside the parser process, after the row limit and before anything is sent. Over the limit, only an error code is sent: the whole file gets `IMPORT_FILE_UNREADABLE` and nothing is stored. **Text is never shortened.**

| Limit | Normal 10,000-row file (520,010 characters) | 10,000 rows with 100-character names (1,430,010) | Server process peak at about the limit: answer received / after fingerprints |
|---|---|---|---|
| 2,000,000 | 26% of the limit | 72% | 55 / 69 MB |
| **5,000,000 (recommended)** | **10%** | **29%** | **69 / 85 MB** |
| 10,000,000 | 5% | 14% | 89 / 107 MB |

The normal file has 20-character names and 9-digit vouchers; the longest name in the committed fixtures has 19 characters. It peaked at 48 / 58 MB in the same server process. **Recommendation: 5,000,000.** It leaves room for unusually long names at a small cost. It also keeps one row with all the text under MongoDB's 16 MB document limit (at most 15 MB of text, calculated); 10,000,000 does not. *Alternative:* a limit per text field, for example 500 characters per name. It is easier to explain, but one long cell would reject the file, and we have no real export to choose the value from.

**Maximum queue length (owners chose 3 waiting uploads).** Without one, any number of uploads of up to 5 MB each could wait in memory.
- **Recommended: at most 3 waiting uploads** besides the one being parsed. The next one is refused at once and nothing is stored.
- **Why 3:** the Android app sets no read timeout, so its HTTP library's default of 10 s applies; after that the user sees "no connection to the server". With the largest normal files (10,000 rows, 4.9 MB) the last of 1 + 3 uploads finished after 6.3 s, but the last of 1 + 5 after 9.8 s.
- **What the user sees:** 503 `SERVICE_UNAVAILABLE`, with its existing text: השירות אינו זמין כרגע. נסו שוב מאוחר יותר (proposed English: The service is not available right now. Try again later).
- **No existing code fits exactly.** The text is true, but ADR-0012 and `api/openapi.yaml` define this code as "database unreachable", so both need one added sentence. `RATE_LIMITED` does not fit: its import text says the user uploaded too many files in the last hour, which would be false.
- A refused upload still counts toward the user's 20 per hour, as every attempt does today.
- *Alternatives:* 5 waiting uploads (fewer refusals, almost no margin under 10 s); a new code such as `IMPORT_BUSY` (a more exact text, but contract, server and both clients change); or no limit, accepted as a known gap.

### 5. Memory
Two processes use memory: the parser process and the server process.

**Parser process: under option A, the §3 options and P1, the highest peak measured was 454 MB.** This is the highest among files that finished. It is **not a proven maximum**: when a run is killed or crashes, its peak is not measured.

**The 256 MB limit covers only the JavaScript heap.** Buffers and other memory outside the heap are not limited by it, which is why peaks are above 256 MB. In other test setups the highest was 804 MB (option C, ordinary rows, finished normally). A hard bound on total memory needs an operating-system or container limit (hosting decision, ADR-0005).

**Server process: it grows with the parser's answer**, and the parser's heap limit does not protect it. In a test server process (39 MB before the upload) with a 512 MB heap:

| 9,900 or 10,000 rows, 0.20 to 0.23 MB uploaded | Without the answer limit (one run each) | With the 5,000,000 limit |
|---|---|---|
| About 5,000,000 characters, Hebrew | 69 MB | 69 MB, accepted (highest of 6 runs) |
| About 50,000,000 characters, Hebrew | 264 MB | not run |
| 495,000,000 characters, Latin | 1,128 MB | 41 MB, rejected |
| 990,000,000 characters, Latin | **server process ended, heap exhausted** | 41 MB, rejected (3 runs) |

- With fingerprints calculated, the accepted files peaked at 85 MB. **Later steps were not measured:** the database insert and the response make further copies.
- With six uploads of 4.9 MB at once (one parsed, three waiting, two refused), the test server process peaked at 106 MB. A full queue together with answers at the limit was not measured.
- These figures are for a small test process, not the whole server, and are not a proven maximum.

**How it was measured (2026-12-26):** two prototypes; Node.js 26.14.0, Windows 11, 16 GB RAM, SheetJS 0.20.3; one file at a time, a new process each. Peak is `process.resourceUsage().maxRSS`, recorded by the parser process when it finishes. All files were generated from invented values outside the repository; none is committed.
- *First prototype* (the tables below and the 454 MB): §2, `XLSX.read` with the §3 options, and a scan of the cells. It did **not** run the Isracard parser and returned only a summary, so it could not show the server's growth. Times exclude process start.
- *Second prototype* (the server table above, §4 and the row-limit results in §6): §2, the real Isracard parser with **today's** read options, the row limit, the answer limit, the rows sent to the server process, and the queue. Queue times include process start.

| Synthetic input, just under the limit | A: 20 MB, heap 256 MB, 10 s (highest of 4 or more runs) | B: 50 MB, heap 512 MB, 30 s (one run) | C: 100 MB, heap 512 MB, 30 s (one run) |
|---|---|---|---|
| Ordinary rows, Excel-style | 245 MB, 4.4 s | 473 MB, 11.4 s | 804 MB, 14.2 s |
| Very small number cells | 327 MB, 8.8 s | heap exhausted | heap exhausted |
| Empty shared strings | 371 MB, 1.8 s | 754 MB, 4.1 s | heap exhausted |
| One-letter shared strings | 318 MB, 4.0 s | 625 MB, 6.9 s | heap exhausted |

- With heap 256 MB and 10 s, only the ordinary-rows file completed under option B (453 MB, 8.3 s).
- The 10,002-row file peaked at 112 MB in at most 1.1 s, also when written with data descriptors.
- With a 128 MB heap, three of the four option A files exhausted it; the 10,002-row file completed.
- The §1 check took at most 92 ms for files under 20 MB, and up to 236 ms under options B and C.

**Attempts to break the parser** (option A, P1, first prototype). The parent process survived all of them and its event loop was never held for more than 79 ms in the final runs. Attacks through the parser's answer are in the server table above.

| Synthetic attack (all under 20 MB unpacked) | Result |
|---|---|
| Hyperlink over the whole sheet, once or many times; many style records; one text of 3 to 5 million XML entities, in a cell, a shared string or a comment | Heap exhausted within 7 s; only the parser process ended |
| 66,000 comments on one cell; 33,000 comments listed 3 or 20 times; one sheet listed 20 times; 300,000 sheets; 480,000 rows with one cell in column ALM | Did not finish in 10 s; killed |
| 537,837 one-character text cells | 454 MB; 2 of 4 runs did not finish in 10 s |
| Repeated merges, rich text, attributes, defined names, content types, relationships, external links; unclosed tags; cells in the last column | Finished, at most 350 MB and 8.6 s |
| False sizes, 1,000 or more entries, nested ZIP, six OpenDocument name variants | Rejected by §2 before the library |

### 6. What the user sees when the size limit is passed (owners chose 1)
In every option nothing is stored and no import record is created.

| Option | Status and code | Hebrew | English (proposed; no English strings exist until S1-26) | Changes needed |
|---|---|---|---|---|
| **1 (recommended)** | 422 `IMPORT_FILE_UNREADABLE` | לא ניתן לקרוא את הקובץ. ודאו שהוא תקין והורידו אותו מחדש מישראכרט (existing text) | The file could not be read. Make sure it is valid and download it again from Isracard | **Reuses an existing code.** No new code, schema or app change. One sentence each in the 422 description of `api/openapi.yaml` and in Spec 02 AC-02.11 |
| 2 | 413 `IMPORT_FILE_TOO_LARGE` | הקובץ גדול מ-5 מגה-בייט, ולכן אי אפשר לייבא אותו (existing text) | The file is larger than 5 MB, so it cannot be imported | Reuses an existing code, but the text is wrong for a small file. A correct text changes both clients, the 413 description and Spec 02 |
| 3 | 422 `IMPORT_FILE_CONTENT_TOO_LARGE` (new) | תוכן הקובץ גדול מדי, ולכן אי אפשר לייבא אותו | The file's contents are too large to import | **New code:** `api/openapi.yaml` enum, server, regenerated client types, new texts and Spec 02. Older Android versions do not know the code |

**Recommendation: 1.** A genuine export is not expected to reach the limit, and downloading it again is the right advice for a damaged file. Its weakness: if a genuine file did reach the size, time or memory limit, the message would not say why. The Spec 02 sentence needs the owners' approval; this ADR changes neither file.

**Files over 10,000 rows (owners chose `IMPORT_FILE_UNREADABLE`).** Today such a file always gets `IMPORT_TOO_MANY_ROWS` if it can be parsed (Spec 02 AC-02.11, ADR-0007). With this ADR, one that first hits the size, time or memory limit is stopped before its rows are counted.
- **Recommended:** it gets `IMPORT_FILE_UNREADABLE`, like any other file that hits those limits. **This changes AC-02.11.** Proposed sentence: "A file over 10,000 transaction rows that first exceeds the unpacked-size, time or memory limit of ADR-0029 gets `IMPORT_FILE_UNREADABLE` instead." ADR-0007 §Limits, the ADR-0012 table and the 422 description need the same note. (If option 2 or 3 above is chosen, a file over the size limit gets that result.)
- **Measured:** 10,001 and 40,000 rows still gave `IMPORT_TOO_MANY_ROWS`. 60,000 rows (2.2 MB uploaded, 23.7 MB unpacked) hit the size limit; today that file gives `IMPORT_TOO_MANY_ROWS`. 12,000 rows with a whole-sheet hyperlink ran out of memory, and 12,000 rows with 150,000 comments listed twice ran out of time.
- **Weakness:** the user is told the file is damaged, not that it has too many rows, and downloading it again does not help.
- *Alternative:* count row tags while unpacking (§1) and answer `IMPORT_TOO_MANY_ROWS`. It keeps AC-02.11 for more files, but needs our own reading of the XML, can count empty rows as transactions, and does not cover every time or memory failure.
- The answer limit (§4) is checked after the row count, so it never replaces `IMPORT_TOO_MANY_ROWS`.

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
| 20 | Valid layout, 60,000 rows, over LIMIT (raise the row count if LIMIT is higher) | Rejected for size, not `IMPORT_TOO_MANY_ROWS` |
| 21 | 12,000 rows and one hyperlink over `A1:XFD1048576` | `IMPORT_FILE_UNREADABLE`; the server still answers the next request |
| 22 | 9,900 rows sharing one 100,000-character merchant name, once as name and once as voucher | `IMPORT_FILE_UNREADABLE`; no rows are sent to the server process, its peak memory grows by less than 50 MB, and it answers the next request |
| 23 | Answer of exactly 5,000,000 characters, and of 5,000,001 | 201 with every text stored in full; `IMPORT_FILE_UNREADABLE` |
| 24 | 10,001 rows sharing one 5,000-character name (also over the answer limit) | `IMPORT_TOO_MANY_ROWS` |
| 25 | Five uploads at once while the first parse is held | One runs, three wait and get their own correct results; the fifth gets 503 `SERVICE_UNAVAILABLE` at once and stores nothing |

`format-gate.test.ts` counts `XLSX.read` calls, including for `corrupted-file.xlsx`; the card updates it.

## Consequences
- **Implementation is a separate card, and it starts only after this ADR is Accepted.** S1-30 changes no code, test, contract or spec file.
- The host needs room for the server process, including the parser's answer and the waiting uploads (§5), plus one parser process. The hosting choice (ADR-0005) must allow for it and should set a container memory limit.
- A new SheetJS version (new ADR, ADR-0020) must repeat the source check and the measurements.

### Known gaps that remain
- **Total memory has no hard bound, in either process.** In the parser process only the heap, the unpacked bytes, the entry count and the time are limited. In the server process the answer and the queue are limited, but not the uploads still being received (up to 5 MB each) or the rows of finished parses that are still being stored (§5).
- **Attack files still cost up to 10 s each**, and uploads wait for one another. One user may send 20 uploads an hour (ADR-0007), so other users' imports can be delayed. At 20 uploads of 10 s each, about 18 accounts could keep the single parser busy all the time (calculated). The queue limit protects memory, not fairness: while the queue is full, other users are refused, and one user can fill it.
- **The Android app stops waiting after 10 s** (§4). Behind an attack file, or for a file that itself runs into the 10 s timeout, the user is likely to see "no connection to the server" instead of the codes in this ADR (read from the code, not tested). The server may still finish and keep an unseen preview, which expires after 24 hours. A longer app timeout needs its own card.
- **The files we built are not all possible attacks.** `.xlsb` content (a binary workbook inside a ZIP) passes §2 and was not tested; isolation applies to it too.
- **Tested on one computer**, not on Linux, a hosting platform or Node.js 22. The macro-first order, the database steps and the §3 options together with the Isracard parser were not part of either prototype.
- If the server itself stops during a parse, its timeout no longer applies to the parser process.

## Decisions for the owners
Both owners decided all seven on 2026-12-29 (see Accepted-by) and chose the recommended option each time. The other options are kept only as a record.
1. The unpacked-size limit: A (recommended), B or C (§1). **Chosen: A, 20 MB (20,000,000 bytes).**
2. Isolation: P1 separate process (recommended), P2 or P3 (§4). With P1, a file that runs out of time or memory gets `IMPORT_FILE_UNREADABLE`. **Chosen: P1, separate process.**
3. What the user sees when the size limit is passed: 1 (recommended), 2 or 3 (§6). **Chosen: 1, the existing "file could not be read" (422 `IMPORT_FILE_UNREADABLE`).**
4. The input rules of §2, including the 200-entry cap, the unusual files they newly reject, and the changed codes for unreadable OpenDocument files and for Numbers files with a nested `Index.zip` (recommended: accept). **Chosen: accept.**
5. Files over 10,000 rows that first hit the size, time or memory limit: `IMPORT_FILE_UNREADABLE`, which changes AC-02.11 (recommended), or count row tags to keep `IMPORT_TOO_MANY_ROWS` for more files (§6). **Chosen: `IMPORT_FILE_UNREADABLE`; S1-47 makes the AC-02.11 change in Spec 02.**
6. The limit on the parser's answer: 5,000,000 characters in total, otherwise `IMPORT_FILE_UNREADABLE` (recommended), 2,000,000 or 10,000,000, or a limit per text field (§4). **Chosen: 5,000,000 characters in total.**
7. The queue: at most 3 waiting uploads, then 503 `SERVICE_UNAVAILABLE` with a widened definition (recommended), 5 waiting, a new code, or no limit (§4). **Chosen: 3 waiting uploads, then 503 `SERVICE_UNAVAILABLE`.**

## Alternatives considered
- **Trust the sizes declared in the ZIP headers:** cheaper, but the headers can be false (Context item 2).
- **Limit the compression ratio:** ordinary sheets also compress well (the 10,002-row file about 11 to 1), and a ratio does not bound memory.
- **More input rules** (reject hyperlinks, comments or styles): each needs its own reading of the XML that matches SheetJS exactly, and the next expensive feature would still get through.
- **Lower the 5 MB upload limit:** outside this card, and a file under 2 KB can exhaust the heap.
- **`nodim: true` instead of `sheetRows`:** ignores the claimed range, but a forged cell address still gives a huge one.
- **Another library with streaming:** would reopen ADR-0020.
