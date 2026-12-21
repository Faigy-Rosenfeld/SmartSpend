# ADR-0027 — Web Client for the Demo: Login and Dashboard, Bearer Token in Memory, Hebrew Only

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-21, relayed by ceo: "I accept ADR-0027" (Odelia Nakache, in chat); "I accept ADR-0027" (Faigy Rosenfeld, comment on PR #71, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/71#issuecomment-7909694096)
- **Date:** 2026-12-21
- **Resolves:** Owner decision 2026-12-21 (faigyrosenfeld: web for the Wednesday demo, option A "Minimal: login + dashboard"). Temporary exception to ADR-0001 §1, ADR-0011 (web in a later slice), ADR-0004 (web cookie transport and CSRF), Spec 10 §Slice 1 ("web not built") and Spec 04 §Out of slice 1 ("the web dashboard"). Applies ADR-0005 §Web and §Deployment topology without changing them.
- **Amendment 1 (Accepted, 2026-12-21):** web import for the demo; see "Amendment 1" at the end of this file.

## Context
The owners want the live demo on 2026-12-23 to also show a web client: the same account, on the same API, showing the same figures as Android. Slice 1 is Android only (ADR-0001, ADR-0011), and the web session transport in ADR-0004 (HttpOnly cookie `ss_session` + double-submit CSRF) is not implemented: the contract defines only `bearerAuth`, and the server returns the session token in the body for both `client` values. There are about 1.5 working days before the demo, and each card goes through the full flow (pm, dev, qa, cto, partner review).

## Decision

### 1. Scope (demo)
- A web client in a new npm workspace `web` (stack per ADR-0005: Vite, React, TypeScript, React Router, TanStack Query, Recharts, `openapi-typescript`).
- Screens: register, login, logout, and a read-only dashboard for one month (totals, one Recharts chart of **spending categories only**, category list, previous/next month arrows), with the same display rules as the Android S1-21 demo scope (credit label "זיכוי", sort, arrow limits, loading / empty / error + retry).
- **Not in the demo web client:** import, transactions list and correction, categories screen, profile/language, previous-month comparison, transfers line, month picker (the S1-35 items), Workbench.

### 2. Session transport (temporary exception to ADR-0004)
- Register and login send `client: "web"` (already allowed by the contract). The web client sends `Authorization: Bearer <token>`.
- The token is kept **in memory only** (a module variable / React context). Never in `localStorage`, `sessionStorage`, a cookie set by JS, the URL, or logs. A page reload signs the user out; this is accepted for the demo.
- No CSRF token is needed: bearer requests skip CSRF (ADR-0004).
- Logout calls `POST /auth/logout` and clears the in-memory token.
- **The server and the contract do not change.**

### 3. Hosting (development only)
- Same origin per ADR-0005: Vite dev server serves the app and proxies `/api` to the local server. No CORS configuration is added.
- No production build is hosted. The demo runs on the demo machine (Odelia's computer, S1-22).

### 4. Language
- Hebrew only, `dir="rtl"` on the root, `he-IL` number and date formats, all strings in one resource file (react-i18next with one `he` namespace) so English can be added later. Same wording as the Android Hebrew strings where they overlap.
- The UI never renders transaction or category text as raw HTML (Spec 10 §5.2).

### 5. Ends
This exception ends when the post-demo web card for cookie transport + CSRF (to be created, server + contract + web) is Done. Until then the web client is demo-only and must not be deployed anywhere.

## Consequences
- The demo can show one account on two clients with identical figures (Spec 04: both clients use the same endpoint).
- XSS on the web page could read the in-memory token. Acceptable only for a local demo with synthetic data (ADR-0003); a blocker for any deployment.
- Shared files change in S1-37: root `package.json` (workspaces), `CLAUDE.md` Project Config (Platforms: web active in `web`; web commands), `.github/workflows/ci.yml` (web job), `eslint` / `tsconfig` if needed. Each is called out in the PR.
- Follow-up cards after the demo: web cookie + CSRF (server, contract, web), English and language switch for web, web import, transactions, categories.

## Alternatives considered
- **Cookie + CSRF now (ADR-0004 as written)** — rejected for the demo: contract + server + web work, not realistic by 2026-12-23.
- **Token in `localStorage`** — rejected: forbidden by ADR-0004 and Spec 10 §5.2, and survives reloads for no demo benefit.
- **Web import in the demo** — rejected by the owner (option A); Android shows the import.
- **No web in the demo** — rejected by the owner.

---

## Amendment 1 (Accepted) — Web import for the demo

- **Amendment 1 status:** Accepted
- **Amendment 1 Accepted-by:** owner, 2026-12-21, relayed by ceo: "I accept ADR-0027 Amendment 1" (Odelia Nakache, comment on PR #78, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/78#issuecomment-7923528083); "I accept ADR-0027 Amendment 1" (Faigy Rosenfeld, approving review on PR #78, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/78#pullrequestreview-6448262287)
- **Date:** 2026-12-21
- **Resolves:** Owner instruction 2026-12-21 (odelianakache, relayed by ceo): "web import is now in scope, using only the existing S1-11 import API with no server or contract change". Extends §1 (Scope) of this ADR; temporary exception to Spec 02 §Out of slice 1 ("upload from the web client and drag-and-drop"). Applies ADR-0003, ADR-0007, ADR-0013 and ADR-0026 without changing them.

This amendment was accepted by both owners on 2026-12-21 and is binding. The status line of this ADR (Accepted) covers §1 to §5 above; the Amendment 1 status line covers this section.

### Context
The owners now want the demo web client to also show the import flow, on the same account and API as Android S1-19. The S1-11 import API is merged and covers every step; the web client has the shell (S1-37), the session (S1-38), the dashboard (S1-39) and the top bar (S1-40).

### Decision

#### A1.1 Scope (extends §1)
- §1 "Screens" gains an import flow and an import history screen. "Import" is removed from §1 "Not in the demo web client"; every other item of that list stays out.
- The flow follows Spec 02 §In slice 1 (choose a source, pick a file, upload, mandatory preview, confirm or cancel), with a browser file input and drag-and-drop instead of the system file picker (Spec 02 §4 (long-term), "Web: through a browser file input, with optional drag-and-drop").

#### A1.2 API (no server or contract change)
Only these existing operations of `api/openapi.yaml` are used:
- `GET /api/v1/import-sources` (`listImportSources`) and `POST /api/v1/import-sources` (`createImportSource`, 409 `IMPORT_SOURCE_NAME_TAKEN` / `IMPORT_SOURCE_LIMIT_REACHED`; ADR-0013).
- `POST /api/v1/imports` (`uploadImport`, multipart `file` + `sourceId`) → 201 `ImportDetail` with status `previewed`, counts, `rejectedRows` (first 100) and `sample` (first 20 accepted, non-duplicate rows; ADR-0013 §Preview sample). Errors: 413 `IMPORT_FILE_TOO_LARGE`, 422 (`IMPORT_TOO_MANY_ROWS`, `IMPORT_UNSUPPORTED_TEMPLATE`, `IMPORT_MACRO_ENABLED_FILE`, `IMPORT_FILE_UNREADABLE`), 404 `IMPORT_SOURCE_NOT_FOUND`, 429 `RATE_LIMITED` (Spec 02 AC-02.9 to AC-02.11).
- `POST /api/v1/imports/{id}/commit` (`commitImport`) and `DELETE /api/v1/imports/{id}` (`cancelImport`), with 409 `IMPORT_NOT_PENDING` / `IMPORT_EXPIRED` (AC-02.2, AC-02.4, AC-02.7, AC-02.8).
- `GET /api/v1/imports` (`listImports`, cursor pagination, newest first) and `GET /api/v1/imports/{id}` (`getImport`) for the history (AC-02.16).

Types come from the generated `openapi-typescript` types of S1-37. If a step needs anything the contract does not have, the card stops and reports BLOCKED; it never adds a server route or a contract change.

#### A1.3 File size (ADR-0026, unchanged)
- The client does not send a file over **5,000,000 bytes** (`File.size > 5_000_000`; exactly 5,000,000 is allowed), the same limit and wording as the contract ("5 MB (5,000,000 bytes)", `uploadImport` and `UploadImportRequest.file`) and ADR-0026 §1. It shows the file-too-large message instead.
- A 413 `IMPORT_FILE_TOO_LARGE` from the server shows the same message, and a connection reset during upload shows the network error (ADR-0026 §8, as for Android).
- The client does not reject a file by its extension: the server detects the type from content (AC-02.10). An `accept` hint on the file input is allowed.

#### A1.4 Screens
- **PR A:** source picker with "create source"; file input and drag-and-drop zone with the 5 MB check; preview with the four counts (`totalRows`, `accepted`, `rejected`, `duplicates`), the sample rows and the rejected rows with a Hebrew text per row reason (row number and reason only: `RejectedRow`, ADR-0013; reasons per AC-02.12); confirm (commit) and cancel; a Hebrew message for each import error code. Reached by a route (for example `/import`) and by a minimal entry link to that route (a plain link on the dashboard page or in its top bar; no history and no top-bar "Import" button), so the import page is reachable in the demo with PR A alone (owner decision 2026-12-21).
- **PR B:** after commit, a success card with `counts.imported` and `counts.duplicates` and a button to the dashboard on the month of `dateRange.to` (limited to the dashboard's own month range from S1-39: not after the current month); when `dateRange` is null the button opens the current month (rule confirmed by the owner, 2026-12-21). To open that month, PR B adds a web-only `month` URL parameter to the web dashboard route (web client change only; no API or contract change). The import history screen (`GET /imports`, status, date range, counts, more pages by cursor) with the detail of one import (`GET /imports/{id}`). The full "Import" button in the S1-40 top bar, next to logout, which replaces the minimal entry link of PR A.
- Same Hebrew wording as the Android S1-19 strings where they overlap. Transaction descriptions in the sample are rendered as text, never as raw HTML (§4, Spec 10 §5.2).

#### A1.5 Unchanged rules
- §2 (bearer token in memory, no new token storage), §3 (Vite `/api` proxy, dev only, never deployed) and §4 (Hebrew only) apply to the import screens unchanged.
- **Synthetic data only (ADR-0003):** unit tests use invented values; the manual run and the demo upload only the synthetic Isracard fixtures in `server/test/fixtures/isracard/` (ADR-0014). A real export is never uploaded through the web client, attached to a card or pasted into a prompt.
- The file is sent once to the server and never stored by the client (no `localStorage`, IndexedDB or cache); the server never stores it either (AC-02.20).

#### A1.6 Delivery
- One card with two PRs, like S1-39 and S1-21: PR A (upload → preview → confirm / cancel, with a minimal entry link) and PR B (success card, history, top-bar "Import" button), PR B based on PR A. Branches: `s1-41-web-import` (PR A) and `s1-41b-web-import-result` (PR B), about 400 changed lines each.
- If PR A is expected to exceed ~450 changed lines, the source picker (with "create source") moves to its own PR, merged before PR A (owner decision 2026-12-21).
- **Cut-off (owner decision 2026-12-21):** at Tuesday 2026-12-22 18:00, if PR A is merged, the web demo shows upload and preview (the import flow up to confirm or cancel, reached by the minimal entry link); if PR B is also merged, the web demo adds the success card, the import history and the top-bar "Import" button; if neither is merged, import stays Android-only in the demo and the web is shown without import. The S1-22 rehearsal is never shortened for web import.

#### A1.7 Interaction with §5 (Ends)
This amendment adds no new exception to ADR-0004: the import screens use the §2 transport and end with it. The post-demo web cookie + CSRF card must also cover the import calls, including the multipart `POST /api/v1/imports`, which then needs the CSRF header like every other unsafe request.

### Consequences
- The demo can show one import on the web and its figures on both clients (Spec 02 §4: same endpoint, same preview).
- "Web import" leaves the "Follow-up cards after the demo" list of the Consequences above; web transactions, categories and English stay there.
- Spec 02 §Out of slice 1 still lists "upload from the web client and drag-and-drop"; the temporary demo-scope notes in Spec 02 §Out of slice 1 and Spec 10 §Out of slice 1 were approved by the owner on 2026-12-21 and are added in the same PR and are in effect now that Amendment 1 is Accepted.
- No shared file is expected to change (`api/openapi.yaml`, root `package.json`, CI, `CLAUDE.md` stay as they are).

### Alternatives considered
- **Keep web import out of the demo (original §1)** — replaced by the owner's instruction of 2026-12-21; it stays the fallback through the cut-off in A1.6.
- **One PR** — over the ~400-line guideline; the split keeps the upload-to-preview flow reviewable on its own.
- **Server-side check only for the 5 MB limit** — a 5 MB upload can end in a connection reset instead of the 413 reply (ADR-0025, ADR-0026 §8); the client check avoids sending it.
