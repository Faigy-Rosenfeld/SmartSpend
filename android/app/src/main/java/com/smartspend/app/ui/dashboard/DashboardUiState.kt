package com.smartspend.app.ui.dashboard

import androidx.annotation.StringRes
import com.smartspend.app.R
import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.DashboardMonth
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.ui.auth.UiText
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

/** The month on screen and whether the arrows may move from it. Bounds come from the API; the app reads no clock. */
data class MonthNav(val month: YearMonth, val canPrevious: Boolean, val canNext: Boolean)

sealed interface DashboardState {
    /** The month being loaded, or the one still shown; null on the very first load. The arrows are disabled. */
    data class Loading(val month: YearMonth? = null) : DashboardState

    data class Content(val month: DashboardMonth, val categories: List<Category>, val nav: MonthNav) : DashboardState

    data class Empty(val nav: MonthNav) : DashboardState

    data class Error(val message: UiText, val nav: MonthNav?) : DashboardState
}

private val monthFormat = DateTimeFormatter.ofPattern("LLLL yyyy", Locale.forLanguageTag("he-IL"))

/** The Hebrew month name and year, e.g. "נובמבר 2026". */
fun YearMonth.hebrewLabel(): String = format(monthFormat)

fun ApiFailure.toUiText(): UiText = when (this) {
    ApiFailure.Network -> UiText(R.string.error_network)
    is ApiFailure.Api -> when (code) {
        ErrorCode.RATE_LIMITED ->
            retryAfterSeconds?.let { UiText(R.string.error_rate_limited_seconds, it) }
                ?: UiText(R.string.error_rate_limited)
        else -> UiText(codeMessage(code))
    }
}

@StringRes
private fun codeMessage(code: ErrorCode?): Int = when (code) {
    ErrorCode.VALIDATION_FAILED -> R.string.error_validation_failed
    ErrorCode.AUTH_UNAUTHENTICATED -> R.string.error_unauthenticated
    ErrorCode.INTERNAL_ERROR -> R.string.error_internal
    ErrorCode.SERVICE_UNAVAILABLE -> R.string.error_service_unavailable
    ErrorCode.APP_UPDATE_REQUIRED -> R.string.error_app_update_required
    else -> R.string.error_generic
}
