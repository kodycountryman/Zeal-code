import ExpoModulesCore
import SceneKit
import UIKit

// ─────────────────────────────────────────────────────────────────
// Home's ridges and the Run road, as views. The city is built away from
// the main thread; after that only the lines change.
// ─────────────────────────────────────────────────────────────────

struct RidgeDayRecord: Record {
    @Field var effort: Double = 0
    @Field var ahead: Bool = false
}

final class ZealRidgesView: FunSceneView {
    var data = RidgeData()
    var lineY: Double = 300
    private var engine: RidgesEngine?
    private var loading = false
    private var drawn: (RidgeData, CGSize, Double)?

    override var isLoaded: Bool { engine != nil }
    func propsReady() { sized() }

    override func sized() {
        guard bounds.height > 0, !data.weeks.isEmpty else { return }
        guard let engine else { load(); return }
        if let d = drawn, d.0 == data, d.1 == bounds.size, d.2 == lineY { return }
        drawn = (data, bounds.size, lineY)
        engine.build(data, size: bounds.size, lineY: Float(lineY))
        redraw()
    }

    override func advance(_ step: Float) { engine?.update(step); sceneView.setNeedsDisplay() }
    override func redraw() { engine?.update(0); sceneView.setNeedsDisplay() }

    private func load() {
        guard !loading else { return }
        loading = true
        guard device != nil else { onFail([:]); return }
        let want = (data, bounds.size, lineY)
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            let made = RidgesEngine()
            made.build(want.0, size: want.1, lineY: Float(want.2))
            made.update(0)
            DispatchQueue.main.async {
                guard let self else { return }
                self.sceneView.prepare([made.scene as Any]) { _ in
                    DispatchQueue.main.async {
                        self.engine = made
                        self.drawn = want
                        self.appear(made.scene, camera: made.camera)
                        self.sized()
                        self.redraw()
                    }
                }
            }
        }
    }
}

struct RoadMarkRecord: Record {
    @Field var at: Double = 0
    @Field var title: String = ""
    @Field var text: String = ""
    @Field var kind: String = "stop"
}

/// The road. `live` follows a run; otherwise it is the week.
final class ZealRoadView: FunSceneView {
    var live = false
    var lineY: Double = 300
    var done: Double = 0
    var marks: [RoadMark] = []
    var route: [Double] = []
    var heat: [Double] = []
    var ahead: [Double] = []
    /// Metres to go, or below zero when the run has no end.
    var left: Double = -1
    /// Paused: the city goes dark.
    var dark = false { didSet { if dark != oldValue { UIView.animate(withDuration: 0.6) { self.sceneView.alpha = self.shownAlpha } } } }
    /// Labels stay out of these: the top bar and the numbers.
    var clearTop: Double = 0
    var clearBottom: Double = 0

    private var engine: RoadEngine?
    private var loading = false
    private var labels: [RoadLabel] = []
    private var drawn: (Double, [RoadMark], Double, CGSize)?

    private var shownAlpha: CGFloat { dark ? 0.38 : 1 }
    override var isLoaded: Bool { engine != nil }
    override var restAlpha: CGFloat { shownAlpha }

    func propsReady() {
        guard engine != nil else { load(); return }
        show()
    }

    override func sized() { propsReady() }

    private func pairs(_ v: [Double]) -> [SIMD2<Float>] {
        stride(from: 0, to: v.count - 1, by: 2).map { SIMD2(Float(v[$0]), Float(v[$0 + 1])) }
    }

    private func fill(_ e: RoadEngine, size: CGSize) {
        if live {
            e.setRun(size: size, route: pairs(route), heat: heat.map { Float($0) }, left: left < 0 ? nil : Float(left), ahead: pairs(ahead), marks: marks)
        } else {
            e.buildWeek(size: size, lineY: Float(lineY), done: Float(done), marks: marks)
        }
    }

    private func show() {
        guard let engine, bounds.height > 0 else { return }
        // The week only changes when a run is saved, but React sends it again with every tap on the page.
        let week = (done, marks, lineY, bounds.size)
        let same = drawn.map { $0.0 == week.0 && $0.1 == week.1 && $0.2 == week.2 && $0.3 == week.3 } ?? false
        if live || !same { fill(engine, size: bounds.size) }
        drawn = live ? nil : week
        name()
        if still || !playing { redraw() }
    }

    override func advance(_ step: Float) {
        engine?.update(step)
        place()
        sceneView.setNeedsDisplay()
    }

    override func redraw() {
        engine?.update(0, still: true)
        place()
        sceneView.setNeedsDisplay()
    }

    private func name() {
        guard let engine else { return }
        let want = engine.spots.map { $0.mark }
        if labels.map({ $0.mark }) == want { return }
        labels.forEach { $0.removeFromSuperview() }
        labels = want.map { RoadLabel($0) }
        labels.forEach { addSubview($0) }
        place()
    }

    private func place() {
        guard let engine else { return }
        for (label, spot) in zip(labels, engine.spots) {
            let beam: Float = spot.mark.kind == "stop" ? 0 : spot.mark.kind == "finish" ? 0.42 : 0.5
            guard let p = engine.point(spot.at, up: beam) else { label.isHidden = true; continue }
            let size = label.bounds.size
            var x = p.x + 12
            if x + size.width > bounds.width - 12 { x = p.x - 12 - size.width }
            let y = spot.mark.kind == "stop" ? p.y - size.height - 10 : p.y - size.height / 2
            label.frame.origin = CGPoint(x: x, y: y)
            label.isHidden = x < 8 || y < clearTop || y + size.height > bounds.height - clearBottom
        }
    }

    private func load() {
        guard !loading, bounds.height > 0 else { return }
        loading = true
        guard device != nil else { onFail([:]); return }
        let size = bounds.size
        // The week's city is one big piece, so it is built aside. A run's city comes up block by block anyway.
        if live {
            let e = RoadEngine()
            fill(e, size: size)
            e.update(0, still: true)
            start(e)
        } else {
            let made = (done, marks, lineY)
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                let e = RoadEngine()
                e.buildWeek(size: size, lineY: Float(made.2), done: Float(made.0), marks: made.1)
                e.update(0)
                DispatchQueue.main.async { self?.start(e) }
            }
        }
    }

    private func start(_ e: RoadEngine) {
        sceneView.prepare([e.scene as Any]) { [weak self] _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.engine = e
                self.appear(e.scene, camera: e.camera)
                self.show()
                self.redraw()
            }
        }
    }
}

/// "Mile 1, 10:34" beside its beam.
private final class RoadLabel: UIView {
    let mark: RoadMark

    init(_ mark: RoadMark) {
        self.mark = mark
        super.init(frame: .zero)
        isUserInteractionEnabled = false
        isAccessibilityElement = true
        accessibilityLabel = [mark.title, mark.text].filter { !$0.isEmpty }.joined(separator: ", ")
        backgroundColor = UIColor(red: 0.035, green: 0.045, blue: 0.09, alpha: 0.82)
        layer.cornerRadius = 10
        layer.cornerCurve = .continuous
        layer.borderWidth = 1 / UIScreen.main.scale
        layer.borderColor = UIColor(red: 0.725, green: 0.816, blue: 1, alpha: 0.22).cgColor
        var y: CGFloat = 6, wide: CGFloat = 0
        for (i, t) in [mark.title, mark.text].enumerated() where !t.isEmpty {
            let l = UILabel()
            l.text = t
            l.font = UIFont(name: i == 0 ? "Outfit_700Bold" : "Outfit_500Medium", size: 13) ?? .systemFont(ofSize: 13, weight: i == 0 ? .bold : .medium)
            l.textColor = i == 0 ? UIColor(red: 0.957, green: 0.969, blue: 1, alpha: 1) : UIColor(red: 0.663, green: 0.706, blue: 0.8, alpha: 1)
            l.sizeToFit()
            l.frame.origin = CGPoint(x: 10, y: y)
            y += l.bounds.height
            wide = max(wide, l.bounds.width)
            addSubview(l)
        }
        bounds = CGRect(x: 0, y: 0, width: wide + 20, height: y + 6)
    }

    required init?(coder: NSCoder) { nil }
}
