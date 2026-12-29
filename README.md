# SmartSpend

SmartSpend is a personal-finance app. You upload the Excel file that your credit card company gives you, and SmartSpend
sorts the transactions into categories and shows where the money went each month.

It has a **Kotlin Android app (the main product)**, a smaller **React web demo**, and one shared **Node.js + MongoDB**
server.

> **Project status:** in active development. Nothing is deployed; it runs on your own computer. Use made-up data only,
> never a real card or bank file ([ADR-0003](docs/decisions/0003-synthetic-data-only-in-slice-1.md)).

## Screenshots

<p>
  <img src="docs/images/android-dashboard.png" width="240" alt="Android dashboard in Hebrew for January 2000: total expenses, income, net cash flow and a bar chart of spending by category">
  <img src="docs/images/android-import-preview.png" width="240" alt="Android import preview in Hebrew: 3 rows in the file, 2 new, 1 rejected because of an invalid amount, 0 duplicates">
  <img src="docs/images/android-categories.png" width="240" alt="Android categories screen in Hebrew: six custom categories, each with its own color and edit, archive and delete buttons">
</p>

The Android app, from left to right:

- **Monthly dashboard:** totals and spending by category for one month
- **Import preview:** what a file will add, and why a row was rejected, before you confirm
- **Categories:** your own categories, each with a color

The same month in the web demo:

<img src="docs/images/web-dashboard.png" width="760" alt="Web dashboard in Hebrew for January 2000: totals, a bar chart of seven spending categories, and lists of expenses and income by category">

All the data is made up: it comes from the sample files in this repository, imported into a demo account. We set the
category of each transaction through the server API, because the apps have no screen for that yet. The custom categories
were also added through the API, but the Android app can create them too.

## What works today

| Feature                                                                                | Android | Web demo   |
| -------------------------------------------------------------------------------------- | ------- | ---------- |
| Register, sign in and sign out with email and password                                 | Yes     | Yes        |
| Import an Isracard Excel export (`.xlsx`): preview, then confirm or cancel             | Yes     | Yes        |
| Import history, with the details of each import                                        | Yes     | Yes        |
| Monthly dashboard: income, expenses, net cash flow, spending chart, totals by category | Yes     | Yes        |
| Your own categories: create, edit, archive, restore, delete                            | Yes     | -          |
| Light and dark theme                                                                   | Yes     | Light only |

- **Import preview:** shows how many rows are new, duplicate or rejected, and why a row was rejected. Nothing is added
  to your transactions until you confirm.
- **Automatic categories:** transactions are categorized by fixed rules (a list of known businesses and transfer
  keywords), not by AI. Anything unknown is marked as uncategorized.
- **Language:** both clients are in Hebrew, right to left. There is no English interface yet.
- **Server only, no screen yet:** listing transactions with filters, correcting a transaction's category (the correction
  is remembered for later imports), and comparing a month with the previous one.

The web client is a local demo with a smaller feature set. Reloading the page signs you out
([ADR-0027](docs/decisions/0027-web-demo-client.md)).

## Planned, not built yet

- **Next:** a transactions screen on Android with category correction, deleting a transaction, personal notes, an English
  interface, and the previous-month comparison on the dashboard.
- **Later:** Google sign-in, password reset, AI categorization, budgets, unusual-activity alerts, monthly PDF reports,
  other banks and card companies, and a web workbench for editing many transactions at once.

## Technologies

| Part             | Main technologies                                                                    |
| ---------------- | ------------------------------------------------------------------------------------ |
| Android          | Kotlin, Jetpack Compose, Material 3, Hilt, Coroutines, Retrofit, OkHttp, Vico charts |
| Server           | Node.js, TypeScript, Fastify, MongoDB, Ajv, Argon2id, SheetJS                        |
| Web demo         | React, TypeScript, Vite, TanStack Query, React Router, Recharts, i18next             |
| API contract     | OpenAPI, Redocly                                                                     |
| Tests and checks | Vitest, Supertest, Testing Library, JUnit, Robolectric, ESLint, Prettier, ktlint     |
| CI               | GitHub Actions, with a gitleaks secret scan                                          |

## Architecture

```text
Android app (Kotlin) ---+
                        +--- REST API /api/v1 ---> Server (Fastify) ---> MongoDB
Web demo (React) -------+
```

- **One contract:** [`api/openapi.yaml`](api/openapi.yaml) defines the API. The Kotlin and TypeScript types are generated
  from it, and the server checks incoming requests against it.
- **Logic on the server:** parsing, categorization and totals are calculated once, so both clients show the same figures.
- **Exact money:** amounts are stored as whole agorot (1/100 of a shekel), not as decimal numbers.
- **Accounts:** passwords are hashed with Argon2id. Android encrypts its session token with a key kept in the Android
  Keystore.

```text
android/   Android app
server/    API server
web/       Web demo
api/       OpenAPI contract
docs/      Specs, decisions and plans
```

## Run it

You need [Node.js](https://nodejs.org) 22.22.2 or later in version 22, 24.15 or later in version 24, or 26 and later (the
tests need these versions), and [Docker](https://www.docker.com) for MongoDB. Run the commands from the repository root.
Ports 27017 (MongoDB), 3000 (server) and 5173 (web demo) must be free.

### 1. Server

```bash
npm ci
docker compose up -d
cp server/.env.example server/.env
npm run build -w server
npm start -w server
```

Check it at <http://localhost:3000/api/v1/health>. It should answer `{"status":"ok"}`.

### 2. Web demo

With the server running, in a second terminal:

```bash
npm run dev -w web
```

Open <http://localhost:5173> and register with a made-up email address.

### 3. Android app

You also need JDK 25, the Android SDK (platform 37.0 and Build-Tools 37.0.0) and an emulator with Android 8.0 (API 26)
or later. Set `JAVA_HOME` and `ANDROID_HOME`. With the server and the emulator running:

```bash
cd android
./gradlew installDebug
```

On Windows PowerShell, use `.\gradlew.bat installDebug`. Then open SmartSpend on the emulator. The debug app reaches the
server on your computer through `http://10.0.2.2:3000`, the emulator's address for its host.

On an Android 17 (API 37) emulator, a fresh install cannot reach the server until you allow local network access:

```bash
adb shell pm grant com.smartspend.app android.permission.ACCESS_LOCAL_NETWORK
```

`adb` is in the `platform-tools` folder of the Android SDK. Close and reopen the app afterwards.

### Try an import

Use a sample file from [`server/test/fixtures/isracard/`](server/test/fixtures/isracard/), for example
`normal-month.xlsx`. All the sample data is made up. The app first asks you to name an import source, for example "My
card"; then you choose the file.

To put the file on the emulator, run this from the repository root. The file picker shows it under **Downloads**:

```bash
adb push server/test/fixtures/isracard/normal-month.xlsx /sdcard/Download/
```

On Windows, run it in PowerShell: Git Bash changes the `/sdcard` path.

The samples are dated 2000 and 2001, and both dashboards open on the current month. To see the figures of a sample,
import it in the web demo instead of the Android app (before importing it anywhere else with that account), then use the
button shown after the import.

## Test it

```bash
npm test
npm run lint
npm run typecheck
npm run contract:lint
```

The server tests download and start their own temporary MongoDB, so Docker is not needed for them. For Android:

```bash
cd android
./gradlew ktlintCheck lint testDebugUnitTest
```

The same checks run in GitHub Actions ([`ci.yml`](.github/workflows/ci.yml)).

## How we work

Written specs come first, then recorded decisions, then the API contract, then code. AI agents do most of the
implementation; we approve the specs and decisions, and review each other's pull requests.

- [Feature specs](docs/specs/): what the product should do, including features that are not built yet
- [Decision records (ADRs)](docs/decisions/README.md): what we chose and why
- [Documentation overview](docs/README.md): the full product vision

## Built by

**Faigy Rosenfeld** ([@Faigy-Rosenfeld](https://github.com/Faigy-Rosenfeld)) and **Odelia Nakache**
([@odelia50872](https://github.com/odelia50872)) built SmartSpend together.
