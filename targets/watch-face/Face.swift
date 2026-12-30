import SwiftUI
import WidgetKit

/// What the watch app last wrote (WatchStore.writeFace). Only for its own day.
struct FaceToday: Decodable {
    var date: String
    var lift: String?
    var liftNote: String?
    var liftDone: Bool?
    var run: String?
    var runNote: String?
    var runDone: Bool?

    var total: Int { (lift == nil ? 0 : 1) + (run == nil ? 0 : 1) }
    var done: Int { (liftDone == true ? 1 : 0) + (runDone == true ? 1 : 0) }

    static func read(on day: Date) -> FaceToday? {
        guard let data = UserDefaults(suiteName: "group.com.kodycountryman.zealplus")?.data(forKey: "zeal.watch.face"),
              let today = try? JSONDecoder().decode(FaceToday.self, from: data) else { return nil }
        let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: day)
        return today.date == String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0) ? today : nil
    }
}

struct FaceEntry: TimelineEntry {
    let date: Date
    let today: FaceToday?
}

struct FaceProvider: TimelineProvider {
    private let sample = FaceToday(date: "", lift: "Pull", liftNote: "60 min", liftDone: true, run: "Easy Run", runNote: "3.0 mi", runDone: false)

    func placeholder(in context: Context) -> FaceEntry { FaceEntry(date: Date(), today: sample) }

    func getSnapshot(in context: Context, completion: @escaping (FaceEntry) -> Void) {
        completion(FaceEntry(date: Date(), today: context.isPreview ? sample : FaceToday.read(on: Date())))
    }

    /// Yesterday's plan goes at midnight. The app asks for a new look whenever something changes.
    func getTimeline(in context: Context, completion: @escaping (Timeline<FaceEntry>) -> Void) {
        let now = Date()
        let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86_400))
        completion(Timeline(entries: [FaceEntry(date: now, today: FaceToday.read(on: now)), FaceEntry(date: midnight, today: nil)], policy: .never))
    }
}

private let blue = Color(.sRGB, red: 0x89 / 255, green: 0xBF / 255, blue: 1)
private let runBlue = Color(.sRGB, red: 0x7F / 255, green: 0xB0 / 255, blue: 1)

/// The app's mark, drawn on a 1024 square.
struct Logo: Shape {
    private static let corners: [(CGFloat, CGFloat)] = [
        (539, 104), (329, 582), (244, 344), (166, 523), (47, 562), (182, 562), (237, 446), (325, 681), (493, 313), (504, 430), (361, 942), (659, 531), (691, 571), (764, 477), (804, 563), (970, 563), (822, 523), (772, 398), (691, 508), (650, 456), (485, 696), (560, 431),
    ]

    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.addLines(Self.corners.map { CGPoint(x: rect.minX + $0.0 / 1024 * rect.width, y: rect.minY + $0.1 / 1024 * rect.height) })
        path.closeSubpath()
        return path
    }
}

struct FaceView: View {
    @Environment(\.widgetFamily) private var family
    let entry: FaceEntry

    var body: some View {
        Group {
            switch family {
            case .accessoryRectangular: wide
            case .accessoryInline: Text(line)
            default: ring
            }
        }
        .containerBackground(.clear, for: .widget)
    }

    private var line: String {
        guard let today = entry.today else { return "Zeal+" }
        let left = [today.liftDone == true ? nil : today.lift, today.runDone == true ? nil : today.run].compactMap { $0 }
        if left.isEmpty { return today.total > 0 ? "All done today" : "Rest day" }
        return left.joined(separator: ", ")
    }

    private var wide: some View {
        VStack(alignment: .leading, spacing: 4) {
            if let today = entry.today, today.total > 0 {
                if let lift = today.lift { row("dumbbell.fill", blue, lift, today.liftNote ?? "", today.liftDone == true) }
                if let run = today.run { row("figure.run", runBlue, run, today.runNote ?? "", today.runDone == true) }
            } else {
                Text(entry.today == nil ? "Zeal+" : "Rest day").font(.headline)
                Text(entry.today == nil ? "Open on your iPhone" : "Nothing planned").font(.subheadline).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func row(_ icon: String, _ color: Color, _ title: String, _ note: String, _ done: Bool) -> some View {
        HStack(spacing: 5) {
            Image(systemName: done ? "checkmark" : icon).font(.system(size: 13, weight: .semibold)).foregroundStyle(color).frame(width: 18)
            Text(title).font(.system(size: 16, weight: .bold)).lineLimit(1)
            Text(note).font(.system(size: 14, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
        }
        .widgetAccentable()
    }

    @ViewBuilder private var ring: some View {
        if let today = entry.today, today.total > 0 {
            Gauge(value: Double(today.done), in: 0...Double(today.total)) {
                Text("Today")
            } currentValueLabel: {
                Text("\(today.done)/\(today.total)")
            }
            .gaugeStyle(.accessoryCircularCapacity)
            .tint(blue)
        } else {
            Logo().fill(blue).aspectRatio(1, contentMode: .fit).padding(6).widgetAccentable().accessibilityLabel("Zeal+")
        }
    }
}

@main
struct ZealWatchFace: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "com.kodycountryman.zealplus.watch-face", provider: FaceProvider()) { FaceView(entry: $0) }
            .configurationDisplayName("Today")
            .description("What’s planned, and how much of it is done.")
            .supportedFamilies([.accessoryRectangular, .accessoryCircular, .accessoryInline, .accessoryCorner])
    }
}
