import SwiftUI

// ─────────────────────────────────────────────────────────────────
// The look: colors, type, the ring round the edge, and the buttons. Sizes are
// the ones on the artboards, drawn for the 46 mm screen (416 pixels wide).
// `u` is one of those pixels on the watch it runs on, so every size keeps the
// same picture.
// ─────────────────────────────────────────────────────────────────

extension Color {
    init(hex: UInt32) {
        self.init(.sRGB, red: Double(hex >> 16 & 255) / 255, green: Double(hex >> 8 & 255) / 255, blue: Double(hex & 255) / 255)
    }

    init?(hexText: String) {
        guard hexText.hasPrefix("#"), hexText.count == 7, let value = UInt32(hexText.dropFirst(), radix: 16) else { return nil }
        self.init(hex: value)
    }

    static let ink = Color(hex: 0x0B1B33)
    static let run = Color(hex: 0x3B82F6)
    /// The run blue, light enough for words on black.
    static let runWords = Color(hex: 0x7FB0FF)
    static let go = Color(hex: 0x22C55E)
    static let goWords = Color(hex: 0x4ADE80)
    static let warn = Color(hex: 0xEAB308)
    static let stop = Color(hex: 0xEF4444)
    static let soft = Color(hex: 0xA3A3A3)
    static let dim = Color(hex: 0x7C7C7C)
    static let track = Color.white.opacity(0.14)
}

private struct UnitKey: EnvironmentKey { static let defaultValue: CGFloat = 0.5 }
private struct AccentKey: EnvironmentKey { static let defaultValue = Color(hex: 0x89BFFF) }

extension EnvironmentValues {
    var u: CGFloat {
        get { self[UnitKey.self] }
        set { self[UnitKey.self] = newValue }
    }

    /// The app's accent, sent by the iPhone.
    var accent: Color {
        get { self[AccentKey.self] }
        set { self[AccentKey.self] = newValue }
    }
}

/// A whole watch screen, edge to edge. Everything inside is placed from its top or its bottom.
struct Board<Content: View>: View {
    @ViewBuilder var content: Content

    var body: some View {
        GeometryReader { space in
            ZStack { content }
                .frame(width: space.size.width, height: space.size.height)
                .environment(\.u, space.size.width / 416)
        }
        .ignoresSafeArea()
    }
}

private struct FromTop: ViewModifier {
    @Environment(\.u) private var u
    let y: CGFloat
    let height: CGFloat?
    let align: Alignment
    let side: CGFloat

    func body(content: Content) -> some View {
        content
            .frame(height: height.map { $0 * u })
            .frame(maxWidth: .infinity, alignment: align)
            .padding(.horizontal, side * u)
            .padding(.top, y * u)
            .frame(maxHeight: .infinity, alignment: .top)
    }
}

private struct FromBottom: ViewModifier {
    @Environment(\.u) private var u
    let y: CGFloat

    func body(content: Content) -> some View {
        content
            .frame(maxWidth: .infinity)
            .padding(.bottom, y * u)
            .frame(maxHeight: .infinity, alignment: .bottom)
    }
}

extension View {
    /// Centered, `y` from the top. `height` is the line it sits in the middle of.
    func top(_ y: CGFloat, _ height: CGFloat? = nil) -> some View { modifier(FromTop(y: y, height: height, align: .center, side: 0)) }
    /// The same, from the left, clear of the rounded corner.
    func topLeft(_ y: CGFloat, _ height: CGFloat? = nil, side: CGFloat = 50) -> some View { modifier(FromTop(y: y, height: height, align: .leading, side: side)) }
    func bottom(_ y: CGFloat) -> some View { modifier(FromBottom(y: y)) }
    /// The top left, level with the time.
    func topLine() -> some View { modifier(TopLine()) }
}

private struct TopLine: ViewModifier {
    @Environment(\.u) private var u
    /// The 40 and 44 mm watches keep their time a little higher.
    func body(content: Content) -> some View {
        let width = u * 416
        return content.topLeft(width < 170 ? 22 : (183..<186).contains(width) ? 26 : 32, 38)
    }
}

/// Words and numbers at an artboard size. They shrink rather than run off the side.
struct Say: View {
    @Environment(\.u) private var u
    let text: String
    let size: CGFloat
    var weight: Font.Weight = .regular
    var color: Color = .white
    var least: CGFloat = 0.6

    init(_ text: String, _ size: CGFloat, _ weight: Font.Weight = .regular, _ color: Color = .white, least: CGFloat = 0.6) {
        self.text = text
        self.size = size
        self.weight = weight
        self.color = color
        self.least = least
    }

    var body: some View {
        Text(text)
            .font(.system(size: size * u, weight: weight))
            .monospacedDigit()
            .tracking(size > 80 ? -0.035 * size * u : 0)
            .foregroundStyle(color)
            .lineLimit(1)
            .minimumScaleFactor(least)
    }
}

/// Titles, in the app's own letters.
struct Title: View {
    @Environment(\.u) private var u
    let text: String
    let size: CGFloat

    init(_ text: String, _ size: CGFloat = 58) {
        self.text = text
        self.size = size
    }

    var body: some View {
        Text(text)
            .font(.custom("Outfit-ExtraBold", fixedSize: size * u))
            .tracking(-0.02 * size * u)
            .lineLimit(2)
            .minimumScaleFactor(0.6)
            .foregroundStyle(.white)
    }
}

// ── The ring round the edge ───────────────────────────────────────

/// The screen's own outline, from the middle of the top, clockwise.
struct EdgeShape: Shape {
    var inset: CGFloat

    /// How round the glass is, by the width of the screen in points. Measured from the simulator's own cut-outs, which a
    /// real watch still has to confirm.
    static func corner(_ width: CGFloat) -> CGFloat {
        switch width {
        case ..<170: return 28.25
        case ..<180: return 38.0
        case ..<186: return 34.25
        case ..<192: return 45.25
        case ..<200: return 41.25
        case ..<207: return 54
        case ..<210: return 51.5
        default: return 58
        }
    }

    func radius(_ rect: CGRect) -> CGFloat { max(4, Self.corner(rect.width) - inset) }

    func length(_ size: CGSize) -> CGFloat {
        let r = radius(CGRect(origin: .zero, size: size)), w = size.width - 2 * inset, h = size.height - 2 * inset
        return 2 * (w - 2 * r) + 2 * (h - 2 * r) + 2 * .pi * r
    }

    func path(in rect: CGRect) -> Path {
        let r = radius(rect), box = rect.insetBy(dx: inset, dy: inset)
        var path = Path()
        path.move(to: CGPoint(x: box.midX, y: box.minY))
        path.addLine(to: CGPoint(x: box.maxX - r, y: box.minY))
        path.addArc(center: CGPoint(x: box.maxX - r, y: box.minY + r), radius: r, startAngle: .degrees(-90), endAngle: .degrees(0), clockwise: false)
        path.addLine(to: CGPoint(x: box.maxX, y: box.maxY - r))
        path.addArc(center: CGPoint(x: box.maxX - r, y: box.maxY - r), radius: r, startAngle: .degrees(0), endAngle: .degrees(90), clockwise: false)
        path.addLine(to: CGPoint(x: box.minX + r, y: box.maxY))
        path.addArc(center: CGPoint(x: box.minX + r, y: box.maxY - r), radius: r, startAngle: .degrees(90), endAngle: .degrees(180), clockwise: false)
        path.addLine(to: CGPoint(x: box.minX, y: box.minY + r))
        path.addArc(center: CGPoint(x: box.minX + r, y: box.minY + r), radius: r, startAngle: .degrees(180), endAngle: .degrees(270), clockwise: false)
        path.closeSubpath()
        return path
    }
}

/// One line that fills or drains.
struct EdgeLine: View {
    @Environment(\.u) private var u
    @Environment(\.isLuminanceReduced) private var wristDown
    let share: Double
    let color: Color

    var body: some View {
        let width = (wristDown ? 8 : 12) * u
        let edge = EdgeShape(inset: 4 * u + width / 2)
        ZStack {
            edge.stroke(Color.track, lineWidth: width)
            if share > 0 {
                edge.trim(from: 0, to: min(1, share)).stroke(color, style: StrokeStyle(lineWidth: width, lineCap: .round))
            }
        }
        .opacity(wristDown ? 0.7 : 1)
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

/// A piece for every set: done, now, still to do. The one that's now can fill as reps are counted.
struct EdgePieces: View {
    enum Piece { case done, now, todo }

    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @Environment(\.isLuminanceReduced) private var wristDown
    let pieces: [Piece]
    var filled: Double = 0

    var body: some View {
        GeometryReader { space in
            let width = 10 * u
            let edge = EdgeShape(inset: 4 * u + width / 2)
            let whole = edge.length(space.size)
            let slot = whole / CGFloat(max(1, pieces.count))
            let gap = pieces.count > 1 ? min(26 * u, slot * 0.33) : 0
            ForEach(Array(pieces.enumerated()), id: \.offset) { at, piece in
                let from = CGFloat(at) * slot + gap * 0.5
                let to = CGFloat(at + 1) * slot - gap * 0.5
                line(edge, from / whole, to / whole, color(piece), width)
                if piece == .now, filled > 0 {
                    line(edge, from / whole, (from + (to - from) * min(1, filled)) / whole, color(.done), width)
                }
            }
        }
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }

    private func line(_ edge: EdgeShape, _ from: CGFloat, _ to: CGFloat, _ color: Color, _ width: CGFloat) -> some View {
        edge.trim(from: from, to: to).stroke(color, style: StrokeStyle(lineWidth: width, lineCap: .round))
    }

    private func color(_ piece: Piece) -> Color {
        switch piece {
        case .done: return wristDown ? accent.opacity(0.5) : accent
        case .now: return .white.opacity(wristDown ? 0.35 : filled > 0 ? 0.45 : 1)
        case .todo: return .white.opacity(wristDown ? 0.09 : 0.14)
        }
    }
}

/// Green, yellow, red as a rest runs down, by the same stops as the iPhone (utils/restColor.ts).
func restColor(_ share: Double) -> Color {
    let stops: [(Double, SIMD3<Double>)] = [(0, [239, 68, 68]), (0.125, [239, 68, 68]), (0.5, [234, 179, 8]), (1, [34, 197, 94])]
    let at = min(1, max(0, share))
    for i in 1..<stops.count where at <= stops[i].0 {
        let (p0, c0) = stops[i - 1], (p1, c1) = stops[i]
        let mix = c0 + (c1 - c0) * ((at - p0) / max(0.0001, p1 - p0))
        return Color(.sRGB, red: mix.x / 255, green: mix.y / 255, blue: mix.z / 255)
    }
    return .go
}

// ── Buttons ───────────────────────────────────────────────────────

struct Pressed: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .opacity(configuration.isPressed ? 0.8 : 1)
    }
}

/// The wide button at the bottom.
struct Pill: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    let label: String
    var icon: String?
    var fill: Color?
    var ink: Color = .ink
    var width: CGFloat = 284
    var height: CGFloat = 86
    var size: CGFloat = 36
    let act: () -> Void

    var body: some View {
        Button(action: act) {
            HStack(spacing: 10 * u) {
                if let icon { Image(systemName: icon).font(.system(size: size * 0.88 * u, weight: .bold)) }
                Text(label).font(.system(size: size * u, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
            }
            .foregroundStyle(ink)
            .padding(.horizontal, 18 * u)
            .frame(width: width * u, height: height * u)
            .background(Capsule().fill(fill ?? accent))
            .contentShape(Capsule())
        }
        .buttonStyle(Pressed())
    }
}

struct RoundButton: View {
    @Environment(\.u) private var u
    let icon: String
    let name: String
    let act: () -> Void

    var body: some View {
        Button(action: act) {
            Image(systemName: icon)
                .font(.system(size: 34 * u, weight: .semibold))
                .foregroundStyle(.white)
                .frame(width: 86 * u, height: 86 * u)
                .background(Circle().fill(Color.track))
                .contentShape(Circle())
        }
        .buttonStyle(Pressed())
        .accessibilityLabel(name)
    }
}

/// One of the big squares a swipe to the right shows.
struct Square: View {
    @Environment(\.u) private var u
    let icon: String
    let label: String
    var fill: Color = .track
    var ink: Color = .white
    let act: () -> Void

    var body: some View {
        Button(action: act) {
            VStack(spacing: 8 * u) {
                Image(systemName: icon).font(.system(size: 44 * u, weight: .semibold))
                Text(label).font(.system(size: 26 * u, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
            }
            .foregroundStyle(ink)
            .frame(width: 166 * u, height: 170 * u)
            .background(RoundedRectangle(cornerRadius: 44 * u, style: .continuous).fill(fill))
        }
        .buttonStyle(Pressed())
    }
}

/// Color falling from the top, on screens where nothing is running.
struct Glow: View {
    let color: Color
    var strength = 0.34

    var body: some View {
        LinearGradient(stops: [.init(color: color.opacity(strength), location: 0), .init(color: color.opacity(0), location: 0.62)], startPoint: .top, endPoint: .bottom)
            .allowsHitTesting(false)
    }
}

/// Heart rate, across from the time.
struct Pulse: View {
    @Environment(\.u) private var u
    @Environment(\.isLuminanceReduced) private var wristDown
    @ObservedObject var recorder: Recorder
    /// Joined from the iPhone, until a heart rate comes.
    var phone = false

    var body: some View {
        HStack(spacing: 7 * u) {
            if recorder.heart == nil, phone {
                Image(systemName: "iphone").font(.system(size: 26 * u, weight: .medium)).foregroundStyle(Color.soft).accessibilityLabel("Open on your iPhone")
            } else {
                Image(systemName: "heart.fill").font(.system(size: 23 * u)).foregroundStyle(wristDown ? Color.dim : .stop)
                Say(recorder.heart.map { String(Int($0.rounded())) } ?? "--", 29, .semibold, wristDown ? .dim : .white)
            }
        }
        .topLine()
        .accessibilityElement(children: .combine)
    }
}

/// A word in the corner across from the time.
struct Corner: View {
    @Environment(\.u) private var u
    let text: String
    var color: Color = .white
    /// The time is in the middle here, so there is less room.
    var tight = true
    var body: some View { Say(text, 31, .bold, color).frame(maxWidth: (tight ? 96 : 200) * u, alignment: .leading).topLine() }
}

/// Up and down marks beside the number the crown changes.
struct CrownMarks: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    /// The middle of the number, from the top.
    let y: CGFloat

    var body: some View {
        VStack(spacing: 14 * u) {
            Image(systemName: "chevron.up")
            Image(systemName: "chevron.down")
        }
        .font(.system(size: 22 * u, weight: .bold))
        .foregroundStyle(accent)
        .frame(maxWidth: .infinity, alignment: .trailing)
        .padding(.trailing, 36 * u)
        .top(y - 36, 72)
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }
}

// ── Numbers as words ──────────────────────────────────────────────

/// "1:12", "58:12", "1:04:30"
func clock(_ seconds: Double, up: Bool = false) -> String {
    let all = Int(up ? seconds.rounded(.up) : seconds)
    let h = all / 3600, m = all / 60 % 60, s = all % 60
    return h > 0 ? String(format: "%d:%02d:%02d", h, m, s) : String(format: "%d:%02d", m, s)
}

/// "185", "62.5"
func plain(_ value: Double) -> String { value == value.rounded() ? String(Int(value)) : String(format: "%.1f", value) }

/// "1 min", "90 sec", "2:30"
func spell(_ seconds: Double) -> String {
    let all = Int(seconds)
    if all >= 60, all % 60 == 0 { return "\(all / 60) min" }
    return all <= 90 ? "\(all) sec" : clock(seconds)
}

func distance(_ meters: Double, metric: Bool, places: Int = 2) -> String { String(format: "%.\(places)f", meters / (metric ? 1000 : 1609.344)) }

func paceText(_ seconds: Double?) -> String {
    guard let seconds, seconds.isFinite, seconds < 3600 else { return "--:--" }
    return clock(seconds.rounded())
}
