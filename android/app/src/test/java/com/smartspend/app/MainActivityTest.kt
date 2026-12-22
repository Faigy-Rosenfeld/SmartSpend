package com.smartspend.app

import android.view.View
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
class MainActivityTest {
    @get:Rule
    val composeRule = createAndroidComposeRule<MainActivity>()

    private fun string(id: Int) = composeRule.activity.getString(id)

    @Test
    fun showsAppNameInTheLoginTopBarFromStringResourceWithNoBackArrow() {
        composeRule.appNameUnder(string(R.string.top_bar_description)).assertIsDisplayed()
        assertEquals("SmartSpend", string(R.string.app_name))
        composeRule.onAllNodesWithContentDescription(string(R.string.back_button)).assertCountEquals(0)
    }

    @Test
    fun screenHasHebrewContentDescription() {
        composeRule.onNodeWithContentDescription(string(R.string.login_title)).assertIsDisplayed()
    }

    @Test
    @Config(qualifiers = "fr")
    fun phoneInFrenchStillShowsHebrewRightToLeft() = assertHebrewRightToLeft()

    @Test
    @Config(qualifiers = "he")
    fun phoneInHebrewShowsHebrewRightToLeft() = assertHebrewRightToLeft()

    private fun assertHebrewRightToLeft() {
        val configuration = composeRule.activity.resources.configuration
        assertEquals("he", configuration.locales[0].language)
        assertEquals(View.LAYOUT_DIRECTION_RTL, configuration.layoutDirection)
        composeRule.appNameUnder(string(R.string.top_bar_description)).assertIsDisplayed()
        composeRule.onNodeWithContentDescription(string(R.string.login_title)).assertIsDisplayed()
    }
}
