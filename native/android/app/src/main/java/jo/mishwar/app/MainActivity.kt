package jo.mishwar.app

import android.app.Application
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountCircle
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.Fingerprint
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.lifecycleScope
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import jo.mishwar.app.core.Api
import jo.mishwar.app.core.S
import jo.mishwar.app.core.SecureStore
import jo.mishwar.app.core.Session
import jo.mishwar.app.core.authenticate
import jo.mishwar.app.core.canAuthenticate
import jo.mishwar.app.ui.*
import kotlinx.coroutines.launch

class MishwarApp : Application() { val session by lazy { val store = SecureStore(this); Session(Api(BuildConfig.API_URL, store), store) } }

class MainActivity : FragmentActivity() {
    private val session get() = (application as MishwarApp).session
    private var asking = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { MishwarTheme(session) { Root(session); if (session.locked) LockScreen(::unlock) } }
    }
    override fun onStop() { super.onStop(); if (session.appLock && !asking) session.locked = true }
    override fun onStart() { super.onStart(); if (session.locked) unlock() }

    private fun unlock() {
        if (asking) return
        if (!canAuthenticate(this)) { session.useAppLock(false); session.locked = false; return } // the phone's own lock was removed
        asking = true
        lifecycleScope.launch { try { if (authenticate(this@MainActivity, "Mishwar")) session.locked = false } finally { asking = false } }
    }
}

@Composable private fun LockScreen(onUnlock: () -> Unit) = Column(Modifier.fillMaxSize().background(P.hero1).padding(40.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
    Icon(Icons.Rounded.Lock, null, Modifier.size(48.dp), Color.White); Txt(S.appName(), 22, HEAVY, Color.White); Btn(S.verify(), Icons.Rounded.Fingerprint, onClick = onUnlock)
}

fun NavHostController.tab(route: String) = navigate(route) { popUpTo(graph.findStartDestination().id) { saveState = true }; launchSingleTop = true; restoreState = true }

@Composable fun Root(session: Session, nav: NavHostController = rememberNavController()) {
    if (!session.ready) { Box(Modifier.fillMaxSize().background(P.bg), Alignment.Center) { Spinner() }; return }
    LaunchedEffect(session.me?.user?.id) { session.me?.let { if (it.unread > 0) session.reload() } }
    val route = nav.currentBackStackEntryAsState().value?.destination?.route
    val tabs = listOf(Triple("explore", S.explore, Icons.Rounded.Search), Triple("trips", S.trips, Icons.Rounded.DirectionsCar), Triple("assistant", S.assistant, Icons.Rounded.AutoAwesome), Triple("inbox", S.inbox, Icons.Rounded.Notifications), Triple("profile", S.profile, Icons.Rounded.AccountCircle))
    CompositionLocalProvider(LocalNav provides nav) {
        Scaffold(containerColor = P.bg, bottomBar = {
            if (tabs.any { it.first == route }) NavigationBar(containerColor = P.card) {
                tabs.forEach { (r, title, icon) ->
                    val unread = if (r == "inbox") session.me?.unread ?: 0 else 0
                    NavigationBarItem(route == r, { nav.tab(r) }, { BadgedBox({ if (unread > 0) Badge { Txt("$unread", 10, BOLD, Color.White) } }) { Icon(icon, null) } }, label = { Txt(title(), 11, SEMI, if (route == r) P.primary else P.muted, max = 1) },
                        colors = NavigationBarItemDefaults.colors(selectedIconColor = P.primary, unselectedIconColor = P.muted, indicatorColor = P.primarySoft))
                }
            }
        }, contentWindowInsets = androidx.compose.foundation.layout.WindowInsets(0)) { pad ->
            NavHost(nav, "explore", Modifier.padding(pad)) {
                composable("explore") { ExploreScreen() }
                composable("trips") { TripsScreen() }
                composable("assistant") { AssistantScreen() }
                composable("inbox") { InboxScreen() }
                composable("profile") { ProfileScreen() }
                composable("auth") { AuthScreen() }
                composable("verify") { VerifyScreen() }
                composable("car/{id}") { CarScreen(it.arguments!!.getString("id")!!) }
                composable("book/{id}") { BookScreen(it.arguments!!.getString("id")!!) }
                composable("trip/{id}") { TripScreen(it.arguments!!.getString("id")!!) }
                composable("chat/{id}") { ChatScreen(it.arguments!!.getString("id")!!) }
                composable("inspection/{id}/{phase}") { InspectionScreen(it.arguments!!.getString("id")!!, it.arguments!!.getString("phase")!!) }
                composable("review/{id}") { ReviewScreen(it.arguments!!.getString("id")!!) }
                composable("user/{id}") { UserScreen(it.arguments!!.getString("id")!!) }
                composable("favorites") { FavoritesScreen() }
                composable("rewards") { RewardsScreen() }
                composable("security") { SecurityScreen() }
                composable("privacy") { PrivacyScreen() }
                composable("legal") { LegalScreen() }
                composable("host") { HostScreen() }
                composable("host/new") { NewCarScreen() }
                composable("host/photos/{id}") { CarPhotosScreen(it.arguments!!.getString("id")!!) }
                composable("host/calendar/{id}") { CalendarScreen(it.arguments!!.getString("id")!!) }
                composable("host/pricing/{id}") { PricingScreen(it.arguments!!.getString("id")!!) }
                composable("host/earnings") { EarningsScreen() }
                composable("admin") { AdminScreen() }
            }
        }
    }
}
