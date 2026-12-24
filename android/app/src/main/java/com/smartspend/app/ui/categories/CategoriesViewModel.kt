package com.smartspend.app.ui.categories

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryKind
import com.smartspend.app.categories.CategoriesRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.dashboard.toUiText
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface CategoriesState {
    data object Loading : CategoriesState

    data class Content(val active: List<Category>, val archived: List<Category>, val system: List<Category>) :
        CategoriesState {
        val noCustom: Boolean get() = active.isEmpty() && archived.isEmpty()
    }

    data class Error(val message: UiText) : CategoriesState
}

/** Loads in init, so every open of the screen reloads. A 401 ends the session in the interceptor (AC-01.12). */
@HiltViewModel
class CategoriesViewModel @Inject constructor(private val repository: CategoriesRepository) : ViewModel() {
    private val _state = MutableStateFlow<CategoriesState>(CategoriesState.Loading)
    val state: StateFlow<CategoriesState> = _state.asStateFlow()

    private var job: Job? = null

    init {
        load()
    }

    fun retry() = load()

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
