package com.smartspend.app.ui.dashboard

import com.smartspend.app.R
import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryAmount
import com.smartspend.app.api.model.CategoryList
import com.smartspend.app.api.model.Dashboard
import com.smartspend.app.api.model.DashboardChange
import com.smartspend.app.api.model.DashboardMonth
import com.smartspend.app.dashboard.DashboardFixtures
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.imports.formatIls
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Pure mapping from the generated models to display values. Synthetic data only. */
class DashboardMapperTest {
    private val categories: List<Category> = ApiJson.decodeFromString<CategoryList>(DashboardFixtures.CATEGORIES).items
    private val names = CategoryNames(categories) { "res:$it" }

    private fun amount(id: String, minor: Long) = CategoryAmount(id, minor)

    /** This month against the fixture's previous month, which holds no data. */
    private fun DashboardMonth.toFigures(names: CategoryNames): MonthFigures {
        val fixture = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD)
        return toFigures(names, fixture.previous, fixture.change)
    }

    @Test
    fun agorotAreShekelsInTheHebrewLocaleFormat() {
        val dashboard = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD)

        val figures = dashboard.current.toFigures(names)

        assertEquals("‎₪10000.00", figures.totalIncome.value)
        assertEquals(AmountText("‎₪250.50", credit = false), figures.totalExpenses.value)
        assertEquals("‎₪9749.50", figures.netCashFlow.value)
        assertEquals("2026-11", figures.month)
        assertFalse(figures.isEmpty)
    }

    @Test
    fun aNegativeAmountIsAnAbsoluteValueCreditWithNoMinusSign() {
        assertEquals(AmountText("‎₪36.90", credit = true), creditAware(-3690))
        assertFalse(creditAware(-3690).text.contains("-"))
    }

    @Test
    fun zeroAndPositiveAreNeverCredits() {
        assertEquals(AmountText("‎₪0.00", credit = false), creditAware(0))
        assertEquals(AmountText("‎₪0.05", credit = false), creditAware(5))
    }

    @Test
    fun negativeTotalExpensesAreACredit() {
        val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current
            .copy(totalExpensesMinor = -1200)

        assertEquals(AmountText("‎₪12.00", credit = true), month.toFigures(names).totalExpenses.value)
    }

    @Test
    fun rowsAreSortedByAbsoluteAmountLargestFirst() {
        val rows = sortedRows(
            listOf(amount("shopping", 300), amount("groceries", -900), amount("health", 0), amount("fees", 500)),
            names,
            ::creditAware,
        )

        assertEquals(listOf("groceries", "fees", "shopping", "health"), rows.map { it.categoryId })
        assertTrue(rows.first().amount.credit)
        assertFalse(rows.last().amount.credit)
    }

    @Test
    fun tiesAreBrokenByTheHebrewNameNotTheKey() {
        val hebrew = CategoryNames(emptyList()) { id ->
            mapOf(
                R.string.category_groceries to "סופר ומכולת",
                R.string.category_health to "בריאות",
                R.string.category_shopping to "קניות",
            ).getValue(id)
        }

        val rows = sortedRows(
            listOf(amount("shopping", 100), amount("groceries", 100), amount("health", 100)),
            hebrew,
            ::creditAware,
        )

        assertEquals(listOf("health", "groceries", "shopping"), rows.map { it.categoryId })
    }

    @Test
    fun scrambledSpendingComesOutSortedAndIncomeStaysSeparate() {
        val figures = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current.toFigures(names)

        val ids = figures.spending.map { it.categoryId }
        assertEquals(listOf("groceries", "shopping", DashboardFixtures.CUSTOM_ID), ids)
        assertEquals(listOf("income"), figures.income.map { it.categoryId })
    }

    @Test
    fun anEmptyMonthHasNoRows() {
        val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.EMPTY_DASHBOARD).current

        assertTrue(month.toFigures(names).isEmpty)
    }

    @Test
    fun aCustomCategoryUsesItsOwnName() {
        assertEquals("Synthetic pets", names.label(DashboardFixtures.CUSTOM_ID))
    }

    @Test
    fun aSystemCategoryUsesItsStringResource() {
        assertEquals("res:${R.string.category_groceries}", names.label("groceries"))
        assertEquals("res:${R.string.category_uncategorized}", names.label("uncategorized"))
    }

    @Test
    fun anyOtherIdUsesTheGenericLabel() {
        val generic = "res:${R.string.category_unknown}"

        assertEquals(generic, names.label("c_unknown_to_this_user"))
        assertEquals(generic, names.label("a_future_system_key"))
    }

    @Test
    fun anIncomeRowKeepsItsSignAndIsNeverACredit() {
        val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current
            .copy(incomeByCategory = listOf(amount("income", -5000)))

        val row = month.toFigures(names).income.single()

        assertEquals(AmountText(formatIls(-5000), credit = false), row.amount)
        assertTrue(row.amount.text.contains("-"))
    }

    @Test
    fun aSpendingRowOfMinusTenThousandAgorotIsACreditWithNoMinus() {
        val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current
            .copy(spendingByCategory = listOf(amount("groceries", -10000)))

        val row = month.toFigures(names).spending.single()

        assertEquals(AmountText(formatIls(10000), credit = true), row.amount)
        assertFalse(row.amount.text.contains("-"))
    }

    @Test
    fun uncategorizedInBothListsKeepsBothRowsLabeledUncategorized() {
        val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current
            .copy(
                spendingByCategory = listOf(amount("uncategorized", 700)),
                incomeByCategory = listOf(amount("uncategorized", 900)),
            )

        val figures = month.toFigures(names)
        val label = "res:${R.string.category_uncategorized}"

        assertEquals(listOf(label), figures.spending.map { it.label })
        assertEquals(listOf(label), figures.income.map { it.label })
        assertEquals(700L, figures.spending.single().amountMinor)
        assertEquals(900L, figures.income.single().amountMinor)
    }

    @Test
    fun aZeroRowIsListedButNotDrawnAndTheHighestColumnIsAmongTheDrawnOnes() {
        val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current
            .copy(spendingByCategory = listOf(amount("shopping", -900), amount("health", 0), amount("fees", -100)))

        val figures = month.toFigures(names)

        assertEquals(listOf("shopping", "fees", "health"), figures.spending.map { it.categoryId })
        assertEquals(listOf("shopping", "fees"), figures.chartRows.map { it.categoryId })
        // With the zero row still in the list it would be the highest value and take the highlight.
        assertEquals(1, highestColumnIndex(figures.chartRows))
    }

    @Test
    fun theTransfersTotalKeepsItsSign() {
        val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current

        assertEquals(formatIls(0), month.toFigures(names).transfers)
        assertEquals(formatIls(-30_000), month.copy(transfersTotalMinor = -30_000).toFigures(names).transfers)
    }

    @Test
    fun theApiRatioIsASignedWholePercentAndNullStaysNotAvailable() {
        assertEquals("\u200E+50%", percentText(0.5))
        assertEquals("\u200E-20%", percentText(-0.2))
        assertEquals("\u200E+29%", percentText(0.285))
        assertEquals("\u200E-13%", percentText(-0.125))
        assertEquals("\u200E0%", percentText(0.0))
        assertEquals("\u200E0%", percentText(-0.004))
        assertEquals("\u200E0%", percentText(0.004))
        assertEquals("\u200E+1200%", percentText(12.0))
        assertEquals(null, percentText(null))
    }

    @Test
    fun previousValuesAndChangesComeFromTheApiForEachTotal() {
        val dashboard = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD)
        val previous = dashboard.previous.copy(
            totalIncomeMinor = 0,
            totalExpensesMinor = -5000,
            netCashFlowMinor = -5000,
        )

        // The ratio disagrees with the amounts on purpose: the app shows what the API says.
        val figures = dashboard.current.toFigures(names, previous, DashboardChange(null, null, 0.5))

        assertEquals(TotalFigure(formatIls(1_000_000), formatIls(0), null), figures.totalIncome)
        assertEquals(AmountText(formatIls(5000), credit = true), figures.totalExpenses.previous)
        assertEquals(null, figures.totalExpenses.change)
        assertEquals(formatIls(-5000), figures.netCashFlow.previous)
        assertEquals("\u200E+50%", figures.netCashFlow.change)
    }

    @Test
    fun aRowTakesThePreviousAmountOfItsCategoryInTheSameBreakdownOnly() {
        val dashboard = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD)
        val month = dashboard.current.copy(
            spendingByCategory = listOf(amount("groceries", 200), amount("shopping", 100), amount("uncategorized", 50)),
            incomeByCategory = listOf(amount("uncategorized", 900)),
        )
        val previous = dashboard.previous.copy(
            spendingByCategory = listOf(amount("groceries", -700), amount("health", 9999)),
            incomeByCategory = listOf(amount("uncategorized", 300), amount("shopping", 400)),
        )

        val figures = month.toFigures(names, previous, dashboard.change)

        val none = AmountText(formatIls(0), credit = false)
        assertEquals(listOf("groceries", "shopping", "uncategorized"), figures.spending.map { it.categoryId })
        assertEquals(
            listOf(AmountText(formatIls(700), credit = true), none, none),
            figures.spending.map { it.previous },
        )
        assertEquals(AmountText(formatIls(300), credit = false), figures.income.single().previous)
    }
}
