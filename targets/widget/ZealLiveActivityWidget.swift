import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

// ─────────────────────────────────────────────────────────────────
// Zeal+ Live Activity — Lock Screen / notification banner and Dynamic Island.
//
// A workout shows what's NEXT (exercise, target weight × reps, set label), a
// rest line that drains in real time and shifts green → yellow → red as the rest
// runs out (ProgressView(timerInterval:) animates on its own, no updates
// needed), the countdown, and a Log button that logs the next set and starts its
// rest (LogNextSetIntent). A run shows its live stats.
// ─────────────────────────────────────────────────────────────────

private let zealOrange = Color(red: 0.973, green: 0.443, blue: 0.086) // #f87116

private func zealAccent(_ hex: String?) -> Color {
    guard var value = hex?.trimmingCharacters(in: .whitespaces), !value.isEmpty else { return zealOrange }
    if value.hasPrefix("#") { value.removeFirst() }
    var rgb: UInt64 = 0
    guard value.count == 6, Scanner(string: value).scanHexInt64(&rgb) else { return zealOrange }
    return Color(
        red: Double((rgb >> 16) & 0xFF) / 255,
        green: Double((rgb >> 8) & 0xFF) / 255,
        blue: Double(rgb & 0xFF) / 255
    )
}

// Rest colors: the same stops as the in-app rest bars (utils/restColor.ts).
private let restGreen = Color(red: 0.133, green: 0.773, blue: 0.369)  // #22c55e
private let restYellow = Color(red: 0.918, green: 0.702, blue: 0.031) // #eab308
private let restRed = Color(red: 0.937, green: 0.267, blue: 0.267)    // #ef4444

/// The rest color for how much of the rest is left (1 = just started, 0 = done):
/// one solid color easing green → yellow → red, same stops as utils/restColor.ts.
/// A Live Activity can't animate colors by itself, so this is evaluated each time
/// the activity renders; the app republishes every few seconds during a rest.
private func restColor(_ window: ClosedRange<Date>, now: Date = Date()) -> Color {
    let total = window.upperBound.timeIntervalSince(window.lowerBound)
    let ratio = total > 0 ? max(0, min(1, window.upperBound.timeIntervalSince(now) / total)) : 0
    let stops: [(Double, (Double, Double, Double))] = [
        (0, (0.937, 0.267, 0.267)),
        (0.125, (0.937, 0.267, 0.267)),
        (0.5, (0.918, 0.702, 0.031)),
        (1, (0.133, 0.773, 0.369)),
    ]
    for i in 1..<stops.count where ratio <= stops[i].0 {
        let (p0, c0) = stops[i - 1]
        let (p1, c1) = stops[i]
        let t = p1 == p0 ? 1 : (ratio - p0) / (p1 - p0)
        return Color(red: c0.0 + (c1.0 - c0.0) * t, green: c0.1 + (c1.1 - c0.1) * t, blue: c0.2 + (c1.2 - c0.2) * t)
    }
    return restGreen
}

/// The retreating rest line, one solid color, with the countdown at its end.
private struct RestLine: View {
    let window: ClosedRange<Date>
    var body: some View {
        HStack(spacing: 10) {
            ProgressView(timerInterval: window, countsDown: true) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .progressViewStyle(.linear)
            .tint(restColor(window))
            .scaleEffect(x: 1, y: 2.2)
            .frame(height: 9)
            Text(timerInterval: window, countsDown: true)
                .font(.system(size: 15, weight: .bold).monospacedDigit())
                .foregroundStyle(.white)
                .multilineTextAlignment(.trailing)
                .frame(width: 46, alignment: .trailing)
        }
    }
}

private extension ZealActivityState {
    /// The running rest window, if it hasn't finished.
    var restWindow: ClosedRange<Date>? {
        guard let end = restTimerEnd, end > Date() else { return nil }
        let start = min(restTimerStart ?? end.addingTimeInterval(-60), end)
        return start...end
    }
    var setsLine: String? {
        guard let done = setsDone, let total = setsTotal, total > 0 else { return nil }
        return "\(done)/\(total) sets"
    }
}

struct ZealLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ZealActivityAttributes.self) { context in
            Group {
                if context.attributes.activityType == "run" {
                    RunLockScreenView(state: context.state)
                } else {
                    WorkoutLockScreenView(state: context.state)
                }
            }
            .activityBackgroundTint(Color.black.opacity(0.82))
            .activitySystemActionForegroundColor(zealAccent(context.state.accentHex))
        } dynamicIsland: { context in
            let state = context.state
            let accent = zealAccent(state.accentHex)
            let isRun = context.attributes.activityType == "run"

            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 6) {
                        Image(systemName: isRun ? "figure.run" : "dumbbell.fill")
                            .font(.system(size: 15, weight: .bold))
                            .foregroundStyle(accent)
                        Text(isRun ? "RUN" : (state.canLog == false ? "DONE" : "NEXT"))
                            .font(.system(size: 12, weight: .heavy))
                            .foregroundStyle(accent)
                    }
                    .padding(.leading, 4)
                }
                // Everything else lives in the bottom region so nothing is clipped by
                // the camera cutout: text left, round Log button right, then the rest
                // line with its countdown, then the sets count.
                DynamicIslandExpandedRegion(.bottom) {
                    if isRun {
                        VStack(spacing: 2) {
                            Text(state.title)
                                .font(.system(size: 16, weight: .bold))
                                .lineLimit(1)
                            RunClock(state: state)
                                .font(.system(size: 22, weight: .bold).monospacedDigit())
                            Text([state.subtitle, state.detail].filter { !$0.isEmpty }.joined(separator: " · "))
                                .font(.system(size: 13))
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                        }
                        .frame(maxWidth: .infinity)
                    } else {
                        VStack(alignment: .leading, spacing: 10) {
                            HStack(alignment: .center, spacing: 12) {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(state.title)
                                        .font(.system(size: 19, weight: .bold))
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.8)
                                    Text([state.detail, state.subtitle].filter { !$0.isEmpty }.joined(separator: " · "))
                                        .font(.system(size: 14, weight: .medium))
                                        .foregroundStyle(.secondary)
                                        .lineLimit(1)
                                        .minimumScaleFactor(0.85)
                                }
                                Spacer(minLength: 0)
                                if state.canLog != false {
                                    RoundLogButton(accent: accent, diameter: 52)
                                }
                            }
                            if let window = state.restWindow {
                                RestLine(window: window)
                            }
                            if let sets = state.setsLine {
                                Text(sets)
                                    .font(.system(size: 12, weight: .semibold).monospacedDigit())
                                    .foregroundStyle(.secondary)
                            }
                        }
                        .padding(.horizontal, 4)
                        .padding(.top, 2)
                    }
                }
            } compactLeading: {
                Image(systemName: isRun ? "figure.run" : (state.restWindow != nil ? "timer" : "dumbbell.fill"))
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(accent)
            } compactTrailing: {
                if let window = state.restWindow {
                    Text(timerInterval: window, countsDown: true)
                        .font(.system(size: 14, weight: .semibold).monospacedDigit())
                        .foregroundStyle(accent)
                        .frame(maxWidth: 46)
                } else if !isRun, let done = state.setsDone, let total = state.setsTotal {
                    Text("\(done)/\(total)")
                        .font(.system(size: 14, weight: .semibold).monospacedDigit())
                } else if isRun {
                    RunClock(state: state)
                        .font(.system(size: 13, weight: .semibold).monospacedDigit())
                        .frame(maxWidth: 52)
                } else {
                    Text(state.detail)
                        .font(.system(size: 13, weight: .semibold))
                        .lineLimit(1)
                        .frame(maxWidth: 60)
                }
            } minimal: {
                if let window = state.restWindow {
                    ProgressView(timerInterval: window, countsDown: true) {
                        EmptyView()
                    } currentValueLabel: {
                        Image(systemName: "timer").font(.system(size: 10, weight: .bold))
                    }
                    .progressViewStyle(.circular)
                    .tint(accent)
                } else {
                    Image(systemName: isRun ? "figure.run" : "dumbbell.fill")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundStyle(accent)
                }
            }
            .keylineTint(accent)
        }
    }
}

/// Logs the next set and starts its rest — straight from the Lock Screen.
private struct LogButton: View {
    let accent: Color
    var body: some View {
        Button(intent: LogNextSetIntent()) {
            Label("Log", systemImage: "checkmark")
                .font(.system(size: 15, weight: .bold))
                .padding(.horizontal, 6)
        }
        .buttonStyle(.borderedProminent)
        .buttonBorderShape(.capsule)
        .tint(accent)
    }
}

/// A round Log button (Dynamic Island): logs the next set and starts its rest.
private struct RoundLogButton: View {
    let accent: Color
    let diameter: CGFloat
    var body: some View {
        Button(intent: LogNextSetIntent()) {
            Image(systemName: "checkmark")
                .font(.system(size: diameter * 0.4, weight: .heavy))
                .foregroundStyle(.white)
                .frame(width: diameter, height: diameter)
                .background(Circle().fill(accent))
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Log set")
    }
}

private struct WorkoutLockScreenView: View {
    let state: ZealActivityState

    var body: some View {
        let accent = zealAccent(state.accentHex)
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Image(systemName: "dumbbell.fill")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundStyle(accent)
                Text(state.workoutName ?? "Workout")
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                Spacer()
                if let sets = state.setsLine {
                    Text(sets)
                        .font(.system(size: 13, weight: .semibold).monospacedDigit())
                        .foregroundStyle(.secondary)
                }
            }

            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(state.canLog == false ? "DONE" : "NEXT")
                        .font(.system(size: 11, weight: .heavy))
                        .foregroundStyle(accent)
                    Text(state.title)
                        .font(.system(size: 20, weight: .bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Text([state.detail, state.subtitle].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.system(size: 14, weight: .medium))
                        .foregroundStyle(.white.opacity(0.7))
                        .lineLimit(1)
                }
                Spacer(minLength: 0)
                if state.canLog != false {
                    LogButton(accent: accent)
                }
            }

            if let window = state.restWindow {
                HStack(spacing: 8) {
                    Text("Rest")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.6))
                    RestLine(window: window)
                }
            }
        }
        .padding(16)
    }
}

private struct RunLockScreenView: View {
    let state: ZealActivityState

    var body: some View {
        let accent = zealAccent(state.accentHex)
        HStack(spacing: 14) {
            Image(systemName: "figure.run")
                .font(.system(size: 22, weight: .bold))
                .foregroundStyle(accent)
            VStack(alignment: .leading, spacing: 2) {
                Text(state.title)
                    .font(.system(size: 17, weight: .bold))
                    .foregroundStyle(.white)
                Text(state.subtitle)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(.white.opacity(0.7))
            }
            Spacer()
            VStack(alignment: .trailing, spacing: 2) {
                RunClock(state: state)
                    .font(.system(size: 24, weight: .bold).monospacedDigit())
                    .foregroundStyle(accent)
                Text(state.detail)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(.white.opacity(0.7))
            }
        }
        .padding(16)
    }
}

/// Elapsed run time. Ticks on its own via the system timer text (no app updates
/// needed); shows a fixed value while paused.
private struct RunClock: View {
    let state: ZealActivityState

    var body: some View {
        if let frozen = state.runFrozen {
            Text(Self.format(frozen))
        } else if let start = state.runStart {
            Text(timerInterval: start...start.addingTimeInterval(60 * 60 * 48), pauseTime: nil, countsDown: false, showsHours: true)
                .multilineTextAlignment(.trailing)
        } else {
            Text("0:00")
        }
    }

    static func format(_ seconds: Double) -> String {
        let s = max(0, Int(seconds))
        let h = s / 3600, m = (s % 3600) / 60, sec = s % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, sec) : String(format: "%d:%02d", m, sec)
    }
}
