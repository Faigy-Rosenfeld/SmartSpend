package com.smartspend.app.ui.transactions

import com.smartspend.app.R
import com.smartspend.app.categories.CategoriesFixtures
import com.smartspend.app.categories.CategoriesRepositoryImpl
import com.smartspend.app.dashboard.DashboardFixtures
import com.smartspend.app.dashboard.DashboardRepositoryImpl
import com.smartspend.app.dashboard.FakeCategoriesApi
import com.smartspend.app.dashboard.FakeDashboardApi
import com.smartspend.app.transactions.FakeTransactionsApi
import com.smartspend.app.transactions.FakeTransactionsApi.Request
import com.smartspend.app.transactions.TransactionsFilter
import com.smartspend.app.transactions.TransactionsFixtures.id
import com.smartspend.app.transactions.TransactionsFixtures.json
import com.smartspend.app.transactions.TransactionsFixtures.page
import com.smartspend.app.transactions.TransactionsModule
import com.smartspend.app.transactions.TransactionsRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.dashboard.DashboardState
import com.smartspend.app.ui.dashboard.DashboardViewModel
import java.time.Clock
import java.time.Instant
import java.time.YearMonth
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** Loading, paging, errors, correction and delete of the transactions list (AC-08.1, .2, .23, .34). No network. */
@OptIn(ExperimentalCoroutinesApi::class)
class TransactionsViewModelTest {
    private val transactions = FakeTransactionsApi()
    private val categories = FakeCategoriesApi()
    private val dashboard = FakeDashboardApi()
    private var clock: Clock = jerusalemAt("2026-11-15T10:00:00Z")

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun viewModel() = TransactionsViewModel(
        TransactionsRepository(transactions),
        CategoriesRepositoryImpl(categories),
        DashboardRepositoryImpl(dashboard, categories),
        clock,
    )

    private fun jerusalemAt(instant: String) = Clock.fixed(Instant.parse(instant), TransactionsModule.clock().zone)

    private fun months(vararg months: String) = months.map(YearMonth::parse)

    /** A view model whose first page holds one row and has a next page. */
    private fun loadedViewModel(): TransactionsViewModel {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(1)), nextCursor = "c1"))
        return viewModel()
    }

    private fun TransactionsViewModel.assertOnly(number: Int) {
        assertEquals(listOf(id(number)), ids())
        assertNull(state.value.error)
        assertNull(state.value.nextCursor)
        assertFalse(state.value.loading)
    }

    private fun TransactionsViewModel.ids() = state.value.items.map { it.id }

    @Test
    fun theFirstPageKeepsTheOrderOfTheAnswerIncludingTransfers() {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(3), json(1, categoryId = "transfers"), json(2))))
        val viewModel = viewModel()
        assertEquals(listOf(id(3), id(1), id(2)), viewModel.ids())
        assertEquals(listOf(Request(null, 50)), transactions.requests)
        assertEquals(CategoriesFixtures.FULL_LIST, viewModel.state.value.categories)
        assertTrue(viewModel.state.value.loaded)
        assertFalse(viewModel.state.value.loading)
        assertNull(viewModel.state.value.error)
    }

    @Test
    fun theNextPageIsAppendedWithItsCursorAndNothingFollowsTheLastPage() {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(1), json(2)), nextCursor = "c1"))
        transactions.on(200, page(listOf(json(3))))
        val viewModel = viewModel()
        viewModel.loadMore()
        viewModel.loadMore()
        assertEquals(listOf(id(1), id(2), id(3)), viewModel.ids())
        assertEquals(listOf(Request(null, 50), Request("c1", 50)), transactions.requests)
        assertEquals(1, categories.calls)
        assertNull(viewModel.state.value.nextCursor)
    }

    @Test
    fun anAnswerWithNoItemsIsALoadedEmptyList() {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(emptyList()))
        val viewModel = viewModel()
        viewModel.loadMore()
        assertTrue(viewModel.state.value.loaded)
        assertTrue(viewModel.state.value.items.isEmpty())
        assertEquals(1, transactions.requests.size)
    }

    @Test
    fun aFailedFirstPageShowsAnErrorAndRetryRequestsTheListAgain() {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.onError(500, "INTERNAL_ERROR")
        val viewModel = viewModel()
        assertEquals(UiText(R.string.error_internal), viewModel.state.value.error)
        assertFalse(viewModel.state.value.loaded)
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(1))))
        viewModel.loadMore()
        assertNull(viewModel.state.value.error)
        assertEquals(listOf(id(1)), viewModel.ids())
        assertEquals(listOf(Request(null, 50), Request(null, 50)), transactions.requests)
    }

    @Test
    fun aFailedCategoriesLoadShowsAnErrorAndRetryLoadsBoth() {
        categories.onIoError()
        transactions.on(200, page(listOf(json(1))))
        val viewModel = viewModel()
        assertEquals(UiText(R.string.error_network), viewModel.state.value.error)
        assertTrue(viewModel.state.value.items.isEmpty())
        assertFalse(viewModel.state.value.loaded)
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(1))))
        viewModel.loadMore()
        assertEquals(listOf(id(1)), viewModel.ids())
        assertEquals(2, categories.calls)
        assertEquals(2, transactions.requests.size)
    }

    @Test
    fun aFailedNextPageKeepsTheRowsAndRetryRequestsThatPageAgain() {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(1)), nextCursor = "c1"))
        val viewModel = viewModel()
        transactions.onIoError()
        viewModel.loadMore()
        assertEquals(UiText(R.string.error_network), viewModel.state.value.error)
        assertEquals(listOf(id(1)), viewModel.ids())
        transactions.on(200, page(listOf(json(2))))
        viewModel.loadMore()
        assertEquals(listOf(id(1), id(2)), viewModel.ids())
        assertEquals(listOf(Request(null, 50), Request("c1", 50), Request("c1", 50)), transactions.requests)
    }

    @Test
    fun loadMoreIsIgnoredWhileALoadIsRunning() {
        val viewModel = loadedViewModel()
        transactions.on(200, page(listOf(json(2))))
        val answer = transactions.holdNext()
        viewModel.loadMore()
        viewModel.loadMore()
        viewModel.loadMore()
        assertEquals(2, transactions.requests.size)
        assertTrue(viewModel.state.value.loading)
        answer.release()
        assertEquals(listOf(id(1), id(2)), viewModel.ids())
        assertEquals(2, transactions.requests.size)
    }

    @Test
    fun theScreenOpensWithNoFilterAndOffersTheMonthsFromFirstMonthToTheCurrentOne() {
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        val viewModel = loadedViewModel()
        assertEquals(listOf(Request(null, 50)), transactions.requests)
        assertEquals(TransactionsFilter(), viewModel.state.value.filter)
        assertEquals(months("2026-11", "2026-10", "2026-09"), viewModel.state.value.months)
        assertEquals(listOf<String?>(null), dashboard.months)
    }

    @Test
    fun withoutAFirstMonthOnlyTheCurrentMonthIsOffered() {
        dashboard.on(200, DashboardFixtures.EMPTY_DASHBOARD)
        assertEquals(months("2026-12"), loadedViewModel().state.value.months)
    }

    @Test
    fun aFailedFirstMonthLoadStillShowsTheListAndOffersTheCurrentIsraeliMonth() {
        clock = jerusalemAt("2026-12-31T22:30:00Z")
        dashboard.onIoError()
        val viewModel = loadedViewModel()
        assertEquals(listOf(id(1)), viewModel.ids())
        assertNull(viewModel.state.value.error)
        assertEquals(months("2027-01"), viewModel.state.value.months)
    }

    /** A view model opened with no connection: the list, the categories and the first month all failed. */
    private fun offlineViewModel(): TransactionsViewModel {
        dashboard.onIoError()
        categories.onIoError()
        transactions.onIoError()
        return viewModel()
    }

    private fun reconnectTheList() {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(1)), nextCursor = "c1"))
    }

    @Test
    fun retryAfterAnOfflineOpenCompletesTheMonthMenu() {
        val viewModel = offlineViewModel()
        assertEquals(months("2026-11"), viewModel.state.value.months)
        reconnectTheList()
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        viewModel.loadMore()
        assertEquals(listOf(id(1)), viewModel.ids())
        assertEquals(months("2026-11", "2026-10", "2026-09"), viewModel.state.value.months)
        assertEquals(2, dashboard.calls)
    }

    @Test
    fun aFirstMonthLoadThatFailsAgainOnRetryStillShowsTheList() {
        val viewModel = offlineViewModel()
        reconnectTheList()
        dashboard.onIoError()
        viewModel.loadMore()
        assertEquals(listOf(id(1)), viewModel.ids())
        assertNull(viewModel.state.value.error)
        assertEquals(months("2026-11"), viewModel.state.value.months)
        assertEquals(2, dashboard.calls)
    }

    @Test
    fun retrySendsNoSecondFirstMonthRequestWhileOneIsRunningOrAfterItSucceeded() {
        val gate = CompletableDeferred<Unit>()
        dashboard.gate = gate
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        categories.on(200, CategoriesFixtures.FULL)
        transactions.onIoError()
        val viewModel = viewModel()
        reconnectTheList()
        viewModel.loadMore()
        assertEquals(listOf(id(1)), viewModel.ids())
        assertEquals(1, dashboard.calls)
        gate.complete(Unit)
        assertEquals(months("2026-11", "2026-10", "2026-09"), viewModel.state.value.months)
        transactions.onIoError()
        viewModel.loadMore()
        transactions.on(200, page(listOf(json(2))))
        viewModel.loadMore()
        assertEquals(listOf(id(1), id(2)), viewModel.ids())
        assertEquals(1, dashboard.calls)
    }

    @Test
    fun anUnreadableFirstMonthKeepsTheCurrentMonthOnly() {
        dashboard.on(200, DashboardFixtures.DASHBOARD.replace("\"2026-09\"", "\"2026-13\""))
        assertEquals(months("2026-11"), loadedViewModel().state.value.months)
    }

    @Test
    fun filtersCombineAndEveryChangeStartsAgainFromTheFirstPageWithTheSameFiltersOnLaterPages() {
        val viewModel = loadedViewModel()
        transactions.on(200, page(listOf(json(2)), nextCursor = "m1"))
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        assertEquals(listOf(id(2)), viewModel.ids())
        transactions.on(200, page(listOf(json(3)), nextCursor = "b1"))
        viewModel.filterByCategory("uncategorized")
        assertEquals(listOf(id(3)), viewModel.ids())
        transactions.on(200, page(listOf(json(4))))
        viewModel.loadMore()
        assertEquals(listOf(id(3), id(4)), viewModel.ids())
        transactions.on(200, page(listOf(json(5))))
        viewModel.filterByMonth(null)
        viewModel.assertOnly(5)
        transactions.on(200, page(listOf(json(6))))
        viewModel.filterByCategory(null)
        viewModel.assertOnly(6)
        assertEquals(
            listOf(
                Request(null, 50),
                Request(null, 50, month = "2026-10"),
                Request(null, 50, month = "2026-10", categoryId = "uncategorized"),
                Request("b1", 50, month = "2026-10", categoryId = "uncategorized"),
                Request(null, 50, categoryId = "uncategorized"),
                Request(null, 50),
            ),
            transactions.requests,
        )
        assertEquals(1, categories.calls)
    }

    @Test
    fun choosingTheCurrentFilterAgainRequestsNothing() {
        val viewModel = loadedViewModel()
        viewModel.filterByMonth(null)
        viewModel.filterByCategory(null)
        assertEquals(1, transactions.requests.size)
        assertEquals(listOf(id(1)), viewModel.ids())
    }

    @Test
    fun aFilterWithNoTransactionsIsALoadedEmptyList() {
        val viewModel = loadedViewModel()
        transactions.on(200, page(emptyList()))
        viewModel.filterByCategory(CategoriesFixtures.ARCHIVED_ID)
        assertTrue(viewModel.state.value.loaded)
        assertTrue(viewModel.state.value.items.isEmpty())
        assertEquals(CategoriesFixtures.ARCHIVED_ID, transactions.requests.last().categoryId)
    }

    @Test
    fun aMissingCategoryShowsItsHebrewMessageAndRetryKeepsTheFilter() {
        val viewModel = loadedViewModel()
        transactions.onError(404, "CATEGORY_NOT_FOUND")
        viewModel.filterByCategory(CategoriesFixtures.ACTIVE_ID)
        assertEquals(UiText(R.string.category_error_not_found), viewModel.state.value.error)
        assertEquals(CategoriesFixtures.FULL_LIST, viewModel.state.value.categories)
        transactions.on(200, page(listOf(json(2))))
        viewModel.loadMore()
        viewModel.assertOnly(2)
        assertEquals(Request(null, 50, categoryId = CategoriesFixtures.ACTIVE_ID), transactions.requests.last())
    }

    private fun discardsAHeldFirstPage(answer: FakeTransactionsApi.() -> Unit) {
        categories.on(200, CategoriesFixtures.FULL)
        categories.on(200, CategoriesFixtures.FULL)
        transactions.answer()
        val old = transactions.holdNext()
        val viewModel = viewModel()
        transactions.on(200, page(listOf(json(2))))
        viewModel.filterByCategory("groceries")
        viewModel.assertOnly(2)
        old.release()
        viewModel.assertOnly(2)
    }

    private fun discardsAHeldNextPage(answer: FakeTransactionsApi.() -> Unit) {
        val viewModel = loadedViewModel()
        transactions.answer()
        val old = transactions.holdNext()
        viewModel.loadMore()
        transactions.on(200, page(listOf(json(2))))
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        viewModel.assertOnly(2)
        old.release()
        viewModel.assertOnly(2)
    }

    private val staleRows: FakeTransactionsApi.() -> Unit = { on(200, page(listOf(json(9)), nextCursor = "stale")) }
    private val staleError: FakeTransactionsApi.() -> Unit = { onError(500, "INTERNAL_ERROR") }

    @Test
    fun aLateFirstPageOfTheOldFilterIsDiscarded() = discardsAHeldFirstPage(staleRows)

    @Test
    fun aLateFirstPageErrorOfTheOldFilterIsDiscarded() = discardsAHeldFirstPage(staleError)

    @Test
    fun aLateNextPageOfTheOldFilterIsDiscarded() = discardsAHeldNextPage(staleRows)

    @Test
    fun aLateNextPageErrorOfTheOldFilterIsDiscarded() = discardsAHeldNextPage(staleError)

    @Test
    fun aFilterChangeCancelsTheRunningRequestAndTheNewLoadStaysInProgress() {
        val viewModel = loadedViewModel()
        transactions.on(200, page(listOf(json(9))))
        val old = transactions.holdNext(cancellable = true)
        viewModel.loadMore()
        transactions.on(200, page(listOf(json(2))))
        val new = transactions.holdNext()
        viewModel.filterByCategory("groceries")
        assertTrue(old.cancelled)
        assertTrue(viewModel.state.value.loading)
        assertTrue(viewModel.state.value.items.isEmpty())
        assertNull(viewModel.state.value.error)
        new.release()
        viewModel.assertOnly(2)
    }

    @Test
    fun aFilterChangeAfterAnOfflineOpenCompletesTheMonthMenu() {
        val viewModel = offlineViewModel()
        reconnectTheList()
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        viewModel.filterByCategory("groceries")
        assertEquals(months("2026-11", "2026-10", "2026-09"), viewModel.state.value.months)
        transactions.on(200, page(listOf(json(2))))
        viewModel.filterByCategory(null)
        assertEquals(2, dashboard.calls)
    }

    /** [loadedViewModel] with two rows of one merchant, the first one open for correction. */
    private fun correctingViewModel(nextCursor: String? = null): TransactionsViewModel {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(shop(1), shop(2)), nextCursor))
        return viewModel().also { it.openCorrection(it.state.value.items.first()) }
    }

    private fun shop(number: Int, categoryId: String = "groceries") =
        json(number, description = "Synthetic chain", categoryId = categoryId)

    private fun TransactionsViewModel.categoryIds() = state.value.items.map { it.categoryId }

    private fun TransactionsViewModel.message() = correction.value.message

    @Test
    fun aCorrectionSendsTheCategoryAndChangesOnlyTheChosenRow() {
        val viewModel = correctingViewModel()
        transactions.on(200, shop(1, "health"))
        viewModel.correct("health")
        assertEquals(listOf(id(1) to """{"categoryId":"health"}"""), transactions.corrections)
        assertEquals(listOf("health", "groceries"), viewModel.categoryIds())
        assertEquals("health", viewModel.correction.value.selected?.categoryId)
        assertEquals(UiText(R.string.correction_future_imports), viewModel.message())
        assertFalse(viewModel.correction.value.sending)
        viewModel.dismissMessage()
        viewModel.closeCorrection()
        assertEquals(CorrectionState(), viewModel.correction.value)
        assertEquals(1, transactions.requests.size)
    }

    @Test
    fun aCorrectionToUncategorizedSaysTheSavedCategoryWasRemoved() {
        val viewModel = correctingViewModel()
        transactions.on(200, shop(1, "uncategorized"))
        viewModel.correct("uncategorized")
        assertEquals(UiText(R.string.correction_rule_removed), viewModel.message())
    }

    @Test
    fun underACategoryFilterTheCorrectedRowStaysUntilTheListIsLoadedAgain() {
        val viewModel = loadedViewModel()
        transactions.on(200, page(listOf(shop(1), shop(2))))
        viewModel.filterByCategory("groceries")
        viewModel.openCorrection(viewModel.state.value.items.first())
        transactions.on(200, shop(1, "health"))
        viewModel.correct("health")
        viewModel.closeCorrection()
        viewModel.loadMore()
        assertEquals(listOf("health", "groceries"), viewModel.categoryIds())
        assertEquals(2, transactions.requests.size)
        transactions.on(200, page(listOf(shop(2))))
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        assertEquals(listOf(id(2)), viewModel.ids())
    }

    private fun failsWith(code: Int, errorCode: String, message: Int) {
        val viewModel = correctingViewModel()
        transactions.onError(code, errorCode)
        viewModel.correct("health")
        assertEquals(UiText(message), viewModel.message())
        assertEquals(listOf("groceries", "groceries"), viewModel.categoryIds())
        assertEquals("groceries", viewModel.correction.value.selected?.categoryId)
        assertFalse(viewModel.correction.value.sending)
    }

    @Test
    fun aMissingCategoryKeepsTheRow() = failsWith(404, "CATEGORY_NOT_FOUND", R.string.category_error_not_found)

    @Test
    fun aMissingTransactionKeepsTheRow() = failsWith(404, "TRANSACTION_NOT_FOUND", R.string.error_transaction_not_found)

    @Test
    fun anArchivedCategoryKeepsTheRow() = failsWith(409, "CATEGORY_ARCHIVED", R.string.error_category_archived)

    @Test
    fun anUnknownCodeKeepsTheRowAndShowsTheGenericMessage() = failsWith(500, "SOMETHING_NEW", R.string.error_generic)

    @Test
    fun aSecondChoiceIsNotSentWhileACorrectionIsOut() {
        val viewModel = correctingViewModel()
        transactions.on(200, shop(1, "health"))
        val answer = transactions.holdNext()
        viewModel.correct("health")
        viewModel.correct("travel")
        viewModel.closeCorrection()
        viewModel.openCorrection(viewModel.state.value.items.last())
        viewModel.correct("travel")
        assertEquals(1, transactions.corrections.size)
        assertTrue(viewModel.correction.value.sending)
        answer.release()
        assertEquals(id(2), viewModel.correction.value.selected?.id)
        assertEquals("groceries", viewModel.correction.value.selected?.categoryId)
        assertEquals(listOf("health", "groceries"), viewModel.categoryIds())
    }

    @Test
    fun aNextPageThatWasLoadingDoesNotRestoreTheOldCategory() {
        val viewModel = correctingViewModel(nextCursor = "c1")
        transactions.on(200, page(listOf(json(3))))
        val nextPage = transactions.holdNext()
        viewModel.loadMore()
        transactions.on(200, shop(1, "health"))
        viewModel.correct("health")
        nextPage.release()
        assertEquals(listOf(id(1), id(2), id(3)), viewModel.ids())
        assertEquals(listOf("health", "groceries", "groceries"), viewModel.categoryIds())
    }

    /** A filter change while the correction is out; [newPage] is the answer of the new filter. */
    private fun changesTheFilterWhileSending(answerFirst: Boolean, newPage: String): TransactionsViewModel {
        val viewModel = correctingViewModel()
        transactions.on(200, shop(1, "health"))
        val write = transactions.holdNext(cancellable = true)
        viewModel.correct("health")
        viewModel.closeCorrection()
        transactions.on(200, newPage)
        val load = transactions.holdNext()
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        assertFalse(write.cancelled)
        if (answerFirst) {
            write.release()
            load.release()
        } else {
            load.release()
            write.release()
        }
        assertEquals(UiText(R.string.correction_future_imports), viewModel.message())
        return viewModel
    }

    @Test
    fun aFilterChangeDoesNotCancelTheWriteAndOldRowsStayGone() {
        val viewModel = changesTheFilterWhileSending(answerFirst = true, newPage = page(listOf(json(5))))
        assertEquals(listOf(id(5)), viewModel.ids())
    }

    @Test
    fun aPageReadBeforeTheWriteAndAnsweredAfterItShowsTheNewCategory() {
        val viewModel = correctingViewModel()
        transactions.on(200, shop(1, "health"))
        val write = transactions.holdNext()
        viewModel.correct("health")
        transactions.on(200, page(listOf(shop(1))))
        val load = transactions.holdNext()
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        write.release()
        load.release()
        assertEquals(listOf("health"), viewModel.categoryIds())
    }

    @Test
    fun aCorrectionAnsweredAfterTheNewListUpdatesOnlyItsRows() {
        val viewModel = changesTheFilterWhileSending(answerFirst = false, newPage = page(listOf(shop(1), json(5))))
        assertEquals(listOf("health", "groceries"), viewModel.categoryIds())
    }

    @Test
    fun aFailureAfterAFilterChangeIsStillShownAndNoOldRowReturns() {
        val viewModel = correctingViewModel()
        transactions.onError(500, "INTERNAL_ERROR")
        val write = transactions.holdNext()
        viewModel.correct("health")
        viewModel.closeCorrection()
        transactions.on(200, page(listOf(json(5))))
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        write.release()
        assertEquals(UiText(R.string.error_internal), viewModel.message())
        assertEquals(listOf(id(5)), viewModel.ids())
    }

    @Test
    fun aLaterLoadShowsWhatTheServerAnswersAfterAnEarlierCorrection() {
        val viewModel = correctingViewModel()
        transactions.on(200, shop(1, "health"))
        viewModel.correct("health")
        transactions.on(200, page(listOf(shop(1, "travel"))))
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        assertEquals(listOf("travel"), viewModel.categoryIds())
    }

    /** Deletes the open first row of [correctingViewModel]; [rest] is the list the server answers afterwards. */
    private fun TransactionsViewModel.deleteAnswered(code: Int = 204, rest: String = page(listOf(shop(2)))) {
        if (code == 204) transactions.on(204, "") else transactions.onError(code, "TRANSACTION_NOT_FOUND")
        transactions.on(200, rest)
        delete()
    }

    private fun removesTheRow(code: Int) {
        val viewModel = correctingViewModel()
        viewModel.deleteAnswered(code)
        assertEquals(listOf(id(1)), transactions.deletes)
        assertEquals(listOf(id(2)), viewModel.ids())
        assertEquals(CorrectionState(), viewModel.correction.value)
    }

    @Test
    fun aDeleteReturnsToTheListWithoutTheRow() = removesTheRow(204)

    @Test
    fun aDeleteOfATransactionThatIsAlreadyGoneLooksLikeASuccess() = removesTheRow(404)

    @Test
    fun aDeleteKeepsTheMonthAndCategoryFilters() {
        val viewModel = loadedViewModel()
        transactions.on(200, page(listOf(shop(1))))
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        transactions.on(200, page(listOf(shop(1), shop(2))))
        viewModel.filterByCategory("groceries")
        viewModel.openCorrection(viewModel.state.value.items.first())
        viewModel.deleteAnswered()
        val filter = TransactionsFilter(YearMonth.of(2026, 10), "groceries")
        assertEquals(filter, viewModel.state.value.filter)
        assertEquals(Request(null, 50, month = "2026-10", categoryId = "groceries"), transactions.requests.last())
        assertEquals(listOf(id(2)), viewModel.ids())
    }

    private fun keepsTheTransaction(message: Int, fail: FakeTransactionsApi.() -> Unit) {
        val viewModel = correctingViewModel()
        transactions.fail()
        viewModel.delete()
        assertEquals(UiText(message), viewModel.message())
        assertEquals(listOf(id(1), id(2)), viewModel.ids())
        assertEquals(id(1), viewModel.correction.value.selected?.id)
        assertFalse(viewModel.correction.value.sending)
        assertFalse(viewModel.correction.value.deleting)
        assertEquals(1, transactions.requests.size)
        viewModel.deleteAnswered()
        assertEquals(listOf(id(1), id(1)), transactions.deletes)
        assertEquals(listOf(id(2)), viewModel.ids())
        assertNull(viewModel.message())
    }

    @Test
    fun aDeleteWithNoConnectionKeepsTheTransactionAndCanBeRepeated() =
        keepsTheTransaction(R.string.error_network) { onIoError() }

    @Test
    fun aDeleteTheServerFailsKeepsTheTransaction() =
        keepsTheTransaction(R.string.error_internal) { onError(500, "INTERNAL_ERROR") }

    @Test
    fun aDeleteAnsweredNotFoundWithAnotherCodeKeepsTheTransaction() =
        keepsTheTransaction(R.string.error_generic) { onError(404, "SOMETHING_NEW") }

    @Test
    fun whileADeleteIsOutNoSecondWriteStartsAlsoFromAnotherTransaction() {
        val viewModel = correctingViewModel()
        transactions.on(204, "")
        val answer = transactions.holdNext()
        viewModel.delete()
        assertTrue(viewModel.correction.value.deleting)
        viewModel.delete()
        viewModel.correct("health")
        viewModel.closeCorrection()
        viewModel.openCorrection(viewModel.state.value.items.last())
        viewModel.delete()
        assertEquals(listOf(id(1)), transactions.deletes)
        assertTrue(transactions.corrections.isEmpty())
        transactions.on(200, page(listOf(shop(2))))
        answer.release()
        assertEquals(id(2), viewModel.correction.value.selected?.id)
        assertFalse(viewModel.correction.value.sending)
        assertEquals(listOf(id(2)), viewModel.ids())
    }

    @Test
    fun noDeleteStartsWhileACorrectionIsOut() {
        val viewModel = correctingViewModel()
        transactions.on(200, shop(1, "health"))
        transactions.holdNext()
        viewModel.correct("health")
        viewModel.delete()
        assertTrue(transactions.deletes.isEmpty())
        assertFalse(viewModel.correction.value.deleting)
    }

    @Test
    fun aNextPageThatWasLoadingDoesNotBringTheDeletedRowBack() {
        val viewModel = correctingViewModel(nextCursor = "c1")
        transactions.on(200, page(listOf(shop(1), json(3))))
        val nextPage = transactions.holdNext()
        viewModel.loadMore()
        viewModel.deleteAnswered()
        nextPage.release()
        assertEquals(listOf(id(2)), viewModel.ids())
        assertFalse(viewModel.state.value.loading)
    }

    @Test
    fun aDeleteAnsweredAfterAFilterChangeDropsTheListThatWasReadBeforeIt() {
        val viewModel = correctingViewModel()
        transactions.on(204, "")
        val write = transactions.holdNext(cancellable = true)
        viewModel.delete()
        viewModel.closeCorrection()
        transactions.on(200, page(listOf(shop(1), shop(2))))
        val load = transactions.holdNext()
        viewModel.filterByMonth(YearMonth.of(2026, 10))
        transactions.on(200, page(listOf(shop(2))))
        write.release()
        load.release()
        assertFalse(write.cancelled)
        assertEquals(listOf(id(2)), viewModel.ids())
        assertEquals(Request(null, 50, month = "2026-10"), transactions.requests.last())
    }

    @Test
    fun afterADeleteTheMonthChoicesAreLoadedAgain() {
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        val viewModel = correctingViewModel()
        dashboard.on(200, DashboardFixtures.EMPTY_DASHBOARD)
        viewModel.deleteAnswered(rest = page(emptyList()))
        assertEquals(months("2026-12"), viewModel.state.value.months)
        assertEquals(2, dashboard.calls)
    }

    @Test
    fun aFirstMonthReadBeforeTheDeleteIsDropped() {
        val gate = CompletableDeferred<Unit>()
        dashboard.gate = gate
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        val viewModel = correctingViewModel()
        dashboard.gate = null
        dashboard.on(200, DashboardFixtures.EMPTY_DASHBOARD)
        viewModel.deleteAnswered()
        gate.complete(Unit)
        assertEquals(months("2026-12"), viewModel.state.value.months)
    }

    @Test
    fun aDashboardOpenedAfterADeleteAsksTheServerForNewFigures() {
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        val viewModel = correctingViewModel()
        dashboard.on(200, DashboardFixtures.DASHBOARD)
        viewModel.deleteAnswered()
        dashboard.on(200, DashboardFixtures.EMPTY_DASHBOARD)
        categories.on(200, CategoriesFixtures.FULL)
        val opened = DashboardViewModel(DashboardRepositoryImpl(dashboard, categories))
        assertTrue(opened.state.value is DashboardState.Empty)
        assertEquals(3, dashboard.calls)
    }
}
