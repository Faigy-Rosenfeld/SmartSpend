# Mini-Spec 10 — Client Platforms and Shared Backend API

## 1. Purpose

Define how SmartSpend's two independent clients — a native Android application and a web application — share a single backend, and which rules keep them consistent, secure, and maintainable.

## 2. System Overview

| Component | Technology | Responsibility |
|---|---|---|
| Android client | Kotlin (native Android) | Mobile user interface for Android devices |
| Web client | React (TypeScript) | Browser user interface, including web-only features |
| Backend API | Node.js | Single shared server for both clients: authentication, authorization, business logic, file processing, AI integration, reports |
| Database | MongoDB | Single shared data store |

```
 ┌──────────────────────┐        ┌──────────────────────┐
 │  Android client      │        │  Web client          │
 │  Kotlin              │        │  React + TypeScript  │
 └──────────┬───────────┘        └──────────┬───────────┘
            │  HTTPS / JSON (REST)          │
            └───────────────┬───────────────┘
                   ┌────────┴────────┐
                   │ Node.js backend │──── AI service / PDF generation
                   └────────┬────────┘
                   ┌────────┴────────┐
                   │     MongoDB     │
                   └─────────────────┘
```

- **iOS is not supported.** No iOS application will be built in the initial release.
- Both clients are thin presentation layers. All business rules, financial calculations, AI processing, and authorization live in the backend.
- A user has **one account** and sees the **same data** on both clients. A transaction imported on Android appears on the web, and vice versa.

## 3. Shared API Contract

- The backend exposes one REST/JSON API consumed by both clients.
- The API contract shall be documented in a single machine-readable specification (for example, OpenAPI) stored in the repository.
- The contract is the source of truth for request and response shapes. Because the clients are written in different languages (Kotlin and TypeScript) and cannot share code, client models should be generated from, or verified against, the contract.
- Endpoints shall not be duplicated per client (no `/android/...` and `/web/...` variants of the same operation). Client-specific behavior is limited to authentication transport (see Section 5).
- Web-only features (see Mini-Spec 11) use ordinary endpoints of the shared API. They are "web-only" because only the web client exposes a user interface for them, not because the backend restricts them by client.

### 3.1 Versioning and Backward Compatibility

- API routes shall be versioned (for example, `/api/v1/...`).
- Android users may run older application versions for a long time, so backend changes shall be backward compatible within a major API version: add fields and endpoints rather than removing or renaming them.
- Breaking changes require a new API version or a documented deprecation period.
- The backend should support a minimum supported Android app version and return a clear "update required" response to older clients when necessary.
- The web client is always deployed at its latest version, but shall still tolerate unknown response fields.

### 3.2 Common API Conventions

- Monetary amounts are transmitted in a precision-safe representation (for example, integer minor units or decimal strings) together with a currency code. Clients must not perform authoritative financial calculations.
- Dates and times use ISO 8601. The reporting time zone rules are defined by the backend.
- Errors use a consistent structure (machine-readable code, user-safe message, optional field-level details) so both clients can display equivalent messages.
- List endpoints support pagination, sorting, and filtering consistently.

## 4. Feature Availability by Client

| Feature | Mini-Spec | Android | Web |
|---|---|---|---|
| Authentication (email/password, Google) | 01 | ✔ | ✔ |
| Bank file import | 02 | ✔ | ✔ |
| AI categorization and manual correction of a single transaction | 03 | ✔ | ✔ |
| Dashboard and analytics | 04 | ✔ | ✔ |
| Budget and monthly planning | 05 | ✔ | ✔ |
| Anomaly alerts | 06 | ✔ | ✔ |
| Monthly PDF reports | 07 | ✔ | ✔ |
| Profile, preferences, and corrections | 08 | ✔ | ✔ |
| Data management and deletion | 09 | ✔ | ✔ |
| **Transaction Workbench: bulk editing and categorization rules** | 11 | ✘ | ✔ |

- Results produced by a web-only feature (for example, categories changed in bulk, or rules applied to future imports) are visible on Android through the ordinary shared screens.
- The Android client may display a short note directing users to the web client for web-only features.

## 5. Client-Specific Requirements

### 5.1 Android Client (Kotlin)

- Native Android application written in Kotlin. Jetpack Compose is recommended for the user interface.
- Minimum and target Android SDK versions are an open decision.
- Google Sign-In uses an Android-supported Google identity SDK (for example, Credential Manager with Sign in with Google).
- Session material is stored only in Android-appropriate secure storage (Android Keystore–backed encryption). Tokens must not be stored in plain `SharedPreferences`, logs, or external storage.
- Files are selected through the Android Storage Access Framework (system file picker).
- PDF reports can be opened and shared through the Android share sheet.
- Network communication uses HTTPS only; cleartext traffic is disabled for production builds.
- No secrets (AI keys, database credentials, Google client secrets) are included in the APK/AAB.

### 5.2 Web Client (React)

- Single-page application written in React with TypeScript.
- Supports current versions of major desktop browsers (Chrome, Edge, Firefox, Safari). A responsive layout is recommended, but the web client is designed primarily for desktop and laptop screens.
- Google Sign-In uses Google Identity Services for the web with a dedicated web OAuth client ID.
- Session material should be held in `HttpOnly`, `Secure`, `SameSite` cookies rather than in `localStorage` or `sessionStorage`. If cookie-based sessions are used, the backend shall apply CSRF protection.
- Files are selected through a standard file input and may also support drag-and-drop.
- PDF reports are downloaded through a short-lived authorized download.
- The web client shall use a Content Security Policy and shall never render transaction text as raw HTML.
- No secrets are included in the JavaScript bundle. Any value shipped to the browser is considered public.

### 5.3 Backend Requirements Arising from Two Clients

- The backend accepts Google ID tokens issued for both the Android OAuth client and the web OAuth client and verifies the audience against an explicit allow-list.
- CORS is restricted to the approved web client origins. Android requests are not browser requests and do not rely on CORS.
- The backend supports the authentication transport of each client (for example, bearer tokens for Android and cookies for the web) while applying identical authorization rules.
- Authorization and validation never depend on which client sent the request.
- Rate limits apply equally to both clients.

## 6. Recommended Repository Structure

```
/server     Node.js backend
/android    Kotlin Android application
/web        React web application
/api        Shared API contract (e.g., openapi.yaml)
/docs       Project documentation and mini-specs
```

Each client and the server have separate build, test, and deployment pipelines.

## 7. Acceptance Criteria

- The same account can sign in on Android and on the web and sees identical data.
- Data created on one client (imports, corrections, budgets, alert statuses) is visible on the other.
- Dashboard and report figures are identical on both clients for the same period.
- The API contract exists in the repository and both clients conform to it.
- Google tokens issued for an unlisted OAuth client are rejected.
- Requests from unapproved web origins are blocked by CORS.
- No secrets are present in the Android package or the web bundle.
- A backend release does not break the currently supported Android app version.

## 8. Open Decisions

- Minimum Android SDK version.
- Android libraries (HTTP client, dependency injection, charting).
- Web libraries (routing, data fetching, charting, UI components).
- Final session strategy per client (token lifetimes, refresh, revocation).
- Web hosting and domain; whether the web client and API share a domain.
- Whether the web client must support mobile browsers, or only desktop browsers.
- How the API contract is used to generate Kotlin and TypeScript models.
