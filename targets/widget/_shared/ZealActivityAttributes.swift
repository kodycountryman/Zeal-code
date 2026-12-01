import Foundation
#if canImport(ActivityKit)
import ActivityKit

// ─────────────────────────────────────────────────────────────────
// Live Activity data model, compiled into the app and the widget extension.
//
// KEEP IN SYNC with modules/zeal-live-activity/ios/ZealActivityAttributes.swift
// (the Expo module's copy, which starts and updates the activity). ActivityKit
// matches the two by type name, and the content state is Codable, so the field
// names and types must stay identical.
// ─────────────────────────────────────────────────────────────────

/// Static metadata set once when the activity starts.
struct ZealActivityAttributes: ActivityAttributes {
    typealias ContentState = ZealActivityState

    /// "workout" or "run"
    var activityType: String
}

#endif

/// Dynamic content that updates throughout the activity.
struct ZealActivityState: Codable, Hashable {
    /// Workout: the next exercise ("Bench Press"). Run: "Active Run".
    var title: String
    /// Workout: "Set 2 of 4". Run: distance.
    var subtitle: String
    /// Workout: the next set's target ("200 lb × 6"). Run: pace.
    var detail: String
    /// Rest countdown window; the UI draws a live bar between these dates.
    var restTimerEnd: Date?
    var restTimerStart: Date?
    var workoutName: String?
    var setsDone: Int?
    var setsTotal: Int?
    /// False once every set is logged (the Log button hides).
    var canLog: Bool?
    var accentHex: String?
    /// Run clock: when the (pause-adjusted) run started, so the widget can tick by itself.
    var runStart: Date?
    /// Run clock frozen at this many elapsed seconds while paused.
    var runFrozen: Double?
}
