package com.smartspend.app

import android.view.View
import androidx.activity.compose.setContent
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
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

    private val homeDescription get() = string(R.string.main_screen_description)
    private val topBarDescription get() = string(R.string.top_bar_description)

    private fun bounds(description: String) =
        composeRule.onNodeWithContentDescription(description).fetchSemanticsNode().boundsInRoot

    @Test
    fun launchesOnTheHomeRouteWithoutUserAction() {
        lateinit var navController: NavHostController
        composeRule.activity.setContent {
            navController = rememberNavController()
            SmartSpendApp(navController)
        }
        composeRule.waitForIdle()
        assertEquals(Routes.HOME, navController.currentBackStackEntry?.destination?.route)
        composeRule.onNodeWithContentDescription(homeDescription).assertIsDisplayed()
    }

    @Test
    fun topBarTitleIsTheAppNameAndHomeContentIsShownToo() {
        composeRule.onNodeWithContentDescription(topBarDescription).assertIsDisplayed()
        composeRule.appNameUnder(topBarDescription).assertIsDisplayed()
        composeRule.appNameUnder(homeDescription).assertIsDisplayed()
        assertEquals(string(R.string.app_name), "SmartSpend")
    }

    @Test
    fun topBarAndHomeHaveNoButtonsOrMenu() {
        composeRule.onAllNodes(hasClickAction()).assertCountEquals(0)
    }

    @Test
    fun descriptionsAreNotEmptyAndAreHebrew() {
        val hebrewLetter = Regex("[\\u05D0-\\u05EA]")
        listOf(homeDescription, topBarDescription).forEach {
            assertTrue(it.isNotEmpty() && hebrewLetter.containsMatchIn(it))
            composeRule.onNodeWithContentDescription(it).assertIsDisplayed()
        }
    }

    @Test
    fun homeContentStartsBelowTheTopBar() {
        assertTrue(bounds(homeDescription).top >= bounds(topBarDescription).bottom)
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
    fun scaffoldBackgroundIsStandardDarkInNight() = assertEquals(darkColorScheme().background, scaffoldBackground())

    @Test
    @Config(qualifiers = "notnight")
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    fun scaffoldBackgroundIsStandardLightInDay() = assertEquals(lightColorScheme().background, scaffoldBackground())

    /** A pixel in the bottom start corner: no text and no top bar there, only the scaffold's own background. */
    private fun scaffoldBackground(): Color {
        val image = composeRule.onRoot().captureToImage().toPixelMap()
        return image[2, image.height - 2]
    }
}
