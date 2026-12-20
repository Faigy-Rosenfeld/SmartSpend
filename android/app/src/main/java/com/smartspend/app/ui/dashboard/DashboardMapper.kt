package com.smartspend.app.ui.dashboard

import com.smartspend.app.api.model.CategoryAmount
import com.smartspend.app.api.model.DashboardMonth
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.imports.formatIls
import java.text.Collator
import java.util.Locale
import kotlin.math.abs

/** A money text. [credit] is true for a negative amount: [text] is then the absolute value, shown with "זיכוי". */
data class AmountText(val text: String, val credit: Boolean)

data class CategoryRow(val categoryId: String, val label: String, val amountMinor: Long, val amount: AmountText)

data class MonthFigures(
    val month: String,
    val totalIncome: String,
    val totalExpenses: AmountText,
    val netCashFlow: String,
    val spending: List<CategoryRow>,
    val income: List<CategoryRow>,
) {
    val isEmpty: Boolean get() = spending.isEmpty() && income.isEmpty()
}

/** Spending only: a negative amount is a credit shown without a minus sign; zero is never a credit (AC-04.20, AC-04.21, AC-04.26). */
fun creditAware(amountMinor: Long): AmountText = AmountText(formatIls(abs(amountMinor)), credit = amountMinor < 0)

private fun plainAmount(amountMinor: Long): AmountText = AmountText(formatIls(amountMinor), credit = false)

/** Largest absolute amount first, ties by category name in Hebrew collation (pm R1). */
fun sortedRows(
    amounts: List<CategoryAmount>,
    names: CategoryNames,
    toAmount: (Long) -> AmountText,
): List<CategoryRow> {
    val collator = Collator.getInstance(Locale.forLanguageTag("he-IL"))
    return amounts
        .map { CategoryRow(it.categoryId, names.label(it.categoryId), it.amountMinor, toAmount(it.amountMinor)) }
        .sortedWith(
            compareByDescending<CategoryRow> { abs(it.amountMinor) }
                .thenComparator { a, b -> collator.compare(a.label, b.label) },
        )
}

/** Spending and income stay separate lists; the app computes no totals. */
fun DashboardMonth.toFigures(names: CategoryNames): MonthFigures = MonthFigures(
    month = month,
    totalIncome = formatIls(totalIncomeMinor),
    totalExpenses = creditAware(totalExpensesMinor),
    netCashFlow = formatIls(netCashFlowMinor),
    spending = sortedRows(spendingByCategory, names, ::creditAware),
    income = sortedRows(incomeByCategory, names, ::plainAmount),
)
