package com.smartspend.app.ui.imports

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.R
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ImportDetail
import com.smartspend.app.api.model.ImportSource
import com.smartspend.app.api.model.ImportSummary
import com.smartspend.app.imports.ImportFailure
import com.smartspend.app.imports.ImportFile
import com.smartspend.app.imports.ImportResult
import com.smartspend.app.imports.ImportsRepository
import com.smartspend.app.ui.auth.UiText
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class FlowStep { SOURCES, UPLOADING, PREVIEW, SUMMARY }

/** What the import flow renders. [detail] is the preview in PREVIEW and the commit result in SUMMARY. */
data class ImportFlowState(
    val step: FlowStep = FlowStep.SOURCES,
    val sourcesLoaded: Boolean = false,
    val sources: List<ImportSource> = emptyList(),
    val selectedSourceId: String? = null,
    val busy: Boolean = false,
    val error: UiText? = null,
    val notice: UiText? = null,
    val nameError: UiText? = null,
    val detail: ImportDetail? = null,
)

/** Source, upload, preview, then confirm or cancel (AC-02.18). One call at a time; the server stays the authority. */
@HiltViewModel
class ImportFlowViewModel @Inject constructor(private val repository: ImportsRepository) : ViewModel() {
    private val _state = MutableStateFlow(ImportFlowState())
    val state: StateFlow<ImportFlowState> = _state.asStateFlow()

    init {
        loadSources()
    }

    fun loadSources() {
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch {
            when (val result = repository.sources()) {
                is ImportResult.Success -> _state.update {
                    it.copy(
                        busy = false,
                        sourcesLoaded = true,
                        sources = result.value,
                        selectedSourceId = it.selectedSourceId ?: result.value.singleOrNull()?.id,
                    )
                }
                is ImportResult.Failure -> _state.update {
                    it.copy(busy = false, error = result.failure.toUiText())
                }
            }
        }
    }

    fun select(sourceId: String) = _state.update { it.copy(selectedSourceId = sourceId) }

    fun createSource(name: String) {
        if (_state.value.busy) return
        val early = sourceNameError(name)
        if (early != null) {
            _state.update { it.copy(nameError = early) }
            return
        }
        _state.update { it.copy(busy = true, error = null, nameError = null, notice = null) }
        viewModelScope.launch {
            when (val result = repository.createSource(name)) {
                is ImportResult.Success -> _state.update {
                    it.copy(busy = false, sources = it.sources + result.value, selectedSourceId = result.value.id)
                }
                is ImportResult.Failure -> _state.update { it.copy(busy = false, error = result.failure.toUiText()) }
            }
        }
    }

    /** A file over 5,000,000 bytes is refused by the repository before any request is made (ADR-0026 §8). */
    fun upload(file: ImportFile) = startUpload { file }

    /** Like [upload], but [resolve] (it reads the file size from the picker) runs off the main thread. */
    fun uploadPicked(resolve: () -> ImportFile) = startUpload { withContext(Dispatchers.IO) { resolve() } }

    private fun startUpload(file: suspend () -> ImportFile) {
        val current = _state.value
        val sourceId = current.selectedSourceId
        if (current.busy || current.step != FlowStep.SOURCES || sourceId == null) return
        _state.update { it.copy(step = FlowStep.UPLOADING, busy = true, error = null, notice = null) }
        viewModelScope.launch {
            when (val result = repository.upload(file(), sourceId)) {
                is ImportResult.Success ->
                    _state.update { it.copy(step = FlowStep.PREVIEW, busy = false, detail = result.value) }
                is ImportResult.Failure ->
                    _state.update { it.copy(step = FlowStep.SOURCES, busy = false, error = result.failure.toUiText()) }
            }
        }
    }

    fun commit() = finish { id ->
        when (val result = repository.commit(id)) {
            is ImportResult.Success -> _state.update {
                it.copy(step = FlowStep.SUMMARY, busy = false, detail = result.value)
            }
            is ImportResult.Failure -> failPreview(result.failure)
        }
    }

    fun cancel() = finish { id ->
        when (val result = repository.cancel(id)) {
            is ImportResult.Success -> _state.update {
                startOver(it).copy(notice = UiText(R.string.import_cancelled_notice))
            }
            is ImportResult.Failure -> failPreview(result.failure)
        }
    }

    /** Back at the start of the flow, keeping the sources already loaded. */
    fun startOver() = _state.update { startOver(it) }

    private fun startOver(state: ImportFlowState) = ImportFlowState(
        sourcesLoaded = state.sourcesLoaded,
        sources = state.sources,
        selectedSourceId = state.selectedSourceId,
    )

    private fun finish(call: suspend (String) -> Unit) {
        val current = _state.value
        val id = current.detail?.id
        if (current.busy || current.step != FlowStep.PREVIEW || id == null) return
        _state.update { it.copy(busy = true, error = null) }
        viewModelScope.launch { call(id) }
    }

    /** A retry stays possible after a server or network error; an import that is gone sends the user to the start. */
    private fun failPreview(failure: ImportFailure) {
        val text = failure.toUiText()
        val final = failure is ImportFailure.Api &&
            failure.code in setOf(ErrorCode.IMPORT_EXPIRED, ErrorCode.IMPORT_NOT_PENDING, ErrorCode.IMPORT_NOT_FOUND)
        _state.update { if (final) startOver(it).copy(error = text) else it.copy(busy = false, error = text) }
    }

    private fun sourceNameError(raw: String): UiText? = when {
        raw.trim().isEmpty() -> UiText(R.string.field_source_name_required)
        raw.trim().length > MAX_SOURCE_NAME -> UiText(R.string.field_source_name_too_long)
        else -> null
    }

    private companion object {
        const val MAX_SOURCE_NAME = 40
    }
}

data class HistoryState(
    val items: List<ImportSummary> = emptyList(),
    val nextCursor: String? = null,
    val loaded: Boolean = false,
    val loading: Boolean = false,
    val error: UiText? = null,
)

/** The user's imports, newest first, 50 per page; the next page loads when the list is scrolled to its end. */
@HiltViewModel
class ImportHistoryViewModel @Inject constructor(private val repository: ImportsRepository) : ViewModel() {
    private val _state = MutableStateFlow(HistoryState())
    val state: StateFlow<HistoryState> = _state.asStateFlow()

    init {
        loadMore()
    }

    /** First page, next page, or a retry after an error: it always asks for the page after the last one shown. */
    fun loadMore() {
        val current = _state.value
        if (current.loading || (current.loaded && current.nextCursor == null)) return
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            when (val result = repository.history(current.nextCursor)) {
                is ImportResult.Success -> _state.update {
                    it.copy(
                        items = it.items + result.value.items,
                        nextCursor = result.value.nextCursor,
                        loaded = true,
                        loading = false,
                    )
                }
                is ImportResult.Failure -> _state.update { it.copy(loading = false, error = result.failure.toUiText()) }
            }
        }
    }
}

data class DetailState(val detail: ImportDetail? = null, val error: UiText? = null)

/** One import's detail (GET /imports/{id}); the sample is present only while the import is previewed. */
@HiltViewModel
class ImportDetailViewModel @Inject constructor(private val repository: ImportsRepository, handle: SavedStateHandle) :
    ViewModel() {
    private val id: String = checkNotNull(handle["id"])
    private val _state = MutableStateFlow(DetailState())
    val state: StateFlow<DetailState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        _state.value = DetailState()
        viewModelScope.launch {
            _state.value = when (val result = repository.detail(id)) {
                is ImportResult.Success -> DetailState(detail = result.value)
                is ImportResult.Failure -> DetailState(error = result.failure.toUiText())
            }
        }
    }
}
