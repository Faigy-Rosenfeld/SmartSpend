package com.smartspend.app.ui

import com.smartspend.app.R
import com.smartspend.app.auth.AuthApi
import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.AuthRepository
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.auth.SessionState
import com.smartspend.app.auth.SignOutReason
import com.smartspend.app.network.ApiClientFactory
import com.smartspend.app.ui.auth.AuthFormState
import com.smartspend.app.ui.auth.AuthFormViewModel
import com.smartspend.app.ui.auth.Field
import com.smartspend.app.ui.auth.FormStatus
import com.smartspend.app.ui.auth.LoginViewModel
import com.smartspend.app.ui.auth.RegisterViewModel
import com.smartspend.app.ui.auth.UiText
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

/** AC-01.17: loading, success and error states of register and login, with synthetic data and MockWebServer. */
@OptIn(ExperimentalCoroutinesApi::class)
class AuthViewModelsTest {
    private val server = MockWebServer()
    private val store = InMemorySessionStore()
    private val session = SessionManager(store)
    private val authBody = """{"token":"synthetic-token-1","user":{"id":"0a1b2c3d4e5f60718293a4b5",""" +
        """"email":"user@example.com","displayName":null,"language":"he"}}"""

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

    private fun repository(): AuthRepository {
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session)))
        val api = ApiClientFactory.retrofit(server.url("/").toString(), client).create(AuthApi::class.java)
        return AuthRepository(api, session)
    }

    private fun AuthFormViewModel.awaitDone(): AuthFormState =
        runBlocking { withTimeout(TIMEOUT_MS) { form.first { it.status != FormStatus.LOADING } } }

    private fun enqueue(code: Int, body: String, vararg headers: Pair<String, String>) {
        val builder = MockResponse.Builder().code(code).body(body)
        headers.forEach { builder.addHeader(it.first, it.second) }
        server.enqueue(builder.build())
    }

    @Test
    fun loginShowsLoadingThenSuccessAndSignsIn() {
        enqueue(200, authBody)
        val viewModel = LoginViewModel(repository(), session)
        viewModel.login(" user@example.com ", "synthetic-passphrase")
        assertEquals(FormStatus.SUCCESS, viewModel.awaitDone().status)
        assertEquals(SessionState.SignedIn, session.state.value)
        assertEquals("synthetic-token-1", store.token())
        assertEquals(1, server.requestCount)
    }

    @Test
    fun loginWithEmptyFieldsShowsEarlyHintsAndMakesNoCall() {
        val viewModel = LoginViewModel(repository(), session)
        viewModel.login("", "")
        assertEquals(
            mapOf(
                Field.EMAIL to UiText(R.string.field_email_required),
                Field.PASSWORD to UiText(R.string.field_password_required),
            ),
            viewModel.form.value.fieldErrors,
        )
        assertEquals(0, server.requestCount)
    }

    @Test
    fun loginWithWrongCredentialsShowsTheHebrewMessageNotTheServerText() {
        enqueue(401, """{"code":"AUTH_INVALID_CREDENTIALS","message":"Invalid email or password","details":[]}""")
        val viewModel = LoginViewModel(repository(), session)
        viewModel.login("user@example.com", "wrong-passphrase")
        assertEquals(AuthFormState(formError = UiText(R.string.error_invalid_credentials)), viewModel.awaitDone())
        assertNull(store.token())
    }

    @Test
    fun loginShowsTheExpiredSessionNoticeAfterAnExpiredSession() {
        session.signIn("synthetic-token-0")
        session.expire()
        assertEquals(UiText(R.string.session_expired_message), LoginViewModel(repository(), session).notice)
        session.signOut(SignOutReason.NONE)
        assertNull(LoginViewModel(repository(), session).notice)
    }

    @Test
    fun registerSendsTheDetailsAndSucceeds() {
        enqueue(201, authBody)
        val viewModel = RegisterViewModel(repository())
        viewModel.register("user@example.com", "synthetic-passphrase", "Sample")
        assertEquals(FormStatus.SUCCESS, viewModel.awaitDone().status)
        assertEquals(SessionState.SignedIn, session.state.value)
    }

    @Test
    fun registerWithAShortPasswordShowsTheHintAndMakesNoCall() {
        val viewModel = RegisterViewModel(repository())
        viewModel.register("user@example.com", "short", "")
        assertEquals(UiText(R.string.field_password_too_short), viewModel.form.value.fieldErrors[Field.PASSWORD])
        assertEquals(0, server.requestCount)
    }

    @Test
    fun registerShowsTheServerDetailsNextToTheField() {
        enqueue(
            400,
            """{"code":"VALIDATION_FAILED","message":"x","details":[{"field":"password","code":"PASSWORD_TOO_COMMON"}]}""",
        )
        val viewModel = RegisterViewModel(repository())
        viewModel.register("user@example.com", "common-passphrase", "")
        assertEquals(
            mapOf(Field.PASSWORD to UiText(R.string.field_password_too_common)),
            viewModel.awaitDone().fieldErrors,
        )
    }

    @Test
    fun registerWithATakenEmailAndARateLimitShowHebrewMessages() {
        enqueue(409, """{"code":"EMAIL_ALREADY_REGISTERED","message":"x","details":[]}""")
        enqueue(429, """{"code":"RATE_LIMITED","message":"x","details":[]}""", "Retry-After" to "30")
        val taken = RegisterViewModel(repository())
        taken.register("user@example.com", "synthetic-passphrase", "")
        assertEquals(UiText(R.string.error_email_already_registered), taken.awaitDone().fieldErrors[Field.EMAIL])
        val limited = RegisterViewModel(repository())
        limited.register("user@example.com", "synthetic-passphrase", "")
        assertEquals(UiText(R.string.error_rate_limited_seconds, 30), limited.awaitDone().formError)
    }

    @Test
    fun aNetworkFailureShowsTheNetworkMessage() {
        server.close()
        val viewModel = LoginViewModel(repository(), session)
        viewModel.login("user@example.com", "synthetic-passphrase")
        assertEquals(UiText(R.string.error_network), viewModel.awaitDone().formError)
    }

    private companion object {
        const val TIMEOUT_MS = 5_000L
    }
}
