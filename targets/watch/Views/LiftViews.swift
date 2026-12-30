import SwiftUI
import WatchKit

/// Swipe right for the controls, left for the whole workout.
struct LiftScreen: View {
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: LiftSession
    @State private var page = firstPage(1)
    @State private var asking = false

    var body: some View {
        TabView(selection: $page) {
            LiftControls(session: session, page: $page, asking: $asking).tag(0)
            SetOrRest(session: session, onPage: page == 1).tag(1)
            LiftList(session: session, page: $page).tag(2)
        }
        .tabViewStyle(.page(indexDisplayMode: .never))
        .ignoresSafeArea()
        .overlay {
            if asking {
                EndAsk(session: session) { asking = false; page = 1 }.background(Color.black.ignoresSafeArea())
            }
        }
    }
}

struct SetOrRest: View {
    @Environment(\.isLuminanceReduced) private var wristDown
    @ObservedObject var session: LiftSession
    let onPage: Bool

    var body: some View {
        // Four looks a second while resting, one with the wrist down.
        TimelineView(.periodic(from: .now, by: session.log.rest == nil || wristDown ? 1 : 0.25)) { time in
            if let rest = session.rest(at: time.date) {
                RestView(session: session, rest: rest, now: time.date)
            } else if let step = session.current {
                if step.metric == "hold" {
                    HoldView(session: session, step: step).id(step.key)
                } else {
                    SetView(session: session, step: step, active: onPage).id(step.key)
                }
            } else {
                AllDoneView(session: session)
            }
        }
    }
}

// ── A set ─────────────────────────────────────────────────────────

struct SetView: View {
    enum Turning { case weight, reps }

    @Environment(\.u) private var u
    @Environment(\.isLuminanceReduced) private var wristDown
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: LiftSession
    let step: WatchStep
    let active: Bool

    @StateObject private var feeler = RepFeeler()
    @State private var weight: Double
    @State private var reps: Double
    /// The number set by hand while the watch was counting.
    @State private var corrected: Double?
    /// Where the count itself last put the crown.
    @State private var followed = -1.0
    @State private var turning: Turning
    @State private var crown: Double
    @FocusState private var crownHere: Bool

    init(session: LiftSession, step: WatchStep, active: Bool) {
        self.session = session
        self.step = step
        self.active = active
        let first: Turning = step.unit == nil ? .reps : .weight
        _weight = State(initialValue: step.weight)
        _reps = State(initialValue: step.reps)
        _turning = State(initialValue: first)
        _crown = State(initialValue: first == .weight ? step.weight : step.reps)
    }

    private var counting: Bool { feeler.reps > 0 }
    private var counted: Double { corrected ?? Double(feeler.reps) }
    private var stepSize: Double { !counting && turning == .weight ? step.weightStep : step.repsStep }

    var body: some View {
        Board {
            EdgePieces(pieces: session.ring.map { $0.done ? .done : $0.key == step.key ? .now : .todo }, filled: counting ? counted / max(1, step.reps) : 0)
            Pulse(recorder: session.recorder, phone: session.fromPhone)
            SetHeading(step: step, last: session.onLastSet)
            if counting { countedNumbers } else { numbers }
            if wristDown {
                Say(session.onLastSet ? "Finish" : "Log set", 34, .semibold, .dim).frame(height: 86 * u).bottom(36)
            } else {
                logButton
            }
        }
        .focusable()
        .focused($crownHere)
        .digitalCrownRotation($crown, from: 0, through: 1000, by: stepSize, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
        .onChange(of: crown) { _, now in turned(to: now) }
        .onChange(of: active) { _, here in crownHere = here }
        .onChange(of: feeler.reps) { _, now in
            // The crown follows the count, so a turn starts from what is on screen.
            guard corrected == nil, now > 0 else { return }
            followed = Double(now)
            crown = followed
        }
        .onChange(of: step) { old, new in
            // Changed on the iPhone meanwhile: follow it, unless it was already turned here.
            if weight == old.weight { weight = new.weight }
            if reps == old.reps { reps = new.reps }
            if !counting { crown = turning == .weight ? weight : reps }
        }
        .onAppear {
            crownHere = active
            feeler.start(step)
        }
        .onDisappear { feeler.stop() }
    }

    /// The weight large, the reps under it. Tap either one to turn it.
    private var numbers: some View {
        ZStack {
            Button { turn(step.unit == nil ? .reps : .weight) } label: {
                HStack(alignment: .firstTextBaseline, spacing: 8 * u) {
                    if let unit = step.unit {
                        Say(plain(weight), plain(weight).count > 3 ? 96 : 134, .semibold, tint(.weight))
                        Say(unit, 32, .medium, .soft)
                    } else {
                        Say(plain(reps), 134, .semibold)
                        Say(unitName, 32, .medium, .soft)
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .top(154, 132)
            .accessibilityLabel(step.unit.map { "\(plain(weight)) \($0)" } ?? "\(plain(reps)) \(unitName)")

            if step.unit != nil {
                Button { turn(.reps) } label: {
                    Say("\(plain(reps)) \(unitName)", turning == .reps ? 54 : 44, .semibold, tint(.reps)).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .top(288, 58)
            }
            if !wristDown { CrownMarks(y: turning == .weight || step.unit == nil ? 226 : 317) }
        }
    }

    /// Reps as they are felt: the count takes the big spot.
    private var countedNumbers: some View {
        let hit = Int(counted) >= Int(step.reps)
        let words: String = {
            if let corrected { return "You set \(plain(corrected)), it felt \(feeler.reps)" }
            return hit ? "Target reached" : "of \(plain(step.reps)) reps"
        }()
        return ZStack {
            Say(plain(counted), 142, .semibold, wristDown ? .soft : hit && corrected == nil ? .goWords : .white)
                .contentTransition(.numericText(value: counted))
                .animation(.snappy(duration: 0.2), value: counted)
                .top(158, 130)
                .accessibilityLabel("\(plain(counted)) reps")
            if corrected != nil, !wristDown { CrownMarks(y: 226) }
            Say(words, 29, .semibold, wristDown ? .dim : hit && corrected == nil ? .goWords : .soft).top(288, 34)
            if let unit = step.unit { Say("\(plain(weight)) \(unit)", 32, .semibold, wristDown ? .soft : Color(hex: 0xD0D0D0)).top(322, 40) }
        }
    }

    @ViewBuilder private var logButton: some View {
        let pill = Pill(label: session.onLastSet ? "Finish" : "Log set", icon: "checkmark", act: log)
        if #available(watchOS 11.0, *) {
            // Two taps of the fingers, on watches that have it.
            pill.handGestureShortcut(.primaryAction).bottom(36)
        } else {
            pill.bottom(36)
        }
    }

    private var unitName: String {
        switch step.metric {
        case "cals": return "cal"
        case "dist": return "m"
        default: return reps == 1 ? "rep" : "reps"
        }
    }

    private func tint(_ part: Turning) -> Color { wristDown ? .soft : turning == part ? .white : Color(hex: 0xB5B5B5) }

    private func turn(_ part: Turning) {
        turning = part
        crown = part == .weight ? weight : reps
    }

    private func turned(to now: Double) {
        if counting {
            if now != followed { corrected = max(1, now.rounded()) }
        } else if turning == .weight {
            weight = (now / step.weightStep).rounded() * step.weightStep
        } else {
            reps = max(1, (now / step.repsStep).rounded() * step.repsStep)
        }
    }

    private func log() {
        let last = session.onLastSet
        session.logSet(step, weight: weight, reps: counting ? counted : reps)
        if last { model.finishLift() }
    }
}

/// The exercise, which set it is, and who it is paired with.
struct SetHeading: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @Environment(\.isLuminanceReduced) private var wristDown
    let step: WatchStep
    var last = false

    var body: some View {
        ZStack {
            HStack(spacing: 10 * u) {
                if let letter = step.letter {
                    Text(letter).font(.system(size: 22 * u, weight: .bold)).foregroundStyle(Color.ink)
                        .frame(width: 34 * u, height: 34 * u).background(Circle().fill(accent))
                }
                Say(step.name, step.name.count > 18 ? 27 : step.name.count > 14 ? 31 : 35, .bold, wristDown ? .soft : .white)
            }
            .padding(.horizontal, 44 * u)
            .top(84, 42)
            Say(line, 26, .medium, wristDown ? .dim : .soft).padding(.horizontal, 34 * u).top(124, 34)
        }
        .accessibilityElement(children: .combine)
    }

    private var line: String {
        if step.warmup { return "Warm-up \(step.number) of \(step.setCount)" }
        if let partner = step.partner { return "with \(partner) · \(step.number) of \(step.setCount)" }
        return last ? "Last set" : "Set \(step.number) of \(step.setCount)"
    }
}

/// A plank or a carry against the clock.
struct HoldView: View {
    @Environment(\.accent) private var accent
    @Environment(\.isLuminanceReduced) private var wristDown
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: LiftSession
    let step: WatchStep
    @State private var from: Date?
    @State private var told = false

    var body: some View {
        TimelineView(.periodic(from: .now, by: from == nil || wristDown ? 1 : 0.2)) { time in
            let held = from.map { time.date.timeIntervalSince($0) } ?? 0
            Board {
                EdgeLine(share: held / max(1, step.reps), color: held >= step.reps ? .go : accent)
                Pulse(recorder: session.recorder, phone: session.fromPhone)
                SetHeading(step: step, last: session.onLastSet)
                Say(clock(held), 148, .semibold, held >= step.reps ? .goWords : .white).top(160, 150)
                Say("of \(spell(step.reps))", 30, .medium, .soft).top(306, 40)
                if from == nil {
                    Pill(label: "Start", icon: "play.fill") { from = Date() }.bottom(36)
                } else {
                    Pill(label: "Done", icon: "checkmark") { log(held) }.bottom(36)
                }
            }
            .onChange(of: held >= step.reps) { _, there in
                if there, !told { told = true; WKInterfaceDevice.current().play(.success) }
            }
        }
    }

    private func log(_ held: Double) {
        let last = session.onLastSet
        session.logSet(step, weight: step.weight, reps: max(1, held.rounded()))
        if last { model.finishLift() }
    }
}

// ── Rest ──────────────────────────────────────────────────────────

struct RestView: View {
    @Environment(\.u) private var u
    @Environment(\.isLuminanceReduced) private var wristDown
    @ObservedObject var session: LiftSession
    let rest: TimeWindow
    let now: Date

    var body: some View {
        let left = rest.left(at: now.timeIntervalSince1970), share = left / rest.total
        Board {
            EdgeLine(share: share, color: restColor(share))
            Pulse(recorder: session.recorder, phone: session.fromPhone)
            Say("Rest", 28, .medium, wristDown ? .dim : .soft).top(84, 36)
            Say(clock(left, up: true), 148, .semibold, wristDown ? .soft : .white).padding(.horizontal, 30 * u).top(112, 146)
                .accessibilityLabel("\(Int(left)) seconds left")
            if let next = session.current {
                Say(isNew(next) ? "Next exercise" : heading(next), 27, .medium, wristDown ? .dim : .soft).top(262, 34)
                Say(isNew(next) ? next.name : target(next), 36, .semibold, wristDown ? .soft : .white).padding(.horizontal, 34 * u).top(296, 46)
            }
            if wristDown {
                Say("Skip rest", 31, .semibold, Color(hex: 0x6E6E6E)).frame(height: 86 * u).bottom(36)
            } else {
                HStack(spacing: 12 * u) {
                    RoundButton(icon: "arrow.uturn.backward", name: "Undo the last set") { session.undo() }
                    Pill(label: "Skip rest", fill: Color.track, ink: .white, width: 186, size: 33) { session.skipRest() }
                }
                .bottom(36)
            }
        }
    }

    private func isNew(_ next: WatchStep) -> Bool {
        guard let last = session.lastDone else { return false }
        return last.group != next.group
    }

    private func heading(_ next: WatchStep) -> String {
        next.warmup ? "Warm-up \(next.number) of \(next.setCount)" : "Set \(next.number) of \(next.setCount)"
    }
}

/// "185 lb × 8", "12 reps", "45 sec"
func target(_ step: WatchStep) -> String {
    switch step.metric {
    case "hold": return spell(step.reps)
    case "cals": return "\(plain(step.reps)) cal"
    case "dist": return step.unit.map { "\(plain(step.weight)) \($0) · \(plain(step.reps)) m" } ?? "\(plain(step.reps)) m"
    default: return step.unit.map { step.weight > 0 ? "\(plain(step.weight)) \($0) × \(plain(step.reps))" : "\(plain(step.reps)) reps" } ?? "\(plain(step.reps)) reps"
    }
}

/// Every set logged, on this watch or on the iPhone.
struct AllDoneView: View {
    @EnvironmentObject private var model: WatchModel
    @Environment(\.accent) private var accent
    @ObservedObject var session: LiftSession

    var body: some View {
        Board {
            EdgeLine(share: 1, color: accent)
            Pulse(recorder: session.recorder, phone: session.fromPhone)
            Title("All sets done", 46).top(150)
            Say("\(session.setsDone) sets", 30, .medium, .soft).top(224, 40)
            Pill(label: "Finish", icon: "checkmark") { model.finishLift() }.bottom(36)
        }
    }
}

// ── Either side ───────────────────────────────────────────────────

struct LiftControls: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @ObservedObject var session: LiftSession
    @ObservedObject private var recorder: Recorder
    @Binding var page: Int
    @Binding var asking: Bool

    init(session: LiftSession, page: Binding<Int>, asking: Binding<Bool>) {
        self.session = session
        recorder = session.recorder
        _page = page
        _asking = asking
    }

    var body: some View {
        Board {
            TimelineView(.periodic(from: .now, by: 1)) { time in Corner(text: clock(session.elapsed(at: time.date)), color: accent) }
            VStack(spacing: 12 * u) {
                HStack(spacing: 8 * u) {
                    Square(icon: "xmark", label: "End", fill: Color.stop.opacity(0.24), ink: Color(hex: 0xFF8A80)) { asking = true }
                    Square(icon: recorder.paused ? "play.fill" : "pause.fill", label: recorder.paused ? "Resume" : "Pause", fill: Color.warn.opacity(0.22), ink: Color(hex: 0xF5CF4A)) {
                        if recorder.paused { session.resume(); page = 1 } else { session.pause() }
                    }
                }
                HStack(spacing: 8 * u) {
                    Square(icon: "plus", label: "Add set") { session.addSet(); page = 1 }
                    Square(icon: "arrow.uturn.backward", label: "Undo set") { session.undo(); page = 1 }.disabled(session.lastDone == nil).opacity(session.lastDone == nil ? 0.4 : 1)
                }
            }
            .top(92)
        }
    }
}

struct LiftList: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @ObservedObject var session: LiftSession
    @Binding var page: Int

    var body: some View {
        Board {
            ScrollView {
                VStack(spacing: 8 * u) {
                    ForEach(exercises(session.steps)) { exercise in
                        let over = exercise.done == exercise.total, now = session.current?.exerciseId == exercise.id
                        Button {
                            session.pick(exercise)
                            page = 1
                        } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 0) {
                                    // A long name takes a second line, so every name is the same size.
                                    Text(exercise.name).font(.system(size: 30 * u, weight: .semibold)).foregroundStyle(over ? Color.soft : .white)
                                        .lineLimit(2).minimumScaleFactor(0.85).multilineTextAlignment(.leading)
                                    Say(exercise.done > 0 ? "\(exercise.done) of \(exercise.total)" : "\(exercise.total) sets", 25, .medium, now ? accent : .soft)
                                }
                                Spacer(minLength: 8 * u)
                                if over { Image(systemName: "checkmark").font(.system(size: 28 * u, weight: .bold)).foregroundStyle(accent).accessibilityLabel("Done") }
                            }
                            .padding(.horizontal, 28 * u)
                            .padding(.vertical, 14 * u)
                            .frame(minHeight: 100 * u)
                            .background(RoundedRectangle(cornerRadius: 34 * u, style: .continuous).fill(now ? accent.opacity(0.26) : Color(hex: 0x1C1C1E)))
                        }
                        .buttonStyle(Pressed())
                        .disabled(over)
                    }
                }
                .padding(.horizontal, 24 * u)
                .padding(.top, 86 * u)
                .padding(.bottom, 40 * u)
            }
            Corner(text: session.log.title)
        }
    }
}

struct EndAsk: View {
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: LiftSession
    let goOn: () -> Void

    var body: some View {
        Board {
            Say("End now?", 42, .bold).top(112, 52)
            Say(session.setsDone > 0 ? "\(session.setsDone) of \(session.setsTotal) sets are saved." : "No sets logged yet.", 27, .medium, Color(hex: 0xC4C4C4)).top(172, 38)
            Pill(label: "End workout", fill: Color.stop.opacity(0.28), ink: Color(hex: 0xFF9B92), width: 320, size: 34) { model.finishLift() }.bottom(134)
            Pill(label: "Keep going", fill: Color.track, ink: .white, width: 280, size: 34, act: goOn).bottom(36)
        }
    }
}

// ── Finished ──────────────────────────────────────────────────────

struct Summary: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    let title: String
    let rows: [(String, String)]
    let foot: String
    let color: Color
    var button = "Done"
    let act: () -> Void

    var body: some View {
        Board {
            EdgeLine(share: 1, color: color)
            Image(systemName: "checkmark").font(.system(size: 30 * u, weight: .bold)).foregroundStyle(color).topLine().accessibilityHidden(true)
            Title(title, 46).topLeft(78)
            VStack(spacing: 1 * u) {
                ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                    HStack(alignment: .firstTextBaseline) {
                        Say(row.0, 28, .medium, .soft)
                        Spacer()
                        Say(row.1, 36, .semibold)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            .topLeft(140)
            Say(foot, 24, .medium, .soft).top(332, 34)
            Pill(label: button, size: 35, act: act).bottom(36)
        }
    }
}

struct LiftDone: View {
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore
    @Environment(\.accent) private var accent
    @ObservedObject var session: LiftSession

    /// A run planned for today that hasn't been done.
    private var runNext: WatchRun? {
        guard let run = store.today?.run, run.state == "due", run.title != "Free Run", store.runLog == nil else { return nil }
        return run
    }

    var body: some View {
        let lifted = volume(session.steps)
        Summary(
            title: "\(session.log.title), done",
            rows: [
                ("Time", clock(session.elapsed(at: Date()))),
                ("Sets", "\(session.setsDone)"),
                ("Volume", lifted > 0 ? "\(Int(lifted).formatted()) lb" : "--"),
                ("Heart rate", session.recorder.heartAverage.map { "\(Int($0.rounded()))" } ?? "--"),
            ],
            foot: runNext.map { "Next: \($0.small)" } ?? savedWords(store, session.log.id),
            color: accent,
            button: runNext == nil ? "Done" : "Go to run",
            act: {
                let goRun = runNext != nil
                model.close()
                if goRun { model.path = [.run] }
            }
        )
    }
}

@MainActor func savedWords(_ store: WatchStore, _ id: String) -> String {
    store.waits(id) && !store.near ? "Saves when iPhone is near" : "Saved to your iPhone"
}
