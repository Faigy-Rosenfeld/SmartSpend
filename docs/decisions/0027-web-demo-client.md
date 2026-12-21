# ADR-0027 — Web Client for the Demo: Login and Dashboard, Bearer Token in Memory, Hebrew Only

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-21, relayed by ceo: "I accept ADR-0027" (Odelia Nakache, in chat); "I accept ADR-0027" (Faigy Rosenfeld, comment on PR #71, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/71#issuecomment-7909694096)
- **Date:** 2026-12-21
- **Resolves:** Owner decision 2026-12-21 (faigyrosenfeld: web for the Wednesday demo, option A "Minimal: login + dashboard"). Temporary exception to ADR-0001 §1, ADR-0011 (web in a later slice), ADR-0004 (web cookie transport and CSRF), Spec 10 §Slice 1 ("web not built") and Spec 04 §Out of slice 1 ("the web dashboard"). Applies ADR-0005 §Web and §Deployment topology without changing them.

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
