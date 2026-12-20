package com.smartspend.app.imports

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.provider.OpenableColumns
import androidx.test.core.app.ApplicationProvider
import java.io.ByteArrayInputStream
import okio.Buffer
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/** Answers only the size of a synthetic picker document and records which columns were asked for. */
class FakePickerProvider : ContentProvider() {
    override fun onCreate() = true

    override fun query(uri: Uri, projection: Array<String>?, s: String?, a: Array<String>?, o: String?): Cursor {
        requested += projection.orEmpty().toList()
        return MatrixCursor(arrayOf(OpenableColumns.SIZE)).apply {
            when (val value = uri.lastPathSegment) {
                "nosize" -> addRow(arrayOf<Any?>(null))
                else -> addRow(arrayOf<Any?>(value!!.toLong()))
            }
        }
    }

    override fun getType(uri: Uri): String? = null

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<String>?) = 0

    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<String>?) = 0

    companion object {
        val requested = mutableListOf<String>()
    }
}

/** AC-02.17, AC-02.20: the picked file is streamed, never copied, and only its size is read (not its name). */
@RunWith(RobolectricTestRunner::class)
class ImportFileTest {
    private val context = ApplicationProvider.getApplicationContext<android.app.Application>()
    private val authority = "synthetic.picker"

    private fun fromUri(path: String, content: ByteArray = ByteArray(0)): ImportFile {
        Robolectric.setupContentProvider(FakePickerProvider::class.java, authority)
        val uri = Uri.parse("content://$authority/$path")
        shadowOf(context.contentResolver).registerInputStream(uri, ByteArrayInputStream(content))
        FakePickerProvider.requested.clear()
        return ImportFile.fromUri(context.contentResolver, uri)
    }

    @Test
    fun theSizeComesFromThePickerAndOnlyTheSizeColumnIsRequested() {
        assertEquals(1234L, fromUri("1234").sizeBytes)
        assertEquals(listOf(OpenableColumns.SIZE), FakePickerProvider.requested)
        assertEquals(5_000_001L, fromUri("5000001").sizeBytes)
    }

    @Test
    fun whenThePickerGivesNoSizeTheSizeIsUnknown() {
        assertNull(fromUri("nosize").sizeBytes)
        assertNull(fromUri("-1").sizeBytes)
    }

    @Test
    fun theContentIsStreamedToTheRequestAndNothingIsCopiedToAppStorage() {
        val bytes = ByteArray(2048) { (it % 200).toByte() }
        val body = fromUri("2048", bytes).toRequestBody()
        assertEquals(2048L, body.contentLength())
        assertEquals("application/octet-stream", body.contentType().toString())
        val sink = Buffer()
        body.writeTo(sink)
        assertArrayEquals(bytes, sink.readByteArray())
        assertTrue(context.filesDir.walkTopDown().none { it.isFile })
        assertTrue(context.cacheDir.walkTopDown().none { it.isFile })
    }

    @Test
    fun anUnknownSizeIsSentWithoutAContentLength() {
        assertEquals(-1L, fromUri("nosize").toRequestBody().contentLength())
    }
}
