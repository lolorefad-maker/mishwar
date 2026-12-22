package jo.mishwar.app.ui

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Help
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.rounded.AddCircle
import androidx.compose.material.icons.rounded.AdminPanelSettings
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Badge
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.CardGiftcard
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.fragment.app.FragmentActivity
import jo.mishwar.app.BuildConfig
import jo.mishwar.app.core.*
import java.io.File

@Composable fun AuthScreen() {
    val session = LocalSession.current; val nav = LocalNav.current; val task = rememberTask()
    var creating by rememberSaveable { mutableStateOf(false) }; var name by rememberSaveable { mutableStateOf("") }; var email by rememberSaveable { mutableStateOf("") }; var password by remember { mutableStateOf("") }; var invite by rememberSaveable { mutableStateOf("") }; var terms by rememberSaveable { mutableStateOf(false) }
    var mfa by remember { mutableStateOf<String?>(null) }; var code by remember { mutableStateOf("") }; val lang = lang
    val finish: suspend (Tokens) -> Unit = { t -> if (t.mfaRequired) mfa = t.mfaToken else { session.signIn(t); nav.popBackStack() } }
    if (mfa != null) return Screen(S.twoFactor()) {
        Field(S.mfaCode(), code, type = KeyboardType.Number, max = 6) { v -> code = v.filter(Char::isDigit) }; ErrorBox(task.error)
        Btn(S.verify(), busy = task.busy != null, enabled = code.length == 6) { task.run { finish(session.api.post("/v1/auth/mfa", body("mfaToken" to mfa, "code" to code))) } }
    }
    Screen(if (creating) S.signUp() else S.signIn()) {
        Muted(S.tagline(), 15)
        if (creating) Field(S.name(), name, options = KeyboardOptions(KeyboardCapitalization.Words), max = 80) { name = it }
        Field(S.email(), email, type = KeyboardType.Email) { email = it }; Field(S.password(), password, type = KeyboardType.Password, hint = if (creating) S.passwordHint() else null, max = 128) { password = it }
        if (creating) {
            Field(L("كود دعوة (اختياري)", "Invite code (optional)"), invite, options = KeyboardOptions(KeyboardCapitalization.Characters, false), max = 12) { invite = it }
            Toggle(S.acceptTerms(), terms) { terms = it }; Txt(S.terms(), 14, SEMI, P.primary, Modifier.clickable { nav.navigate("legal") }.padding(vertical = 4.dp))
        }
        ErrorBox(task.error)
        Btn(if (creating) S.signUp() else S.signIn(), busy = task.busy != null, enabled = email.isNotBlank() && password.isNotEmpty() && (!creating || terms && name.trim().length >= 2)) {
            task.run { finish(if (creating) session.api.post("/v1/auth/register", body("name" to name.trim(), "email" to email.trim(), "password" to password, "lang" to lang, "acceptTerms" to terms, "referralCode" to invite.trim().ifEmpty { null })) else session.api.post("/v1/auth/login", body("email" to email.trim(), "password" to password))) }
        }
        Txt("${if (creating) S.haveAccount() else S.noAccount()} ${if (creating) S.signIn() else S.signUp()}", weight = SEMI, color = P.primary, center = true, modifier = Modifier.fillMaxWidth().clickable { creating = !creating; task.error = null }.padding(10.dp))
    }
}

/** Says why each document is needed before opening the camera, asks only for what is necessary, and says the photos are deleted. */
@Composable fun VerifyScreen() {
    val session = LocalSession.current; val nav = LocalNav.current; val task = rememberTask(); var intro by rememberSaveable { mutableStateOf(true) }; val docs = remember { mutableStateMapOf<String, File>() }; var next by rememberSaveable { mutableStateOf("idFront") }
    var dob by rememberSaveable { mutableStateOf("") }; var issued by rememberSaveable { mutableStateOf("") }; var consent by rememberSaveable { mutableStateOf(false) }; val shoot = rememberCamera { docs.put(next, it)?.delete() }
    if (intro) return Screen(S.verifyTitle()) {
        Icon(Icons.Rounded.VerifiedUser, null, Modifier.size(56.dp).align(Alignment.CenterHorizontally), P.primary); Txt(S.verifyWhy()); Card { Txt("🆔  ${S.verifyId()}"); Txt("🚗  ${S.verifyLicense()}"); Txt("🙂  ${S.verifySelfie()}") }; Card(color = P.primarySoft) { Txt(S.verifyPrivacy()) }
        Btn(S.`continue`(), Icons.Rounded.PhotoCamera) { intro = false }; Btn(S.notNow(), kind = Kind.Ghost) { nav.popBackStack() }
    }
    val names = listOf("idFront" to S.idFront, "idBack" to S.idBack, "license" to S.license, "selfie" to S.selfie); val day = Regex("\\d{4}-\\d{2}-\\d{2}")
    Screen(S.verifyTitle()) {
        names.chunked(2).forEach { pair -> Line(gap = 10) { pair.forEach { (k, label) -> PhotoBox(label(), docs[k], Modifier.weight(1f).aspectRatio(1.4f)) { next = k; shoot() } } } }
        Field(S.dob(), dob, placeholder = "1995-04-21", type = KeyboardType.Ascii, max = 10) { dob = it }; Field(S.licenseIssued(), issued, placeholder = "2016-09-01", type = KeyboardType.Ascii, max = 10) { issued = it }; Toggle(S.consentDocs(), consent) { consent = it }; Muted(S.verifyPrivacy(), 12); ErrorBox(task.error)
        Btn(S.submit(), Icons.Rounded.VerifiedUser, busy = task.busy != null, enabled = docs.size == 4 && day.matches(dob) && day.matches(issued) && consent) {
            task.run { session.api.upload("/v1/users/me/kyc", mapOf("dob" to dob, "licenseIssued" to issued, "consent" to "true"), docs.toList()); docs.values.forEach { it.delete() }; session.reload(); nav.popBackStack() } // no copy of an ID stays on the phone
        }
    }
}

@Composable fun ProfileScreen() {
    val session = LocalSession.current; val nav = LocalNav.current; val context = LocalContext.current; val task = rememberTask(); val me = session.me
    val language = @Composable { ListItem(Icons.Rounded.Language, S.language()) { session.useLang(if (session.lang == "ar") "en" else "ar") } }; val terms = @Composable { ListItem(Icons.Rounded.Description, S.terms()) { nav.navigate("legal") } }
    if (me == null) return Page(Modifier.statusBarsPadding()) { H1(S.profile()); Card { Txt(S.tagline()); Btn(S.signIn()) { nav.navigate("auth") } }; Card { language(); Divider(); terms() } }
    val u = me.user; val white = Color.White
    Page(Modifier.statusBarsPadding()) {
        Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp)).background(Brush.linearGradient(listOf(P.hero1, P.hero2))).padding(18.dp), Arrangement.spacedBy(10.dp)) {
            Line(gap = 12) { Initial(u.name, 58, P.primary, P.onPrimary); Column { Txt(u.name, 20, HEAVY, white); Txt(u.email ?: "", 13, color = white.copy(alpha = 0.75f)) } }
            Between { Txt("${S.asHost()} ★ ${me.asHost.avg} (${me.asHost.count})", 13, color = white); Txt("${S.asRenter()} ★ ${me.asGuest.avg} (${me.asGuest.count})", 13, color = white); Box(Modifier.clip(CircleShape).background(P.gold).padding(horizontal = 12.dp, vertical = 6.dp)) { Txt("⭐ ${u.points} ${S.points()}", 13, HEAVY, white) } }
            Badges(me.badges); Txt(L("ملفي العام والرد على التقييمات", "My public profile and review replies"), 13, BOLD, white, Modifier.clickable { nav.navigate("user/${u.id}") }.padding(vertical = 4.dp))
        }
        if (u.kycStatus != "verified") Card(color = P.goldSoft) { Txt("${S.verifyTitle()} — ${if (u.kycStatus == "pending") S.pending() else S.notVerified()}", weight = BOLD); u.kycNote?.let { Txt(it, 13) }; if (u.kycStatus != "pending") Btn(S.verifyTitle(), Icons.Rounded.Badge) { nav.navigate("verify") } }
        Card { ListItem(Icons.Rounded.DirectionsCar, S.hostMode(), S.becomeHost()) { nav.navigate("host") }; Divider(); ListItem(Icons.Rounded.AddCircle, S.newCar()) { nav.navigate(if (u.kycStatus == "verified") "host/new" else "verify") } }
        Card { ListItem(Icons.Rounded.CardGiftcard, L("الرصيد والمكافآت", "Credit and rewards"), "${money(u.credit)} · ${L("ادعُ أصحابك", "invite friends")}") { nav.navigate("rewards") }; Divider(); ListItem(Icons.Rounded.Favorite, L("المفضلة", "Favourites")) { nav.navigate("favorites") } }
        Card {
            ListItem(Icons.Rounded.VerifiedUser, S.security(), "${S.twoFactor()}: ${if (u.mfaEnabled) "✓" else "—"}") { nav.navigate("security") }; Divider(); ListItem(Icons.Rounded.Lock, S.privacy()) { nav.navigate("privacy") }; Divider(); language(); Divider()
            ListItem(Icons.AutoMirrored.Rounded.Help, S.support(), "support@mishwar.jo") { open(context, "mailto:support@mishwar.jo") }; Divider(); terms(); if (u.role == "admin") { Divider(); ListItem(Icons.Rounded.AdminPanelSettings, "Admin") { nav.navigate("admin") } }
        }
        Btn(S.signOut(), Icons.AutoMirrored.Rounded.Logout, Kind.Ghost, busy = task.busy != null) { task.run { session.signOut() } }; Muted("Mishwar v${BuildConfig.VERSION_NAME} · 🇯🇴", 11, Modifier.fillMaxWidth(), true)
    }
}

@Composable fun UserScreen(id: String) {
    val session = LocalSession.current; val api = session.api; val task = rememberTask(); val data = rememberLoad(id) { api.get<Profile>("/v1/users/$id") }; var reporting by remember { mutableStateOf(false) }; var blocking by remember { mutableStateOf(false) }; var done by remember { mutableStateOf<String?>(null) }; var replying by remember { mutableStateOf<String?>(null) }; var reply by remember { mutableStateOf("") }; val mine = session.me?.user?.id == id
    LoadedScreen(data.value?.user?.name ?: "", data) { d ->
        Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally) { Initial(d.user.name, 84); Txt(d.user.name, 22, HEAVY); Muted("${S.member()} ${d.user.memberSince}", 15); Badges(d.badges) }
        Line { Card(Modifier.weight(1f)) { Muted(S.asHost(), 12); Stars(d.asHost) }; Card(Modifier.weight(1f)) { Muted(S.asRenter(), 12); Stars(d.asGuest) }; Card(Modifier.weight(1f)) { Muted(S.trips(), 12); Txt("${d.trips}", weight = HEAVY) } }
        d.user.bio?.let { Said(it) }; H2(S.reviews()); ErrorBox(task.error)
        d.reviews.forEach { r -> ReviewCard(r, if (r.direction == "guest_to_host") S.asHost() else S.asRenter()) {
            if (mine && r.reply == null) if (replying == r.id) { Field(L("ردّك العلني", "Your public reply"), reply, lines = 2, max = 600) { reply = it }; Btn(S.send(), small = true, busy = task.busy != null, enabled = reply.trim().length >= 2) { task.run { api.call("POST", "/v1/bookings/reviews/${r.id}/reply", body("reply" to reply)); replying = null; reply = ""; data.reload() } } }
            else Btn(L("ردّ", "Reply"), kind = Kind.Ghost, small = true) { replying = r.id }
        } }
        if (session.me != null && !mine) Line { Btn(S.report(), Icons.Rounded.Flag, Kind.Ghost, small = true) { reporting = true }; Btn(S.block(), Icons.Rounded.Block, Kind.Ghost, small = true) { blocking = true } }
    }
    val sent = S.reportSent(); if (reporting) ReportSheet("user", id, { reporting = false }) { done = sent }
    if (blocking) Confirm(S.block(), L("ما رح يقدر يحجز منك أو يراسلك.", "They will not be able to book with you or message you."), S.block(), { blocking = false }) { task.run { api.call("PUT", "/v1/safety/blocks/$id"); done = "✓" } }; done?.let { Notice(it) { done = null } }
}

@Composable fun InboxScreen() {
    val session = LocalSession.current; val api = session.api; val nav = LocalNav.current; if (session.me == null) return SignInFirst(S.notifications()); val data = rememberLoad { api.get<Items<Notice>>("/v1/users/me/notifications").items.also { session.reload() } }; val answered = remember { mutableStateMapOf<String, String>() }; val task = rememberTask()
    Page(Modifier.statusBarsPadding()) {
        H1(S.notifications()); ErrorBox(data.error ?: task.error); if (data.value?.isEmpty() == true) Empty(S.nothingHere(), Icons.Rounded.Notifications); if (data.value == null && data.error == null) Spinner()
        data.value?.forEach { n -> Card(border = if (n.read_at == null) P.primary else P.line, onClick = { n.data?.bookingId?.let { nav.navigate("trip/$it") } }) {
            Txt(n.title, weight = BOLD); Muted(n.body, 14)
            n.data?.driverInvite?.let { trip -> val said = answered[n.id]; if (said != null) Txt(said, color = P.primary) else Line { for (yes in listOf(true, false)) Btn(if (yes) S.accept() else S.decline(), kind = if (yes) Kind.Primary else Kind.Ghost, small = true) { task.run { api.call("POST", "/v1/bookings/$trip/drivers/respond", body("accept" to yes)); answered[n.id] = "✓" } } } }
            Muted(date(n.created_at), 11)
        } }
    }
}

@Composable fun FavoritesScreen() { val api = LocalSession.current.api; LoadedScreen(L("المفضلة", "Favourites"), rememberLoad { api.get<Items<Car>>("/v1/users/me/favorites/cars").items }) { cars -> if (cars.isEmpty()) Empty(L("اضغط القلب على أي سيارة عشان تحفظها هون.", "Tap the heart on a car to keep it here."), Icons.Rounded.Favorite); cars.forEach { CarCard(it) } } }

@Composable fun RewardsScreen() {
    val session = LocalSession.current; val context = LocalContext.current; val task = rememberTask(); val data = rememberLoad { session.api.get<Referral>("/v1/users/me/referral") }; val u = session.me?.user ?: return; val usable = u.points / 20 * 20
    LoadedScreen(L("الرصيد والمكافآت", "Credit and rewards"), data) { r ->
        Card { Muted(L("رصيدك", "Your credit")); Txt(money(u.credit), 32, HEAVY, P.primary); Muted(L("بيغطي لحد نص سعر أي رحلة.", "Covers up to half of any trip.")) }
        Card { Between { H2(L("نقاطك", "Your points")); Txt("${u.points}", 20, HEAVY, P.gold) }; Muted(L("كل دينار بتدفعه = نقطة. كل 20 نقطة = 1 د.أ. أقل تحويل 100 نقطة.", "Every JOD paid is a point. 20 points = 1 JOD. Minimum 100 points."))
            Btn(if (usable >= 100) L("حوّل $usable نقطة إلى ${money(usable / 20.0)}", "Turn $usable points into ${money(usable / 20.0)}") else L("لسا بدك نقاط أكثر", "Not enough points yet"), kind = Kind.Gold, busy = task.busy != null, enabled = usable >= 100) { task.run { session.api.call("POST", "/v1/users/me/points/redeem", body("points" to usable)); session.reload() } }; ErrorBox(task.error) }
        val text = L("جرّب مشوار لتأجير السيارات. استخدم كودي ${r.code} وبتاخذ ${r.reward} د.أ رصيد.", "Try Mishwar car sharing. Use my code ${r.code} for ${r.reward} JOD credit.")
        Card { H2(L("ادعُ أصحابك", "Invite friends")); Txt(L("صاحبك بياخذ ${r.reward} د.أ عند التسجيل، وأنت ${r.reward} د.أ بعد أول رحلة إله.", "They get ${r.reward} JOD at sign-up. You get ${r.reward} JOD after their first trip.")); SelectionContainer(Modifier.align(Alignment.CenterHorizontally)) { Txt(r.code, 24, HEAVY) }
            Btn(L("مشاركة الكود", "Share code"), Icons.Rounded.Share) { share(context, text) }; Muted(L("سجّلوا ${r.joined} · كملوا رحلة ${r.rewarded}", "${r.joined} joined · ${r.rewarded} finished a trip"), 13, Modifier.fillMaxWidth(), true) }
    }
}

@Composable fun SecurityScreen() {
    val session = LocalSession.current; val api = session.api; val nav = LocalNav.current; val activity = LocalActivity.current as? FragmentActivity; val task = rememberTask(); val u = session.me?.user ?: return; var setup by remember { mutableStateOf<MfaSetup?>(null) }; var code by remember { mutableStateOf("") }; var current by remember { mutableStateOf("") }; var next by remember { mutableStateOf("") }; var asking by remember { mutableStateOf(false) }; val lockTitle = S.appLock(); val noLock = L("فعّل قفل الشاشة أو البصمة من إعدادات الموبايل أولاً.", "Set up a screen lock or fingerprint in your phone's settings first.")
    Screen(S.security()) {
        Card { Toggle(S.appLock(), session.appLock) { on -> task.run { if (!on) session.useAppLock(false) else if (activity == null || !canAuthenticate(activity)) throw ApiError(0, noLock) else if (authenticate(activity, lockTitle)) session.useAppLock(true) } } }
        ErrorBox(task.error)
        Card {
            H2("🔐 ${S.twoFactor()}"); Muted(L("حتى لو حدا عرف كلمة السر، ما بيقدر يدخل بدون الرمز من جوالك.", "Even if someone learns your password, they cannot sign in without the code on your phone."))
            val s = setup; val codeField = @Composable { Field(S.mfaCode(), code, type = KeyboardType.Number, max = 6) { v -> code = v.filter(Char::isDigit) } }
            if (u.mfaEnabled) { Txt("✓ ${L("مفعّل", "Enabled")}", weight = BOLD, color = P.primary); codeField(); Btn(L("إيقاف", "Turn off"), kind = Kind.Ghost, enabled = code.length == 6) { task.run { api.call("POST", "/v1/auth/mfa/disable", body("code" to code)); code = ""; session.reload() } } }
            else if (s != null) { Txt(L("أضف هالمفتاح بتطبيق المصادقة مثل Google Authenticator:", "Add this key to an authenticator app such as Google Authenticator:"), 13); SelectionContainer { Txt(s.secret, weight = BOLD) }; codeField(); Btn(S.verify(), enabled = code.length == 6) { task.run { api.call("POST", "/v1/auth/mfa/enable", body("code" to code)); setup = null; code = ""; session.reload() } } }
            else Btn(L("تفعيل", "Turn on"), Icons.Rounded.Key) { task.run { setup = api.post("/v1/auth/mfa/setup") } }
        }
        if (u.hasPassword) Card {
            H2(S.changePassword()); Field(L("كلمة السر الحالية", "Current password"), current, type = KeyboardType.Password) { current = it }; Field(L("كلمة السر الجديدة", "New password"), next, type = KeyboardType.Password, hint = S.passwordHint()) { next = it }
            Btn(S.save(), busy = task.busy == "pw", enabled = next.isNotEmpty()) { task.run("pw") { api.call("POST", "/v1/auth/password", body("current" to current, "next" to next)); session.signOut(); nav.popBackStack("profile", false); nav.navigate("auth") } }; Muted(L("بعد التغيير بتسجّل دخول من جديد على كل الأجهزة.", "You will sign in again on every device after changing it."), 12)
        }
        Btn(S.logoutAll(), Icons.AutoMirrored.Rounded.Logout, Kind.Danger) { asking = true }
    }
    if (asking) Confirm(S.logoutAll(), L("رح تحتاج تسجّل دخول مرة ثانية.", "You will need to sign in again."), S.signOut(), { asking = false }) { task.run { session.signOut(true); nav.popBackStack("profile", false) } }
}

@Composable fun PrivacyScreen() {
    val session = LocalSession.current; val api = session.api; val nav = LocalNav.current; val context = LocalContext.current; val task = rememberTask(); val blocked = rememberLoad { api.get<Items<Blocked>>("/v1/safety/blocks").items }; var confirm by remember { mutableStateOf("") }; val u = session.me?.user ?: return
    Screen(S.privacy()) {
        Card { Toggle(S.aiPermission(), u.aiConsent) { on -> task.run { api.call("POST", "/v1/users/me/ai-consent", body("accept" to on)); session.reload() } }; Muted(S.aiConsentBody(), 12) }
        Card { ListItem(Icons.Rounded.Download, S.exportData()) { task.run { share(context, api.raw("GET", "/v1/users/me/export", null)) } }; Divider(); ListItem(Icons.Rounded.Description, S.terms()) { nav.navigate("legal") } }
        Card { H2(S.blockedUsers()); if (blocked.value.isNullOrEmpty()) Muted(S.nothingHere()); blocked.value?.forEach { b -> Between { Txt(b.name); Btn(L("إلغاء الحظر", "Unblock"), kind = Kind.Ghost, small = true) { task.run { api.call("DELETE", "/v1/safety/blocks/${b.id}"); blocked.reload() } } } } }
        Card(border = P.danger) { H2(S.deleteAccount()); Txt(S.deleteWarn(), 13); Field("DELETE", confirm, options = KeyboardOptions(KeyboardCapitalization.Characters, false)) { confirm = it }; ErrorBox(task.error); Btn(S.deleteAccount(), Icons.Rounded.Delete, Kind.Danger, busy = task.busy == "delete", enabled = confirm == "DELETE") { task.run("delete") { api.call("DELETE", "/v1/users/me", body("confirm" to confirm)); session.signOut(); nav.popBackStack("explore", false) } } }
    }
}

@Composable fun LegalScreen() = Screen(S.terms()) { S.legal.forEach { (title, text) -> Card { H2(title()); Txt(text()) } } }

// ---------------- Assistant ----------------
private class Turn(val mine: Boolean, val text: String, val cars: List<Car> = emptyList())
@Composable fun AssistantScreen() {
    val session = LocalSession.current; val api = session.api; val nav = LocalNav.current; val task = rememberTask(); val me = session.me ?: return SignInFirst(S.assistantTitle()); val turns = remember { mutableStateListOf<Turn>() }; var text by rememberSaveable { mutableStateOf("") }; val list = rememberLazyListState()
    // Permission first, before any message goes to an outside AI service.
    if (!me.user.aiConsent) return Page(Modifier.statusBarsPadding()) {
        Icon(Icons.Rounded.AutoAwesome, null, Modifier.padding(top = 40.dp).size(64.dp).align(Alignment.CenterHorizontally), P.primary); Txt(S.assistantTitle(), 22, HEAVY, center = true, modifier = Modifier.fillMaxWidth()); Card { Txt(S.aiConsentTitle(), weight = BOLD); Txt(S.aiConsentBody()) }; ErrorBox(task.error)
        Btn(S.allow(), Icons.Rounded.Check, busy = task.busy != null) { task.run { api.call("POST", "/v1/users/me/ai-consent", body("accept" to true)); session.reload() } }; Btn(S.notNow(), kind = Kind.Ghost) { nav.popBackStack("explore", false) }
    }
    val send = { said: String -> if (said.isNotBlank() && task.busy == null) { turns += Turn(true, said.trim()); text = ""; task.run { val r = api.post<AgentReply>("/v1/agent/chat", body("messages" to turns.takeLast(12).map { mapOf("role" to if (it.mine) "user" else "assistant", "content" to it.text.take(2000)) })); turns += Turn(false, r.reply, r.cars) } } }
    LaunchedEffect(turns.size) { if (turns.isNotEmpty()) list.animateScrollToItem(turns.size) }
    Column(Modifier.fillMaxSize().background(P.bg).statusBarsPadding().imePadding()) {
        Line(Modifier.padding(16.dp)) { Icon(Icons.Rounded.AutoAwesome, null, Modifier.size(30.dp), P.primary); Column { Txt(S.assistantTitle(), 18, HEAVY); Muted("AI · ${L("ممكن يغلط، تأكد من التفاصيل قبل الحجز", "May make mistakes. Check details before booking")}", 12) } }
        LazyColumn(Modifier.weight(1f).padding(horizontal = 16.dp), list, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Bubble(false, S.assistantHello()); if (turns.isEmpty()) S.suggestions().split("|").forEach { q -> Txt(q, 14, SEMI, P.primary, Modifier.clip(CircleShape).background(P.primarySoft).clickable { send(q) }.padding(horizontal = 14.dp, vertical = 10.dp)) } } }
            items(turns) { t -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { Bubble(t.mine, t.text); if (t.cars.isNotEmpty()) LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) { items(t.cars, { it.id }) { CarCard(it, Modifier.width(260.dp), 130) } } } }
            item { if (task.busy != null) Line { CircularProgressIndicator(Modifier.size(20.dp), P.primary, 2.dp); Muted(L("عم دوّرلك…", "Looking…"), 15) }; ErrorBox(task.error) }
        }
        Composer(text, L("مثلاً: معي 80 دينار ليومين بالعقبة", "e.g. 80 JOD for 2 days in Aqaba"), 2000, { text = it }) { send(text) }
    }
}
@Composable private fun Bubble(mine: Boolean, text: String) = Box(Modifier.fillMaxWidth(), if (mine) Alignment.CenterEnd else Alignment.CenterStart) { Box(Modifier.widthIn(max = 320.dp).clip(RoundedCornerShape(20.dp)).background(if (mine) P.ink else P.card).padding(14.dp)) { Said(text, color = if (mine) P.bg else P.text) } }
