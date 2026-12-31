package com.smartspend.app.transactions

import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.Path
import retrofit2.http.Query

/** Contract operations listTransactions, correctTransactionCategory and deleteTransaction. */
interface TransactionsApi {
    @GET("api/v1/transactions")
    suspend fun list(
        @Query("cursor") cursor: String?,
        @Query("limit") limit: Int,
        @Query("month") month: String?,
        @Query("categoryId") categoryId: String?,
    ): Response<ResponseBody>

    @PATCH("api/v1/transactions/{id}")
    suspend fun correct(@Path("id") id: String, @Body body: RequestBody): Response<ResponseBody>

    @DELETE("api/v1/transactions/{id}")
    suspend fun delete(@Path("id") id: String): Response<ResponseBody>
}
