package app.awwcam.nativecamera.sync

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

@Serializable
data class StoredAuthSession(
    val userId: String,
    val email: String,
    val displayName: String,
    val deviceId: String,
    val accessToken: String,
    val refreshToken: String,
    val storageQuotaBytes: Long = 0L
)

class AuthTokenStore(context: Context) {

    private val prefs = context.getSharedPreferences("awwcam_secure_tokens", Context.MODE_PRIVATE)
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val _session = MutableStateFlow(loadSession())
    val session: StateFlow<StoredAuthSession?> = _session.asStateFlow()

    val isAuthenticated: Boolean
        get() = _session.value?.accessToken?.isNotBlank() == true

    fun currentSession(): StoredAuthSession? = _session.value

    fun saveSession(session: StoredAuthSession) {
        val raw = json.encodeToString(session)
        val encrypted = encrypt(raw)
        prefs.edit().putString(KEY_SESSION_BLOB, encrypted).apply()
        _session.value = session
    }

    fun updateTokens(accessToken: String, refreshToken: String) {
        val current = _session.value ?: return
        saveSession(current.copy(accessToken = accessToken, refreshToken = refreshToken))
    }

    fun clear() {
        prefs.edit().remove(KEY_SESSION_BLOB).apply()
        _session.value = null
    }

    private fun loadSession(): StoredAuthSession? {
        val blob = prefs.getString(KEY_SESSION_BLOB, null) ?: return null
        val decrypted = decrypt(blob) ?: return null
        return runCatching { json.decodeFromString<StoredAuthSession>(decrypted) }.getOrNull()
    }

    private fun encrypt(plaintext: String): String {
        return runCatching {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateSecretKey())
            val iv = cipher.iv
            val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))
            val combined = ByteArray(1 + iv.size + ciphertext.size)
            combined[0] = iv.size.toByte()
            System.arraycopy(iv, 0, combined, 1, iv.size)
            System.arraycopy(ciphertext, 0, combined, 1 + iv.size, ciphertext.size)
            "v1:" + Base64.encodeToString(combined, Base64.NO_WRAP)
        }.getOrElse {
            // Fallback only if Keystore hardware cipher unavailable in restricted test/emulator environments
            "plain:" + Base64.encodeToString(plaintext.toByteArray(Charsets.UTF_8), Base64.NO_WRAP)
        }
    }

    private fun decrypt(encoded: String): String? {
        if (encoded.startsWith("plain:")) {
            return runCatching {
                String(Base64.decode(encoded.removePrefix("plain:"), Base64.NO_WRAP), Charsets.UTF_8)
            }.getOrNull()
        }
        if (!encoded.startsWith("v1:")) return null
        return runCatching {
            val combined = Base64.decode(encoded.removePrefix("v1:"), Base64.NO_WRAP)
            val ivLen = combined[0].toInt() and 0xFF
            val iv = combined.copyOfRange(1, 1 + ivLen)
            val ciphertext = combined.copyOfRange(1 + ivLen, combined.size)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateSecretKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        }.getOrNull()
    }

    private fun getOrCreateSecretKey(): SecretKey {
        val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "awwcam_auth_session_key_v1"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val KEY_SESSION_BLOB = "encrypted_auth_session"
    }
}
