import SwiftUI

/// العربية | English, always written in their own language so anyone can find theirs.
struct LangSwitch: View {
    var onDark = false
    @EnvironmentObject private var session: Session
    private func choice(_ key: String, _ name: String) -> some View {
        let on = session.lang == key
        let front: Color = onDark ? (on ? Night.base : .white) : P.text
        let back: Color = on ? (onDark ? .white : P.card) : .clear
        return Button { session.use(lang: key) } label: { Text(verbatim: name).font(face(14, .semibold)).foregroundStyle(front).padding(.horizontal, 14).frame(minHeight: 40).background(back, in: Capsule()).contentShape(Capsule()) }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
    var body: some View { HStack(spacing: 0) { choice("ar", "العربية"); choice("en", "English") }.padding(3).background(onDark ? Night.glass : P.chip, in: Capsule()).overlay(Capsule().stroke(onDark ? Night.line : P.line)) }
}

/// First-launch story in three scenes, with the language choice. Shown once; "Skip" is always there.
struct WelcomeScreen: View {
    private struct Slide { let car: String; let kicker: String; let title: String; let text: String }
    @EnvironmentObject private var session: Session
    @State private var i = 0
    private var slides: [Slide] { [
        Slide(car: "suv", kicker: L("أهلاً بمشوار", "Welcome to Mishwar"), title: L("سيارة جارك،\nبسعر أحسن.", "Your neighbour's car,\nat a better price."), text: L("أجّر من ناس موثّقين بهوية ورخصة، وكل تقييم بالاتجاهين.", "Rent from people verified by ID and licence, with ratings both ways.")),
        Slide(car: "sports", kicker: L("مشاركة الرحلة", "Live trip sharing"), title: L("أهلك معك\nعالطريق.", "Family rides\nalong."), text: L("ابعتلهم رابط بيوري مكانك وقت الرحلة بس، وبيوقف لحاله لما تخلص.", "Send them a link that shows where you are during the trip only. It stops by itself when you return.")),
        Slide(car: "van", kicker: L("مساعد مشوار", "Mishwar Assistant"), title: L("احكيله ميزانيتك،\nوهو بيخطط.", "Tell it your budget,\nit plans the trip."), text: L("بيقارن السيارات، بيحسبلك البنزين للعقبة ورم، وبيجهزلك الحجز بضغطة.", "It compares cars, works out the fuel to Aqaba or Rum, and prepares the booking in one tap.")),
    ] }
    var body: some View {
        let slide = slides[i]; let last = i == slides.count - 1
        VStack(spacing: 0) {
            DuskScene(type: slide.car, road: 70, car: 0.8).id(i)
                .overlay(alignment: .bottom) { LinearGradient(colors: [.clear, Night.base], startPoint: .top, endPoint: .bottom).frame(height: 60) }
                .overlay(alignment: .top) { top(last).padding(.top, safeTop + 6).padding(.horizontal, 18) }
            VStack(alignment: .leading, spacing: 10) {
                Txt(slide.kicker, 14, .bold, Night.mint); Txt(slide.title, 32, .heavy, .white); Txt(slide.text, 16, .regular, Night.muted)
                Spacer(minLength: 12)
                HStack(spacing: 6) { ForEach(0..<slides.count, id: \.self) { n in Capsule().fill(n == i ? Color.white : .white.opacity(0.28)).frame(width: n == i ? 26 : 8, height: 8) } }.frame(maxWidth: .infinity).padding(.bottom, 8).accessibilityHidden(true)
                next(last)
            }.padding(.horizontal, 24).padding(.bottom, 40).frame(maxWidth: 560).frame(height: 390)
        }.background(Night.base).ignoresSafeArea().lightClock()
    }
    private func top(_ last: Bool) -> some View {
        HStack { Txt(S.appName(), 22, .heavy, .white); Spacer(); LangSwitch(onDark: true); if !last { Button { session.closeWelcome() } label: { Txt(L("تخطّي", "Skip"), 14, .semibold, .white.opacity(0.8)).padding(12) }.buttonStyle(.plain) } }
    }
    private func next(_ last: Bool) -> some View {
        Button { if last { session.closeWelcome() } else { withAnimation { i += 1 } } } label: {
            HStack(spacing: 8) { Txt(last ? L("يلا نبلش", "Let's go") : L("التالي", "Next"), 17, .heavy, Night.base); Image(systemName: "arrow.forward").font(.system(size: 16, weight: .bold)).foregroundStyle(Night.base) }.frame(maxWidth: .infinity, minHeight: 58).background(Color.white, in: Capsule())
        }.buttonStyle(Press())
    }
}

// ---------------- Light clock over dark pictures ----------------
/// SwiftUI has no setting for this on a screen without a title bar, so the app's status bar style is set directly.
@MainActor private enum Clock {
    static var dark: Set<UUID> = []
    static func update() { UIApplication.shared.setStatusBarStyle(dark.isEmpty ? .default : .lightContent, animated: true) }
}
private struct LightClock: ViewModifier {
    let on: Bool
    @State private var id = UUID()
    private func set(_ v: Bool) { if v { Clock.dark.insert(id) } else { Clock.dark.remove(id) }; Clock.update() }
    func body(content: Content) -> some View { content.onAppear { set(on) }.onDisappear { set(false) }.onChange(of: on) { _, v in set(v) } }
}
extension View { func lightClock(_ on: Bool = true) -> some View { modifier(LightClock(on: on)) } }
