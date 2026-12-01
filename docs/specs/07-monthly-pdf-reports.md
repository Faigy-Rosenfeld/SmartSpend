# Mini-Spec 07 — Monthly PDF Reports

## 1. Purpose

Allow users to export a readable financial summary for a selected month.

## 2. Report Contents

- Reporting month and report generation date.
- Total income.
- Total expenses.
- Net cash flow.
- Spending breakdown by category.
- Comparison with the previous month when data is available.
- Budget versus actual spending.
- Savings goal progress when configured.
- Selected anomaly alerts, clearly labeled as potential anomalies.
- A note explaining that AI categories and anomaly alerts may require user review.

## 3. Functional Requirements

- Users select a month and request a report.
- The backend calculates report figures using the same rules as dashboard analytics.
- The system generates a PDF and makes it available through a protected download or sharing flow.
- Both clients display progress and understandable errors when report generation fails.
- Delivery per client:
  - **Android:** the report can be opened in a PDF viewer and shared through the Android share sheet.
  - **Web:** the report is downloaded through the browser.
- The same report request on either client produces the same figures.
- Full transaction-level details are excluded by default.
- Detailed transaction exports require a separate product decision.
- Every report request is authorized against the authenticated user.

## 4. Security and Privacy

- Do not use permanent publicly accessible URLs for private reports.
- Use short-lived authorized downloads or an equivalent secure delivery mechanism.
- Delete temporary report files according to the documented retention policy.
- Avoid including unnecessary identifiers or sensitive data.
- Ensure that reports cannot be accessed by other users.

## 5. Acceptance Criteria

- Reports for a known test month match dashboard totals.
- Missing previous-month data is shown as unavailable rather than fabricated.
- Users cannot download another user's report.
- PDF text, tables, and charts remain readable on common Android and desktop PDF viewers.
- Report generation errors are communicated clearly.

## 6. Open Decisions

- Which Node.js PDF generation library will be used?
- Should reports include charts, tables, or both?
- Will reports be generated on demand or through background jobs?
- How long will generated files remain available?
- Which share targets should the Android share sheet offer, and should shared files be removed from app storage afterward?