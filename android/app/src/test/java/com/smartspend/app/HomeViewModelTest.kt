package com.smartspend.app

import com.smartspend.app.auth.AuthApi
import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.AuthRepository
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.auth.SessionState
import com.smartspend.app.network.ApiClientFactory
import com.smartspend.app.ui.home.HomeUiState
import com.smartspend.app.ui.home.HomeViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import kotlinx.coroutines.withTimeout
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test

/** Plain JVM test: no Android and no Hilt. */
@OptIn(ExperimentalCoroutinesApi::class)
class HomeViewModelTest {
    private val server = MockWebServer()
    private val store = InMemorySessionStore("synthetic-token-1")
    private val session = SessionManager(store)

    @Before
    fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        server.start()
    }

    @After
    fun tearDown() {
        server.close()
        Dispatchers.resetMain()
    }

    private fun viewModel(): HomeViewModel {
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session)))
        val api = ApiClientFactory.retrofit(server.url("/").toString(), client).create(AuthApi::class.java)
        return HomeViewModel(AuthRepository(api, session))
    }

    @Test
    fun initialStateShowsTheAppNameAndNoLogoutInProgress() = runBlocking {
        assertEquals(HomeUiState(titleRes = R.string.app_name), viewModel().uiState.first())
    }

    @Test
    fun logoutShowsLoadingThenSignsOutAndClearsTheToken() {
        server.enqueue(MockResponse.Builder().code(204).build())
        val viewModel = viewModel()
        viewModel.logout()
        assertEquals(true, viewModel.uiState.value.loggingOut)
        runBlocking { withTimeout(TIMEOUT_MS) { session.state.first { it is SessionState.SignedOut } } }
        assertNull(store.token())
        assertEquals("Bearer synthetic-token-1", server.takeRequest().headers["Authorization"])
    }

    private companion object {
        const val TIMEOUT_MS = 5_000L
    }
}
