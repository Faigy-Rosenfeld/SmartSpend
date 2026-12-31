package com.smartspend.app.transactions

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.apiCall
import com.smartspend.app.api.model.CorrectTransactionRequest
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.api.model.TransactionPage
import com.smartspend.app.api.toJsonBody
import javax.inject.Inject

class TransactionsRepository @Inject constructor(private val api: TransactionsApi) {
    suspend fun page(cursor: String?, filter: TransactionsFilter = TransactionsFilter()): ApiResult<TransactionPage> =
        apiCall({ api.list(cursor, PAGE_SIZE, filter.month?.toString(), filter.categoryId) }) {
            ApiJson.decodeFromString<TransactionPage>(it)
        }

    suspend fun correct(id: String, categoryId: String): ApiResult<Transaction> =
        apiCall({ api.correct(id, CorrectTransactionRequest(categoryId).toJsonBody()) }) {
            ApiJson.decodeFromString<Transaction>(it)
        }

    suspend fun delete(id: String): ApiResult<Unit> = apiCall({ api.delete(id) }) {}

    companion object {
        const val PAGE_SIZE = 50
    }
}
