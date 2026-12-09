# ADR-0002 — UI Language: Hebrew and English

- **Status:** Accepted
- **Date:** 2026-12-01
- **Resolves:** New decision (not previously listed in the specs)

## Context
Target users are in Israel and bank exports contain Hebrew text, but the team wants English available too. Retrofitting i18n and RTL later is expensive.

## Decision
- The UI supports **Hebrew (`he`, RTL)** and **English (`en`, LTR)** from slice 1. **Default: Hebrew.**
- Every user-visible string goes through translation files (`web/src/i18n/he.json`, `en.json`). No hard-coded UI strings in components.
- Web: use `react-i18next`. Set `<html lang dir>` from the active language. Use CSS logical properties (`margin-inline-start`, not `margin-left`) so the layout mirrors automatically.
- The selected language is stored on the user profile (`preferences.language`) so it follows the user across clients (Mini-Spec 08).
- **Data is not translated.** Transaction descriptions are shown as imported, wrapped with `dir="auto"` so mixed Hebrew/English text renders correctly.
- **System categories are stored by stable key** (e.g. `groceries`), never by display name. Display names come from translation files.
- **Custom categories** (ADR-0010) are user text: shown exactly as the user typed them, never translated.
- **API error responses** return a machine-readable `code`; clients translate the code into a message. The backend's `message` field is English and intended for developers.
- Numbers, amounts, and dates are formatted with `Intl` using the active locale (`he-IL` / `en-IL`); currency is always `ILS` in slice 1.
- Charts must render correctly in RTL (axis direction, legend order).

## Consequences
- Every UI task's Definition of Done includes: strings present in both translation files, screen checked in both directions.
- **Android (slice 1, primary client — ADR-0011):** strings in `res/values/strings.xml` (English) and `res/values-iw/strings.xml` (Hebrew); `android:supportsRtl="true"`; use `start`/`end`, never `left`/`right`. Default app language Hebrew, switchable in the app (per-app language API). Error codes are translated from the same `code` values as the web.
- The web rules above apply when the web client is built.

## Alternatives considered
- Hebrew only — simpler, rejected by the team.
- English only — awkward with Hebrew data.
