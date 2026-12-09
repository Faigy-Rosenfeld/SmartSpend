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
| [0009](0009-dashboard-calculation-rules.md) | Dashboard calculation rules (refunds count as income) | Accepted | 04 §4, §6 |
| [0010](0010-custom-categories.md) | Custom (personal) categories | Accepted | 08 §6 |
| [0011](0011-android-primary-client-and-stack.md) | Android is the primary client; Android stack (min SDK 26, Compose, Retrofit, Hilt, Vico) | Accepted | 10 §8, 04 §6; changes 0001 |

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
