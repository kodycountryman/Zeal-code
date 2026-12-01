import ExpoModulesCore
import UIKit

// ─────────────────────────────────────────────────────────────────
// ZealSliderView — a real UISlider (the system slider, with the iOS 26+
// look), optionally stepped. Reports each value change and the end of a drag.
// ─────────────────────────────────────────────────────────────────

final class ZealSliderView: ExpoView {

    let onSliderChange = EventDispatcher()
    let onSliderEnd = EventDispatcher()

    // The value can arrive before the range; re-apply it whenever the range changes,
    // or it stays clamped to the default 0...1.
    var minimumValue: Double = 0 {
        didSet { slider.minimumValue = Float(minimumValue); reapplyValue() }
    }
    var maximumValue: Double = 1 {
        didSet { slider.maximumValue = Float(maximumValue); reapplyValue() }
    }
    var step: Double = 0
    var value: Double = 0 {
        didSet {
            // Don't fight the user's finger: only push values in when idle.
            if !slider.isTracking { slider.setValue(Float(value), animated: false) }
        }
    }
    var minimumTrackHex: String? { didSet { slider.minimumTrackTintColor = minimumTrackHex.map(UIColor.init(zealSliderHex:)) } }
    var maximumTrackHex: String? { didSet { slider.maximumTrackTintColor = maximumTrackHex.map(UIColor.init(zealSliderHex:)) } }

    private let slider = UISlider()
    private let haptics = UISelectionFeedbackGenerator()
    private var lastEmitted: Float?

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        slider.addTarget(self, action: #selector(valueChanged), for: .valueChanged)
        slider.addTarget(self, action: #selector(dragEnded), for: [.touchUpInside, .touchUpOutside, .touchCancel])
        addSubview(slider)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        slider.frame = bounds
    }

    private func reapplyValue() {
        if !slider.isTracking { slider.setValue(Float(value), animated: false) }
    }

    @objc private func valueChanged() {
        var current = slider.value
        if step > 0 {
            let steps = ((Double(current) - minimumValue) / step).rounded()
            current = Float(minimumValue + steps * step)
            slider.setValue(current, animated: false)
        }
        guard current != lastEmitted else { return }
        lastEmitted = current
        haptics.selectionChanged()
        onSliderChange(["value": Double(current)])
    }

    @objc private func dragEnded() {
        onSliderEnd(["value": Double(slider.value)])
    }
}

private extension UIColor {
    convenience init(zealSliderHex hex: String) {
        var value = hex.trimmingCharacters(in: .whitespaces)
        if value.hasPrefix("#") { value.removeFirst() }
        var rgb: UInt64 = 0
        guard value.count >= 6, Scanner(string: String(value.prefix(6))).scanHexInt64(&rgb) else {
            self.init(white: 0.5, alpha: 1)
            return
        }
        self.init(
            red: CGFloat((rgb >> 16) & 0xFF) / 255,
            green: CGFloat((rgb >> 8) & 0xFF) / 255,
            blue: CGFloat(rgb & 0xFF) / 255,
            alpha: 1
        )
    }
}
