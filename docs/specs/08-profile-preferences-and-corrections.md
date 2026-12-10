Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)

# Mini-Spec 08 — Profile, Preferences, and User Corrections

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0010 (custom categories), ADR-0008, ADR-0002 (language), ADR-0001 items 4 to 6, ADR-0012 (transactions list and correction, error codes), ADR-0013 (import history), ADR-0016 (rules, category types), owner decisions Q4, Q6, Q7, Q8, Q11 (2026-12-10; ADR-0012 to ADR-0016 accepted with their 41 values). Where this section and the long-term text below differ, **this section wins for slice 1**. The long-term text is kept unchanged as the product vision. There is no separate transactions-list spec; the list and the single-transaction correction are specified here (card S1-13 links Mini-Specs 03 and 08).

### In slice 1

- **Transactions list (Q4):** `GET /api/v1/transactions`, newest first by date, **50 per page**, **cursor pagination**; filters: **month**, **category**, **uncategorized only** (`categoryId=uncategorized`), **combined with AND**; transactions in an **archived category still show that category**. The list includes `transfers` rows.
- **Row fields (#14):** `id`, `transactionDate`, `description`, `amountMinor`, `currency`, optional `originalAmountMinor` and `originalCurrency`, `categoryId`, `categorySource`, `needsReview`, `sourceId`, `importId`, `createdAt`, `updatedAt`. Category names are not embedded; the client resolves `categoryId` through `GET /api/v1/categories`.
- **Single-transaction correction (Q7):** `PATCH /api/v1/transactions/{id}` with `{ "categoryId": "<id>" }` is the only edit. The category may be a system category (including `uncategorized` and `transfers`) or one of the user's own non-archived custom categories; a correction to an **archived** category is rejected with `CATEGORY_ARCHIVED`. **No undo** in slice 1.
- **User rule from a correction (Q8):** a correction creates a user rule for that merchant, applied to future imports only; past transactions are not changed (rules: Mini-Spec 03).
- **Language preference (Q6):** stored on the server (`he` | `en`), returned by `/auth/me` and changed with `PATCH /auth/me` (Mini-Spec 01; ADR-0012). **Language is the only preference in slice 1.**
- **Custom categories (ADR-0010):** create, rename, change type and colour, archive and restore, delete when unused; at most 50 per user.
- **Import history** view (Mini-Spec 02; ADR-0013, Q11).
- **No rules screen and no rule endpoints** (#35): rules are created only by corrections (Mini-Spec 03).
- Corrections and preferences are stored on the backend and shown the same after refresh and on every device of the user.

### Out of slice 1 (kept as long-term vision)

Editing the description or other fields (Q7); undo of a correction (Q7); other preferences (currency, locale, category preferences, theme); bulk corrections and user-defined rules in the Workbench (Mini-Spec 11, web only); account and data deletion (ADR-0001, Mini-Spec 09); personalization with AI (Q22: AI stays in slice 2); web client.

### Acceptance criteria (slice 1)

- **AC-08.1** The transactions list returns only the caller's transactions, sorted by `transactionDate` descending (newest first), then by `id` descending for the same date (ADR-0012).
- **AC-08.2** A page contains at most 50 transactions (`limit` 1 to 50, default 50). The response is `{ items, nextCursor }`: when more results exist `nextCursor` is set, and requesting it with the same filters returns the next page with no transaction repeated or skipped; the last page has `nextCursor: null`. A cursor that cannot be decoded, or a `limit` outside 1 to 50, returns HTTP 400 `VALIDATION_FAILED`.
- **AC-08.3** Month filter: only transactions dated in the given calendar month (`Asia/Jerusalem`) are returned, including the first and last day of the month.
- **AC-08.4** Category filter: only transactions of the given category (system key or custom id) are returned. Filtering by another user's or an unknown custom category returns HTTP 404 `CATEGORY_NOT_FOUND` (no information leak); filtering by an archived category of the caller works.
- **AC-08.5** "Uncategorized only" filter (`categoryId=uncategorized`): only transactions in `uncategorized` are returned.
- **AC-08.18** Filters combine with AND: month + category, and month + `uncategorized`, return only transactions that satisfy both; with no filter all of the caller's transactions are returned (including `transfers` rows).
- **AC-08.19** Each list item has the fields `id`, `transactionDate`, `description`, `amountMinor`, `currency`, `categoryId`, `categorySource`, `needsReview`, `sourceId`, `importId`, `createdAt`, `updatedAt`, plus `originalAmountMinor` and `originalCurrency` when present; it does not contain the voucher `reference`.
- **AC-08.6** A transaction whose custom category has been archived is still returned with that category, marked as archived; archiving does not remove or change past transactions.
- **AC-08.7** A user can change a transaction's category to a system category or to one of their own custom categories. The transaction then has source `user` and `needsReview` false. The change is visible after refresh and in the next dashboard request.
- **AC-08.8** Assigning another user's custom category, or an unknown category, is rejected with HTTP 404 `CATEGORY_NOT_FOUND`; assigning an **archived** custom category is rejected with HTTP 409 `CATEGORY_ARCHIVED`; in both cases the transaction is unchanged and no rule is created.
- **AC-08.9** A correction request cannot change the description, amount, date, or any field other than the category: a body with any other field is rejected with HTTP 400 `VALIDATION_FAILED` (detail `UNKNOWN_FIELD`) and those values are the same after the request.
- **AC-08.10** There is no undo operation in the API or in the Android UI.
- **AC-08.11** A correction creates or replaces a per-merchant user rule (a correction to `uncategorized` deletes it) that applies only to later imports; no other existing transaction changes (Mini-Spec 03, AC-03.7, AC-03.8, and AC-03.17). The Android correction screen tells the user that future imports from this merchant will use the chosen category.
- **AC-08.12** A corrected transaction is not changed by later imports, rules, or the system mapping (AC-03.9).
- **AC-08.13** Language: see AC-01.10; the value persists on the server and is the same on a second device or session of the user. Language is the only preference: no other preference field is accepted (AC-01.22).
- **AC-08.14** Custom categories follow ADR-0010: name 1 to 40 characters after trimming and unique (case-insensitive) among the user's non-archived custom categories; at most 50 per user including archived ones; rename, type and colour change keep existing transactions attached; delete of a category in use returns HTTP 409 `CATEGORY_IN_USE`, delete of an unused one succeeds; archive hides it from pickers and restore brings it back. A duplicate name returns HTTP 409 `CATEGORY_NAME_TAKEN`; creating a 51st category returns HTTP 409 `CATEGORY_LIMIT_REACHED`; renaming or deleting a system category returns HTTP 403 `CATEGORY_READ_ONLY`. `GET /api/v1/categories` returns system and custom categories (archived custom ones with `archived: true`) and is not paginated.
- **AC-08.15** Another user's, an unknown, or a malformed category id returns HTTP 404 `CATEGORY_NOT_FOUND`, and a transaction id of that kind returns HTTP 404 `TRANSACTION_NOT_FOUND`, with no data leaked and no 403 for another user's data.
- **AC-08.16** The user can open the import history and see their own imports with status (Mini-Spec 02, AC-02.16).
- **AC-08.17** On Android, the list, the category picker (archived categories hidden), and the correction work in Hebrew (RTL) and English; custom category names are shown exactly as typed.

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
- Users can edit transaction descriptions or categories where permitted. *(Slice 1: category only, owner decision Q7.)*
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