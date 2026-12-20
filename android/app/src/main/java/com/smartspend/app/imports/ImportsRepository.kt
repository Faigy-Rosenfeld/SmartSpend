package com.smartspend.app.imports

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.CreateImportSourceRequest
import com.smartspend.app.api.model.Error
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ImportDetail
import com.smartspend.app.api.model.ImportPage
import com.smartspend.app.api.model.ImportSource
import com.smartspend.app.api.model.ImportSourceList
import java.io.IOException
import javax.inject.Inject
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.ResponseBody
import retrofit2.Response

/** Why an import call did not succeed. It never carries the server's message text: the UI picks Hebrew by code. */
sealed interface ImportFailure {
    /** No answer from the server (offline, timeout, connection reset with no readable response). */
    data object Network : ImportFailure

    /** [code] is null when the body is missing, malformed or has a code this app version does not know. */
    data class Api(val code: ErrorCode?, val retryAfterSeconds: Int? = null) : ImportFailure
}

sealed interface ImportResult<out T> {
    data class Success<T>(val value: T) : ImportResult<T>

    data class Failure(val failure: ImportFailure) : ImportResult<Nothing>
}

class ImportsRepository @Inject constructor(private val api: ImportsApi) {
    suspend fun sources(): ImportResult<List<ImportSource>> =
        call({ api.listSources() }) { ApiJson.decodeFromString<ImportSourceList>(it).items }

    suspend fun createSource(name: String): ImportResult<ImportSource> = call({
        api.createSource(
            ApiJson.encodeToString(CreateImportSourceRequest(name = name.trim()))
                .toRequestBody("application/json; charset=utf-8".toMediaType()),
        )
    }) { ApiJson.decodeFromString<ImportSource>(it) }

    /** A file over 5,000,000 bytes is not sent (ADR-0026 §8); an unknown size is sent and left to the server's 413. */
    suspend fun upload(file: ImportFile, sourceId: String): ImportResult<ImportDetail> {
        if (file.sizeBytes != null && file.sizeBytes > ImportFile.MAX_BYTES) {
            return ImportResult.Failure(ImportFailure.Api(ErrorCode.IMPORT_FILE_TOO_LARGE))
        }
        // The file name is not the user's: nothing about the picked file's name leaves the device.
        val body = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("sourceId", sourceId)
            .addFormDataPart("file", UPLOAD_PART_FILE_NAME, file.toRequestBody())
            .build()
        return call({ api.upload(body) }, ::decodeDetail)
    }

    suspend fun commit(id: String): ImportResult<ImportDetail> = call({ api.commit(id) }, ::decodeDetail)

    suspend fun cancel(id: String): ImportResult<ImportDetail> = call({ api.cancel(id) }, ::decodeDetail)

    suspend fun detail(id: String): ImportResult<ImportDetail> = call({ api.getImport(id) }, ::decodeDetail)

    suspend fun history(cursor: String?): ImportResult<ImportPage> =
        call({ api.listImports(cursor, PAGE_SIZE) }) { ApiJson.decodeFromString<ImportPage>(it) }

    private fun decodeDetail(text: String): ImportDetail = ApiJson.decodeFromString<ImportDetail>(text)

    private suspend fun <T> call(
        request: suspend () -> Response<ResponseBody>,
        decode: (String) -> T,
    ): ImportResult<T> = try {
        val response = request()
        val text = (if (response.isSuccessful) response.body() else response.errorBody())?.string().orEmpty()
        if (response.isSuccessful) {
            ImportResult.Success(decode(text))
        } else {
            ImportResult.Failure(parseFailure(text, response))
        }
    } catch (e: CancellationException) {
        throw e
    } catch (_: IOException) {
        ImportResult.Failure(ImportFailure.Network)
    } catch (_: Exception) {
        ImportResult.Failure(ImportFailure.Api(code = null))
    }

    private fun parseFailure(text: String, response: Response<*>): ImportFailure.Api {
        val retryAfter = response.headers()["Retry-After"]?.trim()?.toIntOrNull()?.takeIf { it > 0 }
        return try {
            ImportFailure.Api(ApiJson.decodeFromString<Error>(text).code, retryAfter)
        } catch (_: Exception) {
            ImportFailure.Api(code = null, retryAfterSeconds = retryAfter)
        }
    }

    companion object {
        const val PAGE_SIZE = 50
        private const val UPLOAD_PART_FILE_NAME = "upload"
    }
}
