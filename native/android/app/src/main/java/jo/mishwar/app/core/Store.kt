package jo.mishwar.app.core

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

interface Store { operator fun get(key: String): String?; operator fun set(key: String, value: String?) }

/** Saved values, encrypted with a key that lives in the phone's secure hardware and cannot be exported. */
class SecureStore(context: Context) : Store {
    private val prefs = context.getSharedPreferences("mishwar", Context.MODE_PRIVATE)
    private val key: SecretKey by lazy {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey) ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
            generateKey()
        }
    }
    override fun get(key: String): String? = prefs.getString(key, null)?.let { saved ->
        runCatching {
            val b = Base64.decode(saved, Base64.NO_WRAP)
            val c = Cipher.getInstance(MODE).apply { init(Cipher.DECRYPT_MODE, this@SecureStore.key, GCMParameterSpec(128, b, 0, 12)) }
            String(c.doFinal(b, 12, b.size - 12))
        }.getOrNull() // the key is gone (for example after a phone reset): treat it as not saved
    }
    override fun set(key: String, value: String?) {
        if (value == null) { prefs.edit().remove(key).apply(); return }
        val c = Cipher.getInstance(MODE).apply { init(Cipher.ENCRYPT_MODE, this@SecureStore.key) }
        prefs.edit().putString(key, Base64.encodeToString(c.iv + c.doFinal(value.toByteArray()), Base64.NO_WRAP)).apply()
    }
    private companion object { const val ALIAS = "mishwar.store"; const val MODE = "AES/GCM/NoPadding" }
}
