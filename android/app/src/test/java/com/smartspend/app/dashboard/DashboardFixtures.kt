package com.smartspend.app.dashboard

/** Synthetic contract-shaped answers (ADR-0003): no real merchant, account or amount. */
object DashboardFixtures {
    const val CUSTOM_ID = "c_64b7f0a1c2d3e4f5a6b7c8d9"

    const val DASHBOARD = """
{
  "current": {
    "month": "2026-11", "currency": "ILS",
    "totalIncomeMinor": 1000000, "totalExpensesMinor": 25050, "netCashFlowMinor": 974950, "transfersTotalMinor": 0,
    "spendingByCategory": [
      {"categoryId": "shopping", "amountMinor": 5000},
      {"categoryId": "groceries", "amountMinor": 20000},
      {"categoryId": "$CUSTOM_ID", "amountMinor": 50}
    ],
    "incomeByCategory": [{"categoryId": "income", "amountMinor": 1000000}]
  },
  "previous": {
    "month": "2026-10", "currency": "ILS",
    "totalIncomeMinor": 0, "totalExpensesMinor": 0, "netCashFlowMinor": 0, "transfersTotalMinor": 0,
    "spendingByCategory": [], "incomeByCategory": []
  },
  "change": {"totalIncome": null, "totalExpenses": null, "netCashFlow": null},
  "firstMonth": "2026-09"
}"""

    const val EMPTY_DASHBOARD = """
{
  "current": {
    "month": "2026-12", "currency": "ILS",
    "totalIncomeMinor": 0, "totalExpensesMinor": 0, "netCashFlowMinor": 0, "transfersTotalMinor": 0,
    "spendingByCategory": [], "incomeByCategory": []
  },
  "previous": {
    "month": "2026-11", "currency": "ILS",
    "totalIncomeMinor": 0, "totalExpensesMinor": 0, "netCashFlowMinor": 0, "transfersTotalMinor": 0,
    "spendingByCategory": [], "incomeByCategory": []
  },
  "change": {"totalIncome": null, "totalExpenses": null, "netCashFlow": null},
  "firstMonth": null
}"""

    const val CATEGORIES = """
{
  "items": [
    {"id": "groceries", "kind": "system", "type": "expense", "archived": false, "color": "green"},
    {"id": "income", "kind": "system", "type": "income", "archived": false, "color": "green"},
    {"id": "$CUSTOM_ID", "kind": "custom", "type": "expense", "archived": false, "name": "Synthetic pets", "color": "teal"}
  ]
}"""
}
