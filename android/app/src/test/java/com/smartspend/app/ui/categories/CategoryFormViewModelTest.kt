package com.smartspend.app.ui.categories

import com.smartspend.app.R
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.CategoryType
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
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Response

/** Create and edit of S1-18 PR B (AC items 12 to 18): the sent fields, the name rule, the errors, no double submit. */
@OptIn(ExperimentalCoroutinesApi::class)
class CategoryFormViewModelTest {
    private val api = FakeCategoriesApi()

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun viewModel(): CategoriesViewModel {
        api.on(200, CategoriesFixtures.FULL)
        return CategoriesViewModel(CategoriesRepositoryImpl(api))
    }

    private fun custom(
        id: String,
        name: String,
        type: String = "expense",
        archived: Boolean = false,
        color: String? = null,
    ) = """{"id":"$id","kind":"custom","type":"$type","archived":$archived,"name":"$name"""" +
        (color?.let { ""","color":"$it"""" } ?: "") + "}"

    private fun CategoriesViewModel.content() = state.value as CategoriesState.Content

    private fun CategoriesViewModel.create(name: String) {
        openCreate()
        setName(name)
        save()
    }

    private fun CategoriesViewModel.edit(id: String): CategoryForm {
        openEdit(content().let { it.active + it.archived }.first { it.id == id })
        return form.value!!
    }

    private fun error(model: CategoriesViewModel) = model.form.value!!.error

    @Test
    fun createSendsTheTrimmedNameAndTypeAndInsertsTheReturnedCategory() {
        val model = viewModel()
        api.on(201, custom("c_64b7f0a1c2d3e4f5a6b7c8e1", "Synthetic hobby"))
        model.create("  Synthetic hobby  ")
        assertEquals(listOf(null to """{"name":"Synthetic hobby","type":"expense"}"""), api.sent)
        assertNull(model.form.value)
        assertTrue(model.content().active.any { it.name == "Synthetic hobby" })
        assertEquals(2, api.calls)
    }

    @Test
    fun createCanSendIncomeAndAColorAndTheColorCanBeUnpickedBeforeSaving() {
        val model = viewModel()
        api.on(201, custom("c_64b7f0a1c2d3e4f5a6b7c8e1", "Synthetic gig", "income", color = "pink"))
        model.openCreate()
        model.setName("Synthetic gig")
        model.setType(CategoryType.income)
        model.setColor(CategoryColor.pink)
        model.setColor(CategoryColor.pink)
        assertNull(model.form.value!!.color)
        model.setColor(CategoryColor.pink)
        model.save()
        assertEquals("""{"name":"Synthetic gig","type":"income","color":"pink"}""", api.sent.single().second)
    }

    @Test
    fun aNameOfExactlyFortyCodePointsIsAcceptedEvenWhenItHasMoreUtf16Units() {
        val model = viewModel()
        val name = "a".repeat(39) + "😀"
        assertEquals(41, name.length)
        api.on(201, custom("c_64b7f0a1c2d3e4f5a6b7c8e1", name))
        model.create(name)
        assertEquals(2, api.calls)
        assertNull(model.form.value)
    }

    @Test
    fun aNameOfFortyOneCodePointsIsBlockedWithAMessageAndNoRequest() {
        val model = viewModel()
        model.create("a".repeat(41))
        assertEquals(1, api.calls)
        assertEquals(UiText(R.string.category_error_name_too_long), error(model))
        assertEquals("a".repeat(41), model.form.value!!.name)
    }

    @Test
    fun anEmptyOrWhitespaceNameIsBlockedWithAMessageAndNoRequest() {
        val model = viewModel()
        model.create("")
        assertEquals(UiText(R.string.category_error_name_empty), error(model))
        model.setName("   \t ")
        model.save()
        assertEquals(UiText(R.string.category_error_name_empty), error(model))
        assertEquals(1, api.calls)
        assertTrue(api.sent.isEmpty())
    }

    @Test
    fun editOpensFilledAndSendsOnlyTheChangedName() {
        val model = viewModel()
        val form = model.edit(CategoriesFixtures.ACTIVE_ID)
        assertEquals("Synthetic pets", form.name)
        assertEquals(CategoryType.expense, form.type)
        assertEquals(CategoryColor.teal, form.color)
        api.on(200, custom(CategoriesFixtures.ACTIVE_ID, "Synthetic cats", color = "teal"))
        model.setName(" Synthetic cats ")
        model.save()
        assertEquals(CategoriesFixtures.ACTIVE_ID to """{"name":"Synthetic cats"}""", api.sent.single())
        assertEquals("Synthetic cats", model.content().active.first { it.id == CategoriesFixtures.ACTIVE_ID }.name)
        assertNull(model.form.value)
    }

    @Test
    fun editSendsOnlyTheChangedTypeOrOnlyTheChangedColor() {
        val model = viewModel()
        model.edit(CategoriesFixtures.ACTIVE_ID)
        api.on(200, custom(CategoriesFixtures.ACTIVE_ID, "Synthetic pets", "income", color = "teal"))
        model.setType(CategoryType.income)
        model.save()
        assertEquals("""{"type":"income"}""", api.sent.last().second)
        model.edit(CategoriesFixtures.ACTIVE_ID)
        api.on(200, custom(CategoriesFixtures.ACTIVE_ID, "Synthetic pets", "income", color = "grey"))
        model.setColor(CategoryColor.grey)
        model.save()
        assertEquals("""{"color":"grey"}""", api.sent.last().second)
        assertEquals(CategoryColor.grey, model.content().active.first { it.id == CategoriesFixtures.ACTIVE_ID }.color)
    }

    @Test
    fun editWithNothingChangedSendsNoRequestAndSaveIsNotOffered() {
        val model = viewModel()
        assertFalse(model.edit(CategoriesFixtures.ACTIVE_ID).hasChanges)
        model.save()
        model.setName("  Synthetic pets ")
        model.setColor(CategoryColor.teal)
        assertFalse(model.form.value!!.hasChanges)
        model.save()
        assertEquals(1, api.calls)
        assertNotNull(model.form.value)
    }

    @Test
    fun editNeverClearsTheColorAndACustomWithoutColorKeepsNoColorFieldUntilOnePicked() {
        val model = viewModel()
        assertNull(model.edit(CategoriesFixtures.NO_COLOR_ID).color)
        assertFalse(model.form.value!!.hasChanges)
        model.setColor(CategoryColor.green)
        model.setColor(CategoryColor.green)
        assertEquals(CategoryColor.green, model.form.value!!.color)
        model.edit(CategoriesFixtures.ACTIVE_ID)
        model.setColor(CategoryColor.teal)
        assertNull(model.form.value!!.changes.color)
    }

    @Test
    fun anArchivedRowCanBeRenamedAndStaysInTheArchiveSection() {
        val model = viewModel()
        model.edit(CategoriesFixtures.ARCHIVED_ID)
        api.on(
            200,
            custom(CategoriesFixtures.ARCHIVED_ID, "Synthetic past gigs", "income", archived = true, color = "blue"),
        )
        model.setName("Synthetic past gigs")
        model.save()
        assertEquals(listOf(CategoriesFixtures.ARCHIVED_ID), model.content().archived.map { it.id })
        assertEquals("Synthetic past gigs", model.content().archived.single().name)
    }

    @Test
    fun nameTakenOnCreateAndOnRenameKeepsTheFormAndTheTypedText() {
        val model = viewModel()
        api.onError(409, "CATEGORY_NAME_TAKEN")
        model.create("Synthetic pets")
        assertEquals(UiText(R.string.category_error_name_taken), error(model))
        assertEquals("Synthetic pets", model.form.value!!.name)
        assertFalse(model.form.value!!.pending)
        model.closeForm()
        model.edit(CategoriesFixtures.NO_COLOR_ID)
        api.onError(409, "CATEGORY_NAME_TAKEN")
        model.setName("Synthetic pets")
        model.save()
        assertEquals(UiText(R.string.category_error_name_taken), error(model))
        assertEquals("Synthetic pets", model.form.value!!.name)
    }

    @Test
    fun theLimitReachedKeepsTheFormOpen() {
        val model = viewModel()
        api.onError(409, "CATEGORY_LIMIT_REACHED")
        model.create("Synthetic hobby")
        assertEquals(UiText(R.string.category_error_limit_reached), error(model))
        assertEquals("Synthetic hobby", model.form.value!!.name)
    }

    @Test
    fun otherFailuresUseTheSharedMessagesAndKeepTheTypedText() {
        val cases = listOf(
            "VALIDATION_FAILED" to R.string.error_validation_failed,
            "AUTH_UNAUTHENTICATED" to R.string.error_unauthenticated,
            "INTERNAL_ERROR" to R.string.error_internal,
            "SOMETHING_NEW" to R.string.error_generic,
        )
        cases.forEach { (code, message) ->
            val model = viewModel()
            api.onError(400, code)
            model.create("Synthetic hobby")
            assertEquals(code, UiText(message), error(model))
            assertEquals("Synthetic hobby", model.form.value!!.name)
        }
        val model = viewModel()
        api.onIoError()
        model.create("Synthetic hobby")
        assertEquals(UiText(R.string.error_network), error(model))
        assertEquals("Synthetic hobby", model.form.value!!.name)
    }

    @Test
    fun whilePendingASecondSaveSendsNothingAndTheFormIsPending() {
        val gate = CompletableDeferred<Response<ResponseBody>>()
        var calls = 0
        val pending = object : CategoriesApi {
            override suspend fun list() =
                Response.success(CategoriesFixtures.FULL.toResponseBody("application/json".toMediaType()))

            override suspend fun create(body: RequestBody): Response<ResponseBody> {
                calls++
                return gate.await()
            }

            override suspend fun update(id: String, body: RequestBody): Response<ResponseBody> = gate.await()

            override suspend fun delete(id: String): Response<ResponseBody> = gate.await()
        }
        val model = CategoriesViewModel(CategoriesRepositoryImpl(pending))
        model.create("Synthetic hobby")
        assertTrue(model.form.value!!.pending)
        model.save()
        model.closeForm()
        assertEquals(1, calls)
        assertNotNull(model.form.value)
        gate.complete(
            Response.success(
                201,
                custom(
                    "c_64b7f0a1c2d3e4f5a6b7c8e1",
                    "Synthetic hobby",
                ).toResponseBody("application/json".toMediaType()),
            ),
        )
        assertNull(model.form.value)
        assertTrue(model.content().active.any { it.name == "Synthetic hobby" })
    }

    @Test
    fun openingAFormWhileASaveIsPendingIsIgnoredAndTheResultLandsOnTheOriginalForm() {
        val gate = CompletableDeferred<Response<ResponseBody>>()
        val pending = object : CategoriesApi {
            override suspend fun list() =
                Response.success(CategoriesFixtures.FULL.toResponseBody("application/json".toMediaType()))

            override suspend fun create(body: RequestBody): Response<ResponseBody> = gate.await()

            override suspend fun update(id: String, body: RequestBody): Response<ResponseBody> = gate.await()

            override suspend fun delete(id: String): Response<ResponseBody> = gate.await()
        }
        val model = CategoriesViewModel(CategoriesRepositoryImpl(pending))
        model.create("Synthetic hobby")
        val saving = model.form.value
        assertTrue(saving!!.pending)
        model.openEdit(model.content().active.first())
        model.openCreate()
        assertEquals(saving, model.form.value)
        gate.complete(
            Response.error(
                409,
                """{"code":"CATEGORY_NAME_TAKEN","message":"x","details":[]}"""
                    .toResponseBody("application/json".toMediaType()),
            ),
        )
        assertEquals("Synthetic hobby", model.form.value!!.name)
        assertNull(model.form.value!!.editing)
        assertFalse(model.form.value!!.pending)
        assertEquals(UiText(R.string.category_error_name_taken), error(model))
    }

    @Test
    fun cancelClosesTheFormWithoutARequest() {
        val model = viewModel()
        model.openCreate()
        model.setName("Synthetic hobby")
        model.closeForm()
        assertNull(model.form.value)
        assertEquals(1, api.calls)
    }
}
