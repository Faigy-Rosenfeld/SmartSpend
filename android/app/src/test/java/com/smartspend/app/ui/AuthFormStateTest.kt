package com.smartspend.app.ui

import com.smartspend.app.R
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ErrorDetail
import com.smartspend.app.api.model.ErrorDetailCode
import com.smartspend.app.auth.AuthFailure
import com.smartspend.app.auth.SignOutReason
import com.smartspend.app.ui.auth.AuthFormState
import com.smartspend.app.ui.auth.AuthValidation
import com.smartspend.app.ui.auth.Field
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.auth.notice
import com.smartspend.app.ui.auth.toFormState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** AC-01.17: the Hebrew message is chosen from the error code; the server message is never used. */
class AuthFormStateTest {
    private fun api(code: ErrorCode?, vararg details: ErrorDetail, retryAfter: Int? = null) =
        AuthFailure.Api(code, details.toList(), retryAfter).toFormState()

    private fun formError(res: Int, number: Int? = null) = AuthFormState(formError = UiText(res, number))

    @Test
    fun everyListedCodeAndTheNetworkHaveAHebrewMessage() {
        assertEquals(formError(R.string.error_network), AuthFailure.Network.toFormState())
        assertEquals(formError(R.string.error_validation_failed), api(ErrorCode.VALIDATION_FAILED))
        assertEquals(formError(R.string.error_unauthenticated), api(ErrorCode.AUTH_UNAUTHENTICATED))
        assertEquals(formError(R.string.error_invalid_credentials), api(ErrorCode.AUTH_INVALID_CREDENTIALS))
        assertEquals(formError(R.string.error_internal), api(ErrorCode.INTERNAL_ERROR))
        assertEquals(formError(R.string.error_service_unavailable), api(ErrorCode.SERVICE_UNAVAILABLE))
        assertEquals(formError(R.string.error_app_update_required), api(ErrorCode.APP_UPDATE_REQUIRED))
        assertEquals(
            AuthFormState(fieldErrors = mapOf(Field.EMAIL to UiText(R.string.error_email_already_registered))),
            api(ErrorCode.EMAIL_ALREADY_REGISTERED),
        )
        assertEquals(formError(R.string.error_rate_limited), api(ErrorCode.RATE_LIMITED))
    }

    @Test
    fun anUnknownOrMissingCodeShowsTheGenericMessage() {
        assertEquals(formError(R.string.error_generic), api(null))
        assertEquals(formError(R.string.error_generic), api(ErrorCode.NOT_FOUND))
    }

    @Test
    fun rateLimitedMentionsTheRetryAfterSecondsWhenPresent() {
        assertEquals(formError(R.string.error_rate_limited_seconds, 42), api(ErrorCode.RATE_LIMITED, retryAfter = 42))
    }

    @Test
    fun validationDetailsLandNextToTheirFields() {
        val state = api(
            ErrorCode.VALIDATION_FAILED,
            ErrorDetail("email", ErrorDetailCode.INVALID_FORMAT),
            ErrorDetail("password", ErrorDetailCode.PASSWORD_TOO_COMMON),
            ErrorDetail("displayName", ErrorDetailCode.TOO_LONG),
        )
        assertEquals(
            mapOf(
                Field.EMAIL to UiText(R.string.field_email_invalid),
                Field.PASSWORD to UiText(R.string.field_password_too_common),
                Field.DISPLAY_NAME to UiText(R.string.field_display_name_too_long),
            ),
            state.fieldErrors,
        )
        assertNull(state.formError)
    }

    @Test
    fun everyDetailCodeOfTheThreeFieldsHasAMessage() {
        fun one(field: String, code: ErrorDetailCode) =
            api(ErrorCode.VALIDATION_FAILED, ErrorDetail(field, code)).fieldErrors.values.single()
        assertEquals(UiText(R.string.field_email_required), one("email", ErrorDetailCode.REQUIRED))
        assertEquals(UiText(R.string.field_email_too_long), one("email", ErrorDetailCode.TOO_LONG))
        assertEquals(UiText(R.string.field_password_required), one("password", ErrorDetailCode.REQUIRED))
        assertEquals(UiText(R.string.field_password_too_short), one("password", ErrorDetailCode.TOO_SHORT))
        assertEquals(UiText(R.string.field_password_too_long), one("password", ErrorDetailCode.TOO_LONG))
        assertEquals(UiText(R.string.field_invalid), one("displayName", ErrorDetailCode.REQUIRED))
    }

    @Test
    fun validationDetailsForOtherFieldsFallBackToAFormMessage() {
        val state = api(ErrorCode.VALIDATION_FAILED, ErrorDetail("client", ErrorDetailCode.INVALID_VALUE))
        assertEquals(formError(R.string.error_validation_failed), state)
    }

    @Test
    fun sessionNoticesAreHebrewAndOnlyAfterAnEndedSession() {
        assertNull(SignOutReason.NONE.notice())
        assertEquals(UiText(R.string.session_expired_message), SignOutReason.SESSION_EXPIRED.notice())
        assertEquals(UiText(R.string.logout_server_failed_message), SignOutReason.SERVER_LOGOUT_FAILED.notice())
    }

    @Test
    fun earlyEmailHintsMirrorTheServerRules() {
        assertNull(AuthValidation.email("  user@example.com "))
        listOf("", "   ", "user", "user@", "@example.com", "user@example", "a@b@example.com", "us er@example.com")
            .forEach { assertEquals(it, true, AuthValidation.email(it) != null) }
        assertEquals(UiText(R.string.field_email_too_long), AuthValidation.email("a".repeat(250) + "@b.co"))
    }

    @Test
    fun earlyPasswordAndNameHintsMirrorTheServerRules() {
        assertEquals(UiText(R.string.field_password_too_short), AuthValidation.newPassword("123456789"))
        assertNull(AuthValidation.newPassword("1234567890"))
        assertNull(AuthValidation.newPassword("a".repeat(128)))
        assertEquals(UiText(R.string.field_password_too_long), AuthValidation.newPassword("a".repeat(129)))
        assertEquals(UiText(R.string.field_password_required), AuthValidation.loginPassword(""))
        assertNull(AuthValidation.loginPassword("short"))
        assertNull(AuthValidation.displayName(""))
        assertNull(AuthValidation.displayName(" " + "a".repeat(50) + " "))
        assertEquals(UiText(R.string.field_display_name_too_long), AuthValidation.displayName("a".repeat(51)))
    }
}
