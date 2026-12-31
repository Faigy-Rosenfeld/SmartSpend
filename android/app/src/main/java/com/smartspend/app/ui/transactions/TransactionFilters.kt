package com.smartspend.app.ui.transactions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.ui.FilterMenu
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.dashboard.hebrewLabel
import java.time.YearMonth

/** The month and category choices; the first entry of each removes that filter (AC-08.30, AC-08.31). */
@Composable
internal fun TransactionFilters(
    state: TransactionsState,
    names: CategoryNames,
    onMonth: (YearMonth?) -> Unit,
    onCategory: (String?) -> Unit,
) {
    val allMonths = stringResource(R.string.transactions_all_months)
    val allCategories = stringResource(R.string.transactions_all_categories)
    val archived = state.categories.filter { it.archived }.map { it.id }.toSet()
    val resources = LocalResources.current
    val categoryName = { id: String? ->
        when (id) {
            null -> allCategories
            in archived -> resources.getString(R.string.transactions_filter_archived, names.label(id))
            else -> names.label(id)
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        FilterMenu(
            label = R.string.transactions_month_filter,
            options = listOf(null) + state.months,
            name = { it?.hebrewLabel() ?: allMonths },
            selected = state.filter.month,
            onSelect = onMonth,
            modifier = Modifier.weight(1f),
        )
        FilterMenu(
            label = R.string.transactions_category_filter,
            options = listOf(null) + state.categories.map { it.id },
            name = categoryName,
            selected = state.filter.categoryId,
            onSelect = onCategory,
            modifier = Modifier.weight(1f),
        )
    }
}
