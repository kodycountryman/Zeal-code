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

    // ── Phase 38 (2026-12-16): fields for the redesigned activity. All optional,
    // so an older payload still decodes.

    /// Workout: when it started (pause-adjusted), for elapsed time in the collapsed island.
    var workoutStart: Date?
    /// Workout: the shown exercise's set position (0-based) and set count, for the set dots.
    var setIndex: Int?
    var setCount: Int?
    /// Workout: the next set is the last of the whole workout (the button says Finish).
    var isLastSet: Bool?
    /// Workout, during rest: what comes next ("Set 4 · 185 lb × 5" or "Incline DB Press · 60 lb × 10").
    var upNext: String?
    /// Workout, during the rest before a new exercise: what the card turns into when the rest ends.
    var nextTitle: String?
    var nextSetIndex: Int?
    var nextSetCount: Int?
    /// Done card stats (time, sets, volume / distance, time, pace). Non-nil = the activity is finished.
    var stats: [ZealStat]?
    /// Run: "run" or "walk".
    var runMode: String?
    /// Run: "running", "paused" or "autoPaused".
    var runStatus: String?
    /// Intervals: "work" or "recover" (nil = no intervals running).
    var phase: String?
    var rep: Int?
    var reps: Int?
    /// Intervals: the current rep's time window (time-based reps draw a ring).
    var phaseStart: Date?
    var phaseEnd: Date?
    /// Intervals: "Target 7′30″ · Now 7′24″" or "Easy jog · then Work, rep 5".
    var phaseNote: String?
}

/// One figure on the Done card.
struct ZealStat: Codable, Hashable {
    var label: String
    var value: String
}
