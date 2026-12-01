import ExpoModulesCore
import UIKit

// ─────────────────────────────────────────────────────────────────
// ZealSegmentedControlView — the Workout | Run toggle, now Apple's own
// UISegmentedControl. On iOS 26+ the system draws it as Liquid Glass with a
// selection bubble you can press, hold and drag between segments, with the
// system's lift and haptics. Each segment shows an SF Symbol; the selected one
// takes the tint color.
// ─────────────────────────────────────────────────────────────────

final class ZealSegmentedControlView: ExpoView {

    let onSegmentChange = EventDispatcher()

    /// Each item: ["symbol": SF Symbol name, "label": accessibility label].
    var items: [[String: String]] = [] {
        // React passes a new array object on every render; rebuilding the segments then
        // would drop an in-flight drag, so only rebuild when the content changed.
        didSet { if oldValue != items { rebuild() } }
    }
    var selectedIndex: Int = 0 {
        didSet {
            if control.selectedSegmentIndex != selectedIndex { control.selectedSegmentIndex = selectedIndex }
            applyImages()
        }
    }
    var tintHex: String = "#f87116" { didSet { applyImages() } }

    private let control = UISegmentedControl()

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        backgroundColor = .clear
        control.addTarget(self, action: #selector(valueChanged), for: .valueChanged)
        addSubview(control)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        control.frame = bounds
    }

    @objc private func valueChanged() {
        let index = control.selectedSegmentIndex
        guard index != UISegmentedControl.noSegment else { return }
        applyImages()
        onSegmentChange(["index": index])
    }

    private func rebuild() {
        control.removeAllSegments()
        for (index, _) in items.enumerated() {
            control.insertSegment(with: image(at: index, selected: false), at: index, animated: false)
        }
        control.selectedSegmentIndex = selectedIndex
        control.accessibilityLabel = items.compactMap { $0["label"] }.joined(separator: ", ")
        applyImages()
        setNeedsLayout()
    }

    private func image(at index: Int, selected: Bool) -> UIImage {
        let tint = UIColor(zealSegmentHex: tintHex)
        let color = selected ? tint : UIColor.label.withAlphaComponent(0.78)
        let base = UIImage(
            systemName: items[index]["symbol"] ?? "circle",
            withConfiguration: UIImage.SymbolConfiguration(pointSize: 15, weight: .bold)
        ) ?? UIImage()
        // alwaysOriginal so the system keeps our color instead of re-tinting the segment.
        return base.withTintColor(color, renderingMode: .alwaysOriginal)
    }

    private func applyImages() {
        for index in items.indices where index < control.numberOfSegments {
            control.setImage(image(at: index, selected: index == selectedIndex), forSegmentAt: index)
        }
    }
}

private extension UIColor {
    convenience init(zealSegmentHex hex: String) {
        var value = hex.trimmingCharacters(in: .whitespaces)
        if value.hasPrefix("#") { value.removeFirst() }
        var rgb: UInt64 = 0
        guard value.count == 6, Scanner(string: value).scanHexInt64(&rgb) else {
            self.init(red: 0.973, green: 0.443, blue: 0.086, alpha: 1)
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
