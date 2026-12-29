import SwiftUI

@main struct MishwarApp: App {
    @StateObject private var session = Session()
    @Environment(\.scenePhase) private var phase
    @State private var asking = false
    @State private var asked = false // ask by itself once per lock: a cancelled Face ID must not open again and again
    var body: some Scene {
        WindowGroup {
            Group { if session.ready { Root().id(session.lang) } else { P.bg.ignoresSafeArea().overlay(Spinner()) } } // a new language draws every screen again
                .environmentObject(session).environment(\.layoutDirection, session.arabic ? .rightToLeft : .leftToRight).environment(\.locale, Locale(identifier: session.arabic ? "ar_JO" : "en_GB")).tint(P.primary).font(face(16))
                .overlay { if session.locked || (session.appLock && phase != .active) { LockScreen(unlock: unlock) } } // also hides the app in the app switcher
                .task { await session.start() }
                .onChange(of: phase, initial: true) { _, now in if now == .background, session.appLock { session.locked = true; asked = false }; if now == .active, session.locked, !asked { asked = true; unlock() } }
        }
    }
    private func unlock() {
        guard !asking else { return }
        guard canAuthenticate() else { session.use(appLock: false); session.locked = false; return } // the phone's own passcode was removed
        asking = true
        Task { if await authenticate("Mishwar") { session.locked = false }; asking = false }
    }
}
private struct LockScreen: View {
    let unlock: () -> Void
    var body: some View { ZStack { P.hero1.ignoresSafeArea(); VStack(spacing: 16) { Image(systemName: "lock.fill").font(.system(size: 44)).foregroundStyle(.white); Txt(S.appName(), 22, .heavy, .white); Btn(S.verify(), icon: "faceid", action: unlock) }.padding(40) } }
}

/// Which tab is open, and where each one is, so the floating bar knows when to step aside.
@MainActor final class Tabs: ObservableObject {
    let navs = (0..<5).map { _ in Nav() }
    @Published var at = 0
    @Published var typing = false
}
struct Root: View {
    @EnvironmentObject private var session: Session
    @StateObject private var tabs = Tabs()
    var body: some View {
        if !session.welcomed, session.me == nil { WelcomeScreen() } else {
            TabView(selection: $tabs.at) {
                Stack(nav: tabs.navs[0]) { ExploreScreen() }.toolbar(.hidden, for: .tabBar).tag(0)
                Stack(nav: tabs.navs[1]) { TripsScreen() }.toolbar(.hidden, for: .tabBar).tag(1)
                Stack(nav: tabs.navs[2]) { AssistantScreen() }.toolbar(.hidden, for: .tabBar).tag(2)
                Stack(nav: tabs.navs[3]) { InboxScreen() }.toolbar(.hidden, for: .tabBar).tag(3)
                Stack(nav: tabs.navs[4]) { ProfileScreen() }.toolbar(.hidden, for: .tabBar).tag(4)
            }
            .environmentObject(tabs)
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in tabs.typing = true }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in tabs.typing = false }
        }
    }
}
private struct TabItem: View {
    let index: Int; let title: String; let icon: String
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var tabs: Tabs
    var body: some View {
        let on = tabs.at == index; let unread = index == 3 ? session.me?.unread ?? 0 : 0
        Button { tabs.at = index } label: {
            VStack(spacing: 3) {
                Image(systemName: icon).font(.system(size: 19)).frame(height: 24).overlay(alignment: .topTrailing) { if unread > 0 { Text(verbatim: "\(unread)").font(face(10, .bold)).foregroundStyle(.white).padding(.horizontal, 5).background(hex(0xC4281C), in: Capsule()).offset(x: 10, y: -6) } }
                Text(verbatim: title).font(face(11, .semibold)).lineLimit(1).minimumScaleFactor(0.8)
            }.foregroundStyle(on ? Night.base : Night.muted).frame(maxWidth: .infinity, minHeight: 54).background(on ? Color.white : .clear, in: Capsule()).contentShape(Capsule())
        }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : []).accessibilityIdentifier("tab\(index)")
    }
}
private struct FloatingBar: View {
    var body: some View {
        HStack(spacing: 0) { TabItem(index: 0, title: S.explore(), icon: "safari.fill"); TabItem(index: 1, title: S.trips(), icon: "car.fill"); TabItem(index: 2, title: S.assistant(), icon: "sparkles"); TabItem(index: 3, title: S.inbox(), icon: "bell.fill"); TabItem(index: 4, title: S.profile(), icon: "person.crop.circle.fill") }
            .padding(6).background(Night.bar, in: Capsule()).overlay(Capsule().stroke(Night.line)).shadow(color: .black.opacity(0.3), radius: 14, y: 6).frame(maxWidth: 460).padding(.horizontal, 14).padding(.top, 8)
    }
}
private struct Stack<Content: View>: View {
    @ObservedObject var nav: Nav
    @EnvironmentObject private var tabs: Tabs
    @ViewBuilder let content: Content
    var body: some View {
        NavigationStack(path: $nav.path) {
            content.safeAreaInset(edge: .bottom, spacing: 0) { if !tabs.typing { FloatingBar() } }.navigationDestination(for: Route.self) { screen($0) } // the bar steps aside while typing and on inner pages
        }.environmentObject(nav)
    }
    @ViewBuilder private func screen(_ r: Route) -> some View {
        switch r {
        case .auth: AuthScreen()
        case .verify: VerifyScreen()
        case .car(let id): CarScreen(id: id)
        case .book(let id, let start, let days, let plan): BookScreen(id: id, start: start, days: days, plan: plan)
        case .trip(let id): TripScreen(id: id)
        case .chat(let id): ChatScreen(id: id)
        case .inspection(let id, let phase): InspectionScreen(id: id, phase: phase)
        case .review(let id): ReviewScreen(id: id)
        case .user(let id): UserScreen(id: id)
        default: more(r)
        }
    }
    @ViewBuilder private func more(_ r: Route) -> some View {
        switch r {
        case .favorites: FavoritesScreen()
        case .alerts: AlertsScreen()
        case .credits: CreditsScreen()
        case .rewards: RewardsScreen()
        case .security: SecurityScreen()
        case .privacy: PrivacyScreen()
        case .legal: LegalScreen()
        case .host: HostScreen()
        case .newCar: NewCarScreen()
        case .photos(let id): CarPhotosScreen(id: id)
        case .calendar(let id): CalendarScreen(id: id)
        case .pricing(let id): PricingScreen(id: id)
        case .earnings: EarningsScreen()
        case .admin: AdminScreen()
        default: EmptyView()
        }
    }
}
/// What a tab shows before signing in: the brand scene, one line on why, and the button.
struct SignInFirst<More: View>: View {
    let title: String; let text: String; let type: String
    @ViewBuilder let more: More
    @EnvironmentObject private var nav: Nav
    var body: some View {
        Page {
            H1(title)
            ZStack(alignment: .topLeading) { DuskScene(type: type, road: 100); VStack(alignment: .leading) { Txt(text, 20, .heavy, .white); Spacer(); Btn(S.signIn()) { nav.go(.auth) } }.padding(22) }.frame(height: 360).clipShape(RoundedRectangle(cornerRadius: 32))
            more
        }
    }
}
extension SignInFirst where More == EmptyView { init(title: String, text: String = S.signInNeeded(), type: String = "suv") { self.init(title: title, text: text, type: type) { EmptyView() } } }
