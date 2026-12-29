import SwiftUI

struct TripsScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @EnvironmentObject private var tabs: Tabs
    @State private var side = "guest"; @State private var trips: [Booking]?; @State private var problem: String?
    var body: some View {
        if session.me == nil { SignInFirst(title: S.trips(), text: L("حجوزاتك ومواعيد الاستلام والعقود كلها بمكان واحد.", "Your bookings, pick-up times and agreements in one place."), type: "van") } else {
            Page {
                H1(S.trips()); HStack { Chip(S.asRenter(), on: side == "guest") { side = "guest" }; Chip(S.asHost(), on: side == "host") { side = "host" } }; ErrorBox(problem)
                if let trips { if trips.isEmpty { EmptyNote(S.noTrips()); Btn(S.explore()) { tabs.at = 0 } }; ForEach(Array(trips.enumerated()), id: \.element.id) { i, b in TripTicket(b: b) { nav.go(.trip(b.id)) }.rise(i) } } else if problem == nil { Spinner() }
            }.load($trips, $problem, id: side) { let r: Items<Booking> = try await session.api.get("/v1/bookings?as=\(side)"); return r.items }
        }
    }
}
/// A trip as a boarding pass: the car, a tear line, then pick-up and return.
private struct TripTicket: View {
    let b: Booking; let action: () -> Void
    private func end(_ label: String, _ at: String, _ side: HorizontalAlignment) -> some View { VStack(alignment: side, spacing: 0) { Muted(label); Txt(shortDay(at), 15, .bold); Muted(date(at, "HH:mm"), 14) }.frame(maxWidth: .infinity, alignment: side == .leading ? .leading : .trailing) }
    private var tear: some View {
        HStack(spacing: 0) { Circle().fill(P.bg).overlay(Circle().stroke(P.line)).frame(width: 22, height: 22).offset(x: -11); Line().stroke(P.line, style: StrokeStyle(lineWidth: 1.5, dash: [6, 5])).frame(height: 1.5); Circle().fill(P.bg).overlay(Circle().stroke(P.line)).frame(width: 22, height: 22).offset(x: 11) }
    }
    var body: some View {
        Button(action: action) {
            VStack(spacing: 0) {
                CarHero(car: b.car, height: 184).overlay(alignment: .topLeading) { StatusPill(b.status).background(P.card, in: Capsule()).padding(12) }
                HStack { VStack(alignment: .leading, spacing: 0) { Txt(b.car.title, 18, .heavy).lineLimit(1); Muted(b.other.name, 14) }; Spacer(); Txt(money(b.price.total), 20, .heavy) }.padding(.horizontal, 18).padding(.top, 16).padding(.bottom, 8)
                tear
                HStack(spacing: 12) { end(S.pickup(), b.startAt, .leading); Image(systemName: "arrow.forward").foregroundStyle(P.primary); end(L("التسليم", "Return"), b.endAt, .trailing) }.padding(.horizontal, 18).padding(.top, 6).padding(.bottom, 18)
            }.panel()
        }.buttonStyle(Press()).accessibilityIdentifier("trip-\(b.status)")
    }
}
private struct Line: SwiftUI.Shape { func path(in r: CGRect) -> Path { Path { $0.move(to: CGPoint(x: 0, y: r.midY)); $0.addLine(to: CGPoint(x: r.width, y: r.midY)) } } }

struct TripScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @Environment(\.openURL) private var openURL
    @StateObject private var task = Runner()
    @State private var locator = Locator()
    @State private var trip: Booking?; @State private var problem: String?; @State private var contract: Contract?; @State private var signature = ""; @State private var sos = false; @State private var told = false; @State private var cancelling = false
    @State private var payKey = UUID().uuidString // the same key on a retry, so the card is charged once
    private var path: String { "/v1/bookings/\(id)" }
    var body: some View {
        LoadedPage(title: trip?.car.title ?? "", data: trip, problem: problem) { b in
            Group { TripHero(b: b); person(b); shortcuts(b); help; next(b); ErrorBox(task.error); decide(b) }
            if b.role == "guest", b.status == "approved", let contract { agreement(b, contract) }
            Group { SharePanel(b: b) { trip = $0 }; DamagePanel(b: b) { trip = $0 } }
            ChangePanel(b: b) { trip = $0 }; DriversPanel(b: b) { trip = $0 }; ChargesPanel(b: b) { trip = $0 }
            Fold(title: L("الفاتورة", "Receipt"), icon: "doc.text") { PriceCard(b: b) }
            if !b.inspections.isEmpty { Fold(title: L("صور الاستلام والتسليم", "Pick-up and return photos"), icon: "photo.on.rectangle") { inspections(b) } }
            if ["pending", "approved", "confirmed"].contains(b.status) { Btn(S.cancelTrip(), icon: "xmark.circle", kind: .ghost, busy: task.busy == "cancel") { cancelling = true } }
        }
        .load($trip, $problem, id: id) { let r: BookingBox = try await session.api.get(path); return r.booking }
        .task(id: trip?.status) { if trip?.status == "approved", trip?.role == "guest" { do { contract = try await session.api.get("\(path)/contract") } catch { if !Task.isCancelled { task.error = error.localizedDescription } } } }
        .confirmationDialog(L("متأكد؟ المبلغ المسترد حسب سياسة الإلغاء.", "Are you sure? Refund follows the cancellation policy."), isPresented: $cancelling, titleVisibility: .visible) { Button(S.cancelTrip(), role: .destructive) { act("cancel", "/cancel") } }
        .alert("🚨 \(S.emergency())", isPresented: $told) { Button("911") { call("911") }; Button("OK", role: .cancel) {} }
    }
    private func call(_ number: String) { if let u = URL(string: "tel:\(number)") { openURL(u) } }
    private func act(_ name: String, _ sub: String, _ body: Json = [:]) { task.run(name) { let r: BookingBox = try await session.api.post(path + sub, body); trip = r.booking } }
    private func report(_ kind: String) { task.run("sos") { let p = await locator.position(); try await session.api.call("POST", "\(path)/incident", ["kind": kind, "lat": p?.latitude, "lng": p?.longitude]); sos = false; told = true } }
    private func pay(_ b: Booking, _ c: Contract) {
        task.run("pay") {
            if canAuthenticate(), !(await authenticate("\(S.pay()) \(money(b.price.total))")) { throw ApiError(status: 0, message: L("لم يتم التأكيد", "Not confirmed")) }
            let r: BookingBox = try await session.api.post("\(path)/pay", ["signature": signature.trimmingCharacters(in: .whitespaces), "contractHash": c.hash, "acceptTerms": true], headers: ["Idempotency-Key": payKey]); trip = r.booking
        }
    }
    private func person(_ b: Booking) -> some View {
        Button { nav.go(.user(b.other.id)) } label: { HStack(spacing: 12) { Initial(name: b.other.name, size: 46); VStack(alignment: .leading, spacing: 0) { Muted(b.role == "host" ? S.asRenter() : S.hostedBy(), 12); HStack(spacing: 6) { Txt(b.other.name, 17, .bold); if b.other.verified { Image(systemName: "checkmark.seal.fill").foregroundStyle(P.primary).accessibilityLabel(S.verified()) } } }; Spacer(); Muted("#\(b.id.prefix(8))", 12) } }.buttonStyle(Press())
    }
    private func upcoming(_ b: Booking) -> Bool { b.status == "confirmed" || b.status == "active" }
    @ViewBuilder private func shortcuts(_ b: Booking) -> some View {
        if !["cancelled", "declined", "expired"].contains(b.status) {
            HStack(alignment: .top, spacing: 4) {
                Quick(icon: "bubble.left.and.bubble.right.fill", label: S.chat()) { nav.go(.chat(id)) }
                if let p = b.other.phone { Quick(icon: "phone.fill", label: L("اتصال", "Call")) { call(p) } }
                if upcoming(b), b.deliveryAddress == nil, let p = b.pickup { Quick(icon: "location.fill", label: L("الاتجاهات", "Directions")) { if let u = URL(string: "https://maps.apple.com/?daddr=\(p.lat),\(p.lng)") { openURL(u) } } }
                if upcoming(b) { Quick(icon: "exclamationmark.triangle.fill", label: "SOS", danger: true) { sos.toggle() } }
            }
        }
    }
    @ViewBuilder private var help: some View {
        if sos { Card(color: P.dangerSoft) { Txt(S.emergency(), 15, .bold); Flow { ForEach(["sos", "accident", "breakdown", "theft"], id: \.self) { k in Chip(k == "sos" ? "SOS" : S.get(k)()) { report(k) } } }; Btn("911", icon: "phone.fill", kind: .danger) { call("911") } } }
    }
    @ViewBuilder private func next(_ b: Booking) -> some View {
        if b.role == "guest", b.status == "pending" { NextStep(icon: "hourglass", title: L("بانتظار رد المالك", "Waiting for the owner"), text: L("عادة بيرد خلال ساعات. ما رح ينخصم إشي هلأ.", "Owners usually reply within hours. You have not been charged.")) }
        else if b.role == "guest", b.status == "approved" { NextStep(icon: "signature", title: L("آخر خطوة: وقّع وادفع", "Last step: sign and pay"), text: L("المالك وافق. وقّع العقد تحت وادفع لتأكيد الحجز.", "The owner said yes. Sign the contract below and pay to confirm.")) }
        else if b.status == "confirmed" { NextStep(icon: "camera.fill", title: L("جاهز للاستلام", "Ready for pick-up"), text: L("صوّر السيارة من 4 جهات عند الاستلام، بتحميك وبتحمي المالك.", "Photograph the car from 4 sides at pick-up. It protects you both."), button: S.checkin()) { nav.go(.inspection(id, "checkin")) } }
        else if b.status == "active" { NextStep(icon: "flag.fill", title: L("رحلة سعيدة", "Enjoy the drive"), text: L("لما ترجع السيارة، صوّرها وسلّمها من هون.", "When the car is back, photograph it and check out here."), button: S.checkout()) { nav.go(.inspection(id, "checkout")) } }
        else if b.canReview { NextStep(icon: "star.fill", title: L("كيف كانت الرحلة؟", "How was the trip?"), text: L("تقييمك بيساعد الكل يختار صح.", "Your review helps everyone choose well."), button: S.leaveReview()) { nav.go(.review(id)) } }
    }
    @ViewBuilder private func decide(_ b: Booking) -> some View {
        if b.status == "pending" {
            if b.role == "host" {
                if let r = b.risk { Card(color: r.score >= 50 ? P.goldSoft : P.primarySoft) { Txt("\(L("مؤشر الثقة", "Trust check")): \(100 - r.score)/100", 15, .bold); if !r.flags.isEmpty { Muted(r.flags.joined(separator: " · ")) } } }
                HStack { Btn(S.accept(), icon: "checkmark", busy: task.busy == "yes") { act("yes", "/respond", ["accept": true]) }; Btn(S.decline(), kind: .ghost, busy: task.busy == "no") { act("no", "/respond", ["accept": false]) } }
            }
        }
    }
    private func agreement(_ b: Booking, _ c: Contract) -> some View {
        Card {
            H2(S.contract()); ScrollView { Text(verbatim: c.text.replacingOccurrences(of: ": ", with: ":\u{200E} ")).font(.system(size: 12, design: .monospaced)).foregroundStyle(P.text).frame(maxWidth: .infinity, alignment: .leading).padding(10).environment(\.layoutDirection, .leftToRight) }.frame(maxHeight: 230).background(P.chip, in: RoundedRectangle(cornerRadius: 12)); Muted("SHA-256: \(c.hash.prefix(24))…", 11)
            Field(label: S.signature(), text: $signature, hint: S.signHint(), placeholder: session.me?.user.name ?? "", content: .name, caps: .words, limit: 80)
            Pair(S.total(), money(b.price.total), bold: true); Muted("+ \(S.deposit()) \(money(b.price.deposit)) (\(S.depositHint()))", 12)
            Btn("\(S.pay()) · \(money(b.price.total))", icon: "lock.fill", busy: task.busy == "pay") { pay(b, c) }.disabled(signature.trimmingCharacters(in: .whitespaces).count < 2)
        }
    }
    private func inspections(_ b: Booking) -> some View {
        ForEach(b.inspections, id: \.chain_hash) { i in
            VStack(alignment: .leading, spacing: 8) {
                HStack { Txt(i.phase == "checkin" ? S.checkin() : S.checkout(), 15, .bold); Spacer(); Muted(date(i.created_at), 12) }; Muted("\(S.odometer()): \(i.odometer ?? 0) · \(S.fuelLevel()): \(i.fuel_level ?? 0)%")
                ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 6) { ForEach(i.photos, id: \.url) { p in AsyncImage(url: URL(string: p.url)) { $0.resizable().scaledToFill() } placeholder: { P.chip }.frame(width: 90, height: 70).clipShape(RoundedRectangle(cornerRadius: 8)) } } }
                Muted("🔐 \(i.chain_hash.prefix(20))…", 11)
            }
        }
    }
}
private struct PriceCard: View {
    let b: Booking
    var body: some View {
        let p = b.price
        VStack(alignment: .leading, spacing: 10) {
            Group { Pair("\(money(p.subtotal / Double(max(1, b.days)))) × \(b.days)", money(p.subtotal)); if p.discount > 0 { Pair(S.discount(), "-\(money(p.discount))") }; Pair(S.serviceFee(), money(p.serviceFee)); Pair("\(S.insuranceFee()) (\(S.get(p.insurancePlan)()))", money(p.insuranceFee)); if p.deliveryFee > 0 { Pair(S.deliveryFee(), money(p.deliveryFee)) } }
            Group { ForEach(p.extras, id: \.key) { Pair($0.label.text, money($0.amount)) }; if p.promoDiscount > 0 { Pair(p.promoCode ?? "", "-\(money(p.promoDiscount))") }; if p.creditUsed > 0 { Pair(L("رصيد", "Credit"), "-\(money(p.creditUsed))") } }
            Divider(); Pair(S.total(), money(p.total), bold: true); if b.role == "host" { Pair(L("أرباحك الصافية", "You earn"), money(b.hostEarns), bold: true) }; if let r = b.refundAmount { Pair(S.refund(), money(r)) }
            if b.contractSigned { Muted("✍️ \(S.contract()) · \((b.contractHash ?? "").prefix(16))…", 11) }
        }
    }
}

// ---------------- Trip changes, drivers and after-trip charges ----------------
private struct ChangePanel: View {
    let b: Booking; let update: (Booking) -> Void
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var open = false; @State private var days = 0; @State private var preview: ChangePreview?; @State private var problem: String?
    private var path: String { "/v1/bookings/\(b.id)/changes" }
    private var end: String { iso(parse(b.startAt).addingTimeInterval(Double(days) * 86400)) }
    private func diff(_ d: Double) -> String { d > 0 ? "+\(money(d))" : d < 0 ? L("يرجعلك \(money(-d))", "\(money(-d)) back") : L("بدون فرق", "No difference") }
    private func answer(_ c: Change, _ yes: Bool) { task.run(yes ? "yes" : "no") { let r: BookingBox = try await session.api.post("\(path)/\(c.id)/respond", ["accept": yes]); update(r.booking) } }
    var body: some View {
        if let c = b.changes.first(where: { $0.status == "pending" }) {
            Card(color: P.goldSoft) {
                H2(L("طلب تعديل الرحلة", "Trip change request")); Txt("\(date(c.newStart))\n\(date(c.newEnd))"); Txt(b.role == "host" ? money(c.newTotal) : diff(c.diff), 15, .bold)
                if b.role == "host" { HStack { Btn(L("موافقة", "Approve"), icon: "checkmark", small: true, busy: task.busy == "yes") { answer(c, true) }; Btn(L("رفض", "Decline"), kind: .ghost, small: true, busy: task.busy == "no") { answer(c, false) } } } else { Muted(L("بانتظار موافقة المالك. ما بينخصم إشي قبل الموافقة.", "Waiting for the owner. Nothing is charged until they approve.")) }
                ErrorBox(task.error)
            }
        } else if b.role == "guest", b.status == "confirmed" || b.status == "active" {
            if open { form } else { Btn(L("تمديد أو تقصير الرحلة", "Extend or shorten the trip"), icon: "calendar", kind: .ghost) { days = b.days; open = true } }
        }
    }
    private var form: some View {
        Card {
            H2(L("تمديد أو تقصير الرحلة", "Extend or shorten the trip")); DayStepper(days: $days); Muted("\(L("التسليم الجديد", "New return")): \(date(end))"); if let preview { Pair(L("الفرق", "Difference"), diff(preview.diff), bold: true) }
            if b.status == "active", days < b.days { Muted(L("التسليم بدري خلال الرحلة مسموح بس بدون استرداد.", "Returning early during a trip is allowed but not refunded.")) }
            ErrorBox(problem ?? task.error)
            HStack { Btn(L("إرسال للمالك", "Send to the owner"), small: true, busy: task.busy != nil) { task.run { let r: BookingBox = try await session.api.post(path, ["end": end]); update(r.booking); open = false } }.disabled(preview == nil); Btn(L("إغلاق", "Close"), kind: .ghost, small: true) { open = false } }
        }.task(id: days) { preview = nil; problem = nil; guard days != b.days else { return }; do { preview = try await session.api.post("\(path)/preview", ["end": end]) } catch { if !Task.isCancelled { problem = error.localizedDescription } } }
    }
}
private struct DriversPanel: View {
    let b: Booking; let update: (Booking) -> Void
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var open = false; @State private var email = ""
    private var edit: Bool { b.role == "guest" && ["approved", "confirmed", "active"].contains(b.status) }
    private func say(_ s: String) -> String { s == "accepted" ? L("موثّق ومسموح", "Approved to drive") : s == "declined" ? L("رفض", "Declined") : L("بانتظار موافقته", "Invited") }
    var body: some View {
        if edit || !b.drivers.isEmpty {
            Card {
                HStack { H2(L("سائقين إضافيين", "Additional drivers")); Spacer(); if edit, !open { Btn(L("إضافة", "Add"), icon: "person.badge.plus", kind: .ghost, small: true) { open = true } } }
                ForEach(b.drivers) { d in HStack { VStack(alignment: .leading) { Txt(d.name, 15, .semibold); Txt(say(d.status), 12, .regular, d.status == "accepted" ? P.primary : P.muted) }; Spacer(); if edit { Button { task.run { let r: BookingBox = try await session.api.remove("/v1/bookings/\(b.id)/drivers/\(d.id)"); update(r.booking) } } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(P.muted).frame(width: 44, height: 44) }.accessibilityLabel(L("حذف \(d.name)", "Remove \(d.name)")) } } }
                if b.drivers.isEmpty { Muted(L("مجاني، لحد 3 سائقين. لازم يكون حسابهم موثّق.", "Free, up to 3. Each needs a verified account.")) }
                if open { Field(label: L("إيميل السائق على مشوار", "Driver's Mishwar email"), text: $email, keyboard: .emailAddress, caps: .never); Btn(L("إرسال دعوة", "Send invite"), small: true, busy: task.busy != nil) { task.run { let r: BookingBox = try await session.api.post("/v1/bookings/\(b.id)/drivers", ["email": email.trimmingCharacters(in: .whitespaces)]); update(r.booking); email = ""; open = false } }.disabled(!email.contains("@")) }
                ErrorBox(task.error)
            }
        }
    }
}
private struct ChargesPanel: View {
    let b: Booking; let update: (Booking) -> Void
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var hints: [Charge] = []; @State private var disputing: String?; @State private var reason = ""; @State private var adding = false; @State private var kind = "cleaning"; @State private var amount = ""; @State private var note = ""
    private static let kinds = ["extra_km", "fuel", "late", "cleaning", "fine", "other"]
    private var host: Bool { b.role == "host" }
    private var path: String { "/v1/bookings/\(b.id)/charges" }
    private func name(_ k: String) -> String { switch k { case "extra_km": return L("كيلومترات زايدة", "Extra kilometres"); case "fuel": return L("وقود", "Fuel"); case "late": return L("تأخير", "Late return"); case "cleaning": return L("تنظيف", "Cleaning"); case "fine": return L("مخالفة مرورية", "Traffic fine"); default: return L("غير ذلك", "Other") } }
    private func state(_ s: String) -> String { switch s { case "pending": return L("بانتظار المستأجر", "Waiting for renter"); case "paid": return L("مدفوعة", "Paid"); case "disputed": return L("قيد المراجعة", "Under review"); default: return L("ملغاة", "Cancelled") } }
    private func post(_ name: String, _ sub: String, _ body: Json = [:], then: @escaping () -> Void = {}) { task.run(name) { let r: BookingBox = try await session.api.post(path + sub, body); update(r.booking); then() } }
    var body: some View {
        if b.status == "completed", host || !b.charges.isEmpty {
            Card {
                H2(L("رسوم بعد الرحلة", "After-trip charges")); ForEach(b.charges, id: \.id) { row($0); Divider() }
                if host { owner } else { Muted(L("ما بينخصم إشي بدون موافقتك أو قرار فريق المراجعة.", "Nothing is charged without your approval or a reviewer's decision."), 12) }
                ErrorBox(task.error)
            }.task(id: b.charges.count) { if host, let r: ChargeList = try? await session.api.get(path) { hints = r.suggestions } } // suggestions are optional
        }
    }
    @ViewBuilder private func row(_ x: Charge) -> some View {
        Pair(name(x.kind), money(x.amount), bold: true); Muted("\(x.note ?? "") · \(state(x.status))"); if let d = x.disputeReason { Txt("\(L("الاعتراض", "Dispute")): \(d)", 13) }
        if !host, x.status == "pending" {
            HStack { Btn(L("دفع", "Pay"), small: true, busy: task.busy == x.id) { post(x.id, "/\(x.id)/pay") }; Btn(L("اعتراض", "Dispute"), kind: .ghost, small: true) { disputing = x.id } }
            if disputing == x.id { Field(label: L("ليش بتعترض؟", "Why do you disagree?"), text: $reason, lines: 2, limit: 600); Btn(L("إرسال الاعتراض", "Send dispute"), small: true, busy: task.busy == "dispute") { post("dispute", "/\(x.id)/dispute", ["reason": reason]) { disputing = nil } }.disabled(reason.count < 5) }
        }
        if host, x.status == "pending" || x.status == "disputed" { Btn(L("سحب الطلب", "Withdraw"), kind: .ghost, small: true) { post("w", "/\(x.id)/withdraw") } }
    }
    @ViewBuilder private var owner: some View {
        ForEach(hints, id: \.kind) { s in HStack { VStack(alignment: .leading) { Txt("\(name(s.kind)) · \(money(s.amount))", 15, .bold); Muted(s.note ?? "", 12) }; Spacer(); Btn(L("طلب", "Request"), small: true, busy: task.busy == s.kind) { post(s.kind, "", ["kind": s.kind, "amount": s.amount, "note": s.note]) } }.padding(10).background(P.goldSoft, in: RoundedRectangle(cornerRadius: 12)) }
        if adding {
            Choice(label: "", values: Self.kinds, value: $kind, name: name); Field(label: L("المبلغ (د.أ)", "Amount (JOD)"), text: $amount, keyboard: .decimalPad); Field(label: L("السبب", "Reason"), text: $note, limit: 400)
            Btn(L("إرسال للمستأجر", "Send to renter"), small: true, busy: task.busy == "add") { post("add", "", ["kind": kind, "amount": decimal(amount), "note": note]) { adding = false; amount = ""; note = "" } }.disabled((decimal(amount) ?? 0) <= 0 || note.count < 3)
        } else { Btn(L("إضافة رسوم", "Add a charge"), icon: "plus", kind: .ghost, small: true) { adding = true } }
    }
}
/// Reads a typed number, also with Arabic digits or a comma.
func decimal(_ s: String) -> Double? {
    let digits = s.trimmingCharacters(in: .whitespaces).map { c -> Character in if let n = c.wholeNumberValue, !c.isASCII { return Character(String(n)) }; return c == "," || c == "٫" ? "." : c }
    return Double(String(digits))
}

// ---------------- Chat ----------------
struct ChatScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var chat: Chat?; @State private var items: [Message] = []; @State private var text = ""; @State private var warn = false; @State private var reporting: Message?
    private var path: String { "/v1/bookings/\(id)/messages" }
    var body: some View {
        VStack(spacing: 0) {
            if warn || chat?.contactsUnlocked == false { Txt(S.chatLocked(), 13).frame(maxWidth: .infinity, alignment: .leading).padding(10).background(P.goldSoft) }
            ScrollView { LazyVStack(spacing: 8) { ForEach(items) { bubble($0) } }.padding(14) }.defaultScrollAnchor(.bottom)
            ErrorBox(task.error).padding(.horizontal, 12)
            Composer(text: $text, hint: S.typeMessage(), limit: 1000) { let said = text; task.run { let r: Sent = try await session.api.post(path, ["body": said]); text = ""; warn = r.filtered; items.append(r.message) } }
        }.background(P.bg).navigationTitle(S.chat()).navigationBarTitleDisplayMode(.inline)
            .task { while !Task.isCancelled { if let c: Chat = try? await session.api.get(path) { chat = c; items = c.items }; try? await Task.sleep(for: .seconds(8)) } }
            .sheet(item: $reporting) { ReportSheet(type: "message", id: $0.id) {} }
    }
    private func bubble(_ m: Message) -> some View {
        VStack(alignment: .leading) { Txt(m.body, 15, .regular, m.mine ? P.onPrimary : P.text); Txt(date(m.created_at, "HH:mm"), 10, .regular, m.mine ? P.onPrimary.opacity(0.75) : P.muted) }.padding(12).background(m.mine ? P.primary : P.card, in: RoundedRectangle(cornerRadius: 20))
            .contextMenu { if !m.mine { Button(S.report(), systemImage: "flag") { reporting = m } } }.frame(maxWidth: .infinity, alignment: m.mine ? .trailing : .leading)
    }
}
struct Composer: View {
    @Binding var text: String; let hint: String; let limit: Int; let send: () -> Void
    var body: some View {
        HStack(alignment: .bottom) {
            TextField(hint, text: $text, axis: .vertical).lineLimit(1...4).padding(.horizontal, 14).padding(.vertical, 11).background(P.chip, in: RoundedRectangle(cornerRadius: 20)).onChange(of: text) { _, n in if n.count > limit { text = String(n.prefix(limit)) } }
            Button(action: send) { Image(systemName: "arrow.up").font(.system(size: 18, weight: .bold)).foregroundStyle(P.onPrimary).frame(width: 44, height: 44).background(P.primary, in: Circle()) }.disabled(text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty).accessibilityLabel(S.send())
        }.padding(10).background(P.card)
    }
}

// ---------------- Pick-up and return photos, and reviews ----------------
struct InspectionScreen: View {
    let id: String; let phase: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var locator = Locator()
    @State private var photos: [Data] = []; @State private var camera = false; @State private var km = ""; @State private var fuel = "100"; @State private var notes = ""
    private var names: [String] { Lang.current == "ar" ? ["أمام", "خلف", "يمين", "يسار", "العداد", "الداخل"] : ["Front", "Back", "Right", "Left", "Dashboard", "Interior"] }
    private func name(_ i: Int) -> String { i < names.count ? names[i] : "#\(i + 1)" }
    var body: some View {
        Page(title: phase == "checkin" ? S.checkin() : S.checkout()) {
            Card(color: P.primarySoft) { Txt("🛡️ \(S.inspectionHint())") }
            Flow(gap: 10) { ForEach(Array(photos.enumerated()), id: \.offset) { i, p in PhotoBox(label: name(i), photo: p) { photos.remove(at: i) }.frame(photo: 104, 88) }; if photos.count < 12 { PhotoBox(label: name(photos.count), photo: nil) { camera = true }.frame(photo: 104, 88) } }
            Muted("\(photos.count)/4+ · \(L("اضغط على صورة لحذفها", "Tap a photo to remove it"))")
            Field(label: S.odometer(), text: $km, keyboard: .numberPad, limit: 7); Field(label: S.fuelLevel(), text: $fuel, keyboard: .numberPad, limit: 3); Field(label: S.notes(), text: $notes, placeholder: L("خدش صغير على الباب الخلفي…", "Small scratch on rear door…"), lines: 3, limit: 600); ErrorBox(task.error)
            Btn(S.submit(), icon: "checkmark", busy: task.busy != nil, action: submit).disabled(photos.count < 4 || decimal(km) == nil || decimal(fuel) == nil)
        }.fullScreenCover(isPresented: $camera) { Camera { if let d = prepare($0) { photos.append(d) } }.ignoresSafeArea() }
    }
    private func submit() {
        task.run {
            var f = ["phase": phase, "odometer": String(Int(decimal(km) ?? 0)), "fuelLevel": String(Int(decimal(fuel) ?? 0))]; if !notes.isEmpty { f["notes"] = notes }
            if let p = await locator.position() { f["lat"] = "\(p.latitude)"; f["lng"] = "\(p.longitude)" }
            try await session.api.upload("/v1/bookings/\(id)/inspection", f, photos.map { ("photos", $0) }); nav.back()
        }
    }
}
struct ReviewScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var trip: Booking?; @State private var problem: String?; @State private var rating = 5; @State private var scores: [String: Int] = [:]; @State private var comment = ""
    var body: some View {
        LoadedPage(title: S.leaveReview(), data: trip, problem: problem) { b in
            let keys = b.role == "guest" ? ["cleanliness", "accuracy", "communication", "punctuality"] : ["care", "punctuality", "communication", "rules"]
            Card { RatingInput(label: "⭐", value: $rating) }; Card { ForEach(keys, id: \.self) { k in RatingInput(label: S.get(k == "rules" ? "rulesScore" : k)(), value: Binding(get: { scores[k] ?? 5 }, set: { scores[k] = $0 })) } }
            Field(label: S.comment(), text: $comment, lines: 3, limit: 1000); Muted("🙈 \(S.reviewHidden())"); ErrorBox(task.error)
            Btn(S.submit(), icon: "star.fill", busy: task.busy != nil) { task.run { let all = Dictionary(uniqueKeysWithValues: keys.map { ($0, scores[$0] ?? 5) }); try await session.api.call("POST", "/v1/bookings/\(id)/review", ["rating": rating, "scores": all, "comment": comment.isEmpty ? nil : comment]); nav.back() } }
        }.load($trip, $problem, id: id) { let r: BookingBox = try await session.api.get("/v1/bookings/\(id)"); return r.booking }
    }
}
