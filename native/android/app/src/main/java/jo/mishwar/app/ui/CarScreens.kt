package jo.mishwar.app.ui

import java.time.ZoneId
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.AirlineSeatReclineNormal
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.LocalGasStation
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.NearMe
import androidx.compose.material.icons.rounded.Check
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.FlashOn
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.RadioButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import jo.mishwar.app.core.ApiError
import jo.mishwar.app.core.BookingBox
import jo.mishwar.app.core.CarPage
import jo.mishwar.app.core.QuoteAnswer
import jo.mishwar.app.core.S
import jo.mishwar.app.core.body

@Composable fun CarScreen(id: String) {
    val session = LocalSession.current; val nav = LocalNav.current; val task = rememberTask()
    val data = rememberLoad(id) { session.api.get<CarPage>("/v1/cars/$id") }
    var reporting by remember { mutableStateOf(false) }; var sent by remember { mutableStateOf(false) }; var allReviews by remember { mutableStateOf(false) }; var dates by rememberSaveable { mutableStateOf(false) }
    var trip by rememberSaveable { mutableStateOf(Window.next()) }; var answer by remember { mutableStateOf<QuoteAnswer?>(null) }
    // The full price for the chosen dates, so the renter sees what they pay before booking.
    LaunchedEffect(id, trip) { answer = null; try { answer = session.api.post("/v1/cars/$id/quote", body("start" to trip.from, "end" to trip.to)) } catch (_: ApiError) {} } // the daily price stays on the screen
    val page = data.value ?: return Column(Modifier.fillMaxSize().background(P.bg).statusBarsPadding().padding(16.dp)) { if (data.error != null) ErrorBox(data.error) else Spinner() }
    val car = page.car; val me = session.me; val mine = me?.user?.id == car.host.id
    val height = LocalConfiguration.current.screenWidthDp.let { (it / 1.35).toInt().coerceIn(270, 500) }; val scroll = rememberScrollState(); val heroPx = with(LocalDensity.current) { height.dp.toPx() }
    LightClock(scroll.value < heroPx * 0.8f)
    val book = { nav.navigate(when { mine -> "host"; me == null -> "auth"; me.user.kycStatus != "verified" -> "verify"; else -> bookRoute(id, trip.from, trip.days) }) }
    Box(Modifier.fillMaxSize().background(P.bg)) {
        Column(Modifier.fillMaxSize().verticalScroll(scroll)) {
            Box(Modifier.graphicsLayer { translationY = scroll.value * 0.4f }) {
                val pager = rememberPagerState { car.photos.size.coerceAtLeast(1) }
                HorizontalPager(pager) { CarHero(car, height, it) }
                if (car.photos.size > 1) Box(Modifier.align(Alignment.BottomEnd).padding(end = 16.dp, bottom = 46.dp).clip(CircleShape).background(Color(0xB3070B12)).padding(horizontal = 12.dp, vertical = 4.dp)) { Txt("${pager.currentPage + 1}/${car.photos.size}", 13, SEMI, Color.White) }
            }
            Column(Modifier.offset(y = (-32).dp).clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp)).background(P.bg).padding(20.dp).padding(top = 6.dp, bottom = 90.dp).navigationBarsPadding(), Arrangement.spacedBy(24.dp)) {
                Rise { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Txt(car.title, 30, HEAVY); Flow(10) { Stars(car.rating, car.reviews); Muted("${car.year}", 15); Muted("${car.trips} ${S.trips_n()}", 15); Muted(cityName(car.city) + (car.area?.let { " · $it" } ?: ""), 15) } } }
                val shape = RoundedCornerShape(24.dp); val taken = answer?.available == false
                Column(Modifier.tap(L("غيّر مواعيد الرحلة", "Change trip dates")) { dates = true }.fillMaxWidth().clip(shape).background(P.card).border(1.dp, P.line, shape)) {
                    Line(Modifier.padding(18.dp), 16) { listOf(L("بداية الرحلة", "Trip start") to trip.from, L("نهاية الرحلة", "Trip end") to trip.to).forEach { (label, at) -> Column(Modifier.weight(1f)) { Muted(label); Txt(shortDay(at, lang), 17, BOLD, max = 1); Muted(date(at, "EEEE HH:mm"), 14) } } }
                    Line(Modifier.fillMaxWidth().background(if (taken) P.dangerSoft else P.primarySoft).padding(horizontal = 16.dp, vertical = 12.dp)) { Txt(if (taken) answer?.problem ?: L("محجوزة بهالمواعيد، غيّرها", "Booked on these dates, change them") else L("اضغط لتغيير المواعيد", "Tap to change dates"), 14, SEMI, if (taken) P.danger else P.text, Modifier.weight(1f)); Icon(Icons.Rounded.CalendarMonth, null, Modifier.size(18.dp), P.primary) }
                }
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { listOfNotNull(
                    Triple(Icons.Rounded.AirlineSeatReclineNormal, "${car.seats}", S.seats()), Triple(Icons.Rounded.Settings, S[car.transmission](), S.transmission()), Triple(if (car.fuel == "electric") Icons.Rounded.FlashOn else Icons.Rounded.LocalGasStation, S[car.fuel](), S.fuel()), Triple(Icons.Rounded.Speed, "${car.mileageLimit}", S.kmDay()),
                    if (car.deliveryAvailable) Triple(Icons.Rounded.NearMe, money(car.deliveryFee), S.delivery()) else null, if (car.instantBook) Triple(Icons.Rounded.FlashOn, L("فوري", "Instant"), L("بدون انتظار", "No waiting")) else null,
                ).chunked(3).forEach { row -> Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { row.forEach { (icon, value, label) -> Column(Modifier.weight(1f).clip(RoundedCornerShape(20.dp)).background(P.card).border(1.dp, P.line, RoundedCornerShape(20.dp)).padding(14.dp)) { Icon(icon, null, Modifier.size(20.dp), P.primary); Txt(value, 16, BOLD, modifier = Modifier.padding(top = 6.dp), max = 1); Txt(label, 13, color = P.muted, max = 1) } }; repeat(3 - row.size) { Box(Modifier.weight(1f)) } } } }
                Card(onClick = { nav.navigate("user/${car.host.id}") }) {
                    Line(gap = 14) { Initial(car.host.name, 54); Column(Modifier.weight(1f)) { Muted(S.hostedBy()); Txt(car.host.name, 18, HEAVY) }; Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = P.muted) }
                    Badges(car.host.badges)
                }
                car.description?.let { Part(S.description()) { Said(it, 16) } }
                if (car.features.isNotEmpty()) Part(S.features()) { Flow { car.features.forEach { Line(Modifier.clip(CircleShape).background(P.primarySoft).padding(horizontal = 14.dp, vertical = 8.dp), 6) { Icon(Icons.Rounded.Check, null, Modifier.size(16.dp), P.primary); Txt(it, 14, SEMI) } } } }
                Part(L("قبل ما تحجز", "Before you book")) { Card {
                    Pair(S.deposit(), money(car.deposit)); Muted(S.depositHint()); Divider(); Pair(S.cancelPolicy(), S[car.cancelPolicy]()); Muted(car.cancelPolicyText.of(lang)); Divider(); Pair(S.fuelPolicy(), S[car.fuelPolicy]())
                    Pair(L("الكيلو الزايد", "Extra kilometre"), money(car.extraKmPrice)); car.weekendPrice?.let { Pair(L("الجمعة والسبت", "Fridays and Saturdays"), money(it)) }; if (car.minDays > 1) Pair(L("أقل مدة", "Minimum trip"), daysText(car.minDays))
                } }
                if (car.extras.isNotEmpty()) Part(L("إضافات", "Extras")) { Card { car.extras.forEach { Pair(it.label.of(lang), perText(it.price, it.per)) } } }
                car.rules?.let { Part(S.rules()) { Said(it, 16) } }
                Part(S.reviews()) {
                    if (page.reviews.isEmpty()) Muted(L("لسا ما في تقييمات. كون أول واحد!", "No reviews yet. Be the first!"), 15) else Line(gap = 14) { Txt("%.1f".format(java.util.Locale.ROOT, car.rating), 44, HEAVY); Muted(L("من ${page.reviews.size} تقييم · ${car.trips} رحلة", "${page.reviews.size} ratings · ${car.trips} trips")) }
                    (if (allReviews) page.reviews else page.reviews.take(3)).forEach { r -> ReviewCard(r) }
                    if (page.reviews.size > 3 && !allReviews) Btn(L("اعرض كل التقييمات (${page.reviews.size})", "Show all ${page.reviews.size} reviews"), kind = Kind.Ghost) { allReviews = true }
                }
                if (me != null && !mine) Btn(S.report(), Icons.Rounded.Flag, Kind.Ghost, small = true) { reporting = true }
            }
        }
        Between(Modifier.statusBarsPadding().padding(horizontal = 16.dp, vertical = 10.dp)) {
            val round = Modifier.size(46.dp).clip(CircleShape).background(Color(0xB8070B12))
            IconButton({ nav.popBackStack() }, round) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, S.back(), tint = Color.White) }
            IconButton({ if (me == null) nav.navigate("auth") else task.run { session.api.call(if (page.favorite) "DELETE" else "PUT", "/v1/users/me/favorites/$id"); data.value = page.copy(favorite = !page.favorite) } }, round) { Icon(if (page.favorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder, L("المفضلة", "Favourite"), tint = if (page.favorite) Color(0xFFFF7A7E) else Color.White) }
        }
        Between(Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(horizontal = 14.dp, vertical = 14.dp).shadow(14.dp, CircleShape).background(Night.bar).border(1.dp, Night.line, CircleShape).padding(start = 24.dp, end = 10.dp, top = 10.dp, bottom = 10.dp)) {
            Column(Modifier.weight(1f).clickable(role = Role.Button) { dates = true }) { Txt(money(answer?.quote?.total ?: car.priceDay), 20, HEAVY, Color.White, max = 1); Txt(if (answer != null) "${S.total()} · ${daysText(trip.days)}" else S.perDay(), 12, color = Night.muted, max = 1) }
            Box(Modifier.clip(CircleShape).background(Night.mint).clickable(role = Role.Button, onClick = book).heightIn(min = 54.dp).padding(horizontal = 26.dp), Alignment.Center) { Txt(if (mine) S.hostMode() else if (car.instantBook) S.bookNow() else S.requestBook(), 16, BOLD, Color(0xFF04150E), max = 1) }
        }
    }
    if (dates) Sheet(L("مواعيد الرحلة", "Trip dates"), { dates = false }, { val a = answer; Btn(if (a == null) L("عم نحسب…", "Working it out…") else if (a.available) "${L("تمام", "Done")} · ${money(a.quote.total)}" else L("محجوزة، جرّب مواعيد ثانية", "Booked, try other dates"), enabled = a?.available == true) { dates = false } }) { TripDates(trip) { trip = it } }
    if (reporting) ReportSheet("car", id, { reporting = false }) { sent = true }
    if (sent) Notice(S.reportSent()) { sent = false }
}
@Composable private fun Part(title: String, content: @Composable ColumnScope.() -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { H2(title); content() }
@Composable fun perText(price: Double, per: String) = "${money(price)} ${if (per == "day") L("/يوم", "/day") else L("/رحلة", "/trip")}"
@Composable fun ReviewCard(r: jo.mishwar.app.core.Review, side: String? = null, more: @Composable () -> Unit = {}) = Card {
    Between { Txt(r.author, weight = BOLD); Stars(r.rating.toDouble()) }
    if (side != null) Muted(side, 12)
    r.comment?.let { Said(it, 14) }
    r.reply?.let { Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(P.chip).padding(10.dp)) { Txt(L("الرد", "Reply"), 12, BOLD); Said(it, 14) } }
    Muted(r.created_at.take(10), 12); more()
}

/** Reports a user, car, review or message. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun ReportSheet(type: String, id: String, onClose: () -> Unit, onSent: () -> Unit) {
    val api = LocalSession.current.api; val task = rememberTask(); var reason by remember { mutableStateOf("fraud") }; var details by remember { mutableStateOf("") }
    ModalBottomSheet(onClose, containerColor = P.card) {
        Column(Modifier.padding(20.dp), Arrangement.spacedBy(12.dp)) {
            H2(S.report())
            Flow { listOf("fraud", "harassment", "offensive", "fake_listing", "unsafe_car", "spam").forEach { r -> Chip(S["reason_$r"](), reason == r) { reason = r } } }
            Field(S.notes(), details, lines = 3, max = 1000) { details = it }
            ErrorBox(task.error)
            Btn(S.send(), kind = Kind.Danger, busy = task.busy != null) { task.run { api.call("POST", "/v1/safety/reports", body("targetType" to type, "targetId" to id, "reason" to reason, "details" to details.ifBlank { null })); onClose(); onSent() } }
        }
    }
}

/** Dates and plan may come ready from the car page or the assistant. */
@Composable fun BookScreen(id: String, start: String? = null, days: Int? = null, wanted: String? = null) {
    val session = LocalSession.current; val nav = LocalNav.current; val task = rememberTask()
    val page = rememberLoad(id) { session.api.get<CarPage>("/v1/cars/$id") }
    var trip by rememberSaveable { mutableStateOf(runCatching { Window(instant(start!!).atZone(ZoneId.systemDefault()), days!!.coerceIn(1, 60)) }.getOrElse { Window.next() }) }; var plan by rememberSaveable { mutableStateOf(wanted?.takeIf { it in listOf("basic", "standard", "premium") } ?: "standard") }; var delivery by rememberSaveable { mutableStateOf(false) }; var address by rememberSaveable { mutableStateOf("") }
    var message by rememberSaveable { mutableStateOf("") }; var code by rememberSaveable { mutableStateOf("") }; var promo by rememberSaveable { mutableStateOf<String?>(null) }; var credit by rememberSaveable { mutableStateOf(false) }
    val extras = remember { mutableStateListOf<String>() }; var answer by remember { mutableStateOf<QuoteAnswer?>(null) }; val chosen = extras.toList()
    val choices = { arrayOf("start" to trip.from, "end" to trip.to, "insurancePlan" to plan, "delivery" to delivery, "extras" to chosen, "promoCode" to promo, "useCredit" to credit) }
    // Asks again on every change, and drops the answer to older choices.
    LaunchedEffect(trip, plan, delivery, chosen, promo, credit) {
        try { answer = session.api.post("/v1/cars/$id/quote", body(*choices())) } catch (e: ApiError) { answer = null; task.error = e.message; if (promo != null) promo = null }
    }
    LoadedScreen(page.value?.car?.title ?: "", page) { p ->
        val car = p.car
        Card {
            TripDates(trip) { trip = it }; Muted("${L("التسليم", "Return")}: ${date(trip.to)}")
            answer?.let { if (!it.available) Txt(it.problem ?: L("السيارة محجوزة بهالفترة، جرّب تواريخ ثانية.", "Booked for these dates. Try other dates."), weight = SEMI, color = P.danger) }
        }
        H2(S.protection())
        listOf(Triple("basic", 0.0, 500.0), Triple("standard", 6.0, 200.0), Triple("premium", 12.0, 0.0)).forEach { (k, day, own) ->
            val on = plan == k; val shape = RoundedCornerShape(20.dp)
            Line(Modifier.fillMaxWidth().clip(shape).background(P.card).border(2.dp, if (on) P.primary else P.line, shape).selectable(on, role = Role.RadioButton) { plan = k }.padding(14.dp)) {
                RadioButton(on, null); Column(Modifier.weight(1f)) { Txt(S[k](), weight = BOLD); Muted("${S.deductible()}: ${money(own)}") }
                Txt(if (day > 0) money(day) + S.perDay() else L("مجاني", "Free"), weight = BOLD)
            }
        }
        if (car.deliveryAvailable) Card { Toggle("${S.delivery()} (+${money(car.deliveryFee)})", delivery) { delivery = it }; if (delivery) Field(S.address(), address) { address = it } }
        if (car.extras.isNotEmpty()) Card { H2(L("إضافات", "Extras")); car.extras.forEach { x -> Toggle(x.label.of(lang), x.key in extras, perText(x.price, x.per)) { if (it) extras += x.key else extras -= x.key } } }
        Card {
            Line { Field(L("كود خصم", "Promo code"), code, Modifier.weight(1f), options = KeyboardOptions(KeyboardCapitalization.Characters, false), max = 20) { code = it; task.error = null }
                Btn(if (promo != null) L("حذف", "Remove") else L("تطبيق", "Apply"), kind = Kind.Ghost, small = true, enabled = promo != null || code.trim().length >= 3, modifier = Modifier.padding(top = 22.dp)) { task.error = null; if (promo != null) { promo = null; code = "" } else promo = code.trim() } }
            session.me?.user?.credit?.let { if (it > 0) Toggle("${L("استخدم رصيدي", "Use my credit")} (${money(it)})", credit) { on -> credit = on } }
        }
        Field(S.messageHost(), message, hint = S.payInApp(), lines = 3, max = 600) { message = it }
        answer?.quote?.let { q ->
            Card {
                Pair("${money(q.averageDay)} × ${q.days}", money(q.subtotal)); if (q.discount > 0) Pair(S.discount(), "-${money(q.discount)}"); Pair(S.serviceFee(), money(q.serviceFee)); Pair(S.insuranceFee(), money(q.insuranceFee))
                if (q.deliveryFee > 0) Pair(S.deliveryFee(), money(q.deliveryFee)); if (q.extrasFee > 0) Pair(L("إضافات", "Extras"), money(q.extrasFee))
                if (q.promoDiscount > 0) Pair("${L("كود", "Code")} ${q.promoCode}", "-${money(q.promoDiscount)}"); if (q.creditUsed > 0) Pair(L("رصيدك", "Your credit"), "-${money(q.creditUsed)}")
                Divider(); Pair(S.total(), money(q.total), true); Muted("+ ${S.deposit()} ${money(q.deposit)} — ${S.depositHint()}", 12)
            }
        }
        ErrorBox(task.error)
        Btn(if (car.instantBook) S.bookNow() else S.requestBook(), Icons.Rounded.VerifiedUser, busy = task.busy != null, enabled = answer?.available == true && (!delivery || address.length >= 5)) {
            task.run {
                val b = session.api.post<BookingBox>("/v1/bookings", body("carId" to id, *choices(), "deliveryAddress" to if (delivery) address else null, "message" to message.ifBlank { null }))
                if (credit) session.reload()
                nav.navigate("trip/${b.booking.id}") { popUpTo("car/{id}") }
            }
        }
        Muted(L("ما رح ينخصم إشي قبل ما توقّع العقد وتأكد الدفع.", "You won't be charged until you sign the agreement and confirm payment."), 12, Modifier.fillMaxWidth(), true)
    }
}
