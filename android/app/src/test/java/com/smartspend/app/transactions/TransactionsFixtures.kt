package com.smartspend.app.transactions

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.dashboard.ScriptedApi
import okhttp3.ResponseBody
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
    val requests = mutableListOf<Pair<String?, Int>>()

    override suspend fun list(cursor: String?, limit: Int): Response<ResponseBody> {
        requests += cursor to limit
        return next()
    }
}
