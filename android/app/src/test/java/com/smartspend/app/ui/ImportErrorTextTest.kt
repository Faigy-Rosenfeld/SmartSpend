package com.smartspend.app.ui

import com.smartspend.app.R
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ImportStatus
import com.smartspend.app.api.model.RowReason
import com.smartspend.app.imports.ImportFailure
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.imports.dateOnly
import com.smartspend.app.ui.imports.formatIls
import com.smartspend.app.ui.imports.label
import com.smartspend.app.ui.imports.toUiText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test

/** AC-02.18, AC-10.6: each error code of spec 02 has its own Hebrew message; an unknown code is generic. */
class ImportErrorTextTest {
    private fun text(code: ErrorCode?, retryAfter: Int? = null) = ImportFailure.Api(code, retryAfter).toUiText()

    @Test
    fun everyErrorCodeOfSpec02HasItsOwnMessage() {
        val expected = mapOf(
            ErrorCode.IMPORT_UNSUPPORTED_TEMPLATE to R.string.import_error_unsupported_template,
            ErrorCode.IMPORT_FILE_UNREADABLE to R.string.import_error_file_unreadable,
            ErrorCode.IMPORT_MACRO_ENABLED_FILE to R.string.import_error_macro_file,
            ErrorCode.IMPORT_TOO_MANY_ROWS to R.string.import_error_too_many_rows,
            ErrorCode.IMPORT_FILE_TOO_LARGE to R.string.import_error_file_too_large,
            ErrorCode.RATE_LIMITED to R.string.import_error_rate_limited,
            ErrorCode.IMPORT_SOURCE_NOT_FOUND to R.string.import_error_source_not_found,
            ErrorCode.IMPORT_SOURCE_NAME_TAKEN to R.string.import_error_source_name_taken,
            ErrorCode.IMPORT_SOURCE_LIMIT_REACHED to R.string.import_error_source_limit_reached,
            ErrorCode.IMPORT_NOT_FOUND to R.string.import_error_not_found,
            ErrorCode.IMPORT_NOT_PENDING to R.string.import_error_not_pending,
            ErrorCode.IMPORT_EXPIRED to R.string.import_error_expired,
        )
        expected.forEach { (code, res) -> assertEquals("$code", UiText(res), text(code)) }
        assertEquals(expected.size, expected.values.toSet().size)
    }

    @Test
    fun rateLimitedCarriesTheRetryAfterWaitAndOtherFailuresAreHandled() {
        assertEquals(UiText(R.string.import_error_rate_limited_seconds, 42), text(ErrorCode.RATE_LIMITED, 42))
        assertEquals(UiText(R.string.error_internal), text(ErrorCode.INTERNAL_ERROR))
        assertEquals(UiText(R.string.error_network), ImportFailure.Network.toUiText())
    }

    @Test
    fun anUnknownCodeOrAMissingCodeShowsTheGenericHebrewMessage() {
        assertEquals(UiText(R.string.error_generic), text(null))
        assertEquals(UiText(R.string.error_generic), text(ErrorCode.CATEGORY_IN_USE))
    }

    @Test
    fun everyRowReasonAndStatusHasADistinctLabel() {
        assertEquals(RowReason.entries.size, RowReason.entries.map { it.label() }.toSet().size)
        assertEquals(ImportStatus.entries.size, ImportStatus.entries.map { it.label() }.toSet().size)
        assertNotEquals(R.string.status_completed, ImportStatus.cancelled.label())
    }

    @Test
    fun amountsAreShekelsWithTheSignAndDatesKeepOnlyTheDay() {
        assertEquals("\u200E-₪36.90", formatIls(-3690))
        assertEquals("\u200E₪0.05", formatIls(5))
        assertEquals("\u200E₪0.00", formatIls(0))
        assertEquals("2000-01-16", "2000-01-16T10:00:00.000Z".dateOnly())
    }
}
