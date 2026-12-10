# ADR-0009 — Dashboard Calculation Rules

- **Status:** Accepted
- **Date:** 2026-12-01
- **Resolves:** Mini-Spec 04 §4 (transfers, refunds) and §6 (arbitrary period comparison; charting library is in ADR-0005)

## Decision
For a selected period (calendar month in `Asia/Jerusalem`, ADR-0006), using the sign convention of ADR-0006 (negative = money out, positive = money in):

- **Total income** = sum of **all positive amounts**, except category `transfers`.
- **Total expenses** = |sum of **all negative amounts**|, except category `transfers`.
- **Net cash flow** = total income − total expenses.
- **Refunds are not netted.** A refund (positive amount) counts as income, and the original purchase stays in expenses. Example: shoes −300 ₪ and a refund +100 ₪ in `shopping` → expenses 300 ₪, income 100 ₪, net −200 ₪.
  - *Amended by ADR-0016: refunds are netted against their category.*
- **Spending by category** = |sum of negative amounts| per category (system and custom, ADR-0010), except `transfers`.
- **Income by category** = sum of positive amounts per category, except `transfers`. Refunds therefore appear under the purchase's category on the income side; the UI labels positive amounts in an expense-type category as "refunds / credits".
- **`uncategorized`** is always shown in the breakdowns, never hidden.
- **`transfers`** are excluded from income and expenses and shown separately as a transfers total.
- **Comparison:** current month vs previous month only (week vs previous week later). The percentage change is shown as "not available" when the previous value is 0. Arbitrary custom-period comparisons are out of scope.
  - *Amended by ADR-0016: "not available" when the previous value is 0 or negative.*
- All figures are computed in the backend in integer minor units and returned ready for display.

## Consequences
- Simple and transparent: totals equal the raw sum of money in and money out.
- Known trade-off accepted by the team: months with refunds show both higher income and higher expenses than "net" spending. Can be revisited later with a new ADR.
- The same rules will be used by PDF reports (Mini-Spec 07).
- Required test dataset: income, expenses, a refund, a transfer, uncategorized rows in both directions, a custom category, and an empty previous month, with hand-computed expected totals.

## Alternatives considered
- Netting refunds against their category's spending — shows "real" spending per category; rejected by the team in favor of the simpler rule.
