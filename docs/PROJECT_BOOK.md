# SmartSpend — Project Book

## 1. Project Overview

### 1.1 Project Description

SmartSpend is an AI-powered personal finance management application designed to help users understand their financial habits, manage monthly expenses, plan budgets, and make informed financial decisions.

Users can upload transaction export files downloaded from their banks. SmartSpend processes the uploaded data, categorizes income and expenses using artificial intelligence (AI), identifies potentially unusual financial activity, and presents the results through dashboards, charts, and personalized insights.

The application aims to simplify personal financial management by transforming raw transaction data into organized, understandable, and actionable information.

SmartSpend will be delivered through two clients that share a single backend:

- A native **Android** application written in **Kotlin** — the primary product. iOS is not supported.
- A **web** application written in **React** (TypeScript) — a secondary client, developed after the Android application.

Both clients communicate with the same **Node.js** backend and **MongoDB** database and use the same user accounts. The web application additionally provides a web-only feature, the Transaction Workbench (FR-10).

The application will support two authentication methods: email and password, and Google Sign-In.

### 1.2 Problem Statement

Many people struggle to understand where their money goes each month. Bank statements contain numerous transactions, making it difficult to identify spending patterns, recognize unnecessary expenses, and maintain a realistic budget.

Raw transaction data does not always provide clear explanations or actionable insights. Users may overlook duplicate charges, unexpected increases in recurring bills, or changes in their spending habits.

SmartSpend addresses these challenges by transforming uploaded financial transaction files into categorized records, visual summaries, budget comparisons, and useful alerts.

### 1.3 Target Audience

SmartSpend is intended for individuals who want to manage their personal finances more effectively, including students, employees, young adults, and households seeking a clearer picture of their income and expenses.

The application is designed for users with different levels of financial knowledge and aims to provide a simple, accessible, and intuitive experience.

## 2. Functional Requirements

### FR-1: User Authentication

The application shall support two authentication methods from the initial release:

1. **Email and Password:** Users shall be able to create an account using their email address and a password, sign in using these credentials, and reset their password if necessary.
2. **Google Sign-In:** Users shall be able to register and sign in using their Google account.

The application shall present both options clearly on the authentication screens of both the Android and web clients. An account created on one client shall be usable on the other.

The backend shall securely validate email and password credentials and verify Google authentication tokens.

Passwords shall never be stored in plain text. The system shall use a suitable password-hashing algorithm and secure password-handling practices.

The system shall associate each user's financial data, budgets, preferences, and reports with the correct account. Users shall only be able to access their own information.

The authentication architecture shall support both methods while handling situations in which the same email address is used with different authentication methods. Accounts shall only be linked after the user's identity and ownership have been safely verified.

### FR-2: Financial Transaction File Import

Users shall be able to upload transaction export files downloaded from their banks.

The system shall parse supported file formats, extract transaction details, validate the imported data, and store valid transactions.

Transaction details may include transaction date, description, amount, transaction type, and other available fields.

The system shall inform users when a file cannot be processed or contains invalid or unsupported data.

The system shall detect potential duplicate transactions during import to reduce accidental duplication of records.

The initial release shall prioritize CSV files. Support for additional formats, such as XLSX, may be added depending on development requirements.

**Bank integration restriction:** In the initial release, SmartSpend shall not connect directly to bank accounts or use banking APIs to retrieve transactions automatically. All imported bank transaction data shall come exclusively from files manually uploaded by users.

### FR-3: AI-Based Transaction Categorization

The system shall use AI-assisted classification to assign transactions to relevant categories, including groceries, restaurants, transportation, shopping, entertainment, education, healthcare, insurance, housing, utilities, income, and other appropriate categories.

The categorization process shall consider available transaction information, such as descriptions, merchant names, amounts, and transaction patterns.

Users shall be able to review and correct incorrect categories on both clients.

The system may use available user corrections to improve future categorization where appropriate.

Transactions that cannot be classified confidently shall be assigned to an "Uncategorized" category or flagged for user review.

### FR-4: Dashboard and Financial Analytics

The application shall provide a dashboard summarizing the user's financial activity based on imported data.

The dashboard shall display relevant metrics, including total income, total expenses, net cash flow, spending by category, and changes in spending over time.

Users shall be able to view charts comparing categories, weeks, and months where sufficient data is available.

The application shall distinguish between actual imported transaction data and estimates or user-defined budget values.

### FR-5: Budget Management

Users shall be able to define monthly budgets for individual spending categories and an overall monthly spending limit.

The system shall compare categorized expenses against the relevant budget limits.

Users shall be able to view remaining budget amounts, spending progress, and categories that have exceeded or are approaching their limits.

Budget calculations shall use the transactions available in the application and shall account for the selected reporting period.

### FR-6: AI-Based Anomaly Detection

The system shall analyze imported transactions and spending patterns to identify potentially unusual financial activity.

Examples include:
- A transaction that may be a duplicate charge.
- A recurring bill that is significantly higher than usual.
- An unusual increase in spending within a particular category.
- A transaction whose amount differs substantially from the user's typical spending pattern.

The system shall present detected anomalies as alerts or explanations that users can review.

An anomaly shall be treated as a potential issue rather than proof of fraud or an incorrect charge. Users shall remain responsible for verifying suspicious transactions with the relevant merchant or bank.

### FR-7: Monthly Financial Reports

Users shall be able to generate and export monthly financial reports in PDF format.

Reports shall summarize income, expenses, spending categories, budget performance, relevant changes over time, and significant detected anomalies.

Reports shall be based on the financial data available for the selected period.

If the uploaded data is incomplete, the application shall avoid presenting the report as a complete representation of the user's bank account.

### FR-8: User Preferences and Transaction Corrections

Users shall be able to review their imported transactions and correct transaction categories and other supported transaction details.

The application shall preserve user-specific settings and apply them to the correct account.

### FR-9: Financial Data Management

Users shall be able to review their imported financial data and remove supported records or imported datasets where appropriate.

The application shall provide clear information about which data is stored and how it is used.

Deletion operations shall be handled consistently so that deleted data is not unintentionally included in future calculations or reports.

### FR-10: Transaction Workbench (Web Only)

The web client shall provide a Transaction Workbench that allows users to:

- View all their transactions in an advanced table with filtering, sorting, and search.
- Select many transactions and change their category or review status in one operation.
- Create, edit, reorder, enable, disable, and delete personal categorization rules (for example, "description contains X → category Y").
- Preview the transactions a rule would affect and optionally apply the rule to existing transactions.
- Undo recent bulk operations and rule applications.

Rules are stored and evaluated on the shared backend and shall be applied to future imports from both the Android and web clients. Categorization precedence shall be: user correction, user-defined rule, deterministic system mapping, AI suggestion, Uncategorized.

The Android client shall not provide a user interface for this feature but shall display its results.

### FR-11: Multi-Client Consistency

All user data (transactions, imports, categories, budgets, alerts and their statuses, preferences, rules, and reports) shall be stored on the shared backend so that the same account shows the same data on Android and on the web.

Financial figures shall be calculated only on the backend, so both clients display identical results for the same period.

## 3. Non-Functional Requirements

### NFR-1: Security

The system shall protect financial information against unauthorized access.

Authentication and authorization shall be enforced on the backend rather than relying exclusively on frontend restrictions.

Communication between the application and backend shall use HTTPS in production.

Sensitive configuration values, credentials, and API keys shall be stored securely and shall not be embedded in the Android application, the web bundle, or committed to source control.

The Android client shall store session material in Android Keystore-backed storage. The web client shall use `HttpOnly`, `Secure`, `SameSite` cookies (or an equivalent secure mechanism) and shall be protected against XSS and CSRF. The backend shall restrict CORS to approved web origins.

Passwords shall be stored only as securely hashed values. Authentication tokens and password-reset tokens shall be handled securely.

### NFR-2: Privacy

The application shall collect and process only the information necessary to provide its functionality.

Users shall be informed about how their financial data is processed and stored.

Uploaded transaction files and extracted financial information shall be handled securely.

Financial data shall not be used for unrelated purposes without appropriate legal justification and user disclosure.

### NFR-3: Usability

The interface shall be intuitive and understandable to users without specialized financial knowledge.

The application shall provide clear authentication options, financial metrics, charts, categories, and alerts.

The application shall provide meaningful error messages and guidance when authentication fails, file uploads fail, or imported data requires correction.

### NFR-4: Performance

The system shall process typical transaction files within a reasonable amount of time.

Dashboard calculations and category summaries should remain responsive as the number of imported transactions increases.

Long-running operations, including AI analysis and report generation, shall be handled without unnecessarily blocking the user interface.

### NFR-5: Reliability and Data Integrity

The system shall validate imported transaction data before storing it.

Invalid files shall not silently corrupt existing records.

Import operations shall minimize accidental duplicate records and preserve the accuracy of financial calculations.

Errors in AI categorization or anomaly detection shall not prevent users from reviewing or correcting their data.

### NFR-6: Maintainability and Scalability

The application shall use a modular architecture that separates the Android client, the web client, backend business logic, authentication, data storage, file processing, and AI functionality.

The system shall support future improvements to categorization models, reporting capabilities, supported file formats, and analytical features.

The architecture should allow future bank integration to be considered without requiring a complete redesign, although such integration is outside the scope of the initial release.

### NFR-7: Supported Platforms

The mobile application shall be developed natively for **Android** using **Kotlin**. iOS is not supported in the initial release.

The web application shall be developed using **React** and shall support current versions of major desktop browsers.

Each client shall be designed for its platform: the Android user interface for phone screens and the web user interface primarily for desktop and laptop screens.

### NFR-8: API Compatibility

Both clients shall consume a single, versioned, documented backend API.

Because Android users may continue using older application versions, backend changes shall remain backward compatible within an API version, and breaking changes shall require a new version or a documented deprecation period.

## 4. Technical Requirements and Architecture

### 4.1 Clients

SmartSpend has two independent clients. Neither client contains business logic, financial calculations, or secrets; both communicate with the backend through authenticated HTTPS API requests.

#### 4.1.1 Android Client

**Technology:** Kotlin (native Android; Jetpack Compose recommended)

The Android client shall provide the user interface for registration, sign-in, password reset, file uploads, transaction review and single-transaction correction, financial dashboards, budget management, anomaly alerts, and PDF report access and sharing.

#### 4.1.2 Web Client

**Technology:** React with TypeScript

The web client shall provide the same features as the Android client, plus the web-only Transaction Workbench (FR-10).

Both clients' authentication interfaces shall offer email and password authentication and Google Sign-In.

### 4.2 Backend

**Technology:** Node.js

A single backend serves both clients through one versioned REST API, documented in a shared machine-readable contract (for example, OpenAPI). The backend shall not duplicate endpoints per client.

The backend shall handle authentication, authorization, file upload processing, transaction validation, business logic, financial calculations, AI service integration, and report generation.

The backend shall validate credentials, verify Google authentication tokens, enforce access control, and validate incoming requests before processing them.

Password-based authentication shall use secure password hashing and a safe password-reset flow.

The backend shall support each client's authentication transport (for example, bearer tokens for Android and secure cookies for the web) while applying identical authorization rules.

### 4.3 Database

**Technology:** MongoDB

MongoDB shall store application data, including user profiles, authentication-related metadata, imported transactions, category assignments and their sources, user-defined categorization rules, undoable operation history, budget settings, relevant preferences, and report metadata.

Financial records shall be associated with their respective users, and access shall be restricted accordingly.

Passwords shall never be stored in plain text. Where password-based authentication is implemented, only secure password hashes shall be stored.

### 4.4 Artificial Intelligence

AI shall be used to support transaction categorization, anomaly detection, and the generation of understandable financial insights.

The AI component may combine rule-based processing with machine-learning models or external AI services, depending on the final implementation.

Transaction categorization shall consider available transaction descriptions and other relevant fields. Anomaly detection shall consider transaction amounts, historical spending patterns, recurring payments, and category-level changes when sufficient data is available.

AI-generated results shall be treated as predictions or suggestions rather than guaranteed facts. Users shall be able to review and correct relevant results.

The system shall not claim to detect fraud with certainty or provide guaranteed financial advice.

### 4.5 File Processing

The backend shall support the import of financial transaction files in the formats defined for the initial release.

The import pipeline shall include file validation, parsing, field normalization, data cleaning, duplicate checking, categorization, and storage.

The system shall account for differences in date formats, decimal separators, transaction descriptions, and column names where relevant to supported file formats.

The application shall clearly communicate unsupported formats and invalid files.

### 4.6 Future Bank Integration

Direct bank integration is not included in the initial release.

The application shall rely exclusively on manually uploaded transaction files for imported bank transaction data. It shall not request users' bank passwords or use automatic bank synchronization.

Future bank integration may be evaluated as a separate development phase, subject to technical feasibility, provider availability, applicable regulatory requirements, security considerations, and cost.

## 5. External Interfaces and Services

### 5.1 Google Sign-In

Google Sign-In shall be provided as one of the application's two authentication methods.

Each client shall initiate the Google authentication flow using its own OAuth client ID (Android: an Android-supported Google identity SDK; web: Google Identity Services). The backend shall accept only the configured client IDs as valid audiences and shall verify the resulting authentication token using an appropriate trusted verification method.

The backend shall not rely solely on information supplied by the frontend to establish a user's identity.

Google Sign-In shall coexist with email and password authentication.

### 5.2 Email and Password Authentication

The application shall provide registration and sign-in using an email address and password.

The backend shall validate the submitted credentials, store passwords only as secure hashes, and provide a password-reset process.

Email verification may be used to confirm ownership of an email address and support secure account recovery.

### 5.3 AI Service or Model

The system may use an external AI API or an internally hosted model for transaction classification, anomaly detection, or financial insight generation.

If an external service is used, the implementation shall consider its pricing, data-processing policies, security requirements, rate limits, and availability.

Only the information necessary for the AI task shall be sent to the service.

### 5.4 PDF Generation

The system shall use a suitable PDF generation library or service to create downloadable monthly financial reports.

Reports shall be generated from validated application data for the selected reporting period.

### 5.5 Bank Export Files

The application shall accept supported financial transaction export files obtained by users from their banks.

These files are the sole source of imported bank transaction data in the initial release. The application shall not require a direct connection to the user's bank.

## 6. Main User Workflows

### 6.1 Registration and Sign-In

1. The user opens the SmartSpend Android app or website.
2. The user chooses either email and password or Google Sign-In.
3. For email registration, the user provides the required information and creates a password.
4. For Google Sign-In, the user completes the Google authentication flow.
5. The backend validates the authentication result.
6. The system creates or retrieves the appropriate user account.
7. The user accesses their own dashboard and financial data.

If a user forgets their password, they can initiate the password-reset process.

### 6.2 Financial Management

1. The user downloads a transaction export file from their bank.
2. The user uploads the file to SmartSpend.
3. The backend validates and parses the file.
4. Transactions are normalized, checked for potential duplicates, categorized, and stored.
5. The user reviews the dashboard and financial summaries.
6. The user defines monthly budgets and reviews spending progress.
7. The system identifies potentially unusual transactions and presents relevant alerts.
8. The user reviews insights and corrects transaction categories when needed.
9. The user generates and exports a monthly PDF report.

### 6.3 Bulk Management on the Web

1. The user signs in to the SmartSpend website.
2. The user opens the Transaction Workbench and filters transactions (for example, all "Uncategorized" transactions from the last import).
3. The user selects multiple transactions and assigns a category in one action.
4. The user creates a rule so that similar future transactions are categorized automatically.
5. The user previews the rule and chooses whether to apply it to existing transactions.
6. Later, the user imports a new file from the Android app, and the rule is applied automatically.

The accuracy and completeness of the analysis depend on the quality, format, and coverage of the uploaded data.

## 7. Project Scope and Limitations

The initial version of SmartSpend shall include:

- Email and password authentication.
- Google Sign-In.
- Secure user account management.
- Manual financial transaction file uploads.
- AI-assisted transaction categorization.
- Financial dashboards and analytics.
- Budget management.
- Anomaly detection.
- Monthly PDF reports.
- User preferences and transaction corrections.
- A native Android application (Kotlin) and a web application (React) sharing one backend.
- The web-only Transaction Workbench.

The initial version shall not include an iOS application, direct bank connections, automatic bank synchronization, bank-account balance retrieval, or automatic transaction retrieval through banking APIs.

The application shall not assume that uploaded transactions represent all financial activity across a user's accounts.

The project focuses on personal financial organization and awareness. It does not guarantee the identification of fraud, replace professional financial advice, or execute financial transactions on behalf of users.

## 8. Future Enhancements

Potential future improvements include:

- Support for additional transaction file formats.
- Improved categorization models that learn from user corrections.
- More advanced spending forecasts and personalized insights.
- Optional bank integration through an appropriate provider, subject to feasibility, regulatory requirements, and cost.
- Additional authentication methods if required.
- Additional languages and accessibility improvements.
- More customizable reports and budgeting tools.
- An iOS client, if required.
- Additional web-only power features, such as exporting filtered transactions.

These enhancements are not commitments for the initial release.

## 9. Expected Outcome

SmartSpend aims to provide a practical, accessible, and AI-assisted personal finance management solution.

By transforming manually uploaded financial transaction files into organized categories, clear visualizations, budget comparisons, anomaly alerts, and monthly reports, the application will help users understand their spending patterns and make more informed financial decisions.

Offering a native Android application for everyday use and a web application for deeper analysis and bulk management, both backed by one server, gives users the right tool on each device. Supporting both email and password authentication and Google Sign-In provides users with a choice of convenient login methods. The initial file-based financial data workflow keeps the first release focused and manageable while preserving the possibility of future expansion.