import SwiftUI

struct CarScreen: View {
    let id: String
    private struct Fact: Identifiable { let icon: String; let value: String; let label: String; var id: String { label + icon } }
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var page: CarPage?; @State private var problem: String?; @State private var reporting = false; @State private var sent = false; @State private var dates = false; @State private var all = false; @State private var trip = TripTime.next(); @State private var answer: QuoteAnswer?
    private var mine: Bool { page != nil && session.me?.user.id == page?.car.host.id }
    private var height: CGFloat { min(500, max(270, UIScreen.main.bounds.width / 1.35)) }
    var body: some View {
        ScrollView {
            if let page {
                VStack(spacing: 0) {
                    photos(page.car)
                    VStack(alignment: .leading, spacing: 24) { ErrorBox(task.error); name(page.car).rise(); when; facts(page.car); owner(page.car); terms(page.car); reviews(page) }
                        .padding(20).padding(.top, 6).frame(maxWidth: .infinity, alignment: .leading).background(P.bg, in: UnevenRoundedRectangle(topLeadingRadius: 32, topTrailingRadius: 32)).padding(.top, -32)
                }
            } else if problem == nil { Spinner().padding(.top, 200) } else { ErrorBox(problem).padding(16).padding(.top, 120) }
        }
        .ignoresSafeArea(edges: .top).background(P.bg).safeAreaInset(edge: .bottom) { if let page { bar(page.car) } }
        .overlay(alignment: .top) { HStack { round("chevron.backward", S.back()) { nav.back() }; Spacer(); heart }.padding(.horizontal, 16).padding(.top, 6) }
        .toolbar(.hidden, for: .navigationBar).lightClock(page != nil)
        .load($page, $problem, id: id) { try await session.api.get("/v1/cars/\(id)") }
        .task(id: trip) { answer = nil; if let a: QuoteAnswer = try? await session.api.post("/v1/cars/\(id)/quote", ["start": trip.from, "end": trip.to]), !Task.isCancelled { answer = a } } // the daily price stays on the screen without it
        .sheet(isPresented: $dates) { DatesSheet(trip: $trip, answer: answer) }
        .sheet(isPresented: $reporting) { ReportSheet(type: "car", id: id) { sent = true } }.alert(S.reportSent(), isPresented: $sent) { Button("OK") {} }
    }
    private func round(_ icon: String, _ label: String, _ color: Color = .white, _ action: @escaping () -> Void) -> some View { Button(action: action) { Image(systemName: icon).font(.system(size: 18, weight: .semibold)).foregroundStyle(color).frame(width: 46, height: 46).background(hex(0x070B12, 0.72), in: Circle()) }.buttonStyle(Press()).accessibilityLabel(label) }
    private var heart: some View {
        let on = page?.favorite == true
        return round(on ? "heart.fill" : "heart", L("المفضلة", "Favourite"), on ? hex(0xFF7A7E) : .white) { if session.me == nil { nav.go(.auth) } else { task.run { try await session.api.call(on ? "DELETE" : "PUT", "/v1/users/me/favorites/\(id)"); page = try await session.api.get("/v1/cars/\(id)") } } }
    }
    private func photos(_ car: Car) -> some View { TabView { ForEach(0..<max(1, car.photos.count), id: \.self) { CarHero(car: car, height: height, photo: $0) } }.tabViewStyle(.page(indexDisplayMode: car.photos.count > 1 ? .always : .never)).frame(height: height) }
    private func name(_ car: Car) -> some View {
        VStack(alignment: .leading, spacing: 6) { Txt(car.title, 30, .heavy); Flow(gap: 10) { Stars(car.rating, car.reviews); Muted(String(car.year), 15); Muted("\(car.trips) \(S.trips_n())", 15); Muted(cityName(car.city) + (car.area.map { " · \($0)" } ?? ""), 15) } }
    }
    private func moment(_ label: String, _ at: String) -> some View { VStack(alignment: .leading, spacing: 2) { Muted(label); Txt(shortDay(at), 17, .bold).lineLimit(1); Muted(date(at, "EEEE HH:mm"), 14) }.frame(maxWidth: .infinity, alignment: .leading) }
    private var when: some View {
        let taken = answer?.available == false
        return Button { dates = true } label: {
            VStack(spacing: 0) {
                HStack(spacing: 16) { moment(L("بداية الرحلة", "Trip start"), trip.from); moment(L("نهاية الرحلة", "Trip end"), trip.to) }.padding(18)
                HStack { Txt(taken ? answer?.problem ?? L("محجوزة بهالمواعيد، غيّرها", "Booked on these dates, change them") : L("اضغط لتغيير المواعيد", "Tap to change dates"), 14, .semibold, taken ? P.danger : P.text); Spacer(); Image(systemName: "calendar").foregroundStyle(P.primary) }.padding(.horizontal, 16).padding(.vertical, 12).background(taken ? P.dangerSoft : P.primarySoft)
            }.panel()
        }.buttonStyle(Press()).accessibilityIdentifier("dates")
    }
    private func list(_ car: Car) -> [Fact] {
        var f = [Fact(icon: "person.2.fill", value: "\(car.seats)", label: S.seats()), Fact(icon: "gearshape.fill", value: S.get(car.transmission)(), label: S.transmission()), Fact(icon: car.fuel == "electric" ? "bolt.fill" : "fuelpump.fill", value: S.get(car.fuel)(), label: S.fuel()), Fact(icon: "gauge.with.needle", value: "\(car.mileageLimit)", label: S.kmDay())]
        if car.deliveryAvailable { f.append(Fact(icon: "location.fill", value: money(car.deliveryFee), label: S.delivery())) }
        if car.instantBook { f.append(Fact(icon: "bolt.fill", value: L("فوري", "Instant"), label: L("بدون انتظار", "No waiting"))) }
        return f
    }
    private func facts(_ car: Car) -> some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 10) { ForEach(list(car)) { f in VStack(alignment: .leading, spacing: 2) { Image(systemName: f.icon).font(.system(size: 17)).foregroundStyle(P.primary).frame(height: 22).padding(.bottom, 4); Txt(f.value, 16, .bold).lineLimit(1).minimumScaleFactor(0.8); Muted(f.label).lineLimit(1).minimumScaleFactor(0.8) }.frame(maxWidth: .infinity, alignment: .leading).padding(14).panel(20) } }
    }
    @ViewBuilder private func owner(_ car: Car) -> some View {
        Button { nav.go(.user(car.host.id)) } label: { Card { HStack(spacing: 14) { Initial(name: car.host.name, size: 54); VStack(alignment: .leading, spacing: 0) { Muted(S.hostedBy()); Txt(car.host.name, 18, .heavy) }; Spacer(); Image(systemName: "chevron.forward").foregroundStyle(P.muted) }; Badges(car.host.badges) } }.buttonStyle(Press())
        if let d = car.description, !d.isEmpty { part(S.description()) { Txt(d, 16) } }
        if !car.features.isEmpty { part(S.features()) { Flow { ForEach(car.features, id: \.self) { f in HStack(spacing: 6) { Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)).foregroundStyle(P.primary); Txt(f, 14, .semibold) }.padding(.horizontal, 14).padding(.vertical, 8).background(P.primarySoft, in: Capsule()) } } } }
    }
    private func part<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View { VStack(alignment: .leading, spacing: 12) { H2(title); content() } }
    @ViewBuilder private func terms(_ car: Car) -> some View {
        part(L("قبل ما تحجز", "Before you book")) {
            Card {
                Group { Pair(S.deposit(), money(car.deposit)); Muted(S.depositHint()); Divider(); Pair(S.cancelPolicy(), S.get(car.cancelPolicy)()); if let t = car.cancelPolicyText { Muted(t.text) }; Divider(); Pair(S.fuelPolicy(), S.get(car.fuelPolicy)()) }
                Group { Pair(L("الكيلو الزايد", "Extra kilometre"), money(car.extraKmPrice)); if let w = car.weekendPrice { Pair(L("الجمعة والسبت", "Fridays and Saturdays"), money(w)) }; if car.minDays > 1 { Pair(L("أقل مدة", "Minimum trip"), daysText(car.minDays)) } }
            }
        }
        if !car.extras.isEmpty { part(L("إضافات", "Extras")) { Card { ForEach(car.extras, id: \.key) { Pair($0.label.text, perText($0.price, $0.per)) } } } }
        if let r = car.rules, !r.isEmpty { part(S.rules()) { Txt(r, 16) } }
    }
    private func reviews(_ page: CarPage) -> some View {
        part(S.reviews()) {
            if page.reviews.isEmpty { Muted(L("لسا ما في تقييمات. كون أول واحد!", "No reviews yet. Be the first!"), 15) } else { HStack(spacing: 14) { Txt(String(format: "%.1f", page.car.rating), 44, .heavy); Muted(L("من \(page.reviews.count) تقييم · \(page.car.trips) رحلة", "\(page.reviews.count) ratings · \(page.car.trips) trips")) } }
            ForEach(all ? page.reviews : Array(page.reviews.prefix(3))) { ReviewCard(review: $0) }
            if page.reviews.count > 3, !all { Btn(L("اعرض كل التقييمات (\(page.reviews.count))", "Show all \(page.reviews.count) reviews"), kind: .ghost) { all = true } }
            if session.me != nil, !mine { Btn(S.report(), icon: "flag", kind: .ghost, small: true) { reporting = true } }
        }
    }
    private func book() { if mine { nav.go(.host) } else if session.me == nil { nav.go(.auth) } else { nav.go(session.me?.user.kycStatus == "verified" ? .book(id, trip.from, trip.days, nil) : .verify) } }
    private func bar(_ car: Car) -> some View {
        HStack {
            Button { dates = true } label: { VStack(alignment: .leading, spacing: 0) { Txt(money(answer?.quote.total ?? car.priceDay), 20, .heavy, .white).lineLimit(1); Txt(answer != nil ? "\(S.total()) · \(daysText(trip.days))" : S.perDay(), 12, .regular, Night.muted).lineLimit(1) }.frame(maxWidth: .infinity, alignment: .leading).contentShape(Rectangle()) }.buttonStyle(.plain)
            Button(action: book) { Txt(mine ? S.hostMode() : car.instantBook ? S.bookNow() : S.requestBook(), 16, .bold, hex(0x04150E)).lineLimit(1).padding(.horizontal, 26).frame(minHeight: 54).background(Night.mint, in: Capsule()) }.buttonStyle(Press()).accessibilityIdentifier("book")
        }.padding(.leading, 24).padding(.trailing, 10).padding(.vertical, 10).background(Night.bar, in: Capsule()).overlay(Capsule().stroke(Night.line)).shadow(color: .black.opacity(0.3), radius: 14, y: 6).padding(.horizontal, 14).padding(.top, 8)
    }
}
private struct DatesSheet: View {
    @Binding var trip: TripTime; let answer: QuoteAnswer?
    @Environment(\.dismiss) private var dismiss
    private var label: String { guard let a = answer else { return L("عم نحسب…", "Working it out…") }; return a.available ? "\(L("تمام", "Done")) · \(money(a.quote.total))" : L("محجوزة، جرّب مواعيد ثانية", "Booked, try other dates") }
    var body: some View { SheetBody(title: L("مواعيد الرحلة", "Trip dates")) { TripDates(trip: $trip) } footer: { Btn(label) { dismiss() }.disabled(answer?.available != true) } }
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
    let id: String; let start: String?; let days: Int?; let plan: String?
    private struct Choices: Equatable { var trip = TripTime.next(); var plan = "standard"; var delivery = false; var extras: [String] = []; var promo: String?; var credit = false }
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var page: CarPage?; @State private var problem: String?; @State private var c: Choices; @State private var answer: QuoteAnswer?; @State private var address = ""; @State private var message = ""; @State private var code = ""
    init(id: String, start: String? = nil, days: Int? = nil, plan: String? = nil) {
        self.id = id; self.start = start; self.days = days; self.plan = plan
        var first = Choices(); if let start { first.trip = TripTime(start: parse(start), days: min(60, max(1, days ?? 2))) }; if let plan, ["basic", "standard", "premium"].contains(plan) { first.plan = plan }
        _c = State(initialValue: first)
    }
    private var choices: Json { ["start": c.trip.from, "end": c.trip.to, "insurancePlan": c.plan, "delivery": c.delivery, "extras": c.extras, "promoCode": c.promo, "useCredit": c.credit] }
    var body: some View {
        LoadedPage(title: page?.car.title ?? "", data: page, problem: problem) { page in
            Card { TripDates(trip: $c.trip); Muted("\(L("التسليم", "Return")): \(date(c.trip.to))"); if let a = answer, !a.available { Txt(a.problem ?? L("السيارة محجوزة بهالفترة، جرّب تواريخ ثانية.", "Booked for these dates. Try other dates."), 15, .semibold, P.danger) } }
            H2(S.protection()); cover("basic", 0, 500); cover("standard", 6, 200); cover("premium", 12, 0)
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
    private func cover(_ key: String, _ day: Double, _ own: Double) -> some View {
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
