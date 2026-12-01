# Mini-Spec 09 — Security, Privacy, and Data Management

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

- How long will transaction data be retained?
- What is the backup and recovery policy?
- How will account deletion affect backups?
- Which encryption-at-rest mechanisms will be used?
- Which AI provider will process transaction descriptions?
- What privacy and regulatory obligations apply in the intended markets?

## 7. Important Note

This specification provides an engineering baseline and does not replace legal or regulatory review. The team should assess applicable privacy, consumer-finance, and data-protection requirements before launching the application.