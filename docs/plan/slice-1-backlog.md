# Slice 1 Backlog (Walking Skeleton)

Source of truth for the Trello board. Each item = one Trello card = one branch = one PR.
Cards **link** to specs and ADRs; they do not copy requirements. If a card and a spec disagree, the spec/ADR wins and the card is fixed.

**Trello board:** https://trello.com/b/L1VKJguv/smartspend
**Trello lists:** `Backlog (Mini-Specs)` → `Spec & Design` → `Ready` (decisions closed, dependencies done) → `In Progress` → `Code Review & Test` → `Done`; later work lives as EPIC cards in `Future / Out of Scope`.
**Labels in this file → Trello:** `server` → Server · `android` → Android · `web` → Web · `contract` → Contract · `infra`/`docs` → Tech / Chore · `decision` → Decision. Trello also has Android, AI & Data, Core / Must Have, Ready for Dev.
**Card title format:** `S1-NN Title` — branch name `s1-NN-short-name`.

---

## 0. Decisions and setup

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-01 | Verify Isracard export template; write `TEMPLATE.md` (no real data committed) | faigyrosenfeld | `decision` `docs` | — | ADR-0007, ADR-0003 |
| S1-02 | Create synthetic Isracard fixtures + `*.expected.json` | faigyrosenfeld | `server` | S1-01 | ADR-0007 §Consequences, ADR-0003 |
| S1-03 | Monorepo skeleton: npm workspaces, TypeScript, lint, Docker Compose Mongo, CI | odelianakache | `infra` | — | ADR-0005 |
| S1-04 | `CLAUDE.md` + agent definitions (`.claude/agents/`) | odelianakache | `docs` `infra` | — | AI_IMPLEMENTATION_GUIDE |

## 1. Contract

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-05 | `api/openapi.yaml` v1: error format, auth, categories, imports, transactions, dashboard | faigyrosenfeld | `contract` | — | Spec 10 §3, ADR-0004/0007/0009/0010 |
| S1-06 | Generate Kotlin API models from contract (OpenAPI Generator) + CI staleness check | faigyrosenfeld | `contract` `android` | S1-05, S1-16 | ADR-0011 |

## 2. Server

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-07 | Fastify app: config, pino redaction, error format, `/health` | odelianakache | `server` | S1-03 | ADR-0005, Spec 09 |
| S1-08 | Auth: register, login, logout, `/auth/me`; Argon2id; sessions with bearer token; rate limits | odelianakache | `server` | S1-05, S1-07 | Spec 01, ADR-0004 |
| S1-09 | Categories API: system list + custom CRUD/archive | odelianakache | `server` | S1-08 | ADR-0010, ADR-0008 |
| S1-10 | Import adapter interface + Isracard Excel parser | faigyrosenfeld | `server` | S1-02, S1-07 | ADR-0007 |
| S1-11 | Imports API: sources, upload → preview, commit, cancel, duplicates, 24h cleanup | faigyrosenfeld | `server` | S1-08, S1-10 | Spec 02, ADR-0007 |
| S1-12 | Categorization pipeline (user → rule stub → merchant map → AI stub → uncategorized) + merchant map | odelianakache | `server` | S1-09 | Spec 03, ADR-0008 |
| S1-13 | Transactions API: list (month, category, pagination), single-transaction correction | odelianakache | `server` | S1-11, S1-12 | Spec 03, 08 |
| S1-14 | Dashboard API: totals, by category, previous-month comparison | odelianakache | `server` | S1-13 | Spec 04, ADR-0009 |
| S1-15 | Cross-user authorization test suite (all endpoints) | odelianakache | `server` | S1-14 | Spec 09 §5 |

## 3. Android (primary client — ADR-0011)

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-16 | Android shell: Gradle project (min SDK 26), Compose + Material 3, Hilt, navigation, he/en strings + RTL, language switch, debug/release base URL, CI build | faigyrosenfeld | `android` | S1-03 | ADR-0011, ADR-0002 |
| S1-17 | Register / login / logout screens; bearer token in Keystore-backed storage; expired-session handling | faigyrosenfeld | `android` | S1-06, S1-08, S1-16 | Spec 01, ADR-0004 |
| S1-18 | Categories screen: create, rename, type, color, archive, delete | odelianakache | `android` | S1-09, S1-17 | ADR-0010 |
| S1-19 | Import flow: choose/create source → pick file (system picker) → upload → preview → confirm | faigyrosenfeld | `android` | S1-11, S1-17 | Spec 02, ADR-0007 |
| S1-20 | Transactions list + correct category (system and custom) | odelianakache | `android` | S1-13, S1-18 | Spec 03, 08 |
| S1-21 | Dashboard: totals, category chart (Vico), month picker, comparison (RTL-safe) | faigyrosenfeld | `android` | S1-14, S1-17 | Spec 04, ADR-0009 |

## 4. Finish

| Card | Title | Owner | Labels | Depends on | Links |
|---|---|---|---|---|---|
| S1-22 | End-to-end demo script with fixtures; update docs; slice 1 retrospective | both (shared) | `docs` | all | ADR-0001 |

---

## Card template (paste into the Trello card description)

```
Spec / ADR: <links>
Scope: <one sentence — what this card delivers>
Acceptance criteria: <IDs or bullets copied from the spec section, max ~6>
Out of scope: <what NOT to do in this card>
Agent: <backend-dev | android-dev | planner | qa>
Branch: s1-NN-short-name
PR: <link when opened>
Reviewer: <the other team member>
```

## Ownership

Split by feature, not by layer: each partner owns whole features (server + Android), so both write code in both stacks.
The **Owner** column above matches the **Owner:** line on each Trello card; the reviewer is always the other partner.

- **Odelia (`odelianakache`, GitHub `odelia50872`):** platform and data spine — S1-03 monorepo/CI, S1-07 Fastify app, S1-08 auth API, S1-15 cross-user auth tests; categories (S1-09 → S1-18); transactions (S1-12, S1-13 → S1-20); dashboard API (S1-14).
- **Faigy (`faigyrosenfeld`, GitHub `Faigy-Rosenfeld`):** contract and Android platform — S1-05 OpenAPI contract, S1-16 Android shell, S1-06 Kotlin models, S1-17 auth screens; import (S1-01, S1-02, S1-10, S1-11 → S1-19); dashboard screen (S1-21).
- **Shared:** S1-22, run by hand.
- S1-14 moved from Faigy to Odelia on 2026-12-10 by agreement: it aggregates the transactions collection built in S1-13.
- Change an owner only by agreement of both partners: update this file in a PR first, then the Trello card.
- The web client is not in slice 1 (ADR-0011); it is tracked as an EPIC in `Future / Out of Scope`.
