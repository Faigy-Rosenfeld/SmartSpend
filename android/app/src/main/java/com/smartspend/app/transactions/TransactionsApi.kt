package com.smartspend.app.transactions

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.GET
import retrofit2.http.Query

/** Contract operation listTransactions. */
interface TransactionsApi {
    @GET("api/v1/transactions")
    suspend fun list(
        @Query("cursor") cursor: String?,
        @Query("limit") limit: Int,
        @Query("month") month: String?,
        @Query("categoryId") categoryId: String?,
    ): Response<ResponseBody>
}
