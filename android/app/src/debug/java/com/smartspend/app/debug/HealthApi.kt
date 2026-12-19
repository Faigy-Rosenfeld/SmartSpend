package com.smartspend.app.debug

import retrofit2.Response
import retrofit2.http.GET

/** Contract operation getHealth. Only the status is used, so there is no hand-written response model (S1-06). */
interface HealthApi {
    @GET("api/v1/health")
    suspend fun getHealth(): Response<Unit>
}
