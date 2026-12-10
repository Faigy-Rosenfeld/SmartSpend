Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)

# Mini-Spec 02 — Bank Transaction File Import

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0007 (Isracard Excel import), ADR-0006 (money, ILS only), ADR-0008 (categorization at commit), ADR-0003 (synthetic data only), ADR-0011 (Android), ADR-0012 (error codes), ADR-0013 (sources, history, statuses, storage), ADR-0014 (fixtures path), owner decisions Q11 and the decisions of 2026-12-10 (B5, B6, B7). Where this section and the long-term text below differ, **this section wins for slice 1**. The CSV-first text below is kept as the long-term vision; CSV becomes a later import adapter.

### In slice 1

- **One supported file: the Isracard Excel export, uploaded exactly as downloaded** (ADR-0007). The exact layout (`.xlsx` or `.xls`, sheets, header rows, sections, sign convention) is verified from a real export by a team member and recorded in `TEMPLATE.md` (card S1-01). Real files are never committed (ADR-0003).
- Flow: choose a source, pick the file with the system file picker, upload, **mandatory preview**, confirm (commit) or cancel. No column-mapping screen.
- **Import sources** (a user-named label such as "My Isracard"; one file = one source) and **import history** with statuses are in slice 1 (owner decision Q11). Endpoints, statuses (`previewed`, `completed`, `cancelled`, `expired`), and pending-import storage are defined in **ADR-0013**. Sources cannot be renamed or deleted in slice 1 (ADR-0013); an import's raw file is never stored (ADR-0013).
- **Sign rule (owner decision B7, 2026-12-10):** S1-01 may change the sign rule of AC-02.3 only after reporting the difference found in the real export to both owners first.
- Limits: 5 MB, 10,000 transaction rows per file, 20 uploads per user per hour (ADR-0007). ILS only (ADR-0006).
- Duplicate prevention by voucher number, otherwise by a conservative fingerprint (ADR-0007).
- Categorization runs inside the commit step (ADR-0008; Mini-Spec 03).
- Fixtures: synthetic Isracard files with `*.expected.json`; location per ADR-0014.

### Out of slice 1 (kept as long-term vision)

CSV; XLSX/CSV for other banks and card companies; a generic column-mapping adapter and mapping preview; PDF statement extraction; direct bank integrations; upload from the web client and drag-and-drop; currencies other than ILS; automatic splitting of a file with several cards into several sources; storing card numbers or their last digits (never stored, ADR-0007).

### Acceptance criteria (slice 1)

- **AC-02.1** Uploading a synthetic Isracard fixture with a valid `sourceId` returns HTTP 201 with an import in status `previewed`. The response contains the counts (AC-02.19), the rejected rows with reason codes (at most the first 100; `counts.rejected` holds the full number), the date range, and a sample of the first 20 accepted, non-duplicate rows in file order, normalized, equal to the fixture's `*.expected.json` (ADR-0013). The sample has no category (categorization runs at commit).
- **AC-02.2** The preview stores no transactions. After commit (`POST /api/v1/imports/{id}/commit`) the accepted, non-duplicate rows exist as transactions (with `importId` and `sourceId`), the import status is `completed`, `counts.imported` equals the number of new transactions, the pending rows are gone, and each transaction is categorized (Mini-Spec 03).
- **AC-02.3** Mapping: `transactionDate` is the purchase date, and for a refund row it is the refund's own date, not the date of the original purchase (owner decision B5; the dashboard counts a refund in the month of this date, Mini-Spec 04); `description` is the merchant name; `amountMinor` is the charged ILS amount in agorot with the sign flipped to the ADR-0006 convention (a charge is negative, a refund is positive); `reference` is the voucher number when present; an original amount and currency different from the charge are kept as informational fields.
- **AC-02.4** Committing the same import twice creates no additional transactions and returns the same HTTP 200 result with status `completed` (idempotent).
- **AC-02.5** Re-uploading a file already imported (new import, same source) yields zero new transactions after commit; all rows are counted as duplicates and none is deleted.
- **AC-02.6** Two genuine identical purchases (same date, amount, description, no voucher number) in one file are both imported; re-importing that file adds nothing.
- **AC-02.7** Cancelling a `previewed` import (`DELETE /api/v1/imports/{id}`) returns HTTP 200 with status `cancelled`, deletes its pending rows, and keeps the import record for history; no transaction is created. Committing or cancelling it afterwards fails with HTTP 409 `IMPORT_NOT_PENDING`. Cancelling a `completed` import also returns 409 `IMPORT_NOT_PENDING`.
- **AC-02.8** A pending import older than 24 hours is treated as `expired` (tested with a controlled clock): its pending rows are removed (TTL), the import record stays with status `expired`, and a commit or cancel returns HTTP 409 `IMPORT_EXPIRED`.
- **AC-02.9** A file from another company, a CSV, and an edited export are rejected with HTTP 422 `IMPORT_UNSUPPORTED_TEMPLATE` and a message naming the supported source. A corrupted file is rejected with HTTP 422 `IMPORT_FILE_UNREADABLE`. A macro-enabled file (`.xlsm`, detected by content) is rejected with HTTP 422 `IMPORT_MACRO_ENABLED_FILE`. In every case nothing is stored and no import record is created.
- **AC-02.10** The file type is detected from content, not from the extension: a text file named `.xlsx` is rejected with HTTP 422 (`IMPORT_UNSUPPORTED_TEMPLATE` or `IMPORT_FILE_UNREADABLE`), and nothing is stored.
- **AC-02.11** A file over 5 MB is rejected with HTTP 413 `IMPORT_FILE_TOO_LARGE`; a file over 10,000 transaction rows with HTTP 422 `IMPORT_TOO_MANY_ROWS`; the 21st upload by one user within one hour with HTTP 429 `RATE_LIMITED` (and a `Retry-After` header). Nothing is stored in any of these cases.
- **AC-02.12** A row whose charged currency is not ILS is rejected with the row reason `ROW_NON_ILS_CHARGE` (other row reasons: `ROW_INVALID_DATE`, `ROW_INVALID_AMOUNT`, `ROW_MISSING_FIELD`); the other rows of the same file are still accepted, and the summary reports both counts accurately (partial failure). A rejected row's entry holds only its row number and reason, no cell content.
- **AC-02.13** Section headers, total rows, and empty rows are skipped and are not counted as errors. Card numbers or last digits present in the fixture are stored nowhere.
- **AC-02.14** The fixtures cover: a normal month, domestic and foreign sections, a refund, a non-ILS charge, two identical genuine rows, an exact re-import, a file from another company, and a corrupted file (ADR-0007), with hand-made data only (ADR-0003).
- **AC-02.15** Import sources (`GET` and `POST /api/v1/import-sources`): a user can create (name 1 to 40 characters after trimming) and list their own sources, oldest first. A name already used by the same user (case-insensitive) returns HTTP 409 `IMPORT_SOURCE_NAME_TAKEN`; a 21st source returns HTTP 409 `IMPORT_SOURCE_LIMIT_REACHED`. An upload requires a `sourceId` that belongs to the caller; another user's or an unknown source returns HTTP 404 `IMPORT_SOURCE_NOT_FOUND`. There is no rename or delete of a source in slice 1.
- **AC-02.16** Import history: `GET /api/v1/imports` lists the user's own imports newest first, 50 per page with cursor pagination, with status, date range, and counts, and `GET /api/v1/imports/{id}` opens one import's detail. Another user's, an unknown, or a malformed import id returns HTTP 404 `IMPORT_NOT_FOUND`, and another user's import is never listed.
- **AC-02.17** Logs and error responses contain no transaction descriptions and no raw file content.
- **AC-02.18** On Android the flow is: choose or create a source, pick a file with the system file picker, upload, preview, confirm or cancel, then a summary; it works in Hebrew (RTL) and English, and each error code of this spec has a translated message in both languages.
- **AC-02.19** Preview totals (owner decision B6): `counts.totalRows` is the number of transaction rows in the file only (section headers, total rows, and empty rows are not counted). Every transaction row is counted exactly once as accepted (new), rejected, or duplicate, so `totalRows = accepted + rejected + duplicates`; the numbers are reported in the upload response and in the import detail. The three counts equal the fixture's `*.expected.json`. The Android preview screen shows the total, accepted, rejected, and duplicate counts.
- **AC-02.20** The raw uploaded file is never stored: after the upload request ends, no file content and no original file name is kept anywhere (database, disk, logs); while an import is `previewed` only the normalized pending rows are kept (ADR-0013).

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