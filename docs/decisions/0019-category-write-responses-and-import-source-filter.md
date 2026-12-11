# ADR-0019 — Category Write Responses, Import-History Source Filter, Contract Display Choices and the Health Lint Exception

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "Both partners agree, 2026-12-11:
Decision 1: accept the cto's recommendations (POST /categories 201 with the category; PATCH 200 with the updated category; DELETE 204 with no body).
Decision 2: option (a), 404 IMPORT_SOURCE_NOT_FOUND.
The cto's other choices: accept that system categories have no name field, that a color cannot be cleared with null, and that dateRange is null for an import with no accepted rows. Change the lint setting: turn off operation-4xx-response only for /health, not for all operations.
Record these decisions in the ADRs quoting these words, add the missing operations, and continue the card: qa, the cto review strictly against the ADRs, the pm spec check, then ask me before pushing."
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "Both partners agree, 2026-12-11:
1. ADR-0019 §4 lint severity: option (b). A missing 4xx response fails the contract check and CI (one line in redocly.yaml). Replace the severity sentence with this decision.
2. Remove additionalProperties: false from response schemas (AC-10.11); keep it on request bodies (strict bodies, ADR-0012).
3. Confirm: an empty PATCH /categories/{id} returns 400, as PATCH /auth/me does.
4. Confirm .redocly.lint-ignore.yaml in S1-05's allowed files; update the card and the backlog note on this branch.
5. One PR; state the size and the reason (the contract file) in the PR description.
The cto fixes B1. Record 1–4 in ADR-0019 quoting these words, then qa and the cto re-review, the pm runs the spec check, and ask me before pushing."
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "Both partners agree, 2026-12-11:
1. uncategorized: option (a). Keep the contract as it is: each side of uncategorized is listed only when it has a transaction that month, like every other category. The pm adds one clarifying sentence to AC-04.4 saying so.
2. Yes: the cto corrects ADR-0019 Consequences to "400 VALIDATION_FAILED with detail UNKNOWN_FIELD", quoting these words.
Then the pm finishes item 24, qa re-runs, the pm runs the spec check, and ask me before pushing."
- **Date:** 2026-12-11
- **Resolves:** Gaps found while writing the contract (S1-05, cto REPORT BLOCKED of 2026-12-10): success responses of the category write operations (ADR-0010 §API lists them without a status or body); the `sourceId` filter of `GET /api/v1/imports` (ADR-0012 defines `IMPORT_SOURCE_NOT_FOUND` for path and body ids only); three contract display choices (ADR-0010 §Data model, ADR-0017, ADR-0013 §Imports: endpoints); and the scope of the `operation-4xx-response` lint exception (ADR-0015 §Contract: Redocly CLI). Second answer (2026-12-11, cto review of S1-05): the severity of that rule, open response schemas, the empty category PATCH and the ignore file in S1-05's scope. **Amends** ADR-0010, ADR-0012, ADR-0013 and ADR-0015 (one-line notes in those files).

## Context
S1-05 writes `api/openapi.yaml` v1. ADR-0010, ADR-0012, ADR-0017 and Spec 08 (AC-08.14) give the error codes of `POST`, `PATCH` and `DELETE /api/v1/categories`, but no success status or body. ADR-0012 defines `IMPORT_SOURCE_NOT_FOUND` for a malformed, unknown or another user's source id "in path or body", while the `sourceId` query filter of `GET /api/v1/imports` (ADR-0013) has no rule; the `categoryId` filter of `GET /api/v1/transactions` already returns 404 `CATEGORY_NOT_FOUND` (AC-08.4, AC-08.15).

The cto also listed choices derived from the ADRs, for the owners to check: system categories have no `name` field (clients translate them by key, ADR-0002, ADR-0010 §Consequences); `color` cannot be cleared with `null` (ADR-0017: "Any other value is invalid"); and `dateRange` is `null` for an import with no accepted rows (ADR-0012 §Contract format lets the contract choose between omitted and `null`).

The first contract draft turned the Redocly rule `operation-4xx-response` off for all operations, because `GET /api/v1/health` has no client error by design (ADR-0012 §Health check). That also stopped the rule from checking every other operation.

The owners answered on 2026-12-11 (verbatim quote in the first Accepted-by line above).

The cto review of S1-05 (2026-12-11) then asked the owners four more questions: whether a missing 4xx response should fail the contract check (the `recommended` ruleset reports this rule as a warning, with exit status 0); whether response schemas should keep `additionalProperties: false`, which no document requires (ADR-0012 and AC-10.15 require it on request schemas; AC-10.11 expects clients to tolerate added response fields); whether an empty `PATCH /api/v1/categories/{id}` returns 400 (the contract had `minProperties: 1`, like `PATCH /api/v1/auth/me`); and whether `.redocly.lint-ignore.yaml`, which is not on the card's list of files outside the contract, is in S1-05's scope. The owners answered the same day (verbatim quote in the second Accepted-by line above).

## Decision

### 1. Category write operations — success responses (Decision 1)
| Method | Endpoint | Success response |
|---|---|---|
| POST | `/api/v1/categories` | **201** with the created category (the same `Category` schema as a `GET /api/v1/categories` item) |
| PATCH | `/api/v1/categories/{id}` | **200** with the updated category (same schema) |
| DELETE | `/api/v1/categories/{id}` | **204** with no body |

The error codes and their statuses stay as in ADR-0010 and ADR-0012 (`CATEGORY_NAME_TAKEN`, `CATEGORY_LIMIT_REACHED`, `CATEGORY_IN_USE` 409; `CATEGORY_READ_ONLY` 403; `CATEGORY_NOT_FOUND` 404; `VALIDATION_FAILED` 400).

### 2. `GET /api/v1/imports?sourceId=` (Decision 2, option a)
- A `sourceId` filter value that is malformed, unknown or another user's returns **404 `IMPORT_SOURCE_NOT_FOUND`**, the same as the `categoryId` filter of `GET /api/v1/transactions`. It is never 400 and never a 200 with an empty list.
- A valid source of the user with no imports returns 200 with `items: []`.

### 3. Contract display choices (accepted)
- **System categories have no `name` field.** A system category is identified and translated by its key (`id`); only custom categories carry `name` (user text, never translated).
- **`color` cannot be cleared with `null`.** `color` accepts only the ten ADR-0017 names on create and update; `null` (or any other value) returns 400 `VALIDATION_FAILED`. A custom category created without a color has none and is drawn grey; once set, a color can be changed to another name (including `grey`), not removed.
- **`dateRange` is `null` for an import with no accepted rows** (for example a full re-import where every row is a duplicate). The field is always present on the import list item and detail.

### 4. Lint exception only for the health check
- `operation-4xx-response` stays **on** in `redocly.yaml` (the `recommended` ruleset) for every operation.
- The only exception is `GET /api/v1/health`, recorded as a single entry in the Redocly ignore file `.redocly.lint-ignore.yaml` at the repository root, with the one-line reason in `redocly.yaml`.
- **Severity (second answer, item 1: option b).** A missing 4xx response **fails the contract check (`npm run contract:lint`) and CI**: `redocly.yaml` sets `operation-4xx-response: error` (one line, with a one-line reason).

### 5. Response schemas are not closed (second answer, item 2)
- **Request bodies stay strict:** every request-body schema keeps `additionalProperties: false` (ADR-0012 §Contract format, AC-10.15).
- **Response schemas have no `additionalProperties: false`**, so the server can add response fields without breaking a client that validates responses against the contract (AC-10.11; clients ignore unknown response fields, ADR-0012).

### 6. Empty category PATCH (second answer, item 3)
- `PATCH /api/v1/categories/{id}` with an empty body (`{}`) returns **400 `VALIDATION_FAILED`**, as `PATCH /api/v1/auth/me` does. The contract states this with `minProperties: 1` on `UpdateCategoryRequest` and in the operation description.

### 7. Files outside the contract in S1-05 (second answer, item 4)
- `.redocly.lint-ignore.yaml` (the per-operation exception of §4) is an allowed S1-05 file, next to those already on the card. The card and the S1-05 note in `docs/plan/slice-1-backlog.md` list it.

## Consequences
- S1-05 adds the three category write operations and the 404 of the `sourceId` filter to `api/openapi.yaml`, and moves the lint exception from `redocly.yaml` to the ignore file.
- S1-09 (categories, server) returns 201 / 200 / 204 as above and tests each; the categories Android cards read the created or updated category from the response instead of reloading the list.
- The imports-history server card checks the `sourceId` filter like a path id and tests the 404 for a malformed, an unknown and another user's source.
- A new operation without a 4xx response fails `npm run contract:lint` and CI until it gets one (§4); only a new owner decision adds another exception.
- Response schemas carry no `additionalProperties: false`; server tests do not treat an extra response field as an error, and request-body tests still expect 400 `VALIDATION_FAILED` with detail `UNKNOWN_FIELD` for an unknown field (§5).
- S1-09 tests the 400 `VALIDATION_FAILED` of an empty `PATCH /api/v1/categories/{id}` (§6).
- One-line amendment notes are added to ADR-0010 (§API, §Data model), ADR-0012 (§Contract format request-body line, `IMPORT_SOURCE_NOT_FOUND` row), ADR-0013 (list item `dateRange`) and ADR-0015 (§Contract: Redocly CLI).

## Alternatives Considered
- Category POST/PATCH returning 204 and letting the client reload the list — an extra request on every change; the other create and update operations (register, `POST /import-sources`, `PATCH /auth/me`, `PATCH /transactions/{id}`) return the resource.
- DELETE returning 200 with the deleted category — the category no longer exists; logout already uses 204.
- `sourceId` filter: 200 with an empty list (option b) — hides a wrong id and differs from the `categoryId` filter; 400 for malformed and 404 otherwise (option c) — reveals more than ADR-0012 §IDs allows and needs two client paths. The owners chose option a.
- A translated `name` for system categories in the API — the server would need the client's language, and ADR-0002 keeps translations in the clients.
- `color: null` to reset to grey — ADR-0017 accepts only the ten names; grey can be chosen explicitly.
- Omitting `dateRange` when there are no accepted rows — a required nullable field is simpler for generated Kotlin models.
- Keeping `operation-4xx-response` off globally — rejected by the owners; it would stop checking every other operation.
- Keeping the rule's `recommended` severity (warning, exit status 0), or recording no severity — rejected by the owners (second answer, item 1); a warning would not stop a contract PR.
- Closed response schemas recorded in an ADR — rejected by the owners (second answer, item 2); a client validating responses would break when a field is added.
- An empty category PATCH as a no-op 200 — not chosen; it would differ from `PATCH /api/v1/auth/me` (second answer, item 3).
