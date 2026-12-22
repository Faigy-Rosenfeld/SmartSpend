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
fun RegisterScreen(onLogin: () -> Unit, viewModel: RegisterViewModel = hiltViewModel()) {
    val form by viewModel.form.collectAsStateWithLifecycle()
    RegisterContent(form, viewModel::register, onLogin)
}

/** One password field with show/hide, and an optional display name. The language is never sent (ADR-0023 §5). */
@Composable
fun RegisterContent(
    form: AuthFormState,
    onRegister: (email: String, password: String, displayName: String) -> Unit,
    onLogin: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf("") }
    var displayName by rememberSaveable { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    val busy = form.status != FormStatus.IDLE
    AuthColumn(stringResource(R.string.register_title)) {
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
                AuthTextField(
                    label = stringResource(R.string.display_name_label),
                    value = displayName,
                    onValueChange = { displayName = it },
                    error = form.fieldErrors[Field.DISPLAY_NAME],
                    enabled = !busy,
                    keyboardType = KeyboardType.Text,
                )
            }
        }
        form.formError?.let { MessageText(it, isError = true) }
        SubmitButton(stringResource(R.string.register_button), busy) { onRegister(email, password, displayName) }
        LinkButton(stringResource(R.string.go_to_login), enabled = !busy, onClick = onLogin)
    }
}
