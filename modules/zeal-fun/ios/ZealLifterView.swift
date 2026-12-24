import ExpoModulesCore
import SceneKit
import UIKit

// ─────────────────────────────────────────────────────────────────
// A scene that only draws while it can be seen. React says what to show;
// every Fun Mode scene is one of these.
// ─────────────────────────────────────────────────────────────────

class FunSceneView: ExpoView {
    let onReady = EventDispatcher()
    let onFail = EventDispatcher()
    let device = MTLCreateSystemDefaultDevice()

    var playing = true { didSet { updateClock() } }
    /// Reduce Motion and Low Power Mode: one drawn moment, no movement.
    var still: Bool { calm || saving }
    var calm = false { didSet { if calm != oldValue { updateClock(); redraw() } } }
    private var saving = FunSceneView.mustSave { didSet { if saving != oldValue { updateClock(); redraw() } } }
    var framesPerSecond = 60 { didSet { if framesPerSecond != oldValue { clock?.invalidate(); clock = nil; updateClock() } } }
    /// How solid the scene is once it has faded in.
    var restAlpha: CGFloat { 1 }

    /// A phone that is saving its battery or already hot gets the still picture.
    private static var mustSave: Bool {
        let p = ProcessInfo.processInfo
        return p.isLowPowerModeEnabled || p.thermalState == .serious || p.thermalState == .critical
    }

    lazy var sceneView: SCNView = {
        let view = SCNView(frame: bounds, options: [SCNView.Option.preferredRenderingAPI.rawValue: SCNRenderingAPI.metal.rawValue])
        view.backgroundColor = .clear
        view.isOpaque = false
        view.antialiasingMode = .multisampling4X
        view.isUserInteractionEnabled = false
        view.rendersContinuously = false
        return view
    }()
    private var clock: CADisplayLink?
    private var last: CFTimeInterval = 0

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        backgroundColor = .clear
        clipsToBounds = true
        addSubview(sceneView)
        for name in [Notification.Name.NSProcessInfoPowerStateDidChange, ProcessInfo.thermalStateDidChangeNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(powerChanged), name: name, object: nil)
        }
    }

    @objc private func powerChanged() { DispatchQueue.main.async { self.saving = FunSceneView.mustSave } }

    deinit { clock?.invalidate() }

    override func layoutSubviews() {
        super.layoutSubviews()
        sceneView.frame = bounds
        sized()
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        updateClock()
        if window != nil { redraw() }
    }

    // For each scene to fill in.
    var isLoaded: Bool { false }
    func sized() {}
    func advance(_ step: Float) {}
    func redraw() {}

    func updateClock() {
        let run = playing && !still && isLoaded && window != nil
        if run && clock == nil {
            let link = CADisplayLink(target: Beat(self), selector: #selector(Beat.tick(_:)))
            link.preferredFrameRateRange = CAFrameRateRange(minimum: 24, maximum: Float(framesPerSecond), preferred: Float(framesPerSecond))
            link.add(to: .main, forMode: .common)
            clock = link
            last = 0
        } else if !run {
            clock?.invalidate()
            clock = nil
        }
    }

    /// A sheet, pop-up or full screen is over this one. The scene holds still until it closes, to save battery.
    private var covered: Bool {
        var next: UIResponder? = self
        while let r = next {
            if let owner = r as? UIViewController { return owner.presentedViewController.map { !$0.isBeingDismissed } ?? false }
            next = r.next
        }
        return false
    }

    /// Stands between the display link and the view, so the link does not keep the view alive.
    private final class Beat: NSObject {
        weak var view: FunSceneView?
        init(_ view: FunSceneView) { self.view = view }
        @objc func tick(_ link: CADisplayLink) {
            guard let view else { link.invalidate(); return }
            if view.covered { view.last = 0; return }
            let step = view.last == 0 ? 0 : min(0.1, link.timestamp - view.last)
            view.last = link.timestamp
            view.advance(Float(step))
        }
    }

    /// Fades a finished scene in and tells React.
    func appear(_ scene: SCNScene, camera: SCNNode) {
        sceneView.scene = scene
        sceneView.pointOfView = camera
        sceneView.alpha = 0
        UIView.animate(withDuration: 0.45) { self.sceneView.alpha = self.restAlpha }
        updateClock()
        onReady([:])
    }
}

final class ZealLifterView: FunSceneView {
    var motion = ""
    var back = false
    var heat: [String: Double] = [:]
    var plates: [Double] = []
    var lineY: Double = 300
    var footY: Double = 580
    var scale: Double = 187

    private var engine: LifterEngine?
    private var loading = false

    override var isLoaded: Bool { engine != nil }

    private var placed: LifterLayout {
        LifterLayout(size: bounds.size, lineY: lineY, footY: footY, scale: scale)
    }

    func propsReady() {
        guard let engine else { load(); return }
        let move = !still && playing
        engine.layout = placed
        engine.setMotion(motion, animated: move)
        engine.setSide(back: back, animated: move)
        engine.setHeat(heat, animated: move)
        engine.setPlates(plates, animated: move)
        if still || !playing { redraw() }
    }

    override func sized() {
        if engine == nil { load() } else { engine?.layout = placed; if still || !playing { redraw() } }
    }

    override func advance(_ step: Float) {
        engine?.update(step)
        sceneView.setNeedsDisplay()
    }

    override func redraw() {
        guard let engine else { return }
        if still { engine.update(0, still: true) }
        sceneView.setNeedsDisplay()
    }

    private func load() {
        guard !loading, bounds.height > 0 else { return }
        loading = true
        guard let device else { onFail([:]); return }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let made = LifterEngine(device: device)
            DispatchQueue.main.async {
                guard let self else { return }
                guard let made else { self.onFail([:]); return }
                made.layout = self.placed
                made.setMotion(self.motion, animated: false)
                made.setSide(back: self.back, animated: false)
                made.setHeat(self.heat, animated: false)
                made.setPlates(self.plates, animated: false)
                made.update(0, still: self.still)
                // What was just set has to land before the scene is handed over, or parts of it are lost.
                SCNTransaction.flush()
                // Shaders and the body go to the graphics chip first, so the first rep does not stutter.
                self.sceneView.prepare([made.scene as Any]) { _ in
                    DispatchQueue.main.async { self.engine = made; made.resend(); self.appear(made.scene, camera: made.camera); self.redraw() }
                }
            }
        }
    }
}
