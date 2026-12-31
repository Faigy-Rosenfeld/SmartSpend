package com.smartspend.app.ui.dashboard

import com.smartspend.app.api.model.CategoryAmount
import com.smartspend.app.api.model.DashboardChange
import com.smartspend.app.api.model.DashboardMonth
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.imports.formatIls
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.Collator
import java.util.Locale
import kotlin.math.abs

/** A money text. [credit] is true for a negative amount: [text] is then the absolute value, shown with "זיכוי". */
data class AmountText(val text: String, val credit: Boolean)

/** [previous] is the category's amount in the previous month's same breakdown, zero when it has none there. */
data class CategoryRow(
    val categoryId: String,
    val label: String,
    val amountMinor: Long,
    val amount: AmountText,
    val previous: AmountText = AmountText(formatIls(0), credit = false),
)

/** One total: its value, the previous month's, and the API's change (null: not available). */
data class TotalFigure<T>(val value: T, val previous: T, val change: String?)

data class MonthFigures(
    val month: String,
    val totalIncome: TotalFigure<String>,
    val totalExpenses: TotalFigure<AmountText>,
    val netCashFlow: TotalFigure<String>,
    val spending: List<CategoryRow>,
    val income: List<CategoryRow>,
    /** The API's signed total: a minus stays a minus and there is no "זיכוי". */
    val transfers: String,
) {
    val isEmpty: Boolean get() = spending.isEmpty() && income.isEmpty()

    /** The spending rows the chart draws: a zero row is listed but not drawn (AC-04.26). */
    val chartRows: List<CategoryRow> get() = spending.filter { it.amountMinor != 0L }
}

/** Spending only: a negative amount is a credit shown without a minus sign; zero is never a credit (AC-04.20, AC-04.21, AC-04.26). */
fun creditAware(amountMinor: Long): AmountText = AmountText(formatIls(abs(amountMinor)), credit = amountMinor < 0)

private fun plainAmount(amountMinor: Long): AmountText = AmountText(formatIls(amountMinor), credit = false)

/** The API's ratio (0.5 = +50%) as a signed whole percent, kept left to right; null stays null. */
fun percentText(ratio: Double?): String? {
    if (ratio == null) return null
    val percent = BigDecimal.valueOf(ratio).movePointRight(2).setScale(0, RoundingMode.HALF_UP).toBigInteger()
    val sign = if (percent.signum() > 0) "+" else ""
    return "\u200E$sign$percent%"
}

/** Largest absolute amount first, ties by category name in Hebrew collation (pm R1). */
fun sortedRows(
    amounts: List<CategoryAmount>,
    names: CategoryNames,
    toAmount: (Long) -> AmountText,
    previous: List<CategoryAmount> = emptyList(),
): List<CategoryRow> {
    val before = previous.associate { it.categoryId to it.amountMinor }
    val collator = Collator.getInstance(Locale.forLanguageTag("he-IL"))
    return amounts
        .map {
            val amount = toAmount(it.amountMinor)
            val last = toAmount(before[it.categoryId] ?: 0)
            CategoryRow(it.categoryId, names.label(it.categoryId), it.amountMinor, amount, last)
        }
        .sortedWith(
            compareByDescending<CategoryRow> { abs(it.amountMinor) }
                .thenComparator { a, b -> collator.compare(a.label, b.label) },
        )
}

/**
 * Spending and income stay separate lists; the app computes no totals or percentages. Rows are this month's only: a
 * category found only in [previous] is not listed.
 */
fun DashboardMonth.toFigures(names: CategoryNames, previous: DashboardMonth, change: DashboardChange): MonthFigures =
    MonthFigures(
        month = month,
        totalIncome = TotalFigure(
            formatIls(totalIncomeMinor),
            formatIls(previous.totalIncomeMinor),
            percentText(change.totalIncome),
        ),
        totalExpenses = TotalFigure(
            creditAware(totalExpensesMinor),
            creditAware(previous.totalExpensesMinor),
            percentText(change.totalExpenses),
        ),
        netCashFlow = TotalFigure(
            formatIls(netCashFlowMinor),
            formatIls(previous.netCashFlowMinor),
            percentText(change.netCashFlow),
        ),
        spending = sortedRows(spendingByCategory, names, ::creditAware, previous.spendingByCategory),
        income = sortedRows(incomeByCategory, names, ::plainAmount, previous.incomeByCategory),
        transfers = formatIls(transfersTotalMinor),
    )
