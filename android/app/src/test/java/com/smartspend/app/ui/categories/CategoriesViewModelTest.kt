package com.smartspend.app.ui.categories

import com.smartspend.app.R
import com.smartspend.app.categories.CategoriesApi
import com.smartspend.app.categories.CategoriesFixtures
import com.smartspend.app.categories.CategoriesRepositoryImpl
import com.smartspend.app.dashboard.FakeCategoriesApi
import com.smartspend.app.ui.auth.UiText
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import okhttp3.RequestBody
import okhttp3.ResponseBody
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import retrofit2.Response

/** The list states of S1-18 PR A (AC items 3, 6, 7): sections by kind and archive, errors by code, retry. */
@OptIn(ExperimentalCoroutinesApi::class)
class CategoriesViewModelTest {
    private val api = FakeCategoriesApi()

    @Before
    fun setUp() = Dispatchers.setMain(UnconfinedTestDispatcher())

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun viewModel() = CategoriesViewModel(CategoriesRepositoryImpl(api))

    @Test
    fun theListIsSplitIntoActiveArchivedAndSystemSections() {
        api.on(200, CategoriesFixtures.FULL)
        val state = viewModel().state.value as CategoriesState.Content
        assertEquals(listOf(CategoriesFixtures.ACTIVE_ID, CategoriesFixtures.NO_COLOR_ID), state.active.map { it.id })
        assertEquals(listOf(CategoriesFixtures.ARCHIVED_ID), state.archived.map { it.id })
        assertEquals(CategoriesFixtures.SYSTEM_COLORS.keys.toList(), state.system.map { it.id })
        assertFalse(state.noCustom)
    }

    @Test
    fun aListWithNoCustomCategoryIsFlaggedAndKeepsTheSystemList() {
        api.on(200, CategoriesFixtures.SYSTEM_ONLY)
        val state = viewModel().state.value as CategoriesState.Content
        assertTrue(state.noCustom)
        assertEquals(16, state.system.size)
    }

    @Test
    fun theStateIsLoadingWhileTheCallIsPending() {
        val pending = object : CategoriesApi {
            override suspend fun list(): Response<ResponseBody> = awaitCancellation()

            override suspend fun create(body: RequestBody): Response<ResponseBody> = awaitCancellation()

            override suspend fun update(id: String, body: RequestBody): Response<ResponseBody> = awaitCancellation()

            override suspend fun delete(id: String): Response<ResponseBody> = awaitCancellation()
        }
        assertEquals(CategoriesState.Loading, CategoriesViewModel(CategoriesRepositoryImpl(pending)).state.value)
    }

    @Test
    fun aNetworkFailureShowsTheNetworkMessageAndRetryLoadsAgain() {
        api.onIoError()
        api.on(200, CategoriesFixtures.FULL)
        val model = viewModel()
        assertEquals(CategoriesState.Error(UiText(R.string.error_network)), model.state.value)
        model.retry()
        assertTrue(model.state.value is CategoriesState.Content)
        assertEquals(2, api.calls)
    }

    @Test
    fun aKnownCodeAndAnUnknownCodeGetTheirOwnHebrewMessage() {
        api.onError(500, "INTERNAL_ERROR")
        assertEquals(CategoriesState.Error(UiText(R.string.error_internal)), viewModel().state.value)
        api.onError(418, "SOMETHING_NEW")
        assertEquals(CategoriesState.Error(UiText(R.string.error_generic)), viewModel().state.value)
    }

    @Test
    fun aUnauthenticatedAnswerShowsTheSessionMessageWhileTheInterceptorEndsTheSession() {
        api.onError(401, "AUTH_UNAUTHENTICATED")
        assertEquals(CategoriesState.Error(UiText(R.string.error_unauthenticated)), viewModel().state.value)
    }
}
