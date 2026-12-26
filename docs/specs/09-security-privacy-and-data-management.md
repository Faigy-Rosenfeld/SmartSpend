Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)
Approved-by: owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09." (scope: ADR-0030 and ADR-0031 changes, PR #104; odelianakache)
Approved-by: owner, 2026-12-26, relayed by ceo: "I accept ADR-0030 and ADR-0031, and I approve the marked changes to Specs 02, 08 and 09" (scope: ADR-0030 and ADR-0031 changes, PR #104; faigyrosenfeld)

# Mini-Spec 09 — Security, Privacy, and Data Management

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0003 (synthetic data only), ADR-0004 (sessions, rate limits), ADR-0005 (userId on every query, log redaction), ADR-0007 (upload limits), ADR-0008 (no AI in slice 1), ADR-0011 (Android security), ADR-0012 (error codes), ADR-0013 (pending-import storage), ADR-0015 (tooling, secret scanning), ADR-0001, owner decisions of 2026-12-10 (B12, B13). Where this section and the long-term text below differ, **this section wins for slice 1**. The long-term text is kept unchanged as the product vision.

### In slice 1

- The security rules of §2 apply **from day one** to everything that exists in slice 1, even though only synthetic data is used (ADR-0003): authentication and per-resource authorization, `userId` on every query of user-owned data, input and upload validation, rate limits, log redaction, no secrets in the repository or the APK.
- **Data isolation (§4)** for the slice-1 resources: sessions, categories, user rules, import sources, imports, transactions, dashboard figures, the language preference. The cross-user authorization suite (card S1-15) covers **the slice-1 endpoints only** (B13); the authorization tests for budgets, alerts, reports, Workbench rules, and bulk operations come with those features.
- **Secret scanning (B12):** gitleaks runs in CI (added to ADR-0015).
- Android client security (§2.1): Keystore-backed session storage, no cleartext traffic in release builds (cleartext only for the local backend in debug builds), no tokens or financial data in logs or external storage, no secrets in the app (ADR-0011).
- **Synthetic data only** (ADR-0003): no real bank or card export in the repository, in AI tools, or in any shared environment.
- No data is sent to an external AI provider in slice 1 (ADR-0008).

> **ADR-0030.** After a user deletes a transaction, only its `userId`, fingerprint (a hash, ADR-0018) and `importId` stay stored; the description, amount, date and every other field of the transaction are removed. The import record, merchant rules (which hold the normalized merchant name) and the pending rows of an open preview are not touched by a delete. Why: so that importing the same file again into the same source does not bring the transaction back (Mini-Spec 02, AC-02.29). The fingerprint is pseudonymous, not anonymous: someone with access to the database can guess the details of a transaction and confirm the guess. When removed: no time limit for now; account deletion, when it is built, must remove these records. They are user-owned data: every query of them is limited by `userId`, and they are never logged or returned by the API. This does not decide the retention or deletion policy of §6, which stays a release gate.
>
> **ADR-0031.** The personal note on a transaction is user data: it is scoped to its owner and never written to logs or error responses.

### Out of slice 1 (kept as long-term vision)

Web client security (CSP, CSRF, CORS, XSS review, cookie flags); AI data processing (§3); the retention, backup, deletion, encryption-at-rest, and incident-response policies and the regulatory review (**release gate: production is blocked until they are decided**, ADR-0003); account and data deletion (ADR-0001); production secret management and HTTPS deployment; R8 shrinking and obfuscation (before production, ADR-0011); authorization tests for budgets, alerts, reports, Workbench rules, and bulk operations (those features do not exist in slice 1).

> **Amended by ADR-0030:** deleting one transaction is in slice 1. Account and data deletion and the retention, backup and deletion policies stay out of slice 1, as written above.

### Acceptance criteria (slice 1)

- **AC-09.1** For each slice-1 endpoint that takes a resource identifier (import, source, category, transaction), user B using user A's identifier receives HTTP 404 with that resource's code (`IMPORT_NOT_FOUND`, `IMPORT_SOURCE_NOT_FOUND`, `CATEGORY_NOT_FOUND`, `TRANSACTION_NOT_FOUND`) and no data of A; the response is identical to that of an unknown id, so existence is not revealed; list endpoints return only the caller's data. The cross-user suite (S1-15) covers every slice-1 endpoint of the contract and fails when an endpoint of the contract is not covered.
- **AC-09.2** Every endpoint except register, login, and `GET /api/v1/health` rejects a missing, malformed, unknown, or expired token with HTTP 401 `AUTH_UNAUTHENTICATED`. `GET /api/v1/health` is public, is not rate-limited, and returns only `{ "status": "ok" }` (HTTP 200), or HTTP 503 `SERVICE_UNAVAILABLE` when the database is unreachable, with no version or environment information.
- **AC-09.3** Every query on a user-owned collection requires a `userId` parameter at the repository layer; a test or static check fails when a repository function for a user-owned collection can be called without it (ADR-0005).
- **AC-09.4** Log redaction: a test logs a request containing a password, an `Authorization` header, a transaction description, and raw file content, and the output contains none of them (ADR-0005).
- **AC-09.5** Error responses, including HTTP 500 (`INTERNAL_ERROR`), contain no stack trace, transaction description, or raw file content.
- **AC-09.6** Invalid and oversized uploads are rejected (`IMPORT_UNSUPPORTED_TEMPLATE`, `IMPORT_FILE_UNREADABLE`, `IMPORT_MACRO_ENABLED_FILE`, `IMPORT_FILE_TOO_LARGE`, `IMPORT_TOO_MANY_ROWS`), and rate limits on login, register, and upload are enforced with HTTP 429 `RATE_LIMITED` (Mini-Specs 01 and 02; ADR-0004, ADR-0007).
- **AC-09.7** No secrets are in the repository: `.env` is not tracked, and `.env.example` holds only placeholders. The Android debug and release builds contain no secret (none is needed in slice 1). Secret scanning (B12): CI runs gitleaks on every pull request, as defined in ADR-0015, and the job fails when a secret-like string is present. Check: once, when the job is added, a throwaway branch with a clearly fake, synthetic secret-like string makes the gitleaks job fail, and the same job passes on a clean branch.
- **AC-09.8** The Android release build disables cleartext traffic; cleartext is allowed only for the local development backend in debug builds. The token is kept only in Keystore-backed storage and does not appear in the device log.
- **AC-09.9** Every fixture is synthetic and no file under the repository is a real export; this is a checked item in every PR that adds fixtures (ADR-0003).
- **AC-09.10** The slice-1 server has no outbound call to an AI service and no AI client dependency.
- **AC-09.11** The raw uploaded file is never stored (ADR-0013): pending rows of an import are deleted after 24 hours (TTL) and, when an import is cancelled, immediately (AC-02.7, AC-02.8); the import record (counts, status, no cell content) stays for history.

### Acceptance criteria added by ADR-0030 and ADR-0031 (slice 1)

> The criteria above are unchanged, and AC-09.1, AC-09.3, AC-09.4 and AC-09.5 also cover the new operation and field.

- **AC-09.12** (ADR-0030) User B deleting user A's transaction receives HTTP 404 `TRANSACTION_NOT_FOUND`, identical to the response for an unknown id, and A's transaction still exists. After A deletes it, B importing the same file is not affected by A's kept fingerprint.
- **AC-09.13** (ADR-0030) After a delete, the stored data of that transaction holds only `userId`, fingerprint and `importId` (besides the database's own record id): no description, amount, date, category, voucher number or note. No expiry removes it (no time limit for now). The import record, merchant rules and the pending rows of an open preview are separate data not covered by this criterion (ADR-0030 §5).
- **AC-09.14** (ADR-0031) A test that sends a request containing a note, including a rejected one, finds the note text in no log line and in no error response.

### Open questions for the owners (slice 1)

None. The three earlier questions are answered by the owner decisions of 2026-12-10:

1. ~~S1-15 scope.~~ **Resolved (B13):** S1-15 covers the slice-1 endpoints only; the other items of §5 are deferred with their features (AC-09.1).
2. ~~Is `/health` public and in the contract?~~ **Resolved (#17):** yes, `GET /api/v1/health` is public and in the contract (AC-09.2).
3. ~~Automatic secret check?~~ **Resolved (B12, decision d):** gitleaks in CI, defined in ADR-0015 (AC-09.7).

### Open decisions of §6: status

See the marked list in §6 below.

---

## Long-term vision (text before the slice-1 decisions)

## 1. Purpose

Define baseline safeguards for sensitive financial information throughout the application.

## 2. Security Requirements

- All production network traffic must use HTTPS.
- Backend routes must authenticate users and authorize access to every requested resource.
- Database queries for user-owned records must include the authenticated user's ID.
- Validate and limit all inputs, file uploads, query parameters, and AI outputs.
- Keep secrets in environment-specific secret management.
- Never commit API keys, database credentials, or other secrets to source control.
- Do not store bank account passwords.
- The initial release imports user-provided exports and does not connect directly to bank accounts.
- Avoid logging raw files, full transaction descriptions, authentication tokens, or report contents.
- Apply rate limits to sensitive endpoints.
- Maintain supported dependencies and review security updates.
- Define retention, backup, account deletion, and incident-response policies before production release.

### 2.1 Client-Specific Security

**Android client (Kotlin)**

- Store session material using Android Keystore-backed encryption.
- Disable cleartext (HTTP) traffic in production builds.
- Do not write financial data or tokens to logs, external storage, or unencrypted caches.
- Enable code shrinking and obfuscation for release builds, but do not treat obfuscation as protection for secrets: no secrets may be shipped in the app.

**Web client (React)**

- Use `HttpOnly`, `Secure`, `SameSite` session cookies; do not store tokens in `localStorage` or `sessionStorage`.
- Apply CSRF protection to state-changing requests when cookie-based sessions are used.
- Restrict CORS on the backend to approved web origins.
- Apply a Content Security Policy and standard security headers.
- Never render transaction descriptions, merchant names, or rule text as raw HTML.
- Treat everything in the JavaScript bundle as public.

## 3. AI Data Processing

Before sending data to an external AI provider:

- Select and approve the provider and model.
- Determine which transaction fields are actually necessary.
- Minimize or redact unnecessary personal information.
- Review provider retention, processing, and model-training settings.
- Disclose relevant processing to users.
- Validate AI responses before storing or displaying them.

The application must clearly communicate that AI categorization and anomaly detection can be incorrect.

## 4. Data Isolation

Each user must be able to access only their own transactions, imports, budgets, reports, and alerts.

Authorization must be enforced on the backend rather than relying on the Android or web interface to hide other users' data. Authorization rules are identical for both clients and never depend on which client sent the request.

## 5. Acceptance Criteria

- Authorization tests cover cross-user access attempts for transactions, imports, budgets, alerts, reports, categorization rules, and bulk operations.
- Invalid and oversized uploads are rejected.
- Production secrets are not present in the repository, the Android package, or the web bundle.
- The web client passes a review for XSS, CSRF, and CORS misconfiguration.
- Logs and error messages do not expose sensitive financial content.
- A written data-retention and deletion policy exists before production release.
- AI-provider data processing follows the approved privacy policy.

## 6. Open Decisions

- How long will transaction data be retained? *(Deferred until before production, ADR-0003: release gate.)*
- What is the backup and recovery policy? *(Deferred, ADR-0003.)*
- How will account deletion affect backups? *(Deferred, ADR-0003 and ADR-0001.)*
- Which encryption-at-rest mechanisms will be used? *(Deferred, ADR-0003.)*
- Which AI provider will process transaction descriptions? *(Deferred to the slice-2 AI ADR, ADR-0008 and ADR-0003; no AI processing in slice 1.)*
- What privacy and regulatory obligations apply in the intended markets? *(Deferred, ADR-0003: release gate.)*

None of these is resolved. They are intentionally postponed and stay open.

## 7. Important Note

This specification provides an engineering baseline and does not replace legal or regulatory review. The team should assess applicable privacy, consumer-finance, and data-protection requirements before launching the application.