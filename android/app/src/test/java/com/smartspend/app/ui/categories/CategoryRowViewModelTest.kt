package com.smartspend.app.ui.categories

import com.smartspend.app.R
import com.smartspend.app.api.model.Category
import com.smartspend.app.categories.CategoriesApi
import com.smartspend.app.categories.CategoriesFixtures
import com.smartspend.app.categories.CategoriesRepositoryImpl
import com.smartspend.app.dashboard.FakeCategoriesApi
import com.smartspend.app.ui.auth.UiText
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.ResponseBody
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Response

/** Archive, restore and delete of S1-18 PR C: the sent requests, the errors, the reload and the open form. */
@OptIn(ExperimentalCoroutinesApi::class)
class CategoryRowViewModelTest {
    private val api = FakeCategoriesApi()

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun viewModel(): CategoriesViewModel {
        api.on(200, CategoriesFixtures.FULL)
        return CategoriesViewModel(CategoriesRepositoryImpl(api))
    }

    private fun CategoriesViewModel.content() = state.value as CategoriesState.Content

    private fun CategoriesViewModel.row(id: String): Category =
        content().let { it.active + it.archived }.first { it.id == id }

    private fun CategoriesViewModel.delete(id: String) {
        askDelete(row(id))
        confirmDelete()
    }

    private fun updated(id: String, archived: Boolean) =
        """{"id":"$id","kind":"custom","type":"expense","archived":$archived,"name":"Synthetic pets"}"""

    private fun notice(model: CategoriesViewModel) = model.rows.value.notice

    @Test
    fun archiveSendsArchivedTrueAndMovesTheRowToTheArchive() {
        val model = viewModel()
        val id = CategoriesFixtures.ACTIVE_ID
        api.on(200, updated(id, archived = true))
        model.setArchived(model.row(id), true)
        assertEquals(id to """{"archived":true}""", api.sent.single())
        assertTrue(model.content().archived.any { it.id == id })
        assertTrue(model.content().active.none { it.id == id })
        assertEquals(CategoryRowState(), model.rows.value)
    }

    @Test
    fun restoreSendsArchivedFalseAndMovesTheRowBack() {
        val model = viewModel()
        val id = CategoriesFixtures.ARCHIVED_ID
        api.on(200, updated(id, archived = false))
        model.setArchived(model.row(id), false)
        assertEquals(id to """{"archived":false}""", api.sent.single())
        assertTrue(model.content().active.any { it.id == id })
        assertTrue(model.content().archived.isEmpty())
    }

    @Test
    fun aTakenNameOnRestoreAsksToRenameFirstAndTheRowStaysArchived() {
        val model = viewModel()
        val before = model.content()
        api.onError(409, "CATEGORY_NAME_TAKEN")
        model.setArchived(model.row(CategoriesFixtures.ARCHIVED_ID), false)
        assertEquals(CategoryNotice(UiText(R.string.category_error_restore_name_taken)), notice(model))
        assertEquals(before, model.content())
    }

    @Test
    fun cancellingTheDeleteConfirmationSendsNoRequestAndKeepsTheRow() {
        val model = viewModel()
        val category = model.row(CategoriesFixtures.ACTIVE_ID)
        model.askDelete(category)
        assertEquals(category, model.rows.value.deleting)
        model.dismissDialog()
        model.confirmDelete()
        assertEquals(CategoryRowState(), model.rows.value)
        assertEquals(1, api.calls)
        assertEquals(category, model.row(category.id))
    }

    @Test
    fun aConfirmedDeleteRemovesAnActiveOrAnArchivedRow() {
        val model = viewModel()
        val ids = listOf(CategoriesFixtures.ACTIVE_ID, CategoriesFixtures.ARCHIVED_ID)
        ids.forEach {
            api.on(204, "")
            model.delete(it)
        }
        assertEquals(ids, api.deleted)
        assertEquals(listOf(CategoriesFixtures.NO_COLOR_ID), model.content().active.map { it.id })
        assertTrue(model.content().archived.isEmpty())
        assertEquals(CategoryRowState(), model.rows.value)
    }

    @Test
    fun anActiveCategoryInUseStaysAndCanBeArchivedInstead() {
        val model = viewModel()
        val category = model.row(CategoriesFixtures.ACTIVE_ID)
        api.onError(409, "CATEGORY_IN_USE")
        model.delete(category.id)
        assertEquals(CategoryNotice(UiText(R.string.category_error_in_use), category), notice(model))
        assertEquals(category, model.row(category.id))
        api.on(200, updated(category.id, archived = true))
        model.setArchived(notice(model)!!.archiveInstead!!, true)
        assertEquals(category.id to """{"archived":true}""", api.sent.single())
        assertNull(notice(model))
        assertTrue(model.content().archived.any { it.id == category.id })
    }

    @Test
    fun anArchivedCategoryInUseIsNotOfferedArchiveInstead() {
        val model = viewModel()
        api.onError(409, "CATEGORY_IN_USE")
        model.delete(CategoriesFixtures.ARCHIVED_ID)
        assertEquals(CategoryNotice(UiText(R.string.category_error_in_use)), notice(model))
        assertNotNull(model.row(CategoriesFixtures.ARCHIVED_ID))
    }

    @Test
    fun everyErrorOfArchiveRestoreAndDeleteHasItsMessageAndLeavesTheListUnchanged() {
        val cases = mapOf(
            "CATEGORY_NAME_TAKEN" to R.string.category_error_name_taken,
            "CATEGORY_LIMIT_REACHED" to R.string.category_error_limit_reached,
            "CATEGORY_IN_USE" to R.string.category_error_in_use,
            "CATEGORY_READ_ONLY" to R.string.category_error_read_only,
            "CATEGORY_NOT_FOUND" to R.string.category_error_not_found,
            "VALIDATION_FAILED" to R.string.error_validation_failed,
            "SOMETHING_NEW" to R.string.error_generic,
            null to R.string.error_network,
        )
        val actions = listOf<CategoriesViewModel.() -> Unit>(
            { setArchived(row(CategoriesFixtures.ACTIVE_ID), true) },
            { setArchived(row(CategoriesFixtures.ARCHIVED_ID), false) },
            { delete(CategoriesFixtures.ACTIVE_ID) },
        )
        actions.forEachIndexed { index, action ->
            cases.forEach { (code, message) ->
                val model = viewModel()
                val before = model.content()
                if (code == null) api.onIoError() else api.onError(400, code)
                if (code == "CATEGORY_READ_ONLY" || code == "CATEGORY_NOT_FOUND") api.on(200, CategoriesFixtures.FULL)
                model.action()
                val restoreTaken = index == 1 && code == "CATEGORY_NAME_TAKEN"
                val expected = if (restoreTaken) R.string.category_error_restore_name_taken else message
                assertEquals("$index $code", UiText(expected), notice(model)!!.message)
                assertEquals("$index $code", before, model.content())
            }
        }
    }

    @Test
    fun aReadOnlyOrMissingCategoryReloadsTheList() {
        listOf("CATEGORY_READ_ONLY", "CATEGORY_NOT_FOUND").forEach { code ->
            val model = viewModel()
            val calls = api.calls
            api.onError(404, code)
            api.on(200, CategoriesFixtures.SYSTEM_ONLY)
            model.setArchived(model.row(CategoriesFixtures.ACTIVE_ID), true)
            assertEquals(code, calls + 2, api.calls)
            assertTrue(code, model.content().noCustom)
            assertNotNull(code, notice(model))
        }
    }

    @Test
    fun deletingTheEditedCategoryClosesTheFormAndDeletingAnotherKeepsIt() {
        val model = viewModel()
        model.openEdit(model.row(CategoriesFixtures.ACTIVE_ID))
        api.on(204, "")
        model.delete(CategoriesFixtures.ARCHIVED_ID)
        assertNotNull(model.form.value)
        api.on(204, "")
        model.delete(CategoriesFixtures.ACTIVE_ID)
        assertNull(model.form.value)
    }

    @Test
    fun aRowActionThatFindsTheEditedCategoryGoneClosesItsForm() {
        val model = viewModel()
        model.openEdit(model.row(CategoriesFixtures.ACTIVE_ID))
        api.onError(404, "CATEGORY_NOT_FOUND")
        api.on(200, CategoriesFixtures.SYSTEM_ONLY)
        model.delete(CategoriesFixtures.ACTIVE_ID)
        assertNull(model.form.value)
    }

    @Test
    fun aSaveThatFindsTheCategoryGoneOrReadOnlyClosesTheFormShowsTheMessageAndReloads() {
        val cases = mapOf(
            "CATEGORY_NOT_FOUND" to R.string.category_error_not_found,
            "CATEGORY_READ_ONLY" to R.string.category_error_read_only,
        )
        cases.forEach { (code, message) ->
            val model = viewModel()
            val calls = api.calls
            model.openEdit(model.row(CategoriesFixtures.ACTIVE_ID))
            model.setName("Synthetic cats")
            api.onError(404, code)
            api.on(200, CategoriesFixtures.SYSTEM_ONLY)
            model.save()
            assertNull(code, model.form.value)
            assertEquals(code, CategoryNotice(UiText(message)), notice(model))
            assertEquals(code, calls + 2, api.calls)
            assertTrue(code, model.content().noCustom)
        }
    }

    private class GatedApi : CategoriesApi {
        val gate = CompletableDeferred<Response<ResponseBody>>()
        var writes = 0

        override suspend fun list() =
            Response.success(CategoriesFixtures.FULL.toResponseBody("application/json".toMediaType()))

        override suspend fun create(body: RequestBody) = write()

        override suspend fun update(id: String, body: RequestBody) = write()

        override suspend fun delete(id: String) = write()

        private suspend fun write(): Response<ResponseBody> {
            writes++
            return gate.await()
        }
    }

    @Test
    fun whileARowActionIsPendingNoOtherActionStartsAndNoFormOpens() {
        val pending = GatedApi()
        val model = CategoriesViewModel(CategoriesRepositoryImpl(pending))
        val category = model.row(CategoriesFixtures.ACTIVE_ID)
        model.setArchived(category, true)
        assertTrue(model.rows.value.pending)
        model.setArchived(category, true)
        model.askDelete(category)
        model.openEdit(category)
        model.openCreate()
        assertNull(model.rows.value.deleting)
        assertNull(model.form.value)
        assertEquals(1, pending.writes)
    }

    @Test
    fun whileARowActionIsPendingAnOpenFormCannotBeSaved() {
        val pending = GatedApi()
        val model = CategoriesViewModel(CategoriesRepositoryImpl(pending))
        model.openCreate()
        model.setName("Synthetic hobby")
        model.setArchived(model.row(CategoriesFixtures.ACTIVE_ID), true)
        model.save()
        assertEquals(1, pending.writes)
    }

    @Test
    fun whileASaveIsPendingNoRowActionStarts() {
        val pending = GatedApi()
        val model = CategoriesViewModel(CategoriesRepositoryImpl(pending))
        model.openCreate()
        model.setName("Synthetic hobby")
        model.save()
        val category = model.row(CategoriesFixtures.ACTIVE_ID)
        model.setArchived(category, true)
        model.askDelete(category)
        assertEquals(CategoryRowState(), model.rows.value)
        assertEquals(1, pending.writes)
    }
}
