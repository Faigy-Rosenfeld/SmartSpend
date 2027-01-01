package com.smartspend.app.ui

import com.smartspend.app.R
import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.Dashboard
import com.smartspend.app.dashboard.DashboardFixtures
import com.smartspend.app.dashboard.DashboardRepository
import com.smartspend.app.dashboard.DashboardRepositoryImpl
import com.smartspend.app.dashboard.FakeCategoriesApi
import com.smartspend.app.dashboard.FakeDashboardApi
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.categories.CategoryNames
import com.smartspend.app.ui.dashboard.DashboardState
import com.smartspend.app.ui.dashboard.DashboardViewModel
import com.smartspend.app.ui.dashboard.toFigures
import java.time.YearMonth
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** The dashboard states, the month menu's choices and the reload on every open (AC-04.1, .8, .23). Synthetic data, no network. */
@OptIn(ExperimentalCoroutinesApi::class)
class DashboardViewModelTest {
    private val dashboardApi = FakeDashboardApi()
    private val categoriesApi = FakeCategoriesApi()
    private val repository = DashboardRepositoryImpl(dashboardApi, categoriesApi)

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun month(
        month: String,
        first: String? = "2026-09",
        spending: String = "[]",
        total: Long = 0,
        transfers: Long = 0,
    ) = """
        {"current": {"month": "$month", "currency": "ILS", "totalIncomeMinor": 0, "totalExpensesMinor": $total,
          "netCashFlowMinor": ${-total}, "transfersTotalMinor": $transfers,
          "spendingByCategory": $spending, "incomeByCategory": []},
         "previous": {"month": "2026-01", "currency": "ILS", "totalIncomeMinor": 0, "totalExpensesMinor": 0,
          "netCashFlowMinor": 0, "transfersTotalMinor": 0, "spendingByCategory": [], "incomeByCategory": []},
         "change": {"totalIncome": null, "totalExpenses": null, "netCashFlow": null},
         "firstMonth": ${first?.let { "\"$it\"" }}}
    """.trimIndent()

    private val twoRows =
        """[{"categoryId": "shopping", "amountMinor": 1}, {"categoryId": "groceries", "amountMinor": 2}]"""

    private val credit = """[{"categoryId": "groceries", "amountMinor": -3000}]"""

    private val someSpending = """[{"categoryId": "groceries", "amountMinor": 100}]"""

    private fun answer(month: String, first: String? = "2026-09") =
        dashboardApi.on(200, month(month, first, someSpending, 100))

    private fun viewModel(vararg months: String, first: String? = "2026-09"): DashboardViewModel {
        months.forEach { answer(it, first) }
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        return DashboardViewModel(repository)
    }

    private fun DashboardViewModel.content() = state.value as DashboardState.Content

    private fun DashboardViewModel.error() = state.value as DashboardState.Error

    private fun months(vararg of2026: Int) = of2026.map { YearMonth.of(2026, it) }

    @Test
    fun itIsLoadingUntilTheAnswerArrivesThenShowsContent() {
        val gate = CompletableDeferred<ApiResult<Dashboard>>()
        val gated = object : DashboardRepository {
            override suspend fun dashboard(month: YearMonth?) = gate.await()

            override suspend fun categories(): ApiResult<List<Category>> = ApiResult.Success(emptyList())
        }
        val viewModel = DashboardViewModel(gated)
        assertEquals(DashboardState.Loading(), viewModel.state.value)
        gate.complete(ApiResult.Success(ApiJson.decodeFromString<Dashboard>(month("2026-11", "2026-09", someSpending))))
        assertTrue(viewModel.state.value is DashboardState.Content)
    }

    @Test
    fun theFirstRequestHasNoMonthSoTheServerPicksTheCurrentOne() {
        val viewModel = viewModel("2026-11")
        assertEquals(listOf<String?>(null), dashboardApi.months)
        assertEquals(YearMonth.of(2026, 11), viewModel.content().nav.month)
    }

    @Test
    fun aMonthWithNoActivityIsEmptyAndKeepsItsMonthChoices() {
        dashboardApi.on(200, month("2026-12", "2026-10"))
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        val viewModel = DashboardViewModel(repository)
        val empty = viewModel.state.value as DashboardState.Empty
        assertEquals(YearMonth.of(2026, 12), empty.nav.month)
        assertEquals(months(12, 11, 10), empty.nav.months)
    }

    @Test
    fun aMonthWithOnlyTransfersIsContentNotEmpty() {
        dashboardApi.on(200, month("2026-11", transfers = -30_000))
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        val content = DashboardViewModel(repository).content()
        assertEquals(-30_000L, content.month.transfersTotalMinor)
        assertTrue(content.month.spendingByCategory.isEmpty())
    }

    @Test
    fun aNetworkFailureShowsTheErrorAndRetryLoadsTheSameRequestAgain() {
        dashboardApi.onIoError()
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        val viewModel = DashboardViewModel(repository)
        assertEquals(UiText(R.string.error_network), viewModel.error().message)
        answer("2026-11")
        viewModel.retry()
        assertTrue(viewModel.state.value is DashboardState.Content)
        assertEquals(listOf<String?>(null, null), dashboardApi.months)
    }

    @Test
    fun apiCodesMapToHebrewTextAndAnUnknownCodeGivesTheGenericOne() {
        dashboardApi.onError(401, "AUTH_UNAUTHENTICATED")
        dashboardApi.onError(500, "INTERNAL_ERROR")
        dashboardApi.onError(418, "SOMETHING_NEW")
        repeat(3) { categoriesApi.on(200, DashboardFixtures.CATEGORIES) }
        val viewModel = DashboardViewModel(repository)
        assertEquals(UiText(R.string.error_unauthenticated), viewModel.error().message)
        viewModel.retry()
        assertEquals(UiText(R.string.error_internal), viewModel.error().message)
        viewModel.retry()
        assertEquals(UiText(R.string.error_generic), viewModel.error().message)
    }

    @Test
    fun aFailedCategoryListIsAnErrorToo() {
        answer("2026-11")
        categoriesApi.onIoError()
        assertEquals(UiText(R.string.error_network), DashboardViewModel(repository).error().message)
    }

    @Test
    fun anEarliestTransactionThreeMonthsBackOffersFourMonthsNewestFirst() {
        val viewModel = viewModel("2026-11", first = "2026-08")
        assertEquals(months(11, 10, 9, 8), viewModel.content().nav.months)
    }

    @Test
    fun withNoTransactionsOnlyTheCurrentMonthIsOffered() {
        val viewModel = viewModel("2026-11", first = null)
        assertEquals(months(11), viewModel.content().nav.months)
    }

    @Test
    fun aFirstMonthAfterTheCurrentOneOffersNoFutureMonth() {
        val viewModel = viewModel("2026-11", first = "2027-01")
        assertEquals(months(11), viewModel.content().nav.months)
    }

    @Test
    fun pickingAnOldMonthAsksForItAndTheLaterMonthsStayOffered() {
        val viewModel = viewModel("2026-11", "2026-09", "2026-11")
        viewModel.pickMonth(YearMonth.of(2026, 9))
        assertEquals(YearMonth.of(2026, 9), viewModel.content().nav.month)
        assertEquals(months(11, 10, 9), viewModel.content().nav.months)
        viewModel.pickMonth(YearMonth.of(2026, 11))
        assertEquals(listOf(null, "2026-09", "2026-11"), dashboardApi.months)
        assertEquals(1, categoriesApi.calls)
    }

    @Test
    fun aMonthThatIsNotOfferedIsNotRequested() {
        val viewModel = viewModel("2026-11")
        viewModel.pickMonth(YearMonth.of(2026, 8))
        viewModel.pickMonth(YearMonth.of(2026, 12))
        assertEquals(1, dashboardApi.calls)
    }

    @Test
    fun whileAMonthLoadsTheStateKeepsThatMonthAndAnotherPickDoesNothing() {
        answer("2026-11")
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        val gate = CompletableDeferred<ApiResult<Dashboard>>()
        val gated = object : DashboardRepository {
            override suspend fun dashboard(month: YearMonth?) =
                if (month == null) repository.dashboard(null) else gate.await()

            override suspend fun categories() = repository.categories()
        }
        val viewModel = DashboardViewModel(gated)
        viewModel.pickMonth(YearMonth.of(2026, 10))
        assertEquals(DashboardState.Loading(YearMonth.of(2026, 10)), viewModel.state.value)
        viewModel.pickMonth(YearMonth.of(2026, 9))
        viewModel.pickMonth(YearMonth.of(2026, 11))
        assertEquals(DashboardState.Loading(YearMonth.of(2026, 10)), viewModel.state.value)
        assertEquals(1, dashboardApi.calls)
    }

    @Test
    fun afterAFailedPickTheMenuStillLoadsAMonth() {
        val viewModel = viewModel("2026-11")
        dashboardApi.onIoError()
        viewModel.pickMonth(YearMonth.of(2026, 10))
        answer("2026-11")
        viewModel.pickMonth(YearMonth.of(2026, 11))
        assertEquals(YearMonth.of(2026, 11), viewModel.content().nav.month)
        assertEquals(listOf(null, "2026-10", "2026-11"), dashboardApi.months)
    }

    @Test
    fun aMalformedMonthFromTheServerShowsTheGenericErrorInsteadOfCrashing() {
        answer("not-a-month")
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        assertEquals(UiText(R.string.error_generic), DashboardViewModel(repository).error().message)
    }

    @Test
    fun retryAfterAFailedPickAsksForTheChosenMonthAndKeepsTheChoices() {
        val viewModel = viewModel("2026-11")
        dashboardApi.onIoError()
        viewModel.pickMonth(YearMonth.of(2026, 10))
        assertEquals(months(11, 10, 9), viewModel.error().nav!!.months)
        answer("2026-10")
        viewModel.retry()
        assertEquals(listOf(null, "2026-10", "2026-10"), dashboardApi.months)
        assertEquals(YearMonth.of(2026, 10), viewModel.content().nav.month)
    }

    @Test
    fun aNewViewModelOnEachOpenLoadsTheNewFigures() {
        val first = viewModel("2026-11")
        assertEquals(1, first.content().month.spendingByCategory.size)
        dashboardApi.on(200, month("2026-11", "2026-09", twoRows, 3))
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        val second = DashboardViewModel(repository)
        assertEquals(2, second.content().month.spendingByCategory.size)
        assertEquals(2, dashboardApi.calls)
        assertEquals(2, categoriesApi.calls)
    }

    @Test
    fun aNegativeCategoryAndTotalAreCreditsInTheFigures() {
        dashboardApi.on(200, month("2026-11", "2026-09", credit, -3000))
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)
        val content = DashboardViewModel(repository).content()
        val figures = content.month.toFigures(
            CategoryNames(content.categories) { "name$it" },
            content.previous,
            content.change,
        )
        assertTrue(figures.spending.single().amount.credit)
        assertTrue(figures.totalExpenses.value.credit)
    }
}
