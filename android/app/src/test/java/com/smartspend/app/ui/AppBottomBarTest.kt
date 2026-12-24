package com.smartspend.app.ui

import androidx.activity.compose.setContent
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.navigation.compose.rememberNavController
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.ui.navigation.Routes
import com.smartspend.app.ui.theme.SmartSpendTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AppBottomBarTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private val clicked = mutableListOf<String>()

    private fun show(current: String?) {
        composeRule.activity.setContent { SmartSpendTheme { AppBottomBar(current) { clicked += it } } }
        composeRule.waitForIdle()
    }

    private fun label(id: Int) = composeRule.activity.getString(id)

    @Test
    fun hasHomeDashboardImportAndHistoryItemsWithLabelsInThatOrder() {
        show(Routes.HOME)
        assertEquals(
            listOf(Routes.HOME, Routes.DASHBOARD, Routes.IMPORT, Routes.HISTORY),
            BAR_ITEMS.map { it.route },
        )
        listOf(R.string.nav_home, R.string.dashboard_button, R.string.import_button, R.string.history_button)
            .forEach { composeRule.onAllNodesWithText(label(it)).assertCountEquals(1) }
    }

    @Test
    fun onlyTheCurrentPageIsHighlighted() {
        show(Routes.DASHBOARD)
        composeRule.onNodeWithText(label(R.string.dashboard_button)).assertIsSelected()
        composeRule.onNodeWithText(label(R.string.nav_home)).assertIsNotSelected()
        composeRule.onNodeWithText(label(R.string.history_button)).assertIsNotSelected()
    }

    @Test
    fun clickingAnItemReportsItsExistingRoute() {
        show(Routes.HOME)
        composeRule.onNodeWithText(label(R.string.import_button)).performClick()
        composeRule.onNodeWithText(label(R.string.history_button)).performClick()
        assertEquals(listOf(Routes.IMPORT, Routes.HISTORY), clicked)
    }

    @Test
    fun theBarIsShownOnlyOnHomeDashboardAndHistory() {
        assertEquals(setOf(Routes.HOME, Routes.DASHBOARD, Routes.HISTORY), Routes.WITH_BOTTOM_BAR)
    }

    @Test
    fun theBarIsNotShownOnTheLoginScreen() {
        composeRule.activity.setContent { SmartSpendApp(rememberNavController()) }
        composeRule.waitForIdle()
        composeRule.onAllNodesWithContentDescription(label(R.string.bottom_bar_description)).assertCountEquals(0)
    }
}
