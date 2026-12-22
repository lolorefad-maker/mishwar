package jo.mishwar.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.absoluteOffset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.List
import androidx.compose.material.icons.rounded.AddCircle
import androidx.compose.material.icons.rounded.AirportShuttle
import androidx.compose.material.icons.rounded.AirlineSeatReclineNormal
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.ElectricCar
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.FlashOn
import androidx.compose.material.icons.rounded.LocalGasStation
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.RemoveCircle
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.SwapVert
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import coil3.compose.AsyncImage
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MarkerComposable
import com.google.maps.android.compose.rememberCameraPositionState
import com.google.maps.android.compose.rememberUpdatedMarkerState
import jo.mishwar.app.BuildConfig
import jo.mishwar.app.core.Car
import jo.mishwar.app.core.Items
import jo.mishwar.app.core.S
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

// ---------------- Car pictures and cards ----------------
@Composable fun CarHero(car: Car, height: Int, photo: Int = 0) {
    val url = car.photos.getOrNull(photo); val (a, b) = typeColors[car.type] ?: typeColors.getValue("sedan")
    Box(Modifier.fillMaxWidth().height(height.dp).background(Brush.linearGradient(listOf(a, b))), Alignment.Center) {
        if (url != null) AsyncImage(url, car.title, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(when (car.type) { "electric" -> Icons.Rounded.ElectricCar; "van" -> Icons.Rounded.AirportShuttle; else -> Icons.Rounded.DirectionsCar }, null, Modifier.size((height * 0.4).dp), Color.White.copy(alpha = 0.92f))
            Txt(car.make.uppercase(), 13, BOLD, Color.White.copy(alpha = 0.75f))
        }
    }
}
@Composable private fun Tag(text: String, icon: androidx.compose.ui.graphics.vector.ImageVector, bg: Color, tint: Color = Color.White) = Line(Modifier.clip(CircleShape).background(bg).padding(horizontal = 8.dp, vertical = 4.dp), 4) { Icon(icon, null, Modifier.size(12.dp), tint); Txt(text, 11, BOLD, Color.White) }
@Composable fun CarCard(car: Car, modifier: Modifier = Modifier, height: Int = 190) {
    val nav = LocalNav.current; val shape = RoundedCornerShape(20.dp)
    Column(modifier.fillMaxWidth().clip(shape).background(P.card).clickable(role = Role.Button) { nav.navigate("car/${car.id}") }) {
        Box {
            CarHero(car, height)
            Line(Modifier.padding(10.dp), 6) {
                if (car.instantBook) Tag(S.instant(), Icons.Rounded.FlashOn, Color(0xBF0B1220), Color(0xFFFFD25A))
                if ("superhost" in car.host.badges) Tag(S.superhost(), Icons.Rounded.EmojiEvents, Color(0xFF7A590C))
            }
        }
        Column(Modifier.padding(14.dp), Arrangement.spacedBy(6.dp)) {
            Between { Txt("${car.title} ${car.year}", 16, BOLD, modifier = Modifier.weight(1f), max = 1); if (car.reviews > 0) Stars(car.rating, car.reviews) else Txt(S.newListing(), 12, BOLD, P.primary) }
            Line(gap = 4) { Icon(Icons.Rounded.LocationOn, null, Modifier.size(14.dp), P.muted); Muted(cityName(car.city) + (car.area?.let { " · $it" } ?: "")) }
            Line(gap = 4) {
                Icon(Icons.Rounded.AirlineSeatReclineNormal, null, Modifier.size(14.dp), P.muted); Muted("${car.seats}  ")
                Icon(Icons.Rounded.Settings, null, Modifier.size(14.dp), P.muted); Muted("${S[car.transmission]()}  ")
                Icon(Icons.Rounded.LocalGasStation, null, Modifier.size(14.dp), P.muted); Muted(S[car.fuel]())
            }
            Between { Line(gap = 2) { Txt(money(car.priceDay), 17, HEAVY); Muted(S.perDay()) }; car.quote?.let { Muted("${S.total()}: ${money(it.total)}") } }
        }
    }
}

// ---------------- Map ----------------
@Composable private fun Pin(car: Car, on: Boolean) = Box(Modifier.clip(CircleShape).background(if (on) P.primary else P.card).padding(horizontal = 10.dp, vertical = 5.dp)) { Txt(number(car.priceDay), 13, HEAVY, if (on) P.onPrimary else P.text) }
/** Google Maps when a key is set in gradle.properties, otherwise a plain price map. Spots are approximate until a trip is confirmed. */
@Composable fun CarMap(cars: List<Car>, selected: String?, onSelect: (String) -> Unit) {
    val pins = cars.filter { it.lat != null && it.lng != null }; if (pins.isEmpty()) return
    val south = pins.minOf { it.lat!! }; val north = pins.maxOf { it.lat!! }; val west = pins.minOf { it.lng!! }; val east = pins.maxOf { it.lng!! }
    val frame = Modifier.fillMaxWidth().height(420.dp).clip(RoundedCornerShape(20.dp))
    if (BuildConfig.HAS_MAPS) {
        val span = maxOf(north - south, east - west, 0.05)
        val camera = rememberCameraPositionState { position = CameraPosition.fromLatLngZoom(LatLng((south + north) / 2, (west + east) / 2), (Math.log(360 / span) / Math.log(2.0) - 0.7).toFloat()) }
        GoogleMap(frame, cameraPositionState = camera) {
            pins.forEach { p -> MarkerComposable(p.id, p.id == selected, state = rememberUpdatedMarkerState(LatLng(p.lat!!, p.lng!!)), title = p.title, onClick = { onSelect(p.id); true }) { Pin(p, p.id == selected) } }
        }
        return
    }
    // A map has the same left and right in every language.
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) { BoxWithConstraints(frame.background(P.primarySoft)) {
        pins.forEach { p ->
            val x = (maxWidth - 90.dp) * ((p.lng!! - west) / maxOf(east - west, 0.02)).toFloat(); val y = (maxHeight - 60.dp) * ((north - p.lat!!) / maxOf(north - south, 0.02)).toFloat()
            Box(Modifier.absoluteOffset(20.dp + x, 14.dp + y).zIndex(if (p.id == selected) 1f else 0f).clickable(role = Role.Button) { onSelect(p.id) }.semantics { contentDescription = "${p.title} ${number(p.priceDay)}" }) { Pin(p, p.id == selected) }
        }
    } }
}

// ---------------- Search ----------------
@Composable fun ExploreScreen() {
    val session = LocalSession.current; val nav = LocalNav.current
    var city by rememberSaveable { mutableStateOf<String?>(null) }; var type by rememberSaveable { mutableStateOf<String?>(null) }; var sort by rememberSaveable { mutableStateOf("recommended") }
    var instant by rememberSaveable { mutableStateOf(false) }; var map by rememberSaveable { mutableStateOf(false) }; var dates by rememberSaveable { mutableStateOf(false) }; var pin by rememberSaveable { mutableStateOf<String?>(null) }
    var trip by rememberSaveable { mutableStateOf(Window.next()) }
    val cars = rememberLoad(city, type, sort, instant, trip) {
        session.api.get<Items<Car>>("/v1/cars?start=${trip.from}&end=${trip.to}&sort=$sort" + (city?.let { "&city=${it.replace(" ", "%20")}" } ?: "") + (type?.let { "&type=$it" } ?: "") + if (instant) "&instant=true" else "").items
    }
    val row = @Composable { content: androidx.compose.foundation.lazy.LazyListScope.() -> Unit -> LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp), contentPadding = PaddingValues(horizontal = 16.dp), content = content) }
    LazyColumn(Modifier.fillMaxSize().background(P.bg), contentPadding = PaddingValues(bottom = 24.dp)) {
        item {
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(bottomStart = 28.dp, bottomEnd = 28.dp)).background(Brush.linearGradient(listOf(P.hero1, P.hero2))).statusBarsPadding().padding(20.dp), Arrangement.spacedBy(14.dp)) {
                Between {
                    Line { Box(Modifier.size(34.dp).clip(RoundedCornerShape(10.dp)).background(P.primary), Alignment.Center) { Icon(Icons.Rounded.DirectionsCar, null, Modifier.size(20.dp), P.onPrimary) }; Txt(S.appName(), 22, HEAVY, Color.White) }
                    val me = session.me
                    if (me != null) Txt("${S.welcome()} ${me.user.name.substringBefore(' ')} 👋", color = Color.White.copy(alpha = 0.8f)) else Txt(S.signIn(), weight = BOLD, color = Color.White, modifier = Modifier.clickable(role = Role.Button) { nav.navigate("auth") }.padding(6.dp))
                }
                Txt(S.tagline(), color = Color.White.copy(alpha = 0.85f))
                Card(onClick = { dates = !dates }) {
                    Between { Line { Icon(Icons.Rounded.CalendarMonth, null, Modifier.size(18.dp), P.primary); Txt(date(trip.from), weight = BOLD) }; Txt(daysText(trip.days), weight = BOLD, color = P.primary) }
                    Muted(city?.let { cityName(it) } ?: S.allCities())
                }
                if (dates) Card { TripDates(trip) { trip = it } }
            }
        }
        item {
            Column(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(8.dp)) {
                row { item { Chip(S.allCities(), city == null, Icons.Rounded.LocationOn) { city = null } }; items(CITIES) { c -> Chip(cityName(c), city == c) { city = if (city == c) null else c } } }
                row { item { Chip(S.instant(), instant, Icons.Rounded.FlashOn) { instant = !instant } }; items(TYPES) { t -> Chip(typeName(t), type == t) { type = if (type == t) null else t } } }
                row {
                    item { Chip(if (map) L("قائمة", "List") else L("خريطة", "Map"), map, if (map) Icons.AutoMirrored.Rounded.List else Icons.Rounded.Map) { map = !map } }
                    items(listOf("recommended" to S.sortRecommended, "price_asc" to S.sortPrice, "rating" to S.sortRating)) { (k, label) -> Chip(label(), sort == k, Icons.Rounded.SwapVert) { sort = k } }
                }
            }
        }
        val found = cars.value
        item { Column(Modifier.padding(horizontal = 16.dp)) { ErrorBox(cars.error); if (found == null && cars.error == null) Spinner(); if (found?.isEmpty() == true) Empty(S.noCars()) } }
        if (map && !found.isNullOrEmpty()) item {
            Column(Modifier.padding(16.dp), Arrangement.spacedBy(14.dp)) {
                CarMap(found, pin) { pin = it }
                val chosen = found.find { it.id == pin }
                if (chosen != null) CarCard(chosen) else Muted(L("اضغط على سعر لتشوف السيارة. المواقع تقريبية لحد ما يتأكد الحجز.", "Tap a price to see the car. Spots are approximate until a trip is confirmed."), 15, center = true)
            }
        } else items(found ?: emptyList(), { it.id }) { Box(Modifier.padding(horizontal = 16.dp, vertical = 7.dp)) { CarCard(it) } }
        item {
            Column(Modifier.padding(16.dp).fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Brush.linearGradient(listOf(Color(0xFF8A6610), Color(0xFF7A590C)))).padding(18.dp), Arrangement.spacedBy(10.dp)) {
                Txt("${S.listYourCar()} 💸", 18, HEAVY, Color.White); Txt(S.becomeHost(), color = Color.White)
                Btn(S.newCar(), Icons.Rounded.AddCircle, Kind.Dark, small = true) { nav.navigate(when { session.me == null -> "auth"; session.me?.user?.kycStatus != "verified" -> "verify"; else -> "host/new" }) }
            }
        }
    }
}
