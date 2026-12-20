package com.smartspend.app.ui.auth

import androidx.annotation.StringRes
import com.smartspend.app.R
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ErrorDetailCode
import com.smartspend.app.auth.AuthFailure
import com.smartspend.app.auth.SignOutReason

/** A Hebrew string resource, with the one number some messages carry (the Retry-After seconds). */
data class UiText(@StringRes val res: Int, val number: Int? = null)

enum class Field { EMAIL, PASSWORD, DISPLAY_NAME }

enum class FormStatus { IDLE, LOADING, SUCCESS }

/** What register and login render: loading, success (the screen is left) or the errors, by field and for the form. */
data class AuthFormState(
    val status: FormStatus = FormStatus.IDLE,
    val fieldErrors: Map<Field, UiText> = emptyMap(),
    val formError: UiText? = null,
)

fun AuthFailure.toFormState(): AuthFormState = when (this) {
    AuthFailure.Network -> AuthFormState(formError = UiText(R.string.error_network))
    is AuthFailure.Api -> apiFormState()
}

private fun AuthFailure.Api.apiFormState(): AuthFormState = when (code) {
    ErrorCode.VALIDATION_FAILED -> {
        val fields = details.mapNotNull { detail ->
            val field = Field.entries.firstOrNull { it.apiName == detail.field } ?: return@mapNotNull null
            field to fieldMessage(field, detail.code)
        }.toMap()
        if (fields.isEmpty()) {
            AuthFormState(formError = UiText(R.string.error_validation_failed))
        } else {
            AuthFormState(fieldErrors = fields)
        }
    }
    ErrorCode.EMAIL_ALREADY_REGISTERED ->
        AuthFormState(fieldErrors = mapOf(Field.EMAIL to UiText(R.string.error_email_already_registered)))
    ErrorCode.RATE_LIMITED -> AuthFormState(
        formError = retryAfterSeconds?.let { UiText(R.string.error_rate_limited_seconds, it) }
            ?: UiText(R.string.error_rate_limited),
    )
    else -> AuthFormState(formError = UiText(formMessage(code)))
}

@StringRes
private fun formMessage(code: ErrorCode?): Int = when (code) {
    ErrorCode.AUTH_UNAUTHENTICATED -> R.string.error_unauthenticated
    ErrorCode.AUTH_INVALID_CREDENTIALS -> R.string.error_invalid_credentials
    ErrorCode.INTERNAL_ERROR -> R.string.error_internal
    ErrorCode.SERVICE_UNAVAILABLE -> R.string.error_service_unavailable
    ErrorCode.APP_UPDATE_REQUIRED -> R.string.error_app_update_required
    else -> R.string.error_generic
}

private val Field.apiName: String
    get() = when (this) {
        Field.EMAIL -> "email"
        Field.PASSWORD -> "password"
        Field.DISPLAY_NAME -> "displayName"
    }

private fun fieldMessage(field: Field, code: ErrorDetailCode): UiText = UiText(
    when (field to code) {
        Field.EMAIL to ErrorDetailCode.REQUIRED -> R.string.field_email_required
        Field.EMAIL to ErrorDetailCode.INVALID_FORMAT -> R.string.field_email_invalid
        Field.EMAIL to ErrorDetailCode.TOO_LONG -> R.string.field_email_too_long
        Field.PASSWORD to ErrorDetailCode.REQUIRED -> R.string.field_password_required
        Field.PASSWORD to ErrorDetailCode.TOO_SHORT -> R.string.field_password_too_short
        Field.PASSWORD to ErrorDetailCode.TOO_LONG -> R.string.field_password_too_long
        Field.PASSWORD to ErrorDetailCode.PASSWORD_TOO_COMMON -> R.string.field_password_too_common
        Field.DISPLAY_NAME to ErrorDetailCode.TOO_LONG -> R.string.field_display_name_too_long
        else -> R.string.field_invalid
    },
)

/** The notice the sign-in screen shows after the session ended; null when the user simply opened the app. */
fun SignOutReason.notice(): UiText? = when (this) {
    SignOutReason.NONE -> null
    SignOutReason.SESSION_EXPIRED -> UiText(R.string.session_expired_message)
    SignOutReason.SERVER_LOGOUT_FAILED -> UiText(R.string.logout_server_failed_message)
}

/** Early hints only: the server stays the authority (AC-01.4, AC-01.20). Rules mirror ADR-0004 and ADR-0012. */
object AuthValidation {
    private const val MAX_EMAIL = 254
    private const val MIN_PASSWORD = 10
    private const val MAX_PASSWORD = 128
    private const val MAX_DISPLAY_NAME = 50

    fun email(raw: String): UiText? {
        val email = raw.trim()
        val parts = email.split('@')
        return when {
            email.isEmpty() -> UiText(R.string.field_email_required)
            email.length > MAX_EMAIL -> UiText(R.string.field_email_too_long)
            parts.size != 2 || parts[0].isEmpty() || !parts[1].contains('.') || email.any { it.isWhitespace() } ->
                UiText(R.string.field_email_invalid)
            else -> null
        }
    }

    fun loginPassword(password: String): UiText? =
        if (password.isEmpty()) UiText(R.string.field_password_required) else null

    fun newPassword(password: String): UiText? = when {
        password.isEmpty() -> UiText(R.string.field_password_required)
        password.length < MIN_PASSWORD -> UiText(R.string.field_password_too_short)
        password.length > MAX_PASSWORD -> UiText(R.string.field_password_too_long)
        else -> null
    }

    /** Optional: an empty or blank name is simply not sent. */
    fun displayName(raw: String): UiText? =
        if (raw.trim().length > MAX_DISPLAY_NAME) UiText(R.string.field_display_name_too_long) else null
}
