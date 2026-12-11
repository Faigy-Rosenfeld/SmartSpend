# ADR-0013 — Import Sources and Import History

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-10, relayed by ceo: "- Accept ADR-0012, ADR-0013, ADR-0014, ADR-0015 and ADR-0016 with the 41 values as written, except these changes: 6. Preview totals: accept pm." Further answers relayed by ceo: Undecided assumptions (2026-12-10, both partners): "Accept all as written".
- **Date:** 2026-12-10
- **Resolves:** Mini-Spec 02 §4 (import statuses, shared history, raw-file deletion); Mini-Spec 08 §2 (view import history and statuses); gaps in ADR-0007 §Sources and §Flow (source endpoints, statuses, pending-import storage, preview sample)

## Context
ADR-0007 says every import belongs to a user-named source and that a pending import is kept for 24 hours, but it defines no source endpoints, no history endpoints, only the statuses `previewed` and `completed`, and not what is stored while an import is pending. Mini-Spec 02 §4 requires explicit statuses, shared history across clients, and deletion of raw files after processing.

Owner decision (verbatim, 2026-12-10, both partners) — Q11: "Accept cto: import sources and history are in slice 1, as ADR-0013 (Proposed)."

The endpoints and the four statuses below follow the cto recommendation that Q11 accepted. Limits, sample sizes and storage details were cto proposals; the owners accepted them as written on 2026-12-10 (see Accepted-by).

## Decision

### Import sources
- Collection `import_sources`: `_id`, `userId`, `name`, `provider`, `createdAt`, `updatedAt`.
- `provider` is always `"isracard"` in slice 1 (ADR-0007); it is stored and returned so other providers can be added later without a schema change. The client does not send it in slice 1.
- **Name:** 1–40 characters after trimming, unique per user (case-insensitive) → `IMPORT_SOURCE_NAME_TAKEN`; shown exactly as typed with `dir="auto"` (same rules as custom category names in ADR-0010).
- **Limit:** at most **20 sources per user** → `IMPORT_SOURCE_LIMIT_REACHED`.
- No default source is created; the import screen asks the user to create one when none exists.
- Rename and delete of sources are not in slice 1.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/import-sources` | The user's sources, `{ items: [ { id, name, provider, createdAt } ] }`, oldest first, not paginated |
| POST | `/api/v1/import-sources` | Create a source: body `{ name }` → 201 with the source |

### Imports: statuses
```
upload ──► previewed ──commit──► completed
               │
               ├──cancel (DELETE)──► cancelled
               └──24 h pass─────────► expired
```
- **`previewed`** — file parsed and validated; pending rows stored; nothing in `transactions` yet.
- **`completed`** — rows committed to `transactions` and categorized (ADR-0008, ADR-0016).
- **`cancelled`** — the user cancelled while `previewed`.
- **`expired`** — 24 hours after upload without commit or cancel (ADR-0007).
- `completed`, `cancelled` and `expired` are final.
- **There is no `failed` status.** Upload validation runs synchronously: a file that is rejected (`IMPORT_UNSUPPORTED_TEMPLATE`, `IMPORT_FILE_TOO_LARGE`, …) returns an error and **creates no import record**. A commit that fails with a server error leaves the import `previewed`; the user retries the commit, and duplicate fingerprints (ADR-0007) prevent double rows. This meets "safe retries" in Mini-Spec 02 §4.
- **Expiry is evaluated lazily:** an import that is `previewed` with `expiresAt` in the past is treated and returned as `expired`, and its status is updated when it is next read or acted on. Pending rows are removed by a TTL index (below). No background job is needed.

### Imports: endpoints
ADR-0007 already defines upload, commit and cancel; this ADR adds the history endpoints and fixes the responses.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/imports` | Upload (multipart: `file`, `sourceId`) → 201 with the import detail, status `previewed` (ADR-0007) |
| POST | `/api/v1/imports/{id}/commit` | Commit → 200 with the import detail, status `completed`. Committing a `completed` import again returns the same 200 result (idempotent, ADR-0007). `cancelled` → 409 `IMPORT_NOT_PENDING`; `expired` → 409 `IMPORT_EXPIRED` |
| DELETE | `/api/v1/imports/{id}` | Cancel while `previewed` → 200 with the import detail, status `cancelled`. The import record is kept for history; only its pending rows are deleted. `completed` or `cancelled` → 409 `IMPORT_NOT_PENDING`; `expired` → 409 `IMPORT_EXPIRED` |
| GET | `/api/v1/imports` | History: newest first (`createdAt` descending, then `id` descending), cursor pagination with 50 per page (ADR-0012). Optional filters `sourceId` and `status` |
| GET | `/api/v1/imports/{id}` | One import's detail |

- **List item:** `id`, `sourceId`, `status`, `createdAt`, `expiresAt` (only while `previewed`), `committedAt` (only when `completed`), `dateRange { from, to }` (`YYYY-MM-DD`, of accepted rows), and `counts { totalRows, accepted, rejected, duplicates, imported }` (`imported` is 0 until `completed`). `totalRows` counts **transaction rows only** — no header, section header, total or empty rows (ADR-0007); the preview shows it with the accepted, rejected and duplicate counts (Part B item 6, as in the pm spec). The counts **do not overlap**: every transaction row is exactly one of accepted, rejected or duplicate, so `totalRows = accepted + rejected + duplicates` (`accepted` excludes duplicates).
  *Amended by ADR-0019 §2, §3: `dateRange` is `null` when the import has no accepted rows; a malformed, unknown or another user's `sourceId` filter returns 404 `IMPORT_SOURCE_NOT_FOUND`.*
- **Detail:** the list item plus `rejectedRows` and, only while `previewed`, `sample` (below).
- An import started on one client is visible on the other (Mini-Spec 02 §4): history is read from the server only.
- Duplicates are checked again at commit, so two pending imports of the same file cannot both add the same rows (the second commit counts them as duplicates).
- Undoing a completed import (deleting its transactions) is not in slice 1.

### What is stored
- **The raw file is never stored.** It is parsed in memory from the upload stream and discarded when the request ends (Mini-Spec 02 §4). The original file name is not stored (not needed to identify an import, which shows its source, date range and counts).
- **Import record** (collection `imports`, kept for history until account deletion): `_id`, `userId`, `sourceId`, `status`, `createdAt`, `expiresAt`, `committedAt`, `cancelledAt`, `dateRange`, `counts`, `rejectedRows`.
- **Pending rows** (collection `import_rows`, only while `previewed`): `importId`, `userId`, `rowNumber`, and the normalized fields of ADR-0007 (`transactionDate`, `description`, `amountMinor`, `currency`, `originalAmountMinor`, `originalCurrency`, `reference`), plus `fingerprint` and `isDuplicate`. Each document has `expiresAt` = upload time + 24 hours with a **TTL index**. On commit the accepted non-duplicate rows are copied to `transactions` (with `importId` and `sourceId`) and the pending rows are deleted. On cancel they are deleted. Card numbers are never stored (ADR-0007).
  *Amended by ADR-0018 §1, §3: pending rows (and the transactions copied from them) also store `purchaseDate`, `installmentNumber` and `installmentCount` (the last two null for regular rows); none of them is returned by the API in slice 1. The preview sample is unchanged.*
- **Rejected rows:** each entry is `{ rowNumber, reason }` with a row reason code from ADR-0012 (`ROW_INVALID_DATE`, `ROW_INVALID_AMOUNT`, `ROW_MISSING_FIELD`, `ROW_NON_ILS_CHARGE`; *amended by ADR-0018 §1: also `ROW_INVALID_INSTALLMENT`*). **No cell content is stored or returned** for rejected rows. At most the **first 100** rejected rows are kept; `counts.rejected` always has the full number.

### Preview sample
- **Sample size: the first 20 accepted, non-duplicate rows in file order**, as normalized transactions (`transactionDate`, `description`, `amountMinor`, `currency`, optional original amount and currency, and `isDuplicate: false`). Category is not shown in the preview because categorization runs at commit (ADR-0008).
- The sample is part of the upload response and of `GET /imports/{id}` while `previewed`; it is not returned for final statuses.

## Consequences
- S1-05 adds the source and history endpoints, the import schemas and the statuses to the contract. S1-11 implements sources, the history endpoints, lazy expiry, the `import_rows` TTL index and the 100-row cap. S1-19 adds a source picker with "create source", the preview (sample + rejected rows + counts) and an import history screen; the backlog card texts for S1-11 and S1-19 must be updated to include this.
- ADR-0007's "pending imports are deleted automatically after 24 hours" is refined: the pending rows are deleted; the import record stays with status `expired`.
- History grows by one small document per upload; no retention limit until the production data policies (ADR-0003).
- Without a stored file name, two imports of the same source and period look alike in the history; the counts and upload time tell them apart.

## Alternatives considered
- A `failed` status for rejected uploads — would store records for files that never parsed and add a status no flow needs; errors are returned directly instead.
- Keeping the raw file during the 24-hour preview — simpler re-parsing at commit, but contradicts Mini-Spec 02 §4 and raises the risk of storing real exports.
- Storing rejected-row cell values — helps the user find the row, but stores data that was never accepted; the row number is enough to find it in the original file.
- A background job to mark imports `expired` — more moving parts than a lazy check plus a TTL index.
- Returning all accepted rows in the preview — up to 10,000 rows in one response; a sample plus counts is enough to confirm.
