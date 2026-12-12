# ADR-0018 — Isracard Installment Rows (Duplicate Fingerprint, Billing-Month Date), Waived-Fee Rows and Amount Precision

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "Both partners agree, 2026-12-11: Q3.1 a; Q3.2 as the ceo recommends (reject the file if C2 and H6 disagree or either is missing, and reject a file whose second section has a different charge date until a real multi-section export is seen; the cto adds that check to S1-23 through the backlog); Q3.3 and Q3.4 as recommended; Q11 and Q12a–c as the cto recommends. Set ADR-0018 to Accepted quoting these words, rebase the branch onto main, push it, and open the PR with Odelia as reviewer."
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "1. Both partners, 2026-12-11: a second section with no charge-date line of its own is also rejected (IMPORT_FILE_UNREADABLE) until a real multi-section export is seen; add it to S1-23's check. The cto updates ADR-0018 on the PR #20 branch, quoting these words, and pushes."
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "Both partners agree, 2026-12-11: 1. Spec questions: accept all three recommendations. A category at exactly 0 means only one whose transactions add up to 0; a zero row in Uncategorized counts on the spending side, so the cto adds that one line to ADR-0018 in PR #22 (same branch, quoting these words); AC-02.18 is enough for the error texts."
- **Date:** 2026-12-10 (updated 2026-12-11: amount precision, owner answers, Q3.1–Q3.4, Q11, Q12; Accepted 2026-12-11; second section without its own charge-date line rejected 2026-12-11)
- **Resolves:** S1-01 `TEMPLATE.md` §6 items 4, 5 and 6 (installments; waived-fee rows; amount precision). **Amends** ADR-0007 §Duplicates (voucher fingerprint), ADR-0007 §Parsing (installment rows, zero-amount rows, installment-row date, `purchaseDate`, original-amount rule, amount conversion) and the file-level cases of `IMPORT_FILE_UNREADABLE` (ADR-0012). The amended documents are updated in separate changes (see Consequences); this ADR is binding from now on.

## Context
Owner decision in chat (verbatim, 2026-12-10): "cto proposes a new ADR amending ADR-0007 §Duplicates (voucher + installment number) and recording the waived-fee rule (import with amount 0), before S1-10 and S1-11 start. Show it to us for acceptance."

Owner decision in chat by faigyrosenfeld (verbatim, 2026-12-11): "Amount precision: add it to ADR-0018 instead of ADR-0006 (convert each amount cell to integer agorot by rounding to 2 decimals before any math). Also fix the fee example in ADR-0018's Context to 10.00. Do not set ADR-0018 to Accepted yet: we will answer Q3.1–Q3.4 first."

S1-01 verified the Isracard Excel export structure (`server/test/fixtures/isracard/TEMPLATE.md`). Three findings there are not covered by ADR-0007:

1. **Installment rows** (TEMPLATE.md §4, §6 item 4). Column H (`פירוט נוסף`) holds `תשלום N מתוך M`; on the last installment the cell has a second line `תשלום אחרון` (newline inside the cell). Column C (`סכום עסקה`) is the full purchase amount and column E (`סכום חיוב`) is this month's part. Each month's export has one row per open installment purchase. All installment rows of one purchase **share one voucher number** (column G).
   - ADR-0007 already maps `amountMinor` from the charged amount (column E), so each month's installment row is a separate transaction with this month's amount.
   - ADR-0007 §Duplicates uses `hash(userId, sourceId, reference)` when a voucher is present. Installment 2 of a purchase (next month's file) would then get the same fingerprint as installment 1 and be **skipped as a duplicate**, and every later installment too — a data-loss bug.
   - Column A is the purchase date. Under ADR-0007 (`transactionDate` ← purchase date) and the dashboard month rule (ADR-0009, ADR-0016 §3: a transaction counts in the month of its `transactionDate`), installments could all land in the purchase month instead of the months they are charged.
2. **Waived-fee rows** (TEMPLATE.md §4, §6 item 5). C > 0, E = `0`, H = `הנחה ₪X.XX ` (with a trailing space), where X.XX equals C. Example (invented, as in TEMPLATE.md §4): `<fee name>`, C `10.00`, E `0`, H `הנחה ₪10.00`. It is a fee charged and discounted to zero in the same row; it is **not** a refund. ADR-0007 does not say whether a charged amount of 0 is accepted, rejected (`ROW_INVALID_AMOUNT`, ADR-0012) or skipped.
3. **Amount cells are Excel numbers** (TEMPLATE.md §3 notes and §6 item 6). Columns C and E are numeric cells (floating point), not text: whole amounts are stored as integers (`50`), others as decimals (`12.3`). ADR-0006 §Amounts forbids floating-point arithmetic on money and says "Parsing converts text directly to integer minor units", which assumes text input.

Spec 02 AC-02.19 requires every transaction row to be counted exactly once as accepted, rejected or duplicate, so each of these rows needs a defined outcome.

No contract (`api/openapi.yaml`) and no server code exist yet (S1-05, S1-10 and S1-11 are not started), so the change needs no data migration.

## Decision

### 1. Installment rows — recognition and fingerprint
- **Recognition (Q1 a, c).** A transaction row is an **installment row** when the first line of column H, after trimming and stripping Unicode direction marks (as TEMPLATE.md §1 does for the card line), matches exactly `תשלום <digits> מתוך <digits>`; N = the first number (installment number), M = the second (number of installments). The optional second line `תשלום אחרון` is ignored. Any other column H (empty, `אתר חו"ל`, `הנחה …`, anything else) makes the row a **regular row**, also when E ≠ C.
- **Validation (Q1 b).** An installment row with N < 1, M < 1 or N > M is **rejected** with the new row reason code `ROW_INVALID_INSTALLMENT` (added to the ADR-0012 row reason list).
- **Amount.** Each installment row is its own transaction: `amountMinor` ← column E (this month's charge) with the ADR-0006 sign flip, as in ADR-0007 §Parsing.
- **Fingerprint with a voucher (amends ADR-0007 §Duplicates; Q2).** `hash(userId, sourceId, reference, installmentNumber)`. M is **not** part of the fingerprint. For a regular row, `installmentNumber` takes one fixed "no installment" value, so a regular row keeps exactly one fingerprint per voucher. The exact encoding is an implementation detail of S1-11, fixed in its tests.
- **Fallback fingerprint without a voucher (amends ADR-0007 §Duplicates; Q4).** `installmentNumber` is added to the ADR-0007 fallback: `hash(userId, sourceId, transactionDate, amountMinor, normalizedDescription, installmentNumber, occurrenceIndex)`, with the same "no installment" value for regular rows. The fallback keeps `transactionDate` (not `purchaseDate`, §3).
- **Stored, not returned (Q10).** `installmentNumber` and `installmentCount` (M) are stored on pending rows (`import_rows`, ADR-0013) and on transactions (null for regular rows). They are not returned by the API in slice 1 (not in the preview sample, not in the transaction list item).
- Result: installment N of a purchase is imported once; re-importing the same month's file skips it as a duplicate (AC-02.5); next month's file imports installment N+1 as a new transaction.

### 2. Billing month and `transactionDate` of installment rows
- **Owner rule (Q3):** installment rows are counted in the statement's billing month (the month they are charged); the original purchase date is stored as well.
- **Charge date of the file (Q3.1 a).** The file's charge date is built from TEMPLATE.md §2: **day and month from H6** (`לחיוב ב-DD.MM`), **year from C2** (`<month name> <YYYY>`).
- **`transactionDate` of an installment row (Q3.1 a)** = the file's charge date. No dashboard rule changes: the dashboard keeps counting a transaction in the month of its `transactionDate` (ADR-0009, ADR-0016 §3).
- **Non-installment rows (Q3.4).** Regular purchases, waived-fee rows, refund rows (ADR-0016 §3 item 2: the refund's own date) and foreign-website rows keep `transactionDate` ← column A, as in ADR-0007. A regular purchase charged in a later month therefore counts in its purchase month, while an installment counts in its billing month; this is the owners' rule, chosen knowingly.
- **File-level validation (Q3.2).** Every Isracard file is checked, whether or not it contains installment rows. The whole file is rejected with the existing code `IMPORT_FILE_UNREADABLE` (ADR-0012, 422) when:
  - C2 or H6 is missing or cannot be read (C2 not `<Hebrew month name> <YYYY>`; H6 not `לחיוב ב-DD.MM`, or not a real calendar date with the C2 year); or
  - the month in H6 differs from the month in C2; or
  - the file has a second section (a second header row, TEMPLATE.md §2) whose charge date differs from the first section's charge date; or
  - the file has a second section with no charge-date line of its own (it does not fall back to the file's charge date).
  No row of a rejected file is imported. Multi-section exports have not been observed; both multi-section rules stay until a real multi-section export is seen. Verifying that (more than one section, and whether a second section has its own charge-date line) is added to follow-up card S1-23 through the backlog (separate change).

### 3. `purchaseDate` (Q3.3)
- Field `purchaseDate`, a date `YYYY-MM-DD`, read from column A (`DD.MM.YY` text → 20YY, TEMPLATE.md §6 item 1).
- Stored on **every** imported Isracard row (installment or not), on pending rows (`import_rows`, ADR-0013) and on transactions. For non-installment rows it equals `transactionDate`.
- Not part of any fingerprint (§1 keeps `transactionDate` in the fallback).
- Not returned by the API in slice 1.

### 4. Waived-fee rows (charged amount 0)
- **Which rows (Q6).** Every row with charged amount (column E) equal to **0** and a valid ILS currency is **accepted** and imported as a transaction with `amountMinor = 0`. The `הנחה ₪X.XX` text in column H is not cross-checked (it is informational). The row is counted as `accepted` (or `duplicate` on re-import) in the AC-02.19 counts, never as rejected and never skipped.
- `amountMinor` is stored and returned as the integer `0`, never `-0` (the ADR-0006 sign flip of 0 must not produce negative zero in JavaScript).
- **Zero is a valid amount (Q5).** ADR-0006 and the contract (S1-05) state that `amountMinor` may be `0` ("0 = no money moved, e.g. a waived fee"; `type: integer` with no `minimum`/`maximum`).
- **Categorization (Q7 a).** No special case: a zero row goes through the same pipeline at commit (ADR-0008, ADR-0016 precedence); if nothing matches it is `uncategorized` with `needsReview = true`, like any row.
- **Dashboard and lists (Q8).** A zero row counts as a transaction everywhere: it moves `firstMonth` (AC-04.23), it appears in the transactions list (`0.00 ₪`), and it contributes 0 to every total. A category whose spending in a month is exactly 0 is listed but not drawn in the chart. A zero row is never shown with the credit label (ADR-0016 §3 shows it only for a negative spending value).
  - **"Exactly 0" (owner decision 2026-12-11).** "A category whose spending in a month is exactly 0" means a category whose transactions in that month add up to 0; a category with no transactions in that month is unchanged by this rule. A zero row in Uncategorized counts on the spending side of the split by sign.

### 5. Original amount fields (Q9)
- `originalAmountMinor` / `originalCurrency` (ADR-0007) are filled **only when the transaction currency (column D) differs from the charged currency (column F)**. They are not filled for installment rows (C ≠ E in ILS) or waived-fee rows (C ≠ 0 in ILS).
- `originalAmountMinor` uses the same sign flip as `amountMinor`.
  *Amended by ADR-0022: the D/F comparison uses the ISO 4217 codes of the ADR-0022 §1 symbol table (`₪` → `ILS`, `$` → `USD`, `€` → `EUR`); a non-`₪` F rejects the row with `ROW_NON_ILS_CHARGE` (ADR-0022 §2); an unknown or empty D on a `₪` row fills no original fields (ADR-0022 §4).*

### 6. Amount precision (Isracard amount cells)
- Isracard amount cells — column C (`סכום עסקה`), column E (`סכום חיוב`) and the total row's E cell (TEMPLATE.md §2) — are Excel numbers (floating point).
- Each amount cell is converted to **integer agorot by rounding to 2 decimals before any math**. After that conversion, only integer math is used (ADR-0006 §Amounts: no floating-point arithmetic on money).
- **Rounding mode (Q11 a).** Round half away from zero, applied to the shortest decimal text of the number (as JavaScript `String(n)` prints it), so the stored binary error never decides the result and refunds (negative amounts) round symmetrically. No `Math.round(n * 100)` on the float.
- **More than 2 decimals (Q12 a).** A numeric cell whose shortest decimal text has more than 2 decimals (for example `12.345`) is rounded by the same rule, not rejected. Binary noise (for example `12.300000000000001`) is removed by the same rounding.
- **Text cells (Q12 b).** A C or E cell that is text instead of a number (not observed) is accepted when it is plain decimal text (optional minus sign, optional thousands commas) and converted with the same rounding; any other text → `ROW_INVALID_AMOUNT` (ADR-0012).
- **Total row (Q12 c).** The total row's E cell is converted with the same rule before it is compared with the integer sum of the transaction rows.
  *Amended by ADR-0021 §2, §3: the total row holds the sum of column E of every transaction row whose E is an ILS number, rejected rows included (ADR-0021 §2); in slice 1 the parser does not compare it with the transaction rows and rejects nothing on a mismatch (ADR-0021 §3); if the cell is read at all, it is converted by this rule.*
- The conversion happens once, in the parser (S1-10), on the raw cell value; every later step (sign flip, `-0` rule of §4, fingerprint, totals, checksum) works on the integer.

## Owner answers (record)
- 2026-12-10 (verbatim): "ADR-0018: accept the cto's recommendations for Q1, Q2 and Q4–Q10."
- 2026-12-10 (verbatim): "Q3 is decided differently: installment rows are counted in the statement's billing month (the month they are charged); the original purchase date is stored as well."
- 2026-12-11, faigyrosenfeld (verbatim): "Amount precision: add it to ADR-0018 instead of ADR-0006 (convert each amount cell to integer agorot by rounding to 2 decimals before any math). Also fix the fee example in ADR-0018's Context to 10.00. Do not set ADR-0018 to Accepted yet: we will answer Q3.1–Q3.4 first."
- 2026-12-11, both partners (verbatim): see the Accepted-by line above (Q3.1 a; Q3.2 as the ceo recommends; Q3.3, Q3.4 as recommended; Q11, Q12a–c as the cto recommends).
- 2026-12-11, both partners (verbatim): "1. Both partners, 2026-12-11: a second section with no charge-date line of its own is also rejected (IMPORT_FILE_UNREADABLE) until a real multi-section export is seen; add it to S1-23's check. The cto updates ADR-0018 on the PR #20 branch, quoting these words, and pushes." (Q3.2: a second section with no charge-date line of its own is rejected too; §2).
- 2026-12-11, both partners (verbatim): "Both partners agree, 2026-12-11: 1. Spec questions: accept all three recommendations. A category at exactly 0 means only one whose transactions add up to 0; a zero row in Uncategorized counts on the spending side, so the cto adds that one line to ADR-0018 in PR #22 (same branch, quoting these words); AC-02.18 is enough for the error texts." (Q8: meaning of "exactly 0" and the side of a zero Uncategorized row; §4).

## Questions and options considered (decided)
| # | Question | Options considered | Decision |
|---|----------|--------------------|----------|
| Q1 | Parsing N and M from column H | a) exact pattern on first line; b) invalid N/M → reject with new code, `ROW_INVALID_AMOUNT`, or import as regular row; c) non-installment H → regular row | a) yes; b) reject, `ROW_INVALID_INSTALLMENT`; c) yes (§1) |
| Q2 | M in the fingerprint | include M; exclude M | Exclude M (§1) |
| Q3 | Date of installment rows | a) keep purchase date; b) billing month; c) verify first with a second export | Owners: billing month, purchase date stored as well (§2, §3) |
| Q3.1 | Which date fills `transactionDate` | a) H6 day/month + C2 year; b) first day of the C2 month; c) keep column A, add a separate billing-month field for the dashboard | a) (§2) |
| Q3.2 | C2/H6 disagreement, missing values, multi-section files | take C2/H6 and reject on conflict; guess from one of them; per-section charge dates | Reject the file with `IMPORT_FILE_UNREADABLE` on missing/unreadable/disagreeing C2/H6 or a second section with a different charge date or with no charge-date line of its own; S1-23 verifies multi-section (§2) |
| Q3.3 | `purchaseDate` field | installment rows only or all rows; pending rows, transactions or both; in the fallback fingerprint or not; returned by API or not | All Isracard rows, pending rows and transactions, not in fingerprints, not returned in slice 1 (§3) |
| Q3.4 | Non-installment rows keep column A | yes; no | Yes (§2) |
| Q4 | Installment number in the fallback fingerprint | add; leave ADR-0007 fallback as is | Add (§1) |
| Q5 | Zero amount allowed in ADR-0006 / contract | state it explicitly; leave implicit | State it (§4) |
| Q6 | Which zero rows are accepted | only E = 0 with `הנחה` text (cross-checked with C); every E = 0 row | Every E = 0 row with valid ILS currency, no cross-check (§4) |
| Q7 | Categorization of zero rows | a) like any row; b) categorize, `needsReview = false`; c) fixed `fees` category | a) (§4) |
| Q8 | Dashboard and lists for zero rows | count as a transaction or ignore; list or hide 0-spending categories | Counted everywhere; 0-spending category listed, not drawn; no credit label (§4) |
| Q9 | Original amount fields | fill when C ≠ E; fill only when D ≠ F; sign as in file or flipped | Only when D ≠ F; flipped sign (§5) |
| Q10 | Store / return installment fields | fingerprint only; store; store and return | Store on pending rows and transactions, not returned in slice 1 (§1) |
| Q11 | Rounding an exact half | a) half away from zero on shortest decimal text; b) half to even on the same text; c) `Math.round(n * 100)` | a) (§6) |
| Q12 | >2 decimals; text cells; total row | a) round or reject; b) accept plain decimal text or reject; c) convert total row or not | a) round; b) accept plain decimal text, else `ROW_INVALID_AMOUNT`; c) convert with the same rule (§6) |

## Consequences
- Later installments of a purchase are no longer lost as duplicates; re-importing the same file still adds nothing (AC-02.5); two genuine identical purchases without a voucher are still both kept (AC-02.6).
- Installments count in the month they are charged; regular purchases, refunds and waived fees keep counting in the month of column A.
- A file whose billing month cannot be established without guessing (C2/H6 missing, unreadable or disagreeing; a second section with another charge date or with no charge-date line of its own) is rejected as a whole with `IMPORT_FILE_UNREADABLE`.
- Waived fees appear as transactions of 0 ₪; totals are unchanged; the row counts match the file (AC-02.19), and the total-row checksum of TEMPLATE.md §2 still holds.
  *Amended by ADR-0021 §2, §3: a waived-fee row adds 0 to the total row's ADR-0021 §2 sum; the total row is not checked in slice 1.*
- Amounts are exact: each C and E cell (and the total row's E cell) becomes integer agorot once, in the parser; no floating-point value reaches sums, fingerprints or the database (ADR-0006).
- New fixtures (S1-02): a purchase in 3 installments across three consecutive monthly files with one voucher (installment 1, 2, 3 including the `תשלום אחרון` second line), each dated with its file's charge date; the re-import of one of those files; a malformed installment text (N > M) → `ROW_INVALID_INSTALLMENT`; a waived-fee row; files rejected with `IMPORT_FILE_UNREADABLE` for a missing H6, a missing C2 and a C2/H6 month mismatch, a two-section file with different charge dates and a two-section file whose second section has no charge-date line; amount cells whose float value is not exact in binary (`12.3`, `0.1`), a whole amount (`50`), a half (`0.125`, `-0.125`) and a 3-decimal value; a plain-text amount cell and an invalid text amount cell.
- S1-10 (parser) recognizes installment rows, reads the file's charge date and validates C2/H6, fills `transactionDate` and `purchaseDate`, accepts a charged amount of 0, converts amount cells per §6 and fills the original-amount fields per §5. S1-11 (imports API) uses the new fingerprints in both the upload and the commit re-check (ADR-0013) and stores the new fields. S1-05 (contract) documents that `amountMinor` may be 0, the new row reason `ROW_INVALID_INSTALLMENT`, and the new `IMPORT_FILE_UNREADABLE` cases; it does not expose `purchaseDate`, `installmentNumber` or `installmentCount`.
- S1-10 and S1-11 may move to Ready now that this ADR is Accepted (owner decision: "before S1-10 and S1-11 start"), once the documents below are amended.
- **Documents still to amend** (separate changes, not in this ADR's branch; one-line "Amended by ADR-0018" notes, as ADR-0016 did):
  - **ADR-0006** — §Amounts: `amountMinor` may be 0 (§4, Q5); pointer note on "Parsing converts text directly to integer minor units": Isracard numeric amount cells are converted per ADR-0018 §6. The precision rule itself lives here, not in ADR-0006 (owner decision).
  - **ADR-0007** — §Duplicates: fingerprint with installment number, with and without voucher (§1); §Parsing: installment recognition and `ROW_INVALID_INSTALLMENT`, installment-row `transactionDate` = file charge date, `purchaseDate`, C2/H6 and multi-section file validation, including a second section without its own charge-date line (§2, §3), zero-amount rows (§4), original-amount rule (§5), amount conversion (§6); §Consequences: fixture list.
  - **ADR-0012** — row reason codes: add `ROW_INVALID_INSTALLMENT`; error table: `IMPORT_FILE_UNREADABLE` also covers a missing, unreadable or disagreeing C2/H6 billing month and a second section with a different charge date or with no charge-date line of its own. The transaction list item is unchanged (no new returned fields).
  - **ADR-0013** — "What is stored": pending rows also store `purchaseDate`, `installmentNumber`, `installmentCount`. The preview sample is unchanged.
  - **ADR-0009 / ADR-0016 §3** — no rule change (Q3.1 a keeps the `transactionDate` month rule; Q7 a needs no precedence change); optional pointer note in ADR-0016 §3 for the zero-row display rule of §4 (listed, not drawn, no credit label).
  - **Mini-Spec 02 (slice 1 section)** — the "Duplicate prevention by voucher number" bullet; AC-02.3 (mapping: installments, installment-row date and `purchaseDate`, zero amount, original amount per §5, amount conversion per §6); AC-02.5 and AC-02.6 (installment cases); AC-02.12 (`ROW_INVALID_INSTALLMENT`); the file-rejection ACs (`IMPORT_FILE_UNREADABLE` for C2/H6 and multi-section); AC-02.14 (fixture list); new acceptance criteria for installments and waived fees (pm).
  - **Mini-Spec 03** — no change (Q7 a).
  - **Mini-Spec 04** — installments count in their billing month (e.g. AC-04.3, AC-04.23) and the zero-row display rules of §4 (pm).
  - **`api/openapi.yaml`** — does not exist yet; S1-05 writes it with this ADR's rules.
  - **`docs/plan/slice-1-backlog.md`** — add ADR-0018 to the links of S1-02, S1-05, S1-10 and S1-11; add to S1-23 the check "verify whether an export can have more than one section / charge date, and whether a second section has its own charge-date line" (§2), then sync the board.
  - **`server/test/fixtures/isracard/TEMPLATE.md`** — §6 items 4, 5 and 6 point to ADR-0018 (decided); §3a zero-amount row no longer "Proposed, pending ADR-0018"; §2 open item on multiple sections points to ADR-0018 §2 and S1-23.

## Alternatives considered
- **Keep the voucher-only fingerprint** (ADR-0007 as written) — loses every installment after the first; rejected by the owners' decision.
- **Voucher + charged amount** in the fingerprint — fails when two installments have the same amount (the usual case).
- **Voucher + transaction date** — would work now that installment rows carry the file's charge date, but depends on the date rule; the installment number states the intent directly.
- **Import column C (full purchase) once, skip later installment rows** — contradicts ADR-0007 (charged amount) and makes monthly totals differ from the card bill; TEMPLATE.md §6 item 4 already chose column E.
- **Keep column A as `transactionDate` for installments** (Q3 a) — all installments land in the purchase month; rejected by the owners (Q3).
- **First day of the billing month, or a separate billing-month field** (Q3.1 b, c) — b) invents a date that is not in the file; c) changes the ADR-0009 / ADR-0016 §3 dashboard rule. Rejected (Q3.1 a).
- **Guess the billing month when C2 and H6 disagree or one is missing** — could put a month's charges in the wrong month silently; rejected (Q3.2).
- **Skip zero-amount rows** — breaks AC-02.19 (`totalRows = accepted + rejected + duplicates`) and hides a fee the user may want to see.
- **Reject zero-amount rows as `ROW_INVALID_AMOUNT`** — reports a valid row as an error on every monthly file that has a waived card fee.
- **Put the amount-precision rule in ADR-0006** — ADR-0006 is Accepted and general (all sources); the owners chose to record the Isracard cell conversion here.
- **Keep amounts as floats until the final total, then round** — breaks ADR-0006 and lets binary errors accumulate across rows.
- **Read the cell's formatted display text (`#,##0.00`) instead of its number** — depends on the spreadsheet library applying the Excel format correctly; the raw number with a defined rounding rule is simpler and testable.
