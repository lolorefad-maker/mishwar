package jo.mishwar.app.core

import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response

class ApiError(val status: Int, message: String, val code: String? = null) : Exception(message)

/** body("a" to 1, "b" to null): plain nulls are left out; send JsonNull to clear a value. */
fun body(vararg pairs: Pair<String, Any?>) = JsonObject(pairs.filter { it.second != null }.associate { it.first to toJson(it.second) })
private fun toJson(v: Any?): JsonElement = when (v) {
    null -> JsonNull
    is JsonElement -> v
    is Boolean -> JsonPrimitive(v)
    is Number -> JsonPrimitive(v)
    is List<*> -> JsonArray(v.map(::toJson))
    is Map<*, *> -> JsonObject(v.entries.associate { it.key.toString() to toJson(it.value) })
    else -> JsonPrimitive(v.toString())
}

class Api(val base: String, private val store: Store) {
    val json = Json { ignoreUnknownKeys = true; coerceInputValues = true }
    private val http = OkHttpClient.Builder().connectTimeout(15, TimeUnit.SECONDS).readTimeout(90, TimeUnit.SECONDS).build()
    private val refreshing = Mutex()
    @Volatile private var access: String? = null
    var onSignedOut: () -> Unit = {}

    fun save(t: Tokens) { access = t.accessToken; store[REFRESH] = t.refreshToken }
    fun clear() { access = null; store[REFRESH] = null }
    fun refreshToken() = store[REFRESH]

    /** One refresh at a time: using the same token twice would look like theft and end the session. */
    private suspend fun refresh(stale: String?): Boolean = refreshing.withLock {
        if (access != stale) return access != null // another request already refreshed it
        val token = store[REFRESH] ?: return false
        try { save(json.decodeFromString(send("POST", "/v1/auth/refresh", body("refreshToken" to token).toString().toRequestBody(JSON), null, emptyMap()))); true }
        catch (e: ApiError) { if (e.status == 401) clear(); false }
    }
    suspend fun restore(): Boolean = withContext(Dispatchers.IO) { refresh(null) }

    suspend fun raw(method: String, path: String, payload: RequestBody?, headers: Map<String, String> = emptyMap()): String = withContext(Dispatchers.IO) {
        val used = access
        try { send(method, path, payload, used, headers) } catch (e: ApiError) {
            if (e.status != 401 || path.startsWith("/v1/auth/") && path != "/v1/auth/logout" && !path.startsWith("/v1/auth/mfa/") && path != "/v1/auth/password") throw e
            if (!refresh(used)) { if (access == null) onSignedOut(); throw e }
            send(method, path, payload, access, headers)
        }
    }

    private suspend fun send(method: String, path: String, payload: RequestBody?, token: String?, headers: Map<String, String>): String {
        val req = Request.Builder().url(base + path).method(method, payload ?: if (method in listOf("POST", "PUT", "PATCH")) ByteArray(0).toRequestBody() else null)
        token?.let { req.header("Authorization", "Bearer $it") }
        headers.forEach { (k, v) -> req.header(k, v) }
        val (code, text) = try { http.newCall(req.build()).await() } catch (e: IOException) { throw ApiError(0, "لا يوجد اتصال. تأكد من الإنترنت وحاول مرة ثانية. / No connection. Check your internet and try again.", "NETWORK") }
        if (code in 200..299) return text
        val error = runCatching { json.parseToJsonElement(text).jsonObject }.getOrNull()
        val fields = error?.get("fields")?.jsonArray?.joinToString("\n") { f -> "${f.jsonObject["path"]?.jsonPrimitive?.contentOrNull}: ${f.jsonObject["message"]?.jsonPrimitive?.contentOrNull}" }
        throw ApiError(code, fields ?: error?.get("error")?.jsonPrimitive?.contentOrNull ?: "Something went wrong", error?.get("code")?.jsonPrimitive?.contentOrNull)
    }
    /** Cancels the request when the screen that asked for it goes away. */
    private suspend fun Call.await(): Pair<Int, String> = suspendCancellableCoroutine { c ->
        c.invokeOnCancellation { cancel() }
        enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) { if (c.isActive) c.resumeWithException(e) }
            override fun onResponse(call: Call, response: Response) {
                try { val r = response.use { it.code to it.body!!.string() }; if (c.isActive) c.resume(r) } catch (e: IOException) { if (c.isActive) c.resumeWithException(e) }
            }
        })
    }

    suspend inline fun <reified A> get(path: String): A = json.decodeFromString(raw("GET", path, null))
    suspend inline fun <reified A> post(path: String, data: JsonObject = body(), headers: Map<String, String> = emptyMap()): A = json.decodeFromString(call("POST", path, data, headers))
    suspend fun call(method: String, path: String, data: JsonObject? = null, headers: Map<String, String> = emptyMap()): String = raw(method, path, data?.toString()?.toRequestBody(JSON), headers)
    suspend fun upload(path: String, fields: Map<String, String>, files: List<Pair<String, File>>): String {
        val form = MultipartBody.Builder().setType(MultipartBody.FORM)
        fields.forEach { (k, v) -> form.addFormDataPart(k, v) }
        files.forEach { (k, f) -> form.addFormDataPart(k, f.name, f.asRequestBody("image/jpeg".toMediaType())) }
        return raw("POST", path, form.build())
    }
    private companion object { const val REFRESH = "refresh"; val JSON = "application/json; charset=utf-8".toMediaType() }
}
