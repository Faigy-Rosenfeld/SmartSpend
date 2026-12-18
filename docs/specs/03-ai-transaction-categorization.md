Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." and "transportation" (Delek) (scope: slice 1 section)

# Mini-Spec 03 — AI-Assisted Transaction Categorization

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0008 (deterministic categorization first), ADR-0010 (custom categories), ADR-0009 (transfers excluded from totals), ADR-0001, owner decisions Q7, Q8, Q9, Q10, Q22 (2026-12-10). Where this section and the long-term text below differ, **this section wins for slice 1**. The AI-first text below is kept as the long-term vision. Rule details that belong to ADR-0016 (user rules from corrections, system category types, merchant seed, transfer detection, normalization) are referenced, not repeated here. Owner decisions of 2026-12-10 (A–D and B1) are applied below and cited by letter.

### In slice 1

- The 16 system categories with stable keys (ADR-0008): `housing_utilities`, `groceries`, `restaurants`, `shopping`, `transportation`, `health`, `education`, `insurance`, `entertainment`, `travel`, `income`, `transfers`, `fees`, `savings`, `other`, `uncategorized`.
- **Each system category has a type, `expense` or `income`** (Q9; ADR-0016 §2, accepted with its values): `income` is of type `income`; the other 15 (`housing_utilities`, `groceries`, `restaurants`, `shopping`, `transportation`, `health`, `education`, `insurance`, `entertainment`, `travel`, `fees`, `savings`, `other`, `transfers`, `uncategorized`) are of type `expense`. `transfers` and `uncategorized` carry a type only because every category has one; the dashboard treats them specially (Mini-Spec 04).
- **One normalization (decision A; ADR-0016)** is used for user rules, the merchant list, and transfer keywords, applied both to the transaction description and to every stored `match` value, in this order: trim; lowercase; remove niqqud; replace punctuation with spaces; collapse repeated spaces; remove branch suffixes (`סניף` followed by a number); remove trailing numbers. The result is called the **normalized description**. Amended 2026-12-18 (owner decision, S1-12): before step 1, strip invisible bidi characters (U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069) (step 0); steps 1–8 are unchanged. Amended 2026-12-18 (owner decision, S1-12): the Hebrew maqaf (U+05BE) is treated like a hyphen, so `תל־אביב` and `תל-אביב` normalize the same way.
- The precedence pipeline of ADR-0008 runs inside the import commit step, synchronously. For one transaction, in this order (decision B): **user rule → transfer rule → merchant list → AI (stub: never suggests) → `uncategorized`**. A transaction that the user has corrected (source `user`) is never changed by the pipeline.
- **Merchant list matching (decision B):** whole-word matching on the normalized description; when several entries match, **the longest match wins**. The matchTypes of ADR-0008 (`contains`, `startsWith`, `equals`) are applied on word boundaries.
- **Merchant seed (Q10, B1):** about 50 merchants, **provided by the owners as a data file**, stored as `server/src/categorization/merchant-map.json` with entries `{ match, matchType, category }` (ADR-0008). The merchant map targets system categories only. **Generic words are not in the list**, except `Delek` → `transportation` as a whole word (owner decision 2026-12-10: "transportation"; there is no fuel category).
- **Transfers (Q10, decisions B and C):** a transfer keyword (examples: `העברה`, `BIT`, `PayBox`) matches **only when it is the whole normalized description**; otherwise a merchant match wins. A match assigns `transfers`, source `system`, `needsReview = false`. Keywords are in `server/src/categorization/transfer-keywords.json` (entries are `{ match }`, because a keyword always matches the whole normalized description, ADR-0016 §5; Amended 2026-12-18 (owner decision, S1-12)), delivered with the merchant seed (B1). Transfers (either direction) are excluded from income and expense totals **regardless of category type** (Mini-Spec 04, decision C).
- **Cash withdrawals (decision C):** ADR-0008 has no Cash system category, so a cash withdrawal is not a transfer and goes to `uncategorized` (per ADR-0016) unless the user has a rule for it.
- **Seed delivery (B1):** Odelia delivers the merchant file and the transfer-keyword file in one small PR **before S1-12 becomes Ready**; Faigy reviews it.
- **User rule from a correction (Q8; ADR-0016 §1, accepted):** each correction creates or replaces one user rule for the transaction's normalized description (`equals`; the latest correction wins). The rule applies **to future imports only** (including an import previewed before the correction but committed after it); no other existing transaction changes. A rule may target a custom category. A correction to `uncategorized` deletes the merchant's rule. A rule whose custom category is archived is skipped until the category is restored; deleting a custom category also deletes the rules that target it. There are no rule endpoints and no rule screen in slice 1 (#35); the correction screen says that future imports from this merchant will use the category.
- A correction is category only, with no undo (Q7; Mini-Spec 08). Any system category may be chosen, including `transfers` and `uncategorized`, so a row can be corrected into or out of `transfers`.
- A transaction with no match is `uncategorized`, `categorySource = none`, `needsReview = true`. A positive amount with no match is also `uncategorized` (ADR-0008).

### Out of slice 1 (kept as long-term vision)

AI categorization and everything that depends on it: provider and model, redaction, confidence threshold and low-confidence review, retries on invalid AI output, cost and rate limits (slice-2 AI ADR, ADR-0008). **AI insights stay in the slice-2 epic (Q22).** Also out: user-defined rules created in the web Workbench (Mini-Spec 11), bulk recategorization, web-client correction, learning beyond the per-merchant rule from Q8, and fraud or anomaly judgement.

### Acceptance criteria (slice 1)

- **AC-03.1** After an import commit, every transaction has a `categoryId` (a system key or a custom id) and a `categorySource`; none is left without a category value. A row with no match is `uncategorized` with source `none` and `needsReview = true`.
- **AC-03.2** The system category list contains exactly the 16 keys above, and `GET /api/v1/categories` returns each with its `type`: `income` has type `income` and the other 15 have type `expense`.
- **AC-03.3** For every entry of the merchant seed, a synthetic row whose normalized description matches it as whole words (matchTypes `contains`, `startsWith`, `equals` on word boundaries; case-insensitive; Hebrew and English) is categorized with that entry's category and source `system`. A description in which the entry's `match` is only part of a longer word (for example `delekx` for `delek`) is not matched by that entry.
- **AC-03.4** The merchant seed file and the transfer-keyword file are validated at load: every merchant entry has `match`, `matchType` and a `category` that is a system key, and every transfer-keyword entry has `match` only (a keyword always matches the whole normalized description); a file with an unknown category key or an unknown `matchType` fails the validation test. Amended 2026-12-18 (owner decision, S1-12): transfer-keyword entries are `{ match }`, matching ADR-0016 §5.
- **AC-03.5** Transfer keywords: the synthetic descriptions `העברה`, `BIT`, and `PayBox 12345` (trailing number removed by normalization) are each categorized `transfers`, source `system`, `needsReview = false`, in both directions (negative and positive amounts). A description in which a keyword is only one part (for example `PayBox Pizza`, or a description that contains `bit` as a part of a longer word) is not categorized by the transfer rule; if a merchant entry matches it, the merchant category is used, otherwise it is `uncategorized`.
- **AC-03.6** Precedence for one transaction: a user rule wins over a transfer keyword, which wins over a merchant-list entry, which wins over `uncategorized` (test with a description that matches all three: the result follows the user rule; with the rule removed, `transfers`; and so on). A transaction with source `user` is never changed by the pipeline. The AI stage always returns no suggestion and no external AI service is called.
- **AC-03.7** Correcting a transaction's category creates a user rule whose `match` is the transaction's normalized description (matchType `equals`). In a **later** import, a row with the same normalized description gets the corrected category with source `rule` and `needsReview = false`, even when its raw description differs only by case, niqqud, punctuation, a `סניף` number suffix, or a trailing number.
- **AC-03.8** Past transactions of the same merchant keep their category when a correction creates a rule (the count of changed transactions after a correction is exactly 1).
- **AC-03.9** A transaction with source `user` is never changed by a later import, a rule, or the system mapping.
- **AC-03.10** A user rule created by user A never affects user B's imports.
- **AC-03.11** Categorization finishes inside the commit request: when commit returns, all committed transactions already have their category.
- **AC-03.12** Tests cover known merchants, ambiguous or unknown descriptions, transfer keywords, and the precedence order (the AI stage is a stub; AI and low-confidence tests are out of slice 1).
- **AC-03.13** The seed is delivered by Odelia as the two data files (`merchant-map.json` with about 50 merchants, `transfer-keywords.json`) in one small PR that Faigy reviews, before S1-12 becomes Ready; S1-12 may not invent merchants. The PR review confirms that the merchant file holds public business names only and no generic words (only `Delek` as a whole word is allowed as a generic-looking entry, and its category is `transportation`; owner decision 2026-12-10).
- **AC-03.14** Normalization (decision A) is one function used by user rules, the merchant list, and transfer keywords. Unit tests with synthetic input: surrounding spaces and capitals are removed (`  ABC Shop  ` becomes `abc shop`); punctuation becomes spaces and repeated spaces collapse (`abc-shop,  ltd.` becomes `abc shop ltd`); combining marks U+0591–U+05C7 are removed, except the punctuation marks U+05BE, U+05C0, U+05C3, U+05C6, which step 4 turns into spaces (Amended 2026-12-18 (owner decision, S1-12)), so a description with niqqud equals the same text without; a branch suffix is removed (`שופרסל סניף 123` becomes `שופרסל`); trailing numbers are removed (`paybox 4455` becomes `paybox`). The same function is applied to a stored `match` value and to the description before comparing. Amended 2026-12-18 (owner decision, S1-12): before step 1, strip invisible bidi characters (U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069) (step 0); steps 1–8 are unchanged. The Hebrew maqaf (U+05BE) is treated like a hyphen, so `תל־אביב` and `תל-אביב` normalize the same way (both become `תל אביב`).
- **AC-03.15** Merchant list, longest match: with two synthetic entries `abc` (category X) and `abc market` (category Y), the description `ABC Market 12` is categorized Y. Whole-word: the entry `abc` does not match the description `abcd`.
- **AC-03.16** A cash withdrawal (synthetic description such as `משיכת מזומן`) with no rule is categorized `uncategorized`, source `none`, `needsReview = true`; it is not in the `transfers` category and, being negative and uncategorized, counts as spending (Mini-Spec 04).
- **AC-03.17** Rule lifecycle (ADR-0016 §1): a second correction of the same normalized description replaces the first rule (one rule per merchant, the latest wins); a rule may target the user's custom category; a correction to `uncategorized` deletes the rule so the next import falls back to the transfer rule, the merchant list, or `uncategorized`; a rule whose custom category is archived is skipped until restore; deleting an unused custom category deletes the rules that target it; no endpoint lists, edits, or deletes rules.
- **AC-03.18** A transaction can be corrected into and out of `transfers`; the dashboard follows the new category (AC-04.12) and a later import of the same normalized description follows the rule.

### Resolved from the owner decisions

- Transfers: detected by description keywords (whole normalized description only), category `transfers`, excluded from totals regardless of type (Q10; decisions B and C).
- Seed: about 50 merchants and the transfer keywords, provided by Odelia and reviewed by Faigy before S1-12 is Ready (Q10; B1).
- A correction creates a per-merchant user rule for future imports only (Q8; ADR-0016 §1).
- Each system category has a type, `expense` or `income` (Q9; ADR-0016 §2).
- One normalization for rules, merchants, and transfer keywords (decision A); whole-word, longest-match merchant matching and the precedence order (decision B).

### Decisions (slice 1)

- When two merchant entries of the same length both match a description, the entry that appears first in `merchant-map.json` wins. Owner decision 2026-12-10: Accept all as written.

### Open questions for the owners (slice 1)

None. All questions are answered on 2026-12-10:

- ~~`Delek` → "Fuel" (B1).~~ **Resolved:** `Delek` maps to `transportation` as a whole word (owner answer 2026-12-10: "transportation").
- ~~Types of the system categories.~~ **Resolved:** ADR-0016 §2 as written (`income` is income, the other 15 are expense).
- ~~Refunds (apparent conflict).~~ **Resolved:** "Netting (decision 9)"; see Mini-Spec 04 (AC-04.14 to AC-04.17).
- ~~User rule vs ADR-0008 and ADR-0010.~~ **Resolved:** the user-rule stage is active for rules created by corrections, and a rule may target a custom category (ADR-0016 §1).
- ~~Merchant key for the rule.~~ **Resolved:** the whole normalized description, matchType `equals` (ADR-0016 §1 with decision A).
- ~~Same merchant corrected twice.~~ **Resolved:** the latest correction wins (ADR-0016 §1).
- ~~Can the user see or edit rules?~~ **Resolved:** no rules screen and no rule endpoints in slice 1 (#35).
- ~~Transfers precedence, keyword list, correction to or from `transfers`.~~ **Resolved:** user rule, then transfer rule, then merchant list; a keyword matches only the whole normalized description (decision B); the keyword list is delivered with the seed (B1); correction to and from `transfers` is allowed (ADR-0012).
- ~~Seed delivery.~~ **Resolved (B1):** Odelia delivers both files in one small PR before S1-12 is Ready; Faigy reviews.

---

## Long-term vision (text before the slice-1 decisions)

## 1. Purpose

Automatically assign useful categories to imported transactions while allowing users to inspect and correct the results.

## 2. Initial Category Set

- Housing and Utilities
- Groceries and Food
- Restaurants and Cafes
- Shopping
- Transportation
- Health
- Education
- Insurance
- Entertainment and Leisure
- Travel
- Salary and Income
- Transfers
- Fees and Charges
- Savings and Investments
- Other
- Uncategorized

The product team may adjust the category list before implementation.

In addition to these system categories, users can create their own **custom categories** (ADR-0010). Automatic categorization assigns only system categories in slice 1.

Transfers require special treatment because moving money between a user's own accounts should not automatically count as spending.

## 3. Functional Requirements

- Categorization uses transaction descriptions and merchant names, plus only other approved fields.
- AI output must contain an allowed category and may include a confidence value, normalized merchant, and short rationale.
- The backend validates every response against a predefined schema.
- Invalid responses are retried a limited number of times or assigned to `Uncategorized`.
- Low-confidence results are marked for user review.
- Users can change a transaction's category manually on both the Android and web clients.
- Bulk recategorization and user-defined categorization rules are available on the web client only (Mini-Spec 11).
- The system records whether a category came from AI, a deterministic system mapping, a user-defined rule, or a user correction.
- Manual corrections take precedence over later automated suggestions.
- Categorization precedence is: user correction → user-defined rule (Mini-Spec 11) → deterministic system mapping → AI suggestion → `Uncategorized`. The backend enforces this order for imports from both clients.
- The system may use user-specific corrections to improve future merchant matching, subject to the approved privacy policy.

## 4. AI Behavior

Use AI for ambiguous transaction descriptions and merchant interpretation.

Prefer deterministic mappings for known merchants when reliable.

AI must not invent transaction amounts, dates, or merchant information.

AI must not determine whether a transaction is fraudulent.

The AI provider, model, data-processing terms, and output schema must be selected and documented before real user data is sent to an external service.

## 5. Acceptance Criteria

- Every transaction has a category or an explicit uncategorized status.
- Output outside the allowed schema is rejected.
- Users can correct categories and see the corrections reflected in charts and reports.
- Transfers are not automatically treated as ordinary spending without an explicit rule.
- Tests cover known merchants, ambiguous descriptions, invalid AI output, and low-confidence results.
- Tests cover the precedence order between user corrections, user-defined rules, system mappings, and AI.

## 6. Open Decisions

- Which AI provider and model will be used? *(Deferred to the slice-2 AI ADR, ADR-0008; ADR-0003.)*
- Will descriptions be redacted before processing? *(Deferred to the slice-2 AI ADR.)*
- What confidence threshold requires manual review? *(Deferred to the slice-2 AI ADR. In slice 1, `needsReview` is true when the source is `none`, ADR-0008.)*
- ~~Will categorization run synchronously or as a background job?~~ **Resolved for slice 1: synchronously inside the import commit step, ADR-0008.** For AI in slice 2: deferred.
- How will AI usage costs and request limits be controlled? *(Deferred to the slice-2 AI ADR.)*