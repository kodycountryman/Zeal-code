import AppIntents
import Foundation
#if canImport(ActivityKit)
import ActivityKit
#endif

// ─────────────────────────────────────────────────────────────────
// "Log Next Set" — the Live Activity's Log button and the Control Center
// control. As a LiveActivityIntent it runs in the app's process (the system
// wakes the app in the background if needed), so it works from the Lock Screen
// without opening Zeal+.
//
// It logs the queued next set, starts that set's rest, and updates the Live
// Activity to show the following set. The app picks the log up the next time
// its JavaScript runs (immediately, if it's already running).
// ─────────────────────────────────────────────────────────────────

@available(iOS 17.0, *)
struct LogNextSetIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Log Next Set"
    static let description = IntentDescription("Logs your next set in Zeal+ and starts your rest timer.")
    static let isDiscoverable = true

    init() {}

    func perform() async throws -> some IntentResult {
        guard let state = ZealSessionStore.logNext() else { return .result() }
        for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == "workout" {
            await activity.update(ActivityContent(state: state, staleDate: nil))
        }
        NotificationCenter.default.post(name: ZealSessionStore.didLogNotification, object: nil)
        return .result()
    }
}

/// "Skip Rest": the rest ring on the Live Activity. Ends the rest so the card
/// shows Log again; the app ends its own rest timer when its JavaScript next runs.
@available(iOS 17.0, *)
struct SkipRestIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Skip Rest"
    static let description = IntentDescription("Ends your rest in Zeal+ so you can log the next set.")
    static let isDiscoverable = false

    init() {}

    func perform() async throws -> some IntentResult {
        guard let state = ZealSessionStore.skipRest() else { return .result() }
        for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == "workout" {
            await activity.update(ActivityContent(state: state, staleDate: nil))
        }
        NotificationCenter.default.post(name: ZealSessionStore.didLogNotification, object: nil)
        return .result()
    }
}
