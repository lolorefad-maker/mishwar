import XCTest
import UIKit
@testable import Mishwar

final class MishwarTests: XCTestCase {
    func testReadsEveryDateTheServersSend() {
        let expected = Date(timeIntervalSince1970: 1_798_009_200)
        XCTAssertEqual(parse("2026-12-23T07:00:00Z"), expected); XCTAssertEqual(parse("2026-12-23T07:00:00.000Z"), expected); XCTAssertEqual(parse("2026-12-23 07:00:00"), expected)
    }
    func testNumbersAndDays() {
        Lang.current = "ar"; XCTAssertEqual(money(17), "17 د.أ"); XCTAssertEqual(money(49.4), "49.40 د.أ"); XCTAssertEqual(daysText(2), "يومين"); XCTAssertEqual(daysText(5), "5 أيام"); XCTAssertEqual(daysText(11), "11 يوم")
        Lang.current = "en"; XCTAssertEqual(money(17), "17 JOD"); XCTAssertEqual(daysText(1), "1 day")
        XCTAssertEqual(decimal("١٢٫٥"), 12.5); XCTAssertEqual(decimal(" 12.5 "), 12.5); XCTAssertNil(decimal("abc"))
    }
    /// Short answers leave fields out; the models must still read them.
    func testMissingFieldsGetDefaults() throws {
        let json = #"{"items":[{"id":"1","make":"Kia","model":"Rio","year":2022,"type":"economy","transmission":"automatic","fuel":"petrol","seats":5,"city":"Amman","area":null,"priceDay":20,"host":{"id":"2","name":"Omar"},"photos":[]}]}"#
        let car = try JSONDecoder().decode(Items<Car>.self, from: Data(json.utf8)).items[0]
        XCTAssertEqual(car.title, "Kia Rio"); XCTAssertEqual(car.extras.count, 0); XCTAssertFalse(car.instantBook); XCTAssertEqual(car.host.badges, [])
    }
    /// The drawn cars come from the same path text on every platform; a wrong reader would draw them off the page.
    func testDrawingsStayInTheirBox() {
        let arch = svg("M0 112 L119 112 A30 30 0 0 0 61 112 L10 112 Z").boundingRect
        XCTAssertEqual(arch.minX, 0, accuracy: 0.5); XCTAssertEqual(arch.maxX, 119, accuracy: 0.5); XCTAssertEqual(arch.minY, 83, accuracy: 1); XCTAssertEqual(arch.maxY, 112, accuracy: 0.5)
    }
    func testFontsAreInTheApp() { for name in ["Alexandria-Bold", "IBMPlexSansArabic-Regular", "IBMPlexSansArabic-SemiBold", "IBMPlexSansArabic-Bold"] { XCTAssertNotNil(UIFont(name: name, size: 12), name) } }
    /// A plan, an offer and a comparison in one answer, as both servers send them.
    func testReadsWhatTheAssistantSends() throws {
        let json = #"{"reply":"ok","cars":[],"offers":[],"compare":{"dates":{"start":"2026-12-23T07:00:00Z","end":"2026-12-25T07:00:00Z"},"rows":[{"car_id":"1","name":"Kia Rio","total":60,"km_per_day":250,"rating":4.8}]},"plan":{"to":"Aqaba","toAr":"العقبة","km":660,"hours":3.8,"fuel":{"suv":70.5},"types":["suv"],"tip":{"ar":"ن","en":"t"}},"remembered":true}"#
        let r = try JSONDecoder().decode(AgentReply.self, from: Data(json.utf8))
        XCTAssertEqual(r.compare?.rows.first?.name, "Kia Rio"); XCTAssertEqual(r.plan?.fuel?["suv"], 70.5); XCTAssertTrue(r.remembered); XCTAssertNil(r.alert)
    }
    func testEveryScreenTextExistsInBothLanguages() { for key in ["status_pending", "status_confirmed", "suv", "pickup_t", "reason_fraud", "superhost", "same_level"] { XCTAssertNotEqual(S.get(key).ar, key); XCTAssertNotEqual(S.get(key).en, key) } }
}
