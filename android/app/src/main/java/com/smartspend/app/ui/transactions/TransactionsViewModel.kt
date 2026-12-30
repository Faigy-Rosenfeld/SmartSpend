package com.smartspend.app.ui.transactions

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.categories.CategoriesRepository
import com.smartspend.app.dashboard.DashboardRepository
import com.smartspend.app.transactions.TransactionsFilter
import com.smartspend.app.transactions.TransactionsRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.toUiText
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Clock
import java.time.YearMonth
import java.time.format.DateTimeParseException
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class TransactionsState(
    val items: List<Transaction> = emptyList(),
    val categories: List<Category> = emptyList(),
    val nextCursor: String? = null,
    val loaded: Boolean = false,
    val loading: Boolean = false,
    val error: UiText? = null,
    val filter: TransactionsFilter = TransactionsFilter(),
    /** The months the filter offers, newest first. */
    val months: List<YearMonth> = emptyList(),
)

/**
 * The user's transactions in the API's order, one page at a time. The first load also needs the categories, because a
 * row cannot be drawn without its category name and color. The month choices load on their own, so their failure never
 * blocks the list (AC-08.35). A retry or a filter change also loads them again if they never arrived.
 */
@HiltViewModel
class TransactionsViewModel @Inject constructor(
    private val transactions: TransactionsRepository,
    private val categories: CategoriesRepository,
    private val dashboard: DashboardRepository,
    clock: Clock,
) : ViewModel() {
    private val _state = MutableStateFlow(TransactionsState(months = listOf(YearMonth.now(clock))))
    val state: StateFlow<TransactionsState> = _state.asStateFlow()

    private var pageLoad: Job? = null
    private var monthsLoad: Job? = null
    private var monthsLoaded = false

    init {
        loadMonths()
        loadMore()
    }

    fun filterByMonth(month: YearMonth?) = apply(_state.value.filter.copy(month = month))

    fun filterByCategory(categoryId: String?) = apply(_state.value.filter.copy(categoryId = categoryId))

    /** First page, next page, or a retry after an error: it always asks for the page after the last one shown. */
    fun loadMore() {
        val current = _state.value
        if (current.loading || (current.loaded && current.nextCursor == null)) return
        _state.value = current.copy(loading = true, error = null)
        if (current.error != null) loadMonths()
        pageLoad = viewModelScope.launch {
            val known = async {
                if (current.categories.isEmpty()) categories.list() else ApiResult.Success(current.categories)
            }
            val page = transactions.page(current.nextCursor, current.filter)
            val names = known.await()
            ensureActive()
            _state.update {
                when (page) {
                    is ApiResult.Failure -> it.failed(page.failure)
                    is ApiResult.Success -> when (names) {
                        is ApiResult.Failure -> it.failed(names.failure)
                        is ApiResult.Success -> it.copy(
                            items = current.items + page.value.items,
                            categories = names.value,
                            nextCursor = page.value.nextCursor,
                            loaded = true,
                            loading = false,
                        )
                    }
                }
            }
        }
    }

    /** Cancels the running load, so its answer never appears under the new filter, and starts from the first page. */
    private fun apply(filter: TransactionsFilter) {
        val current = _state.value
        if (filter == current.filter) return
        pageLoad?.cancel()
        _state.value = TransactionsState(categories = current.categories, filter = filter, months = current.months)
        loadMonths()
        loadMore()
    }

    private fun loadMonths() {
        if (monthsLoaded || monthsLoad?.isActive == true) return
        monthsLoad = viewModelScope.launch {
            val answer = dashboard.dashboard() as? ApiResult.Success ?: return@launch
            val months = try {
                monthsBack(
                    from = YearMonth.parse(answer.value.current.month),
                    first = answer.value.firstMonth?.let(YearMonth::parse),
                )
            } catch (_: DateTimeParseException) {
                return@launch
            }
            monthsLoaded = true
            _state.update { it.copy(months = months) }
        }
    }

    /** [from] and every earlier month down to [first]; only [from] when there is no earlier first month (AC-08.30). */
    private fun monthsBack(from: YearMonth, first: YearMonth?): List<YearMonth> {
        val oldest = first?.coerceAtMost(from) ?: from
        return generateSequence(from) { it.minusMonths(1) }.takeWhile { it >= oldest }.toList()
    }

    private fun TransactionsState.failed(failure: ApiFailure) = copy(loading = false, error = failure.toUiText())
}
