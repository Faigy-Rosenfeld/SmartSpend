# Slice 1 Backlog (Walking Skeleton)

Source of truth for the Trello board. Each item = one Trello card = one branch = one PR.
Cards **link** to specs and ADRs; they do not copy requirements. If a card and a spec disagree, the spec/ADR wins and the card is fixed.

**Trello board:** https://trello.com/b/L1VKJguv/smartspend
**Trello lists:** `Backlog (Mini-Specs)` → `Spec & Design` → `Ready` (decisions closed, dependencies done) → `In Progress` → `Code Review & Test` → `Done`; later work lives as EPIC cards in `Future / Out of Scope`.
**Labels in this file → Trello:** `server` → Server · `android` → Android · `web` → Web · `contract` → Contract · `infra`/`docs` → Tech / Chore · `decision` → Decision. Trello also has Android, AI & Data, Core / Must Have.
**Card title format:** `S1-NN Title` — branch name `s1-NN-short-name`.

---

## Demo path (live demo on Wednesday 2026-12-23)

**Goal:** one solid end-to-end flow on Android, shown live to our lecturer and recruiters: register / log in → import a synthetic Isracard-format Excel file → see the dashboard. Owner decision 2026-12-17, both partners.

Until the demo, the ceo plans and runs only the cards below, in dependency order. Every card still goes through the full flow (pm criteria, dev, qa, cto review, pm spec check, partner review); nothing is skipped to save time.

| Order | Card | Owner | Depends on |
|---|---|---|---|
| 1 | S1-08 Auth (PRs #43 → PR 2 → PR 3) | odelianakache | — (Done, PRs in review) |
| 2 | Seed-file PR (merchant map, transfer keywords) | odelianakache | — |
| 3 | S1-09 Categories API | odelianakache | S1-08 |
| 4 | S1-12 Categorization pipeline | odelianakache | S1-09, seed-file PR |
| 5 | S1-11 Imports API | faigyrosenfeld | S1-08, S1-10 |
| 6 | S1-13 Transactions API | odelianakache | S1-11, S1-12 |
| 7 | S1-14 Dashboard API | odelianakache | S1-13 |
| 8 | S1-16 Android shell (code PRs 1–3) | faigyrosenfeld | ADR-0023 Accepted |
| 9 | S1-06 Kotlin models | faigyrosenfeld | S1-05, S1-16 |
| 10 | S1-17 Login screens | faigyrosenfeld | S1-06, S1-08, S1-16 |
| 11 | S1-19 Import flow | faigyrosenfeld | S1-11, S1-17 |
| 12 | S1-21 Dashboard screen | odelianakache | S1-14, S1-17 |
| 12a | S1-36 ADR-0027 + spec notes + these cards (docs only) | both (cto writes, both accept) | — |
| 12b | S1-37 Web shell | faigyrosenfeld | S1-36 merged |
| 12c | S1-38 Web register / login / logout | faigyrosenfeld | S1-37 |
| 12d | S1-39 Web dashboard (PR A: API + mapping, PR B: screen) | odelianakache | S1-37 (PR A may branch from the S1-37 branch) |
| 12e | S1-40 Web demo styling (global CSS + CSS modules) | faigyrosenfeld | S1-39 |
| 12f | S1-41 Web import (PR A: upload → preview → confirm / cancel + minimal entry link, PR B: success card, history, top-bar Import button) | odelianakache | S1-40, ADR-0027 Amendment 1 (Accepted 2026-12-21) |
| 12g | S1-42 Web visual polish (PR A: restyle with the current tokens, PR B: ADR-0028 palette code) | faigyrosenfeld | S1-41 |
| 12h | S1-43 Android visual polish (PR A: restyle with the current tokens, PR B: ADR-0028 palette code) | odelianakache | — |
| 12i | S1-44 Web login and register: branded layout (panel on wide screens, header at 360 px) | odelianakache | S1-42 |
| 12j | S1-45 Android back arrow and bottom bar (PR D2: back arrow and import screens, PR E: bottom bar) | odelianakache | S1-43 |
| 13 | S1-22, demo part only: demo script and one full rehearsal on the demo machine | both | the cards above |

The server cards (Odelia) and the Android cards (Faigy) run in parallel. If one partner finishes her part first, she may take a card from the other's remaining list by agreement (the Owner line changes here first).

Web cut-off (owner rule, ADR-0027): if S1-38 or S1-39 is not merged by Tuesday 2026-12-22 18:00, the demo shows Android only and the web is shown as "in progress". The S1-22 rehearsal is never shortened for the web. If S1-40 is not merged by the same time, the demo shows the web without the S1-40 styling. For S1-41 (owner decision 2026-12-21, ADR-0027 Amendment 1 A1.6): if only PR A is merged by the same time, the web shows upload and preview; if PR B is also merged, the web adds the success card, history and the top-bar Import button; if neither, import is shown on Android only.

**After the demo** (not started before 2026-12-23 unless both owners decide otherwise): S1-15, S1-18, S1-20, S1-23, S1-24, S1-25, S1-26, S1-27, S1-28, S1-29, S1-30, S1-31, S1-33, S1-35, the rest of S1-22 (docs update and retrospective), and the web epics (beyond the S1-37 to S1-41 demo scope of ADR-0027 and its Amendment 1). S1-15 is deferred as a suite only: every card above still enforces and tests its own ownership checks (Spec 09 §5, ADR-0012).

**Before the demo, outside the cards:**
- Real file check: as soon as S1-10's parser can be run locally, an owner runs it on a real Isracard export on her own computer and checks the counts and errors. The real file, its rows and the output never go into the repo, a fixture, a prompt or a card (ADR-0003).
- Demo machine: the owners decide by 2026-12-19 where the demo runs (server and MongoDB via Docker Compose on a laptop; the app on a phone over USB or an emulator) and rehearse that setup once before S1-22.
- Open decisions that block demo cards are settled together, before the card starts: the Excel size limit (before S1-11) and the invisible direction marks in merchant names (before S1-12).

---

## 0. Decisions and setup

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-01 | Verify Isracard export template; write `TEMPLATE.md` (no real data committed) | faigyrosenfeld | `decision` `docs` | — | ADR-0007, ADR-0003, ADR-0014 |
| S1-02 | Create synthetic Isracard fixtures + `*.expected.json` | faigyrosenfeld | `server` | S1-01, S1-05 | ADR-0007 §Consequences, ADR-0018 §Consequences, ADR-0003, ADR-0014, ADR-0020 (adds the vendored SheetJS CE 0.20.3 per ADR-0020) |
| S1-03 | Monorepo skeleton: npm workspaces, TypeScript, ESLint + Prettier, Docker Compose Mongo 7, CI with gitleaks | odelianakache | `infra` | S1-04 | Spec 10 §6, ADR-0005, ADR-0014, ADR-0015 |
| S1-04 | `CLAUDE.md` + agent definitions (`.claude/agents/`) | odelianakache | `docs` `infra` | — | AI_IMPLEMENTATION_GUIDE |
| S1-23 | Verify the refund row, non-ILS charge row and multi-section export formats when real ones appear; check the total row against a real export with a rejected or non-ILS row and decide on a total-row check; check the D/F symbols of a real foreign-currency row (structure only, invented values) | faigyrosenfeld | `decision` `docs` | S1-01 | ADR-0016 §3, ADR-0007 (§Parsing: non-ILS charge rejected), ADR-0018 (Q3.2: second section with a different charge date, or with no charge-date line of its own, rejected), ADR-0021 §3 (total row: no check in slice 1, revisit), ADR-0022 §1 (D/F symbol table assumed), ADR-0003, Spec 02 (Sign rule B7, AC-02.12), `server/test/fixtures/isracard/TEMPLATE.md` §2, §6.2, §6.3 |
| S1-30 | Follow-up ADR: decompressed-size (zip-bomb) limit for `.xlsx` uploads and SheetJS read options (parser memory) | — | `decision` `docs` | ADR-0026 Accepted | ADR-0026 (Known gaps), ADR-0007, ADR-0018, ADR-0020 |

**S1-23 follow-up (S1-19 cto review, recommendation 1):** measure upload and commit time for a 10,000-row synthetic file; if over 5 s, add a per-call read timeout with an import-only interceptor in ImportsModule (`chain.withReadTimeout`), not in NetworkModule.

**S1-30 (after the demo, owner decision 2026-12-18: "the zip-bomb follow-up ADR (decompressed size and SheetJS read options)"):** ADR-0026 records the decompressed size of an `.xlsx` upload, the SheetJS read options and the parser's memory use as a known gap; S1-11 does not cover it before the demo. Agent: cto. The cto writes a Proposed ADR on the decompressed-size limit, the SheetJS read options and parser memory; the owners decide the limits when they accept it. Code changes follow in a separate card after the ADR is Accepted.

## 1. Contract

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-05 | `api/openapi.yaml` v1: error format, auth, categories, import sources, imports + history, transactions, dashboard, health | faigyrosenfeld | `contract` | S1-03, S1-04 | Spec 10 §3, Spec 04 (AC-04.4), ADR-0004/0006/0007/0009/0010/0012/0013/0015/0016/0017/0018/0019 |
| S1-06 | Generate Kotlin API models from contract (OpenAPI Generator) + CI staleness check | faigyrosenfeld | `contract` `android` | S1-05, S1-16 | ADR-0011 |
| S1-32 | Contract: reject year 0000 in the `Month` pattern | faigyrosenfeld | `contract` | S1-14 | ADR-0012, Spec 04 |

**S1-05 files outside `api/` (owner decision, 2026-12-10):** S1-05 may change `package.json`, `package-lock.json`, `redocly.yaml`, `.redocly.lint-ignore.yaml` (owner decision 2026-12-11, ADR-0019 §7), `.github/workflows/` and the contract-check row in Project Config (`CLAUDE.md`) to add the contract check; the changes are minimal and called out in the PR.

**S1-32 (S1-14 cto review follow-up):** the `Month` pattern in `api/openapi.yaml` (`^[0-9]{4}-(0[1-9]|1[0-2])$`) allows year 0000, so `GET /api/v1/dashboard?month=0000-01` passes validation and `previousMonth` in `server/src/dashboard/months.ts` returns `"00-1-12"`, which breaks the contract. The fix sets the year lower bound to 0001 (e.g. `^[1-9][0-9]{3}-(0[1-9]|1[0-2])$`) so such input returns 400 `VALIDATION_FAILED`; it checks every use of `Month` (the `$ref` uses and `DashboardMonth`), keeps the inline `firstMonth` pattern in the dashboard response in step with it, and checks whether the `Date` pattern has the same gap. `npm run contract:lint` keeps passing. Also in scope (owner decision 2026-12-20): a server test that `GET /api/v1/dashboard?month=0000-01` returns 400 `VALIDATION_FAILED`; no separate regression-test card. Agents (owner decision 2026-12-20): the cto changes the contract (`api/openapi.yaml`); backend-dev writes the server test (`month=0000-01` → 400 `VALIDATION_FAILED`). Out of scope: other endpoints' behavior and any server change except that test. Branch `s1-32-month-pattern-year-0000`.

## 2. Server

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-07 | Fastify app: config, pino redaction, error format, `/health` | odelianakache | `server` | S1-03, S1-05 | ADR-0005, ADR-0012, Spec 09 |
| S1-08 | Auth: register, login, logout, `/auth/me`; Argon2id; sessions with bearer token; rate limits | odelianakache | `server` | S1-05, S1-07 | Spec 01, ADR-0004 |
| S1-09 | Categories API: system list + custom CRUD/archive | odelianakache | `server` | S1-08 | ADR-0010, ADR-0008, ADR-0017 |
| S1-10 | Import adapter interface + Isracard Excel parser | faigyrosenfeld | `server` | S1-02, S1-07 | ADR-0007, ADR-0014, ADR-0018, ADR-0021, ADR-0022 |
| S1-11 | Imports API: import sources (`GET`/`POST /import-sources`), upload → preview, commit, cancel, history (`GET /imports`, `GET /imports/{id}`), duplicates, lazy 24h expiry | faigyrosenfeld | `server` | S1-08, S1-10 | Spec 02, ADR-0007, ADR-0013, ADR-0018 |
| S1-12 | Categorization pipeline (user rule → transfer keywords → merchant list → AI stub → uncategorized): shared normalization, whole-word longest-match merchant list, whole-description transfer keywords, user rules | odelianakache | `server` | S1-09, seed-file PR | Spec 03, ADR-0008, ADR-0016 |
| S1-13 | Transactions API: list (`GET /transactions`: month, category, uncategorized, cursor pagination), correction (`PATCH /transactions/{id}`, category only) that creates/replaces/removes the user rule | odelianakache | `server` | S1-11, S1-12 | Spec 03, 08, ADR-0012, ADR-0016 |
| S1-14 | Dashboard API (`GET /dashboard?month=`): totals with refunds netted (credits as negative numbers), transfers total, by category, previous-month comparison, `firstMonth` (earliest month with data, nullable `YYYY-MM`) | odelianakache | `server` | S1-13 | Spec 04, ADR-0009, ADR-0012, ADR-0016 |
| S1-15 | Cross-user authorization test suite (all slice-1 endpoints) | odelianakache | `server` | S1-14 | Spec 09 §5, ADR-0012 |
| S1-24 | CI: pin the MongoDB test binary version and cache it; also run the fixture generator on Node 22.13; also let a cancelled run cancel the android job | odelianakache | `infra` | S1-07 | ADR-0005 (Testing/CI) |
| S1-25 | Server: bound graceful shutdown with keep-alive connections | odelianakache | `infra` | S1-07 | ADR-0005, `server/src/app.ts`, `server/src/shutdown.ts`, `server/src/main.ts` |
| S1-28 | Server tests: set the Vitest worker count in `server/vitest.config.ts` | — | `infra` | — | ADR-0005 (Testing/CI) |
| S1-29 | Categories: optional partial unique index on custom category names; duplicate key → 409 `CATEGORY_NAME_TAKEN` | — | `server` | S1-09 | ADR-0010, S1-09 review notes |
| S1-31 | Transactions correction: log rollback failure, conditional rollback | — | `server` | S1-13 | Spec 08, Spec 03, ADR-0012 |
| S1-33 | S1-14 follow-ups: shared `monthRange` helper, split dashboard scenarios (one shared app), AC-04.9 empty-previous-month assertion | odelianakache | `server` | S1-14 | Spec 04 (AC-04.9), ADR-0009 |
| S1-34 | Server tests: find the cause of the load-related 5 s timeouts and propose the smallest fix (investigation only) | odelianakache | `infra` | — | ADR-0005 (Testing/CI), S1-28 note |
| S1-47 | Implement ADR-0029: safe handling of `.xlsx` uploads | — | `contract` `server` | S1-30, ADR-0029 Accepted | ADR-0029, Spec 02 (AC-02.11) |
| S1-48 | Bug (high priority): very long business names freeze the server at import confirm | faigyrosenfeld | `server` | — | Spec 03 (AC-03.3, AC-03.14, AC-03.15), ADR-0008, ADR-0016 |
| S1-49 | Delete one transaction: API | odelianakache | `contract` `server` | S1-13, S1-20, ADR-0030 Accepted | Spec 02, 08, 09, ADR-0030 |
| S1-51 | Personal note on a transaction: API | odelianakache | `contract` `server` | S1-50, ADR-0031 Accepted | Spec 08, 09, ADR-0031 |
| S1-55 | Bug: punctuation after a trailing number keeps the number in the business name | faigyrosenfeld | `server` | S1-48 | Spec 03 (AC-03.7, AC-03.14), ADR-0008, ADR-0016 §1 |

**S1-07 files outside `server/` (owner decision 2026-12-11):** S1-07 may change only the root `package-lock.json`; `.env.example` lives in `server/`.

**S1-07 split into two PRs on the same card (owner decision 2026-12-11):** PR 1 on branch `s1-07-fastify-app` (Node engines, app, config, logging, redaction); PR 2 on branch `s1-07b-errors-health` (errors, MongoDB, `/health`, contract tests), based on PR 1.

**S1-24 (owner decision 2026-12-11, both partners):** CI installs and caches the same MongoDB binary version the tests pin, instead of downloading the default version in the `mongodb-memory-server` postinstall and the pinned one on every run. S1-24 may change only `.github/workflows/ci.yml` (shared file, called out in the PR) and, if needed, the place the memory-server version is set, so it is defined once. Test changes are out of scope. Owner decision 2026-12-12, both partners: "4. The cto adds to the S1-24 backlog row (in PR #36): CI also runs the fixture generator on Node 22.13." (PR #36 was already merged, so this note came in a later docs PR.) A CI job on Node 22.13, the lowest version `engines` allows, runs `npm run fixtures:isracard -w server` and then fails if `git status --porcelain` is not empty; this job is also only a change to `.github/workflows/ci.yml`. Android job cancel fix (owner decision, odelianakache, recorded on the card 2026-12-31; seen on PR #119): also in `.github/workflows/ci.yml`, the `android` job's condition changes from `always()` to `!cancelled()`, keeping the check on `needs.changes.outputs.android`. Acceptance criteria: (1) cancelling a run also cancels the `android` job, with no force-cancel; (2) `android` still runs when the `changes` job fails; (3) `android` is still skipped when `changes` reports "false".

**S1-25 (owner decision 2026-12-12):** `app.close()` on SIGINT/SIGTERM can wait up to Fastify's `keepAliveTimeout` (72 s) when a keep-alive client has a request in flight at close. Spec check 2026-12-31 (Fastify 5.12.9): a request whose body or headers never finish has no limit at all, and `forceCloseConnections: "idle"` is already Fastify's default, so setting it changes nothing. S1-25 therefore bounds shutdown in `server/src/shutdown.ts`: on the signal, keep-alive connections close soon after their current response, and connections still open after 10 s are closed. It adds tests that close finishes within a bound while a keep-alive request is in flight and while an upload is stalled. Server shutdown only; hosting and deploy configuration are out of scope. No ADR covers shutdown; S1-25 changes no ADR.
The 10-second limit is guaranteed with the default `HOST=127.0.0.1`; with `HOST=localhost` a second listener is not covered (owner decision, Odelia, 2026-12-31: "document the localhost gap and leave the code as it is").

**S1-28 (after the demo, owner decision 2026-12-18: "set the worker count in vitest.config.ts, noting that the working command is npm test --workspace server -- --maxWorkers=4"):** plain `npm test` with all workers (about 30, one per test file) timed out at 5000 ms on the first test of a file on Odelia's machine. `npm test -- --maxWorkers=4` does not work: the root script forwards the flag to npm, which ignores it ("Unknown cli config"); the working command is `npm test --workspace server -- --maxWorkers=4`. Until S1-28 is done (the week of the demo), the owners' rule is that command, and CI is the final gate. S1-28 sets the worker count in the config so plain `npm test` is stable on the team's machines; whether to also raise `testTimeout` is settled in the card's spec check. Agent: backend-dev. S1-28 may change only `server/vitest.config.ts` and, if needed, the Test row in Project Config (`CLAUDE.md`, shared file, called out in the PR).

**S1-29 (after the demo, owner decision 2026-12-18: "the optional unique index for category names"):** S1-09 checks name uniqueness in the service, so parallel requests from one user could create a duplicate (cto recommendation, accepted for slice 1). S1-29 adds a partial unique index on `categories` `{ userId: 1, nameKey: 1 }` with `partialFilterExpression: { archived: false }`, and maps a duplicate-key error (E11000) on insert or update to 409 `CATEGORY_NAME_TAKEN`. The 50-category limit stays a service check. Behavior does not change, so no ADR. Agent: backend-dev. S1-09 is merged.

**S1-31 (after the demo, owner decision 2026-12-20; S1-13 cto review, recommendation 1):** in `server/src/transactions/service.ts` `correct()`, the rollback `setCategory` call ends with `.catch(() => undefined)`; if the rollback write also fails, the transaction stays corrected with no rule and no trace. S1-31 logs a non-sensitive event there (transaction id plus error class and code only, never the description) and makes the rollback conditional on the `updatedAt` it wrote, so it cannot overwrite a concurrent later correction, with tests for both. Out of scope: any other change. Agent: backend-dev. Branch `s1-31-correction-rollback-logging`.

**S1-33 (after the demo, owner decision 2026-12-20):** non-blocking cto review recommendations deferred from S1-14: (1) move the duplicated `monthRange` (`server/src/dashboard/repository.ts` and `server/src/transactions/repository.ts`) into one shared helper; (2) split the 15 dashboard scenarios in `server/test/dashboard/dashboard.test.ts` into one test each while keeping one shared app setup (`beforeAll`); (3) add the AC-04.9 empty-previous-month assertion to the dataset test (e.g. `?month=2026-02`, previous month 2026-01 empty). Out of scope: any behavior change and the `?month=0000-01` contract fix (S1-32). Agent: backend-dev. Branch `s1-33-dashboard-followups`.

**S1-34 (investigation and proposal only, no implementation):** the full server suite (`npm test`, all workers, one per test file) fails with `TestTimeoutError: Test timed out in 5000ms` in unrelated tests on Odelia's machine, a different set each run (S1-14, 2026-12-20); with `npx vitest run --maxWorkers=2` the same suite passed. S1-34 finds the cause of the load (worker count vs per-file mongod/app startup, import cost, shared setup) with evidence and posts the smallest fix as a proposal on the card, starting with a worker limit in `server/vitest.config.ts`, then brings it to the owner before anything is implemented. Relation to S1-28: S1-28 is the implementation card for the worker count; if the proposal is only a worker limit, the owner decides whether S1-28 covers it or this card's result replaces S1-28's scope. Out of scope: raising timeouts or skipping tests (needs the owner's approval), changing any test, and any code change before the owner approves the proposal. Agent: backend-dev (read-only investigation, may run the suite with different worker counts). No branch.

**Before S1-08 (owner decision 2026-12-11):** the cto proposes an ADR on runtime request validation from `api/openapi.yaml`.

**S1-47 (ADR-0029 Accepted by both owners 2026-12-29, merged in PRs #108 and #109):** the options chosen in ADR-0029: unpacked-size limit, file checks, SheetJS read options (§3), isolated parser, limit on the parser's answer, upload queue. The sentences it needs in `api/openapi.yaml` and Spec 02 (AC-02.11) come first. Tests: the list in ADR-0029 §7, plus an import whose distinct business names are very large in total (cto recommendation from the S1-48 review: `server/src/categorization/rules-repository.ts` sends them all in one database query). Out of scope: the long-name fix (S1-48), the Android read timeout (S1-54). Agent: backend-dev (cto for the contract). Branch `s1-47-xlsx-upload-limits`.

**S1-48 (found in the S1-30 cto review; merged in PR #110, 2026-12-29):** fixes the slow name handling in both `server/src/categorization/matching.ts` and `server/src/categorization/normalize.ts`, with time tests on long names; no limit on name length, and categorization results stay the same. Out of scope: the ADR-0029 upload limits (S1-47), punctuation after a trailing number (S1-55). Agent: backend-dev. Reviewer: odelianakache. Branch `s1-48-long-name-categorization`.

**S1-49 and S1-51 (ADR-0030 and ADR-0031 Accepted and the Spec 02, 08 and 09 changes Approved by both owners on PR #104, 2026-12-26):** order of work: S1-18 PR C, S1-20, S1-49, S1-50, S1-51, S1-52. Reviewer: faigyrosenfeld.
- S1-49 (branch `s1-49-delete-transaction-api`; agents: cto, then backend-dev): contract first, `DELETE /api/v1/transactions/{id}`. Then server: userId-scoped delete; store `userId`, fingerprint and `importId`; upload and commit count a match as a duplicate; regenerate web API types. Tests: cross-user 404, dashboard totals, re-import, repeated delete. Out of scope: whole-import delete, undo, Android.
- S1-51 (branch `s1-51-transaction-note-api`; agents: cto, then backend-dev): contract first, optional `note` (up to 200 characters) on `Transaction`; `PATCH` accepts `categoryId` and/or `note`. Then server: a note-only change creates no merchant rule and leaves the category source unchanged; redact the note in logs; regenerate Kotlin models and web types. Out of scope: search by note, editing amount, date or business name.

**S1-55 (approved by both owners, 2026-12-29: option A, no data change):** a number at the end of a business name is dropped also when punctuation follows it, in `server/src/categorization/normalize.ts`. Example (synthetic): `מכולת הדוגמה 123.` becomes `מכולת הדוגמה`; before the fix it became `מכולת הדוגמה 123`, so a correction made on the transaction `מכולת הדוגמה 123` (no dot) was missed for `מכולת הדוגמה 123.`. The fix follows the existing text of Spec 03 and ADR-0016 §1. Saved corrections whose stored name ends in a number stop matching; nothing is converted, and the user corrects that business once more. If real users' data exists before it ships, the owners choose again. It also updates the S1-48 tests that expect the old result. Out of scope: the long-name fix (S1-48). Agent: backend-dev. Reviewer: odelianakache. Branch `s1-55-trailing-number-punctuation`.

**Seed-file PR (not a card, ADR-0016 §4):** odelianakache delivers `server/src/categorization/merchant-map.json` and `server/src/categorization/transfer-keywords.json` in one small PR; faigyrosenfeld reviews. S1-12 becomes Ready only after it is merged.

## 3. Android (primary client — ADR-0011)

Every Android card: every UI element has a content description (TalkBack label); no text summaries in slice 1 (ADR-0016 §Consequences).

S1-16 to S1-21 are Hebrew only until S1-26: ADR-0023 §5 lists which English parts of their acceptance criteria are deferred.

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-16 | Android shell: Gradle project (min SDK 26), Compose + Material 3, Hilt, navigation, Hebrew strings + RTL (Hebrew only until after the demo), debug/release base URL, CI build | faigyrosenfeld | `android` | S1-03 | ADR-0011, ADR-0002, ADR-0015, ADR-0023 |
| S1-17 | Register / login / logout screens; bearer token in Keystore-backed storage; expired-session handling | faigyrosenfeld | `android` | S1-06, S1-08, S1-16 | Spec 01, ADR-0004 |
| S1-18 | Categories screen: create, rename, type, color, archive, delete | odelianakache | `android` | S1-09, S1-17 | ADR-0010, ADR-0017 |
| S1-19 | Import flow: choose/create source → pick file (system picker) → upload → preview (counts, rejected rows, sample) → confirm or cancel; import history screen | faigyrosenfeld | `android` | S1-11, S1-17 | Spec 02, ADR-0007, ADR-0013, ADR-0026, ADR-0023 §5 |
| S1-20 | Transactions list (filters, paging) + correct category (system and custom), with "future imports from this merchant will use this category" note; opened from a button on Home | odelianakache | `android` | S1-13, S1-18 | Spec 03, 08, ADR-0012, ADR-0016 |
| S1-21 | Dashboard: totals, transfers total line, one chart of the month's category totals (Vico) + category list, credit display (label per language: "Credit" in English, "זיכוי" in Hebrew), month picker (from `firstMonth`), comparison (RTL-safe) | odelianakache | `android` | S1-14, S1-17 | Spec 04, ADR-0009, ADR-0016 |
| S1-26 | After the demo: English strings, language switch and saved choice | — | `android` | S1-16, S1-17, S1-22 | ADR-0002, ADR-0012, ADR-0023 |
| S1-27 | CI: run the Android job only on Android changes | — | `infra` `android` | S1-16 | S1-08 PR 3 review (PR #49), `.github/workflows/ci.yml` |
| S1-35 | S1-21 deferred items (post-demo): previous-month comparison, transfers line, full TalkBack labels, zero rows, full month picker | — | `android` | S1-21 | Spec 04 (AC-04.7, AC-04.10, AC-04.23, AC-04.24, AC-04.25, AC-04.26), ADR-0009, ADR-0012, ADR-0016, ADR-0018, ADR-0023 §5 |
| S1-50 | Delete one transaction: Android | odelianakache | `android` | S1-20, S1-49, ADR-0030 Accepted | Spec 08, ADR-0030 |
| S1-52 | Personal note on a transaction: Android | odelianakache | `android` | S1-51, ADR-0031 Accepted | Spec 08, ADR-0031 |
| S1-53 | Import preview amounts: no sign, "זיכוי" on money in (not to start until the S1-20 answers PR is merged) | — | `android` | S1-19, S1-20 answers PR merged | Spec 08 (AC-08.33), Spec 02 |
| S1-54 | Android: slow import can show "no connection to the server" | — | `android` | — (relevant before S1-47 ships) | Spec 02, ADR-0029 |
| S1-59 | Android: show amounts and dates the same way on every screen | — | `android` | S1-20 PR A merged, S1-53, S1-35 | Spec 04 (AC-04.11, AC-04.20, AC-04.21), Spec 08 (AC-08.33), ADR-0002, ADR-0023 §5 |
| S1-60 | Android: after a lost answer in an import, check its status and show the real result | — | `android` | S1-54 | Spec 02 (AC-02.4, AC-02.7, AC-02.18), ADR-0029 §4 |

**S1-20 (owner decision 2026-12-26, both owners; faigyrosenfeld's agreement relayed by odelianakache):** the user opens the transactions screen from a button on Home.

**S1-20 split into three PRs on the same card (owner decision 2026-12-29, odelianakache):** run in order, each reviewed and merged separately; the card stays open until PR C is done. If a PR is not merged when the next one starts, the next branches from it. Item numbers refer to the card's "Acceptance Criteria" checklist; items 17-19 apply to all three.
- PR A (branch `s1-20a-transactions-list`): Home button, list, paging, rows, loading, empty and error states (items 1-3, 7-9, 16, 20-23). A categories load failure shows the error with retry (owner decision 2026-12-29, odelianakache).
- PR B (branch `s1-20b-transactions-filters`): month and category filters (items 4-6, 24).
- PR C (branch `s1-20c-transactions-correction`): category correction, messages, and the dashboard reflects a correction (items 10-15, AC-08.7).

**S1-50 and S1-52 (ADR-0030 and ADR-0031 Accepted and the Spec 08 changes Approved by both owners on PR #104, 2026-12-26):** agent: android-dev; reviewer: faigyrosenfeld.
- S1-50 (branch `s1-50-delete-transaction-android`): delete action on a transaction, confirmation dialog, loading and error states, list refresh; a 404 counts as already deleted; Hebrew strings and TalkBack labels. Out of scope: multi-select, swipe to delete, undo.
- S1-52 (branch `s1-52-transaction-note-android`): show, add, edit and clear the note in the transaction details (cto recommendation: the screen S1-20 opens from a list row, where the category is corrected); Hebrew strings and TalkBack labels. Out of scope: showing the note on the dashboard, search.

**S1-50, S1-52 and S1-53 (S1-20 answers, approved by both owners on PR #107, 2026-12-26):**
- S1-50: the delete dialog text (AC-08.23) is "למחוק את העסקה? אי אפשר לבטל. ייבוא חוזר של אותו קובץ לאותו מקור לא יחזיר אותה."
- S1-50 (AC-08.23) and S1-52 (AC-08.28): the Android texts are Hebrew only and English is added in S1-26; if S1-26 is done before one of these cards, that card adds its own English texts.
- S1-53: the import preview part of AC-08.33 is delivered by S1-53, not by S1-20. It changes only the sign and the label of the ILS amount and adds no foreign amount. Hebrew only until S1-26.

**S1-54 (found in S1-30 by reading the code, not tested yet):** first a test that shows the problem: a response slower than the default 10 s read timeout shows "no connection to the server". If confirmed, fix it for the import calls: a slow but successful import shows its real result, and a real connection failure still shows "no connection". Out of scope: server changes. Agent: android-dev. Branch `s1-54-android-import-timeout`.

**S1-54 cancel case and result (owner decisions 2026-12-29, faigyrosenfeld):** S1-56 once saw "no connection to the server" on cancelling the import preview, although the database showed the import as cancelled; the cause was not confirmed. A test confirmed the 10 s problem. Upload, confirm and cancel now wait 60 s for the answer; all other calls stay at 10 s, and the connect timeout stays 5 s. With no answer at all, "no connection" now appears after 60 s. Behavior after a lost answer is unchanged: a cancel that is never answered, or whose new connection closes, shows "no connection" and keeps the preview; when an already used connection closes, the HTTP client (OkHttp) sends the request again by itself, so a cancel that the server had done shows "not pending". Checking the import's status after a lost answer and showing the real result is S1-60 (https://trello.com/c/k4pKzsal).

**S1-59 (owner request 2026-12-29, odelianakache):** one shared amount and date formatter (the transactions list's, moved to a shared place), used by the dashboard and the import screens; the old formatters are removed. S1-53 comes first and uses the transactions list's formatter. Open question for both owners, not decided: show the upload date in Israel time (recommended) instead of the UTC date. Out of scope: the import preview's sign and "זיכוי" rule (S1-53), chart axis numbers, month names, web, English (S1-26), server and contract changes. Agent: android-dev. Branch `s1-59-android-amount-date-format`. Two recommendations from the cto's review of S1-53 (PR #130): (1) when `formatShekels` moves to a shared place, also move the "amount > 0 gives "זיכוי"" rule into one shared helper for the transactions list and the import preview, with no change in behavior; do not use it for the dashboard, where the credit label is on negative amounts (`DashboardMapper.kt`). (2) S1-59 starts after S1-35 (split into four PRs) as well as S1-53: S1-35 adds more `formatIls` uses in the dashboard, which S1-59 replaces.

**S1-60 (separate card approved 2026-12-29, faigyrosenfeld):** covers a lost answer to a confirm or cancel, including a cancel that the HTTP client sends twice. What the screen shows for each status is an owner decision before Ready. Open question, to decide before the app uses a hosted server: should an upload ever be sent again automatically? It can be sent twice the same way and leave a second pending import (read from the code, not tested; transactions are not doubled). Agent: android-dev. Branch `s1-60-import-status-check`.

**S1-16 split into three PRs on the same card (owner decisions 2026-12-17, faigyrosenfeld: "Split approved."; later the same day the language PR was dropped, Hebrew only until after the demo, ADR-0023 §5):** they come after PR 0 (docs only, branch `docs/s1-16-adr-0023`), run in order, and each depends on the one before. PR 1 starts only after ADR-0023 is Accepted.

1. PR 1 on branch `s1-16-android-shell`: Gradle project in `android/`, version catalog, ktlint, Android Lint, a Compose screen with the app name, Hebrew locale and RTL on any phone language, CI job.
2. PR 2 on branch `s1-16b-hilt-navigation`: Hilt, navigation, app scaffold with top bar, theme, placeholder home screen.
3. PR 3 on branch `s1-16c-network-base-url`: base URL per build variant, debug-only cleartext and local-network permission, `X-App-Version` header, health call from the debug build.

**S1-19 size criteria (Odelia's decision 2026-12-17, ADR-0026):** the app does not send a file over 5,000,000 bytes (pre-upload check); when the server answers 413 `IMPORT_FILE_TOO_LARGE`, the app shows the file-too-large message, not a connection reset or a generic network error.

**S1-21 demo scope (owner decision 2026-12-20):** the card moved from faigyrosenfeld to odelianakache; faigyrosenfeld reviews. The month picker is replaced by previous/next arrows that start on the current month (previous stops at `firstMonth`, next stops at the current month). Four items are deferred to S1-35: the previous-month comparison (AC-04.7), the transfers line (AC-04.24), full TalkBack labels with the automated check (AC-04.25), and zero rows (AC-04.26); the full month picker (AC-04.10, AC-04.23) moves to S1-35 too. The dashboard uses the real API from the start (fakes only in tests), reloads every time it is opened, and loads the user's categories for the category names; Home stays the start screen with one button to the dashboard.

**S1-35 (after the demo, not started before 2026-12-23; owner decision 2026-12-20):** the S1-21 items the owner deferred for the demo: the previous-month comparison with the percentage change per total (AC-04.7, ADR-0012); the transfers line, shown also when it is 0 (AC-04.24, ADR-0016 §3); a TalkBack label on every dashboard element with an automated check that fails when one is missing (AC-04.25); zero rows, listed but not drawn and never labeled "זיכוי" (AC-04.26, ADR-0018); and the full month picker from `firstMonth` through the current month, replacing the previous/next arrows (AC-04.10, AC-04.23). Hebrew only until S1-26 (ADR-0023 §5). Out of scope: English strings (S1-26) and any server or contract change. Agent: android-dev. Branch `s1-35-dashboard-deferred`. PR split (owner, faigyrosenfeld, 2026-12-31): (1) comparison, AC-04.7; (2) transfers line and zero rows, AC-04.24 and AC-04.26; (3) month picker, AC-04.10 and AC-04.23, reusing the month menu of the transactions screen; (4) TalkBack sweep and automated check, AC-04.25. Comparison: a category that appears only in the previous month is not listed (owner decision 2026-12-31). The owner is faigyrosenfeld, the reviewer odelianakache, and the start-date condition above no longer applies.

**S1-26 (after the demo, owner decision 2026-12-17):** English strings for every Android screen built by then, the language switch, the saved choice, and every other item that ADR-0023 §5 defers (ADR-0002). It also covers the language rules of ADR-0012 that need a switch: apply the account's language at sign-in and send `PATCH /auth/me` on a change. It is not part of the demo, so S1-22 does not wait for it. Its owner is decided after the demo.

**S1-27 (owner decision 2026-12-18: "Add the cto's suggestion (run the Android CI job only on Android changes) as a backlog card."):** server-only PRs should not wait on the Gradle job. GitHub Actions `paths` filters apply to a whole workflow, not to one job. If the `android` job is not a required status check on `main`, move it to its own workflow file with a `paths` filter. If it is (or will be) a required check, keep one workflow and skip the job with a job-level `if:` on a changed-files check instead, because a required check from a workflow that a `paths` filter skips stays pending and blocks the merge, while a job skipped by `if:` reports success. The paths are `android/**`, the workflow file itself and, once S1-06 generates the Kotlin models from it, `api/openapi.yaml`. S1-27 may change only `.github/workflows/` (shared file, called out in the PR).

## 3a. Web (demo only — ADR-0027)

Temporary exception to ADR-0011 for the 2026-12-23 demo: register / login / logout, a read-only dashboard and, under ADR-0027 Amendment 1 (Accepted 2026-12-21), import, Hebrew only, bearer token in memory only, never deployed (ADR-0027).

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-36 | ADR-0027 (web demo client) + temporary notes in Spec 10 and Spec 04 + web cards | both | `decision` `docs` | — | ADR-0001, ADR-0004, ADR-0005, ADR-0011, Spec 10, Spec 04 |
| S1-37 | Web shell: `web` workspace (Vite + React + TS), RTL Hebrew, router, i18n (he only), `openapi-typescript` types with a stale check, API client with the error envelope, Vite `/api` proxy, CI job | faigyrosenfeld | `web` | S1-36 | ADR-0005, ADR-0012, ADR-0015, ADR-0027 |
| S1-38 | Web register / login / logout; token in memory only; protected route to the dashboard; Hebrew messages per error code | faigyrosenfeld | `web` | S1-37 | Spec 01, ADR-0004, ADR-0012, ADR-0027 §2 |
| S1-39 | Web dashboard: totals, one Recharts chart of spending categories, category list, credit label, previous/next arrows, loading/empty/error + retry | odelianakache | `web` | S1-37 (S1-38 for the manual run) | Spec 04 (S1-21 demo scope), ADR-0009, ADR-0016, ADR-0027 §1 |
| S1-40 | Web demo styling: global CSS with the Material 3 baseline light colors, CSS modules for login / register / dashboard, RTL-safe logical properties | faigyrosenfeld | `web` | S1-39 | ADR-0005 §Web, ADR-0027, Spec 10 |
| S1-41 | Web import: source picker with create, file input + drag-and-drop with the 5 MB check, preview (counts, sample, rejected reasons), confirm / cancel, success card to the dashboard month, import history, Import button in the top bar (PR A: a minimal entry link; PR B: the full top-bar button) | odelianakache | `web` | S1-40, ADR-0027 Amendment 1 (Accepted 2026-12-21) | Spec 02, Spec 04, Spec 10, ADR-0003, ADR-0007, ADR-0013, ADR-0026, ADR-0027 Amendment 1 |
| S1-42 | Web visual polish: slim top bar with the current page underlined and a dashboard link, dashboard main-total card, white total cards with icons, rounded-top columns, pill bars, restyled import / history / detail with a clear current step and a large drop area, shared card / badge / error / button styles (PR A: current tokens; PR B: ADR-0028 palette code) | faigyrosenfeld | `web` | S1-41 | ADR-0027 Amendment 1, ADR-0028 (PR B), Spec 04 (display rules unchanged), ADR-0002 |
| S1-43 | Android visual polish: the approved look applied to the existing Android screens (PR A: current tokens; PR B: ADR-0028 palette code in Theme.kt) | odelianakache | `android` | — | ADR-0028 (PR B), ADR-0002, ADR-0011 |
| S1-44 | Web login and register: branded layout (dark green panel with logo, name and the existing subtle shapes next to the white form card on wide screens, a short green header at 360 px; styling only) | odelianakache | `web` | S1-42 | ADR-0027 §1, ADR-0028 §1 and §3, ADR-0002, Spec 01 (context only, unchanged) |
| S1-45 | Android back arrow and bottom bar: a top back arrow replaces the "חזרה" text button and a floating bottom bar on Home, Dashboard and History only (split from S1-43; PR D2: back arrow and import screens, PR E: bottom bar) | odelianakache | `android` | S1-43 | ADR-0028, ADR-0002, ADR-0011, Spec 02 AC-02.7 (leave dialog on the preview), Spec 04 (display rules unchanged) |

**S1-36 (docs only, ~150 lines):** adds ADR-0027 (Proposed → both accept), a short "Temporary demo scope (ADR-0027)" note under Spec 10 §Slice 1 and Spec 04 §Out of slice 1 (one note each, not a rewrite; owner approval of the spec change quoted per Ground Rule 2), the rows above, and ADR index row 0027. No code.

**S1-37 (~300–400 lines without lockfile and generated types):** shared files changed: root `package.json` (add `web` to workspaces), `CLAUDE.md` Project Config (Platforms row web → `web`, Active yes; add Web lint/test/build rows), `.github/workflows/ci.yml` (web job). Tests: Vitest + React Testing Library smoke test that the app renders RTL Hebrew; API client test for the error envelope and an unknown code. Out of scope: any screen beyond an empty Home.

**S1-38 (~300 lines):** `client: "web"` on register and login; the token lives only in memory (test: nothing is written to `localStorage` / `sessionStorage`); 401 from any call → back to login; logout calls `POST /auth/logout`. Same Hebrew messages as Android S1-17 for the same codes. Out of scope: cookies, CSRF, password reset, language switch.

**S1-39 (split like S1-21):**
- PR A (~250): `GET /dashboard?month=` and `GET /categories` hooks (TanStack Query), mapping to display rows (category names by key, credit rule on spending only, sort by absolute amount) with unit tests ported from the Android mapper tests.
- PR B (~350): the screen: totals, Recharts bar chart of spending only (RTL: first category on the right, value axis on the right, minus sign on the left), list with "זיכוי", arrows limited by `firstMonth` and the current month, four states. Manual check: same figures as Android for the same user and month.
- Out of scope: the S1-35 items, import, transactions.

**S1-40 (~200 lines):** one global CSS file with the Material 3 baseline light colors, matching Android's `ui/theme/Theme.kt` (`lightColorScheme` defaults; the chart uses the primary color like Android); CSS modules for the login, register and dashboard pages (spacing, a card for each total, chart color, month header). RTL-safe logical properties only (`margin-inline`, `padding-inline`, `inset-inline`), no left/right. Replaces the inline styles in `DashboardScreen.tsx` and `CategoryChart.tsx`. By owner request (2026-12-21) the card now also includes the UI upgrade (wordmark and subtitle on login and register, inline password show/hide, top bar with logout, stat cards, chart card, credit badge, empty and error cards), and its size is above ~400 lines by owner decision. Demo cut-off: merged by Tuesday 2026-12-22 18:00 (ADR-0027 cut-off rule above). Out of scope: any UI kit or CSS framework, dark mode, per-category colors (ADR-0017, values come in S1-18), new screens or behavior, server or contract changes.

**S1-41 (split like S1-39; ADR-0027 Amendment 1, Accepted 2026-12-21; owner `odelianakache`, reviewer `faigyrosenfeld`):** uses only the existing S1-11 operations (`listImportSources`, `createImportSource`, `uploadImport`, `commitImport`, `cancelImport`, `listImports`, `getImport`); no server or contract change.
- PR A (~400, branch `s1-41-web-import`): source picker with "create source"; file input and drag-and-drop zone; the client does not send a file over 5,000,000 bytes and shows the same message as a 413 `IMPORT_FILE_TOO_LARGE` (ADR-0026); preview with the counts, the sample rows and the rejected rows with a Hebrew reason; confirm and cancel; a Hebrew message for each import error code (wording as Android S1-19); a minimal entry link to the import page (a plain link, no history), so the page is reachable with PR A alone.
- If PR A is expected to exceed ~450 lines, the source picker (with "create source") moves to its own PR before PR A (owner decision 2026-12-21).
- PR B (~400, branch `s1-41b-web-import-result`, based on PR A): success card with the imported and duplicate counts and a button to the dashboard on the month of `dateRange.to` (not after the current month; current month when `dateRange` is null); the web dashboard route accepts a web-only `month` URL parameter for that button (web client change only, no API change); import history with cursor paging and one import's detail; the full Import button in the S1-40 top bar next to logout, replacing the minimal entry link of PR A.
- Nice-to-have, web-only, if time allows: the items marked NICE on the Trello card.
- Shared files touched: none expected. Tests and the manual run use only the synthetic Isracard fixtures (ADR-0003, ADR-0014); never a real export.
- Out of scope: server or contract changes, source rename or delete, transactions, categories, English, the S1-35 items.
- Demo cut-off (owner decision 2026-12-21): Tuesday 2026-12-22 18:00. If only PR A is merged, the web shows upload and preview; if PR B is also merged, it adds the success card, history and the top-bar Import button; if neither, import is shown on Android only (cut-off rule above). The S1-22 rehearsal is never shortened for the web.

**S1-42 (split into two PRs on the same card; owner `faigyrosenfeld`, reviewer `odelianakache`):** styling only on `web/src` (CSS modules, `global.css`, presentational markup, inline SVG icons, no new dependency), the approved look, using the current color tokens; no server, contract or behavior change; Hebrew RTL, existing texts, real data and accessibility labels unchanged. Owner decision 2026-12-22, faigyrosenfeld: PR A = the restyle with the CURRENT tokens (branch `s1-42-web-visual-polish`, about 400 lines at most, the dev reports early if it will exceed that); PR B (last PR of the card, branch `s1-42b-web-palette`, based on PR A, small: tokens and tests only) = the palette code of ADR-0028 (`web/src/global.css` tokens, `web/test/styles.test.ts` `BASELINE`), written only after ADR-0028 is Accepted by both owners and merged. PR B is also where the S1-40 wording "Material 3 baseline / `lightColorScheme` defaults" in this file is replaced by the ADR-0028 wording. Owner decision 2026-12-22, faigyrosenfeld: S1-42 moves to Done only after PR B (the palette).

**S1-43 (split into two PRs on the same card; owner `odelianakache`, reviewer `faigyrosenfeld`):** styling only on `android/`, the approved look, using the current color tokens; no server, contract or behavior change; Hebrew RTL, existing texts and `contentDescription` values unchanged. Left out: the tiny charts in the small cards, the bottom bar, and the totals on Home. Owner decision 2026-12-22, faigyrosenfeld: PR A = the restyle with the CURRENT tokens (branch `s1-43-android-visual-polish`, about 400 lines at most, the dev reports early if it will exceed that); PR B (last PR of the card, branch `s1-43b-android-palette`, based on PR A, small) = the palette code of ADR-0028 in `Theme.kt`, written only after ADR-0028 is Accepted by both owners and merged. The Android part is applied by odelianakache.

**S1-44 (owner `odelianakache`, reviewer `faigyrosenfeld`; owner decision 2026-12-22, both owners; reuse of `--main-card-shape` on the login panel accepted under ADR-0028 §2):** styling plus one presentational markup move on `web/src/auth/AuthForm.tsx` and `AuthForm.module.css`: the existing brand block (wordmark, subtitle, existing `LogoIcon`) leaves the white card and becomes a `--main-card` panel (wide screens, inline-start side) or a short header (720 px or less), with the dashboard main-card shapes (`--main-card-shape`). Existing texts, fields, validation, behavior, ids and accessibility labels unchanged; ADR-0028 tokens only; web only; at most 150 changed lines with tests (`styles.test.ts`, `layout.test.tsx`). No spec, ADR, server or contract change. Branch `s1-44-web-auth-branded-layout`. Delivered in PR #90 (merged 2026-12-23).

**S1-45 (split from S1-43; owner `odelianakache`, reviewer `faigyrosenfeld`; owner approval odelianakache, 2026-12-22; work starts after the demo):** styling and navigation chrome only on `android/app`, in two PRs. PR D2 (branch `s1-43d2-android-back-arrow`): a top back arrow replaces the "חזרה" text button, each screen supplies its own top bar and keeps its existing handler (this overrides the 2026-12-18 "app name only" top-bar decision), the preview leave-dialog test, `AppShellTest` and `MainActivityTest` updated, and the import preview, import source/file screen, import result screen and history restyled like the reference. PR E (branch `s1-43e-android-bottom-bar`, based on D2, starts only after D2 is merged): a floating bottom bar on Home, Dashboard and History only, hidden on History detail, login, register and the whole import flow. Owner decisions 2026-12-22 (odelianakache): the 20dp padding on the main Home card stays; if the D2 restyle takes it over 400 lines, the ceo reports first. Open cto recommendations to apply in D2: rename `TonalButton` to `SecondaryButton`; one filled button per screen on the import source step; future dev REPORTs include the fenced `ktlintCheck` output. Same data, actions, routes, text and `contentDescription` values; ADR-0028 colors only; icons are small vector drawables, no new dependency. No server, contract or web change.

**After the demo (cards not created yet):** web cookie transport + CSRF (contract → server → web, ends ADR-0027 §2; also covers the S1-41 import calls); web English + language switch (with S1-26); web transactions + correction, categories screen.

## 4. Finish

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-22 | End-to-end demo script with fixtures; update docs; slice 1 retrospective | both (shared) | `docs` | all except S1-26 | ADR-0001 |
| S1-56 | Update README | faigyrosenfeld | `docs` | — | ADR-0001, ADR-0003, ADR-0011, ADR-0027 |

**S1-56 (owner request faigyrosenfeld, 2026-12-29):** a root `README.md` in English: what SmartSpend does, only the features that work today, technologies, architecture, how to run and test it, planned features listed separately, and marked places for screenshots. It also marks what is built and what is planned in `docs/README.md`. Out of scope: a license (both owners decide), taking the screenshots, any code change. Agent: cto. Reviewer: odelianakache. Branch `s1-56-readme`.

---

## Card template (paste into the Trello card description)

```
Spec / ADR: docs/specs/NN-x.md §N, docs/decisions/NNNN-y.md
Scope: what this card delivers
Acceptance criteria: see checklist "Acceptance Criteria" (filled by pm from the spec)
Out of scope: what this card does not do
Depends on: <CARD-ID>, ... | -
Agent: pm | cto | backend-dev | android-dev | web-dev | human
**Owner:** <Trello username> | - (empty = /run-card claims it)
Branch: s<slice>-<NN>-<slug>
PR: - (filled when a PR exists)
Reviewer: the other partner (Trello username)
```

## Ownership

Split by feature, not by layer: each partner owns whole features (server + Android), so both write code in both stacks.
The **Owner** column above matches the **Owner:** line on each Trello card; the reviewer is always the other partner.

- **Odelia (`odelianakache`, GitHub `odelia50872`):** platform and data spine — S1-03 monorepo/CI, S1-07 Fastify app, S1-08 auth API, S1-15 cross-user auth tests; categories (S1-09 → S1-18); transactions (S1-12, S1-13 → S1-20); dashboard API (S1-14) and dashboard screen (S1-21).
- **Faigy (`faigyrosenfeld`, GitHub `Faigy-Rosenfeld`):** contract and Android platform — S1-05 OpenAPI contract, S1-16 Android shell, S1-06 Kotlin models, S1-17 auth screens; import (S1-01, S1-02, S1-10, S1-11 → S1-19).
- **Shared:** S1-22, run by hand.
- The Owner column was checked against the **Owner:** lines on the Trello cards on 2026-12-10; the Trello Owner lines are the current assignment (owner decision, 2026-12-10).
- S1-03 does not include the vibe-md.dev skills of the old CHORE-01 (owner decision, 2026-12-10).
- S1-03's allowed files also include a root `.gitattributes` (`* text=auto eol=lf`) (owner decision, 2026-12-11, both partners).
- S1-14 moved from Faigy to Odelia on 2026-12-10 by agreement: it aggregates the transactions collection built in S1-13.
- S1-21 moved from Faigy to Odelia on 2026-12-20 by owner decision; Faigy (`faigyrosenfeld`) reviews it.
- Change an owner only by agreement of both partners: update this file in a PR first, then the Trello card.
- The web client is not in slice 1 (ADR-0011) except the demo cards S1-36 to S1-41 (ADR-0027 and its Amendment 1); the rest is tracked as an EPIC in `Future / Out of Scope`.
