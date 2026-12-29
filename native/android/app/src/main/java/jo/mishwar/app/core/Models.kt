package jo.mishwar.app.core

import kotlinx.serialization.Serializable

@Serializable data class Label(val ar: String = "", val en: String = "") { fun of(lang: String) = if (lang == "ar") ar else en }
@Serializable data class Items<A>(val items: List<A> = emptyList())
@Serializable data class Score(val avg: Double = 0.0, val count: Int = 0)
@Serializable data class Person(val id: String, val name: String, val verified: Boolean = false, val memberSince: String = "", val bio: String? = null, val phone: String? = null, val badges: List<String> = emptyList())

@Serializable data class User(
    val id: String, val name: String, val email: String? = null, val phone: String? = null, val role: String = "user", val lang: String = "ar", val kycStatus: String = "none", val kycNote: String? = null,
    val mfaEnabled: Boolean = false, val points: Int = 0, val credit: Double = 0.0, val payoutMethod: String? = null, val aiConsent: Boolean = false, val verified: Boolean = false, val hasPassword: Boolean = true,
)
@Serializable data class Me(val user: User, val badges: List<String> = emptyList(), val asHost: Score = Score(), val asGuest: Score = Score(), val unread: Int = 0)
@Serializable data class Tokens(val accessToken: String? = null, val refreshToken: String? = null, val mfaRequired: Boolean = false, val mfaToken: String? = null)

@Serializable data class Extra(val key: String, val price: Double = 0.0, val per: String = "trip", val label: Label = Label(), val amount: Double = 0.0)
@Serializable data class Quote(
    val days: Int, val averageDay: Double = 0.0, val subtotal: Double, val discount: Double = 0.0, val serviceFee: Double = 0.0, val insuranceFee: Double = 0.0, val deliveryFee: Double = 0.0, val extrasFee: Double = 0.0,
    val promoCode: String? = null, val promoDiscount: Double = 0.0, val creditUsed: Double = 0.0, val total: Double, val deposit: Double = 0.0,
)
@Serializable data class Car(
    val id: String, val make: String, val model: String, val year: Int, val type: String, val transmission: String, val fuel: String, val seats: Int, val city: String, val area: String? = null, val lat: Double? = null, val lng: Double? = null,
    val priceDay: Double, val deposit: Double = 0.0, val instantBook: Boolean = false, val deliveryAvailable: Boolean = false, val deliveryFee: Double = 0.0, val rating: Double = 0.0, val reviews: Int = 0, val trips: Int = 0,
    val photos: List<String> = emptyList(), val status: String = "active", val host: Person, val quote: Quote? = null,
    val mileageLimit: Int = 0, val fuelPolicy: String = "", val cancelPolicy: String = "", val cancelPolicyText: Label = Label(), val features: List<String> = emptyList(), val description: String? = null, val rules: String? = null,
    val weekendPrice: Double? = null, val discountWeek: Double = 0.0, val discountMonth: Double = 0.0, val minDays: Int = 1, val maxDays: Int = 60, val noticeHours: Int = 0, val bufferHours: Int = 0, val extraKmPrice: Double = 0.0, val extras: List<Extra> = emptyList(),
) { val title get() = "$make $model" }
@Serializable data class Review(val id: String, val rating: Int, val comment: String? = null, val direction: String = "", val created_at: String, val author: String, val reply: String? = null)
@Serializable data class CarPage(val car: Car, val reviews: List<Review> = emptyList(), val favorite: Boolean = false)
@Serializable data class QuoteAnswer(val quote: Quote, val available: Boolean, val problem: String? = null)

@Serializable data class Price(
    val priceDay: Double, val subtotal: Double, val discount: Double = 0.0, val serviceFee: Double = 0.0, val insurancePlan: String = "standard", val insuranceFee: Double = 0.0, val deliveryFee: Double = 0.0, val extras: List<Extra> = emptyList(),
    val promoCode: String? = null, val promoDiscount: Double = 0.0, val creditUsed: Double = 0.0, val total: Double, val deposit: Double = 0.0,
)
@Serializable data class Spot(val lat: Double, val lng: Double)
@Serializable data class Driver(val id: String, val name: String, val status: String)
@Serializable data class Change(val id: String, val newStart: String, val newEnd: String, val newTotal: Double, val diff: Double, val status: String)
@Serializable data class Charge(val id: String = "", val kind: String, val amount: Double, val note: String? = null, val status: String = "", val disputeReason: String? = null, val guest: String = "", val host: String = "")
@Serializable data class Photo(val url: String, val sha256: String = "")
@Serializable data class Inspection(val phase: String, val odometer: Int? = null, val fuel_level: Int? = null, val notes: String? = null, val photos: List<Photo> = emptyList(), val created_at: String, val chain_hash: String)
@Serializable data class Risk(val score: Int, val flags: List<String> = emptyList())
@Serializable data class Booking(
    val id: String, val role: String, val status: String, val startAt: String, val endAt: String, val days: Int, val price: Price, val pickup: Spot? = null, val deliveryAddress: String? = null, val refundAmount: Double? = null,
    val contractSigned: Boolean = false, val contractHash: String? = null, val car: Car, val other: Person, val drivers: List<Driver> = emptyList(), val changes: List<Change> = emptyList(), val charges: List<Charge> = emptyList(),
    val inspections: List<Inspection> = emptyList(), val canReview: Boolean = false, val sharing: Sharing? = null, val damageCheck: DamageCheck? = null, val canDamageCheck: Boolean = false, val hostEarns: Double = 0.0, val risk: Risk? = null,
)
/** Live trip sharing and the photo comparison after a trip. */
@Serializable data class Sharing(val since: String = "", val until: String)
@Serializable data class ShareAnswer(val url: String, val booking: Booking)
@Serializable data class Damage(val area: String, val severity: String = "minor", val description_ar: String = "", val description_en: String = "")
@Serializable data class DamageCheck(val mode: String = "", val verdict: String, val summary_ar: String = "", val summary_en: String = "", val new_damage: List<Damage> = emptyList())
@Serializable data class BookingBox(val booking: Booking)
@Serializable data class Contract(val text: String, val hash: String)
@Serializable data class ChangePreview(val newTotal: Double, val diff: Double)
@Serializable data class ChargeList(val items: List<Charge> = emptyList(), val suggestions: List<Charge> = emptyList())
@Serializable data class Message(val id: String, val body: String, val mine: Boolean, val created_at: String)
@Serializable data class Chat(val contactsUnlocked: Boolean = false, val items: List<Message> = emptyList())
@Serializable data class Sent(val message: Message, val filtered: Boolean = false)

@Serializable data class NoticeData(val bookingId: String? = null, val carId: String? = null, val driverInvite: String? = null)
@Serializable data class Notice(val id: String, val title: String, val body: String, val data: NoticeData? = null, val read_at: String? = null, val created_at: String)
@Serializable data class Profile(val user: Person, val badges: List<String> = emptyList(), val asHost: Score = Score(), val asGuest: Score = Score(), val trips: Int = 0, val reviews: List<Review> = emptyList())
@Serializable data class Referral(val code: String, val reward: Int, val joined: Int = 0, val rewarded: Int = 0)
@Serializable data class Blocked(val id: String, val name: String)
@Serializable data class MfaSetup(val secret: String)
@Serializable data class PriceAlert(val id: String, val city: String? = null, val type: String? = null, val maxDay: Double? = null, val minSeats: Int? = null)
/** What the assistant can put on the screen: a ready booking, a comparison, a road plan. Paying always needs the person. */
@Serializable data class Offer(val carId: String, val start: String, val end: String, val days: Int, val plan: String = "standard", val total: Double, val why: String = "", val car: Car)
@Serializable data class CompareRow(val car_id: String, val name: String, val total: Double, val deposit: Double = 0.0, val seats: Int = 0, val km_per_day: Double = 0.0, val cancel_policy: String = "", val rating: Double = 0.0, val reviews: Int = 0)
@Serializable data class CompareDates(val start: String, val end: String = "")
@Serializable data class Compare(val dates: CompareDates, val rows: List<CompareRow> = emptyList())
@Serializable data class Plan(val to: String, val toAr: String = "", val km: Double, val hours: Double, val fuel: Map<String, Double> = emptyMap(), val types: List<String> = emptyList(), val tip: Label? = null)
@Serializable data class Memory(val family_size: Int? = null, val budget_per_day: Double? = null, val home_city: String? = null, val preferred_types: List<String> = emptyList(), val transmission: String? = null, val notes: String? = null)
@Serializable data class AgentStatus(val memory: Memory = Memory())
@Serializable data class AgentReply(val reply: String, val cars: List<Car> = emptyList(), val offers: List<Offer> = emptyList(), val compare: Compare? = null, val plan: Plan? = null, val alert: PriceAlert? = null, val remembered: Boolean = false)

@Serializable data class Earnings(val completedTrips: Int = 0, val net: Double = 0.0, val upcoming: Double = 0.0, val commissionRate: Double = 0.15)
@Serializable data class MyCars(val items: List<Car> = emptyList(), val earnings: Earnings = Earnings())
@Serializable data class CarBox(val car: Car)
@Serializable data class Suggestion(val low: Double, val recommended: Double, val high: Double)
@Serializable data class Span(val id: String, val startAt: String, val endAt: String, val guest: String = "")
@Serializable data class DayPrice(val date: String, val price: Double)
@Serializable data class CarCalendar(val priceDay: Double, val weekendPrice: Double? = null, val trips: List<Span> = emptyList(), val blocks: List<Span> = emptyList(), val prices: List<DayPrice> = emptyList())
@Serializable data class ExtraMeta(val ar: String, val en: String, val per: String)
@Serializable data class Meta(val extras: Map<String, ExtraMeta> = emptyMap())
@Serializable data class MonthNet(val month: String, val net: Double)
@Serializable data class CarStat(val id: String, val name: String, val trips: Int, val rating: Double = 0.0, val net: Double, val occupancy90: Double)
@Serializable data class Stats(val months: List<MonthNet> = emptyList(), val occupancy90: Double = 0.0, val acceptance: Double = 1.0, val cars: List<CarStat> = emptyList())
@Serializable data class Payout(val id: String, val kind: String, val amount: Double, val status: String, val dueAt: String, val paidAt: String? = null)
@Serializable data class Payouts(val method: String? = null, val scheduled: Double = 0.0, val paid: Double = 0.0, val items: List<Payout> = emptyList())

@Serializable data class Chain(val ok: Boolean, val entries: Int = 0, val brokenAt: Long? = null)
@Serializable data class Overview(val users: Int, val kycPending: Int, val carsPending: Int, val reportsOpen: Int, val claimsOpen: Int, val activeTrips: Int, val gmv: Double, val auditChain: Chain)
@Serializable data class KycCase(val id: String, val name: String, val email: String? = null, val age: Int = 0, val license_issued: String? = null)
@Serializable data class PendingCar(val id: String, val make: String, val model: String, val year: Int, val city: String, val price_day: Double, val host: String)
@Serializable data class Report(val id: String, val target_type: String, val target_id: String, val reason: String, val details: String? = null)
