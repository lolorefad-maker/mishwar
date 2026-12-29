package jo.mishwar.app

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.semantics.Role
import androidx.navigation.navArgument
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
import androidx.compose.material.icons.rounded.Explore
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
import androidx.navigation.NavController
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

fun NavController.tab(route: String) = navigate(route) { popUpTo(graph.findStartDestination().id) { saveState = true }; launchSingleTop = true; restoreState = true }

@Composable fun Root(session: Session, nav: NavHostController = rememberNavController()) {
    if (!session.ready) { Box(Modifier.fillMaxSize().background(P.bg), Alignment.Center) { Spinner() }; return }
    LaunchedEffect(session.me?.user?.id) { session.me?.let { if (it.unread > 0) session.reload() } }
    val route = nav.currentBackStackEntryAsState().value?.destination?.route
    val tabs = listOf(Triple("explore", S.explore, Icons.Rounded.Explore), Triple("trips", S.trips, Icons.Rounded.DirectionsCar), Triple("assistant", S.assistant, Icons.Rounded.AutoAwesome), Triple("inbox", S.inbox, Icons.Rounded.Notifications), Triple("profile", S.profile, Icons.Rounded.AccountCircle))
    val inset = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding().coerceAtLeast(12.dp)
    val tabbed = @Composable { screen: @Composable () -> Unit -> CompositionLocalProvider(LocalTabSpace provides inset + 82.dp, content = screen) }
    if (!session.welcomed && session.me == null) return WelcomeScreen()
    CompositionLocalProvider(LocalNav provides nav) {
        Box(Modifier.fillMaxSize().background(P.bg)) {
            NavHost(nav, "explore") {
                composable("explore") { tabbed { ExploreScreen() } }
                composable("trips") { tabbed { TripsScreen() } }
                composable("assistant") { tabbed { AssistantScreen() } }
                composable("inbox") { tabbed { InboxScreen() } }
                composable("profile") { tabbed { ProfileScreen() } }
                composable("auth") { AuthScreen() }
                composable("verify") { VerifyScreen() }
                composable("car/{id}") { CarScreen(it.arguments!!.getString("id")!!) }
                composable("book/{id}?start={start}&days={days}&plan={plan}", listOf("start", "days", "plan").map { navArgument(it) { nullable = true } }) { e -> val a = e.arguments!!; BookScreen(a.getString("id")!!, a.getString("start"), a.getString("days")?.toIntOrNull(), a.getString("plan")) }
                composable("alerts") { AlertsScreen() }
                composable("credits") { CreditsScreen() }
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
            // The floating bar steps aside while typing.
            if (tabs.any { it.first == route } && WindowInsets.ime.asPaddingValues().calculateBottomPadding() == 0.dp) Row(Modifier.align(Alignment.BottomCenter).padding(horizontal = 14.dp).padding(bottom = inset).widthIn(max = 460.dp).fillMaxWidth().shadow(14.dp, CircleShape).background(Night.bar).border(1.dp, Night.line, CircleShape).padding(6.dp)) {
                tabs.forEach { (r, title, icon) ->
                    val on = route == r; val unread = if (r == "inbox") session.me?.unread ?: 0 else 0; val color = if (on) Night.base else Night.muted
                    Column(Modifier.weight(1f).clip(CircleShape).background(if (on) Color.White else Color.Transparent).selectable(on, role = Role.Tab) { nav.tab(r) }.heightIn(min = 54.dp), Arrangement.Center, Alignment.CenterHorizontally) {
                        BadgedBox({ if (unread > 0) Badge { Txt("$unread", 10, BOLD, Color.White) } }) { Icon(icon, null, Modifier.size(22.dp), color) }; Txt(title(), 11, SEMI, color, max = 1)
                    }
                }
            }
        }
    }
}
