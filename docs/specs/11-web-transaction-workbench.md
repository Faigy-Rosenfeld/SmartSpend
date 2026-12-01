# Mini-Spec 11 — Web-Only Feature: Transaction Workbench (Bulk Editing and Categorization Rules)

> **Client availability:** Web client only (React). The Android client does not provide a user interface for this feature. See Mini-Spec 10 for the platform model.

## 1. Purpose

Give users a desktop-oriented workspace for managing large numbers of transactions efficiently — a task that is impractical on a phone screen. The Workbench lets users:

1. Explore all their transactions in a powerful table with advanced filtering.
2. Edit many transactions at once (bulk recategorization, bulk review).
3. Define personal **categorization rules** ("when the description contains X, assign category Y") that are applied automatically to future imports from any client, and optionally to existing transactions.

## 2. Why Web Only

- Bulk operations require large tables, multi-selection, keyboard shortcuts, and side-by-side previews, which suit large screens.
- Keeping the feature on the web keeps the Android application simple and focused on quick daily use.
- The effects of the feature are shared: rules and bulk changes are stored on the shared backend, so Android users see the corrected categories and benefit from rules on their next import.

## 3. User Stories

- As a user, I want to see all my transactions in one table and filter them by date range, category, amount range, import, merchant, categorization status, and source (AI / rule / user).
- As a user, I want to select many transactions and change their category in one action.
- As a user, I want to mark many low-confidence transactions as reviewed at once.
- As a user, I want to create a rule such as "description contains `SUPERPHARM` → Health" so I never have to correct it again.
- As a user, I want to preview which transactions a rule would affect before I save or apply it.
- As a user, I want my rules to be applied automatically when I import a file from my Android phone.
- As a user, I want to undo a bulk change I made by mistake.

## 4. Functional Requirements

### 4.1 Transaction Table

- Displays the user's transactions with server-side pagination, sorting, and filtering.
- Filters: date range, one or more categories, amount range, income/expense, source import, merchant/description text search, categorization status (needs review / confirmed), and category source (AI, rule, user).
- Columns include date, description, merchant, amount, currency, category, category source, and review status.
- Filter state is reflected in the URL so a filtered view can be bookmarked or refreshed.
- Large result sets must remain responsive (virtualized rendering or pagination).

### 4.2 Bulk Editing

- Users can select individual rows, a range of rows, all rows on the page, or **all rows matching the current filter**.
- Supported bulk actions in the initial release:
  - Change category.
  - Mark as reviewed (confirm current category).
  - Reset to automatic categorization (removes the user override so AI or rules apply again).
- Before a bulk action is executed, the interface shows the number of affected transactions and requires confirmation when the count exceeds a defined threshold.
- Bulk category changes are stored as **user corrections** (category source = `user`) and therefore follow the precedence rules of Mini-Spec 03 and Mini-Spec 08.
- Each bulk operation is recorded as a single operation with an identifier so it can be undone (see 4.5).
- Bulk deletion of transactions is **out of scope** for this feature; deletion follows Mini-Spec 09.

### 4.3 Categorization Rules

- A rule consists of:
  - A **condition**: a match on description or merchant using `contains`, `equals`, or `starts with` (case-insensitive). An optional amount range and an optional income/expense direction may be added.
  - A **target category** from the allowed category list.
  - A **priority** (order) and an **enabled/disabled** state.
- Regular expressions are not exposed to users in the initial release.
- Users can create, edit, reorder, enable, disable, and delete rules.
- The number of rules per user and the length of match text are limited.
- Rule conditions are evaluated by deterministic backend code only. AI is not used to evaluate rules.

### 4.4 Rule Preview and Application

- While creating or editing a rule, the user can request a **preview** that shows the existing transactions the rule would match and the category change for each.
- On saving a rule, the user chooses:
  - **Future imports only**, or
  - **Future imports and existing matching transactions.**
- When applied to existing transactions, transactions with a **user correction** are not changed unless the user explicitly opts in to override them.
- Applying a rule to existing transactions is recorded as an undoable operation.

### 4.5 Undo

- The most recent bulk operations and rule applications can be undone for a limited period (for example, 7 days or the last 20 operations — open decision).
- Undo restores the previous category, category source, and review status of each affected transaction.
- If a transaction was changed again after the operation, undo does not overwrite the newer change and reports it as skipped.

## 5. Categorization Precedence (Shared Backend Rule)

When a transaction is categorized — during an import from **either** client or when re-categorization is requested — the backend applies sources in this order:

1. **User correction** (manual single edit on any client, or bulk edit on the web) — always wins.
2. **User-defined rule** — the highest-priority enabled rule that matches.
3. **Deterministic system mapping** for known merchants (Mini-Spec 03).
4. **AI suggestion**, validated against the allowed schema (Mini-Spec 03).
5. **Uncategorized** fallback.

The category source (`user`, `rule`, `system`, `ai`, `none`) is stored with each transaction and, for `rule`, the rule identifier.

This precedence is enforced by the backend and is identical regardless of which client initiated the import.

## 6. Impact on the Android Client

- Android displays categories produced by rules and bulk edits like any other category.
- Android should display the category source (for example, "Set by your rule") on the transaction detail screen.
- A single manual correction on Android creates a user correction that takes precedence over rules.
- Android does not create, edit, or delete rules and does not perform bulk operations.

## 7. Suggested API Endpoints

The following endpoints are examples and may be adjusted during implementation. They are part of the shared API (Mini-Spec 10).

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/transactions` | Filtered, sorted, paginated list (also used by Android) |
| POST | `/api/v1/transactions/bulk` | Execute a bulk action on selected IDs or on a filter |
| GET | `/api/v1/rules` | List the user's rules |
| POST | `/api/v1/rules` | Create a rule |
| PATCH | `/api/v1/rules/:id` | Update, enable/disable, or reorder a rule |
| DELETE | `/api/v1/rules/:id` | Delete a rule |
| POST | `/api/v1/rules/preview` | Preview the transactions a rule condition would match |
| POST | `/api/v1/rules/:id/apply` | Apply a rule to existing transactions |
| GET | `/api/v1/operations` | List recent undoable operations |
| POST | `/api/v1/operations/:id/undo` | Undo an operation |

## 8. Security and Data Integrity

- Every bulk and rule endpoint operates only on the authenticated user's transactions. A filter-based bulk action is always scoped to the authenticated user on the backend.
- Transaction IDs submitted in a bulk request that do not belong to the user are rejected; the request must not partially leak information about other users' records.
- Bulk operations are atomic per operation or report per-item results accurately; they must never leave a silently partial state.
- Limits apply to the number of transactions per bulk request and to rule-application frequency.
- Rule match text is treated as plain text, validated, and length-limited. It is never executed or interpreted as a pattern language.
- Rule text and transaction descriptions are never rendered as raw HTML in the web client.
- Dashboard metrics, budgets, anomaly calculations, and reports reflect bulk changes after the operation completes.

## 9. Acceptance Criteria

- A user can filter the transaction table by every listed filter, and the results match the backend data.
- A user can change the category of 500 selected transactions in one action, and the changes appear on the dashboard and on Android.
- A rule created on the web is applied to a file subsequently imported on Android.
- Rule preview shows exactly the transactions that would be changed if the rule were applied.
- Applying a rule to existing transactions does not override user corrections unless the user explicitly opts in.
- Undo restores the previous state and skips transactions changed after the operation.
- Bulk requests containing another user's transaction IDs are rejected.
- The Android client exposes no rule management or bulk editing screens.
- Automated tests cover rule matching, precedence order, preview accuracy, bulk authorization, and undo.

## 10. Out of Scope

- Bulk deletion of transactions.
- Regular-expression rules or AI-generated rules.
- Rule sharing between users.
- Exporting transaction lists (CSV/XLSX); detailed transaction export remains a separate product decision (Mini-Spec 07).
- A rule management interface on Android.

## 11. Open Decisions

- Bulk-action confirmation threshold and maximum transactions per request.
- Maximum number of rules per user.
- Undo retention window.
- Whether the Workbench should suggest new rules based on repeated user corrections.
- Whether a future version should add CSV export of filtered transactions.
