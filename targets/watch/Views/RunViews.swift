import SwiftUI

/// Swipe right for the controls. On the run itself the crown turns through its three pages.
struct RunScreen: View {
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: RunSession
    @ObservedObject private var recorder: Recorder
    @State private var page = firstPage(1)
    @State private var turned = firstTurn()

    init(session: RunSession) {
        self.session = session
        recorder = session.recorder
    }

    var body: some View {
        // The page that asks for the treadmill's distance has no ring to keep clear of.
        CenteredTime(on: session.phase != .treadmill) { screen }
    }

    @ViewBuilder private var screen: some View {
        switch session.phase {
        case .place: PlaceView(session: session, recorder: recorder)
        case .count(let n): CountView(n: n)
        case .paused: PausedView(session: session)
        case .treadmill: TreadmillView(session: session)
        case .done: RunDone(session: session)
        case .running:
            if let mile = session.mile {
                MileView(session: session, mile: mile)
            } else {
                TabView(selection: $page) {
                    RunControls(session: session, page: $page).tag(0)
                    CrownPages(on: $turned, count: 3, active: page == 1) {
                        switch turned {
                        case 0: if session.run.segments.isEmpty { RunNumbers(session: session, recorder: recorder) } else { PartView(session: session, recorder: recorder) }
                        case 1: MilesView(session: session)
                        default: HeartView(session: session, recorder: recorder)
                        }
                    }
                    .tag(1)
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                .ignoresSafeArea()
            }
        }
    }
}

/// Pages the crown or a finger turns, up and down. watchOS has its own, but its dots land on the ring.
struct CrownPages<Content: View>: View {
    @Environment(\.isLuminanceReduced) private var wristDown
    @Binding var on: Int
    let count: Int
    let active: Bool
    @ViewBuilder var content: Content
    @State private var crown = 0.0
    @FocusState private var crownHere: Bool

    var body: some View {
        ZStack {
            content.id(on).transition(.opacity)
            if !wristDown { PageDots(on: on, count: count) }
        }
        .contentShape(Rectangle())
        .simultaneousGesture(DragGesture(minimumDistance: 24).onEnded { drag in
            guard abs(drag.translation.height) > abs(drag.translation.width) * 1.5 else { return }
            turn(to: on + (drag.translation.height < 0 ? 1 : -1))
        })
        .focusable()
        .focused($crownHere)
        .digitalCrownRotation($crown, from: 0, through: Double(count - 1), by: 1, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
        .onChange(of: crown) { _, now in turn(to: Int(now.rounded())) }
        .onChange(of: active) { _, here in crownHere = here }
        .onAppear { crown = Double(on); crownHere = active }
    }

    private func turn(to page: Int) {
        let page = min(count - 1, max(0, page))
        guard page != on else { return }
        withAnimation(.easeOut(duration: 0.2)) { on = page }
        if Int(crown.rounded()) != page { crown = Double(page) }
    }
}

private struct PageDots: View {
    let on: Int
    let count: Int

    var body: some View {
        Board { Dots(on: on, count: count) }.accessibilityHidden(true).allowsHitTesting(false)
    }

    private struct Dots: View {
        @Environment(\.u) private var u
        let on: Int
        let count: Int

        var body: some View {
            VStack(spacing: 15 * u) {
                ForEach(0..<count, id: \.self) { n in Circle().fill(.white.opacity(n == on ? 1 : 0.3)).frame(width: 10 * u, height: 10 * u) }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
            .padding(.trailing, 28 * u)
        }
    }
}

// ── Before it starts ──────────────────────────────────────────────

struct PlaceView: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: RunSession
    @ObservedObject var recorder: Recorder

    var body: some View {
        Board {
            Glow(color: .run)
            Button { model.cancelRun() } label: {
                Image(systemName: "xmark").font(.system(size: 28 * u, weight: .bold)).foregroundStyle(.white).frame(width: 70 * u, height: 60 * u, alignment: .leading).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .topLeft(24)
            .accessibilityLabel("Cancel")
            PlaceMark()
            Say(recorder.placeRefused ? "Location is off" : "Finding GPS", 36, .bold).top(206, 44)
            Text(recorder.placeRefused ? "Turn it on for Zeal+ in the watch’s settings to save your route." : "A few seconds, outside with a view of the sky.")
                .font(.system(size: 26 * u, weight: .medium)).foregroundStyle(Color(hex: 0xC4C4C4)).multilineTextAlignment(.center).lineLimit(3).minimumScaleFactor(0.8)
                .padding(.horizontal, 50 * u).top(256, 100)
            Pill(label: "Start anyway", fill: Color.track, ink: .white, width: 300, size: 33) { session.countDown() }.bottom(36)
        }
        .onChange(of: recorder.fix) { _, _ in session.placeFound() }
    }
}

private struct PlaceMark: View {
    @Environment(\.u) private var u
    var body: some View { Image(systemName: "location.fill").font(.system(size: 60 * u)).foregroundStyle(Color.runWords).top(106, 80).accessibilityHidden(true) }
}

struct CountView: View {
    let n: Int
    var body: some View {
        Board {
            EdgeLine(share: Double(n) / 3, color: .run)
            Say("\(n)", 250, .semibold).top(120, 256)
        }
    }
}

// ── Running ───────────────────────────────────────────────────────

/// Two numbers side by side.
struct Pair: View {
    @Environment(\.u) private var u
    @Environment(\.isLuminanceReduced) private var wristDown
    let left: (String, String)
    let right: (String, String)
    var leftColor: Color = .white

    var body: some View {
        HStack(spacing: 0) {
            one(left, leftColor)
            one(right, .white)
        }
        .padding(.horizontal, 40 * u)
    }

    private func one(_ part: (String, String), _ color: Color) -> some View {
        VStack(spacing: 0) {
            Say(part.0, 54, .semibold, wristDown ? Color(hex: 0xC4C4C4) : color)
            Say(part.1, 25, .medium, wristDown ? .dim : .soft)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}

struct RunNumbers: View {
    @Environment(\.u) private var u
    @Environment(\.isLuminanceReduced) private var wristDown
    @ObservedObject var session: RunSession
    @ObservedObject var recorder: Recorder

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { time in
            let there = session.goalReached
            Board {
                EdgeLine(share: there ? 1 : session.progress(at: time.date), color: there ? .go : .run)
                Pulse(recorder: recorder)
                Say(distance(session.meters, metric: session.metric), 150, .semibold, wristDown ? .soft : .white).padding(.horizontal, 30 * u).top(78, 150)
                    .accessibilityLabel("\(distance(session.meters, metric: session.metric)) \(session.metric ? "kilometers" : "miles")")
                Say(goal, 29, .medium, wristDown ? .dim : .soft).top(222, 36)
                Pair(left: (clock(session.elapsed(at: time.date)), "Time"), right: (paceText(session.pace), session.metric ? "Pace /km" : "Pace /mi")).top(282)
                HStack(spacing: 8 * u) {
                    Image(systemName: "figure.run").font(.system(size: 26 * u, weight: .medium)).foregroundStyle(wristDown ? Color.dim : .runWords)
                    Say(session.indoor ? "Treadmill" : session.run.title, 27, .medium, wristDown ? .dim : Color(hex: 0xC4C4C4))
                }
                .top(398, 34)
            }
        }
    }

    private var goal: String {
        let unit = session.metric ? "km" : "mi"
        if let meters = session.run.meters {
            let far = "\(distance(meters, metric: session.metric, places: 1)) \(unit)"
            return session.goalReached ? "\(far) reached" : "of \(far)"
        }
        if let seconds = session.run.seconds { return "\(unit) · \(spell(seconds)) planned" }
        return unit
    }
}

/// A part of a run and walk, or of repeats: what to do now, how much is left, and what comes after.
struct PartView: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @ObservedObject var session: RunSession
    @ObservedObject var recorder: Recorder

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { time in
            if let now = session.segment, let left = session.left(at: time.date) {
                let easy = now.kind == "recovery" || now.name == "Walk"
                let color: Color = easy ? .go : accent
                Board {
                    EdgeLine(share: left.share, color: color)
                    Pulse(recorder: recorder)
                    Say(heading(now), now.kind == "work" && now.name == "Rep" ? 38 : 48, .heavy, easy ? .goWords : accent).top(82, 58)
                    if now.seconds != nil {
                        Say(clock(left.amount, up: true), 146, .semibold).padding(.horizontal, 30 * u).top(140, 146)
                        Say(round(now), 30, .semibold).top(290, 40)
                        Say(after, 26, .medium, .soft).padding(.horizontal, 40 * u).top(328, 34)
                        Rounds(part: now, color: color)
                        Say("\(distance(session.meters, metric: session.metric)) \(session.metric ? "km" : "mi")", 26, .medium, .soft).top(404, 32)
                    } else {
                        HStack(alignment: .firstTextBaseline, spacing: 8 * u) {
                            Say("\(Int(left.amount.rounded(.up)))", 132, .semibold)
                            Say("m left", 32, .medium, .soft)
                        }
                        .padding(.horizontal, 30 * u)
                        .top(130, 140)
                        Pair(
                            left: (paceText(session.partPace), session.metric ? "Pace /km" : "Pace /mi"),
                            right: (paceText(now.targetPace.map { $0 * session.unit }), "Target"),
                            leftColor: onPace(now) ? .goWords : .white
                        )
                        .top(276)
                        Say(after, 26, .medium, .soft).padding(.horizontal, 40 * u).top(394, 36)
                    }
                }
            } else {
                // Every part done: the run goes on as an ordinary one.
                RunNumbers(session: session, recorder: recorder)
            }
        }
    }

    private func heading(_ part: WatchSegment) -> String {
        guard part.name == "Rep", let rep = part.rep else { return part.name }
        return part.reps.map { "Rep \(rep) of \($0)" } ?? "Rep \(rep)"
    }

    private func round(_ part: WatchSegment) -> String {
        guard part.name == "Run" || part.name == "Walk", let round = part.rep else { return "\(clock(session.elapsed())) so far" }
        return part.reps.map { "Round \(round) of \($0)" } ?? "Round \(round)"
    }

    private var after: String {
        guard let next = session.nextSegment else { return "Last one" }
        return "Next: \(next.name.lowercased()) \(next.seconds.map(spell) ?? "\(Int(next.meters ?? 0)) m")"
    }

    private func onPace(_ part: WatchSegment) -> Bool {
        guard let target = part.targetPace.map({ $0 * session.unit }), let now = session.partPace else { return false }
        return now <= target
    }
}

/// A small mark for every round: done, now, still to do.
private struct Rounds: View {
    @Environment(\.u) private var u
    let part: WatchSegment
    let color: Color

    var body: some View {
        if let round = part.rep, let all = part.reps, all > 1, all <= 12 {
            HStack(spacing: 8 * u) {
                ForEach(1...all, id: \.self) { n in
                    Capsule().fill(n < round ? color : n == round ? .white : .white.opacity(0.18)).frame(width: min(22, 250 / CGFloat(all) - 8) * u, height: 10 * u)
                }
            }
            .top(382, 14)
            .accessibilityHidden(true)
        }
    }
}

struct MileView: View {
    let session: RunSession
    let mile: RunSession.Mile

    var body: some View {
        let name = session.metric ? "Kilometer" : "Mile"
        Board {
            EdgeLine(share: session.progress(), color: .run)
            Say("\(name) \(mile.number)", 40, .bold, .runWords).top(108, 46)
            Say(clock(mile.seconds.rounded()), 134, .semibold).top(156, 146)
            if let before = mile.before {
                let gap = Int((before - mile.seconds).rounded())
                Say(gap == 0 ? "Same as \(name.lowercased()) \(mile.number - 1)" : "\(abs(gap)) sec \(gap > 0 ? "faster" : "slower") than \(name.lowercased()) \(mile.number - 1)", 29, .semibold, gap > 0 ? .goWords : .soft)
                    .top(310, 42)
            }
            Say("\(clock(session.elapsed())) so far", 27, .medium, .soft).top(356, 36)
        }
    }
}

struct MilesView: View {
    @Environment(\.u) private var u
    @ObservedObject var session: RunSession

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { time in
            let whole = Array(session.splits.enumerated())
            let best = session.splits.map(\.seconds).min() ?? 1
            Board {
                EdgeLine(share: (session.meters / session.unit).truncatingRemainder(dividingBy: 1), color: .run)
                Corner(text: session.metric ? "Kilometers" : "Miles")
                VStack(alignment: .leading, spacing: 10 * u) {
                    // The last two, and the one under way.
                    ForEach(whole.suffix(2), id: \.offset) { at, split in
                        row("\(at + 1)", clock(split.seconds.rounded()))
                            .frame(width: 300 * u * max(0.7, best / split.seconds), height: 74 * u)
                            .background(RoundedRectangle(cornerRadius: 22 * u, style: .continuous).fill(Color.run.opacity(0.32)))
                    }
                    row("\(session.splits.count + 1)", clock(session.elapsed(at: time.date) - session.splits.reduce(0) { $0 + $1.seconds }))
                        .frame(width: 250 * u, height: 74 * u)
                        .overlay(RoundedRectangle(cornerRadius: 22 * u, style: .continuous).strokeBorder(Color.run.opacity(0.7), lineWidth: 2 * u))
                }
                .topLeft(100)
                Say("Average \(paceText(session.pace)) \(session.metric ? "/km" : "/mi")", 28, .medium, .soft).top(372, 40)
            }
        }
    }

    private func row(_ number: String, _ time: String) -> some View {
        HStack {
            Say(number, 29, .semibold, Color(hex: 0xD5E4FF))
            Spacer()
            Say(time, 40, .semibold)
        }
        .padding(.horizontal, 22 * u)
        .accessibilityElement(children: .combine)
    }
}

struct HeartView: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var store: WatchStore
    @ObservedObject var session: RunSession
    @ObservedObject var recorder: Recorder

    /// The iPhone's five zones (services/runHRZones.ts), each a tenth of the most the heart does.
    private var zone: Int? {
        guard let heart = recorder.heart, let most = store.plan?.maxHeartRate, most > 0 else { return nil }
        let share = heart / most
        return share < 0.5 ? nil : min(5, Int((share - 0.5) * 10) + 1)
    }

    private static let colors: [Color] = [.run, .go, .warn, Color(hex: 0xF97316), .stop]

    var body: some View {
        Board {
            EdgeLine(share: session.progress(), color: .run)
            Corner(text: "Heart")
            HStack(spacing: 14 * u) {
                Image(systemName: "heart.fill").font(.system(size: 50 * u)).foregroundStyle(Color.stop)
                Say(recorder.heart.map { "\(Int($0.rounded()))" } ?? "--", 146, .semibold)
            }
            .top(92, 150)
            .accessibilityElement(children: .combine)
            Say(zone.map { "Zone \($0)" } ?? "No zone yet", 36, .bold, zone.map { $0 == 1 ? .runWords : Self.colors[$0 - 1] } ?? .soft).top(250, 40)
            HStack(spacing: 6 * u) {
                ForEach(1...5, id: \.self) { n in
                    Capsule().fill(Self.colors[n - 1].opacity(zone == n ? 1 : 0.45)).frame(width: (zone == n ? 104 : 46) * u, height: (zone == n ? 20 : 12) * u)
                }
            }
            .top(326, 24)
            .accessibilityHidden(true)
            Say("Average \(recorder.heartAverage.map { "\(Int($0.rounded()))" } ?? "--")", 28, .medium, .soft).top(372, 40)
        }
    }
}

// ── Controls, paused, treadmill ───────────────────────────────────

struct RunControls: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @ObservedObject var session: RunSession
    @Binding var page: Int

    var body: some View {
        Board {
            TimelineView(.periodic(from: .now, by: 1)) { time in Corner(text: clock(session.elapsed(at: time.date)), color: accent) }
            HStack(spacing: 8 * u) {
                Square(icon: "xmark", label: "End", fill: Color.stop.opacity(0.24), ink: Color(hex: 0xFF8A80)) { Task { await session.end() } }
                Square(icon: "pause.fill", label: "Pause", fill: Color.warn.opacity(0.22), ink: Color(hex: 0xF5CF4A)) { session.pause(); page = 1 }
            }
            .top(92)
            if session.segment != nil {
                Pill(label: "Next part", icon: "forward.end.fill", fill: Color.track, ink: .white, width: 300, height: 100, size: 31) { session.skipPart(); page = 1 }.top(290)
            }
        }
    }
}

struct PausedView: View {
    @Environment(\.u) private var u
    @ObservedObject var session: RunSession

    var body: some View {
        Board {
            EdgeLine(share: session.progress(), color: Color(hex: 0x8A8A8A))
            Corner(text: "Paused", color: Color(hex: 0xF5CF4A))
            HStack(alignment: .firstTextBaseline, spacing: 8 * u) {
                Say(distance(session.meters, metric: session.metric), 110, .semibold, .soft)
                Say(session.metric ? "km" : "mi", 32, .medium, .soft)
            }
            .top(86, 120)
            Say(clock(session.elapsed()), 34, .semibold, .soft).top(206, 40)
            Pill(label: "Resume", icon: "play.fill", width: 300, height: 92) { session.resume() }.top(268)
            Pill(label: "End run", fill: Color.stop.opacity(0.26), ink: Color(hex: 0xFF9B92), width: 260, height: 82, size: 33) { Task { await session.end() } }.top(374)
        }
    }
}

/// The treadmill knows better than the wrist.
struct TreadmillView: View {
    @Environment(\.u) private var u
    @ObservedObject var session: RunSession
    @State private var shown: Double
    @FocusState private var crownHere: Bool

    init(session: RunSession) {
        self.session = session
        _shown = State(initialValue: (session.meters / session.unit * 100).rounded() / 100)
    }

    var body: some View {
        Board {
            Corner(text: "Distance", tight: false)
            Say("What did the treadmill say?", 26, .medium, Color(hex: 0xC4C4C4)).padding(.horizontal, 34 * u).top(92, 40)
            HStack(alignment: .firstTextBaseline, spacing: 8 * u) {
                Say(String(format: "%.2f", shown), 134, .semibold)
                Say(session.metric ? "km" : "mi", 34, .medium, .soft)
            }
            .top(140, 150)
            CrownMarks(y: 214)
            Say("Your watch counted \(distance(session.meters, metric: session.metric))", 26, .medium, .soft).top(302, 36)
            Pill(label: "Save", icon: "checkmark", width: 300) { Task { await session.save(meters: shown * session.unit) } }.bottom(36)
        }
        .focusable()
        .focused($crownHere)
        .digitalCrownRotation($shown, from: 0, through: 100, by: 0.01, sensitivity: .medium, isContinuous: false, isHapticFeedbackEnabled: true)
        .onAppear { crownHere = true }
    }
}

struct RunDone: View {
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore
    @ObservedObject var session: RunSession

    var body: some View {
        if session.log.ending == "discarded" {
            Board {
                Title("Too short to save", 42).topLeft(120)
                Say("Under a minute.", 28, .medium, .soft).topLeft(230)
                Pill(label: "Done", size: 35) { model.close() }.bottom(36)
            }
        } else {
            Summary(
                title: "\(session.run.title), done",
                rows: [
                    ("Distance", "\(distance(session.meters, metric: session.metric)) \(session.metric ? "km" : "mi")"),
                    ("Time", clock(session.elapsed())),
                    ("Pace", paceText(session.pace)),
                    ("Heart rate", session.recorder.heartAverage.map { "\(Int($0.rounded()))" } ?? "--"),
                ],
                foot: savedWords(store, session.log.id),
                color: .run,
                act: { model.close() }
            )
        }
    }
}
