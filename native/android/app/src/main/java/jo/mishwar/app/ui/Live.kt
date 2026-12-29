package jo.mishwar.app.ui

import android.Manifest
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import coil3.compose.AsyncImage
import jo.mishwar.app.core.*
import kotlinx.coroutines.delay

// ---------------- The top of a trip ----------------
/** The car, and where the trip stands in four steps. */
@Composable fun TripHero(b: Booking) {
    val at = if (b.status == "approved") 0 else listOf("pending", "confirmed", "active", "completed").indexOf(b.status); val off = at < 0
    val steps = listOf(L("الطلب", "Request"), L("مؤكدة", "Confirmed"), L("عالطريق", "On the road"), L("رجعت", "Returned"))
    Column(Modifier.clip(RoundedCornerShape(32.dp)).background(Night.base)) {
        Box {
            CarHero(b.car, 200); Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(28.dp).background(Brush.verticalGradient(listOf(Color.Transparent, Night.base))))
            Box(Modifier.padding(14.dp).clip(CircleShape).background(P.card)) { StatusPill(b.status) }
        }
        Column(Modifier.padding(start = 20.dp, end = 20.dp, top = 6.dp, bottom = 20.dp), Arrangement.spacedBy(14.dp)) {
            Column { Txt(b.car.title, 26, HEAVY, Color.White, max = 1); Txt(if (off) L("الرحلة مش شغّالة", "This trip is not going ahead") else "${daysText(b.days)} · ${date(b.startAt)}\n${L("بترجع", "back")} ${date(b.endAt)}", 13, color = Night.muted) }
            if (!off) {
                Line(gap = 6) { repeat(4) { i -> Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(if (i <= at) Night.mint else Color(0x24FFFFFF))) } }
                Between { steps.forEachIndexed { i, x -> Txt(x, 12, if (i == at) BOLD else SEMI, if (i == at) Color.White else Color(0x99FFFFFF)) } }
            }
            b.deliveryAddress?.let { Line { Icon(Icons.Rounded.LocationOn, null, Modifier.size(16.dp), Night.amber); Txt(it, 14, color = Color.White) } }
        }
    }
}
class Quick(val icon: ImageVector, val label: String, val danger: Boolean = false, val onClick: () -> Unit)
/** Round shortcuts: what a person reaches for during a trip. */
@Composable fun QuickActions(items: List<Quick>) = Row(Modifier.fillMaxWidth(), Arrangement.SpaceAround) {
    items.forEach { a -> Column(Modifier.tap(a.label, a.onClick).widthIn(min = 64.dp), Arrangement.spacedBy(6.dp), Alignment.CenterHorizontally) {
        Box(Modifier.size(54.dp).clip(CircleShape).background(if (a.danger) P.dangerSoft else P.card).border(1.dp, if (a.danger) Color.Transparent else P.line, CircleShape), Alignment.Center) { Icon(a.icon, null, Modifier.size(22.dp), if (a.danger) P.danger else P.text) }
        Txt(a.label, 12, SEMI, if (a.danger) P.danger else P.text)
    } }
}
/** One clear next step, with its single main button. */
@Composable fun NextStep(icon: ImageVector, title: String, text: String, action: String? = null, onClick: () -> Unit = {}) = Card(color = P.primarySoft, border = P.primary.copy(alpha = 0.2f)) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) { Box(Modifier.size(42.dp).clip(CircleShape).background(P.primary), Alignment.Center) { Icon(icon, null, Modifier.size(20.dp), P.onPrimary) }; Column(Modifier.weight(1f)) { Txt(title, 17, HEAVY); Muted(text, 14) } }
    if (action != null) Btn(action, onClick = onClick)
}
/** Stays closed until tapped, so the trip page shows the essentials first. */
@Composable fun Fold(title: String, icon: ImageVector, content: @Composable ColumnScope.() -> Unit) {
    var open by rememberSaveable(title) { mutableStateOf(false) }; val shape = RoundedCornerShape(24.dp)
    Column(Modifier.fillMaxWidth().clip(shape).background(P.card).border(1.dp, P.line, shape)) {
        Line(Modifier.fillMaxWidth().clickable(role = Role.Button) { open = !open }.heightIn(min = 56.dp).padding(16.dp), 12) { Icon(icon, null, Modifier.size(20.dp), P.primary); Txt(title, 16, BOLD, modifier = Modifier.weight(1f)); Icon(if (open) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore, null, tint = P.muted) }
        AnimatedVisibility(open) { Column(Modifier.padding(start = 16.dp, end = 16.dp, bottom = 16.dp), Arrangement.spacedBy(10.dp), content = content) }
    }
}

// ---------------- Live trip sharing ----------------
/** A link that shows family where the trip is, until it ends. The place is sent only while this screen is open. */
@Composable fun SharePanel(b: Booking, onUpdate: (Booking) -> Unit) {
    if (b.role != "guest" || b.status !in listOf("confirmed", "active")) return
    val api = LocalSession.current.api; val context = LocalContext.current; val owner = LocalLifecycleOwner.current; val task = rememberTask(); var link by remember { mutableStateOf<String?>(null) }; val on = b.sharing != null; val path = "/v1/bookings/${b.id}"
    val say = L("تابع مشواري مباشرة 🚗", "Follow my trip live 🚗")
    LaunchedEffect(on, b.status, b.id) {
        if (on && b.status == "active") owner.repeatOnLifecycle(Lifecycle.State.RESUMED) { while (true) { position(context)?.let { p -> try { api.call("POST", "$path/location", body("lat" to p.lat, "lng" to p.lng)) } catch (_: ApiError) {} }; delay(60_000) } } // a missed minute is fine: the next one follows
    }
    val start = { task.run { val r = api.post<ShareAnswer>("$path/share"); link = r.url; onUpdate(r.booking); share(context, "$say ${r.url}") } }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { start() } // the link also works without a place
    val begin = { if (hasLocation(context)) start() else ask.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }
    Card(color = if (on) P.primarySoft else P.card) {
        Line(gap = 12) {
            Box(Modifier.size(44.dp).clip(CircleShape).background(if (on) P.primary else P.chip), Alignment.Center) { Icon(Icons.Rounded.Sensors, null, Modifier.size(22.dp), if (on) P.onPrimary else P.text) }
            Column(Modifier.weight(1f)) {
                Txt(if (on) L("أهلك بتابعوا رحلتك", "Family can follow your trip") else L("شارك رحلتك مباشرة", "Share your trip live"), weight = BOLD)
                Muted(b.sharing?.let { "${L("الرابط بيوقف لحاله", "The link stops by itself")}: ${date(it.until)}" } ?: L("رابط بيوري مكانك وقت الرحلة بس، بدون رقمك أو لوحة السيارة.", "A link that shows where you are during the trip only: no phone number, no plate."))
            }
        }
        link?.let { SelectionContainer { Txt("\u200E$it", 12) } }; ErrorBox(task.error)
        if (on) Line { Btn(L("ابعت رابط جديد", "Send a new link"), Icons.Rounded.Share, Kind.Dark, Modifier.weight(1f), small = true, busy = task.busy == "x", onClick = begin); Btn(L("وقّف", "Stop"), kind = Kind.Ghost, small = true) { task.run("stop") { val x = api.json.decodeFromString<BookingBox>(api.call("DELETE", "$path/share")); link = null; onUpdate(x.booking) } } }
        else Btn(L("ابدأ المشاركة", "Start sharing"), Icons.Rounded.Share, Kind.Ghost, busy = task.busy != null, onClick = begin)
    }
}

// ---------------- Damage check ----------------
/** After return: compares pick-up and return photos. Advice only; charges still go through the usual request. */
@Composable fun DamagePanel(b: Booking, onUpdate: (Booking) -> Unit) {
    val d = b.damageCheck; if (!b.canDamageCheck && d == null) return
    val api = LocalSession.current.api; val task = rememberTask(); val before = b.inspections.find { it.phase == "checkin" }; val after = b.inspections.findLast { it.phase == "checkout" }; val ar = lang == "ar"
    Card(color = when (d?.verdict) { null -> P.card; "clear" -> P.primarySoft; "damage" -> P.dangerSoft; else -> P.goldSoft }) {
        Line(gap = 10) { Icon(Icons.Rounded.CenterFocusStrong, null, Modifier.size(24.dp), P.text); H2(when (d?.verdict) { null -> L("فحص الأضرار بالذكاء الاصطناعي", "AI damage check"); "clear" -> L("ما في أضرار جديدة ✓", "No new damage ✓"); "damage" -> L("في علامات جديدة محتملة", "Possible new marks"); "unclear" -> L("الصور مش واضحة كفاية", "Photos not clear enough"); else -> L("قارن الصور بنفسك", "Compare the photos yourself") }) }
        if (d != null) Txt(if (ar) d.summary_ar else d.summary_en) else Muted(L("بيقارن صور الاستلام والتسليم وبيحكيلك إذا في خدش أو ضربة جديدة. نصيحة بس، وما بينخصم إشي منه.", "Compares pick-up and return photos and points out new scratches or dents. Advice only; nothing is charged from it."), 14)
        d?.new_damage?.forEach { x -> Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            val (bg, fg) = when (x.severity) { "major" -> P.danger to P.card; "moderate" -> P.gold to P.card; else -> P.chip to P.text }
            Box(Modifier.clip(CircleShape).background(bg).padding(horizontal = 10.dp, vertical = 3.dp)) { Txt(when (x.severity) { "major" -> L("كبير", "Major"); "moderate" -> L("متوسط", "Moderate"); else -> L("خفيف", "Minor") }, 12, BOLD, fg) }
            Column(Modifier.weight(1f)) { Txt(x.area, weight = BOLD); Muted(if (ar) x.description_ar else x.description_en) }
        } }
        if (before != null && after != null) Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(10.dp)) {
            before.photos.take(4).forEachIndexed { i, p -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Line(gap = 4) { listOfNotNull(p.url to L("صورة الاستلام", "Pick-up photo"), after.photos.getOrNull(i)?.let { it.url to L("صورة التسليم", "Return photo") }).forEach { (url, label) -> AsyncImage(url, label, Modifier.size(84.dp, 64.dp).clip(RoundedCornerShape(10.dp)), contentScale = ContentScale.Crop) } }
                Muted(L("قبل · بعد", "Before · After"), 11)
            } }
        }
        ErrorBox(task.error)
        if (b.canDamageCheck) Btn(if (d != null) L("افحص مرة ثانية", "Check again") else L("افحص الآن", "Check now"), Icons.Rounded.AutoAwesome, if (d != null) Kind.Ghost else Kind.Primary, busy = task.busy != null) { task.run { onUpdate(api.post<BookingBox>("/v1/bookings/${b.id}/damage-check").booking) } }
    }
}
