package com.smartspend.app.api

import com.smartspend.app.api.model.AuthResponse
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.CategoryKind
import com.smartspend.app.api.model.CategoryList
import com.smartspend.app.api.model.CategorySource
import com.smartspend.app.api.model.CategoryType
import com.smartspend.app.api.model.Client
import com.smartspend.app.api.model.Currency
import com.smartspend.app.api.model.Dashboard
import com.smartspend.app.api.model.Error
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.ErrorDetailCode
import com.smartspend.app.api.model.Health
import com.smartspend.app.api.model.ImportDetail
import com.smartspend.app.api.model.ImportPage
import com.smartspend.app.api.model.ImportSourceList
import com.smartspend.app.api.model.ImportStatus
import com.smartspend.app.api.model.ImportSummary
import com.smartspend.app.api.model.Language
import com.smartspend.app.api.model.RowReason
import com.smartspend.app.api.model.Transaction
import com.smartspend.app.api.model.TransactionPage
import com.smartspend.app.api.model.UpdateMeRequest
import kotlinx.serialization.SerializationException
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/**
 * AC-3 and AC-9 of S1-06: synthetic contract-shaped JSON (ADR-0003, no real data) is decoded with the app's own
 * [ApiJson] (the generated models carry `@Contextual` on enum properties), re-encoded, and compared as JSON trees.
 */
class ApiModelDecodeTest {
    private inline fun <reified T> roundTrip(sample: String): T {
        val model = ApiJson.decodeFromString<T>(sample)
        assertEquals(Json.parseToJsonElement(sample), Json.parseToJsonElement(ApiJson.encodeToString(model)))
        return model
    }

    @Test
    fun health() {
        assertEquals(Health.Status.ok, roundTrip<Health>("""{"status":"ok"}""").status)
    }

    @Test
    fun authResponseWithNullDisplayName() {
        val r =
            roundTrip<AuthResponse>(
                """{"token":"t0k3n","user":{"id":"665f1c2a9b1e8a0012345678","email":"dana@example.com",""" +
                    """"displayName":null,"language":"he"}}""",
            )
        assertNull(r.user.displayName)
        assertEquals(Language.he, r.user.language)
    }

    @Test
    fun userWithDisplayNameAndEnglish() {
        val r =
            roundTrip<AuthResponse>(
                """{"token":"x","user":{"id":"665f1c2a9b1e8a0012345678","email":"a@example.com",""" +
                    """"displayName":"Dana","language":"en"}}""",
            )
        assertEquals("Dana", r.user.displayName)
        assertEquals(Language.en, r.user.language)
    }

    @Test
    fun categoryListWithSystemAndCustomCategories() {
        val r =
            roundTrip<CategoryList>(
                """{"items":[
                {"id":"groceries","kind":"system","type":"expense","archived":false},
                {"id":"665f1c2a9b1e8a0012345601","kind":"custom","type":"income","archived":true,
                 "name":"Side job","color":"teal"}]}""",
            )
        assertEquals(CategoryKind.system, r.items[0].kind)
        assertNull(r.items[0].name)
        assertNull(r.items[0].color)
        assertEquals(CategoryType.income, r.items[1].type)
        assertEquals(CategoryColor.teal, r.items[1].color)
    }

    @Test
    fun importSourceList() {
        val r =
            roundTrip<ImportSourceList>(
                """{"items":[{"id":"665f1c2a9b1e8a0012345602","name":"My card","provider":"isracard",""" +
                    """"createdAt":"2026-03-05T08:30:00.000Z"}]}""",
            )
        assertEquals("2026-03-05T08:30:00.000Z", r.items[0].createdAt)
    }

    @Test
    fun importSummaryPreviewedAndEmptyDateRange() {
        val counts = """"counts":{"totalRows":10,"accepted":8,"rejected":1,"duplicates":1,"imported":0}"""
        val r =
            roundTrip<ImportSummary>(
                """{"id":"665f1c2a9b1e8a0012345603","sourceId":"665f1c2a9b1e8a0012345602","status":"previewed",""" +
                    """"createdAt":"2026-03-05T09:00:00.000Z","dateRange":{"from":"2026-02-01","to":"2026-02-28"},""" +
                    """$counts,"expiresAt":"2026-03-06T09:00:00.000Z"}""",
            )
        assertEquals(ImportStatus.previewed, r.status)
        assertEquals("2026-02-01", r.dateRange?.from)
        val none =
            roundTrip<ImportSummary>(
                """{"id":"665f1c2a9b1e8a0012345604","sourceId":"665f1c2a9b1e8a0012345602","status":"cancelled",""" +
                    """"createdAt":"2026-03-05T09:00:00.000Z","dateRange":null,$counts}""",
            )
        assertNull(none.dateRange)
    }

    @Test
    fun importDetailWithRejectedRowsAndSample() {
        val r =
            roundTrip<ImportDetail>(
                """{"id":"665f1c2a9b1e8a0012345603","sourceId":"665f1c2a9b1e8a0012345602","status":"completed",""" +
                    """"createdAt":"2026-03-05T09:00:00.000Z","dateRange":{"from":"2026-02-01","to":"2026-02-28"},""" +
                    """"counts":{"totalRows":3,"accepted":2,"rejected":1,"duplicates":0,"imported":2},""" +
                    """"committedAt":"2026-03-05T09:05:00.000Z",""" +
                    """"rejectedRows":[{"rowNumber":4,"reason":"ROW_INVALID_DATE"}],""" +
                    """"sample":[{"transactionDate":"2026-02-03","description":"Test shop","amountMinor":-1250,""" +
                    """"currency":"ILS","isDuplicate":false,"originalAmountMinor":-350,"originalCurrency":"USD"}]}""",
            )
        assertEquals(RowReason.ROW_INVALID_DATE, r.rejectedRows[0].reason)
        assertEquals(-1250L, r.sample?.get(0)?.amountMinor)
        assertEquals(Currency.ILS, r.sample?.get(0)?.currency)
    }

    @Test
    fun importPageWithNullAndNonNullCursor() {
        val summary =
            """{"id":"665f1c2a9b1e8a0012345603","sourceId":"665f1c2a9b1e8a0012345602","status":"expired",""" +
                """"createdAt":"2026-03-05T09:00:00.000Z","dateRange":null,""" +
                """"counts":{"totalRows":0,"accepted":0,"rejected":0,"duplicates":0,"imported":0}}"""
        assertNull(roundTrip<ImportPage>("""{"items":[$summary],"nextCursor":null}""").nextCursor)
        assertEquals("abc", roundTrip<ImportPage>("""{"items":[$summary],"nextCursor":"abc"}""").nextCursor)
    }

    @Test
    fun transactionPageWithEveryCategorySource() {
        val sources = listOf("user", "rule", "system", "ai", "none")
        val items =
            sources.joinToString(",") {
                """{"id":"665f1c2a9b1e8a00123457$it","transactionDate":"2026-02-03","description":"Test shop",""" +
                    """"amountMinor":-1250,"currency":"ILS","categoryId":"groceries","categorySource":"$it",""" +
                    """"needsReview":false,"sourceId":"665f1c2a9b1e8a0012345602",""" +
                    """"importId":"665f1c2a9b1e8a0012345603",""" +
                    """"createdAt":"2026-03-05T09:05:00.000Z","updatedAt":"2026-03-05T09:05:00.000Z"}"""
            }
        val page = roundTrip<TransactionPage>("""{"items":[$items],"nextCursor":null}""")
        assertEquals(CategorySource.entries, page.items.map { it.categorySource })
        assertNull(page.nextCursor)
    }

    @Test
    fun transactionWithOriginalAmount() {
        val t =
            roundTrip<Transaction>(
                """{"id":"665f1c2a9b1e8a0012345610","transactionDate":"2026-02-03","description":"Test shop",""" +
                    """"amountMinor":-1250,"currency":"ILS","categoryId":"groceries","categorySource":"user",""" +
                    """"needsReview":true,"sourceId":"665f1c2a9b1e8a0012345602",""" +
                    """"importId":"665f1c2a9b1e8a0012345603",""" +
                    """"createdAt":"2026-03-05T09:05:00.000Z","updatedAt":"2026-03-06T10:00:00.000Z",""" +
                    """"originalAmountMinor":-350,"originalCurrency":"USD"}""",
            )
        assertEquals(-350L, t.originalAmountMinor)
        assertEquals("2026-03-05T09:05:00.000Z", t.createdAt)
    }

    private fun dashboardJson(change: String, firstMonth: String): String {
        val month =
            """{"month":"2026-02","currency":"ILS","totalIncomeMinor":500000,"totalExpensesMinor":-320000,""" +
                """"netCashFlowMinor":180000,"transfersTotalMinor":0,""" +
                """"spendingByCategory":[{"categoryId":"groceries","amountMinor":-120000}],""" +
                """"incomeByCategory":[{"categoryId":"salary","amountMinor":500000}]}"""
        return """{"current":$month,"previous":$month,"change":$change,"firstMonth":$firstMonth}"""
    }

    @Test
    fun dashboardWithNullChangesAndNullFirstMonth() {
        val d =
            roundTrip<Dashboard>(
                dashboardJson("""{"totalIncome":null,"totalExpenses":null,"netCashFlow":null}""", "null"),
            )
        assertNull(d.firstMonth)
        assertNull(d.change.totalIncome)
        assertNull(d.change.netCashFlow)
    }

    @Test
    fun dashboardWithRatios() {
        val d =
            roundTrip<Dashboard>(
                dashboardJson("""{"totalIncome":0.25,"totalExpenses":-0.1,"netCashFlow":1.5}""", "\"2025-11\""),
            )
        assertEquals("2025-11", d.firstMonth)
        assertEquals(0.25, d.change.totalIncome!!, 0.0)
        assertEquals(-0.1, d.change.totalExpenses!!, 0.0)
    }

    @Test
    fun errorWithDetails() {
        val e =
            roundTrip<Error>(
                """{"code":"VALIDATION_FAILED","message":"Invalid body","details":[""" +
                    """{"field":"email","code":"INVALID_FORMAT","message":"bad"},{"field":"password","code":"TOO_SHORT"}]}""",
            )
        assertEquals(ErrorCode.VALIDATION_FAILED, e.code)
        assertEquals(ErrorDetailCode.TOO_SHORT, e.details[1].code)
        assertNull(e.details[1].message)
    }

    @Test
    fun errorWithEmptyDetails() {
        val e = roundTrip<Error>("""{"code":"INTERNAL_ERROR","message":"Oops","details":[]}""")
        assertTrue(e.details.isEmpty())
    }

    @Test
    fun everyEnumValueDecodes() {
        ErrorCode.entries.forEach {
            val e = ApiJson.decodeFromString<Error>("""{"code":"${it.value}","message":"m","details":[]}""")
            assertEquals(it, e.code)
        }
        ErrorDetailCode.entries.forEach {
            val d = ApiJson.decodeFromString<Error>(
                """{"code":"VALIDATION_FAILED","message":"m","details":[{"field":"f","code":"${it.value}"}]}""",
            )
            assertEquals(it, d.details[0].code)
        }
        Language.entries.forEach {
            val u = ApiJson.decodeFromString<AuthResponse>(
                """{"token":"t","user":{"id":"i","email":"e@example.com","displayName":null,"language":"${it.value}"}}""",
            )
            assertEquals(it, u.user.language)
        }
        CategoryColor.entries.forEach {
            val c = ApiJson.decodeFromString<CategoryList>(
                """{"items":[{"id":"i","kind":"custom","type":"expense","archived":false,"name":"n","color":"${it.value}"}]}""",
            )
            assertEquals(it, c.items[0].color)
        }
        CategoryKind.entries.forEach {
            val c = ApiJson.decodeFromString<CategoryList>(
                """{"items":[{"id":"i","kind":"${it.value}","type":"expense","archived":false}]}""",
            )
            assertEquals(it, c.items[0].kind)
        }
        ImportStatus.entries.forEach {
            val s = ApiJson.decodeFromString<ImportSummary>(
                """{"id":"i","sourceId":"s","status":"${it.value}","createdAt":"c","dateRange":null,""" +
                    """"counts":{"totalRows":0,"accepted":0,"rejected":0,"duplicates":0,"imported":0}}""",
            )
            assertEquals(it, s.status)
        }
        RowReason.entries.forEach {
            val d = ApiJson.decodeFromString<ImportDetail>(
                """{"id":"i","sourceId":"s","status":"previewed","createdAt":"c","dateRange":null,""" +
                    """"counts":{"totalRows":0,"accepted":0,"rejected":0,"duplicates":0,"imported":0},""" +
                    """"rejectedRows":[{"rowNumber":1,"reason":"${it.value}"}]}""",
            )
            assertEquals(it, d.rejectedRows[0].reason)
        }
        // CategoryType, CategorySource, Currency and Client are covered by the samples above and below.
        assertEquals(Client.entries.map { it.value }.toSet(), setOf("android", "web"))
    }

    @Test
    fun unknownKeysAreIgnored() {
        val h = ApiJson.decodeFromString<Health>("""{"status":"ok","addedLater":{"a":1}}""")
        assertEquals(Health.Status.ok, h.status)
    }

    @Test
    fun unknownErrorCodeIsNotTolerated() {
        // Known limit, not a wish: the Kotlin generator has no unknown-default enum option, so an error code added
        // by a newer server fails to decode. The error-handling card must parse the body defensively (ADR-0012).
        try {
            ApiJson.decodeFromString<Error>("""{"code":"BRAND_NEW_CODE","message":"m","details":[]}""")
            fail("expected SerializationException")
        } catch (_: SerializationException) {
            // expected
        }
    }

    @Test
    fun updateMeRequestEncodesLanguage() {
        val body: JsonObject = buildJsonObject { put("language", "en") }
        assertEquals(body, Json.parseToJsonElement(ApiJson.encodeToString(UpdateMeRequest(language = Language.en))))
    }
}
