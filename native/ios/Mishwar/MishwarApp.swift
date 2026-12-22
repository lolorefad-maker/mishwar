import SwiftUI

@main struct MishwarApp: App {
    @StateObject private var session = Session()
    @Environment(\.scenePhase) private var phase
    @State private var asking = false
    @State private var asked = false // ask by itself once per lock: a cancelled Face ID must not open again and again
    var body: some Scene {
        WindowGroup {
            Group { if session.ready { Root().id(session.lang) } else { P.bg.ignoresSafeArea().overlay(Spinner()) } } // a new language draws every screen again
                .environmentObject(session).environment(\.layoutDirection, session.arabic ? .rightToLeft : .leftToRight).environment(\.locale, Locale(identifier: session.arabic ? "ar_JO" : "en_GB")).tint(P.primary)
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

struct Root: View {
    @EnvironmentObject private var session: Session
    @State private var tab = 0
    var body: some View {
        TabView(selection: $tab) {
            Stack { ExploreScreen() }.tabItem { Label(S.explore(), systemImage: "magnifyingglass") }.tag(0)
            Stack { TripsScreen() }.tabItem { Label(S.trips(), systemImage: "car.fill") }.tag(1)
            Stack { AssistantScreen(leave: { tab = 0 }) }.tabItem { Label(S.assistant(), systemImage: "sparkles") }.tag(2)
            Stack { InboxScreen() }.tabItem { Label(S.inbox(), systemImage: "bell.fill") }.badge(session.me?.unread ?? 0).tag(3)
            Stack { ProfileScreen() }.tabItem { Label(S.profile(), systemImage: "person.crop.circle.fill") }.tag(4)
        }
    }
}
private struct Stack<Content: View>: View {
    @StateObject private var nav = Nav()
    @ViewBuilder let content: Content
    var body: some View { NavigationStack(path: $nav.path) { content.navigationDestination(for: Route.self) { screen($0) } }.environmentObject(nav) }
    @ViewBuilder private func screen(_ r: Route) -> some View {
        switch r {
        case .auth: AuthScreen()
        case .verify: VerifyScreen()
        case .car(let id): CarScreen(id: id)
        case .book(let id): BookScreen(id: id)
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
struct SignInFirst: View { let title: String; @EnvironmentObject private var nav: Nav; var body: some View { Page { H1(title); EmptyNote(S.signInNeeded(), icon: "lock.fill"); Btn(S.signIn()) { nav.go(.auth) } } } }
