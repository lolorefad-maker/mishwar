import XCTest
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
    func testEveryScreenTextExistsInBothLanguages() { for key in ["status_pending", "status_confirmed", "suv", "pickup_t", "reason_fraud", "superhost", "same_level"] { XCTAssertNotEqual(S.get(key).ar, key); XCTAssertNotEqual(S.get(key).en, key) } }
}
