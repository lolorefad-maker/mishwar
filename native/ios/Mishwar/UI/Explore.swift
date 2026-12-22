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
            Button { days = max(1, days - 1) } label: { Image(systemName: "minus.circle.fill").font(.system(size: 28)).foregroundStyle(P.text) }.accessibilityLabel(L("يوم أقل", "One day less"))
            Spacer(); Txt(daysText(days), 16, .bold); Spacer()
            Button { days = min(60, days + 1) } label: { Image(systemName: "plus.circle.fill").font(.system(size: 28)).foregroundStyle(P.primary) }.accessibilityLabel(L("يوم زيادة", "One day more"))
        }.buttonStyle(.plain).padding(10).background(P.chip, in: RoundedRectangle(cornerRadius: 14))
    }
}
struct TripDates: View {
    @Binding var trip: TripTime
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            DatePicker(S.pickup(), selection: $trip.start, in: Date()..., displayedComponents: [.date, .hourAndMinute]).font(.system(size: 15, weight: .semibold))
            DayStepper(days: $trip.days)
        }
    }
}

// ---------------- Car pictures and cards ----------------
struct CarHero: View {
    let car: Car; let height: CGFloat; var photo = 0
    var body: some View {
        ZStack {
            P.car(car.type)
            if car.photos.indices.contains(photo), let url = URL(string: car.photos[photo]) { AsyncImage(url: url) { $0.resizable().scaledToFill() } placeholder: { Color.clear } } else {
                VStack { Image(systemName: car.type == "electric" ? "bolt.car.fill" : car.type == "van" ? "bus.fill" : "car.side.fill").font(.system(size: height * 0.3)); Text(verbatim: car.make.uppercased()).font(.system(size: 13, weight: .bold)) }.foregroundStyle(.white.opacity(0.9))
            }
        }.frame(maxWidth: .infinity).frame(height: height).clipped().accessibilityElement(children: .ignore).accessibilityLabel(car.title)
    }
}
private struct Tag: View { let text: String; let icon: String; let color: Color; var body: some View { HStack(spacing: 4) { Image(systemName: icon).font(.system(size: 10)); Text(verbatim: text).font(.system(size: 11, weight: .bold)) }.foregroundStyle(.white).padding(.horizontal, 8).padding(.vertical, 4).background(color, in: Capsule()) } }
struct CarCard: View {
    let car: Car; var height: CGFloat = 190
    @EnvironmentObject private var nav: Nav
    var body: some View {
        Button { nav.go(.car(car.id)) } label: {
            VStack(alignment: .leading, spacing: 0) {
                CarHero(car: car, height: height).overlay(alignment: .topLeading) { HStack(spacing: 6) { if car.instantBook { Tag(text: S.instant(), icon: "bolt.fill", color: .black.opacity(0.7)) }; if car.host.badges.contains("superhost") { Tag(text: S.superhost(), icon: "trophy.fill", color: P.goldDeep) } }.padding(10) }
                details.padding(14)
            }.background(P.card, in: RoundedRectangle(cornerRadius: 20)).clipShape(RoundedRectangle(cornerRadius: 20))
        }.buttonStyle(.plain)
    }
    private var details: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack { Txt("\(car.title) \(String(car.year))", 16, .bold); Spacer(); if car.reviews > 0 { Stars(car.rating, car.reviews) } else { Txt(S.newListing(), 12, .bold, P.primary) } }
            Muted(cityName(car.city) + (car.area.map { " · \($0)" } ?? "")); Muted("\(car.seats) \(S.seats()) · \(S.get(car.transmission)()) · \(S.get(car.fuel)())")
            HStack { Txt(money(car.priceDay), 17, .heavy); Muted(S.perDay()); Spacer(); if let q = car.quote { Muted("\(S.total()): \(money(q.total))") } }
        }
    }
}

/// Apple Maps. Spots are approximate until a trip is confirmed.
struct CarMap: View {
    let cars: [Car]; @Binding var selected: String?
    var body: some View {
        Map {
            ForEach(cars.filter { $0.lat != nil && $0.lng != nil }) { car in
                Annotation(car.title, coordinate: CLLocationCoordinate2D(latitude: car.lat ?? 0, longitude: car.lng ?? 0)) {
                    Button { selected = car.id } label: { Txt(number(car.priceDay), 13, .heavy, selected == car.id ? P.onPrimary : P.text).padding(.horizontal, 10).padding(.vertical, 5).background(selected == car.id ? P.primary : P.card, in: Capsule()).shadow(radius: 2) }.buttonStyle(.plain)
                }.annotationTitles(.hidden)
            }
        }.frame(height: 420).clipShape(RoundedRectangle(cornerRadius: 20))
    }
}

// ---------------- Search ----------------
struct ExploreScreen: View {
    private struct Query: Equatable { var city: String?; var type: String?; var sort = "recommended"; var instant = false; var trip = TripTime.next() }
    @EnvironmentObject private var session: Session
    @EnvironmentObject private var nav: Nav
    @State private var q = Query(); @State private var cars: [Car]?; @State private var problem: String?; @State private var map = false; @State private var dates = false; @State private var pin: String?
    private func find() async throws -> [Car] {
        var u = URLComponents(); u.path = "/v1/cars"
        u.queryItems = [URLQueryItem(name: "start", value: q.trip.from), URLQueryItem(name: "end", value: q.trip.to), URLQueryItem(name: "sort", value: q.sort)]
        if let c = q.city { u.queryItems?.append(URLQueryItem(name: "city", value: c)) }
        if let t = q.type { u.queryItems?.append(URLQueryItem(name: "type", value: t)) }
        if q.instant { u.queryItems?.append(URLQueryItem(name: "instant", value: "true")) }
        let r: Items<Car> = try await session.api.get(u.string ?? "/v1/cars"); return r.items
    }
    var body: some View {
        ScrollView { LazyVStack(alignment: .leading, spacing: 14) { hero; filters; results.padding(.horizontal, 16); offer.padding(16) } }
            .background(P.bg).ignoresSafeArea(edges: .top).toolbar(.hidden, for: .navigationBar).load($cars, $problem, id: q) { try await find() }.refreshable { if let r = try? await find() { cars = r } }
    }
    private var hero: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Image(systemName: "car.fill").foregroundStyle(P.onPrimary).frame(width: 34, height: 34).background(P.primary, in: RoundedRectangle(cornerRadius: 10)); Txt(S.appName(), 22, .heavy, .white); Spacer()
                if let me = session.me { Txt("\(S.welcome()) \(me.user.name.split(separator: " ").first.map(String.init) ?? "") 👋", 15, .regular, .white.opacity(0.8)) } else { Button { nav.go(.auth) } label: { Txt(S.signIn(), 15, .bold, .white).padding(6) } }
            }
            Txt(S.tagline(), 15, .regular, .white.opacity(0.85))
            Button { withAnimation { dates.toggle() } } label: { Card { HStack { Image(systemName: "calendar").foregroundStyle(P.primary); Txt(date(q.trip.from), 15, .bold); Spacer(); Txt(daysText(q.trip.days), 15, .bold, P.primary) }; Muted(q.city.map(cityName) ?? S.allCities()) } }.buttonStyle(.plain)
            if dates { Card { TripDates(trip: $q.trip) } }
        }.padding(20).padding(.top, 50).background(P.hero).clipShape(UnevenRoundedRectangle(bottomLeadingRadius: 28, bottomTrailingRadius: 28))
    }
    private func row<C: View>(@ViewBuilder _ content: () -> C) -> some View { ScrollView(.horizontal, showsIndicators: false) { HStack(spacing: 8) { content() }.padding(.horizontal, 16) } }
    private var filters: some View {
        VStack(spacing: 8) {
            row { Chip(S.allCities(), on: q.city == nil, icon: "mappin") { q.city = nil }; ForEach(CITIES, id: \.self) { c in Chip(cityName(c), on: q.city == c) { q.city = q.city == c ? nil : c } } }
            row { Chip(S.instant(), on: q.instant, icon: "bolt.fill") { q.instant.toggle() }; ForEach(TYPES, id: \.self) { t in Chip(typeName(t), on: q.type == t) { q.type = q.type == t ? nil : t } } }
            row {
                Chip(map ? L("قائمة", "List") : L("خريطة", "Map"), on: map, icon: map ? "list.bullet" : "map.fill") { map.toggle() }
                Chip(S.sortRecommended(), on: q.sort == "recommended") { q.sort = "recommended" }; Chip(S.sortPrice(), on: q.sort == "price_asc") { q.sort = "price_asc" }; Chip(S.sortRating(), on: q.sort == "rating") { q.sort = "rating" }
            }
        }
    }
    @ViewBuilder private var results: some View {
        ErrorBox(problem)
        if let cars {
            if cars.isEmpty { EmptyNote(S.noCars()) } else if map {
                CarMap(cars: cars, selected: $pin)
                if let car = cars.first(where: { $0.id == pin }) { CarCard(car: car) } else { Centered(L("اضغط على سعر لتشوف السيارة. المواقع تقريبية لحد ما يتأكد الحجز.", "Tap a price to see the car. Spots are approximate until a trip is confirmed.")) }
            } else { ForEach(cars) { CarCard(car: $0) } }
        } else if problem == nil { Spinner() }
    }
    private var offer: some View {
        VStack(alignment: .leading, spacing: 10) {
            Txt("\(S.listYourCar()) 💸", 18, .heavy, .white); Txt(S.becomeHost(), 15, .regular, .white)
            Btn(S.newCar(), icon: "plus.circle.fill", kind: .dark, small: true) { nav.go(session.me == nil ? .auth : session.me?.user.kycStatus == "verified" ? .newCar : .verify) }
        }.frame(maxWidth: .infinity, alignment: .leading).padding(18).background(LinearGradient(colors: [pair(0x8A6610, 0x8A6610), P.goldDeep], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: 20))
    }
}
