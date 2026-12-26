# Architecture and Product Decision Records (ADRs)

Each file records one decision (or a small group of closely related decisions) that resolves an "Open Decision" in a mini-spec.
Specs say **what** the product does; ADRs record **which option we chose and why**. AI agents must treat an `Accepted` ADR as binding and must not re-decide it.

## Statuses

- **Proposed** — recommended, awaiting review by both team members (approve via PR review).
- **Accepted** — binding.
- **Superseded by ADR-XXXX** — no longer valid; kept for history.

## Index

| ADR | Title | Status | Resolves |
|---|---|---|---|
| [0001](0001-slice-1-scope.md) | Slice 1 (walking skeleton) scope — Android first | Accepted | Release sequencing |
| [0002](0002-ui-language-and-i18n.md) | UI language: Hebrew + English | Accepted | New decision |
| [0003](0003-synthetic-data-only-in-slice-1.md) | Synthetic data only until production policies exist | Accepted | 03 §6, 09 §6 (deferred) |
| [0004](0004-sessions-and-passwords.md) | Sessions, password hashing, rate limits | Accepted | 01 §6, 10 §8 |
| [0005](0005-tech-stack-and-repository.md) | Tech stack (TypeScript everywhere, Fastify), repository, testing | Accepted | 04 §6, 10 §8 |
| [0006](0006-money-time-and-currency.md) | Money representation, time zone, currency | Accepted | 02 §8, 04 §6, 10 §3.2 |
| [0007](0007-isracard-import.md) | Slice 1 import: Isracard Excel export | Accepted | 02 §3, §8 |
| [0008](0008-categorization-in-slice-1.md) | Deterministic categorization first, AI in slice 2 | Accepted | 03 §6 (partially) |
| [0009](0009-dashboard-calculation-rules.md) | Dashboard calculation rules (refund and percentage rules amended by ADR-0016) | Accepted | 04 §4, §6 |
| [0010](0010-custom-categories.md) | Custom (personal) categories | Accepted | 08 §6 |
| [0011](0011-android-primary-client-and-stack.md) | Android is the primary client; Android stack (min SDK 26, Compose, Retrofit, Hilt, Vico) | Accepted | 10 §8, 04 §6; changes 0001 |
| [0012](0012-api-conventions.md) | API conventions: error envelope and codes, cursor pagination, IDs, app-version header, auth/profile, transaction list and correction, health check | Accepted | 10 §3.1, §3.2; 01 §3.2, §6; 08 §2, §6 |
| [0013](0013-import-sources-and-history.md) | Import sources and import history (statuses, pending storage, preview sample) | Accepted | 02 §4; 08 §2; refines 0007 |
| [0014](0014-test-fixtures-path.md) | Test fixtures path for Isracard Excel fixtures; TEMPLATE.md location | Accepted | Amends 0003, 0006, 0007 |
| [0015](0015-tooling.md) | Tooling: ESLint + Prettier, Android Lint + ktlint, Redocly, MongoDB 7, fixed Android SDK level, gitleaks secret scanning; scope of "TypeScript everywhere" | Accepted | Clarifies 0005, refines 0011 |
| [0016](0016-categorization-rules-category-types-and-transfers.md) | User rules from corrections, system category types, refunds netted against their category, merchant seed file, transfer detection | Accepted | 03 §2, §3, §5; 08 §2; changes 0008, 0009, 0010 |
| [0017](0017-category-color-palette.md) | Category color palette: ten color names, fixed system-category colors, grey default | Accepted | Gap in 0010 (fixed palette); amends 0010 |
| [0018](0018-installment-duplicates-and-waived-fees.md) | Isracard installment rows (fingerprint = voucher + installment number, dated on the billing charge date, `purchaseDate` stored), waived-fee rows (imported with amount 0) and amount precision (cells → integer agorot) | Accepted | S1-01 TEMPLATE.md §6 items 4–6; amends 0006, 0007, 0012, 0013 |
| [0019](0019-category-write-responses-and-import-source-filter.md) | Category write responses (POST 201, PATCH 200, DELETE 204), `sourceId` filter of the import history (404 `IMPORT_SOURCE_NOT_FOUND`), contract display choices, health-only lint exception (severity error), open response schemas, empty category PATCH 400 | Accepted | Gaps in 0010, 0012, 0013, 0015 (S1-05); amends them |
| [0020](0020-excel-library.md) | Excel library: SheetJS CE 0.20.3, official tarball vendored at `vendor/xlsx-0.20.3.tgz` with recorded SHA-256 (server `dependencies` via `file:`), read options for cell values only, committed fixture generator checked by a cell-comparison test | Accepted | ADR-0007 §Parsing "Excel library"; S1-02 fixtures; refines 0007 |
| [0021](0021-isracard-template-detection-and-total-row.md) | Isracard parser: template detection (`IMPORT_UNSUPPORTED_TEMPLATE`) before the unreadable-file checks; total row = sum of column E of all ILS rows, rejected rows included; no total-row check in slice 1 | Accepted | ADR-0020 §2 vs ADR-0007 / AC-02.9; TEMPLATE.md §2 total row; amends 0012, 0018, 0020 |
| [0022](0022-isracard-currency-symbols.md) | Isracard currency symbols: `₪`→ILS, `$`→USD, `€`→EUR (assumed until S1-23); unknown or empty column D with `₪` in F → row kept without original fields (option A) | Accepted | TEMPLATE.md §3, §6 item 3; refines 0018 §5 |
| [0023](0023-android-build-toolchain.md) | Android build toolchain: JDK 25 (fallback JDK 21), Java 17 bytecode, `compileSdk = 37` (platform 37.0), Build-Tools 37.0.0, pinned versions inside Kotlin's documented range (Kotlin 2.4.21, AGP 9.3.1, Gradle 9.7.0); temporary demo scope: S1-16 to S1-21 in Hebrew only, English parts deferred to S1-26 | Accepted | Gap in 0011, 0015 (S1-16); temporary exception to 0002, 0011, 0012, 0016 and the criteria listed in its §5 |
| [0024](0024-runtime-request-validation.md) | Runtime request validation: `api/openapi.yaml` loaded at startup (`yaml` + `ajv` `Ajv2020`), fail fast, strict bodies without coercion, trim-before-check, routes bound by `operationId` with a coverage test, responses validated in tests; rate limits through `@fastify/rate-limit` `createRateLimit` → `AppError` `RATE_LIMITED`, health never limited | Accepted | ADR-0005 §Backend (schemas "derived from" the contract); S1-08 owner note; refines 0005 |
| [0025](0025-oversized-request-bodies.md) | Oversized request bodies (over the 1 MiB `bodyLimit`): 400 `VALIDATION_FAILED` envelope with `Connection: close`, then close (option a); clients may see a reset and check sizes first; S1-07 test sends headers only; full-body uploads, drain vs proxy and 400 vs 413 left to the import ADR (S1-11) | Accepted | S1-08 cto diagnosis cause B; refines 0012, 0024 |
| [0026](0026-import-upload-size-limit.md) | Import upload size limit: 5 MB = 5,000,000 bytes on `POST /api/v1/imports` only (global 1 MiB `bodyLimit` unchanged); 413 `IMPORT_FILE_TOO_LARGE` with `Connection: close` after draining up to 10 MB or 10 s (option b), an explicit route exception to ADR-0025's 400; `@fastify/multipart` streams with a per-file limit; decompressed size is a known gap (follow-up ADR after the demo) | Accepted | ADR-0025 §"Not decided here"; spec 02 AC-02.11; refines 0007, 0012, 0024 |
| [0027](0027-web-demo-client.md) | Web client for the demo: register / login / logout and a read-only one-month dashboard in a new `web` workspace (Vite + React + TS), bearer token in memory only, Vite `/api` proxy (dev only, never deployed), Hebrew only; server and contract unchanged; ends when the post-demo web cookie + CSRF card is Done. Amendment 1: web import (source picker, upload with a 5,000,000-byte client check, preview, commit / cancel, history) on the existing S1-11 API only, cut-off 2026-12-22 18:00 (PR A alone shows upload and preview) | Accepted; Amendment 1 Accepted | Owner decision 2026-12-21 (web in the demo, option A); temporary exception to 0001 §1, 0004 (web cookie + CSRF), 0011, Spec 10 §Slice 1, Spec 04 §Out of slice 1; Amendment 1: owner instruction 2026-12-21, extends §1, temporary exception to Spec 02 §Out of slice 1 |
| [0028](0028-shared-green-palette.md) | Shared green palette for web and Android: role table (light scheme for web and Android light, flat #030D0A dark scheme for Android, which follows the phone's light/dark setting), main-total card (web flat #1B4D3E with shapes, Android dark gradient #0C3428 to #1C6F58), chart columns #1B4D3E / #3B806B on a light-green track, mint and light green never text on light surfaces, WCAG AA contrast table; web stays light only; category colors (0017) unchanged | Accepted | Owner request 2026-12-22; replaces the S1-40 "lightColorScheme defaults" color rule and the Android Theme.kt defaults |
| [0029](0029-xlsx-unpacked-size-and-read-options.md) | Excel upload: unpacked-size limit checked before SheetJS (20 MB recommended; 50 or 100 MB as options), ZIP input rules (at most 200 entries), two added SheetJS read options (`cellText: false`, `sheetRows` at Excel's maximum), parsing in a separate process with a 256 MB heap and a 10 s timeout (recommended), a limit on the parser's answer (5,000,000 characters recommended), at most 3 waiting uploads (recommended), measured memory, and what the user sees on rejection (422 `IMPORT_FILE_UNREADABLE` recommended); the 5 MB upload limit is unchanged | Proposed | ADR-0026 §"Known gaps"; refines 0007, 0020 |
| [0030](0030-delete-one-transaction.md) | Delete one transaction: `DELETE /api/v1/transactions/{id}` (204 / 404), Android confirmation, no undo; a deleted row counts as a duplicate when imported again from the same source; stored after a delete: `userId`, fingerprint, `importId`, with no time limit for now | Accepted | Owner request 2026-12-26 (S1-49, S1-50); amends 0001, 0007, 0012 |
| [0031](0031-personal-note-on-a-transaction.md) | Personal note on a transaction: optional, up to 200 characters, edited with the existing PATCH; a note-only change leaves the category and merchant rules unchanged; amount, date and business name stay read-only | Accepted | Owner request 2026-12-26 (S1-51, S1-52); amends 0012, clarifies 0016 §1 |

## Template

```markdown
# ADR-XXXX — Title

- **Status:** Proposed | Accepted | Superseded by ADR-YYYY
- **Date:** YYYY-MM-DD
- **Resolves:** Mini-Spec NN §N

## Context
Why a decision is needed.

## Decision
What we chose, stated as rules an agent can follow.

## Consequences
What this makes easier or harder; follow-up work.

## Alternatives considered
Option — why not.
```
