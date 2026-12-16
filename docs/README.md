# SmartSpend

AI-Powered Personal Finance Management Application

## 1. Overview

SmartSpend is a personal finance management application designed to help users understand their financial habits, manage expenses, plan monthly budgets, and make informed financial decisions.

Users upload transaction export files downloaded from their banks. SmartSpend processes the imported transactions, categorizes income and expenses using artificial intelligence (AI), identifies potentially unusual financial activity, and presents the results through dashboards, charts, and personalized insights.

The application aims to transform raw financial transaction data into clear, organized, and actionable information.

SmartSpend is delivered through **two clients that share one backend**:

- **Android application** written in **Kotlin** — **the primary product** (Android only; iOS is not supported).
- **Web application** written in **React** (TypeScript) — a secondary client, built after the Android app (ADR-0011).

Both clients use the same Node.js server, the same MongoDB database, and the same user accounts. The web application also offers a web-only feature, the **Transaction Workbench** (see below).

## 2. Main Features

### User Authentication
- Register and sign in using an email address and password.
- Register and sign in using Google Sign-In.
- Reset forgotten passwords.
- Securely access personal financial information.
- Sign out of the application.

### Financial Transaction Import
- Upload transaction export files downloaded from a bank.
- Parse and validate supported file formats.
- Extract transaction dates, descriptions, amounts, and other available fields.
- Detect potential duplicate transactions.
- Review imported transactions.

### AI-Based Transaction Categorization
- Automatically categorize transactions into categories such as groceries, restaurants, transportation, shopping, entertainment, education, healthcare, insurance, housing, and utilities.
- Identify income and expenses.
- Allow users to review and correct category assignments.
- Flag transactions that cannot be categorized confidently.

### Financial Dashboard and Analytics
- View total income, expenses, and net cash flow.
- Analyze spending by category.
- Compare spending across weeks and months when sufficient data is available.
- Visualize financial trends through charts.

### Budget Management
- Set monthly spending limits.
- Define budgets for individual categories.
- Track spending against budget limits.
- View remaining budgets and categories that exceed their limits.

### AI-Based Anomaly Detection
- Identify potentially duplicate charges.
- Detect unusual increases in recurring bills.
- Identify significant changes in spending patterns.
- Present alerts for transactions that may require review.

AI-generated alerts indicate potential anomalies and do not guarantee fraud detection.

### Monthly Financial Reports
- Generate monthly financial summaries.
- Review income, expenses, category breakdowns, and budget performance.
- Export reports as PDF files.

### Transaction Workbench (Web Only)
- View all transactions in an advanced, filterable table.
- Change the category of many transactions at once.
- Create personal categorization rules (for example, "description contains X → category Y").
- Preview a rule's effect and optionally apply it to existing transactions.
- Rules are applied automatically to future imports from both Android and the web.
- Undo recent bulk changes.

This feature is available only in the web application. Its results (corrected categories) are visible on Android.

### User Preferences and Data Management
- Correct transaction categories.
- Review imported financial data.
- Manage supported preferences and imported records.
- Keep financial information associated with the correct user account.

## 3. Authentication Methods

SmartSpend supports two authentication methods in the initial release:

1. **Email and Password:** Users can create an account, sign in using their credentials, and reset their password if necessary.
2. **Google Sign-In:** Users can register or sign in using their Google account.

Both methods shall use secure backend authentication and authorization mechanisms. Passwords shall never be stored in plain text, and Google authentication tokens shall be verified by the backend.

The application shall protect each user's financial data from unauthorized access.

## 4. Bank Data Policy

SmartSpend does not connect directly to bank accounts in the initial release.

All imported financial transaction data comes exclusively from files manually uploaded by users. Users download transaction export files from their banks and upload them to SmartSpend for processing and analysis.

The initial release shall not use banking APIs for automatic transaction retrieval or synchronization. The application shall not request users' bank passwords or banking login credentials.

This approach keeps the initial implementation focused on financial analysis, AI categorization, budgeting, and reporting without requiring a direct bank integration.

Future bank integration may be considered separately, subject to technical feasibility, regulatory requirements, provider availability, security considerations, and cost.

## 5. Technology Stack

| Component | Technology |
|---|---|
| Android client | Kotlin (native Android; Jetpack Compose recommended) |
| Web client | React with TypeScript |
| Backend (shared by both clients) | Node.js |
| Database | MongoDB |
| Authentication | Email/password authentication and Google Sign-In |
| AI capabilities | AI-assisted transaction categorization, anomaly detection, and financial insights |
| File processing | Transaction file parsing and validation |
| Reports | PDF generation |

Specific libraries and external services will be selected during implementation.

## 6. High-Level Architecture

The application consists of the following main components:

- **Android Application (Kotlin):** Provides authentication, file uploads, dashboards, budget management, alerts, and report access on Android devices.
- **Web Application (React):** Provides the same features in the browser, plus the web-only Transaction Workbench.
- **Backend API (Node.js):** A single versioned REST API shared by both clients. Handles authentication, authorization, file processing, financial calculations, AI integration, and report generation.
- **Database:** Stores user accounts, imported transactions, category assignments, budgets, preferences, and relevant report metadata.
- **AI Component:** Supports transaction categorization, anomaly detection, and financial insight generation.
- **File Processing Component:** Validates and parses uploaded transaction files.

The backend enforces access control and ensures that users can access only their own financial information. All business logic and calculations live in the backend, so both clients always show the same figures.

## 7. Main User Workflow

1. The user opens the SmartSpend Android app or the SmartSpend website.
2. The user registers or signs in using email/password or Google Sign-In.
3. The user downloads a transaction export file from their bank.
4. The user uploads the file to SmartSpend.
5. The system validates and processes the file.
6. Transactions are categorized and stored.
7. The user reviews the dashboard and financial analytics.
8. The user defines monthly budgets and reviews spending progress.
9. The system identifies potentially unusual transactions and presents alerts.
10. The user generates and exports a monthly PDF report.
11. On the web, the user can open the Transaction Workbench to recategorize many transactions at once and create rules for future imports.

## 8. Security and Privacy

SmartSpend shall:

- Use HTTPS in production.
- Store passwords only as secure hashes.
- Verify Google authentication tokens on the backend (for both the Android and web OAuth clients).
- Store Android session material in Android Keystore-backed storage and use `HttpOnly` secure cookies with CSRF protection on the web.
- Restrict CORS to approved web origins.
- Enforce authorization on protected API endpoints.
- Prevent unauthorized access to other users' financial records.
- Avoid logging passwords, authentication tokens, and other secrets.
- Process uploaded financial files securely.
- Collect only the information necessary to provide the application's functionality.

## 9. Project Scope

The initial release includes:

- Email/password registration and sign-in.
- Google Sign-In.
- Password reset.
- Manual financial transaction file uploads.
- AI-assisted transaction categorization.
- Financial dashboards and analytics.
- Monthly budget management.
- Anomaly detection.
- Monthly PDF reports.
- User preferences and transaction corrections.
- An Android application (Kotlin) and a web application (React) sharing one backend.
- The web-only Transaction Workbench (bulk editing and categorization rules).

iOS support, direct bank integration, automatic bank synchronization, and automatic bank-account balance retrieval are outside the scope of the initial release.

## 10. Future Enhancements

Potential future improvements include:

- Support for additional transaction file formats.
- Improved AI categorization.
- More advanced spending forecasts.
- Additional authentication methods.
- Optional bank integration, subject to feasibility and cost.
- Additional languages and accessibility improvements.
- More customizable reports and budgeting features.
- An iOS client, if required in the future.

## 11. Project Goal

SmartSpend aims to make personal financial management more understandable and accessible by combining manual transaction imports, AI-assisted analysis, budgeting tools, anomaly alerts, and clear financial reports in an Android application and a web application backed by one shared server.

## 12. Documentation Structure

| Document | Content |
|---|---|
| `PROJECT_BOOK.md` | Full product requirements (functional, non-functional, architecture) |
| `AI_IMPLEMENTATION_GUIDE.md` | Rules for AI coding assistants implementing SmartSpend |
| `CONTRIBUTING.md` | How the two partners work together: read-first list, Git workflow, Trello helper |
| `agents/push-and-pr.md` | Push, PR and post-merge procedure the ceo agent follows |
| `decisions/` | Architecture and product decision records (ADRs) that resolve the specs' open decisions |
| `plan/slice-1-backlog.md` | Slice 1 task breakdown — source of truth for the Trello board |
| `specs/01-authentication.md` | Email/password and Google Sign-In on Android and web |
| `specs/02-bank-file-import.md` | Bank transaction file import |
| `specs/03-ai-transaction-categorization.md` | AI-assisted categorization and precedence rules |
| `specs/04-dashboard-and-analytics.md` | Dashboard, charts, and analytics |
| `specs/05-budget-and-monthly-planning.md` | Budgets and monthly planning |
| `specs/06-anomaly-detection.md` | Anomaly detection and alerts |
| `specs/07-monthly-pdf-reports.md` | Monthly PDF reports |
| `specs/08-profile-preferences-and-corrections.md` | Profile, preferences, and corrections |
| `specs/09-security-privacy-and-data-management.md` | Security, privacy, and data management |
| `specs/10-client-platforms-and-shared-api.md` | Android and web clients, shared API contract, feature availability |
| `specs/11-web-transaction-workbench.md` | Web-only feature: bulk editing and categorization rules |
