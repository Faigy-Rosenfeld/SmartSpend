# ADR-0001 — Slice 1 (Walking Skeleton) Scope

- **Status:** Accepted
- **Date:** 2026-12-01
- **Resolves:** Initial release sequencing

## Context
The full initial release (Android + web, AI, anomalies, PDF, Workbench) is too large to build at once. We need a thin vertical slice that runs end to end and proves the architecture, the API contract, and the agentic workflow.

## Decision
Slice 1 includes **only**:

1. **Android client only** (Kotlin; ADR-0011). No web client code in slice 1. *(Changed 2026-12-10: originally web only; the team made Android the primary product.)*
2. Email/password **registration, sign-in, sign-out, and `GET /auth/me`** (Mini-Spec 01 §3.2, §3.3, §3.6, §3.8).
3. **Import of the Isracard Excel export, with preview and confirmation** (ADR-0007, Mini-Spec 02).
4. **Deterministic categorization** + manual single-transaction correction (ADR-0008, Mini-Spec 03).
5. **Custom categories**: create, rename, archive, delete when unused (ADR-0010, Mini-Spec 08).
6. **Transaction list** (paginated, filter by month and category).
7. **Basic dashboard**: total income, total expenses, net cash flow, spending by category for a selected month, comparison with the previous month (Mini-Spec 04, ADR-0009).
8. Hebrew + English UI (ADR-0002).

Explicitly **deferred** to later slices: other banks and card companies, CSV and generic column mapping, Google Sign-In, password reset and email delivery, email verification, **web client** (React — later slice, secondary), AI categorization, budgets (05), anomaly detection (06), PDF reports (07), Transaction Workbench (11), account/data deletion UI (09), production hosting.
*Amended by ADR-0030: deleting one transaction is in slice 1; account deletion stays deferred.*

## Consequences
- The API is still designed for both clients (versioned, contract-first, cookie transport planned) so the web client can be added later without breaking changes.
- Password reset is missing in slice 1; acceptable because only synthetic test accounts exist (ADR-0003).

## Alternatives considered
- Minimal Android screen in slice 1 — proves the shared API earlier but roughly doubles slice-1 work.
  *Note (2026-12-10, owners, adoption Q14): the 2026-12-10 edit of Decision item 1 is kept as history; this alternative is overridden by the Decision and ADR-0011.*
- No dashboard — too thin to demonstrate product value.
