# ADR-0031 — Personal Note on a Transaction

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09." (Odelia Nakache, comment on PR #104, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/104#issuecomment-8101727498)
- **Accepted-by:** owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09" (Faigy Rosenfeld, approving review on PR #104, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/104#pullrequestreview-6516710302)
- **Edited:** 2026-12-26, editorial only (two sentences left from the Proposed draft; no decision changed), owner decision relayed by ceo: Odelia: "Add the optional wording fix first: update the draft sentences in ADR-0030 and ADR-0031 with an "Edited:" line, and change "Accepted" to "Approved" for the specs in the two backlog headings. Do not change any rule."
- **Date:** 2026-12-26
- **Resolves:** Owner request 2026-12-26 (users can edit an expense); cards S1-51 (API) and S1-52 (Android). **Amends** ADR-0012 §Single-transaction correction (only the category was editable) and §Transactions list (new item field). It also clarifies ADR-0016 §1: only a request with `categoryId` creates, replaces or deletes a merchant rule. The amended ADRs have pointers to this ADR.

## Context
ADR-0012 makes the category the only editable field of a transaction. Users also want to write down what an expense was for. The amount, date and business name come from the card company's file. The date, amount and business name are also used to recognize duplicates when the row has no voucher number, so changing them would make the app disagree with the statement.

Odelia agreed to the plan as a proposal and relayed Faigy's agreement (2026-12-26). Both owners accepted this ADR in writing on PR #104. Points marked **(cto recommendation)** were not part of that plan.

## Decision

### 1. The field
- A transaction has an optional personal `note` of up to **200 characters**. Any transaction can have one, including credits and transfers.
- Amount, date and business name stay read-only. Sending them still returns 400 `VALIDATION_FAILED` with detail `UNKNOWN_FIELD`.

### 2. Changing the note
`PATCH /api/v1/transactions/{id}` accepts `categoryId`, `note` or both. At least one is required; an empty body returns 400 `VALIDATION_FAILED`, like the category and profile PATCH.

| Request | Effect |
|---|---|
| `note` only | Changes the note and `updatedAt`. `categoryId`, `categorySource` and `needsReview` stay as they are. No merchant rule is created, replaced or removed |
| `categoryId` only | As today (ADR-0012, ADR-0016 §1). The note stays as it is |
| Both | Both effects. **(cto recommendation)** All or nothing: if the category is rejected, or saving the merchant rule fails, the note is not saved either |

The response stays 200 with the updated transaction, and the error codes do not change.

### 3. Note text rules (cto recommendations)
- **Clearing:** `"note": null` removes the note, as for the display name (ADR-0012). The app sends `null` when the user empties the field.
- **Trimming:** the server removes leading and trailing whitespace before it checks the length. An empty or whitespace-only string returns `VALIDATION_FAILED` with detail `TOO_SHORT`, as for the display name.
- **Counting:** 200 Unicode code points after trimming, which is how the contract's `maxLength` counts. A longer note returns detail `TOO_LONG` and is never cut. Android must count code points too, not `String.length`. Some emoji are made of several code points and count as more than one.
- **Line breaks** are allowed inside the note and count as characters.

### 4. Showing the note
- Android shows and edits the note in the transaction details. **(cto recommendation)** "Transaction details" means the screen that S1-20 opens from a row of the transactions list, where the category is corrected.
- The note is not searchable and does not appear on the dashboard.
- It is shown exactly as typed, as plain text, never translated, with its direction taken from the text (Hebrew or English).
- **(cto recommendation)** The API returns `note` on a transaction only when it has one, like `originalAmountMinor`. The list response includes it because there is no endpoint for a single transaction (ADR-0012). The app does not show the note in the list rows.

### 5. Privacy
- The note is free text and may hold personal information. It is never logged; `note` joins the redacted log keys, and the redaction test (AC-09.4) covers it.
- It is returned only to its owner, under the same `userId` rule as the transaction (AC-09.1, AC-09.3).
- **(cto recommendation)** It is not used for categorization. Sending it to an AI provider later needs its own ADR.
- Deleting the transaction deletes the note (ADR-0030).

## Consequences
- After acceptance, S1-51 changes the contract first, then the server. S1-52 adds the note to the Android transaction details.
- Existing transactions need no migration: they have no note until the user adds one.
- A note cannot be restored after it is changed or cleared (no undo, ADR-0012).
- Re-importing a file does not change notes, because existing rows are skipped as duplicates.
- S1-51 must extend the server's rollback, which runs when saving the merchant rule fails (`correct()` in `server/src/transactions/service.ts`) and today restores only the category fields and `updatedAt`:
  - When the request also changed the note, the rollback restores the previous note too, or removes the note if there was none.
  - The rollback treats the category fields and the note separately: each is restored only if no later request has changed it. Today's single check on `updatedAt` is not enough, because a note saved by another request also changes `updatedAt`. After a failed rule save, the new category must not stay without its merchant rule, and the rollback must not overwrite another request's note or later correction. If another request changed the transaction in between, `updatedAt` is not moved back. S1-51 chooses how to detect a later change. S1-51 tests a rule failure with a concurrent note, and a rule failure on a request with both fields when there was no previous note.

## Alternatives considered
- Category only (as today) — no work, but the user cannot record what an expense was for.
- Also edit the amount, date and business name — the most flexible, but the app would no longer match the card statement, dashboard figures could be changed by hand, and duplicate detection and merchant rules would need new rules.
- A separate endpoint for the note — keeps the correction request unchanged, but adds a second way to edit the same transaction.
- An empty string clears the note — one rule fewer for the client, but differs from the display name.
- Count characters as the user sees them (one per emoji) — friendlier, but the contract cannot check it, and server and Android could disagree.
