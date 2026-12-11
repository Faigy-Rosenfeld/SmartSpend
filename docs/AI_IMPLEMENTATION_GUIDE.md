# Instructions for an AI Coding Assistant

Use this document whenever an AI coding assistant is asked to implement or modify SmartSpend.

## 1. Read Before Coding

1. Read `PROJECT_BOOK.md` completely.
2. Read `README.md` to understand the documentation structure.
3. Read `specs/10-client-platforms-and-shared-api.md` to understand the two clients and the shared backend.
4. Read `decisions/README.md` and every ADR relevant to the feature. An `Accepted` ADR is binding and overrides the "Open Decisions" section of a mini-spec. Do not implement against a `Proposed` ADR without confirming it with the team.
5. Read the mini-spec for the requested feature.
6. Read any mini-specs on which the feature depends.
7. Identify which part(s) are affected: `server`, `android`, `web`, and/or the API contract.
8. Inspect the existing repository and follow its conventions.
9. Identify missing requirements and ask focused questions when necessary. If a needed decision is not covered by a spec or an ADR, stop and propose a new ADR instead of choosing silently, unless the cto or pm gives a recommendation, which is followed and recorded per CLAUDE.md Ground Rule 10.

Do not silently invent product behavior or change documented requirements.

## 2. Work Incrementally

- Implement only the requested feature and its direct dependencies.
- Begin by summarizing the requirement and implementation plan.
- Prefer small, testable changes over large rewrites.
- Add input validation, error handling, and automated tests.
- Report which files were changed.
- Report the tests performed and their actual results.
- Clearly identify unfinished work and remaining limitations.

## 3. Architecture Rules

- Use **Kotlin** for the Android client. Android is the only supported mobile platform; do not add iOS or cross-platform (React Native, Flutter, KMP-iOS) code.
- Use **React with TypeScript** for the web client.
- Use **Node.js** for the single backend shared by both clients.
- Keep all business logic and financial calculations in the backend. Clients only display data and collect input.
- Define every endpoint once, in the shared API contract (for example, `api/openapi.yaml`). Do not create client-specific duplicates of an endpoint.
- When changing the API, update the contract first, then the server, then each affected client.
- Keep API changes backward compatible for existing Android app versions.
- Implement web-only features (Mini-Spec 11) only in the web client; do not add their screens to Android.
- Use MongoDB for persistent application data.
- Keep database access in a consistent data-access or service layer.
- Verify authentication tokens on the backend.
- Never trust a user ID supplied by the client as proof of identity.
- Enforce ownership checks for every user-specific resource.
- Keep financial calculations deterministic.
- Keep AI provider secrets on the backend.
- Never place database credentials, AI API keys, or other secrets in the Android application or the web bundle.
- Android: store session material in Android Keystore-backed storage.
- Web: use `HttpOnly` secure cookies with CSRF protection, a Content Security Policy, and never render user data as raw HTML.

## 4. AI Rules

- Use AI to suggest categories and explain spending patterns where appropriate.
- Validate every AI response against an explicit schema and allowed category list.
- Use a safe fallback when an AI response is invalid or confidence is low.
- Never allow AI to invent transaction amounts, dates, or merchant facts.
- Never rely exclusively on AI for financial arithmetic or duplicate detection.
- Do not send sensitive transaction data to an external AI provider until the provider and data-processing policy have been approved.
- Never send passwords, authentication tokens, or unnecessary personal identifiers to an AI model.
- Make uncertainty clear to users.

## 5. Expected Response for Each Implementation Task

For every requested feature, provide:

1. Requirement summary.
2. Assumptions and unresolved questions.
3. Implementation plan.
4. Code changes.
5. Tests added and test results.
6. Security and privacy considerations.
7. Documentation updates (including the API contract when endpoints change).
8. Impact on the other client (does the change need Android and web updates?).
9. Remaining limitations.

## 6. Definition of Done

A feature is complete only when:

- Its acceptance criteria are met.
- Inputs are validated.
- Authorization is enforced.
- Errors are handled appropriately.
- Relevant automated tests are added for each affected part (server, Android, web).
- Client and server conform to the shared API contract.
- The tests have been run, or untested areas are explicitly identified.
- Relevant documentation is updated.

Never claim that a feature is complete when important requirements remain unimplemented.