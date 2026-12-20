package com.smartspend.app.auth

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.AuthResponse
import com.smartspend.app.api.model.Client
import com.smartspend.app.api.model.Error
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ErrorDetail
import com.smartspend.app.api.model.LoginRequest
import com.smartspend.app.api.model.RegisterRequest
import java.io.IOException
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import retrofit2.Response

/** Why an auth call did not succeed. Nothing here carries the server's message text: the UI picks Hebrew by code. */
sealed interface AuthFailure {
    /** No answer from the server (offline, timeout, DNS). */
    data object Network : AuthFailure

    /** [code] is null when the body is missing, malformed or has a code this app version does not know. */
    data class Api(
        val code: ErrorCode?,
        val details: List<ErrorDetail> = emptyList(),
        val retryAfterSeconds: Int? = null,
    ) : AuthFailure
}

sealed interface AuthResult {
    data object Success : AuthResult

    data class Failure(val failure: AuthFailure) : AuthResult
}

class AuthRepository @Inject constructor(private val api: AuthApi, private val session: SessionManager) {
    /** [displayName] is sent only when it has text after trimming; the language is never sent (ADR-0023 §5). */
    suspend fun register(email: String, password: String, displayName: String?): AuthResult {
        val request = RegisterRequest(
            email = email,
            password = password,
            client = Client.android,
            displayName = displayName?.trim()?.takeIf { it.isNotEmpty() },
        )
        return signIn { api.register(request.toBody()) }
    }

    suspend fun login(email: String, password: String): AuthResult =
        signIn { api.login(LoginRequest(email = email, password = password, client = Client.android).toBody()) }

    /** The local token is deleted whatever the server answers (a 401 means the session is already gone). */
    suspend fun logout() {
        val serverFailed = try {
            val response = api.logout()
            !response.isSuccessful && response.code() != HTTP_UNAUTHORIZED
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            true
        }
        session.signOut(if (serverFailed) SignOutReason.SERVER_LOGOUT_FAILED else SignOutReason.NONE)
    }

    private suspend fun signIn(call: suspend () -> Response<ResponseBody>): AuthResult = try {
        val response = call()
        val text = (if (response.isSuccessful) response.body() else response.errorBody())?.string().orEmpty()
        if (response.isSuccessful) {
            session.signIn(ApiJson.decodeFromString<AuthResponse>(text).token)
            AuthResult.Success
        } else {
            AuthResult.Failure(parseFailure(text, response))
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: IOException) {
        AuthResult.Failure(AuthFailure.Network)
    } catch (_: Exception) {
        AuthResult.Failure(AuthFailure.Api(code = null))
    }

    private fun parseFailure(text: String, response: Response<*>): AuthFailure.Api {
        val retryAfter = response.headers()["Retry-After"]?.trim()?.toIntOrNull()?.takeIf { it > 0 }
        return try {
            val error = ApiJson.decodeFromString<Error>(text)
            AuthFailure.Api(error.code, error.details, retryAfter)
        } catch (_: Exception) {
            AuthFailure.Api(code = null, retryAfterSeconds = retryAfter)
        }
    }

    private inline fun <reified T> T.toBody(): RequestBody =
        ApiJson.encodeToString(this).toRequestBody("application/json; charset=utf-8".toMediaType())

    private companion object {
        const val HTTP_UNAUTHORIZED = 401
    }
}
