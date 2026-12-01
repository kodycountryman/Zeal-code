import Foundation
#if canImport(ActivityKit)
import ActivityKit

// ─────────────────────────────────────────────────────────────────
// The Expo module's copy of the Live Activity data model.
//
// KEEP IN SYNC with targets/widget/_shared/ZealActivityAttributes.swift (the
// widget extension's and app's copy). ActivityKit matches the copies by type
// name and the content state is Codable, so field names and types must be
// identical. Internal so it never clashes with the app target's copy.
// ─────────────────────────────────────────────────────────────────

@available(iOS 16.1, *)
struct ZealActivityAttributes: ActivityAttributes {
    typealias ContentState = ZealActivityState

    /// "workout" or "run"
    var activityType: String
}

#endif

struct ZealActivityState: Codable, Hashable {
    var title: String
    var subtitle: String
    var detail: String
    var restTimerEnd: Date?
    var restTimerStart: Date?
    var workoutName: String?
    var setsDone: Int?
    var setsTotal: Int?
    var canLog: Bool?
    var accentHex: String?
    /// Run clock: when the (pause-adjusted) run started, so the widget can tick by itself.
    var runStart: Date?
    /// Run clock frozen at this many elapsed seconds while paused.
    var runFrozen: Double?
}
