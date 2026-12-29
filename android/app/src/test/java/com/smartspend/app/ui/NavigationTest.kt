package com.smartspend.app.ui

import androidx.activity.compose.setContent
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.navigation.NavHostController
import androidx.navigation.compose.rememberNavController
import com.smartspend.app.MainActivity
import com.smartspend.app.R
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.ui.navigation.AppNavHost
import com.smartspend.app.ui.navigation.Routes
import com.smartspend.app.ui.navigation.SessionViewModel
import com.smartspend.app.ui.navigation.navigateFromBar
import com.smartspend.app.ui.theme.SmartSpendTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** AC-01.11, AC-01.12, AC-01.1: the host follows the session; a stored token opens the home screen with no call. */
@RunWith(RobolectricTestRunner::class)
class NavigationTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private lateinit var navController: NavHostController

    private fun launch(session: SessionManager) {
        val sessionViewModel = SessionViewModel(session)
        composeRule.activity.setContent {
            navController = rememberNavController()
            SmartSpendTheme { AppNavHost(navController, sessionViewModel = sessionViewModel) }
        }
        composeRule.waitForIdle()
    }

    private fun route() = navController.currentBackStackEntry?.destination?.route

    private fun description(id: Int) = composeRule.onNodeWithContentDescription(composeRule.activity.getString(id))

    @Test
    fun noStoredTokenStartsOnTheSignInScreen() {
        launch(SessionManager(InMemorySessionStore()))
        assertEquals(Routes.LOGIN, route())
    }

    @Test
    fun aStoredTokenStartsOnTheHomeScreenWithoutAnySignIn() {
        launch(SessionManager(InMemorySessionStore("synthetic-token-1")))
        assertEquals(Routes.HOME, route())
        description(R.string.logout_button).assertIsDisplayed()
    }

    @Test
    fun theLinksSwitchBetweenSignInAndRegister() {
        launch(SessionManager(InMemorySessionStore()))
        description(R.string.go_to_register).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.REGISTER, route())
        description(R.string.go_to_login).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.LOGIN, route())
    }

    @Test
    fun signingInMovesToHomeAndAnExpiredSessionReturnsToSignIn() {
        val session = SessionManager(InMemorySessionStore())
        launch(session)
        session.signIn("synthetic-token-1")
        composeRule.waitForIdle()
        assertEquals(Routes.HOME, route())
        session.expire()
        composeRule.waitForIdle()
        assertEquals(Routes.LOGIN, route())
        description(R.string.login_title).assertIsDisplayed()
    }

    @Test
    fun loggingOutFromTheRegisterFlowIsNotNeededButSignInFromRegisterLeavesIt() {
        val session = SessionManager(InMemorySessionStore())
        launch(session)
        description(R.string.go_to_register).performClick()
        composeRule.waitForIdle()
        session.signIn("synthetic-token-1")
        composeRule.waitForIdle()
        assertEquals(Routes.HOME, route())
        session.signOut()
        composeRule.waitForIdle()
        assertEquals(Routes.LOGIN, route())
    }

    @Test
    fun theHomeButtonsOpenTheImportFlowAndTheHistoryAndAnExpiredSessionLeavesThem() {
        val session = SessionManager(InMemorySessionStore("synthetic-token-1"))
        launch(session)
        description(R.string.import_button).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.IMPORT, route())
        description(R.string.import_title).assertIsDisplayed()
        composeRule.runOnUiThread { navController.popBackStack() }
        composeRule.waitForIdle()
        description(R.string.history_button).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.HISTORY, route())
        description(R.string.history_title).assertIsDisplayed()
        session.expire()
        composeRule.waitForIdle()
        assertEquals(Routes.LOGIN, route())
    }

    @Test
    fun theHomeCategoriesEntryOpensTheCategoriesScreenAndBackReturnsToHome() {
        launch(SessionManager(InMemorySessionStore("synthetic-token-1")))
        description(R.string.categories_button).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.CATEGORIES, route())
        description(R.string.categories_title).assertIsDisplayed()
        description(R.string.back_button).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.HOME, route())
    }

    @Test
    fun theHomeTransactionsButtonOpensTheListAndAnExpiredSessionReturnsToSignIn() {
        val session = SessionManager(InMemorySessionStore("synthetic-token-1"))
        launch(session)
        description(R.string.transactions_button).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.TRANSACTIONS, route())
        description(R.string.transactions_title).assertIsDisplayed()
        description(R.string.back_button).performClick()
        composeRule.waitForIdle()
        assertEquals(Routes.HOME, route())
        description(R.string.transactions_button).performClick()
        composeRule.waitForIdle()
        session.expire()
        composeRule.waitForIdle()
        assertEquals(Routes.LOGIN, route())
    }

    @Test
    fun theBarOpensTheExistingRoutesAndSystemBackReturnsToHomeThenLeaves() {
        launch(SessionManager(InMemorySessionStore("synthetic-token-1")))
        composeRule.runOnUiThread { navController.navigateFromBar(Routes.DASHBOARD) }
        composeRule.waitForIdle()
        composeRule.runOnUiThread { navController.navigateFromBar(Routes.HISTORY) }
        composeRule.waitForIdle()
        assertEquals(Routes.HISTORY, route())
        composeRule.runOnUiThread { navController.navigateFromBar(Routes.IMPORT) }
        composeRule.waitForIdle()
        assertEquals(Routes.IMPORT, route())
        composeRule.runOnUiThread { navController.popBackStack() }
        composeRule.waitForIdle()
        assertEquals(Routes.HISTORY, route())
        composeRule.runOnUiThread { navController.popBackStack() }
        composeRule.waitForIdle()
        assertEquals(Routes.HOME, route())
    }
}
