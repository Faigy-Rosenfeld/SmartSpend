package com.smartspend.app.ui.transactions

import com.smartspend.app.R
import com.smartspend.app.categories.CategoriesFixtures
import com.smartspend.app.categories.CategoriesRepositoryImpl
import com.smartspend.app.dashboard.FakeCategoriesApi
import com.smartspend.app.transactions.FakeTransactionsApi
import com.smartspend.app.transactions.TransactionsFixtures.id
import com.smartspend.app.transactions.TransactionsFixtures.json
import com.smartspend.app.transactions.TransactionsFixtures.page
import com.smartspend.app.transactions.TransactionsRepository
import com.smartspend.app.ui.auth.UiText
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

/** Loading, paging and errors of the transactions list (AC-08.1, .2, .34). Synthetic data, no network. */
@OptIn(ExperimentalCoroutinesApi::class)
class TransactionsViewModelTest {
    private val transactions = FakeTransactionsApi()
    private val categories = FakeCategoriesApi()

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun viewModel() =
        TransactionsViewModel(TransactionsRepository(transactions), CategoriesRepositoryImpl(categories))

    private fun TransactionsViewModel.ids() = state.value.items.map { it.id }

    @Test
    fun theFirstPageKeepsTheOrderOfTheAnswerIncludingTransfers() {
        categories.on(200, CategoriesFixtures.FULL)
        transactions.on(200, page(listOf(json(3), json(1, categoryId = "transfers"), json(2))))
        val viewModel = viewModel()
        assertEquals(listOf(id(3), id(1), id(2)), viewModel.ids())
        assertEquals(listOf(null to 50), transactions.requests)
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
        assertEquals(listOf(null to 50, "c1" to 50), transactions.requests)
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
        assertEquals(listOf(null to 50, null to 50), transactions.requests)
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
        assertEquals(listOf(null to 50, "c1" to 50, "c1" to 50), transactions.requests)
    }
}
