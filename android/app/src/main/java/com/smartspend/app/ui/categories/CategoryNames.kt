package com.smartspend.app.ui.categories

import com.smartspend.app.R
import com.smartspend.app.api.model.Category

/**
 * Display names for category ids. A custom category shows its own name exactly as typed; a system category (no `name`
 * in the API) is translated by its key (ADR-0019 §3); any other id gets the generic label instead of failing.
 */
class CategoryNames(categories: List<Category>, private val string: (Int) -> String) {
    private val customNames = categories.mapNotNull { category -> category.name?.let { category.id to it } }.toMap()

    fun label(categoryId: String): String =
        customNames[categoryId] ?: string(SYSTEM_NAMES[categoryId] ?: R.string.category_unknown)

    companion object {
        val SYSTEM_NAMES: Map<String, Int> = mapOf(
            "housing_utilities" to R.string.category_housing_utilities,
            "groceries" to R.string.category_groceries,
            "restaurants" to R.string.category_restaurants,
            "shopping" to R.string.category_shopping,
            "transportation" to R.string.category_transportation,
            "health" to R.string.category_health,
            "education" to R.string.category_education,
            "insurance" to R.string.category_insurance,
            "entertainment" to R.string.category_entertainment,
            "travel" to R.string.category_travel,
            "income" to R.string.category_income,
            "transfers" to R.string.category_transfers,
            "fees" to R.string.category_fees,
            "savings" to R.string.category_savings,
            "other" to R.string.category_other,
            "uncategorized" to R.string.category_uncategorized,
        )
    }
}
