package jo.mishwar.app.core

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** What the whole app shares: the signed-in person, the language and the API. */
class Session(val api: Api, private val store: Store) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    var me by mutableStateOf<Me?>(null); private set
    var ready by mutableStateOf(false); private set
    var lang by mutableStateOf(store["lang"] ?: "ar"); private set
    var appLock by mutableStateOf(store["applock"] == "1"); private set
    var welcomed by mutableStateOf(store["welcomed"] == "1"); private set
    var locked by mutableStateOf(appLock)

    init {
        api.onSignedOut = { scope.launch { me = null } }
        // Wait for the saved session before the first screen, so nothing asks for data signed out.
        scope.launch { try { if (api.restore()) reload() } finally { ready = true } }
    }
    fun useLang(value: String) { lang = value; store["lang"] = value }
    fun closeWelcome() { welcomed = true; store["welcomed"] = "1" }
    fun useAppLock(on: Boolean) { appLock = on; store["applock"] = if (on) "1" else null }
    suspend fun reload() { try { me = api.get("/v1/users/me") } catch (e: ApiError) { if (e.status == 401) me = null } }
    suspend fun signIn(t: Tokens) { api.save(t); reload() }
    suspend fun signOut(everywhere: Boolean = false) {
        try { api.call("POST", "/v1/auth/logout", body("refreshToken" to api.refreshToken(), "all" to everywhere)) } catch (e: ApiError) { if (everywhere) throw e } // offline: still sign out on this phone
        api.clear(); me = null
    }
}
