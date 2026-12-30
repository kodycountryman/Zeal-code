import Foundation
import WatchConnectivity

/// The watch's end of the link. The iPhone's end is modules/zeal-watch-link/ios/WatchLink.swift, which says how it works:
/// always the whole state, as the latest context, and as a message too while both are awake.
final class PhoneLink: NSObject, WCSessionDelegate {
    static let shared = PhoneLink()

    /// Called on the main actor.
    var onPlan: (@MainActor (WatchPlan) -> Void)?
    var onNear: (@MainActor (Bool) -> Void)?
    /// What the iPhone hasn't confirmed yet, asked for again whenever the link comes up.
    var waiting: (@MainActor () -> [WatchLog])?

    func start() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func send(_ logs: [WatchLog]) {
        let session = WCSession.default
        guard session.activationState == .activated, let data = try? JSONEncoder().encode(logs) else { return }
        let payload = ["logs": String(decoding: data, as: UTF8.self)]
        try? session.updateApplicationContext(payload)
        // A message can hold far less than the context. A long route goes by context alone.
        if session.isReachable, data.count < 50_000 {
            session.sendMessage(payload, replyHandler: nil, errorHandler: nil)
        }
    }

    /// Wakes the iPhone app just enough to send today again.
    func askForToday() {
        guard WCSession.default.activationState == .activated, WCSession.default.isReachable else { return }
        WCSession.default.sendMessage(["hello": 1], replyHandler: nil, errorHandler: nil)
    }

    private func take(_ payload: [String: Any]) {
        guard let text = payload["plan"] as? String,
              let plan = try? JSONDecoder().decode(WatchPlan.self, from: Data(text.utf8)),
              plan.v == watchFormat else { return }
        Task { @MainActor in self.onPlan?(plan) }
    }

    private func linkMoved() {
        let near = WCSession.default.isReachable
        Task { @MainActor in
            self.onNear?(near)
            if let logs = self.waiting?(), !logs.isEmpty { self.send(logs) }
            self.askForToday()
        }
    }

    // ── WCSessionDelegate ─────────────────────────────────────────

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        take(session.receivedApplicationContext)
        linkMoved()
    }

    func sessionReachabilityDidChange(_ session: WCSession) { linkMoved() }
    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) { take(applicationContext) }
    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) { take(message) }
}
