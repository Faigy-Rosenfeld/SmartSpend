package com.smartspend.app.ui.transactions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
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
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.ui.SecondaryButton
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.dashboard.hebrewLabel
import com.smartspend.app.ui.imports.described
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
    val months = listOf(null to allMonths) + state.months.map { it to it.hebrewLabel() }
    val allCategories = stringResource(R.string.transactions_all_categories)
    val categories = listOf(null to allCategories) + state.categories.map {
        val name = names.label(it.id)
        it.id to if (it.archived) stringResource(R.string.transactions_filter_archived, name) else name
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        FilterMenu(
            label = R.string.transactions_month_filter,
            options = months,
            selected = state.filter.month,
            onSelect = onMonth,
            modifier = Modifier.weight(1f),
        )
        FilterMenu(
            label = R.string.transactions_category_filter,
            options = categories,
            selected = state.filter.categoryId,
            onSelect = onCategory,
            modifier = Modifier.weight(1f),
        )
    }
}

@Composable
private fun <T> FilterMenu(
    label: Int,
    options: List<Pair<T, String>>,
    selected: T,
    onSelect: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    var open by remember { mutableStateOf(false) }
    val current = options.firstOrNull { it.first == selected } ?: options.first()
    Box(modifier) {
        SecondaryButton(stringResource(label, current.second), onClick = { open = true })
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            options.forEach { (value, name) ->
                val description =
                    if (value == selected) stringResource(R.string.category_option_selected, name) else name
                DropdownMenuItem(
                    text = { Text(name) },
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
