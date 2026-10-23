# Instructions for an AI Coding Assistant

Use this document whenever an AI coding assistant is asked to implement or modify SmartSpend.

## 1. Read Before Coding

1. Read `PROJECT_BOOK.md` completely.
2. Read `README.md` to understand the documentation structure.
3. Read the mini-spec for the requested feature.
4. Read any mini-specs on which the feature depends.
5. Inspect the existing repository and follow its conventions.
6. Identify missing requirements and ask focused questions when necessary.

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

- Use React Native for the mobile client.
- Use Node.js for backend logic and API endpoints.
- Use MongoDB for persistent application data.
- Keep database access in a consistent data-access or service layer.
- Verify authentication tokens on the backend.
- Never trust a user ID supplied by the client as proof of identity.
- Enforce ownership checks for every user-specific resource.
- Keep financial calculations deterministic.
- Keep AI provider secrets on the backend.
- Never place database credentials or AI API keys in the mobile application.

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
7. Documentation updates.
8. Remaining limitations.

## 6. Definition of Done

A feature is complete only when:

- Its acceptance criteria are met.
- Inputs are validated.
- Authorization is enforced.
- Errors are handled appropriately.
- Relevant automated tests are added.
- The tests have been run, or untested areas are explicitly identified.
- Relevant documentation is updated.

Never claim that a feature is complete when important requirements remain unimplemented.