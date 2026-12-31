package com.smartspend.app.transactions

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.dashboard.ScriptedApi
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.withContext
import okhttp3.RequestBody
import okhttp3.ResponseBody
import okio.Buffer
import retrofit2.Response

/** Synthetic contract-shaped transactions (ADR-0003). */
object TransactionsFixtures {
    fun json(
        number: Int,
        description: String = "Synthetic shop $number",
        amountMinor: Long = -number * 100L,
        date: String = "2000-01-05",
        categoryId: String = "groceries",
        needsReview: Boolean = false,
        foreign: Pair<Long, String>? = null,
    ): String {
        val original = foreign?.let { """"originalAmountMinor":${it.first},"originalCurrency":"${it.second}",""" }
            .orEmpty()
        return """{"id":"${id(number)}","transactionDate":"$date","description":"$description",""" +
            """"amountMinor":$amountMinor,"currency":"ILS",$original"categoryId":"$categoryId",""" +
            """"categorySource":"system","needsReview":$needsReview,"sourceId":"${id(1)}","importId":"${id(2)}",""" +
            """"createdAt":"2000-01-01T00:00:00.000Z","updatedAt":"2000-01-01T00:00:00.000Z"}"""
    }

    fun id(number: Int): String = number.toString(16).padStart(24, '0')

    fun page(items: List<String>, nextCursor: String? = null): String =
        """{"items":[${items.joinToString(",")}],"nextCursor":${nextCursor?.let { "\"$it\"" }}}"""

    fun transaction(json: String): Transaction = ApiJson.decodeFromString<Transaction>(json)
}

class FakeTransactionsApi :
    ScriptedApi(),
    TransactionsApi {
    data class Request(val cursor: String?, val limit: Int, val month: String? = null, val categoryId: String? = null)

    class Held(val cancellable: Boolean) {
        private val gate = CompletableDeferred<Unit>()
        var cancelled = false
            private set

        fun release() {
            gate.complete(Unit)
        }

        suspend fun await() {
            if (!cancellable) return withContext(NonCancellable) { gate.await() }
            try {
                gate.await()
            } catch (e: CancellationException) {
                cancelled = true
                throw e
            }
        }
    }

    val requests = mutableListOf<Request>()
    val corrections = mutableListOf<Pair<String, String>>()
    val deletes = mutableListOf<String>()
    private var held: Held? = null

    /**
     * The next call answers only after [Held.release]. When not [cancellable], the answer still arrives after the
     * caller has cancelled, like one that was already on its way.
     */
    fun holdNext(cancellable: Boolean = false): Held = Held(cancellable).also { held = it }

    override suspend fun list(
        cursor: String?,
        limit: Int,
        month: String?,
        categoryId: String?,
    ): Response<ResponseBody> {
        requests += Request(cursor, limit, month, categoryId)
        return answer()
    }

    override suspend fun correct(id: String, body: RequestBody): Response<ResponseBody> {
        corrections += id to Buffer().also { body.writeTo(it) }.readUtf8()
        return answer()
    }

    override suspend fun delete(id: String): Response<ResponseBody> {
        deletes += id
        return answer()
    }

    private suspend fun answer(): Response<ResponseBody> {
        val wait = held.also { held = null }
        val answer = next()
        wait?.await()
        return answer
    }
}
