package jo.mishwar.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.automirrored.rounded.List
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import coil3.compose.AsyncImage
import coil3.request.ImageRequest
import coil3.request.crossfade
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MarkerComposable
import com.google.maps.android.compose.rememberCameraPositionState
import com.google.maps.android.compose.rememberUpdatedMarkerState
import jo.mishwar.app.BuildConfig
import jo.mishwar.app.core.*
import jo.mishwar.app.tab
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

// ---------------- Trip dates ----------------
data class Window(val start: ZonedDateTime, val days: Int) : java.io.Serializable {
    val from get() = start.toInstant().toString(); val to get() = start.plusHours(24L * days).toInstant().toString()
    companion object { fun next() = Window(LocalDate.now().plusDays(1).atTime(10, 0).atZone(ZoneId.systemDefault()), 2) }
}
@Composable fun daysText(n: Int) = if (lang == "ar") when (n) { 1 -> "يوم"; 2 -> "يومين"; in 3..10 -> "$n أيام"; else -> "$n يوم" } else if (n == 1) "1 day" else "$n days"
@Composable fun DayStepper(days: Int, onChange: (Int) -> Unit) = Between(Modifier.clip(RoundedCornerShape(14.dp)).background(P.chip).padding(4.dp)) {
    IconButton({ onChange((days - 1).coerceAtLeast(1)) }) { Icon(Icons.Rounded.RemoveCircle, L("يوم أقل", "One day less"), Modifier.size(28.dp), P.text) }
    Txt(daysText(days), 16, BOLD)
    IconButton({ onChange((days + 1).coerceAtMost(60)) }) { Icon(Icons.Rounded.AddCircle, L("يوم زيادة", "One day more"), Modifier.size(28.dp), P.primary) }
}
@Composable fun TripDates(w: Window, onChange: (Window) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
    Txt(S.pickup(), 13, SEMI, P.muted)
    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) { items(21) { i -> val d = LocalDate.now().plusDays(i.toLong()); Chip(day(d, "EEE d MMM"), d == w.start.toLocalDate()) { onChange(w.copy(start = w.start.with(d))) } } }
    LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(listOf(8, 10, 12, 15, 18, 21).filter { w.start.toLocalDate() != LocalDate.now() || it > LocalTime.now().hour }) { h -> Chip("%02d:00".format(java.util.Locale.ROOT, h), w.start.hour == h) { onChange(w.copy(start = w.start.with(LocalTime.of(h, 0)))) } }
    }
    DayStepper(w.days) { onChange(w.copy(days = it)) }
}
@Composable fun carsText(n: Int) = if (lang == "ar") when { n == 1 -> "سيارة وحدة"; n == 2 -> "سيارتين"; n % 100 in 3..10 -> "$n سيارات"; else -> "$n سيارة" } else if (n == 1) "1 car" else "$n cars"

// ---------------- Car pictures and cards ----------------
/** The owner's photo, fading in over a dark backdrop; without one, the drawn car in front of its own name in giant letters. */
@Composable fun CarHero(car: Car, height: Int, photo: Int = 0) {
    val url = car.photos.getOrNull(photo); var broken by remember(url) { mutableStateOf(false) }
    if (url != null && !broken) return Box(Modifier.fillMaxWidth().height(height.dp).background(Brush.verticalGradient(listOf(Color(0xFF1A212C), Color(0xFF2B3340))))) {
        AsyncImage(ImageRequest.Builder(LocalContext.current).data(url).crossfade(350).build(), car.title, Modifier.fillMaxSize(), contentScale = ContentScale.Crop, onError = { broken = true })
        Box(Modifier.fillMaxWidth().height(minOf(80, height * 2 / 5).dp).background(Brush.verticalGradient(listOf(Color(0x47070B12), Color.Transparent))))
    }
    val g = typeColors[car.type] ?: typeColors.getValue("sedan"); val word = car.make.uppercase(); val flip = lang == "ar"
    BoxWithConstraints(Modifier.fillMaxWidth().height(height.dp).background(Brush.verticalGradient(0f to g[0], 0.62f to g[1], 1f to g[2])).semantics { contentDescription = car.title }) {
        val w = maxWidth.value; val letter = minOf(height * 0.5f, w * 1.12f / maxOf(4, word.length)); val art = minOf(w * 0.88f, height * 1.9f).toInt()
        Txt(word, letter.toInt(), HEAVY, Color(0x29FFFFFF), Modifier.fillMaxWidth().padding(top = (height * 0.44f - letter * 0.78f).coerceAtLeast(0f).dp).clearAndSetSemantics {}, center = true, max = 1)
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height((height * 0.17f).dp).background(Color(0x8C080A0E)))
        CarArt(car.type, art, Modifier.align(Alignment.BottomCenter).padding(bottom = (height * 0.07f).dp), flip, height > 130)
    }
}
@Composable fun Tag(text: String, icon: ImageVector, gold: Boolean = false) = Line(Modifier.clip(CircleShape).background(if (gold) Color(0xFFF5D27A) else Color(0xC7070B12)).heightIn(min = 28.dp).padding(horizontal = 11.dp), 5) {
    val c = if (gold) Color(0xFF2B2005) else Color.White; Icon(icon, null, Modifier.size(13.dp), if (gold) c else Night.amber); Txt(text, 12, BOLD, c)
}
@Composable private fun Rating(car: Car, color: Color = P.text, soft: Color = P.muted) = if (car.reviews == 0) Txt(S.newListing(), 13, BOLD, if (color == P.text) P.primary else color)
    else Line(gap = 4) { Icon(Icons.Rounded.Star, null, Modifier.size(15.dp), P.star); Txt("%.1f".format(java.util.Locale.ROOT, car.rating), 14, BOLD, color); Txt("(${car.reviews})", 13, color = soft) }

/** The photo leads, then name, trust and the full price for the chosen dates. */
@Composable fun CarCard(car: Car, modifier: Modifier = Modifier, height: Int = 224) {
    val nav = LocalNav.current; val total = car.quote?.total
    Column(modifier.fillMaxWidth().tap { nav.navigate("car/${car.id}") }, Arrangement.spacedBy(12.dp)) {
        Box(Modifier.clip(RoundedCornerShape(24.dp))) {
            CarHero(car, height)
            Line(Modifier.padding(12.dp), 6) { if (car.instantBook) Tag(S.instant(), Icons.Rounded.FlashOn); if (car.deliveryAvailable) Tag(L("توصيل", "Delivery"), Icons.Rounded.NearMe) }
        }
        Row(Modifier.padding(horizontal = 2.dp), Arrangement.spacedBy(12.dp)) {
            Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                Txt("${car.title} ${car.year}", if (height < 200) 16 else 18, HEAVY, max = 1)
                Flow(6) { Rating(car); if (car.trips > 0) Muted("· ${car.trips} ${S.trips_n()}"); if ("superhost" in car.host.badges) Line(gap = 3) { Icon(Icons.Rounded.EmojiEvents, null, Modifier.size(13.dp), P.gold); Txt(S.superhost(), 13, SEMI, P.gold) } }
                Line(gap = 4) { Icon(Icons.Rounded.LocationOn, null, Modifier.size(14.dp), P.muted); Txt(cityName(car.city) + (car.area?.let { " · $it" } ?: ""), 13, color = P.muted, max = 1) }
            }
            Column(horizontalAlignment = Alignment.End) { Txt(money(total ?: car.priceDay), 19, HEAVY); Muted(if (total != null) "${L("المجموع", "total")} · ${money(car.priceDay)}${S.perDay()}" else S.perDay(), 12) }
        }
    }
}
/** Tall poster card for the featured rail. */
@Composable fun FeatureCard(car: Car, width: Int) {
    val nav = LocalNav.current; val h = maxOf(216, (width / 1.45).toInt())
    Box(Modifier.tap("${car.title}, ${money(car.priceDay)}") { nav.navigate("car/${car.id}") }.width(width.dp).clip(RoundedCornerShape(32.dp)).background(Night.base)) {
        Column {
            Box { CarHero(car, h); Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(40.dp).background(Brush.verticalGradient(listOf(Color.Transparent, Night.base)))) }
            Line(Modifier.heightIn(min = 96.dp).padding(horizontal = 18.dp), 10) {
                Column(Modifier.weight(1f)) { Txt(car.title, 19, HEAVY, Color.White, max = 1); Line { Rating(car, Color.White, Night.muted); Txt(cityName(car.city), 13, color = Night.muted, max = 1) } }
                Box(Modifier.clip(CircleShape).background(Color.White).padding(horizontal = 14.dp, vertical = 9.dp)) { Txt(money(car.priceDay), 15, HEAVY, Night.base) }
            }
        }
        Box(Modifier.padding(14.dp)) { if ("superhost" in car.host.badges) Tag(S.superhost(), Icons.Rounded.EmojiEvents, true) else if (car.instantBook) Tag(S.instant(), Icons.Rounded.FlashOn) }
    }
}

// ---------------- Map ----------------
@Composable private fun Pin(car: Car, on: Boolean) = Box(Modifier.shadow(4.dp, CircleShape).clip(CircleShape).background(if (on) P.primary else P.card).padding(horizontal = 10.dp, vertical = 5.dp)) { Txt(number(car.priceDay), 13, HEAVY, if (on) P.onPrimary else P.text) }
/** Google Maps when a key is set in gradle.properties, otherwise a plain price map. Spots are approximate until a trip is confirmed. */
@Composable fun CarMap(cars: List<Car>, selected: String?, modifier: Modifier = Modifier, onSelect: (String) -> Unit) {
    val pins = cars.filter { it.lat != null && it.lng != null }; if (pins.isEmpty()) return
    val south = pins.minOf { it.lat!! }; val north = pins.maxOf { it.lat!! }; val west = pins.minOf { it.lng!! }; val east = pins.maxOf { it.lng!! }
    val frame = modifier.fillMaxSize()
    if (BuildConfig.HAS_MAPS) {
        val span = maxOf(north - south, east - west, 0.05)
        val camera = rememberCameraPositionState { position = CameraPosition.fromLatLngZoom(LatLng((south + north) / 2, (west + east) / 2), (Math.log(360 / span) / Math.log(2.0) - 0.7).toFloat()) }
        GoogleMap(frame, cameraPositionState = camera) {
            pins.forEach { p -> MarkerComposable(p.id, p.id == selected, state = rememberUpdatedMarkerState(LatLng(p.lat!!, p.lng!!)), title = p.title, onClick = { onSelect(p.id); true }) { Pin(p, p.id == selected) } }
        }
        return
    }
    // A map has the same left and right in every language.
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) { BoxWithConstraints(frame.background(P.primarySoft).padding(top = 120.dp, bottom = 190.dp)) {
        pins.forEach { p ->
            val x = (maxWidth - 90.dp) * ((p.lng!! - west) / maxOf(east - west, 0.02)).toFloat(); val y = (maxHeight - 60.dp) * ((north - p.lat!!) / maxOf(north - south, 0.02)).toFloat()
            Box(Modifier.absoluteOffset(20.dp + x, 14.dp + y).zIndex(if (p.id == selected) 1f else 0f).clickable(role = Role.Button) { onSelect(p.id) }.semantics { contentDescription = "${p.title} ${number(p.priceDay)}" }) { Pin(p, p.id == selected) }
        }
    } }
}

// ---------------- Search ----------------
private const val HERO = 430
@Composable fun ExploreScreen() {
    val session = LocalSession.current; val nav = LocalNav.current; val tabSpace = LocalTabSpace.current; val me = session.me
    var city by rememberSaveable { mutableStateOf<String?>(null) }; var type by rememberSaveable { mutableStateOf<String?>(null) }; var sort by rememberSaveable { mutableStateOf("recommended") }
    var instant by rememberSaveable { mutableStateOf(false) }; var delivery by rememberSaveable { mutableStateOf(false) }; var map by rememberSaveable { mutableStateOf(false) }; var sheet by rememberSaveable { mutableStateOf(false) }; var pin by rememberSaveable { mutableStateOf<String?>(null) }
    var trip by rememberSaveable { mutableStateOf(Window.next()) }
    val cars = rememberLoad(city, type, sort, instant, delivery, trip) {
        session.api.get<Items<Car>>("/v1/cars?start=${trip.from}&end=${trip.to}&sort=$sort" + (city?.let { "&city=${it.replace(" ", "%20")}" } ?: "") + (type?.let { "&type=$it" } ?: "") + (if (instant) "&instant=true" else "") + if (delivery) "&delivery=true" else "").items
    }
    val found = cars.value; val filters = listOf(city != null, type != null, instant, delivery, sort != "recommended").count { it }
    val featured = if (filters > 0) emptyList() else found.orEmpty().filter { it.reviews > 0 }.sortedWith(compareByDescending<Car> { it.rating }.thenByDescending { it.reviews }).take(5)
    val places = if (filters > 0) emptyList() else found.orEmpty().groupBy { it.city }.entries.sortedByDescending { it.value.size } // only cities that really have cars for these dates
    val place = city?.let { cityName(it) } ?: S.allCities(); val list = rememberLazyListState(); val scrolled by remember { derivedStateOf { list.firstVisibleItemIndex > 0 } }
    val clear = { city = null; type = null; instant = false; delivery = false; sort = "recommended" }
    val rail = PaddingValues(horizontal = 16.dp); LightClock(!scrolled && !map); BackHandler(map) { map = false }

    Box(Modifier.fillMaxSize().background(P.bg)) {
        LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(bottom = tabSpace + 60.dp)) {
            item(key = "hero") { Box {
                DuskScene(Modifier.padding(bottom = 40.dp).fillMaxWidth().height(HERO.dp + WindowInsets.statusBars.asPaddingValues().calculateTopPadding()), road = 84, car = 0.7f)
                Column(Modifier.statusBarsPadding().padding(20.dp), Arrangement.spacedBy(20.dp)) {
                    Between {
                        Txt(S.appName(), 22, HEAVY, Color.White)
                        Box(Modifier.clip(CircleShape).background(Night.glass).border(1.dp, Night.line, CircleShape).clickable(role = Role.Button) { if (me != null) nav.tab("profile") else nav.navigate("auth") }.heightIn(min = 44.dp).padding(horizontal = 16.dp), Alignment.Center) { Txt(if (me != null) "${S.welcome()} ${me.user.name.substringBefore(' ')}" else S.signIn(), 14, SEMI, Color.White) }
                    }
                    Rise { Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { Txt(L("وين مشوارك؟", "Where to next?"), 40, HEAVY, Color.White); Txt(S.tagline(), 16, color = Night.muted, modifier = Modifier.widthIn(max = 320.dp)) } }
                }
                Line(Modifier.align(Alignment.BottomCenter).padding(horizontal = 16.dp).tap("${S.search()}: $place, ${daysText(trip.days)}") { sheet = true }.shadow(12.dp, RoundedCornerShape(24.dp)).background(P.card).border(1.dp, P.line, RoundedCornerShape(24.dp)).padding(start = 20.dp, end = 12.dp, top = 12.dp, bottom = 12.dp), 14) {
                    Column(Modifier.weight(1f)) { Muted(L("من وين", "Pick up")); Txt(place, 16, BOLD, max = 1) }
                    Box(Modifier.size(1.dp, 34.dp).background(P.line))
                    Column(Modifier.weight(1.3f)) { Muted("${L("متى", "When")} · ${daysText(trip.days)}"); Txt(shortDay(trip.from, lang), 16, BOLD, max = 1) }
                    Box(Modifier.size(52.dp).clip(CircleShape).background(P.primary), Alignment.Center) { Icon(Icons.Rounded.Search, null, Modifier.size(24.dp), P.onPrimary) }
                }
            } }
            item(key = "types") { LazyRow(Modifier.padding(vertical = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), contentPadding = rail) { items(TYPES) { x ->
                val on = type == x; val shape = RoundedCornerShape(20.dp)
                Column(Modifier.tap(typeName(x)) { type = if (on) null else x }.size(104.dp, 88.dp).clip(shape).background(if (on) P.ink else P.card).border(1.dp, if (on) P.ink else P.line, shape).padding(bottom = 8.dp), Arrangement.spacedBy(6.dp, Alignment.Bottom), Alignment.CenterHorizontally) { CarArt(x, 78, flip = lang == "ar", lights = false); Txt(typeName(x), 14, SEMI, if (on) P.bg else P.text) }
            } } }
            if (featured.size > 1) item(key = "featured") { Column(Modifier.padding(bottom = 28.dp), Arrangement.spacedBy(14.dp)) {
                Box(Modifier.padding(horizontal = 20.dp)) { H2(L("الأعلى تقييماً", "Loved by renters")) }
                LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp), contentPadding = rail) { itemsIndexed(featured, { _, c -> c.id }) { i, c -> Rise(i) { FeatureCard(c, 300) } } }
            } }
            if (places.size > 1) item(key = "places") { Column(Modifier.padding(bottom = 28.dp), Arrangement.spacedBy(14.dp)) {
                Box(Modifier.padding(horizontal = 20.dp)) { H2(L("وين رايح؟", "Pick a place")) }
                LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp), contentPadding = rail) { items(places, { it.key }) { (c, own) -> PlaceCard(c, cityName(c), "${carsText(own.size)} · ${L("من", "from")} ${money(own.minOf { it.priceDay })}") { city = c } } }
            } }
            if (filters == 0) item(key = "assistant") {
                Line(Modifier.padding(horizontal = 16.dp).tap { nav.tab("assistant") }.fillMaxWidth().clip(RoundedCornerShape(24.dp)).background(P.primarySoft).padding(18.dp), 14) {
                    Box(Modifier.size(48.dp).clip(CircleShape).background(P.primary), Alignment.Center) { Icon(Icons.Rounded.AutoAwesome, null, Modifier.size(22.dp), P.onPrimary) }
                    Column(Modifier.weight(1f)) { Txt(L("احكيلنا ميزانيتك", "Tell us your budget"), 17, HEAVY); Muted(L("المساعد بلاقيلك السيارة الأنسب إلها", "The assistant finds the car that fits it"), 14) }
                    Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, Modifier.size(20.dp), P.primary)
                }
            }
            item(key = "filters") { Column(Modifier.padding(top = 24.dp, bottom = 16.dp), Arrangement.spacedBy(14.dp)) {
                Box(Modifier.padding(horizontal = 20.dp)) { H2(if (found != null) L("متاح ${carsText(found.size)}", "${carsText(found.size)} available") else L("عم ندوّر…", "Searching…")) }
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = rail) {
                    item { Chip(if (filters > 0) "${S.filters()} ($filters)" else S.filters(), filters > 0, Icons.Rounded.Tune) { sheet = true } }
                    item { Chip(L("الأرخص", "Lowest price"), sort == "price_asc", Icons.Rounded.Sell) { sort = if (sort == "price_asc") "recommended" else "price_asc" } }
                    item { Chip(L("الأعلى تقييماً", "Top rated"), sort == "rating", Icons.Rounded.StarBorder) { sort = if (sort == "rating") "recommended" else "rating" } }
                    item { Chip(S.instant(), instant, Icons.Rounded.FlashOn) { instant = !instant } }
                    item { Chip(L("توصيل لعندك", "Delivered to you"), delivery, Icons.Rounded.NearMe) { delivery = !delivery } }
                }
                Column(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(14.dp)) {
                    ErrorBox(cars.error); if (found == null && cars.error == null) repeat(2) { Box(Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(24.dp)).background(P.chip)) }
                    if (found?.isEmpty() == true) { Empty(S.noCars()); if (filters > 0) Btn(L("امسح الفلاتر", "Clear filters"), kind = Kind.Ghost, onClick = clear) }
                }
            } }
            items(found.orEmpty(), { it.id }) { Box(Modifier.padding(horizontal = 16.dp).padding(bottom = 28.dp)) { CarCard(it) } }
            item(key = "why") { Column(Modifier.padding(20.dp), Arrangement.spacedBy(20.dp)) {
                H2(L("ليش مشوار؟", "Why Mishwar"))
                listOf(Triple(Icons.Rounded.VerifiedUser, L("ناس موثّقة", "Verified people"), L("الكل بيوثّق هويته قبل ما يستأجر أو يأجّر.", "Everyone verifies their ID before renting or hosting.")),
                    Triple(Icons.Rounded.PhotoCamera, L("صور قبل وبعد", "Photos before and after"), L("السيارة بتتصوّر عند الاستلام والتسليم، فبيضل في دليل.", "The car is photographed at pick-up and return, so there is always a record.")),
                    Triple(Icons.Rounded.ReceiptLong, L("السعر واضح من الأول", "The full price up front"), L("المجموع اللي بتشوفه شامل رسوم الخدمة والحماية.", "The total you see includes the service fee and protection."))).forEach { (icon, title, text) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) { Icon(icon, null, Modifier.size(26.dp), P.primary); Column { Txt(title, 17, BOLD); Muted(text, 15) } }
                }
            } }
            item(key = "host") { Box(Modifier.padding(16.dp).clip(RoundedCornerShape(32.dp))) {
                DuskScene(Modifier.fillMaxWidth().height(330.dp), "luxury", lang != "ar", 50, 0.62f)
                Column(Modifier.padding(22.dp), Arrangement.spacedBy(6.dp)) {
                    Txt(S.listYourCar(), 26, HEAVY, Color.White); Txt(S.becomeHost(), 15, color = Night.muted)
                    Box(Modifier.padding(top = 10.dp).clip(CircleShape).background(Color.White).clickable(role = Role.Button) { nav.navigate(when { me == null -> "auth"; me.user.kycStatus != "verified" -> "verify"; else -> "host/new" }) }.heightIn(min = 48.dp).padding(horizontal = 22.dp), Alignment.Center) { Txt(S.newCar(), 15, BOLD, Night.base) }
                }
            } }
        }
        val bar = @Composable { extra: String -> Line(Modifier.fillMaxWidth().shadow(6.dp, CircleShape).clip(CircleShape).background(P.card).clickable(role = Role.Button) { sheet = true }.heightIn(min = 50.dp).padding(horizontal = 18.dp), 10) { Icon(Icons.Rounded.Search, S.search(), Modifier.size(20.dp), P.primary); Txt("$place · ${shortDay(trip.from, lang)}", weight = BOLD, modifier = Modifier.weight(1f), max = 1); Muted(extra, 14) } }
        if (scrolled && !map) Box(Modifier.fillMaxWidth().background(P.bg).statusBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp)) { bar(daysText(trip.days)) }
        if (map && !found.isNullOrEmpty()) Box(Modifier.fillMaxSize().background(P.bg)) {
            CarMap(found, pin) { pin = it }
            Column(Modifier.statusBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp), Arrangement.spacedBy(8.dp)) { bar(carsText(found.size)); if (pin == null) Muted(L("اضغط على سعر لتشوف السيارة. المواقع تقريبية لحد ما يتأكد الحجز.", "Tap a price to see the car. Spots are approximate until a trip is confirmed."), 13, Modifier.fillMaxWidth(), true) }
            found.find { it.id == pin }?.let { c -> Box(Modifier.align(Alignment.BottomCenter).padding(start = 16.dp, end = 16.dp, bottom = tabSpace + 64.dp).shadow(10.dp, RoundedCornerShape(24.dp)).background(P.card).padding(10.dp)) { CarCard(c, height = 120) } }
        }
        if (!found.isNullOrEmpty()) Line(Modifier.align(Alignment.BottomCenter).padding(bottom = tabSpace + 4.dp).tap { map = !map; pin = null }.shadow(8.dp, CircleShape).background(P.ink).heightIn(min = 48.dp).padding(horizontal = 20.dp)) {
            Icon(if (map) Icons.AutoMirrored.Rounded.List else Icons.Rounded.Map, null, Modifier.size(18.dp), P.bg); Txt(if (map) L("القائمة", "List") else L("الخريطة", "Map"), 15, BOLD, P.bg)
        }
    }
    if (sheet) Sheet(L("خطّط مشوارك", "Plan your trip"), { sheet = false }, { Btn(if (found == null) L("عم ندوّر…", "Searching…") else if (found.isEmpty()) L("ما في نتائج", "No results") else L("اعرض ${carsText(found.size)}", "Show ${carsText(found.size)}"), enabled = !found.isNullOrEmpty()) { sheet = false } }) {
        H2(S.whereTo()); Flow { Chip(S.allCities(), city == null) { city = null }; CITIES.forEach { c -> Chip(cityName(c), city == c) { city = if (city == c) null else c } } }
        H2(L("متى وكم يوم؟", "When, and for how long?")); TripDates(trip) { trip = it }
        H2(S.type()); Flow { TYPES.forEach { x -> Chip(typeName(x), type == x) { type = if (type == x) null else x } } }
        H2(L("الترتيب والحجز", "Sort and booking")); Flow { Chip(S.instant(), instant, Icons.Rounded.FlashOn) { instant = !instant }; listOf("recommended" to S.sortRecommended, "price_asc" to S.sortPrice, "rating" to S.sortRating).forEach { (k, label) -> Chip(label(), sort == k) { sort = k } } }
    }
}
