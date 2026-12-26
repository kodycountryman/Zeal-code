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
/// Posted by PauseRunIntent / ResumeRunIntent (targets/widget/_shared/RunControlIntent.swift).
private let runControlNotification = Notification.Name("ZealRunControlRequested")
/// How long a finished activity's Done card stays before iOS clears it.
private let doneCardSeconds: TimeInterval = 4 * 60

/// Overlay `params` (JSON from JS; dates as seconds since 1970, NSNull clears a
/// field) on `state`. Unknown keys are ignored by the decoder.
private func merged(_ state: ZealActivityState, _ params: [String: Any]) -> ZealActivityState {
    let encoder = JSONEncoder()
    encoder.dateEncodingStrategy = .secondsSince1970
    guard let data = try? encoder.encode(state),
          var dict = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return state }
    for (key, value) in params {
        if value is NSNull { dict.removeValue(forKey: key) } else { dict[key] = value }
    }
    return decodeState(dict) ?? state
}

private func decodeState(_ dict: [String: Any]) -> ZealActivityState? {
    var dict = dict
    for key in ["title", "subtitle", "detail"] where dict[key] == nil { dict[key] = "" }
    guard JSONSerialization.isValidJSONObject(dict),
          let data = try? JSONSerialization.data(withJSONObject: dict) else { return nil }
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .secondsSince1970
    return try? decoder.decode(ZealActivityState.self, from: data)
}

public class ZealLiveActivityModule: Module {

    private var logObserver: NSObjectProtocol?
    private var runObserver: NSObjectProtocol?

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

        Events("onExternalLog", "onRunControl")

        OnStartObserving {
            if self.logObserver == nil {
                self.logObserver = NotificationCenter.default.addObserver(
                    forName: didLogNotification, object: nil, queue: .main
                ) { [weak self] _ in
                    self?.sendEvent("onExternalLog", [:])
                }
            }
            if self.runObserver == nil {
                self.runObserver = NotificationCenter.default.addObserver(
                    forName: runControlNotification, object: nil, queue: .main
                ) { [weak self] note in
                    let action = note.userInfo?["action"] as? String ?? ""
                    self?.sendEvent("onRunControl", ["action": action])
                }
            }
        }

        OnStopObserving {
            for observer in [self.logObserver, self.runObserver].compactMap({ $0 }) {
                NotificationCenter.default.removeObserver(observer)
            }
            self.logObserver = nil
            self.runObserver = nil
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

            // The state as JS computed it (title, set dots, Finish, up next…), plus
            // the shared meta and rest window.
            var dict = payload["state"] as? [String: Any] ?? [:]
            dict["workoutName"] = meta["workoutName"]
            dict["setsDone"] = meta["setsDone"]
            dict["setsTotal"] = meta["setsTotal"]
            dict["accentHex"] = meta["accentHex"]
            dict["workoutStart"] = meta["workoutStart"]
            dict["restTimerStart"] = rest?["start"]
            dict["restTimerEnd"] = rest?["end"]
            if dict["canLog"] == nil { dict["canLog"] = true }
            guard let state = decodeState(dict.compactMapValues { $0 is NSNull ? nil : $0 }) else { return "unavailable" }
            // iOS redraws the activity when it goes stale: once the rest is over the card turns to
            // the next set even while the app is asleep. It does so no sooner than two minutes after
            // the last update, so don't publish during a rest without a reason: each one moves that on.
            let content = ActivityContent(state: state, staleDate: state.restTimerEnd)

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

        /// `final` (optional): the Done card's fields ({ title, stats: [{label, value}] }).
        /// With it the activity shows the card and iOS clears it after a few minutes;
        /// without it (discarded, left over) the activity goes at once.
        AsyncFunction("endWorkoutSession") { (final: [String: Any]?) async in
            for key in [queueKey, metaKey, pendingKey, restKey] { self.defaults?.removeObject(forKey: key) }
            guard #available(iOS 16.2, *) else { return }
            await Self.end(type: "workout", final: final)
        }

        // ── Legacy (runs) ─────────────────────────────────────────

        AsyncFunction("startActivity") { (params: [String: Any]) async -> String? in
            guard #available(iOS 16.2, *), ActivityAuthorizationInfo().areActivitiesEnabled else { return nil }
            let type = params["type"] as? String ?? "run"
            for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == type {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            var dict = params
            dict.removeValue(forKey: "type")
            guard let state = decodeState(dict.compactMapValues { $0 is NSNull ? nil : $0 }) else { return nil }
            return try? Activity.request(
                attributes: ZealActivityAttributes(activityType: type),
                content: .init(state: state, staleDate: nil),
                pushType: nil
            ).id
        }

        AsyncFunction("updateActivity") { (type: String, params: [String: Any]) async in
            guard #available(iOS 16.2, *) else { return }
            for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == type {
                let state = merged(activity.content.state, params)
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

        /// `final` (optional): Done card fields, as for endWorkoutSession.
        AsyncFunction("endActivity") { (type: String, final: [String: Any]?) async in
            guard #available(iOS 16.2, *) else { return }
            await Self.end(type: type, final: final)
        }
    }

    @available(iOS 16.2, *)
    private static func end(type: String, final: [String: Any]?) async {
        for activity in Activity<ZealActivityAttributes>.activities where activity.attributes.activityType == type {
            if let final, final["stats"] != nil {
                var params = final
                // A Done card has nothing running: no rest, no clock, no button.
                for key in ["restTimerStart", "restTimerEnd", "phase", "phaseStart", "phaseEnd", "runStatus"] { params[key] = NSNull() }
                params["canLog"] = false
                let state = merged(activity.content.state, params)
                await activity.end(.init(state: state, staleDate: nil), dismissalPolicy: .after(Date().addingTimeInterval(doneCardSeconds)))
            } else {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
        }
    }
}
