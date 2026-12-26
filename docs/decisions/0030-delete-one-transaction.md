# ADR-0030 — Delete One Transaction

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09." (Odelia Nakache, comment on PR #104, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/104#issuecomment-8101727498)
- **Accepted-by:** owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09" (Faigy Rosenfeld, approving review on PR #104, https://github.com/Faigy-Rosenfeld/SmartSpend/pull/104#pullrequestreview-6516710302)
- **Edited:** 2026-12-26, editorial only (two sentences left from the Proposed draft; no decision changed), owner decision relayed by ceo: Odelia: "Add the optional wording fix first: update the draft sentences in ADR-0030 and ADR-0031 with an "Edited:" line, and change "Accepted" to "Approved" for the specs in the two backlog headings. Do not change any rule."
- **Date:** 2026-12-26
- **Resolves:** Owner request 2026-12-26 (users can delete an expense); cards S1-49 (API) and S1-50 (Android). **Amends** ADR-0001 (data deletion was deferred: one transaction can now be deleted; account deletion stays deferred), ADR-0007 §Duplicates (deleted rows still count as duplicates) and ADR-0012 (new endpoint; `TRANSACTION_NOT_FOUND` also covers a deleted transaction). The amended ADRs have pointers to this ADR.

## Context
Slice 1 has no way to remove a transaction. ADR-0001 deferred "account/data deletion UI", and ADR-0012 allows only a category change.

Deleting has one complication. Duplicate prevention (ADR-0007, ADR-0018 §1) looks for the row's fingerprint among the stored transactions. If a delete removed everything, importing the same file again would bring the transaction back. To prevent that, something must stay stored after the delete, and Spec 09 requires us to say what, why and until when.

Odelia agreed to the plan as a proposal and relayed Faigy's agreement (2026-12-26), including keeping the fingerprint with no time limit for now. Both owners accepted this ADR in writing on PR #104. Points marked **(cto recommendation)** were not part of that plan.

## Decision

### 1. Endpoint
`DELETE /api/v1/transactions/{id}`, authenticated, no request body.

| Result | When |
|---|---|
| 204, no body | The transaction was the caller's and is now deleted |
| 404 `TRANSACTION_NOT_FOUND` | The id is unknown, malformed, another user's or already deleted. The four cases give the same response |

- Any transaction can be deleted, including credits, transfers, installment rows and rows with amount 0. Each installment is its own transaction: deleting one does not delete the others.
- There is no undo and no restore.

### 2. Android
- The app asks for confirmation before it sends the request. The text says that the delete cannot be undone and that importing the same file again into the same source will not bring the transaction back. Exact wording belongs to Spec 08.
- **(cto recommendation)** A 404 answer to a delete is treated as "already deleted": the app refreshes the list instead of showing an error. This covers a retry after a lost response.

### 3. Importing the same row again
- A later import of the same row **from the same source** counts it as a duplicate, at upload and at the commit re-check. It is not imported.
- **Limit:** the source is part of the fingerprint, so importing the same file under a **different source** brings the transaction back. This is how duplicates already work (ADR-0007).
- A transaction without a fingerprint is simply removed; no deletion record is written. Every imported transaction has one.

### 4. What else changes
- **Dashboard:** figures are computed on each request, so totals, category figures, the comparison with the previous month and `firstMonth` reflect the delete on the next request.
- **Merchant rules** (ADR-0016 §1) do not change.
- **Import history** does not change: `counts` and `dateRange` describe what was imported, so `counts.imported` can be higher than the number of transactions that still exist.
- **Categories:** a deleted transaction no longer uses its category, so a custom category whose last transaction was deleted can be deleted (ADR-0010 `CATEGORY_IN_USE`).

### 5. What stays stored, and why
The transaction document is removed, with all its fields. A **deletion record** is kept in its own collection, with only these fields:

| Field | Why it is kept |
|---|---|
| `userId` | Limits every query to the owner (AC-09.3) |
| `fingerprint` | With `userId`, recognizes the row in a later import |
| `importId` | Lets a future whole-import delete find the records of that import |

The record holds no description, amount, date, category, voucher number or note. MongoDB's own `_id` is also there; a default `ObjectId` encodes when the record was created.

Other data that a delete does not touch:
- The import record stays, as in ADR-0013 (counts, date range and status, no cell content).
- A merchant rule created by an earlier correction stays, and it holds the normalized merchant name.
- If another preview of the same file is open, its pending rows stay until it is committed, cancelled or 24 hours old (ADR-0013).

### 6. When the deletion record is removed
- **No time limit for now** (explicit owner decision). An expiry date would let an old file bring the transaction back.
- **Account deletion** must remove these records. That feature does not exist yet; its design must include this collection.
- **Whole-import delete:** removing the records of that import is a proposal only, to be decided on that future card. If they are removed, the file can be imported again in full.

### 7. Privacy (Spec 09)
- The fingerprint is **pseudonymous, not anonymous**. It is an unkeyed SHA-256 hash of the row's details together with the user and source ids. Someone with access to the database can guess the details, compute the hash and confirm the guess.
- It is read only in queries limited by `userId` (AC-09.3), never logged and never returned by the API.
- `DELETE` is covered by the cross-user tests (AC-09.1): user B deleting user A's transaction gets 404, and A's transaction still exists.
- Production stays blocked until a retention policy exists (ADR-0003, Spec 09 §5 and §6). That policy must cover deletion records, including how long they are kept and whether the fingerprint becomes a keyed hash.

### 8. Write and read order (cto recommendation)
- **Delete:** write the deletion record first, then remove the transaction. If the second step fails, the transaction is still visible and the user can delete again. Writing the same record twice is not an error (unique on `userId` + `fingerprint`).
- **Duplicate check:** read transactions first, then deletion records. With both orders fixed, a delete running at the same time cannot hide the row from the check.

## Not decided here
Deleting a whole import is a separate, later card. Bulk delete, restore and account deletion are also out of scope.

## Consequences
- After acceptance, S1-49 changes the contract first, then the server: the endpoint, the deletion-record collection and the duplicate check. S1-50 adds the Android action and confirmation.
- Specs 02, 08 and 09 describe the behavior; the pm updates them on the same branch as this ADR.
- A user who deletes a transaction by mistake cannot get it back from the same source.
- One narrow case remains: two previews of the same file are committed at the same moment, and the user deletes a new row before the second commit finishes. The second commit can then add the row again, and the user deletes it again.
- Deletion records grow by one small document per delete until a retention policy exists.

## Alternatives considered
- Remove everything, including the fingerprint — the most private, but the next import of the same file brings the transaction back.
- Mark the transaction as deleted and hide it — allows undo, but keeps the financial details after the user asked to delete them, and every query would have to exclude hidden rows.
- Keep the fingerprint for a limited time — stores less, but a deleted transaction returns when an old file is imported after the limit. Left to the retention policy.
- Switch to a keyed hash now — protects better against guessing, but needs key management and a change to every stored fingerprint. Left to the production policy, because slice 1 holds synthetic data only (ADR-0003).
- Delete the whole import only — too coarse for removing one expense.
