import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

// ─────────────────────────────────────────────────────────────────
// Zeal+ Live Activity: Lock Screen / banner and Dynamic Island.
// Layout follows the Phase 38 canvas (2026-12-16, owner-approved):
//
//  • System glass: no background tint, so iOS draws its own material and text
//    uses primary / secondary, which adapt to the wallpaper.
//  • Lifting: exercise, set line, set dots, and one round control on the right:
//    Log (Finish on the workout's last set). While you rest it stays, inside the
//    draining rest ring, and the countdown sits next to "Rest": the set can be
//    logged the moment you are ready. The next set or exercise shows only then.
//  • Run / walk: distance first, time and pace beside it, a pause/resume button.
//    Intervals swap to the current rep: orange for work, green for recover.
//  • Done: a short summary card that iOS clears after a few minutes.
//  • Collapsed island: set and elapsed time while lifting, ring and countdown at
//    rest, distance and pace on a run, rep and time left in intervals. Beside
//    another app (music) the numbers narrow to fit; they are never cut off.
//  • When a rest runs out the card turns to the next set by itself: the app sets
//    the activity's stale date to the end of the rest. iOS never redraws a stale
//    card sooner than two minutes after its last update, so after a shorter rest
//    it reads 0:00 for a while. That is why Log is on the card all through a rest.
// ─────────────────────────────────────────────────────────────────

/// The app's default accent (theme/color.ts `accent`), used when none is sent.
private let defaultAccent = Color(red: 0.537, green: 0.749, blue: 1.0) // #89BFFF
private let workOrange = Color(red: 1.0, green: 0.624, blue: 0.039)    // #FF9F0A (iOS orange)
private let recoverGreen = Color(red: 0.188, green: 0.820, blue: 0.345) // #30D158 (iOS green)

private func rgb(_ hex: String?) -> (Double, Double, Double)? {
    guard var value = hex?.trimmingCharacters(in: .whitespaces), !value.isEmpty else { return nil }
    if value.hasPrefix("#") { value.removeFirst() }
    var n: UInt64 = 0
    guard value.count == 6, Scanner(string: value).scanHexInt64(&n) else { return nil }
    return (Double((n >> 16) & 0xFF) / 255, Double((n >> 8) & 0xFF) / 255, Double(n & 0xFF) / 255)
}

private func zealAccent(_ hex: String?) -> Color {
    guard let (r, g, b) = rgb(hex) else { return defaultAccent }
    return Color(red: r, green: g, blue: b)
}

/// Dark or white text for an accent fill (same idea as getContrastTextColor in the app).
private func onAccent(_ hex: String?) -> Color {
    let (r, g, b) = rgb(hex) ?? (0.537, 0.749, 1.0)
    func lin(_ c: Double) -> Double { c <= 0.03928 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4) }
    let luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    return luminance > 0.35 ? Color(red: 0.043, green: 0.106, blue: 0.2) : .white
}

/// The rest color for how much of the rest is left: green → yellow → red, the
/// same stops as the in-app rest bars (utils/restColor.ts). Evaluated each render.
private func restColor(_ window: ClosedRange<Date>, now: Date = Date()) -> Color {
    let total = window.upperBound.timeIntervalSince(window.lowerBound)
    let ratio = total > 0 ? max(0, min(1, window.upperBound.timeIntervalSince(now) / total)) : 0
    let stops: [(Double, (Double, Double, Double))] = [
        (0, (1.0, 0.271, 0.227)),
        (0.125, (1.0, 0.271, 0.227)),
        (0.5, (1.0, 0.839, 0.039)),
        (1, (0.188, 0.820, 0.345)),
    ]
    for i in 1..<stops.count where ratio <= stops[i].0 {
        let (p0, c0) = stops[i - 1]
        let (p1, c1) = stops[i]
        let t = p1 == p0 ? 1 : (ratio - p0) / (p1 - p0)
        return Color(red: c0.0 + (c1.0 - c0.0) * t, green: c0.1 + (c1.1 - c0.1) * t, blue: c0.2 + (c1.2 - c0.2) * t)
    }
    return recoverGreen
}

private extension ZealActivityState {
    var restWindow: ClosedRange<Date>? {
        guard let end = restTimerEnd, end > Date() else { return nil }
        let start = min(restTimerStart ?? end.addingTimeInterval(-60), end)
        return start...end
    }
    var phaseWindow: ClosedRange<Date>? {
        guard let end = phaseEnd, end > Date() else { return nil }
        let start = min(phaseStart ?? end.addingTimeInterval(-60), end)
        return start...end
    }
    /// What to draw. Once a rest is over (iOS redraws the activity at its stale date, which is
    /// the end of the rest) this is the next set with its Log button, without the app running.
    func current(stale: Bool, now: Date = Date()) -> ZealActivityState {
        guard let end = restTimerEnd, stale || end <= now else { return self }
        var next = self
        next.restTimerEnd = nil
        next.restTimerStart = nil
        next.upNext = nil
        if let nextTitle {
            next.title = nextTitle
            next.setIndex = nextSetIndex
            next.setCount = nextSetCount
        }
        return next
    }
    var isDone: Bool { stats != nil }
    var isWalk: Bool { runMode == "walk" }
    var hasIntervals: Bool { phase != nil }
    var phaseColor: Color { phase == "recover" ? recoverGreen : workOrange }
    /// "Set 3 of 5 · 185 lb × 5", or "Last set · 35 lb × 12".
    var setLine: String {
        let lead = isLastSet == true ? "Last set" : subtitle
        return [lead, detail].filter { !$0.isEmpty }.joined(separator: " · ")
    }
    /// "3/5" for the collapsed island.
    var setFraction: String? {
        if let i = setIndex, let n = setCount, n > 0 { return "\(min(i + 1, n))/\(n)" }
        if let d = setsDone, let t = setsTotal, t > 0 { return "\(d)/\(t)" }
        return nil
    }
}

// ─────────────────────────────────────────────────────────────────

struct ZealLiveActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ZealActivityAttributes.self) { context in
            let state = context.state.current(stale: context.isStale)
            Group {
                if context.attributes.activityType == "run" {
                    RunCard(state: state)
                } else {
                    WorkoutCard(state: state)
                }
            }
            .padding(.vertical, 14)
            .padding(.leading, 16)
            .padding(.trailing, 14)
            .activitySystemActionForegroundColor(zealAccent(state.accentHex))
        } dynamicIsland: { context in
            let state = context.state.current(stale: context.isStale)
            let accent = zealAccent(state.accentHex)
            let isRun = context.attributes.activityType == "run"

            return DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) {
                    Group {
                        if isRun {
                            RunCard(state: state, compact: true)
                        } else {
                            WorkoutCard(state: state, expanded: true)
                        }
                    }
                    .padding(.horizontal, 6)
                    .padding(.bottom, 4)
                }
            } compactLeading: {
                CompactLeading(state: state, isRun: isRun, accent: accent)
            } compactTrailing: {
                CompactTrailing(state: state, isRun: isRun, accent: accent)
            } minimal: {
                Minimal(state: state, isRun: isRun, accent: accent)
            }
            .keylineTint(accent)
        }
    }
}

// ── Lifting ──────────────────────────────────────────────────────

private struct WorkoutCard: View {
    let state: ZealActivityState
    var expanded = false

    var body: some View {
        if state.isDone {
            DoneCard(state: state)
        } else {
            let resting = state.restWindow != nil
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 0) {
                    if expanded, let window = state.restWindow {
                        RestLine(window: window, size: 22)
                    } else {
                        Text(state.title)
                            .font(.system(size: expanded ? 22 : 20, weight: .semibold))
                            .lineLimit(1)
                            .minimumScaleFactor(0.8)
                    }
                    if state.canLog == false {
                        Text(state.subtitle)
                            .font(.system(size: 15))
                            .foregroundStyle(.secondary)
                            .padding(.top, 2)
                    } else if !resting {
                        Text(state.setLine)
                            .font(.system(size: 15).monospacedDigit())
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                            .padding(.top, 2)
                    } else if expanded, let next = state.upNext {
                        Text("Up next · \(next)")
                            .font(.system(size: 15))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                            .padding(.top, 2)
                    }
                    if !expanded, let window = state.restWindow {
                        RestLine(window: window, size: 15).padding(.top, 2)
                    }
                    if let count = state.setCount, count > 0 {
                        SetDots(index: state.setIndex ?? 0, count: count, highlight: !resting, accent: zealAccent(state.accentHex))
                            .padding(.top, 9)
                    }
                    if resting, !expanded, let next = state.upNext {
                        Text("Up next · \(next)")
                            .font(.system(size: 14))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                            .minimumScaleFactor(0.85)
                            .padding(.top, 9)
                    }
                }
                Spacer(minLength: 0)
                if state.canLog != false {
                    LogButton(state: state, diameter: expanded ? 64 : 68)
                }
            }
        }
    }
}

/// One capsule per set: done = filled, the set you're on = accent, the rest faint.
private struct SetDots: View {
    let index: Int
    let count: Int
    let highlight: Bool
    let accent: Color

    var body: some View {
        let width: CGFloat = count <= 6 ? 22 : max(8, 150 / CGFloat(count) - 4)
        HStack(spacing: 4) {
            ForEach(0..<min(count, 12), id: \.self) { i in
                Capsule()
                    .fill(i < index ? AnyShapeStyle(.primary) : (i == index && highlight ? AnyShapeStyle(accent) : AnyShapeStyle(.primary.opacity(0.22))))
                    .frame(width: width, height: 4)
            }
        }
    }
}

/// Logs the next set and starts its rest. On the workout's last set it reads
/// Finish: it logs that set and the card shows the workout is ready to finish.
/// During a rest the button sits inside the draining ring.
private struct LogButton: View {
    let state: ZealActivityState
    let diameter: CGFloat

    var body: some View {
        let last = state.isLastSet == true
        let window = state.restWindow
        let disc = window == nil ? diameter : diameter - 14
        Button(intent: LogNextSetIntent()) {
            VStack(spacing: 1) {
                Image(systemName: last ? "flag.fill" : "checkmark")
                    .font(.system(size: disc * 0.32, weight: .bold))
                Text(last ? "Finish" : "Log")
                    .font(.system(size: 12, weight: .semibold))
            }
            .foregroundStyle(onAccent(state.accentHex))
            .frame(width: disc, height: disc)
            .background(Circle().fill(zealAccent(state.accentHex)))
            .frame(width: diameter, height: diameter)
            .background { if let window { RestRing(window: window, diameter: diameter) } }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(last ? "Log last set and finish" : "Log set")
    }
}

/// The rest, as a ring that drains by itself.
private struct RestRing: View {
    let window: ClosedRange<Date>
    let diameter: CGFloat

    var body: some View {
        ProgressView(timerInterval: window, countsDown: true) {
            EmptyView()
        } currentValueLabel: {
            EmptyView()
        }
        .progressViewStyle(.circular)
        .tint(restColor(window))
        .frame(width: diameter, height: diameter)
    }
}

/// "Rest 0:45". A still copy of the time sets the width, since a running timer takes all it can get.
private struct RestLine: View {
    let window: ClosedRange<Date>
    let size: CGFloat

    var body: some View {
        HStack(spacing: size * 0.3) {
            Text("Rest")
            Text(timerTemplate(window.upperBound.timeIntervalSince(window.lowerBound)))
                .hidden()
                .overlay(alignment: .leading) {
                    Text(timerInterval: window, countsDown: true).multilineTextAlignment(.leading)
                }
                .foregroundStyle(restColor(window))
        }
        .font(.system(size: size, weight: .semibold).monospacedDigit())
        .lineLimit(1)
        .fixedSize()
    }
}

private struct DoneCard: View {
    let state: ZealActivityState

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(state.title)
                .font(.system(size: 20, weight: .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
            HStack(alignment: .top, spacing: 8) {
                ForEach(Array((state.stats ?? []).prefix(3).enumerated()), id: \.offset) { _, stat in
                    VStack(alignment: .leading, spacing: 0) {
                        Text(stat.label)
                            .font(.system(size: 13))
                            .foregroundStyle(.secondary)
                        Text(stat.value)
                            .font(.system(size: 22, weight: .semibold).monospacedDigit())
                            .lineLimit(1)
                            .minimumScaleFactor(0.7)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
}

// ── Run / walk / intervals ───────────────────────────────────────

private struct RunCard: View {
    let state: ZealActivityState
    var compact = false

    var body: some View {
        let accent = zealAccent(state.accentHex)
        VStack(alignment: .leading, spacing: 8) {
            RunHeader(state: state, accent: accent)
            if state.isDone {
                StatRow(stats: state.stats ?? [])
            } else if state.hasIntervals {
                HStack(alignment: .center, spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(state.phase == "recover" ? "Recover" : "Work")
                            .font(.system(size: 20, weight: .semibold))
                            .foregroundStyle(state.phaseColor)
                        if let note = state.phaseNote, !note.isEmpty {
                            Text(note)
                                .font(.system(size: 15).monospacedDigit())
                                .foregroundStyle(.secondary)
                                .lineLimit(1)
                                .minimumScaleFactor(0.85)
                        }
                    }
                    Spacer(minLength: 0)
                    if let window = state.phaseWindow {
                        PhaseRing(window: window, color: state.phaseColor, diameter: compact ? 56 : 64)
                    }
                }
                if let rep = state.rep, let reps = state.reps, reps > 0 {
                    RepStrip(rep: rep, reps: reps, color: state.phaseColor)
                }
            } else {
                let dim = state.runStatus == "paused" || state.runStatus == "autoPaused"
                HStack(alignment: .bottom, spacing: 16) {
                    HStack(alignment: .bottom, spacing: 16) {
                        Distance(text: state.subtitle)
                        VStack(alignment: .leading, spacing: 0) {
                            Text("Time").font(.system(size: 13)).foregroundStyle(.secondary)
                            RunClock(state: state).font(.system(size: 20, weight: .semibold).monospacedDigit())
                        }
                        VStack(alignment: .leading, spacing: 0) {
                            Text("Pace").font(.system(size: 13)).foregroundStyle(.secondary)
                            Text(state.detail.isEmpty ? "–" : state.detail)
                                .font(.system(size: 20, weight: .semibold).monospacedDigit())
                        }
                    }
                    .opacity(dim ? 0.55 : 1)
                    Spacer(minLength: 0)
                    if state.runStatus != "autoPaused" {
                        RunControlButton(paused: state.runStatus == "paused", accentHex: state.accentHex)
                    }
                }
            }
        }
    }
}

private struct RunHeader: View {
    let state: ZealActivityState
    let accent: Color

    var body: some View {
        HStack(spacing: 6) {
            icon
            Text(label)
                .foregroundStyle(labelColor)
                .lineLimit(1)
            Spacer(minLength: 0)
            if state.isDone {
                Text("Finished")
            } else if state.hasIntervals {
                Text(state.subtitle).monospacedDigit()
            }
        }
        .font(.system(size: 13, weight: .semibold))
        .foregroundStyle(.secondary)
    }

    private var label: String {
        if state.isDone { return state.isWalk ? "Outdoor Walk" : "Outdoor Run" }
        if state.runStatus == "paused" { return "Paused" }
        if state.runStatus == "autoPaused" { return "Auto-paused · start moving to resume" }
        if state.hasIntervals, let rep = state.rep {
            return state.reps.map { "Intervals · Rep \(rep) of \($0)" } ?? "Intervals · Rep \(rep)"
        }
        return state.isWalk ? "Outdoor Walk" : "Outdoor Run"
    }

    private var labelColor: AnyShapeStyle {
        state.runStatus == "paused" || state.runStatus == "autoPaused" ? AnyShapeStyle(workOrange) : AnyShapeStyle(.secondary)
    }

    @ViewBuilder private var icon: some View {
        if state.isDone {
            Image(systemName: "checkmark").foregroundStyle(recoverGreen)
        } else if state.runStatus == "paused" {
            Image(systemName: "pause.fill").foregroundStyle(workOrange)
        } else if state.runStatus == "autoPaused" {
            Image(systemName: "pause.circle").foregroundStyle(workOrange)
        } else if state.hasIntervals {
            Image(systemName: state.phase == "recover" ? "figure.walk" : "figure.run").foregroundStyle(state.phaseColor)
        } else {
            Image(systemName: state.isWalk ? "figure.walk" : "figure.run").foregroundStyle(accent)
        }
    }
}

/// "3.21 mi" with a smaller unit.
private struct Distance: View {
    let text: String
    var body: some View {
        let parts = text.split(separator: " ", maxSplits: 1).map(String.init)
        (Text(parts.first ?? "0").font(.system(size: 30, weight: .semibold).monospacedDigit())
            + Text(parts.count > 1 ? " \(parts[1])" : "").font(.system(size: 17, weight: .semibold)))
            .lineLimit(1)
            .minimumScaleFactor(0.7)
    }
}

private struct StatRow: View {
    let stats: [ZealStat]
    var body: some View {
        HStack(alignment: .bottom, spacing: 16) {
            if let first = stats.first { Distance(text: first.value) }
            ForEach(Array(stats.dropFirst().prefix(2).enumerated()), id: \.offset) { _, stat in
                VStack(alignment: .leading, spacing: 0) {
                    Text(stat.label).font(.system(size: 13)).foregroundStyle(.secondary)
                    Text(stat.value).font(.system(size: 20, weight: .semibold).monospacedDigit())
                }
            }
            Spacer(minLength: 0)
        }
    }
}

private struct RunControlButton: View {
    let paused: Bool
    let accentHex: String?

    var body: some View {
        Group {
            if paused {
                Button(intent: ResumeRunIntent()) { face("play.fill", fill: AnyShapeStyle(zealAccent(accentHex)), ink: onAccent(accentHex)) }
                    .accessibilityLabel("Resume run")
            } else {
                Button(intent: PauseRunIntent()) { face("pause.fill", fill: AnyShapeStyle(.primary.opacity(0.16)), ink: .primary) }
                    .accessibilityLabel("Pause run")
            }
        }
        .buttonStyle(.plain)
    }

    private func face(_ symbol: String, fill: AnyShapeStyle, ink: Color) -> some View {
        Image(systemName: symbol)
            .font(.system(size: 19, weight: .bold))
            .foregroundStyle(ink)
            .frame(width: 52, height: 52)
            .background(Circle().fill(fill))
    }
}

private struct PhaseRing: View {
    let window: ClosedRange<Date>
    let color: Color
    let diameter: CGFloat

    var body: some View {
        ZStack {
            ProgressView(timerInterval: window, countsDown: true) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .progressViewStyle(.circular)
            .tint(color)
            .frame(width: diameter, height: diameter)
            Text(timerInterval: window, countsDown: true)
                .font(.system(size: diameter * 0.27, weight: .semibold).monospacedDigit())
                .multilineTextAlignment(.center)
                .frame(width: diameter - 14)
        }
        .frame(width: diameter, height: diameter)
    }
}

/// One segment per rep: done filled, current in the phase colour, the rest faint.
private struct RepStrip: View {
    let rep: Int
    let reps: Int
    let color: Color

    var body: some View {
        HStack(spacing: 3) {
            ForEach(1...max(1, min(reps, 20)), id: \.self) { i in
                Capsule()
                    .fill(i < rep ? AnyShapeStyle(.primary) : (i == rep ? AnyShapeStyle(color) : AnyShapeStyle(.primary.opacity(0.22))))
                    .frame(height: 4)
            }
        }
        .padding(.top, 2)
    }
}

/// Elapsed run time. Ticks on its own via the system timer text; fixed while paused.
private struct RunClock: View {
    let state: ZealActivityState

    var body: some View {
        if let frozen = state.runFrozen {
            Text(Self.format(frozen))
        } else if let start = state.runStart {
            Text(timerInterval: start...start.addingTimeInterval(60 * 60 * 48), pauseTime: nil, countsDown: false, showsHours: true)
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

// ── Dynamic Island, collapsed and minimal ───────────────────────

private struct SmallRing: View {
    let window: ClosedRange<Date>
    let color: Color
    var body: some View {
        ProgressView(timerInterval: window, countsDown: true) {
            EmptyView()
        } currentValueLabel: {
            EmptyView()
        }
        .progressViewStyle(.circular)
        .tint(color)
        .frame(width: 20, height: 20)
    }
}

/// Collapsed island text that is never cut to "0:…". With music playing, iOS squeezes both
/// halves into about 50 points, so narrower cuts of the font step in before anything is dropped.
/// A running timer asks for all the width there is, so a still copy (`template`) sets the size.
private struct TightText: View {
    var text: Text
    var template: String
    var size: CGFloat = 14

    var body: some View {
        ViewThatFits(in: .horizontal) {
            cut(size, .standard)
            cut(size, .condensed)
            cut(size - 1, .compressed)
            cut(size - 3, .compressed)
        }
    }

    private func cut(_ size: CGFloat, _ width: Font.Width) -> some View {
        let font = Font.system(size: size, weight: .semibold).width(width).monospacedDigit()
        return Text(template)
            .font(font)
            .lineLimit(1)
            .fixedSize()
            .hidden()
            .overlay(alignment: .trailing) {
                text.font(font).lineLimit(1).multilineTextAlignment(.trailing)
            }
    }
}

/// "0:45", or "00:45" / "0:00:45" for longer windows: the widest a countdown over `window` gets.
private func timerTemplate(_ seconds: TimeInterval) -> String {
    if seconds >= 3600 { return "0:00:00" }
    return seconds >= 600 ? "00:00" : "0:00"
}

private func countdown(_ window: ClosedRange<Date>, size: CGFloat = 14) -> TightText {
    TightText(
        text: Text(timerInterval: window, countsDown: true),
        template: timerTemplate(window.upperBound.timeIntervalSince(window.lowerBound)),
        size: size
    )
}

private struct CompactLeading: View {
    let state: ZealActivityState
    let isRun: Bool
    let accent: Color

    var body: some View {
        if state.isDone {
            Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundStyle(recoverGreen)
        } else if !isRun, let window = state.restWindow {
            SmallRing(window: window, color: restColor(window))
        } else if isRun && state.hasIntervals {
            label(state.phase == "recover" ? "figure.walk" : "figure.run", state.phaseColor,
                  state.rep.map { r in state.reps.map { "\(r)/\($0)" } ?? "\(r)" })
        } else if isRun {
            label(state.isWalk ? "figure.walk" : "figure.run", accent, state.subtitle)
        } else {
            label("dumbbell.fill", accent, state.setFraction)
        }
    }

    /// Icon and number; the number alone when there is no room for both.
    @ViewBuilder private func label(_ symbol: String, _ color: Color, _ text: String?) -> some View {
        let icon = Image(systemName: symbol).font(.system(size: 13, weight: .bold)).foregroundStyle(color)
        if let text {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 5) { icon; number(text, .standard) }
                HStack(spacing: 3) { icon; number(text, .compressed) }
                number(text, .compressed)
            }
        } else {
            icon
        }
    }

    private func number(_ text: String, _ width: Font.Width) -> some View {
        Text(text).font(.system(size: 14, weight: .semibold).width(width).monospacedDigit()).lineLimit(1).fixedSize()
    }
}

private struct CompactTrailing: View {
    let state: ZealActivityState
    let isRun: Bool
    let accent: Color

    var body: some View {
        if state.isDone {
            still("Done")
        } else if !isRun, let window = state.restWindow {
            countdown(window).foregroundStyle(restColor(window))
        } else if isRun, state.hasIntervals, let window = state.phaseWindow {
            countdown(window).foregroundStyle(state.phaseColor)
        } else if isRun {
            still(state.detail.isEmpty ? "–" : state.detail).foregroundStyle(accent)
        } else if let start = state.workoutStart {
            TightText(
                text: Text(timerInterval: start...start.addingTimeInterval(60 * 60 * 12), countsDown: false),
                template: timerTemplate(max(600, Date().timeIntervalSince(start) + 120))
            )
            .foregroundStyle(accent)
        }
    }

    private func still(_ text: String) -> TightText { TightText(text: Text(text), template: text) }
}

/// The small circle beside another app's activity: always a number while there is one to show.
private struct Minimal: View {
    let state: ZealActivityState
    let isRun: Bool
    let accent: Color

    var body: some View {
        if state.isDone {
            Image(systemName: "checkmark").font(.system(size: 13, weight: .bold)).foregroundStyle(recoverGreen)
        } else if !isRun, let window = state.restWindow {
            countdown(window, size: 13).foregroundStyle(restColor(window))
        } else if isRun, state.hasIntervals, let window = state.phaseWindow {
            countdown(window, size: 13).foregroundStyle(state.phaseColor)
        } else if !isRun, let sets = state.setFraction {
            TightText(text: Text(sets), template: sets, size: 13).foregroundStyle(accent)
        } else {
            Image(systemName: isRun ? (state.isWalk ? "figure.walk" : "figure.run") : "dumbbell.fill")
                .font(.system(size: 13, weight: .bold))
                .foregroundStyle(accent)
        }
    }
}
