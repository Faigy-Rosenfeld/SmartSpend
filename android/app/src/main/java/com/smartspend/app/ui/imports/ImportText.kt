package com.smartspend.app.ui.imports

import com.smartspend.app.R
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ImportStatus
import com.smartspend.app.api.model.RowReason
import com.smartspend.app.imports.ImportFailure
import com.smartspend.app.ui.auth.UiText
import java.util.Locale

/** The Hebrew message for a failed import call, chosen by the error code only (AC-10.6); an unknown code is generic. */
fun ImportFailure.toUiText(): UiText = when (this) {
    ImportFailure.Network -> UiText(R.string.error_network)
    is ImportFailure.Api -> when (code) {
        ErrorCode.IMPORT_UNSUPPORTED_TEMPLATE -> UiText(R.string.import_error_unsupported_template)
        ErrorCode.IMPORT_FILE_UNREADABLE -> UiText(R.string.import_error_file_unreadable)
        ErrorCode.IMPORT_MACRO_ENABLED_FILE -> UiText(R.string.import_error_macro_file)
        ErrorCode.IMPORT_TOO_MANY_ROWS -> UiText(R.string.import_error_too_many_rows)
        ErrorCode.IMPORT_FILE_TOO_LARGE -> UiText(R.string.import_error_file_too_large)
        ErrorCode.RATE_LIMITED ->
            retryAfterSeconds?.let { UiText(R.string.import_error_rate_limited_seconds, it) }
                ?: UiText(R.string.import_error_rate_limited)
        ErrorCode.IMPORT_SOURCE_NOT_FOUND -> UiText(R.string.import_error_source_not_found)
        ErrorCode.IMPORT_SOURCE_NAME_TAKEN -> UiText(R.string.import_error_source_name_taken)
        ErrorCode.IMPORT_SOURCE_LIMIT_REACHED -> UiText(R.string.import_error_source_limit_reached)
        ErrorCode.IMPORT_NOT_FOUND -> UiText(R.string.import_error_not_found)
        ErrorCode.IMPORT_NOT_PENDING -> UiText(R.string.import_error_not_pending)
        ErrorCode.IMPORT_EXPIRED -> UiText(R.string.import_error_expired)
        ErrorCode.VALIDATION_FAILED -> UiText(R.string.error_validation_failed)
        ErrorCode.AUTH_UNAUTHENTICATED -> UiText(R.string.error_unauthenticated)
        ErrorCode.INTERNAL_ERROR -> UiText(R.string.error_internal)
        ErrorCode.SERVICE_UNAVAILABLE -> UiText(R.string.error_service_unavailable)
        ErrorCode.APP_UPDATE_REQUIRED -> UiText(R.string.error_app_update_required)
        else -> UiText(R.string.error_generic)
    }
}

/** Only the reason code is known for a rejected row, never its cell content (AC-02.12). */
fun RowReason.label(): Int = when (this) {
    RowReason.ROW_INVALID_DATE -> R.string.row_reason_invalid_date
    RowReason.ROW_INVALID_AMOUNT -> R.string.row_reason_invalid_amount
    RowReason.ROW_MISSING_FIELD -> R.string.row_reason_missing_field
    RowReason.ROW_NON_ILS_CHARGE -> R.string.row_reason_non_ils_charge
    RowReason.ROW_INVALID_INSTALLMENT -> R.string.row_reason_invalid_installment
}

fun ImportStatus.label(): Int = when (this) {
    ImportStatus.previewed -> R.string.status_previewed
    ImportStatus.completed -> R.string.status_completed
    ImportStatus.cancelled -> R.string.status_cancelled
    ImportStatus.expired -> R.string.status_expired
}

/** Signed agorot as shekels, e.g. -3690 gives "-₪36.90". A left-to-right mark keeps the sign in place in RTL text. */
fun formatIls(amountMinor: Long): String {
    val sign = if (amountMinor < 0) "-" else ""
    val absolute = if (amountMinor < 0) -amountMinor else amountMinor
    return String.format(Locale.US, "\u200E%s₪%d.%02d", sign, absolute / 100, absolute % 100)
}

/** The UTC timestamp's calendar date (the part before the `T`); the contract gives ISO 8601 with `Z`. */
fun String.dateOnly(): String = substringBefore('T')
