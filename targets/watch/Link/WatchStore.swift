import Foundation
import WidgetKit

/// Today, and everything the iPhone hasn't taken in yet. Written to disk on every change: the watch can be put away, or
/// run out, at any moment.
@MainActor
final class WatchStore: ObservableObject {
    static let shared = WatchStore()

    @Published private(set) var plan: WatchPlan?
    @Published private(set) var logs: [WatchLog] = []
    @Published private(set) var near = false

    /// The iPhone is done with this session: it was finished or thrown away there.
    var onClosed: ((String) -> Void)?

    private let folder: URL

    /// A folder of its own is for made-up days (Demo.swift): nothing from there reaches the watch face.
    private let real: Bool

    init(folder: URL? = nil) {
        real = folder == nil
        self.folder = folder ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: self.folder, withIntermediateDirectories: true)
        plan = read("plan")
        logs = read("logs") ?? []
    }

    func connect() {
        PhoneLink.shared.onPlan = { [weak self] in self?.take($0) }
        PhoneLink.shared.onNear = { [weak self] in self?.near = $0 }
        PhoneLink.shared.waiting = { [weak self] in self?.logs ?? [] }
        PhoneLink.shared.start()
    }

    // ── From the iPhone ───────────────────────────────────────────

    func take(_ new: WatchPlan) {
        // The same news can come twice, as a message and as the context.
        if let plan, new.sentAt < plan.sentAt { return }
        plan = new
        write(new, "plan")
        writeFace()
        for id in new.closed where logs.contains(where: { $0.id == id }) {
            onClosed?(id)
            logs.removeAll { $0.id == id }
            write(logs, "logs")
        }
    }

    // ── To the iPhone ─────────────────────────────────────────────

    func put(_ log: WatchLog) {
        if let at = logs.firstIndex(where: { $0.id == log.id }) { logs[at] = log } else { logs.append(log) }
        write(logs, "logs")
        writeFace()
        PhoneLink.shared.send(logs)
    }

    func waits(_ id: String) -> Bool { logs.contains { $0.id == id } }

    // ── What was going when the app closed ────────────────────────

    func keep<T: Encodable>(_ value: T?, as name: String) {
        if let value { write(value, name) } else { try? FileManager.default.removeItem(at: file(name)) }
    }

    func kept<T: Decodable>(_ name: String) -> T? { read(name) }

    // ── Files ─────────────────────────────────────────────────────

    private func file(_ name: String) -> URL { folder.appendingPathComponent("\(name).json") }

    private func write<T: Encodable>(_ value: T, _ name: String) {
        guard let data = try? JSONEncoder().encode(value) else { return }
        try? data.write(to: file(name), options: .atomic)
    }

    private func read<T: Decodable>(_ name: String) -> T? {
        guard let data = try? Data(contentsOf: file(name)) else { return nil }
        return try? JSONDecoder().decode(T.self, from: data)
    }

    // ── Today ─────────────────────────────────────────────────────

    /// The plan, when it is about today.
    var today: WatchPlan? { plan?.date == dayString(Date()) ? plan : nil }

    private func finishedToday(_ kind: String) -> WatchLog? {
        logs.last { $0.kind == kind && $0.ending == "finished" && $0.date == dayString(Date()) }
    }

    /// Done today, also when the iPhone doesn't know yet.
    var liftLog: WatchLog? { finishedToday("lift") }
    var runLog: WatchLog? { finishedToday("run") }

    /// The watch face reads this (targets/watch-face/Face.swift, `FaceToday`).
    private func writeFace() {
        guard real, let plan else { return }
        let liftDone = plan.lift?.state == "done" || liftLog != nil
        let runDone = plan.run?.state == "done" || runLog != nil
        var face: [String: Any] = ["date": plan.date]
        if let lift = plan.lift, ["ready", "progress", "done"].contains(lift.state) {
            face["lift"] = lift.title
            face["liftNote"] = lift.line.components(separatedBy: " · ").first ?? ""
            face["liftDone"] = liftDone
        }
        if let run = plan.run, ["due", "live", "done"].contains(run.state) {
            face["run"] = run.title
            face["runNote"] = run.line.components(separatedBy: " · ").first ?? ""
            face["runDone"] = runDone
        }
        UserDefaults(suiteName: "group.com.kodycountryman.zealplus")?.set(try? JSONSerialization.data(withJSONObject: face), forKey: "zeal.watch.face")
        WidgetCenter.shared.reloadAllTimelines()
    }
}
