package com.smartspend.app.dashboard

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.apiCall
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryList
import com.smartspend.app.api.model.Dashboard
import com.smartspend.app.categories.CategoriesApi
import java.time.YearMonth
import javax.inject.Inject

interface DashboardRepository {
    /** A null [month] leaves the choice to the server (the current month, AC-04.1); the app reads no clock. */
    suspend fun dashboard(month: YearMonth? = null): ApiResult<Dashboard>

    suspend fun categories(): ApiResult<List<Category>>
}

class DashboardRepositoryImpl @Inject constructor(
    private val dashboardApi: DashboardApi,
    private val categoriesApi: CategoriesApi,
) : DashboardRepository {
    override suspend fun dashboard(month: YearMonth?): ApiResult<Dashboard> =
        apiCall({ dashboardApi.get(month?.toString()) }) { ApiJson.decodeFromString<Dashboard>(it) }

    override suspend fun categories(): ApiResult<List<Category>> =
        apiCall({ categoriesApi.list() }) { ApiJson.decodeFromString<CategoryList>(it).items }
}
