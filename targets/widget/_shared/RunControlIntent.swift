import AppIntents
import Foundation

// ─────────────────────────────────────────────────────────────────
// Pause / Resume buttons on the run Live Activity. Like LogNextSetIntent these
// are LiveActivityIntents: they run in the app's process (woken in the
// background if needed), where the Expo module forwards the notification to
// JavaScript as `onRunControl` and RunContext pauses or resumes the run. The
// app then republishes the activity, so the button flips once the run has.
// ─────────────────────────────────────────────────────────────────

enum ZealRunControl {
    /// Posted in the app's process; userInfo["action"] is "pause" or "resume".
    static let notification = Notification.Name("ZealRunControlRequested")
}

@available(iOS 17.0, *)
struct PauseRunIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Pause Run"
    static let description = IntentDescription("Pauses the run in progress in Zeal+.")
    static let isDiscoverable = false

    init() {}

    func perform() async throws -> some IntentResult {
        NotificationCenter.default.post(name: ZealRunControl.notification, object: nil, userInfo: ["action": "pause"])
        return .result()
    }
}

@available(iOS 17.0, *)
struct ResumeRunIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Resume Run"
    static let description = IntentDescription("Resumes the paused run in Zeal+.")
    static let isDiscoverable = false

    init() {}

    func perform() async throws -> some IntentResult {
        NotificationCenter.default.post(name: ZealRunControl.notification, object: nil, userInfo: ["action": "resume"])
        return .result()
    }
}
