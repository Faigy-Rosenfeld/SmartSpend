package com.smartspend.app.ui.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.smartspend.app.R

/** Every element below gets a Hebrew description that TalkBack reads (card scope, Definition of Done). */
private fun withDescription(text: String, modifier: Modifier = Modifier): Modifier =
    modifier.semantics { contentDescription = text }

@Composable
fun UiText.resolve(): String = if (number == null) stringResource(res) else stringResource(res, number)

@Composable
internal fun AuthColumn(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        ScreenTitle(title)
        content()
    }
}

@Composable
internal fun ScreenTitle(title: String) {
    Text(text = title, style = MaterialTheme.typography.headlineMedium, modifier = withDescription(title))
}

@Composable
internal fun MessageText(message: UiText, isError: Boolean) {
    val text = message.resolve()
    Text(
        text = text,
        color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
        modifier = withDescription(text),
    )
}

@Composable
internal fun AuthTextField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    error: UiText?,
    enabled: Boolean,
    keyboardType: KeyboardType,
    modifier: Modifier = Modifier,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailing: (@Composable () -> Unit)? = null,
) {
    val errorText = error?.resolve()
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        isError = errorText != null,
        supportingText = errorText?.let { { Text(text = it, modifier = withDescription(it)) } },
        enabled = enabled,
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
        visualTransformation = visualTransformation,
        trailingIcon = trailing,
        modifier = withDescription(label, modifier.fillMaxWidth()),
    )
}

/** One password field with a show/hide toggle (owner decision 2026-12-20: no confirmation field). */
@Composable
internal fun PasswordField(
    value: String,
    onValueChange: (String) -> Unit,
    visible: Boolean,
    onToggleVisible: () -> Unit,
    error: UiText?,
    enabled: Boolean,
) {
    val toggleLabel = stringResource(if (visible) R.string.hide_password_label else R.string.show_password_label)
    AuthTextField(
        label = stringResource(R.string.password_label),
        value = value,
        onValueChange = onValueChange,
        error = error,
        enabled = enabled,
        keyboardType = KeyboardType.Password,
        visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        trailing = {
            TextButton(onClick = onToggleVisible, modifier = withDescription(toggleLabel)) {
                Text(stringResource(if (visible) R.string.hide_password_text else R.string.show_password_text))
            }
        },
    )
}

@Composable
internal fun SubmitButton(label: String, busy: Boolean, onClick: () -> Unit) {
    Button(onClick = onClick, enabled = !busy, modifier = withDescription(label, Modifier.fillMaxWidth())) {
        Text(label)
    }
    if (busy) LoadingIndicator()
}

@Composable
internal fun LoadingIndicator(modifier: Modifier = Modifier) {
    CircularProgressIndicator(modifier = withDescription(stringResource(R.string.loading_description), modifier))
}

@Composable
internal fun LinkButton(label: String, enabled: Boolean, onClick: () -> Unit) {
    TextButton(onClick = onClick, enabled = enabled, modifier = withDescription(label, Modifier.fillMaxWidth())) {
        Text(label)
    }
}
