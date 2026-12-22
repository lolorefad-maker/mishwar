import Charts
import PhotosUI
import SwiftUI

struct HostScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var mine: MyCars?; @State private var problem: String?; @State private var trips: [Booking] = []; @State private var version = 0
    var body: some View {
        LoadedPage(title: S.hostMode(), data: mine, problem: problem) { d in
            HStack(alignment: .top) { Card { Muted(S.earnings(), 12); Txt(money(d.earnings.net), 20, .heavy); Muted("\(d.earnings.completedTrips) \(S.trips_n()) · -\(Int(d.earnings.commissionRate * 100))%", 11) }; Card { Muted(S.upcoming(), 12); Txt(money(d.earnings.upcoming), 20, .heavy); Stars(session.me?.asHost ?? Score()) } }
            Btn(L("الأرباح والأداء والتحويلات", "Earnings, performance and payouts"), icon: "chart.bar.fill", kind: .dark) { nav.go(.earnings) }
            H2(S.requests()); if trips.isEmpty { Muted(S.nothingHere()) }; ForEach(trips) { request($0) }
            HStack { H2(S.myCars()); Spacer(); Btn(S.newCar(), icon: "plus", small: true) { nav.go(.newCar) } }; ErrorBox(task.error); if d.items.isEmpty { EmptyNote(S.becomeHost()) }; ForEach(d.items) { row($0) }
        }.load($mine, $problem, id: version) { let t: Items<Booking> = try await session.api.get("/v1/bookings?as=host"); trips = t.items.filter { ["pending", "approved", "confirmed", "active"].contains($0.status) }; return try await session.api.get("/v1/cars/mine") }
    }
    private func request(_ b: Booking) -> some View { Button { nav.go(.trip(b.id)) } label: { Card { HStack { Txt(b.car.title, 15, .bold); Spacer(); StatusPill(b.status) }; Muted("\(b.other.name) · \(date(b.startAt)) · \(daysText(b.days))"); Txt(money(b.hostEarns), 15, .bold) } }.buttonStyle(.plain) }
    private func row(_ car: Car) -> some View {
        let live = car.status == "active"
        return VStack(alignment: .leading, spacing: 0) {
            CarHero(car: car, height: 120)
            VStack(alignment: .leading, spacing: 6) {
                HStack { Txt("\(car.title) \(String(car.year))", 15, .bold); Spacer(); Txt(live ? S.live() : car.status == "paused" ? S.paused() : S.underReview(), 12, .bold, live ? P.primary : P.gold) }; Muted("\(money(car.priceDay))\(S.perDay()) · \(car.trips) \(S.trips_n())")
                Flow {
                    Btn(L("التقويم", "Calendar"), icon: "calendar", kind: .ghost, small: true) { nav.go(.calendar(car.id)) }; Btn(L("الأسعار", "Pricing"), icon: "tag.fill", kind: .ghost, small: true) { nav.go(.pricing(car.id)) }; Btn(S.photos(), icon: "photo.on.rectangle", kind: .ghost, small: true) { nav.go(.photos(car.id)) }
                    if live || car.status == "paused" { Btn(live ? L("إيقاف مؤقت", "Pause") : L("نشر", "Publish"), icon: live ? "pause.fill" : "play.fill", kind: .ghost, small: true, busy: task.busy == car.id) { task.run(car.id) { try await session.api.call("PATCH", "/v1/cars/\(car.id)", ["status": live ? "paused" : "active"]); version += 1 } } }
                }
            }.padding(12)
        }.background(P.card).clipShape(RoundedRectangle(cornerRadius: 20))
    }
}

struct NewCarScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var f: [String: String] = ["year": String(Calendar.current.component(.year, from: Date()) - 3), "seats": "5", "deposit": "100", "deliveryFee": "5", "type": "sedan", "transmission": "automatic", "fuel": "petrol", "city": "Amman", "cancelPolicy": "moderate"]
    @State private var instant = true; @State private var delivery = false; @State private var hint: Suggestion?
    private func at(_ k: String) -> Binding<String> { Binding(get: { f[k] ?? "" }, set: { f[k] = $0 }) }
    private func get(_ k: String) -> String { (f[k] ?? "").trimmingCharacters(in: .whitespaces) }
    private func text(_ k: String) -> String? { get(k).isEmpty ? nil : get(k) }
    private var ready: Bool { !get("make").isEmpty && !get("model").isEmpty && !get("plate").isEmpty && decimal(get("priceDay")) != nil }
    var body: some View {
        Page(title: S.newCar()) {
            H1(S.listYourCar()); basics; pricing
            Card { Switcher(label: S.instant(), on: $instant); Switcher(label: S.delivery(), on: $delivery); if delivery { Field(label: "\(S.deliveryFee()) (\(S.jod()))", text: at("deliveryFee"), keyboard: .decimalPad, limit: 5) } }
            Choice(label: S.cancelPolicy(), values: ["flexible", "moderate", "strict"], value: at("cancelPolicy")) { S.get($0)() }
            Field(label: S.features(), text: at("features"), placeholder: "Bluetooth, Apple CarPlay, Rear camera", limit: 400); Field(label: S.description(), text: at("description"), lines: 3, limit: 1500); Field(label: S.rules(), text: at("rules"), placeholder: L("ممنوع التدخين…", "No smoking…"), lines: 2, limit: 800)
            ErrorBox(task.error); Btn(S.`continue`(), busy: task.busy == "save", action: save).disabled(!ready)
        }
    }
    @ViewBuilder private var basics: some View {
        HStack { Field(label: S.make(), text: at("make"), placeholder: "Toyota", limit: 30); Field(label: S.model(), text: at("model"), placeholder: "Corolla", limit: 40) }; HStack { Field(label: S.year(), text: at("year"), keyboard: .numberPad, limit: 4); Field(label: S.seats(), text: at("seats"), keyboard: .numberPad, limit: 1) }
        Choice(label: S.type(), values: TYPES, value: at("type"), name: typeName); Choice(label: S.transmission(), values: ["automatic", "manual"], value: at("transmission")) { S.get($0)() }; Choice(label: S.fuel(), values: ["petrol", "diesel", "hybrid", "electric"], value: at("fuel")) { S.get($0)() }; Choice(label: S.city(), values: CITIES, value: at("city"), name: cityName)
        Field(label: S.area(), text: at("area"), placeholder: L("خلدا", "Khalda"), limit: 60); Field(label: S.plate(), text: at("plate"), placeholder: "12-34567", caps: .characters, limit: 15)
    }
    private var pricing: some View {
        Card {
            HStack { H2(S.price()); Spacer(); Btn(S.suggestPrice(), icon: "sparkles", kind: .ghost, small: true, action: suggest) }; if let h = hint { Txt("\(money(h.low)) – \(money(h.high)) · ⭐ \(money(h.recommended))", 13, .regular, P.primary) }
            Field(label: "\(S.price()) (\(S.jod()))", text: at("priceDay"), keyboard: .decimalPad, limit: 6); Field(label: "\(S.deposit()) (\(S.jod()))", text: at("deposit"), keyboard: .decimalPad, limit: 6)
        }
    }
    private func suggest() {
        task.run {
            var u = URLComponents(); u.path = "/v1/cars/price-suggestion"; u.queryItems = ["type", "year", "city", "make"].map { URLQueryItem(name: $0, value: get($0)) }
            let s: Suggestion = try await session.api.get(u.string ?? ""); hint = s; if get("priceDay").isEmpty { f["priceDay"] = number(s.recommended) }
        }
    }
    private func save() {
        task.run("save") {
            let features = get("features").split(whereSeparator: { $0 == "," || $0 == "،" }).map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
            var body: Json = ["make": get("make"), "model": get("model"), "type": get("type"), "transmission": get("transmission"), "fuel": get("fuel"), "plate": get("plate"), "city": get("city"), "area": text("area"), "cancelPolicy": get("cancelPolicy")]
            body["year"] = Int(decimal(get("year")) ?? 0); body["seats"] = Int(decimal(get("seats")) ?? 0); body["priceDay"] = decimal(get("priceDay")) ?? 0; body["deposit"] = decimal(get("deposit")) ?? 0
            body["instantBook"] = instant; body["deliveryAvailable"] = delivery; body["deliveryFee"] = delivery ? decimal(get("deliveryFee")) ?? 0 : 0; body["features"] = features; body["description"] = text("description"); body["rules"] = text("rules")
            let r: CarBox = try await session.api.post("/v1/cars", body); nav.replace(.photos(r.car.id))
        }
    }
}

struct CarPhotosScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var photos: [Data] = []; @State private var docs: [String: Data] = [:]; @State private var picked: [PhotosPickerItem] = []; @State private var registration: PhotosPickerItem?; @State private var insurance: PhotosPickerItem?
    private func read(_ item: PhotosPickerItem) async -> Data? { guard let d = try? await item.loadTransferable(type: Data.self), let i = UIImage(data: d) else { return nil }; return prepare(i) }
    private func doc(_ key: String, _ label: T, _ item: Binding<PhotosPickerItem?>) -> some View {
        PhotosPicker(selection: item, matching: .images) { Label(label(), systemImage: docs[key] == nil ? "doc" : "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(docs[key] == nil ? P.text : .white).padding(.horizontal, 14).frame(minHeight: 44).background(docs[key] == nil ? P.chip : P.primary, in: RoundedRectangle(cornerRadius: 14)) }
            .onChange(of: item.wrappedValue) { _, new in if let new { Task { docs[key] = await read(new) } } }
    }
    var body: some View {
        Page(title: S.photos()) {
            Muted(L("صور واضحة بالنهار من كل الجهات والداخل.", "Clear daylight photos of every side and the interior."), 15)
            Flow(gap: 10) { ForEach(Array(photos.enumerated()), id: \.offset) { i, p in PhotoBox(label: "\(i + 1)", photo: p) { photos.remove(at: i) }.frame(photo: 104, 80) } }
            PhotosPicker(selection: $picked, maxSelectionCount: 10, matching: .images) { Label(S.addPhotos(), systemImage: "photo.badge.plus").font(.system(size: 15, weight: .bold)).frame(maxWidth: .infinity, minHeight: 52).background(P.primarySoft, in: RoundedRectangle(cornerRadius: 14)) }
                .onChange(of: picked) { _, items in guard !items.isEmpty else { return }; Task { for i in items where photos.count < 10 { if let d = await read(i) { photos.append(d) } }; picked = [] } }
            H2("🔒 \(L("وثائق السيارة (خاصة ومشفّرة)", "Car documents (private, encrypted)"))"); HStack { doc("registration", S.registration, $registration); doc("insurance", S.insuranceDoc, $insurance) }; ErrorBox(task.error)
            Btn(S.publish(), icon: "icloud.and.arrow.up", busy: task.busy != nil) { task.run { if !photos.isEmpty { try await session.api.upload("/v1/cars/\(id)/photos", [:], photos.map { ("photos", $0) }); photos = [] }; if !docs.isEmpty { try await session.api.upload("/v1/cars/\(id)/documents", [:], docs.map { ($0.key, $0.value) }) }; if nav.path.contains(.host) { nav.back() } else { nav.replace(.host) } } }.disabled(photos.isEmpty && docs.isEmpty)
            Centered(L("فريقنا بيراجع الإعلان خلال 24 ساعة.", "Our team reviews listings within 24 hours."))
        }
    }
}

/// Tap days to select them, then close them, open them, or give them a special price. Days are Jordan days, whatever the phone's time zone is.
struct CalendarScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var data: CarCalendar?; @State private var problem: String?; @State private var version = 0; @State private var offset = 0; @State private var picked: Set<Date> = []; @State private var price = ""
    private static let calendar: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = jordan; return c }()
    private var cal: Calendar { Self.calendar }
    private var month: Date { cal.date(byAdding: .month, value: offset, to: cal.date(from: cal.dateComponents([.year, .month], from: Date()))!)! }
    private var cells: [Date?] { let first = cal.component(.weekday, from: month) - 1; let count = cal.range(of: .day, in: .month, for: month)?.count ?? 30; var out: [Date?] = Array(repeating: nil, count: first); for i in 0..<count { out.append(cal.date(byAdding: .day, value: i, to: month)) }; return out }
    private func key(_ d: Date) -> String { let c = cal.dateComponents([.year, .month, .day], from: d); return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0) }
    private func covers(_ s: Span, _ d: Date) -> Bool { parse(s.startAt) < d.addingTimeInterval(86400) && parse(s.endAt) > d }
    private func act(_ name: String, _ work: @escaping @MainActor () async throws -> Void) { task.run(name) { defer { version += 1 }; try await work(); picked = []; price = "" } }
    var body: some View {
        LoadedPage(title: L("التقويم والأسعار", "Calendar and prices"), data: data, problem: problem) { c in
            Card { header; LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 4) { ForEach(0..<7, id: \.self) { i in Muted(format(Date(timeIntervalSince1970: 1_725_148_800 + Double(i) * 86400), "EEE", zone: jordan), 10).lineLimit(1) }; ForEach(Array(cells.enumerated()), id: \.offset) { _, d in if let d { day(d, c) } else { Color.clear.frame(height: 52) } } }; Muted(L("أخضر = محجوز، مشطوب = مغلق، ذهبي = سعر خاص", "Green = booked, struck out = closed, gold = special price"), 12) }
            ErrorBox(task.error); if picked.isEmpty { Centered(L("اضغط على الأيام عشان تغلقها أو تحطلها سعر خاص.", "Tap days to close them or set a special price.")) } else { actions(c) }
        }.load($data, $problem, id: version) { try await session.api.get("/v1/cars/\(id)/calendar") }
    }
    private var header: some View { HStack { Button { offset -= 1 } label: { Image(systemName: "chevron.backward").frame(width: 44, height: 44) }.disabled(offset == 0).accessibilityLabel(L("الشهر السابق", "Previous month")); Spacer(); Txt(format(month, "LLLL yyyy", zone: jordan), 17, .heavy); Spacer(); Button { offset += 1 } label: { Image(systemName: "chevron.forward").frame(width: 44, height: 44) }.disabled(offset >= 11).accessibilityLabel(L("الشهر التالي", "Next month")) } }
    private func day(_ d: Date, _ c: CarCalendar) -> some View {
        let trip = c.trips.first { covers($0, d) }; let closed = c.blocks.contains { covers($0, d) }; let on = picked.contains(d); let past = d.addingTimeInterval(86400) <= Date(); let special = c.prices.first { $0.date == key(d) }?.price
        let weekend = [6, 7].contains(cal.component(.weekday, from: d)); let shown = special ?? (weekend ? c.weekendPrice ?? c.priceDay : c.priceDay)
        return Button { choose(d, trip) } label: {
            VStack(spacing: 2) { Text(verbatim: "\(cal.component(.day, from: d))").font(.system(size: 13, weight: .bold)).strikethrough(closed).foregroundStyle(trip != nil ? .white : P.text); Text(verbatim: trip != nil ? "●" : closed ? "—" : number(shown)).font(.system(size: 10, weight: special != nil ? .heavy : .semibold)).foregroundStyle(trip != nil ? .white : special != nil ? P.gold : P.muted) }
                .frame(maxWidth: .infinity, minHeight: 52).background(trip != nil ? P.primary : closed ? P.line : P.chip, in: RoundedRectangle(cornerRadius: 10)).overlay(RoundedRectangle(cornerRadius: 10).stroke(on ? P.primary : .clear, lineWidth: 2)).opacity(past ? 0.3 : 1)
        }.buttonStyle(.plain).disabled(past).accessibilityLabel("\(key(d)) \(trip != nil ? L("محجوز", "booked") : closed ? L("مغلق", "closed") : money(shown))").accessibilityAddTraits(on ? .isSelected : [])
    }
    private func choose(_ d: Date, _ trip: Span?) {
        if let trip { nav.go(.trip(trip.id)); return }
        if picked.contains(d) { picked.remove(d) } else { picked.insert(d) }
    }
    private func actions(_ c: CarCalendar) -> some View {
        Card {
            Txt(L("\(picked.count) يوم محدد", "\(picked.count) day(s) selected"), 15, .bold)
            HStack {
                Btn(L("إغلاق الأيام", "Close days"), icon: "lock.fill", kind: .dark, small: true, busy: task.busy == "close") { act("close") { for d in picked where !c.blocks.contains(where: { covers($0, d) }) { try await session.api.call("POST", "/v1/cars/\(id)/blocks", ["start": iso(d), "end": iso(d.addingTimeInterval(86400))]) } } }
                Btn(L("فتح الأيام", "Open days"), icon: "lock.open.fill", kind: .ghost, small: true, busy: task.busy == "open") { act("open") { for b in c.blocks where picked.contains(where: { covers(b, $0) }) { try await session.api.call("DELETE", "/v1/cars/\(id)/blocks/\(b.id)") } } }
            }
            Field(label: L("سعر خاص لهالأيام (د.أ)", "Special price for these days (JOD)"), text: $price, keyboard: .decimalPad)
            HStack { Btn(L("حفظ السعر", "Save price"), small: true, busy: task.busy == "price") { setPrice(decimal(price)) }.disabled((decimal(price) ?? 0) < 10); Btn(L("السعر العادي", "Usual price"), kind: .ghost, small: true) { setPrice(nil) } }
        }
    }
    private func setPrice(_ p: Double?) { act("price") { let value: Any = p.map { $0 as Any } ?? NSNull(); try await session.api.call("PUT", "/v1/cars/\(id)/prices", ["dates": picked.map(key), "price": value]) } }
}

struct PricingScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var f: [String: String] = [:]; @State private var extras: [String: String] = [:]; @State private var meta: Meta?; @State private var problem: String?
    private func at(_ k: String) -> Binding<String> { Binding(get: { f[k] ?? "" }, set: { f[k] = $0 }) }
    private func two(_ a: String, _ la: String, _ b: String, _ lb: String) -> some View { HStack(alignment: .top) { Field(label: la, text: at(a), keyboard: .decimalPad); Field(label: lb, text: at(b), keyboard: .decimalPad) } }
    private func fill() async throws -> Meta {
        let page: CarPage = try await session.api.get("/v1/cars/\(id)"); let c = page.car; let m: Meta = try await session.api.get("/v1/cars/meta")
        guard f.isEmpty else { return m }
        extras = Dictionary(uniqueKeysWithValues: c.extras.map { ($0.key, number($0.price)) })
        f = ["priceDay": number(c.priceDay), "weekendPrice": c.weekendPrice.map(number) ?? "", "discountWeek": number((c.discountWeek * 100).rounded()), "discountMonth": number((c.discountMonth * 100).rounded()), "minDays": "\(c.minDays)", "maxDays": "\(c.maxDays)", "noticeHours": "\(c.noticeHours)", "bufferHours": "\(c.bufferHours)", "mileageLimit": "\(c.mileageLimit)", "extraKmPrice": "\(c.extraKmPrice)"]
        return m
    }
    var body: some View {
        LoadedPage(title: L("الأسعار والقواعد", "Pricing and rules"), data: meta, problem: problem) { m in
            Card { H2(L("السعر", "Price")); two("priceDay", L("اليومي (د.أ)", "Daily (JOD)"), "weekendPrice", L("الجمعة والسبت", "Fri and Sat")); Muted(L("اترك سعر الجمعة والسبت فاضي لنفس السعر.", "Leave Fri and Sat empty for the same price."), 12); two("discountWeek", L("خصم 7 أيام+ (%)", "7+ days off (%)"), "discountMonth", L("خصم 28 يوم+ (%)", "28+ days off (%)")) }
            Card { H2(L("قواعد الحجز", "Booking rules")); two("minDays", L("أقل مدة (يوم)", "Minimum days"), "maxDays", L("أكثر مدة (يوم)", "Maximum days")); two("noticeHours", L("إشعار مسبق (ساعة)", "Notice (hours)"), "bufferHours", L("وقت بين الرحلات", "Gap (hours)")); two("mileageLimit", L("كم باليوم", "Km per day"), "extraKmPrice", L("سعر الكم الزايد", "Per extra km")) }
            Card { H2(L("إضافات مدفوعة", "Paid extras")); ForEach(m.extras.keys.sorted(), id: \.self) { k in if let x = m.extras[k] { extra(k, x) } } }
            ErrorBox(task.error); Btn(L("حفظ", "Save"), icon: "checkmark", busy: task.busy != nil, action: save); Centered(L("التغييرات بتنطبق على الحجوزات الجديدة بس.", "Changes apply to new bookings only."))
        }.load($meta, $problem, id: 0) { try await fill() }
    }
    @ViewBuilder private func extra(_ k: String, _ x: ExtraMeta) -> some View {
        Switcher(label: L(x.ar, x.en), on: Binding(get: { extras[k] != nil }, set: { extras[k] = $0 ? "5" : nil })); if extras[k] != nil { Field(label: x.per == "day" ? L("د.أ باليوم", "JOD per day") : L("د.أ للرحلة", "JOD per trip"), text: Binding(get: { extras[k] ?? "" }, set: { extras[k] = $0 }), keyboard: .decimalPad) }
    }
    private func save() {
        task.run {
            func n(_ s: String?) throws -> Double { guard let v = decimal(s ?? "") else { throw ApiError(status: 0, message: L("في رقم مش صحيح.", "One of the numbers is not valid.")) }; return v }
            var body: Json = [:]
            for k in ["priceDay", "minDays", "maxDays", "noticeHours", "bufferHours", "mileageLimit", "extraKmPrice"] { body[k] = try n(f[k]) }
            body["discountWeek"] = try n(f["discountWeek"]) / 100; body["discountMonth"] = try n(f["discountMonth"]) / 100
            if (f["weekendPrice"] ?? "").isEmpty { body["weekendPrice"] = NSNull() } else { body["weekendPrice"] = try n(f["weekendPrice"]) }
            body["extras"] = try extras.map { ["key": $0.key, "price": try n($0.value)] as [String: Any] }
            try await session.api.call("PATCH", "/v1/cars/\(id)", body); nav.back()
        }
    }
}

struct EarningsScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var stats: Stats?; @State private var problem: String?; @State private var pay: Payouts?; @State private var version = 0; @State private var edit = false; @State private var type = "cliq"; @State private var value = ""
    private func percent(_ n: Double) -> String { "\(Int((n * 100).rounded()))%" }
    private func kind(_ k: String) -> String { switch k { case "trip": return L("رحلة", "Trip"); case "cancellation": return L("إلغاء متأخر", "Late cancellation"); case "charge": return L("رسوم بعد الرحلة", "After-trip charge"); default: return L("تعويض أضرار", "Damage claim") } }
    var body: some View {
        LoadedPage(title: L("الأرباح والأداء", "Earnings and performance"), data: stats, problem: problem) { s in
            Card { H2(L("صافي آخر 6 أشهر", "Net, last 6 months")); Chart(s.months, id: \.month) { m in BarMark(x: .value("Month", format(parse("\(m.month)-01T09:00:00Z"), "MMM")), y: .value("JOD", m.net)).foregroundStyle(P.primary).cornerRadius(6).annotation { Text(verbatim: "\(Int(m.net.rounded()))").font(.system(size: 11, weight: .bold)) } }.chartYAxis(.hidden).frame(height: 170); Divider(); Pair(L("نسبة الإشغال (90 يوم)", "Occupancy (90 days)"), percent(s.occupancy90)); Pair(L("نسبة قبول الطلبات", "Requests accepted"), percent(s.acceptance)) }
            Card { H2(L("أداء كل سيارة", "Each car")); ForEach(s.cars) { x in Button { nav.go(.car(x.id)) } label: { HStack { VStack(alignment: .leading) { Txt(x.name, 15, .semibold); Muted("\(x.trips) \(S.trips_n()) · \(percent(x.occupancy90)) · ★ \(x.rating > 0 ? number(x.rating) : "—")", 12) }; Spacer(); Txt(money(x.net), 15, .heavy) } }.buttonStyle(.plain) } }
            if let pay { payouts(pay) }
        }.load($stats, $problem, id: version) { pay = try await session.api.get("/v1/users/me/payouts"); return try await session.api.get("/v1/cars/mine/stats") }
    }
    private func payouts(_ p: Payouts) -> some View {
        Card {
            H2(L("استلام الأرباح", "Payouts")); Pair(L("على الطريق", "On the way"), money(p.scheduled)); Pair(L("تم تحويلها", "Paid"), money(p.paid), color: P.primary); Divider()
            if edit { method } else { HStack { Txt(p.method ?? L("ضيف حسابك عشان توصلك الأرباح.", "Add an account to receive your earnings.")); Spacer(); Btn(p.method == nil ? L("إضافة", "Add") : L("تغيير", "Change"), kind: p.method == nil ? .primary : .ghost, small: true) { edit = true } } }
            ErrorBox(task.error); ForEach(p.items.prefix(20)) { x in HStack { VStack(alignment: .leading) { Txt(kind(x.kind), 14); Muted("\((x.paidAt ?? x.dueAt).prefix(10)) · \(x.status == "paid" ? L("تم", "Paid") : L("مجدولة", "Scheduled"))", 12) }; Spacer(); Txt(money(x.amount), 15, .bold) } }
        }
    }
    @ViewBuilder private var method: some View {
        HStack { Chip("CliQ", on: type == "cliq") { type = "cliq" }; Chip("IBAN", on: type == "iban") { type = "iban" } }
        Field(label: type == "cliq" ? L("اسم كليك المستعار", "CliQ alias") : "IBAN", text: $value, hint: L("بينحفظ مشفّر، وبيظهر آخر أحرف منه بس.", "Stored encrypted. Only the last characters are shown."), placeholder: type == "iban" ? "JO00 ABCD …" : "MYALIAS", caps: .characters, limit: 50)
        HStack { Btn(L("حفظ", "Save"), small: true, busy: task.busy != nil) { task.run { try await session.api.call("PUT", "/v1/users/me/payout-method", ["type": type, "value": value]); edit = false; value = ""; version += 1 } }.disabled(value.count < 3); Btn(S.cancel(), kind: .ghost, small: true) { edit = false } }
    }
}

/// Trust and safety desk. The server lets only admins in.
struct AdminScreen: View {
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var overview: Overview?; @State private var problem: String?; @State private var kyc: [KycCase] = []; @State private var cars: [PendingCar] = []; @State private var charges: [Charge] = []; @State private var reports: [Report] = []; @State private var version = 0
    private func list<A: Decodable>(_ path: String) async throws -> [A] { let r: Items<A> = try await session.api.get("/v1/admin/\(path)"); return r.items }
    private func act(_ path: String, _ body: Json) { task.run { try await session.api.call("POST", "/v1/admin/\(path)", body); version += 1 } }
    var body: some View {
        LoadedPage(title: "Admin", data: overview, problem: problem) { o in
            Card { Flow(gap: 14) { ForEach(["Users \(o.users)", "KYC \(o.kycPending)", "Cars \(o.carsPending)", "Reports \(o.reportsOpen)", "Claims \(o.claimsOpen)", "Active \(o.activeTrips)", "GMV \(number(o.gmv)) JOD"], id: \.self) { Txt($0, 15, .bold) } }; Txt(o.auditChain.ok ? "Audit chain: intact (\(o.auditChain.entries ?? 0))" : "Audit chain: BROKEN at #\(o.auditChain.brokenAt ?? 0)", 15, .bold, o.auditChain.ok ? P.primary : P.danger) }; ErrorBox(task.error)
            people; disputes
        }.load($overview, $problem, id: version) { kyc = try await list("kyc"); cars = try await list("cars/pending"); charges = try await list("charges"); reports = try await list("reports"); return try await session.api.get("/v1/admin/overview") }
    }
    @ViewBuilder private var people: some View {
        H2("ID verification"); ForEach(kyc) { u in Card { Txt("\(u.name) · \(u.age ?? 0)y", 15, .bold); Muted("\(u.email ?? "") · licence \(u.license_issued ?? "—")", 12); HStack { Btn("Approve", small: true) { act("kyc/\(u.id)/decision", ["approve": true]) }; Btn("Reject", kind: .ghost, small: true) { act("kyc/\(u.id)/decision", ["approve": false, "note": "Photos unclear, please retake."]) } } } }
        H2("Listings"); ForEach(cars) { x in Card { Txt("\(x.make) \(x.model) \(String(x.year)) · \(x.city)", 15, .bold); Muted("\(x.host) · \(number(x.price_day)) JOD", 12); HStack { Btn("Approve", small: true) { act("cars/\(x.id)/decision", ["approve": true]) }; Btn("Reject", kind: .ghost, small: true) { act("cars/\(x.id)/decision", ["approve": false]) } } } }
    }
    @ViewBuilder private var disputes: some View {
        H2("Disputed charges"); ForEach(charges, id: \.id) { x in Card { Txt("\(x.kind) · \(number(x.amount)) JOD", 15, .bold); Muted("\(x.host): \(x.note ?? "")\n\(x.guest): \(x.disputeReason ?? "")", 12); HStack { Btn("Full", small: true) { act("charges/\(x.id)/resolve", ["amount": x.amount]) }; Btn("Half", kind: .ghost, small: true) { act("charges/\(x.id)/resolve", ["amount": (x.amount * 50).rounded() / 100]) }; Btn("Dismiss", kind: .ghost, small: true) { act("charges/\(x.id)/resolve", ["amount": 0]) } } } }
        H2("Reports"); ForEach(reports) { r in let user = r.target_type == "user"; Card { Txt("\(r.target_type) · \(r.reason)", 15, .bold); Muted(r.details ?? r.target_id, 12); HStack { Btn("Dismiss", kind: .ghost, small: true) { act("reports/\(r.id)/resolve", ["action": "dismiss"]) }; Btn(user ? "Suspend" : "Hide", kind: .danger, small: true) { act("reports/\(r.id)/resolve", ["action": user ? "suspend_user" : "hide_content"]) } } } }
    }
}
