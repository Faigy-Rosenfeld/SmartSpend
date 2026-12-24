package com.smartspend.app.categories

import com.smartspend.app.api.ApiJson
import com.smartspend.app.api.model.CategoryList

/** Synthetic contract-shaped answer (ADR-0003): the 16 system categories of ADR-0008 and 3 custom ones, one archived. */
object CategoriesFixtures {
    const val ACTIVE_ID = "c_64b7f0a1c2d3e4f5a6b7c8d1"
    const val ARCHIVED_ID = "c_64b7f0a1c2d3e4f5a6b7c8d2"
    const val NO_COLOR_ID = "c_64b7f0a1c2d3e4f5a6b7c8d3"

    val SYSTEM_COLORS = linkedMapOf(
        "housing_utilities" to "indigo",
        "groceries" to "green",
        "restaurants" to "orange",
        "shopping" to "pink",
        "transportation" to "blue",
        "health" to "red",
        "education" to "purple",
        "insurance" to "indigo",
        "entertainment" to "amber",
        "travel" to "teal",
        "income" to "green",
        "transfers" to "grey",
        "fees" to "red",
        "savings" to "purple",
        "other" to "grey",
        "uncategorized" to "grey",
    )

    private val system = SYSTEM_COLORS.entries.joinToString(",") { (id, color) ->
        val type = if (id == "income") "income" else "expense"
        """{"id": "$id", "kind": "system", "type": "$type", "archived": false, "color": "$color"}"""
    }

    private val custom = """
        {"id": "$ACTIVE_ID", "kind": "custom", "type": "expense", "archived": false, "name": "Synthetic pets", "color": "teal"},
        {"id": "$ARCHIVED_ID", "kind": "custom", "type": "income", "archived": true, "name": "Synthetic old gigs", "color": "blue"},
        {"id": "$NO_COLOR_ID", "kind": "custom", "type": "expense", "archived": false, "name": "חיות מחמד סינתטי"}
    """.trimIndent()

    val FULL = """{"items": [$system,$custom]}"""
    val SYSTEM_ONLY = """{"items": [$system]}"""

    val FULL_LIST = ApiJson.decodeFromString<CategoryList>(FULL).items
    val SYSTEM_ONLY_LIST = ApiJson.decodeFromString<CategoryList>(SYSTEM_ONLY).items
}
