package jo.mishwar.app

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.activity.ComponentActivity
import androidx.navigation.NavHostController
import androidx.navigation.compose.rememberNavController
import jo.mishwar.app.core.*
import jo.mishwar.app.ui.MishwarTheme
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

class MemoryStore : Store { private val m = HashMap<String, String>(); override fun get(key: String) = m[key]; override fun set(key: String, value: String?) { if (value == null) m.remove(key) else m[key] = value } }

/**
 * Runs the real screens against a real server with demo data, set by MISHWAR_API (see android/test.sh).
 * Pictures of each screen are saved in android/screenshots.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w400dp-h860dp-xhdpi", application = android.app.Application::class)
class AppTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()
    private val url = System.getProperty("mishwar.api").orEmpty(); private val shots = File(System.getProperty("mishwar.shots")!!).apply { mkdirs() }
    private lateinit var session: Session; private lateinit var nav: NavHostController

    @Before fun needsServer() = assumeTrue("MISHWAR_API is not set", url.isNotEmpty())

    private fun start(email: String? = null, lang: String = "ar", welcomed: Boolean = true) {
        val store = MemoryStore(); store["lang"] = lang; if (welcomed) store["welcomed"] = "1"; val api = Api(url, store)
        if (email != null) runBlocking { api.save(api.post("/v1/auth/login", body("email" to email, "password" to "Mishwar@2026"))) }
        session = Session(api, store)
        rule.setContent { nav = rememberNavController(); MishwarTheme(session) { Root(session, nav) } }
        until { session.ready }
    }
    /** Lets the app work while waiting for something that is not on the screen. */
    private fun until(done: () -> Boolean) { rule.waitUntil(20_000) { rule.waitForIdle(); done() }; rule.waitForIdle() }
    private fun go(route: String) { rule.runOnUiThread { nav.navigate(route) }; settle() }
    /** The screen being left stays touchable while it fades out, so a tap could land on it: wait until one screen is left. */
    private fun settle() = until { nav.visibleEntries.value.size == 1 }
    private fun see(text: String) = rule.waitUntil("\"$text\" on the screen", 20_000) { rule.onAllNodesWithText(text, substring = true).fetchSemanticsNodes().isNotEmpty() }
    private fun tap(text: String) { see(text); val n = rule.onAllNodes(hasText(text, substring = true) and hasClickAction()).onFirst(); runCatching { n.performScrollTo() }; n.performClick(); rule.waitForIdle() }
    private fun tapLabel(label: String) { val m: SemanticsMatcher = hasContentDescription(label, substring = true) and hasClickAction(); rule.waitUntil(20_000) { rule.onAllNodes(m).fetchSemanticsNodes().isNotEmpty() }; val n = rule.onAllNodes(m).onFirst(); runCatching { n.performScrollTo() }; n.performClick(); rule.waitForIdle() }
    private fun type(label: String, value: String) { val m = hasSetTextAction() and hasContentDescription(label); rule.waitUntil(20_000) { rule.onAllNodes(m).fetchSemanticsNodes().isNotEmpty() }; val n = rule.onAllNodes(m).onFirst(); runCatching { n.performScrollTo() }; n.performTextInput(value); rule.waitForIdle() }
    private fun shot(name: String) { repeat(4) { rule.waitForIdle(); Thread.sleep(250) }; rule.waitForIdle(); /* photos load outside the test clock */ rule.runOnUiThread { val v = rule.activity.window.decorView; val b = Bitmap.createBitmap(v.width, v.height, Bitmap.Config.ARGB_8888); v.draw(Canvas(b)); File(shots, "$name.png").outputStream().use { b.compress(Bitmap.CompressFormat.PNG, 100, it) } } }
    private fun other(email: String) = MemoryStore().let { Api(url, it) }.also { a -> runBlocking { a.save(a.post("/v1/auth/login", body("email" to email, "password" to "Mishwar@2026"))) } }

    @Test fun renterSignsInBooksSignsAndPays() {
        start(); see("استكشف"); see("وين مشوارك؟"); see("الأعلى تقييماً"); shot("01-search"); tap("الخريطة"); see("اضغط على سعر"); shot("02-map"); tap("القائمة")
        val api = session.api; val car = runBlocking { api.get<Items<Car>>("/v1/cars?instant=true").items.asSequence().map { runBlocking { api.get<CarPage>("/v1/cars/${it.id}").car } }.first { it.extras.isNotEmpty() } }
        go("car/${car.id}"); see(car.make); see(S.hostedBy.ar); shot("03-car")
        tap(S.bookNow.ar); type(S.email.ar, "guest@mishwar.jo"); type(S.password.ar, "Mishwar@2026"); shot("04-sign-in")
        rule.onAllNodes(hasText(S.signIn.ar) and hasClickAction()).onFirst().performScrollTo().performClick()
        until { session.me != null }; assertEquals("Sara Nasser", session.me!!.user.name)
        tap(S.bookNow.ar); see(S.total.ar); tapLabel(car.extras[0].label.ar); type("كود خصم", "MISHWAR10"); tap("تطبيق"); see("كود MISHWAR10"); shot("05-booking"); tap(S.bookNow.ar)
        see(S.contract.ar); type(S.signature.ar, "Sara Nasser"); shot("06-contract"); tap(S.pay.ar); see(S.status_confirmed.ar); see(S.checkin.ar); shot("07-trip")
        val id = nav.currentBackStackEntry!!.arguments!!.getString("id")!!; val b = runBlocking { api.get<BookingBox>("/v1/bookings/$id").booking }
        assertEquals("confirmed", b.status); assertTrue(b.price.promoDiscount > 0); assertEquals(1, b.price.extras.size); assertTrue(b.contractSigned)
        // Extend by one day; nothing changes until the owner agrees.
        tap("تمديد أو تقصير"); tapLabel("يوم زيادة"); see("الفرق"); tap("إرسال للمالك"); see("بانتظار موافقة المالك"); assertEquals(1, runBlocking { api.get<BookingBox>("/v1/bookings/$id").booking.changes.size })
        tap(S.chat.ar); type2("مرحبا، بوصل الساعة 10"); tapLabel(S.send.ar); see("مرحبا، بوصل الساعة 10"); shot("08-chat")
    }
    private fun type2(value: String) { rule.waitUntil(20_000) { rule.onAllNodes(hasSetTextAction()).fetchSemanticsNodes().isNotEmpty() }; rule.onAllNodes(hasSetTextAction()).onFirst().performTextInput(value); rule.waitForIdle() }

    @Test fun ownerAcceptsClosesADaySetsPricesAndPayout() {
        // A renter asks for a car that needs the owner's approval.
        val renter = other("dana@mishwar.jo"); val from = Instant.now().plus(25, ChronoUnit.DAYS); val owner = other("omar@mishwar.jo"); val mine = runBlocking { owner.get<MyCars>("/v1/cars/mine").items }; val car = mine.first { !it.instantBook }
        val trip = runBlocking { renter.post<BookingBox>("/v1/bookings", body("carId" to car.id, "start" to from, "end" to from.plus(2, ChronoUnit.DAYS))).booking }
        start("omar@mishwar.jo"); go("host"); see(S.myCars.ar); see(S.status_pending.ar); shot("10-owner"); go("trip/${trip.id}"); see("مؤشر الثقة"); tap(S.accept.ar); see(S.status_approved.ar)
        go("host/calendar/${car.id}"); see("التقويم والأسعار"); val today = LocalDate.now(ZoneOffset.ofHours(3)); val free = today.plusDays(40); val months = ChronoUnit.MONTHS.between(today.withDayOfMonth(1), free.withDayOfMonth(1)); repeat(months.toInt()) { tapLabel("الشهر التالي") }; tapLabel("$free"); tap("إغلاق الأيام"); see("—"); shot("11-calendar"); assertEquals(1, runBlocking { owner.get<CarCalendar>("/v1/cars/${car.id}/calendar").blocks.size })
        val other = if (free.dayOfMonth > 1) free.minusDays(1) else free.plusDays(1); tapLabel("$other"); type("سعر خاص لهالأيام (د.أ)", "99"); tap("حفظ السعر"); see("99"); assertEquals(99.0, runBlocking { owner.get<CarCalendar>("/v1/cars/${car.id}/calendar").prices.single().price }, 0.0)
        go("host/pricing/${car.id}"); see("إضافات مدفوعة"); shot("12-pricing"); tap("حفظ"); until { nav.currentDestination?.route == "host/calendar/{id}" }; settle()
        go("host/earnings"); see("استلام الأرباح"); tap("إضافة"); type("اسم كليك المستعار", "OMARCARS"); tap("حفظ"); see("CliQ ••RS"); shot("13-earnings")
    }

    @Test fun everyOtherScreenOpens() {
        start("guest@mishwar.jo", "en")
        go("favorites"); see("Favourites"); go("credits"); see("Vauxford"); go("alerts"); tap("Aqaba"); tap("Turn on alert"); until { runBlocking { session.api.get<Items<PriceAlert>>("/v1/alerts").items.any { it.city == "Aqaba" } } }; shot("24-alerts-en"); tapLabel("Delete alert"); see("No alerts yet"); go("rewards"); see("Share code"); shot("20-rewards-en"); tap("Turn 240 points"); until { session.me!!.user.points < 100 }
        go("security"); see("Two-factor"); tap("Turn on"); see("authenticator"); go("privacy"); see("Delete account"); go("legal"); see("Eligibility"); go("host/new"); see("Daily price"); go("host"); see("My cars")
        rule.runOnUiThread { nav.tab("profile") }; see("Host mode"); shot("21-profile-en"); rule.runOnUiThread { nav.tab("inbox") }; see("Inbox"); rule.runOnUiThread { nav.tab("trips") }; see("As renter")
        val past = runBlocking { session.api.get<Items<Booking>>("/v1/bookings").items.first { it.status == "completed" } }; go("trip/${past.id}"); see("Completed"); see("Receipt"); go("user/${past.other.id}"); see("Member since"); shot("22-owner-profile-en")
        rule.runOnUiThread { nav.tab("assistant") }; tap("Allow"); tap("100 JOD for 3 days in Amman"); see("Best match in Amman"); see("Book it"); shot("23-assistant-en")
    }

    @Test @Config(qualifiers = "w400dp-h860dp-night-xhdpi") fun darkModeAndIdentityCheck() {
        start("new@mishwar.jo"); shot("30-search-dark"); go("verify"); see(S.verifyId.ar); shot("31-verify-dark"); tap(S.`continue`.ar); see(S.idFront.ar)
        // A person who is not verified is sent to the identity check instead of the booking page.
        val car = runBlocking { session.api.get<Items<Car>>("/v1/cars?instant=true").items.first() }; go("car/${car.id}"); tap(S.bookNow.ar); see(S.verifyWhy.ar); assertEquals("verify", nav.currentDestination?.route)
    }

    @Test fun welcomeOffersBothLanguagesOnce() {
        start(lang = "ar", welcomed = false); see("سيارة جارك"); shot("50-welcome"); tap("English"); see("Your neighbour's car"); tap("Next"); see("Family rides"); tap("Skip"); see("Where to next?"); assertTrue(session.welcomed)
    }

    @Test fun familyFollowsALiveTrip() {
        val app = org.robolectric.RuntimeEnvironment.getApplication(); org.robolectric.Shadows.shadowOf(app).grantPermissions(android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION)
        start("guest@mishwar.jo"); val trip = runBlocking { session.api.get<Items<Booking>>("/v1/bookings").items.first { it.status == "active" } }
        go("trip/${trip.id}"); see("رحلة سعيدة"); tap("ابدأ المشاركة"); see("أهلك بتابعوا رحلتك"); shot("51-live-trip")
        assertTrue(runBlocking { session.api.get<BookingBox>("/v1/bookings/${trip.id}").booking.sharing != null }); tap("وقّف"); see("شارك رحلتك مباشرة")
        assertEquals(null, runBlocking { session.api.get<BookingBox>("/v1/bookings/${trip.id}").booking.sharing })
        // The car comes back: with both sets of photos the damage check appears.
        val photo = File(app.cacheDir, "side.jpg").apply { outputStream().use { Bitmap.createBitmap(320, 240, Bitmap.Config.ARGB_8888).compress(Bitmap.CompressFormat.JPEG, 80, it) } }
        runBlocking { session.api.upload("/v1/bookings/${trip.id}/inspection", mapOf("phase" to "checkout", "odometer" to "90000", "fuelLevel" to "50"), List(4) { "photos" to photo }) }
        rule.runOnUiThread { nav.popBackStack() }; go("trip/${trip.id}"); see("فحص الأضرار"); tap("افحص الآن"); see("قارن الصور بنفسك"); shot("54-damage-check")
    }

    @Test fun assistantPlansAndOffers() {
        start("dana@mishwar.jo"); runBlocking { session.api.call("POST", "/v1/users/me/ai-consent", body("accept" to true)); session.reload() }
        go("assistant"); tap("رحلة لوادي رم"); see("خطة الطريق"); see("احجزها"); shot("52-assistant"); type2("قارن سيارات بعمان ليومين"); tapLabel(S.send.ar); see("مقارنة"); see("ركاب"); shot("53-compare"); tap("احجزها"); see(S.protection.ar); assertEquals("book/{id}?start={start}&days={days}&plan={plan}", nav.currentDestination?.route)
    }

    @Test fun adminDesk() { start("admin@mishwar.jo"); go("admin"); see("Audit chain: intact"); shot("40-admin") }
}
