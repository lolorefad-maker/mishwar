import SwiftUI

/// Colours of the always-dark scenes: hero, featured cards, booking bar.
enum Night {
    static let base = hex(0x070B12), bar = hex(0x0C1017), mint = hex(0x5FE3B2), amber = hex(0xFFB46B)
    static let line = Color.white.opacity(0.14), glass = Color.white.opacity(0.10), muted = Color.white.opacity(0.74)
}
func hex(_ v: UInt32, _ alpha: Double = 1) -> Color { Color(.sRGB, red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255, opacity: alpha) }

/// Reads the few SVG path commands the drawings use: M L C H V Z, and A for wheel arches (always half circles).
func svg(_ d: String) -> Path {
    var p = Path(); var at = CGPoint.zero; var command: Character = "M"; var n: [CGFloat] = []
    let need: [Character: Int] = ["M": 2, "L": 2, "C": 6, "H": 1, "V": 1, "A": 7]
    func run() {
        switch command {
        case "M": at = CGPoint(x: n[0], y: n[1]); p.move(to: at); command = "L"
        case "L": at = CGPoint(x: n[0], y: n[1]); p.addLine(to: at)
        case "H": at.x = n[0]; p.addLine(to: at)
        case "V": at.y = n[0]; p.addLine(to: at)
        case "C": at = CGPoint(x: n[4], y: n[5]); p.addCurve(to: at, control1: CGPoint(x: n[0], y: n[1]), control2: CGPoint(x: n[2], y: n[3]))
        case "A": // drawn right to left over the wheel, as two quarter curves
            let end = CGPoint(x: n[5], y: n[6]); let r = abs(at.x - end.x) / 2; let mid = CGPoint(x: (at.x + end.x) / 2, y: at.y - r); let c = r * 0.5523; let side: CGFloat = at.x > end.x ? 1 : -1
            p.addCurve(to: mid, control1: CGPoint(x: at.x, y: at.y - c), control2: CGPoint(x: mid.x + side * c, y: mid.y)); p.addCurve(to: end, control1: CGPoint(x: mid.x - side * c, y: mid.y), control2: CGPoint(x: end.x, y: end.y - c)); at = end
        default: break
        }
        n = []
    }
    var number = ""
    func flush() { if let v = Double(number) { n.append(CGFloat(v)); if n.count == need[command] { run() } }; number = "" }
    for ch in d { if ch.isLetter { flush(); if ch == "Z" { p.closeSubpath() } else { command = ch } } else if ch == " " || ch == "," { flush() } else { number.append(ch) } }
    flush(); return p
}

// ---------------- Drawn cars ----------------
/// Mishwar's own cars, side view in a 400 x 140 box: the class of car, never its real colour.
private struct Shape { let body: Path; let glass: [Path]; let wheels: [CGFloat]; let r: CGFloat; let line: Path; let lamp: CGFloat; let tail: CGFloat; let lampY: CGFloat }
private let SHAPES: [String: Shape] = {
    let sedan = Shape(body: svg("M20 92 C19 78 26 72 44 69 L94 62 C122 41 152 30 198 30 C240 30 264 43 294 63 L346 71 C372 75 384 84 384 98 C384 108 381 112 374 112 L374 112 L335 112 A30 30 0 0 0 277 112 L119 112 A30 30 0 0 0 61 112 L32 112 C22 112 21 104 20 92 Z"), glass: [svg("M116 62 C136 47 160 39 192 38 L192 63 L118 64 Z"), svg("M200 38 C232 38 252 48 274 63 L200 63 Z")], wheels: [90, 306], r: 25, line: svg("M44 82 C130 76 250 76 360 86"), lamp: 366, tail: 22, lampY: 84)
    var all = ["sedan": sedan, "luxury": sedan]
    all["electric"] = Shape(body: svg("M20 92 C19 78 26 72 44 69 L94 62 C122 41 152 30 198 30 C240 30 264 43 294 63 L346 71 C372 75 384 84 384 98 C384 108 381 112 374 112 L374 112 L335 112 A30 30 0 0 0 277 112 L119 112 A30 30 0 0 0 61 112 L32 112 C22 112 21 104 20 92 Z"), glass: [svg("M116 62 C136 47 160 39 192 38 L192 63 L118 64 Z"), svg("M200 38 C232 38 252 48 274 63 L200 63 Z")], wheels: [90, 306], r: 25, line: svg("M30 92 C130 84 260 84 372 94"), lamp: 366, tail: 22, lampY: 84)
    all["economy"] = Shape(body: svg("M34 90 C32 72 38 60 56 54 C78 38 118 28 176 28 C222 28 246 42 276 64 L328 73 C354 78 364 87 364 100 C364 109 361 112 354 112 L354 112 L321 112 A30 30 0 0 0 263 112 L123 112 A30 30 0 0 0 65 112 L46 112 C36 112 35 104 34 90 Z"), glass: [svg("M80 60 C100 44 130 37 168 36 L168 62 L82 64 Z"), svg("M177 36 C212 36 232 46 256 63 L177 62 Z")], wheels: [94, 292], r: 24, line: svg("M52 80 C130 75 240 76 342 88"), lamp: 346, tail: 36, lampY: 86)
    all["suv"] = Shape(body: svg("M54 84 C52 54 58 26 74 14 C96 6 140 4 186 5 C216 6 230 16 256 48 L324 57 C346 61 354 70 354 90 C354 107 352 112 346 112 L346 112 L321 112 A30 30 0 0 0 263 112 L141 112 A30 30 0 0 0 83 112 L62 112 C54 112 55 102 54 84 Z"), glass: [svg("M76 46 C78 28 84 18 100 16 L118 15 L118 47 Z"), svg("M126 15 L182 14 L182 48 L126 47 Z"), svg("M190 14 C212 15 220 22 240 49 L190 48 Z")], wheels: [112, 292], r: 28, line: svg("M62 68 C140 63 250 63 344 74"), lamp: 334, tail: 54, lampY: 70)
    all["van"] = Shape(body: svg("M44 86 C42 40 46 14 62 8 C110 0 214 0 258 6 C288 12 306 36 320 60 L346 70 C362 75 368 84 368 98 C368 109 365 112 358 112 L358 112 L335 112 A30 30 0 0 0 277 112 L129 112 A30 30 0 0 0 71 112 L54 112 C45 112 45 102 44 86 Z"), glass: [svg("M62 48 L64 24 C66 18 72 17 122 15 L122 49 Z"), svg("M131 15 L196 14 L196 50 L131 49 Z"), svg("M205 14 C252 14 264 22 292 57 L205 50 Z")], wheels: [100, 306], r: 26, line: svg("M54 74 C140 69 260 69 356 84"), lamp: 350, tail: 45, lampY: 80)
    all["pickup"] = Shape(body: svg("M30 82 L32 56 L162 54 L170 20 C188 10 214 8 242 10 C264 12 274 26 292 50 L342 57 C364 61 374 70 374 90 C374 107 371 112 364 112 L364 112 L337 112 A30 30 0 0 0 279 112 L127 112 A30 30 0 0 0 69 112 L40 112 C32 112 30 102 30 82 Z"), glass: [svg("M180 48 L185 26 C196 19 208 18 218 18 L218 49 Z"), svg("M226 18 C248 18 256 27 272 50 L226 49 Z")], wheels: [98, 308], r: 29, line: svg("M34 70 C140 66 270 66 362 76"), lamp: 354, tail: 31, lampY: 71)
    all["sports"] = Shape(body: svg("M18 92 C18 76 28 70 52 68 C86 64 104 58 128 48 C156 36 190 34 214 38 C244 43 264 56 290 68 C330 72 366 80 384 96 C390 104 388 112 378 112 L378 112 L343 112 A30 30 0 0 0 285 112 L117 112 A30 30 0 0 0 59 112 L30 112 C20 112 18 104 18 92 Z"), glass: [svg("M128 63 C150 48 176 43 200 44 L204 65 L132 67 Z"), svg("M210 45 C234 48 250 57 268 68 L213 66 Z")], wheels: [88, 314], r: 27, line: svg("M40 84 C130 74 240 80 368 94"), lamp: 360, tail: 20, lampY: 88)
    return all
}()
private extension GraphicsContext {
    /// A soft round glow stretched into an oval.
    func glow(_ cx: CGFloat, _ cy: CGFloat, _ rx: CGFloat, _ ry: CGFloat, _ stops: [Gradient.Stop]) {
        var g = self; g.translateBy(x: cx, y: cy); g.scaleBy(x: rx, y: ry)
        g.fill(Path(ellipseIn: CGRect(x: -1, y: -1, width: 2, height: 2)), with: .radialGradient(Gradient(stops: stops), center: .zero, startRadius: 0, endRadius: 1))
    }
    func box(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ c: Color, round: CGFloat = 0) { fill(Path(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerRadius: round), with: .color(c)) }
    func dot(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ c: Color) { fill(Path(ellipseIn: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2)), with: .color(c)) }
}
/// Only decoration, so VoiceOver skips it.
struct CarArt: View {
    let type: String; let width: CGFloat; var flip = false; var lights = true
    var body: some View {
        Canvas { context, size in
            guard let s = SHAPES[type] ?? SHAPES["sedan"] else { return }
            var g = context; g.scaleBy(x: size.width / 400, y: size.width / 400)
            g.glow(200, 130, 190, 9, [.init(color: .black.opacity(0.6), location: 0), .init(color: .clear, location: 1)])
            let b = s.body.boundingRect
            g.fill(s.body, with: .linearGradient(Gradient(stops: [.init(color: .white, location: 0), .init(color: hex(0xD5DAE1), location: 0.45), .init(color: hex(0x8D96A5), location: 0.62), .init(color: hex(0x2C333F), location: 1)]), startPoint: CGPoint(x: 0, y: b.minY), endPoint: CGPoint(x: 0, y: b.maxY)))
            for pane in s.glass { let r = pane.boundingRect; g.fill(pane, with: .linearGradient(Gradient(colors: [hex(0x3C4B60), hex(0x111823), hex(0x0A0E15)]), startPoint: r.origin, endPoint: CGPoint(x: r.maxX, y: r.maxY))) }
            g.stroke(s.line, with: .color(.white.opacity(0.55)), lineWidth: 1.6); g.box(196, 78, 16, 3, hex(0x4A5260), round: 1.5)
            for x in s.wheels {
                g.dot(x, 105, s.r, hex(0x0B0E13)); g.dot(x, 105, s.r * 0.68, hex(0xC3C9D2)); g.dot(x, 105, s.r * 0.58, hex(0x252B35))
                for a in 0..<5 { var w = g; w.translateBy(x: x, y: 105); w.rotate(by: .degrees(Double(a) * 72)); w.box(-1.8, -s.r * 0.62, 3.6, s.r * 0.62, hex(0xD7DCE3), round: 1.6) }
                g.dot(x, 105, 3.6, hex(0xEEF1F5))
            }
            g.box(s.tail, s.lampY - 6, 10, 7, hex(0xE5402F), round: 3); g.box(s.lamp, s.lampY, 14, 6, hex(0xFFF6DF), round: 3)
            if lights { g.glow(s.lamp + 12, s.lampY + 3, 26, 15, [.init(color: hex(0xFFF3D0, 0.95), location: 0), .init(color: hex(0xFFD089, 0), location: 1)]) }
        }
        .frame(width: width, height: width * 0.35).environment(\.layoutDirection, .leftToRight).scaleEffect(x: flip ? -1 : 1).accessibilityHidden(true)
    }
}

// ---------------- The brand scene ----------------
private let STARS: [(CGFloat, CGFloat)] = [(24, 40), (70, 92), (118, 30), (160, 70), (212, 24), (262, 84), (300, 44), (344, 98), (372, 34), (40, 140), (320, 150), (188, 118)]
private let FAR = svg("M0 366 L26 340 L48 344 L66 306 L96 300 L112 330 L150 346 L190 338 L214 312 L236 308 L250 334 L286 352 L318 330 L338 288 L366 284 L380 318 L400 326 L400 400 L0 400 Z")
private let NEAR = svg("M0 384 C50 362 92 366 136 380 C190 394 240 376 292 378 C340 380 372 368 400 372 L400 400 L0 400 Z")

/// A car crossing the desert at dusk. Stands still when Reduce Motion is on.
struct DuskScene: View {
    var type = "suv"; var flip = Lang.current == "ar"; var road: CGFloat = 62; var car: CGFloat = 0.72
    @Environment(\.accessibilityReduceMotion) private var still
    @State private var arrived = false
    var body: some View {
        GeometryReader { geo in
            let w = min(geo.size.width * car, 420); let dir: CGFloat = flip ? 1 : -1
            ZStack(alignment: .bottom) {
                Canvas { g, size in sky(g, size) }.padding(.bottom, road - 1)
                TimelineView(.animation(paused: still)) { time in
                    Canvas { g, size in
                        g.box(0, 0, size.width, size.height, hex(0x0B0D12)); g.box(0, 0, size.width, 1, hex(0xFFBE82, 0.35))
                        let lane = still ? 0 : CGFloat(time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 0.9) / 0.9)
                        var x = -160 + 80 * lane * dir; while x < size.width { g.box(x, size.height * 0.42, 46, 3, .white.opacity(0.34), round: 2); x += 80 }
                    }
                }.frame(height: road)
                CarArt(type: type, width: w, flip: flip).padding(.bottom, max(0, road - w * 0.056)).offset(x: arrived || still ? 0 : geo.size.width * 0.9 * dir)
            }
        }
        .background(Night.base).clipped().environment(\.layoutDirection, .leftToRight).accessibilityHidden(true).allowsHitTesting(false)
        .onAppear { withAnimation(.easeOut(duration: 1.1)) { arrived = true } }
    }
    private func sky(_ context: GraphicsContext, _ size: CGSize) {
        var g = context; g.scaleBy(x: size.width / 400, y: size.height / 400)
        g.fill(Path(CGRect(x: 0, y: 0, width: 400, height: 400)), with: .linearGradient(Gradient(stops: [.init(color: hex(0x060A12), location: 0), .init(color: hex(0x0E1A2E), location: 0.42), .init(color: hex(0x3A3152), location: 0.66), .init(color: hex(0xA65A4E), location: 0.82), .init(color: hex(0xF3A862), location: 1)]), startPoint: .zero, endPoint: CGPoint(x: 0, y: 400)))
        g.glow(flip ? 110 : 290, 352, 150, 150, [.init(color: hex(0xFFE2B0, 0.9), location: 0), .init(color: hex(0xFFB46B, 0.4), location: 0.35), .init(color: hex(0xFFB46B, 0), location: 1)])
        g.fill(FAR, with: .color(hex(0x4A2F3F, 0.85))); g.fill(NEAR, with: .color(hex(0x1A1521)))
        for (i, s) in STARS.enumerated() { context.dot(size.width * s.0 / 400, size.height * s.1 / 400, i % 3 == 0 ? 1.3 : 0.8, .white.opacity(i % 2 == 1 ? 0.45 : 0.8)) }
    }
}

// ---------------- Places ----------------
/// A drawn postcard for one city; tapping it searches there.
struct PlaceCard: View {
    let city: String; let title: String; let subtitle: String; let action: () -> Void
    private var sky: [Color] { switch city { case "Amman": return [hex(0x1B2A4A), hex(0x8A5A6B), hex(0xF2B27C)]; case "Aqaba": return [hex(0x0E4C73), hex(0x3FA0B8), hex(0xFFD9A0)]; case "Dead Sea": return [hex(0x3E4F7A), hex(0xC98F8C), hex(0xFBD9B0)]; case "Jerash": return [hex(0x2E3F63), hex(0xB9776A), hex(0xF7C68C)]; default: return [hex(0x24466B), hex(0x7FA39A), hex(0xF6D79C)] } }
    private var sun: (CGFloat, CGFloat, CGFloat) { switch city { case "Amman": return (150, 96, 20); case "Aqaba": return (52, 104, 18); case "Dead Sea": return (100, 112, 24); case "Jerash": return (44, 100, 18); default: return (146, 100, 20) } }
    var body: some View {
        Button(action: action) {
            Canvas { context, size in
                var g = context; let k = max(size.width / 200, size.height / 260); g.scaleBy(x: k, y: k)
                g.fill(Path(CGRect(x: 0, y: 0, width: 200, height: 260)), with: .linearGradient(Gradient(stops: [.init(color: sky[0], location: 0), .init(color: sky[1], location: 0.4), .init(color: sky[2], location: 0.62)]), startPoint: .zero, endPoint: CGPoint(x: 0, y: 260)))
                g.dot(sun.0, sun.1, sun.2 * 2, hex(0xFFE9C2, 0.22)); g.dot(sun.0, sun.1, sun.2, hex(0xFFF1D6)); PLACE_ART[city, default: hills](g)
            }
            .environment(\.layoutDirection, .leftToRight).frame(width: 168, height: 218).overlay(LinearGradient(colors: [.clear, hex(0x070B12, 0.86)], startPoint: .center, endPoint: .bottom))
            .overlay(alignment: .bottomLeading) { VStack(alignment: .leading, spacing: 0) { Txt(title, 19, .heavy, .white); Txt(subtitle, 13, .regular, .white.opacity(0.86)) }.padding(14) }
            .clipShape(RoundedRectangle(cornerRadius: 24))
        }.buttonStyle(Press()).accessibilityLabel("\(title), \(subtitle)")
    }
}
private func line(_ g: GraphicsContext, _ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ c: Color, _ t: CGFloat) { g.box(x, y - t / 2, w, t, c, round: t / 2) }
private func hills(_ g: GraphicsContext) { g.fill(svg("M0 150 C50 118 100 130 200 140 V260 H0 Z"), with: .color(hex(0x55755A))); g.fill(svg("M0 184 C60 156 130 178 200 160 V260 H0 Z"), with: .color(hex(0x3B5A46))) }
private let PLACE_ART: [String: (GraphicsContext) -> Void] = [
    "Amman": { g in
        g.fill(svg("M0 150 C40 118 90 124 130 142 C160 154 182 140 200 132 V260 H0 Z"), with: .color(hex(0x7C5A55)))
        let houses: [[CGFloat]] = [[14, 150, 26, 24], [44, 138, 22, 34], [70, 146, 28, 28], [102, 152, 24, 26], [130, 148, 30, 30], [164, 140, 26, 36], [4, 178, 32, 30], [40, 176, 30, 34], [74, 180, 26, 30], [104, 182, 34, 30], [142, 184, 26, 28], [170, 180, 30, 34]]
        for (i, h) in houses.enumerated() { g.box(h[0], h[1], h[2], h[3], hex(i % 3 != 0 ? 0xE9D3B8 : 0xD8B998)); g.box(h[0] + 6, h[1] + 8, 5, 7, hex(i % 2 == 1 ? 0xFFD98A : 0x6E5550)); g.box(h[0] + 15, h[1] + 8, 5, 7, hex(0x6E5550)) }
    },
    "Aqaba": { g in
        g.fill(svg("M0 140 L30 112 L58 128 L92 98 L126 126 L160 104 L200 132 V170 H0 Z"), with: .color(hex(0xA9583F))); g.fill(svg("M0 150 L40 134 L84 148 L130 132 L200 150 V170 H0 Z"), with: .color(hex(0x84402F)))
        g.box(0, 164, 200, 96, hex(0x0F7C93)); line(g, 10, 176, 54, hex(0xBFEDEF, 0.5), 2); line(g, 40, 190, 46, hex(0xBFEDEF, 0.5), 2); line(g, 70, 206, 38, hex(0xBFEDEF, 0.5), 2)
        g.fill(svg("M136 182 L136 150 L160 178 Z"), with: .color(hex(0xFFF6E6))); g.fill(svg("M122 184 H166 L158 194 H130 Z"), with: .color(hex(0x23343D)))
    },
    "Dead Sea": { g in
        g.fill(svg("M0 142 C34 122 70 134 100 128 C140 120 168 132 200 124 V166 H0 Z"), with: .color(hex(0x8D6F84)))
        g.box(0, 156, 200, 104, hex(0x9DB7C4)); line(g, 84, 164, 32, hex(0xFFE8C6, 0.8), 3); line(g, 78, 176, 44, hex(0xFFE8C6, 0.8), 3); line(g, 88, 188, 24, hex(0xFFE8C6, 0.8), 3)
        g.fill(svg("M0 206 C40 190 74 204 110 198 C150 192 176 204 200 196 V260 H0 Z"), with: .color(hex(0xF4EEE4)))
    },
    "Jerash": { g in
        g.fill(svg("M0 158 C60 140 130 148 200 136 V260 H0 Z"), with: .color(hex(0x8B7A4E)))
        g.box(22, 104, 156, 10, hex(0xE8CFA6)); for x in [28, 60, 92, 124, 156] as [CGFloat] { g.box(x, 114, 14, 82, hex(0xDDBE92)); g.box(x + 9, 114, 5, 82, hex(0xB8946A)); g.box(x - 3, 194, 20, 7, hex(0xC9A87C)) }
    },
]
