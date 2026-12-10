# ADR-0006 — Money Representation, Time Zone, and Currency

- **Status:** Accepted (team chose integer agorot, ILS only, Asia/Jerusalem, Sunday week start, 2026-12-01)
- **Date:** 2026-12-01
- **Resolves:** Mini-Spec 10 §3.2 (precision-safe amounts, reporting time zone); Mini-Spec 04 §6 (week start, time zone; multiple currencies partially); Mini-Spec 02 §8 (currencies)

## Decision

### Amounts
- Stored and transmitted as **signed integers in minor units** (agorot): `amountMinor: -4590` means −45.90 ₪. Field `currency: "ILS"` (ISO 4217).
- **Sign convention:** negative = money out (expense), positive = money in (income or refund).
  *Amended by ADR-0018 §4: `amountMinor` may be `0` (no money moved, e.g. a waived fee); it is always the integer `0`, never `-0`.*
- No floating-point arithmetic on money anywhere in the backend. Parsing converts text directly to integer minor units.
  *Amended by ADR-0018 §6: Isracard amount cells are Excel numbers, not text; each is converted once, in the parser, to integer agorot by the rounding rule in ADR-0018 §6 (the rule lives there).*
- Clients only format amounts; they never compute authoritative totals.

### Currency (slice 1)
- Only **ILS** is supported. When a file has both an original-currency amount and a charged ILS amount, the user maps the **charged ILS amount**; the original amount and currency may be kept as optional informational fields.
  *Amended by ADR-0014: read "the user maps" as "the import adapter uses"; there is no user column mapping in slice 1 (ADR-0007).*
- Rows whose charged currency is not ILS are rejected with a clear validation error.

### Dates and time zone
- `transactionDate` is a **calendar date** (`YYYY-MM-DD`), not a timestamp; bank exports have no meaningful time of day.
- Reporting time zone: **`Asia/Jerusalem`**. "Current month" and week boundaries are calculated in this zone.
- **The week starts on Sunday.**
- Timestamps (`createdAt`, etc.) are stored in UTC and transmitted as ISO 8601.
