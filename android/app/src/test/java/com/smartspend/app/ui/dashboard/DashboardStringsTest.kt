package com.smartspend.app.ui.dashboard

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.smartspend.app.R
import com.smartspend.app.ui.categories.CategoryNames
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/** The S1-21 string files: a Hebrew name for every system category key the server defines, and Hebrew everywhere. */
@RunWith(RobolectricTestRunner::class)
class DashboardStringsTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val hebrew = Regex("[\\u05D0-\\u05EA]")

    private fun serverKeys(): List<String> =
        Regex("""system\("(\w+)"""").findAll(File("../../server/src/categories/system.ts").readText())
            .map { it.groupValues[1] }.toList()

    @Test
    fun everyServerSystemCategoryKeyHasAHebrewName() {
        val keys = serverKeys()
        assertEquals(16, keys.size)
        keys.forEach { key ->
            val id = context.resources.getIdentifier("category_$key", "string", context.packageName)
            assertTrue("no string category_$key", id != 0)
            assertTrue("category_$key is not Hebrew", hebrew.containsMatchIn(context.getString(id)))
        }
    }

    @Test
    fun theNameMapCoversExactlyTheServerKeys() {
        assertEquals(serverKeys().toSet(), CategoryNames.SYSTEM_NAMES.keys)
    }

    @Test
    fun everyStringInTheNewFilesIsHebrew() {
        val names = listOf("strings_categories.xml", "strings_dashboard.xml").flatMap { file ->
            Regex("""name="(\w+)"""").findAll(File("src/main/res/values/$file").readText()).map { it.groupValues[1] }
        }
        assertTrue(names.size >= 18)
        val notHebrew = names.filterNot { name ->
            val id = R.string::class.java.getField(name).getInt(null)
            hebrew.containsMatchIn(context.getString(id))
        }
        assertTrue("strings without Hebrew: $notHebrew", notHebrew.isEmpty())
    }
}
