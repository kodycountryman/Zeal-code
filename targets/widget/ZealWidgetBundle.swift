import AppIntents
import SwiftUI
import WidgetKit

// ─────────────────────────────────────────────────────────────────
// Entry point of the Zeal+ widget extension.
// ─────────────────────────────────────────────────────────────────

@main
struct ZealWidgetBundle: WidgetBundle {
    var body: some Widget {
        ZealLiveActivityWidget()
        if #available(iOS 18.0, *) {
            LogNextSetControl()
        }
    }
}

/// Control Center / Lock Screen / Action button control: logs the next set of
/// the workout in progress and starts its rest, without opening the app.
@available(iOS 18.0, *)
struct LogNextSetControl: ControlWidget {
    static let kind = "com.kodycountryman.zealplus.log-next-set"

    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: Self.kind) {
            ControlWidgetButton(action: LogNextSetIntent()) {
                Label("Log Next Set", systemImage: "checkmark.circle.fill")
            }
        }
        .displayName("Log Next Set")
        .description("Logs your next set in Zeal+ and starts your rest.")
    }
}
