# ADR-0010 — Custom (Personal) Categories

- **Status:** Accepted
- **Date:** 2026-12-01
- **Resolves:** Mini-Spec 08 §6 "Can users create custom categories?" — **Yes, in slice 1**

## Decision

### Two kinds of categories
- **System categories** — the fixed list in ADR-0008. Global, identified by a stable key (e.g. `groceries`), names translated (ADR-0002). Cannot be renamed or deleted by users in slice 1.
- **Custom categories** — created by a user, visible **only to that user**, on both clients.

### Data model
- Collection `categories` holds custom categories: `_id`, `userId`, `name`, `type` (`expense` | `income`), `color` (optional, from a fixed palette), `archived` (boolean), `createdAt`, `updatedAt`.
- A transaction stores a single `categoryId` string:
  - System category → its key, e.g. `groceries`.
  - Custom category → `c_<ObjectId>`, e.g. `c_665f1a…`.
- `GET /api/v1/categories` returns system and the user's custom categories in one list, each with `id`, `kind` (`system` | `custom`), `type`, display data, and `archived`.
  *Amended by ADR-0019 §3: system categories have no `name` field (translated by key); `color` accepts only the ADR-0017 names and cannot be cleared with `null`.*

### Rules
- **Name:** 1–40 characters after trimming; unique among the user's non-archived custom categories (case-insensitive). Shown exactly as typed — **never translated** — and rendered with `dir="auto"`.
- **Type:** `expense` or `income`; chosen at creation, can be changed later. Users cannot create transfer-type categories. (Type is used for grouping in the UI and by budgets later; dashboard totals follow ADR-0009.)
- **Limit:** at most 50 custom categories per user (archived ones included).
- **Rename / change type / color:** allowed at any time; transactions follow automatically because they reference the id.
- **Archive:** hides the category from category pickers. Transactions keep it, it still appears in history and on the dashboard. Can be restored.
- **Delete:** allowed **only when no transaction uses it**; otherwise the API returns `CATEGORY_IN_USE` and the UI offers archive instead.
- **Assignment:** a user assigns a custom category through a manual correction (category source `user`). Later, Workbench rules (Mini-Spec 11) may also target custom categories.
- **Automatic categorization never assigns custom categories in slice 1:** the system merchant map targets only system categories. Whether AI may suggest custom categories is decided in the slice-2 AI ADR.
  - *Amended by ADR-0016: user rules from corrections may assign custom categories.*

### Authorization
- Every category endpoint is scoped to the authenticated user. Assigning another user's custom category id to a transaction is rejected with `CATEGORY_NOT_FOUND` (no information leak).

### API (to be defined in `api/openapi.yaml`)
| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/categories` | System + own custom categories |
| POST | `/api/v1/categories` | Create a custom category |
| PATCH | `/api/v1/categories/:id` | Rename, change type or color, archive / restore |
| DELETE | `/api/v1/categories/:id` | Delete an unused custom category |

*Amended by ADR-0019 §1, §6: POST returns 201 with the created category, PATCH returns 200 with the updated category (an empty PATCH body returns 400 `VALIDATION_FAILED`), DELETE returns 204 with no body.*

## Consequences
- Category display everywhere (list, correction picker, dashboard, later PDF) must handle both kinds: system → translation key, custom → raw name.
- Tests: create / rename / archive / delete-in-use, name uniqueness, limit, cross-user access, dashboard showing a custom category.

## Alternatives considered
- Data model only, UI in slice 2 — rejected by the team; custom categories are wanted in slice 1.
- Letting users rename or hide system categories — deferred.
