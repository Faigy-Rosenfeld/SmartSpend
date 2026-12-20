package com.smartspend.app.dashboard

import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.ErrorCode
import java.time.YearMonth
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The real repository against scripted Retrofit answers decoded with the generated models. Synthetic data only. */
class DashboardRepositoryTest {
    private val dashboardApi = FakeDashboardApi()
    private val categoriesApi = FakeCategoriesApi()
    private val repository = DashboardRepositoryImpl(dashboardApi, categoriesApi)

    private fun <T> value(result: ApiResult<T>) = (result as ApiResult.Success).value

    private fun failure(result: ApiResult<*>) = (result as ApiResult.Failure).failure

    @Test
    fun theDefaultMonthSendsNoMonthParameter() = runTest {
        dashboardApi.on(200, DashboardFixtures.DASHBOARD)

        val dashboard = value(repository.dashboard())

        assertEquals(listOf<String?>(null), dashboardApi.months)
        assertEquals("2026-11", dashboard.current.month)
        assertEquals(25050L, dashboard.current.totalExpensesMinor)
        assertEquals(3, dashboard.current.spendingByCategory.size)
        assertEquals("2026-09", dashboard.firstMonth)
    }

    @Test
    fun aChosenMonthIsSentAsYearDashMonth() = runTest {
        dashboardApi.on(200, DashboardFixtures.EMPTY_DASHBOARD)

        repository.dashboard(YearMonth.of(2026, 3))

        assertEquals(listOf<String?>("2026-03"), dashboardApi.months)
    }

    @Test
    fun anEmptyMonthDecodesWithEmptyListsAndNoFirstMonth() = runTest {
        dashboardApi.on(200, DashboardFixtures.EMPTY_DASHBOARD)

        val dashboard = value(repository.dashboard())

        assertTrue(dashboard.current.spendingByCategory.isEmpty())
        assertTrue(dashboard.current.incomeByCategory.isEmpty())
        assertNull(dashboard.firstMonth)
    }

    @Test
    fun theCategoriesAreTheItemsOfTheList() = runTest {
        categoriesApi.on(200, DashboardFixtures.CATEGORIES)

        val categories = value(repository.categories())

        assertEquals(listOf("groceries", "income", DashboardFixtures.CUSTOM_ID), categories.map { it.id })
        assertEquals("Synthetic pets", categories.last().name)
        assertNull(categories.first().name)
    }

    @Test
    fun anApiErrorKeepsOnlyItsCode() = runTest {
        dashboardApi.onError(500, "INTERNAL_ERROR")
        categoriesApi.onError(503, "SERVICE_UNAVAILABLE")

        assertEquals(ApiFailure.Api(ErrorCode.INTERNAL_ERROR), failure(repository.dashboard()))
        assertEquals(ApiFailure.Api(ErrorCode.SERVICE_UNAVAILABLE), failure(repository.categories()))
    }

    @Test
    fun anExpiredSessionIsAnUnauthenticatedFailure() = runTest {
        dashboardApi.onError(401, "AUTH_UNAUTHENTICATED")
        categoriesApi.onError(401, "AUTH_UNAUTHENTICATED")

        assertEquals(ApiFailure.Api(ErrorCode.AUTH_UNAUTHENTICATED), failure(repository.dashboard()))
        assertEquals(ApiFailure.Api(ErrorCode.AUTH_UNAUTHENTICATED), failure(repository.categories()))
    }

    @Test
    fun aLostConnectionIsANetworkFailure() = runTest {
        dashboardApi.onIoError()
        categoriesApi.onIoError()

        assertEquals(ApiFailure.Network, failure(repository.dashboard()))
        assertEquals(ApiFailure.Network, failure(repository.categories()))
    }

    @Test
    fun anUnknownErrorCodeOrMalformedBodyHasNoCode() = runTest {
        dashboardApi.onError(418, "SOMETHING_NEW")
        dashboardApi.on(200, "not json")
        categoriesApi.on(502, "<html>")

        assertEquals(ApiFailure.Api(null), failure(repository.dashboard()))
        assertEquals(ApiFailure.Api(null), failure(repository.dashboard()))
        assertEquals(ApiFailure.Api(null), failure(repository.categories()))
    }

    @Test
    fun everyOpenCallsTheApiAgain() = runTest {
        dashboardApi.on(200, DashboardFixtures.DASHBOARD)
        dashboardApi.on(200, DashboardFixtures.EMPTY_DASHBOARD)

        repository.dashboard()
        repository.dashboard()

        assertEquals(2, dashboardApi.calls)
    }
}
