package com.smartspend.app.ui

import android.view.View
import androidx.activity.compose.setContent
import androidx.compose.runtime.Composable
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.CategoryList
import com.smartspend.app.api.model.Dashboard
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

/** Hebrew RTL Compose tests of the dashboard states and the Home entry (AC-04.1, .4, .8, .11, .20, .21, .23). */
@RunWith(RobolectricTestRunner::class)
class DashboardScreenTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private val nav = MonthNav(YearMonth.of(2026, 11), canPrevious = true, canNext = false)
    private val categories = ApiJson.decodeFromString<CategoryList>(DashboardFixtures.CATEGORIES).items
    private val month = ApiJson.decodeFromString<Dashboard>(DashboardFixtures.DASHBOARD).current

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

    private fun content(month: com.smartspend.app.api.model.DashboardMonth = this.month, nav: MonthNav = this.nav) =
        DashboardState.Content(month, categories, nav)

    private fun line(label: Int, value: String) = text("${string(label)}: $value")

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
        val groceries = text("${string(R.string.category_groceries)}: ${formatIls(20_000)}").performScrollTo()
        val shopping = text("${string(R.string.category_shopping)}: ${formatIls(5_000)}").performScrollTo()
        val custom = text("Synthetic pets: ${formatIls(50)}").performScrollTo()
        val top = { node: SemanticsNodeInteraction -> node.fetchSemanticsNode().boundsInRoot.top }
        assertTrue(top(groceries) < top(shopping))
        assertTrue(top(shopping) < top(custom))
        text("${string(R.string.category_income)}: ${formatIls(1_000_000)}").performScrollTo().assertIsDisplayed()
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
        text("${string(R.string.category_shopping)}: ${formatIls(3_690)} $credit").performScrollTo().assertIsDisplayed()
        line(R.string.dashboard_total_expenses, "${formatIls(3_690)} $credit").performScrollTo().assertIsDisplayed()
        assertTrue(!formatIls(3_690).contains("-"))
    }

    @Test
    fun aZeroAmountIsNeverACredit() {
        val zero = ApiJson.decodeFromString<Dashboard>(
            DashboardFixtures.DASHBOARD.replace("\"amountMinor\": 5000", "\"amountMinor\": 0"),
        ).current
        dashboard(content(zero))
        text("${string(R.string.category_shopping)}: ${formatIls(0)}").performScrollTo().assertIsDisplayed()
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
    fun theChartIsDrawnWhenEverySpendingAmountIsZero() {
        val zeros = ApiJson.decodeFromString<Dashboard>(
            DashboardFixtures.DASHBOARD
                .replace("\"amountMinor\": 5000", "\"amountMinor\": 0")
                .replace("\"amountMinor\": 20000", "\"amountMinor\": 0")
                .replace("\"amountMinor\": 50", "\"amountMinor\": 0"),
        ).current
        dashboard(content(zeros))
        description(R.string.dashboard_chart_description).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun anEmptyMonthShowsTheEmptyTextAndKeepsTheArrows() {
        dashboard(DashboardState.Empty(nav))
        description(R.string.dashboard_empty).assertIsDisplayed()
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
}
