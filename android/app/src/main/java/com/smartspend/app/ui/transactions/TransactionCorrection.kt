package com.smartspend.app.ui.transactions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.ui.SecondaryButton
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.ScreenTitle
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.auth.resolve
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.categories.RadioOption
import com.smartspend.app.ui.categories.SwatchFill
import com.smartspend.app.ui.imports.DescribedText
import com.smartspend.app.ui.imports.DialogButton
import com.smartspend.app.ui.imports.SectionTitle

class CorrectionActions(
    val onOpen: (Transaction) -> Unit,
    val onChoose: (String) -> Unit,
    val onClose: () -> Unit,
    val onDismissMessage: () -> Unit,
    val onDelete: () -> Unit,
)

/**
 * The screen a list row opens: the transaction, the categories it can move to, and its delete. Choosing a category
 * sends it at once. Archived categories are not offered (AC-08.31), and nothing else can be edited (AC-08.9).
 */
@Composable
internal fun TransactionCorrection(
    transaction: Transaction,
    categories: List<Category>,
    names: CategoryNames,
    colors: Map<String, CategoryColor?>,
    sending: Boolean,
    deleting: Boolean,
    onChoose: (String) -> Unit,
    onDelete: () -> Unit,
) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ScreenTitle(stringResource(R.string.correction_title))
        TransactionRow(transaction, names.label(transaction.categoryId), colors[transaction.categoryId])
        if (sending && !deleting) LoadingIndicator()
        SectionTitle(R.string.correction_choose_title)
        categories.filterNot { it.archived }.forEach { category ->
            RadioOption(
                label = names.label(category.id),
                selected = category.id == transaction.categoryId,
                enabled = !sending,
                onSelect = { onChoose(category.id) },
                mark = { SwatchFill(category.color, size = 12.dp) },
            )
        }
        HorizontalDivider(
            color = MaterialTheme.colorScheme.outlineVariant,
            modifier = Modifier.padding(vertical = 16.dp),
        )
        if (deleting) {
            LoadingIndicator(Modifier.align(Alignment.CenterHorizontally))
        } else {
            DeleteTransaction(enabled = !sending, onDelete = onDelete)
        }
    }
}

/** The delete button, which only opens the confirmation (AC-08.23). */
@Composable
private fun DeleteTransaction(enabled: Boolean, onDelete: () -> Unit) {
    var confirming by rememberSaveable { mutableStateOf(false) }
    SecondaryButton(
        stringResource(R.string.transaction_delete_button),
        onClick = { confirming = true },
        enabled = enabled,
        danger = true,
    )
    if (!confirming) return
    AlertDialog(
        onDismissRequest = { confirming = false },
        text = { DescribedText(stringResource(R.string.transaction_delete_dialog_message)) },
        confirmButton = {
            DialogButton(stringResource(R.string.category_delete_button)) {
                confirming = false
                onDelete()
            }
        },
        dismissButton = {
            DialogButton(stringResource(R.string.category_form_cancel)) { confirming = false }
        },
    )
}

/** The outcome of a correction (AC-08.11, AC-08.29), or why a correction or a delete failed. */
@Composable
internal fun CorrectionMessage(message: UiText?, onDismiss: () -> Unit) {
    if (message == null) return
    AlertDialog(
        onDismissRequest = onDismiss,
        text = { DescribedText(message.resolve()) },
        confirmButton = { DialogButton(stringResource(R.string.category_dialog_close), onClick = onDismiss) },
    )
}
