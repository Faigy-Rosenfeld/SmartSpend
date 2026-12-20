package com.smartspend.app.imports

import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ImportStatus
import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.network.ApiClientFactory
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.net.ServerSocket
import kotlin.concurrent.thread
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.SocketEffect
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** Source, upload, history, detail, commit and cancel against contract-shaped answers. Synthetic data only. */
class ImportsRepositoryTest {
    private val server = MockWebServer()
    private lateinit var api: ImportsApi
    private lateinit var repository: ImportsRepository

    @Before
    fun setUp() {
        server.start()
        val session = SessionManager(InMemorySessionStore("synthetic-token-1"))
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session)))
        api = ApiClientFactory.retrofit(server.url("/").toString(), client).create(ImportsApi::class.java)
        repository = ImportsRepository(api)
    }

    @After
    fun tearDown() = server.close()

    private fun enqueue(code: Int, body: String = "", vararg headers: Pair<String, String>) {
        val builder = MockResponse.Builder().code(code).body(body)
        headers.forEach { builder.addHeader(it.first, it.second) }
        server.enqueue(builder.build())
    }

    private fun errorBody(code: String) = """{"code":"$code","message":"English text for developers","details":[]}"""

    private fun failure(result: ImportResult<*>) = (result as ImportResult.Failure).failure

    private fun <T> value(result: ImportResult<T>) = (result as ImportResult.Success).value

    private fun zeros(size: Long): InputStream = object : InputStream() {
        private var left = size

        override fun read(): Int = if (left-- > 0) 0 else -1

        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (left <= 0) return -1
            val n = minOf(len.toLong(), left).toInt()
            left -= n
            return n
        }
    }

    // AC-02.15

    @Test
    fun listsSourcesAndCreatesOneWithTheTrimmedName() = runTest {
        enqueue(
            200,
            """{"items":[{"id":"${ImportFixtures.SOURCE_ID}","name":" My Card ","provider":"isracard","createdAt":"2000-01-01T00:00:00.000Z"}]}""",
        )
        assertEquals(" My Card ", value(repository.sources()).single().name)
        val list = server.takeRequest()
        assertEquals("/api/v1/import-sources", list.url.encodedPath)
        assertEquals("Bearer synthetic-token-1", list.headers["Authorization"])

        enqueue(
            201,
            """{"id":"${ImportFixtures.SOURCE_ID}","name":"New","provider":"isracard","createdAt":"2000-01-01T00:00:00.000Z"}""",
        )
        assertEquals("New", value(repository.createSource("  New  ")).name)
        val create = server.takeRequest()
        assertEquals("POST", create.method)
        assertEquals("""{"name":"New"}""", create.body!!.utf8())
    }

    @Test
    fun aTakenNameAndTheSourceLimitComeBackAsTheirCodes() = runTest {
        enqueue(409, errorBody("IMPORT_SOURCE_NAME_TAKEN"))
        enqueue(409, errorBody("IMPORT_SOURCE_LIMIT_REACHED"))
        assertEquals(ImportFailure.Api(ErrorCode.IMPORT_SOURCE_NAME_TAKEN), failure(repository.createSource("A")))
        assertEquals(ImportFailure.Api(ErrorCode.IMPORT_SOURCE_LIMIT_REACHED), failure(repository.createSource("B")))
    }

    // AC-02.1, AC-02.19

    @Test
    fun uploadSendsTheSourceIdAndTheFileAsOneMultipartRequestAndParsesThePreview() = runTest {
        enqueue(201, ImportFixtures.responseJson("installment-invalid").toString())
        val bytes = ByteArray(300) { (it % 251).toByte() }
        val result = repository.upload(
            ImportFile(bytes.size.toLong()) {
                ByteArrayInputStream(bytes)
            },
            ImportFixtures.SOURCE_ID,
        )
        val detail = value(result)
        assertEquals(ImportStatus.previewed, detail.status)
        assertEquals(ImportFixtures.count("installment-invalid", "totalRows"), detail.counts.totalRows)

        val request = server.takeRequest()
        assertEquals("/api/v1/imports", request.url.encodedPath)
        assertTrue(request.headers["Content-Type"]!!.startsWith("multipart/form-data; boundary="))
        val body = request.body!!.toByteArray()
        val text = String(body, Charsets.ISO_8859_1)
        assertTrue(text.contains("name=\"sourceId\"\r\n\r\n${ImportFixtures.SOURCE_ID}\r\n"))
        assertTrue(text.contains("name=\"file\"; filename=\"upload\""))
        assertTrue(text.contains("Content-Type: application/octet-stream"))
        val start = text.indexOf("\r\n\r\n", text.indexOf("name=\"file\"")) + 4
        assertArrayEquals(bytes, body.copyOfRange(start, start + bytes.size))
    }

    // AC-02.11, ADR-0026 §8: pre-upload size check, decimal megabytes

    @Test
    fun aFileOfExactly5000000BytesIsSentAndOneByteMoreIsNot() = runTest {
        enqueue(201, ImportFixtures.responseJson("normal-month").toString())
        assertTrue(
            repository.upload(
                ImportFile(5_000_000L) {
                    zeros(5_000_000L)
                },
                ImportFixtures.SOURCE_ID,
            ) is ImportResult.Success,
        )
        assertEquals(1, server.requestCount)

        val refused = repository.upload(
            ImportFile(5_000_001L) {
                error("must not be opened")
            },
            ImportFixtures.SOURCE_ID,
        )
        assertEquals(ImportFailure.Api(ErrorCode.IMPORT_FILE_TOO_LARGE), failure(refused))
        assertEquals("no request is made for 5,000,001 bytes", 1, server.requestCount)
    }

    @Test
    fun whenThePickerGivesNoSizeTheFileIsUploadedAnywayAndTheServerDecides() = runTest {
        enqueue(413, errorBody("IMPORT_FILE_TOO_LARGE"))
        val result = repository.upload(ImportFile(null) { zeros(6_000_000L) }, ImportFixtures.SOURCE_ID)
        assertEquals(1, server.requestCount)
        assertEquals(ImportFailure.Api(ErrorCode.IMPORT_FILE_TOO_LARGE), failure(result))
    }

    // AC-02.11, ADR-0026 §5, §8: a 413 sent while the body is still being written

    /**
     * The ADR-0026 server: it answers 413 as soon as the headers arrive, keeps reading and discarding the body until it
     * is complete (chunked here, as the size is unknown), then closes. Real sockets, no mock of OkHttp.
     */
    @Test
    fun a413SentWhileTheBodyIsStillBeingWrittenIsReadAfterTheDrain() = runTest {
        val total = 6_000_000L
        var bodyBytesWhenAnswered = -1L
        var bodyBytesDrained = 0L
        ServerSocket(0).use { listener ->
            val worker = thread {
                listener.accept().use { socket ->
                    val input = socket.getInputStream()
                    val head = StringBuilder()
                    while (!head.endsWith("\r\n\r\n")) head.append(input.read().toChar())
                    val json = errorBody("IMPORT_FILE_TOO_LARGE")
                    socket.getOutputStream().apply {
                        write(
                            (
                                "HTTP/1.1 413 Payload Too Large\r\nContent-Type: application/json\r\n" +
                                    "Content-Length: ${json.length}\r\nConnection: close\r\n\r\n$json"
                                ).toByteArray(),
                        )
                        flush()
                    }
                    bodyBytesWhenAnswered = bodyBytesDrained
                    val buffer = ByteArray(8192)
                    val tail = ArrayDeque<Byte>()
                    val end = "\r\n0\r\n\r\n".toByteArray().toList()
                    while (tail.toList() != end) {
                        val n = input.read(buffer)
                        if (n < 0) break
                        bodyBytesDrained += n
                        buffer.take(n).forEach {
                            tail.addLast(it)
                            if (tail.size > end.size) tail.removeFirst()
                        }
                    }
                }
            }
            val client = ApiClientFactory.okHttpClient(
                listOf(AuthInterceptor(SessionManager(InMemorySessionStore("t")))),
            )
            val socketApi = ApiClientFactory.retrofit(
                "http://127.0.0.1:${listener.localPort}/",
                client,
            ).create(ImportsApi::class.java)
            val result = ImportsRepository(socketApi).upload(
                ImportFile(null) {
                    zeros(total)
                },
                ImportFixtures.SOURCE_ID,
            )
            worker.join(30_000)
            assertEquals(ImportFailure.Api(ErrorCode.IMPORT_FILE_TOO_LARGE), failure(result))
            assertTrue("the answer was sent before the body was read", bodyBytesWhenAnswered < total)
            assertTrue("the whole body was written after the answer", bodyBytesDrained > total)
        }
    }

    /**
     * Finding (ADR-0026 §8): when the server answers and closes without reading the body, OkHttp may or may not return
     * the 413. On Windows the failed body write surfaces as an IOException ("Connection reset by peer") and the response
     * is lost; on Linux the early response can survive. Both are correct: the app shows the too-large message or its
     * network error with a retry. It must never be an unknown error or another code. The pre-check is the protection.
     */
    @Test
    fun aResetWithNoReadableResponseIsEitherTheTooLargeCodeOrANetworkError() = runTest {
        server.enqueue(
            MockResponse.Builder().code(413).addHeader("Connection", "close")
                .body(errorBody("IMPORT_FILE_TOO_LARGE")).doNotReadRequestBody()
                .onResponseEnd(SocketEffect.ShutdownConnection).build(),
        )
        val result = failure(repository.upload(ImportFile(null) { zeros(30_000_000L) }, ImportFixtures.SOURCE_ID))
        assertTrue(
            "expected IMPORT_FILE_TOO_LARGE or Network, got $result",
            result == ImportFailure.Api(ErrorCode.IMPORT_FILE_TOO_LARGE) || result == ImportFailure.Network,
        )
    }

    @Test
    fun anIoExceptionDuringUploadIsANetworkError() = runTest {
        // Deterministic on every OS: the call itself throws, as a lost connection does.
        val fake = FakeImportsApi()
        fake.onIoError("upload")
        val file = ImportFile(10L) { ByteArrayInputStream(ByteArray(10)) }
        assertEquals(ImportFailure.Network, failure(ImportsRepository(fake).upload(file, ImportFixtures.SOURCE_ID)))
    }

    // AC-02.9, AC-02.11, AC-10.6: the code is what counts

    @Test
    fun errorCodesRateLimitWaitUnknownCodesAndBrokenBodies() = runTest {
        enqueue(429, errorBody("RATE_LIMITED"), "Retry-After" to "42")
        enqueue(422, errorBody("IMPORT_UNSUPPORTED_TEMPLATE"))
        enqueue(422, """{"code":"SOME_FUTURE_CODE","message":"x","details":[]}""")
        enqueue(502, "<html>bad gateway</html>")
        val file = ImportFile(3L) { ByteArrayInputStream(ByteArray(3)) }
        assertEquals(ImportFailure.Api(ErrorCode.RATE_LIMITED, 42), failure(repository.upload(file, "a")))
        assertEquals(ImportFailure.Api(ErrorCode.IMPORT_UNSUPPORTED_TEMPLATE), failure(repository.upload(file, "a")))
        assertEquals(ImportFailure.Api(null), failure(repository.upload(file, "a")))
        assertEquals(ImportFailure.Api(null), failure(repository.upload(file, "a")))
    }

    // AC-02.2, AC-02.4, AC-02.7

    @Test
    fun commitCanBeRetriedAfterAServerErrorAndARepeatedCommitReturnsTheSameCompletedResult() = runTest {
        enqueue(500, errorBody("INTERNAL_ERROR"))
        val completed = ImportFixtures.responseJson(
            "domestic-and-foreign",
            status = "completed",
            imported = 4,
        ).toString()
        enqueue(200, completed)
        enqueue(200, completed)
        assertEquals(ImportFailure.Api(ErrorCode.INTERNAL_ERROR), failure(repository.commit(ImportFixtures.ID)))
        val first = value(repository.commit(ImportFixtures.ID))
        assertEquals(first, value(repository.commit(ImportFixtures.ID)))
        assertEquals(ImportStatus.completed, first.status)
        assertEquals(4, first.counts.imported)
        assertEquals(
            List(3) {
                "/api/v1/imports/${ImportFixtures.ID}/commit"
            },
            List(3) { server.takeRequest().url.encodedPath },
        )
    }

    @Test
    fun cancelCallsDeleteAndReturnsTheCancelledImport() = runTest {
        enqueue(200, ImportFixtures.responseJson("normal-month", status = "cancelled").toString())
        assertEquals(ImportStatus.cancelled, value(repository.cancel(ImportFixtures.ID)).status)
        val request = server.takeRequest()
        assertEquals("DELETE", request.method)
        assertEquals("/api/v1/imports/${ImportFixtures.ID}", request.url.encodedPath)
        enqueue(409, errorBody("IMPORT_NOT_PENDING"))
        assertEquals(ImportFailure.Api(ErrorCode.IMPORT_NOT_PENDING), failure(repository.cancel(ImportFixtures.ID)))
    }

    // AC-02.16

    @Test
    fun historyAsksFor50PerPageWithTheCursorAndDetailReadsOneImport() = runTest {
        val item = ImportFixtures.responseJson("normal-month", status = "completed").toString()
        enqueue(200, """{"items":[$item],"nextCursor":"abc"}""")
        enqueue(200, """{"items":[],"nextCursor":null}""")
        val page = value(repository.history(null))
        assertEquals("abc", page.nextCursor)
        repository.history("abc")
        val first = server.takeRequest().url
        val second = server.takeRequest().url
        assertEquals("50", first.queryParameter("limit"))
        assertNull(first.queryParameter("cursor"))
        assertEquals("abc", second.queryParameter("cursor"))

        enqueue(200, ImportFixtures.responseJson("normal-month", status = "completed").toString())
        assertNull(value(repository.detail(ImportFixtures.ID)).sample)
        enqueue(404, errorBody("IMPORT_NOT_FOUND"))
        assertEquals(ImportFailure.Api(ErrorCode.IMPORT_NOT_FOUND), failure(repository.detail("zzz")))
    }
}
