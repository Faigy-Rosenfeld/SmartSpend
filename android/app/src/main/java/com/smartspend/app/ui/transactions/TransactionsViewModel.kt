package com.smartspend.app.ui.transactions

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.categories.CategoriesRepository
import com.smartspend.app.transactions.TransactionsRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.dashboard.toUiText
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class TransactionsState(
    val items: List<Transaction> = emptyList(),
    val categories: List<Category> = emptyList(),
    val nextCursor: String? = null,
    val loaded: Boolean = false,
    val loading: Boolean = false,
    val error: UiText? = null,
)

/**
 * The user's transactions in the API's order, one page at a time. The first load also needs the categories, because a
 * row cannot be drawn without its category name and color.
 */
@HiltViewModel
class TransactionsViewModel @Inject constructor(
    private val transactions: TransactionsRepository,
    private val categories: CategoriesRepository,
) : ViewModel() {
    private val _state = MutableStateFlow(TransactionsState())
    val state: StateFlow<TransactionsState> = _state.asStateFlow()

    init {
        loadMore()
    }

    /** First page, next page, or a retry after an error: it always asks for the page after the last one shown. */
    fun loadMore() {
        val current = _state.value
        if (current.loading || (current.loaded && current.nextCursor == null)) return
        _state.value = current.copy(loading = true, error = null)
        viewModelScope.launch {
            val known = async {
                if (current.loaded) ApiResult.Success(current.categories) else categories.list()
            }
            val page = transactions.page(current.nextCursor)
            val names = known.await()
            _state.value = when (page) {
                is ApiResult.Failure -> current.failed(page.failure)
                is ApiResult.Success -> when (names) {
                    is ApiResult.Failure -> current.failed(names.failure)
                    is ApiResult.Success -> TransactionsState(
                        items = current.items + page.value.items,
                        categories = names.value,
                        nextCursor = page.value.nextCursor,
                        loaded = true,
                    )
                }
            }
        }
    }

    private fun TransactionsState.failed(failure: ApiFailure) = copy(loading = false, error = failure.toUiText())
}
