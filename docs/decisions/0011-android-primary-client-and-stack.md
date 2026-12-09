# ADR-0011 — Android Is the Primary Client; Android Technical Stack

- **Status:** Accepted
- **Date:** 2026-12-10
- **Resolves:** Mini-Spec 10 §8 (minimum Android SDK, Android libraries, Kotlin model generation); Mini-Spec 04 §6 (Android charting library); changes the client order of ADR-0001

## Context
The team decided that the **Android app is the main product** and the web client is secondary. Slice 1 must therefore prove the Android app end to end, and the web client follows in a later slice on the same API.

## Decision

### Priority
- **Android (Kotlin) is the primary client.** New features are designed for Android first.
- The **web client (React + TypeScript) is secondary**: built in a later slice, on the same API, with no backend changes needed. The web-only Transaction Workbench (Mini-Spec 11) stays web-only and low priority.

### Platform
- **Minimum SDK: 26 (Android 8.0).** Target and compile SDK: the latest stable version at the time of S1-16.
- Phones only, portrait-first; tablets must not break but are not optimized.

### Stack
| Area | Choice |
|---|---|
| Language | Kotlin |
| UI | **Jetpack Compose** + Material 3, Navigation Compose |
| Architecture | MVVM: Compose screens → ViewModels (StateFlow) → repositories → API |
| Async | Kotlin Coroutines + Flow |
| Network | **Retrofit + OkHttp + kotlinx.serialization** |
| Dependency injection | **Hilt** |
| Charts | **Vico** (Compose) |
| Session storage | Bearer token in **Android Keystore**-backed encrypted storage (ADR-0004) |
| File picking | Storage Access Framework (`ACTION_OPEN_DOCUMENT`) for the Isracard file (ADR-0007) |
| i18n | `strings.xml` in Hebrew and English, RTL via `android:supportsRtl="true"` (ADR-0002) |
| Build | Gradle Kotlin DSL with a version catalog (`gradle/libs.versions.toml`) |

### API models from the contract
- Kotlin request/response models are **generated from `api/openapi.yaml`** with OpenAPI Generator (`kotlin` generator, Retrofit 2 + kotlinx.serialization). Generated code is not edited by hand.
- CI fails if the generated models are out of date with the contract.

### Networking rules
- HTTPS only in release builds (`usesCleartextTraffic=false`); cleartext is allowed only for the local development backend in debug builds (network security config).
- The API base URL comes from the build variant (debug → local server / emulator `10.0.2.2`, release → production URL later). No secrets in the APK.
- Every request sends the app version, so the backend can answer "update required" later (Mini-Spec 10 §3.1).

### Testing
- JUnit + kotlinx-coroutines-test for ViewModels and repositories.
- **MockWebServer** for API-layer tests against contract-shaped responses.
- Compose UI tests for key screens (login, import preview, correction, dashboard), run in both Hebrew (RTL) and English.
- CI builds the debug APK and runs unit tests on every PR.

### Release hardening (before production, not slice 1)
- R8 shrinking and obfuscation for release builds (not treated as protection for secrets).

## Consequences
- Slice 1 needs Android Studio and an emulator on both computers.
- The web-specific parts of ADR-0004 (cookie, CSRF) and ADR-0005 (Vite, React, Recharts, same-origin hosting) remain valid but apply only when the web client is built.

## Alternatives considered
- Web first (previous plan) — rejected: the app is the main product.
- Ktor + Koin — lighter, but less documentation than Retrofit + Hilt.
- MPAndroidChart — mature but built for Android Views, not Compose.
