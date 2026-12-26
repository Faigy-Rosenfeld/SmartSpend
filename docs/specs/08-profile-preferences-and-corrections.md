Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)
Approved-by: owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09." (scope: ADR-0030 and ADR-0031 changes, PR #104; odelianakache)
Approved-by: owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09" (scope: ADR-0030 and ADR-0031 changes, PR #104; faigyrosenfeld)

# Mini-Spec 08 — Profile, Preferences, and User Corrections

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0010 (custom categories), ADR-0008, ADR-0002 (language), ADR-0001 items 4 to 6, ADR-0012 (transactions list and correction, error codes), ADR-0013 (import history), ADR-0016 (rules, category types), owner decisions Q4, Q6, Q7, Q8, Q11 (2026-12-10; ADR-0012 to ADR-0016 accepted with their 41 values). Where this section and the long-term text below differ, **this section wins for slice 1**. The long-term text is kept unchanged as the product vision. There is no separate transactions-list spec; the list and the single-transaction correction are specified here (card S1-13 links Mini-Specs 03 and 08).

### In slice 1

- **Transactions list (Q4):** `GET /api/v1/transactions`, newest first by date, **50 per page**, **cursor pagination**; filters: **month**, **category**, **uncategorized only** (`categoryId=uncategorized`), **combined with AND**; transactions in an **archived category still show that category**. The list includes `transfers` rows.
- **Row fields (#14):** `id`, `transactionDate`, `description`, `amountMinor`, `currency`, optional `originalAmountMinor` and `originalCurrency`, `categoryId`, `categorySource`, `needsReview`, `sourceId`, `importId`, `createdAt`, `updatedAt`. Category names are not embedded; the client resolves `categoryId` through `GET /api/v1/categories`.
  > **Amended by ADR-0031.** A transaction also has `note`, an optional string: present only when the transaction has a note, absent otherwise (AC-08.24).
- **Single-transaction correction (Q7):** `PATCH /api/v1/transactions/{id}` with `{ "categoryId": "<id>" }` is the only edit *(amended by ADR-0031, below: no longer the only edit, `note` can also be changed)*. The category may be a system category (including `uncategorized` and `transfers`) or one of the user's own non-archived custom categories; a correction to an **archived** category is rejected with `CATEGORY_ARCHIVED`. **No undo** in slice 1.
  > **Amended by ADR-0031.** `PATCH /api/v1/transactions/{id}` accepts `categoryId` and/or `note`, an optional personal note of up to 200 characters. A note-only change touches no rule and no category field. The note is shown in the transaction details (cto recommendation: the screen S1-20 opens from a list row, where the category is corrected), is not searchable, is not shown on the dashboard and is never logged. Amount, date and business name stay read-only (AC-08.24 to AC-08.28).
- **Delete one transaction (ADR-0030):** `DELETE /api/v1/transactions/{id}` deletes any of the user's transactions, including credits and transfers. Android asks for confirmation first; there is no undo. A deleted transaction stays deleted when the file is imported again into the same source (Mini-Spec 02, AC-02.29). Merchant rules and import history counts are not changed. Deleting a whole import is not included (AC-08.20 to AC-08.23).
- **User rule from a correction (Q8):** a correction creates a user rule for that merchant, applied to future imports only; past transactions are not changed (rules: Mini-Spec 03).
- **Language preference (Q6):** stored on the server (`he` | `en`), returned by `/auth/me` and changed with `PATCH /auth/me` (Mini-Spec 01; ADR-0012). **Language is the only preference in slice 1.**
- **Custom categories (ADR-0010):** create, rename, change type and colour, archive and restore, delete when unused; at most 50 per user.
- **Import history** view (Mini-Spec 02; ADR-0013, Q11).
- **No rules screen and no rule endpoints** (#35): rules are created only by corrections (Mini-Spec 03).
- Corrections and preferences are stored on the backend and shown the same after refresh and on every device of the user.
- **Transactions screen (S1-20):**
  > **PROPOSED, NOT APPROVED (S1-20 answers): takes effect only when both owners write the approval on the PR.**
  > - The screen opens with no month filter. The month choice offers `firstMonth` through the current month, as the dashboard does, with an "כל החודשים" entry at the top to return to all months.
  > - If the first month with data (`firstMonth`) cannot be loaded, the list still loads, and the month choice offers only "כל החודשים" and the current month.
  > - The category filter includes archived categories, marked "(בארכיון)" after the name. The correction picker does not include them.
  > - A row shows the date, the description, the amount, the category name with its color, and the original foreign amount when present. It has no separate `needsReview` mark.
  > - Money display: "In the transactions list, an amount is shown as its absolute value with no plus or minus sign. A row with a positive `amountMinor` is labeled "זיכוי" ("Credit" in the English UI, with S1-26). A row with a negative or zero amount has no label."
  > - The foreign amount is also shown as an absolute value with its currency and no sign; there is only one "זיכוי" label per row.
  > - There is a loading indicator; "אין עסקאות" when there are no transactions, also when a filter matches nothing; and an error with retry, as on the dashboard. When loading the next page fails, the loaded rows stay and the error with retry is shown at the end of the list.
  > - A correction to `uncategorized` shows "הקטגוריה השמורה לבית העסק הזה הוסרה." instead of the "future imports" message, also when no category was saved before.
  > - The import preview shows sample amounts the same way.

### Out of slice 1 (kept as long-term vision)

Editing the description or other fields (Q7); undo of a correction (Q7); other preferences (currency, locale, category preferences, theme); bulk corrections and user-defined rules in the Workbench (Mini-Spec 11, web only); account and data deletion (ADR-0001, Mini-Spec 09); personalization with AI (Q22: AI stays in slice 2); web client.

> **The paragraph above is amended by ADR-0030 and ADR-0031:** "Editing the description or other fields" no longer covers the personal note, and deleting one transaction is in slice 1. Deleting one transaction (ADR-0030) is not account and data deletion, which stays out of slice 1. The personal note (ADR-0031) is the only new editable field; editing the amount, date or business name stays out of slice 1, and so does deleting a whole import.

### Acceptance criteria (slice 1)

- **AC-08.1** The transactions list returns only the caller's transactions, sorted by `transactionDate` descending (newest first), then by `id` descending for the same date (ADR-0012).
- **AC-08.2** A page contains at most 50 transactions (`limit` 1 to 50, default 50). The response is `{ items, nextCursor }`: when more results exist `nextCursor` is set, and requesting it with the same filters returns the next page with no transaction repeated or skipped; the last page has `nextCursor: null`. A cursor that cannot be decoded, or a `limit` outside 1 to 50, returns HTTP 400 `VALIDATION_FAILED`.
- **AC-08.3** Month filter: only transactions dated in the given calendar month (`Asia/Jerusalem`) are returned, including the first and last day of the month.
- **AC-08.4** Category filter: only transactions of the given category (system key or custom id) are returned. Filtering by another user's or an unknown custom category returns HTTP 404 `CATEGORY_NOT_FOUND` (no information leak); filtering by an archived category of the caller works.
- **AC-08.5** "Uncategorized only" filter (`categoryId=uncategorized`): only transactions in `uncategorized` are returned.
- **AC-08.18** Filters combine with AND: month + category, and month + `uncategorized`, return only transactions that satisfy both; with no filter all of the caller's transactions are returned (including `transfers` rows).
- **AC-08.19** Each list item has the fields `id`, `transactionDate`, `description`, `amountMinor`, `currency`, `categoryId`, `categorySource`, `needsReview`, `sourceId`, `importId`, `createdAt`, `updatedAt`, plus `originalAmountMinor` and `originalCurrency` when present; it does not contain the voucher `reference`.
  > **Amended by ADR-0031:** a list item also has `note`, an optional string, present only when the transaction has a note and absent otherwise.
- **AC-08.6** A transaction whose custom category has been archived is still returned with that category, marked as archived; archiving does not remove or change past transactions.
- **AC-08.7** A user can change a transaction's category to a system category or to one of their own custom categories. The transaction then has source `user` and `needsReview` false. The change is visible after refresh and in the next dashboard request.
- **AC-08.8** Assigning another user's custom category, or an unknown category, is rejected with HTTP 404 `CATEGORY_NOT_FOUND`; assigning an **archived** custom category is rejected with HTTP 409 `CATEGORY_ARCHIVED`; in both cases the transaction is unchanged and no rule is created.
- **AC-08.9** *(Amended by ADR-0031, see the note below: `note` can also be changed.)* A correction request cannot change the description, amount, date, or any field other than the category: a body with any other field is rejected with HTTP 400 `VALIDATION_FAILED` (detail `UNKNOWN_FIELD`) and those values are the same after the request.
  > **Amended by ADR-0031:** "any field other than the category" becomes "any field other than the category and the note". The rest of AC-08.9 is unchanged.
- **AC-08.10** There is no undo operation in the API or in the Android UI.
- **AC-08.11** A correction creates or replaces a per-merchant user rule (a correction to `uncategorized` deletes it) that applies only to later imports; no other existing transaction changes (Mini-Spec 03, AC-03.7, AC-03.8, and AC-03.17). The Android correction screen tells the user that future imports from this merchant will use the chosen category.
  > **PROPOSED, NOT APPROVED (S1-20 answers): takes effect only when both owners write the approval on the PR.** The "future imports" message does not apply to a correction to `uncategorized`; that correction shows the message of AC-08.29. This also limits the same sentence in Mini-Spec 03 ("User rule from a correction") and in ADR-0016 Consequences: it applies when a rule is created, not when a correction to uncategorized deletes it (ADR-0016 §1).
- **AC-08.12** A corrected transaction is not changed by later imports, rules, or the system mapping (AC-03.9).
- **AC-08.13** Language: see AC-01.10; the value persists on the server and is the same on a second device or session of the user. Language is the only preference: no other preference field is accepted (AC-01.22).
- **AC-08.14** Custom categories follow ADR-0010: name 1 to 40 characters after trimming and unique (case-insensitive) among the user's non-archived custom categories; at most 50 per user including archived ones; rename, type and colour change keep existing transactions attached; delete of a category in use returns HTTP 409 `CATEGORY_IN_USE`, delete of an unused one succeeds; archive hides it from pickers and restore brings it back. A duplicate name returns HTTP 409 `CATEGORY_NAME_TAKEN`; creating a 51st category returns HTTP 409 `CATEGORY_LIMIT_REACHED`; renaming or deleting a system category returns HTTP 403 `CATEGORY_READ_ONLY`. `GET /api/v1/categories` returns system and custom categories (archived custom ones with `archived: true`) and is not paginated.
- **AC-08.15** Another user's, an unknown, or a malformed category id returns HTTP 404 `CATEGORY_NOT_FOUND`, and a transaction id of that kind returns HTTP 404 `TRANSACTION_NOT_FOUND`, with no data leaked and no 403 for another user's data.
- **AC-08.16** The user can open the import history and see their own imports with status (Mini-Spec 02, AC-02.16).
- **AC-08.17** On Android, the list, the category picker (archived categories hidden), and the correction work in Hebrew (RTL) and English; custom category names are shown exactly as typed.

### Acceptance criteria added by ADR-0030 and ADR-0031 (slice 1)

Delete one transaction (ADR-0030):

- **AC-08.20** (ADR-0030) `DELETE /api/v1/transactions/{id}` on the caller's own transaction, including a credit or a `transfers` row, returns HTTP 204. Afterwards the transaction is not in the list under any filter and is not counted in any dashboard figure; totals, category figures, the previous-month comparison and `firstMonth` reflect the delete on the next request.
- **AC-08.21** (ADR-0030) A delete with another user's, an unknown, a malformed or an already deleted id returns HTTP 404 `TRANSACTION_NOT_FOUND` and changes nothing; a correction of a deleted transaction returns the same.
- **AC-08.22** (ADR-0030) A delete changes no other transaction and no user rule: a later import of another row of the same merchant is categorized as it would have been without the delete. Deleting one installment does not delete the others. A custom category whose last transaction was deleted can be deleted.
- **AC-08.23** (ADR-0030) On Android the delete action opens a confirmation dialog that says the delete cannot be undone and that importing the same file again into the same source will not bring the transaction back. Cancelling it sends no request and changes nothing. Confirming shows a loading state, then removes the transaction from the refreshed list; a 404 is treated as already deleted; any other failure shows a Hebrew error message and keeps the transaction. There is no undo, multi-select or swipe to delete. All texts are Hebrew (RTL) and every new element has a TalkBack label.
  > **PROPOSED, NOT APPROVED (S1-20 answers): takes effect only when both owners write the approval on the PR.** The confirmation dialog text is "למחוק את העסקה? אי אפשר לבטל. ייבוא חוזר של אותו קובץ לאותו מקור לא יחזיר אותה." The Android texts of this criterion (S1-50) are Hebrew only and English is added in S1-26; if S1-26 is done before S1-50, S1-50 adds its own English texts.

Personal note (ADR-0031):

- **AC-08.24** (ADR-0031) `PATCH` with a `note` of up to 200 characters stores it; it is returned in the response and in the list, and is the same after refresh and on another device. The note can be changed; `"note": null` clears it. Leading and trailing whitespace is removed before the length check, line breaks are kept and counted, and characters are counted as Unicode code points.
- **AC-08.25** (ADR-0031) A `note` longer than 200 characters returns HTTP 400 `VALIDATION_FAILED` (detail `TOO_LONG`) and is never cut; an empty or whitespace-only `note` string returns HTTP 400 `VALIDATION_FAILED` (detail `TOO_SHORT`). An empty body (neither `categoryId` nor `note`) returns HTTP 400 `VALIDATION_FAILED`; no particular detail code is required for it. In all these cases the transaction is unchanged.
- **AC-08.26** (ADR-0031) A note-only `PATCH` leaves `categoryId`, `categorySource` and `needsReview` unchanged and creates, replaces or deletes no user rule.
- **AC-08.27** (ADR-0031) A `PATCH` with both `categoryId` and `note` applies both, with the correction behavior of AC-08.7 and AC-08.11; when the category is rejected (AC-08.8) or saving the merchant rule fails, the note is unchanged.
- **AC-08.28** (ADR-0031) On Android the note can be shown, added, edited and cleared in the transaction details (cto recommendation: the screen S1-20 opens from a list row, where the category is corrected), in Hebrew (RTL) with TalkBack labels. It is shown exactly as typed, with its direction taken from the text; emptying the field clears it; the app counts the 200 characters as the server does. It is not shown in the list rows or on the dashboard, there is no search by note, and it never appears in logs. Amount, date and business name cannot be edited.
  > **PROPOSED, NOT APPROVED (S1-20 answers): takes effect only when both owners write the approval on the PR.** The Android texts of this criterion (S1-52) are Hebrew only and English is added in S1-26; if S1-26 is done before S1-52, S1-52 adds its own English texts.

### Acceptance criteria proposed by the S1-20 answers (slice 1)

> **PROPOSED, NOT APPROVED (S1-20 answers): takes effect only when both owners write the approval on the PR.** This applies to AC-08.29 to AC-08.35.

- **AC-08.29** After a successful correction to `uncategorized`, the app shows "הקטגוריה השמורה לבית העסק הזה הוסרה." and not the "future imports" message, also when no category was saved for the merchant before. After a successful correction to any other category it shows the "future imports" message of AC-08.11.
- **AC-08.30** When the transactions screen opens, the list request has no month filter. The month choice shows "כל החודשים" at the top and offers the months from `firstMonth` through the current month (only the current month when `firstMonth` is `null`). Choosing "כל החודשים" after a month removes the month filter and loads the list again from the first page.
- **AC-08.31** With an archived custom category, the category filter lists it with "(בארכיון)" after its name, and choosing it shows its transactions; the correction picker does not list it.
- **AC-08.32** A row shows the date, the description, the amount and the category name with its color. A transaction with `originalAmountMinor` and `originalCurrency` also shows that foreign amount; a transaction without them shows none. Two transactions that differ only in `needsReview` look the same.
- **AC-08.33** In the list, `amountMinor` +10000 shows 100.00 ₪ labeled "זיכוי" with no plus or minus sign; -10000 shows 100.00 ₪ with no sign and no label; 0 shows 0.00 ₪ with no sign and no label. A foreign amount is shown as an absolute value with its currency and no sign, and a row never has more than one "זיכוי" label. A sample row of the import preview with each of these amounts follows the same rule.
- **AC-08.34** While the list loads, a loading indicator is shown. A successful response with no items shows "אין עסקאות", with or without filters. A failed first load shows an error with retry, and retry requests the list again. When loading the next page fails, the loaded rows stay, the error with retry is shown at the end of the list, and retry requests that page again.
- **AC-08.35** When loading `firstMonth` fails and the list request succeeds, the list is shown, and the month choice offers only "כל החודשים" and the current month.

### Open questions for the owners (slice 1)

None. The seven earlier questions are answered by the owner decisions of 2026-12-10 (ADR-0012 to ADR-0016 accepted with their 41 values):

1. ~~Filters combined?~~ **Yes, with AND** (AC-08.18).
2. ~~Correction to an archived category?~~ **Rejected with `CATEGORY_ARCHIVED`** (AC-08.8).
3. ~~Correction into or out of `transfers`?~~ **Allowed**: any system category may be chosen (ADR-0012; Mini-Spec 03, AC-03.18).
4. ~~Is language the only preference?~~ **Yes** (AC-08.13).
5. ~~Can the user see or edit rules?~~ **No rules screen and no rule endpoints in slice 1** (#35).
6. ~~List row fields; transfers in the list?~~ **Fields as in #14; transfers rows are included** (AC-08.19, AC-08.18).
7. ~~Can the user edit the display name?~~ **Yes, through `PATCH /auth/me`** (Mini-Spec 01, AC-01.19).

### Open decisions of §6 resolved or deferred

See the marked list in §6 below.

---

## Long-term vision (text before the slice-1 decisions)

## 1. Purpose

Allow users to manage preferences and correct information used by SmartSpend.

## 2. Functional Requirements

- Users can view and update supported preferences, including currency, locale, and category preferences.
- Users can edit transaction descriptions or categories where permitted. *(Slice 1: category only, owner decision Q7.)* *(Amended by ADR-0031: slice 1 also has an editable personal note; the description stays read-only.)*
- Manual corrections are stored as the authoritative values for the affected transactions.
- User corrections may improve future merchant matching for the same user, subject to the approved privacy policy.
- Users can view import history and import processing statuses.
- Users can request account and data deletion.
- Destructive actions require confirmation and a clear explanation of their consequences.
- Preferences and corrections are stored on the backend and apply to both the Android and web clients.
- Single-transaction corrections are available on both clients. Bulk corrections and user-defined categorization rules are available on the web client only (Mini-Spec 11).
- Some preferences may be client-specific (for example, a theme setting). Such preferences must be clearly identified and may be stored locally on that client.

## 3. AI and Personalization

The application may use a user's corrections to improve future categorization suggestions.

Personalization must follow the documented data-processing policy.

Corrections must not silently overwrite unrelated transactions.

The system must distinguish user-confirmed categories from automatically generated suggestions.

## 4. Privacy Requirements

- Do not expose profile or transaction data to other users.
- Store only the Google profile information required by the application.
- Document the effect of account deletion on transactions, reports, backups, and third-party AI processing.
- Do not use personal financial records for AI model training without explicit product approval and an appropriate legal basis.

## 5. Acceptance Criteria

- Preference changes persist and are applied to relevant screens.
- Manual category corrections survive refresh and appear in analytics.
- Corrected transactions are not silently recategorized by later AI requests or by user-defined rules.
- A correction made on one client appears on the other client after refresh.
- Deletion requests are authenticated, confirmed, and processed according to the documented policy.

## 6. Open Decisions

- Which preferences will be available in the first release? *(Partly resolved: the language is stored on the server, owner decision Q6 and ADR-0002. Whether it is the only slice-1 preference: slice-1 question 4.)*
- ~~Can users create custom categories?~~ **Resolved: yes, in slice 1 — see ADR-0010.**
- ~~Can users undo a manual correction?~~ **Resolved for slice 1: no undo, owner decision Q7.** Undo remains open for later slices.
- What is the exact account and data deletion workflow? *(Deferred: account and data deletion UI is out of slice 1, ADR-0001.)*