package com.smartspend.app.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import com.smartspend.app.R

/**
 * The app-name top bar. A screen with a back arrow passes its own handler (owner decision, 2026-12-22); the arrow is
 * mirrored in right-to-left. Home, login and register pass none and show the app name only.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun AppTopBar(onBack: (() -> Unit)? = null, backEnabled: Boolean = true) {
    val description = stringResource(R.string.top_bar_description)
    val back = stringResource(R.string.back_button)
    TopAppBar(
        title = { Text(text = stringResource(R.string.app_name)) },
        navigationIcon = {
            if (onBack != null) {
                IconButton(onClick = onBack, enabled = backEnabled) {
                    Icon(painter = painterResource(R.drawable.ic_arrow_back), contentDescription = back)
                }
            }
        },
        modifier = Modifier.semantics { contentDescription = description },
    )
}

/** A screen that supplies its own top bar: the bar, then the content below it. */
@Composable
internal fun ScreenWithBackBar(
    onBack: (() -> Unit)?,
    backEnabled: Boolean = true,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(modifier = Modifier.fillMaxSize()) {
        AppTopBar(onBack, backEnabled)
        content()
    }
}
