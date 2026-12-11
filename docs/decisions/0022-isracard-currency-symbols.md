# ADR-0022 — Isracard Currency Symbols (Columns D and F) to ISO 4217 Codes

- **Status:** Proposed
- **Date:** 2026-12-11
- **Resolves:** TEMPLATE.md §3 note ("Map `₪` → `ILS`. Other symbols were not observed") and §6 item 3 (foreign currency); how S1-10 fills `originalCurrency` (ADR-0007 §Parsing, ADR-0018 §5) and decides `ROW_NON_ILS_CHARGE` (ADR-0006). **Refines** ADR-0018 §5, once Accepted.

## Context
Owner decision in chat (both partners, 2026-12-11, verbatim, relayed by ceo), point 4: "Before S1-10: the cto drafts the one-sentence ADR-0020 §2 amendment (IMPORT_UNSUPPORTED_TEMPLATE) and a short currency ADR (₪→ILS, $→USD, €→EUR; the cto recommends what happens with an unknown symbol). Both come to us for acceptance; do not set them Accepted." (The full decision is quoted in ADR-0021.)

Columns D (`מטבע עסקה`, transaction currency) and F (`מטבע חיוב`, charged currency) hold a **symbol**, not an ISO code (TEMPLATE.md §3). Only `₪` was seen. The contract has `currency` = `ILS` only and `originalCurrency` = an ISO 4217 code (`^[A-Z]{3}$`, informational). ADR-0018 §5 fills `originalAmountMinor` / `originalCurrency` only when D differs from F, but no ADR says which symbol becomes which code.

## Decision

### 1. Symbol table
- Each D and F cell is read as text, trimmed, with Unicode direction marks stripped (as TEMPLATE.md §1); `""` equals empty. It is then matched **exactly** against:

  | Symbol | ISO 4217 |
  |---|---|
  | `₪` | `ILS` |
  | `$` | `USD` |
  | `€` | `EUR` |

- Any other value is an **unknown symbol**. No other symbols, codes or names are guessed.
- **Assumed format:** `$` and `€` were never seen in a real export (TEMPLATE.md §6 item 3). The table is an assumption until S1-23 verifies a real foreign-currency row; a real export showing other text (for example `USD` or `דולר`) changes the table through a new ADR.

### 2. Column F (charged currency) — unchanged rule, made explicit
- F = `₪` → the row is charged in ILS; `amountMinor` comes from E (ADR-0007, ADR-0018 §6).
- F is any other non-empty value (`$`, `€` or unknown) → the row is rejected with `ROW_NON_ILS_CHARGE` (ADR-0006).
- F empty → `ROW_MISSING_FIELD` (ADR-0012).

### 3. Column D (transaction currency), when F is `₪`
- D = `₪` → no original fields (ADR-0018 §5).
- D = `$` or `€` → `originalCurrency` = `USD` or `EUR`, and `originalAmountMinor` = column C converted by ADR-0018 §6 with the ADR-0006 sign flip (ADR-0018 §5). A C cell that cannot be converted rejects the row with `ROW_INVALID_AMOUNT` (ADR-0018 §6).
- D is **unknown or empty** → see §4.

### 4. Unknown or empty symbol in D when F is `₪` — cto recommendation: option A
| Option | What happens | For | Against |
|---|---|---|---|
| **A (recommended)** | The row is **accepted** on its ILS charge; `originalAmountMinor` and `originalCurrency` are left out, as if D were `₪`. | The money that counts (E in ILS) is valid; the original fields are informational only (ADR-0006, ADR-0007); no contract or error-code change; the totals match the card bill. | The original amount of that row is silently not shown. |
| B | Reject the row with a new reason `ROW_UNKNOWN_CURRENCY`. | The user sees that something was not understood. | A valid ILS charge is missing from every total; the user cannot fix it (the export must be unedited, ADR-0007); needs ADR-0012, contract and Android text changes. |
| C | Reject the row with an existing reason (`ROW_NON_ILS_CHARGE` or `ROW_MISSING_FIELD`). | No new code. | The reason is wrong (the charge is ILS, nothing is missing), and the same loss as B. |
| D | Store the raw symbol in `originalCurrency`. | Nothing is lost. | Breaks ISO 4217 and the contract (`^[A-Z]{3}$`); clients cannot format it. |
| E | Reject the whole file with `IMPORT_UNSUPPORTED_TEMPLATE`. | Strict. | One unseen symbol blocks a whole month's import. |

Recommendation: **A**. An unknown D is not logged with its content (ADR-0005 redaction, AC-02.17); S1-23 adds real symbols to §1 when they are seen.

## Consequences
- `currency` stays `ILS` on every imported row (ADR-0006); USD and EUR appear only in `originalCurrency`. No contract change: `OriginalCurrency` already accepts any ISO 4217 code.
- **S1-10:** implements §1–§4 with unit tests for each symbol, an unknown D (option A, or the option the owners choose), an empty D, an empty F and a non-`₪` F. It adds a **foreign-currency fixture** through the generator (`server/test/fixtures/isracard/generate.ts`, ADR-0020 §4), for example `foreign-currency.xlsx` with rows D = `$` / F = `₪`, D = `€` / F = `₪` and D = an invented unknown symbol / F = `₪`, marked as assumed until S1-23, with a **hand-written** `foreign-currency.expected.json` (ADR-0020 §4) that holds `originalAmountMinor` and `originalCurrency` where §3 fills them. The fixture test assertion that no row has an original amount (`server/test/fixtures/isracard/fixtures.test.ts`, line 438 on the S1-02 branch: `expect(r.originalAmountMinor).toBeUndefined()`) is relaxed to compare the original fields with the expected file. The scenario's total row follows ADR-0021 §2.
- S1-02 is not changed by this ADR: its `non-ils-charge` fixture (D = F = `$`) already matches §2.
- **Documents to amend after acceptance** (one-line "Amended by ADR-0022" notes; the Accepted text is not rewritten):
  - **ADR-0018 §5** — the D/F comparison uses the §1 codes; an unknown or empty D fills no original fields (§4).
  - **ADR-0007 §Parsing** (`originalAmountMinor` / `originalCurrency` line) — pointer to this ADR.
  - **`server/test/fixtures/isracard/TEMPLATE.md` §3 note and §6 item 3** — the symbol table, still assumed until S1-23.
  - **Mini-Spec 02** (pm) — AC-02.3 (original currency is the ISO code of D per this ADR) and AC-02.14 (foreign-currency fixture).
  - **`docs/plan/slice-1-backlog.md`** — add ADR-0022 to the links of S1-10; add to S1-23 "verify the D/F symbols of a real foreign-currency row (ADR-0022 §1)"; then sync the board.

## Alternatives considered
- **Map more symbols now** (`£`, `¥`, ISO codes as text) — none was seen; guessing them adds untested rules. S1-23 adds what a real export shows.
- **Unknown-symbol options B–E** — see §4.
- **Put the table in ADR-0006** — ADR-0006 is Accepted and general (all sources); the symbols are specific to the Isracard export, like ADR-0018.
