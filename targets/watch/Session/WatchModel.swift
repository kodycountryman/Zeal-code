import Foundation
import HealthKit

/// What is on screen and what is going.
@MainActor
final class WatchModel: ObservableObject {
    enum Showing: Equatable { case today, askHealth, lift, run, liftDone }

    /// The page before starting, over Today.
    enum Ready: Hashable { case lift, run }

    @Published var showing: Showing = .today
    @Published var path: [Ready] = []
    @Published private(set) var lift: LiftSession?
    @Published private(set) var run: RunSession?

    let store: WatchStore
    private var afterHealth: (() -> Void)?

    init(store: WatchStore) {
        self.store = store
        store.onClosed = { [weak self] id in self?.closed(id) }
    }

    func open() async {
        store.connect()
        await goOn()
    }

    // ── Lifting ───────────────────────────────────────────────────

    func startLift() {
        guard lift == nil, run == nil, let plan = store.today?.lift, plan.steps.contains(where: { !$0.done }) else { return }
        begin { [weak self] in
            guard let self else { return }
            let recorder = Recorder()
            let session = LiftSession.begin(plan, store: self.store, recorder: recorder)
            self.lift = session
            self.path = []
            self.showing = .lift
            Task { await recorder.start(.traditionalStrengthTraining, indoor: true) }
        }
    }

    func finishLift() {
        guard let lift else { return }
        Task {
            await lift.finish()
        }
        showing = lift.setsDone > 0 ? .liftDone : .today
        if lift.setsDone == 0 { self.lift = nil }
    }

    // ── Running ───────────────────────────────────────────────────

    static let freeRun = WatchRun(
        state: "none", title: "Run", line: "As far as feels right", small: "Start a run", runType: "free",
        meters: nil, seconds: nil, segments: [], openEnded: false, planId: nil, planDayId: nil
    )

    /// The run on offer: the planned one while it is still to do, else an open one.
    var runOnOffer: WatchRun {
        guard let run = store.today?.run, run.state == "due", store.runLog == nil else { return Self.freeRun }
        return run
    }

    func startRun(indoor: Bool) {
        guard lift == nil, run == nil else { return }
        let offer = runOnOffer
        begin { [weak self] in
            guard let self else { return }
            let session = RunSession(offer, indoor: indoor, metric: self.store.plan?.units == "metric", store: self.store, recorder: Recorder())
            self.run = session
            self.path = []
            self.showing = .run
            if indoor { session.countDown() } else { session.lookForPlace() }
        }
    }

    // ── Leaving a summary ─────────────────────────────────────────

    func close() {
        if showing == .liftDone { lift = nil }
        if run?.phase == .done { run = nil }
        showing = .today
    }

    /// Changed their mind while GPS was looking.
    func cancelRun() {
        guard let run, run.phase == .place else { return }
        run.cancel()
        self.run = nil
        showing = .today
    }

    // ── Health, asked once ────────────────────────────────────────

    private func begin(_ go: @escaping () -> Void) {
        #if DEBUG
        if Demo.isOn { go(); return }
        #endif
        Task {
            if await Recorder().needsToAsk() {
                afterHealth = go
                path = []
                showing = .askHealth
            } else {
                go()
            }
        }
    }

    func answerHealth() {
        Task {
            await Recorder().ask()
            let go = afterHealth
            afterHealth = nil
            showing = .today
            go?()
        }
    }

    // ── Picking up where it was ───────────────────────────────────

    private func goOn() async {
        guard lift == nil, run == nil else { return }
        let recorder = Recorder()
        if let saved: LiftSession.Saved = store.kept("lift"), saved.log.isGoing {
            if !(await recorder.recover()) { await recorder.start(.traditionalStrengthTraining, indoor: true) }
            lift = LiftSession(saved, store: store, recorder: recorder)
        } else if let saved: RunSession.Saved = store.kept("run"), saved.log.isGoing {
            // Without its session a run has lost its distance, so it is only brought back with it.
            if await recorder.recover() { run = RunSession(saved, store: store, recorder: recorder) } else { store.keep(RunSession.Saved?.none, as: "run") }
        }
    }

    // ── The iPhone ────────────────────────────────────────────────

    func planChanged(_ plan: WatchPlan) {
        guard let lift, !lift.finished else { return }
        lift.adopt(plan)
        guard lift.fromPhone, lift.log.marks.isEmpty else { return }
        if let now = plan.lift, now.startedAt != nil { lift.follow(now) } else { closed(lift.log.id) }
    }

    private func closed(_ id: String) {
        guard let lift, lift.log.id == id, !lift.finished else { return }
        let saved = store.plan?.lift?.state == "done"
        Task { await lift.closedByPhone(saved: saved) }
        self.lift = nil
        if showing == .lift { showing = .today }
    }
}
