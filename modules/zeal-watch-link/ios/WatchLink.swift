import Foundation
import WatchConnectivity

// ─────────────────────────────────────────────────────────────────
// The iPhone's end of the link to the watch.
//
// Both ends send their whole state as one JSON text, so only the newest one
// matters:
//   updateApplicationContext   always. iOS keeps the latest and hands it over
//                              when the other side can take it, even hours later
//   sendMessage                as well, while both are awake, so a set shows at once
//
// Logs from the watch are written down as they arrive, before any JavaScript
// runs: the app can be woken in the background just to take one in. They stay
// until JavaScript says they are saved (services/watchLink.ts has the rules).
// ─────────────────────────────────────────────────────────────────

final class WatchLink: NSObject, WCSessionDelegate {
    static let shared = WatchLink()
    static let logsArrived = Notification.Name("ZealWatchLogsArrived")
    static let statusChanged = Notification.Name("ZealWatchStatusChanged")

    private let inboxKey = "zeal.watch.inbox"
    private let planKey = "zeal.watch.plan"
    /// WatchConnectivity calls back on its own queue, JavaScript on another.
    private let lock = NSLock()
    private var defaults: UserDefaults { UserDefaults(suiteName: "group.com.kodycountryman.zealplus") ?? .standard }

    func start() {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        if session.delegate !== self { session.delegate = self }
        if session.activationState != .activated { session.activate() }
    }

    var status: [String: Bool] {
        guard WCSession.isSupported(), WCSession.default.activationState == .activated else {
            return ["paired": false, "installed": false, "reachable": false]
        }
        let session = WCSession.default
        return ["paired": session.isPaired, "installed": session.isWatchAppInstalled, "reachable": session.isReachable]
    }

    // ── Plan down ─────────────────────────────────────────────────

    func publish(_ plan: String) {
        defaults.set(plan, forKey: planKey)
        send(plan)
    }

    private func send(_ plan: String) {
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled else { return }
        try? session.updateApplicationContext(["plan": plan])
        if session.isReachable {
            session.sendMessage(["plan": plan], replyHandler: nil, errorHandler: nil)
        }
    }

    // ── Logs up ───────────────────────────────────────────────────

    /// Each session once, the one with the highest revision.
    private func take(_ payload: [String: Any]) {
        guard let text = payload["logs"] as? String,
              let list = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [[String: Any]] else { return }
        lock.lock()
        var inbox = readInbox()
        for log in list {
            guard let id = log["id"] as? String, let rev = log["rev"] as? Int else { continue }
            if let have = inbox[id]?["rev"] as? Int, have > rev { continue }
            inbox[id] = log
        }
        writeInbox(inbox)
        lock.unlock()
        NotificationCenter.default.post(name: Self.logsArrived, object: nil)
    }

    private func readInbox() -> [String: [String: Any]] {
        guard let data = defaults.data(forKey: inboxKey) else { return [:] }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: [String: Any]] ?? [:]
    }

    private func writeInbox(_ inbox: [String: [String: Any]]) {
        defaults.set(try? JSONSerialization.data(withJSONObject: inbox), forKey: inboxKey)
    }

    func inboxText() -> String {
        lock.lock()
        defer { lock.unlock() }
        let logs = Array(readInbox().values)
        guard let data = try? JSONSerialization.data(withJSONObject: logs) else { return "[]" }
        return String(decoding: data, as: UTF8.self)
    }

    func drop(_ ids: [String]) {
        lock.lock()
        defer { lock.unlock() }
        var inbox = readInbox()
        for id in ids { inbox.removeValue(forKey: id) }
        writeInbox(inbox)
    }

    // ── WCSessionDelegate ─────────────────────────────────────────

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        if !session.receivedApplicationContext.isEmpty { take(session.receivedApplicationContext) }
        statusMoved()
    }

    func sessionDidBecomeInactive(_ session: WCSession) {}

    /// Another watch was put on: talk to that one from now on.
    func sessionDidDeactivate(_ session: WCSession) { session.activate() }

    func sessionWatchStateDidChange(_ session: WCSession) { statusMoved() }
    func sessionReachabilityDidChange(_ session: WCSession) { statusMoved() }

    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) { take(applicationContext) }
    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) { receive(message) }
    func session(_ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void) {
        receive(message)
        replyHandler([:])
    }

    private func receive(_ message: [String: Any]) {
        take(message)
        // The watch app has just opened and wants today.
        if message["hello"] != nil, let plan = defaults.string(forKey: planKey) { send(plan) }
    }

    private func statusMoved() {
        // A plan written before the watch app was installed still has to get there.
        if let plan = defaults.string(forKey: planKey) { send(plan) }
        NotificationCenter.default.post(name: Self.statusChanged, object: nil)
    }
}
