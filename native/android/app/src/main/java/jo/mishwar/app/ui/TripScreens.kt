package jo.mishwar.app.ui

import android.Manifest
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Chat
import androidx.compose.material.icons.automirrored.rounded.Login
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.Cancel
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Navigation
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.PhotoCamera
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import androidx.fragment.app.FragmentActivity
import coil3.compose.AsyncImage
import jo.mishwar.app.core.*
import java.io.File
import java.time.Instant
import java.util.UUID
import kotlinx.coroutines.delay

@Composable fun SignInFirst(title: String) {
    val nav = LocalNav.current
    Page(Modifier.statusBarsPadding()) { H1(title); Empty(S.signInNeeded(), Icons.Rounded.Lock); Btn(S.signIn()) { nav.navigate("auth") } }
}

@Composable fun TripsScreen() {
    val session = LocalSession.current; val nav = LocalNav.current; if (session.me == null) return SignInFirst(S.trips())
    var side by rememberSaveable { mutableStateOf("guest") }; val data = rememberLoad(side) { session.api.get<Items<Booking>>("/v1/bookings?as=$side").items }
    Page(Modifier.statusBarsPadding()) {
        H1(S.trips()); Line { Chip(S.asRenter(), side == "guest") { side = "guest" }; Chip(S.asHost(), side == "host") { side = "host" } }
        ErrorBox(data.error); if (data.value?.isEmpty() == true) Empty(S.noTrips()); if (data.value == null && data.error == null) Spinner()
        data.value?.forEach { b ->
            Line(Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(P.card).clickable { nav.navigate("trip/${b.id}") }, 12) {
                Box(Modifier.width(110.dp)) { CarHero(b.car, 116) }
                Column(Modifier.weight(1f).padding(end = 12.dp), Arrangement.spacedBy(4.dp)) { Txt(b.car.title, weight = BOLD, max = 1); Muted(date(b.startAt), 12); Between { StatusPill(b.status); Txt(money(b.price.total), weight = BOLD) }; Muted(b.other.name, 12) }
            }
        }
    }
}

@Composable fun TripScreen(id: String) {
    val session = LocalSession.current; val api = session.api; val nav = LocalNav.current; val context = LocalContext.current; val activity = LocalActivity.current as? FragmentActivity; val task = rememberTask()
    val data = rememberLoad(id) { api.get<BookingBox>("/v1/bookings/$id").booking }
    var contract by remember { mutableStateOf<Contract?>(null) }; var signature by rememberSaveable { mutableStateOf("") }; var sos by remember { mutableStateOf(false) }; var told by remember { mutableStateOf(false) }; var cancelling by remember { mutableStateOf(false) }
    val payKey = rememberSaveable { UUID.randomUUID().toString() } // the same key on a retry, so the card is charged once
    LaunchedEffect(data.value?.status) { val b = data.value; if (b?.status == "approved" && b.role == "guest") try { contract = api.get("/v1/bookings/$id/contract") } catch (e: ApiError) { task.error = e.message } }
    val act = { name: String, path: String, payload: kotlinx.serialization.json.JsonObject, headers: Map<String, String> -> task.run(name) { data.value = api.post<BookingBox>("/v1/bookings/$id$path", payload, headers).booking } }
    val report = { kind: String -> task.run("sos") { val p = position(context); api.call("POST", "/v1/bookings/$id/incident", body("kind" to kind, "lat" to p?.lat, "lng" to p?.lng)); sos = false; told = true } }
    var wanted by remember { mutableStateOf("sos") }; val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { report(wanted) } // reported either way
    val l = lang; val payTitle = S.pay()

    LoadedScreen(data.value?.car?.title ?: "", data) { b ->
        val host = b.role == "host"; val upcoming = b.status == "confirmed" || b.status == "active"; val update = { x: Booking -> data.value = x }
        Column(Modifier.clip(RoundedCornerShape(20.dp)).background(P.card)) {
            CarHero(b.car, 150)
            Column(Modifier.padding(14.dp), Arrangement.spacedBy(8.dp)) {
                Between { StatusPill(b.status); Muted("#${b.id.take(8)}", 12) }
                Line { Icon(Icons.AutoMirrored.Rounded.Login, null, Modifier.size(16.dp), P.primary); Txt(date(b.startAt), weight = SEMI) }; Line { Icon(Icons.AutoMirrored.Rounded.Logout, null, Modifier.size(16.dp), P.danger); Txt(date(b.endAt), weight = SEMI) }
                b.deliveryAddress?.let { Line { Icon(Icons.Rounded.LocationOn, null, Modifier.size(16.dp), P.muted); Txt(it) } }
            }
        }
        Card {
            Muted(if (host) S.asRenter() else S.hostedBy(), 12)
            Between { Txt(b.other.name, 17, BOLD, modifier = Modifier.clickable { nav.navigate("user/${b.other.id}") }); b.other.phone?.let { p -> Btn("\u200E$p", Icons.Rounded.Call, Kind.Ghost, small = true) { open(context, "tel:$p") } } }
            if (b.other.verified) Badges(listOf("verified"))
            Btn(S.chat(), Icons.AutoMirrored.Rounded.Chat, Kind.Dark) { nav.navigate("chat/$id") }
        }
        if (host && b.risk != null && b.status == "pending") Card(color = if (b.risk.score >= 50) P.goldSoft else P.primarySoft) { Txt("${L("مؤشر الثقة", "Trust check")}: ${100 - b.risk.score}/100", weight = BOLD); if (b.risk.flags.isNotEmpty()) Muted(b.risk.flags.joinToString(" · ")) }
        ErrorBox(task.error)
        if (host && b.status == "pending") Line {
            Btn(S.accept(), Icons.Rounded.Check, modifier = Modifier.weight(1f), busy = task.busy == "yes") { act("yes", "/respond", body("accept" to true), emptyMap()) }
            Btn(S.decline(), kind = Kind.Ghost, modifier = Modifier.weight(1f), busy = task.busy == "no") { act("no", "/respond", body("accept" to false), emptyMap()) }
        }
        if (!host && b.status == "pending") Card { Txt(L("⏳ أرسلنا طلبك للمالك. عادة بيرد خلال ساعات. ما رح ينخصم إشي هلأ.", "⏳ Request sent. Owners usually reply within hours. You have not been charged.")) }
        val text = contract
        if (!host && b.status == "approved" && text != null) Card {
            H2(S.contract())
            Box(Modifier.heightIn(max = 230.dp).clip(RoundedCornerShape(12.dp)).background(P.chip).verticalScroll(rememberScrollState()).padding(10.dp)) { Txt(contractView(text.text), 12, style = TextStyle(fontFamily = FontFamily.Monospace, textDirection = androidx.compose.ui.text.style.TextDirection.Ltr, textAlign = androidx.compose.ui.text.style.TextAlign.Left)) }
            Muted("SHA-256: ${text.hash.take(24)}…", 11)
            Field(S.signature(), signature, hint = S.signHint(), placeholder = session.me?.user?.name, options = KeyboardOptions(KeyboardCapitalization.Words), max = 80) { signature = it }
            Pair(S.total(), money(b.price.total), true); Muted("+ ${S.deposit()} ${money(b.price.deposit)} (${S.depositHint()})", 12)
            Btn("${S.pay()} · ${money(b.price.total)}", Icons.Rounded.Lock, busy = task.busy == "pay", enabled = signature.trim().length >= 2) {
                task.run("pay") {
                    if (activity != null && canAuthenticate(activity) && !authenticate(activity, "$payTitle ${money(b.price.total, l)}")) throw ApiError(0, if (l == "ar") "لم يتم التأكيد" else "Not confirmed")
                    data.value = api.post<BookingBox>("/v1/bookings/$id/pay", body("signature" to signature.trim(), "contractHash" to text.hash, "acceptTerms" to true), mapOf("Idempotency-Key" to payKey)).booking
                }
            }
        }
        if (upcoming && b.deliveryAddress == null) b.pickup?.let { p -> Btn(L("الاتجاهات لمكان الاستلام", "Directions to pick-up"), Icons.Rounded.Navigation, Kind.Ghost) { open(context, "https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}") } }
        if (b.status == "confirmed") Btn(S.checkin(), Icons.Rounded.PhotoCamera) { nav.navigate("inspection/$id/checkin") }
        if (b.status == "active") Btn(S.checkout(), Icons.Rounded.Flag) { nav.navigate("inspection/$id/checkout") }
        if (upcoming) Btn(S.sos(), Icons.Rounded.Warning, Kind.Danger) { sos = !sos }
        if (sos) Card(color = P.dangerSoft) {
            Txt(S.emergency(), weight = BOLD)
            Flow { listOf("sos", "accident", "breakdown", "theft").forEach { k -> Chip(if (k == "sos") "SOS" else S[k]()) { wanted = k; if (hasLocation(context)) report(k) else ask.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) } } }
            Btn("911", Icons.Rounded.Call, Kind.Danger) { open(context, "tel:911") }
        }
        ChangePanel(b, update); DriversPanel(b, update); ChargesPanel(b, update)
        if (b.canReview) Btn(S.leaveReview(), Icons.Rounded.Star, Kind.Gold) { nav.navigate("review/$id") }
        Card {
            val p = b.price
            Pair("${money(p.subtotal / b.days)} × ${b.days}", money(p.subtotal)); if (p.discount > 0) Pair(S.discount(), "-${money(p.discount)}"); Pair(S.serviceFee(), money(p.serviceFee)); Pair("${S.insuranceFee()} (${S[p.insurancePlan]()})", money(p.insuranceFee))
            if (p.deliveryFee > 0) Pair(S.deliveryFee(), money(p.deliveryFee)); p.extras.forEach { Pair(it.label.of(lang), money(it.amount)) }
            if (p.promoDiscount > 0) Pair(p.promoCode ?: "", "-${money(p.promoDiscount)}"); if (p.creditUsed > 0) Pair(L("رصيد", "Credit"), "-${money(p.creditUsed)}")
            Divider(); Pair(S.total(), money(p.total), true); if (host) Pair(L("أرباحك الصافية", "You earn"), money(b.hostEarns), true); b.refundAmount?.let { Pair(S.refund(), money(it)) }
            if (b.contractSigned) Muted("✍️ ${S.contract()} · ${b.contractHash?.take(16)}…", 11)
        }
        b.inspections.forEach { i -> Card {
            Between { Txt(if (i.phase == "checkin") S.checkin() else S.checkout(), weight = BOLD); Muted(date(i.created_at), 12) }; Muted("${S.odometer()}: ${i.odometer} · ${S.fuelLevel()}: ${i.fuel_level}%")
            Line(Modifier.horizontalScroll(rememberScrollState()), 6) { i.photos.forEach { AsyncImage(it.url, null, Modifier.size(90.dp, 70.dp).clip(RoundedCornerShape(8.dp)), contentScale = ContentScale.Crop) } }
            Muted("🔐 ${i.chain_hash.take(20)}…", 11)
        } }
        if (b.status in listOf("pending", "approved", "confirmed")) Btn(S.cancelTrip(), Icons.Rounded.Cancel, Kind.Ghost, busy = task.busy == "cancel") { cancelling = true }
    }
    if (cancelling) Confirm(S.cancelTrip(), L("متأكد؟ المبلغ المسترد حسب سياسة الإلغاء.", "Are you sure? Refund follows the cancellation policy."), S.cancelTrip(), { cancelling = false }) { act("cancel", "/cancel", body(), emptyMap()) }
    if (told) Notice("🚨 ${S.emergency()}") { told = false }
}

// ---------------- Trip changes, drivers and after-trip charges ----------------
@Composable private fun diffText(d: Double) = if (d > 0) "+${money(d)}" else if (d < 0) L("يرجعلك ${money(-d)}", "${money(-d)} back") else L("بدون فرق", "No difference")

@Composable private fun ChangePanel(b: Booking, onUpdate: (Booking) -> Unit) {
    val api = LocalSession.current.api; val task = rememberTask(); var open by remember { mutableStateOf(false) }; var days by remember(b.endAt) { mutableIntStateOf(b.days) }; var preview by remember { mutableStateOf<ChangePreview?>(null) }; var problem by remember { mutableStateOf<String?>(null) }
    val end = Instant.parse(b.startAt).plusSeconds(days * 86400L).toString(); val path = "/v1/bookings/${b.id}/changes"
    LaunchedEffect(open, days, b.endAt) { preview = null; problem = null; if (open && days != b.days) try { preview = api.post("$path/preview", body("end" to end)) } catch (e: ApiError) { problem = e.message } }
    val pending = b.changes.find { it.status == "pending" }
    if (pending != null) return Card(color = P.goldSoft) {
        H2(L("طلب تعديل الرحلة", "Trip change request")); Txt("${date(pending.newStart)}\n${date(pending.newEnd)}"); Txt(if (b.role == "host") money(pending.newTotal) else diffText(pending.diff), weight = BOLD)
        if (b.role == "host") Line {
            Btn(L("موافقة", "Approve"), Icons.Rounded.Check, small = true, busy = task.busy == "yes") { task.run("yes") { onUpdate(api.post<BookingBox>("$path/${pending.id}/respond", body("accept" to true)).booking) } }
            Btn(L("رفض", "Decline"), kind = Kind.Ghost, small = true, busy = task.busy == "no") { task.run("no") { onUpdate(api.post<BookingBox>("$path/${pending.id}/respond", body("accept" to false)).booking) } }
        } else Muted(L("بانتظار موافقة المالك. ما بينخصم إشي قبل الموافقة.", "Waiting for the owner. Nothing is charged until they approve."))
        ErrorBox(task.error)
    }
    if (b.role != "guest" || b.status !in listOf("confirmed", "active")) return
    if (!open) return Btn(L("تمديد أو تقصير الرحلة", "Extend or shorten the trip"), Icons.Rounded.CalendarMonth, Kind.Ghost) { open = true }
    Card {
        H2(L("تمديد أو تقصير الرحلة", "Extend or shorten the trip")); DayStepper(days) { days = it }; Muted("${L("التسليم الجديد", "New return")}: ${date(end)}"); preview?.let { Pair(L("الفرق", "Difference"), diffText(it.diff), true) }
        if (b.status == "active" && days < b.days) Muted(L("التسليم بدري خلال الرحلة مسموح بس بدون استرداد.", "Returning early during a trip is allowed but not refunded."))
        ErrorBox(problem ?: task.error)
        Line { Btn(L("إرسال للمالك", "Send to the owner"), small = true, busy = task.busy != null, enabled = preview != null) { task.run { onUpdate(api.post<BookingBox>(path, body("end" to end)).booking); open = false } }; Btn(L("إغلاق", "Close"), kind = Kind.Ghost, small = true) { open = false } }
    }
}

@Composable private fun DriversPanel(b: Booking, onUpdate: (Booking) -> Unit) {
    val api = LocalSession.current.api; val task = rememberTask(); var open by remember { mutableStateOf(false) }; var email by remember { mutableStateOf("") }; val edit = b.role == "guest" && b.status in listOf("approved", "confirmed", "active")
    if (b.drivers.isEmpty() && !edit) return
    Card {
        Between { H2(L("سائقين إضافيين", "Additional drivers")); if (edit && !open) Btn(L("إضافة", "Add"), Icons.Rounded.PersonAdd, Kind.Ghost, small = true) { open = true } }
        b.drivers.forEach { d -> Between {
            Column { Txt(d.name, weight = SEMI); Txt(when (d.status) { "accepted" -> L("موثّق ومسموح", "Approved to drive"); "declined" -> L("رفض", "Declined"); else -> L("بانتظار موافقته", "Invited") }, 12, color = if (d.status == "accepted") P.primary else P.muted) }
            if (edit) IconButton({ task.run { onUpdate(api.json.decodeFromString<BookingBox>(api.call("DELETE", "/v1/bookings/${b.id}/drivers/${d.id}")).booking) } }) { Icon(Icons.Rounded.Cancel, L("حذف ${d.name}", "Remove ${d.name}"), tint = P.muted) }
        } }
        if (b.drivers.isEmpty()) Muted(L("مجاني، لحد 3 سائقين. لازم يكون حسابهم موثّق.", "Free, up to 3. Each needs a verified account."))
        if (open) { Field(L("إيميل السائق على مشوار", "Driver's Mishwar email"), email, type = KeyboardType.Email) { email = it }; Btn(L("إرسال دعوة", "Send invite"), small = true, busy = task.busy != null, enabled = "@" in email) { task.run { onUpdate(api.post<BookingBox>("/v1/bookings/${b.id}/drivers", body("email" to email.trim())).booking); email = ""; open = false } } }
        ErrorBox(task.error)
    }
}

private val CHARGES = mapOf("extra_km" to T("كيلومترات زايدة", "Extra kilometres"), "fuel" to T("وقود", "Fuel"), "late" to T("تأخير", "Late return"), "cleaning" to T("تنظيف", "Cleaning"), "fine" to T("مخالفة مرورية", "Traffic fine"), "other" to T("غير ذلك", "Other"))
@Composable private fun ChargesPanel(b: Booking, onUpdate: (Booking) -> Unit) {
    val host = b.role == "host"; if (b.status != "completed" || (!host && b.charges.isEmpty())) return
    val api = LocalSession.current.api; val task = rememberTask(); val path = "/v1/bookings/${b.id}/charges"; var hints by remember { mutableStateOf(emptyList<Charge>()) }; var disputing by remember { mutableStateOf<String?>(null) }; var reason by remember { mutableStateOf("") }
    var adding by remember { mutableStateOf(false) }; var kind by remember { mutableStateOf("cleaning") }; var amount by remember { mutableStateOf("") }; var note by remember { mutableStateOf("") }
    LaunchedEffect(b.charges.size) { if (host) try { hints = api.get<ChargeList>(path).suggestions } catch (_: ApiError) {} } // suggestions are optional
    val post = { name: String, sub: String, data: kotlinx.serialization.json.JsonObject, then: () -> Unit -> task.run(name) { onUpdate(api.post<BookingBox>(path + sub, data).booking); then() } }
    Card {
        H2(L("رسوم بعد الرحلة", "After-trip charges"))
        b.charges.forEach { x ->
            Pair(CHARGES.getValue(x.kind)(), money(x.amount), true)
            Muted("${x.note ?: ""} · ${when (x.status) { "pending" -> L("بانتظار المستأجر", "Waiting for renter"); "paid" -> L("مدفوعة", "Paid"); "disputed" -> L("قيد المراجعة", "Under review"); else -> L("ملغاة", "Cancelled") }}"); x.disputeReason?.let { Txt("${L("الاعتراض", "Dispute")}: $it", 13) }
            if (!host && x.status == "pending") Line { Btn(L("دفع", "Pay"), small = true, busy = task.busy == "pay${x.id}") { post("pay${x.id}", "/${x.id}/pay", body()) {} }; Btn(L("اعتراض", "Dispute"), kind = Kind.Ghost, small = true) { disputing = x.id } }
            if (disputing == x.id && x.status == "pending") { Field(L("ليش بتعترض؟", "Why do you disagree?"), reason, lines = 2, max = 600) { reason = it }; Btn(L("إرسال الاعتراض", "Send dispute"), small = true, busy = task.busy == "dispute", enabled = reason.trim().length >= 5) { post("dispute", "/${x.id}/dispute", body("reason" to reason)) { disputing = null } } }
            if (host && x.status in listOf("pending", "disputed")) Btn(L("سحب الطلب", "Withdraw"), kind = Kind.Ghost, small = true) { post("w", "/${x.id}/withdraw", body()) {} }
            Divider()
        }
        if (host) {
            hints.forEach { s -> Between(Modifier.clip(RoundedCornerShape(12.dp)).background(P.goldSoft).padding(10.dp)) { Column(Modifier.weight(1f)) { Txt("${CHARGES.getValue(s.kind)()} · ${money(s.amount)}", weight = BOLD); Muted(s.note ?: "", 12) }; Btn(L("طلب", "Request"), small = true, busy = task.busy == s.kind) { post(s.kind, "", body("kind" to s.kind, "amount" to s.amount, "note" to s.note)) {} } } }
            if (!adding) Btn(L("إضافة رسوم", "Add a charge"), Icons.Rounded.Add, Kind.Ghost, small = true) { adding = true } else {
                Flow { CHARGES.forEach { (k, v) -> Chip(v(), kind == k) { kind = k } } }; Field(L("المبلغ (د.أ)", "Amount (JOD)"), amount, type = KeyboardType.Decimal) { amount = it }; Field(L("السبب", "Reason"), note, max = 400) { note = it }
                Btn(L("إرسال للمستأجر", "Send to renter"), small = true, busy = task.busy == "add", enabled = (amount.toDoubleOrNull() ?: 0.0) > 0 && note.trim().length >= 3) { post("add", "", body("kind" to kind, "amount" to amount.toDouble(), "note" to note)) { adding = false; amount = ""; note = "" } }
            }
        } else Muted(L("ما بينخصم إشي بدون موافقتك أو قرار فريق المراجعة.", "Nothing is charged without your approval or a reviewer's decision."), 12)
        ErrorBox(task.error)
    }
}

// ---------------- Chat ----------------
@OptIn(ExperimentalFoundationApi::class)
@Composable fun ChatScreen(id: String) {
    val api = LocalSession.current.api; val task = rememberTask(); var chat by remember { mutableStateOf(Chat(true)) }; var text by rememberSaveable { mutableStateOf("") }; var warn by remember { mutableStateOf(false) }; var reporting by remember { mutableStateOf<String?>(null) }; val list = rememberLazyListState()
    LaunchedEffect(id) { while (true) { try { chat = api.get("/v1/bookings/$id/messages") } catch (e: ApiError) { task.error = e.message }; delay(8000) } }
    LaunchedEffect(chat.items.size) { if (chat.items.isNotEmpty()) list.scrollToItem(chat.items.size - 1) }
    Scaffold(topBar = { TopBar(S.chat()) }, containerColor = P.bg) { pad ->
        Column(Modifier.padding(pad).fillMaxSize().imePadding()) {
            if (!chat.contactsUnlocked || warn) Box(Modifier.fillMaxWidth().background(P.goldSoft).padding(10.dp)) { Txt(S.chatLocked(), 13) }
            LazyColumn(Modifier.weight(1f).fillMaxWidth(), list, PaddingValues(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(chat.items, { it.id }) { m ->
                    Box(Modifier.fillMaxWidth(), if (m.mine) Alignment.CenterEnd else Alignment.CenterStart) {
                        Column(Modifier.widthIn(max = 300.dp).clip(RoundedCornerShape(20.dp)).background(if (m.mine) P.primary else P.card).combinedClickable(onLongClick = { if (!m.mine) reporting = m.id }, onLongClickLabel = S.report()) {}.padding(12.dp)) { Said(m.body, color = if (m.mine) P.onPrimary else P.text); Txt(date(m.created_at, "HH:mm"), 10, color = if (m.mine) Color.White.copy(alpha = 0.7f) else P.muted) }
                    }
                }
            }
            Box(Modifier.padding(horizontal = 12.dp)) { ErrorBox(task.error) }
            Composer(text, S.typeMessage(), 1000, { text = it }) { val sending = text.trim(); task.run { val r = api.post<Sent>("/v1/bookings/$id/messages", body("body" to sending)); text = ""; warn = r.filtered; chat = chat.copy(items = chat.items + r.message) } }
        }
    }
    reporting?.let { ReportSheet("message", it, { reporting = null }) {} }
}
@Composable fun Composer(text: String, hint: String, max: Int, onChange: (String) -> Unit, onSend: () -> Unit) = Line(Modifier.fillMaxWidth().background(P.card).padding(10.dp)) {
    OutlinedTextField(text, { onChange(it.take(max)) }, Modifier.weight(1f), placeholder = { Muted(hint, 15) }, shape = RoundedCornerShape(22.dp), maxLines = 4)
    IconButton(onSend, Modifier.clip(CircleShape).background(P.primary), text.isNotBlank()) { Icon(Icons.AutoMirrored.Rounded.Send, S.send(), tint = P.onPrimary) }
}

// ---------------- Photos ----------------
/** Takes a photo now with the camera app; the picture goes to our private folder, not the gallery. */
@Composable fun rememberCamera(onPhoto: (File) -> Unit): () -> Unit {
    val context = LocalContext.current; val task = rememberTask(); var path by rememberSaveable { mutableStateOf<String?>(null) }
    val uri = { f: File -> FileProvider.getUriForFile(context, "${context.packageName}.files", f) }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok -> val f = path?.let(::File); if (ok && f != null) task.run { onPhoto(preparePhoto(context, uri(f))); f.delete() } }
    return { val f = photoFile(context); path = f.path; runCatching { camera.launch(uri(f)) } }
}
@Composable fun PhotoBox(label: String, file: File?, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Box(modifier.clip(shape).background(P.card).border(2.dp, P.primary, shape).clickable(onClickLabel = label, onClick = onClick), Alignment.Center) {
        if (file != null) AsyncImage(file, label, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        Column(Modifier.clip(CircleShape).background(if (file != null) Color(0x8C000000) else Color.Transparent).padding(horizontal = 10.dp, vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) { Icon(if (file != null) Icons.Rounded.Check else Icons.Rounded.PhotoCamera, null, tint = if (file != null) Color.White else P.primary); Txt(label, 12, SEMI, if (file != null) Color.White else P.text) }
    }
}
@Composable fun InspectionScreen(id: String, phase: String) {
    val api = LocalSession.current.api; val nav = LocalNav.current; val context = LocalContext.current; val task = rememberTask(); val photos = remember { mutableStateListOf<File>() }
    var km by rememberSaveable { mutableStateOf("") }; var fuel by rememberSaveable { mutableStateOf("100") }; var notes by rememberSaveable { mutableStateOf("") }; val shoot = rememberCamera { if (photos.size < 12) photos += it }
    val names = if (lang == "ar") listOf("أمام", "خلف", "يمين", "يسار", "العداد", "الداخل") else listOf("Front", "Back", "Right", "Left", "Dashboard", "Interior")
    Screen(if (phase == "checkin") S.checkin() else S.checkout()) {
        Card(color = P.primarySoft) { Txt("🛡️ ${S.inspectionHint()}") }
        Flow(10) { photos.forEachIndexed { i, f -> PhotoBox(names.getOrElse(i) { "#${i + 1}" }, f, Modifier.size(104.dp, 88.dp)) { photos -= f } }; if (photos.size < 12) PhotoBox(names.getOrNull(photos.size) ?: S.takePhoto(), null, Modifier.size(104.dp, 88.dp), shoot) }
        Muted("${photos.size}/4+ · ${L("اضغط على صورة لحذفها", "Tap a photo to remove it")}")
        Field(S.odometer(), km, type = KeyboardType.Number, max = 7) { v -> km = v.filter(Char::isDigit) }; Field(S.fuelLevel(), fuel, type = KeyboardType.Number, max = 3) { v -> fuel = v.filter(Char::isDigit) }; Field(S.notes(), notes, lines = 3, max = 600, placeholder = L("خدش صغير على الباب الخلفي…", "Small scratch on rear door…")) { notes = it }
        ErrorBox(task.error)
        Btn(S.submit(), Icons.Rounded.Check, busy = task.busy != null, enabled = photos.size >= 4 && km.isNotEmpty() && fuel.isNotEmpty()) {
            task.run { val p = position(context); api.upload("/v1/bookings/$id/inspection", buildMap { put("phase", phase); put("odometer", km); put("fuelLevel", fuel); if (notes.isNotBlank()) put("notes", notes); p?.let { put("lat", "${it.lat}"); put("lng", "${it.lng}") } }, photos.map { "photos" to it }); photos.forEach { it.delete() }; nav.popBackStack() }
        }
    }
}

@Composable fun ReviewScreen(id: String) {
    val api = LocalSession.current.api; val nav = LocalNav.current; val task = rememberTask(); val data = rememberLoad(id) { api.get<BookingBox>("/v1/bookings/$id").booking }; var rating by rememberSaveable { mutableIntStateOf(5) }; val scores = remember { mutableStateMapOf<String, Int>() }; var comment by rememberSaveable { mutableStateOf("") }
    LoadedScreen(S.leaveReview(), data) { b ->
        val keys = if (b.role == "guest") listOf("cleanliness", "accuracy", "communication", "punctuality") else listOf("care", "punctuality", "communication", "rules")
        Card { RatingInput("⭐", rating) { rating = it } }; Card { keys.forEach { k -> RatingInput(S[if (k == "rules") "rulesScore" else k](), scores[k] ?: 5) { scores[k] = it } } }
        Field(S.comment(), comment, lines = 3, max = 1000) { comment = it }; Muted("🙈 ${S.reviewHidden()}"); ErrorBox(task.error)
        Btn(S.submit(), Icons.Rounded.Star, busy = task.busy != null) { task.run { api.call("POST", "/v1/bookings/$id/review", body("rating" to rating, "scores" to keys.associateWith { scores[it] ?: 5 }, "comment" to comment.ifBlank { null })); nav.popBackStack() } }
    }
}

/** The agreement mixes Arabic and English on each line. Invisible marks keep its dates and prices in reading order; the signed text itself is unchanged. */
private fun contractView(text: String) = text.replace(": ", ":\u200E ")
