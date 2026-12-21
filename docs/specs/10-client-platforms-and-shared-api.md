Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)

# Mini-Spec 10 — Client Platforms and Shared Backend API

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0001, ADR-0011 (Android primary, stack, app version on every request), ADR-0005 (repository, contract validation), ADR-0006 (money and time), ADR-0004, ADR-0002, ADR-0012 (API conventions), ADR-0015 (tooling), owner decisions Q6 and Q13 and B14 (2026-12-10). Where this section and the long-term text below differ, **this section wins for slice 1**. The two-client text below is kept as the long-term vision. Conventions that belong to **ADR-0012 (API conventions)** are referenced, not defined here: error format and codes, pagination, app-version header, `/auth/me`, language endpoint, `client` field, `/health`.

### In slice 1

- One shared backend (Node.js, TypeScript, Fastify, MongoDB) and **one client: Android** (Kotlin, Jetpack Compose, minimum SDK 26). The web client is not built (ADR-0011); the API stays client-neutral so it can be added later.
- **Contract first:** `api/openapi.yaml` (card S1-05) exists and is changed before server or client code. It is the source of truth for request and response shapes.
- Routes are versioned under `/api/v1`. No per-client endpoint variants.
- Kotlin models are generated from the contract (ADR-0011); a CI check fails when they are stale.
- Common conventions: amounts as signed integer agorot with `currency: "ILS"`; `transactionDate` as `YYYY-MM-DD`; timestamps in UTC ISO 8601 (ADR-0006); the error structure, pagination, and sort rules follow ADR-0012.
- **App-version header (Q13): the header is defined in the contract now and enforced later.** The Android app sends its version on every request (ADR-0011). In slice 1 the server accepts every request whatever the version, and never returns "update required". The header is `X-App-Version: <MAJOR.MINOR.PATCH>`, the status is 426, and the error code is `APP_UPDATE_REQUIRED` (ADR-0012).
- Endpoints of slice 1 in the contract: auth (`POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET` and `PATCH /auth/me` for the language and display name), categories (`/categories`: list, and the create, update, archive, restore, and delete operations of ADR-0010), `GET` and `POST /import-sources`, imports (`POST /imports`, `POST /imports/{id}/commit`, `DELETE /imports/{id}`, `GET /imports`, `GET /imports/{id}`), `GET /transactions`, `PATCH /transactions/{id}`, `GET /dashboard`, and `GET /health` (public); all under `/api/v1`.
- **Session `client`:** a required body field `client` (`"android"` | `"web"`) on register and login (ADR-0012). The server reads it only to choose the token transport.
- **Android local network (B14; ADR-0015):** if the targeted Android level requires a local-network permission to reach the development backend, it is declared only in the debug source set; the release build does not request it.

### Feature availability in slice 1

| Feature | Mini-Spec | Android (slice 1) | Web |
|---|---|---|---|
| Authentication (email/password only) | 01 | yes | not built |
| Bank file import (Isracard Excel) | 02 | yes | not built |
| Categorization and single-transaction correction | 03, 08 | yes | not built |
| Dashboard (month vs previous month) | 04 | yes | not built |
| Profile (language), categories | 08 | yes | not built |
| Security baseline | 09 | yes | not built |
| Budgets, anomaly alerts, PDF reports, Transaction Workbench | 05, 06, 07, 11 | not in slice 1 | not in slice 1 |

### Out of slice 1 (kept as long-term vision)

The web client and everything specific to it (CORS origins, cookie transport and CSRF, CSP, drag-and-drop, TypeScript model generation, hosting and domain, mobile-browser support); Google ID-token audience allow-list; enforcement of a minimum app version and the "update required" response being returned (the header is only defined); PDF sharing; tablet optimization; production hosting.

**Temporary demo scope (ADR-0027):** a web client with login/register and a read-only dashboard is built for the 2026-12-23 demo only. It keeps the bearer token in memory (a temporary exception to ADR-0004), is Hebrew only, and is not deployed. The exception ends when the post-demo cookie + CSRF web card is Done. See `docs/decisions/0027-web-demo-client.md`. Approved by owner, 2026-12-21, relayed by ceo: "Add ADR-0027, a short note in Spec 10 and Spec 04, the backlog rows and the ADR index row. Reviewer is Odelia. Do not merge."

**Temporary demo scope (ADR-0027 Amendment 1, Proposed):** the demo web client also has the import flow (Spec 02), under the same constraints: bearer token in memory, Hebrew only, not deployed, and the exception ends with the cookie + CSRF web card. The web-only `month` URL parameter on the web dashboard route is a web client change, not an API change. Effective only once Amendment 1 is Accepted. See `docs/decisions/0027-web-demo-client.md`. Approved by owner, 2026-12-21, relayed by ceo: "Approve a one-line temporary note in Spec 02 §Out of slice 1 and a matching one in Spec 10 §Slice 1."

### Acceptance criteria (slice 1)

- **AC-10.1** `api/openapi.yaml` exists in the repository, passes the contract lint command (`npx @redocly/cli lint api/openapi.yaml` with zero errors, ADR-0015), and describes every slice-1 endpoint. Changes to the API change the contract in the same or an earlier commit than the code.
- **AC-10.2** Every slice-1 endpoint is under `/api/v1`, and no endpoint exists in a per-client variant (no `/android/...`).
- **AC-10.3** Server responses validate against the contract schemas in integration tests (ADR-0005).
- **AC-10.4** Kotlin models are generated from the contract; the CI check fails when a generated file differs from the contract (ADR-0011).
- **AC-10.5** All amounts in responses are integer agorot with `currency: "ILS"`, with no floating-point values; `transactionDate` is `YYYY-MM-DD`; timestamps are UTC ISO 8601.
- **AC-10.6** All error responses (4xx and 5xx) of all endpoints have the body `{ code, message, details[] }` of ADR-0012: `code` is `UPPER_SNAKE_CASE` from the ADR-0012 list, `message` is English and contains no user data, and `details` is always present (an empty array when there is nothing to add). The Android app translates the error `code` into Hebrew and English (ADR-0002) and shows a generic message for an unknown code. An unknown route returns HTTP 404 `NOT_FOUND`; an unexpected error returns HTTP 500 `INTERNAL_ERROR`; request bodies with an unknown field return HTTP 400 `VALIDATION_FAILED` (detail `UNKNOWN_FIELD`).
- **AC-10.7** List endpoints use the pagination and sorting rules of ADR-0012: `{ items, nextCursor }`, `cursor` and `limit` (1 to 50, default 50), no total count; the transactions list uses cursor pagination with 50 per page (Mini-Spec 08), and the imports list is newest first (Mini-Spec 02). Categories and import sources are not paginated.
- **AC-10.8** The contract defines the app-version request header `X-App-Version` (Q13). The Android app sends it on every request; a request without it, with an old version, or with an unknown version is served normally (no enforcement in slice 1).
- **AC-10.9** The contract defines the "update required" response (HTTP 426, code `APP_UPDATE_REQUIRED`), the Android app has an "update required" screen for it, and no slice-1 server code path returns it.
- **AC-10.10** The contract includes `GET /auth/me` returning `id`, `email`, `displayName`, and `language`, and `PATCH /auth/me` for `displayName` and `language` (Q6).
- **AC-10.11** The Android client ignores unknown response fields (a MockWebServer test returns an extra field and the screen still works), so adding fields does not break the released app.
- **AC-10.12** The Android project builds with minimum SDK 26. The release build uses HTTPS only; the base URL comes from the build variant; no secret is in the package (Mini-Spec 09). A debug build reaches the local development backend on the emulator (and on a phone on the same network if the team uses one); a local-network permission, if the targeted SDK level needs one, is declared only in the debug source set (B14; ADR-0015), and the S1-16 report states whether it was needed.
- **AC-10.13** The same account on a second device or session sees the same data (import, categories, corrections, language) after refresh.
- **AC-10.14** `GET /api/v1/health` is in the contract, needs no token, is not rate-limited, and returns HTTP 200 `{ "status": "ok" }` when the database is reachable, or HTTP 503 `SERVICE_UNAVAILABLE` in the error envelope when it is not; it returns no version, build, or environment information.
- **AC-10.15** Request bodies are strict: every request schema in the contract has `additionalProperties: false`, identifiers are 24-character lowercase hex strings (categories: a system key or `c_<ObjectId>`), property names are camelCase, and an id that is malformed, unknown, or another user's returns HTTP 404 with the resource's `*_NOT_FOUND` code, never 403.
- **AC-10.16** The error codes of ADR-0012 are all in the contract's error-code enum, and the contract holds, for each operation, the HTTP statuses and codes it can return (for example `EMAIL_ALREADY_REGISTERED` 409 on register, `CATEGORY_ARCHIVED` 409 on `PATCH /transactions/{id}`, `IMPORT_EXPIRED` 409 on commit).

### Open questions for the owners (slice 1)

None. The three earlier questions are answered by the owner decisions of 2026-12-10 (ADR-0012 accepted with its 41 values):

1. ~~How does the server learn the `client` value?~~ **Resolved (#7):** a required body field `client` on register and login (AC-01.21).
2. ~~Is `/health` in the contract and public?~~ **Resolved (#17):** yes, `GET /api/v1/health` (AC-10.14).
3. ~~Dashboard and transactions paths and shapes?~~ **Resolved by ADR-0012:** `GET /api/v1/dashboard?month=YYYY-MM` and `GET /api/v1/transactions` with the stated filters; the cto writes the exact schemas in the contract (S1-05).

### Open decisions of §8 resolved or deferred

See the marked list in §8 below.

---

## Long-term vision (text before the slice-1 decisions)

## 1. Purpose

Define how SmartSpend's two independent clients — a native Android application and a web application — share a single backend, and which rules keep them consistent, secure, and maintainable.

## 2. System Overview

| Component | Technology | Responsibility |
|---|---|---|
| Android client | Kotlin (native Android) | Mobile user interface for Android devices |
| Web client | React (TypeScript) | Browser user interface, including web-only features |
| Backend API | Node.js | Single shared server for both clients: authentication, authorization, business logic, file processing, AI integration, reports |
| Database | MongoDB | Single shared data store |

```
 ┌──────────────────────┐        ┌──────────────────────┐
 │  Android client      │        │  Web client          │
 │  Kotlin              │        │  React + TypeScript  │
 └──────────┬───────────┘        └──────────┬───────────┘
            │  HTTPS / JSON (REST)          │
            └───────────────┬───────────────┘
                   ┌────────┴────────┐
                   │ Node.js backend │──── AI service / PDF generation
                   └────────┬────────┘
                   ┌────────┴────────┐
                   │     MongoDB     │
                   └─────────────────┘
```

- **iOS is not supported.** No iOS application will be built in the initial release.
- Both clients are thin presentation layers. All business rules, financial calculations, AI processing, and authorization live in the backend.
- A user has **one account** and sees the **same data** on both clients. A transaction imported on Android appears on the web, and vice versa.

## 3. Shared API Contract

- The backend exposes one REST/JSON API consumed by both clients.
- The API contract shall be documented in a single machine-readable specification (for example, OpenAPI) stored in the repository.
- The contract is the source of truth for request and response shapes. Because the clients are written in different languages (Kotlin and TypeScript) and cannot share code, client models should be generated from, or verified against, the contract.
- Endpoints shall not be duplicated per client (no `/android/...` and `/web/...` variants of the same operation). Client-specific behavior is limited to authentication transport (see Section 5).
- Web-only features (see Mini-Spec 11) use ordinary endpoints of the shared API. They are "web-only" because only the web client exposes a user interface for them, not because the backend restricts them by client.

### 3.1 Versioning and Backward Compatibility

- API routes shall be versioned (for example, `/api/v1/...`).
- Android users may run older application versions for a long time, so backend changes shall be backward compatible within a major API version: add fields and endpoints rather than removing or renaming them.
- Breaking changes require a new API version or a documented deprecation period.
- The backend should support a minimum supported Android app version and return a clear "update required" response to older clients when necessary.
- The web client is always deployed at its latest version, but shall still tolerate unknown response fields.

### 3.2 Common API Conventions

- Monetary amounts are transmitted in a precision-safe representation (for example, integer minor units or decimal strings) together with a currency code. Clients must not perform authoritative financial calculations.
- Dates and times use ISO 8601. The reporting time zone rules are defined by the backend.
- Errors use a consistent structure (machine-readable code, user-safe message, optional field-level details) so both clients can display equivalent messages.
- List endpoints support pagination, sorting, and filtering consistently.

## 4. Feature Availability by Client

| Feature | Mini-Spec | Android | Web |
|---|---|---|---|
| Authentication (email/password, Google) | 01 | ✔ | ✔ |
| Bank file import | 02 | ✔ | ✔ |
| AI categorization and manual correction of a single transaction | 03 | ✔ | ✔ |
| Dashboard and analytics | 04 | ✔ | ✔ |
| Budget and monthly planning | 05 | ✔ | ✔ |
| Anomaly alerts | 06 | ✔ | ✔ |
| Monthly PDF reports | 07 | ✔ | ✔ |
| Profile, preferences, and corrections | 08 | ✔ | ✔ |
| Data management and deletion | 09 | ✔ | ✔ |
| **Transaction Workbench: bulk editing and categorization rules** | 11 | ✘ | ✔ |

- Results produced by a web-only feature (for example, categories changed in bulk, or rules applied to future imports) are visible on Android through the ordinary shared screens.
- The Android client may display a short note directing users to the web client for web-only features.

## 5. Client-Specific Requirements

### 5.1 Android Client (Kotlin)

- Native Android application written in Kotlin. Jetpack Compose is recommended for the user interface.
- Minimum and target Android SDK versions are an open decision. *(Resolved: minimum SDK 26, ADR-0011.)*
- Google Sign-In uses an Android-supported Google identity SDK (for example, Credential Manager with Sign in with Google).
- Session material is stored only in Android-appropriate secure storage (Android Keystore–backed encryption). Tokens must not be stored in plain `SharedPreferences`, logs, or external storage.
- Files are selected through the Android Storage Access Framework (system file picker).
- PDF reports can be opened and shared through the Android share sheet.
- Network communication uses HTTPS only; cleartext traffic is disabled for production builds.
- No secrets (AI keys, database credentials, Google client secrets) are included in the APK/AAB.

### 5.2 Web Client (React)

- Single-page application written in React with TypeScript.
- Supports current versions of major desktop browsers (Chrome, Edge, Firefox, Safari). A responsive layout is recommended, but the web client is designed primarily for desktop and laptop screens.
- Google Sign-In uses Google Identity Services for the web with a dedicated web OAuth client ID.
- Session material should be held in `HttpOnly`, `Secure`, `SameSite` cookies rather than in `localStorage` or `sessionStorage`. If cookie-based sessions are used, the backend shall apply CSRF protection.
- Files are selected through a standard file input and may also support drag-and-drop.
- PDF reports are downloaded through a short-lived authorized download.
- The web client shall use a Content Security Policy and shall never render transaction text as raw HTML.
- No secrets are included in the JavaScript bundle. Any value shipped to the browser is considered public.

### 5.3 Backend Requirements Arising from Two Clients

- The backend accepts Google ID tokens issued for both the Android OAuth client and the web OAuth client and verifies the audience against an explicit allow-list.
- CORS is restricted to the approved web client origins. Android requests are not browser requests and do not rely on CORS.
- The backend supports the authentication transport of each client (for example, bearer tokens for Android and cookies for the web) while applying identical authorization rules.
- Authorization and validation never depend on which client sent the request.
- Rate limits apply equally to both clients.

## 6. Recommended Repository Structure

```
/server     Node.js backend
/android    Kotlin Android application
/web        React web application
/api        Shared API contract (e.g., openapi.yaml)
/docs       Project documentation and mini-specs
```

Each client and the server have separate build, test, and deployment pipelines.

## 7. Acceptance Criteria

- The same account can sign in on Android and on the web and sees identical data.
- Data created on one client (imports, corrections, budgets, alert statuses) is visible on the other.
- Dashboard and report figures are identical on both clients for the same period.
- The API contract exists in the repository and both clients conform to it.
- Google tokens issued for an unlisted OAuth client are rejected.
- Requests from unapproved web origins are blocked by CORS.
- No secrets are present in the Android package or the web bundle.
- A backend release does not break the currently supported Android app version.

## 8. Open Decisions

- ~~Minimum Android SDK version.~~ **Resolved: 26 (Android 8.0), ADR-0011.** (Target and compile SDK: latest stable at S1-16; pinning is expected in ADR-0015.)
- ~~Android libraries (HTTP client, dependency injection, charting).~~ **Resolved: Retrofit + OkHttp + kotlinx.serialization, Hilt, Vico, ADR-0011.**
- ~~Web libraries (routing, data fetching, charting, UI components).~~ **Resolved: React Router, TanStack Query, Recharts, in-house components, ADR-0005; applies when the web client is built.**
- ~~Final session strategy per client (token lifetimes, refresh, revocation).~~ **Resolved: ADR-0004 (bearer token on Android; cookie on the web later).**
- Web hosting and domain; whether the web client and API share a domain. *(Same origin is chosen in ADR-0005 for the web client; production hosting is deferred.)*
- ~~Whether the web client must support mobile browsers, or only desktop browsers.~~ **Resolved: desktop browsers are the target, ADR-0005.**
- ~~How the API contract is used to generate Kotlin and TypeScript models.~~ **Resolved: OpenAPI Generator for Kotlin (ADR-0011); `openapi-typescript` for the web (ADR-0005).**
- The app-version header and the "update required" response (§3.1): **header defined in the contract now, enforcement later (owner decision Q13); details in ADR-0012.**
