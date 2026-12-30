#if DEBUG
import Foundation
import SwiftUI

/// Made-up days for looking at the screens without an iPhone, a sign-in or a plan. Debug builds only, and only when asked:
///
///     xcrun simctl launch <watch> com.kodycountryman.zealplus.watchkitapp -demo both
///
/// Names: both, lift, run, walk, repeats, rest, first, stale, set, count, resting. The set ones open on that screen.
/// Nothing is sent to an iPhone and nothing real is read or changed.
@MainActor
enum Demo {
    static var isOn: Bool { UserDefaults.standard.string(forKey: "demo") != nil }

    /// Emptied each time, away from the real one.
    static var store: WatchStore {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("demo")
        try? FileManager.default.removeItem(at: folder)
        return WatchStore(folder: folder)
    }

    static func start(_ model: WatchModel) -> Bool {
        guard let name = UserDefaults.standard.string(forKey: "demo") else { return false }
        if name == "first" { return true }
        model.store.take(plan(name))
        if ["set", "count", "resting"].contains(name) {
            model.startLift()
            if name == "resting" {
                Task {
                    while model.lift == nil { try? await Task.sleep(for: .milliseconds(200)) }
                    if let lift = model.lift, let step = lift.current { lift.logSet(step, weight: step.weight, reps: step.reps) }
                }
            }
        }
        return true
    }

    /// The count screen without a wrist: one rep every second and a half.
    static var countsAlone: Bool { UserDefaults.standard.string(forKey: "demo") == "count" }

    private static func plan(_ name: String) -> WatchPlan {
        let day = name == "stale" ? Date().addingTimeInterval(-86_400) : Date()
        let side = ["run", "walk", "repeats"].contains(name) ? "run" : ["lift", "set", "count", "resting"].contains(name) ? "lift" : "both"
        let blocks: [WatchBlock]
        switch side {
        case "run": blocks = [WatchBlock(what: "run", full: true), WatchBlock(what: "lift", full: false)]
        case "lift": blocks = [WatchBlock(what: "lift", full: true), WatchBlock(what: "run", full: false)]
        default: blocks = name == "rest" ? [WatchBlock(what: "rest", full: true)] : [WatchBlock(what: "lift", full: true), WatchBlock(what: "run", full: true)]
        }
        return WatchPlan(
            v: watchFormat, sentAt: Date().timeIntervalSince1970, date: dayString(day), side: side, accentHex: "#89BFFF", units: "imperial", maxHeartRate: 188,
            blocks: blocks, restLine: "Next: Push, 60 min", lift: lift(resting: name == "rest"), run: run(name), acks: [:], closed: []
        )
    }

    private static func lift(resting: Bool) -> WatchLift {
        var steps: [WatchStep] = []
        func add(_ id: String, _ name: String, sets: Int, weight: Double, reps: Double, unit: String? = "lb", rest: Double = 120, warmups: Int = 0, metric: String = "reps", feel: String? = nil) {
            for w in 0..<warmups {
                steps.append(step(id, name, -(w + 1), warmups, weight * (w == 0 ? 0.5 : 0.7), 8 - Double(w) * 3, unit, 60, true, metric, feel))
            }
            for n in 0..<sets { steps.append(step(id, name, n, sets, weight, reps, unit, rest, false, metric, feel)) }
        }
        add("curl", "Barbell Curl", sets: 4, weight: 65, reps: 8, warmups: 1, feel: "turn")
        add("row", "Barbell Row", sets: 4, weight: 185, reps: 8, feel: "travel")
        add("incline", "Incline Dumbbell Bench Press", sets: 3, weight: 62.5, reps: 10, unit: "lb ea", feel: "travel")
        add("press", "Leg Press", sets: 3, weight: 270, reps: 10)
        add("plank", "Plank", sets: 3, weight: 0, reps: 45, unit: nil, rest: 45, metric: "hold")
        return WatchLift(
            state: resting ? "rest" : "ready", title: "Pull", line: "60 min · 5 exercises", small: "Pull, 60 min", startedAt: nil,
            steps: steps, rest: nil, autoRest: true
        )
    }

    private static func step(
        _ id: String, _ name: String, _ index: Int, _ count: Int, _ weight: Double, _ reps: Double, _ unit: String?, _ rest: Double, _ warmup: Bool, _ metric: String, _ feel: String?
    ) -> WatchStep {
        WatchStep(
            key: "\(id):\(index)", exerciseId: id, setIndex: index, setCount: count, name: name, muscleGroup: "Back", metric: metric, unit: unit,
            weight: (weight / 5).rounded() * 5 == weight || unit == "lb ea" ? weight : (weight / 5).rounded() * 5, reps: reps, weightStep: unit == "lb ea" ? 2.5 : 5,
            repsStep: metric == "hold" ? 5 : 1, restAfterSec: rest, warmup: warmup, done: false, letter: nil, partner: nil, feel: feel, group: id
        )
    }

    private static func run(_ name: String) -> WatchRun {
        var run = WatchRun(
            state: name == "rest" ? "rest" : "due", title: "Easy Run", line: "3.0 mi · 32 min", small: "Easy Run, 3.0 mi", runType: "easy", meters: 4828, seconds: nil,
            segments: [], openEnded: false, planId: nil, planDayId: nil
        )
        func part(_ kind: String, _ name: String, _ seconds: Double?, _ meters: Double?, _ rep: Int?, _ reps: Int?, _ pace: Double? = nil) -> WatchSegment {
            WatchSegment(kind: kind, name: name, seconds: seconds, meters: meters, rep: rep, reps: reps, targetPace: pace)
        }
        if name == "walk" {
            run.title = "Run and Walk"
            run.line = "24 min · 8 rounds"
            run.meters = nil
            run.seconds = 1440
            run.segments = (1...8).flatMap { [part("work", "Run", 60, nil, $0, 8), part("recovery", "Walk", 120, nil, $0, 8)] }
        } else if name == "repeats" {
            run.title = "Intervals"
            run.line = "5.0 mi · 45 min"
            run.runType = "interval"
            run.meters = nil
            run.segments = [part("warmup", "Warm-up", 60, nil, nil, nil)]
                + (1...6).flatMap { [part("work", "Rep", nil, 400, $0, 6, 475 / 1609.344), part("recovery", "Easy jog", 90, nil, $0, 6)] }
                + [part("cooldown", "Cool-down", 300, nil, nil, nil)]
        }
        return run
    }
}
#endif
