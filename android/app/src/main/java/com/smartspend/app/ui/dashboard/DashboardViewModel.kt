package com.smartspend.app.ui.dashboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.smartspend.app.R
import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.Dashboard
import com.smartspend.app.dashboard.DashboardRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.toUiText
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.YearMonth
import java.time.format.DateTimeParseException
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Loads in init, so every open of the screen (a new back-stack entry) reloads. The first request has no month: the
 * server picks the current month, and that month is the newest one the month menu offers (AC-04.1, AC-04.23).
 */
@HiltViewModel
class DashboardViewModel @Inject constructor(private val repository: DashboardRepository) : ViewModel() {
    private val _state = MutableStateFlow<DashboardState>(DashboardState.Loading())
    val state: StateFlow<DashboardState> = _state.asStateFlow()

    private var requested: YearMonth? = null
    private var latest: YearMonth? = null
    private var shown: MonthNav? = null
    private var categories: List<Category>? = null
    private var job: Job? = null

    init {
        load(null)
    }

    fun retry() = load(requested)

    fun pickMonth(month: YearMonth) {
        if (_state.value is DashboardState.Loading) return
        if (shown?.months?.contains(month) == true) load(month)
    }

    private fun load(month: YearMonth?) {
        requested = month
        job?.cancel()
        _state.value = DashboardState.Loading(month ?: shown?.month)
        job = viewModelScope.launch {
            val dashboard = async { repository.dashboard(month) }
            val names = async { categories?.let { ApiResult.Success(it) } ?: repository.categories() }
            val categoryResult = names.await()
            if (categoryResult is ApiResult.Success) categories = categoryResult.value
            _state.value = try {
                combine(dashboard.await(), categoryResult)
            } catch (_: DateTimeParseException) {
                DashboardState.Error(UiText(R.string.error_generic), shown)
            }
        }
    }

    private fun combine(dashboard: ApiResult<Dashboard>, names: ApiResult<List<Category>>): DashboardState = when {
        dashboard is ApiResult.Failure -> failed(dashboard.failure)
        names is ApiResult.Failure -> failed(names.failure)
        dashboard is ApiResult.Success && names is ApiResult.Success -> show(dashboard.value, names.value)
        else -> failed(ApiFailure.Api(code = null))
    }

    private fun failed(failure: ApiFailure) = DashboardState.Error(failure.toUiText(), shown)

    private fun show(dashboard: Dashboard, names: List<Category>): DashboardState {
        val month = YearMonth.parse(dashboard.current.month)
        if (requested == null) latest = month
        val first = dashboard.firstMonth?.let(YearMonth::parse)
        val nav = MonthNav(month, offeredMonths(latest ?: month, first))
        shown = nav
        val data = dashboard.current
        // A month with only transfers is a normal month: it shows the transfers line, not the empty text (AC-04.24).
        val noActivity = data.spendingByCategory.isEmpty() &&
            data.incomeByCategory.isEmpty() &&
            data.transfersTotalMinor == 0L
        if (noActivity) return DashboardState.Empty(nav)
        return DashboardState.Content(data, dashboard.previous, dashboard.change, names, nav)
    }

    /** [current] and every earlier month down to [first]; only [current] when there is no earlier first month. */
    private fun offeredMonths(current: YearMonth, first: YearMonth?): List<YearMonth> {
        val oldest = minOf(first ?: current, current)
        return generateSequence(current) { it.minusMonths(1) }.takeWhile { it >= oldest }.toList()
    }
}
