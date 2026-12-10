# ADR-0003 — Synthetic Data Only Until Production Policies Exist

- **Status:** Accepted
- **Date:** 2026-12-01
- **Resolves:** Defers Mini-Spec 09 §6 (retention, backups, encryption at rest, regulatory review) and Mini-Spec 03 §6 (AI data processing) until before production

## Context
Mini-Spec 09 requires retention, deletion, backup, and AI data-processing policies before real financial data is handled. Deciding all of these now would block development.

## Decision
- Until ADRs for retention, backups, encryption at rest, and AI data processing are **Accepted**, the system is used **only with synthetic or fully anonymized data**.
- **Real bank or card exports must never be committed to the repository, pasted into an AI tool, or uploaded to any shared environment.**
- Test fixtures live in `server/test/fixtures/csv/` and are hand-made or generated. A fixture modeled on a real bank's layout keeps only the column layout and formats; all values are invented.
  *Amended by ADR-0014: Isracard Excel fixtures live in `server/test/fixtures/isracard/` instead of `server/test/fixtures/csv/`.*
- Each fixture has a companion `*.expected.json` with the expected parsed result, used by tests and by agents.

## Consequences
- Production launch is blocked until the deferred policies are decided (tracked as a release-gate item).
- Security engineering rules from Mini-Spec 09 (authorization, no logging of descriptions, upload limits) still apply from day one.
