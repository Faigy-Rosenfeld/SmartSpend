package com.smartspend.app.ui

import androidx.lifecycle.SavedStateHandle
import com.smartspend.app.R
import com.smartspend.app.imports.FakeImportsApi
import com.smartspend.app.imports.ImportFile
import com.smartspend.app.imports.ImportFixtures
import com.smartspend.app.imports.ImportsRepository
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.imports.FlowStep
import com.smartspend.app.ui.imports.ImportDetailViewModel
import com.smartspend.app.ui.imports.ImportFlowViewModel
import com.smartspend.app.ui.imports.ImportHistoryViewModel
import java.io.ByteArrayInputStream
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

/** The import flow and history states (AC-02.1, .2, .4, .7, .15, .16, .18). Synthetic data, no network. */
@OptIn(ExperimentalCoroutinesApi::class)
class ImportViewModelsTest {
    private val api = FakeImportsApi()
    private val repository = ImportsRepository(api)
    private val source = """{"id":"${ImportFixtures.SOURCE_ID}","name":"  My Card  ","provider":"isracard",""" +
        """"createdAt":"2000-01-01T00:00:00.000Z"}"""
    private val file = ImportFile(3L) { ByteArrayInputStream(ByteArray(3)) }

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun flow(sources: String = """{"items":[$source]}"""): ImportFlowViewModel {
        api.on("sources", 200, sources)
        return ImportFlowViewModel(repository)
    }

    private fun ImportFlowViewModel.toPreview(name: String = "installment-invalid"): ImportFlowViewModel {
        api.on("upload", 201, ImportFixtures.responseJson(name).toString())
        upload(file)
        return this
    }

    // AC-02.15

    @Test
    fun sourcesLoadOldestFirstAndASingleSourceIsSelected() {
        val viewModel = flow()
        assertTrue(viewModel.state.value.sourcesLoaded)
        assertEquals("  My Card  ", viewModel.state.value.sources.single().name)
        assertEquals(ImportFixtures.SOURCE_ID, viewModel.state.value.selectedSourceId)
    }

    @Test
    fun withNoSourceTheUserIsAskedToCreateOneAndTheNewSourceIsAddedAndSelected() {
        val viewModel = flow("""{"items":[]}""")
        assertTrue(viewModel.state.value.sources.isEmpty())
        assertNull(viewModel.state.value.selectedSourceId)
        api.on("createSource", 201, source)
        viewModel.createSource("  My Card  ")
        assertEquals(listOf("  My Card  "), viewModel.state.value.sources.map { it.name })
        assertEquals(ImportFixtures.SOURCE_ID, viewModel.state.value.selectedSourceId)
    }

    @Test
    fun aBlankOrTooLongNameIsRefusedOnTheDeviceWithoutACall() {
        val viewModel = flow("""{"items":[]}""")
        viewModel.createSource("   ")
        assertEquals(UiText(R.string.field_source_name_required), viewModel.state.value.nameError)
        viewModel.createSource("x".repeat(41))
        assertEquals(UiText(R.string.field_source_name_too_long), viewModel.state.value.nameError)
        assertEquals(listOf("sources"), api.calls)
        api.on("createSource", 201, source)
        viewModel.createSource("x".repeat(40))
        assertNull(viewModel.state.value.nameError)
    }

    @Test
    fun aTakenNameAndTheSourceLimitShowTheirHebrewMessages() {
        val viewModel = flow("""{"items":[]}""")
        api.onError("createSource", 409, "IMPORT_SOURCE_NAME_TAKEN")
        viewModel.createSource("A")
        assertEquals(UiText(R.string.import_error_source_name_taken), viewModel.state.value.error)
        api.onError("createSource", 409, "IMPORT_SOURCE_LIMIT_REACHED")
        viewModel.createSource("B")
        assertEquals(UiText(R.string.import_error_source_limit_reached), viewModel.state.value.error)
        assertTrue(viewModel.state.value.sources.isEmpty())
    }

    @Test
    fun aFailedSourceLoadShowsTheErrorAndCanBeRetried() {
        api.onError("sources", 503, "SERVICE_UNAVAILABLE")
        val viewModel = ImportFlowViewModel(repository)
        assertFalse(viewModel.state.value.sourcesLoaded)
        assertEquals(UiText(R.string.error_service_unavailable), viewModel.state.value.error)
        api.on("sources", 200, """{"items":[$source]}""")
        viewModel.loadSources()
        assertTrue(viewModel.state.value.sourcesLoaded)
        assertNull(viewModel.state.value.error)
    }

    // AC-02.1, AC-02.19

    @Test
    fun uploadingShowsLoadingThenThePreviewFromTheResponse() {
        val viewModel = flow().toPreview()
        val state = viewModel.state.value
        assertEquals(FlowStep.PREVIEW, state.step)
        assertEquals(ImportFixtures.count("installment-invalid", "rejected"), state.detail!!.counts.rejected)
        assertEquals(listOf("sources", "upload"), api.calls)
    }

    @Test
    fun aRejectedFileReturnsToTheStartWithTheHebrewMessageAndKeepsTheSource() {
        val viewModel = flow()
        api.onError("upload", 422, "IMPORT_UNSUPPORTED_TEMPLATE")
        viewModel.upload(file)
        val state = viewModel.state.value
        assertEquals(FlowStep.SOURCES, state.step)
        assertEquals(UiText(R.string.import_error_unsupported_template), state.error)
        assertEquals(ImportFixtures.SOURCE_ID, state.selectedSourceId)
        assertFalse(state.busy)
    }

    @Test
    fun aFileOverFiveMillionBytesIsNotSentAndShowsTheSameMessageAsTheServer413() {
        val viewModel = flow()
        viewModel.upload(ImportFile(5_000_001L) { error("must not be opened") })
        assertEquals(UiText(R.string.import_error_file_too_large), viewModel.state.value.error)
        assertEquals(listOf("sources"), api.calls)
        api.onError("upload", 413, "IMPORT_FILE_TOO_LARGE")
        viewModel.upload(ImportFile(null) { ByteArrayInputStream(ByteArray(3)) })
        assertEquals(UiText(R.string.import_error_file_too_large), viewModel.state.value.error)
        assertEquals(listOf("sources", "upload"), api.calls)
    }

    // AC-10.6 (network error), AC-02.18

    @Test
    fun aLostConnectionDuringUploadShowsTheHebrewNetworkErrorAndTheFileCanBePickedAgain() {
        val viewModel = flow()
        api.onIoError("upload")
        viewModel.upload(file)
        val state = viewModel.state.value
        assertEquals(FlowStep.SOURCES, state.step)
        assertEquals(UiText(R.string.error_network), state.error)
        assertFalse(state.busy)
        assertEquals(ImportFixtures.SOURCE_ID, state.selectedSourceId)
        api.on("upload", 201, ImportFixtures.responseJson("installment-invalid").toString())
        viewModel.upload(file)
        assertEquals(FlowStep.PREVIEW, viewModel.state.value.step)
        assertNull(viewModel.state.value.error)
    }

    @Test
    fun thePickedFileIsResolvedOffTheMainThread() {
        val viewModel = flow()
        api.on("upload", 201, ImportFixtures.responseJson("installment-invalid").toString())
        val caller = Thread.currentThread()
        var resolvedOn: Thread? = null
        viewModel.uploadPicked {
            resolvedOn = Thread.currentThread()
            file
        }
        val deadline = System.currentTimeMillis() + 10_000
        while (viewModel.state.value.step != FlowStep.PREVIEW && System.currentTimeMillis() < deadline) {
            Thread.sleep(10)
        }
        assertEquals(FlowStep.PREVIEW, viewModel.state.value.step)
        assertTrue(resolvedOn != null && resolvedOn !== caller)
    }

    @Test
    fun nothingIsUploadedWhileNoSourceIsSelected() {
        val viewModel = flow("""{"items":[]}""")
        viewModel.upload(file)
        assertEquals(listOf("sources"), api.calls)
    }

    // AC-02.2, AC-02.4

    @Test
    fun confirmingShowsTheSummaryFromTheCommitResponse() {
        val viewModel = flow().toPreview("domestic-and-foreign")
        api.on("commit", 200, ImportFixtures.responseJson("domestic-and-foreign", "completed", imported = 4).toString())
        viewModel.commit()
        val state = viewModel.state.value
        assertEquals(FlowStep.SUMMARY, state.step)
        assertEquals(4, state.detail!!.counts.imported)
    }

    @Test
    fun aCommitErrorCanBeRetriedAndTheRetryShowsTheSummary() {
        val viewModel = flow().toPreview("domestic-and-foreign")
        api.onError("commit", 500, "INTERNAL_ERROR")
        viewModel.commit()
        assertEquals(FlowStep.PREVIEW, viewModel.state.value.step)
        assertEquals(UiText(R.string.error_internal), viewModel.state.value.error)
        assertFalse(viewModel.state.value.busy)
        api.on("commit", 200, ImportFixtures.responseJson("domestic-and-foreign", "completed", imported = 4).toString())
        viewModel.commit()
        assertEquals(FlowStep.SUMMARY, viewModel.state.value.step)
        assertNull(viewModel.state.value.error)
    }

    @Test
    fun anExpiredPreviewSendsTheUserBackToTheStartWithTheMessage() {
        val viewModel = flow().toPreview()
        api.onError("commit", 409, "IMPORT_EXPIRED")
        viewModel.commit()
        assertEquals(FlowStep.SOURCES, viewModel.state.value.step)
        assertEquals(UiText(R.string.import_error_expired), viewModel.state.value.error)
    }

    // AC-02.7

    @Test
    fun cancellingShowsTheNoticeAndReturnsToTheStartWithNothingImported() {
        val viewModel = flow().toPreview()
        api.on("cancel", 200, ImportFixtures.responseJson("installment-invalid", "cancelled").toString())
        viewModel.cancel()
        val state = viewModel.state.value
        assertEquals(FlowStep.SOURCES, state.step)
        assertEquals(UiText(R.string.import_cancelled_notice), state.notice)
        assertNull(state.detail)
        assertEquals(listOf("sources", "upload", "cancel"), api.calls)
    }

    // AC-02.16

    private fun history(vararg pages: String): ImportHistoryViewModel {
        pages.forEachIndexed { index, page -> api.on(if (index == 0) "history:null" else "history:c$index", 200, page) }
        return ImportHistoryViewModel(repository)
    }

    private fun item(name: String, status: String) = ImportFixtures.responseJson(name, status).toString()

    @Test
    fun theFirstPageLoadsAndTheNextPageLoadsByCursorWhenAskedFor() {
        val viewModel = history(
            """{"items":[${item("normal-month", "completed")}],"nextCursor":"c1"}""",
            """{"items":[${item("installment-invalid", "cancelled")}],"nextCursor":null}""",
        )
        assertEquals(1, viewModel.state.value.items.size)
        viewModel.loadMore()
        assertEquals(2, viewModel.state.value.items.size)
        assertNull(viewModel.state.value.nextCursor)
        viewModel.loadMore()
        assertEquals(listOf("history:null", "history:c1"), api.calls)
    }

    @Test
    fun anEmptyHistoryIsLoadedAndEmpty() {
        val viewModel = history("""{"items":[],"nextCursor":null}""")
        assertTrue(viewModel.state.value.loaded)
        assertTrue(viewModel.state.value.items.isEmpty())
    }

    @Test
    fun aFailedPageShowsAnErrorAndTheRetryAsksForTheSamePage() {
        api.onError("history:null", 500, "INTERNAL_ERROR")
        val viewModel = ImportHistoryViewModel(repository)
        assertEquals(UiText(R.string.error_internal), viewModel.state.value.error)
        api.on("history:null", 200, """{"items":[],"nextCursor":null}""")
        viewModel.loadMore()
        assertTrue(viewModel.state.value.loaded)
        assertNull(viewModel.state.value.error)
    }

    @Test
    fun theDetailLoadsAndAnUnknownImportShowsTheHebrewNotFoundMessage() {
        api.on("detail", 200, ImportFixtures.responseJson("normal-month", "completed").toString())
        val loaded = ImportDetailViewModel(repository, SavedStateHandle(mapOf("id" to ImportFixtures.ID)))
        assertEquals(ImportFixtures.ID, loaded.state.value.detail!!.id)
        assertNull(loaded.state.value.detail!!.sample)
        api.onError("detail", 404, "IMPORT_NOT_FOUND")
        val missing = ImportDetailViewModel(repository, SavedStateHandle(mapOf("id" to "zzz")))
        assertEquals(UiText(R.string.import_error_not_found), missing.state.value.error)
        assertNull(missing.state.value.detail)
    }
}
