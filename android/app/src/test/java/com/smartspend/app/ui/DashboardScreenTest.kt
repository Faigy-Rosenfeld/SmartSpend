package com.smartspend.app.ui

import android.view.View
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.unit.Density
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.CategoryAmount
import com.smartspend.app.api.model.CategoryList
import com.smartspend.app.api.model.Dashboard
import com.smartspend.app.api.model.DashboardChange
import com.smartspend.app.api.model.DashboardMonth
import com.smartspend.app.dashboard.DashboardFixtures
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.dashboard.DashboardContent
import com.smartspend.app.ui.dashboard.DashboardState
import com.smartspend.app.ui.dashboard.MonthNav
import com.smartspend.app.ui.dashboard.hebrewLabel
import com.smartspend.app.ui.home.HomeContent
import com.smartspend.app.ui.home.HomeUiState
import com.smartspend.app.ui.imports.formatIls
import com.smartspend.app.ui.theme.SmartSpendTheme
import java.time.YearMonth
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Hebrew RTL Compose tests of the dashboard states and the Home entry (AC-04.1, .4, .8, .11, .20, .21, .23, .24, .26). */
@RunWith(RobolectricTestRunner::class)
class DashboardScreenTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private val nav = MonthNav(YearMonth.of(2026, 11), canPrevious = true, canNext = false)
    private val categories = ApiJson.decodeFromString<CategoryList>(DashboardFixtures.CATEGORIES).items
    private val fixture = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD)
    private val month = fixture.current

    private fun string(id: Int) = composeRule.activity.getString(id)

    private fun description(id: Int): SemanticsNodeInteraction = composeRule.onNodeWithContentDescription(string(id))

    private fun text(text: String): SemanticsNodeInteraction = composeRule.onNodeWithContentDescription(text)

    private fun show(content: @Composable () -> Unit) {
        composeRule.activity.setContent { SmartSpendTheme { content() } }
        composeRule.waitForIdle()
    }

    private fun dashboard(
        state: DashboardState,
        onPrevious: () -> Unit = {},
        onNext: () -> Unit = {},
        onRetry: () -> Unit = {},
    ) = show { DashboardContent(state, onPrevious, onNext, onRetry, onBack = {}) }

    private fun content(
        month: DashboardMonth = this.month,
        nav: MonthNav = this.nav,
        previous: DashboardMonth = fixture.previous,
        change: DashboardChange = fixture.change,
    ) = DashboardState.Content(month, previous, change, categories, nav)

    private fun before(value: String) = composeRule.activity.getString(R.string.dashboard_previous_value, value)

    private fun change(percent: String?) = percent
        ?.let { composeRule.activity.getString(R.string.dashboard_change, it) }
        ?: string(R.string.dashboard_change_unavailable)

    private fun line(label: Int, value: String, previous: String = formatIls(0), percent: String? = null) =
        text("${string(label)}: $value, ${before(previous)}, ${change(percent)}")

    private fun row(name: String, amount: String, previous: String = formatIls(0)) =
        text("$name: $amount, ${before(previous)}")

    private fun transfers(minor: Long) = text("${string(R.string.dashboard_transfers)}: ${formatIls(minor)}")

    private fun absent(id: Int) = composeRule.onAllNodesWithContentDescription(string(id), substring = true)
        .assertCountEquals(0)

    @Test
    fun theTotalsAreShownAsTheApiReturnsThem() {
        dashboard(content())
        line(R.string.dashboard_total_income, formatIls(1_000_000)).performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_total_expenses, formatIls(25_050)).performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_net_cash_flow, formatIls(974_950)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun theMonthHeaderShowsTheHebrewMonthAndYear() {
        dashboard(content())
        val label = YearMonth.of(2026, 11).hebrewLabel()
        assertTrue(label, Regex("[\\u05D0-\\u05EA]+ 2026").matches(label))
        text(label).assertIsDisplayed()
    }

    @Test
    fun categoriesAreSortedLargestFirstWithCustomAndSystemNames() {
        dashboard(content())
        val groceries = row(string(R.string.category_groceries), formatIls(20_000)).performScrollTo()
        val shopping = row(string(R.string.category_shopping), formatIls(5_000)).performScrollTo()
        val custom = row("Synthetic pets", formatIls(50)).performScrollTo()
        val top = { node: SemanticsNodeInteraction -> node.fetchSemanticsNode().boundsInRoot.top }
        assertTrue(top(groceries) < top(shopping))
        assertTrue(top(shopping) < top(custom))
        row(string(R.string.category_income), formatIls(1_000_000)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun aNegativeCategoryAndNegativeTotalExpensesAreCreditsWithNoMinusSign() {
        val refund = ApiJson.decodeFromString<Dashboard>(
            DashboardFixtures.DASHBOARD
                .replace("\"amountMinor\": 5000", "\"amountMinor\": -3690")
                .replace("\"totalExpensesMinor\": 25050", "\"totalExpensesMinor\": -3690"),
        ).current
        dashboard(content(refund))
        val credit = string(R.string.dashboard_credit)
        row(string(R.string.category_shopping), "${formatIls(3_690)} $credit").performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_total_expenses, "${formatIls(3_690)} $credit").performScrollTo().assertIsDisplayed()
        assertTrue(!formatIls(3_690).contains("-"))
    }

    @Test
    fun aZeroAmountIsNeverACredit() {
        val zero = ApiJson.decodeFromString<Dashboard>(
            DashboardFixtures.DASHBOARD.replace("\"amountMinor\": 5000", "\"amountMinor\": 0"),
        ).current
        dashboard(content(zero))
        row(string(R.string.category_shopping), formatIls(0)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun theChartIsDrawnWithANegativeValueAndNoCrash() {
        val refund = ApiJson.decodeFromString<Dashboard>(
            DashboardFixtures.DASHBOARD.replace("\"amountMinor\": 5000", "\"amountMinor\": -3690"),
        ).current
        dashboard(content(refund))
        description(R.string.dashboard_chart_description).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun aMonthWhoseOnlyRowIsZeroListsItWithNoChartAndNoCreditLabel() {
        val zero = month.copy(
            totalIncomeMinor = 0,
            totalExpensesMinor = 0,
            netCashFlowMinor = 0,
            spendingByCategory = listOf(CategoryAmount("groceries", 0)),
            incomeByCategory = emptyList(),
        )
        dashboard(content(zero))

        line(R.string.dashboard_total_expenses, formatIls(0)).performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_total_income, formatIls(0)).performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_net_cash_flow, formatIls(0)).performScrollTo().assertIsDisplayed()
        row(string(R.string.category_groceries), formatIls(0)).performScrollTo().assertIsDisplayed()
        absent(R.string.dashboard_chart_description)
        absent(R.string.dashboard_credit)
        absent(R.string.dashboard_empty)
    }

    @Test
    fun theTransfersLineShowsTheSignedTotalOfTheApi() {
        dashboard(content(month.copy(transfersTotalMinor = -30_000)))
        transfers(-30_000).performScrollTo().assertIsDisplayed()
        assertTrue(formatIls(-30_000).contains("-"))
        absent(R.string.dashboard_credit)
    }

    @Test
    fun aMonthWithoutTransfersShowsTheTransfersLineWithZero() {
        dashboard(content())
        transfers(0).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun aMonthWithOnlyTransfersShowsTheLineAndNoEmptyTextChartOrSections() {
        val only = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.EMPTY_DASHBOARD).current
            .copy(transfersTotalMinor = -30_000)
        dashboard(content(only))

        transfers(-30_000).performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_total_expenses, formatIls(0)).performScrollTo().assertIsDisplayed()
        absent(R.string.dashboard_empty)
        absent(R.string.dashboard_chart_description)
        absent(R.string.dashboard_spending_title)
        absent(R.string.dashboard_income_title)
    }

    /** A 360 dp phone at double font size. Native graphics, so that text has real widths. */
    @Test
    @Config(qualifiers = "w360dp-h800dp")
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun atDoubleFontSizeThePreviousAmountHasItsOwnLineAndTheNameKeepsItsRoom() {
        show {
            val density = LocalDensity.current.density
            CompositionLocalProvider(LocalDensity provides Density(density, fontScale = 2f)) {
                DashboardContent(content(), {}, {}, {}, onBack = {})
            }
        }
        val name = string(R.string.category_groceries)
        val rowNode = row(name, formatIls(20_000)).performScrollTo().fetchSemanticsNode()
        val inRow = hasAnyAncestor(hasContentDescription(name, substring = true))
        fun part(text: String) = composeRule.onNode(hasText(text) and inRow, useUnmergedTree = true)
            .fetchSemanticsNode().boundsInRoot

        val label = part(name)
        val amount = part(formatIls(20_000))
        val previous = part(before(formatIls(0)))

        assertTrue("name ${label.width} of ${rowNode.size.width}", label.width >= rowNode.size.width / 2f)
        assertTrue(previous.top >= maxOf(label.bottom, amount.bottom))
        assertEquals(rowNode.size.width.toFloat(), previous.width, 1f)
    }

    @Test
    fun anEmptyMonthShowsTheEmptyTextAndKeepsTheArrows() {
        dashboard(DashboardState.Empty(nav))
        description(R.string.dashboard_empty).assertIsDisplayed()
        transfers(0).assertIsDisplayed()
        description(R.string.dashboard_previous_month).assertIsEnabled()
    }

    @Test
    fun loadingShowsTheIndicator() {
        dashboard(DashboardState.Loading())
        description(R.string.loading_description).assertIsDisplayed()
    }

    @Test
    fun loadingAMonthKeepsTheHeaderAndDisabledArrowsAboveTheIndicator() {
        val loading = YearMonth.of(2026, 10)
        dashboard(DashboardState.Loading(loading))
        text(loading.hebrewLabel()).assertIsDisplayed()
        description(R.string.dashboard_previous_month).assertIsDisplayed().assertIsNotEnabled()
        description(R.string.dashboard_next_month).assertIsDisplayed().assertIsNotEnabled()
        description(R.string.loading_description).assertIsDisplayed()
    }

    @Test
    fun anErrorShowsHebrewTextAndRetryCallsBack() {
        var retries = 0
        dashboard(DashboardState.Error(UiText(R.string.error_network), nav = null), onRetry = { retries++ })
        description(R.string.error_network).assertIsDisplayed()
        description(R.string.retry_button).performClick()
        assertEquals(1, retries)
    }

    @Test
    fun theArrowsFollowTheBoundsAndCallBack() {
        var previous = 0
        var next = 0
        dashboard(content(), onPrevious = { previous++ }, onNext = { next++ })
        description(R.string.dashboard_previous_month).assertIsEnabled().performClick()
        description(R.string.dashboard_next_month).assertIsNotEnabled()
        assertEquals(1, previous)
        assertEquals(0, next)
    }

    @Test
    fun thePreviousArrowIsDisabledAtTheFirstMonthAndTheNextOneWorksBefore() {
        var next = 0
        dashboard(content(nav = nav.copy(canPrevious = false, canNext = true)), onNext = { next++ })
        description(R.string.dashboard_previous_month).assertIsNotEnabled()
        description(R.string.dashboard_next_month).assertIsEnabled().performClick()
        assertEquals(1, next)
    }

    @Test
    fun theScreenIsHebrewRightToLeft() {
        dashboard(content())
        description(R.string.dashboard_title).assertIsDisplayed()
        assertEquals(View.LAYOUT_DIRECTION_RTL, composeRule.activity.resources.configuration.layoutDirection)
    }

    @Test
    fun theBackArrowReplacesTheTextButtonAndCallsBack() {
        var backed = 0
        show { DashboardContent(content(), {}, {}, {}, onBack = { backed++ }) }
        description(R.string.back_button).assertIsDisplayed().performClick()
        assertEquals(1, backed)
        composeRule.onAllNodesWithText(string(R.string.back_button)).assertCountEquals(0)
    }

    @Test
    fun homeOffersTheDashboardButton() {
        var opened = 0
        show { HomeContent(HomeUiState(), onLogout = {}, onDashboard = { opened++ }) }
        description(R.string.dashboard_button).assertIsDisplayed().performClick()
        assertEquals(1, opened)
    }

    @Test
    fun eachTotalShowsThePreviousMonthAndTheChangeAndDescribesBoth() {
        val previous = fixture.previous.copy(
            totalIncomeMinor = 20_000,
            totalExpensesMinor = -5_000,
            netCashFlowMinor = -5_000,
        )
        dashboard(content(previous = previous, change = DashboardChange(0.5, null, -0.2)))
        val credit = "${formatIls(5_000)} ${string(R.string.dashboard_credit)}"

        line(R.string.dashboard_total_income, formatIls(1_000_000), formatIls(20_000), "\u200E+50%")
            .performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_total_expenses, formatIls(25_050), credit).performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_net_cash_flow, formatIls(974_950), formatIls(-5_000), "\u200E-20%")
            .performScrollTo().assertIsDisplayed()
    }

    @Test
    fun aRowShowsItsPreviousAmountAndAPreviousOnlyCategoryIsNotListed() {
        val previous = fixture.previous.copy(
            spendingByCategory = listOf(CategoryAmount("groceries", -700), CategoryAmount("health", 9_999)),
        )
        dashboard(content(previous = previous))
        val credit = "${formatIls(700)} ${string(R.string.dashboard_credit)}"

        row(string(R.string.category_groceries), formatIls(20_000), credit).performScrollTo().assertIsDisplayed()
        row(string(R.string.category_shopping), formatIls(5_000)).performScrollTo().assertIsDisplayed()
        composeRule.onAllNodesWithContentDescription(string(R.string.category_health), substring = true)
            .assertCountEquals(0)
    }

    /** Native graphics: the default legacy mode gives every character a width of one pixel. */
    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun theIncomeAndNetCardsStackWhenTheirTextDoesNotFitHalfTheWidth() {
        val large = 99_999_999_999
        dashboard(content(previous = fixture.previous.copy(totalIncomeMinor = large, netCashFlowMinor = large)))

        val income = line(R.string.dashboard_total_income, formatIls(1_000_000), formatIls(large))
        val net = line(R.string.dashboard_net_cash_flow, formatIls(974_950), formatIls(large))
        assertTrue(income.fetchSemanticsNode().boundsInRoot.bottom < net.fetchSemanticsNode().positionInRoot.y)
    }
}
