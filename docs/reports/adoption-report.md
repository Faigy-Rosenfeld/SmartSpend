# SmartSpend Adoption Report

Date: 2026-12-10
Status: Draft (adoption findings, not decisions)

Sources: pm adoption REPORT and cto adoption REPORT (merged, de-duplicated). Each finding cites its source. Nothing here is a decision; every open point is a question for the owner.

## Summary

**Read:** specs 01-11 in `docs/specs/`, ADR-0001..0011 in `docs/decisions/`, `docs/plan/slice-1-backlog.md`, CLAUDE.md (Project Config), and the Trello board "SmartSpend".

**Board shape:** all 22 S1 cards exist (matches the backlog). Also on the board: one TEMPLATE card, 14 future/epic cards, 5 archived legacy cards. S1-04 is Done; S1-01, S1-03, S1-05 are in Ready; S1-02 and S1-06..S1-22 are in Backlog. No card has comments. All 11 ADRs are Accepted. Spec links: 0 broken.

**Key blockers:**
- No Approved spec: all 11 specs lack a `Status:` line; no `Approved-by` anywhere (Ground Rule 2). Slice 1 relies on specs 01, 02, 03, 04, 08, 09, 10.
- No API contract: `api/` does not exist (Ground Rule 7).
- No Acceptance Criteria checklist on any S1 card.
- S1-01, S1-03, S1-05 are in Ready with no checklist and no READY comment. S1-05 (owner faigyrosenfeld) is formally BLOCKED under Ground Rule 7.
- Project Config has no backend/Android commands, so backend DONE reports cannot pass report-guard.

**Counts:**
- Gaps: 22
- Contradictions: 20
- Ambiguities: 11
- Missing ADRs: 11
- Cards Without Acceptance Criteria: 9 findings (22 S1 cards affected)
- Recommended Next Steps: 8
- Questions for Owner: 22

## Gaps

Product and API behaviour
1. No API contract exists (`api/` missing); S1-05 is in Ready. (cto contract gaps; S1-05)
2. Transactions list (S1-13, S1-20, ADR-0001 item 6) has no default sort, page size or maximum, pagination style, month-filter semantics, or handling of uncategorized/archived categories. Spec 10 §3.2 says only "consistent"; specs 03/08 are silent. Path and shape are not fixed. (pm gap 1; cto unfixed endpoints; S1-13)
3. Single-transaction correction: spec 08 §2 says "edit descriptions or categories where permitted"; ADR-0001 item 4 says category only. Description editing and undo are undecided (spec 08 §6). (pm; cto)
4. Correction side-effects: spec 03 §3 and spec 08 §2 say corrections improve future matching; ADR-0008 has no learning. The slice-1 effect is undefined. (pm)
5. System-category type: the ADR-0009 refunds rule needs an "expense-type category"; ADR-0010 defines type only for custom categories. (pm)
6. Transfers: spec 03 §2/§5 and ADR-0009 require them; ADR-0008 does not say how `transfers` is assigned. (pm)
7. Merchant map (~50 merchants, ADR-0008) is not listed and no supplier is named; S1-12 cannot be tested against it. (pm)
8. Error format (spec 10 §3.2): only 5 codes exist (AUTH_INVALID_CREDENTIALS, RATE_LIMITED, IMPORT_UNSUPPORTED_TEMPLATE, CATEGORY_IN_USE, CATEGORY_NOT_FOUND; ADR-0004, 0007, 0010). Missing: envelope, validation, unauthenticated/expired, not found, file too large, row limit, upload rate limit, 50-category limit, macro-enabled file, duplicate category name. Needed by S1-05, S1-07. (pm; cto)
9. Register with an existing email: spec 01 §3.2 says prevent duplicates; spec 01 §3.3 and ADR-0004 say do not reveal existence. The response is undefined. (pm)
10. `/auth/me` fields and email validation are undefined (S1-08, S1-17). (pm)
11. Import sources and history: ADR-0007 §Sources has no endpoints; spec 02 §4 and spec 08 §2 require history and statuses (cancelled/expired/failed); ADR-0007 has only previewed/completed. No endpoint or screen in S1-11/S1-19. (pm; cto)
12. Pending-import storage: spec 02 §4 deletes raw files; ADR-0007 keeps a pending import for 24h. What is stored and the preview sample size are undefined. (pm)
13. App-version header (ADR-0011 §Networking, spec 10 §3.1 "update required"): header name, status and code undefined; no card covers it. (pm; cto)
14. Other unfixed endpoints: dashboard query (ADR-0009, S1-14), language preference (ADR-0002; no endpoint, spec or card; S1-16/S1-17 silent), `/health` (S1-07: in the contract or not). (cto)
15. Session `client` field (ADR-0004): no request field or header carries it. (cto)
16. S1-22 (demo/E2E, docs, retrospective) has no success criteria. (pm; S1-22)

Spec coverage
17. ADR-only S1 cards: S1-01, 02, 06, 09, 10, 16, 18, 22 (S1-04 links the AI guide only). S1-05 links spec 10 §3 and ADRs but not specs 01/02/03/04/08. No categories spec exists beyond ADR-0010 and spec 03 §2. Epics without a spec: More Import Sources, Production Deployment, FUTURE-01. (pm)

Project Config TBD and tooling
18. Backend, Android and web directories are TBD, though ADR-0005/0011 fix `/server`, `/android`, `/web` (S1-03, S1-16; web is an inactive epic). (cto; CLAUDE.md Project Config)
19. Backend test/build/lint commands are missing; this blocks every backend DONE via report-guard (S1-03). Android commands, JAVA_HOME and ANDROID_HOME (S1-16) and the S1-06 generation command row are missing. (cto)
20. No contract validation command is configured and no card adds it (S1-05 would be the natural card). `.claude/settings.json` already allows `npx @redocly/cli lint`, an implicit choice with no ADR. (cto)
21. `.env.example` is missing and no card creates it (S1-03 or S1-07 likely). (cto; CLAUDE.md)
22. Backlog vs board: backlog omits the Blocked list; the "Ready for Dev" label is mentioned in the backlog but is not a Project Config label and is unused; backlog S1-18 title omits "restore" (allowed by ADR-0010). (pm; cto)

## Contradictions

Status and process
1. Specs 01-11 have no `Status:` line; none Approved; no `Approved-by`. Ground Rule 2/7 cannot be met. (pm; cto; docs/specs/01..11)
2. ADR status-line format: Ground Rule 2 and cto.md expect a leading `Status:` line; ADRs use a `# ADR` heading then `- **Status:**`; ADR-0004, 0005, 0006 add trailing text. Values are valid. (cto)
3. ADRs missing template sections: no Context in ADR-0004, 0005, 0006; no Alternatives in ADR-0003, 0006, 0008. (cto)
4. Dependency mismatch: backlog S1-03 and S1-05 "Depends on: -" vs cards "S1-04"; card S1-05 also adds ADR-0006 as a link. (pm; cto; S1-03, S1-05)
5. S1-03 card title adds "(+ agreed vibe-md.dev skills from old CHORE-01)"; the backlog title lacks it. CHORE-01 is not on the board. (pm; cto; S1-03)
6. Backlog "Suggested ownership" (Person A server; Person B Android + S1-01/02) vs board: faigyrosenfeld owns S1-05, 10, 11, 14; odelianakache owns S1-18, 20. A/B never mapped to people. (pm; S1-05, 10, 11, 14, 18, 20)

Spec vs ADR
7. Spec 01 §3.1/§7 (Google sign-in, reset, web cookies/CSRF) vs ADR-0001 deferring them; S1-08 and S1-17 cite spec 01 with no slice-1 subset. (pm; cto)
8. Spec 02 §3 "Start with CSV" and §7 CSV acceptance criteria vs ADR-0007 (Isracard Excel). §3 has an override note, §7 does not. (pm; cto)
9. Spec 02 §8 and spec 03 §6 open decisions are resolved by ADRs but not marked resolved (only spec 08 §6 is). (pm)
10. Spec 04 §3 (week-over-week, custom range, time-series, drill-down, text summaries) vs ADR-0009 and ADR-0001 item 7 (month vs previous month, category chart only); S1-21 has no drill-down. (pm; cto)
11. Spec 03 §5 AC (low-confidence review, AI invalid-output tests) vs ADR-0008 (AI stub; needsReview = source none). (pm)
12. Spec 09 §5 (cross-user tests for budgets, alerts, etc.) vs S1-15 "all endpoints". (pm)
13. FUTURE-01 defers "accessibility improvements" vs spec 04 §3 accessible text summaries. (pm)

ADR vs ADR
14. ADR-0001 was edited in place after Accepted ("Changed 2026-12-10: originally web only"); its Alternatives still reject "Minimal Android screen in slice 1", contradicting its own Decision and ADR-0011. (cto)
15. ADR-0001 Consequences "cookie transport planned" vs ADR-0011 and ADR-0004 (bearer first on Android). (pm)
16. ADR-0003 fixtures path `server/test/fixtures/csv/` vs ADR-0007 Excel; `.gitignore` allows `**/test/fixtures/**/*.xlsx`; affects S1-02. (cto)
17. ADR-0006 §Currency "user maps the charged ILS amount" vs ADR-0007 §Consequences "no mapping screen in slice 1". (cto)
18. ADR-0005 "no plain-JavaScript source" vs `.claude/hooks/*.mjs` and `tools/trello/trello.py`; the tooling exemption is unstated. (cto)
19. ADR-0002 Decision is web-centric (`web/src/i18n`, react-i18next, `<html dir>`); Android rules appear only in Consequences. (cto)
20. ADR-0007: the charge sign is "expected" positive and flipped; unconfirmed until S1-01. (pm)

## Ambiguities

1. Spec 02 §5 schema is "finalized during implementation"; its fields (merchant, amount, category, categorizationStatus) differ from the ADRs (description, amountMinor, categoryId, categorySource, needsReview; merchant mapped into description). The final schema is unrecorded. (pm; cto)
2. Spec 01 §6 open decisions: email verification, account linking, sign out of all devices (ADR-0004 defers it). (pm)
3. Spec 04 §4 "refunds follow documented rules" is documented only in ADR-0009; spec 04 §6 currencies are only partly in ADR-0006. (pm)
4. Spec 08 §6: first-release preferences, undo, deletion workflow; spec 08 §2 preferences (currency, locale, category) vs ADR-0001 UI language only. (pm)
5. Spec 10 §3.1 "update required" and §3.2 "consistent" are undefined. (pm; cto)
6. ADR-0007 TEMPLATE.md path `server/src/import/templates/isracard/`, while S1-01 has no dependency on S1-03 (which creates `server/`). (pm; S1-01, S1-03)
7. S1-03 "agreed vibe-md.dev skills" are undefined and not recorded anywhere. (pm; cto)
8. Epic "S2 AI" mentions AI insights from old MS-06, which is not in spec 04. (pm)
9. Open decisions remain in specs 05 (4), 06 (5), 07 (5), 11 (5) and 09 §6 (6). Those specs are later-slice. (pm)
10. AC wording differs across the backlog template, the cards ("from linked sections, list in PR") and CLAUDE.md ("checklist filled by pm"). (pm; cto)
11. Branch names are truncated mid-word on 9 cards (S1-01, 02, 04, 06, 10, 12, 15, 20, 22) vs backlog "s1-NN-short-name". (pm; cto)

## Missing ADRs

1. API conventions (spec 10 §3.2): error envelope and codes, pagination style, sort params, ID format, OpenAPI version. (pm; cto)
2. Import sources and history: endpoints, statuses (previewed, completed, cancelled, expired, failed), pending-import storage (ADR-0007 gap; spec 02 §4; spec 08 §2; S1-11, S1-19). (pm; cto)
3. Transactions and dashboard endpoints: list filters/pagination, PATCH correction, dashboard query; description editing (spec 08 §2). (pm; cto; S1-13, S1-14)
4. Language preference API (ADR-0002 `preferences.language`; S1-08, S1-16, S1-17). (cto)
5. App version / update required: header, status, code (ADR-0011 §Networking; spec 10 §3.1). (pm; cto)
6. Lint/format tooling: server (ESLint/Prettier), Android (ktlint/detekt/Android Lint), contract linter (Redocly already allowed in settings). (cto)
7. Android targetSdk/compileSdk ("latest stable at S1-16"); if API 37, check local network protection for debug builds hitting a LAN backend. (cto)
8. Local environment config: MongoDB version, env variable scheme, config validation (ADR-0005 Docker Compose; CLAUDE.md `.env.example`; S1-03, S1-07). (cto)
9. Final transaction schema (spec 02 §5 vs ADR-0008). (pm; cto)
10. Fixtures path and Excel fixtures, with the ADR-0006 "user maps" wording (needed before S1-02). (cto)
11. Scope of "TypeScript everywhere" (app source vs tooling). (cto)

## Cards Without Acceptance Criteria

1. All 22 S1 cards have no `Acceptance Criteria` checklist. S1-04 is Done without one; S1-01, S1-03, S1-05 are in Ready with no checklist and no READY comment (READY step skipped); S1-02 and S1-06..S1-22 are in Backlog. The TEMPLATE card and the 14 epics are expected to have none. No card has comments. (pm; cto)
2. The AC line on cards says "from linked sections - list in PR" instead of "see checklist". (cto; all S1 cards)
3. The Spec/ADR field on 18 cards uses the short form ("specs/01", "ADR-0010") without a section; only S1-02, 03, 05, 15 give one. (cto)
4. S1-22 "Depends on: all S1 cards" is not an ID list. (cto; S1-22)
5. S1-22 Owner "odelianakache, faigyrosenfeld (shared)" and Reviewer "both": /run-card cannot run it. (cto; S1-22)
6. S1-03 has an extra line "Files outside the backend directory this card may change" (format only). (cto; S1-03)
7. `docs/plan/slice-1-backlog.md` has an outdated card template (no Depends on/Owner; agents "planner"/"qa"). (cto)
8. The "TEMPLATE - Task card" in Backlog has no ID; /standup may count it. (cto)
9. Cards that cannot get criteria until spec/ADR gaps close: S1-05 (spec 10 §3 only), S1-12 (merchant map), S1-13/S1-20 (list behaviour), S1-21 (dashboard scope), S1-22 (no criteria). (pm; cto)

## Recommended Next Steps

Ordered per Ground Rule 7. Each step needs the owner's decision first.
1. Decide the questions below; mark specs 01, 02, 03, 04, 08, 09, 10 as Approved scoped to slice 1 (owner action, or pm with the owner's verbatim instruction), with spec 02 §3/§7 aligned to ADR-0007 and items deferred by ADR-0001 marked. (Q1)
2. Pause S1-01, S1-03, S1-05 (back to Backlog or Blocked) until steps 1-5 are done. (Q2)
3. Owner decisions on product gaps (Q4-Q13) so specs and ADRs can be finalized.
4. cto proposes ADRs for the Missing ADRs list; owner accepts. Resolve ADR contradictions and status format. (Q3, Q11-Q17)
5. cto writes `api/openapi.yaml` only after no relied-upon ADR is Proposed.
6. pm fills the `Acceptance Criteria` checklist on each card from the Approved spec and comments READY. S1-01, S1-03, S1-05 first.
7. Fix card hygiene: Depends on, Spec/ADR sections, branch slugs, S1-03 title, S1-22 owner/criteria, backlog template. Sync board and backlog (backlog file first, via PR). (Q18-Q22)
8. Configure Project Config commands, directories and env example through S1-03/S1-16/S1-05, then dispatch cards.

## Questions for Owner

1. Which specs are to be marked Approved (cto suggests 01, 02, 03, 04, 08, 09, 10, scoped to slice 1)? May pm first add a "Slice 1" section to each, align spec 02 §3/§7 with ADR-0007, and mark items deferred by ADR-0001 (spec 01 §7, spec 04)?
   Recommendation (cto): yes.
2. Move S1-01, S1-03, S1-05 back to Backlog until the AC checklist and READY exist?
   Recommendation (cto): pm fills AC before dispatch; S1-05 is blocked regardless until a spec is Approved.
3. Write an API conventions ADR (error envelope, pagination, sort, IDs, OpenAPI version, validation and other missing error codes)?
   Recommendation (cto): yes, ADR-0012; cursor pagination sorted by transactionDate desc then _id; envelope `{code, message, details[]}`; OpenAPI 3.1.
4. Transactions list: default sort, page size and maximum, pagination, month-filter semantics, filters for uncategorized, archived categories and date range?
   Recommendation (cto): see Q3 (cursor pagination, transactionDate desc then _id).
5. Registering with an existing email: specific error or generic response?
6. `/auth/me` fields and email validation rules? Keep the language preference on the server per ADR-0002, and through which endpoint?
   Recommendation (cto): keep it; `PATCH /api/v1/auth/me` or `/me/preferences`; add to S1-08 and S1-17.
7. Editable transaction fields: category only (ADR-0001 item 4) or also description (spec 08 §2)? Is undo in slice 1?
8. Does a category correction affect other or future transactions from the same merchant in slice 1?
9. What are the types (income/expense) of system categories, needed for the refunds rule (ADR-0009)?
10. Who supplies the ~50-merchant map? Is transfers detection in slice 1, and how is `transfers` assigned?
11. Import sources and history: in slice 1? Which statuses? What is stored while an import is pending, and how big is the preview sample?
    Recommendation (cto): yes, ADR-0013; `GET/POST /api/v1/import-sources`, `GET /api/v1/imports`, `GET /api/v1/imports/:id`; statuses previewed | completed | cancelled | expired.
12. Does S1-21 (dashboard) include time-series, drill-down, custom range and week-over-week (spec 04), or month vs previous month only (ADR-0009)?
13. App-version header and "update required": now or later?
    Recommendation (cto): `X-App-Version` header and HTTP 426 `APP_UPDATE_REQUIRED` in the contract now, enforce later; record in ADR-0012.
14. ADR-0001 was edited in place after Accepted, and ADR status lines use a different format. How to handle both?
    Recommendation (cto): keep the edit as history with a one-line owner-approved fix to the stale Alternatives; change cto.md/CLAUDE.md to accept the `- **Status:**` format.
15. Fixtures path and Excel fixtures (ADR-0003 vs ADR-0007; ADR-0006 "user maps" wording)?
    Recommendation (cto): a small ADR superseding the ADR-0003 path with `server/test/fixtures/isracard/` and fixing the ADR-0006 wording; needed before S1-02.
16. Scope of "TypeScript everywhere" (ADR-0005)?
    Recommendation (cto): app source only (`server/`, `web/`); tooling exempt.
17. Tooling ADR (lint/format, contract linter, MongoDB version, targetSdk/compileSdk)?
    Recommendation (cto): ESLint flat + Prettier for the server; Android Lint + ktlint; Redocly CLI for the contract; MongoDB 7 in Docker Compose; pinned compile/targetSdk and a check of API 37 local network protection.
18. Who are Person A and Person B, and are the current Owner assignments on S1-05, 10, 11, 14, 18, 20 intended?
19. S1-03: which "vibe-md.dev skills" (CHORE-01 is not on the board)?
    Recommendation (cto): drop them from S1-03 and make a separate chore card if still wanted; also fix the backlog template to match CLAUDE.md.
20. What are the "done" criteria for S1-22 (demo, E2E, docs, retrospective), and how should its shared owner and "all S1 cards" dependency be handled?
21. Where does TEMPLATE.md live before `server/` exists, or may S1-01 create the folder?
22. AI insights (epic "S2 AI"): add to spec 04 for slice 2, or drop?
