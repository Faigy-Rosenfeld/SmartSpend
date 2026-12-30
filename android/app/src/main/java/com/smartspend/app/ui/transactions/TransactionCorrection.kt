package com.smartspend.app.ui.transactions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.Transaction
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
)

/**
 * The screen a list row opens: the transaction, and the categories it can move to. Choosing one sends it at once.
 * Archived categories are not offered (AC-08.31), and nothing else can be edited (AC-08.9).
 */
@Composable
internal fun TransactionCorrection(
    transaction: Transaction,
    categories: List<Category>,
    names: CategoryNames,
    colors: Map<String, CategoryColor?>,
    sending: Boolean,
    onChoose: (String) -> Unit,
) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState())
            .padding(horizontal = 24.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        ScreenTitle(stringResource(R.string.correction_title))
        TransactionRow(transaction, names.label(transaction.categoryId), colors[transaction.categoryId])
        if (sending) LoadingIndicator()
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
    }
}

/** The outcome of a correction (AC-08.11, AC-08.29), or why it failed. */
@Composable
internal fun CorrectionMessage(message: UiText?, onDismiss: () -> Unit) {
    if (message == null) return
    AlertDialog(
        onDismissRequest = onDismiss,
        text = { DescribedText(message.resolve()) },
        confirmButton = { DialogButton(stringResource(R.string.category_dialog_close), onClick = onDismiss) },
    )
}
