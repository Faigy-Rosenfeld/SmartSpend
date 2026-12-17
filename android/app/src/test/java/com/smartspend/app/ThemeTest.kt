package com.smartspend.app

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.junit4.v2.createComposeRule
import com.smartspend.app.ui.theme.SmartSpendTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
class ThemeTest {
    @get:Rule
    val composeRule = createComposeRule()

    private fun backgroundInTheme(): Color {
        var background = Color.Unspecified
        composeRule.setContent { SmartSpendTheme { background = currentBackground() } }
        composeRule.waitForIdle()
        return background
    }

    @Composable
    private fun currentBackground(): Color = MaterialTheme.colorScheme.background

    @Test
    @Config(qualifiers = "night")
    fun darkPhoneUsesStandardDarkScheme() {
        assertEquals(darkColorScheme().background, backgroundInTheme())
    }

    @Test
    @Config(qualifiers = "notnight")
    fun lightPhoneUsesStandardLightScheme() {
        assertEquals(lightColorScheme().background, backgroundInTheme())
    }
}
