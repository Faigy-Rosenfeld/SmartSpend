package com.smartspend.app.categories

import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.GET

/** Contract operation listCategories only; later cards add the other category operations here. */
interface CategoriesApi {
    @GET("api/v1/categories")
    suspend fun list(): Response<ResponseBody>
}
