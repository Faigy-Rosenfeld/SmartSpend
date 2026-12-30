package com.smartspend.app.ui

import androidx.annotation.StringRes
import com.smartspend.app.R
import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.ui.auth.UiText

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
    ErrorCode.CATEGORY_NOT_FOUND -> R.string.category_error_not_found
    ErrorCode.CATEGORY_ARCHIVED -> R.string.error_category_archived
    ErrorCode.TRANSACTION_NOT_FOUND -> R.string.error_transaction_not_found
    else -> R.string.error_generic
}
