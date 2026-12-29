import SwiftUI

enum Lang { static var current = UserDefaults.standard.string(forKey: "lang") ?? "ar" }

/// What the whole app shares: the signed-in person, the language and the API.
@MainActor final class Session: ObservableObject {
    let api = Api(base: Bundle.main.object(forInfoDictionaryKey: "API_URL") as? String ?? "http://localhost:4700")
    @Published private(set) var me: Me?
    @Published private(set) var ready = false
    @Published private(set) var lang = Lang.current
    @Published private(set) var appLock = UserDefaults.standard.bool(forKey: "applock")
    @Published var locked = UserDefaults.standard.bool(forKey: "applock")
    @Published private(set) var welcomed = UserDefaults.standard.bool(forKey: "welcomed")
    var arabic: Bool { lang == "ar" }

    init() { api.onSignedOut = { [weak self] in self?.me = nil }; mirror() }
    /// Waits for the saved session before the first screen, so nothing asks for data signed out.
    func start() async { if await api.restore() { await reload() }; ready = true }
    func use(lang value: String) { Lang.current = value; UserDefaults.standard.set(value, forKey: "lang"); mirror(); lang = value }
    func use(appLock on: Bool) { UserDefaults.standard.set(on, forKey: "applock"); appLock = on }
    func closeWelcome() { UserDefaults.standard.set(true, forKey: "welcomed"); welcomed = true }
    private func mirror() { UIView.appearance().semanticContentAttribute = Lang.current == "ar" ? .forceRightToLeft : .forceLeftToRight }
    func reload() async { do { me = try await api.get("/v1/users/me") } catch let e as ApiError { if e.status == 401 { me = nil } } catch {} }
    func signIn(_ t: Tokens) async { api.save(t); await reload() }
    func signOut(everywhere: Bool = false) async throws {
        do { try await api.call("POST", "/v1/auth/logout", ["refreshToken": api.refreshToken, "all": everywhere]) } catch { if everywhere { throw error } } // offline: still sign out on this phone
        api.clear(); me = nil
    }
}
