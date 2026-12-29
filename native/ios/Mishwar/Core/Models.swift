import Foundation

// The server leaves some fields out of short answers. @Or fills those with a default, so one model fits every answer.
protocol Fallback { associatedtype Value: Decodable; static var value: Value { get } }
@propertyWrapper struct Or<F: Fallback>: Decodable {
    var wrappedValue: F.Value
    init() { wrappedValue = F.value }
    init(from decoder: Decoder) throws { wrappedValue = try decoder.singleValueContainer().decode(F.Value.self) }
}
extension KeyedDecodingContainer {
    func decode<F>(_ type: Or<F>.Type, forKey key: Key) throws -> Or<F> { try decodeIfPresent(type, forKey: key) ?? Or<F>() }
}
enum Zero: Fallback { static let value = 0.0 }
enum None0: Fallback { static let value = 0 }
enum No: Fallback { static let value = false }
enum Blank: Fallback { static let value = "" }
enum Empty<Item: Decodable>: Fallback { static var value: [Item] { [] } }

struct Words: Decodable { let ar: String; let en: String; var text: String { Lang.current == "ar" ? ar : en } }
struct Items<A: Decodable>: Decodable { let items: [A] }
struct Score: Decodable { var avg = 0.0; var count = 0 }
struct Person: Decodable { let id: String; let name: String; @Or<No> var verified: Bool; @Or<Blank> var memberSince: String; let bio: String?; let phone: String?; @Or<Empty<String>> var badges: [String] }

struct User: Decodable {
    let id: String; let name: String; let email: String?; let role: String; let kycStatus: String; let kycNote: String?
    @Or<No> var mfaEnabled: Bool; @Or<None0> var points: Int; @Or<Zero> var credit: Double; @Or<No> var aiConsent: Bool; let hasPassword: Bool?
}
struct Me: Decodable { let user: User; @Or<Empty<String>> var badges: [String]; let asHost: Score; let asGuest: Score; @Or<None0> var unread: Int }
struct Tokens: Decodable { let accessToken: String?; let refreshToken: String?; let mfaRequired: Bool?; let mfaToken: String? }

struct Extra: Decodable { let key: String; @Or<Zero> var price: Double; @Or<Blank> var per: String; let label: Words; @Or<Zero> var amount: Double }
struct Quote: Decodable {
    let days: Int; let subtotal: Double; let total: Double; let promoCode: String?
    @Or<Zero> var averageDay: Double; @Or<Zero> var discount: Double; @Or<Zero> var serviceFee: Double; @Or<Zero> var insuranceFee: Double; @Or<Zero> var deliveryFee: Double
    @Or<Zero> var extrasFee: Double; @Or<Zero> var promoDiscount: Double; @Or<Zero> var creditUsed: Double; @Or<Zero> var deposit: Double
}
struct Car: Decodable, Identifiable {
    let id: String; let make: String; let model: String; let year: Int; let type: String; let transmission: String; let fuel: String; let seats: Int; let city: String; let area: String?; let lat: Double?; let lng: Double?
    let priceDay: Double; let host: Person; let quote: Quote?; let description: String?; let rules: String?; let weekendPrice: Double?; let cancelPolicyText: Words?
    @Or<Zero> var deposit: Double; @Or<No> var instantBook: Bool; @Or<No> var deliveryAvailable: Bool; @Or<Zero> var deliveryFee: Double; @Or<Zero> var rating: Double; @Or<None0> var reviews: Int; @Or<None0> var trips: Int
    @Or<Empty<String>> var photos: [String]; @Or<Blank> var status: String; @Or<None0> var mileageLimit: Int; @Or<Blank> var fuelPolicy: String; @Or<Blank> var cancelPolicy: String; @Or<Empty<String>> var features: [String]
    @Or<Zero> var discountWeek: Double; @Or<Zero> var discountMonth: Double; @Or<None0> var minDays: Int; @Or<None0> var maxDays: Int; @Or<None0> var noticeHours: Int; @Or<None0> var bufferHours: Int; @Or<Zero> var extraKmPrice: Double; @Or<Empty<Extra>> var extras: [Extra]
    var title: String { "\(make) \(model)" }
}
struct Review: Decodable, Identifiable { let id: String; let rating: Int; let comment: String?; @Or<Blank> var direction: String; let created_at: String; let author: String; let reply: String? }
struct CarPage: Decodable { let car: Car; @Or<Empty<Review>> var reviews: [Review]; @Or<No> var favorite: Bool }
struct QuoteAnswer: Decodable { let quote: Quote; let available: Bool; let problem: String? }

struct Price: Decodable {
    let subtotal: Double; let total: Double; let insurancePlan: String; let promoCode: String?
    @Or<Zero> var discount: Double; @Or<Zero> var serviceFee: Double; @Or<Zero> var insuranceFee: Double; @Or<Zero> var deliveryFee: Double; @Or<Empty<Extra>> var extras: [Extra]; @Or<Zero> var promoDiscount: Double; @Or<Zero> var creditUsed: Double; @Or<Zero> var deposit: Double
}
struct Spot: Decodable { let lat: Double; let lng: Double }
struct Driver: Decodable, Identifiable { let id: String; let name: String; let status: String }
struct Change: Decodable, Identifiable { let id: String; let newStart: String; let newEnd: String; let newTotal: Double; let diff: Double; let status: String }
struct Charge: Decodable { @Or<Blank> var id: String; let kind: String; let amount: Double; let note: String?; @Or<Blank> var status: String; let disputeReason: String?; @Or<Blank> var guest: String; @Or<Blank> var host: String }
struct Photo: Decodable { let url: String }
struct Inspection: Decodable { let phase: String; let odometer: Int?; let fuel_level: Int?; @Or<Empty<Photo>> var photos: [Photo]; let created_at: String; let chain_hash: String }
struct Risk: Decodable { let score: Int; @Or<Empty<String>> var flags: [String] }
struct Booking: Decodable, Identifiable {
    let id: String; let role: String; let status: String; let startAt: String; let endAt: String; let days: Int; let price: Price; let pickup: Spot?; let deliveryAddress: String?; let refundAmount: Double?; let contractHash: String?; let car: Car; let other: Person; let risk: Risk?
    @Or<No> var contractSigned: Bool; @Or<Empty<Driver>> var drivers: [Driver]; @Or<Empty<Change>> var changes: [Change]; @Or<Empty<Charge>> var charges: [Charge]; @Or<Empty<Inspection>> var inspections: [Inspection]; @Or<No> var canReview: Bool; let sharing: Sharing?; let damageCheck: DamageCheck?; @Or<No> var canDamageCheck: Bool; @Or<Zero> var hostEarns: Double
}
/// Live trip sharing and the photo comparison after a trip.
struct Sharing: Decodable { let until: String }
struct ShareAnswer: Decodable { let url: String; let booking: Booking }
struct Damage: Decodable { let area: String; @Or<Blank> var severity: String; @Or<Blank> var description_ar: String; @Or<Blank> var description_en: String }
struct DamageCheck: Decodable { let verdict: String; @Or<Blank> var summary_ar: String; @Or<Blank> var summary_en: String; @Or<Empty<Damage>> var new_damage: [Damage] }
struct BookingBox: Decodable { let booking: Booking }
struct Contract: Decodable { let text: String; let hash: String }
struct ChangePreview: Decodable { let newTotal: Double; let diff: Double }
struct ChargeList: Decodable { @Or<Empty<Charge>> var suggestions: [Charge] }
struct Message: Decodable, Identifiable { let id: String; let body: String; let mine: Bool; let created_at: String }
struct Chat: Decodable { let contactsUnlocked: Bool; let items: [Message] }
struct Sent: Decodable { let message: Message; @Or<No> var filtered: Bool }

struct NoticeData: Decodable { let bookingId: String?; let carId: String?; let driverInvite: String? }
struct Notice: Decodable, Identifiable { let id: String; let title: String; let body: String; let data: NoticeData?; let read_at: String?; let created_at: String }
struct Profile: Decodable { let user: Person; @Or<Empty<String>> var badges: [String]; let asHost: Score; let asGuest: Score; @Or<None0> var trips: Int; @Or<Empty<Review>> var reviews: [Review] }
struct Referral: Decodable { let code: String; let reward: Int; let joined: Int; let rewarded: Int }
struct Blocked: Decodable, Identifiable { let id: String; let name: String }
struct MfaSetup: Decodable { let secret: String }
struct PriceAlert: Decodable, Identifiable { let id: String; let city: String?; let type: String?; let maxDay: Double?; let minSeats: Int? }
/// What the assistant can put on the screen: a ready booking, a comparison, a road plan. Paying always needs the person.
struct Offer: Decodable, Identifiable { let carId: String; let start: String; let end: String; let days: Int; let plan: String; let total: Double; @Or<Blank> var why: String; let car: Car; var id: String { carId } }
struct CompareRow: Decodable, Identifiable { let car_id: String; let name: String; let total: Double; @Or<Zero> var deposit: Double; @Or<None0> var seats: Int; @Or<Zero> var km_per_day: Double; @Or<Blank> var cancel_policy: String; @Or<Zero> var rating: Double; @Or<None0> var reviews: Int; var id: String { car_id } }
struct CompareDates: Decodable { let start: String }
struct Compare: Decodable { let dates: CompareDates; @Or<Empty<CompareRow>> var rows: [CompareRow] }
struct Plan: Decodable { let to: String; let toAr: String?; let km: Double; let hours: Double; let fuel: [String: Double]?; @Or<Empty<String>> var types: [String]; let tip: Words? }
struct Memory: Decodable { let family_size: Int?; let budget_per_day: Double?; let home_city: String?; let preferred_types: [String]?; let transmission: String?; let notes: String? }
struct AgentStatus: Decodable { let memory: Memory? }
struct AgentReply: Decodable { let reply: String; @Or<Empty<Car>> var cars: [Car]; @Or<Empty<Offer>> var offers: [Offer]; let compare: Compare?; let plan: Plan?; let alert: PriceAlert?; @Or<No> var remembered: Bool }

struct Earnings: Decodable { let completedTrips: Int; let net: Double; let upcoming: Double; let commissionRate: Double }
struct MyCars: Decodable { let items: [Car]; let earnings: Earnings }
struct CarBox: Decodable { let car: Car }
struct Suggestion: Decodable { let low: Double; let recommended: Double; let high: Double }
struct Span: Decodable, Identifiable { let id: String; let startAt: String; let endAt: String }
struct DayPrice: Decodable { let date: String; let price: Double }
struct CarCalendar: Decodable { let priceDay: Double; let weekendPrice: Double?; let trips: [Span]; let blocks: [Span]; let prices: [DayPrice] }
struct ExtraMeta: Decodable { let ar: String; let en: String; let per: String }
struct Meta: Decodable { let extras: [String: ExtraMeta] }
struct MonthNet: Decodable { let month: String; let net: Double }
struct CarStat: Decodable, Identifiable { let id: String; let name: String; let trips: Int; @Or<Zero> var rating: Double; let net: Double; let occupancy90: Double }
struct Stats: Decodable { let months: [MonthNet]; let occupancy90: Double; let acceptance: Double; let cars: [CarStat] }
struct Payout: Decodable, Identifiable { let id: String; let kind: String; let amount: Double; let status: String; let dueAt: String; let paidAt: String? }
struct Payouts: Decodable { let method: String?; let scheduled: Double; let paid: Double; let items: [Payout] }

struct Chain: Decodable { let ok: Bool; let entries: Int?; let brokenAt: Int? }
struct Overview: Decodable { let users: Int; let kycPending: Int; let carsPending: Int; let reportsOpen: Int; let claimsOpen: Int; let activeTrips: Int; let gmv: Double; let auditChain: Chain }
struct KycCase: Decodable, Identifiable { let id: String; let name: String; let email: String?; let age: Int?; let license_issued: String? }
struct PendingCar: Decodable, Identifiable { let id: String; let make: String; let model: String; let year: Int; let city: String; let price_day: Double; let host: String }
struct Report: Decodable, Identifiable { let id: String; let target_type: String; let target_id: String; let reason: String; let details: String? }
