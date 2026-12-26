package com.smartspend.app.ui.categories

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smartspend.app.R
import com.smartspend.app.api.model.Category
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.ScreenWithBackBar
import com.smartspend.app.ui.auth.LinkButton
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.MessageText
import com.smartspend.app.ui.imports.ActionButton
import com.smartspend.app.ui.imports.DescribedText
import com.smartspend.app.ui.imports.SectionTitle
import com.smartspend.app.ui.imports.described

@Composable
fun CategoriesScreen(onBack: () -> Unit, viewModel: CategoriesViewModel = hiltViewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val form by viewModel.form.collectAsStateWithLifecycle()
    val rows by viewModel.rows.collectAsStateWithLifecycle()
    val formActions = CategoryFormActions(
        onName = viewModel::setName,
        onType = viewModel::setType,
        onColor = viewModel::setColor,
        onSave = viewModel::save,
        onCancel = viewModel::closeForm,
    )
    val rowActions = CategoryRowActions(
        onSetArchived = viewModel::setArchived,
        onDelete = viewModel::askDelete,
        onConfirmDelete = viewModel::confirmDelete,
        onDismiss = viewModel::dismissDialog,
    )
    CategoriesContent(
        state,
        form,
        rows,
        CategoriesActions(
            viewModel::retry,
            onBack,
            viewModel::openCreate,
            viewModel::openEdit,
            formActions,
            rowActions,
        ),
    )
}

class CategoriesActions(
    val onRetry: () -> Unit,
    val onBack: () -> Unit,
    val onCreate: () -> Unit,
    val onEdit: (Category) -> Unit,
    val form: CategoryFormActions,
    val rows: CategoryRowActions,
)

class CategoryRowActions(
    val onSetArchived: (Category, Boolean) -> Unit,
    val onDelete: (Category) -> Unit,
    val onConfirmDelete: () -> Unit,
    val onDismiss: () -> Unit,
)

/** Stateless: it draws the list state it is given. System categories have no actions at all (ADR-0010). */
@Composable
fun CategoriesContent(
    state: CategoriesState,
    form: CategoryForm?,
    rows: CategoryRowState,
    actions: CategoriesActions,
) {
    val scroll = rememberScrollState()
    val formOpen = form != null
    LaunchedEffect(formOpen, form?.editing?.id) { if (formOpen) scroll.animateScrollTo(0) }
    val unlocked = !rows.pending && form?.pending != true
    ScreenWithBackBar(actions.onBack) {
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(scroll)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            val title = stringResource(R.string.categories_title)
            Text(text = title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.described(title))
            when (state) {
                CategoriesState.Loading -> LoadingIndicator()
                is CategoriesState.Error -> {
                    MessageText(state.message, isError = true)
                    LinkButton(stringResource(R.string.retry_button), enabled = true, onClick = actions.onRetry)
                }
                is CategoriesState.Content -> {
                    if (form == null) {
                        ActionButton(stringResource(R.string.categories_create_button), unlocked, actions.onCreate)
                    } else {
                        CategoryFormCard(form, actions.form, rows.pending)
                    }
                    Sections(state, actions, unlocked)
                }
            }
        }
    }
    CategoryDialogs(rows, actions.rows)
}

@Composable
private fun Sections(state: CategoriesState.Content, actions: CategoriesActions, enabled: Boolean) {
    val resources = LocalResources.current
    val names = remember(state) {
        CategoryNames(state.active + state.archived + state.system) { resources.getString(it) }
    }
    if (state.noCustom) {
        DescribedText(stringResource(R.string.categories_empty))
        DescribedText(stringResource(R.string.categories_empty_hint))
    }
    Section(R.string.categories_custom_title, state.active, names, actions, enabled)
    Section(R.string.categories_archive_title, state.archived, names, actions, enabled)
    Section(R.string.categories_system_title, state.system, names, actions = null, enabled)
}

@Composable
private fun Section(
    @StringRes title: Int,
    rows: List<Category>,
    names: CategoryNames,
    actions: CategoriesActions?,
    enabled: Boolean,
) {
    if (rows.isEmpty()) return
    AppCard {
        SectionTitle(title)
        rows.forEachIndexed { index, category ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            CategoryRow(category, names.label(category.id), actions, enabled)
        }
    }
}

@Composable
private fun CategoryRow(category: Category, name: String, actions: CategoriesActions?, enabled: Boolean) {
    val type = stringResource(category.type.label())
    val color = stringResource(category.color.style().name)
    val description = stringResource(
        if (category.archived) R.string.category_row_archived_description else R.string.category_row_description,
        name,
        type,
        color,
    )
    Column(modifier = Modifier.padding(vertical = 8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth().described(description),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            CategorySwatch(category.color)
            Text(text = name, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
            Text(
                text = type,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        actions?.let { RowButtons(category, name, it, enabled) }
    }
}

@Composable
private fun RowButtons(category: Category, name: String, actions: CategoriesActions, enabled: Boolean) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
        RowButton(R.string.category_edit_button, R.string.category_edit_description, name, enabled) {
            actions.onEdit(category)
        }
        RowButton(
            if (category.archived) R.string.category_restore_button else R.string.category_archive_button,
            if (category.archived) R.string.category_restore_description else R.string.category_archive_description,
            name,
            enabled,
        ) { actions.rows.onSetArchived(category, !category.archived) }
        RowButton(R.string.category_delete_button, R.string.category_delete_description, name, enabled) {
            actions.rows.onDelete(category)
        }
    }
}

@Composable
private fun RowButton(
    @StringRes label: Int,
    @StringRes description: Int,
    name: String,
    enabled: Boolean,
    onClick: () -> Unit,
) {
    TextButton(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.described(stringResource(description, name)),
    ) { Text(stringResource(label)) }
}
