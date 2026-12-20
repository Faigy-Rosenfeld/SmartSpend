package com.smartspend.app.auth

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import java.io.File
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * AC-01.16: the token is encrypted before it is written, and nowhere in plain text. The JVM has no AndroidKeyStore
 * provider (Robolectric does not fake it), so these tests use an in-memory AES key behind the same [TokenCipher]
 * interface; [KeystoreTokenCipher] itself is checked on a device or emulator.
 */
@RunWith(RobolectricTestRunner::class)
class SessionStoreTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val prefs = context.getSharedPreferences("session_store_test", Context.MODE_PRIVATE)
    private val cipher = SoftwareTokenCipher()
    private val store = EncryptedSessionStore(prefs, cipher)
    private val token = "synthetic-token-0123456789abcdef"

    private fun storedFiles(): List<File> =
        context.dataDir.walkTopDown().filter { it.isFile && it.name.endsWith(".xml") }.toList()

    @Test
    fun savedTokenIsReadBack() {
        store.save(token)
        assertEquals(token, store.token())
        assertEquals(token, EncryptedSessionStore(prefs, cipher).token())
    }

    @Test
    fun nothingIsStoredInPlainText() {
        store.save(token)
        assertTrue(prefs.all.values.none { it.toString().contains(token) })
        assertTrue(storedFiles().isNotEmpty())
        assertTrue(storedFiles().none { it.readText().contains(token) })
    }

    @Test
    fun clearDeletesTheToken() {
        store.save(token)
        store.clear()
        assertNull(store.token())
        assertFalse(prefs.contains("token"))
    }

    @Test
    fun anUndecryptableValueReadsAsSignedOutAndIsDeleted() {
        prefs.edit().putString("token", "test-token").apply()
        assertNull(store.token())
        assertFalse(prefs.contains("token"))
    }

    @Test
    fun anEmptyStoreReadsAsSignedOut() = assertNull(store.token())

    private class SoftwareTokenCipher : TokenCipher {
        private val key = SecretKeySpec(ByteArray(32) { it.toByte() }, "AES")

        override fun encrypt(plain: ByteArray): ByteArray {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key) }
            return cipher.iv + cipher.doFinal(plain)
        }

        override fun decrypt(data: ByteArray): ByteArray {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply {
                init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, data, 0, 12))
            }
            return cipher.doFinal(data, 12, data.size - 12)
        }
    }
}
