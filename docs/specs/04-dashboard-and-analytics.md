Status: Approved
Approved-by: owner, 2026-12-10, relayed by ceo: "Approve specs 01, 02, 03, 04, 08, 09 and 10 for slice 1 after the pm applies the answers above (including B2 and B5 in spec 04) and names the error codes." (scope: slice 1 section)

# Mini-Spec 04 — Dashboard, Charts, and Historical Analytics

## Slice 1 (walking skeleton, Android only)

Sources: ADR-0009 (calculation rules; the refund rule is replaced by ADR-0016 §3), ADR-0016 (refund netting, category types, transfers), ADR-0012 (dashboard endpoint), ADR-0006 (integer agorot, `Asia/Jerusalem`, ILS), ADR-0010 (custom categories), ADR-0018 (installments count in their billing month; zero rows), ADR-0001 item 7, ADR-0011 (Vico charts), owner decisions Q12 and Q22 and decisions B2 to B5, B8 to B11 of 2026-12-10. Where this section and the long-term text below differ, **this section wins for slice 1**. The long-term text is kept unchanged as the product vision.

### In slice 1 (Q12: "this month vs last month, month picker, totals per category only")

- A **month picker** selects one calendar month (reporting zone `Asia/Jerusalem`, ADR-0006). The default is the current month. **The picker offers the first month with data through the current month; no future months** (B10).
- For the selected month: **total income, total expenses, net cash flow**, and **totals per category** (system and custom categories, `uncategorized` always shown). Endpoint: `GET /api/v1/dashboard?month=YYYY-MM` (ADR-0012).
- **Display: one simple chart (Vico) of the selected month's category totals, plus the list of category totals** (B8). No chart over time in slice 1.
- **Comparison with the previous month** only. The percentage change is "not available" when the previous value is 0 **or below 0** (B4; ADR-0009 as extended).
- **Refunds are netted** (ADR-0016 §3): a refund is negative spending in its category and counts in the month of its own `transactionDate` (B5).
- **Credit display (B2, B3):** a negative category spending value, or a negative total expenses value, is returned by the API as a negative number and shown by the app **without a minus sign, labeled "Credit" in the English UI and "זיכוי" in the Hebrew UI** (owner decision 2026-12-10: per language).
- **Transfers** are excluded from income and expenses **regardless of type** and returned as a separate transfers total, which the dashboard shows **as its own line** (B11; ADR-0009, ADR-0016 §3).
- **Accessibility (B9):** no text summaries in slice 1, but every UI element (including the chart and the month picker) has a content description (TalkBack label).
- All figures are computed by the backend in integer agorot and displayed by the client without recomputation (§4 below). Android only.
- Hebrew and English with RTL-correct layout (ADR-0002).

### Out of slice 1 (kept as long-term vision)

Week-over-week comparison; custom date range and arbitrary period comparison; time-series chart (B8); drill-down from a category to its transactions; text summaries of charts and accessibility improvements beyond standard Android behaviour plus the content descriptions above (B9); AI insights (they stay in the slice-2 epic, Q22); multiple currencies; PDF reports (Mini-Spec 07); the web dashboard and Android/web parity.

**Temporary demo scope (ADR-0027):** a web dashboard is built for the 2026-12-23 demo only, with the same display scope as the Android S1-21 demo scope: a chart of spending categories only, the credit label, and previous/next month arrows. It uses the same `GET /api/v1/dashboard` endpoint, and has no previous-month comparison, no transfers line and no month picker. See `docs/decisions/0027-web-demo-client.md`. Approved by owner, 2026-12-21, relayed by ceo: "Add ADR-0027, a short note in Spec 10 and Spec 04, the backlog rows and the ADR index row. Reviewer is Odelia. Do not merge."

### Acceptance criteria (slice 1)

- **AC-04.1** For the month-picker month, `GET` of the dashboard returns total income, total expenses, net cash flow (income minus expenses), and per-category totals, as integer agorot with currency `ILS`. Request: `GET /api/v1/dashboard?month=YYYY-MM` (ADR-0012); `month` is optional and defaults to the current month in `Asia/Jerusalem`; a malformed month returns HTTP 400 `VALIDATION_FAILED`. The response also holds the previous month's figures (AC-04.7) and the transfers total (AC-04.5).
- **AC-04.2** Month boundaries are calendar months in `Asia/Jerusalem`: a transaction dated the first or the last day of a month belongs to that month only.
- **AC-04.3** (ADR-0018) A transaction counts in the month of its `transactionDate` (no dashboard rule change); an imported installment row has its file's charge date as `transactionDate` (Mini-Spec 02 AC-02.24), so an installment counts in its billing month, not in its purchase month (AC-04.27). Totals reconcile: total expenses equals the sum of the expense-type categories' spending plus the uncategorized spending; total income equals the sum of the income-type categories' income plus the uncategorized income; and the sum of all amounts of the month's transactions equals net cash flow plus the transfers total (the signed sum of the transfer amounts).
- **AC-04.4** The `uncategorized` category appears in the category totals whenever it has transactions, in both directions, and is never hidden. Each side of `uncategorized` (spending: negative and zero amounts; income: positive amounts) is listed in the breakdowns only when that side has at least one transaction in the month, like every other category, and "never hidden" means it is never filtered out when it has transactions (owner decision 2026-12-11, relayed by ceo: "uncategorized: option (a). Keep the contract as it is: each side of uncategorized is listed only when it has a transaction that month, like every other category.").
- **AC-04.5** Transactions in the `transfers` category, positive or negative, are excluded from total income, total expenses, net cash flow, and the category totals regardless of the category's type, and are returned in a separate transfers total. Test: a month with one transfer of -500.00 ILS and one of +200.00 ILS changes no income, expense, or net figure and returns the transfers total (-30000 agorot, signed sum).
- **AC-04.6** A custom category (including an archived one that still has transactions in the month) appears in the category totals with the user's own name, and never in another user's dashboard.
- **AC-04.7** The previous-month comparison returns the previous month's values for income, expenses, and net and for each category, and a percentage change for income, expenses, and net, computed as (current − previous) ÷ previous (ADR-0012: percentage change per total). The percentage is marked not available (`null`, no division error, no `Infinity`) when the previous value is 0 **or below 0** (B4). Tests: previous 0, previous -5000 (for example a previous-month net of -5000 agorot), and previous 20000 with current 30000 (+50%).
- **AC-04.8** A month with no transactions returns zero totals and the app shows an empty state; a previous month with no data does not break the comparison.
- **AC-04.9** The result for the required ADR-0009 test dataset (income, expenses, a transfer, uncategorized rows in both directions, a custom category, and an empty previous month) equals the hand-computed expected totals stored with the test.
- **AC-04.10** Changing the month in the picker updates the totals, the category chart, and the comparison together.
- **AC-04.11** The dashboard shows one category chart (Vico) of the selected month's category totals plus the list of category totals (B8), and no chart over time. The chart renders in Hebrew (RTL: axis direction and legend order) and in English (LTR); amounts and dates use the active locale (`he-IL` / `en-IL`).
- **AC-04.12** After a category correction (Mini-Spec 08), the next dashboard request shows the changed category totals.
- **AC-04.13** The Android client displays the backend figures and computes no totals of its own.
- **AC-04.14** Refund netting (Q9; owner answer 2026-12-10 "Netting (decision 9)"; ADR-0016 §3): a positive amount in an expense-type category (system or custom) reduces that category's spending and total expenses. Input: category X (expense-type) with one transaction of -300.00 ILS and one of +100.00 ILS in the same month; result: X's spending is 20000 agorot and total expenses include 20000 agorot for X.
- **AC-04.15** A positive amount in an expense-type category is not counted as income: in the AC-04.14 input, total income does not include the +100.00 ILS, and net cash flow (income minus expenses) still equals the sum of all non-transfer amounts of the month.
- **AC-04.16** A category's spending can be negative: for an expense-type category whose positive amounts exceed its negative amounts in the month (for example only a +100.00 ILS refund), the response returns a negative spending value (-10000 agorot) for that category, not 0, and total expenses are reduced by that amount.
- **AC-04.17** The test dataset of AC-04.9 includes a refund (a positive amount in an expense-type category) and a month where a category's refunds exceed its purchases; its hand-computed expected totals follow the netting rule of AC-04.14 to AC-04.16.
- **AC-04.18** `uncategorized` is split by sign (ADR-0016 §3): a positive uncategorized amount counts as income, a negative one as spending. Test: uncategorized rows of +40.00 ILS and -70.00 ILS add 4000 agorot to total income and 7000 agorot to total expenses.
- **AC-04.19** Income-type categories: income of a category of type `income` (system or custom) is the sum of its amounts; a negative amount in an income-type category reduces income.
- **AC-04.20** Credit display (B2): when a category's spending is negative (AC-04.16), the API returns the negative number and the Android app shows its absolute value without a minus sign, with the label "Credit" in the English UI and "זיכוי" in the Hebrew UI (per language; owner decision 2026-12-10), in the list and in the chart. The chart accepts a negative value without error: the category appears in the chart marked as a credit and the screen does not crash (UI test with the AC-04.16 data).
- **AC-04.21** Total expenses below zero (B3): in a month whose refunds exceed all spending (for example only a +100.00 ILS refund in an expense-type category and nothing else), total expenses is -10000 agorot, net cash flow is +10000 agorot, and the app shows total expenses as an absolute value labeled "Credit" in the English UI and "זיכוי" in the Hebrew UI, with no minus sign. This case is part of the S1-14 test data and the expected values are hand-computed.
- **AC-04.22** Refund month (B5): a refund counts in the month of its own `transactionDate`, not in the month of the original purchase. Cross-month test: category X has a purchase of -300.00 ILS dated in month M-1 and a refund of +100.00 ILS dated in month M. Month M-1 shows X spending 30000 agorot (unchanged by the refund); month M shows X spending -10000 agorot (a credit); the comparison for month M uses 30000 as the previous value for X.
- **AC-04.23** (ADR-0018) Month picker (B10): the picker offers every month from the month of the user's earliest transaction (a zero-amount transaction counts as a transaction, AC-04.26; an installment row counts by its `transactionDate`, the billing month) through the current month, and no future month; a request for a month outside the picker range still returns a valid zero-total response (AC-04.8). The first month with data is provided by the backend (field defined in the contract), and the client computes nothing. Test: a user whose earliest transaction is in month M-3 is offered four months (M-3 to M); a user with no transactions is offered the current month only.
- **AC-04.24** Transfers line (B11): the dashboard shows the month's transfers total as its own line, separate from income, expenses, and net, in the Hebrew and the English UI; the line is shown with the value 0 when the month has no transfers.
- **AC-04.25** Accessibility (B9): the dashboard has no generated text summary of the chart data, and every UI element on the dashboard (month picker and its controls, totals, transfers line, chart, list rows, empty state, loading and error indicators) has a content description (TalkBack label) in the active language; an automated Android UI test or accessibility check fails when a dashboard element has none.

- **AC-04.26** (ADR-0018) Zero rows: a transaction with `amountMinor` 0 (for example a waived fee, Mini-Spec 02 AC-02.25) counts as a transaction everywhere: it moves the first month with data (AC-04.23), it appears in the transactions list as `0.00 ₪`, and it adds 0 to every total, so it changes no income, expense, net or transfers figure. A category whose transactions in the month add up to exactly 0 is listed in the category list but is not drawn in the chart; "listed but not drawn" applies only to such a category, and a category with no transactions that month is unchanged. A zero row in Uncategorized is counted on the spending side of the uncategorized split (AC-04.18). A zero value is never shown with the credit label of AC-04.20 (that label is only for a negative value). Test: a month whose only transaction is a 0.00 ILS row in an expense-type category returns zero totals, lists that category with 0, draws no bar for it, and shows no "Credit" / "זיכוי" label; for a user whose earliest transaction is such a row in month M-2, the picker offers M-2 to M.
- **AC-04.27** (ADR-0018) Installments in their billing month: category X has an installment row with purchase date (`purchaseDate`) in month M-1 and `transactionDate` (the charge date of its file) in month M, amount -100.00 ILS. Month M shows X spending 10000 agorot and month M-1 shows none of it; the comparison for month M uses the previous month's own figure for X. A regular purchase of month M-1 charged in month M still counts in month M-1 (it keeps its column A date).

### Decisions (slice 1)

All below: owner decision 2026-12-10: Accept all as written.

- The chart shows the selected month's spending only (expense-type categories and uncategorized spending); the list shows spending by category and income by category.
- The transfers total is the signed sum of the month's transfer amounts (negative when more money left than came in), so AC-04.3 reconciles.
- The previous-month comparison returns the previous month's category values, and the percentage change only for income, expenses, and net (not per category; ADR-0012: "percentage change per total").
- A user with no transactions is offered the current month only in the picker.
- The month picker takes the first month with data from the contract's first-month-with-data field (ADR-0012; the cto adds it to the contract in S1-05).

### Open questions for the owners (slice 1)

None. The six earlier questions are answered by the owner decisions of 2026-12-10:

1. ~~Refunds (apparent conflict).~~ **Resolved:** "Netting (decision 9)", refund counted in the month it is posted, negative category total shown as a credit (ADR-0016 §3; AC-04.14 to AC-04.17, AC-04.20 to AC-04.22). The system category types are in ADR-0016 §2 (Mini-Spec 03), and `uncategorized` splits by sign (AC-04.18).
2. ~~Category chart or list?~~ **Resolved (B8):** one simple Vico chart of this month's category totals plus the list; no chart over time (AC-04.11).
3. ~~Does the comparison cover per-category totals?~~ **Resolved by ADR-0012 (accepted with its 41 values):** the response holds the previous month's category totals and a percentage change per total (AC-04.7; percentage only for income, expenses, and net, see Decisions above).
4. ~~Text summary in slice 1?~~ **Resolved (B9):** no text summaries; every UI element has a content description (AC-04.25).
5. ~~Which months can the picker offer?~~ **Resolved (B10):** the first month with data through the current month, no future months (AC-04.23).
6. ~~Transfers total on screen?~~ **Resolved (B11):** yes, as its own line (AC-04.24).

### Open decisions of §6 resolved or deferred

See the marked list in §6 below.

---

## Long-term vision (text before the slice-1 decisions)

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

- ~~Which charting libraries will be used on Android (Kotlin) and on the web (React)?~~ **Resolved: Vico on Android (ADR-0011); Recharts on the web when it is built (ADR-0005).**
- ~~Should users be able to compare arbitrary custom periods?~~ **Resolved: no; current month vs previous month only, ADR-0009 and owner decision Q12. Week-over-week comes later.**
- ~~How should multiple currencies be displayed?~~ **Resolved for slice 1: ILS only, ADR-0006.** Multi-currency display remains open for later slices.
- ~~What is the default week start day and reporting time zone?~~ **Resolved: Sunday and `Asia/Jerusalem`, ADR-0006.** (Slice 1 has no week view.)