package com.smartspend.app.categories

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.apiCall
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryList
import com.smartspend.app.api.model.CreateCategoryRequest
import com.smartspend.app.api.model.UpdateCategoryRequest
import javax.inject.Inject
import kotlinx.serialization.encodeToString
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody

interface CategoriesRepository {
    suspend fun list(): ApiResult<List<Category>>

    suspend fun create(request: CreateCategoryRequest): ApiResult<Category>

    suspend fun update(id: String, request: UpdateCategoryRequest): ApiResult<Category>

    suspend fun delete(id: String): ApiResult<Unit>
}

class CategoriesRepositoryImpl @Inject constructor(private val api: CategoriesApi) : CategoriesRepository {
    override suspend fun list(): ApiResult<List<Category>> =
        apiCall({ api.list() }) { ApiJson.decodeFromString<CategoryList>(it).items }

    override suspend fun create(request: CreateCategoryRequest): ApiResult<Category> =
        apiCall({ api.create(request.toBody()) }) { ApiJson.decodeFromString<Category>(it) }

    override suspend fun update(id: String, request: UpdateCategoryRequest): ApiResult<Category> =
        apiCall({ api.update(id, request.toBody()) }) { ApiJson.decodeFromString<Category>(it) }

    override suspend fun delete(id: String): ApiResult<Unit> = apiCall({ api.delete(id) }) {}
}

private inline fun <reified T> T.toBody(): RequestBody =
    ApiJson.encodeToString(this).toRequestBody("application/json; charset=utf-8".toMediaType())
