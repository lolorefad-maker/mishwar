import SwiftUI

// ---------------- The top of a trip ----------------
/// The car, and where the trip stands in four steps.
struct TripHero: View {
    let b: Booking
    private var at: Int { b.status == "approved" ? 0 : ["pending", "confirmed", "active", "completed"].firstIndex(of: b.status) ?? -1 }
    private var steps: [String] { [L("الطلب", "Request"), L("مؤكدة", "Confirmed"), L("عالطريق", "On the road"), L("رجعت", "Returned")] }
    private var when: String { at < 0 ? L("الرحلة مش شغّالة", "This trip is not going ahead") : "\(daysText(b.days)) · \(date(b.startAt))\n\(L("بترجع", "back")) \(date(b.endAt))" }
    var body: some View {
        VStack(spacing: 0) {
            CarHero(car: b.car, height: 200)
                .overlay(alignment: .bottom) { LinearGradient(colors: [.clear, Night.base], startPoint: .top, endPoint: .bottom).frame(height: 28) }
                .overlay(alignment: .topLeading) { StatusPill(b.status).background(P.card, in: Capsule()).padding(14) }
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 4) { Txt(b.car.title, 26, .heavy, .white).lineLimit(1); Txt(when, 13, .regular, Night.muted) }
                if at >= 0 { progress }
                if let a = b.deliveryAddress { HStack { Image(systemName: "mappin.circle.fill").foregroundStyle(Night.amber); Txt(a, 14, .regular, .white) } }
            }.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 20).padding(.top, 6).padding(.bottom, 20)
        }.background(Night.base).clipShape(RoundedRectangle(cornerRadius: 32))
    }
    private var progress: some View {
        VStack(spacing: 8) {
            HStack(spacing: 6) { ForEach(0..<4, id: \.self) { i in Capsule().fill(i <= at ? Night.mint : .white.opacity(0.14)).frame(height: 4) } }
            HStack { ForEach(0..<4, id: \.self) { i in if i > 0 { Spacer() }; Txt(steps[i], 12, i == at ? .bold : .semibold, .white.opacity(i == at ? 1 : 0.6)) } }
        }.accessibilityElement(children: .ignore).accessibilityLabel(steps[max(0, at)])
    }
}
/// Round shortcut: what a person reaches for during a trip.
struct Quick: View {
    let icon: String; let label: String; var danger = false; let action: () -> Void
    var body: some View {
        Button(action: action) {
            VStack(spacing: 6) { Image(systemName: icon).font(.system(size: 19)).foregroundStyle(danger ? P.danger : P.text).frame(width: 54, height: 54).background(danger ? P.dangerSoft : P.card, in: Circle()).overlay(Circle().stroke(danger ? .clear : P.line)); Txt(label, 12, .semibold, danger ? P.danger : P.text) }.frame(maxWidth: .infinity)
        }.buttonStyle(Press())
    }
}
/// One clear next step, with its single main button.
struct NextStep: View {
    let icon: String; let title: String; let text: String; var button: String?; var action: () -> Void = {}
    var body: some View {
        Card(color: P.primarySoft, border: P.primary.opacity(0.2)) {
            HStack(alignment: .top, spacing: 12) { Image(systemName: icon).foregroundStyle(P.onPrimary).frame(width: 42, height: 42).background(P.primary, in: Circle()); VStack(alignment: .leading, spacing: 2) { Txt(title, 17, .heavy); Muted(text, 14) } }
            if let button { Btn(button, action: action) }
        }
    }
}
/// Stays closed until tapped, so the trip page shows the essentials first.
struct Fold<Content: View>: View {
    let title: String; let icon: String
    @ViewBuilder let content: Content
    @State private var open = false
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Button { withAnimation(.easeOut(duration: 0.2)) { open.toggle() } } label: { HStack(spacing: 12) { Image(systemName: icon).foregroundStyle(P.primary); Txt(title, 16, .bold); Spacer(); Image(systemName: open ? "chevron.up" : "chevron.down").foregroundStyle(P.muted) }.frame(minHeight: 44).contentShape(Rectangle()) }.buttonStyle(.plain)
            if open { content }
        }.padding(.horizontal, 16).padding(.vertical, 8).panel()
    }
}

// ---------------- Live trip sharing ----------------
/// A link that shows family where the trip is, until it ends. The place is sent only while this screen is open.
struct SharePanel: View {
    let b: Booking; let update: (Booking) -> Void
    @EnvironmentObject private var session: Session
    @Environment(\.scenePhase) private var phase
    @StateObject private var task = Runner()
    @State private var locator = Locator()
    @State private var link: URL?
    private var on: Bool { b.sharing != nil }
    private var path: String { "/v1/bookings/\(b.id)" }
    private var tracking: Bool { on && b.status == "active" && phase == .active }
    private func begin() { task.run { let r: ShareAnswer = try await session.api.post("\(path)/share"); link = URL(string: r.url); update(r.booking); _ = await locator.position() } } // the link also works without a place
    private func stop() { task.run("stop") { let r: BookingBox = try await session.api.remove("\(path)/share"); link = nil; update(r.booking) } }
    var body: some View {
        if b.role == "guest", b.status == "confirmed" || b.status == "active" {
            Card(color: on ? P.primarySoft : P.card) {
                HStack(spacing: 12) {
                    Image(systemName: "dot.radiowaves.left.and.right").foregroundStyle(on ? P.onPrimary : P.text).frame(width: 44, height: 44).background(on ? P.primary : P.chip, in: Circle())
                    VStack(alignment: .leading, spacing: 2) { Txt(on ? L("أهلك بتابعوا رحلتك", "Family can follow your trip") : L("شارك رحلتك مباشرة", "Share your trip live"), 15, .bold); Muted(note) }
                }
                if let link { ShareLink(item: link, message: Text(verbatim: L("تابع مشواري مباشرة 🚗", "Follow my trip live 🚗"))) { Label(L("ابعت الرابط", "Send the link"), systemImage: "square.and.arrow.up").font(face(16, .bold)).foregroundStyle(P.onPrimary).frame(maxWidth: .infinity, minHeight: 54).background(P.primary, in: Capsule()) } }
                ErrorBox(task.error)
                if on { HStack { Btn(L("رابط جديد", "New link"), icon: "arrow.clockwise", kind: .ghost, small: true, busy: task.busy == "x", action: begin); Btn(L("وقّف", "Stop"), kind: .ghost, small: true, busy: task.busy == "stop", action: stop) } } else { Btn(L("ابدأ المشاركة", "Start sharing"), icon: "square.and.arrow.up", kind: .ghost, busy: task.busy != nil, action: begin) }
            }
            .task(id: tracking) { while tracking, !Task.isCancelled { if let p = await locator.position() { _ = try? await session.api.call("POST", "\(path)/location", ["lat": p.latitude, "lng": p.longitude]) }; try? await Task.sleep(for: .seconds(60)) } } // a missed minute is fine: the next one follows
        }
    }
    private var note: String { if let s = b.sharing { return "\(L("الرابط بيوقف لحاله", "The link stops by itself")): \(date(s.until))" }; return L("رابط بيوري مكانك وقت الرحلة بس، بدون رقمك أو لوحة السيارة.", "A link that shows where you are during the trip only: no phone number, no plate.") }
}

// ---------------- Damage check ----------------
/// After return: compares pick-up and return photos. Advice only; charges still go through the usual request.
struct DamagePanel: View {
    let b: Booking; let update: (Booking) -> Void
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    private var title: String {
        switch b.damageCheck?.verdict { case nil: return L("فحص الأضرار بالذكاء الاصطناعي", "AI damage check"); case "clear": return L("ما في أضرار جديدة ✓", "No new damage ✓"); case "damage": return L("في علامات جديدة محتملة", "Possible new marks"); case "unclear": return L("الصور مش واضحة كفاية", "Photos not clear enough"); default: return L("قارن الصور بنفسك", "Compare the photos yourself") }
    }
    private var color: Color { switch b.damageCheck?.verdict { case nil: return P.card; case "clear": return P.primarySoft; case "damage": return P.dangerSoft; default: return P.goldSoft } }
    var body: some View {
        if b.canDamageCheck || b.damageCheck != nil {
            Card(color: color) {
                HStack(spacing: 10) { Image(systemName: "viewfinder").font(.system(size: 22)).foregroundStyle(P.text); H2(title) }
                if let d = b.damageCheck { Txt(L(d.summary_ar, d.summary_en)); ForEach(d.new_damage.indices, id: \.self) { mark(d.new_damage[$0]) } } else { Muted(L("بيقارن صور الاستلام والتسليم وبيحكيلك إذا في خدش أو ضربة جديدة. نصيحة بس، وما بينخصم إشي منه.", "Compares pick-up and return photos and points out new scratches or dents. Advice only; nothing is charged from it."), 14) }
                pairs; ErrorBox(task.error)
                if b.canDamageCheck { Btn(b.damageCheck != nil ? L("افحص مرة ثانية", "Check again") : L("افحص الآن", "Check now"), icon: "sparkles", kind: b.damageCheck != nil ? .ghost : .primary, busy: task.busy != nil) { task.run { let r: BookingBox = try await session.api.post("/v1/bookings/\(b.id)/damage-check"); update(r.booking) } } }
            }
        }
    }
    private func mark(_ x: Damage) -> some View {
        let big = x.severity == "major"; let mid = x.severity == "moderate"; let word = big ? L("كبير", "Major") : mid ? L("متوسط", "Moderate") : L("خفيف", "Minor")
        return HStack(alignment: .top, spacing: 10) { Txt(word, 12, .bold, big || mid ? P.card : P.text).padding(.horizontal, 10).padding(.vertical, 3).background(big ? P.danger : mid ? P.gold : P.chip, in: Capsule()); VStack(alignment: .leading) { Txt(x.area, 15, .bold); Muted(L(x.description_ar, x.description_en)) } }
    }
    private func shot(_ url: String, _ label: String) -> some View { Color.clear.frame(width: 84, height: 64).overlay { AsyncImage(url: URL(string: url)) { $0.resizable().scaledToFill() } placeholder: { P.chip } }.clipShape(RoundedRectangle(cornerRadius: 10)).accessibilityElement(children: .ignore).accessibilityLabel(label) }
    @ViewBuilder private var pairs: some View {
        if let before = b.inspections.first(where: { $0.phase == "checkin" }), let after = b.inspections.last(where: { $0.phase == "checkout" }) {
            ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 10) { ForEach(0..<min(4, before.photos.count), id: \.self) { i in
                VStack(spacing: 4) { HStack(spacing: 4) { shot(before.photos[i].url, L("صورة الاستلام", "Pick-up photo")); if i < after.photos.count { shot(after.photos[i].url, L("صورة التسليم", "Return photo")) } }; Muted(L("قبل · بعد", "Before · After"), 11) }
            } } }
        }
    }
}
