import MapKit
import SwiftUI

// ---------------- Trip dates ----------------
struct TripTime: Equatable {
    var start: Date; var days: Int
    var from: String { iso(start) }
    var to: String { iso(end) }
    var end: Date { start.addingTimeInterval(Double(days) * 86400) }
    static func next() -> TripTime { let c = Calendar.current; return TripTime(start: c.date(bySettingHour: 10, minute: 0, second: 0, of: c.date(byAdding: .day, value: 1, to: Date())!)!, days: 2) }
}
struct DayStepper: View {
    @Binding var days: Int
    var body: some View {
        HStack {
            Button { days = max(1, days - 1) } label: { Image(systemName: "minus.circle.fill").font(.system(size: 28)).foregroundStyle(P.text).frame(width: 44, height: 44) }.accessibilityLabel(L("يوم أقل", "One day less"))
            Spacer(); Txt(daysText(days), 16, .bold); Spacer()
            Button { days = min(60, days + 1) } label: { Image(systemName: "plus.circle.fill").font(.system(size: 28)).foregroundStyle(P.primary).frame(width: 44, height: 44) }.accessibilityLabel(L("يوم زيادة", "One day more"))
        }.buttonStyle(.plain).padding(4).background(P.chip, in: RoundedRectangle(cornerRadius: 14))
    }
}
struct TripDates: View {
    @Binding var trip: TripTime
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            DatePicker(S.pickup(), selection: $trip.start, in: Date()..., displayedComponents: [.date, .hourAndMinute]).font(face(15, .semibold))
            DayStepper(days: $trip.days)
        }
    }
}
func carsText(_ n: Int) -> String {
    if Lang.current != "ar" { return n == 1 ? "1 car" : "\(n) cars" }
    if n == 1 { return "سيارة وحدة" }; if n == 2 { return "سيارتين" }
    return (3...10).contains(n % 100) ? "\(n) سيارات" : "\(n) سيارة"
}

// ---------------- Car pictures and cards ----------------
/// The owner's photo, fading in over a dark backdrop; without one, the drawn car in front of its own name in giant letters.
struct CarHero: View {
    let car: Car; let height: CGFloat; var photo = 0
    var body: some View {
        Group { if car.photos.indices.contains(photo), let url = URL(string: car.photos[photo]) { real(url) } else { drawn } }
            .frame(maxWidth: .infinity).frame(height: height).clipped().accessibilityElement(children: .ignore).accessibilityLabel(car.title)
    }
    private func real(_ url: URL) -> some View {
        AsyncImage(url: url, transaction: Transaction(animation: .easeOut(duration: 0.35))) { phase in
            switch phase {
            case .success(let image): Color.clear.overlay { image.resizable().scaledToFill() }.clipped().overlay(alignment: .top) { LinearGradient(colors: [hex(0x070B12, 0.28), .clear], startPoint: .top, endPoint: .bottom).frame(height: min(80, height * 0.4)) }
            case .failure: drawn
            default: LinearGradient(colors: [hex(0x1A212C), hex(0x2B3340)], startPoint: .top, endPoint: .bottom)
            }
        }
    }
    private var drawn: some View {
        GeometryReader { geo in
            let word = car.make.uppercased(); let letter = min(height * 0.5, geo.size.width * 1.12 / CGFloat(max(4, word.count)))
            ZStack(alignment: .bottom) {
                P.car(car.type)
                Text(verbatim: word).font(face(letter, .heavy)).foregroundStyle(.white.opacity(0.16)).lineLimit(1).minimumScaleFactor(0.5).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top).padding(.top, max(0, height * 0.44 - letter * 0.9))
                hex(0x080A0E, 0.55).frame(height: height * 0.17)
                CarArt(type: car.type, width: min(geo.size.width * 0.88, height * 1.9), flip: Lang.current == "ar", lights: height > 130).padding(.bottom, height * 0.07)
            }
        }
    }
}
struct Tag: View {
    let text: String; let icon: String; var gold = false
    var body: some View { HStack(spacing: 5) { Image(systemName: icon).font(.system(size: 11)).foregroundStyle(gold ? hex(0x2B2005) : Night.amber); Text(verbatim: text).font(face(12, .bold)).foregroundStyle(gold ? hex(0x2B2005) : .white) }.padding(.horizontal, 11).frame(minHeight: 28).background(gold ? hex(0xF5D27A) : hex(0x070B12, 0.78), in: Capsule()) }
}
private struct Rating: View {
    let car: Car; var dark = false
    var body: some View {
        if car.reviews == 0 { Txt(S.newListing(), 13, .bold, dark ? .white : P.primary) } else { HStack(spacing: 4) { Image(systemName: "star.fill").font(.system(size: 12)).foregroundStyle(P.star); Txt(String(format: "%.1f", car.rating), 14, .bold, dark ? .white : P.text); Txt("(\(car.reviews))", 13, .regular, dark ? Night.muted : P.muted) } }
    }
}
/// The photo leads, then name, trust and the full price for the chosen dates.
struct CarCard: View {
    let car: Car; var height: CGFloat = 224
    @EnvironmentObject private var nav: Nav
    var body: some View {
        Button { nav.go(.car(car.id)) } label: {
            VStack(alignment: .leading, spacing: 12) {
                CarHero(car: car, height: height).clipShape(RoundedRectangle(cornerRadius: 24)).overlay(alignment: .topLeading) { tags.padding(12) }
                HStack(alignment: .top, spacing: 12) { about; Spacer(minLength: 0); price }.padding(.horizontal, 2)
            }
        }.buttonStyle(Press())
    }
    private var tags: some View { HStack(spacing: 6) { if car.instantBook { Tag(text: S.instant(), icon: "bolt.fill") }; if car.deliveryAvailable { Tag(text: L("توصيل", "Delivery"), icon: "location.fill") } } }
    private var about: some View {
        VStack(alignment: .leading, spacing: 3) {
            Txt("\(car.title) \(String(car.year))", height < 200 ? 16 : 18, .heavy).lineLimit(1)
            Flow(gap: 6) { Rating(car: car); if car.trips > 0 { Muted("· \(car.trips) \(S.trips_n())") }; if car.host.badges.contains("superhost") { HStack(spacing: 3) { Image(systemName: "trophy.fill").font(.system(size: 11)).foregroundStyle(P.gold); Txt(S.superhost(), 13, .semibold, P.gold) } } }
            HStack(spacing: 4) { Image(systemName: "mappin.and.ellipse").font(.system(size: 12)).foregroundStyle(P.muted); Muted(cityName(car.city) + (car.area.map { " · \($0)" } ?? "")).lineLimit(1) }
        }
    }
    private var price: some View {
        VStack(alignment: .trailing, spacing: 0) { Txt(money(car.quote?.total ?? car.priceDay), 19, .heavy); Muted(car.quote != nil ? "\(L("المجموع", "total")) · \(money(car.priceDay))\(S.perDay())" : S.perDay(), 12) }.fixedSize()
    }
}
/// Tall poster card for the featured rail.
struct FeatureCard: View {
    let car: Car; let width: CGFloat
    @EnvironmentObject private var nav: Nav
    var body: some View {
        Button { nav.go(.car(car.id)) } label: {
            VStack(spacing: 0) {
                CarHero(car: car, height: max(216, width / 1.45)).overlay(alignment: .bottom) { LinearGradient(colors: [.clear, Night.base], startPoint: .top, endPoint: .bottom).frame(height: 40) }
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) { Txt(car.title, 19, .heavy, .white).lineLimit(1); HStack { Rating(car: car, dark: true); Txt(cityName(car.city), 13, .regular, Night.muted).lineLimit(1) } }
                    Spacer(minLength: 0); Txt(money(car.priceDay), 15, .heavy, Night.base).padding(.horizontal, 14).padding(.vertical, 9).background(Color.white, in: Capsule())
                }.padding(.horizontal, 18).frame(minHeight: 96)
            }.frame(width: width).background(Night.base).overlay(alignment: .topLeading) { badge.padding(14) }.clipShape(RoundedRectangle(cornerRadius: 32))
        }.buttonStyle(Press()).accessibilityLabel("\(car.title), \(money(car.priceDay))")
    }
    @ViewBuilder private var badge: some View { if car.host.badges.contains("superhost") { Tag(text: S.superhost(), icon: "trophy.fill", gold: true) } else if car.instantBook { Tag(text: S.instant(), icon: "bolt.fill") } }
}

/// Apple Maps. Spots are approximate until a trip is confirmed.
struct CarMap: View {
    let cars: [Car]; @Binding var selected: String?
    var body: some View {
        Map {
            ForEach(cars.filter { $0.lat != nil && $0.lng != nil }) { car in
                Annotation(car.title, coordinate: CLLocationCoordinate2D(latitude: car.lat ?? 0, longitude: car.lng ?? 0)) {
                    Button { selected = car.id } label: { Txt(number(car.priceDay), 14, .heavy, selected == car.id ? P.onPrimary : P.text).padding(.horizontal, 12).padding(.vertical, 7).background(selected == car.id ? P.primary : P.card, in: Capsule()).shadow(radius: 3) }.buttonStyle(.plain)
                }.annotationTitles(.hidden)
            }
        }
    }
}

// ---------------- Search ----------------
private struct Query: Equatable {
    var city: String?; var type: String?; var sort = "recommended"; var instant = false; var delivery = false; var trip = TripTime.next()
    var filters: Int { [city != nil, type != nil, instant, delivery, sort != "recommended"].filter { $0 }.count }
    var path: String {
        var u = URLComponents(); u.path = "/v1/cars"
        var items = [URLQueryItem(name: "start", value: trip.from), URLQueryItem(name: "end", value: trip.to), URLQueryItem(name: "sort", value: sort)]
        if let city { items.append(URLQueryItem(name: "city", value: city)) }
        if let type { items.append(URLQueryItem(name: "type", value: type)) }
        if instant { items.append(URLQueryItem(name: "instant", value: "true")) }
        if delivery { items.append(URLQueryItem(name: "delivery", value: "true")) }
        u.queryItems = items; return u.string ?? "/v1/cars"
    }
    mutating func clear() { self = Query(trip: trip) }
}
private struct Top: PreferenceKey { static var defaultValue: CGFloat = 0; static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) { value = nextValue() } }
private let HERO: CGFloat = 430

struct ExploreScreen: View {
    private struct Place: Identifiable { let id: String; let count: Int; let from: Double }
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @EnvironmentObject private var tabs: Tabs
    @State private var q = Query(); @State private var cars: [Car]?; @State private var problem: String?; @State private var map = false; @State private var sheet = false; @State private var pin: String?; @State private var scrolled = false
    private func find() async throws -> [Car] { let r: Items<Car> = try await session.api.get(q.path); return r.items }
    private var place: String { q.city.map(cityName) ?? S.allCities() }
    private var featured: [Car] { q.filters > 0 ? [] : Array((cars ?? []).filter { $0.reviews > 0 }.sorted { ($0.rating, $0.reviews) > ($1.rating, $1.reviews) }.prefix(5)) }
    /// Only cities that really have cars for these dates.
    private var places: [Place] {
        guard q.filters == 0 else { return [] }
        return Dictionary(grouping: cars ?? [], by: \.city).map { Place(id: $0.key, count: $0.value.count, from: $0.value.map(\.priceDay).min() ?? 0) }.sorted { ($0.count, $1.id) > ($1.count, $0.id) }
    }
    var body: some View {
        ZStack(alignment: .top) {
            if map, let cars, !cars.isEmpty { mapView(cars) } else { list }
        }
        .overlay(alignment: .bottom) { if cars?.isEmpty == false { mapButton } }
        .background(P.bg).toolbar(.hidden, for: .navigationBar).lightClock(!scrolled && !map)
        .load($cars, $problem, id: q) { try await find() }
        .sheet(isPresented: $sheet) { SearchSheet(q: $q, count: cars?.count) }
    }
    private var list: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                hero.background { GeometryReader { g in Color.clear.preference(key: Top.self, value: g.frame(in: .named("home")).maxY) } }
                kinds.padding(.vertical, 20); rails; filterRow.padding(.top, 24).padding(.bottom, 16); results.padding(.horizontal, 16); why.padding(20); owner.padding(16)
                Color.clear.frame(height: 60)
            }
        }
        .coordinateSpace(name: "home").ignoresSafeArea(edges: .top).refreshable { if let r = try? await find() { cars = r } }
        .onPreferenceChange(Top.self) { y in let v = y < 100; if v != scrolled { withAnimation(.easeOut(duration: 0.2)) { scrolled = v } } }
        .overlay(alignment: .top) { if scrolled { pill(daysText(q.trip.days)).padding(.horizontal, 16).padding(.vertical, 8).background(P.bg.ignoresSafeArea(edges: .top)) } }
    }
    private var hero: some View {
        DuskScene(road: 84, car: 0.7).frame(height: HERO + safeTop).padding(.bottom, 40)
            .overlay(alignment: .topLeading) {
                VStack(alignment: .leading, spacing: 20) {
                    HStack { Txt(S.appName(), 22, .heavy, .white); Spacer(); account }
                    VStack(alignment: .leading, spacing: 6) { Txt(L("وين مشوارك؟", "Where to next?"), 40, .heavy, .white); Txt(S.tagline(), 16, .regular, Night.muted).frame(maxWidth: 320, alignment: .leading) }.rise()
                }.padding(20).padding(.top, safeTop)
            }
            .overlay(alignment: .bottom) { searchCard.padding(.horizontal, 16) }
    }
    private var account: some View {
        Button { if session.me == nil { nav.go(.auth) } else { tabs.at = 4 } } label: { Txt(session.me.map { "\(S.welcome()) \($0.user.name.split(separator: " ").first.map(String.init) ?? "")" } ?? S.signIn(), 14, .semibold, .white).padding(.horizontal, 16).frame(minHeight: 44).background(Night.glass, in: Capsule()).overlay(Capsule().stroke(Night.line)) }.buttonStyle(Press())
    }
    private var searchCard: some View {
        Button { sheet = true } label: {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 0) { Muted(L("من وين", "Pick up")); Txt(place, 16, .bold).lineLimit(1) }.frame(maxWidth: .infinity, alignment: .leading)
                Rectangle().fill(P.line).frame(width: 1, height: 34)
                VStack(alignment: .leading, spacing: 0) { Muted("\(L("متى", "When")) · \(daysText(q.trip.days))"); Txt(shortDay(q.trip.from), 16, .bold).lineLimit(1) }.frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "magnifyingglass").font(.system(size: 20, weight: .semibold)).foregroundStyle(P.onPrimary).frame(width: 52, height: 52).background(P.primary, in: Circle())
            }.padding(.leading, 20).padding(.trailing, 12).padding(.vertical, 12).panel().shadow(color: .black.opacity(0.16), radius: 14, y: 8)
        }.buttonStyle(Press()).accessibilityLabel("\(S.search()): \(place), \(daysText(q.trip.days))").accessibilityIdentifier("search")
    }
    private func pill(_ extra: String) -> some View {
        Button { sheet = true } label: { HStack(spacing: 10) { Image(systemName: "magnifyingglass").foregroundStyle(P.primary); Txt("\(place) · \(shortDay(q.trip.from))", 15, .bold).lineLimit(1); Spacer(); Muted(extra, 14) }.padding(.horizontal, 18).frame(minHeight: 50).background(P.card, in: Capsule()).overlay(Capsule().stroke(P.line)).shadow(color: .black.opacity(0.1), radius: 6, y: 3) }.buttonStyle(Press())
    }
    private func rail<C: View>(_ gap: CGFloat = 12, @ViewBuilder _ content: () -> C) -> some View { ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: gap) { content() }.padding(.horizontal, 16).padding(.vertical, 2) } }
    private func kind(_ x: String) -> some View {
        let on = q.type == x
        return Button { q.type = on ? nil : x } label: { VStack(spacing: 6) { CarArt(type: x, width: 78, flip: session.arabic, lights: false); Txt(typeName(x), 14, .semibold, on ? P.bg : P.text) }.frame(width: 104, height: 88).panel(20, on ? P.ink : P.card, on ? P.ink : P.line) }.buttonStyle(Press()).accessibilityAddTraits(on ? .isSelected : [])
    }
    private var kinds: some View { rail(10) { ForEach(TYPES, id: \.self) { kind($0) } } }
    @ViewBuilder private var rails: some View {
        if featured.count > 1 { VStack(alignment: .leading, spacing: 14) { H2(L("الأعلى تقييماً", "Loved by renters")).padding(.horizontal, 20); rail { ForEach(Array(featured.enumerated()), id: \.element.id) { i, c in FeatureCard(car: c, width: 300).rise(i) } } }.padding(.bottom, 28) }
        if places.count > 1 { VStack(alignment: .leading, spacing: 14) { H2(L("وين رايح؟", "Pick a place")).padding(.horizontal, 20); rail { ForEach(places) { p in PlaceCard(city: p.id, title: cityName(p.id), subtitle: "\(carsText(p.count)) · \(L("من", "from")) \(money(p.from))") { q.city = p.id } } } }.padding(.bottom, 28) }
        if q.filters == 0 { helper.padding(.horizontal, 16) }
    }
    private var helper: some View {
        Button { tabs.at = 2 } label: {
            HStack(spacing: 14) { Image(systemName: "sparkles").foregroundStyle(P.onPrimary).frame(width: 48, height: 48).background(P.primary, in: Circle()); VStack(alignment: .leading, spacing: 2) { Txt(L("احكيلنا ميزانيتك", "Tell us your budget"), 17, .heavy); Muted(L("المساعد بلاقيلك السيارة الأنسب إلها", "The assistant finds the car that fits it"), 14) }; Spacer(minLength: 0); Image(systemName: "arrow.forward").foregroundStyle(P.primary) }.padding(18).background(P.primarySoft, in: RoundedRectangle(cornerRadius: 24))
        }.buttonStyle(Press())
    }
    private var filterRow: some View {
        VStack(alignment: .leading, spacing: 14) {
            H2(cars.map { L("متاح \(carsText($0.count))", "\(carsText($0.count)) available") } ?? L("عم ندوّر…", "Searching…")).padding(.horizontal, 20)
            rail(8) {
                Chip(q.filters > 0 ? "\(S.filters()) (\(q.filters))" : S.filters(), on: q.filters > 0, icon: "slider.horizontal.3") { sheet = true }
                Chip(L("الأرخص", "Lowest price"), on: q.sort == "price_asc", icon: "tag") { q.sort = q.sort == "price_asc" ? "recommended" : "price_asc" }
                Chip(L("الأعلى تقييماً", "Top rated"), on: q.sort == "rating", icon: "star") { q.sort = q.sort == "rating" ? "recommended" : "rating" }
                Chip(S.instant(), on: q.instant, icon: "bolt.fill") { q.instant.toggle() }
                Chip(L("توصيل لعندك", "Delivered to you"), on: q.delivery, icon: "location.fill") { q.delivery.toggle() }
            }
        }
    }
    @ViewBuilder private var results: some View {
        ErrorBox(problem)
        if let cars { if cars.isEmpty { EmptyNote(S.noCars()); if q.filters > 0 { Btn(L("امسح الفلاتر", "Clear filters"), kind: .ghost) { q.clear() } } }; ForEach(cars) { CarCard(car: $0).padding(.bottom, 28) } } else if problem == nil { ForEach(0..<2, id: \.self) { _ in RoundedRectangle(cornerRadius: 24).fill(P.chip).frame(height: 300).padding(.bottom, 14) } }
    }
    private func reason(_ icon: String, _ title: String, _ text: String) -> some View { HStack(alignment: .top, spacing: 16) { Image(systemName: icon).font(.system(size: 22)).foregroundStyle(P.primary).frame(width: 28); VStack(alignment: .leading, spacing: 2) { Txt(title, 17, .bold); Muted(text, 15) } } }
    private var why: some View {
        VStack(alignment: .leading, spacing: 20) {
            H2(L("ليش مشوار؟", "Why Mishwar"))
            reason("checkmark.shield.fill", L("ناس موثّقة", "Verified people"), L("الكل بيوثّق هويته قبل ما يستأجر أو يأجّر.", "Everyone verifies their ID before renting or hosting."))
            reason("camera.fill", L("صور قبل وبعد", "Photos before and after"), L("السيارة بتتصوّر عند الاستلام والتسليم، فبيضل في دليل.", "The car is photographed at pick-up and return, so there is always a record."))
            reason("doc.text.fill", L("السعر واضح من الأول", "The full price up front"), L("المجموع اللي بتشوفه شامل رسوم الخدمة والحماية.", "The total you see includes the service fee and protection."))
        }
    }
    private var owner: some View {
        DuskScene(type: "luxury", flip: !session.arabic, road: 50, car: 0.62).frame(height: 330)
            .overlay(alignment: .topLeading) {
                VStack(alignment: .leading, spacing: 6) {
                    Txt(S.listYourCar(), 26, .heavy, .white); Txt(S.becomeHost(), 15, .regular, Night.muted)
                    Button { nav.go(session.me == nil ? .auth : session.me?.user.kycStatus == "verified" ? .newCar : .verify) } label: { Txt(S.newCar(), 15, .bold, Night.base).padding(.horizontal, 22).frame(minHeight: 48).background(Color.white, in: Capsule()) }.buttonStyle(Press()).padding(.top, 10)
                }.padding(22)
            }.clipShape(RoundedRectangle(cornerRadius: 32))
    }
    private var mapButton: some View {
        Button { withAnimation { map.toggle() }; pin = nil } label: { HStack { Image(systemName: map ? "list.bullet" : "map.fill").foregroundStyle(P.bg); Txt(map ? L("القائمة", "List") : L("الخريطة", "Map"), 15, .bold, P.bg) }.padding(.horizontal, 20).frame(minHeight: 48).background(P.ink, in: Capsule()).shadow(color: .black.opacity(0.25), radius: 8, y: 4) }.buttonStyle(Press()).padding(.bottom, 10).accessibilityIdentifier("map")
    }
    private func mapView(_ cars: [Car]) -> some View {
        CarMap(cars: cars, selected: $pin).ignoresSafeArea()
            .overlay(alignment: .top) { VStack(spacing: 8) { pill(carsText(cars.count)); if pin == nil { Txt(L("اضغط على سعر لتشوف السيارة. المواقع تقريبية لحد ما يتأكد الحجز.", "Tap a price to see the car. Spots are approximate until a trip is confirmed."), 13).multilineTextAlignment(.center).padding(10).background(P.card.opacity(0.92), in: RoundedRectangle(cornerRadius: 14)) } }.padding(.horizontal, 16).padding(.vertical, 8) }
            .overlay(alignment: .bottom) { if let car = cars.first(where: { $0.id == pin }) { CarCard(car: car, height: 120).padding(10).panel().padding(.horizontal, 16).padding(.bottom, 66) } }
    }
}
private struct SearchSheet: View {
    @Binding var q: Query; let count: Int?
    @Environment(\.dismiss) private var dismiss
    private var label: String { guard let count else { return L("عم ندوّر…", "Searching…") }; return count == 0 ? L("ما في نتائج", "No results") : L("اعرض \(carsText(count))", "Show \(carsText(count))") }
    var body: some View {
        SheetBody(title: L("خطّط مشوارك", "Plan your trip")) {
            H2(S.whereTo()); Flow { Chip(S.allCities(), on: q.city == nil) { q.city = nil }; ForEach(CITIES, id: \.self) { c in Chip(cityName(c), on: q.city == c) { q.city = q.city == c ? nil : c } } }
            H2(L("متى وكم يوم؟", "When, and for how long?")); TripDates(trip: $q.trip)
            H2(S.type()); Flow { ForEach(TYPES, id: \.self) { t in Chip(typeName(t), on: q.type == t) { q.type = q.type == t ? nil : t } } }
            H2(L("الترتيب والحجز", "Sort and booking"))
            Flow { Chip(S.instant(), on: q.instant, icon: "bolt.fill") { q.instant.toggle() }; Chip(S.sortRecommended(), on: q.sort == "recommended") { q.sort = "recommended" }; Chip(S.sortPrice(), on: q.sort == "price_asc") { q.sort = "price_asc" }; Chip(S.sortRating(), on: q.sort == "rating") { q.sort = "rating" } }
        } footer: { Btn(label) { dismiss() }.disabled((count ?? 0) == 0) }
    }
}
