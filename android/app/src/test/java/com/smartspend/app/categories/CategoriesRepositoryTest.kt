package com.smartspend.app.categories

import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.ApiResult
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.CategoryType
import com.smartspend.app.api.model.CreateCategoryRequest
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.UpdateCategoryRequest
import com.smartspend.app.auth.AuthInterceptor
import com.smartspend.app.auth.InMemorySessionStore
import com.smartspend.app.auth.SessionManager
import com.smartspend.app.network.ApiClientFactory
import kotlinx.coroutines.test.runTest
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

/** createCategory, updateCategory and deleteCategory against contract-shaped answers (S1-18). */
class CategoriesRepositoryTest {
    private val server = MockWebServer()
    private lateinit var repository: CategoriesRepository

    @Before
    fun setUp() {
        server.start()
        val session = SessionManager(InMemorySessionStore("synthetic-token-1"))
        val client = ApiClientFactory.okHttpClient(listOf(AuthInterceptor(session)))
        val api = ApiClientFactory.retrofit(server.url("/").toString(), client).create(CategoriesApi::class.java)
        repository = CategoriesRepositoryImpl(api)
    }

    @After
    fun tearDown() = server.close()

    private fun enqueue(code: Int, body: String) = server.enqueue(MockResponse.Builder().code(code).body(body).build())

    private fun category(name: String, color: String? = null) =
        """{"id":"${CategoriesFixtures.ACTIVE_ID}","kind":"custom","type":"income","archived":false,"name":"$name"""" +
            (color?.let { ""","color":"$it"""" } ?: "") + "}"

    @Test
    fun createPostsTheNameTypeAndColorAndReadsTheCreatedCategory() = runTest {
        enqueue(201, category("Synthetic hobby", "teal"))
        val result = repository.create(
            CreateCategoryRequest("Synthetic hobby", CategoryType.income, CategoryColor.teal),
        )
        assertEquals("Synthetic hobby", (result as ApiResult.Success).value.name)
        val request = server.takeRequest()
        assertEquals("POST", request.method)
        assertEquals("/api/v1/categories", request.url.encodedPath)
        assertEquals("Bearer synthetic-token-1", request.headers["Authorization"])
        assertEquals("""{"name":"Synthetic hobby","type":"income","color":"teal"}""", request.body!!.utf8())
    }

    @Test
    fun createWithNoColorHasNoColorFieldAtAll() = runTest {
        enqueue(201, category("Synthetic hobby"))
        repository.create(CreateCategoryRequest("Synthetic hobby", CategoryType.expense))
        assertEquals("""{"name":"Synthetic hobby","type":"expense"}""", server.takeRequest().body!!.utf8())
    }

    @Test
    fun updatePatchesTheCategoryIdWithOnlyTheSentFields() = runTest {
        enqueue(200, category("Renamed"))
        val result = repository.update(CategoriesFixtures.ACTIVE_ID, UpdateCategoryRequest(name = "Renamed"))
        assertEquals("Renamed", (result as ApiResult.Success).value.name)
        val request = server.takeRequest()
        assertEquals("PATCH", request.method)
        assertEquals("/api/v1/categories/${CategoriesFixtures.ACTIVE_ID}", request.url.encodedPath)
        assertEquals("""{"name":"Renamed"}""", request.body!!.utf8())
    }

    @Test
    fun deleteSendsTheCategoryIdAndReadsAnEmpty204() = runTest {
        server.enqueue(MockResponse.Builder().code(204).build())
        val result = repository.delete(CategoriesFixtures.ACTIVE_ID)
        assertEquals(ApiResult.Success(Unit), result)
        val request = server.takeRequest()
        assertEquals("DELETE", request.method)
        assertEquals("/api/v1/categories/${CategoriesFixtures.ACTIVE_ID}", request.url.encodedPath)
        assertEquals("Bearer synthetic-token-1", request.headers["Authorization"])
    }

    @Test
    fun aConflictAnswerBecomesTheErrorCode() = runTest {
        enqueue(409, """{"code":"CATEGORY_NAME_TAKEN","message":"English text","details":[]}""")
        val result = repository.update(CategoriesFixtures.ACTIVE_ID, UpdateCategoryRequest(name = "Taken"))
        assertEquals(ApiFailure.Api(ErrorCode.CATEGORY_NAME_TAKEN), (result as ApiResult.Failure).failure)
    }
}
