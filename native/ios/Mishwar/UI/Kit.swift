import SwiftUI

// ---------------- Colours, the same in every Mishwar app ----------------
func pair(_ light: UInt32, _ dark: UInt32) -> Color {
    func ui(_ v: UInt32) -> UIColor { UIColor(red: CGFloat(v >> 16 & 255) / 255, green: CGFloat(v >> 8 & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1) }
    return Color(uiColor: UIColor { $0.userInterfaceStyle == .dark ? ui(dark) : ui(light) })
}
enum P {
    static let bg = pair(0xF5F3EE, 0x07090D), card = pair(0xFFFFFF, 0x10141B), ink = pair(0x0A0E14, 0xF4F2EC), text = pair(0x12161D, 0xECEDEE), muted = pair(0x5E6572, 0x9BA3B0), line = pair(0xE5E1D8, 0x202733)
    static let primary = pair(0x077A56, 0x35D19A), onPrimary = pair(0xFFFFFF, 0x04150E), primarySoft = pair(0xDDF2E8, 0x0D2B22), gold = pair(0x8A6610, 0xE9C35A), star = pair(0xD99A17, 0xF0BE4B), goldSoft = pair(0xFAF0D2, 0x2A2210), danger = pair(0xC4281C, 0xFF8A7E), dangerSoft = pair(0xFCEAE7, 0x371614)
    static let info = pair(0x1D5BD6, 0x7DB0FF), chip = pair(0xEBE8E0, 0x1A202B), hero1 = pair(0x070B12, 0x05070B), hero2 = pair(0x2B2A4A, 0x211F3A), heart = pair(0xFF5A5F, 0xFF5A5F), goldDeep = pair(0x7A590C, 0x7A590C)
    /// Night, the car's own shade, then a warm floor.
    static func car(_ type: String) -> LinearGradient {
        let c: [UInt32]
        switch type {
        case "economy": c = [0x0B2B26, 0x1B6B57, 0xE9B872]
        case "suv": c = [0x22170E, 0x8A5A2B, 0xF2C27E]
        case "luxury": c = [0x0B0B0D, 0x3A3122, 0xD8B25C]
        case "van": c = [0x131A2B, 0x4C5F8C, 0xD9C4B0]
        case "pickup": c = [0x1E130D, 0x7A4B32, 0xEDB27A]
        case "electric": c = [0x06242C, 0x0E7C86, 0xA9E9D0]
        case "sports": c = [0x1F0708, 0x9A2A21, 0xFFB067]
        default: c = [0x0C1730, 0x33508A, 0xE7A27C]
        }
        return LinearGradient(stops: [.init(color: hex(c[0]), location: 0), .init(color: hex(c[1]), location: 0.62), .init(color: hex(c[2]), location: 1)], startPoint: .top, endPoint: .bottom)
    }
}

// ---------------- Type and touch ----------------
/// Alexandria for titles, IBM Plex Sans Arabic for everything else: one voice in both languages.
func face(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
    let name: String
    switch weight { case .heavy, .black: name = "Alexandria-Bold"; case .bold: name = "IBMPlexSansArabic-Bold"; case .semibold, .medium: name = "IBMPlexSansArabic-SemiBold"; default: name = "IBMPlexSansArabic-Regular" }
    return .custom(name, fixedSize: size)
}
/// The surface gives a little while pressed.
struct Press: ButtonStyle { func makeBody(configuration: Configuration) -> some View { configuration.label.contentShape(Rectangle()).scaleEffect(configuration.isPressed ? 0.97 : 1).animation(.easeOut(duration: 0.16), value: configuration.isPressed) } }
/// Slides up softly when it first appears; stands still with Reduce Motion.
private struct RiseIn: ViewModifier {
    let index: Int
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var shown = false
    func body(content: Content) -> some View { content.opacity(shown || still ? 1 : 0).offset(y: shown || still ? 0 : 18).onAppear { withAnimation(.easeOut(duration: 0.42).delay(Double(min(index, 6)) * 0.06)) { shown = true } } }
}
extension View {
    func rise(_ index: Int = 0) -> some View { modifier(RiseIn(index: index)) }
    /// A rounded panel with a thin edge.
    func panel(_ radius: CGFloat = 24, _ color: Color = P.card, _ edge: Color = P.line) -> some View { background(color, in: RoundedRectangle(cornerRadius: radius)).clipShape(RoundedRectangle(cornerRadius: radius)).overlay(RoundedRectangle(cornerRadius: radius).stroke(edge)) }
}
@MainActor var safeTop: CGFloat { (UIApplication.shared.connectedScenes.first as? UIWindowScene)?.keyWindow?.safeAreaInsets.top ?? 47 }

// ---------------- Text and number formats ----------------
extension T { func callAsFunction() -> String { of(Lang.current) } }
/// One-off text used in a single place.
func L(_ ar: String, _ en: String) -> String { Lang.current == "ar" ? ar : en }
func number(_ n: Double) -> String { n == n.rounded() ? String(Int(n)) : String(format: "%.2f", n) }
func money(_ n: Double) -> String { "\(number(n)) \(S.jod())" }
func daysText(_ n: Int) -> String {
    if Lang.current != "ar" { return n == 1 ? "1 day" : "\(n) days" }
    switch n { case 1: return "يوم"; case 2: return "يومين"; case 3...10: return "\(n) أيام"; default: return "\(n) يوم" }
}
let jordan = TimeZone(secondsFromGMT: 3 * 3600)!
/// Reads "2026-12-22T07:00:00Z", the same with milliseconds, and "2026-12-22 07:00:00".
func parse(_ s: String) -> Date {
    let text = s.hasSuffix("Z") ? s : s.replacingOccurrences(of: " ", with: "T") + "Z"
    let f = ISO8601DateFormatter(); if let d = f.date(from: text) { return d }
    f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return f.date(from: text) ?? Date(timeIntervalSince1970: 0)
}
func iso(_ d: Date) -> String { ISO8601DateFormatter().string(from: d) }
func format(_ d: Date, _ pattern: String, zone: TimeZone = .current) -> String {
    let f = DateFormatter(); f.locale = Locale(identifier: Lang.current == "ar" ? "ar_JO" : "en_GB"); f.calendar = Calendar(identifier: .gregorian); f.timeZone = zone; f.dateFormat = pattern
    return f.string(from: d)
}
func shortDay(_ s: String) -> String { format(parse(s), "d MMMM") }
func date(_ s: String, _ pattern: String = "EEE d MMM · HH:mm") -> String { format(parse(s), pattern) }

private let cities = ["Amman": "عمّان", "Irbid": "إربد", "Zarqa": "الزرقاء", "Aqaba": "العقبة", "Salt": "السلط", "Madaba": "مادبا", "Jerash": "جرش", "Karak": "الكرك", "Mafraq": "المفرق", "Dead Sea": "البحر الميت"]
let CITIES = ["Amman", "Irbid", "Zarqa", "Aqaba", "Salt", "Madaba", "Jerash", "Karak", "Mafraq", "Dead Sea"]
let TYPES = ["economy", "sedan", "suv", "luxury", "van", "electric", "pickup", "sports"]
func cityName(_ c: String) -> String { Lang.current == "ar" ? cities[c] ?? c : c }
func typeName(_ t: String) -> String { S.get(t == "pickup" ? "pickup_t" : t)() }
func perText(_ price: Double, _ per: String) -> String { "\(money(price)) \(per == "day" ? L("/يوم", "/day") : L("/رحلة", "/trip"))" }

// ---------------- Navigation ----------------
enum Route: Hashable { case auth, verify, car(String), book(String, String?, Int?, String?), trip(String), chat(String), inspection(String, String), review(String), user(String), favorites, alerts, credits, rewards, security, privacy, legal, host, newCar, photos(String), calendar(String), pricing(String), earnings, admin }
@MainActor final class Nav: ObservableObject {
    @Published var path: [Route] = []
    func go(_ r: Route) { path.append(r) }
    func back() { if !path.isEmpty { path.removeLast() } }
    func replace(_ r: Route) { back(); go(r) }
}

// ---------------- Loading data and running actions ----------------
private func quiet(_ e: Error) -> Bool { e is CancellationError || Task.isCancelled }
extension View {
    /// Loads when the screen appears, each time the user comes back to it, and when the id changes.
    func load<A, K: Equatable>(_ data: Binding<A?>, _ problem: Binding<String?>, id: K, _ get: @escaping @MainActor () async throws -> A) -> some View {
        task(id: id) { @MainActor in
            do { data.wrappedValue = try await get(); problem.wrappedValue = nil } catch { if !quiet(error) { problem.wrappedValue = error.localizedDescription } }
        }
    }
}
/// Runs one action at a time and keeps its error for the screen to show.
@MainActor final class Runner: ObservableObject {
    @Published var busy: String?
    @Published var error: String?
    func run(_ name: String = "x", _ work: @escaping @MainActor () async throws -> Void) {
        guard busy == nil else { return }
        busy = name; error = nil
        Task { @MainActor in
            do { try await work() } catch { if !(error is CancellationError) { self.error = error.localizedDescription } }
            self.busy = nil
        }
    }
}

// ---------------- Layout ----------------
struct Page<Content: View>: View {
    var title = ""
    @ViewBuilder let content: Content
    var body: some View {
        ScrollView { VStack(alignment: .leading, spacing: 14) { content }.padding(16).padding(.bottom, 24).frame(maxWidth: 700).frame(maxWidth: .infinity) }
            .background(P.bg).scrollDismissesKeyboard(.interactively).navigationTitle(title).navigationBarTitleDisplayMode(.inline).toolbarBackground(P.bg, for: .navigationBar)
    }
}
/// A page that shows its data, or a spinner, or what went wrong.
struct LoadedPage<A, Content: View>: View {
    let title: String; let data: A?; let problem: String?
    @ViewBuilder let content: (A) -> Content
    var body: some View { Page(title: title) { ErrorBox(problem); if let data { content(data) } else if problem == nil { Spinner() } } }
}
struct Spinner: View { var body: some View { ProgressView().tint(P.primary).frame(maxWidth: .infinity).padding(40) } }
struct Card<Content: View>: View {
    var color = P.card; var border = P.line
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content }.frame(maxWidth: .infinity, alignment: .leading).padding(16)
            .background(color, in: RoundedRectangle(cornerRadius: 24)).overlay(RoundedRectangle(cornerRadius: 24).stroke(border))
    }
}
/// Wraps its items onto new lines.
struct Flow: Layout {
    var gap: CGFloat = 8
    private func rows(_ width: CGFloat, _ items: Subviews) -> [(CGPoint, CGSize)] {
        var x: CGFloat = 0, y: CGFloat = 0, high: CGFloat = 0, out: [(CGPoint, CGSize)] = []
        for i in items {
            let size = i.sizeThatFits(ProposedViewSize(width: width, height: nil))
            if x > 0, x + size.width > width { x = 0; y += high + gap; high = 0 }
            out.append((CGPoint(x: x, y: y), size)); x += size.width + gap; high = max(high, size.height)
        }
        return out
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let r = rows(proposal.width ?? .infinity, subviews)
        return CGSize(width: r.map { $0.0.x + $0.1.width }.max() ?? 0, height: r.map { $0.0.y + $0.1.height }.max() ?? 0)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (view, place) in zip(subviews, rows(bounds.width, subviews)) { view.place(at: CGPoint(x: bounds.minX + place.0.x, y: bounds.minY + place.0.y), proposal: ProposedViewSize(place.1)) }
    }
}

// ---------------- Text ----------------
struct Txt: View {
    let text: String; var size: CGFloat = 15; var weight: Font.Weight = .regular; var color = P.text
    @ScaledMetric(relativeTo: .body) private var scale: CGFloat = 1 // follows the text size set on the iPhone
    init(_ text: String, _ size: CGFloat = 15, _ weight: Font.Weight = .regular, _ color: Color = P.text) { self.text = text; self.size = size; self.weight = weight; self.color = color }
    var body: some View { Text(verbatim: text).font(face(size * scale, weight)).foregroundStyle(color).fixedSize(horizontal: false, vertical: true) }
}
struct Muted: View { let text: String; let size: CGFloat; init(_ text: String, _ size: CGFloat = 13) { self.text = text; self.size = size }; var body: some View { Txt(text, size, .regular, P.muted) } }
struct Centered: View { let text: String; init(_ text: String) { self.text = text }; var body: some View { Muted(text, 12).multilineTextAlignment(.center).frame(maxWidth: .infinity) } }
struct H1: View { let text: String; init(_ text: String) { self.text = text }; var body: some View { Txt(text, 28, .heavy).accessibilityAddTraits(.isHeader) } }
struct H2: View { let text: String; init(_ text: String) { self.text = text }; var body: some View { Txt(text.prefix(1).uppercased() + text.dropFirst(), 20, .heavy).accessibilityAddTraits(.isHeader) } }
struct Pair: View {
    let label: String; let value: String; var bold = false; var color = P.text
    init(_ label: String, _ value: String, bold: Bool = false, color: Color = P.text) { self.label = label; self.value = value; self.bold = bold; self.color = color }
    var body: some View { HStack { Txt(label, 15, bold ? .bold : .regular, bold ? P.text : P.muted); Spacer(); Txt(value, bold ? 17 : 15, bold ? .heavy : .semibold, color) }.accessibilityElement(children: .combine) }
}
struct ErrorBox: View { let text: String?; init(_ text: String?) { self.text = text }; var body: some View { if let text { Txt(text, 14, .regular, P.danger).frame(maxWidth: .infinity, alignment: .leading).padding(12).background(P.dangerSoft, in: RoundedRectangle(cornerRadius: 14)) } } }
struct EmptyNote: View { let text: String; var icon = "car.fill"; init(_ text: String, icon: String = "car.fill") { self.text = text; self.icon = icon }; var body: some View { VStack(spacing: 10) { Image(systemName: icon).font(.system(size: 42)).foregroundStyle(P.muted); Muted(text, 15).multilineTextAlignment(.center) }.frame(maxWidth: .infinity).padding(32) } }

// ---------------- Controls ----------------
struct Btn: View {
    enum Kind { case primary, ghost, danger, dark, gold }
    let title: String; let icon: String?; let kind: Kind; let small: Bool; let busy: Bool; let action: () -> Void
    @Environment(\.isEnabled) private var enabled
    init(_ title: String, icon: String? = nil, kind: Kind = .primary, small: Bool = false, busy: Bool = false, action: @escaping () -> Void) { self.title = title; self.icon = icon; self.kind = kind; self.small = small; self.busy = busy; self.action = action }
    private var back: Color { switch kind { case .primary: return P.primary; case .ghost: return .clear; case .danger: return P.danger; case .dark: return P.ink; case .gold: return P.gold } }
    private var front: Color { switch kind { case .ghost: return P.text; case .dark: return P.bg; case .primary: return P.onPrimary; default: return P.card } }
    var body: some View {
        Button { if !busy { action() } } label: {
            HStack(spacing: 8) {
                if busy { ProgressView().tint(front) } else { if let icon { Image(systemName: icon) }; Text(verbatim: title).lineLimit(1) }
            }
            .font(face(small ? 14 : 16, .bold)).foregroundStyle(front).padding(.horizontal, small ? 14 : 18).frame(maxWidth: small ? nil : .infinity, minHeight: small ? 44 : 54)
            .background(back, in: Capsule()).overlay(Capsule().stroke(kind == .ghost ? P.line : .clear)).opacity(enabled ? 1 : 0.45)
        }
        .buttonStyle(Press())
    }
}
struct Chip: View {
    let label: String; let on: Bool; let icon: String?; let action: () -> Void
    init(_ label: String, on: Bool = false, icon: String? = nil, action: @escaping () -> Void) { self.label = label; self.on = on; self.icon = icon; self.action = action }
    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) { if let icon { Image(systemName: icon).font(.system(size: 12)) }; Text(verbatim: label).lineLimit(1) }.font(face(14, .semibold)).foregroundStyle(on ? P.bg : P.text).padding(.horizontal, 16).frame(minHeight: 44).background(on ? P.ink : P.card, in: Capsule()).overlay(Capsule().stroke(on ? P.ink : P.line))
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
}
struct Choice: View {
    let label: String; let values: [String]; @Binding var value: String; let name: (String) -> String
    var body: some View { VStack(alignment: .leading, spacing: 6) { Txt(label, 13, .semibold, P.muted); Flow { ForEach(values, id: \.self) { v in Chip(name(v), on: v == value) { value = v } } } } }
}
enum Caps { case never, words, sentences, characters
    var style: TextInputAutocapitalization { switch self { case .never: return .never; case .words: return .words; case .sentences: return .sentences; case .characters: return .characters } }
}
struct Field: View {
    let label: String; @Binding var text: String; var hint: String?; var placeholder = ""; var keyboard: UIKeyboardType = .default; var content: UITextContentType?; var secure = false; var caps = Caps.sentences; var lines = 1; var limit = 200
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Txt(label, 13, .semibold, P.muted)
            Group { if secure { SecureField(placeholder, text: $text) } else if lines > 1 { TextField(placeholder, text: $text, axis: .vertical).lineLimit(lines...8) } else { TextField(placeholder, text: $text) } }
                .keyboardType(keyboard).textContentType(content).textInputAutocapitalization(caps.style).autocorrectionDisabled(keyboard != .default || caps == .characters).foregroundStyle(P.text).padding(14).background(P.card, in: RoundedRectangle(cornerRadius: 14)).overlay(RoundedRectangle(cornerRadius: 14).stroke(P.line)).accessibilityLabel(label)
                .onChange(of: text) { _, new in if new.count > limit { text = String(new.prefix(limit)) } }
            if let hint { Muted(hint, 12) }
        }
    }
}
struct Switcher: View {
    let label: String; var sub: String?; @Binding var on: Bool
    var body: some View { Toggle(isOn: $on) { VStack(alignment: .leading) { Txt(label, 15, .semibold); if let sub { Muted(sub, 12) } } }.tint(P.primary) }
}
struct ListItem: View {
    let icon: String; let title: String; let sub: String?; let action: () -> Void
    init(_ icon: String, _ title: String, sub: String? = nil, action: @escaping () -> Void) { self.icon = icon; self.title = title; self.sub = sub; self.action = action }
    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).frame(width: 36, height: 36).background(P.chip, in: RoundedRectangle(cornerRadius: 10)).foregroundStyle(P.text)
                VStack(alignment: .leading) { Txt(title, 15, .semibold); if let sub { Muted(sub) } }
                Spacer(); Image(systemName: "chevron.forward").foregroundStyle(P.muted)
            }.padding(.vertical, 6).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }
}

// ---------------- Ratings and badges ----------------
struct Stars: View {
    let value: Double; let count: Int?
    init(_ value: Double, _ count: Int? = nil) { self.value = value; self.count = count }
    init(_ s: Score) { value = s.avg; count = s.count }
    var body: some View {
        HStack(spacing: 3) { if value == 0 { Muted("★ —") } else { Image(systemName: "star.fill").font(.system(size: 12)).foregroundStyle(P.star); Txt(String(format: "%.1f", value), 14, .bold); if let count { Muted("(\(count))") } } }
            .accessibilityElement(children: .ignore).accessibilityLabel(String(format: "%.1f / 5", value))
    }
}
struct RatingInput: View {
    let label: String; @Binding var value: Int
    var body: some View { HStack { Txt(label); Spacer(); ForEach(1...5, id: \.self) { n in Button { value = n } label: { Image(systemName: n <= value ? "star.fill" : "star").font(.system(size: 22)).foregroundStyle(P.star).frame(width: 40, height: 44) }.buttonStyle(.plain).accessibilityLabel("\(label) \(n)") } } }
}
struct Badges: View {
    let list: [String]
    init(_ list: [String]) { self.list = list }
    private func icon(_ b: String) -> String { switch b { case "verified": return "checkmark.shield.fill"; case "superhost": return "trophy.fill"; case "fast_responder": return "bolt.fill"; default: return "rosette" } }
    var body: some View { if !list.isEmpty { Flow(gap: 6) { ForEach(list, id: \.self) { b in HStack(spacing: 4) { Image(systemName: icon(b)).font(.system(size: 11)).foregroundStyle(b == "superhost" ? P.gold : P.primary); Txt(S.get(b)(), 12, .semibold) }.padding(.horizontal, 8).padding(.vertical, 4).background(b == "superhost" ? P.goldSoft : P.primarySoft, in: Capsule()) } } } }
}
struct StatusPill: View {
    let status: String
    init(_ status: String) { self.status = status }
    private var color: Color { switch status { case "pending": return P.gold; case "approved": return P.info; case "confirmed", "active": return P.primary; case "cancelled", "declined": return P.danger; default: return P.muted } }
    var body: some View { Txt(S.get("status_\(status)")(), 12, .bold, color).padding(.horizontal, 10).padding(.vertical, 4).background(color.opacity(0.14), in: Capsule()) }
}
struct Initial: View { let name: String; let size: CGFloat; var back = P.primarySoft; var front = P.primary; var body: some View { Text(verbatim: String(name.prefix(1))).font(face(size * 0.4, .heavy)).foregroundStyle(front).frame(width: size, height: size).background(back, in: Circle()).accessibilityHidden(true) } }

/// A box to take or show one photo.
struct PhotoBox: View {
    let label: String; let photo: Data?; let action: () -> Void
    var body: some View {
        Button(action: action) {
            ZStack {
                P.card
                if let photo, let image = UIImage(data: photo) { Image(uiImage: image).resizable().scaledToFill() }
                VStack(spacing: 2) { Image(systemName: photo == nil ? "camera.fill" : "checkmark.circle.fill").foregroundStyle(photo == nil ? P.primary : .white); Txt(label, 12, .semibold, photo == nil ? P.text : .white) }.padding(6).background(photo == nil ? Color.clear : Color.black.opacity(0.55), in: RoundedRectangle(cornerRadius: 10))
            }
        }.buttonStyle(.plain)
    }
}
extension PhotoBox { func frame(photo width: CGFloat?, _ height: CGFloat) -> some View { frame(maxWidth: width ?? .infinity).frame(width: width, height: height).clipShape(RoundedRectangle(cornerRadius: 14)).overlay(RoundedRectangle(cornerRadius: 14).stroke(P.primary, lineWidth: 2)) } }

/// Bottom sheet with a scrolling body and a button that always stays in reach.
struct SheetBody<Content: View, Footer: View>: View {
    let title: String
    @ViewBuilder let content: Content
    @ViewBuilder let footer: Footer
    var body: some View {
        ScrollView { VStack(alignment: .leading, spacing: 16) { Txt(title, 24, .heavy); content }.frame(maxWidth: .infinity, alignment: .leading).padding(20).padding(.top, 8) }
            .safeAreaInset(edge: .bottom) { footer.padding(.horizontal, 20).padding(.vertical, 12).background(P.bg) }
            .background(P.bg).presentationDetents([.large]).presentationDragIndicator(.visible)
    }
}
