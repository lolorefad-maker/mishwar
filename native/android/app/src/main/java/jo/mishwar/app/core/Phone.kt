package jo.mishwar.app.core

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.location.LocationManager
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_STRONG
import androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import java.io.File
import java.util.UUID
import kotlin.coroutines.resume
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

fun photoFile(context: Context) = File(File(context.cacheDir, "photos").apply { mkdirs() }, "${UUID.randomUUID()}.jpg")

/** Shrinks a photo to 1800 px and rewrites it. This also drops hidden data such as where it was taken. */
suspend fun preparePhoto(context: Context, uri: Uri): File = withContext(Dispatchers.IO) {
    val bitmap = ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { d, info, _ ->
        val k = maxOf(info.size.width, info.size.height) / 1800f
        if (k > 1) d.setTargetSize((info.size.width / k).toInt().coerceAtLeast(1), (info.size.height / k).toInt().coerceAtLeast(1))
        d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    }
    photoFile(context).also { f -> f.outputStream().use { bitmap.compress(Bitmap.CompressFormat.JPEG, 82, it) } }
}

fun hasLocation(c: Context) = ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

/** Current position, or null after 6 seconds, or when not allowed. Never blocks a report or a pick-up. */
@SuppressLint("MissingPermission")
suspend fun position(context: Context): Spot? {
    if (!hasLocation(context)) return null
    val m = context.getSystemService(LocationManager::class.java)
    val provider = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER).firstOrNull { runCatching { m.isProviderEnabled(it) }.getOrDefault(false) } ?: return null
    if (Build.VERSION.SDK_INT < 30) return m.getLastKnownLocation(provider)?.let { Spot(it.latitude, it.longitude) }
    return withTimeoutOrNull(6000) {
        suspendCancellableCoroutine { c ->
            val stop = CancellationSignal(); c.invokeOnCancellation { stop.cancel() }
            runCatching { m.getCurrentLocation(provider, stop, context.mainExecutor) { l -> if (c.isActive) c.resume(l?.let { Spot(it.latitude, it.longitude) }) } }.onFailure { if (c.isActive) c.resume(null) }
        }
    }
}

private const val AUTH = BIOMETRIC_STRONG or DEVICE_CREDENTIAL
private fun methods() = if (Build.VERSION.SDK_INT >= 30) AUTH else BiometricManager.Authenticators.BIOMETRIC_WEAK or DEVICE_CREDENTIAL
fun canAuthenticate(c: Context) = BiometricManager.from(c).canAuthenticate(methods()) == BiometricManager.BIOMETRIC_SUCCESS

/** Fingerprint, face or phone PIN. */
suspend fun authenticate(activity: FragmentActivity, title: String): Boolean = suspendCancellableCoroutine { c ->
    val prompt = BiometricPrompt(activity, ContextCompat.getMainExecutor(activity), object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { if (c.isActive) c.resume(true) }
        override fun onAuthenticationError(code: Int, message: CharSequence) { if (c.isActive) c.resume(false) }
    })
    prompt.authenticate(BiometricPrompt.PromptInfo.Builder().setTitle(title).setAllowedAuthenticators(methods()).build())
    c.invokeOnCancellation { prompt.cancelAuthentication() }
}

fun open(context: Context, url: String) { runCatching { context.startActivity(Intent(if (url.startsWith("tel:")) Intent.ACTION_DIAL else if (url.startsWith("mailto:")) Intent.ACTION_SENDTO else Intent.ACTION_VIEW, Uri.parse(url))) } }
fun share(context: Context, text: String) { context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)) }
