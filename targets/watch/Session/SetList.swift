import Foundation

// Which sets are done and what comes next. No screens and no saving here, so it can be tested alone.

/// The iPhone's sets with the watch's own on top. A mark at or below `ack` has been taken in, so the iPhone's word stands.
func merged(_ base: [WatchStep], _ marks: [WatchMark], ack: Int) -> [WatchStep] {
    var steps = base
    for mark in marks.sorted(by: { $0.rev < $1.rev }) where mark.rev > ack {
        if let at = steps.firstIndex(where: { $0.exerciseId == mark.exerciseId && $0.setIndex == mark.setIndex }) {
            steps[at].done = mark.done
            steps[at].weight = mark.weight
            steps[at].reps = mark.reps
        } else if mark.setIndex >= 0, let last = steps.lastIndex(where: { $0.exerciseId == mark.exerciseId && !$0.warmup }) {
            // A set added on the watch.
            var extra = steps[last]
            extra.key = mark.key
            extra.setIndex = mark.setIndex
            extra.done = mark.done
            extra.weight = mark.weight
            extra.reps = mark.reps
            steps.insert(extra, at: last + 1)
            for i in steps.indices where steps[i].exerciseId == mark.exerciseId && !steps[i].warmup { steps[i].setCount = mark.setIndex + 1 }
        }
    }
    return steps
}

/// The next set: in the group someone picked from the list while it has one, then in order.
func nextStep(_ steps: [WatchStep], picked: String?) -> WatchStep? {
    if let picked, let step = steps.first(where: { !$0.done && $0.group == picked }) { return step }
    return steps.first { !$0.done }
}

/// The ring while a set is up: that exercise's sets, or every set of its superset. Warm-ups are their own ring.
func ringSteps(_ steps: [WatchStep], for step: WatchStep) -> [WatchStep] {
    steps.filter { $0.group == step.group && $0.warmup == step.warmup && (!step.warmup || $0.exerciseId == step.exerciseId) }
}

struct ListedExercise: Identifiable, Equatable {
    var id: String
    var name: String
    var group: String
    var done: Int
    var total: Int
}

func exercises(_ steps: [WatchStep]) -> [ListedExercise] {
    var out: [ListedExercise] = []
    for step in steps where !step.warmup {
        if let at = out.firstIndex(where: { $0.id == step.exerciseId }) {
            out[at].total += 1
            out[at].done += step.done ? 1 : 0
        } else {
            out.append(ListedExercise(id: step.exerciseId, name: step.name, group: step.group, done: step.done ? 1 : 0, total: 1))
        }
    }
    return out
}

func volume(_ steps: [WatchStep]) -> Double {
    steps.filter { $0.done && !$0.warmup && $0.unit != nil && $0.metric == "reps" }.reduce(0) { $0 + $1.weight * $1.reps }
}
