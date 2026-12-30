package com.smartspend.app.ui.categories

import androidx.annotation.StringRes
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.CategoryType
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.auth.AuthTextField
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.MessageText
import com.smartspend.app.ui.imports.ActionButton
import com.smartspend.app.ui.imports.SectionTitle
import com.smartspend.app.ui.imports.described

class CategoryFormActions(
    val onName: (String) -> Unit,
    val onType: (CategoryType) -> Unit,
    val onColor: (CategoryColor) -> Unit,
    val onSave: () -> Unit,
    val onCancel: () -> Unit,
)

private val FORM_TYPES = listOf(CategoryType.expense, CategoryType.income)

/** Create and edit share this form; transfer is not offered (ADR-0016 section 2). */
@Composable
internal fun CategoryFormCard(form: CategoryForm, actions: CategoryFormActions, rowPending: Boolean) {
    val title = if (form.editing == null) R.string.category_form_create_title else R.string.category_form_edit_title
    val editing = form.editing
    val announcement = if (editing == null) {
        stringResource(title)
    } else {
        stringResource(R.string.category_edit_description, editing.name.orEmpty())
    }
    AppCard {
        Column(
            modifier = Modifier.semantics { paneTitle = announcement },
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            SectionTitle(title)
            AuthTextField(
                label = stringResource(R.string.category_form_name_label),
                value = form.name,
                onValueChange = actions.onName,
                error = null,
                enabled = !form.pending,
                keyboardType = KeyboardType.Text,
            )
            SectionTitle(R.string.category_form_type_title)
            FORM_TYPES.forEach {
                RadioOption(stringResource(it.label()), it == form.type, !form.pending, { actions.onType(it) })
            }
            SectionTitle(R.string.category_form_color_title)
            CATEGORY_COLORS.keys.chunked(COLORS_PER_ROW).forEach { rowColors ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    rowColors.forEach { ColorOption(it, it == form.color, !form.pending) { actions.onColor(it) } }
                }
            }
            form.error?.let { MessageText(it, isError = true) }
            if (form.pending) LoadingIndicator()
            ActionButton(
                stringResource(R.string.category_form_save),
                enabled = !form.pending && !rowPending && form.hasChanges,
                onClick = actions.onSave,
            )
            ActionButton(
                stringResource(R.string.category_form_cancel),
                enabled = !form.pending,
                onClick = actions.onCancel,
                primary = false,
            )
        }
    }
}

@Composable
internal fun RadioOption(
    label: String,
    selected: Boolean,
    enabled: Boolean,
    onSelect: () -> Unit,
    mark: @Composable () -> Unit = {},
) {
    val description = if (selected) stringResource(R.string.category_option_selected, label) else label
    Row(
        modifier = Modifier.heightIn(min = 48.dp).selectable(
            selected = selected,
            enabled = enabled,
            role = Role.RadioButton,
            onClick = onSelect,
        ).described(description),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = selected, onClick = null, enabled = enabled)
        mark()
        Text(text = label, style = MaterialTheme.typography.bodyLarge)
    }
}

@Composable
private fun ColorOption(color: CategoryColor, selected: Boolean, enabled: Boolean, onSelect: () -> Unit) {
    val base = stringResource(R.string.category_swatch_description, stringResource(color.style().name))
    val description = if (selected) stringResource(R.string.category_option_selected, base) else base
    val ring = if (selected) Modifier.border(2.dp, MaterialTheme.colorScheme.onSurface, CircleShape) else Modifier
    Box(
        modifier = Modifier.size(COLOR_OPTION_SIZE).then(ring)
            .selectable(
                selected = selected,
                enabled = enabled,
                role = Role.RadioButton,
                onClick = onSelect,
            ).described(description),
        contentAlignment = Alignment.Center,
    ) {
        SwatchFill(color, size = COLOR_FILL_SIZE)
    }
}

@StringRes
internal fun CategoryType.label(): Int =
    if (this == CategoryType.income) R.string.category_type_income else R.string.category_type_expense

private const val COLORS_PER_ROW = 5
private val COLOR_OPTION_SIZE = 48.dp
private val COLOR_FILL_SIZE = 32.dp
