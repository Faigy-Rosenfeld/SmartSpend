package com.smartspend.app.categories

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.apiCall
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryList
import javax.inject.Inject

interface CategoriesRepository {
    suspend fun list(): ApiResult<List<Category>>
}

class CategoriesRepositoryImpl @Inject constructor(private val api: CategoriesApi) : CategoriesRepository {
    override suspend fun list(): ApiResult<List<Category>> =
        apiCall({ api.list() }) { ApiJson.decodeFromString<CategoryList>(it).items }
}
