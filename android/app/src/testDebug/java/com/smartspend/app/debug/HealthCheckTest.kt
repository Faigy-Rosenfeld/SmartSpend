package com.smartspend.app.debug

import com.smartspend.app.BuildConfig
import com.smartspend.app.network.ApiClientFactory
import com.smartspend.app.network.AppVersionInterceptor
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.SocketEffect
import okhttp3.Request
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class HealthCheckTest {
    private val server = MockWebServer()
    private val logLines = mutableListOf<String>()
    private val client = ApiClientFactory.okHttpClient(listOf(DebugHttpLogging.interceptor { logLines += it }))

    @Before
    fun setUp() = server.start()

    @After
    fun tearDown() = server.close()

    private fun checker() = HealthChecker(
        ApiClientFactory.retrofit(server.url("/").toString(), client).create(HealthApi::class.java),
    )

    @Test
    fun status200IsOkAndSendsTheVersionHeaderWithoutAuthorization() = runTest {
        server.enqueue(MockResponse.Builder().code(200).body("""{"status":"ok"}""").build())
        assertEquals(HealthResult.Ok, checker().check())
        val request = server.takeRequest()
        assertEquals("/api/v1/health", request.url.encodedPath)
        assertEquals(BuildConfig.VERSION_NAME, request.headers[AppVersionInterceptor.HEADER_NAME])
        assertEquals(null, request.headers["Authorization"])
    }

    @Test
    fun status503IsAFailureWithTheCodeAndNoBody() = runTest {
        val envelope = """{"error":{"code":"SERVICE_UNAVAILABLE","message":"x"}}"""
        server.enqueue(MockResponse.Builder().code(503).body(envelope).build())
        val result = checker().check()
        assertEquals(HealthResult.Failure(statusCode = 503), result)
        assertFalse(result.logLine().contains("SERVICE_UNAVAILABLE"))
    }

    @Test
    fun droppedConnectionIsAFailureWithoutACrash() = runTest {
        server.enqueue(MockResponse.Builder().onRequestStart(SocketEffect.CloseSocket()).build())
        val result = checker().check()
        assertTrue(result is HealthResult.Failure)
        assertNotNull((result as HealthResult.Failure).exceptionClass)
    }

    @Test
    fun loggingShowsTheVersionAndRedactsAuthorizationAndCookie() {
        server.enqueue(MockResponse.Builder().code(200).build())
        val request = Request.Builder().url(server.url("/api/v1/health"))
            .header("Authorization", "Bearer test-token-not-real")
            .header("Cookie", "session=test-cookie-not-real")
            .build()
        client.newCall(request).execute().close()
        val log = logLines.joinToString("\n")
        assertTrue(log, log.contains("X-App-Version: 0.1.0"))
        assertFalse(log, log.contains("test-token-not-real"))
        assertFalse(log, log.contains("test-cookie-not-real"))
    }
}
