# ADR-0012 — API Conventions (Errors, Pagination, IDs, Headers, Slice-1 Endpoint Rules)

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-10, relayed by ceo: "- Accept ADR-0012, ADR-0013, ADR-0014, ADR-0015 and ADR-0016 with the 41 values as written, except these changes: 2. Credit display: accept cto (negative number in the API; the app shows it without a minus, labeled "Credit / זיכוי"). 4. Percentage change when last month was negative or zero: "not available". 11. Transfers total on the dashboard as its own line: yes." Further answers relayed by ceo: Undecided assumptions (2026-12-10, both partners): "Accept all as written". Credit label (2026-12-10, both partners): "Per language" (English UI "Credit", Hebrew UI "זיכוי").
- **Date:** 2026-12-10
- **Resolves:** Mini-Spec 10 §3.1 ("update required"), §3.2 (common conventions); Mini-Spec 01 §3.2 (duplicate email), §6 (`/auth/me`); Mini-Spec 08 §2, §6 (language preference, editable fields, undo); ADR-0001 item 6 (transaction list); ADR-0004 (how `client` is sent)

## Context
The contract (`api/openapi.yaml`, S1-05) cannot be written until the common rules are fixed: error shape and codes, pagination, IDs, headers, and the behaviour of the slice-1 endpoints that no ADR defines yet. Only five error codes exist today (`AUTH_INVALID_CREDENTIALS`, `RATE_LIMITED`, `IMPORT_UNSUPPORTED_TEMPLATE`, `CATEGORY_IN_USE`, `CATEGORY_NOT_FOUND`). The owners decided the product points on 2026-12-10 (adoption report Q3–Q7, Q13); this ADR turns them into rules an agent can follow.

Owner decisions recorded here (verbatim, 2026-12-10, both partners):
- Q4: "Transactions list: newest first by date, 50 per page, cursor pagination; filters: month, category, uncategorized only; archived categories still shown on past transactions."
- Q5: "Duplicate email on register: 409 "email already registered"; rate limits from S1-08 apply."
- Q6: "Accept cto recommendation: language preference stored on the server; /auth/me returns id, email, display name, language."
- Q7: "Only the category is editable in slice 1. No undo in slice 1."
- Q13: "Accept cto: define the app-version header in the contract now, enforce later."

The remaining values were cto proposals; the owners accepted them as written on 2026-12-10 (see Accepted-by), together with Part B items 2, 4 and 11 for the dashboard response.

## Decision

### Contract format
- **OpenAPI 3.1.0**, one file `api/openapi.yaml`. All routes under **`/api/v1`** (Mini-Spec 10 §3.1).
- JSON only (`application/json`, UTF-8), except the import upload (`multipart/form-data`, ADR-0007).
- Property names are **camelCase**. Optional response fields are omitted or `null` as the contract states; clients ignore unknown response fields (Kotlin: `ignoreUnknownKeys = true`).
- Request bodies are strict: every request schema has `additionalProperties: false`. Unknown or read-only fields return `VALIDATION_FAILED`.
  *Amended by ADR-0019 §5: response schemas have no `additionalProperties: false` (not closed); request bodies stay strict.*
- Amounts: ADR-0006 (`amountMinor` integer + `currency`). Calendar dates: `YYYY-MM-DD`. Months: `YYYY-MM`. Timestamps: ISO 8601 in UTC with `Z`.

### IDs
- Users, transactions, imports and import sources: MongoDB ObjectId as a **24-character lowercase hex string**, field name `id` (never `_id` in the API).
- Categories: the system key (e.g. `groceries`) or `c_<ObjectId>` for custom categories (ADR-0010).
- Clients treat every ID as an opaque string.
- A path ID that is malformed, does not exist, or belongs to another user returns **404** with the resource's `*_NOT_FOUND` code. No 403 for other users' data, so existence is never revealed (Mini-Spec 01 §3.8).

### Error envelope
Every error response (4xx and 5xx) has this body:

```json
{
  "code": "VALIDATION_FAILED",
  "message": "Request validation failed",
  "details": [
    { "field": "password", "code": "TOO_SHORT", "message": "Must be at least 10 characters" }
  ]
}
```

- `code` — machine-readable, `UPPER_SNAKE_CASE`, from the list below. Clients translate the code (ADR-0002).
- `message` — English, for developers; never shown as-is to users and never contains user data (descriptions, emails, tokens).
- `details` — **always present**, empty array when there is nothing to add (always present so generated Kotlin models need no null handling). Each item: `field` (request property path, e.g. `email`, `categoryId`, `cursor`, or a header name), `code` (detail code below), optional `message`.
- 429 responses include a `Retry-After` header in seconds.
- Adding a new code is a backward-compatible contract change; clients map unknown codes to a generic error message.

### Error codes (slice 1, complete list)

| HTTP | Code | When | Source |
|---|---|---|---|
| 400 | `VALIDATION_FAILED` | Body, query, header or path value fails the schema; unknown body field; invalid cursor | this ADR |
| 401 | `AUTH_UNAUTHENTICATED` | Missing, invalid or expired session token on a protected route (one code for all three: expired sessions are deleted by TTL, so the server cannot tell them apart) | this ADR |
| 401 | `AUTH_INVALID_CREDENTIALS` | Login with a wrong email or password | ADR-0004 |
| 409 | `EMAIL_ALREADY_REGISTERED` | Register with an email that already exists (after normalization) | Q5 |
| 404 | `NOT_FOUND` | Unknown route | this ADR |
| 404 | `TRANSACTION_NOT_FOUND` | Transaction ID unknown, malformed, or another user's. *Amended by ADR-0030 §1: also an already deleted transaction.* | this ADR, ADR-0030 |
| 404 | `CATEGORY_NOT_FOUND` | Category ID unknown or another user's custom category (path or body) | ADR-0010 |
| 403 | `CATEGORY_READ_ONLY` | PATCH or DELETE on a system category | ADR-0010 rule, code this ADR |
| 409 | `CATEGORY_IN_USE` | DELETE of a custom category that a transaction uses | ADR-0010 |
| 409 | `CATEGORY_NAME_TAKEN` | Name equals another non-archived custom category of the user (case-insensitive) | ADR-0010 rule, code this ADR |
| 409 | `CATEGORY_LIMIT_REACHED` | Creating a 51st custom category | ADR-0010 rule, code this ADR |
| 409 | `CATEGORY_ARCHIVED` | Assigning an archived category to a transaction | this ADR |
| 404 | `IMPORT_NOT_FOUND` | Import ID unknown, malformed, or another user's | ADR-0013 |
| 404 | `IMPORT_SOURCE_NOT_FOUND` | Source ID unknown, malformed, or another user's (path or body). *Amended by ADR-0019 §2: also the `sourceId` query filter of `GET /api/v1/imports`.* | ADR-0013, ADR-0019 |
| 409 | `IMPORT_SOURCE_NAME_TAKEN` | Source name already used by the user (case-insensitive) | ADR-0013 |
| 409 | `IMPORT_SOURCE_LIMIT_REACHED` | Creating more sources than the limit | ADR-0013 |
| 413 | `IMPORT_FILE_TOO_LARGE` | Upload over 5 MB | ADR-0007 |
| 422 | `IMPORT_TOO_MANY_ROWS` | File has more than 10,000 transaction rows. *Amended by ADR-0029 §6: not when the file first exceeds the ADR-0029 unpacked-size, time or memory limit; it then gets `IMPORT_FILE_UNREADABLE`.* | ADR-0007, ADR-0029 |
| 422 | `IMPORT_UNSUPPORTED_TEMPLATE` | Not an unedited Isracard export. *Amended by ADR-0021 §1: also a readable workbook without the `פירוט עסקאות` worksheet or without the Isracard header row; this check runs before the file-level `IMPORT_FILE_UNREADABLE` checks of ADR-0018 §2.* *Amended by ADR-0029 §2: also an OpenDocument file that SheetJS cannot read; no longer an Apple Numbers file whose contents are in a nested `Index.zip` (`IMPORT_FILE_UNREADABLE`).* | ADR-0007, ADR-0021, ADR-0029 |
| 422 | `IMPORT_MACRO_ENABLED_FILE` | Macro-enabled workbook (`.xlsm`) detected by content | ADR-0007 |
| 422 | `IMPORT_FILE_UNREADABLE` | Corrupted or unreadable file. *Amended by ADR-0018 §2: also an Isracard file whose C2 or H6 is missing or unreadable, whose H6 month differs from the C2 month, or that has a second section with a different charge date or with no charge-date line of its own.* *Amended by ADR-0029 §2, §4, §6: also a file that fails an ADR-0029 §2 input rule that gives this code, or exceeds the unpacked-size, time, memory or answer limit.* | ADR-0007 fixture list, ADR-0018, ADR-0029 |
| 409 | `IMPORT_EXPIRED` | Commit or cancel of an import whose 24-hour preview window has passed | ADR-0013 |
| 409 | `IMPORT_NOT_PENDING` | Cancel of a completed import; commit or cancel of a cancelled import | ADR-0013 |
| 429 | `RATE_LIMITED` | Any rate limit: login, register (ADR-0004), uploads (20 per user per hour, ADR-0007) | ADR-0004 |
| 426 | `APP_UPDATE_REQUIRED` | App version below the supported minimum (defined now, **not enforced in slice 1**) | Q13 |
| 500 | `INTERNAL_ERROR` | Unexpected server error (no stack trace or internals in the body) | this ADR |
| 503 | `SERVICE_UNAVAILABLE` | Database unreachable (also returned by the health check). *Amended by ADR-0029 §4: also an upload refused because 3 uploads are already waiting.* | this ADR, ADR-0029 |

**Detail codes** (in `details[].code`): `REQUIRED`, `INVALID_FORMAT`, `TOO_SHORT`, `TOO_LONG`, `OUT_OF_RANGE`, `INVALID_VALUE`, `UNKNOWN_FIELD`, `PASSWORD_TOO_COMMON`.

**Import row reason codes** (not HTTP errors; used in the preview's rejected-row list, ADR-0013): `ROW_INVALID_DATE`, `ROW_INVALID_AMOUNT`, `ROW_MISSING_FIELD`, `ROW_NON_ILS_CHARGE`.
*Amended by ADR-0018 §1: add `ROW_INVALID_INSTALLMENT` (installment row with N < 1, M < 1 or N > M). The transaction list item is unchanged (no new returned fields).*

### Pagination
- **Cursor pagination** for every list that can grow (transactions, imports). Query parameters: `cursor` (opaque string) and `limit`.
- **Page size: 50** (Q4). `limit` is optional, 1–50, default 50 (a smaller limit helps tests; 50 is the maximum so the owners' page size holds).
- Response shape: `{ "items": [ ... ], "nextCursor": "<string>" | null }`. `nextCursor` is `null` on the last page.
- The cursor is an opaque base64url string that encodes the sort key of the last item. Clients never build or parse it. A cursor that cannot be decoded returns `VALIDATION_FAILED` (field `cursor`). The client must send the same filters with every page; changing a filter starts again without a cursor.
- No total count in slice 1 (counting is extra work and no screen needs it).
- Lists that are always small (categories, import sources) are not paginated: `{ "items": [ ... ] }`.
- Sorting: each list has one fixed order in slice 1 (below). The query parameter name `sort` is reserved for later.

### Request headers
- **Authentication:** `Authorization: Bearer <token>` (ADR-0004). The contract declares a `bearerAuth` security scheme on every protected operation. The `ss_session` cookie scheme is added when the web client is built.
- **App version (Q13):** the Android app sends **`X-App-Version: <versionName>`** (semantic version `MAJOR.MINOR.PATCH`, e.g. `1.0.0`) on every request. The contract declares it as an optional header parameter on every operation. In slice 1 the backend does not check it. When enforcement is added later, an older version gets **HTTP 426 `APP_UPDATE_REQUIRED`**. The 426 response and code are in the contract now, and the Android app shows an "update required" screen when it receives one (cheap now, avoids an app release later). Requests without the header are allowed (web client, tests).
- **Session `client` value (ADR-0004):** sent as a required **body field `client`** (`"android"` | `"web"`) on `POST /auth/register` and `POST /auth/login`. It is stored on the session and selects the token transport (Android: token in the response body; web, later: cookie). Authorization never depends on it (Mini-Spec 10 §5.3). (a body field is explicit and is needed at the one moment the transport is chosen; a header would have to be sent on every request for no benefit)

### Authentication endpoints and the user profile (Q5, Q6)
| Method | Endpoint | Body | Success |
|---|---|---|---|
| POST | `/api/v1/auth/register` | `email`, `password`, `client`, optional `displayName`, optional `language` | 201: `{ token, user }` (the new user is signed in) |
| POST | `/api/v1/auth/login` | `email`, `password`, `client` | 200: `{ token, user }` |
| POST | `/api/v1/auth/logout` | — | 204 |
| GET | `/api/v1/auth/me` | — | 200: `user` |
| PATCH | `/api/v1/auth/me` | `displayName` and/or `language` | 200: `user` |

- `user` = **`{ id, email, displayName, language }`** (Q6). `displayName` is a string or `null`. `language` is `"he"` | `"en"`.
- **Duplicate email (Q5):** register with an existing normalized email returns **409 `EMAIL_ALREADY_REGISTERED`**. The register rate limit of ADR-0004 (5 per hour per IP) applies, implemented in S1-08. This overrides the "do not reveal registration" wording of Mini-Spec 01 §3.3 for registration only; login keeps `AUTH_INVALID_CREDENTIALS` for both cases.
- **Email validation**: trimmed and lowercased (ADR-0004); at most 254 characters; exactly one `@`, a non-empty local part, and a domain with at least one dot; no spaces. No verification email in slice 1 (ADR-0001).
- **Password validation:** ADR-0004 (10–128 characters, common-password list → `PASSWORD_TOO_COMMON` detail).
- **Display name**: optional, 1–50 characters after trimming, shown as typed with `dir="auto"`; sending `null` clears it.
- **Language preference (Q6):** stored on the user (`preferences.language`, ADR-0002), default `he`. Set at registration from the app's current language when sent; changed with `PATCH /auth/me`. On sign-in the app applies the server value; when the user switches language in the app, the app sends `PATCH /auth/me`. Email and password changes are not in slice 1.

### Transactions list (Q4)
`GET /api/v1/transactions`

- **Order:** newest first: `transactionDate` descending, then `id` descending (stable order for rows with the same date).
- **Page size:** 50, cursor pagination (above).
- **Filters** (all optional, combined with AND):
  - `month=YYYY-MM` — transactions whose `transactionDate` falls in that calendar month. `transactionDate` is a calendar date (ADR-0006), so no time-zone conversion applies. No `month` = all months.
  - `categoryId=<id>` — one category, system key or custom id, archived categories included.
  - **Uncategorized only** = `categoryId=uncategorized` (`uncategorized` is already a system category key, so no extra parameter is needed; this also includes rows a user deliberately set to `uncategorized`).
- **Archived categories (Q4):** a transaction keeps its archived category, shows it in the list, and can be filtered by it. `GET /api/v1/categories` returns archived custom categories with `archived: true`, so clients can always render a category name. Pickers hide archived categories (ADR-0010).
- **Item fields:** `id`, `transactionDate`, `description`, `amountMinor`, `currency`, `originalAmountMinor` (optional), `originalCurrency` (optional), `categoryId`, `categorySource`, `needsReview`, `sourceId`, `importId`, `createdAt`, `updatedAt`. Category names are not embedded; clients resolve `categoryId` through `GET /api/v1/categories`. The voucher `reference` is not returned (no screen needs it).
  *Amended by ADR-0031 §4: also `note` (optional), returned only when the transaction has one.*

### Single-transaction correction (Q7)
`PATCH /api/v1/transactions/{id}` with body **`{ "categoryId": "<id>" }`** — the only editable field in slice 1.
*Amended by ADR-0031 §1–§3: the body accepts `categoryId`, `note` or both, at least one; a `note`-only request changes only the note and `updatedAt`.*

- Any other field (description, amount, date, …) returns `VALIDATION_FAILED` with detail `UNKNOWN_FIELD`.
- Effect: sets `categoryId`, `categorySource = "user"`, `needsReview = false`, updates `updatedAt`; response 200 with the updated transaction. Side effect on future imports: see ADR-0016 (user rule from a correction).
- The category must exist for this user (`CATEGORY_NOT_FOUND`) and must not be archived (`CATEGORY_ARCHIVED`). Any system category may be chosen, including `uncategorized` and `transfers`.
- **No undo in slice 1** (Q7): the user corrects again to change the category.
- No single-transaction GET endpoint in slice 1 (no screen needs it).
- *Amended by ADR-0030 §1: `DELETE /api/v1/transactions/{id}` deletes one transaction (204, no body; 404 `TRANSACTION_NOT_FOUND`).*

### Dashboard
`GET /api/v1/dashboard?month=YYYY-MM` (rules from ADR-0009 and ADR-0016). `month` is optional; the default is the current month in `Asia/Jerusalem` (ADR-0006). The response holds the selected month and the previous month, each with total income, total expenses, net cash flow, transfers total, spending by category and income by category, plus the percentage change for total income, total expenses and net cash flow, and `firstMonth`. The exact schema is defined in the contract (S1-05).
- **Credit values (Part B item 2):** a category's spending and total expenses can be negative (refunds netted, ADR-0016 §3). The API returns the **negative number with no extra flag**; the client shows it without a minus sign, labeled per UI language: "Credit" in English, "זיכוי" in Hebrew (ADR-0002).
- **Percentage change (Part B item 4):** returned only for total income, total expenses and net cash flow (not per category, not for the transfers total); `null` when the previous month's value is **zero or negative**; the client shows "not available".
- **Transfers total (Part B item 11):** a separate field, shown as its own line; never part of income or expenses. It is a signed sum (ADR-0016 §3).
- **First month with data:** `firstMonth` — nullable string `"YYYY-MM"`, the earliest calendar month (`Asia/Jerusalem`) that holds at least one of the user's transactions; `null` when the user has no transactions. It does not depend on `month`. The client's month picker offers the months from `firstMonth` through the current month; when `firstMonth` is `null`, it offers only the current month.

### Health check
**`/health` is in the contract** as `GET /api/v1/health`: no authentication, not rate-limited, response 200 `{ "status": "ok" }` when the server can reach MongoDB, otherwise 503 `SERVICE_UNAVAILABLE` in the error envelope. It returns no version, build or environment information. Reasons: the contract is the single source of truth for every route the server exposes, S1-07 needs a contract-shaped test, and keeping it under `/api/v1` keeps the same-origin rule of ADR-0005 simple (the web client owns `/`).

## Consequences
- S1-05 can write the contract: envelope schema, error-code enum, pagination parameters and response shape as shared components (`components/schemas`, `components/parameters`, `components/responses`).
- S1-07 implements the envelope, `NOT_FOUND`, `INTERNAL_ERROR`, `SERVICE_UNAVAILABLE`, the health check and `Retry-After`. S1-08 implements the auth endpoints, `EMAIL_ALREADY_REGISTERED`, the profile PATCH and the language preference. S1-13 implements the list and the correction PATCH. S1-14 implements the dashboard.
- S1-16/S1-17 send `X-App-Version` and `client: "android"`, apply the server language on sign-in, send `PATCH /auth/me` on language change, and handle 401 `AUTH_UNAUTHENTICATED` (go to sign-in) and 426 `APP_UPDATE_REQUIRED`.
- Android strings need a translation for every error code in both languages (ADR-0002).
- Registration reveals whether an email is registered (Q5); the register rate limit is the mitigation.
- Cursor pagination has no "jump to page N"; acceptable for an infinite-scroll list on Android.

## Alternatives considered
- Offset/limit pagination — simpler, but rows shift when an import adds transactions while the user scrolls; rejected by the owners (Q4).
- RFC 9457 Problem Details (`type`, `title`, `detail`) — a standard, but heavier than needed and less direct for code-based translation; the owners chose `{code, message, details[]}`.
- A generic `NOT_FOUND` for every resource — fewer codes, but clients could not tell which resource is missing; resource-specific codes follow the existing `CATEGORY_NOT_FOUND`.
- Separate 401 codes for missing and expired sessions — the server cannot reliably tell them apart after TTL deletion, and the client reaction is the same.
- `client` as a header (`X-Client`) — would have to be sent on every request though it is only needed at sign-in.
- An `uncategorized=true` query parameter — duplicates `categoryId=uncategorized`.
- `/health` outside the contract — saves one entry but leaves a server route undocumented.
- Enforcing the app version in slice 1 — no older app versions exist yet (Q13: enforce later).
