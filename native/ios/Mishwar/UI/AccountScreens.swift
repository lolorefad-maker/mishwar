import AuthenticationServices
import CryptoKit
import SwiftUI

struct AuthScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @Environment(\.colorScheme) private var scheme
    @StateObject private var task = Runner()
    @State private var creating = false; @State private var name = ""; @State private var email = ""; @State private var password = ""; @State private var invite = ""; @State private var terms = false; @State private var mfa: String?; @State private var code = ""; @State private var nonce = ""
    private func finish(_ t: Tokens) async { if t.mfaRequired == true { mfa = t.mfaToken } else { await session.signIn(t); nav.back() } }
    var body: some View {
        if let mfa {
            Page(title: S.twoFactor()) {
                Field(label: S.mfaCode(), text: $code, keyboard: .numberPad, content: .oneTimeCode, limit: 6); ErrorBox(task.error)
                Btn(S.verify(), busy: task.busy != nil) { task.run { await finish(try await session.api.post("/v1/auth/mfa", ["mfaToken": mfa, "code": code])) } }.disabled(code.count != 6)
            }
        } else { form }
    }
    private var form: some View {
        Page(title: creating ? S.signUp() : S.signIn()) {
            Muted(S.tagline(), 15); apple
            if creating { Field(label: S.name(), text: $name, content: .name, caps: .words, limit: 80) }
            Field(label: S.email(), text: $email, keyboard: .emailAddress, content: .username, caps: .never); Field(label: S.password(), text: $password, hint: creating ? S.passwordHint() : nil, content: creating ? .newPassword : .password, secure: true, caps: .never, limit: 128)
            if creating { Field(label: L("كود دعوة (اختياري)", "Invite code (optional)"), text: $invite, caps: .characters, limit: 12); Switcher(label: S.acceptTerms(), on: $terms); Button { nav.go(.legal) } label: { Txt(S.terms(), 14, .semibold, P.primary) } }
            ErrorBox(task.error)
            Btn(creating ? S.signUp() : S.signIn(), busy: task.busy != nil, action: submit).disabled(email.isEmpty || password.isEmpty || (creating && (!terms || name.count < 2)))
            Button { creating.toggle(); task.error = nil } label: { Txt("\(creating ? S.haveAccount() : S.noAccount()) \(creating ? S.signIn() : S.signUp())", 15, .semibold, P.primary).frame(maxWidth: .infinity).padding(10) }
        }
    }
    private func submit() {
        task.run {
            let mail = email.trimmingCharacters(in: .whitespaces)
            if creating { await finish(try await session.api.post("/v1/auth/register", ["name": name, "email": mail, "password": password, "lang": Lang.current, "acceptTerms": terms, "referralCode": invite.isEmpty ? nil : invite])) } else { await finish(try await session.api.post("/v1/auth/login", ["email": mail, "password": password])) }
        }
    }
    /// The server checks Apple's signature and that this nonce was used, so a stolen token cannot be replayed.
    private var apple: some View {
        SignInWithAppleButton(creating ? .signUp : .signIn) { r in
            nonce = UUID().uuidString; r.requestedScopes = [.fullName, .email]; r.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        } onCompletion: { result in
            switch result {
            case .failure(let e): if (e as? ASAuthorizationError)?.code != .canceled { task.error = e.localizedDescription }
            case .success(let a):
                guard let c = a.credential as? ASAuthorizationAppleIDCredential, let data = c.identityToken, let token = String(data: data, encoding: .utf8) else { return }
                let full = [c.fullName?.givenName, c.fullName?.familyName].compactMap { $0 }.joined(separator: " ")
                task.run { await finish(try await session.api.post("/v1/auth/apple", ["identityToken": token, "nonce": nonce, "fullName": full.isEmpty ? nil : full])) }
            }
        }.signInWithAppleButtonStyle(scheme == .dark ? .white : .black).frame(height: 50).clipShape(RoundedRectangle(cornerRadius: 14))
    }
}

/// Says why each document is needed before opening the camera, asks only for what is necessary, and says the photos are deleted (App Store 5.1.1).
struct VerifyScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var intro = true; @State private var docs: [String: Data] = [:]; @State private var next = "idFront"; @State private var camera = false; @State private var consent = false
    @State private var dob = Calendar.current.date(byAdding: .year, value: -25, to: Date())!; @State private var issued = Calendar.current.date(byAdding: .year, value: -3, to: Date())!
    private func box(_ key: String, _ label: T) -> some View { PhotoBox(label: label(), photo: docs[key]) { next = key; camera = true }.frame(photo: nil, 120) }
    private func day(_ d: Date) -> String { let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"; return f.string(from: d) }
    var body: some View {
        if intro {
            Page(title: S.verifyTitle()) {
                Image(systemName: "checkmark.shield.fill").font(.system(size: 52)).foregroundStyle(P.primary).frame(maxWidth: .infinity); Txt(S.verifyWhy())
                Card { Txt("🪪  \(S.verifyId())"); Txt("🚗  \(S.verifyLicense())"); Txt("🙂  \(S.verifySelfie())") }; Card(color: P.primarySoft) { Txt(S.verifyPrivacy()) }
                Btn(S.`continue`(), icon: "camera.fill") { intro = false }; Btn(S.notNow(), kind: .ghost) { nav.back() }
            }
        } else {
            Page(title: S.verifyTitle()) {
                HStack(spacing: 10) { box("idFront", S.idFront); box("idBack", S.idBack) }; HStack(spacing: 10) { box("license", S.license); box("selfie", S.selfie) }
                DatePicker(S.dob(), selection: $dob, in: ...Date(), displayedComponents: .date); DatePicker(S.licenseIssued(), selection: $issued, in: ...Date(), displayedComponents: .date); Switcher(label: S.consentDocs(), on: $consent); Muted(S.verifyPrivacy(), 12); ErrorBox(task.error)
                Btn(S.submit(), icon: "checkmark.shield.fill", busy: task.busy != nil) { task.run { try await session.api.upload("/v1/users/me/kyc", ["dob": day(dob), "licenseIssued": day(issued), "consent": "true"], docs.map { ($0.key, $0.value) }); docs = [:]; await session.reload(); nav.back() } }.disabled(docs.count < 4 || !consent)
            }.fullScreenCover(isPresented: $camera) { Camera(front: next == "selfie") { docs[next] = prepare($0) }.ignoresSafeArea() }
        }
    }
}

struct ProfileScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @Environment(\.openURL) private var openURL
    @StateObject private var task = Runner()
    private var language: some View { ListItem("globe", S.language()) { session.use(lang: session.arabic ? "en" : "ar") } }
    private var terms: some View { ListItem("doc.text", S.terms()) { nav.go(.legal) } }
    var body: some View {
        Page {
            if let me = session.me { header(me); if me.user.kycStatus != "verified" { verify(me.user) }; links(me.user); Btn(S.signOut(), icon: "rectangle.portrait.and.arrow.forward", kind: .ghost, busy: task.busy != nil) { task.run { try await session.signOut() } } } else {
                H1(S.profile()); Card { Txt(S.tagline()); Btn(S.signIn()) { nav.go(.auth) } }; Card { language; Divider(); terms }
            }
            Centered("Mishwar v\(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "") · 🇯🇴")
        }
    }
    private func header(_ me: Me) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) { Initial(name: me.user.name, size: 58, back: P.primary, front: P.onPrimary); VStack(alignment: .leading) { Txt(me.user.name, 20, .heavy, .white); Txt(me.user.email ?? "", 13, .regular, .white.opacity(0.75)) } }
            HStack { VStack(alignment: .leading) { Txt("\(S.asHost()) ★ \(number(me.asHost.avg)) (\(me.asHost.count))", 13, .regular, .white); Txt("\(S.asRenter()) ★ \(number(me.asGuest.avg)) (\(me.asGuest.count))", 13, .regular, .white) }; Spacer(); Txt("⭐ \(me.user.points) \(S.points())", 13, .heavy, .white).padding(.horizontal, 12).padding(.vertical, 6).background(P.gold, in: Capsule()) }
            Badges(me.badges); Button { nav.go(.user(me.user.id)) } label: { Txt(L("ملفي العام والرد على التقييمات", "My public profile and review replies"), 13, .bold, .white).padding(.vertical, 6) }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(18).background(P.hero, in: RoundedRectangle(cornerRadius: 28))
    }
    private func verify(_ u: User) -> some View { Card(color: P.goldSoft) { Txt("\(S.verifyTitle()) — \(u.kycStatus == "pending" ? S.pending() : S.notVerified())", 15, .bold); if let n = u.kycNote { Txt(n, 13) }; if u.kycStatus != "pending" { Btn(S.verifyTitle(), icon: "person.text.rectangle") { nav.go(.verify) } } } }
    @ViewBuilder private func links(_ u: User) -> some View {
        Card { ListItem("car.fill", S.hostMode(), sub: S.becomeHost()) { nav.go(.host) }; Divider(); ListItem("plus.circle.fill", S.newCar()) { nav.go(u.kycStatus == "verified" ? .newCar : .verify) } }
        Card { ListItem("gift.fill", L("الرصيد والمكافآت", "Credit and rewards"), sub: "\(money(u.credit)) · \(L("ادعُ أصحابك", "invite friends"))") { nav.go(.rewards) }; Divider(); ListItem("heart.fill", L("المفضلة", "Favourites")) { nav.go(.favorites) } }
        Card {
            ListItem("checkmark.shield.fill", S.security(), sub: "\(S.twoFactor()): \(u.mfaEnabled ? "✓" : "—")") { nav.go(.security) }; Divider(); ListItem("lock.fill", S.privacy()) { nav.go(.privacy) }; Divider(); language; Divider()
            ListItem("questionmark.circle", S.support(), sub: "support@mishwar.jo") { if let u = URL(string: "mailto:support@mishwar.jo") { openURL(u) } }; Divider(); terms; if u.role == "admin" { Divider(); ListItem("wrench.and.screwdriver.fill", "Admin") { nav.go(.admin) } }
        }
    }
}

struct UserScreen: View {
    let id: String
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var profile: Profile?; @State private var problem: String?; @State private var version = 0; @State private var reporting = false; @State private var blocking = false; @State private var done = false; @State private var replying: String?; @State private var reply = ""
    private var mine: Bool { session.me?.user.id == id }
    var body: some View {
        LoadedPage(title: profile?.user.name ?? "", data: profile, problem: problem) { d in
            VStack(spacing: 8) { Initial(name: d.user.name, size: 84); Txt(d.user.name, 22, .heavy); Muted("\(S.member()) \(d.user.memberSince)", 15); Badges(d.badges) }.frame(maxWidth: .infinity)
            HStack { Card { Muted(S.asHost(), 12); Stars(d.asHost) }; Card { Muted(S.asRenter(), 12); Stars(d.asGuest) }; Card { Muted(S.trips(), 12); Txt("\(d.trips)", 15, .heavy) } }
            if let bio = d.user.bio { Txt(bio) }
            H2(S.reviews()); ErrorBox(task.error); ForEach(d.reviews) { r in ReviewCard(review: r, side: r.direction == "guest_to_host" ? S.asHost() : S.asRenter()); if mine, r.reply == nil { answer(r) } }
            if session.me != nil, !mine { HStack { Btn(S.report(), icon: "flag", kind: .ghost, small: true) { reporting = true }; Btn(S.block(), icon: "nosign", kind: .ghost, small: true) { blocking = true } } }
        }.load($profile, $problem, id: version) { try await session.api.get("/v1/users/\(id)") }
            .sheet(isPresented: $reporting) { ReportSheet(type: "user", id: id) { done = true } }.alert(S.done(), isPresented: $done) { Button("OK") {} }
            .confirmationDialog(L("ما رح يقدر يحجز منك أو يراسلك.", "They will not be able to book with you or message you."), isPresented: $blocking, titleVisibility: .visible) { Button(S.block(), role: .destructive) { task.run { try await session.api.call("PUT", "/v1/safety/blocks/\(id)"); done = true } } }
    }
    @ViewBuilder private func answer(_ r: Review) -> some View {
        if replying == r.id { Field(label: L("ردّك العلني", "Your public reply"), text: $reply, lines: 2, limit: 600); Btn(S.send(), small: true, busy: task.busy != nil) { task.run { try await session.api.call("POST", "/v1/bookings/reviews/\(r.id)/reply", ["reply": reply]); replying = nil; reply = ""; version += 1 } }.disabled(reply.count < 2) } else { Btn(L("ردّ", "Reply"), kind: .ghost, small: true) { replying = r.id } }
    }
}

struct InboxScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var items: [Notice]?; @State private var problem: String?; @State private var answered: Set<String> = []
    var body: some View {
        if session.me == nil { SignInFirst(title: S.notifications()) } else {
            Page {
                H1(S.notifications()); ErrorBox(problem ?? task.error)
                if let items { if items.isEmpty { EmptyNote(S.nothingHere(), icon: "bell.slash") }; ForEach(items) { row($0) } } else if problem == nil { Spinner() }
            }.load($items, $problem, id: 0) { let r: Items<Notice> = try await session.api.get("/v1/users/me/notifications"); if (session.me?.unread ?? 0) > 0 { await session.reload() }; return r.items }
        }
    }
    private func row(_ n: Notice) -> some View {
        Card(border: n.read_at == nil ? P.primary : P.line) {
            Txt(n.title, 15, .bold); Muted(n.body, 14)
            if let trip = n.data?.driverInvite { if answered.contains(n.id) { Txt("✓", 15, .bold, P.primary) } else { HStack { Btn(S.accept(), small: true) { answer(n, trip, true) }; Btn(S.decline(), kind: .ghost, small: true) { answer(n, trip, false) } } } }
            Muted(date(n.created_at), 11)
        }.onTapGesture { if let id = n.data?.bookingId { nav.go(.trip(id)) } }
    }
    private func answer(_ n: Notice, _ trip: String, _ yes: Bool) { task.run { try await session.api.call("POST", "/v1/bookings/\(trip)/drivers/respond", ["accept": yes]); answered.insert(n.id) } }
}

struct FavoritesScreen: View {
    @EnvironmentObject private var session: Session
    @State private var cars: [Car]?; @State private var problem: String?
    var body: some View { LoadedPage(title: L("المفضلة", "Favourites"), data: cars, problem: problem) { cars in if cars.isEmpty { EmptyNote(L("اضغط القلب على أي سيارة عشان تحفظها هون.", "Tap the heart on a car to keep it here."), icon: "heart") }; ForEach(cars) { CarCard(car: $0) } }.load($cars, $problem, id: 0) { let r: Items<Car> = try await session.api.get("/v1/users/me/favorites/cars"); return r.items } }
}

struct RewardsScreen: View {
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var referral: Referral?; @State private var problem: String?
    private var usable: Int { (session.me?.user.points ?? 0) / 20 * 20 }
    var body: some View {
        LoadedPage(title: L("الرصيد والمكافآت", "Credit and rewards"), data: referral, problem: problem) { r in
            Card { Muted(L("رصيدك", "Your credit")); Txt(money(session.me?.user.credit ?? 0), 32, .heavy, P.primary); Muted(L("بيغطي لحد نص سعر أي رحلة.", "Covers up to half of any trip.")) }
            Card {
                HStack { H2(L("نقاطك", "Your points")); Spacer(); Txt("\(session.me?.user.points ?? 0)", 20, .heavy, P.gold) }; Muted(L("كل دينار بتدفعه = نقطة. كل 20 نقطة = 1 د.أ. أقل تحويل 100 نقطة.", "Every JOD paid is a point. 20 points = 1 JOD. Minimum 100 points."))
                Btn(usable >= 100 ? L("حوّل \(usable) نقطة إلى \(money(Double(usable) / 20))", "Turn \(usable) points into \(money(Double(usable) / 20))") : L("لسا بدك نقاط أكثر", "Not enough points yet"), kind: .gold, busy: task.busy != nil) { task.run { try await session.api.call("POST", "/v1/users/me/points/redeem", ["points": usable]); await session.reload() } }.disabled(usable < 100); ErrorBox(task.error)
            }
            Card {
                H2(L("ادعُ أصحابك", "Invite friends")); Txt(L("صاحبك بياخذ \(r.reward) د.أ عند التسجيل، وأنت \(r.reward) د.أ بعد أول رحلة إله.", "They get \(r.reward) JOD at sign-up. You get \(r.reward) JOD after their first trip.")); Txt(r.code, 24, .heavy).textSelection(.enabled).frame(maxWidth: .infinity)
                ShareLink(item: L("جرّب مشوار لتأجير السيارات. استخدم كودي \(r.code) وبتاخذ \(r.reward) د.أ رصيد.", "Try Mishwar car sharing. Use my code \(r.code) for \(r.reward) JOD credit.")) { Label(L("مشاركة الكود", "Share code"), systemImage: "square.and.arrow.up").font(.system(size: 16, weight: .bold)).foregroundStyle(P.onPrimary).frame(maxWidth: .infinity, minHeight: 52).background(P.primary, in: RoundedRectangle(cornerRadius: 14)) }
                Centered(L("سجّلوا \(r.joined) · كملوا رحلة \(r.rewarded)", "\(r.joined) joined · \(r.rewarded) finished a trip"))
            }
        }.load($referral, $problem, id: 0) { try await session.api.get("/v1/users/me/referral") }
    }
}

struct SecurityScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var setup: MfaSetup?; @State private var code = ""; @State private var current = ""; @State private var next = ""; @State private var asking = false
    private func lock(_ on: Bool) { task.run { if !on { session.use(appLock: false) } else if !canAuthenticate() { throw ApiError(status: 0, message: L("فعّل رمز الدخول أو Face ID من إعدادات الآيفون أولاً.", "Set up a passcode or Face ID in iPhone Settings first.")) } else if await authenticate(S.appLock()) { session.use(appLock: true) } } }
    var body: some View {
        Page(title: S.security()) {
            Card { Switcher(label: S.appLock(), on: Binding(get: { session.appLock }, set: { lock($0) })) }; ErrorBox(task.error); twoFactor
            if session.me?.user.hasPassword != false {
                Card {
                    H2(S.changePassword()); Field(label: L("كلمة السر الحالية", "Current password"), text: $current, content: .password, secure: true, caps: .never); Field(label: L("كلمة السر الجديدة", "New password"), text: $next, hint: S.passwordHint(), content: .newPassword, secure: true, caps: .never)
                    Btn(S.save(), busy: task.busy == "pw") { task.run("pw") { try await session.api.call("POST", "/v1/auth/password", ["current": current, "next": next]); try await session.signOut(); nav.path = [.auth] } }.disabled(next.isEmpty); Muted(L("بعد التغيير بتسجّل دخول من جديد على كل الأجهزة.", "You will sign in again on every device after changing it."), 12)
                }
            }
            Btn(S.logoutAll(), icon: "rectangle.portrait.and.arrow.forward", kind: .danger) { asking = true }
        }.confirmationDialog(S.logoutAll(), isPresented: $asking, titleVisibility: .visible) { Button(S.signOut(), role: .destructive) { task.run { try await session.signOut(everywhere: true); nav.path = [] } } }
    }
    private var codeField: some View { Field(label: S.mfaCode(), text: $code, keyboard: .numberPad, content: .oneTimeCode, limit: 6) }
    private var twoFactor: some View {
        Card {
            H2("🔐 \(S.twoFactor())"); Muted(L("حتى لو حدا عرف كلمة السر، ما بيقدر يدخل بدون الرمز من جوالك.", "Even if someone learns your password, they cannot sign in without the code on your phone."))
            if session.me?.user.mfaEnabled == true { Txt("✓ \(L("مفعّل", "Enabled"))", 15, .bold, P.primary); codeField; Btn(L("إيقاف", "Turn off"), kind: .ghost) { task.run { try await session.api.call("POST", "/v1/auth/mfa/disable", ["code": code]); code = ""; await session.reload() } }.disabled(code.count != 6) } else if let setup {
                Txt(L("أضف هالمفتاح بتطبيق كلمات السر أو Google Authenticator:", "Add this key to the Passwords app or Google Authenticator:"), 13); Txt(setup.secret, 15, .bold).textSelection(.enabled); codeField
                Btn(S.verify()) { task.run { try await session.api.call("POST", "/v1/auth/mfa/enable", ["code": code]); self.setup = nil; code = ""; await session.reload() } }.disabled(code.count != 6)
            } else { Btn(L("تفعيل", "Turn on"), icon: "key.fill") { task.run { setup = try await session.api.post("/v1/auth/mfa/setup") } } }
        }
    }
}

struct PrivacyScreen: View {
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @StateObject private var task = Runner()
    @State private var blocked: [Blocked]?; @State private var problem: String?; @State private var version = 0; @State private var confirm = ""; @State private var export: String?
    private func ai(_ on: Bool) { task.run { try await session.api.call("POST", "/v1/users/me/ai-consent", ["accept": on]); await session.reload() } }
    var body: some View {
        Page(title: S.privacy()) {
            Card { Switcher(label: S.aiPermission(), on: Binding(get: { session.me?.user.aiConsent ?? false }, set: { ai($0) })); Muted(S.aiConsentBody(), 12) }
            Card { if let export { ShareLink(item: export) { Label(S.exportData(), systemImage: "square.and.arrow.up") } } else { ListItem("arrow.down.doc", S.exportData()) { task.run { export = String(decoding: try await session.api.call("GET", "/v1/users/me/export"), as: UTF8.self) } } }; Divider(); ListItem("doc.text", S.terms()) { nav.go(.legal) } }
            Card { H2(S.blockedUsers()); ErrorBox(problem); if blocked?.isEmpty != false { Muted(S.nothingHere()) }; ForEach(blocked ?? []) { b in HStack { Txt(b.name); Spacer(); Btn(L("إلغاء الحظر", "Unblock"), kind: .ghost, small: true) { task.run { try await session.api.call("DELETE", "/v1/safety/blocks/\(b.id)"); version += 1 } } } } }
            Card(border: P.danger) { H2(S.deleteAccount()); Txt(S.deleteWarn(), 13); Field(label: "DELETE", text: $confirm, caps: .characters); ErrorBox(task.error); Btn(S.deleteAccount(), icon: "trash.fill", kind: .danger, busy: task.busy == "delete") { task.run("delete") { try await session.api.call("DELETE", "/v1/users/me", ["confirm": confirm]); try await session.signOut(); nav.path = [] } }.disabled(confirm != "DELETE") }
        }.load($blocked, $problem, id: version) { let r: Items<Blocked> = try await session.api.get("/v1/safety/blocks"); return r.items }
    }
}
struct LegalScreen: View { var body: some View { Page(title: S.terms()) { ForEach(S.legal, id: \.0) { part in Card { H2(part.0()); Txt(part.1()) } } } } }

// ---------------- Assistant ----------------
struct AssistantScreen: View {
    let leave: () -> Void
    private struct Turn: Identifiable { let id = UUID(); let mine: Bool; let text: String; var cars: [Car] = [] }
    @EnvironmentObject private var session: Session
    @StateObject private var task = Runner()
    @State private var turns: [Turn] = []; @State private var text = ""
    var body: some View { if let me = session.me { if me.user.aiConsent { chat } else { consent } } else { SignInFirst(title: S.assistantTitle()) } }
    /// App Store 5.1.2(i): permission first, before any message goes to an outside AI service.
    private var consent: some View {
        Page {
            Image(systemName: "sparkles").font(.system(size: 56)).foregroundStyle(P.primary).frame(maxWidth: .infinity).padding(.top, 40); Txt(S.assistantTitle(), 22, .heavy).frame(maxWidth: .infinity); Card { Txt(S.aiConsentTitle(), 15, .bold); Txt(S.aiConsentBody()) }; ErrorBox(task.error)
            Btn(S.allow(), icon: "checkmark", busy: task.busy != nil) { task.run { try await session.api.call("POST", "/v1/users/me/ai-consent", ["accept": true]); await session.reload() } }; Btn(S.notNow(), kind: .ghost, action: leave)
        }
    }
    private func send(_ said: String) {
        let clean = said.trimmingCharacters(in: .whitespacesAndNewlines); guard !clean.isEmpty, task.busy == nil else { return }
        turns.append(Turn(mine: true, text: clean)); text = ""
        let history = turns.suffix(12).map { ["role": $0.mine ? "user" : "assistant", "content": String($0.text.prefix(2000))] }
        task.run { let r: AgentReply = try await session.api.post("/v1/agent/chat", ["messages": history]); turns.append(Turn(mine: false, text: r.reply, cars: r.cars)) }
    }
    private var chat: some View {
        VStack(spacing: 0) {
            HStack { Image(systemName: "sparkles").font(.system(size: 26)).foregroundStyle(P.primary); VStack(alignment: .leading) { Txt(S.assistantTitle(), 18, .heavy); Muted("AI · \(L("ممكن يغلط، تأكد من التفاصيل قبل الحجز", "May make mistakes. Check details before booking"))", 12) }; Spacer() }.padding(16)
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    bubble(false, S.assistantHello()); if turns.isEmpty { ForEach(S.suggestions().components(separatedBy: "|"), id: \.self) { s in Button { send(s) } label: { Txt(s, 14, .semibold, P.primary).padding(.horizontal, 14).padding(.vertical, 10).background(P.primarySoft, in: Capsule()) }.buttonStyle(.plain) } }
                    ForEach(turns) { t in bubble(t.mine, t.text); if !t.cars.isEmpty { ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 10) { ForEach(t.cars) { CarCard(car: $0, height: 130).frame(width: 260) } } } } }
                    if task.busy != nil { HStack { ProgressView(); Muted(L("عم دوّرلك…", "Looking…"), 15) } }; ErrorBox(task.error)
                }.padding(.horizontal, 16)
            }.defaultScrollAnchor(.bottom)
            Composer(text: $text, hint: L("مثلاً: معي 80 دينار ليومين بالعقبة", "e.g. 80 JOD for 2 days in Aqaba"), limit: 2000) { send(text) }
        }.background(P.bg)
    }
    private func bubble(_ mine: Bool, _ text: String) -> some View { Txt(text, 15, .regular, mine ? P.bg : P.text).padding(14).background(mine ? P.ink : P.card, in: RoundedRectangle(cornerRadius: 20)).frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading) }
}
