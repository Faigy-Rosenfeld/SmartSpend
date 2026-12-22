package com.smartspend.app.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smartspend.app.R
import com.smartspend.app.ui.AppCard

@Composable
fun LoginScreen(onRegister: () -> Unit, viewModel: LoginViewModel = hiltViewModel()) {
    val form by viewModel.form.collectAsStateWithLifecycle()
    LoginContent(form, viewModel.notice, viewModel::login, onRegister)
}

/** Stateless apart from what the user is typing; the password is kept in memory only, never saved with the state. */
@Composable
fun LoginContent(
    form: AuthFormState,
    notice: UiText?,
    onLogin: (email: String, password: String) -> Unit,
    onRegister: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    val busy = form.status != FormStatus.IDLE
    AuthColumn(stringResource(R.string.login_title)) {
        notice?.let { MessageText(it, isError = false) }
        AppCard {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                AuthTextField(
                    label = stringResource(R.string.email_label),
                    value = email,
                    onValueChange = { email = it },
                    error = form.fieldErrors[Field.EMAIL],
                    enabled = !busy,
                    keyboardType = KeyboardType.Email,
                )
                PasswordField(
                    value = password,
                    onValueChange = { password = it },
                    visible = passwordVisible,
                    onToggleVisible = { passwordVisible = !passwordVisible },
                    error = form.fieldErrors[Field.PASSWORD],
                    enabled = !busy,
                )
            }
        }
        form.formError?.let { MessageText(it, isError = true) }
        SubmitButton(stringResource(R.string.login_button), busy) { onLogin(email, password) }
        LinkButton(stringResource(R.string.go_to_register), enabled = !busy, onClick = onRegister)
    }
}
