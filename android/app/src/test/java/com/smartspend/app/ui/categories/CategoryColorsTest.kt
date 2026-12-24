package com.smartspend.app.ui.categories

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.smartspend.app.api.model.CategoryColor
import com.smartspend.app.categories.CategoriesFixtures
import java.io.File
import kotlin.math.pow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** ADR-0017: ten names, one light and one dark value each, graphic contrast 3:1 on the ADR-0028 surfaces. */
@RunWith(RobolectricTestRunner::class)
class CategoryColorsTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    private val lightSurfaces = listOf(0xFFFFFF, 0xF7F8F7, 0xEEF2EF)
    private val darkSurfaces = listOf(0x13261F, 0x030D0A)

    private fun luminance(rgb: Int): Double {
        val channels = listOf(rgb shr 16 and 0xFF, rgb shr 8 and 0xFF, rgb and 0xFF).map {
            val v = it / 255.0
            if (v <= 0.03928) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
    }

    private fun contrast(a: Int, b: Int): Double {
        val (high, low) = listOf(luminance(a), luminance(b)).sortedDescending()
        return (high + 0.05) / (low + 0.05)
    }

    private fun rgb(res: Int) = context.getColor(res) and 0xFFFFFF

    @Test
    fun everyAdrNameHasADistinctLightAndDarkValue() {
        assertEquals(10, CATEGORY_COLORS.size)
        assertEquals(CategoryColor.entries.toSet(), CATEGORY_COLORS.keys)
        assertEquals(10, CATEGORY_COLORS.values.map { rgb(it.light) }.toSet().size)
        assertEquals(10, CATEGORY_COLORS.values.map { rgb(it.dark) }.toSet().size)
    }

    @Test
    fun everySwatchHasAtLeastThreeToOneAgainstItsSurfaces() {
        CATEGORY_COLORS.forEach { (name, style) ->
            lightSurfaces.forEach { assertTrue("$name light", contrast(rgb(style.light), it) >= 3.0) }
            darkSurfaces.forEach { assertTrue("$name dark", contrast(rgb(style.dark), it) >= 3.0) }
        }
    }

    @Test
    fun aMissingColorIsGrey() {
        assertEquals(CategoryColor.grey.style(), null.style())
    }

    @Test
    fun theSystemTableOfAdr0017UsesOnlyTheTenNames() {
        val names = CategoryColor.entries.map { it.value }.toSet()
        assertTrue(names.containsAll(CategoriesFixtures.SYSTEM_COLORS.values))
    }

    @Test
    fun theCategoryColorValuesLiveOnlyInTheCategoryColorFile() {
        val files = File("src/main/res").walkTopDown()
            .filter { it.extension == "xml" && Regex("<color name=\"category_").containsMatchIn(it.readText()) }
        assertEquals(listOf("category_colors.xml"), files.map { it.name }.toList())
    }

    @Test
    fun noCategoryScreenCodeHardCodesAColor() {
        val hardCoded = File("src/main/java/com/smartspend/app/ui/categories").listFiles().orEmpty()
            .filter { Regex("Color\\(0x|Color\\.(Red|Green|Blue|Gray)").containsMatchIn(it.readText()) }
        assertTrue(hardCoded.map { it.name }.toString(), hardCoded.isEmpty())
    }
}
