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
}

struct ZealSessionMeta: Codable {
    let workoutName: String
    let accentHex: String
    let setsTotal: Int
    var setsDone: Int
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

    /// The Live Activity state for the current queue head.
    static func currentState(now: Date = Date()) -> ZealActivityState {
        let meta = self.meta
        let rest = self.rest.flatMap { $0.end > now.timeIntervalSince1970 ? $0 : nil }
        guard let head = queue.first else {
            return ZealActivityState(
                title: "All sets logged",
                subtitle: "Open Zeal+ to finish",
                detail: "",
                restTimerEnd: nil,
                restTimerStart: nil,
                workoutName: meta?.workoutName,
                setsDone: meta?.setsTotal,
                setsTotal: meta?.setsTotal,
                canLog: false,
                accentHex: meta?.accentHex
            )
        }
        return ZealActivityState(
            title: head.title,
            subtitle: head.subtitle,
            detail: head.detail,
            restTimerEnd: rest.map { Date(timeIntervalSince1970: $0.end) },
            restTimerStart: rest.map { Date(timeIntervalSince1970: $0.start) },
            workoutName: meta?.workoutName,
            setsDone: meta?.setsDone,
            setsTotal: meta?.setsTotal,
            canLog: true,
            accentHex: meta?.accentHex
        )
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
            meta.setsDone = min(meta.setsTotal, meta.setsDone + 1)
            write(meta, metaKey)
        }
        return currentState(now: now)
    }
}
