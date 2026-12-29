package com.smartspend.app.debug

import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.network.ApiClientFactory
import com.smartspend.app.transactions.TransactionsApi
import com.smartspend.app.transactions.TransactionsFixtures
import com.smartspend.app.transactions.TransactionsRepository
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** AC-09.8: with the debug request logging on, listing transactions logs no token, description or amount. */
class TransactionLogRedactionTest {
    private val server = MockWebServer()
    private val logLines = mutableListOf<String>()

    @Before
    fun setUp() = server.start()

    @After
    fun tearDown() = server.close()

    @Test
    fun theListNeverLogsTheTokenADescriptionOrAnAmount() = runTest {
        val client = ApiClientFactory.okHttpClient(
            listOf(
                AuthInterceptor(SessionManager(InMemorySessionStore("synthetic-token-log"))),
                DebugHttpLogging.interceptor { logLines += it },
            ),
        )
        val item = TransactionsFixtures.json(1, description = "synthetic-description-log", amountMinor = -987_654)
        server.enqueue(MockResponse.Builder().code(200).body(TransactionsFixtures.page(listOf(item))).build())
        val api = ApiClientFactory.retrofit(server.url("/").toString(), client).create(TransactionsApi::class.java)

        TransactionsRepository(api).page(null)

        val log = logLines.joinToString("\n")
        assertTrue(log, log.contains("/api/v1/transactions"))
        listOf("synthetic-token-log", "synthetic-description-log", "987654").forEach {
            assertFalse(log, log.contains(it))
        }
    }
}
