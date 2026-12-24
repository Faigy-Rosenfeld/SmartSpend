package com.smartspend.app.ui.categories

import androidx.annotation.ColorRes
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.colorResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.ui.imports.described

internal class CategoryColorStyle(@ColorRes val light: Int, @ColorRes val dark: Int, @StringRes val name: Int)

/** The ten ADR-0017 names; the values live in res/values/category_colors.xml and nowhere else. */
internal val CATEGORY_COLORS: Map<CategoryColor, CategoryColorStyle> = mapOf(
    CategoryColor.red to CategoryColorStyle(
        R.color.category_red_light,
        R.color.category_red_dark,
        R.string.category_color_red,
    ),
    CategoryColor.orange to CategoryColorStyle(
        R.color.category_orange_light,
        R.color.category_orange_dark,
        R.string.category_color_orange,
    ),
    CategoryColor.amber to CategoryColorStyle(
        R.color.category_amber_light,
        R.color.category_amber_dark,
        R.string.category_color_amber,
    ),
    CategoryColor.green to CategoryColorStyle(
        R.color.category_green_light,
        R.color.category_green_dark,
        R.string.category_color_green,
    ),
    CategoryColor.teal to CategoryColorStyle(
        R.color.category_teal_light,
        R.color.category_teal_dark,
        R.string.category_color_teal,
    ),
    CategoryColor.blue to CategoryColorStyle(
        R.color.category_blue_light,
        R.color.category_blue_dark,
        R.string.category_color_blue,
    ),
    CategoryColor.indigo to CategoryColorStyle(
        R.color.category_indigo_light,
        R.color.category_indigo_dark,
        R.string.category_color_indigo,
    ),
    CategoryColor.purple to CategoryColorStyle(
        R.color.category_purple_light,
        R.color.category_purple_dark,
        R.string.category_color_purple,
    ),
    CategoryColor.pink to CategoryColorStyle(
        R.color.category_pink_light,
        R.color.category_pink_dark,
        R.string.category_color_pink,
    ),
    CategoryColor.grey to CategoryColorStyle(
        R.color.category_grey_light,
        R.color.category_grey_dark,
        R.string.category_color_grey,
    ),
)

/** A category without a color is drawn grey (ADR-0017). */
internal fun CategoryColor?.style(): CategoryColorStyle = CATEGORY_COLORS.getValue(this ?: CategoryColor.grey)

@Composable
internal fun SwatchFill(color: CategoryColor?, modifier: Modifier = Modifier, size: Dp = SWATCH_SIZE) {
    val style = color.style()
    val fill = colorResource(if (isSystemInDarkTheme()) style.dark else style.light)
    Box(modifier = modifier.size(size).clip(CircleShape).background(fill))
}

@Composable
internal fun CategorySwatch(color: CategoryColor?, modifier: Modifier = Modifier) {
    val description = stringResource(R.string.category_swatch_description, stringResource(color.style().name))
    SwatchFill(color, modifier.described(description))
}

private val SWATCH_SIZE = 20.dp
