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
  - `description` ← merchant name.
  - `amountMinor` ← **charged amount in ILS**, sign flipped to our convention (ADR-0006): a charge becomes negative, a refund positive.
  - `originalAmountMinor` / `originalCurrency` ← transaction amount and currency, when different from the charge (informational only).
  - `reference` ← voucher number, when present.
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

### Duplicates
- If a voucher number is present: fingerprint = `hash(userId, sourceId, reference)`.
- Otherwise: `hash(userId, sourceId, transactionDate, amountMinor, normalizedDescription, occurrenceIndex)`, where `occurrenceIndex` numbers identical (date, amount, description) rows within the same file. Two genuine identical purchases on the same day are both kept; re-importing the same file adds nothing.
- Duplicates are skipped and counted in the summary; nothing is silently deleted.

## Consequences
- No mapping screen in slice 1 — the import UI is: choose source → upload → preview → confirm.
- Fixtures must cover: a normal month, domestic + foreign sections, a refund, a non-ILS charge row, two identical genuine rows, an exact re-import, a file from another company (rejected), and a corrupted file.
- Users of other card companies or banks cannot import until a later slice adds their adapter or the generic mapping adapter.

## Alternatives considered
- Generic CSV with column mapping — supports every source, but needs a large mapping UI. Deferred to a later slice as another adapter.
- CSV only — would force users to convert the Excel file manually.
