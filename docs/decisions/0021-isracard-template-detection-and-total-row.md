# ADR-0021 — Isracard Parser: Template Detection Before Unreadable-File Checks, and the Total Row (No Check in Slice 1)

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "Both partners agree, 2026-12-11: 1. Yes: rebase S1-02 onto main. If server/package.json or package-lock.json conflicts, resolve it by keeping both sides (main's engines line and S1-07's dependencies, plus S1-02's xlsx file: dependency), then run npm install to regenerate the lockfile, check that the xlsx integrity still matches ADR-0020, and re-run all checks. Show me the resolved package.json diff, then push and open the PR with Odelia as reviewer. 2. Accept ADR-0021 as drafted. 3. Accept ADR-0022 with option A for an unknown currency symbol (keep the row, omit the original amount). 4. Confirm: a text amount such as "1,234.50" that converts to an ILS number counts in the total. Set ADR-0021 and ADR-0022 to Accepted quoting these words, push their branch and open the PR with Odelia as reviewer."
- **Date:** 2026-12-11
- **Resolves:** the conflict between ADR-0020 §2 "Errors" (a workbook without the expected worksheet → `IMPORT_FILE_UNREADABLE`) and ADR-0007 / Spec 02 AC-02.9 (a file from another company → `IMPORT_UNSUPPORTED_TEMPLATE`); what the total row of an Isracard file holds (TEMPLATE.md §2) and whether S1-10 checks it. **Amends** ADR-0020 §2, ADR-0018 §6 (total row) and the ADR-0012 error table, once Accepted (see Consequences).

## Context
Owner decision in chat (both partners, 2026-12-11, verbatim, relayed by ceo):

> "1. Yes: every fixture's total row includes rejected rows; installment-invalid becomes 160 (16000 in its expected file), per TEMPLATE.md §2 and ADR-0018 §6.
> 2. A rejected row whose column E is not an ILS number (non-ILS charge, or text such as "n/a") is left out of the total.
> 3. For S1-10: option B, no total-row check in slice 1; revisit with S1-23. Record this with the amendments in point 4.
> 4. Before S1-10: the cto drafts the one-sentence ADR-0020 §2 amendment (IMPORT_UNSUPPORTED_TEMPLATE) and a short currency ADR (₪→ILS, $→USD, €→EUR; the cto recommends what happens with an unknown symbol). Both come to us for acceptance; do not set them Accepted.
> 5. Optional fixes in this card: yes to the generator path check. Do NOT change the Node engines line in server/package.json (Odelia's S1-07 changes it).
> Also sync ADR-0020 into the S1-02 card's Spec / ADR line. Then the dev fixes the fixture, the pm re-checks items 3 and 7, and ask me before pushing."

This ADR records points 1–3 and the ADR-0020 §2 amendment of point 4. The currency part of point 4 is ADR-0022.

Two findings from S1-02 led to it:

1. **Error code of a readable workbook that is not an Isracard export.** ADR-0020 §2 maps "a workbook without the expected worksheet" to `IMPORT_FILE_UNREADABLE`. ADR-0007 §Supported file and Spec 02 AC-02.9 reject "a file from another company … and an edited export" with `IMPORT_UNSUPPORTED_TEMPLATE`. The S1-02 fixture `other-company.xlsx` (a valid workbook with another worksheet name and other headers) expects `IMPORT_UNSUPPORTED_TEMPLATE`. Both cannot hold.
2. **Total row.** TEMPLATE.md §2 says the total row's E cell can be used as a checksum ("sum of column E of all transaction rows = total"); ADR-0018 §6 (Q12 c) converts that cell to agorot "before it is compared with the integer sum of the transaction rows", and Spec 02 AC-02.25 and AC-02.28 mention the checksum. None of them says whether rejected rows are part of the sum, what happens when the sum does not match, or which error code a mismatch gets. Only one real export was seen (S1-01), with no rejected rows.

## Decision

### 1. Template detection before the unreadable-file checks (amends ADR-0020 §2 "Errors")
On acceptance, the "Errors" bullet of ADR-0020 §2 is read as this one sentence:

> Any exception thrown by `XLSX.read`, or a workbook with no readable worksheet, is mapped to `IMPORT_FILE_UNREADABLE` (ADR-0012), while a readable workbook that is not an Isracard export — no worksheet named `פירוט עסקאות`, or no header row with the eight header texts of TEMPLATE.md §3 — is mapped to `IMPORT_UNSUPPORTED_TEMPLATE` (ADR-0007, Spec 02 AC-02.9), and this template check runs before the file-level `IMPORT_FILE_UNREADABLE` checks of ADR-0018 §2; the library message is not returned to the client and not logged with file content (ADR-0005 redaction).

*Amended by ADR-0029 §2: an OpenDocument file that SheetJS cannot read gets `IMPORT_UNSUPPORTED_TEMPLATE`, and an Apple Numbers file whose contents are in a nested `Index.zip` gets `IMPORT_FILE_UNREADABLE`; ADR-0029 §2 also adds input checks before `XLSX.read`.*

Order of checks in the parser (for S1-10), derived from that sentence and the Accepted ADRs:
1. Magic bytes (ADR-0007, ADR-0020 §2 "Format gate"): not a ZIP → rejected before the library (AC-02.10); `.xlsm` → `IMPORT_MACRO_ENABLED_FILE` (unchanged).
2. `XLSX.read` throws, or the workbook has no readable worksheet → `IMPORT_FILE_UNREADABLE`.
3. Template detection: no worksheet named `פירוט עסקאות`, or no header row with the eight header texts → `IMPORT_UNSUPPORTED_TEMPLATE`.
4. File-level Isracard checks of ADR-0018 §2 (C2, H6, sections) → `IMPORT_FILE_UNREADABLE`.
5. Row parsing (row reason codes, ADR-0012, ADR-0018, ADR-0022).

Matching of the worksheet name and header texts follows TEMPLATE.md (trim, strip Unicode direction marks, `""` equals empty). Nothing is stored and no import record is created in steps 1–4 (AC-02.9).

### 2. What the total row holds (owner points 1 and 2)
- The total row's E cell (TEMPLATE.md §2) equals the **sum of column E of every transaction row whose E is an ILS number, rejected rows included**.
- "E is an ILS number" means: column F is `₪` (ADR-0022) **and** column E converts to integer agorot by ADR-0018 §6 (a numeric cell, or a plain-decimal-text cell per ADR-0018 §6 Q12 b). The sum uses the converted integers.
- A row whose E is not an ILS number is **left out** of the total: a non-ILS charge (F is not `₪`, `ROW_NON_ILS_CHARGE`), or text that is not plain decimal text (for example `n/a`, `ROW_INVALID_AMOUNT`), or an empty E.
- A text E that converts to an ILS number under ADR-0018 §6 (for example `1,234.50`) **counts** in the total (owner confirmation, 2026-12-11, point 4). Only an E that does not convert, an empty E, or a non-`₪` row is left out.
- A row rejected for another reason with a valid ILS E — for example `ROW_INVALID_INSTALLMENT` or `ROW_INVALID_DATE` — **is included** (owner point 1: the `installment-invalid` fixture's total becomes 160, `totalRowAgorot` 16000).
- This rule describes the file as Isracard is assumed to produce it. It is used by the S1-02 fixture generator and the hand-written `*.expected.json` files (`totalRowAgorot`). It is an assumption until S1-23 sees a real export with a rejected row.

### 3. No total-row check in slice 1 (owner point 3, option B)
- The S1-10 parser **does not compare** the total row with the sum of the transaction rows, and no file or row is rejected because they differ. There is no error code for a mismatch.
- The parser still **recognizes** the total row (column B starts with `סה"כ`) to end the transaction rows (TEMPLATE.md §2) and skips it; it is not a transaction and is not counted (AC-02.13, AC-02.19).
- The parser does not need to convert the total row's E cell. If S1-10 reads it at all (for example for a debug count), it converts it by ADR-0018 §6, and it never logs it with file content.
- Revisit with S1-23: when a real export with a rejected or non-ILS row is seen, a new ADR may add the check (and its error code) or drop the total-row rule of §2.

## Consequences
- `other-company.xlsx` (S1-02) stays `IMPORT_UNSUPPORTED_TEMPLATE`; `corrupted-file.xlsx` stays `IMPORT_FILE_UNREADABLE`. An edited Isracard export whose worksheet name or headers were changed gets `IMPORT_UNSUPPORTED_TEMPLATE` (AC-02.9); one whose C2/H6 were broken gets `IMPORT_FILE_UNREADABLE` (AC-02.26).
- S1-02 fixtures: every fixture's total row follows §2; `installment-invalid` becomes 160 / `totalRowAgorot` 16000 (owner point 1). The fixture test may keep checking that the generator's total equals the §2 sum; that is a fixture-consistency check, not a parser check.
- S1-10: implements the check order of §1 and has tests for steps 2–4 (corrupted file, other-company file, a renamed worksheet, a missing header row, then a C2/H6 case). It has **no** total-row comparison test and no mismatch error.
- A real export whose total row disagrees with its rows is imported without warning in slice 1. The owners accepted this (option B) until S1-23.
- **Documents to amend after acceptance** (separate changes; one-line "Amended by ADR-0021" notes, as ADR-0018 did; the Accepted text is not rewritten):
  - **ADR-0020 §2 "Errors"** — note pointing to the sentence in §1.
  - **ADR-0018 §6 "Total row (Q12 c)"** and the Consequences line "the total-row checksum of TEMPLATE.md §2 still holds" — note: no comparison in slice 1 (§3); the total row holds the §2 sum.
  - **ADR-0012** error table, `IMPORT_UNSUPPORTED_TEMPLATE` row — note: also a readable workbook without the `פירוט עסקאות` worksheet or without the Isracard header row (§1).
  - **Mini-Spec 02** (pm) — AC-02.9 (check order of §1); AC-02.25 ("the total-row checksum of the file still holds") and AC-02.28 ("compared with the integer sum") — no comparison in slice 1.
  - **`server/test/fixtures/isracard/TEMPLATE.md` §2** — "It can be used as a checksum" → the §2 sum rule, not checked in slice 1.
  - **`docs/plan/slice-1-backlog.md`** — add ADR-0021 to the links of S1-10; add to S1-23 "verify the total row with a rejected / non-ILS row and decide on a total-row check (ADR-0021 §3)"; then sync the board.

## Alternatives considered
- **Keep ADR-0020 §2 as written** (no expected worksheet → `IMPORT_FILE_UNREADABLE`) — contradicts ADR-0007 and AC-02.9 for a file from another company; the user would be told the file is broken instead of "only Isracard exports are supported".
- **Run the ADR-0018 §2 C2/H6 checks before template detection** — a file from another company would usually fail C2/H6 first and get `IMPORT_FILE_UNREADABLE`; rejected for the same reason.
- **Total row of accepted rows only** — the S1-02 draft; overruled by the owners (point 1): Isracard's total is what the card is charged, which does not depend on what our parser rejects.
- **Option A: check the total and reject the file on a mismatch (`IMPORT_FILE_UNREADABLE`)** — one unseen row format could block a whole month; the rule of §2 is still an assumption. Not chosen (owner point 3).
- **Option C: check the total and only report a mismatch (a warning)** — needs a new field in the contract and UI text for a case never seen. Not chosen (owner point 3).
