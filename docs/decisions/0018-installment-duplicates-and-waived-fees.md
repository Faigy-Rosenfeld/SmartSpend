# ADR-0018 — Isracard Installment Rows (Duplicate Fingerprint) and Waived-Fee Rows

- **Status:** Proposed
- **Date:** 2026-12-10
- **Resolves:** S1-01 `TEMPLATE.md` §6 items 4 and 5 (installments; waived-fee rows). **Amends** ADR-0007 §Duplicates (voucher fingerprint) and adds two row types to ADR-0007 §Parsing. ADR-0007 itself is not edited until this ADR is Accepted.

## Context
Owner decision in chat (verbatim, 2026-12-10): "cto proposes a new ADR amending ADR-0007 §Duplicates (voucher + installment number) and recording the waived-fee rule (import with amount 0), before S1-10 and S1-11 start. Show it to us for acceptance."

S1-01 verified the Isracard Excel export structure (`server/test/fixtures/isracard/TEMPLATE.md`, on branch `s1-01-verify-isracard-export-templat`, not merged yet). Two row types found there are not covered by ADR-0007:

1. **Installment rows** (TEMPLATE.md §4, §6 item 4). Column H (`פירוט נוסף`) holds `תשלום N מתוך M`; on the last installment the cell has a second line `תשלום אחרון` (newline inside the cell). Column C (`סכום עסקה`) is the full purchase amount and column E (`סכום חיוב`) is this month's part. Each month's export has one row per open installment purchase. All installment rows of one purchase **share one voucher number** (column G).
   - ADR-0007 already maps `amountMinor` from the charged amount (column E), so each month's installment row is a separate transaction with this month's amount. This part needs no change.
   - ADR-0007 §Duplicates uses `hash(userId, sourceId, reference)` when a voucher is present. Installment 2 of a purchase (next month's file) would then get the same fingerprint as installment 1 and be **skipped as a duplicate**, and every later installment too. That is a data-loss bug, not a style issue.
2. **Waived-fee rows** (TEMPLATE.md §4, §6 item 5). C > 0, E = `0`, H = `הנחה ₪X.XX ` (with a trailing space), where X.XX equals C. Example (invented): `דמי כרטיס`, C `12.90`, E `0`. It is a fee charged and discounted to zero in the same row; it is **not** a refund (no negative amount, no separate credit row). ADR-0007 does not say whether a charged amount of 0 is accepted, rejected (`ROW_INVALID_AMOUNT`, ADR-0012) or skipped.

Spec 02 AC-02.19 requires every transaction row to be counted exactly once as accepted, rejected or duplicate, so each of these rows needs a defined outcome.

No contract (`api/openapi.yaml`) and no server code exist yet (S1-05, S1-10 and S1-11 are not started), so the change needs no data migration.

## Decision
The two rules the owners asked for are stated below as rules. Every detail the owners have not decided is listed under **Open questions for the owners** and is **not** decided by this ADR; the cto recommendation for each is marked as a recommendation only.

### 1. Installment rows
- An **installment row** is a transaction row whose column H, first line, contains the installment text `תשלום N מתוך M` (N = installment number, M = number of installments). How N and M are read is open question Q1.
- Each installment row is **its own transaction**: `amountMinor` ← column E (this month's charge) with the ADR-0006 sign flip, as in ADR-0007 §Parsing. Unchanged from ADR-0007.
- **Duplicate fingerprint when a voucher is present (amends ADR-0007 §Duplicates):** the fingerprint includes the voucher number **and** the installment number:
  `hash(userId, sourceId, reference, installmentNumber)`.
  For a row that is not an installment row, `installmentNumber` takes one fixed "no installment" value, so a non-installment row keeps exactly one fingerprint per voucher. The exact encoding is an implementation detail of S1-11, fixed in its tests; whether M is also included is open question Q2.
- The voucher-less fallback fingerprint of ADR-0007 stays as written unless the owners decide otherwise in open question Q4.
- Result: installment N of a purchase is imported once; re-importing the same month's file skips it as a duplicate (AC-02.5 still holds); next month's file imports installment N+1 as a new transaction.

### 2. Waived-fee rows (charged amount 0)
- A row with charged amount (column E) equal to **0** is **accepted** and imported as a transaction with `amountMinor = 0`, so the imported rows match the file and the user sees the waived fee. It is counted as `accepted` (or `duplicate` on re-import) in the AC-02.19 counts, never as rejected and never silently skipped.
- `amountMinor` is stored and returned as the integer `0`, never `-0` (the ADR-0006 sign flip of 0 must not produce negative zero in JavaScript).
- The row goes through the same pipeline as any other row: same mapping (ADR-0007), same duplicate fingerprint (§1 above; a waived-fee row is not an installment row), categorization at commit (ADR-0008, ADR-0016). Whether anything about a zero-amount row is treated specially (validation, categorization, dashboard, original amount) is open questions Q5 to Q9.

## Open questions for the owners
Each question needs an owner answer before ADR-0018 can be Accepted (or an explicit "accept the cto recommendation").

1. **Q1 — Parsing N and M from column H.** Which text is matched, and what happens when column H of a row is not the installment text?
   - a) Exact pattern on the first line: `תשלום <digits> מתוך <digits>`, after trimming and stripping Unicode direction marks (as TEMPLATE.md §1 does for the card line); the optional second line `תשלום אחרון` is ignored.
   - b) Validation: is a row with N < 1, M < 1 or N > M rejected (`ROW_INVALID_AMOUNT`, or a new row reason code in ADR-0012), or imported as a regular row?
   - c) A row whose H has no installment text (empty, `אתר חו"ל`, `הנחה …`, anything else) is a regular row with the "no installment" value. Is that right, including when E ≠ C (a partial charge with no installment text)?
   - cto recommendation: a) yes; b) reject with a new row reason `ROW_INVALID_INSTALLMENT` (needs an ADR-0012 amendment) rather than guessing; c) yes, regular row.
2. **Q2 — Is M (the number of installments) part of the fingerprint?** Including M separates two purchases that happen to share a voucher but have different plans; excluding M keeps the fingerprint stable if the card company ever changes the plan of an open purchase (that would otherwise import an installment twice). cto recommendation: exclude M (voucher + N only), as the owners' wording says.
3. **Q3 — Transaction date of installment rows.** TEMPLATE.md §3 says column A is the purchase date. For installment rows we have not verified whether column A shows the **original purchase date** (the same date on every month's row) or the date of this month's charge. If it is the original purchase date, then under ADR-0007 (`transactionDate` ← purchase date) and the dashboard month rule (ADR-0009, ADR-0016 §3: a transaction counts in the month of its `transactionDate`), **all installments of a purchase land in the purchase month**, and the dashboard shows nothing for the months in which they are actually charged. Options:
   - a) keep the purchase date (ADR-0007 as written; dashboard shows the whole purchase in the purchase month over time);
   - b) use the billing month of the file (TEMPLATE.md §2: title C2 month and year, H6 `לחיוב ב-DD.MM`) for installment rows, keeping the purchase date as an informational field;
   - c) verify with a second real export (two consecutive months) first, as a follow-up card like S1-23 for refunds.
   - cto recommendation: c) first, then decide between a) and b) in this ADR before S1-10 is Ready. This also decides whether installment rows need the "refund's own date" style rule that ADR-0016 §3 item 2 gives refunds.
4. **Q4 — Voucher-less fallback fingerprint.** If an installment row has no voucher, the ADR-0007 fallback `hash(userId, sourceId, transactionDate, amountMinor, normalizedDescription, occurrenceIndex)` gives installment 2 (from next month's file, with the same purchase date if Q3 a applies, usually the same amount, the same description and `occurrenceIndex` 0) the same fingerprint as installment 1, so it would be lost. Should the fallback also include the installment number? TEMPLATE.md §5 says the voucher appears in every transaction row, so this may never happen with real files. cto recommendation: yes, add `installmentNumber` to the fallback too (cheap, and the no-installment value keeps regular rows unchanged).
5. **Q5 — Is a zero amount allowed by the other documents?** ADR-0006 defines negative = money out, positive = money in, and says nothing about zero; ADR-0012 has the row reason `ROW_INVALID_AMOUNT` without saying whether 0 is invalid; the contract does not exist yet. Should ADR-0006 and the contract (S1-05) state explicitly that `amountMinor` may be `0` (for example `type: integer` with no `minimum`/`maximum`, and the documentation "0 = no money moved, e.g. a waived fee")? cto recommendation: yes, one clarifying line in ADR-0006 and in the contract description.
6. **Q6 — Which zero rows are accepted?** Only rows with E = 0 **and** H = `הנחה ₪X.XX` (trailing space trimmed), or every row with E = 0? And must X.XX equal C (TEMPLATE.md §4 says it does), otherwise reject? cto recommendation: accept every row with E = 0 and a valid ILS currency; do not cross-check the `הנחה` text (it is informational and its format is only seen once).
7. **Q7 — Categorization and review of zero rows.** A zero row goes through the categorization pipeline at commit (ADR-0016 precedence). If nothing matches, it becomes `uncategorized` with `needsReview = true` (ADR-0008, ADR-0016) and appears in the "to review" list for a row that moved no money. Options: a) treat it like any row; b) categorize it but set `needsReview = false`; c) give it a fixed system category (`fees` exists in ADR-0016 §2), which would change ADR-0008/ADR-0016 precedence. cto recommendation: a) — no special case; the user can correct it like any row.
8. **Q8 — Dashboard and lists.** A zero row adds 0 to every total, so the ADR-0009/ADR-0016 §3 sums do not change. Open: is it counted in "uncategorized split by sign" (ADR-0016 §3 — zero is neither sign); does a category whose only transaction in a month is a zero row appear in the dashboard category list and the chart (S1-21) with 0; does a zero row move `firstMonth` (AC-04.23) to its month; how does the transactions list (S1-20) show it (`0.00 ₪`, no credit label)? cto recommendation: a zero row counts as a transaction everywhere (it moves `firstMonth`, it is listed), contributes 0, and a category with spending exactly 0 is listed but not drawn in the chart; it is never shown with the credit label (ADR-0016 §3 shows the credit label only for a negative spending value).
9. **Q9 — Original amount fields.** ADR-0007 maps `originalAmountMinor` / `originalCurrency` ← columns C/D "when different from the charge". That rule was written for foreign-currency purchases. For an installment row C (full purchase) differs from E (this month's part), and for a waived-fee row C (12.90) differs from E (0), so both would store C as an "original amount" in ILS. Is that intended, or should these fields be filled only when the transaction currency (column D) differs from the charged currency (column F)? Also: what is the sign of `originalAmountMinor` (flipped like `amountMinor`, or as in the file)? cto recommendation: fill the original fields only when D ≠ F; flip the sign like `amountMinor`.
10. **Q10 — Should installment details be stored or shown?** Are `installmentNumber` / `installmentCount` kept on pending rows (`import_rows`, ADR-0013), on transactions, in the preview sample (ADR-0013) and in the transaction list item (ADR-0012), for example so the app can show "3 of 3"? Or are they used only to compute the fingerprint? cto recommendation: store both on pending rows and transactions (needed to recompute or audit fingerprints), but do not return them in the API in slice 1 (no screen needs them, like `reference` in ADR-0012).

## Consequences
- Later installments of a purchase are no longer lost as duplicates; re-importing the same file still adds nothing (AC-02.5); two genuine identical purchases without a voucher are still both kept (AC-02.6).
- Waived fees appear as transactions of 0 ₪; totals are unchanged; the row counts match the file (AC-02.19), and the total-row checksum of TEMPLATE.md §2 still holds.
- New fixtures (S1-02): a purchase in 3 installments across consecutive monthly files with one voucher (installment 1, 2, 3 including the `תשלום אחרון` second line), the re-import of one of those files, a waived-fee row, and — depending on Q1 b) — a malformed installment text. The ADR-0007 §Consequences fixture list grows accordingly.
- S1-10 (parser) reads the installment number from column H and accepts a charged amount of 0. S1-11 (imports API) uses the new fingerprint in both the upload and the commit re-check (ADR-0013). S1-05 (contract) documents that `amountMinor` may be 0 and any installment fields decided in Q10.
- **Documents to amend once this ADR is Accepted** (not edited now; one-line "Amended by ADR-0018" notes, as ADR-0016 did):
  - **ADR-0007** — §Duplicates (fingerprint with installment number; fallback per Q4), §Parsing (installment and zero-amount rows; original-amount rule per Q9; date rule per Q3), §Consequences (fixture list).
  - **ADR-0006** — §Amounts sign convention: zero allowed (Q5).
  - **ADR-0012** — row reason codes, if Q1 b) adds `ROW_INVALID_INSTALLMENT`; transaction list item fields, if Q10 returns installment fields.
  - **ADR-0013** — pending-row fields in "What is stored" and the preview sample fields, if Q10 stores or returns installment fields.
  - **ADR-0009 / ADR-0016 §3** — only if Q8 adds a display rule for zero rows or Q3 b) changes which month installments count in; ADR-0016 §1's statement that the ADR-0007 fingerprint is unchanged stays true for ADR-0016 itself.
  - **ADR-0008 / ADR-0016 precedence** — only if Q7 c) is chosen.
  - **Mini-Spec 02 (slice 1 section)** — the "Duplicate prevention by voucher number" bullet, AC-02.3 (mapping: installments, zero amount, date per Q3, original amount per Q9), AC-02.5 and AC-02.6 (installment cases), AC-02.12 (new row reason if any), AC-02.14 (fixture list), and new acceptance criteria for installments and waived fees (pm).
  - **Mini-Spec 03** — only if Q7 b) or c) is chosen.
  - **Mini-Spec 04** — only if Q3 b) or Q8 changes what the dashboard shows (e.g. AC-04.3, AC-04.23).
  - **`api/openapi.yaml`** — does not exist yet; S1-05 writes it with this ADR's rules (zero `amountMinor`, installment fields per Q10, row reason per Q1 b)).
  - **`docs/plan/slice-1-backlog.md`** — add ADR-0018 to the links of S1-02, S1-05, S1-10 and S1-11.
  - **`server/test/fixtures/isracard/TEMPLATE.md`** (S1-01) — §6 items 4 and 5 point to ADR-0018.
- S1-10 and S1-11 should not move to Ready until this ADR is Accepted (owner decision: "before S1-10 and S1-11 start").

## Alternatives considered
- **Keep the voucher-only fingerprint** (ADR-0007 as written) — loses every installment after the first; rejected by the owners' decision.
- **Voucher + charged amount** in the fingerprint — fails when two installments have the same amount (the usual case).
- **Voucher + transaction date** — fails if installment rows carry the original purchase date (Q3 a).
- **Import column C (full purchase) once, skip later installment rows** — matches "purchase" thinking but contradicts ADR-0007 (charged amount) and makes monthly totals differ from the card bill; TEMPLATE.md §6 item 4 already chose column E.
- **Skip zero-amount rows** (not counted) — breaks AC-02.19 (`totalRows = accepted + rejected + duplicates`) unless a fourth "skipped" count is added; hides a fee the user may want to see. Rejected by the owners' decision.
- **Reject zero-amount rows as `ROW_INVALID_AMOUNT`** — reports a valid row as an error on every monthly file that has a waived card fee.
