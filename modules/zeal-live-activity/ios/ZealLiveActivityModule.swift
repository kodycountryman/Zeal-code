import ExpoModulesCore
import Foundation
#if canImport(ActivityKit)
import ActivityKit
#endif

// ─────────────────────────────────────────────────────────────────
// Expo Module — Live Activity controls for TypeScript.
//
// Workout session (iOS 17+):
//   syncWorkoutSession  publish the sets still to do + rest to the App Group and
//                       start/update the workout Live Activity
//   consumePendingLogs  sets logged from the Lock Screen / Control Center since
//                       the last call (the app applies them to the workout)
//   endWorkoutSession   end the activity and clear the shared session
//   onExternalLog       event: a set was just logged outside the app
//
// The Log button's intent (targets/widget/_shared/LogNextSetIntent.swift) reads
// and writes the same App Group keys, in the same JSON shape (ZealSessionStore).
//
// Legacy (runs): startActivity / updateActivity / startRestTimer / endActivity.
// ─────────────────────────────────────────────────────────────────

private let appGroup = "group.com.kodycountryman.zealplus"
private let queueKey = "zeal.session.queue"
private let metaKey = "zeal.session.meta"
private let pendingKey = "zeal.session.pending"
private let restKey = "zeal.session.rest"
private let didLogNotification = Notification.Name("ZealSessionDidLogExternally")

public class ZealLiveActivityModule: Module {

    private var logObserver: NSObjectProtocol?

    private var defaults: UserDefaults? { UserDefaults(suiteName: appGroup) }

    private func writeJSON(_ value: Any?, _ key: String) {
        guard let value, !(value is NSNull),
              let data = try? JSONSerialization.data(withJSONObject: value) else {
            defaults?.removeObject(forKey: key)
            return
        }
        defaults?.set(data, forKey: key)
    }

    private func readJSON(_ key: String) -> Any? {
        guard let data = defaults?.data(forKey: key) else { return nil }
        return try? JSONSerialization.jsonObject(with: data)
    }

    public func definition() -> ModuleDefinition {
        Name("ZealLiveActivity")

        Events("onExternalLog")

        OnStartObserving {
            self.logObserver = NotificationCenter.default.addObserver(
                forName: didLogNotification, object: nil, queue: .main
            ) { [weak self] _ in
                self?.sendEvent("onExternalLog", [:])
            }
        }

        OnStopObserving {
            if let observer = self.logObserver {
                NotificationCenter.default.removeObserver(observer)
                self.logObserver = nil
            }
        }

        // ── Availability ──────────────────────────────────────────
        Function("isAvailable") { () -> Bool in
            if #available(iOS 17.0, *) {
                return ActivityAuthorizationInfo().areActivitiesEnabled
            }
            return false
        }

        // ── Workout session ───────────────────────────────────────

        /// Returns "ok", "pending" (Lock Screen logs must be consumed first, so a
        /// stale queue never overwrites them), or "unavailable".
        AsyncFunction("syncWorkoutSession") { (payload: [String: Any]) async -> String in
            guard #available(iOS 17.0, *) else { return "unavailable" }
            if let pending = self.readJSON(pendingKey) as? [Any], !pending.isEmpty {
                return "pending"
            }

            let meta = payload["meta"] as? [String: Any] ?? [:]
            self.writeJSON(payload["queue"] as? [Any] ?? [], queueKey)
            self.writeJSON(meta, metaKey)
            let rest = payload["rest"] as? [String: Any]
            self.writeJSON(rest, restKey)

            let s = payload["state"] as? [String: Any] ?? [:]
            let restStart = (rest?["start"] as? Double).map { Date(timeIntervalSince1970: $0) }
            let restEnd = (rest?["end"] as? Double).map { Date(timeIntervalSince1970: $0) }
            let state = ZealActivityState(
                title: s["title"] as? String ?? "",
                subtitle: s["subtitle"] as? String ?? "",
                detail: s["detail"] as? String ?? "",
                restTimerEnd: restEnd,
                restTimerStart: restStart,
                workoutName: meta["workoutName"] as? String,
                setsDone: meta["setsDone"] as? Int,
                setsTotal: meta["setsTotal"] as? Int,
                canLog: s["canLog"] as? Bool ?? true,
                accentHex: meta["accentHex"] as? String
            )
            let content = ActivityContent(state: state, staleDate: nil)

            let existing = Activity<ZealActivityAttributes>.activities.filter { $0.attributes.activityType == "workout" }
            if let activity = existing.first {
                await activity.update(content)
                // Only one workout activity should ever exist.
                for extra in existing.dropFirst() { await extra.end(nil, dismissalPolicy: .immediate) }
                return "ok"
            }
            guard ActivityAuthorizationInfo().areActivitiesEnabled else { return "unavailable" }
            do {
                _ = try Activity.request(
                    attributes: ZealActivityAttributes(activityType: "workout"),
                    content: content,
                    pushType: nil
                )
                return "ok"
            } catch {
                return "unavailable"
            }
        }

        /// { logs: [{ key, exerciseId, setIndex, loggedAt, weight, reps }], rest: { start, end } | null }
        Function("consumePendingLogs") { () -> [String: Any] in
            let logs = self.readJSON(pendingKey) as? [Any] ?? []
            let rest = self.readJSON(restKey)
            self.defaults?.removeObject(forKey: pendingKey)
            return ["logs": logs, "rest": rest ?? NSNull()]
        }

        AsyncFunction("endWorkoutSession") { () async in
            for key in [queueKey, metaKey, pendingKey, restKey] { self.defaults?.removeObject(forKey: key) }
            guard #available(iOS 16.2, *) else { return }
            for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == "workout" {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }

        // ── Legacy (runs) ─────────────────────────────────────────

        AsyncFunction("startActivity") { (params: [String: Any]) async -> String? in
            guard #available(iOS 16.2, *), ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }
            let type = params["type"] as? String ?? "run"
            for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == type {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            let state = ZealActivityState(
                title: params["title"] as? String ?? "",
                subtitle: params["subtitle"] as? String ?? "",
                detail: params["detail"] as? String ?? "",
                runStart: (params["runStart"] as? Double).map { Date(timeIntervalSince1970: $0) },
                runFrozen: params["runFrozen"] as? Double
            )
            return try? Activity.request(
                attributes: ZealActivityAttributes(activityType: type),
                content: .init(state: state, staleDate: nil),
                pushType: nil
            ).id
        }

        AsyncFunction("updateActivity") { (type: String, params: [String: Any]) async in
            guard #available(iOS 16.2, *) else { return }
            for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == type {
                var state = activity.content.state
                if let title = params["title"] as? String { state.title = title }
                if let subtitle = params["subtitle"] as? String { state.subtitle = subtitle }
                if let detail = params["detail"] as? String { state.detail = detail }
                if params.keys.contains("runStart") {
                    state.runStart = (params["runStart"] as? Double).map { Date(timeIntervalSince1970: $0) }
                }
                if params.keys.contains("runFrozen") { state.runFrozen = params["runFrozen"] as? Double }
                await activity.update(.init(state: state, staleDate: nil))
            }
        }

        AsyncFunction("startRestTimer") { (type: String, durationSeconds: Double) async in
            guard #available(iOS 16.2, *) else { return }
            for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == type {
                var state = activity.content.state
                state.restTimerStart = Date()
                state.restTimerEnd = Date().addingTimeInterval(durationSeconds)
                await activity.update(.init(state: state, staleDate: nil))
            }
        }

        AsyncFunction("endActivity") { (type: String) async in
            guard #available(iOS 16.2, *) else { return }
            for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == type {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
    }
}
