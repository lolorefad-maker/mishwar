import SwiftUI

struct CarScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var page: CarPage?; @State private var problem: String?; @State private var reporting = false; @State private var sent = false
    private var mine: Bool { page != nil && session.me?.user.id == page?.car.host.id }
    var body: some View {
        ScrollView { VStack(alignment: .leading, spacing: 14) { if let page { photos(page.car); VStack(alignment: .leading, spacing: 14) { ErrorBox(task.error); top(page.car); terms(page.car); reviews(page) }.padding(16) } else if problem == nil { Spinner() } else { ErrorBox(problem).padding(16) } } }
            .background(P.bg).safeAreaInset(edge: .bottom) { if let page { bar(page.car) } }.navigationBarTitleDisplayMode(.inline).toolbar { ToolbarItem(placement: .topBarTrailing) { heart } }
            .load($page, $problem, id: id) { try await session.api.get("/v1/cars/\(id)") }
            .sheet(isPresented: $reporting) { ReportSheet(type: "car", id: id) { sent = true } }.alert(S.reportSent(), isPresented: $sent) { Button("OK") {} }
    }
    private var heart: some View {
        let on = page?.favorite == true
        return Button { if session.me == nil { nav.go(.auth) } else { task.run { try await session.api.call(on ? "DELETE" : "PUT", "/v1/users/me/favorites/\(id)"); page = try await session.api.get("/v1/cars/\(id)") } } } label: { Image(systemName: on ? "heart.fill" : "heart").foregroundStyle(on ? P.heart : P.text) }.accessibilityLabel(L("المفضلة", "Favourite"))
    }
    private func photos(_ car: Car) -> some View { TabView { ForEach(0..<max(1, car.photos.count), id: \.self) { CarHero(car: car, height: 280, photo: $0) } }.tabViewStyle(.page).frame(height: 280) }
    @ViewBuilder private func top(_ car: Car) -> some View {
        Txt("\(car.title) \(String(car.year))", 24, .heavy)
        Flow(gap: 10) { Stars(car.rating, car.reviews); Muted("· \(car.trips) \(S.trips_n())", 15); Muted("· \(cityName(car.city))\(car.area.map { " · \($0)" } ?? "")", 15) }
        Flow { ForEach(facts(car), id: \.self) { Txt($0, 13, .semibold).padding(.horizontal, 12).padding(.vertical, 8).background(P.chip, in: Capsule()) } }
        Button { nav.go(.user(car.host.id)) } label: { Card { HStack { Initial(name: car.host.name, size: 46); VStack(alignment: .leading) { Muted(S.hostedBy(), 12); Txt(car.host.name, 16, .bold) }; Spacer(); Image(systemName: "chevron.forward").foregroundStyle(P.muted) }; Badges(car.host.badges) } }.buttonStyle(.plain)
        if let d = car.description, !d.isEmpty { H2(S.description()); Txt(d) }
        if !car.features.isEmpty { H2(S.features()); Flow(gap: 10) { ForEach(car.features, id: \.self) { f in HStack(spacing: 4) { Image(systemName: "checkmark.circle.fill").foregroundStyle(P.primary); Txt(f, 14) } } } }
    }
    private func facts(_ car: Car) -> [String] {
        var f = ["\(car.seats) \(S.seats())", S.get(car.transmission)(), S.get(car.fuel)(), "\(car.mileageLimit) \(S.kmDay())"]
        if car.instantBook { f.append("⚡ \(S.instant())") }
        if car.deliveryAvailable { f.append("\(S.delivery()) \(money(car.deliveryFee))") }
        return f
    }
    @ViewBuilder private func terms(_ car: Car) -> some View {
        Card { Pair(S.cancelPolicy(), S.get(car.cancelPolicy)()); if let t = car.cancelPolicyText { Muted(t.text) }; Divider(); Pair(S.fuelPolicy(), S.get(car.fuelPolicy)()); Divider(); Pair(S.deposit(), money(car.deposit)); Muted(S.depositHint()) }
        if !car.extras.isEmpty { H2(L("إضافات", "Extras")); ForEach(car.extras, id: \.key) { Pair($0.label.text, perText($0.price, $0.per)) } }
        Card { if let w = car.weekendPrice { Pair(L("الجمعة والسبت", "Fridays and Saturdays"), money(w)) }; Pair(L("الكيلو الزايد", "Extra kilometre"), money(car.extraKmPrice)); if car.minDays > 1 { Pair(L("أقل مدة", "Minimum trip"), daysText(car.minDays)) } }
        if let r = car.rules, !r.isEmpty { H2(S.rules()); Txt(r) }
    }
    @ViewBuilder private func reviews(_ page: CarPage) -> some View { H2("\(S.reviews()) (\(page.reviews.count))"); ForEach(page.reviews) { ReviewCard(review: $0) }; if session.me != nil, !mine { Btn(S.report(), icon: "flag", kind: .ghost, small: true) { reporting = true } } }
    private func bar(_ car: Car) -> some View {
        HStack {
            Txt(money(car.priceDay), 20, .heavy); Muted(S.perDay(), 14); Spacer()
            if mine { Btn(S.hostMode(), kind: .dark, small: true) { nav.go(.host) } } else { Btn(car.instantBook ? S.bookNow() : S.requestBook(), icon: car.instantBook ? "bolt.fill" : "paperplane.fill", small: true) { nav.go(session.me == nil ? .auth : session.me?.user.kycStatus == "verified" ? .book(id) : .verify) } }
        }.padding(14).background(P.card)
    }
}
struct ReviewCard: View {
    let review: Review; var side: String?
    var body: some View {
        Card {
            HStack { Txt(review.author, 15, .bold); Spacer(); Stars(Double(review.rating)) }
            if let side { Muted(side, 12) }
            if let c = review.comment { Txt(c, 14) }
            if let r = review.reply { VStack(alignment: .leading) { Txt(L("الرد", "Reply"), 12, .bold); Txt(r, 14) }.frame(maxWidth: .infinity, alignment: .leading).padding(10).background(P.chip, in: RoundedRectangle(cornerRadius: 12)) }
            Muted(String(review.created_at.prefix(10)), 12)
        }
    }
}
/// Reports a user, car, review or message.
struct ReportSheet: View {
    let type: String; let id: String; let done: () -> Void
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @StateObject private var task = Runner()
    @State private var reason = "fraud"; @State private var details = ""
    var body: some View {
        Page {
            H2(S.report()); Choice(label: "", values: ["fraud", "harassment", "offensive", "fake_listing", "unsafe_car", "spam"], value: $reason) { S.get("reason_\($0)")() }
            Field(label: S.notes(), text: $details, lines: 3, limit: 1000); ErrorBox(task.error)
            Btn(S.send(), kind: .danger, busy: task.busy != nil) { task.run { try await session.api.call("POST", "/v1/safety/reports", ["targetType": type, "targetId": id, "reason": reason, "details": details.isEmpty ? nil : details]); dismiss(); done() } }
        }.presentationDetents([.medium, .large])
    }
}

struct BookScreen: View {
    let id: String
    private struct Choices: Equatable { var trip = TripTime.next(); var plan = "standard"; var delivery = false; var extras: [String] = []; var promo: String?; var credit = false }
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var page: CarPage?; @State private var problem: String?; @State private var c = Choices(); @State private var answer: QuoteAnswer?; @State private var address = ""; @State private var message = ""; @State private var code = ""
    private var choices: Json { ["start": c.trip.from, "end": c.trip.to, "insurancePlan": c.plan, "delivery": c.delivery, "extras": c.extras, "promoCode": c.promo, "useCredit": c.credit] }
    var body: some View {
        LoadedPage(title: page?.car.title ?? "", data: page, problem: problem) { page in
            Card { TripDates(trip: $c.trip); Muted("\(L("التسليم", "Return")): \(date(c.trip.to))"); if let a = answer, !a.available { Txt(a.problem ?? L("السيارة محجوزة بهالفترة، جرّب تواريخ ثانية.", "Booked for these dates. Try other dates."), 15, .semibold, P.danger) } }
            H2(S.protection()); plan("basic", 0, 500); plan("standard", 6, 200); plan("premium", 12, 0)
            options(page.car); discounts
            Field(label: S.messageHost(), text: $message, hint: S.payInApp(), lines: 3, limit: 600)
            if let q = answer?.quote { QuoteCard(q: q) }
            ErrorBox(task.error)
            Btn(page.car.instantBook ? S.bookNow() : S.requestBook(), icon: "checkmark.shield.fill", busy: task.busy != nil, action: submit).disabled(answer?.available != true || (c.delivery && address.count < 5))
            Centered(L("ما رح ينخصم إشي قبل ما توقّع العقد وتأكد الدفع.", "You won't be charged until you sign the agreement and confirm payment."))
        }
        .load($page, $problem, id: id) { try await session.api.get("/v1/cars/\(id)") }
        .task(id: c) { await quote() } // asks again on every change, and drops the answer to older choices
    }
    private func quote() async { do { answer = try await session.api.post("/v1/cars/\(id)/quote", choices) } catch is CancellationError {} catch { if Task.isCancelled { return }; answer = nil; task.error = error.localizedDescription; if c.promo != nil { c.promo = nil } } }
    private func submit() {
        task.run {
            var body = choices; body["carId"] = id; body["deliveryAddress"] = c.delivery ? address : nil; body["message"] = message.isEmpty ? nil : message
            let b: BookingBox = try await session.api.post("/v1/bookings", body)
            if c.credit { await session.reload() }
            nav.replace(.trip(b.booking.id))
        }
    }
    private func plan(_ key: String, _ day: Double, _ own: Double) -> some View {
        Button { c.plan = key } label: {
            HStack { Image(systemName: c.plan == key ? "largecircle.fill.circle" : "circle").foregroundStyle(c.plan == key ? P.primary : P.muted); VStack(alignment: .leading) { Txt(S.get(key)(), 15, .bold); Muted("\(S.deductible()): \(money(own))") }; Spacer(); Txt(day > 0 ? money(day) + S.perDay() : L("مجاني", "Free"), 15, .bold) }
                .padding(14).background(P.card, in: RoundedRectangle(cornerRadius: 20)).overlay(RoundedRectangle(cornerRadius: 20).stroke(c.plan == key ? P.primary : P.line, lineWidth: 2))
        }.buttonStyle(.plain).accessibilityAddTraits(c.plan == key ? .isSelected : [])
    }
    @ViewBuilder private func options(_ car: Car) -> some View {
        if car.deliveryAvailable { Card { Switcher(label: "\(S.delivery()) (+\(money(car.deliveryFee)))", on: $c.delivery); if c.delivery { Field(label: S.address(), text: $address, content: .fullStreetAddress) } } }
        if !car.extras.isEmpty { Card { H2(L("إضافات", "Extras")); ForEach(car.extras, id: \.key) { x in Switcher(label: x.label.text, sub: perText(x.price, x.per), on: Binding(get: { c.extras.contains(x.key) }, set: { on in if on { c.extras.append(x.key) } else { c.extras.removeAll { $0 == x.key } } })) } } }
    }
    private var discounts: some View {
        Card {
            HStack(alignment: .bottom) {
                Field(label: L("كود خصم", "Promo code"), text: $code, caps: .characters, limit: 20)
                Btn(c.promo == nil ? L("تطبيق", "Apply") : L("حذف", "Remove"), kind: .ghost, small: true) { task.error = nil; if c.promo == nil { c.promo = code.trimmingCharacters(in: .whitespaces) } else { c.promo = nil; code = "" } }.disabled(c.promo == nil && code.count < 3)
            }
            if let credit = session.me?.user.credit, credit > 0 { Switcher(label: "\(L("استخدم رصيدي", "Use my credit")) (\(money(credit)))", on: $c.credit) }
        }
    }
}
private struct QuoteCard: View {
    let q: Quote
    var body: some View {
        Card {
            Group { Pair("\(money(q.averageDay)) × \(q.days)", money(q.subtotal)); if q.discount > 0 { Pair(S.discount(), "-\(money(q.discount))") }; Pair(S.serviceFee(), money(q.serviceFee)); Pair(S.insuranceFee(), money(q.insuranceFee)); if q.deliveryFee > 0 { Pair(S.deliveryFee(), money(q.deliveryFee)) } }
            Group { if q.extrasFee > 0 { Pair(L("إضافات", "Extras"), money(q.extrasFee)) }; if q.promoDiscount > 0 { Pair("\(L("كود", "Code")) \(q.promoCode ?? "")", "-\(money(q.promoDiscount))") }; if q.creditUsed > 0 { Pair(L("رصيدك", "Your credit"), "-\(money(q.creditUsed))") } }
            Divider(); Pair(S.total(), money(q.total), bold: true); Muted("+ \(S.deposit()) \(money(q.deposit)) — \(S.depositHint())", 12)
        }
    }
}
