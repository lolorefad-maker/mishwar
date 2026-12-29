import SwiftUI

// ---------------- Cards the assistant can show ----------------
/// A ready booking: one tap opens the booking page; paying still needs the person.
private struct OfferCard: View {
    let o: Offer
    @EnvironmentObject private var nav: Nav
    var body: some View {
        Button { nav.go(.book(o.carId, o.start, o.days, o.plan)) } label: {
            VStack(alignment: .leading, spacing: 0) {
                CarHero(car: o.car, height: 130).overlay(alignment: .topLeading) { HStack(spacing: 4) { Image(systemName: "sparkles").font(.system(size: 11)); Text(verbatim: L("اختيار المساعد", "Assistant's pick")).font(face(12, .bold)) }.foregroundStyle(P.onPrimary).padding(.horizontal, 10).padding(.vertical, 4).background(P.primary, in: Capsule()).padding(10) }
                VStack(alignment: .leading, spacing: 6) {
                    Txt("\(o.car.title) \(String(o.car.year))", 17, .heavy).lineLimit(1); Muted(o.why).lineLimit(2)
                    HStack { VStack(alignment: .leading, spacing: 0) { Muted("\(shortDay(o.start)) · \(daysText(o.days))", 12); Txt(money(o.total), 20, .heavy) }; Spacer(); HStack(spacing: 6) { Txt(L("احجزها", "Book it"), 15, .bold, P.onPrimary); Image(systemName: "arrow.forward").font(.system(size: 13, weight: .bold)).foregroundStyle(P.onPrimary) }.padding(.horizontal, 18).frame(minHeight: 44).background(P.primary, in: Capsule()) }
                }.padding(14)
            }.frame(width: 290).panel(24, P.card, P.primary)
        }.buttonStyle(Press()).accessibilityIdentifier("offer")
    }
}
/// Two or three cars side by side; the cheapest total and the best rating are marked.
private struct CompareCard: View {
    private struct Row: Identifiable { let id: String; let value: (CompareRow) -> String; var wins: (CompareRow) -> Bool = { _ in false } }
    let cmp: Compare
    @EnvironmentObject private var nav: Nav
    private var lines: [Row] {
        let cheapest = cmp.rows.map(\.total).min() ?? 0; let best = cmp.rows.map(\.rating).max() ?? 0; let many = cmp.rows.count > 1
        return [
            Row(id: L("المجموع", "Total"), value: { money($0.total) }, wins: { many && $0.total == cheapest }), Row(id: L("التقييم", "Rating"), value: { $0.rating > 0 ? "★ \(number($0.rating)) (\($0.reviews))" : "—" }, wins: { many && $0.rating > 0 && $0.rating == best }),
            Row(id: L("ركاب", "Seats"), value: { "\($0.seats)" }), Row(id: L("كم باليوم", "km/day"), value: { number($0.km_per_day) }), Row(id: S.deposit(), value: { money($0.deposit) }), Row(id: L("الإلغاء", "Cancellation"), value: { S.get($0.cancel_policy)() }),
        ]
    }
    private func cell(_ line: Row, _ r: CompareRow) -> some View { let w = line.wins(r); return Txt(line.value(r) + (w ? " ✓" : ""), 13, w ? .bold : .semibold, w ? P.primary : P.text).frame(width: 112, alignment: .leading) }
    var body: some View {
        if !cmp.rows.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                HStack { Image(systemName: "arrow.left.arrow.right"); Txt("\(L("مقارنة", "Comparison")) · \(shortDay(cmp.dates.start))", 15, .bold); Spacer() }.padding(12).background(P.chip)
                ScrollView(.horizontal, showsIndicators: false) {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(alignment: .top, spacing: 16) { Color.clear.frame(width: 84, height: 1); ForEach(cmp.rows) { r in Button { nav.go(.car(r.car_id)) } label: { Txt(r.name, 13, .heavy).lineLimit(2).frame(width: 112, alignment: .leading) }.buttonStyle(.plain) } }
                        ForEach(lines) { line in Divider(); HStack(alignment: .top, spacing: 16) { Muted(line.id, 12).frame(width: 84, alignment: .leading); ForEach(cmp.rows) { cell(line, $0) } } }
                    }.padding(12)
                }
            }.panel()
        }
    }
}
/// Distance, time, fuel by kind of car and a local tip.
private struct PlanCard: View {
    let p: Plan
    private var fuels: [(String, Double)] { p.types.compactMap { t in p.fuel?[t].map { (t, $0) } } }
    private func fact(_ n: Double, _ label: String) -> some View { VStack(alignment: .leading, spacing: 0) { Txt(number(n), 20, .heavy, .white); Txt(label, 12, .regular, .white.opacity(0.85)) } }
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack { Image(systemName: "map.fill").foregroundStyle(.white); Txt(L("خطة الطريق", "Road plan"), 13, .bold, .white.opacity(0.85)) }; Txt(L(p.toAr ?? p.to, p.to), 24, .heavy, .white)
            HStack(alignment: .top, spacing: 18) { fact(p.km, L("كم ذهاب وإياب تقريباً", "km round trip, approx.")); fact(p.hours, L("ساعة سواقة بكل اتجاه", "h driving each way")) }
            if !fuels.isEmpty { Flow(gap: 6) { ForEach(fuels, id: \.0) { f in Txt("\(typeName(f.0)) · ⛽ \(money(f.1))", 12, .semibold, .white).padding(.horizontal, 10).padding(.vertical, 5).background(.white.opacity(0.12), in: Capsule()) } } }
            if let tip = p.tip { Txt("💡 \(tip.text)", 13, .regular, .white) }; Txt(L("المسافة والبنزين تقديرات للتخطيط.", "Distance and fuel are planning estimates."), 11, .regular, .white.opacity(0.85))
        }.frame(maxWidth: .infinity, alignment: .leading).padding(16).background(LinearGradient(colors: [Night.base, hex(0x3A3152), hex(0xA65A4E)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 24))
    }
}
private struct NoteChip: View { let icon: String; let text: String; var body: some View { HStack(spacing: 6) { Image(systemName: icon).font(.system(size: 12)).foregroundStyle(P.gold); Txt(text, 13, .semibold, P.gold) }.padding(.horizontal, 12).padding(.vertical, 6).background(P.goldSoft, in: Capsule()) } }
private struct TypingDots: View {
    var body: some View { TimelineView(.periodic(from: .now, by: 0.35)) { time in let at = Int(time.date.timeIntervalSinceReferenceDate / 0.35) % 3; HStack(spacing: 6) { ForEach(0..<3, id: \.self) { i in Circle().fill(P.primary).frame(width: 8, height: 8).opacity(i == at ? 1 : 0.3) } }.padding(16).panel() }.accessibilityLabel(L("عم دوّرلك…", "Looking…")) }
}
private struct Spark: View { let size: CGFloat; var body: some View { Image(systemName: "sparkles").font(.system(size: size * 0.42)).foregroundStyle(.white).frame(width: size, height: size).background(LinearGradient(colors: [P.primary, hex(0x10382D)], startPoint: .topLeading, endPoint: .bottomTrailing), in: Circle()).accessibilityHidden(true) } }

func alertText(_ a: PriceAlert) -> String { [a.type.map(typeName), a.minSeats.map { "\($0)+ \(S.seats())" }, a.city.map(cityName), a.maxDay.map { "≤ \(money($0))\(S.perDay())" }].compactMap { $0 }.joined(separator: " · ") }
private func memoryText(_ m: Memory?) -> String {
    guard let m else { return "" }
    var out: [String] = []
    if let n = m.family_size { out.append(L("\(n) أشخاص", "\(n) people")) }
    if let b = m.budget_per_day { out.append(money(b) + S.perDay()) }
    if let c = m.home_city { out.append(cityName(c)) }
    out += (m.preferred_types ?? []).map(typeName)
    if let t = m.transmission { out.append(S.get(t)()) }
    if let n = m.notes { out.append(n) }
    return out.joined(separator: " · ")
}

// ---------------- The chat ----------------
struct AssistantScreen: View {
    private struct Turn: Identifiable { let id = UUID(); let mine: Bool; let text: String; var reply: AgentReply? }
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var tabs: Tabs
    @StateObject private var task = Runner()
    @State private var turns: [Turn] = []; @State private var text = ""; @State private var memory: Memory?; @State private var showMemory = false
    var body: some View { if let me = session.me { if me.user.aiConsent { chat } else { consent } } else { SignInFirst(title: S.assistantTitle(), text: L("احكيله ميزانيتك ووين رايح، وهو بلاقيلك السيارة.", "Say your budget and where you are going; it finds the car."), type: "electric") } }
    /// App Store 5.1.2(i): permission first, before any message goes to an outside AI service.
    private var consent: some View {
        Page {
            Spark(size: 84).frame(maxWidth: .infinity).padding(.top, 40); Txt(S.assistantTitle(), 28, .heavy).multilineTextAlignment(.center).frame(maxWidth: .infinity); Card { Txt(S.aiConsentTitle(), 15, .bold); Txt(S.aiConsentBody()) }; ErrorBox(task.error)
            Btn(S.allow(), icon: "checkmark", busy: task.busy != nil) { task.run { try await session.api.call("POST", "/v1/users/me/ai-consent", ["accept": true]); await session.reload() } }; Btn(S.notNow(), kind: .ghost) { tabs.at = 0 }
        }
    }
    private func remind() async { let r: AgentStatus? = try? await session.api.get("/v1/agent/status"); if let r { memory = r.memory } } // only decides whether the bookmark shows
    private func send(_ said: String) {
        let clean = said.trimmingCharacters(in: .whitespacesAndNewlines); guard !clean.isEmpty, task.busy == nil else { return }
        turns.append(Turn(mine: true, text: clean)); text = ""
        let history = turns.suffix(12).map { ["role": $0.mine ? "user" : "assistant", "content": String($0.text.prefix(2000))] }
        task.run { let r: AgentReply = try await session.api.post("/v1/agent/chat", ["messages": history]); turns.append(Turn(mine: false, text: r.reply, reply: r)); if r.remembered { await remind() } }
    }
    private var chat: some View {
        VStack(spacing: 0) {
            header
            if showMemory, !memoryText(memory).isEmpty { Card { Txt(L("المساعد متذكر عنك", "The assistant remembers"), 15, .bold); Muted(memoryText(memory), 14); Btn(L("امسح الذاكرة", "Clear memory"), icon: "trash", kind: .ghost, small: true) { task.run("memory") { try await session.api.call("DELETE", "/v1/agent/memory"); memory = nil; showMemory = false } } }.padding(.horizontal, 16).padding(.bottom, 8) }
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    bubble(false, S.assistantHello()); if turns.isEmpty { ForEach(S.suggestions().components(separatedBy: "|"), id: \.self) { idea($0) } }
                    ForEach(turns) { t in bubble(t.mine, t.text); if let r = t.reply { cards(r) } }
                    if task.busy == "x" { TypingDots() }; ErrorBox(task.error)
                }.padding(16)
            }.defaultScrollAnchor(turns.isEmpty ? .top : .bottom)
            Composer(text: $text, hint: L("مثلاً: معي 80 دينار ليومين بالعقبة", "e.g. 80 JOD for 2 days in Aqaba"), limit: 2000) { send(text) }
        }.background(P.bg).toolbar(.hidden, for: .navigationBar).task { await remind() }
    }
    private var header: some View {
        HStack(spacing: 12) {
            Spark(size: 46); VStack(alignment: .leading, spacing: 0) { Txt(S.assistantTitle(), 20, .heavy); Muted(L("ممكن يغلط، تأكد من التفاصيل قبل الحجز", "May make mistakes. Check details before booking")) }; Spacer(minLength: 0)
            if !memoryText(memory).isEmpty { Button { showMemory.toggle() } label: { Image(systemName: "bookmark.fill").foregroundStyle(P.gold).frame(width: 44, height: 44).background(P.goldSoft, in: Circle()) }.accessibilityLabel(L("شو بتذكر المساعد", "What the assistant remembers")) }
        }.padding(.horizontal, 20).padding(.vertical, 14)
    }
    private func idea(_ s: String) -> some View { Button { send(s) } label: { Txt(s, 15, .semibold, P.primary).multilineTextAlignment(.leading).padding(.horizontal, 18).padding(.vertical, 11).background(P.card, in: Capsule()).overlay(Capsule().stroke(P.line)) }.buttonStyle(Press()) }
    @ViewBuilder private func cards(_ r: AgentReply) -> some View {
        if let p = r.plan { PlanCard(p: p).rise() }
        if let c = r.compare { CompareCard(cmp: c).rise(1) }
        if !r.offers.isEmpty || !r.cars.isEmpty { ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 12) { ForEach(r.offers) { OfferCard(o: $0) }; ForEach(r.cars) { CarCard(car: $0, height: 160).frame(width: 272) } } }.rise(2) }
        if let a = r.alert { NoteChip(icon: "bell.fill", text: "\(L("تنبيه مفعّل", "Alert on")): \(alertText(a))") }
        if r.remembered { NoteChip(icon: "bookmark.fill", text: L("حفظت تفضيلاتك", "Saved your preferences")) }
    }
    private func bubble(_ mine: Bool, _ text: String) -> some View { Txt(text, 15, .regular, mine ? P.bg : P.text).padding(14).background(mine ? P.ink : P.card, in: RoundedRectangle(cornerRadius: 24)).overlay(RoundedRectangle(cornerRadius: 24).stroke(mine ? .clear : P.line)).frame(maxWidth: 330, alignment: mine ? .trailing : .leading).frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading) }
}

// ---------------- Price alerts ----------------
struct AlertsScreen: View {
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var items: [PriceAlert]?; @State private var problem: String?; @State private var version = 0; @State private var city: String?; @State private var type: String?; @State private var max = ""
    private var price: Double? { decimal(max).flatMap { $0 > 0 ? $0 : nil } }
    private func row(_ a: PriceAlert) -> some View {
        Card { HStack(spacing: 12) {
            Image(systemName: "bell.fill").foregroundStyle(P.gold).frame(width: 42, height: 42).background(P.goldSoft, in: Circle()); Txt(alertText(a), 15, .semibold); Spacer(minLength: 0)
            Button { task.run("del") { try await session.api.call("DELETE", "/v1/alerts/\(a.id)"); version += 1 } } label: { Image(systemName: "trash").foregroundStyle(P.muted).frame(width: 44, height: 44) }.accessibilityLabel(L("احذف التنبيه", "Delete alert"))
        } }
    }
    var body: some View {
        LoadedPage(title: L("تنبيهات الأسعار", "Price alerts"), data: items, problem: problem) { list in
            Muted(L("بنخبرك أول ما تنزل سيارة على ذوقك أو ينزل سعرها. أو احكي للمساعد: نبهني…", "We tell you as soon as a car you want is listed or gets cheaper. Or tell the assistant: alert me…"), 15)
            ForEach(list) { row($0) }; if list.isEmpty { Centered(L("ما في تنبيهات لسا.", "No alerts yet.")) }
            Card {
                H2(L("تنبيه جديد", "New alert")); Txt(L("المدينة", "City"), 13, .semibold, P.muted); Flow { ForEach(CITIES, id: \.self) { c in Chip(cityName(c), on: city == c) { city = city == c ? nil : c } } }
                Txt(S.type(), 13, .semibold, P.muted); Flow { ForEach(TYPES, id: \.self) { t in Chip(typeName(t), on: type == t) { type = type == t ? nil : t } } }
                Field(label: L("أعلى سعر لليوم (د.أ)", "Max price per day (JOD)"), text: $max, placeholder: "35", keyboard: .decimalPad, limit: 6); ErrorBox(task.error)
                Btn(L("فعّل التنبيه", "Turn on alert"), icon: "bell.fill", busy: task.busy == "add") { task.run("add") { try await session.api.call("POST", "/v1/alerts", ["city": city, "type": type, "maxDay": price]); city = nil; type = nil; max = ""; version += 1 } }.disabled(city == nil && type == nil && price == nil)
            }
        }.load($items, $problem, id: version) { let r: Items<PriceAlert> = try await session.api.get("/v1/alerts"); return r.items }
    }
}

/// Names the photographers of the demo photos and links each photo and licence, as the licences ask.
struct CreditsScreen: View {
    @Environment(\.openURL) private var openURL
    private func show(_ url: String) { if let u = URL(string: url) { openURL(u) } }
    var body: some View {
        Page(title: L("حقوق الصور", "Photo credits")) {
            Muted(L("صور السيارات التجريبية من Wikimedia Commons، برخص بتسمح باستخدامها. قصّيناها أو وسّعنا أطرافها، وعدّلنا إضاءتها، وأخفينا أرقام اللوحات.", "The demo car photos come from Wikimedia Commons under licences that allow reuse. We cropped or slightly extended them, adjusted the light and hid number plates."), 15)
            ForEach(S.credits, id: \.self) { p in Card { Txt(p.car, 17, .bold); Txt(p.creator, 14); Muted(p.title); Flow { Btn(L("الصورة الأصلية", "Original photo"), icon: "photo", kind: .ghost, small: true) { show(p.page) }; Btn(p.license, icon: "doc.text", kind: .ghost, small: true) { show(p.licenseUrl) } } } }
        }
    }
}
