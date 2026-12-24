package com.smartspend.app.ui.categories

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.CategoryKind
import com.smartspend.app.api.model.CategoryType
import com.smartspend.app.categories.CategoriesRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.dashboard.toUiText
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface CategoriesState {
    data object Loading : CategoriesState

    data class Content(val active: List<Category>, val archived: List<Category>, val system: List<Category>) :
        CategoriesState {
        val noCustom: Boolean get() = active.isEmpty() && archived.isEmpty()

        fun with(category: Category): Content {
            val all = active + archived + system
            val replaced = all.map { if (it.id == category.id) category else it }
            return (if (all.any { it.id == category.id }) replaced else all + category).toContent()
        }
    }

    data class Error(val message: UiText) : CategoriesState
}

/** Loads in init, so every open of the screen reloads. A 401 ends the session in the interceptor (AC-01.12). */
@HiltViewModel
class CategoriesViewModel @Inject constructor(private val repository: CategoriesRepository) : ViewModel() {
    private val _state = MutableStateFlow<CategoriesState>(CategoriesState.Loading)
    val state: StateFlow<CategoriesState> = _state.asStateFlow()

    private val _form = MutableStateFlow<CategoryForm?>(null)
    val form: StateFlow<CategoryForm?> = _form.asStateFlow()

    private var job: Job? = null

    init {
        load()
    }

    fun retry() = load()

    fun openCreate() {
        _form.value = CategoryForm()
    }

    fun openEdit(category: Category) {
        _form.value = CategoryForm(editing = category)
    }

    fun closeForm() {
        if (_form.value?.pending != true) _form.value = null
    }

    fun setName(name: String) = editForm { it.copy(name = name, error = null) }

    fun setType(type: CategoryType) = editForm { it.copy(type = type, error = null) }

    fun setColor(color: CategoryColor) = editForm {
        it.copy(color = if (color == it.color && it.editing == null) null else color, error = null)
    }

    fun save() {
        val form = _form.value?.takeIf { !it.pending && it.hasChanges } ?: return
        form.nameError()?.let { error -> return editForm { it.copy(error = error) } }
        _form.value = form.copy(error = null, pending = true)
        viewModelScope.launch {
            val editing = form.editing
            val result = if (editing !=
                null
            ) {
                repository.update(editing.id, form.changes)
            } else {
                repository.create(form.create())
            }
            when (result) {
                is ApiResult.Success -> {
                    (_state.value as? CategoriesState.Content)?.let { _state.value = it.with(result.value) }
                    _form.value = null
                }
                is ApiResult.Failure -> editForm { it.copy(pending = false, error = result.failure.toCategoryUiText()) }
            }
        }
    }

    private fun editForm(change: (CategoryForm) -> CategoryForm) {
        _form.update { it?.let(change) }
    }

    private fun load() {
        job?.cancel()
        _state.value = CategoriesState.Loading
        job = viewModelScope.launch {
            _state.value = when (val result = repository.list()) {
                is ApiResult.Success -> result.value.toContent()
                is ApiResult.Failure -> CategoriesState.Error(result.failure.toUiText())
            }
        }
    }
}

private fun List<Category>.toContent(): CategoriesState.Content {
    val (custom, system) = partition { it.kind == CategoryKind.custom }
    val (archived, active) = custom.partition { it.archived }
    return CategoriesState.Content(active, archived, system)
}
