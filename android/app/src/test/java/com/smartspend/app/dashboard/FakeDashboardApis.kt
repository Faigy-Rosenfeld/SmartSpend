package com.smartspend.app.dashboard

import com.smartspend.app.categories.CategoriesApi
import kotlinx.coroutines.CompletableDeferred
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.ResponseBody
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import retrofit2.Response

/** Scripted answers, one per call and returned at once, like FakeImportsApi. Shared by the two fakes below. */
open class ScriptedApi {
    private val answers = ArrayDeque<Response<ResponseBody>>()
    private var ioFailures = 0
    var calls = 0
        private set

    fun on(code: Int, body: String) {
        val text = body.toResponseBody("application/json".toMediaType())
        answers.addLast(if (code in 200..299) Response.success(code, text) else Response.error(code, text))
    }

    fun onError(code: Int, errorCode: String) =
        on(code, """{"code":"$errorCode","message":"English text","details":[]}""")

    /** The next call fails like a lost connection. */
    fun onIoError() {
        ioFailures++
    }

    protected fun next(): Response<ResponseBody> {
        calls++
        if (ioFailures > 0) {
            ioFailures--
            throw java.io.IOException("Connection reset")
        }
        return answers.removeFirst()
    }
}

class FakeDashboardApi :
    ScriptedApi(),
    DashboardApi {
    val months = mutableListOf<String?>()

    /** While set, a call answers only after it is completed. */
    var gate: CompletableDeferred<Unit>? = null

    override suspend fun get(month: String?): Response<ResponseBody> {
        months += month
        val answer = next()
        gate?.await()
        return answer
    }
}

class FakeCategoriesApi :
    ScriptedApi(),
    CategoriesApi {
    val sent = mutableListOf<Pair<String?, String>>()
    val deleted = mutableListOf<String>()

    override suspend fun list(): Response<ResponseBody> = next()

    override suspend fun create(body: RequestBody): Response<ResponseBody> = record(null, body)

    override suspend fun update(id: String, body: RequestBody): Response<ResponseBody> = record(id, body)

    override suspend fun delete(id: String): Response<ResponseBody> {
        deleted += id
        return next()
    }

    private fun record(id: String?, body: RequestBody): Response<ResponseBody> {
        sent += id to Buffer().also { body.writeTo(it) }.readUtf8()
        return next()
    }
}
