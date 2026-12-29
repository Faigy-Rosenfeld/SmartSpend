package com.smartspend.app.imports

import com.smartspend.app.network.SlowAnswer
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/**
 * Contract operations listImportSources, createImportSource, uploadImport, listImports, getImport, cancelImport and
 * commitImport. Like AuthApi, the bodies are the generated models encoded and decoded with ApiJson.
 */
interface ImportsApi {
    @GET("api/v1/import-sources")
    suspend fun listSources(): Response<ResponseBody>

    @POST("api/v1/import-sources")
    suspend fun createSource(@Body body: RequestBody): Response<ResponseBody>

    @SlowAnswer
    @POST("api/v1/imports")
    suspend fun upload(@Body body: MultipartBody): Response<ResponseBody>

    @GET("api/v1/imports")
    suspend fun listImports(@Query("cursor") cursor: String?, @Query("limit") limit: Int): Response<ResponseBody>

    @GET("api/v1/imports/{id}")
    suspend fun getImport(@Path("id") id: String): Response<ResponseBody>

    @SlowAnswer
    @DELETE("api/v1/imports/{id}")
    suspend fun cancel(@Path("id") id: String): Response<ResponseBody>

    @SlowAnswer
    @POST("api/v1/imports/{id}/commit")
    suspend fun commit(@Path("id") id: String): Response<ResponseBody>
}
