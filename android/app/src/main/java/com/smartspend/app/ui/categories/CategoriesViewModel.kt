package com.smartspend.app.ui.categories

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.R
import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.CategoryKind
import com.smartspend.app.api.model.CategoryType
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.UpdateCategoryRequest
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

        fun without(id: String): Content = (active + archived + system).filterNot { it.id == id }.toContent()
    }

    data class Error(val message: UiText) : CategoriesState
}

data class CategoryNotice(val message: UiText, val archiveInstead: Category? = null)

/** What the row actions are doing: a request in flight, a delete to confirm, or a failure to show. */
data class CategoryRowState(
    val pending: Boolean = false,
    val deleting: Category? = null,
    val notice: CategoryNotice? = null,
)

private val UNCHANGEABLE = setOf(ErrorCode.CATEGORY_NOT_FOUND, ErrorCode.CATEGORY_READ_ONLY)

/** Loads in init, so every open of the screen reloads. A 401 ends the session in the interceptor (AC-01.12). */
@HiltViewModel
class CategoriesViewModel @Inject constructor(private val repository: CategoriesRepository) : ViewModel() {
    private val _state = MutableStateFlow<CategoriesState>(CategoriesState.Loading)
    val state: StateFlow<CategoriesState> = _state.asStateFlow()

    private val _form = MutableStateFlow<CategoryForm?>(null)
    val form: StateFlow<CategoryForm?> = _form.asStateFlow()

    private val _rows = MutableStateFlow(CategoryRowState())
    val rows: StateFlow<CategoryRowState> = _rows.asStateFlow()

    private val locked: Boolean get() = _rows.value.pending || _form.value?.pending == true

    private var job: Job? = null

    init {
        load()
    }

    fun retry() = load()

    fun openCreate() = open(CategoryForm())

    fun openEdit(category: Category) = open(CategoryForm(editing = category))

    fun closeForm() {
        if (_form.value?.pending != true) _form.value = null
    }

    fun setName(name: String) = editForm { it.copy(name = name, error = null) }

    fun setType(type: CategoryType) = editForm { it.copy(type = type, error = null) }

    fun setColor(color: CategoryColor) = editForm {
        it.copy(color = if (color == it.color && it.editing == null) null else color, error = null)
    }

    fun save() {
        val form = _form.value?.takeIf { !locked && it.hasChanges } ?: return
        form.nameError()?.let { error -> return editForm { it.copy(error = error) } }
        _form.value = form.copy(error = null, pending = true)
        viewModelScope.launch {
            val result = form.editing?.let { repository.update(it.id, form.changes) }
                ?: repository.create(form.create())
            when (result) {
                is ApiResult.Success -> {
                    editContent { it.with(result.value) }
                    _form.value = null
                }
                is ApiResult.Failure -> if (reloadIfUnchangeable(result.failure, form.editing?.id)) {
                    notify(result.failure)
                } else {
                    editForm { it.copy(pending = false, error = result.failure.toCategoryUiText()) }
                }
            }
        }
    }

    fun setArchived(category: Category, archived: Boolean) = rowAction(
        category,
        request = { repository.update(category.id, UpdateCategoryRequest(archived = archived)) },
        onSuccess = { updated -> editContent { it.with(updated) } },
    )

    fun askDelete(category: Category) {
        if (!locked) _rows.value = CategoryRowState(deleting = category)
    }

    fun confirmDelete() {
        val category = _rows.value.deleting ?: return
        rowAction(
            category,
            request = { repository.delete(category.id) },
            onSuccess = {
                editContent { it.without(category.id) }
                closeFormOf(category.id)
            },
        )
    }

    fun dismissDialog() {
        _rows.update { it.copy(deleting = null, notice = null) }
    }

    private fun <T> rowAction(category: Category, request: suspend () -> ApiResult<T>, onSuccess: (T) -> Unit) {
        if (locked) return
        _rows.value = CategoryRowState(pending = true)
        viewModelScope.launch {
            val result = request()
            _rows.value = CategoryRowState()
            when (result) {
                is ApiResult.Success -> onSuccess(result.value)
                is ApiResult.Failure -> {
                    reloadIfUnchangeable(result.failure, category.id)
                    notify(result.failure, category)
                }
            }
        }
    }

    private fun reloadIfUnchangeable(failure: ApiFailure, id: String?): Boolean {
        if ((failure as? ApiFailure.Api)?.code !in UNCHANGEABLE) return false
        closeFormOf(id)
        load()
        return true
    }

    private fun notify(failure: ApiFailure, category: Category? = null) {
        val code = (failure as? ApiFailure.Api)?.code
        val message = if (code == ErrorCode.CATEGORY_NAME_TAKEN && category?.archived == true) {
            UiText(R.string.category_error_restore_name_taken)
        } else {
            failure.toCategoryUiText()
        }
        val archiveInstead = category?.takeIf { code == ErrorCode.CATEGORY_IN_USE && !it.archived }
        _rows.update { it.copy(notice = CategoryNotice(message, archiveInstead)) }
    }

    private fun closeFormOf(id: String?) {
        if (_form.value?.editing?.id == id) _form.value = null
    }

    private fun editContent(change: (CategoriesState.Content) -> CategoriesState.Content) {
        _state.update { if (it is CategoriesState.Content) change(it) else it }
    }

    private fun open(form: CategoryForm) {
        if (!locked) _form.value = form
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
