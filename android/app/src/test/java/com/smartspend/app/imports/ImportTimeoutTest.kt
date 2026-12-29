package com.smartspend.app.imports

import com.smartspend.app.R
import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.network.ApiClientFactory
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.imports.FlowStep
import com.smartspend.app.ui.imports.ImportFlowState
import com.smartspend.app.ui.imports.ImportFlowViewModel
import java.io.ByteArrayInputStream
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import mockwebserver3.SocketEffect
import okhttp3.Interceptor
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/**
 * S1-54: how long the import calls wait for the server (AC-02.1, .2, .4, .7, .18). The app's own client, repository
 * and view model against a fake server on real sockets, in real time. Synthetic data only.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class ImportTimeoutTest {
    private val server = MockWebServer()
    private val received = CopyOnWriteArrayList<String>()
    private val answers = HashMap<String, ArrayDeque<MockResponse>>()

    @Before
    fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse {
                val call = "${request.method} ${request.url.encodedPath}"
                received += call
                // The last answer of a call repeats, so a request sent twice by the client is answered the same way.
                return synchronized(answers) {
                    val queue = answers.getValue(call)
                    if (queue.size > 1) queue.removeFirst() else queue.first()
                }
            }
        }
        server.start()
        answer(SOURCES, json(200, SOURCE_LIST))
        answer(UPLOAD, preview())
    }

    @After
    fun tearDown() {
        server.close()
        Dispatchers.resetMain()
    }

    private fun answer(call: String, vararg responses: MockResponse) =
        synchronized(answers) { answers[call] = ArrayDeque(responses.toList()) }

    private fun json(code: Int, body: String, delaySeconds: Long = 0) = MockResponse.Builder()
        .code(code)
        .body(body)
        .headersDelay(delaySeconds, TimeUnit.SECONDS)
        .build()

    private fun preview(delaySeconds: Long = 0) =
        json(201, ImportFixtures.responseJson(FIXTURE).toString(), delaySeconds)

    private fun completed(delaySeconds: Long = 0) =
        json(200, ImportFixtures.responseJson(FIXTURE, "completed", imported = 4).toString(), delaySeconds)

    private fun cancelled(delaySeconds: Long = 0) =
        json(200, ImportFixtures.responseJson(FIXTURE, "cancelled").toString(), delaySeconds)

    private fun error(code: Int, errorCode: String, delaySeconds: Long = 0) =
        json(code, """{"code":"$errorCode","message":"English text","details":[]}""", delaySeconds)

    /** The server has read the whole request, and then either stays silent or closes the connection. */
    private fun lost(effect: SocketEffect) = MockResponse.Builder().onResponseStart(effect).build()

    private fun client(vararg extra: Interceptor) = ApiClientFactory.okHttpClient(
        listOf(AuthInterceptor(SessionManager(InMemorySessionStore("synthetic-token-1")))) + extra,
    )

    private fun api(vararg extra: Interceptor): ImportsApi =
        ApiClientFactory.retrofit(server.url("/").toString(), client(*extra)).create(ImportsApi::class.java)

    /** Shortens the wait so a silent server can be tested without waiting the whole read timeout. */
    private val shortWait = Interceptor { it.withReadTimeout(1, TimeUnit.SECONDS).proceed(it.request()) }

    private fun flow(vararg extra: Interceptor): ImportFlowViewModel {
        val viewModel = ImportFlowViewModel(ImportsRepository(api(*extra)))
        viewModel.await { it.sourcesLoaded && !it.busy }
        return viewModel
    }

    private fun ImportFlowViewModel.await(done: (ImportFlowState) -> Boolean): ImportFlowState {
        val deadline = System.currentTimeMillis() + AWAIT_MS
        while (!done(state.value)) {
            check(System.currentTimeMillis() < deadline) { "still ${state.value.step}, busy ${state.value.busy}" }
            Thread.sleep(10)
        }
        return state.value
    }

    private fun ImportFlowViewModel.settle() = await { !it.busy }

    private fun ImportFlowViewModel.uploadFile(): ImportFlowState {
        upload(ImportFile(3L) { ByteArrayInputStream(ByteArray(3)) })
        return settle()
    }

    private fun assertNetworkError(state: ImportFlowState, step: FlowStep) {
        assertEquals(UiText(R.string.error_network), state.error)
        assertEquals(step, state.step)
        assertEquals(false, state.busy)
    }

    // AC1, AC2: slow upload

    @Test
    fun anUploadAnsweredAfterMoreThanTenSecondsOpensThePreview() {
        answer(UPLOAD, preview(SLOW_SECONDS))
        val state = flow().uploadFile()
        assertNull(state.error)
        assertEquals(FlowStep.PREVIEW, state.step)
        assertEquals(ImportFixtures.count(FIXTURE, "totalRows"), state.detail!!.counts.totalRows)
    }

    // AC3

    @Test
    fun aCommitAnsweredAfterMoreThanTenSecondsShowsTheSummary() {
        answer(COMMIT, completed(SLOW_SECONDS))
        val viewModel = flow()
        viewModel.uploadFile()
        viewModel.commit()
        val state = viewModel.settle()
        assertNull(state.error)
        assertEquals(FlowStep.SUMMARY, state.step)
        assertEquals(4, state.detail!!.counts.imported)
    }

    // AC4

    @Test
    fun aCancelAnsweredAfterMoreThanTenSecondsShowsTheCancelledNotice() {
        answer(CANCEL, cancelled(SLOW_SECONDS))
        val viewModel = flow()
        viewModel.uploadFile()
        viewModel.cancel()
        val state = viewModel.settle()
        assertNull(state.error)
        assertEquals(FlowStep.SOURCES, state.step)
        assertEquals(UiText(R.string.import_cancelled_notice), state.notice)
    }

    // AC5

    @Test
    fun aSlowErrorAnswerShowsItsCodeMessage() {
        answer(UPLOAD, error(422, "IMPORT_FILE_UNREADABLE", SLOW_SECONDS))
        val state = flow().uploadFile()
        assertEquals(UiText(R.string.import_error_file_unreadable), state.error)
    }

    // AC6

    @Test
    fun onlyUploadCommitAndCancelWaitSixtySecondsForTheAnswer() {
        val timeouts = LinkedHashMap<String, Pair<Int, Int>>()
        val recorder = Interceptor {
            val call = "${it.request().method} ${it.request().url.encodedPath}"
            timeouts[call] = it.readTimeoutMillis() to it.connectTimeoutMillis()
            it.proceed(it.request())
        }
        listOf("POST /api/v1/import-sources", "GET /api/v1/imports", "GET $IMPORT_PATH", CANCEL, COMMIT)
            .forEach { answer(it, json(200, "{}")) }
        val api = api(recorder)
        kotlinx.coroutines.runBlocking {
            api.listSources()
            api.createSource("{}".toRequestBody())
            api.upload(MultipartBody.Builder().addFormDataPart("sourceId", "s").build())
            api.listImports(null, 50)
            api.getImport(ImportFixtures.ID)
            api.commit(ImportFixtures.ID)
            api.cancel(ImportFixtures.ID)
        }
        val slow = 60_000 to 5_000
        val usual = 10_000 to 5_000
        assertEquals(
            mapOf(
                SOURCES to usual,
                "POST /api/v1/import-sources" to usual,
                UPLOAD to slow,
                "GET /api/v1/imports" to usual,
                "GET $IMPORT_PATH" to usual,
                COMMIT to slow,
                CANCEL to slow,
            ),
            timeouts,
        )
    }

    // AC7: the server cannot be reached, or closes the connection without an answer

    @Test(timeout = FAST_MS)
    fun anUnreachableServerIsNoConnectionForUploadCommitAndCancel() {
        val uploading = flow()
        val committing = flow().also { it.uploadFile() }
        val cancelling = flow().also { it.uploadFile() }
        server.close()
        assertNetworkError(uploading.uploadFile(), FlowStep.SOURCES)
        committing.commit()
        assertNetworkError(committing.settle(), FlowStep.PREVIEW)
        cancelling.cancel()
        assertNetworkError(cancelling.settle(), FlowStep.PREVIEW)
    }

    @Test(timeout = FAST_MS)
    fun aConnectionClosedWithoutAnAnswerIsNoConnectionForUploadCommitAndCancel() {
        answer(UPLOAD, lost(SocketEffect.ShutdownConnection))
        assertNetworkError(flow().uploadFile(), FlowStep.SOURCES)

        answer(COMMIT, lost(SocketEffect.ShutdownConnection))
        answer(CANCEL, lost(SocketEffect.ShutdownConnection))
        listOf<ImportFlowViewModel.() -> Unit>({ commit() }, { cancel() }).forEach { act ->
            answer(UPLOAD, preview())
            val viewModel = flow()
            viewModel.uploadFile()
            viewModel.act()
            assertNetworkError(viewModel.settle(), FlowStep.PREVIEW)
        }
    }

    // AC8: the server got the DELETE, so the import is cancelled, but the app never learns it

    @Test(timeout = FAST_MS)
    fun aCancelThatIsNeverAnsweredKeepsThePreviewAndTheSecondTapSaysNotPending() {
        lostCancel(SocketEffect.Stall, shortWait)
    }

    @Test(timeout = FAST_MS)
    fun aCancelWhoseNewConnectionClosesKeepsThePreviewAndTheSecondTapSaysNotPending() {
        // The upload answer ends its connection, so the DELETE goes out on a new one.
        answer(UPLOAD, preview().newBuilder().addHeader("Connection", "close").build())
        lostCancel(SocketEffect.ShutdownConnection)
    }

    /**
     * Today's behaviour, not changed by S1-54: when a connection that was already used closes without an answer, OkHttp
     * sends the request again by itself. The second DELETE gets 409, so one tap ends at the start with "not pending".
     */
    @Test(timeout = FAST_MS)
    fun aCancelWhoseReusedConnectionClosesIsSentAgainAndSaysNotPending() {
        answer(CANCEL, lost(SocketEffect.ShutdownConnection), error(409, "IMPORT_NOT_PENDING"))
        val viewModel = flow()
        viewModel.uploadFile()
        viewModel.cancel()
        val state = viewModel.settle()
        assertEquals("DELETE requests after one tap", 2, received.count { it == CANCEL })
        assertEquals(FlowStep.SOURCES, state.step)
        assertEquals(UiText(R.string.import_error_not_pending), state.error)
    }

    private fun lostCancel(effect: SocketEffect, vararg extra: Interceptor) {
        answer(CANCEL, lost(effect), error(409, "IMPORT_NOT_PENDING"))
        val viewModel = flow(*extra)
        viewModel.uploadFile()
        viewModel.cancel()
        val state = viewModel.settle()
        assertEquals("DELETE requests after one tap", 1, received.count { it == CANCEL })
        assertNetworkError(state, FlowStep.PREVIEW)

        viewModel.cancel()
        val second = viewModel.settle()
        assertEquals(FlowStep.SOURCES, second.step)
        assertEquals(UiText(R.string.import_error_not_pending), second.error)
        assertTrue(second.detail == null)
    }

    private companion object {
        const val FIXTURE = "domestic-and-foreign"
        const val IMPORT_PATH = "/api/v1/imports/${ImportFixtures.ID}"
        const val SOURCES = "GET /api/v1/import-sources"
        const val UPLOAD = "POST /api/v1/imports"
        const val COMMIT = "POST $IMPORT_PATH/commit"
        const val CANCEL = "DELETE $IMPORT_PATH"
        const val SOURCE_LIST = """{"items":[{"id":"${ImportFixtures.SOURCE_ID}","name":"My Card",""" +
            """"provider":"isracard","createdAt":"2000-01-01T00:00:00.000Z"}]}"""
        const val SLOW_SECONDS = 11L
        const val AWAIT_MS = 30_000L
        const val FAST_MS = 30_000L
    }
}
