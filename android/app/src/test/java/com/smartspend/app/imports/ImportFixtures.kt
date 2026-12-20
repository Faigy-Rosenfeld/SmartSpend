package com.smartspend.app.imports

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.ImportDetail
import java.io.File
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/**
 * Builds the server's import response from a synthetic fixture's `*.expected.json` (ADR-0014, ADR-0003), so the
 * counts, date range, rejected rows and sample under test are the ones the server tests prove.
 */
object ImportFixtures {
    const val ID = "0a1b2c3d4e5f60718293a4b5"
    const val SOURCE_ID = "1a1b2c3d4e5f60718293a4b6"
    private val dir = File("../../server/test/fixtures/isracard")

    fun expected(name: String): JsonObject =
        ApiJson.parseToJsonElement(File(dir, "$name.expected.json").readText()).jsonObject

    /** The response body for [name]; [status] `previewed` carries `sample` and `expiresAt` as the contract says. */
    fun responseJson(name: String, status: String = "previewed", imported: Int = 0): JsonObject {
        val expected = expected(name)
        val counts = expected.getValue("counts").jsonObject
        val accepted = expected.getValue("rows").jsonArray.filter {
            it.jsonObject.getValue("outcome").text() ==
                "accepted"
        }
        return buildJsonObject {
            put("id", ID)
            put("sourceId", SOURCE_ID)
            put("status", status)
            put("createdAt", "2000-01-16T10:00:00.000Z")
            put("dateRange", expected.getValue("dateRange"))
            put(
                "counts",
                buildJsonObject {
                    counts.forEach { (key, value) -> put(key, value) }
                    put("imported", imported)
                },
            )
            put("rejectedRows", expected.getValue("rejectedRows"))
            if (status == "previewed") {
                put("expiresAt", "2000-01-17T10:00:00.000Z")
                put("sample", JsonArray(accepted.take(SAMPLE_SIZE).map { sampleRow(it.jsonObject) }))
            }
        }
    }

    fun detail(name: String, status: String = "previewed", imported: Int = 0): ImportDetail =
        ApiJson.decodeFromString(responseJson(name, status, imported).toString())

    private fun sampleRow(row: JsonObject): JsonElement = buildJsonObject {
        listOf("transactionDate", "description", "amountMinor", "currency").forEach { put(it, row.getValue(it)) }
        put("isDuplicate", false)
    }

    private fun JsonElement.text() = if (this is JsonNull) "" else jsonPrimitive.content

    fun count(name: String, key: String): Int =
        expected(name).getValue("counts").jsonObject.getValue(key).jsonPrimitive.int

    private const val SAMPLE_SIZE = 20
}
