import SwiftUI

/// Today in the order and size Home shows it: one big thing and a line, or lifting and running the same size.
struct TodayScreen: View {
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore

    var body: some View {
        if let lift = model.lift {
            GoingNow(session: lift)
        } else if let run = model.run {
            GoingRun(session: run)
        } else if let plan = store.today {
            day(plan)
        } else if store.plan == nil {
            FirstTime()
        } else {
            NoPlanYet()
        }
    }

    @ViewBuilder private func day(_ plan: WatchPlan) -> some View {
        let full = plan.blocks.filter(\.full).map(\.what)
        if full.contains("rest") {
            RestDay(plan: plan)
        } else if full.count > 1 {
            BothTiles(plan: plan, order: full)
        } else if full.first == "run" {
            Lead(what: .run, plan: plan)
        } else {
            Lead(what: .lift, plan: plan)
        }
    }
}

/// One side of today, as this watch knows it: a session done here counts before the iPhone has heard of it.
@MainActor
struct TodaySide {
    enum What { case lift, run }

    let what: What
    let title: String
    let line: String
    let small: String
    let done: Bool
    /// Something to start.
    let ready: Bool

    init(_ what: What, _ plan: WatchPlan, _ store: WatchStore) {
        self.what = what
        switch what {
        case .lift:
            let log = store.liftLog
            done = plan.lift?.state == "done" || log != nil
            title = plan.lift?.title ?? "Workout"
            let sets = log?.marks.filter { $0.done && $0.setIndex >= 0 }.count ?? 0
            line = log.map { "\(clock(($0.endedAt ?? 0) - $0.startedAt - $0.pausedSeconds)) · \(sets) sets" } ?? plan.lift?.line ?? ""
            small = done ? "\(title) done" : plan.lift?.small ?? "Start a workout"
            ready = !done && plan.lift?.steps.contains { !$0.done } == true
        case .run:
            let log = store.runLog
            done = plan.run?.state == "done" || log != nil
            title = log?.title ?? plan.run?.title ?? "Run"
            let metric = plan.units == "metric"
            line = log.map { "\(distance($0.run?.meters ?? 0, metric: metric)) \(metric ? "km" : "mi") · \(clock(($0.endedAt ?? 0) - $0.startedAt - $0.pausedSeconds))" } ?? plan.run?.line ?? ""
            small = done ? "\(title) done" : plan.run?.state == "due" ? plan.run?.small ?? "Start a run" : "Start a run"
            ready = !done && plan.run?.state == "due"
        }
    }

    var color: Color { what == .run ? .run : Color(hex: 0x89BFFF) }
    var icon: String { what == .run ? "figure.run" : "dumbbell.fill" }
    var iconColor: Color { what == .run ? Color(hex: 0x9CC2FF) : Color(hex: 0x89BFFF) }
    var page: WatchModel.Ready { what == .run ? .run : .lift }
}

private struct Head: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var store: WatchStore
    var text = "Today"

    var body: some View {
        HStack(spacing: 7 * u) {
            Say(text, 31, .bold)
            if !store.near, store.plan != nil {
                Image(systemName: "iphone.slash").font(.system(size: 26 * u, weight: .medium)).foregroundStyle(Color.soft).accessibilityLabel("iPhone not nearby")
            }
        }
        .topLeft(32, 38)
    }
}

struct Tile: View {
    @Environment(\.u) private var u
    let side: TodaySide
    var height: CGFloat = 184
    var size: CGFloat = 48
    let act: () -> Void

    var body: some View {
        Button(action: act) {
            HStack {
                VStack(alignment: .leading, spacing: 2 * u) {
                    Title(side.title, size).multilineTextAlignment(.leading)
                    Say(side.line, 27, .medium, Color(hex: 0xCFD6E0))
                }
                Spacer(minLength: 10 * u)
                Image(systemName: side.done ? "checkmark" : side.icon).font(.system(size: 38 * u, weight: side.done ? .bold : .medium)).foregroundStyle(side.iconColor)
                    .accessibilityLabel(side.done ? "Done" : "")
            }
            .padding(.horizontal, 34 * u)
            .frame(width: 384 * u, height: height * u)
            .background(
                RoundedRectangle(cornerRadius: 58 * u, style: .continuous)
                    .fill(LinearGradient(colors: [side.color.opacity(0.42), side.color.opacity(0.15)], startPoint: .topLeading, endPoint: .bottomTrailing))
            )
        }
        .buttonStyle(Pressed())
    }
}

struct SmallRow: View {
    @Environment(\.u) private var u
    let icon: String
    let label: String
    let act: () -> Void

    var body: some View {
        Button(action: act) {
            HStack(spacing: 16 * u) {
                Image(systemName: icon).font(.system(size: 28 * u, weight: .medium)).foregroundStyle(Color.soft)
                Say(label, 28, .semibold)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 28 * u)
            .frame(width: 368 * u, height: 84 * u)
            .background(Capsule().fill(Color(hex: 0x1C1C1E)))
        }
        .buttonStyle(Pressed())
    }
}

struct BothTiles: View {
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore
    let plan: WatchPlan
    let order: [String]

    var body: some View {
        let first = TodaySide(order.first == "run" ? .run : .lift, plan, store)
        let second = TodaySide(order.first == "run" ? .lift : .run, plan, store)
        let far = !store.near
        Board {
            Head()
            Tile(side: first, height: far ? 158 : 184) { go(first) }.top(86)
            Tile(side: second, height: far ? 158 : 184) { go(second) }.top(far ? 254 : 282)
            if far { AsOf(plan: plan) }
        }
    }

    private func go(_ side: TodaySide) { if side.ready || side.what == .run { model.path = [side.page] } }
}

/// How old this is, while the iPhone is away.
private struct AsOf: View {
    let plan: WatchPlan
    var body: some View { Say("As of \(Date(timeIntervalSince1970: plan.sentAt).formatted(date: .omitted, time: .shortened))", 25, .medium, .soft).top(420, 36) }
}

/// One main thing to do, and a line for the other side.
struct Lead: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore
    let what: TodaySide.What
    let plan: WatchPlan

    var body: some View {
        let main = TodaySide(what, plan, store), other = TodaySide(what == .run ? .lift : .run, plan, store)
        // Opened on the iPhone: join it.
        let joining = what == .lift && plan.lift?.startedAt != nil
        Board {
            Glow(color: main.color, strength: 0.42)
            Head(text: joining ? "On your iPhone" : "Today")
            Image(systemName: main.done ? "checkmark" : main.icon).font(.system(size: 42 * u, weight: main.done ? .bold : .medium)).foregroundStyle(main.iconColor).topLeft(92, 50).accessibilityHidden(true)
            Title(main.title).topLeft(146, 68)
            Say(main.line, 29, .medium, Color(hex: 0xD0D0D0)).topLeft(214, 36)
            if main.ready {
                Pill(label: joining ? "Log from here" : "Start", icon: joining ? nil : "play.fill", width: 344, height: 90) {
                    if joining { model.startLift() } else { model.path = [main.page] }
                }
                .top(268)
            } else if !main.done, main.what == .lift {
                Say("Open Zeal+ on your iPhone once", 27, .medium, .soft).padding(.horizontal, 30 * u).top(290, 40)
            }
            SmallRow(icon: other.done ? "checkmark" : other.icon, label: other.small) { if other.ready || other.what == .run { model.path = [other.page] } }.top(372)
        }
    }
}

struct RestDay: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore
    let plan: WatchPlan

    var body: some View {
        let lift = TodaySide(.lift, plan, store)
        Board {
            Glow(color: Color(hex: 0x6D6A9C), strength: 0.38)
            Head()
            Image(systemName: "moon.fill").font(.system(size: 42 * u)).foregroundStyle(Color(hex: 0xC9C6F0)).topLeft(96, 50).accessibilityHidden(true)
            Title("Rest day").topLeft(152, 68)
            Say(plan.restLine, 28, .medium, Color(hex: 0xD0D0D0)).topLeft(224, 36)
            SmallRow(icon: "figure.run", label: "Start a run") { model.path = [.run] }.top(284)
            if lift.ready { SmallRow(icon: "dumbbell.fill", label: "Lift anyway") { model.path = [.lift] }.top(378) }
        }
    }
}

/// Never opened with the iPhone.
struct FirstTime: View {
    @Environment(\.u) private var u
    @Environment(\.accent) private var accent
    @EnvironmentObject private var model: WatchModel

    var body: some View {
        Board {
            Image(systemName: "iphone").font(.system(size: 66 * u, weight: .light)).foregroundStyle(accent).top(96, 84).accessibilityHidden(true)
            VStack(spacing: 10 * u) {
                Text("Open Zeal+ on your iPhone once").font(.system(size: 32 * u, weight: .semibold)).foregroundStyle(.white)
                Text("Then today is here too.").font(.system(size: 27 * u, weight: .medium)).foregroundStyle(Color.soft)
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, 40 * u)
            .top(196)
            Pill(label: "Run without it", fill: Color.track, ink: .white, width: 300, size: 32) { model.path = [.run] }.bottom(36)
        }
    }
}

/// The iPhone hasn't opened Zeal+ yet today.
struct NoPlanYet: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore

    var body: some View {
        Board {
            Head()
            Title("No plan yet", 46).topLeft(92)
            VStack(alignment: .leading, spacing: 0) {
                Say("Open Zeal+ on your", 28, .medium, .soft)
                Say("iPhone for today’s.", 28, .medium, .soft)
            }
            .topLeft(156)
            SmallRow(icon: "figure.run", label: "Start a run") { model.path = [.run] }.top(284)
        }
        .onAppear { PhoneLink.shared.askForToday() }
    }
}

// ── Something is going ────────────────────────────────────────────

struct GoingNow: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: LiftSession

    var body: some View {
        Board {
            Glow(color: Color(hex: 0x89BFFF), strength: 0.42)
            Corner(text: "Going now")
            Image(systemName: "dumbbell.fill").font(.system(size: 42 * u, weight: .medium)).foregroundStyle(Color(hex: 0x89BFFF)).topLeft(92, 50).accessibilityHidden(true)
            Title(session.log.title).topLeft(146, 68)
            TimelineView(.periodic(from: .now, by: 1)) { time in
                Say("\(clock(session.elapsed(at: time.date))) · \(session.setsDone) of \(session.setsTotal) sets", 29, .medium, Color(hex: 0xD0D0D0)).topLeft(214, 36)
            }
            Pill(label: "Back to it", icon: "play.fill", width: 344, height: 90) { model.showing = .lift }.top(268)
        }
    }
}

struct GoingRun: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel
    @ObservedObject var session: RunSession

    var body: some View {
        Board {
            Glow(color: .run, strength: 0.42)
            Corner(text: "Going now")
            Image(systemName: "figure.run").font(.system(size: 42 * u, weight: .medium)).foregroundStyle(Color(hex: 0x9CC2FF)).topLeft(92, 50).accessibilityHidden(true)
            Title(session.run.title).topLeft(146, 68)
            Say("\(distance(session.meters, metric: session.metric)) \(session.metric ? "km" : "mi")", 29, .medium, Color(hex: 0xD0D0D0)).topLeft(214, 36)
            Pill(label: "Back to it", icon: "play.fill", width: 344, height: 90) { model.showing = .run }.top(268)
        }
    }
}

// ── Before starting ───────────────────────────────────────────────

struct LiftReady: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore

    var body: some View {
        let lift = store.today?.lift
        let rows = exercises(lift?.steps ?? [])
        Board {
            Glow(color: Color(hex: 0x89BFFF), strength: 0.3)
            Title(lift?.title ?? "Workout").topLeft(88, 68, side: 42)
            Say(lift?.line ?? "", 29, .medium, Color(hex: 0xC4C4C4)).topLeft(158, 36, side: 42)
            VStack(spacing: 7 * u) {
                ForEach(rows.prefix(3)) { row in
                    HStack {
                        Say(row.name, 28, .medium)
                        Spacer(minLength: 10 * u)
                        Say("\(row.total) sets", 26, .medium, .soft)
                    }
                }
                if rows.count > 3 { Say("and \(rows.count - 3) more", 24, .medium, .soft).frame(maxWidth: .infinity, alignment: .leading) }
            }
            .topLeft(210, side: 42)
            Pill(label: "Start", icon: "play.fill", width: 300, height: 90) { model.startLift() }.bottom(30)
        }
    }
}

struct RunReady: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel
    @AppStorage("run.indoor") private var indoor = false

    var body: some View {
        let run = model.runOnOffer
        Board {
            Glow(color: .run, strength: 0.3)
            Title(run.title).topLeft(88, 68, side: 42)
            Say(run.line, 29, .medium, Color(hex: 0xC4C4C4)).topLeft(158, 36, side: 42)
            HStack(spacing: 0) {
                place("Outdoor", false)
                place("Treadmill", true)
            }
            .padding(5 * u)
            .frame(width: 332 * u, height: 76 * u)
            .background(Capsule().fill(Color.track))
            .top(246)
            Pill(label: "Start", icon: "play.fill", width: 300, height: 90) { model.startRun(indoor: indoor) }.bottom(30)
        }
    }

    private func place(_ label: String, _ inside: Bool) -> some View {
        Button { indoor = inside } label: {
            Say(label, 28, .semibold, indoor == inside ? .white : .soft)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Capsule().fill(indoor == inside ? Color.white.opacity(0.22) : .clear))
                .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(indoor == inside ? .isSelected : [])
    }
}

/// Our own words before Apple's page of switches. Shown once.
struct AskHealth: View {
    @Environment(\.u) private var u
    @EnvironmentObject private var model: WatchModel

    var body: some View {
        Board {
            Image(systemName: "heart.fill").font(.system(size: 58 * u)).foregroundStyle(Color.stop).top(92, 74).accessibilityHidden(true)
            Say("Heart rate and pace", 32, .bold).top(180, 42)
            Text("Zeal+ needs Apple Health to keep timing with your wrist down.")
                .font(.system(size: 27 * u, weight: .medium)).foregroundStyle(Color(hex: 0xC4C4C4)).multilineTextAlignment(.center).minimumScaleFactor(0.8)
                .padding(.horizontal, 40 * u).top(232, 116)
            Pill(label: "Continue", width: 300) { model.answerHealth() }.bottom(36)
        }
    }
}
