package com.smartspend.app.api

import com.smartspend.app.api.model.Error
import com.smartspend.app.api.model.ErrorCode
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import retrofit2.Response

/** Why an API call did not succeed. It never carries the server's message text: the UI picks Hebrew by code. */
sealed interface ApiFailure {
    /** No answer from the server (offline, timeout, connection reset with no readable response). */
    data object Network : ApiFailure

    /** [code] is null when the body is missing, malformed or has a code this app version does not know. */
    data class Api(val code: ErrorCode?, val retryAfterSeconds: Int? = null) : ApiFailure
}

sealed interface ApiResult<out T> {
    data class Success<T>(val value: T) : ApiResult<T>

    data class Failure(val failure: ApiFailure) : ApiResult<Nothing>
}

/** Runs [request] and decodes a 2xx body with [decode]; every other outcome becomes an [ApiFailure]. */
suspend fun <T> apiCall(request: suspend () -> Response<ResponseBody>, decode: (String) -> T): ApiResult<T> = try {
    val response = request()
    val text = (if (response.isSuccessful) response.body() else response.errorBody())?.string().orEmpty()
    if (response.isSuccessful) {
        ApiResult.Success(decode(text))
    } else {
        ApiResult.Failure(parseApiFailure(text, response))
    }
} catch (e: CancellationException) {
    throw e
} catch (_: IOException) {
    ApiResult.Failure(ApiFailure.Network)
} catch (_: Exception) {
    ApiResult.Failure(ApiFailure.Api(code = null))
}

inline fun <reified T> T.toJsonBody(): RequestBody =
    ApiJson.encodeToString(this).toRequestBody("application/json; charset=utf-8".toMediaType())

private fun parseApiFailure(text: String, response: Response<*>): ApiFailure.Api {
    val retryAfter = response.headers()["Retry-After"]?.trim()?.toIntOrNull()?.takeIf { it > 0 }
    return try {
        ApiFailure.Api(ApiJson.decodeFromString<Error>(text).code, retryAfter)
    } catch (_: Exception) {
        ApiFailure.Api(code = null, retryAfterSeconds = retryAfter)
    }
}
