package jo.mishwar.app.ui

import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import jo.mishwar.app.R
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
    val info: Color, val chip: Color, val hero1: Color, val hero2: Color, val star: Color, val onPrimary: Color,
)
private fun c(v: Long) = Color(0xFF000000 or v)
private val light = Palette(c(0xF5F3EE), c(0xFFFFFF), c(0x0A0E14), c(0x12161D), c(0x5E6572), c(0xE5E1D8), c(0x077A56), c(0xDDF2E8), c(0x8A6610), c(0xFAF0D2), c(0xC4281C), c(0xFCEAE7), c(0x1D5BD6), c(0xEBE8E0), c(0x070B12), c(0x2B2A4A), c(0xD99A17), c(0xFFFFFF))
private val dark = Palette(c(0x07090D), c(0x10141B), c(0xF4F2EC), c(0xECEDEE), c(0x9BA3B0), c(0x202733), c(0x35D19A), c(0x0D2B22), c(0xE9C35A), c(0x2A2210), c(0xFF8A7E), c(0x371614), c(0x7DB0FF), c(0x1A202B), c(0x05070B), c(0x211F3A), c(0xF0BE4B), c(0x04150E))
/** Alexandria for headlines, IBM Plex Sans Arabic for everything else. */
val DISPLAY = FontFamily(Font(R.font.alexandria_semibold, FontWeight.SemiBold), Font(R.font.alexandria_bold, FontWeight.Bold))
val BODY = FontFamily(Font(R.font.plex_regular), Font(R.font.plex_semibold, FontWeight.SemiBold), Font(R.font.plex_bold, FontWeight.Bold))
/** Space a tab screen leaves at its end so nothing hides behind the floating bar; 0 on every other screen. */
val LocalTabSpace = compositionLocalOf { 0.dp }
val typeColors = mapOf(
    "economy" to listOf(c(0x0B2B26), c(0x1B6B57), c(0xE9B872)), "sedan" to listOf(c(0x0C1730), c(0x33508A), c(0xE7A27C)), "suv" to listOf(c(0x22170E), c(0x8A5A2B), c(0xF2C27E)), "luxury" to listOf(c(0x0B0B0D), c(0x3A3122), c(0xD8B25C)),
    "van" to listOf(c(0x131A2B), c(0x4C5F8C), c(0xD9C4B0)), "pickup" to listOf(c(0x1E130D), c(0x7A4B32), c(0xEDB27A)), "electric" to listOf(c(0x06242C), c(0x0E7C86), c(0xA9E9D0)), "sports" to listOf(c(0x1F0708), c(0x9A2A21), c(0xFFB067)),
)

val LocalPalette = staticCompositionLocalOf { light }
val LocalSession = staticCompositionLocalOf<Session> { error("no session") }
val LocalNav = staticCompositionLocalOf<NavController> { error("no navigation") }
val P @Composable get() = LocalPalette.current
val lang @Composable get() = LocalSession.current.lang

@Composable fun MishwarTheme(session: Session, content: @Composable () -> Unit) {
    val night = isSystemInDarkTheme(); val p = if (night) dark else light
    val scheme = (if (night) darkColorScheme() else lightColorScheme()).copy(primary = p.primary, onPrimary = p.onPrimary, background = p.bg, onBackground = p.text, surface = p.card, onSurface = p.text, onSurfaceVariant = p.muted, outline = p.line, error = p.danger,
        surfaceContainer = p.card, surfaceContainerHigh = p.card, surfaceContainerLow = p.card, secondaryContainer = p.primarySoft, onSecondaryContainer = p.primary)
    MaterialTheme(scheme) {
        CompositionLocalProvider(LocalPalette provides p, LocalSession provides session, LocalLayoutDirection provides if (session.lang == "ar") LayoutDirection.Rtl else LayoutDirection.Ltr, LocalTextStyle provides LocalTextStyle.current.copy(fontFamily = BODY), content = content)
    }
}

// ---------------- Text and number formats ----------------
@Composable operator fun T.invoke() = of(lang)
/** One-off text used in a single place. */
@Composable fun L(ar: String, en: String) = if (lang == "ar") ar else en

fun number(n: Double) = if (n == Math.rint(n)) n.toLong().toString() else String.format(Locale.ROOT, "%.2f", n)
fun money(n: Double, lang: String) = if (lang == "ar") "${number(n)} د.أ" else "${number(n)} JOD"
@Composable fun money(n: Double) = money(n, lang)
fun shortDay(iso: String, lang: String): String = DateTimeFormatter.ofPattern("d MMMM", locale(lang)).withZone(ZoneId.systemDefault()).format(instant(iso))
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
