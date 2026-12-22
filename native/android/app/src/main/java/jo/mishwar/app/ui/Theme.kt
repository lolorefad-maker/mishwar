package jo.mishwar.app.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.navigation.NavController
import jo.mishwar.app.core.S
import jo.mishwar.app.core.Session
import jo.mishwar.app.core.T
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

class Palette(
    val bg: Color, val card: Color, val ink: Color, val text: Color, val muted: Color, val line: Color, val primary: Color, val primarySoft: Color, val gold: Color, val goldSoft: Color, val danger: Color, val dangerSoft: Color,
    val info: Color, val chip: Color, val hero1: Color, val hero2: Color,
)
private fun c(v: Long) = Color(0xFF000000 or v)
private val light = Palette(c(0xF6F5F1), c(0xFFFFFF), c(0x0B1220), c(0x141A26), c(0x6B7280), c(0xE7E4DC), c(0x0E9F6E), c(0xE3F5EC), c(0xC9A227), c(0xFBF3D9), c(0xD92D20), c(0xFDECEA), c(0x2563EB), c(0xEFEDE6), c(0x0B1220), c(0x123A2E))
private val dark = Palette(c(0x0A0F1A), c(0x121A28), c(0xF5F5F0), c(0xECEDEE), c(0x9AA3B2), c(0x1F2A3C), c(0x19C08A), c(0x0F2E25), c(0xE3BF4A), c(0x2B2412), c(0xF97066), c(0x3A1513), c(0x60A5FA), c(0x1A2436), c(0x05080F), c(0x0F3328))
val typeColors = mapOf(
    "economy" to (c(0x0E9F6E) to c(0x0B5D46)), "sedan" to (c(0x1F3A5F) to c(0x0B1220)), "suv" to (c(0x7C5C2E) to c(0x2B1E0C)), "luxury" to (c(0x1A1A1A) to c(0x4A3B12)),
    "van" to (c(0x3B4A6B) to c(0x101828)), "pickup" to (c(0x5B4636) to c(0x1C140E)), "electric" to (c(0x0EA5A4) to c(0x0B3B4A)), "sports" to (c(0xB42318) to c(0x3A0A06)),
)

val LocalPalette = staticCompositionLocalOf { light }
val LocalSession = staticCompositionLocalOf<Session> { error("no session") }
val LocalNav = staticCompositionLocalOf<NavController> { error("no navigation") }
val P @Composable get() = LocalPalette.current
val lang @Composable get() = LocalSession.current.lang

@Composable fun MishwarTheme(session: Session, content: @Composable () -> Unit) {
    val night = isSystemInDarkTheme(); val p = if (night) dark else light
    val scheme = (if (night) darkColorScheme() else lightColorScheme()).copy(primary = p.primary, onPrimary = Color.White, background = p.bg, onBackground = p.text, surface = p.card, onSurface = p.text, onSurfaceVariant = p.muted, outline = p.line, error = p.danger,
        surfaceContainer = p.card, surfaceContainerHigh = p.card, surfaceContainerLow = p.card, secondaryContainer = p.primarySoft, onSecondaryContainer = p.primary)
    MaterialTheme(scheme) {
        CompositionLocalProvider(LocalPalette provides p, LocalSession provides session, LocalLayoutDirection provides if (session.lang == "ar") LayoutDirection.Rtl else LayoutDirection.Ltr, content = content)
    }
}

// ---------------- Text and number formats ----------------
@Composable operator fun T.invoke() = of(lang)
/** One-off text used in a single place. */
@Composable fun L(ar: String, en: String) = if (lang == "ar") ar else en

fun number(n: Double) = if (n == Math.rint(n)) n.toLong().toString() else String.format(Locale.ROOT, "%.2f", n)
fun money(n: Double, lang: String) = if (lang == "ar") "${number(n)} د.أ" else "${number(n)} JOD"
@Composable fun money(n: Double) = money(n, lang)
fun locale(lang: String): Locale = if (lang == "ar") Locale.forLanguageTag("ar-JO") else Locale.UK
/** Also reads "2026-12-22 07:00:00", which the Node server sends for some dates. */
fun instant(s: String): Instant = Instant.parse(if (s.endsWith("Z")) s else s.replace(' ', 'T') + "Z")
@Composable fun date(iso: String, pattern: String = "EEE d MMM · HH:mm"): String = DateTimeFormatter.ofPattern(pattern, locale(lang)).withZone(ZoneId.systemDefault()).format(instant(iso))
@Composable fun day(d: LocalDate, pattern: String): String = DateTimeFormatter.ofPattern(pattern, locale(lang)).format(d)
val JORDAN: ZoneOffset = ZoneOffset.ofHours(3)

private val cities = mapOf("Amman" to "عمّان", "Irbid" to "إربد", "Zarqa" to "الزرقاء", "Aqaba" to "العقبة", "Salt" to "السلط", "Madaba" to "مادبا", "Jerash" to "جرش", "Karak" to "الكرك", "Mafraq" to "المفرق", "Dead Sea" to "البحر الميت")
val CITIES = cities.keys.toList()
val TYPES = listOf("economy", "sedan", "suv", "luxury", "van", "electric", "pickup", "sports")
@Composable fun cityName(c: String) = if (lang == "ar") cities[c] ?: c else c
@Composable fun typeName(t: String) = S[if (t == "pickup") "pickup_t" else t]()
