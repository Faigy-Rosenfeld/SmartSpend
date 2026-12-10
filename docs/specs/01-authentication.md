Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)

# Mini-Spec 01 — Authentication: Email and Password + Google Sign-In

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0001 (scope), ADR-0004 (sessions, passwords, rate limits), ADR-0002 (language), ADR-0011 (Android primary client), ADR-0012 (API conventions, error codes, auth endpoints), owner decisions of 2026-12-10 (Q5, Q6; ADR-0012 accepted with its 41 values). Where this section and the long-term text below differ, **this section wins for slice 1**. The long-term text is kept unchanged as the product vision.

### In slice 1

- Email and password **registration, sign-in, sign-out**, **`GET /api/v1/auth/me`**, and **`PATCH /api/v1/auth/me`** (display name and language only) (§3.2, §3.3, §3.6, §3.8 below; ADR-0001 item 2; ADR-0012).
- **Registration signs the user in:** `POST /api/v1/auth/register` returns `201` with `{ token, user }` (ADR-0012).
- `user` is exactly `{ id, email, displayName, language }`; `displayName` is a string or `null`.
- Opaque server-side sessions with a bearer token on Android; Argon2id password hashing; rate limits (ADR-0004).
- Authorization: every protected route requires a valid session; a client-supplied user ID is never trusted (§3.8).
- The user's **language preference** (`he` | `en`, default `he`) is stored on the server and follows the user across devices (owner decision Q6; ADR-0002). Endpoint shape: ADR-0012.
- Android client: register, login and logout screens; token kept only in Android Keystore-backed encrypted storage; expired-session handling; loading, success and error states (§3.6, §3.9).

### Owner decisions applied (2026-12-10)

- **Duplicate email on register (Q5):** the API answers `409` with code `EMAIL_ALREADY_REGISTERED` (message "email already registered"). The rate limits of S1-08 apply (ADR-0004: register 5 per hour per IP; login 5 per minute per IP + email and 20 per minute per IP). This is an accepted exception to §3.3's "do not reveal whether an email is registered": registration reveals it, login does not.
- **`/auth/me` (Q6):** returns exactly `id`, `email`, display name, and language.
- **Language preference (Q6):** stored on the server, not only on the device.
- **Answers from accepting ADR-0012 with its 41 values (2026-12-10):** registration signs the user in (#8); display name is optional, 1 to 50 characters after trimming, and can be changed with `PATCH /auth/me` (#10); email rules (#9): trimmed and lowercased, at most 254 characters, exactly one `@`, a non-empty local part, a domain with at least one dot, no spaces, no verification email in slice 1; the language may be sent at registration (default `he` when not sent) and changed afterwards with `PATCH /auth/me` (#11); `client` (`android` | `web`) is a required body field on register and login (#7); `/health` is public (#17). Email and password changes are not in slice 1.

### Error codes used by this spec (ADR-0012)

`VALIDATION_FAILED` (400, with `details[]` codes `REQUIRED`, `INVALID_FORMAT`, `TOO_SHORT`, `TOO_LONG`, `OUT_OF_RANGE`, `INVALID_VALUE`, `UNKNOWN_FIELD`, `PASSWORD_TOO_COMMON`), `AUTH_UNAUTHENTICATED` (401), `AUTH_INVALID_CREDENTIALS` (401), `EMAIL_ALREADY_REGISTERED` (409), `RATE_LIMITED` (429, with a `Retry-After` header). Every error body is `{ code, message, details[] }`.

### Out of slice 1 (kept as long-term vision; ADR-0001)

Google Sign-In (§3.5) and account linking (§3.7); password reset and email delivery (§3.4); email verification; web client behaviour (cookies, CSRF, CORS, `SameSite`); Android App Links; "sign out of all devices" (ADR-0004: endpoint deferred); account deletion and Google unlinking; multi-factor authentication; authentication monitoring.

### Acceptance criteria (slice 1)

- **AC-01.1** Registering with a valid, unused email, a password of 10 to 128 characters, and `client: "android"` creates an account and returns HTTP 201 with `{ token, user }`: the new user is signed in, and the returned token is accepted by `GET /api/v1/auth/me`. The response contains no password and no password hash.
- **AC-01.2** The email is normalized (trim + lowercase) before storage and lookup: registering `  User@Example.com ` and then signing in with `user@example.com` succeeds.
- **AC-01.3** Registering an email that already exists (including a different letter case or surrounding spaces) returns HTTP 409 with code `EMAIL_ALREADY_REGISTERED` and the message "email already registered", and creates no second account.
- **AC-01.4** A password shorter than 10 characters, longer than 128 characters, or present on the common-passwords list is rejected with HTTP 400 `VALIDATION_FAILED` and a `details` entry for `password` with code `TOO_SHORT`, `TOO_LONG`, or `PASSWORD_TOO_COMMON` respectively (ADR-0004, ADR-0012). Passwords with no composition (upper/lower/digit/symbol) are accepted.
- **AC-01.5** The stored password is an Argon2id hash (memory at least 19 MiB, iterations at least 2, parallelism 1). No plain-text password is found in the database or in logs.
- **AC-01.6** Signing in with correct credentials and `client: "android"` returns HTTP 200 with `{ token, user }`. The database stores only the SHA-256 hash of the token, with `userId`, `createdAt`, `lastSeenAt`, `expiresAt`, and `client` (ADR-0004).
- **AC-01.7** Signing in with a wrong password and signing in with an unregistered email return the same error code (`AUTH_INVALID_CREDENTIALS`), the same HTTP status (401), and the same body.
- **AC-01.8** Rate limits: the 6th login attempt within one minute for the same IP + email, the 21st login attempt within one minute from one IP, and the 6th registration within one hour from one IP are each rejected with HTTP 429, code `RATE_LIMITED`, and a `Retry-After` header in seconds.
- **AC-01.9** `GET /api/v1/auth/me` with a valid token returns `id`, `email`, `displayName`, and `language`, and no other user fields (no hash, no session data).
- **AC-01.10** A user can set the language to `he` or `en` (at registration with the optional `language` field, or afterwards with `PATCH /api/v1/auth/me`); the value persists on the server and `/auth/me` returns it, also when read with a second session of the same user. A new account that does not send a language has language `he`. Any other value is rejected with HTTP 400 `VALIDATION_FAILED` (detail `INVALID_VALUE`).
- **AC-01.11** `POST /api/v1/auth/logout` deletes the session; the same token is rejected afterwards.
- **AC-01.12** A session idle for more than 7 days, or older than 30 days, is rejected (ADR-0004). On Android the user is returned to the sign-in screen.
- **AC-01.13** Every protected endpoint rejects a missing, malformed, unknown, or expired token with HTTP 401 and the single code `AUTH_UNAUTHENTICATED`. Public endpoints are limited to register, login, and `GET /api/v1/health`.
- **AC-01.14** A user ID sent by the client (body, query, or header) is ignored for authorization: user A cannot read or change user B's data by changing an identifier (cross-user suite: Mini-Spec 09).
- **AC-01.15** Passwords, tokens, and `Authorization` headers never appear in logs (pino redaction, ADR-0005).
- **AC-01.16** On Android the token is stored only in Keystore-backed encrypted storage: not in plain `SharedPreferences`, logs, or external storage.
- **AC-01.17** On Android, register, login, and logout show loading, success, and error states; a network failure and an invalid-credentials error each show an understandable message in Hebrew and in English, translated from the error `code` (ADR-0002): at least `VALIDATION_FAILED`, `AUTH_UNAUTHENTICATED`, `AUTH_INVALID_CREDENTIALS`, `EMAIL_ALREADY_REGISTERED`, `RATE_LIMITED`, and `INTERNAL_ERROR`; an unknown code shows a generic message.
- **AC-01.18** Automated tests cover credential validation, email normalization and validation, duplicate registration, registration sign-in, rate limits, session expiry and logout, `/auth/me`, the display name, the language preference, the `client` field, and authorization.
- **AC-01.19** Display name: it is optional at registration (absent means `null`) and, when sent, is 1 to 50 characters after trimming (stored trimmed). `PATCH /api/v1/auth/me` with `displayName` changes it, and `displayName: null` clears it; an empty or whitespace-only string, or a string over 50 characters, is rejected with HTTP 400 `VALIDATION_FAILED` and the value is unchanged.
- **AC-01.20** Email validation: after trimming and lowercasing, an email over 254 characters, with no `@` or more than one `@`, with an empty local part, with a domain that has no dot, or containing a space is rejected with HTTP 400 `VALIDATION_FAILED` (`details` entry for `email`, code `INVALID_FORMAT` or `TOO_LONG`) and no account is created. No verification email is sent.
- **AC-01.21** `client` is a required body field (`"android"` or `"web"`) on register and login; a missing or other value is rejected with HTTP 400 `VALIDATION_FAILED`. The value is stored on the session and authorization never depends on it (Mini-Spec 10).
- **AC-01.22** `PATCH /api/v1/auth/me` accepts only `displayName` and `language`; any other field (for example `email`, `password`, `id`) is rejected with HTTP 400 `VALIDATION_FAILED` (detail `UNKNOWN_FIELD`) and nothing changes.

### Open questions for the owners (slice 1)

None. The four earlier questions are answered by the owner decision of 2026-12-10 (ADR-0012 accepted with its 41 values):

1. ~~Does registration also sign the user in?~~ **Yes** (#8): `201 { token, user }` (AC-01.1).
2. ~~Display name: entered at registration, editable?~~ **Optional, 1 to 50 characters after trimming, editable through `PATCH /auth/me`** (#10; AC-01.19).
3. ~~Email validation rules?~~ **Trim, lowercase, at most 254 characters, one `@`, non-empty local part, domain with a dot, no spaces** (#9; AC-01.20).
4. ~~May the language be chosen at registration?~~ **Yes**, optional `language` at registration; default `he` (#11; AC-01.10).

### Open decisions of §6 resolved or deferred

See the marked list in §6 below.

---

## Long-term vision (text before the slice-1 decisions)

## 1. Purpose

Allow users to create and access their SmartSpend accounts on both SmartSpend clients — the Android application (Kotlin) and the web application (React) — using either:

1. Email and password.
2. Google Sign-In.

The authentication system must protect users' personal and financial information and ensure that each user can access only their own data.

Both clients use the same shared backend and the same user accounts. A user who registers on one client can sign in on the other with the same method. iOS is not supported.

## 2. User Stories

- As a user, I want to create a SmartSpend account using my email address and a password.
- As a user, I want to sign in using my email address and password.
- As a user, I want to sign in with Google without creating a separate SmartSpend password.
- As a user, I want to reset my password if I forget it.
- As a user, I want my financial information to be accessible only after authentication.
- As a user, I want to sign out securely.
- As a user, I want clear feedback when authentication fails or is canceled.
- As a user, I want to use the same account on my Android phone and in a web browser.

## 3. Functional Requirements

### 3.1 Authentication Options

- The application shall provide both email/password authentication and Google Sign-In in the initial release.
- The authentication interface shall clearly distinguish registration from sign-in.
- Users shall be able to select their preferred authentication method.
- Both authentication methods shall be available on both the Android and web clients.

### 3.2 Email and Password Registration

- Users shall be able to register using an email address and password.
- The application shall validate required fields and password requirements.
- The backend shall normalize email addresses consistently and prevent unintended duplicate accounts.
- The system may require email verification as part of registration or account recovery.

### 3.3 Email and Password Sign-In

- Users shall be able to sign in using their registered email address and password.
- The backend shall validate the credentials securely.
- Invalid credentials shall be rejected.
- Error messages shall not unnecessarily reveal whether a particular email address is registered.

### 3.4 Password Reset

- Users shall be able to request a password-reset link or equivalent verification mechanism.
- Reset tokens shall be unpredictable, time-limited, and invalidated after use.
- Password-reset responses shall avoid revealing whether an email address exists.
- The reset link shall open a password-reset page served by the web client, so the flow works for users of either client. The Android application may optionally handle the link through verified Android App Links.
- The backend shall securely validate the reset request before changing the password.

### 3.5 Google Sign-In

- The Android application shall provide a Google Sign-In flow using an Android-supported Google identity SDK (for example, Credential Manager with Sign in with Google).
- The web application shall provide a Google Sign-In flow using Google Identity Services for the web.
- Each client uses its own Google OAuth client ID (an Android client and a web client).
- Each client shall obtain a Google ID token through its supported SDK and send it to the backend.
- The backend shall verify the token using a trusted verification method.
- Verification shall include relevant checks such as signature, issuer, audience, and expiration.
- The audience check shall accept only the explicitly configured Android and web OAuth client IDs.
- The backend shall associate the verified Google identity with the appropriate SmartSpend user.
- The backend shall establish the application's own session mechanism after successful authentication.

### 3.6 Session Management

- The backend shall establish and validate authenticated sessions using the selected session or token strategy.
- Protected API routes shall reject missing, invalid, or expired credentials.
- The application shall handle sign-out and session invalidation according to the selected strategy.
- Authentication material shall be stored securely on each client:
  - **Android:** Android Keystore–backed encrypted storage; never plain `SharedPreferences`, logs, or external storage.
  - **Web:** `HttpOnly`, `Secure`, `SameSite` cookies are recommended; tokens shall not be stored in `localStorage`. Cookie-based sessions require CSRF protection.
- The backend may use a different transport per client (for example, bearer tokens for Android and cookies for the web), but session validation and authorization rules shall be identical.
- Signing out on one client does not need to sign the user out of the other client, unless the user selects "sign out of all devices" (open decision).
- The application shall handle expired sessions and guide users back to authentication when necessary.

### 3.7 Account Linking

- The system shall handle cases where the same email address is used with both authentication methods.
- The system shall not automatically grant access to an existing account based only on an unverified email address or client-supplied information.
- Account linking shall require appropriate verification of identity and account ownership.
- If secure linking cannot be completed automatically, the application shall provide a safe recovery or linking flow.

### 3.8 Authorization

- Protected API routes shall require valid authentication.
- The backend shall enforce authorization on every protected operation.
- A client-supplied user ID shall not be treated as proof of identity or permission.
- Users shall not be able to access another user's transactions, budgets, preferences, or reports by changing a request identifier.

### 3.9 Authentication States and Errors

- The application shall provide loading, success, and error states.
- Google Sign-In cancellation shall be handled without treating it as a successful login.
- Network failures shall produce understandable error messages.
- Invalid credentials, expired sessions, and invalid Google tokens shall be handled securely.

## 4. Security Requirements

- Never store passwords in plain text.
- Use a suitable password-hashing algorithm, such as Argon2id or bcrypt with an appropriate work factor.
- Never log passwords, password-reset tokens, Google identity tokens, or access tokens.
- Never trust a client-supplied user ID as proof of identity.
- Never store Google client secrets in the Android application or the web bundle.
- Use HTTPS in production.
- Request only the minimum Google authentication scopes required.
- Do not request access to Gmail, Google Drive, or unrelated Google services for basic sign-in.
- Verify Google authentication tokens on the backend.
- Validate credentials and inputs on the backend.
- Apply appropriate rate limits to authentication endpoints.
- Protect password-reset flows against token guessing and replay.
- Use platform-appropriate secure storage for client-side session material (Android Keystore on Android; `HttpOnly` cookies on the web).
- Restrict CORS to the approved web client origins.
- Ensure that account linking cannot grant unauthorized access to an existing account.
- Ensure that each user's financial data remains isolated from other users.

## 5. Suggested API Endpoints

The following endpoints are examples and may be adjusted during implementation.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/v1/auth/register` | Register with email and password |
| POST | `/api/v1/auth/login` | Sign in with email and password |
| POST | `/api/v1/auth/google` | Authenticate through Google |
| POST | `/api/v1/auth/forgot-password` | Request a password-reset message |
| POST | `/api/v1/auth/reset-password` | Reset a password |
| POST | `/api/v1/auth/logout` | Sign out |
| GET | `/api/v1/auth/me` | Retrieve the authenticated user's profile |

The same endpoints serve both clients. The final endpoint design shall reflect the selected authentication library and session strategy (see Mini-Spec 10).

## 6. Dependencies and Open Decisions

- Select the Android Google Sign-In SDK. *(Deferred: Google Sign-In is out of slice 1, ADR-0001.)*
- Configure the Android package name and signing certificate fingerprints (debug and release). *(Deferred with Google Sign-In.)*
- Configure the web OAuth client and its authorized JavaScript origins. *(Deferred: web client and Google Sign-In, ADR-0001, ADR-0011.)*
- Decide whether the Android app handles password-reset links through Android App Links. *(Deferred: password reset, ADR-0001.)*
- ~~Decide whether "sign out of all devices" is supported.~~ **Deferred by ADR-0004:** the endpoint is not in slice 1 (deleting all of a user's sessions is trivial to add later).
- ~~Select the password-hashing algorithm and appropriate configuration.~~ **Resolved: Argon2id, ADR-0004.**
- ~~Select the application's session or token strategy.~~ **Resolved: opaque server-side sessions, bearer token on Android, ADR-0004.**
- ~~Define session expiration, refresh, and revocation behavior.~~ **Resolved: 7-day sliding idle timeout, 30-day absolute maximum, no refresh token, revocation by deleting the session, ADR-0004.**
- Select an email delivery service if email verification and password-reset messages are required. *(Deferred: ADR-0001.)*
- Define email verification requirements. *(Deferred: ADR-0001.)*
- Define secure account linking and recovery behavior. *(Deferred with Google Sign-In, ADR-0001.)*
- Define account deletion and Google provider-account unlinking behavior. *(Deferred: ADR-0001.)*
- ~~Define appropriate rate limits~~ **Resolved for slice 1: ADR-0004 (login, register) and owner decision Q5.** Authentication monitoring remains open.

## 7. Acceptance Criteria

- Users can register using email and password.
- Users can sign in using valid email/password credentials.
- Invalid credentials are rejected.
- Users can request and complete a password reset.
- Users can register or sign in through Google Sign-In on Android and on the web.
- An account created on one client can be used on the other client.
- Invalid, expired, or incorrectly targeted Google tokens (including tokens for an unlisted OAuth client) are rejected by the backend.
- Web session cookies are `HttpOnly` and `Secure`, and state-changing requests are protected against CSRF.
- Users can sign out securely.
- Protected endpoints reject missing or invalid credentials.
- One user cannot access another user's resources by changing an identifier in a request.
- Passwords are never stored in plain text.
- Authentication tokens and secrets are not written to logs.
- Google Sign-In cancellation and network errors produce understandable messages.
- Both authentication methods are available in the initial release.
- Account linking requires adequate identity verification.
- Automated tests cover credential validation, Google token-verification failures, password-reset behavior, session handling, and authorization checks.

## 8. Out of Scope

- Authentication providers other than Google and email/password.
- Enterprise single sign-on.
- Mandatory multi-factor authentication, unless added as a separate requirement.
- Direct bank authentication or bank account linking.
- iOS clients and Sign in with Apple.

Bank transaction data shall continue to be provided exclusively through user-uploaded files in the initial release.