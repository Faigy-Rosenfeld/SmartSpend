package com.smartspend.app.ui.imports

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.smartspend.app.R
import com.smartspend.app.imports.ImportFile
import com.smartspend.app.ui.AppCard
import com.smartspend.app.ui.ScreenWithBackBar
import com.smartspend.app.ui.auth.AuthColumn
import com.smartspend.app.ui.auth.AuthTextField
import com.smartspend.app.ui.auth.LinkButton
import com.smartspend.app.ui.auth.LoadingIndicator
import com.smartspend.app.ui.auth.MessageText
import com.smartspend.app.ui.auth.ScreenTitle

class ImportFlowActions(
    val onSelect: (String) -> Unit = {},
    val onCreateSource: (String) -> Unit = {},
    val onPickFile: () -> Unit = {},
    val onRetry: () -> Unit = {},
    val onConfirm: () -> Unit = {},
    val onCancel: () -> Unit = {},
    val onStartOver: () -> Unit = {},
    val onClose: () -> Unit = {},
)

@Composable
fun ImportFlowScreen(onClose: () -> Unit, viewModel: ImportFlowViewModel = hiltViewModel()) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val resolver = LocalContext.current.applicationContext.contentResolver
    // The system file picker (Storage Access Framework): no storage permission is needed.
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.uploadPicked { ImportFile.fromUri(resolver, uri) }
    }
    ImportFlowContent(
        state,
        ImportFlowActions(
            onSelect = viewModel::select,
            onCreateSource = viewModel::createSource,
            onPickFile = { picker.launch(arrayOf("*/*")) },
            onRetry = viewModel::loadSources,
            onConfirm = viewModel::commit,
            onCancel = viewModel::cancel,
            onStartOver = viewModel::startOver,
            onClose = onClose,
        ),
    )
}

/** Stateless: it only draws the state it is given. */
@Composable
fun ImportFlowContent(state: ImportFlowState, actions: ImportFlowActions) {
    var leaving by rememberSaveable { mutableStateOf(false) }
    // On the preview the arrow opens the same leave dialog as the system back button, and waits while a call runs.
    val onBack = when (state.step) {
        FlowStep.SOURCES -> actions.onClose
        FlowStep.PREVIEW -> ({ leaving = true })
        else -> null
    }
    ScreenWithBackBar(onBack, backEnabled = !(state.step == FlowStep.PREVIEW && state.busy)) {
        when (state.step) {
            FlowStep.SOURCES -> SourceStep(state, actions)
            FlowStep.UPLOADING -> AuthColumn(stringResource(R.string.import_title)) {
                AppCard {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        DescribedText(stringResource(R.string.uploading_message))
                        LoadingIndicator()
                    }
                }
            }
            FlowStep.PREVIEW -> PreviewStep(state, actions, leaving) { leaving = it }
            FlowStep.SUMMARY -> SummaryStep(state, actions)
        }
    }
}

@Composable
private fun SourceStep(state: ImportFlowState, actions: ImportFlowActions) {
    var name by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(state.sources.size) { name = "" }
    AuthColumn(stringResource(R.string.import_title)) {
        state.notice?.let { MessageText(it, isError = false) }
        state.error?.let { MessageText(it, isError = true) }
        if (state.busy) LoadingIndicator()
        if (!state.sourcesLoaded && !state.busy) {
            LinkButton(stringResource(R.string.retry_button), enabled = true, onClick = actions.onRetry)
        }
        if (state.sourcesLoaded) {
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SectionTitle(R.string.import_sources_title)
                    if (state.sources.isEmpty()) DescribedText(stringResource(R.string.import_no_sources))
                    state.sources.forEach {
                        SourceItem(it.name, it.id == state.selectedSourceId) { actions.onSelect(it.id) }
                    }
                    // The repository trims the name before it is sent; the early hint only mirrors the 1 to 40 character rule.
                    AuthTextField(
                        label = stringResource(R.string.source_name_label),
                        value = name,
                        onValueChange = { name = it },
                        error = state.nameError,
                        enabled = !state.busy,
                        keyboardType = androidx.compose.ui.text.input.KeyboardType.Text,
                    )
                    ActionButton(
                        stringResource(R.string.create_source_button),
                        !state.busy,
                        { actions.onCreateSource(name) },
                        primary = false,
                    )
                }
            }
            AppCard {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    DescribedText(stringResource(R.string.pick_file_hint))
                    if (state.selectedSourceId == null) DescribedText(stringResource(R.string.select_source_first))
                    ActionButton(
                        stringResource(R.string.pick_file_button),
                        enabled = !state.busy && state.selectedSourceId != null,
                        onClick = actions.onPickFile,
                    )
                }
            }
        }
    }
}

/** A source name is shown exactly as typed (ADR-0013); only the description around it is a string resource. */
@Composable
private fun SourceItem(name: String, selected: Boolean, onSelect: () -> Unit) {
    val description = stringResource(
        if (selected) R.string.import_source_item_selected else R.string.import_source_item,
        name,
    )
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .selectable(selected = selected, role = Role.RadioButton, onClick = onSelect)
            .described(description),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RadioButton(selected = selected, onClick = null)
        Text(text = name, modifier = Modifier.padding(start = 8.dp))
    }
}

@Composable
private fun PreviewStep(
    state: ImportFlowState,
    actions: ImportFlowActions,
    leaving: Boolean,
    setLeaving: (Boolean) -> Unit,
) {
    val detail = state.detail ?: return
    // Backing out is not silent: the user must confirm, cancel or stay (AC-02.7). The import stays previewed 24 hours.
    BackHandler(enabled = !state.busy) { setLeaving(true) }
    Column(
        modifier = Modifier.fillMaxSize().padding(horizontal = 24.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(
            modifier = Modifier.weight(1f).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            ScreenTitle(stringResource(R.string.preview_title))
            state.error?.let { MessageText(it, isError = true) }
            ImportDetailBody(detail)
        }
        if (state.busy) LoadingIndicator()
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
            Box(modifier = Modifier.weight(1f)) {
                ActionButton(stringResource(R.string.confirm_import_button), !state.busy, actions.onConfirm)
            }
            Box(modifier = Modifier.weight(1f)) {
                ActionButton(stringResource(R.string.cancel_import_button), !state.busy, actions.onCancel, false)
            }
        }
    }
    if (leaving) {
        AlertDialog(
            onDismissRequest = { setLeaving(false) },
            title = { DescribedText(stringResource(R.string.leave_dialog_title)) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    DescribedText(stringResource(R.string.leave_dialog_message))
                    DialogButton(R.string.leave_dialog_stay) { setLeaving(false) }
                }
            },
            confirmButton = {
                DialogButton(R.string.confirm_import_button) {
                    setLeaving(false)
                    actions.onConfirm()
                }
            },
            dismissButton = {
                DialogButton(R.string.cancel_import_button) {
                    setLeaving(false)
                    actions.onCancel()
                }
            },
        )
    }
}

@Composable
private fun DialogButton(label: Int, onClick: () -> Unit) {
    val text = stringResource(label)
    TextButton(onClick = onClick, modifier = Modifier.described(text)) { Text(text) }
}

/** Built from the commit response only: imported, duplicate and rejected counts (AC-02.2, AC-02.4). */
@Composable
private fun SummaryStep(state: ImportFlowState, actions: ImportFlowActions) {
    val counts = state.detail?.counts ?: return
    AuthColumn(stringResource(R.string.summary_title)) {
        CountGrid(
            listOf(
                R.string.count_imported to counts.imported,
                R.string.count_duplicates to counts.duplicates,
                R.string.count_rejected to counts.rejected,
            ),
        )
        ActionButton(stringResource(R.string.import_another_button), true, actions.onStartOver)
        ActionButton(stringResource(R.string.done_button), true, actions.onClose, primary = false)
    }
}
