package com.smartspend.app.debug

import com.smartspend.app.auth.AuthApi
import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.AuthRepository
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.network.ApiClientFactory
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** AC-01.15 client side: with the debug request logging on, no password, token or Authorization value is logged. */
class AuthLogRedactionTest {
    private val server = MockWebServer()
    private val logLines = mutableListOf<String>()

    @Before
    fun setUp() = server.start()

    @After
    fun tearDown() = server.close()

    @Test
    fun registerLoginAndLogoutNeverLogThePasswordOrTheToken() = runTest { assertNoSecretsLogged(loggerFirst = true) }

    /** Hilt does not fix the order of the interceptor set: here the logger sees the header the auth step added. */
    @Test
    fun theSameHoldsWhenTheAuthInterceptorRunsBeforeTheLogger() = runTest { assertNoSecretsLogged(loggerFirst = false) }

    private suspend fun assertNoSecretsLogged(loggerFirst: Boolean) {
        val session = SessionManager(InMemorySessionStore())
        val logger = DebugHttpLogging.interceptor { logLines += it }
        val auth = AuthInterceptor(session)
        val client = ApiClientFactory.okHttpClient(if (loggerFirst) listOf(logger, auth) else listOf(auth, logger))
        val repository = AuthRepository(
            ApiClientFactory.retrofit(server.url("/").toString(), client).create(AuthApi::class.java),
            session,
        )
        val authBody = """{"token":"synthetic-token-log","user":{"id":"0a1b2c3d4e5f60718293a4b5",""" +
            """"email":"user@example.com","displayName":null,"language":"he"}}"""
        server.enqueue(MockResponse.Builder().code(201).body(authBody).build())
        server.enqueue(MockResponse.Builder().code(200).body(authBody).build())
        server.enqueue(MockResponse.Builder().code(204).build())

        repository.register("user@example.com", "synthetic-password-log", null)
        repository.login("user@example.com", "synthetic-password-log")
        repository.logout()

        val log = logLines.joinToString("\n")
        assertTrue(log, log.contains("/api/v1/auth/login"))
        assertFalse(log, log.contains("synthetic-password-log"))
        assertFalse(log, log.contains("synthetic-token-log"))
        assertFalse(log, log.contains("Bearer"))
        // With the auth step first, the logger really sees the Authorization header and must hide its value.
        if (!loggerFirst) assertTrue(log, log.contains("Authorization: "))
    }
}
