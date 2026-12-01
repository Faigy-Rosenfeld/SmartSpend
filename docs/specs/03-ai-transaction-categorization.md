# Mini-Spec 03 — AI-Assisted Transaction Categorization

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

- Which AI provider and model will be used?
- Will descriptions be redacted before processing?
- What confidence threshold requires manual review?
- Will categorization run synchronously or as a background job?
- How will AI usage costs and request limits be controlled?