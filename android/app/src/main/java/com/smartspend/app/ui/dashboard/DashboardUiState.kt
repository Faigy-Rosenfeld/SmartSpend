package com.smartspend.app.ui.dashboard

import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.DashboardChange
import com.smartspend.app.api.model.DashboardMonth
import com.smartspend.app.ui.auth.UiText
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The month on screen and whether the arrows may move from it. Bounds come from the API; the app reads no clock. */
data class MonthNav(val month: YearMonth, val canPrevious: Boolean, val canNext: Boolean)

sealed interface DashboardState {
    /** The month being loaded, or the one still shown; null on the very first load. The arrows are disabled. */
    data class Loading(val month: YearMonth? = null) : DashboardState

    data class Content(
        val month: DashboardMonth,
        val previous: DashboardMonth,
        val change: DashboardChange,
        val categories: List<Category>,
        val nav: MonthNav,
    ) : DashboardState

    data class Empty(val nav: MonthNav) : DashboardState

    data class Error(val message: UiText, val nav: MonthNav?) : DashboardState
}

private val monthFormat = DateTimeFormatter.ofPattern("LLLL yyyy", Locale.forLanguageTag("he-IL"))

/** The Hebrew month name and year, e.g. "נובמבר 2026". */
fun YearMonth.hebrewLabel(): String = format(monthFormat)
