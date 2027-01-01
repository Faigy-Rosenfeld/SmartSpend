package com.smartspend.app.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.smartspend.app.R
import com.smartspend.app.ui.imports.described

/** A button showing the [selected] choice inside [label]; it opens a menu of [options]. */
@Composable
internal fun <T> FilterMenu(
    label: Int,
    options: List<T>,
    name: (T) -> String,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    var open by remember { mutableStateOf(false) }
    Box(modifier) {
        SecondaryButton(stringResource(label, name(selected)), onClick = { open = true }, enabled = enabled)
        DropdownMenu(expanded = open && enabled, onDismissRequest = { open = false }) {
            options.forEach { value ->
                val text = name(value)
                val description =
                    if (value == selected) stringResource(R.string.category_option_selected, text) else text
                DropdownMenuItem(
                    text = { Text(text) },
                    onClick = {
                        open = false
                        onSelect(value)
                    },
                    modifier = Modifier.described(description),
                )
            }
        }
    }
}
