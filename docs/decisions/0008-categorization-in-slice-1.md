# ADR-0008 — Deterministic Categorization First, AI in Slice 2

- **Status:** Accepted
- **Date:** 2026-12-01
- **Resolves:** Mini-Spec 03 §6 partially (AI provider, redaction, confidence threshold, sync vs background, and cost controls are deferred to the slice-2 AI ADR)

## Decision
- Slice 1 implements the full **precedence pipeline** from Mini-Spec 03 and 11, with only some stages active:
  1. User correction — **active** (manual single-transaction edit).
  2. User-defined rule — interface present, always returns "no match" (Workbench comes later).
     - *Amended by ADR-0016: stage 2 is active (user rules from corrections); stage 3 checks transfer keywords before the merchant list, with whole-word, longest-match matching.*
  3. Deterministic system mapping — **active**.
  4. AI suggestion — interface present, always returns "no suggestion" (slice 2).
  5. `uncategorized` — **active** fallback.
- Each stage is a separate module implementing the same interface, so rules and AI plug in later without changing the pipeline.
- **System mapping:** a versioned JSON file `server/src/categorization/merchant-map.json` with entries `{ match, matchType: "contains" | "startsWith" | "equals", category }`, matched case-insensitively against the normalized description (Hebrew and English). Start with about 50 common Israeli merchants.
- The merchant map targets **system categories only**. Custom categories (ADR-0010) are assigned only by the user.
- Each transaction stores `categoryId` (system key or custom id, ADR-0010), `categorySource` (`user` | `rule` | `system` | `ai` | `none`), and `needsReview` (true when the source is `none`).
- A positive amount with no mapping becomes `uncategorized` like any other unmatched row; it is not automatically labelled as income.
- **System category keys** (from Mini-Spec 03 §2): `housing_utilities`, `groceries`, `restaurants`, `shopping`, `transportation`, `health`, `education`, `insurance`, `entertainment`, `travel`, `income`, `transfers`, `fees`, `savings`, `other`, `uncategorized`.
- Categorization runs synchronously inside the import commit step (at most 10,000 deterministic rows is fast enough).

## Consequences
- Slice 2 adds the AI stage with its own ADR: provider and model, fields sent, redaction, confidence threshold, synchronous vs background job, cost and rate limits.
