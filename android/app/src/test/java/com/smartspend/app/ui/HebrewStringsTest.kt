package com.smartspend.app.ui

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.smartspend.app.R
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** ADR-0023 §5: every string is a resource in the default Hebrew file; no English strings, no language switch. */
@RunWith(RobolectricTestRunner::class)
class HebrewStringsTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val hebrew = Regex("[\\u05D0-\\u05EA]")

    @Test
    fun everyAppStringExceptTheBrandNameContainsHebrew() {
        val defined = File("src/main/res/values/strings.xml").readText()
        val withoutHebrew = R.string::class.java.fields
            .filter { it.type == Int::class.javaPrimitiveType && defined.contains("name=\"${it.name}\"") }
            .filter { it.name != "app_name" }
            .filterNot { hebrew.containsMatchIn(context.getString(it.getInt(null))) }
            .map { it.name }
        assertTrue("strings without Hebrew: $withoutHebrew", withoutHebrew.isEmpty())
    }

    @Test
    fun theAppHasNoOtherLanguageFolder() {
        val folders = File("src/main/res").list().orEmpty().filter { it.startsWith("values-") }
        assertEquals(listOf("values-night"), folders)
    }
}
