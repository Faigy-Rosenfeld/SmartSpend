# Mini-Spec 01 — Authentication: Email and Password + Google Sign-In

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

- Select the Android Google Sign-In SDK.
- Configure the Android package name and signing certificate fingerprints (debug and release).
- Configure the web OAuth client and its authorized JavaScript origins.
- Decide whether the Android app handles password-reset links through Android App Links.
- Decide whether "sign out of all devices" is supported.
- Select the password-hashing algorithm and appropriate configuration.
- Select the application's session or token strategy.
- Define session expiration, refresh, and revocation behavior.
- Select an email delivery service if email verification and password-reset messages are required.
- Define email verification requirements.
- Define secure account linking and recovery behavior.
- Define account deletion and Google provider-account unlinking behavior.
- Define appropriate rate limits and authentication monitoring.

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