import ExpoModulesCore
import Metal
import UIKit

// ─────────────────────────────────────────────────────────────────
// Expo Module — the 3D light-trail flyover of a run.
//
//   <ZealFlyoverView>  plays it live.
//   exportVideo(script, length, showsStats)  makes a 1080 x 1920 MP4 and gives
//                      back its file address. Sends onExportProgress as it goes.
//   cancelExport()     stops it.
//
// The satellite pictures come from Apple Maps on the phone. No key and no cost.
// ─────────────────────────────────────────────────────────────────

public class ZealFlyoverModule: Module {
    private var exporter: FlyoverExporter?
    private var busy = false
    private var stopped = false

    private func failure(_ name: String, _ text: String) -> Exception { Exception(name: name, description: text) }

    public func definition() -> ModuleDefinition {
        Name("ZealFlyover")
        Events("onExportProgress")

        Function("isAvailable") { () -> Bool in MTLCreateSystemDefaultDevice() != nil }

        AsyncFunction("exportVideo") { (json: String, length: Double, showsStats: Bool) async throws -> String in
            try await self.export(json, length: length, showsStats: showsStats)
        }

        AsyncFunction("cancelExport") {
            self.stopped = true
            MainActor.assumeIsolated { self.exporter?.cancelled = true }
        }.runOnQueue(.main)

        View(ZealFlyoverView.self) {
            Events("onReady", "onProgress", "onFinish")
            Prop("script") { (view: ZealFlyoverView, v: String) in view.script = v }
            Prop("length") { (view: ZealFlyoverView, v: Double) in view.length = v }
            Prop("playing") { (view: ZealFlyoverView, v: Bool) in view.playing = v }
            Prop("loops") { (view: ZealFlyoverView, v: Bool) in view.loops = v }
            Prop("haptics") { (view: ZealFlyoverView, v: Bool) in view.haptics = v }
            Prop("showsStats") { (view: ZealFlyoverView, v: Bool) in view.showsStats = v }
            Prop("topInset") { (view: ZealFlyoverView, v: Double) in view.topInset = v }
            Prop("bottomInset") { (view: ZealFlyoverView, v: Double) in view.bottomInset = v }
            OnViewDidUpdateProps { (view: ZealFlyoverView) in view.propsReady() }
            AsyncFunction("seek") { (view: ZealFlyoverView, fraction: Double) in view.seek(fraction) }
        }
    }

    @MainActor
    private func export(_ json: String, length: Double, showsStats: Bool) async throws -> String {
        if busy { throw failure("ExportBusy", "A video is already being made") }
        guard let device = MTLCreateSystemDefaultDevice() else { throw failure("ExportUnavailable", "No graphics device") }
        busy = true
        stopped = false
        // The phone going to sleep would stop the video halfway.
        let sleepless = UIApplication.shared.isIdleTimerDisabled
        UIApplication.shared.isIdleTimerDisabled = true
        defer {
            exporter = nil
            busy = false
            UIApplication.shared.isIdleTimerDisabled = sleepless
        }
        let loaded = await Task.detached(priority: .userInitiated) { () -> (FlyoverPath, FlyoverGround)? in
            guard let script = FlyoverScript.parse(json) else { return nil }
            let path = FlyoverPath(script: script, total: Float(length))
            return (path, await FlyoverGroundLoader.load(path))
        }.value
        guard let (path, ground) = loaded else { throw failure("ExportFailed", "The run could not be read") }
        if stopped { throw failure("ExportCancelled", "Cancelled") }
        let made = try FlyoverExporter(path: path, ground: ground, device: device, showsStats: showsStats)
        exporter = made
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("flyover", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appendingPathComponent("Zeal flyover.mp4")
        do {
            try await made.export(to: url) { [weak self] done in self?.sendEvent("onExportProgress", ["progress": done]) }
        } catch FlyoverExporter.Failure.cancelled {
            throw failure("ExportCancelled", "Cancelled")
        }
        return url.absoluteString
    }
}
