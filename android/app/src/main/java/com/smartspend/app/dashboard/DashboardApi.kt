package com.smartspend.app.dashboard

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.GET
import retrofit2.http.Query

/** Contract operation getDashboard. The body is the generated Dashboard model decoded with ApiJson. */
interface DashboardApi {
    @GET("api/v1/dashboard")
    suspend fun get(@Query("month") month: String?): Response<ResponseBody>
}
