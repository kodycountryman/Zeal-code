import Foundation
import WatchKit

/// A workout on the wrist: its sets, its rest and what the iPhone knows of it.
@MainActor
final class LiftSession: ObservableObject {
    /// Enough to go on after the app was closed.
    struct Saved: Codable {
        var log: WatchLog
        var base: [WatchStep]
        var autoRest: Bool
        var fromPhone: Bool
    }

    @Published private(set) var log: WatchLog
    @Published private(set) var base: [WatchStep]
    @Published private(set) var ack = 0
    @Published private(set) var picked: String?
    @Published private(set) var finished = false
    /// Started on the iPhone: the watch only joins in.
    let fromPhone: Bool
    let recorder: Recorder

    private var autoRest: Bool
    private let store: WatchStore
    private var restEnd: Task<Void, Never>?

    init(_ saved: Saved, store: WatchStore, recorder: Recorder) {
        log = saved.log
        base = saved.base
        autoRest = saved.autoRest
        fromPhone = saved.fromPhone
        self.store = store
        self.recorder = recorder
        ack = store.plan?.acks[saved.log.id] ?? 0
        planRestEnd()
    }

    static func begin(_ lift: WatchLift, store: WatchStore, recorder: Recorder) -> LiftSession {
        var log = WatchLog.start(kind: "lift", title: lift.title)
        let joining = lift.startedAt != nil
        if let at = lift.startedAt { log.startedAt = at }
        log.rest = lift.rest
        let session = LiftSession(Saved(log: log, base: lift.steps, autoRest: lift.autoRest, fromPhone: joining), store: store, recorder: recorder)
        session.keep()
        return session
    }

    // ── What to show ──────────────────────────────────────────────

    var steps: [WatchStep] { merged(base, log.marks, ack: ack) }
    var current: WatchStep? { nextStep(steps, picked: picked) }
    var ring: [WatchStep] { current.map { ringSteps(steps, for: $0) } ?? [] }
    var setsDone: Int { steps.filter { $0.done && !$0.warmup }.count }
    var setsTotal: Int { steps.filter { !$0.warmup }.count }
    /// The only working set left.
    var onLastSet: Bool { let left = steps.filter { !$0.done }; return left.count == 1 && !left[0].warmup }
    func elapsed(at now: Date) -> Double { max(0, (log.endedAt ?? now.timeIntervalSince1970) - log.startedAt - log.pausedSeconds) }

    func rest(at now: Date) -> TimeWindow? {
        guard let rest = log.rest, rest.end > now.timeIntervalSince1970, current != nil else { return nil }
        return rest
    }

    // ── Doing things ──────────────────────────────────────────────

    func logSet(_ step: WatchStep, weight: Double, reps: Double) {
        let planned = step.weight
        mark(step, done: true, weight: weight, reps: reps)
        // As on the iPhone's dial: later sets that had the same weight move with it, a planned ramp stays.
        if !step.warmup, weight != planned {
            for later in steps where later.exerciseId == step.exerciseId && !later.warmup && !later.done && later.setIndex > step.setIndex && later.weight == planned {
                mark(later, done: false, weight: weight, reps: later.reps)
            }
        }
        if let picked, !steps.contains(where: { $0.group == picked && !$0.done }) { self.picked = nil }
        let now = Date().timeIntervalSince1970
        let goesOn = steps.contains { !$0.done }
        log.rest = goesOn && autoRest && step.restAfterSec > 0 ? TimeWindow(start: now, end: now + step.restAfterSec) : nil
        if step.restAfterSec > 0 || !goesOn { WKInterfaceDevice.current().play(.success) } else { WKInterfaceDevice.current().play(.click) }
        changed()
    }

    /// The last set logged, on either device, comes back.
    var lastDone: WatchStep? {
        let done = steps.filter(\.done)
        let mine = log.marks.filter(\.done).sorted { $0.at > $1.at }
        for mark in mine {
            if let step = done.first(where: { $0.exerciseId == mark.exerciseId && $0.setIndex == mark.setIndex }) { return step }
        }
        return done.last
    }

    func undo() {
        guard let step = lastDone else { return }
        mark(step, done: false, weight: step.weight, reps: step.reps)
        log.rest = nil
        picked = step.group
        WKInterfaceDevice.current().play(.click)
        changed()
    }

    /// One more of the exercise on screen, or of the last one done.
    func addSet() {
        let all = steps
        guard let now = current.flatMap({ $0.warmup ? nil : $0 }) ?? lastDone ?? all.last,
              let last = all.last(where: { $0.exerciseId == now.exerciseId && !$0.warmup }) else { return }
        log.rev += 1
        log.marks.append(WatchMark(
            rev: log.rev, key: "\(last.exerciseId):\(last.setIndex + 1)", exerciseId: last.exerciseId, setIndex: last.setIndex + 1,
            name: last.name, muscleGroup: last.muscleGroup, done: false, weight: last.weight, reps: last.reps, at: Date().timeIntervalSince1970
        ))
        picked = last.group
        WKInterfaceDevice.current().play(.click)
        changed()
    }

    func pick(_ exercise: ListedExercise) {
        picked = exercise.group
        log.rest = nil
        changed()
    }

    func skipRest() {
        log.rest = nil
        changed()
    }

    func pause() {
        guard !recorder.paused else { return }
        recorder.pause()
        log.rest = nil
        changed()
    }

    func resume() {
        log.pausedSeconds += recorder.resume()
        changed()
    }

    func finish() async {
        guard !finished else { return }
        if recorder.paused { log.pausedSeconds += recorder.resume() }
        finished = true
        restEnd?.cancel()
        log.rest = nil
        measure()
        log.endedAt = Date().timeIntervalSince1970
        log.ending = "finished"
        log.rev += 1
        // The iPhone hears first: saving to Health can take a while.
        store.put(log)
        store.keep(Saved?.none, as: "lift")
        await recorder.end(save: setsDone > 0)
    }

    // ── The iPhone ────────────────────────────────────────────────

    func adopt(_ plan: WatchPlan) {
        guard !finished, let ack = plan.acks[log.id], let lift = plan.lift, lift.startedAt != nil else { return }
        self.ack = ack
        base = lift.steps
        autoRest = lift.autoRest
        // Everything here has been taken in: the rest on the iPhone is the newer one.
        if ack >= log.rev { log.rest = lift.rest }
        keep()
        planRestEnd()
    }

    /// A workout open on the iPhone that this watch hasn't touched yet follows it too.
    func follow(_ lift: WatchLift) {
        guard !finished, log.marks.isEmpty, lift.startedAt != nil else { return }
        base = lift.steps
        log.rest = lift.rest
        planRestEnd()
    }

    /// Finished or thrown away on the iPhone.
    func closedByPhone(saved: Bool) async {
        guard !finished else { return }
        finished = true
        restEnd?.cancel()
        store.keep(Saved?.none, as: "lift")
        await recorder.end(save: saved)
    }

    // ── Inside ────────────────────────────────────────────────────

    private func mark(_ step: WatchStep, done: Bool, weight: Double, reps: Double) {
        log.rev += 1
        // Only the last word on a set is kept, so the log stays small.
        log.marks.removeAll { $0.exerciseId == step.exerciseId && $0.setIndex == step.setIndex }
        log.marks.append(WatchMark(
            rev: log.rev, key: step.key, exerciseId: step.exerciseId, setIndex: step.setIndex, name: step.name, muscleGroup: step.muscleGroup,
            done: done, weight: weight, reps: reps, at: Date().timeIntervalSince1970
        ))
    }

    private func measure() {
        log.heartAverage = recorder.heartAverage
        log.heartMax = recorder.heartMax
        log.calories = recorder.calories
        log.inHealth = recorder.saves
    }

    private func changed() {
        log.rev += 1
        measure()
        store.put(log)
        keep()
        planRestEnd()
    }

    private func keep() { store.keep(Saved(log: log, base: base, autoRest: autoRest, fromPhone: fromPhone), as: "lift") }

    /// The tap at the end of a rest. The workout session keeps the app running with the wrist down.
    private func planRestEnd() {
        restEnd?.cancel()
        guard let end = log.rest?.end, end > Date().timeIntervalSince1970 else { return }
        restEnd = Task { [weak self] in
            try? await Task.sleep(for: .seconds(end - Date().timeIntervalSince1970))
            guard !Task.isCancelled, let self, self.log.rest?.end == end else { return }
            WKInterfaceDevice.current().play(.notification)
            self.objectWillChange.send()
        }
    }
}
