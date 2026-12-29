package com.smartspend.app

import android.view.View
import androidx.activity.compose.setContent
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onRoot
import androidx.navigation.NavHostController
import androidx.navigation.compose.rememberNavController
import com.smartspend.app.ui.SmartSpendApp
import com.smartspend.app.ui.navigation.Routes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
class AppShellTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private fun string(id: Int) = composeRule.activity.getString(id)

    private val loginDescription get() = string(R.string.login_title)
    private val topBarDescription get() = string(R.string.top_bar_description)

    private fun bounds(description: String) =
        composeRule.onNodeWithContentDescription(description).fetchSemanticsNode().boundsInRoot

    @Test
    fun launchesOnTheLoginRouteWhenSignedOut() {
        lateinit var navController: NavHostController
        composeRule.activity.setContent {
            navController = rememberNavController()
            SmartSpendApp(navController)
        }
        composeRule.waitForIdle()
        assertEquals(Routes.LOGIN, navController.currentBackStackEntry?.destination?.route)
        composeRule.onNodeWithContentDescription(loginDescription).assertIsDisplayed()
    }

    @Test
    fun topBarTitleIsTheAppNameAndTheLoginScreenIsShownToo() {
        composeRule.onNodeWithContentDescription(topBarDescription).assertIsDisplayed()
        composeRule.appNameUnder(topBarDescription).assertIsDisplayed()
        assertEquals("SmartSpend", string(R.string.app_name))
    }

    @Test
    fun theLoginTopBarHasNoBackArrowButtonsOrMenu() {
        composeRule.onAllNodes(hasClickAction() and hasAnyAncestor(hasContentDescription(topBarDescription)))
            .assertCountEquals(0)
        composeRule.onAllNodesWithContentDescription(string(R.string.back_button)).assertCountEquals(0)
    }

    @Test
    fun onlyTheScreensWithTheirOwnTopBarAreLeftOutOfTheShellBar() {
        assertEquals(
            setOf(
                Routes.IMPORT,
                Routes.HISTORY,
                Routes.DASHBOARD,
                Routes.HISTORY_DETAIL,
                Routes.CATEGORIES,
                Routes.TRANSACTIONS,
            ),
            Routes.WITH_OWN_TOP_BAR,
        )
    }

    @Test
    fun descriptionsAreNotEmptyAndAreHebrew() {
        val hebrewLetter = Regex("[\\u05D0-\\u05EA]")
        listOf(loginDescription, topBarDescription).forEach {
            assertTrue(it.isNotEmpty() && hebrewLetter.containsMatchIn(it))
            composeRule.onNodeWithContentDescription(it).assertIsDisplayed()
        }
    }

    @Test
    fun loginContentStartsBelowTheTopBar() {
        assertTrue(bounds(loginDescription).top >= bounds(topBarDescription).bottom)
    }

    @Test
    @Config(qualifiers = "fr")
    fun phoneInFrenchShowsTopBarTitleOnTheRight() = assertRightToLeftWithTitleOnTheRight()

    @Test
    @Config(qualifiers = "he")
    fun phoneInHebrewShowsTopBarTitleOnTheRight() = assertRightToLeftWithTitleOnTheRight()

    private fun assertRightToLeftWithTitleOnTheRight() {
        assertEquals(View.LAYOUT_DIRECTION_RTL, composeRule.activity.resources.configuration.layoutDirection)
        val rootWidth = composeRule.onRoot().fetchSemanticsNode().boundsInRoot.width
        val title = composeRule.appNameUnder(topBarDescription).fetchSemanticsNode().boundsInRoot
        assertTrue(title.left >= rootWidth / 2)
    }

    @Test
    @Config(qualifiers = "night")
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun scaffoldBackgroundIsAdr0028DarkInNight() = assertEquals(Color(0xFF030D0A), scaffoldBackground())

    @Test
    @Config(qualifiers = "notnight")
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun scaffoldBackgroundIsAdr0028LightInDay() = assertEquals(Color(0xFFF7F8F7), scaffoldBackground())

    /** A pixel in the bottom end corner: no text and no top bar there, only the scaffold's own background. */
    private fun scaffoldBackground(): Color {
        val image = composeRule.onRoot().captureToImage().toPixelMap()
        return image[2, image.height - 2]
    }
}
