package com.smartspend.app.imports

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody
import okhttp3.ResponseBody.Companion.toResponseBody
import retrofit2.Response

/** Scripted answers per operation, returned at once so view-model tests need no network. Calls are recorded. */
class FakeImportsApi : ImportsApi {
    private val answers = HashMap<String, ArrayDeque<Response<ResponseBody>>>()
    val calls = mutableListOf<String>()

    fun on(operation: String, code: Int, body: String) {
        val media = "application/json".toMediaType()
        val response = if (code in 200..299) {
            Response.success(code, body.toResponseBody(media))
        } else {
            Response.error(code, body.toResponseBody(media))
        }
        answers.getOrPut(operation) { ArrayDeque() }.addLast(response)
    }

    fun onError(operation: String, code: Int, errorCode: String) =
        on(operation, code, """{"code":"$errorCode","message":"English text","details":[]}""")

    /** The next call of [operation] fails like a lost connection. */
    fun onIoError(operation: String) {
        failures.add(operation)
    }

    private val failures = mutableSetOf<String>()

    private fun next(operation: String): Response<ResponseBody> {
        calls += operation
        if (failures.remove(operation)) throw java.io.IOException("Connection reset")
        return answers.getValue(operation).removeFirst()
    }

    override suspend fun listSources() = next("sources")

    override suspend fun createSource(body: RequestBody) = next("createSource")

    override suspend fun upload(body: MultipartBody) = next("upload")

    override suspend fun listImports(cursor: String?, limit: Int) = next("history:$cursor")

    override suspend fun getImport(id: String) = next("detail")

    override suspend fun cancel(id: String) = next("cancel")

    override suspend fun commit(id: String) = next("commit")
}
