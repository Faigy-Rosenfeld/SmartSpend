package com.smartspend.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor

private val Forest = Color(0xFF1B4D3E)
private val LightGreen = Color(0xFFB9F2A1)
private val Mint = Color(0xFF2DD4A7)
private val White = Color(0xFFFFFFFF)

private val LightSecondary = Color(0xFF0F6E55)
private val LightBackground = Color(0xFFF7F8F7)
private val LightOnSurface = Color(0xFF14201B)
private val LightCard = Color(0xFFEEF2EF)
private val LightSurfaceVariant = Color(0xFFDDE5E0)
private val LightOnSurfaceVariant = Color(0xFF43514A)
private val LightOutline = Color(0xFF6F7C75)
private val LightOutlineVariant = Color(0xFFC3CEC7)

private val DarkBackground = Color(0xFF030D0A)
private val DarkOnSurface = Color(0xFFE1EBE5)
private val DarkCard = Color(0xFF13261F)
private val DarkCardLow = Color(0xFF0B1A15)
private val DarkSurfaceVariant = Color(0xFF2E3D37)
private val DarkOnSurfaceVariant = Color(0xFFB7C7BF)
private val DarkOutline = Color(0xFF8FA39A)

private val DarkMainCardStart = Color(0xFF0C3428)
private val DarkMainCardEnd = Color(0xFF1C6F58)
private val DarkOnMainCardVariant = Color(0xFFD8E1DC)

private val LightChartOther = Color(0xFF3B806B)
private val DarkChartOther = Color(0xFF22A884)

private val LightColors = lightColorScheme(
    primary = Forest,
    onPrimary = White,
    primaryContainer = LightGreen,
    onPrimaryContainer = Forest,
    secondaryContainer = LightGreen,
    onSecondaryContainer = Forest,
    secondary = LightSecondary,
    onSecondary = White,
    background = LightBackground,
    onBackground = LightOnSurface,
    surface = LightBackground,
    onSurface = LightOnSurface,
    surfaceContainerLowest = White,
    surfaceContainerHigh = White,
    surfaceContainerLow = LightCard,
    surfaceVariant = LightSurfaceVariant,
    onSurfaceVariant = LightOnSurfaceVariant,
    outline = LightOutline,
    outlineVariant = LightOutlineVariant,
)

private val DarkColors = darkColorScheme(
    primary = LightGreen,
    onPrimary = Forest,
    primaryContainer = Forest,
    onPrimaryContainer = LightGreen,
    secondaryContainer = Forest,
    onSecondaryContainer = LightGreen,
    secondary = Mint,
    onSecondary = DarkBackground,
    background = DarkBackground,
    onBackground = DarkOnSurface,
    surface = DarkBackground,
    onSurface = DarkOnSurface,
    surfaceContainer = DarkCard,
    surfaceContainerLow = DarkCardLow,
    surfaceContainerHigh = DarkCard,
    surfaceVariant = DarkSurfaceVariant,
    onSurfaceVariant = DarkOnSurfaceVariant,
    outline = DarkOutline,
    outlineVariant = DarkSurfaceVariant,
)

/** The ADR-0028 colors that are not Material 3 color roles: card fill, main-total card and chart columns. */
internal class AppColors(
    val card: Color,
    val onCard: Color,
    val mainCard: Brush,
    val onMainCard: Color,
    val onMainCardVariant: Color,
    val chartTop: Color,
    val chartOther: Color,
)

private val LightAppColors = AppColors(
    card = White,
    onCard = LightOnSurface,
    mainCard = SolidColor(Forest),
    onMainCard = White,
    onMainCardVariant = LightGreen,
    chartTop = Forest,
    chartOther = LightChartOther,
)

private val DarkAppColors = AppColors(
    card = DarkCard,
    onCard = DarkOnSurface,
    mainCard = Brush.verticalGradient(listOf(DarkMainCardStart, DarkMainCardEnd)),
    onMainCard = White,
    onMainCardVariant = DarkOnMainCardVariant,
    chartTop = Mint,
    chartOther = DarkChartOther,
)

internal val LocalAppColors = staticCompositionLocalOf { LightAppColors }

internal object AppTheme {
    val colors: AppColors
        @Composable get() = LocalAppColors.current
}

/** Follows the phone's light/dark setting with the ADR-0028 green palette; no wallpaper-based colors. */
@Composable
fun SmartSpendTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalAppColors provides if (darkTheme) DarkAppColors else LightAppColors) {
        MaterialTheme(
            colorScheme = if (darkTheme) DarkColors else LightColors,
            content = content,
        )
    }
}
