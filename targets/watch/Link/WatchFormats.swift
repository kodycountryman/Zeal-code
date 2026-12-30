import Foundation

// ─────────────────────────────────────────────────────────────────
// What the iPhone and the watch send each other. The iPhone's side, and the
// rules, are in services/watchLink.ts: the names here are the names there, and
// `npm run audit:watch` fails when they differ.
//
// All times are seconds since 1970.
// ─────────────────────────────────────────────────────────────────

let watchFormat = 1

struct TimeWindow: Codable, Equatable {
    var start: Double
    var end: Double

    var total: Double { max(1, end - start) }
    func left(at now: Double) -> Double { max(0, end - now) }
}

// ── From the iPhone ───────────────────────────────────────────────

struct WatchStep: Codable, Equatable, Identifiable {
    var key: String
    var exerciseId: String
    var setIndex: Int
    var setCount: Int
    var name: String
    var muscleGroup: String
    var metric: String
    var unit: String?
    var weight: Double
    var reps: Double
    var weightStep: Double
    var repsStep: Double
    var restAfterSec: Double
    var warmup: Bool
    var done: Bool
    var letter: String?
    var partner: String?
    var feel: String?
    var group: String

    var id: String { key }
    /// Warm-ups count down from -1.
    var number: Int { warmup ? -setIndex : setIndex + 1 }
}

struct WatchLift: Codable, Equatable {
    var state: String
    var title: String
    var line: String
    var small: String
    var startedAt: Double?
    var steps: [WatchStep]
    var rest: TimeWindow?
    var autoRest: Bool
}

struct WatchSegment: Codable, Equatable {
    var kind: String
    var name: String
    var seconds: Double?
    var meters: Double?
    var rep: Int?
    var reps: Int?
    var targetPace: Double?
}

struct WatchRun: Codable, Equatable {
    var state: String
    var title: String
    var line: String
    var small: String
    var runType: String
    var meters: Double?
    var seconds: Double?
    var segments: [WatchSegment]
    var openEnded: Bool
    var planId: String?
    var planDayId: String?
}

struct WatchBlock: Codable, Equatable {
    var what: String
    var full: Bool
}

struct WatchPlan: Codable, Equatable {
    var v: Int
    var sentAt: Double
    var date: String
    var side: String
    var accentHex: String
    var units: String
    var maxHeartRate: Double?
    var blocks: [WatchBlock]
    var restLine: String
    var lift: WatchLift?
    var run: WatchRun?
    var acks: [String: Int]
    var closed: [String]
}

// ── To the iPhone ─────────────────────────────────────────────────

struct WatchMark: Codable, Equatable {
    var rev: Int
    var key: String
    var exerciseId: String
    var setIndex: Int
    var name: String
    var muscleGroup: String
    var done: Bool
    var weight: Double
    var reps: Double
    var at: Double
}

struct WatchSplit: Codable, Equatable {
    var meters: Double
    var seconds: Double
    var heartRate: Double?
}

struct WatchSegmentResult: Codable, Equatable {
    var name: String
    var round: Int?
    var seconds: Double
    var meters: Double
}

struct WatchRunResult: Codable, Equatable {
    var runType: String
    var indoor: Bool
    var meters: Double
    var splits: [WatchSplit]
    var segments: [WatchSegmentResult]
    /// Latitude, longitude, altitude, time, accuracy.
    var route: [[Double]]
    var climb: Double
    var drop: Double
    var planId: String?
    var planDayId: String?
}

struct WatchLog: Codable, Equatable, Identifiable {
    var v: Int
    var id: String
    var kind: String
    var title: String
    var date: String
    var startedAt: Double
    var endedAt: Double?
    var ending: String?
    var rev: Int
    var pausedSeconds: Double
    var marks: [WatchMark]
    var rest: TimeWindow?
    var heartAverage: Double?
    var heartMax: Double?
    var calories: Double?
    var inHealth: Bool
    var run: WatchRunResult?

    var isGoing: Bool { ending == nil }

    static func start(kind: String, title: String, at now: Date = Date()) -> WatchLog {
        WatchLog(
            v: watchFormat, id: UUID().uuidString.lowercased(), kind: kind, title: title, date: dayString(now),
            startedAt: now.timeIntervalSince1970, endedAt: nil, ending: nil, rev: 0, pausedSeconds: 0, marks: [], rest: nil,
            heartAverage: nil, heartMax: nil, calories: nil, inHealth: false, run: nil
        )
    }
}

/// YYYY-MM-DD in the watch's own time zone.
func dayString(_ date: Date) -> String {
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
}
