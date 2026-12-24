package com.smartspend.app.categories

import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path

/** Contract operations listCategories, createCategory and updateCategory; deleteCategory comes with its own card. */
interface CategoriesApi {
    @GET("api/v1/categories")
    suspend fun list(): Response<ResponseBody>

    @POST("api/v1/categories")
    suspend fun create(@Body body: RequestBody): Response<ResponseBody>

    @PATCH("api/v1/categories/{id}")
    suspend fun update(@Path("id") id: String, @Body body: RequestBody): Response<ResponseBody>
}
