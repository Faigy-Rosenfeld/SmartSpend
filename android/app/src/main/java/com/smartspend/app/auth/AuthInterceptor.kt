package com.smartspend.app.auth

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.Error
import com.smartspend.app.api.model.ErrorCode
import okhttp3.Interceptor
import okhttp3.Request
import okhttp3.Response

/**
 * Sends the bearer token on every call except register and login, and ends the session when a protected call
 * answers 401 AUTH_UNAUTHENTICATED (idle over 7 days or older than 30 days, ADR-0004, AC-01.12). The token is only
 * put in the request header: it is never logged or copied anywhere else.
 */
class AuthInterceptor(private val session: SessionManager) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val token = if (request.isPublicAuthCall()) null else session.token()
        val signed = token?.let { request.newBuilder().header("Authorization", "Bearer $it").build() } ?: request
        val response = chain.proceed(signed)
        if (token != null && shouldEndSession(request, response, token)) session.expire()
        return response
    }

    /**
     * Logout handles its own 401 (the session is already gone). A 401 for an old token must not undo a newer
     * sign-in, so the token that was sent has to still be the stored one.
     */
    private fun shouldEndSession(request: Request, response: Response, sentToken: String): Boolean =
        response.code == HTTP_UNAUTHORIZED &&
            !request.url.encodedPath.endsWith("/auth/logout") &&
            response.isUnauthenticated() &&
            session.token() == sentToken

    private fun Request.isPublicAuthCall(): Boolean {
        val path = url.encodedPath
        return path.endsWith("/auth/register") || path.endsWith("/auth/login")
    }

    private fun Response.isUnauthenticated(): Boolean = try {
        ApiJson.decodeFromString<Error>(peekBody(MAX_ERROR_BODY_BYTES).string()).code == ErrorCode.AUTH_UNAUTHENTICATED
    } catch (_: Exception) {
        false
    }

    private companion object {
        const val HTTP_UNAUTHORIZED = 401
        const val MAX_ERROR_BODY_BYTES = 64L * 1024
    }
}
