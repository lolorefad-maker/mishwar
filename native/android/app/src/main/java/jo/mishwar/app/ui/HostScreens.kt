package jo.mishwar.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CloudUpload
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.LockOpen
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Sell
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import jo.mishwar.app.core.*
import java.io.File
import java.time.DayOfWeek
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import kotlinx.serialization.json.JsonNull

@Composable fun HostScreen() {
    val session = LocalSession.current; val api = session.api; val nav = LocalNav.current; val task = rememberTask()
    val data = rememberLoad { api.get<MyCars>("/v1/cars/mine") }; val trips = rememberLoad { api.get<Items<Booking>>("/v1/bookings?as=host").items.filter { it.status in listOf("pending", "approved", "confirmed", "active") } }
    LoadedScreen(S.hostMode(), data) { d ->
        val e = d.earnings
        Line { Card(Modifier.weight(1f)) { Muted(S.earnings(), 12); Txt(money(e.net), 20, HEAVY); Muted("${e.completedTrips} ${S.trips_n()} · -${(e.commissionRate * 100).toInt()}%", 11) }; Card(Modifier.weight(1f)) { Muted(S.upcoming(), 12); Txt(money(e.upcoming), 20, HEAVY); Stars(session.me?.asHost ?: Score()) } }
        Btn(L("الأرباح والأداء والتحويلات", "Earnings, performance and payouts"), Icons.Rounded.BarChart, Kind.Dark) { nav.navigate("host/earnings") }
        H2(S.requests()); ErrorBox(trips.error); if (trips.value?.isEmpty() == true) Muted(S.nothingHere())
        trips.value?.forEach { b -> Card(onClick = { nav.navigate("trip/${b.id}") }) { Between { Txt(b.car.title, weight = BOLD); StatusPill(b.status) }; Muted("${b.other.name} · ${date(b.startAt)} · ${daysText(b.days)}"); Txt(money(b.hostEarns), weight = BOLD) } }
        Between { H2(S.myCars()); Btn(S.newCar(), Icons.Rounded.Add, small = true) { nav.navigate("host/new") } }; ErrorBox(task.error); if (d.items.isEmpty()) Empty(S.becomeHost())
        d.items.forEach { car -> Column(Modifier.clip(RoundedCornerShape(20.dp)).background(P.card)) {
            CarHero(car, 120)
            Column(Modifier.padding(12.dp), Arrangement.spacedBy(6.dp)) {
                Between { Txt("${car.title} ${car.year}", weight = BOLD); Txt(when (car.status) { "active" -> S.live(); "paused" -> S.paused(); else -> S.underReview() }, 12, BOLD, if (car.status == "active") P.primary else P.gold) }; Muted("${money(car.priceDay)}${S.perDay()} · ${car.trips} ${S.trips_n()}")
                Flow {
                    Btn(L("التقويم", "Calendar"), Icons.Rounded.CalendarMonth, Kind.Ghost, small = true) { nav.navigate("host/calendar/${car.id}") }; Btn(L("الأسعار", "Pricing"), Icons.Rounded.Sell, Kind.Ghost, small = true) { nav.navigate("host/pricing/${car.id}") }; Btn(S.photos(), Icons.Rounded.PhotoLibrary, Kind.Ghost, small = true) { nav.navigate("host/photos/${car.id}") }
                    if (car.status in listOf("active", "paused")) { val live = car.status == "active"; Btn(if (live) L("إيقاف مؤقت", "Pause") else L("نشر", "Publish"), if (live) Icons.Rounded.Pause else Icons.Rounded.PlayArrow, Kind.Ghost, small = true, busy = task.busy == car.id) { task.run(car.id) { api.call("PATCH", "/v1/cars/${car.id}", body("status" to if (live) "paused" else "active")); data.reload() } } }
                }
            }
        } }
    }
}

@Composable fun NewCarScreen() {
    val api = LocalSession.current.api; val nav = LocalNav.current; val task = rememberTask(); val f = remember { mutableStateMapOf("year" to "${LocalDate.now().year - 3}", "seats" to "5", "deposit" to "100", "deliveryFee" to "5", "type" to "sedan", "transmission" to "automatic", "fuel" to "petrol", "city" to "Amman", "cancelPolicy" to "moderate") }
    var instant by rememberSaveable { mutableStateOf(true) }; var delivery by rememberSaveable { mutableStateOf(false) }; var hint by remember { mutableStateOf<Suggestion?>(null) }; val get = { k: String -> f[k].orEmpty().trim() }
    val field = @Composable { k: String, label: String, m: Modifier, type: KeyboardType, hold: String?, lines: Int, max: Int -> Field(label, f[k].orEmpty(), m, placeholder = hold, type = type, lines = lines, max = max) { f[k] = it } }
    Screen(S.newCar()) {
        H1(S.listYourCar())
        Line { field("make", S.make(), Modifier.weight(1f), KeyboardType.Text, "Toyota", 1, 30); field("model", S.model(), Modifier.weight(1f), KeyboardType.Text, "Corolla", 1, 40) }; Line { field("year", S.year(), Modifier.weight(1f), KeyboardType.Number, null, 1, 4); field("seats", S.seats(), Modifier.weight(1f), KeyboardType.Number, null, 1, 1) }
        Choice(S.type(), TYPES, get("type"), { typeName(it) }) { f["type"] = it }; Choice(S.transmission(), listOf("automatic", "manual"), get("transmission"), { S[it]() }) { f["transmission"] = it }; Choice(S.fuel(), listOf("petrol", "diesel", "hybrid", "electric"), get("fuel"), { S[it]() }) { f["fuel"] = it }; Choice(S.city(), CITIES, get("city"), { cityName(it) }) { f["city"] = it }
        field("area", S.area(), Modifier, KeyboardType.Text, L("خلدا", "Khalda"), 1, 60); field("plate", S.plate(), Modifier, KeyboardType.Ascii, "12-34567", 1, 15)
        Card {
            Between { H2(S.price()); Btn(S.suggestPrice(), Icons.Rounded.AutoAwesome, Kind.Ghost, small = true, enabled = get("year").length == 4) { task.run { val s = api.get<Suggestion>("/v1/cars/price-suggestion?type=${get("type")}&year=${get("year")}&city=${get("city").replace(" ", "%20")}&make=${android.net.Uri.encode(get("make"))}"); hint = s; if (get("priceDay").isEmpty()) f["priceDay"] = number(s.recommended) } } }
            hint?.let { Txt("${money(it.low)} – ${money(it.high)} · ⭐ ${money(it.recommended)}", 13, color = P.primary) }; field("priceDay", "${S.price()} (${S.jod()})", Modifier, KeyboardType.Decimal, null, 1, 6); field("deposit", "${S.deposit()} (${S.jod()})", Modifier, KeyboardType.Decimal, null, 1, 6)
        }
        Card { Toggle(S.instant(), instant) { instant = it }; Toggle(S.delivery(), delivery) { delivery = it }; if (delivery) field("deliveryFee", "${S.deliveryFee()} (${S.jod()})", Modifier, KeyboardType.Decimal, null, 1, 5) }
        Choice(S.cancelPolicy(), listOf("flexible", "moderate", "strict"), get("cancelPolicy"), { S[it]() }) { f["cancelPolicy"] = it }; field("features", S.features(), Modifier, KeyboardType.Text, "Bluetooth, Android Auto, Rear camera", 1, 400); field("description", S.description(), Modifier, KeyboardType.Text, null, 3, 1500); field("rules", S.rules(), Modifier, KeyboardType.Text, L("ممنوع التدخين…", "No smoking…"), 2, 800)
        ErrorBox(task.error)
        Btn(S.`continue`(), busy = task.busy == "save", enabled = listOf("make", "model", "plate").all { get(it).isNotEmpty() } && get("priceDay").toDoubleOrNull() != null) {
            task.run("save") {
                val car = api.post<CarBox>("/v1/cars", body("make" to get("make"), "model" to get("model"), "year" to (get("year").toIntOrNull() ?: 0), "type" to get("type"), "transmission" to get("transmission"), "fuel" to get("fuel"), "seats" to (get("seats").toIntOrNull() ?: 0), "plate" to get("plate"), "city" to get("city"), "area" to get("area").ifEmpty { null },
                    "priceDay" to get("priceDay").toDouble(), "deposit" to (get("deposit").toDoubleOrNull() ?: 0.0), "instantBook" to instant, "deliveryAvailable" to delivery, "deliveryFee" to if (delivery) get("deliveryFee").toDoubleOrNull() ?: 0.0 else 0.0, "cancelPolicy" to get("cancelPolicy"),
                    "features" to get("features").split(',', '،').map { it.trim() }.filter { it.isNotEmpty() }, "description" to get("description").ifEmpty { null }, "rules" to get("rules").ifEmpty { null })).car
                nav.navigate("host/photos/${car.id}") { popUpTo("host/new") { inclusive = true } }
            }
        }
    }
}

@Composable fun CarPhotosScreen(id: String) {
    val api = LocalSession.current.api; val nav = LocalNav.current; val context = LocalContext.current; val task = rememberTask(); val photos = remember { mutableStateListOf<File>() }; val docs = remember { mutableStateMapOf<String, File>() }; var doc by rememberSaveable { mutableStateOf("registration") }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickMultipleVisualMedia(10)) { uris -> task.run { uris.forEach { if (photos.size < 10) photos += preparePhoto(context, it) } } }; val pickDoc = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> if (uri != null) task.run { docs[doc] = preparePhoto(context, uri) } }; val images = PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
    Screen(S.photos()) {
        Muted(L("صور واضحة بالنهار من كل الجهات والداخل.", "Clear daylight photos of every side and the interior."), 15); Flow(10) { photos.forEachIndexed { i, f -> PhotoBox("${i + 1}", f, Modifier.size(104.dp, 80.dp)) { photos -= f } }; PhotoBox(S.addPhotos(), null, Modifier.size(104.dp, 80.dp)) { pick.launch(images) } }
        H2("🔒 ${L("وثائق السيارة (خاصة ومشفّرة)", "Car documents (private, encrypted)")}"); Flow { listOf("registration" to S.registration, "insurance" to S.insuranceDoc).forEach { (k, label) -> Btn(label(), if (k in docs) Icons.Rounded.Check else Icons.Rounded.Description, if (k in docs) Kind.Primary else Kind.Ghost, small = true) { doc = k; pickDoc.launch(images) } } }; ErrorBox(task.error)
        Btn(S.publish(), Icons.Rounded.CloudUpload, busy = task.busy != null, enabled = photos.isNotEmpty() || docs.isNotEmpty()) { task.run("up") { if (photos.isNotEmpty()) { api.upload("/v1/cars/$id/photos", emptyMap(), photos.map { "photos" to it }); photos.forEach { it.delete() }; photos.clear() }; if (docs.isNotEmpty()) { api.upload("/v1/cars/$id/documents", emptyMap(), docs.toList()); docs.values.forEach { it.delete() } }; if (!nav.popBackStack("host", false)) { nav.popBackStack(); nav.navigate("host") } } }
        Muted(L("فريقنا بيراجع الإعلان خلال 24 ساعة.", "Our team reviews listings within 24 hours."), 12, Modifier.fillMaxWidth(), true)
    }
}

/** Tap days to select them, then close them, open them, or give them a special price. Days are Jordan days, whatever the phone's time zone is. */
@Composable fun CalendarScreen(id: String) {
    val api = LocalSession.current.api; val nav = LocalNav.current; val task = rememberTask(); val data = rememberLoad(id) { api.get<CarCalendar>("/v1/cars/$id/calendar") }; var offset by rememberSaveable { mutableIntStateOf(0) }; val picked = remember { mutableStateListOf<LocalDate>() }; var price by remember { mutableStateOf("") }
    val today = LocalDate.now(JORDAN); val month = YearMonth.from(today).plusMonths(offset.toLong()); val start = { d: LocalDate -> d.atStartOfDay().toInstant(JORDAN) }; val covers = { s: Span, d: LocalDate -> Instant.parse(s.startAt) < start(d.plusDays(1)) && Instant.parse(s.endAt) > start(d) }
    val act = { name: String, block: suspend () -> Unit -> task.run(name) { try { block(); picked.clear(); price = "" } finally { data.reload() } } }
    LoadedScreen(L("التقويم والأسعار", "Calendar and prices"), data) { cal ->
        Card {
            Between { IconButton({ offset-- }, enabled = offset > 0) { Icon(Icons.AutoMirrored.Rounded.KeyboardArrowLeft, L("الشهر السابق", "Previous month")) }; Txt(day(month.atDay(1), "LLLL yyyy"), 17, HEAVY); IconButton({ offset++ }, enabled = offset < 11) { Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, L("الشهر التالي", "Next month")) } }
            Row { for (i in 0..6) Muted(day(LocalDate.of(2024, 9, 1).plusDays(i.toLong()), "EEE").removePrefix("ال"), 10, Modifier.weight(1f), true) }
            val cells = List(month.atDay(1).dayOfWeek.value % 7) { null } + (1..month.lengthOfMonth()).map { month.atDay(it) }
            cells.chunked(7).forEach { week -> Line(gap = 4) { for (i in 0..6) {
                val d = week.getOrNull(i); if (d == null) { Box(Modifier.weight(1f)); continue }
                val trip = cal.trips.find { covers(it, d) }; val closed = cal.blocks.any { covers(it, d) }; val on = d in picked; val past = d < today; val special = cal.prices.find { it.date == "$d" }?.price
                val usual = if (d.dayOfWeek in listOf(DayOfWeek.FRIDAY, DayOfWeek.SATURDAY)) cal.weekendPrice ?: cal.priceDay else cal.priceDay; val shape = RoundedCornerShape(10.dp); val say = "$d ${if (trip != null) L("محجوز", "booked") else if (closed) L("مغلق", "closed") else money(special ?: usual)}"
                Column(Modifier.weight(1f).height(52.dp).alpha(if (past) 0.3f else 1f).clip(shape).background(if (trip != null) P.primary else if (closed) P.line else P.chip).border(2.dp, if (on) P.primary else Color.Transparent, shape).clickable(!past) { if (trip != null) nav.navigate("trip/${trip.id}") else if (on) picked -= d else picked += d }.semantics { contentDescription = say }, Arrangement.Center, Alignment.CenterHorizontally) {
                    Txt("${d.dayOfMonth}", 13, BOLD, if (trip != null) P.onPrimary else P.text, style = TextStyle(textDecoration = if (closed) TextDecoration.LineThrough else null)); Txt(if (trip != null) "●" else if (closed) "—" else number(special ?: usual), 10, if (special != null) HEAVY else SEMI, if (trip != null) P.onPrimary else if (special != null) P.gold else P.muted, max = 1)
                }
            } } }
            Muted(L("أخضر = محجوز، مشطوب = مغلق، ذهبي = سعر خاص", "Green = booked, struck out = closed, gold = special price"), 12)
        }
        ErrorBox(task.error)
        if (picked.isEmpty()) Muted(L("اضغط على الأيام عشان تغلقها أو تحطلها سعر خاص.", "Tap days to close them or set a special price."), 15, Modifier.fillMaxWidth(), true) else Card {
            Txt(L("${picked.size} يوم محدد", "${picked.size} day(s) selected"), weight = BOLD)
            Flow {
                Btn(L("إغلاق الأيام", "Close days"), Icons.Rounded.Lock, Kind.Dark, small = true, busy = task.busy == "close") { act("close") { picked.filter { d -> cal.blocks.none { covers(it, d) } }.forEach { api.call("POST", "/v1/cars/$id/blocks", body("start" to start(it), "end" to start(it.plusDays(1)))) } } }
                Btn(L("فتح الأيام", "Open days"), Icons.Rounded.LockOpen, Kind.Ghost, small = true, busy = task.busy == "open") { act("open") { cal.blocks.filter { b -> picked.any { covers(b, it) } }.forEach { api.call("DELETE", "/v1/cars/$id/blocks/${it.id}") } } }
            }
            Field(L("سعر خاص لهالأيام (د.أ)", "Special price for these days (JOD)"), price, type = KeyboardType.Decimal) { price = it }
            Flow { Btn(L("حفظ السعر", "Save price"), small = true, busy = task.busy == "price", enabled = (price.toDoubleOrNull() ?: 0.0) >= 10) { act("price") { api.call("PUT", "/v1/cars/$id/prices", body("dates" to picked.map { "$it" }, "price" to price.toDouble())) } }; Btn(L("السعر العادي", "Usual price"), kind = Kind.Ghost, small = true) { act("usual") { api.call("PUT", "/v1/cars/$id/prices", body("dates" to picked.map { "$it" }, "price" to JsonNull)) } } }
        }
    }
}

@Composable fun PricingScreen(id: String) {
    val api = LocalSession.current.api; val nav = LocalNav.current; val task = rememberTask(); val f = remember { mutableStateMapOf<String, String>() }; val extras = remember { mutableStateMapOf<String, String>() }; var meta by remember { mutableStateOf<Meta?>(null) }
    LaunchedEffect(id) { task.run("load") { val car = api.get<CarPage>("/v1/cars/$id").car; car.extras.forEach { extras[it.key] = number(it.price) }; f.putAll(mapOf("priceDay" to number(car.priceDay), "weekendPrice" to (car.weekendPrice?.let(::number) ?: ""), "discountWeek" to number(Math.round(car.discountWeek * 100).toDouble()), "discountMonth" to number(Math.round(car.discountMonth * 100).toDouble()), "minDays" to "${car.minDays}", "maxDays" to "${car.maxDays}", "noticeHours" to "${car.noticeHours}", "bufferHours" to "${car.bufferHours}", "mileageLimit" to "${car.mileageLimit}", "extraKmPrice" to "${car.extraKmPrice}")); meta = api.get("/v1/cars/meta") } }
    Screen(L("الأسعار والقواعد", "Pricing and rules")) {
        val m = meta; if (m == null) { if (task.error != null) ErrorBox(task.error) else Spinner(); return@Screen }
        val two = @Composable { a: String, la: String, b: String, lb: String -> Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { Field(la, f[a].orEmpty(), Modifier.weight(1f), type = KeyboardType.Decimal) { f[a] = it }; Field(lb, f[b].orEmpty(), Modifier.weight(1f), type = KeyboardType.Decimal) { f[b] = it } } }
        Card { H2(L("السعر", "Price")); two("priceDay", L("اليومي (د.أ)", "Daily (JOD)"), "weekendPrice", L("الجمعة والسبت", "Fri and Sat")); Muted(L("اترك سعر الجمعة والسبت فاضي لنفس السعر.", "Leave Fri and Sat empty for the same price."), 12); two("discountWeek", L("خصم 7 أيام+ (%)", "7+ days off (%)"), "discountMonth", L("خصم 28 يوم+ (%)", "28+ days off (%)")) }
        Card { H2(L("قواعد الحجز", "Booking rules")); two("minDays", L("أقل مدة (يوم)", "Minimum days"), "maxDays", L("أكثر مدة (يوم)", "Maximum days")); two("noticeHours", L("إشعار مسبق (ساعة)", "Notice (hours)"), "bufferHours", L("وقت بين الرحلات", "Gap (hours)")); two("mileageLimit", L("كم باليوم", "Km per day"), "extraKmPrice", L("سعر الكم الزايد", "Per extra km")) }
        Card { H2(L("إضافات مدفوعة", "Paid extras")); m.extras.forEach { (k, x) -> Toggle(L(x.ar, x.en), k in extras) { if (it) extras[k] = "5" else extras.remove(k) }; if (k in extras) Field(if (x.per == "day") L("د.أ باليوم", "JOD per day") else L("د.أ للرحلة", "JOD per trip"), extras[k].orEmpty(), type = KeyboardType.Decimal) { extras[k] = it } } }
        ErrorBox(task.error); val bad = L("في رقم مش صحيح.", "One of the numbers is not valid.")
        Btn(L("حفظ", "Save"), Icons.Rounded.Check, busy = task.busy == "save") { task.run("save") {
            val n = { k: String -> f[k]?.trim()?.toDoubleOrNull() ?: throw ApiError(0, bad) }
            api.call("PATCH", "/v1/cars/$id", body("priceDay" to n("priceDay"), "weekendPrice" to if (f["weekendPrice"].isNullOrBlank()) JsonNull else n("weekendPrice"), "discountWeek" to n("discountWeek") / 100, "discountMonth" to n("discountMonth") / 100, "minDays" to n("minDays"), "maxDays" to n("maxDays"), "noticeHours" to n("noticeHours"), "bufferHours" to n("bufferHours"), "mileageLimit" to n("mileageLimit"), "extraKmPrice" to n("extraKmPrice"),
                "extras" to extras.map { (k, v) -> mapOf("key" to k, "price" to (v.trim().toDoubleOrNull() ?: throw ApiError(0, bad))) })); nav.popBackStack()
        } }; Muted(L("التغييرات بتنطبق على الحجوزات الجديدة بس.", "Changes apply to new bookings only."), 12, Modifier.fillMaxWidth(), true)
    }
}

@Composable fun EarningsScreen() {
    val api = LocalSession.current.api; val nav = LocalNav.current; val task = rememberTask(); val stats = rememberLoad { api.get<Stats>("/v1/cars/mine/stats") }; val pay = rememberLoad { api.get<Payouts>("/v1/users/me/payouts") }; var edit by remember { mutableStateOf(false) }; var type by remember { mutableStateOf("cliq") }; var value by remember { mutableStateOf("") }
    LoadedScreen(L("الأرباح والأداء", "Earnings and performance"), stats) { s ->
        val top = s.months.maxOfOrNull { it.net }?.coerceAtLeast(1.0) ?: 1.0
        Card {
            H2(L("صافي آخر 6 أشهر", "Net, last 6 months"))
            Row(Modifier.height(150.dp), Arrangement.spacedBy(10.dp), Alignment.Bottom) { s.months.forEach { m -> Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally) { Txt("${Math.round(m.net)}", 11, BOLD); Box(Modifier.fillMaxWidth().widthIn(max = 40.dp).height((m.net / top * 92).coerceAtLeast(3.0).dp).clip(RoundedCornerShape(6.dp)).background(if (m.net > 0) P.primary else P.line)); Muted(day(YearMonth.parse(m.month).atDay(1), "MMM"), 10) } } }
            Divider(); Pair(L("نسبة الإشغال (90 يوم)", "Occupancy (90 days)"), "${Math.round(s.occupancy90 * 100)}%"); Pair(L("نسبة قبول الطلبات", "Requests accepted"), "${Math.round(s.acceptance * 100)}%")
        }
        Card { H2(L("أداء كل سيارة", "Each car")); s.cars.forEach { x -> Between(Modifier.clickable { nav.navigate("car/${x.id}") }) { Column { Txt(x.name, weight = SEMI); Muted("${x.trips} ${S.trips_n()} · ${Math.round(x.occupancy90 * 100)}% · ★ ${if (x.rating > 0) number(x.rating) else "—"}", 12) }; Txt(money(x.net), weight = HEAVY) } } }
        val p = pay.value; ErrorBox(pay.error)
        if (p != null) Card {
            H2(L("استلام الأرباح", "Payouts")); Pair(L("على الطريق", "On the way"), money(p.scheduled)); Pair(L("تم تحويلها", "Paid"), money(p.paid), color = P.primary); Divider()
            if (!edit) Between { Txt(p.method ?: L("ضيف حسابك عشان توصلك الأرباح.", "Add an account to receive your earnings."), modifier = Modifier.weight(1f)); Btn(if (p.method != null) L("تغيير", "Change") else L("إضافة", "Add"), kind = if (p.method != null) Kind.Ghost else Kind.Primary, small = true) { edit = true } } else {
                Line { Chip("CliQ", type == "cliq") { type = "cliq" }; Chip("IBAN", type == "iban") { type = "iban" } }; Field(if (type == "cliq") L("اسم كليك المستعار", "CliQ alias") else "IBAN", value, placeholder = if (type == "iban") "JO00 ABCD …" else "MYALIAS", options = KeyboardOptions(KeyboardCapitalization.Characters, false), max = 50, hint = L("بينحفظ مشفّر، وبيظهر آخر أحرف منه بس.", "Stored encrypted. Only the last characters are shown.")) { value = it }
                Line { Btn(L("حفظ", "Save"), small = true, busy = task.busy != null, enabled = value.length >= 3) { task.run { api.call("PUT", "/v1/users/me/payout-method", body("type" to type, "value" to value)); edit = false; value = ""; pay.reload() } }; Btn(S.cancel(), kind = Kind.Ghost, small = true) { edit = false } }
            }
            ErrorBox(task.error)
            p.items.take(20).forEach { x -> Between { Column { Txt(when (x.kind) { "trip" -> L("رحلة", "Trip"); "cancellation" -> L("إلغاء متأخر", "Late cancellation"); "charge" -> L("رسوم بعد الرحلة", "After-trip charge"); else -> L("تعويض أضرار", "Damage claim") }, 14); Muted("${(x.paidAt ?: x.dueAt).take(10)} · ${if (x.status == "paid") L("تم", "Paid") else L("مجدولة", "Scheduled")}", 12) }; Txt(money(x.amount), weight = BOLD) } }
        }
    }
}

/** Trust and safety desk. The server lets only admins in. */
@Composable fun AdminScreen() {
    val api = LocalSession.current.api; val task = rememberTask(); val base = "/v1/admin"; val o = rememberLoad { api.get<Overview>("$base/overview") }; val kyc = rememberLoad { api.get<Items<KycCase>>("$base/kyc").items }; val cars = rememberLoad { api.get<Items<PendingCar>>("$base/cars/pending").items }; val charges = rememberLoad { api.get<Items<Charge>>("$base/charges").items }; val reports = rememberLoad { api.get<Items<Report>>("$base/reports").items }
    val act = { path: String, data: kotlinx.serialization.json.JsonObject -> task.run { api.call("POST", base + path, data); listOf(o, kyc, cars, charges, reports).forEach { it.reload() } } }
    LoadedScreen("Admin", o) { v ->
        Card { Flow(14) { listOf("Users" to v.users, "KYC" to v.kycPending, "Cars" to v.carsPending, "Reports" to v.reportsOpen, "Claims" to v.claimsOpen, "Active" to v.activeTrips, "GMV" to money(v.gmv, "en")).forEach { (k, n) -> Txt("$k $n", weight = BOLD) } }; Txt("Audit chain: ${if (v.auditChain.ok) "intact (${v.auditChain.entries})" else "BROKEN at #${v.auditChain.brokenAt}"}", weight = BOLD, color = if (v.auditChain.ok) P.primary else P.danger) }; ErrorBox(task.error)
        H2("ID verification"); kyc.value?.forEach { u -> Card { Txt("${u.name} · ${u.age}y", weight = BOLD); Muted("${u.email} · licence ${u.license_issued}", 12); Line { Btn("Approve", small = true) { act("/kyc/${u.id}/decision", body("approve" to true)) }; Btn("Reject", kind = Kind.Ghost, small = true) { act("/kyc/${u.id}/decision", body("approve" to false, "note" to "Photos unclear, please retake.")) } } } }
        H2("Listings"); cars.value?.forEach { x -> Card { Txt("${x.make} ${x.model} ${x.year} · ${x.city}", weight = BOLD); Muted("${x.host} · ${money(x.price_day, "en")}", 12); Line { Btn("Approve", small = true) { act("/cars/${x.id}/decision", body("approve" to true)) }; Btn("Reject", kind = Kind.Ghost, small = true) { act("/cars/${x.id}/decision", body("approve" to false)) } } } }
        H2("Disputed charges"); charges.value?.forEach { x -> Card { Txt("${x.kind} · ${money(x.amount, "en")}", weight = BOLD); Muted("${x.host}: ${x.note}\n${x.guest}: ${x.disputeReason}", 12); Line { for ((t, k) in listOf("Full" to 1.0, "Half" to 0.5, "Dismiss" to 0.0)) Btn(t, kind = if (k == 1.0) Kind.Primary else Kind.Ghost, small = true) { act("/charges/${x.id}/resolve", body("amount" to Math.round(x.amount * k * 100) / 100.0)) } } } }
        H2("Reports"); reports.value?.forEach { r -> val user = r.target_type == "user"; Card { Txt("${r.target_type} · ${r.reason}", weight = BOLD); Muted(r.details ?: r.target_id, 12); Line { Btn("Dismiss", kind = Kind.Ghost, small = true) { act("/reports/${r.id}/resolve", body("action" to "dismiss")) }; Btn(if (user) "Suspend" else "Hide", kind = Kind.Danger, small = true) { act("/reports/${r.id}/resolve", body("action" to if (user) "suspend_user" else "hide_content")) } } } }
    }
}
