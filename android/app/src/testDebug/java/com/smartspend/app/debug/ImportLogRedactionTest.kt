package com.smartspend.app.debug

import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.imports.ImportFile
import com.smartspend.app.imports.ImportsApi
import com.smartspend.app.imports.ImportsRepository
import com.smartspend.app.network.ApiClientFactory
import java.io.ByteArrayInputStream
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** AC-02.17: with the debug request logging on, an upload logs no file content, no description and no file name. */
class ImportLogRedactionTest {
    private val server = MockWebServer()

    @Before
    fun setUp() = server.start()

    @After
    fun tearDown() = server.close()

    @Test
    fun uploadingAFileLogsNeitherItsContentNorTheDescriptionsInTheResponse() = runTest {
        val logLines = mutableListOf<String>()
        val session = SessionManager(InMemorySessionStore("synthetic-token-log"))
        val client = ApiClientFactory.okHttpClient(
            listOf(DebugHttpLogging.interceptor { logLines += it }, AuthInterceptor(session)),
        )
        val api = ApiClientFactory.retrofit(server.url("/").toString(), client).create(ImportsApi::class.java)
        val sample = """{"transactionDate":"2000-01-03","description":"SYNTHETIC-DESCRIPTION-LOG",""" +
            """"amountMinor":-100,"currency":"ILS","isDuplicate":false}"""
        val counts = """{"totalRows":1,"accepted":1,"rejected":0,"duplicates":0,"imported":0}"""
        val response = """{"id":"0a1b2c3d4e5f60718293a4b5","sourceId":"1a1b2c3d4e5f60718293a4b6",""" +
            """"status":"previewed","createdAt":"2000-01-16T10:00:00.000Z",""" +
            """"dateRange":{"from":"2000-01-03","to":"2000-01-03"},"counts":$counts,""" +
            """"rejectedRows":[],"sample":[$sample]}"""
        server.enqueue(MockResponse.Builder().code(201).body(response).build())

        val content = "SYNTHETIC-FILE-CONTENT-LOG".toByteArray()
        ImportsRepository(api).upload(
            ImportFile(content.size.toLong()) {
                ByteArrayInputStream(content)
            },
            "a".repeat(24),
        )

        val log = logLines.joinToString("\n")
        assertTrue(log, log.contains("/api/v1/imports"))
        assertFalse(log, log.contains("SYNTHETIC-FILE-CONTENT-LOG"))
        assertFalse(log, log.contains("SYNTHETIC-DESCRIPTION-LOG"))
        assertFalse(log, log.contains("synthetic-token-log"))
        // The upload part's file name is fixed: the picked file's own name is never read or sent.
        assertFalse(log, log.contains("filename"))
    }
}
