import Foundation

// ─────────────────────────────────────────────────────────────────
// The live workout session, shared through the App Group so the Lock Screen /
// Dynamic Island / Control Center "Log" button can advance the workout without
// the app's JavaScript running.
//
//   queue    the sets still to do, in order (written by the app on every change;
//            see services/workoutSession.ts and components/LiveActivitySync.tsx)
//   pending  sets logged from outside the app, not yet applied by the app
//   rest     the running rest countdown
//
// Logging pops the queue head into `pending`, starts its rest, and returns the
// new Live Activity state (showing what's next). When the app next runs it
// applies `pending` to the real workout and republishes the queue.
//
// Compiled into the main app and the widget extension. The Expo module
// (modules/zeal-live-activity) writes the same keys with the same JSON shape.
// ─────────────────────────────────────────────────────────────────

struct ZealSessionStep: Codable {
    let key: String
    let exerciseId: String
    let setIndex: Int
    let title: String
    let subtitle: String
    let detail: String
    let restAfterSec: Double
    let weight: Double?
    let reps: Double?
    /// Sets in this exercise (for the set dots); nil from older app builds.
    let setCount: Int?
    /// A warm-up set (never counts as the workout's last set).
    let warmup: Bool?
}

struct ZealSessionMeta: Codable {
    let workoutName: String
    let accentHex: String
    let setsTotal: Int
    var setsDone: Int
    /// Seconds since 1970 the workout started (pause-adjusted).
    var workoutStart: Double?
    /// The exercise of the last logged set, shown during rest after its final set.
    var prevTitle: String?
    var prevSetCount: Int?
}

struct ZealPendingLog: Codable {
    let key: String
    let exerciseId: String
    let setIndex: Int
    let loggedAt: Double
    let weight: Double?
    let reps: Double?
}

struct ZealSessionRest: Codable {
    /// Seconds since 1970.
    let start: Double
    let end: Double
}

enum ZealSessionStore {
    static let appGroup = "group.com.kodycountryman.zealplus"
    static let queueKey = "zeal.session.queue"
    static let metaKey = "zeal.session.meta"
    static let pendingKey = "zeal.session.pending"
    static let restKey = "zeal.session.rest"
    /// Set when the rest ring is tapped outside the app; the app ends its own rest.
    static let restSkippedKey = "zeal.session.restSkipped"
    /// Posted (in the app's process) after the Log button logs a set.
    static let didLogNotification = Notification.Name("ZealSessionDidLogExternally")

    private static var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

    private static func read<T: Decodable>(_ type: T.Type, _ key: String) -> T? {
        guard let data = defaults?.data(forKey: key) else { return nil }
        return try? JSONDecoder().decode(type, from: data)
    }

    private static func write<T: Encodable>(_ value: T?, _ key: String) {
        guard let value, let data = try? JSONEncoder().encode(value) else {
            defaults?.removeObject(forKey: key)
            return
        }
        defaults?.set(data, forKey: key)
    }

    static var queue: [ZealSessionStep] { read([ZealSessionStep].self, queueKey) ?? [] }
    static var meta: ZealSessionMeta? { read(ZealSessionMeta.self, metaKey) }
    static var pending: [ZealPendingLog] { read([ZealPendingLog].self, pendingKey) ?? [] }
    static var rest: ZealSessionRest? { read(ZealSessionRest.self, restKey) }

    /// The Live Activity state for the current queue head. Mirrors `activityState`
    /// in components/LiveActivitySync.tsx: keep the two in step.
    static func currentState(now: Date = Date()) -> ZealActivityState {
        let meta = self.meta
        let queue = self.queue
        let rest = self.rest.flatMap { $0.end > now.timeIntervalSince1970 ? $0 : nil }
        var state = ZealActivityState(
            title: "All sets logged",
            subtitle: "Open Zeal+ to finish",
            detail: "",
            restTimerEnd: rest.map { Date(timeIntervalSince1970: $0.end) },
            restTimerStart: rest.map { Date(timeIntervalSince1970: $0.start) },
            workoutName: meta?.workoutName,
            setsDone: meta?.setsDone,
            setsTotal: meta?.setsTotal,
            canLog: false,
            accentHex: meta?.accentHex
        )
        state.workoutStart = meta?.workoutStart.map { Date(timeIntervalSince1970: $0) }
        guard let head = queue.first else {
            state.setsDone = meta?.setsTotal
            return state
        }
        state.canLog = true
        state.title = head.title
        state.subtitle = head.subtitle
        state.detail = head.detail
        // Warm-ups carry negative set indexes (-1, -2…); the dots count from 0.
        let isWarmup = head.warmup == true
        let shownIndex = isWarmup ? -head.setIndex - 1 : head.setIndex
        state.setIndex = shownIndex
        state.setCount = head.setCount
        state.isLastSet = queue.count == 1 && head.warmup != true
        if rest != nil {
            let target = head.detail.isEmpty ? "" : " · \(head.detail)"
            if shownIndex == 0, let prev = meta?.prevTitle, prev != head.title {
                // The exercise just finished stays on screen, all its dots filled.
                state.title = prev
                state.setIndex = meta?.prevSetCount
                state.setCount = meta?.prevSetCount
                state.upNext = head.title + target
            } else {
                state.upNext = (isWarmup ? "Warm-up \(shownIndex + 1)" : "Set \(shownIndex + 1)") + target
            }
        }
        return state
    }

    /// Skip the running rest: the card shows the Log button again. Returns the new
    /// state, or nil when no rest is running.
    @discardableResult
    static func skipRest(now: Date = Date()) -> ZealActivityState? {
        guard let rest = self.rest, rest.end > now.timeIntervalSince1970 else { return nil }
        write(Optional<ZealSessionRest>.none, restKey)
        defaults?.set(now.timeIntervalSince1970, forKey: restSkippedKey)
        return currentState(now: now)
    }

    /// Log the next set: record it for the app, start its rest, advance the queue.
    /// Returns the new state, or nil when there's nothing left to log.
    @discardableResult
    static func logNext(now: Date = Date()) -> ZealActivityState? {
        var queue = self.queue
        guard !queue.isEmpty else { return nil }
        let step = queue.removeFirst()

        var pending = self.pending
        pending.append(ZealPendingLog(
            key: step.key,
            exerciseId: step.exerciseId,
            setIndex: step.setIndex,
            loggedAt: now.timeIntervalSince1970,
            weight: step.weight,
            reps: step.reps
        ))
        write(pending, pendingKey)
        write(queue, queueKey)

        if step.restAfterSec > 0 {
            let start = now.timeIntervalSince1970
            write(ZealSessionRest(start: start, end: start + step.restAfterSec), restKey)
        } else {
            write(Optional<ZealSessionRest>.none, restKey)
        }

        if var meta = self.meta {
            if step.warmup != true { meta.setsDone = min(meta.setsTotal, meta.setsDone + 1) }
            meta.prevTitle = step.title
            meta.prevSetCount = step.setCount
            write(meta, metaKey)
        }
        return currentState(now: now)
    }
}
