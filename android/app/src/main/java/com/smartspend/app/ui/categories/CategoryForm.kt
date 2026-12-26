package com.smartspend.app.ui.categories

import com.smartspend.app.R
import com.smartspend.app.api.ApiFailure
import com.smartspend.app.api.model.Category
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.api.model.CategoryType
import com.smartspend.app.api.model.CreateCategoryRequest
import com.smartspend.app.api.model.ErrorCode
import com.smartspend.app.api.model.UpdateCategoryRequest
import com.smartspend.app.ui.auth.UiText
import com.smartspend.app.ui.dashboard.toUiText

const val CATEGORY_NAME_MAX = 40

/** [editing] is the category being edited, or null for a new one (ADR-0010). The name is counted after trimming. */
data class CategoryForm(
    val editing: Category? = null,
    val name: String = editing?.name.orEmpty(),
    val type: CategoryType = editing?.type ?: CategoryType.expense,
    val color: CategoryColor? = editing?.color,
    val error: UiText? = null,
    val pending: Boolean = false,
) {
    val trimmedName: String get() = name.trim()

    val changes: UpdateCategoryRequest
        get() = UpdateCategoryRequest(
            name = trimmedName.takeIf { it != editing?.name },
            type = type.takeIf { it != editing?.type },
            color = color.takeIf { it != editing?.color },
        )

    val hasChanges: Boolean get() = editing == null || changes != UpdateCategoryRequest()

    fun create() = CreateCategoryRequest(name = trimmedName, type = type, color = color)

    fun nameError(): UiText? = when {
        trimmedName.isEmpty() -> UiText(R.string.category_error_name_empty)
        trimmedName.codePointCount(0, trimmedName.length) > CATEGORY_NAME_MAX ->
            UiText(R.string.category_error_name_too_long)
        else -> null
    }
}

fun ApiFailure.toCategoryUiText(): UiText = when ((this as? ApiFailure.Api)?.code) {
    ErrorCode.CATEGORY_NAME_TAKEN -> UiText(R.string.category_error_name_taken)
    ErrorCode.CATEGORY_LIMIT_REACHED -> UiText(R.string.category_error_limit_reached)
    ErrorCode.CATEGORY_IN_USE -> UiText(R.string.category_error_in_use)
    ErrorCode.CATEGORY_READ_ONLY -> UiText(R.string.category_error_read_only)
    ErrorCode.CATEGORY_NOT_FOUND -> UiText(R.string.category_error_not_found)
    else -> toUiText()
}
