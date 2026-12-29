package jo.mishwar.app.ui

import android.net.Uri
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.CompareArrows
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import jo.mishwar.app.core.*

/** The booking page with dates and plan already chosen. */
fun bookRoute(id: String, start: String, days: Int, plan: String = "standard") = "book/$id?start=${Uri.encode(start)}&days=$days&plan=$plan"

// ---------------- Cards the assistant can show ----------------
/** A ready booking: one tap opens the booking page; paying still needs the person. */
@Composable private fun OfferCard(o: Offer) {
    val nav = LocalNav.current; val shape = RoundedCornerShape(24.dp)
    Column(Modifier.tap { nav.navigate(bookRoute(o.carId, o.start, o.days, o.plan)) }.width(290.dp).clip(shape).background(P.card).border(1.dp, P.primary, shape)) {
        Box { CarHero(o.car, 130); Line(Modifier.padding(10.dp).clip(CircleShape).background(P.primary).padding(horizontal = 10.dp, vertical = 4.dp), 4) { Icon(Icons.Rounded.AutoAwesome, null, Modifier.size(13.dp), P.onPrimary); Txt(L("اختيار المساعد", "Assistant's pick"), 12, BOLD, P.onPrimary) } }
        Column(Modifier.padding(14.dp), Arrangement.spacedBy(6.dp)) {
            Txt("${o.car.title} ${o.car.year}", 17, HEAVY, max = 1); Txt(o.why, 13, color = P.muted, max = 2)
            Between {
                Column { Muted("${shortDay(o.start, lang)} · ${daysText(o.days)}", 12); Txt(money(o.total), 20, HEAVY) }
                Line(Modifier.clip(CircleShape).background(P.primary).heightIn(min = 44.dp).padding(horizontal = 18.dp), 6) { Txt(L("احجزها", "Book it"), 15, BOLD, P.onPrimary); Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, Modifier.size(16.dp), P.onPrimary) }
            }
        }
    }
}
/** Two or three cars side by side; the cheapest total and the best rating are marked. */
@Composable private fun CompareCard(cmp: Compare) {
    if (cmp.rows.isEmpty()) return
    val nav = LocalNav.current; val shape = RoundedCornerShape(24.dp); val cheapest = cmp.rows.minOf { it.total }; val best = cmp.rows.maxOf { it.rating }
    val lines: List<Triple<String, @Composable (CompareRow) -> String, (CompareRow) -> Boolean>> = listOf(
        Triple(L("المجموع", "Total"), { r -> money(r.total) }, { r -> r.total == cheapest }), Triple(L("التقييم", "Rating"), { r -> if (r.rating > 0) "★ ${r.rating} (${r.reviews})" else "—" }, { r -> r.rating > 0 && r.rating == best }),
        Triple(L("ركاب", "Seats"), { r -> "${r.seats}" }, { false }), Triple(L("كم باليوم", "km/day"), { r -> number(r.km_per_day) }, { false }), Triple(S.deposit(), { r -> money(r.deposit) }, { false }), Triple(L("الإلغاء", "Cancellation"), { r -> S[r.cancel_policy]() }, { false }))
    Column(Modifier.fillMaxWidth().clip(shape).background(P.card).border(1.dp, P.line, shape)) {
        Line(Modifier.fillMaxWidth().background(P.chip).padding(12.dp)) { Icon(Icons.AutoMirrored.Rounded.CompareArrows, null, Modifier.size(18.dp), P.text); Txt("${L("مقارنة", "Comparison")} · ${shortDay(cmp.dates.start, lang)}", weight = BOLD) }
        Column(Modifier.horizontalScroll(rememberScrollState())) {
            Row { Spacer(Modifier.width(104.dp)); cmp.rows.forEach { r -> Txt(r.name, 13, HEAVY, modifier = Modifier.clickable(role = Role.Button) { nav.navigate("car/${r.car_id}") }.width(128.dp).padding(10.dp), max = 2) } }
            lines.forEach { (label, value, wins) ->
                Box(Modifier.width((104 + 128 * cmp.rows.size).dp).height(1.dp).background(P.line))
                Row { Muted(label, 12, Modifier.width(104.dp).padding(10.dp)); cmp.rows.forEach { r -> val w = cmp.rows.size > 1 && wins(r); Txt(value(r) + if (w) " ✓" else "", 13, if (w) BOLD else SEMI, if (w) P.primary else P.text, Modifier.width(128.dp).padding(10.dp)) } }
            }
        }
    }
}
/** Distance, time, fuel by kind of car and a local tip. */
@OptIn(ExperimentalLayoutApi::class)
@Composable private fun PlanCard(p: Plan) = Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(Brush.linearGradient(listOf(Night.base, Color(0xFF3A3152), Color(0xFFA65A4E)))).padding(16.dp), Arrangement.spacedBy(12.dp)) {
    val white = Color.White; val soft = Color(0xD9FFFFFF)
    Line { Icon(Icons.Rounded.Map, null, Modifier.size(18.dp), white); Txt(L("خطة الطريق", "Road plan"), 13, BOLD, soft) }; Txt(if (lang == "ar") p.toAr.ifEmpty { p.to } else p.to, 24, HEAVY, white)
    Row(horizontalArrangement = Arrangement.spacedBy(18.dp)) { listOf(p.km to L("كم ذهاب وإياب تقريباً", "km round trip, approx."), p.hours to L("ساعة سواقة بكل اتجاه", "h driving each way")).forEach { (n, l) -> Column(Modifier.weight(1f, false)) { Txt(number(n), 20, HEAVY, white); Txt(l, 12, color = soft) } } }
    val fuels = p.fuel.filterKeys { it in p.types }; if (fuels.isNotEmpty()) Flow(6) { fuels.forEach { (t, v) -> Box(Modifier.clip(CircleShape).background(Color(0x1FFFFFFF)).padding(horizontal = 10.dp, vertical = 5.dp)) { Txt("${typeName(t)} · ⛽ ${money(v)}", 12, SEMI, white) } } }
    p.tip?.let { Txt("💡 ${it.of(lang)}", 13, color = white) }; Txt(L("المسافة والبنزين تقديرات للتخطيط.", "Distance and fuel are planning estimates."), 11, color = soft)
}
@Composable private fun NoteChip(icon: ImageVector, text: String) = Line(Modifier.clip(CircleShape).background(P.goldSoft).padding(horizontal = 12.dp, vertical = 6.dp), 6) { Icon(icon, null, Modifier.size(14.dp), P.gold); Txt(text, 13, SEMI, P.gold) }
@Composable private fun TypingDots() {
    val v by rememberInfiniteTransition(label = "dots").animateFloat(0f, 3f, infiniteRepeatable(tween(1100, easing = LinearEasing)), label = "dot")
    Line(Modifier.clip(RoundedCornerShape(24.dp)).background(P.card).border(1.dp, P.line, RoundedCornerShape(24.dp)).padding(16.dp), 6) { repeat(3) { i -> Box(Modifier.size(8.dp).graphicsLayer { alpha = if (v.toInt() == i) 1f else 0.3f }.clip(CircleShape).background(P.primary)) } }
}
@Composable fun alertText(a: PriceAlert) = listOfNotNull(a.type?.let { typeName(it) }, a.minSeats?.let { "$it+ ${S.seats()}" }, a.city?.let { cityName(it) }, a.maxDay?.let { "≤ ${money(it)}${S.perDay()}" }).joinToString(" · ")
@Composable private fun memoryText(m: Memory) = listOfNotNull(m.family_size?.let { L("$it أشخاص", "$it people") }, m.budget_per_day?.let { "${money(it)}${S.perDay()}" }, m.home_city?.let { cityName(it) }, *m.preferred_types.map { typeName(it) }.toTypedArray(), m.transmission?.let { S[it]() }, m.notes).joinToString(" · ")

// ---------------- The chat ----------------
private class Turn(val mine: Boolean, val text: String, val reply: AgentReply? = null)
@Composable private fun Spark(size: Int) = Box(Modifier.size(size.dp).clip(CircleShape).background(Brush.linearGradient(listOf(P.primary, Color(0xFF10382D)))), Alignment.Center) { Icon(Icons.Rounded.AutoAwesome, null, Modifier.size((size * 0.44).dp), Color.White) }

@Composable fun AssistantScreen() {
    val session = LocalSession.current; val api = session.api; val nav = LocalNav.current; val task = rememberTask(); val space = LocalTabSpace.current
    val me = session.me ?: return SignInFirst(S.assistantTitle(), L("احكيله ميزانيتك ووين رايح، وهو بلاقيلك السيارة.", "Say your budget and where you are going; it finds the car."), "electric")
    val turns = remember { mutableStateListOf<Turn>() }; var text by rememberSaveable { mutableStateOf("") }; val list = rememberLazyListState(); var memory by remember { mutableStateOf(Memory()) }; var showMemory by remember { mutableStateOf(false) }
    // Permission first, before any message goes to an outside AI service.
    if (!me.user.aiConsent) return Page(Modifier.statusBarsPadding()) {
        Box(Modifier.fillMaxWidth().padding(top = 60.dp), Alignment.Center) { Spark(84) }; Txt(S.assistantTitle(), 28, HEAVY, center = true, modifier = Modifier.fillMaxWidth()); Card { Txt(S.aiConsentTitle(), weight = BOLD); Txt(S.aiConsentBody()) }; ErrorBox(task.error)
        Btn(S.allow(), Icons.Rounded.Check, busy = task.busy != null) { task.run { api.call("POST", "/v1/users/me/ai-consent", body("accept" to true)); session.reload() } }; Btn(S.notNow(), kind = Kind.Ghost) { nav.popBackStack("explore", false) }
    }
    val remind: suspend () -> Unit = { try { memory = api.get<AgentStatus>("/v1/agent/status").memory } catch (_: ApiError) {} } // only decides whether the bookmark shows
    LaunchedEffect(Unit) { remind() }
    val send = { said: String -> if (said.isNotBlank() && task.busy == null) { turns += Turn(true, said.trim()); text = ""; task.run {
        val r = api.post<AgentReply>("/v1/agent/chat", body("messages" to turns.takeLast(12).map { mapOf("role" to if (it.mine) "user" else "assistant", "content" to it.text.take(2000)) })); turns += Turn(false, r.reply, r); if (r.remembered) remind()
    } } }
    LaunchedEffect(turns.size) { if (turns.isNotEmpty()) list.animateScrollToItem(turns.size) }
    val typing = WindowInsets.ime.asPaddingValues().calculateBottomPadding() > 0.dp; val known = memoryText(memory)
    Column(Modifier.fillMaxSize().background(P.bg).statusBarsPadding().imePadding()) {
        Line(Modifier.padding(horizontal = 20.dp, vertical = 14.dp), 12) {
            Spark(46); Column(Modifier.weight(1f)) { Txt(S.assistantTitle(), 20, HEAVY); Muted(L("ممكن يغلط، تأكد من التفاصيل قبل الحجز", "May make mistakes. Check details before booking")) }
            if (known.isNotEmpty()) IconButton({ showMemory = !showMemory }, Modifier.clip(CircleShape).background(P.goldSoft)) { Icon(Icons.Rounded.Bookmark, L("شو بتذكر المساعد", "What the assistant remembers"), Modifier.size(20.dp), P.gold) }
        }
        if (showMemory && known.isNotEmpty()) Card(Modifier.padding(horizontal = 16.dp).padding(bottom = 8.dp)) { Txt(L("المساعد متذكر عنك", "The assistant remembers"), weight = BOLD); Muted(known, 14); Btn(L("امسح الذاكرة", "Clear memory"), Icons.Rounded.Delete, Kind.Ghost, small = true) { task.run("memory") { api.call("DELETE", "/v1/agent/memory"); memory = Memory(); showMemory = false } } }
        LazyColumn(Modifier.weight(1f), list, PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item { Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { Bubble(false, S.assistantHello()); if (turns.isEmpty()) S.suggestions().split("|").forEach { q -> Txt(q, 15, SEMI, P.primary, Modifier.clip(CircleShape).background(P.card).border(1.dp, P.line, CircleShape).clickable(role = Role.Button) { send(q) }.padding(horizontal = 18.dp, vertical = 11.dp)) } } }
            items(turns) { t -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Bubble(t.mine, t.text); t.reply?.let { Answer(it) }
            } }
            item { if (task.busy == "x") TypingDots(); ErrorBox(task.error) }
        }
        Box(Modifier.padding(bottom = if (typing) 4.dp else space - 8.dp)) { Composer(text, L("مثلاً: معي 80 دينار ليومين بالعقبة", "e.g. 80 JOD for 2 days in Aqaba"), 2000, { text = it }) { send(text) } }
    }
}
/** What came with an answer: a road plan, a comparison, ready bookings, or a note. */
@Composable private fun Answer(r: AgentReply) {
    r.plan?.let { Rise { PlanCard(it) } }; r.compare?.let { Rise(1) { CompareCard(it) } }
    if (r.offers.isNotEmpty() || r.cars.isNotEmpty()) Rise(2) { Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(12.dp)) { r.offers.forEach { OfferCard(it) }; r.cars.forEach { CarCard(it, Modifier.width(272.dp), 160) } } }
    r.alert?.let { NoteChip(Icons.Rounded.Notifications, "${L("تنبيه مفعّل", "Alert on")}: ${alertText(it)}") }; if (r.remembered) NoteChip(Icons.Rounded.Bookmark, L("حفظت تفضيلاتك", "Saved your preferences"))
}
@Composable private fun Bubble(mine: Boolean, text: String) = Box(Modifier.fillMaxWidth(), if (mine) Alignment.CenterEnd else Alignment.CenterStart) { val shape = RoundedCornerShape(24.dp); Box(Modifier.widthIn(max = 320.dp).clip(shape).background(if (mine) P.ink else P.card).then(if (mine) Modifier else Modifier.border(1.dp, P.line, shape)).padding(14.dp)) { Said(text, color = if (mine) P.bg else P.text) } }

// ---------------- Price alerts ----------------
@Composable fun AlertsScreen() {
    val api = LocalSession.current.api; val task = rememberTask(); val data = rememberLoad { api.get<Items<PriceAlert>>("/v1/alerts").items }; var city by rememberSaveable { mutableStateOf<String?>(null) }; var type by rememberSaveable { mutableStateOf<String?>(null) }; var max by rememberSaveable { mutableStateOf("") }
    LoadedScreen(L("تنبيهات الأسعار", "Price alerts"), data) { items ->
        Muted(L("بنخبرك أول ما تنزل سيارة على ذوقك أو ينزل سعرها. أو احكي للمساعد: نبهني…", "We tell you as soon as a car you want is listed or gets cheaper. Or tell the assistant: alert me…"), 15)
        items.forEach { a -> Card { Line(gap = 12) {
            Box(Modifier.size(42.dp).clip(CircleShape).background(P.goldSoft), Alignment.Center) { Icon(Icons.Rounded.Notifications, null, Modifier.size(20.dp), P.gold) }; Txt(alertText(a), weight = SEMI, modifier = Modifier.weight(1f))
            IconButton({ task.run("del") { api.call("DELETE", "/v1/alerts/${a.id}"); data.reload() } }) { Icon(Icons.Rounded.Delete, L("احذف التنبيه", "Delete alert"), tint = P.muted) }
        } } }
        if (items.isEmpty()) Muted(L("ما في تنبيهات لسا.", "No alerts yet."), 14, Modifier.fillMaxWidth(), true)
        Card {
            H2(L("تنبيه جديد", "New alert")); Txt(L("المدينة", "City"), 13, SEMI, P.muted); Flow { CITIES.forEach { c -> Chip(cityName(c), city == c) { city = if (city == c) null else c } } }
            Txt(S.type(), 13, SEMI, P.muted); Flow { TYPES.forEach { t -> Chip(typeName(t), type == t) { type = if (type == t) null else t } } }
            Field(L("أعلى سعر لليوم (د.أ)", "Max price per day (JOD)"), max, placeholder = "35", type = androidx.compose.ui.text.input.KeyboardType.Decimal, max = 6) { v -> max = v.filter { it.isDigit() || it == '.' } }; ErrorBox(task.error)
            Btn(L("فعّل التنبيه", "Turn on alert"), Icons.Rounded.Notifications, busy = task.busy == "add", enabled = city != null || type != null || (max.toDoubleOrNull() ?: 0.0) > 0) { task.run("add") { api.call("POST", "/v1/alerts", body("city" to city, "type" to type, "maxDay" to max.toDoubleOrNull())); city = null; type = null; max = ""; data.reload() } }
        }
    }
}

/** Names the photographers of the demo photos and links each photo and licence, as the licences ask. */
@Composable fun CreditsScreen() { val context = androidx.compose.ui.platform.LocalContext.current; Screen(L("حقوق الصور", "Photo credits")) {
    Muted(L("صور السيارات التجريبية من Wikimedia Commons، برخص بتسمح باستخدامها. قصّيناها أو وسّعنا أطرافها، وعدّلنا إضاءتها، وأخفينا أرقام اللوحات.", "The demo car photos come from Wikimedia Commons under licences that allow reuse. We cropped or slightly extended them, adjusted the light and hid number plates."), 15)
    S.credits.forEach { p -> Card { Txt(p.car, 17, BOLD); Txt(p.creator, 14); Muted(p.title); Flow { Btn(L("الصورة الأصلية", "Original photo"), Icons.Rounded.Image, Kind.Ghost, small = true) { open(context, p.page) }; Btn(p.license, Icons.Rounded.Description, Kind.Ghost, small = true) { open(context, p.licenseUrl) } } } }
} }
