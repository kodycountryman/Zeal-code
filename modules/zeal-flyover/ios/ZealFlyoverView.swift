import ExpoModulesCore
import SceneKit
import UIKit

// ─────────────────────────────────────────────────────────────────
// The flyover playing live. React decides what plays and draws the buttons;
// this view loads the ground, keeps time and draws the scene and the numbers.
// ─────────────────────────────────────────────────────────────────

final class ZealFlyoverView: ExpoView {
    let onReady = EventDispatcher()
    let onProgress = EventDispatcher()
    let onFinish = EventDispatcher()

    var script = "" { didSet { if script != oldValue { needsLoad = true } } }
    var length: Double = 30 { didSet { if length != oldValue { needsLoad = true } } }
    var playing = true { didSet { updateClock() } }
    var haptics = false
    /// Start over at the end (the small preview on the share screen).
    var loops = false
    var showsStats = true { didSet { hud?.showsStats = showsStats } }
    var topInset: Double = 54 { didSet { setNeedsLayout() } }
    var bottomInset: Double = 48 { didSet { setNeedsLayout() } }

    private let device = MTLCreateSystemDefaultDevice()
    private lazy var sceneView: SCNView = {
        let view = SCNView(frame: bounds, options: [SCNView.Option.preferredRenderingAPI.rawValue: SCNRenderingAPI.metal.rawValue])
        view.backgroundColor = .black
        view.antialiasingMode = .multisampling2X
        view.isUserInteractionEnabled = false
        view.preferredFramesPerSecond = 60
        return view
    }()
    private var engine: FlyoverEngine?
    private var hud: FlyoverHUDView?
    private var needsLoad = false
    private var loading: Task<Void, Never>?
    private var clock: CADisplayLink?
    private var last: CFTimeInterval = 0
    private var time: Float = 0
    private var finished = false
    private var reported: CFTimeInterval = 0
    /// Shown as soon as the scene is ready.
    private var wanted: Float?
    private let tap = UIImpactFeedbackGenerator(style: .medium)

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        backgroundColor = .black
        clipsToBounds = true
        addSubview(sceneView)
    }

    deinit {
        loading?.cancel()
        clock?.invalidate()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        sceneView.frame = bounds
        propsReady()
        engine?.setPixelHeight(bounds.height * sceneView.contentScaleFactor)
        guard let hud else { return }
        hud.frame = bounds
        let side = 28 * bounds.width / 360
        hud.insets = UIEdgeInsets(top: topInset, left: side, bottom: bottomInset, right: side)
        // Below the date and title (71 points at a width of 360) plus half a label.
        engine?.labelTop = Float(1 - 2 * (topInset + 90 * bounds.width / 360) / max(1, bounds.height))
        hud.layoutIfNeeded()
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        updateClock()
    }

    /// After React has set every changed property.
    func propsReady() {
        // The route is framed for the screen's shape, so this waits for a size.
        guard needsLoad, bounds.height > 0 else { return }
        needsLoad = false
        load()
    }

    func seek(_ fraction: Double) {
        guard let engine else { wanted = Float(fraction); return }
        time = Float(max(0, min(1, fraction))) * engine.path.total
        finished = time >= engine.path.total
        show()
    }

    private func load() {
        loading?.cancel()
        let json = script, total = Float(length)
        let aspect = Float(bounds.width / bounds.height)
        guard let device, !json.isEmpty else { return }
        loading = Task { @MainActor [weak self] in
            let built = await Task.detached(priority: .userInitiated) { () -> (FlyoverEngine, Bool)? in
                guard let script = FlyoverScript.parse(json) else { return nil }
                let path = FlyoverPath(script: script, total: total, aspect: aspect)
                let ground = await FlyoverGroundLoader.load(path)
                return (FlyoverEngine(path: path, ground: ground, device: device), ground.hasImagery)
            }.value
            guard let self, !Task.isCancelled, let (engine, imagery) = built else { return }
            self.start(engine, imagery: imagery)
        }
    }

    @MainActor
    private func start(_ engine: FlyoverEngine, imagery: Bool) {
        // Uploads pictures and shaders first, so the opening shot does not stutter.
        sceneView.prepare([engine.scene as Any]) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.engine = engine
                self.sceneView.scene = engine.scene
                self.sceneView.pointOfView = engine.cameraNode
                self.hud?.removeFromSuperview()
                let hud = FlyoverHUDView(path: engine.path)
                hud.showsStats = self.showsStats
                self.addSubview(hud)
                self.hud = hud
                self.time = 0
                self.finished = false
                self.setNeedsLayout()
                self.layoutIfNeeded()
                if let wanted = self.wanted { self.wanted = nil; self.seek(Double(wanted)) } else { self.show() }
                self.sceneView.alpha = 0
                hud.alpha = 0
                UIView.animate(withDuration: 0.5) { self.sceneView.alpha = 1; hud.alpha = 1 }
                self.updateClock()
                self.onReady(["imagery": imagery])
            }
        }
    }

    private func updateClock() {
        let run = playing && engine != nil && window != nil
        if run && clock == nil {
            let link = CADisplayLink(target: Beat(self), selector: #selector(Beat.tick(_:)))
            link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 60, preferred: 60)
            link.add(to: .main, forMode: .common)
            clock = link
            last = 0
        } else if !run {
            clock?.invalidate()
            clock = nil
        }
    }

    /// Stands between the display link and the view, so the link does not keep the view alive.
    private final class Beat: NSObject {
        weak var view: ZealFlyoverView?
        init(_ view: ZealFlyoverView) { self.view = view }
        @objc func tick(_ link: CADisplayLink) {
            if let view { view.tick(link) } else { link.invalidate() }
        }
    }

    private func tick(_ link: CADisplayLink) {
        guard let engine, !FlyoverExporter.working else { return }
        // A long pause (the app was in the background) must not skip ahead.
        let step = last == 0 ? 0 : min(0.1, link.timestamp - last)
        last = link.timestamp
        let before = time, total = engine.path.total
        time += Float(step)
        if haptics && before < total {
            if engine.path.markTime.contains(where: { before < $0 && time >= $0 }) { tap.impactOccurred() }
            if before < engine.path.chaseEnd && time >= engine.path.chaseEnd { UINotificationFeedbackGenerator().notificationOccurred(.success) }
        }
        if time >= total && !finished {
            if loops { time = 0 } else {
                finished = true
                onProgress(["progress": 1])
                onFinish()
            }
        }
        // The camera keeps circling the finished route for a while, then rests.
        if time > total + 40 { time = total + 40; return }
        show()
        if !finished && link.timestamp - reported > 0.1 {
            reported = link.timestamp
            onProgress(["progress": Double(min(1, time / total))])
        }
    }

    private func show() {
        engine?.update(time)
        hud?.update(time)
    }
}
