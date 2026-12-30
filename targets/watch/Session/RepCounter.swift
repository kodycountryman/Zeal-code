import CoreMotion
import Foundation
import WatchKit

// ─────────────────────────────────────────────────────────────────
// Counting reps by feel.
//
// A rep is there and back again. The counter follows one moving point and
// marks each place where it turns round:
//   turn     which way is down, seen from the wrist (curls, raises, flies)
//   travel   how fast the hand is moving (presses, rows, pulldowns)
// Out and back make one rep. A swing has to be big enough, slow enough and
// like the ones before it, so walking to the bar or shaking out an arm
// doesn't count.
//
// The numbers below are worked out, not measured: a real watch has to tune
// them. scripts/audit/rep-count-tests.js reads them from this file and tries
// the same steps on made-up movement.
// ─────────────────────────────────────────────────────────────────

struct RepCounter {
    enum Feel: String { case turn, travel }

    struct Tuning {
        /// The smallest swing: a share of gravity's direction, or meters a second.
        var smallest: Double
        /// How far back it has to come before the turn counts, as a share of the swing.
        var back: Double
        /// Seconds of smoothing.
        var smooth: Double
        /// Turns to a rep before it shows: at the top of a curl, or at the end of a press.
        var showsAt: Int

        static let turn = Tuning(smallest: 0.55, back: 0.35, smooth: 0.12, showsAt: 1)
        static let travel = Tuning(smallest: 0.30, back: 0.45, smooth: 0.08, showsAt: 0)
    }

    /// No turn comes faster than this, in seconds.
    static let quickest = 0.35
    /// A swing much smaller than the usual one is not part of the set.
    static let alike = 0.45
    /// Before the second rep, standing still this long starts over: it was the bar coming off the rack.
    static let forget = 6.0
    /// Speed is added up from acceleration, and fades this fast so errors don't pile up.
    static let fade = 1.6

    let feel: Feel
    let tuning: Tuning
    private(set) var count = 0

    private var speed = SIMD3<Double>(repeating: 0)
    private var point: SIMD3<Double>?
    private var anchor = SIMD3<Double>(repeating: 0)
    private var far = SIMD3<Double>(repeating: 0)
    private var turnedAt = 0.0
    private var lastTime: Double?
    private var turns = 0
    private var swings: [Double] = []

    init(_ feel: Feel) {
        self.feel = feel
        tuning = feel == .turn ? .turn : .travel
    }

    /// Reps to show: nothing until two are certain.
    var shown: Int { count >= 2 ? count : 0 }

    /// `gravity` and `push` (the wrist's own acceleration) are in g, `time` in seconds.
    mutating func add(time: Double, gravity: SIMD3<Double>, push: SIMD3<Double>) {
        let dt = min(0.1, max(0, time - (lastTime ?? time)))
        lastTime = time
        var now = gravity
        if feel == .travel {
            speed = (speed + push * 9.81 * dt) * exp(-dt / Self.fade)
            now = speed
        }
        guard let before = point else {
            point = now
            anchor = now
            far = now
            turnedAt = time
            return
        }
        let share = 1 - exp(-dt / tuning.smooth)
        let at = before + (now - before) * share
        point = at

        if length(at - anchor) > length(far - anchor) { far = at }
        let swing = length(far - anchor)
        let usual = median(swings)
        let enough = max(tuning.smallest * (feel == .travel && turns == 0 ? 0.6 : 1), usual * Self.alike)

        if swing >= enough, length(at - far) >= swing * tuning.back, time - turnedAt >= Self.quickest {
            turns += 1
            swings.append(swing)
            if swings.count > 8 { swings.removeFirst() }
            anchor = far
            far = at
            turnedAt = time
            if turns % 2 == tuning.showsAt { count += 1 }
        } else if count < 2, time - turnedAt > Self.forget {
            // Nothing for a while and no set yet: start from here.
            turns = 0
            count = 0
            swings = []
            anchor = at
            far = at
            turnedAt = time
        }
    }

    private func length(_ v: SIMD3<Double>) -> Double { (v * v).sum().squareRoot() }

    private func median(_ list: [Double]) -> Double {
        guard !list.isEmpty else { return 0 }
        let sorted = list.sorted()
        return sorted[sorted.count / 2]
    }
}

/// The counter on the wrist's own motion, for the set on screen.
@MainActor
final class RepFeeler: ObservableObject {
    /// Zero until the watch is sure a set is under way.
    @Published private(set) var reps = 0

    private let motion = CMMotionManager()
    private var counter: RepCounter?
    private var target = 0
    #if DEBUG
    private var pretend: Task<Void, Never>?
    #endif

    func start(_ step: WatchStep) {
        stop()
        #if DEBUG
        if Demo.countsAlone, step.feel != nil {
            target = Int(step.reps)
            pretend = Task { [weak self] in
                try? await Task.sleep(for: .seconds(5))
                for n in 2...Int(step.reps) + 1 {
                    guard let self, !Task.isCancelled else { return }
                    self.reps = n
                    try? await Task.sleep(for: .seconds(1.5))
                }
            }
            return
        }
        #endif
        guard let feel = step.feel.flatMap(RepCounter.Feel.init(rawValue:)), motion.isDeviceMotionAvailable else { return }
        counter = RepCounter(feel)
        target = Int(step.reps)
        motion.deviceMotionUpdateInterval = 1.0 / 50
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let data else { return }
            let gravity = SIMD3(data.gravity.x, data.gravity.y, data.gravity.z)
            let push = SIMD3(data.userAcceleration.x, data.userAcceleration.y, data.userAcceleration.z)
            MainActor.assumeIsolated { self?.add(data.timestamp, gravity, push) }
        }
    }

    func stop() {
        motion.stopDeviceMotionUpdates()
        counter = nil
        reps = 0
        #if DEBUG
        pretend?.cancel()
        #endif
    }

    private func add(_ time: Double, _ gravity: SIMD3<Double>, _ push: SIMD3<Double>) {
        counter?.add(time: time, gravity: gravity, push: push)
        guard let now = counter?.shown, now != reps else { return }
        reps = now
        WKInterfaceDevice.current().play(now == target ? .success : .click)
    }
}
