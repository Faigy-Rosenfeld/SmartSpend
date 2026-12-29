# ADR-0007 — Slice 1 Import: Isracard Export File (Known Template)

- **Status:** Accepted
- **Date:** 2026-12-01
- **Resolves:** Mini-Spec 02 §8 (first template, maximum size and rows, preview confirmation, currencies, multiple accounts); overrides Mini-Spec 02 §3 "Start with CSV files" for slice 1

## Context
Slice 1 supports **one** known file layout so that import "just works" without a mapping screen. Israeli card companies export Excel files, so the first format is the Isracard Excel export, not CSV. Other banks, card companies, CSV, and a generic column-mapping screen come in later slices.

## Decision

### Supported file
- **Isracard transaction export**, uploaded **exactly as downloaded** from the Isracard website (Excel). The user does not convert or edit it.
- Anything else (other companies, CSV, edited files) is rejected with code `IMPORT_UNSUPPORTED_TEMPLATE` and a message naming the supported source.

### Template must be verified first (task 0 of the import work)
The exact layout must be confirmed from a **real export downloaded by a team member**, then reproduced as **synthetic fixtures** (ADR-0003). The real file is never committed or given to an AI tool; only the structure is copied by hand. The verification records, in `server/src/import/templates/isracard/TEMPLATE.md` *(Amended by ADR-0014: `server/test/fixtures/isracard/TEMPLATE.md`)*:
- File format: `.xlsx` or legacy `.xls` (determines the parsing library — see below).
- Sheet(s), title rows above the header, card/section header rows, total and summary rows to skip.
- Whether domestic and foreign transactions appear in separate sections and how each is marked.
- Exact header names. Expected (to be confirmed): purchase date (`תאריך רכישה`), merchant (`שם בית עסק`), transaction amount and currency (`סכום עסקה`, `מטבע עסקה`), charged amount and currency (`סכום חיוב`, `מטבע חיוב`), voucher number (`מס' שובר`), additional details (`פירוט נוסף`).
- Date format and sign convention (expected: charges positive, refunds negative).

### Parsing
- The backend parses the file with a template **adapter** (`server/src/import/templates/isracard/`). Adapters implement one interface (`detect(file) → boolean`, `parse(file) → rows`) so more banks, CSV, and a generic mapping adapter can be added later without changing the pipeline.
- Excel library: one that supports the verified format (`.xlsx` and, if needed, `.xls`), reads **cell values only** — no formula evaluation, no macros, no external links. If SheetJS is used, install it from its official distribution, not the outdated `xlsx` package on the npm registry.
- The file type is detected from content (magic bytes), not the extension. Macro-enabled files (`.xlsm`) are rejected.
- Mapping to the normalized transaction:
  - `transactionDate` ← purchase date.
    *Amended by ADR-0018 §2: for an installment row, `transactionDate` = the file's charge date (day and month from H6, year from C2); every other row keeps the purchase date (column A).*
  - *Amended by ADR-0018 §3: `purchaseDate` ← purchase date (column A, `DD.MM.YY` → 20YY), on every Isracard row; stored on pending rows and transactions, not returned by the API in slice 1, not part of any fingerprint.*
  - `description` ← merchant name.
  - `amountMinor` ← **charged amount in ILS**, sign flipped to our convention (ADR-0006): a charge becomes negative, a refund positive.
    *Amended by ADR-0018 §4, §6: each amount cell (columns C and E, and the total row's E cell) is converted once to integer agorot by the ADR-0018 §6 rounding rule before any math; a charged amount of 0 is accepted and stored as the integer `0`, never `-0`.*
  - `originalAmountMinor` / `originalCurrency` ← transaction amount and currency, when different from the charge (informational only).
    *Amended by ADR-0018 §5: filled only when the transaction currency (column D) differs from the charged currency (column F), with the same sign flip as `amountMinor`; not filled for installment rows or waived-fee rows.*
    *See ADR-0022: the D and F symbols map to ISO 4217 codes by the ADR-0022 §1 table; an unknown or empty D on a `₪` row keeps the row and fills no original fields (ADR-0022 §4).*
  - `reference` ← voucher number, when present.
  - *Amended by ADR-0018 §1: `installmentNumber` and `installmentCount` (N and M of an installment row; null for regular rows) are stored on pending rows and transactions, not returned by the API in slice 1.*
- *Amended by ADR-0018 §1: a row is an **installment row** when the first line of column H (trimmed, direction marks stripped) matches exactly `תשלום <digits> מתוך <digits>`; any other column H makes it a regular row. An installment row with N < 1, M < 1 or N > M is rejected with `ROW_INVALID_INSTALLMENT` (ADR-0012).*
- *Amended by ADR-0018 §4: every row with charged amount 0 and a valid ILS currency (e.g. a waived fee) is accepted and imported with `amountMinor = 0`; it is never rejected or skipped.*
- *Amended by ADR-0018 §2: the whole file is rejected with `IMPORT_FILE_UNREADABLE` when C2 or H6 is missing or unreadable, when the H6 month differs from the C2 month, when a second section has a different charge date, or when a second section has no charge-date line of its own.*
- Rows whose charged currency is not ILS are rejected with a clear reason. Section headers, totals, and empty rows are skipped and not counted as errors.
- Card numbers or their last digits that appear in the file are **not stored**.

### Flow (preview is mandatory)
On Android (slice 1) the user picks the file with the system file picker (Storage Access Framework); the app streams it to the backend without storing a copy.

1. **Upload** — `POST /api/v1/imports` (multipart) with a `sourceId`. The backend validates, detects the template, parses, checks duplicates, and stores a **pending** import (status `previewed`). Response: accepted count, rejected rows with reasons, duplicate count, date range, and a sample of normalized transactions.
2. **Commit** — `POST /api/v1/imports/:id/commit`. Stores accepted non-duplicate transactions and runs categorization (ADR-0008). Status `completed`. **Idempotent**: committing twice does not duplicate data.
3. **Cancel** — `DELETE /api/v1/imports/:id` while pending. Pending imports are deleted automatically after 24 hours.

### Sources
- Every import belongs to a **source**: a user-named label such as "My Isracard". One file = one source. Files containing several cards are imported into the single selected source in slice 1.

### Limits
- Maximum **5 MB** and **10,000 transaction rows** per file; maximum 20 uploads per user per hour.
  *Amended by ADR-0029 §6: a file over 10,000 rows that first exceeds the unpacked-size, time or memory limit of ADR-0029 gets `IMPORT_FILE_UNREADABLE`, not `IMPORT_TOO_MANY_ROWS`.*

### Duplicates
- If a voucher number is present: fingerprint = `hash(userId, sourceId, reference)`.
  *Amended by ADR-0018 §1: `hash(userId, sourceId, reference, installmentNumber)`; M is not included; a regular row uses one fixed "no installment" value, so it keeps one fingerprint per voucher.*
- Otherwise: `hash(userId, sourceId, transactionDate, amountMinor, normalizedDescription, occurrenceIndex)`, where `occurrenceIndex` numbers identical (date, amount, description) rows within the same file. Two genuine identical purchases on the same day are both kept; re-importing the same file adds nothing.
  *Amended by ADR-0018 §1: `hash(userId, sourceId, transactionDate, amountMinor, normalizedDescription, installmentNumber, occurrenceIndex)`, with the same "no installment" value for regular rows; it keeps `transactionDate`, not `purchaseDate`.*
- Duplicates are skipped and counted in the summary; nothing is silently deleted.
  *Amended by ADR-0030 §3, §5: a row whose transaction the user deleted still counts as a duplicate when it is imported again from the same source; its fingerprint is kept in a deletion record.*

## Consequences
- No mapping screen in slice 1 — the import UI is: choose source → upload → preview → confirm.
- Fixtures must cover: a normal month, domestic + foreign sections, a refund, a non-ILS charge row, two identical genuine rows, an exact re-import, a file from another company (rejected), and a corrupted file.
  *(Amended by ADR-0018 / TEMPLATE.md §2: per the verified template, domestic and foreign rows are in one section, a foreign row marked only by column H = `אתר חו"ל`; the fixture is one section with both, not separate sections. A file with a second section is rejected with `IMPORT_FILE_UNREADABLE` when that section has a different charge date or no charge-date line of its own (ADR-0018 §2).)*
  *Amended by ADR-0018 (Consequences): also a purchase in 3 installments across three consecutive monthly files with one voucher (installments 1, 2, 3, including the `תשלום אחרון` second line), each dated with its file's charge date; the re-import of one of those files; a malformed installment text (N > M) → `ROW_INVALID_INSTALLMENT`; a waived-fee row; files rejected with `IMPORT_FILE_UNREADABLE` for a missing H6, a missing C2 and a C2/H6 month mismatch, a two-section file with different charge dates and a two-section file whose second section has no charge-date line; amount cells whose float value is not exact in binary (`12.3`, `0.1`), a whole amount (`50`), a half (`0.125`, `-0.125`) and a 3-decimal value; a plain-text amount cell and an invalid text amount cell.*
- Users of other card companies or banks cannot import until a later slice adds their adapter or the generic mapping adapter.

## Alternatives considered
- Generic CSV with column mapping — supports every source, but needs a large mapping UI. Deferred to a later slice as another adapter.
- CSV only — would force users to convert the Excel file manually.
