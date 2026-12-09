# Slice 1 Backlog (Walking Skeleton)

Source of truth for the Trello board. Each item = one Trello card = one branch = one PR.
Cards **link** to specs and ADRs; they do not copy requirements. If a card and a spec disagree, the spec/ADR wins and the card is fixed.

**Trello board:** https://trello.com/b/L1VKJguv/smartspend
**Trello lists:** `Backlog (Mini-Specs)` → `Spec & Design` → `Ready` (decisions closed, dependencies done) → `In Progress` → `Code Review & Test` → `Done`; later work lives as EPIC cards in `Future / Out of Scope`.
**Labels in this file → Trello:** `server` → Server · `android` → Android · `web` → Web · `contract` → Contract · `infra`/`docs` → Tech / Chore · `decision` → Decision. Trello also has Android, AI & Data, Core / Must Have, Ready for Dev.
**Card title format:** `S1-NN Title` — branch name `s1-NN-short-name`.

---

## 0. Decisions and setup

| Card | Title | Labels | Depends on | Links |
|---|---|---|---|---|
| S1-01 | Verify Isracard export template; write `TEMPLATE.md` (no real data committed) | `decision` `docs` | — | ADR-0007, ADR-0003 |
| S1-02 | Create synthetic Isracard fixtures + `*.expected.json` | `server` | S1-01 | ADR-0007 §Consequences, ADR-0003 |
| S1-03 | Monorepo skeleton: npm workspaces, TypeScript, lint, Docker Compose Mongo, CI | `infra` | — | ADR-0005 |
| S1-04 | `CLAUDE.md` + agent definitions (`.claude/agents/`) | `docs` `infra` | — | AI_IMPLEMENTATION_GUIDE |

## 1. Contract

| Card | Title | Labels | Depends on | Links |
|---|---|---|---|---|
| S1-05 | `api/openapi.yaml` v1: error format, auth, categories, imports, transactions, dashboard | `contract` | — | Spec 10 §3, ADR-0004/0007/0009/0010 |
| S1-06 | Generate Kotlin API models from contract (OpenAPI Generator) + CI staleness check | `contract` `android` | S1-05, S1-16 | ADR-0011 |

## 2. Server

| Card | Title | Labels | Depends on | Links |
|---|---|---|---|---|
| S1-07 | Fastify app: config, pino redaction, error format, `/health` | `server` | S1-03 | ADR-0005, Spec 09 |
| S1-08 | Auth: register, login, logout, `/auth/me`; Argon2id; sessions with bearer token; rate limits | `server` | S1-05, S1-07 | Spec 01, ADR-0004 |
| S1-09 | Categories API: system list + custom CRUD/archive | `server` | S1-08 | ADR-0010, ADR-0008 |
| S1-10 | Import adapter interface + Isracard Excel parser | `server` | S1-02, S1-07 | ADR-0007 |
| S1-11 | Imports API: sources, upload → preview, commit, cancel, duplicates, 24h cleanup | `server` | S1-08, S1-10 | Spec 02, ADR-0007 |
| S1-12 | Categorization pipeline (user → rule stub → merchant map → AI stub → uncategorized) + merchant map | `server` | S1-09 | Spec 03, ADR-0008 |
| S1-13 | Transactions API: list (month, category, pagination), single-transaction correction | `server` | S1-11, S1-12 | Spec 03, 08 |
| S1-14 | Dashboard API: totals, by category, previous-month comparison | `server` | S1-13 | Spec 04, ADR-0009 |
| S1-15 | Cross-user authorization test suite (all endpoints) | `server` | S1-14 | Spec 09 §5 |

## 3. Android (primary client — ADR-0011)

| Card | Title | Labels | Depends on | Links |
|---|---|---|---|---|
| S1-16 | Android shell: Gradle project (min SDK 26), Compose + Material 3, Hilt, navigation, he/en strings + RTL, language switch, debug/release base URL, CI build | `android` | S1-03 | ADR-0011, ADR-0002 |
| S1-17 | Register / login / logout screens; bearer token in Keystore-backed storage; expired-session handling | `android` | S1-06, S1-08, S1-16 | Spec 01, ADR-0004 |
| S1-18 | Categories screen: create, rename, type, color, archive, delete | `android` | S1-09, S1-17 | ADR-0010 |
| S1-19 | Import flow: choose/create source → pick file (system picker) → upload → preview → confirm | `android` | S1-11, S1-17 | Spec 02, ADR-0007 |
| S1-20 | Transactions list + correct category (system and custom) | `android` | S1-13, S1-18 | Spec 03, 08 |
| S1-21 | Dashboard: totals, category chart (Vico), month picker, comparison (RTL-safe) | `android` | S1-14, S1-17 | Spec 04, ADR-0009 |

## 4. Finish

| Card | Title | Labels | Depends on | Links |
|---|---|---|---|---|
| S1-22 | End-to-end demo script with fixtures; update docs; slice 1 retrospective | `docs` | all | ADR-0001 |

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

## Suggested ownership

- **Person A:** server cards (S1-07 … S1-15) + contract (S1-05).
- **Person B:** Android cards (S1-06, S1-16 … S1-21) + Isracard template verification (S1-01, S1-02).
- The web client is not in slice 1 (ADR-0011); it is tracked as an EPIC in `Future / Out of Scope`.
- Each person reviews the other's PRs.
