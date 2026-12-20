package com.smartspend.app.auth

import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.POST

/**
 * Contract operations register, login and logout. The bodies are the generated models (S1-06) encoded and decoded
 * with ApiJson, so the interface itself has no hand-written DTOs and needs no converter library.
 */
interface AuthApi {
    @POST("api/v1/auth/register")
    suspend fun register(@Body body: RequestBody): Response<ResponseBody>

    @POST("api/v1/auth/login")
    suspend fun login(@Body body: RequestBody): Response<ResponseBody>

    @POST("api/v1/auth/logout")
    suspend fun logout(): Response<ResponseBody>
}
