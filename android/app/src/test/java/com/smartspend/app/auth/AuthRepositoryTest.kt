package com.smartspend.app.auth

import com.smartspend.app.BuildConfig
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ErrorDetail
import com.smartspend.app.api.model.ErrorDetailCode
import com.smartspend.app.network.ApiClientFactory
import com.smartspend.app.network.AppVersionInterceptor
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import mockwebserver3.SocketEffect
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class InMemorySessionStore(private var token: String? = null) : SessionStore {
    override fun token() = token

    override fun save(token: String) {
        this.token = token
    }

    override fun clear() {
        token = null
    }
}

/** Register, login and logout against contract-shaped MockWebServer answers (ADR-0011 §Testing). Synthetic data only. */
class AuthRepositoryTest {
    private val server = MockWebServer()
    private val store = InMemorySessionStore()
    private val session = SessionManager(store)
    private lateinit var repository: AuthRepository

    private val authBody = """{"token":"synthetic-token-1","user":{"id":"0a1b2c3d4e5f60718293a4b5",""" +
        """"email":"user@example.com","displayName":null,"language":"en"}}"""

    @Before
    fun setUp() {
        server.start()
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session)))
        val api = ApiClientFactory.retrofit(server.url("/").toString(), client).create(AuthApi::class.java)
        repository = AuthRepository(api, session)
    }

    @After
    fun tearDown() = server.close()

    private fun enqueue(code: Int, body: String = "", vararg headers: Pair<String, String>) {
        val builder = MockResponse.Builder().code(code).body(body)
        headers.forEach { builder.addHeader(it.first, it.second) }
        server.enqueue(builder.build())
    }

    private fun RecordedRequest.json(): JsonObject = Json.parseToJsonElement(body!!.utf8()).jsonObject

    private fun errorBody(code: String, details: String = "") =
        """{"code":"$code","message":"English text for developers","details":[$details]}"""

    @Test
    fun registerSendsAndroidClientAndTheVersionAndSignsIn() = runTest {
        enqueue(201, authBody)
        assertEquals(AuthResult.Success, repository.register("user@example.com", "synthetic-passphrase", "Sample"))
        val request = server.takeRequest()
        assertEquals("/api/v1/auth/register", request.url.encodedPath)
        assertEquals(BuildConfig.VERSION_NAME, request.headers[AppVersionInterceptor.HEADER_NAME])
        assertNull(request.headers["Authorization"])
        val json = request.json()
        assertEquals(setOf("email", "password", "client", "displayName"), json.keys)
        assertEquals("android", json["client"].toString().trim('"'))
        assertEquals("synthetic-token-1", store.token())
        assertEquals(SessionState.SignedIn, session.state.value)
    }

    @Test
    fun registerSendsNoDisplayNameWhenItIsEmptyOrBlankAndNeverALanguage() = runTest {
        repeat(3) { enqueue(201, authBody) }
        repository.register("user@example.com", "synthetic-passphrase", null)
        repository.register("user@example.com", "synthetic-passphrase", "   ")
        repository.register("user@example.com", "synthetic-passphrase", "  Sample  ")
        val sent = List(3) { server.takeRequest().json() }
        assertEquals(setOf("email", "password", "client"), sent[0].keys)
        assertEquals(setOf("email", "password", "client"), sent[1].keys)
        assertEquals("Sample", sent[2]["displayName"].toString().trim('"'))
        assertTrue(sent.none { it.containsKey("language") })
    }

    @Test
    fun loginSendsAndroidClientAndStoresTheToken() = runTest {
        enqueue(200, authBody)
        assertEquals(AuthResult.Success, repository.login("user@example.com", "synthetic-passphrase"))
        val request = server.takeRequest()
        assertEquals("/api/v1/auth/login", request.url.encodedPath)
        assertEquals(setOf("email", "password", "client"), request.json().keys)
        assertEquals("synthetic-token-1", store.token())
        assertNull(request.headers["Authorization"])
    }

    @Test
    fun aFailedLoginStoresNothing() = runTest {
        enqueue(401, errorBody("AUTH_INVALID_CREDENTIALS"))
        val result = repository.login("user@example.com", "wrong-passphrase")
        assertEquals(AuthResult.Failure(AuthFailure.Api(ErrorCode.AUTH_INVALID_CREDENTIALS)), result)
        assertNull(store.token())
        assertEquals(SessionState.SignedOut(), session.state.value)
    }

    @Test
    fun validationFailureCarriesTheDetails() = runTest {
        enqueue(400, errorBody("VALIDATION_FAILED", """{"field":"password","code":"TOO_SHORT"}"""))
        val result = repository.register("user@example.com", "short", null)
        val details = listOf(ErrorDetail("password", ErrorDetailCode.TOO_SHORT))
        assertEquals(AuthResult.Failure(AuthFailure.Api(ErrorCode.VALIDATION_FAILED, details)), result)
    }

    @Test
    fun rateLimitedCarriesRetryAfterSeconds() = runTest {
        enqueue(429, errorBody("RATE_LIMITED"), "Retry-After" to "42")
        enqueue(429, errorBody("RATE_LIMITED"))
        assertEquals(
            AuthResult.Failure(AuthFailure.Api(ErrorCode.RATE_LIMITED, retryAfterSeconds = 42)),
            repository.login("user@example.com", "synthetic-passphrase"),
        )
        assertEquals(
            AuthResult.Failure(AuthFailure.Api(ErrorCode.RATE_LIMITED)),
            repository.login("user@example.com", "synthetic-passphrase"),
        )
    }

    @Test
    fun anUnknownCodeAndABrokenBodyHaveNoCode() = runTest {
        enqueue(418, errorBody("SOMETHING_NEW"))
        enqueue(502, "<html>bad gateway</html>")
        enqueue(200, """{"unexpected":true}""")
        repeat(3) {
            assertEquals(
                AuthResult.Failure(AuthFailure.Api(code = null)),
                repository.login("user@example.com", "synthetic-passphrase"),
            )
        }
        assertNull(store.token())
    }

    @Test
    fun aDroppedConnectionIsANetworkFailure() = runTest {
        server.enqueue(MockResponse.Builder().onRequestStart(SocketEffect.CloseSocket()).build())
        assertEquals(
            AuthResult.Failure(AuthFailure.Network),
            repository.login("user@example.com", "synthetic-passphrase"),
        )
    }

    @Test
    fun logoutSendsTheBearerTokenThenDeletesIt() = runTest {
        session.signIn("synthetic-token-2")
        enqueue(204)
        repository.logout()
        val request = server.takeRequest()
        assertEquals("/api/v1/auth/logout", request.url.encodedPath)
        assertEquals("Bearer synthetic-token-2", request.headers["Authorization"])
        assertNull(store.token())
        assertEquals(SessionState.SignedOut(SignOutReason.NONE), session.state.value)
    }

    @Test
    fun logoutClearsTheTokenEvenWhenTheCallFails() = runTest {
        session.signIn("synthetic-token-2")
        enqueue(500, errorBody("INTERNAL_ERROR"))
        repository.logout()
        assertNull(store.token())
        assertEquals(SessionState.SignedOut(SignOutReason.SERVER_LOGOUT_FAILED), session.state.value)

        session.signIn("synthetic-token-3")
        server.close()
        repository.logout()
        assertNull(store.token())
        assertEquals(SessionState.SignedOut(SignOutReason.SERVER_LOGOUT_FAILED), session.state.value)
    }

    @Test
    fun logoutWith401IsNotAnExpiredSessionAndStillClearsTheToken() = runTest {
        session.signIn("synthetic-token-2")
        enqueue(401, errorBody("AUTH_UNAUTHENTICATED"))
        repository.logout()
        assertNull(store.token())
        assertEquals(SessionState.SignedOut(SignOutReason.NONE), session.state.value)
    }

    @Test
    fun aProtectedCall401EndsTheSessionAsExpired() = runTest {
        session.signIn("synthetic-token-2")
        enqueue(401, errorBody("AUTH_UNAUTHENTICATED"))
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session)))
        val call = okhttp3.Request.Builder().url(server.url("/api/v1/auth/me")).build()
        assertEquals(401, client.newCall(call).execute().use { it.code })
        assertEquals("Bearer synthetic-token-2", server.takeRequest().headers["Authorization"])
        assertNull(store.token())
        assertEquals(SessionState.SignedOut(SignOutReason.SESSION_EXPIRED), session.state.value)
    }

    @Test
    fun a401WithAnotherCodeDoesNotEndTheSession() = runTest {
        session.signIn("synthetic-token-2")
        enqueue(401, errorBody("AUTH_INVALID_CREDENTIALS"))
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session)))
        client.newCall(okhttp3.Request.Builder().url(server.url("/api/v1/auth/me")).build()).execute().close()
        assertEquals("synthetic-token-2", store.token())
        assertFalse(session.state.value is SessionState.SignedOut)
    }

    @Test
    fun aLate401ForAnOldTokenKeepsTheNewerSession() = runTest {
        session.signIn("synthetic-token-2")
        enqueue(401, errorBody("AUTH_UNAUTHENTICATED"))
        val replacer = okhttp3.Interceptor { chain ->
            // The request left with the old token; a new sign-in lands before the old token's 401 comes back.
            val response = chain.proceed(chain.request())
            session.signIn("synthetic-token-3")
            response
        }
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session), replacer))
        client.newCall(okhttp3.Request.Builder().url(server.url("/api/v1/auth/me")).build()).execute().close()
        assertEquals("Bearer synthetic-token-2", server.takeRequest().headers["Authorization"])
        assertEquals("synthetic-token-3", store.token())
        assertEquals("synthetic-token-3", session.token())
        assertEquals(SessionState.SignedIn, session.state.value)
    }

    @Test
    fun theStoredTokenIsSignedInAtStart() {
        assertEquals(SessionState.SignedIn, SessionManager(InMemorySessionStore("synthetic-token-9")).state.value)
        assertEquals(SessionState.SignedOut(), SessionManager(InMemorySessionStore()).state.value)
    }
}
