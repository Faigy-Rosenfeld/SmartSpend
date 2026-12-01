# Mini-Spec 04 — Dashboard, Charts, and Historical Analytics

## 1. Purpose

Present a clear and accurate view of income, expenses, net cash flow, and spending trends.

## 2. User Stories

- As a user, I want to see how much money came in and went out during a selected period.
- As a user, I want to understand which categories account for most of my spending.
- As a user, I want to compare this week or month with previous periods.

## 3. Functional Requirements

- Dashboard filters include the current month and a custom date range.
- Summary metrics include total income, total expenses, and net cash flow.
- A category chart displays spending by category.
- A time-series chart displays income and expenses over time.
- Users can compare a week with the previous week and a month with the previous month.
- Category comparisons show current and previous values and percentage changes when meaningful.
- Empty states explain when insufficient data is available.
- Selecting a category opens the corresponding transactions for the selected period.
- Charts provide accessible text summaries and do not rely on color alone.
- The dashboard is available on both the Android and web clients. Layouts may differ (the web client may show more charts side by side), but both clients display the same figures for the same period, obtained from the same backend endpoints.

## 4. Calculation Rules

- Totals are calculated from normalized transaction records using deterministic backend code. Clients display backend-calculated figures and do not recompute totals.
- Dashboard metrics and PDF reports use the same calculation rules.
- Identified transfers between a user's own accounts must not inflate income or spending.
- Refunds and reversals must follow documented calculation rules.
- Percentage changes are omitted or labeled unavailable when the previous-period baseline is zero.
- Uncategorized amounts must remain visible rather than silently disappearing from totals.

## 5. Acceptance Criteria

- Dashboard totals match a known test dataset.
- Changing the date range updates all metrics and charts consistently.
- Category totals reconcile with the included transactions.
- Previous-period comparisons handle missing data and zero baselines safely.
- Users can navigate from a chart to the underlying transactions. On the web, this may open the Transaction Workbench with the matching filter (Mini-Spec 11).
- Android and web show identical totals for the same dataset and period.

## 6. Open Decisions

- Which charting libraries will be used on Android (Kotlin) and on the web (React)?
- Should users be able to compare arbitrary custom periods?
- How should multiple currencies be displayed?
- What is the default week start day and reporting time zone?