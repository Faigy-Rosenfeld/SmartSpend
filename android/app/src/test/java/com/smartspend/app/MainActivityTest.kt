package com.smartspend.app

import android.content.res.Configuration
import android.view.View
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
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
    fun showsAppNameFromStringResource() {
        composeRule.onNodeWithText(string(R.string.app_name)).assertIsDisplayed()
        assertEquals("SmartSpend", string(R.string.app_name))
    }

    @Test
    fun screenHasHebrewContentDescription() {
        composeRule.onNodeWithContentDescription(string(R.string.main_screen_description)).assertIsDisplayed()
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
        composeRule.onNodeWithText("SmartSpend").assertIsDisplayed()
        composeRule.onNodeWithContentDescription(string(R.string.main_screen_description)).assertIsDisplayed()
        assertEquals(Configuration.ORIENTATION_PORTRAIT, configuration.orientation)
    }
}
