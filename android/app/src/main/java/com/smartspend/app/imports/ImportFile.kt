package com.smartspend.app.imports

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns
import java.io.IOException
import java.io.InputStream
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okio.BufferedSink
import okio.source

/**
 * The file the user picked, streamed from the picker when the upload is written: nothing is copied to app storage and
 * its name is never read (AC-02.17, AC-02.20). [sizeBytes] is null when the picker gives no size.
 */
class ImportFile(val sizeBytes: Long?, private val open: () -> InputStream) {
    fun toRequestBody(): RequestBody = object : RequestBody() {
        override fun contentType() = "application/octet-stream".toMediaType()

        override fun contentLength() = sizeBytes ?: -1L

        override fun writeTo(sink: BufferedSink) {
            open().source().use { sink.writeAll(it) }
        }
    }

    companion object {
        /** ADR-0026 §1: decimal megabytes; exactly 5,000,000 bytes is allowed. */
        const val MAX_BYTES = 5_000_000L

        /** Reads only the size column (no file name, no content); a missing or negative size means unknown. */
        fun fromUri(resolver: ContentResolver, uri: Uri): ImportFile {
            val size = try {
                resolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst() && !cursor.isNull(0)) cursor.getLong(0).takeIf { it >= 0 } else null
                }
            } catch (_: RuntimeException) {
                null
            }
            return ImportFile(size) { resolver.openInputStream(uri) ?: throw IOException("The picker gave no stream") }
        }
    }
}
