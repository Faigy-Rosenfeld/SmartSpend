package com.smartspend.app.transactions

import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.apiCall
import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.auth.SessionState
import com.smartspend.app.network.ApiClientFactory
import java.time.YearMonth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** listTransactions on the wire: paging parameters only, and an expired session (AC-08.2, AC-01.12). */
class TransactionsRepositoryTest {
    private val server = MockWebServer()
    private val session = SessionManager(InMemorySessionStore("synthetic-token-1"))

    @Before
    fun setUp() = server.start()

    @After
    fun tearDown() = server.close()

    private fun repository() = TransactionsRepository(
        ApiClientFactory.retrofit(
            server.url("/").toString(),
            ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session))),
        ).create(TransactionsApi::class.java),
    )

    private fun answer(code: Int, body: String) = server.enqueue(MockResponse.Builder().code(code).body(body).build())

    @Test
    fun aPageAsksForFiftyWithTheCursorOfThePreviousPageAndNoFilter() = runTest {
        answer(200, TransactionsFixtures.page(listOf(TransactionsFixtures.json(3)), nextCursor = "c1"))
        answer(200, TransactionsFixtures.page(emptyList()))
        val repository = repository()
        val first = repository.page(null) as ApiResult.Success
        assertEquals("c1", first.value.nextCursor)
        val second = repository.page(first.value.nextCursor) as ApiResult.Success
        assertNull(second.value.nextCursor)
        val urls = listOf(server.takeRequest().url, server.takeRequest().url)
        assertEquals(listOf("/api/v1/transactions", "/api/v1/transactions"), urls.map { it.encodedPath })
        assertEquals(listOf("limit=50", "cursor=c1&limit=50"), urls.map { it.encodedQuery })
    }

    @Test
    fun theChosenFiltersAreSentWithEveryPage() = runTest {
        answer(200, TransactionsFixtures.page(emptyList()))
        answer(200, TransactionsFixtures.page(emptyList()))
        val repository = repository()
        val filter = TransactionsFilter(YearMonth.of(2000, 1), "uncategorized")
        repository.page(null, filter)
        repository.page("c1", filter)
        assertEquals(
            listOf(
                "limit=50&month=2000-01&categoryId=uncategorized",
                "cursor=c1&limit=50&month=2000-01&categoryId=uncategorized",
            ),
            listOf(server.takeRequest(), server.takeRequest()).map { it.url.encodedQuery },
        )
    }

    @Test
    fun aCancelledCallStaysCancelledInsteadOfBecomingAFailure() = runTest {
        val outcome = runCatching { apiCall<Unit>({ throw CancellationException("cancelled") }) {} }
        assertTrue(outcome.exceptionOrNull() is CancellationException)
    }

    @Test
    fun aCorrectionPatchesTheTransactionWithTheCategoryOnly() = runTest {
        answer(200, TransactionsFixtures.json(3, categoryId = "health"))
        val result = repository().correct(TransactionsFixtures.id(3), "health") as ApiResult.Success
        assertEquals("health", result.value.categoryId)
        val request = server.takeRequest()
        assertEquals("PATCH", request.method)
        assertEquals("/api/v1/transactions/${TransactionsFixtures.id(3)}", request.url.encodedPath)
        assertEquals("""{"categoryId":"health"}""", request.body?.utf8())
    }

    @Test
    fun anUnauthenticatedCorrectionEndsTheSession() = runTest {
        answer(401, """{"code":"AUTH_UNAUTHENTICATED","message":"English text","details":[]}""")
        assertTrue(repository().correct(TransactionsFixtures.id(1), "health") is ApiResult.Failure)
        assertTrue(session.state.value !is SessionState.SignedIn)
    }

    @Test
    fun aDeleteSendsNoBodyAndSucceedsOnAnEmptyAnswer() = runTest {
        answer(204, "")
        assertEquals(ApiResult.Success(Unit), repository().delete(TransactionsFixtures.id(3)))
        val request = server.takeRequest()
        assertEquals("DELETE", request.method)
        assertEquals("/api/v1/transactions/${TransactionsFixtures.id(3)}", request.url.encodedPath)
        assertEquals(0L, request.bodySize)
    }

    @Test
    fun anUnauthenticatedDeleteEndsTheSession() = runTest {
        answer(401, """{"code":"AUTH_UNAUTHENTICATED","message":"English text","details":[]}""")
        assertTrue(repository().delete(TransactionsFixtures.id(1)) is ApiResult.Failure)
        assertTrue(session.state.value !is SessionState.SignedIn)
    }

    @Test
    fun anUnauthenticatedAnswerEndsTheSession() = runTest {
        answer(401, """{"code":"AUTH_UNAUTHENTICATED","message":"English text","details":[]}""")
        assertTrue(repository().page(null) is ApiResult.Failure)
        assertTrue(session.state.value !is SessionState.SignedIn)
    }
}
