package com.smartspend.app.network

import com.smartspend.app.BuildConfig
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import okhttp3.OkHttpClient
import okhttp3.Request
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class NetworkClientTest {
    private val server = MockWebServer()
    private val client: OkHttpClient = ApiClientFactory.okHttpClient()

    @Before
    fun setUp() = server.start()

    @After
    fun tearDown() = server.close()

    private fun get(path: String) {
        server.enqueue(MockResponse.Builder().code(200).body("{}").build())
        client.newCall(Request.Builder().url(server.url(path)).build()).execute().close()
    }

    @Test
    fun everyRequestCarriesTheAppVersion() {
        get("/api/v1/health")
        get("/api/v1/categories")
        repeat(2) {
            val version = server.takeRequest().headers[AppVersionInterceptor.HEADER_NAME]
            assertEquals(BuildConfig.VERSION_NAME, version)
            assertTrue(Regex("""^\d+\.\d+\.\d+$""").matches(version.orEmpty()))
        }
    }

    @Test
    fun releaseBaseUrlIsHttps() {
        val url = System.getProperty("smartspend.releaseBaseUrl").orEmpty()
        assertTrue(url, url.startsWith("https://"))
    }

    @Test
    fun debugBaseUrlIsAHttpUrl() {
        assertTrue(BuildConfig.BASE_URL, BuildConfig.BASE_URL.startsWith("http"))
    }

    @Test
    fun retrofitBaseUrlAlwaysEndsWithASlash() {
        val withoutSlash = BuildConfig.BASE_URL.trimEnd('/')
        listOf(withoutSlash, "$withoutSlash/").forEach {
            assertTrue(ApiClientFactory.retrofit(it, client).baseUrl().toString().endsWith("/"))
        }
    }
}
