# ADR-0019 — Category Write Responses, Import-History Source Filter, Contract Display Choices and the Health Lint Exception

- **Status:** Accepted
- **Accepted-by:** owner, 2026-12-11, relayed by ceo: "Both partners agree, 2026-12-11:
Decision 1: accept the cto's recommendations (POST /categories 201 with the category; PATCH 200 with the updated category; DELETE 204 with no body).
Decision 2: option (a), 404 IMPORT_SOURCE_NOT_FOUND.
The cto's other choices: accept that system categories have no name field, that a color cannot be cleared with null, and that dateRange is null for an import with no accepted rows. Change the lint setting: turn off operation-4xx-response only for /health, not for all operations.
Record these decisions in the ADRs quoting these words, add the missing operations, and continue the card: qa, the cto review strictly against the ADRs, the pm spec check, then ask me before pushing."
- **Date:** 2026-12-11
- **Resolves:** Gaps found while writing the contract (S1-05, cto REPORT BLOCKED of 2026-12-10): success responses of the category write operations (ADR-0010 §API lists them without a status or body); the `sourceId` filter of `GET /api/v1/imports` (ADR-0012 defines `IMPORT_SOURCE_NOT_FOUND` for path and body ids only); three contract display choices (ADR-0010 §Data model, ADR-0017, ADR-0013 §Imports: endpoints); and the scope of the `operation-4xx-response` lint exception (ADR-0015 §Contract: Redocly CLI). **Amends** ADR-0010, ADR-0012, ADR-0013 and ADR-0015 (one-line notes in those files).

## Context
S1-05 writes `api/openapi.yaml` v1. ADR-0010, ADR-0012, ADR-0017 and Spec 08 (AC-08.14) give the error codes of `POST`, `PATCH` and `DELETE /api/v1/categories`, but no success status or body. ADR-0012 defines `IMPORT_SOURCE_NOT_FOUND` for a malformed, unknown or another user's source id "in path or body", while the `sourceId` query filter of `GET /api/v1/imports` (ADR-0013) has no rule; the `categoryId` filter of `GET /api/v1/transactions` already returns 404 `CATEGORY_NOT_FOUND` (AC-08.4, AC-08.15).

The cto also listed choices derived from the ADRs, for the owners to check: system categories have no `name` field (clients translate them by key, ADR-0002, ADR-0010 §Consequences); `color` cannot be cleared with `null` (ADR-0017: "Any other value is invalid"); and `dateRange` is `null` for an import with no accepted rows (ADR-0012 §Contract format lets the contract choose between omitted and `null`).

The first contract draft turned the Redocly rule `operation-4xx-response` off for all operations, because `GET /api/v1/health` has no client error by design (ADR-0012 §Health check). That also stopped the rule from checking every other operation.

The owners answered on 2026-12-11 (verbatim quote in the Accepted-by line above).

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
- The only exception is `GET /api/v1/health`, recorded as a single entry in the Redocly ignore file `.redocly.lint-ignore.yaml` at the repository root, with the one-line reason in `redocly.yaml`. A new operation without a 4xx response is reported by the contract check (`npm run contract:lint`) with the rule's `recommended` severity (warning); its severity is not changed.

## Consequences
- S1-05 adds the three category write operations and the 404 of the `sourceId` filter to `api/openapi.yaml`, and moves the lint exception from `redocly.yaml` to the ignore file.
- S1-09 (categories, server) returns 201 / 200 / 204 as above and tests each; the categories Android cards read the created or updated category from the response instead of reloading the list.
- The imports-history server card checks the `sourceId` filter like a path id and tests the 404 for a malformed, an unknown and another user's source.
- One-line amendment notes are added to ADR-0010 (§API, §Data model), ADR-0012 (`IMPORT_SOURCE_NOT_FOUND` row), ADR-0013 (list item `dateRange`) and ADR-0015 (§Contract: Redocly CLI).

## Alternatives Considered
- Category POST/PATCH returning 204 and letting the client reload the list — an extra request on every change; the other create and update operations (register, `POST /import-sources`, `PATCH /auth/me`, `PATCH /transactions/{id}`) return the resource.
- DELETE returning 200 with the deleted category — the category no longer exists; logout already uses 204.
- `sourceId` filter: 200 with an empty list (option b) — hides a wrong id and differs from the `categoryId` filter; 400 for malformed and 404 otherwise (option c) — reveals more than ADR-0012 §IDs allows and needs two client paths. The owners chose option a.
- A translated `name` for system categories in the API — the server would need the client's language, and ADR-0002 keeps translations in the clients.
- `color: null` to reset to grey — ADR-0017 accepts only the ten names; grey can be chosen explicitly.
- Omitting `dateRange` when there are no accepted rows — a required nullable field is simpler for generated Kotlin models.
- Keeping `operation-4xx-response` off globally — rejected by the owners; it would stop checking every other operation.
