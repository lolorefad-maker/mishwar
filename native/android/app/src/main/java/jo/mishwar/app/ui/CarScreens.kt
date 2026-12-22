package jo.mishwar.app.ui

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
    var reporting by remember { mutableStateOf(false) }; var sent by remember { mutableStateOf(false) }
    val page = data.value ?: return Column(Modifier.fillMaxSize().background(P.bg).statusBarsPadding().padding(16.dp)) { if (data.error != null) ErrorBox(data.error) else Spinner() }
    val car = page.car; val me = session.me; val mine = me?.user?.id == car.host.id
    Column(Modifier.fillMaxSize().background(P.bg)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState())) {
            Box {
                val pager = rememberPagerState { car.photos.size.coerceAtLeast(1) }
                HorizontalPager(pager) { CarHero(car, 300, it) }
                Between(Modifier.statusBarsPadding().padding(12.dp)) {
                    IconButton({ nav.popBackStack() }, Modifier.clip(CircleShape).background(Color(0x73000000))) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, S.back(), tint = Color.White) }
                    IconButton({ if (me == null) nav.navigate("auth") else task.run { session.api.call(if (page.favorite) "DELETE" else "PUT", "/v1/users/me/favorites/$id"); data.value = page.copy(favorite = !page.favorite) } }, Modifier.clip(CircleShape).background(Color(0x73000000))) {
                        Icon(if (page.favorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder, L("المفضلة", "Favourite"), tint = if (page.favorite) Color(0xFFFF5A5F) else Color.White)
                    }
                }
                if (car.photos.size > 1) Txt("${pager.currentPage + 1}/${car.photos.size}", 12, color = Color.White, modifier = Modifier.align(Alignment.BottomEnd).padding(12.dp))
            }
            Column(Modifier.padding(16.dp), Arrangement.spacedBy(14.dp)) {
                Txt("${car.title} ${car.year}", 24, HEAVY)
                Flow(10) { Stars(car.rating, car.reviews); Muted("· ${car.trips} ${S.trips_n()}", 15); Muted("· ${cityName(car.city)}${car.area?.let { " · $it" } ?: ""}", 15) }
                Flow {
                    listOfNotNull("${car.seats} ${S.seats()}", S[car.transmission](), S[car.fuel](), "${car.mileageLimit} ${S.kmDay()}", if (car.instantBook) "⚡ ${S.instant()}" else null, if (car.deliveryAvailable) "${S.delivery()} ${money(car.deliveryFee)}" else null)
                        .forEach { Box(Modifier.clip(CircleShape).background(P.chip).padding(horizontal = 12.dp, vertical = 8.dp)) { Txt(it, 13, SEMI) } }
                }
                Card(onClick = { nav.navigate("user/${car.host.id}") }) {
                    Line { Initial(car.host.name, 46); Column(Modifier.weight(1f)) { Muted(S.hostedBy(), 12); Txt(car.host.name, 16, BOLD) }; Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, tint = P.muted) }
                    Badges(car.host.badges)
                }
                car.description?.let { H2(S.description()); Said(it) }
                if (car.features.isNotEmpty()) { H2(S.features()); Flow(10) { car.features.forEach { Line(gap = 4) { Icon(Icons.Rounded.CheckCircle, null, Modifier.size(16.dp), P.primary); Txt(it, 14) } } } }
                Card {
                    Pair(S.cancelPolicy(), S[car.cancelPolicy]()); Muted(car.cancelPolicyText.of(lang)); Divider(); Pair(S.fuelPolicy(), S[car.fuelPolicy]()); Divider(); Pair(S.deposit(), money(car.deposit)); Muted(S.depositHint())
                }
                if (car.extras.isNotEmpty()) { H2(L("إضافات", "Extras")); car.extras.forEach { Pair(it.label.of(lang), perText(it.price, it.per)) } }
                Card {
                    car.weekendPrice?.let { Pair(L("الجمعة والسبت", "Fridays and Saturdays"), money(it)) }
                    Pair(L("الكيلو الزايد", "Extra kilometre"), money(car.extraKmPrice)); if (car.minDays > 1) Pair(L("أقل مدة", "Minimum trip"), daysText(car.minDays))
                }
                car.rules?.let { H2(S.rules()); Said(it) }
                H2("${S.reviews()} (${page.reviews.size})")
                page.reviews.forEach { r -> ReviewCard(r) }
                if (me != null && !mine) Btn(S.report(), Icons.Rounded.Flag, Kind.Ghost, small = true) { reporting = true }
            }
        }
        Between(Modifier.background(P.card).navigationBarsPadding().padding(14.dp)) {
            Line(gap = 2) { Txt(money(car.priceDay), 20, HEAVY); Muted(S.perDay(), 14) }
            if (mine) Btn(S.hostMode(), kind = Kind.Dark, small = true) { nav.navigate("host") }
            else Btn(if (car.instantBook) S.bookNow() else S.requestBook(), if (car.instantBook) Icons.Rounded.FlashOn else Icons.AutoMirrored.Rounded.Send, small = true) { nav.navigate(when { me == null -> "auth"; me.user.kycStatus != "verified" -> "verify"; else -> "book/$id" }) }
        }
    }
    if (reporting) ReportSheet("car", id, { reporting = false }) { sent = true }
    if (sent) Notice(S.reportSent()) { sent = false }
}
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

@Composable fun BookScreen(id: String) {
    val session = LocalSession.current; val nav = LocalNav.current; val task = rememberTask()
    val page = rememberLoad(id) { session.api.get<CarPage>("/v1/cars/$id") }
    var trip by rememberSaveable { mutableStateOf(Window.next()) }; var plan by rememberSaveable { mutableStateOf("standard") }; var delivery by rememberSaveable { mutableStateOf(false) }; var address by rememberSaveable { mutableStateOf("") }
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
