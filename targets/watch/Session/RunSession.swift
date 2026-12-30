import CoreLocation
import Foundation
import HealthKit
import WatchKit

/// A run on the wrist: clock, distance, miles, and the parts of a run and walk or of repeats.
@MainActor
final class RunSession: ObservableObject {
    enum Phase: Equatable { case place, count(Int), running, paused, treadmill, done }

    struct Part: Codable, Equatable {
        /// Counts on past the end when the parts repeat.
        var index = 0
        var startedAt = 0.0
        var startedMeters = 0.0
    }

    /// Enough to go on after the app was closed.
    struct Saved: Codable {
        var log: WatchLog
        var run: WatchRun
        var indoor: Bool
        var metric: Bool
        var part: Part
        var splits: [WatchSplit]
        var parts: [WatchSegmentResult]
        var splitStartedAt: Double
    }

    struct Mile: Equatable { var number: Int; var seconds: Double; var before: Double? }

    @Published private(set) var phase: Phase
    @Published private(set) var log: WatchLog
    @Published private(set) var part: Part
    @Published private(set) var splits: [WatchSplit]
    /// Shown for a few seconds after each mile.
    @Published private(set) var mile: Mile?
    @Published private(set) var meters = 0.0

    let run: WatchRun
    let indoor: Bool
    let metric: Bool
    let recorder: Recorder

    private var parts: [WatchSegmentResult]
    private var splitStartedAt: Double
    private var splitBeats: [Double] = []
    private var pausedAt: Double?
    private var clock: Task<Void, Never>?
    private var reached = false
    private let store: WatchStore

    var unit: Double { metric ? 1000 : 1609.344 }

    init(_ run: WatchRun, indoor: Bool, metric: Bool, store: WatchStore, recorder: Recorder) {
        self.run = run
        self.indoor = indoor
        self.metric = metric
        self.store = store
        self.recorder = recorder
        log = WatchLog.start(kind: "run", title: run.title)
        phase = indoor ? .count(3) : .place
        part = Part()
        splits = []
        parts = []
        splitStartedAt = 0
    }

    init(_ saved: Saved, store: WatchStore, recorder: Recorder) {
        run = saved.run
        indoor = saved.indoor
        metric = saved.metric
        self.store = store
        self.recorder = recorder
        log = saved.log
        phase = .running
        part = saved.part
        splits = saved.splits
        parts = saved.parts
        splitStartedAt = saved.splitStartedAt
        meters = recorder.meters
        reached = run.meters.map { recorder.meters >= $0 } ?? false
        startClock()
    }

    // ── Starting ──────────────────────────────────────────────────

    func lookForPlace() {
        guard phase == .place else { return }
        recorder.findPlace()
    }

    func cancel() { recorder.stopLooking() }

    func placeFound() {
        if phase == .place, let fix = recorder.fix, fix <= 25 { countDown() }
    }

    func countDown() {
        phase = .count(3)
        Task {
            for n in [3, 2, 1] {
                phase = .count(n)
                WKInterfaceDevice.current().play(.click)
                try? await Task.sleep(for: .seconds(1))
            }
            await go()
        }
    }

    private func go() async {
        let now = Date()
        let fresh = WatchLog.start(kind: "run", title: run.title, at: now)
        log.startedAt = fresh.startedAt
        log.date = fresh.date
        phase = .running
        WKInterfaceDevice.current().play(.start)
        startClock()
        await recorder.start(.running, indoor: indoor, at: now)
        keep()
    }

    // ── What to show ──────────────────────────────────────────────

    func elapsed(at now: Date = Date()) -> Double {
        let until = log.endedAt ?? pausedAt ?? now.timeIntervalSince1970
        return max(0, until - log.startedAt - log.pausedSeconds)
    }

    /// Seconds a mile or kilometer, over the whole run.
    var pace: Double? { meters > 30 ? elapsed() / meters * unit : nil }

    /// How far round the ring: toward the distance, else the time, else the mile that's under way.
    func progress(at now: Date = Date()) -> Double {
        if let goal = run.meters, goal > 0 { return min(1, meters / goal) }
        if let goal = run.seconds, goal > 0 { return min(1, elapsed(at: now) / goal) }
        return (meters / unit).truncatingRemainder(dividingBy: 1)
    }

    var goalReached: Bool { reached }

    var segment: WatchSegment? { segment(at: part.index) }
    var nextSegment: WatchSegment? { segment(at: part.index + 1) }

    private func segment(at index: Int) -> WatchSegment? {
        guard !run.segments.isEmpty else { return nil }
        if index < run.segments.count { return run.segments[index] }
        guard run.openEnded else { return nil }
        var again = run.segments[index % run.segments.count]
        again.rep = index / run.segments.count + 1
        return again
    }

    /// What is left of this part, in seconds or meters, and as a share.
    func left(at now: Date = Date()) -> (amount: Double, share: Double)? {
        guard let segment else { return nil }
        if let seconds = segment.seconds {
            let left = max(0, seconds - (elapsed(at: now) - part.startedAt))
            return (left, left / max(1, seconds))
        }
        let whole = segment.meters ?? 400
        let left = max(0, whole - (meters - part.startedMeters))
        return (left, left / max(1, whole))
    }

    /// Pace since this part began.
    var partPace: Double? {
        let far = meters - part.startedMeters
        return far > 20 ? (elapsed() - part.startedAt) / far * unit : nil
    }

    // ── While it goes ─────────────────────────────────────────────

    private func startClock() {
        clock?.cancel()
        clock = Task { [weak self] in
            var beats = 0
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(1))
                guard let self, !Task.isCancelled else { return }
                if self.phase == .running { self.tick() }
                beats += 1
                if beats % 20 == 0 { self.keep() }
            }
        }
    }

    private func tick() {
        meters = max(meters, recorder.meters)
        if let heart = recorder.heart { splitBeats.append(heart) }
        let now = elapsed()

        // Miles, or kilometers.
        while meters >= Double(splits.count + 1) * unit {
            let seconds = now - splitStartedAt
            let before = splits.last?.seconds
            splits.append(WatchSplit(meters: unit, seconds: seconds, heartRate: splitBeats.isEmpty ? nil : splitBeats.reduce(0, +) / Double(splitBeats.count)))
            splitStartedAt = now
            splitBeats = []
            // A part's own cue matters more than the mile.
            if run.segments.isEmpty {
                WKInterfaceDevice.current().play(.notification)
                let card = Mile(number: splits.count, seconds: seconds, before: before)
                mile = card
                Task {
                    try? await Task.sleep(for: .seconds(6))
                    if mile == card { mile = nil }
                }
            }
            keep()
        }

        if let left = left(), left.amount <= 0 { nextPart(at: now) }

        if !reached, let goal = run.meters, meters >= goal {
            reached = true
            WKInterfaceDevice.current().play(.success)
        }
    }

    private func nextPart(at now: Double) {
        guard let segment else { return }
        parts.append(WatchSegmentResult(name: resultName(segment), round: segment.rep, seconds: now - part.startedAt, meters: max(0, meters - part.startedMeters)))
        // A timed part ends on its second, so the rounds don't drift apart.
        let end = segment.seconds.map { min(now, part.startedAt + $0) } ?? now
        part = Part(index: part.index + 1, startedAt: end, startedMeters: meters)
        switch self.segment?.kind {
        case "work": WKInterfaceDevice.current().play(.start)
        case .some: WKInterfaceDevice.current().play(.stop)
        case .none: WKInterfaceDevice.current().play(.success)
        }
        keep()
    }

    /// The names saved runs use for their parts.
    private func resultName(_ segment: WatchSegment) -> String {
        if segment.name == "Run" || segment.name == "Walk" { return segment.name }
        return ["warmup": "Warm-up", "work": "Work", "recovery": "Recovery", "cooldown": "Cool-down"][segment.kind] ?? segment.name
    }

    func skipPart() { nextPart(at: elapsed()) }

    func pause() {
        guard phase == .running else { return }
        pausedAt = Date().timeIntervalSince1970
        recorder.pause()
        phase = .paused
        WKInterfaceDevice.current().play(.stop)
        keep()
    }

    func resume() {
        guard phase == .paused, let from = pausedAt else { return }
        log.pausedSeconds += Date().timeIntervalSince1970 - from
        pausedAt = nil
        _ = recorder.resume()
        phase = .running
        WKInterfaceDevice.current().play(.start)
        keep()
    }

    #if DEBUG
    /// For Demo: as if it had been going this long, with these miles behind it.
    func jump(seconds: Double, meters far: Double, miles: [Double]) {
        log.startedAt -= seconds
        recorder.jump(to: far)
        meters = far
        splits = miles.map { WatchSplit(meters: unit, seconds: $0, heartRate: 146) }
        splitStartedAt = miles.reduce(0, +)
        part.startedAt = elapsed()
        part.startedMeters = far
    }
    #endif

    // ── Ending ────────────────────────────────────────────────────

    /// A treadmill run asks for the distance on its display first.
    func end() async {
        guard phase == .running || phase == .paused else { return }
        if let from = pausedAt { log.pausedSeconds += Date().timeIntervalSince1970 - from; pausedAt = nil }
        log.endedAt = Date().timeIntervalSince1970
        clock?.cancel()
        if let segment { parts.append(WatchSegmentResult(name: resultName(segment), round: segment.rep, seconds: elapsed() - part.startedAt, meters: max(0, meters - part.startedMeters))) }
        if indoor { phase = .treadmill } else { await save(meters: meters) }
    }

    func save(meters final: Double) async {
        meters = final
        let whole = Double(splits.count) * unit
        let rest = elapsed() - splitStartedAt
        // The steps after the last whole mile. Left out when the treadmill's distance says otherwise.
        if final - whole > 20, rest > 1 { splits.append(WatchSplit(meters: final - whole, seconds: rest, heartRate: nil)) }
        // Under five seconds isn't a part, as on the iPhone.
        parts = parts.filter { $0.seconds >= 5 }
        log.heartAverage = recorder.heartAverage
        log.heartMax = recorder.heartMax
        log.calories = recorder.calories
        log.inHealth = recorder.saves
        log.run = WatchRunResult(
            runType: run.runType, indoor: indoor, meters: final, splits: splits, segments: parts, route: thinned(recorder.route),
            climb: recorder.climb, drop: recorder.drop, planId: run.planId, planDayId: run.planDayId
        )
        let worthKeeping = elapsed() >= 60 || final >= 100
        log.ending = worthKeeping ? "finished" : "discarded"
        log.rev += 1
        phase = .done
        store.keep(Saved?.none, as: "run")
        store.put(log)
        await recorder.end(save: worthKeeping)
    }

    /// About 300 points draw the line and keep the message small.
    private func thinned(_ route: [CLLocation]) -> [[Double]] {
        let every = max(1, route.count / 300)
        return route.enumerated().filter { $0.offset % every == 0 || $0.offset == route.count - 1 }.map { _, place in
            [place.coordinate.latitude, place.coordinate.longitude, place.altitude, place.timestamp.timeIntervalSince1970, place.horizontalAccuracy]
        }
    }

    private func keep() {
        store.keep(Saved(log: log, run: run, indoor: indoor, metric: metric, part: part, splits: splits, parts: parts, splitStartedAt: splitStartedAt), as: "run")
    }
}
