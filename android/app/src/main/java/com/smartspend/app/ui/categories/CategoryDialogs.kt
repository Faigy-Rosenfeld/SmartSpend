package com.smartspend.app.ui.categories

import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.smartspend.app.R
import com.smartspend.app.ui.auth.resolve
import com.smartspend.app.ui.imports.DescribedText
import com.smartspend.app.ui.imports.DialogButton

@Composable
internal fun CategoryDialogs(rows: CategoryRowState, actions: CategoryRowActions) {
    rows.deleting?.let { category ->
        val name = category.name.orEmpty()
        AlertDialog(
            onDismissRequest = actions.onDismiss,
            title = { DescribedText(stringResource(R.string.category_delete_dialog_title)) },
            text = { DescribedText(stringResource(R.string.category_delete_dialog_message, name)) },
            confirmButton = {
                DialogButton(
                    stringResource(R.string.category_delete_button),
                    stringResource(R.string.category_delete_description, name),
                    actions.onConfirmDelete,
                )
            },
            dismissButton = {
                DialogButton(stringResource(R.string.category_form_cancel), onClick = actions.onDismiss)
            },
        )
    }
    rows.notice?.let { notice ->
        AlertDialog(
            onDismissRequest = actions.onDismiss,
            text = { DescribedText(notice.message.resolve()) },
            confirmButton = {
                DialogButton(stringResource(R.string.category_dialog_close), onClick = actions.onDismiss)
            },
            dismissButton = notice.archiveInstead?.let { category ->
                {
                    DialogButton(
                        stringResource(R.string.category_archive_button),
                        stringResource(R.string.category_archive_description, category.name.orEmpty()),
                    ) {
                        actions.onDismiss()
                        actions.onSetArchived(category, true)
                    }
                }
            },
        )
    }
}
