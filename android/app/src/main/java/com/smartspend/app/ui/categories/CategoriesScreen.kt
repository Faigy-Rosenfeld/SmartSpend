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
import androidx.compose.runtime.Composable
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
import com.smartspend.app.api.model.CategoryType
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.ScreenWithBackBar
import com.smartspend.app.ui.auth.LinkButton
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.MessageText
import com.smartspend.app.ui.imports.DescribedText
import com.smartspend.app.ui.imports.SectionTitle
import com.smartspend.app.ui.imports.described

@Composable
fun CategoriesScreen(onBack: () -> Unit, viewModel: CategoriesViewModel = hiltViewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    CategoriesContent(state, onRetry = viewModel::retry, onBack = onBack)
}

/** Stateless: it draws the list state it is given. System categories have no actions at all (ADR-0010). */
@Composable
fun CategoriesContent(state: CategoriesState, onRetry: () -> Unit, onBack: () -> Unit) {
    ScreenWithBackBar(onBack) {
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            val title = stringResource(R.string.categories_title)
            Text(text = title, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.described(title))
            when (state) {
                CategoriesState.Loading -> LoadingIndicator()
                is CategoriesState.Error -> {
                    MessageText(state.message, isError = true)
                    LinkButton(stringResource(R.string.retry_button), enabled = true, onClick = onRetry)
                }
                is CategoriesState.Content -> Sections(state)
            }
        }
    }
}

@Composable
private fun Sections(state: CategoriesState.Content) {
    val resources = LocalResources.current
    val names = remember(state) {
        CategoryNames(state.active + state.archived + state.system) { resources.getString(it) }
    }
    if (state.noCustom) {
        DescribedText(stringResource(R.string.categories_empty))
        DescribedText(stringResource(R.string.categories_empty_hint))
    }
    Section(R.string.categories_custom_title, state.active, names, archived = false)
    Section(R.string.categories_archive_title, state.archived, names, archived = true)
    Section(R.string.categories_system_title, state.system, names, archived = false)
}

@Composable
private fun Section(@StringRes title: Int, rows: List<Category>, names: CategoryNames, archived: Boolean) {
    if (rows.isEmpty()) return
    AppCard {
        SectionTitle(title)
        rows.forEachIndexed { index, category ->
            if (index > 0) HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            CategoryRow(category, names.label(category.id), archived)
        }
    }
}

@Composable
private fun CategoryRow(category: Category, name: String, archived: Boolean) {
    val type = stringResource(
        if (category.type == CategoryType.income) R.string.category_type_income else R.string.category_type_expense,
    )
    val color = stringResource(category.color.style().name)
    val description = stringResource(
        if (archived) R.string.category_row_archived_description else R.string.category_row_description,
        name,
        type,
        color,
    )
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp).described(description),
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
}
