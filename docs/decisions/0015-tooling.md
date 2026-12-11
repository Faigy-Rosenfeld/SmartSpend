# ADR-0015 — Tooling: Lint, Format, Contract Lint, MongoDB Version, Android SDK Level, Secret Scanning, Scope of "TypeScript Everywhere"

- **Status:** Accepted
- **Accepted-by:** owners (both partners), 2026-12-10, relayed by ceo: "- Accept ADR-0012, ADR-0013, ADR-0014, ADR-0015 and ADR-0016 with the 41 values as written, except these changes: d) ADR-0015: add gitleaks secret scanning to CI (B12). 12. gitleaks in CI: yes, via ADR-0015 (see d). 14. Android local-network permission: accept cto."
- **Date:** 2026-12-10
- **Resolves:** Lint/format and contract-lint tools (no ADR so far); MongoDB version for Docker Compose and tests (ADR-0005 names Docker Compose but no version); Android compile/target SDK (ADR-0011 "latest stable at the time of S1-16"); scope of ADR-0005 "TypeScript everywhere"; secret scanning in CI. Clarifies ADR-0005 and ADR-0011.

## Context
ADR-0005 requires "lint, type-check, tests, contract check" in CI but names no tools. `.claude/settings.json` already allows `npx @redocly/cli lint`, an implicit choice with no ADR. ADR-0011 leaves the Android target SDK open, and Android API 37 adds local network protection, which can block a debug build from reaching a development backend on the local network. ADR-0005 says "No plain-JavaScript source files", but the repository already has `.claude/hooks/*.mjs` and `tools/trello/trello.py`. S1-03 and S1-16 must add test, build and lint commands to Project Config, so the tools must be fixed first.

Owner decisions (verbatim, 2026-12-10, both partners):
- Q16: "Accept cto: "TypeScript everywhere" covers application code only."
- Q17: "Accept cto: one tooling ADR — ESLint + Prettier, Android Lint + ktlint, Redocly, MongoDB 7, fixed Android SDK level."

Tool choices below follow Q17. Versions, config details, command names and the SDK level were cto proposals; the owners accepted them as written on 2026-12-10, added gitleaks secret scanning to CI (change d, Part B item 12) and accepted the cto rule for the Android local-network permission (Part B item 14) (see Accepted-by).

## Decision

### Scope of "TypeScript everywhere" (clarifies ADR-0005)
- ADR-0005's "TypeScript is used everywhere … No plain-JavaScript source files" applies to **application code only**: the server (`server/`), the web client (`web/`), and any shared npm workspace added later.
- **Exempt:** development tooling and configuration — `.claude/hooks/` (`.mjs`), `tools/` (e.g. Python), and tool config files that the tool expects in JavaScript (e.g. `eslint.config.mjs`). Tooling code still follows the repository's hard rules (no secrets, no real data).
- Android code is Kotlin (ADR-0011); this rule does not apply to it.

### Server and web: ESLint + Prettier
- **ESLint 9+ with flat config** (`eslint.config.mjs` at the repository root, shared by the workspaces) and **typescript-eslint** with the type-checked recommended rules.
- **Prettier** for formatting, with `eslint-config-prettier` so ESLint does not report formatting. One `.prettierrc.json` at the root; Prettier defaults except `printWidth: 100`.
- Type-check: `tsc --noEmit` (strict mode) (`"strict": true` in the base `tsconfig`).
- Root npm scripts (added to Project Config by S1-03): `npm run lint` (ESLint, no warnings allowed: `--max-warnings 0`), `npm run format:check` (Prettier `--check`), `npm run typecheck`, `npm test`, `npm run build`.

### Android: Android Lint + ktlint
- **Android Lint** with `abortOnError = true` and `warningsAsErrors = false`, no baseline file at the start. Run with `./gradlew lint` (debug variant).
- **ktlint** through the `org.jlleitschuh.gradle.ktlint` Gradle plugin, version pinned in `gradle/libs.versions.toml` (plugin rather than the CLI, so it runs with the same Gradle wrapper on both computers). Run with `./gradlew ktlintCheck`. Code generated from the contract (ADR-0011) is excluded.
- Detekt is not used in slice 1.
- Exact Android commands are added to Project Config by S1-16.

### Contract: Redocly CLI
- **Redocly CLI** lints `api/openapi.yaml`: `npx @redocly/cli lint api/openapi.yaml` (already allowed in `.claude/settings.json`).
- `@redocly/cli` is a pinned root devDependency, so `npx` uses the locked version, not the latest download.
- `redocly.yaml` at the root uses the `recommended` ruleset; any rule turned off is listed with a one-line reason in that file.
  *Amended by ADR-0019 §4: `operation-4xx-response` stays on with severity `error` (a missing 4xx fails the check and CI); only `GET /api/v1/health` is excepted, through `.redocly.lint-ignore.yaml`, with the reason in `redocly.yaml`.*
- The contract must lint with zero errors before a contract PR is reviewed; CI runs the same command (ADR-0005 "contract check"). S1-05 adds the command to Project Config.

### Secret scanning: gitleaks (owner change d)
- CI runs **gitleaks** on every pull request and on every push to a branch, scanning the commits of the change, and the job fails when a secret is found. It must pass before a PR is merged, like lint, type-check, tests and the contract check (ADR-0005).
- S1-03 adds the job to CI with a pinned gitleaks version (pinned GitHub Action version or pinned binary). A `.gitleaks.toml` at the root is added only if needed; every allow-list entry has a one-line reason, and an allow-list never covers a real secret.
- A finding is never fixed by allow-listing a real secret: the secret is revoked or rotated and removed from the branch before the PR is reviewed. This supports the hard rule "never commit secrets" (CLAUDE.md); it does not replace review.
- gitleaks scans for secrets, not for real financial data; ADR-0003 still depends on review.

### MongoDB 7
- Local development: **`mongo:7.0`** image in `docker-compose.yml` (ADR-0005) (the `7.0` line, so patch updates come in without a file change).
- Integration tests: `mongodb-memory-server` configured to download a **7.0.x** binary, so tests and local development use the same major version.
- Production hosting is still deferred (ADR-0005); its MongoDB version must be 7.0 or a newer version checked against the tests.

### Android SDK level (refines ADR-0011)
- **`compileSdk = 37` and `targetSdk = 37` (Android 17)**, fixed in `gradle/libs.versions.toml` / the app module, not "latest". Raising either is a deliberate change with its own PR. `minSdk` stays **26** (ADR-0011).
- Condition: if API 37 is not yet a stable release with stable Android Gradle Plugin support when S1-16 starts, use **36** for both, and S1-16 records the level used.
- **Local network check (API 37):** apps targeting API 37 are subject to Android's local network protection; a connection to a private-network address (the development computer's LAN IP from a phone, and possibly the emulator host alias `10.0.2.2`) can fail without the local-network permission. Rules:
  - S1-16 checks the **official Android 17 behavior-change page** (developer.android.com) for the exact local-network permission and its rules, and **cites the link** in its DONE REPORT and in a comment next to the manifest entry (Part B item 14).
  - The permission is declared **only in the debug manifest** (`src/debug/AndroidManifest.xml`), together with the debug-only cleartext rule (ADR-0011). The release build does not request it, because the production backend is a public HTTPS address.
  - S1-16 tests that a **debug build reaches the local backend** on the emulator (`10.0.2.2`) and, if the team uses one, on a physical phone on the same Wi-Fi, and writes the result (permission name, page link, tested how) in its DONE REPORT. If S1-16 falls back to SDK 36 (condition above), it records that no permission was added.
- Every Android card review checks behavior changes of the chosen targetSdk (cto review rule).

## Consequences
- S1-03 can add the backend lint, format, type-check, test and build commands to Project Config, so backend DONE REPORTs can pass report-guard. S1-03 also adds the gitleaks CI job. S1-16 adds the Android commands (`lint`, `ktlintCheck`, unit tests, `assembleDebug`). S1-05 adds the contract lint command.
- Formatting is never discussed in review; the tools decide.
- `.claude/hooks/*.mjs` and `tools/trello/trello.py` no longer contradict ADR-0005.
- A fixed SDK level means a yearly, deliberate upgrade PR, which keeps behavior changes visible in review.
- Targeting API 37 adds a debug-only manifest entry; falling back to 36 avoids it but must be raised before Google Play requires 37.

## Alternatives considered
- Biome (lint + format in one tool) — faster, but the owners chose ESLint + Prettier (Q17), which has the typescript-eslint type-aware rules.
- Detekt for Android — more rules, more configuration; ktlint + Android Lint is enough for slice 1.
- Spectral for the contract — comparable, but Redocly CLI was already allowed in settings.
- MongoDB 8 — newer, but the owners chose 7 (Q17).
- `targetSdk` = "latest" (ADR-0011 wording) — the level could change between the two computers or between builds without anyone noticing.
- `targetSdk = 36` without a condition — avoids local network protection now, but postpones the API 37 work to a later forced upgrade.
- Secret scanning only in review, or GitHub push protection alone — review misses secrets, and push protection depends on repository settings outside the code; the owners chose gitleaks in CI (change d).
- Converting `.claude/hooks` and `tools/` to TypeScript — adds a build step to tooling for no product benefit (Q16).
