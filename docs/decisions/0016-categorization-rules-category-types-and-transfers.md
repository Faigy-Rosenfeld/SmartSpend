# ADR-0016 — User Rules from Corrections, System Category Types and Refunds, Merchant Seed File, Transfer Detection

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-10, relayed by ceo: "- Accept ADR-0012, ADR-0013, ADR-0014, ADR-0015 and ADR-0016 with the 41 values as written, except these changes: a) #32 and ADR-0016 §4–5: one normalization for user rules, the merchant list and transfer keywords: trim, lowercase, remove niqqud, punctuation to spaces, collapse spaces, remove branch suffixes ("סניף" + number) and trailing numbers. b) Merchant list matching: whole-word matching; when several entries match, the longest match wins. Precedence: user rule -> transfer rule -> merchant list -> AI stub -> uncategorized. A transfer keyword matches only when it is the whole normalized description; otherwise a merchant match wins. c) #36: Transfers are excluded from income and expense totals regardless of type. Cash withdrawals go to a Cash system category if ADR-0008 has one, otherwise to Uncategorized. 1. Seed files: Odelia delivers the merchant file and the transfer-keyword file in one small PR before S1-12 becomes Ready; Faigy reviews. Generic words are not in the merchant list, except Delek -> Fuel as a whole word. 2. Credit display: accept cto (negative number in the API; the app shows it without a minus, labeled "Credit / זיכוי"). 3. Total expenses below zero: accept cto (shown as a credit; add the case to S1-14 test data). 4. Percentage change when last month was negative or zero: "not available". 5. A refund row's transactionDate is the refund's own date; add the cross-month test. 8. Dashboard: one simple chart of this month's category totals (Vico) plus the list; no chart over time in slice 1. 9. Accessibility: no text summaries in slice 1, but every UI element has a content description (TalkBack label). 11. Transfers total on the dashboard as its own line: yes. 15. Fix the three wording issues: yes. 16. ADR-0009 stays "Accepted" with the "Amended by ADR-0016" note." Further answers relayed by ceo: Delek category (2026-12-10, both partners): "transportation". Undecided assumptions (2026-12-10, both partners): "Accept all as written". Credit label (2026-12-10, both partners): "Per language" (English UI "Credit", Hebrew UI "זיכוי").
- **Date:** 2026-12-10
- **Resolves:** Mini-Spec 03 §3 and Mini-Spec 08 §2 (corrections improve future matching); Mini-Spec 03 §2/§5 (transfers); gaps in ADR-0008 (merchant map supplier, matching, how `transfers` is assigned), ADR-0009 (expense-type system categories) and ADR-0010 (types of system categories). **Changes** ADR-0008 (stage 2 becomes active; matching and precedence of the system mapping), ADR-0009 (refund rule, percentage change) and ADR-0010 (custom categories assigned by user rules).

## Context
The owners answered four product questions on 2026-12-10 (verbatim, both partners):
- Q8: "A correction creates a user rule for that merchant that applies to future imports only; past transactions are not changed."
- Q9: "Each system category has a type: expense or income. A refund is negative spending in its category."
- Q10: "We will provide a seed list of about 50 merchants as a data file. Transfers are detected by description keywords (e.g. העברה, BIT, PayBox), go to a Transfers category, and are excluded from totals."
- Q12: "Dashboard S1-21: this month vs last month, month picker, totals per category only."

Checked against the Accepted ADRs:
- **Q8 changes ADR-0008:** ADR-0008 stage 2 ("User-defined rule — interface present, always returns no match") becomes active. It also changes ADR-0010 ("Automatic categorization never assigns custom categories in slice 1"), because a rule from a correction can target a custom category.
- **Q9 adds to ADR-0010 and changes ADR-0009:** ADR-0010 gives a type only to custom categories. ADR-0009 says "Refunds are not netted. A refund (positive amount) counts as income", and its Alternatives list "Netting refunds against their category's spending — rejected by the team". "A refund is negative spending in its category" is that rejected alternative. **The owners decided to replace the ADR-0009 refund rule with netting** (2026-12-10, both partners, verbatim): first "Netting (decision 9)", then "Yes: update the "pending" wording in ADR-0016 to the refund decision we gave (netting; refund counted in the month it is posted; negative category total shown as a credit)." (see Decision §3).
- **Q10 adds to ADR-0008:** the merchant map file and its size match ADR-0008; who supplies it, whole-word matching and keyword-based transfer detection are new. "Excluded from totals" matches ADR-0009.
- **Q12 fully matches** ADR-0009 (selected calendar month vs previous month, spending and income by category, no custom periods) and ADR-0001 item 7.

The owners accepted this ADR on 2026-12-10 with changes a)–c) and Part B items 1–5, 8, 9, 11, 15 and 16 (see Accepted-by). The cto additions made while applying those changes (Delek target, equal-length tie-break, signed transfers total, chart content, credit label per language) were then decided by the owners on 2026-12-10 (see Accepted-by); no undecided values remain.

## Decision

### 1. User rules from corrections (Q8; changes ADR-0008 stage 2)
- Every single-transaction correction (`PATCH /api/v1/transactions/{id}`, ADR-0012) also **creates or replaces one user rule** for the transaction's merchant.
  *See ADR-0031 §2 (clarification): only a request with `categoryId` creates, replaces or deletes a rule; a `note`-only request does not touch rules.*
- **Merchant** = the transaction's description after the **categorization normalization** below. The rule matches with `matchType: "equals"` ("contains" would spread one correction to unrelated merchants).
- **Categorization normalization** (owner change a): one function, used for user rules, the merchant list (§4) and transfer keywords (§5), applied both to the stored `match` values and to the transaction description, in this order:
  1. trim;
  2. lowercase;
  3. remove Hebrew niqqud (combining marks);
  4. replace punctuation with spaces;
  5. collapse runs of whitespace to one space;
  6. remove a branch suffix: the word `סניף` followed by a number, at the end of the description;
  7. remove trailing numbers (one or more number tokens at the end);
  8. trim again.
  *Amended 2026-12-18 (owner decision, S1-12): before step 1, strip invisible bidi characters (U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069) (step 0); steps 1–8 are unchanged.* The Hebrew maqaf (U+05BE) and the other Hebrew punctuation marks (U+05C0, U+05C3, U+05C6) are punctuation: step 4 replaces them with a space; step 3 does not remove them as niqqud, so `תל־אביב` and `תל-אביב` normalize the same way. Source, relayed by ceo on 2026-12-18 (verbatim): "I approve this ADR-0016 §1 amendment, with the same pointer in Spec 03's normalization line and AC-03.14: "Amended 2026-12-18 (owner decision, S1-12): before step 1, strip invisible bidi characters (U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069) (step 0); steps 1–8 are unchanged." Faigy approved stripping bidi characters on 2026-12-18 (via Odelia)." and "The maqaf (U+05BE) should be treated like a hyphen, so תל־אביב and תל-אביב normalize the same way".
  Example: `שופרסל דיל, סניף 123` → `שופרסל דיל`. The duplicate fingerprint of ADR-0007 is not changed by this ADR.
- Collection `categorization_rules`: `_id`, `userId`, `match`, `matchType`, `categoryId`, `origin` (`"correction"` in slice 1; the Workbench adds other origins later), `createdAt`, `updatedAt`. Unique index on (`userId`, `match`, `matchType`): one rule per merchant per user; the **latest correction wins**.
- **Future imports only:** ADR-0008 stage 2 is now **active**. Rules are evaluated during categorization at **import commit**. Any import committed after the correction uses the rule, including an import that was previewed before it. The corrected transaction itself is changed by the correction; **no other existing transaction is changed**, neither past nor already-imported ones.
- A transaction categorized by a user rule gets `categorySource = "rule"` and `needsReview = false`.
- **Custom categories:** a rule may target the user's own custom category (changes ADR-0010's "automatic categorization never assigns custom categories in slice 1"; the system merchant list still targets system categories only).
- **Correction to `uncategorized`** deletes the merchant's rule instead of creating one, so future imports fall back to the system mapping.
- **Archived target:** a rule whose custom category is archived is skipped (the next stage decides) until the category is restored. **Deleting** a custom category (allowed only when no transaction uses it, ADR-0010) also deletes the rules that target it; rules do not make a category "in use".
- No rule endpoints and no rule screen in slice 1: rules are created only through corrections; viewing and editing rules come with the Transaction Workbench (Mini-Spec 11). No limit on the number of rules per user.

### Precedence at import commit (owner change b; changes ADR-0008 stage order)
For each committed row, the first stage that matches decides:
1. **User rule** (§1) → `categorySource = "rule"`.
2. **Transfer rule** (§5) → `transfers`, `categorySource = "system"`.
3. **Merchant list** (§4) → the entry's system category, `categorySource = "system"`.
4. **AI stub** — always "no suggestion" in slice 1 (ADR-0008).
5. **`uncategorized`** → `categorySource = "none"`, `needsReview = true`.

ADR-0008 stage 1 ("user correction") is not part of the import pipeline: it applies only to an existing transaction that the user edits (ADR-0012). Stages 2 and 3 here split ADR-0008's single "deterministic system mapping" stage into a transfer stage and a merchant stage, in that order.

### 2. Types of system categories (Q9; adds to ADR-0010)
Every system category has a `type`, returned by `GET /api/v1/categories` like custom categories (ADR-0010):

| Type | System category keys |
|---|---|
| `income` | `income` |
| `expense` | `housing_utilities`, `groceries`, `restaurants`, `shopping`, `transportation`, `health`, `education`, `insurance`, `entertainment`, `travel`, `fees`, `savings`, `other`, `transfers`, `uncategorized` |

- `transfers` and `uncategorized` carry type `expense` only to satisfy "each system category has a type"; the dashboard treats both specially (§3). **Transfers are excluded from income and expense totals regardless of type** (owner change c).
- `savings` is `expense` (money moved to savings leaves the account).
- **Cash withdrawals** (owner change c): ADR-0008 has **no cash system category**, so cash withdrawals go to **`uncategorized`**. They are not transfers: no transfer keyword and no merchant entry targets them, and they count as spending in `uncategorized` (§3).

### 3. Refunds and dashboard totals (Q9; changes ADR-0009)
**Owner decision (2026-12-10, both partners, verbatim):** "Netting (decision 9)" and "Yes: update the "pending" wording in ADR-0016 to the refund decision we gave (netting; refund counted in the month it is posted; negative category total shown as a credit)." The decision as rules:
1. Refunds are netted against their category.
2. A refund counts in the month it is posted, not in the month of the original purchase. **A refund row's `transactionDate` is the refund's own date** (Part B item 5), as it appears on the refund row of the export; it is never replaced by the original purchase's date.
3. A negative category total is shown as a credit.

This section replaces the ADR-0009 bullets "Total income", "Total expenses", "Refunds are not netted", "Spending by category" and "Income by category", and the ADR-0009 percentage-change rule for a previous value ≤ 0 (below). The other ADR-0009 rules (calendar month in `Asia/Jerusalem`, transfers excluded and shown separately, `uncategorized` always shown, comparison with the previous month, backend-computed integer minor units) stay.

For a selected month, excluding `transfers`:
- **Expense-type category** (system or custom): **spending = −(sum of its amounts)**. A refund (positive amount) is negative spending: it reduces that category's spending and total expenses. It is **not** counted as income.
- **Income-type category** (system or custom): **income = sum of its amounts**. A negative amount in an income-type category reduces income (by symmetry).
- **`uncategorized`:** split by sign, as in ADR-0009 — positive amounts count as income, negative amounts as spending — because ADR-0008 sends unmatched positive amounts (possibly salary) to `uncategorized`.
- **Total expenses** = sum of spending over expense-type categories + uncategorized spending. **Total income** = sum of income over income-type categories + uncategorized income.
- **Net cash flow** = total income − total expenses = sum of all non-transfer amounts (unchanged from ADR-0009).
- **Transfers total** = **signed sum** of the `transfers` amounts (outgoing negative, incoming positive, so they offset), returned as its own figure and shown on the dashboard as **its own line** (Part B item 11), never inside income or expenses.
- A category's spending can be **negative** in a month where refunds exceed purchases (e.g. the purchase was last month). It is kept as a negative value, not clamped to 0, so totals still add up, and it is shown as a credit (rule 3).
- **Total expenses below zero** (Part B item 3): when refunds exceed all spending in a month, total expenses is negative. It is kept negative and shown as a credit, like a category.
- **Credit display** (Part B item 2): the API returns the **negative number with no extra flag** (category spending and total expenses alike). The app shows a negative spending value **without a minus sign, labeled per UI language: "Credit" in English, "זיכוי" in Hebrew** (ADR-0002).
  *See ADR-0018 §4 (pointer, no rule change): a zero-amount row (e.g. a waived fee) counts as a transaction and adds 0 to every total; a category whose spending in a month is exactly 0 is listed but not drawn in the chart; a zero value is never shown with the credit label.*
- Example: shoes −300 ₪ and a refund +100 ₪ in `shopping` → shopping spending 200 ₪, total expenses 200 ₪, total income 0 ₪, net −200 ₪ (ADR-0009 gave expenses 300, income 100, net −200).
- **Spending by category** lists expense-type categories (and uncategorized spending); **income by category** lists income-type categories (and uncategorized income). The ADR-0009 "refunds / credits" label on the income side is removed; the only credit label is the credit label ("Credit" / "זיכוי", per UI language) on a negative spending value.
- **Percentage change** (Part B item 4; replaces ADR-0009 "not available when the previous value is 0"): only for **total income, total expenses and net cash flow** (not per category, not for the transfers total). For each of these, the change is returned as `null` and shown as **"not available"** when the previous month's value is **zero or negative**. Otherwise change = (current − previous) / previous.
- **Test data:** the ADR-0009 test dataset stays (income, expenses, a refund, a transfer, uncategorized in both directions, a custom category, an empty previous month); its expected totals are computed with these rules. S1-14 adds: a month where a category's refunds exceed its purchases; a month where **total expenses is below zero** (Part B item 3); a **cross-month refund** — purchase in one month, refund dated in the next — which counts in the refund's month only (Part B item 5); and previous-month values of zero and below zero for the percentage rule.

### 4. Merchant seed file (Q10; adds to ADR-0008)
- **Delivery** (Part B item 1): **Odelia (`odelianakache`) delivers** the merchant file and the transfer-keyword file (§5) **in one small PR before S1-12 becomes Ready**; **Faigy (`faigyrosenfeld`) reviews** it. Until that PR is merged, S1-12 is not Ready. S1-12 tests use the delivered files.
- The merchant list is the data file `server/src/categorization/merchant-map.json`, about 50 merchants, in the ADR-0008 format (`{ match, matchType, category }`, system categories only).
- The file holds public business names only, no personal or transaction data (ADR-0003 is not affected).
- **No generic words** in the merchant list (words that describe a kind of business rather than one merchant), **except `Delek` → `transportation` as a whole word** (Part B item 1; the owners chose `transportation` because ADR-0008 has no fuel key).
- **Matching** (owner change b): `match` values and descriptions use the categorization normalization (§1). Matching is **whole-word**: an entry matches only on word boundaries, never inside a longer word. For each `matchType`: `equals` — the whole normalized description; `startsWith` — the entry's words are the first words of the description; `contains` — the entry's words appear as consecutive whole words anywhere in the description.
- **Longest match wins:** when several entries match, the entry with the longest normalized `match` (in characters) wins. When two matching entries have the same length, the one earlier in the file wins.
- A merchant match is used only when no user rule and no transfer rule matched (precedence, above).

### 5. Transfer detection by keywords (Q10; adds to ADR-0008)
- Transfers are detected by **description keywords** in the transfer stage, after user rules and **before the merchant list**. A match assigns `transfers` with `categorySource = "system"` and `needsReview = false`.
- Keywords live in the versioned data file `server/src/categorization/transfer-keywords.json`, delivered with the merchant file (§4), as entries `{ match }`, normalized with the categorization normalization (§1).
- **A transfer keyword matches only when it is the whole normalized description** (owner change b). If the keyword is only part of the description, the transfer stage does not match and the merchant list decides; a merchant match wins. Example: `BIT 0501234567` normalizes to `bit` and is a transfer; a merchant name that contains the word `bit` among other words is not.
- Initial keywords from the owners' examples: `העברה`, `BIT`, `PayBox`; the delivered file holds the final list.
- Keywords apply to both directions (money out and money in).
- A user rule beats a transfer keyword, so a user can correct a wrongly detected transfer and future imports follow the correction.
- Transfers are **excluded from income and expense totals regardless of type** and shown as a separate transfers total (ADR-0009, §3).

## Consequences
- ADR-0008 stage 2 is implemented in slice 1 (S1-12 categorization pipeline, S1-13 correction endpoint creates the rule). S1-12 also implements the normalization, whole-word longest-match merchant matching and whole-description transfer keywords, and depends on the seed-file PR (§4).
- S1-14 (dashboard API) implements §3, not the ADR-0009 refund rule, including negative category spending and negative total expenses returned as plain negative numbers, the transfers total, and `null` percentage change for a previous value ≤ 0.
- S1-21 (dashboard screen) shows a negative spending value without a minus sign, labeled "Credit" in the English UI and "זיכוי" in the Hebrew UI; it has no "refunds / credits" label on the income side. It shows the transfers total as its own line and "not available" for a `null` percentage change.
- **Dashboard screen in slice 1** (Part B items 8, 9, 11): **one simple chart** (Vico, ADR-0011) of the **selected month's category totals — spending only** (no income in the chart), plus the category list; **no chart over time** in slice 1. **No text summaries** in slice 1, but **every UI element has a content description** (TalkBack label) — this applies to all slice-1 Android screens. The transfers total is its own line and is a signed sum (§3).
- S1-09 (categories) returns `type` for system categories.
- Users cannot see or delete rules in slice 1; a wrong rule is fixed by correcting again. The S1-20 correction UI states that future imports from this merchant will use this category.
- ADR-0008, ADR-0009 and ADR-0010 carry one-line "Amended by ADR-0016" notes at the changed lines (owners' approval, 2026-12-10). **ADR-0009 keeps the status "Accepted"** with its "Amended by ADR-0016" notes (Part B item 16).
- New tests: normalization steps (niqqud, punctuation, branch suffix, trailing numbers); correction creates/replaces/removes a rule; a rule applies at the next commit only; rule to a custom category; archived target skipped; category delete removes rules; whole-word merchant matching (no match inside a longer word); longest match wins; transfer keyword as the whole description vs inside a longer description (merchant wins); user rule beats transfer keyword; cash withdrawal goes to `uncategorized`; refund netting including a negative category month, total expenses below zero and a cross-month refund; percentage change with a previous value of 0 and below 0.

## Alternatives considered
- Keep ADR-0008 stage 2 inactive (corrections change one transaction only) — simplest, but the owners want corrections to affect future imports (Q8).
- Apply a correction to past transactions of the same merchant too — rejected by the owners (Q8: past transactions are not changed).
- `contains` match for user rules — would let one correction recategorize unrelated merchants.
- Substring (non-whole-word) merchant matching and first-match-in-file-order — short entries would match inside unrelated names, and results would depend on file order; replaced by whole-word, longest-match (owner change b).
- Transfer keywords matched anywhere in the description — would turn merchant rows that mention a keyword into transfers; the owners chose whole-description matching (owner change b).
- Keep the ADR-0009 refund rule (refunds as income) — previously chosen by the team; replaced by the owners' netting decision of 2026-12-10 (Q9, "Netting (decision 9)").
- Give `transfers` and `uncategorized` no type — cleaner, but conflicts with Q9's "each system category has a type".
- Transfer keywords inside `merchant-map.json` — one file, but transfers would then compete with merchant entries instead of running first.
- An `isCredit` flag in the dashboard response — redundant with the sign; the owners chose the plain negative number (Part B item 2).
