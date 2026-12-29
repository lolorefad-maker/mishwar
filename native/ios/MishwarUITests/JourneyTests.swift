import XCTest

/// Walks through the real app against a real server (http://localhost:4700 with the demo data) and keeps a picture of every stop.
@MainActor final class JourneyTests: XCTestCase {
    private var app = XCUIApplication()
    override func setUp() async throws { continueAfterFailure = false }
    private func start(_ lang: String, welcomed: Bool = true, dark: Bool = false) {
        app = XCUIApplication(); app.launchArguments = ["-lang", lang] + (welcomed ? ["-welcomed", "YES"] : []); XCUIDevice.shared.appearance = dark ? .dark : .light; app.launch()
    }
    private func shot(_ name: String) { Thread.sleep(forTimeInterval: 1.6); let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a) } // photos and entrances settle first
    @discardableResult private func see(_ text: String, _ wait: TimeInterval = 15, file: StaticString = #filePath, line: UInt = #line) -> XCUIElement {
        let e = app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch; XCTAssertTrue(e.waitForExistence(timeout: wait), "not on the screen: \(text)", file: file, line: line); return e
    }
    private func tap(_ text: String, file: StaticString = #filePath, line: UInt = #line) {
        let e = app.buttons.matching(NSPredicate(format: "label CONTAINS %@", text)).firstMatch; XCTAssertTrue(e.waitForExistence(timeout: 15), "no button: \(text)", file: file, line: line)
        for _ in 0..<8 where !e.isHittable { app.swipeUp(velocity: .slow) }; e.tap()
    }
    private func press(_ id: String) { let e = app.buttons[id].firstMatch; XCTAssertTrue(e.waitForExistence(timeout: 15), "no button: \(id)"); e.tap() }
    /// iPhone's own questions (location, saving the password) are drawn by the system, not by the app.
    private func answer(_ names: [String], _ wait: TimeInterval = 3) {
        let system = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for name in names { for host in [system, app] { let b = host.buttons[name]; if b.waitForExistence(timeout: wait) { b.tap(); return } } }
    }

    func test1WelcomeInBothLanguages() {
        start("ar", welcomed: false); see("سيارة جارك"); shot("01-welcome-ar")
        app.buttons["English"].tap(); see("Your neighbour's car"); tap("Next"); see("Family rides"); shot("02-welcome-en"); tap("Skip"); see("Where to next?"); shot("03-home-en")
    }
    func test2HomeInArabic() {
        start("ar"); see("وين مشوارك؟"); see("الأعلى تقييماً"); shot("04-home-ar"); press("search"); see("خطّط مشوارك"); shot("05-search-ar"); tap("اعرض")
        press("map"); see("اضغط على سعر"); shot("06-map-ar"); press("map"); app.swipeUp(); app.swipeUp(); shot("07-list-ar")
        press("tab1"); see("حجوزاتك"); shot("08-trips-signed-out-ar")
    }
    func test3GuestJourney() {
        start("en"); press("tab4"); tap("Sign in"); see("English"); shot("10-sign-in")
        let email = app.textFields.firstMatch; email.tap(); email.typeText("guest@mishwar.jo"); let secret = app.secureTextFields.firstMatch; secret.tap(); secret.typeText("Mishwar@2026\n")
        if app.buttons.matching(NSPredicate(format: "label == 'Sign in'")).count > 0 { app.buttons.matching(NSPredicate(format: "label == 'Sign in'")).allElementsBoundByIndex.last?.tap() }
        answer(["Not Now"]); see("Sara Nasser"); shot("11-profile")
        press("tab1"); press("trip-active"); see("Enjoy the drive"); shot("12-live-trip"); tap("Start sharing"); answer(["Allow While Using App"], 5); see("Family can follow your trip"); shot("13-sharing"); tap("Stop"); see("Share your trip live")
        press("tab0"); see("Loved by renters"); app.buttons.matching(NSPredicate(format: "label CONTAINS 'JOD'")).firstMatch.tap(); see("Trip start"); shot("14-car"); app.swipeUp(); shot("15-car-details"); press("book"); see("Protection"); shot("16-book")
    }
    func test4AssistantAndAlerts() {
        start("en", dark: true); see("Where to next?"); shot("20-home-dark"); press("tab2"); if app.buttons["Allow"].waitForExistence(timeout: 5) { app.buttons["Allow"].tap() }
        see("May make mistakes"); shot("21-assistant-dark"); let box = app.textViews.firstMatch.exists ? app.textViews.firstMatch : app.textFields.firstMatch; box.tap(); box.typeText("Plan Aqaba for 3 days, 4 people, budget 200 JOD"); app.buttons["Send"].tap()
        see("Road plan", 25); shot("22-plan-dark"); press("tab4"); tap("Price alerts"); see("New alert"); app.buttons["Aqaba"].tap(); tap("Turn on alert"); see("Delete alert"); shot("23-alerts-dark")
    }
}
