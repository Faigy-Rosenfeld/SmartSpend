package com.smartspend.app

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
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

    private fun schemeInTheme(): ColorScheme {
        lateinit var scheme: ColorScheme
        composeRule.setContent { SmartSpendTheme { scheme = currentScheme() } }
        composeRule.waitForIdle()
        return scheme
    }

    @Composable
    private fun currentScheme(): ColorScheme = MaterialTheme.colorScheme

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
    fun darkPhoneUsesTheAdr0028DarkScheme() {
        assertEquals(Color(0xFF030D0A), backgroundInTheme())
    }

    @Test
    @Config(qualifiers = "notnight")
    fun lightPhoneUsesTheAdr0028LightScheme() {
        assertEquals(Color(0xFFF7F8F7), backgroundInTheme())
    }

    @Test
    @Config(qualifiers = "night")
    fun darkSchemeSetsSecondaryContainerAndHighSurface() {
        val scheme = schemeInTheme()
        assertEquals(Color(0xFF1B4D3E), scheme.secondaryContainer)
        assertEquals(Color(0xFFB9F2A1), scheme.onSecondaryContainer)
        assertEquals(Color(0xFF13261F), scheme.surfaceContainerHigh)
    }

    @Test
    @Config(qualifiers = "notnight")
    fun lightSchemeSetsSecondaryContainerAndHighSurface() {
        val scheme = schemeInTheme()
        assertEquals(Color(0xFFB9F2A1), scheme.secondaryContainer)
        assertEquals(Color(0xFF1B4D3E), scheme.onSecondaryContainer)
        assertEquals(Color(0xFFFFFFFF), scheme.surfaceContainerHigh)
    }
}
