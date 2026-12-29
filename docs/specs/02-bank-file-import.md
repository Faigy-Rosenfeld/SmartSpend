Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)
Approved-by: owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09." (scope: ADR-0030 and ADR-0031 changes, PR #104; odelianakache)
Approved-by: owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09" (scope: ADR-0030 and ADR-0031 changes, PR #104; faigyrosenfeld)
Approved-by: owner, 2026-12-29, relayed by ceo: "I approve the proposed AC-02.9 note and AC-02.11 sentences in PR #112 at commit fff70e1, as written." (scope: ADR-0029 changes to AC-02.9 and AC-02.11, PR #112; written by GitHub login odelia50872)
Approved-by: owner, 2026-12-29, relayed by ceo: "I approve the proposed AC-02.9 note and AC-02.11 sentences in PR #112 at commit fff70e1, as written." (scope: ADR-0029 changes to AC-02.9 and AC-02.11, PR #112; written by GitHub login Faigy-Rosenfeld)

# Mini-Spec 02 — Bank Transaction File Import

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0007 (Isracard Excel import), ADR-0006 (money, ILS only), ADR-0008 (categorization at commit), ADR-0003 (synthetic data only), ADR-0011 (Android), ADR-0012 (error codes), ADR-0013 (sources, history, statuses, storage), ADR-0014 (fixtures path), ADR-0018 (installment rows, waived-fee rows, amount precision), owner decisions Q11 and the decisions of 2026-12-10 (B5, B6, B7). Where this section and the long-term text below differ, **this section wins for slice 1**. The CSV-first text below is kept as the long-term vision; CSV becomes a later import adapter.

### In slice 1

- **One supported file: the Isracard Excel export, uploaded exactly as downloaded** (ADR-0007). The exact layout (`.xlsx` or `.xls`, sheets, header rows, sections, sign convention) is verified from a real export by a team member and recorded in `TEMPLATE.md` (card S1-01). Real files are never committed (ADR-0003).
- Flow: choose a source, pick the file with the system file picker, upload, **mandatory preview**, confirm (commit) or cancel. No column-mapping screen.
- **Import sources** (a user-named label such as "My Isracard"; one file = one source) and **import history** with statuses are in slice 1 (owner decision Q11). Endpoints, statuses (`previewed`, `completed`, `cancelled`, `expired`), and pending-import storage are defined in **ADR-0013**. Sources cannot be renamed or deleted in slice 1 (ADR-0013); an import's raw file is never stored (ADR-0013).
- **Sign rule (owner decision B7, 2026-12-10):** S1-01 may change the sign rule of AC-02.3 only after reporting the difference found in the real export to both owners first.
- Limits: 5 MB, 10,000 transaction rows per file, 20 uploads per user per hour (ADR-0007). ILS only (ADR-0006).
- Duplicate prevention by voucher number **together with the installment number** (a regular row has a fixed "no installment" value), otherwise by a conservative fingerprint that also includes the installment number (ADR-0007 as amended by ADR-0018 §1) (ADR-0018).
  > **Amended by ADR-0030.** A transaction the user deleted stays deleted: its fingerprint is kept, and the same row from the same source is counted as a duplicate at upload and at the commit re-check (AC-02.29, AC-02.30). Import history counts are not changed by a delete (AC-02.31). Deleting a whole import is not included.
- Categorization runs inside the commit step (ADR-0008; Mini-Spec 03).
- Fixtures: synthetic Isracard files with `*.expected.json`; location per ADR-0014.

### Out of slice 1 (kept as long-term vision)

CSV; XLSX/CSV for other banks and card companies; a generic column-mapping adapter and mapping preview; PDF statement extraction; direct bank integrations; upload from the web client and drag-and-drop; currencies other than ILS; automatic splitting of a file with several cards into several sources; storing card numbers or their last digits (never stored, ADR-0007).

**Temporary demo scope (ADR-0027 Amendment 1, Accepted):** the web client gets the import flow (source picker, drag-and-drop upload with the 5,000,000-byte check, preview, confirm/cancel, history) for the 2026-12-23 demo only, on the existing S1-11 API, with no server or contract change and synthetic data only. The long-term vision above is unchanged. See `docs/decisions/0027-web-demo-client.md`. Approved by owner, 2026-12-21, relayed by ceo: "Approve a one-line temporary note in Spec 02 §Out of slice 1 and a matching one in Spec 10 §Slice 1."

### Acceptance criteria (slice 1)

- **AC-02.1** Uploading a synthetic Isracard fixture with a valid `sourceId` returns HTTP 201 with an import in status `previewed`. The response contains the counts (AC-02.19), the rejected rows with reason codes (at most the first 100; `counts.rejected` holds the full number), the date range, and a sample of the first 20 accepted, non-duplicate rows in file order, normalized, equal to the fixture's `*.expected.json` (ADR-0013). The sample has no category (categorization runs at commit).
- **AC-02.2** The preview stores no transactions. After commit (`POST /api/v1/imports/{id}/commit`) the accepted, non-duplicate rows exist as transactions (with `importId` and `sourceId`), the import status is `completed`, `counts.imported` equals the number of new transactions, the pending rows are gone, and each transaction is categorized (Mini-Spec 03).
- **AC-02.3** (ADR-0018) Mapping: `transactionDate` is the purchase date (column A) for a regular row, a waived-fee row and a foreign-website row, and for a refund row it is the refund's own date, not the date of the original purchase (owner decision B5; the dashboard counts a refund in the month of this date, Mini-Spec 04); for an installment row it is the file's charge date (AC-02.24); `purchaseDate` (column A) is stored on every row (AC-02.24); `description` is the merchant name; `amountMinor` is the charged ILS amount (column E) in agorot, converted per AC-02.28, with the sign flipped to the ADR-0006 convention (a charge is negative, a refund is positive), and may be `0` (AC-02.25), never `-0`; `reference` is the voucher number when present; an original amount and currency are kept as informational fields **only when the transaction currency (column D) differs from the charged currency (column F)**, with the same sign flip as `amountMinor`, and are not filled for an installment row or a waived-fee row in ILS. *(Amended by ADR-0022 §1, §3, §4: the original currency is the ISO 4217 code of column D: `₪` gives `ILS` (no original fields), `$` gives `USD`, `€` gives `EUR`; `$` and `€` are assumed until S1-23 sees a real foreign-currency row. When column F is `₪` and column D is unknown or empty, the row is kept on its ILS charge and the original amount and currency are omitted (option A).)*
- **AC-02.4** Committing the same import twice creates no additional transactions and returns the same HTTP 200 result with status `completed` (idempotent).
- **AC-02.5** (ADR-0018) Re-uploading a file already imported (new import, same source) yields zero new transactions after commit; all rows, including installment rows and waived-fee rows, are counted as duplicates and none is deleted. A later installment of the same purchase in another month's file is not a duplicate (AC-02.22).
- **AC-02.6** (ADR-0018) Two genuine identical purchases (same date, amount, description, no voucher number) in one file are both imported; re-importing that file adds nothing. Two installment rows without a voucher number that differ only in the installment number are both imported.
- **AC-02.7** Cancelling a `previewed` import (`DELETE /api/v1/imports/{id}`) returns HTTP 200 with status `cancelled`, deletes its pending rows, and keeps the import record for history; no transaction is created. Committing or cancelling it afterwards fails with HTTP 409 `IMPORT_NOT_PENDING`. Cancelling a `completed` import also returns 409 `IMPORT_NOT_PENDING`.
- **AC-02.8** A pending import older than 24 hours is treated as `expired` (tested with a controlled clock): its pending rows are removed (TTL), the import record stays with status `expired`, and a commit or cancel returns HTTP 409 `IMPORT_EXPIRED`.
- **AC-02.9** (ADR-0018) A file from another company, a CSV, and an edited export are rejected with HTTP 422 `IMPORT_UNSUPPORTED_TEMPLATE` and a message naming the supported source. A corrupted file is rejected with HTTP 422 `IMPORT_FILE_UNREADABLE`, and so is an Isracard file whose billing month cannot be established (AC-02.26) or whose second section has a different or missing charge date (AC-02.27) (ADR-0018). A macro-enabled file (`.xlsm`, detected by content) is rejected with HTTP 422 `IMPORT_MACRO_ENABLED_FILE`. In every case nothing is stored and no import record is created. *(Amended by ADR-0021 §1: check order. A readable workbook that is not an Isracard export (no worksheet `פירוט עסקאות`, or no header row with the eight header texts of TEMPLATE.md §3) gets `IMPORT_UNSUPPORTED_TEMPLATE`, and this check runs before the file-level `IMPORT_FILE_UNREADABLE` checks of ADR-0018 §2 (C2, H6, sections); an unreadable workbook still gets `IMPORT_FILE_UNREADABLE`.)* *(Amended by ADR-0029 §2: a ZIP file is checked in this order, and the first check that fails gives the code. (1) A macro-enabled file gets `IMPORT_MACRO_ENABLED_FILE`. (2) A file with more than 200 entries, with ZIP headers that fail the header rule of ADR-0029 §2 (for example, central and local headers that disagree), or with two entries that have the same normalized name gets `IMPORT_FILE_UNREADABLE`, even if it is an OpenDocument file. (3) Any other OpenDocument file (it contains `META-INF/manifest.xml`), or a file that contains `objectdata.xml` or `Index/Document.iwa`, gets `IMPORT_UNSUPPORTED_TEMPLATE`. (4) A file without `[Content_Types].xml` gets `IMPORT_FILE_UNREADABLE`, including an Apple Numbers file whose contents are in a nested `Index.zip`. (5) A file that fails while it is unpacked and counted gets `IMPORT_FILE_UNREADABLE`.)*
- **AC-02.10** The file type is detected from content, not from the extension: a text file named `.xlsx` is rejected with HTTP 422 (`IMPORT_UNSUPPORTED_TEMPLATE` or `IMPORT_FILE_UNREADABLE`), and nothing is stored.
- **AC-02.11** A file over 5 MB is rejected with HTTP 413 `IMPORT_FILE_TOO_LARGE`; a file over 10,000 transaction rows with HTTP 422 `IMPORT_TOO_MANY_ROWS`; the 21st upload by one user within one hour with HTTP 429 `RATE_LIMITED` (and a `Retry-After` header). Nothing is stored in any of these cases. An `.xlsx` file that unpacks to more than 20,000,000 bytes is rejected with HTTP 422 `IMPORT_FILE_UNREADABLE`. A file over 10,000 transaction rows that first exceeds the unpacked-size, time or memory limit of ADR-0029 gets `IMPORT_FILE_UNREADABLE` instead. A file that exceeds the parser's time or memory limit gets `IMPORT_FILE_UNREADABLE`, and so does a file whose parsed text is over 5,000,000 characters in total (this text limit is checked after the row limit). While one upload is being parsed and 3 are waiting, a further upload gets HTTP 503 `SERVICE_UNAVAILABLE`; it still counts toward the 20 per hour. Nothing is stored in any of these cases.
- **AC-02.12** (ADR-0018) A row whose charged currency is not ILS is rejected with the row reason `ROW_NON_ILS_CHARGE` (other row reasons: `ROW_INVALID_DATE`, `ROW_INVALID_AMOUNT`, `ROW_MISSING_FIELD`, `ROW_INVALID_INSTALLMENT`, AC-02.23); a row with a charged amount of 0 in ILS is not rejected (AC-02.25); the other rows of the same file are still accepted, and the summary reports both counts accurately (partial failure). A rejected row's entry holds only its row number and reason, no cell content.
- **AC-02.13** Section headers, total rows, and empty rows are skipped and are not counted as errors. Card numbers or last digits present in the fixture are stored nowhere.
- **AC-02.14** (ADR-0018) The fixtures cover: a normal month, domestic and foreign sections, a refund, a non-ILS charge, two identical genuine rows, an exact re-import, a file from another company, and a corrupted file (ADR-0007), and (ADR-0018): a purchase in 3 installments across three consecutive monthly files with one voucher (installment 1, 2 and 3, including the `תשלום אחרון` second line), each dated with its file's charge date; the re-import of one of those files; a malformed installment text (N > M); a waived-fee row; files rejected with `IMPORT_FILE_UNREADABLE` for a missing H6, a missing C2 and a C2/H6 month mismatch; a two-section file with different charge dates and a two-section file whose second section has no charge-date line; amount cells `12.3`, `0.1`, a whole amount `50`, a half `0.125` and `-0.125`, and a 3-decimal value; a plain-text amount cell and an invalid text amount cell. All with hand-made data only (ADR-0003). *(Amended by ADR-0022 Consequences: S1-10 adds a foreign-currency fixture, for example `foreign-currency.xlsx`, with rows D = `$` / F = `₪`, D = `€` / F = `₪` and D = an invented unknown symbol / F = `₪`, and a hand-written `foreign-currency.expected.json`; it is marked as assumed until S1-23.)*
- **AC-02.15** Import sources (`GET` and `POST /api/v1/import-sources`): a user can create (name 1 to 40 characters after trimming) and list their own sources, oldest first. A name already used by the same user (case-insensitive) returns HTTP 409 `IMPORT_SOURCE_NAME_TAKEN`; a 21st source returns HTTP 409 `IMPORT_SOURCE_LIMIT_REACHED`. An upload requires a `sourceId` that belongs to the caller; another user's or an unknown source returns HTTP 404 `IMPORT_SOURCE_NOT_FOUND`. There is no rename or delete of a source in slice 1.
- **AC-02.16** Import history: `GET /api/v1/imports` lists the user's own imports newest first, 50 per page with cursor pagination, with status, date range, and counts, and `GET /api/v1/imports/{id}` opens one import's detail. Another user's, an unknown, or a malformed import id returns HTTP 404 `IMPORT_NOT_FOUND`, and another user's import is never listed.
- **AC-02.17** Logs and error responses contain no transaction descriptions and no raw file content.
- **AC-02.18** On Android the flow is: choose or create a source, pick a file with the system file picker, upload, preview, confirm or cancel, then a summary; it works in Hebrew (RTL) and English, and each error code of this spec has a translated message in both languages.
- **AC-02.19** Preview totals (owner decision B6): `counts.totalRows` is the number of transaction rows in the file only (section headers, total rows, and empty rows are not counted). Every transaction row is counted exactly once as accepted (new), rejected, or duplicate, so `totalRows = accepted + rejected + duplicates`; the numbers are reported in the upload response and in the import detail. The three counts equal the fixture's `*.expected.json`. The Android preview screen shows the total, accepted, rejected, and duplicate counts.
- **AC-02.21** (ADR-0018) Installment recognition: a transaction row is an installment row when the first line of column H, after trimming and stripping Unicode direction marks, matches exactly `תשלום <digits> מתוך <digits>` (N = installment number, M = number of installments); the optional second line `תשלום אחרון` is ignored. Any other column H (empty, `אתר חו"ל`, `הנחה …`, anything else) makes a regular row, also when column E differs from column C. Each installment row is its own transaction with `amountMinor` from column E (this month's charge, sign-flipped as in AC-02.3). `installmentNumber` and `installmentCount` are stored on pending rows and on transactions (null for a regular row) and are not returned by the API (not in the preview sample, not in the transaction list item).
- **AC-02.22** (ADR-0018) Installment duplicates: the fingerprint with a voucher number is `hash(userId, sourceId, reference, installmentNumber)` (M is not part of it; a regular row has one fixed "no installment" value); without a voucher number the fallback fingerprint also includes `installmentNumber` (and keeps `transactionDate`, not `purchaseDate`). Test with three monthly fixtures of one purchase (one voucher, installments 1, 2 and 3): importing file 1, then file 2, then file 3 creates one new transaction from each file (none skipped as duplicate), each with its own month's amount; re-importing file 2 yields zero new transactions and counts its installment row as a duplicate. The same fingerprints are used at upload and at the commit re-check (ADR-0013).
- **AC-02.23** (ADR-0018) Invalid installment: an installment row with N < 1, M < 1, or N > M is rejected with the row reason `ROW_INVALID_INSTALLMENT` (counted as rejected, AC-02.19; the entry holds only its row number and reason, AC-02.12); the other rows of the file are still accepted. An installment row with 1 ≤ N ≤ M is accepted.
- **AC-02.24** (ADR-0018) Installment-row date and `purchaseDate`: the file's charge date is built from the day and month of cell H6 (`לחיוב ב-DD.MM`) and the year of cell C2 (`<Hebrew month name> <YYYY>`). For an installment row `transactionDate` equals that charge date, so the dashboard counts it in the billing month (Mini-Spec 04). A regular row, a waived-fee row, a refund row (its own date) and a foreign-website row keep `transactionDate` from column A. `purchaseDate` (`YYYY-MM-DD`, from column A, `DD.MM.YY` read as 20YY) is stored on every imported row, installment or not, on pending rows and on transactions; for a non-installment row it equals `transactionDate`; it is part of no fingerprint and is not returned by the API. Test: an installment row with column A in month M-1 and a file charged in month M has `transactionDate` in month M and `purchaseDate` in month M-1.
- **AC-02.25** (ADR-0018) Waived-fee rows: every row with a charged amount (column E) of 0 and a valid ILS currency is accepted and imported as a transaction with `amountMinor` stored and returned as the integer `0`, never `-0`. The `הנחה ₪X.XX` text in column H is not cross-checked against column C. The row is counted as accepted (or duplicate on re-import) in AC-02.19, never as rejected and never skipped. The total row of an Isracard file holds the sum of column E of every row whose E is an ILS number, rejected rows included; the waived-fee row adds 0 to it. Slice 1 does not compare the total row with the transaction rows. At commit the row is categorized by the same pipeline as any row (no special case); if nothing matches it is `uncategorized` with `needsReview = true` (Mini-Spec 03). It has no original amount or currency (AC-02.3).
  *(Reworded per owner decision 2026-12-12: "Reword AC-02.25 and AC-02.28 in Spec 02 to match ADR-0021 (no total-row check in slice 1)"; ADR-0021 §2, §3.)*
- **AC-02.26** (ADR-0018) File charge date: for every Isracard file, whether or not it has installment rows, the file is rejected as a whole with HTTP 422 `IMPORT_FILE_UNREADABLE` when C2 or H6 is missing or unreadable (C2 is not `<Hebrew month name> <YYYY>`, H6 is not `לחיוב ב-DD.MM`, or H6 is not a real calendar date with the C2 year), or when the month in H6 differs from the month in C2. Nothing is stored, no import record is created, and no row of the file is imported.
- **AC-02.27** (ADR-0018) Multi-section files: a file with a second section (a second header row) whose charge date differs from the first section's, or whose second section has no charge-date line of its own, is rejected as a whole with HTTP 422 `IMPORT_FILE_UNREADABLE`; nothing is stored and no import record is created. Both rules stay until a real multi-section export is seen (check added to follow-up card S1-23).
- **AC-02.28** (ADR-0018) Amount conversion: the amount cells of columns C and E and the total row's E cell are converted once, in the parser, to integer agorot by rounding to 2 decimals, half away from zero, applied to the shortest decimal text of the number (as JavaScript `String(n)` prints it), before any math; the sign flip, the `-0` rule, fingerprints and totals use only the resulting integer. Tests (value before the ADR-0006 sign flip): `12.3` gives 1230, `0.1` gives 10, `50` gives 5000, `0.125` gives 13, `-0.125` gives -13, `12.345` gives 1235 (more than 2 decimals are rounded, not rejected), `12.300000000000001` gives 1230. A C or E cell that is plain decimal text (optional minus sign, optional thousands commas) is accepted and converted by the same rule; any other text in such a cell is rejected with the row reason `ROW_INVALID_AMOUNT`. There is no total-row comparison in slice 1 and no error code for a mismatch; the total row is recognized and skipped (AC-02.13). The amount-conversion rule for transaction rows is unchanged. Revisit with S1-23.
  *(Reworded per owner decision 2026-12-12: "Reword AC-02.25 and AC-02.28 in Spec 02 to match ADR-0021 (no total-row check in slice 1)"; ADR-0021 §3.)*
- **AC-02.20** The raw uploaded file is never stored: after the upload request ends, no file content and no original file name is kept anywhere (database, disk, logs); while an import is `previewed` only the normalized pending rows are kept (ADR-0013).

### Acceptance criteria added by ADR-0030 (slice 1)

> **ADR-0030.** These criteria add to AC-02.2, AC-02.5, AC-02.6 and AC-02.19, whose text above is unchanged.

- **AC-02.29** (ADR-0030) Re-import after a delete: import a synthetic fixture, delete one of its transactions, upload the same file again to the same source and commit. The preview and the import detail count the deleted row as a duplicate (`totalRows = accepted + rejected + duplicates` still holds), no transaction is created for it, and it does not return to the list or the dashboard. This also holds for an installment row and for one of two identical rows without a voucher number. It holds for the same source only: the same file imported to a different source creates the transaction again (the source is part of the fingerprint).
- **AC-02.30** (ADR-0030) Delete between preview and commit: preview an import that contains a new row, then import and delete that same row through another import of the same source, then commit the first one. The commit re-check counts the row as a duplicate and creates no transaction.
- **AC-02.31** (ADR-0030) Import history: after a transaction is deleted, its import's status, date range and counts are the same as before. `counts.imported` is the number of transactions created at commit (AC-02.2), which can be higher than the number that still exist.

### Decisions (slice 1)

- The three preview counts are disjoint (a duplicate row is not also counted as accepted), so `totalRows = accepted + rejected + duplicates` (AC-02.19). Owner decision 2026-12-10: Accept all as written. ADR-0013 lists the four counts but does not state this relation; the cto aligns the contract.

### Open questions for the owners (slice 1)

None. All five earlier questions are answered by the owner decisions of 2026-12-10:

1. ~~Preview and "total rows".~~ **Resolved (B6):** total rows = transaction rows only (no headers, totals, or empty rows), reported with accepted, rejected, and duplicate counts (AC-02.19).
2. ~~Raw-file retention.~~ **Resolved (ADR-0013, accepted):** the raw file is never stored; pending rows are kept for 24 hours (AC-02.20, AC-02.8).
3. ~~Sources rename or delete.~~ **Resolved (#18, #19):** no rename and no delete in slice 1 (AC-02.15).
4. ~~Sign rule.~~ **Resolved (B7):** S1-01 may change the sign rule only after reporting the real-export difference to both owners first.
5. ~~ADR-0006 wording ("the user maps the charged ILS amount").~~ **Resolved (B15):** the cto fixes the wording in the ADR; no spec change.

---

## Long-term vision (text before the slice-1 decisions)

## 1. Purpose

Allow users to upload exported bank transaction data and convert it into validated, normalized transaction records.

## 2. User Stories

- As a user, I want to upload a bank export instead of entering transactions manually.
- As a user, I want to know which rows were imported and which need correction.
- As a user, I want to avoid importing the same transactions multiple times.

## 3. Initial Scope

> **Slice 1 (ADR-0007):** the first supported file is the **Isracard Excel export**, uploaded as downloaded. CSV, other banks and card companies, and generic column mapping are added later as additional import adapters.

*(Long-term vision. Slice 1 starts with the Isracard Excel export instead of CSV, ADR-0007.)*

Start with CSV files.

Add XLSX support after testing representative bank export files.

PDF statement extraction is a separate future feature because bank layouts vary and OCR may introduce errors.

Direct bank API integrations are outside the scope of this feature.

## 4. Functional Requirements

- Users can upload files from either client:
  - **Android:** through the system file picker (Storage Access Framework).
  - **Web:** through a browser file input, with optional drag-and-drop.
- Both clients use the same upload endpoint and receive the same validation results, preview, and import summary.
- The backend validates file type, size, encoding, required columns, dates, and amounts.
- File extensions alone must not be trusted.
- The system maps bank-specific column names to a common transaction schema.
- Required fields include transaction date, description, and amount or a supported debit/credit representation.
- Currency is imported when available.
- The parser handles documented date formats, decimal separators, negative amounts, and empty rows.
- When column mapping is ambiguous, the user can review a preview before finalizing the import.
- The import summary includes total rows, accepted rows, rejected rows, and validation errors.
- Import jobs have explicit statuses and support safe retries.
- Duplicate-import prevention uses stable bank references when available and conservative matching otherwise.
- Similar transactions must not be silently deleted merely because they look alike.
- Raw files are deleted after processing unless an approved retention requirement exists.
- Import history and import statuses are shared: an import started on one client is visible on the other.
- During categorization, the backend applies the user's categorization rules (Mini-Spec 11) before AI, regardless of which client uploaded the file.

## 5. Normalized Transaction Fields

- `transactionDate`
- `description`
- `amount`
- `currency`
- `merchant`
- `sourceImportId`
- `category`
- `categorizationStatus`
- Optional bank transaction reference

The exact schema must be finalized during implementation.

## 6. Security and Privacy

- Enforce per-user upload limits and maximum file sizes.
- Parse files safely.
- Do not execute macros or treat file contents as trusted instructions.
- Restrict access to temporary files.
- Never expose another user's import job or transactions.
- Avoid logging full transaction descriptions or raw file content.

## 7. Acceptance Criteria

- ~~A valid supported CSV file imports successfully.~~ **Slice 1 (ADR-0007): a valid Isracard Excel export imports successfully** (AC-02.1, AC-02.2). A valid supported CSV file imports successfully **(long-term, when a CSV adapter is added)**.
- Invalid headers, malformed dates, invalid amounts, and oversized files produce clear errors. *(Slice 1: AC-02.9 to AC-02.12 and AC-02.14.)*
- The user receives an import summary.
- Retrying an import does not create uncontrolled duplicates.
- Automated tests cover multiple supported date and amount formats.
- Partial failures are reported accurately.
- The same file produces the same result whether it is uploaded from Android or from the web.

## 8. Open Decisions

- ~~Which bank-export templates will be supported first?~~ **Resolved: the Isracard Excel export, ADR-0007.**
- ~~What are the maximum file size and row count?~~ **Resolved: 5 MB and 10,000 transaction rows, 20 uploads per user per hour, ADR-0007.**
- ~~Must users confirm a preview before importing?~~ **Resolved: yes, the preview is mandatory, ADR-0007.**
- ~~How will different currencies be handled?~~ **Resolved for slice 1: ILS only; other charge currencies are rejected, ADR-0006 and ADR-0007.**
- ~~What happens when a file contains transactions from multiple accounts?~~ **Resolved for slice 1: the file is imported into the single selected source, ADR-0007.**