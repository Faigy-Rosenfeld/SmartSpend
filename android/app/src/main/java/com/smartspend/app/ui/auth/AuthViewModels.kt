package com.smartspend.app.ui.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.auth.AuthRepository
import com.smartspend.app.auth.AuthResult
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.auth.SessionState
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Shared by register and login: early checks, then one call at a time, ending in success or an error. */
abstract class AuthFormViewModel : ViewModel() {
    private val _form = MutableStateFlow(AuthFormState())
    val form: StateFlow<AuthFormState> = _form.asStateFlow()

    protected fun submit(earlyErrors: Map<Field, UiText>, call: suspend () -> AuthResult) {
        if (_form.value.status == FormStatus.LOADING) return
        if (earlyErrors.isNotEmpty()) {
            _form.value = AuthFormState(fieldErrors = earlyErrors)
            return
        }
        _form.value = AuthFormState(status = FormStatus.LOADING)
        viewModelScope.launch {
            _form.value = when (val result = call()) {
                AuthResult.Success -> AuthFormState(status = FormStatus.SUCCESS)
                is AuthResult.Failure -> result.failure.toFormState()
            }
        }
    }

    protected fun Map<Field, UiText?>.errorsOnly(): Map<Field, UiText> =
        mapNotNull { (field, text) -> text?.let { field to it } }.toMap()
}

@HiltViewModel
class LoginViewModel @Inject constructor(private val repository: AuthRepository, session: SessionManager) :
    AuthFormViewModel() {
    /** Why the user is here again (session expired, server logout failed), read once when the screen opens. */
    val notice: UiText? = (session.state.value as? SessionState.SignedOut)?.reason?.notice()

    fun login(email: String, password: String) = submit(
        mapOf(Field.EMAIL to AuthValidation.email(email), Field.PASSWORD to AuthValidation.loginPassword(password))
            .errorsOnly(),
    ) { repository.login(email.trim(), password) }
}

@HiltViewModel
class RegisterViewModel @Inject constructor(private val repository: AuthRepository) : AuthFormViewModel() {
    fun register(email: String, password: String, displayName: String) = submit(
        mapOf(
            Field.EMAIL to AuthValidation.email(email),
            Field.PASSWORD to AuthValidation.newPassword(password),
            Field.DISPLAY_NAME to AuthValidation.displayName(displayName),
        ).errorsOnly(),
    ) { repository.register(email.trim(), password, displayName) }
}
