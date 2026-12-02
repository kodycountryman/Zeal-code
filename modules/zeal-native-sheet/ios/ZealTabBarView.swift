import ExpoModulesCore
import UIKit

// ─────────────────────────────────────────────────────────────────
// ZealTabBarView — the bottom bar, laid out like the iOS Photos app: a glass
// pill with the tabs pinned to the leading edge and a separate round glass
// "+" pinned to the trailing edge, both on one row.
//
// iOS 26+: real Liquid Glass (UIGlassEffect for the pill, prominentGlass
// UIButton configuration for the "+"). Earlier: a system blur and a filled
// button. Tapping the "+" opens a native UIMenu (pull-down) of quick actions.
//
// The view fills the width of its row and takes its height from the row; the
// pill and the circle are as tall as the row.
// ─────────────────────────────────────────────────────────────────

final class ZealTabBarView: ExpoView {

    let onSelectTab = EventDispatcher()
    let onSelectAction = EventDispatcher()

    /// Each tab: ["key", "title", "symbol", "selectedSymbol"].
    var tabs: [[String: String]] = [] { didSet { if oldValue != tabs { rebuildTabs() } } }
    var selectedKey: String = "" { didSet { updateSelection(animated: true) } }
    /// Each action: ["key", "title", "symbol"].
    var actions: [[String: String]] = [] { didSet { if oldValue != actions { rebuildMenu() } } }
    var tintHex: String = "#f87116" { didSet { applyColors() } }
    /// Color of the "+" button (always the brand orange; the tab tint follows the style accent).
    var plusTintHex: String = "#f87116" { didSet { applyColors() } }
    /// Hides the "+" so JS can draw a different round action in its place (the Run tab).
    var plusHidden: Bool = false { didSet { plusButton.isHidden = plusHidden } }

    private let horizontalInset: CGFloat = 20
    private let itemWidth: CGFloat = 82
    private let pillPadding: CGFloat = 4

    private let pill = UIVisualEffectView()
    /// A frosted blur sitting under the glass so content scrolling behind the bar is
    /// blurred, not just tinted (the glass alone lets list text ghost through).
    private let frost = UIVisualEffectView(effect: UIBlurEffect(style: .systemThinMaterial))
    private let selectionBubble = UIView()
    private var tabButtons: [(key: String, button: UIButton)] = []
    private let plusButton = UIButton(type: .system)
    private let haptics = UISelectionFeedbackGenerator()

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        backgroundColor = .clear

        if #available(iOS 26.0, *) {
            let glass = UIGlassEffect()
            glass.tintColor = UIColor.systemBackground.withAlphaComponent(0.28)
            pill.effect = glass
        } else {
            pill.effect = UIBlurEffect(style: .systemMaterial)
        }
        selectionBubble.backgroundColor = UIColor.label.withAlphaComponent(0.12)
        pill.contentView.addSubview(selectionBubble)
        addSubview(frost)
        addSubview(pill)

        plusButton.showsMenuAsPrimaryAction = true
        plusButton.accessibilityLabel = "Quick Actions"
        addSubview(plusButton)
        applyColors()
    }

    // MARK: Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        let height = bounds.height
        let pillWidth = CGFloat(tabButtons.count) * itemWidth + pillPadding * 2

        // With no tabs (the "+"-only configuration) the pill is hidden entirely.
        pill.isHidden = tabButtons.isEmpty
        frost.isHidden = tabButtons.isEmpty
        frost.frame = CGRect(x: horizontalInset, y: 0, width: pillWidth, height: height)
        frost.layer.cornerRadius = height / 2
        frost.layer.cornerCurve = .continuous
        frost.clipsToBounds = true
        pill.frame = CGRect(x: horizontalInset, y: 0, width: pillWidth, height: height)
        pill.layer.cornerRadius = height / 2
        pill.layer.cornerCurve = .continuous
        pill.clipsToBounds = true

        for (index, entry) in tabButtons.enumerated() {
            entry.button.frame = CGRect(
                x: pillPadding + CGFloat(index) * itemWidth,
                y: pillPadding,
                width: itemWidth,
                height: height - pillPadding * 2
            )
        }
        updateSelection(animated: false)

        plusButton.frame = CGRect(
            x: bounds.width - horizontalInset - height,
            y: 0,
            width: height,
            height: height
        )
    }

    // MARK: Tabs

    private func rebuildTabs() {
        tabButtons.forEach { $0.button.removeFromSuperview() }
        tabButtons = tabs.compactMap { tab in
            guard let key = tab["key"], let title = tab["title"] else { return nil }
            let button = UIButton(type: .system)
            button.accessibilityLabel = tab["accessibilityTitle"] ?? title
            button.addAction(UIAction { [weak self] _ in
                guard let self else { return }
                if self.selectedKey != key { self.haptics.selectionChanged() }
                self.onSelectTab(["key": key])
            }, for: .touchUpInside)
            pill.contentView.addSubview(button)
            return (key, button)
        }
        applyColors()
        setNeedsLayout()
    }

    private func updateSelection(animated: Bool) {
        guard let index = tabButtons.firstIndex(where: { $0.key == selectedKey }) else {
            selectionBubble.alpha = 0
            applyColors()
            return
        }
        selectionBubble.alpha = 1
        let target = tabButtons[index].button.frame
        selectionBubble.layer.cornerRadius = target.height / 2
        selectionBubble.layer.cornerCurve = .continuous
        let move = { self.selectionBubble.frame = target }
        if animated, selectionBubble.frame != .zero {
            UIView.animate(withDuration: 0.4, delay: 0, usingSpringWithDamping: 0.82,
                           initialSpringVelocity: 0, options: [.allowUserInteraction]) { move() }
        } else {
            move()
        }
        applyColors()
    }

    // MARK: Colors

    private func applyColors() {
        let tint = UIColor(zealHex: tintHex)

        for (index, entry) in tabButtons.enumerated() {
            let isSelected = entry.key == selectedKey
            let tab = tabs.indices.contains(index) ? tabs[index] : [:]
            let symbolName = isSelected ? (tab["selectedSymbol"] ?? tab["symbol"]) : tab["symbol"]

            var configuration = UIButton.Configuration.plain()
            configuration.image = symbolName.flatMap {
                UIImage(systemName: $0, withConfiguration: UIImage.SymbolConfiguration(pointSize: 21, weight: .bold))
            }
            configuration.contentInsets = NSDirectionalEdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0)
            configuration.baseForegroundColor = isSelected ? tint : UIColor.label.withAlphaComponent(0.78)
            entry.button.configuration = configuration
        }

        var plus: UIButton.Configuration
        if #available(iOS 26.0, *) {
            plus = .prominentGlass()
        } else {
            plus = .filled()
        }
        plus.cornerStyle = .capsule
        plus.image = UIImage(
            systemName: "plus",
            withConfiguration: UIImage.SymbolConfiguration(pointSize: 24, weight: .bold)
        )
        plus.baseBackgroundColor = UIColor(zealHex: plusTintHex)
        plus.baseForegroundColor = .white
        plus.contentInsets = .zero
        plusButton.configuration = plus
    }

    // MARK: Menu

    private func rebuildMenu() {
        let menuActions = actions.compactMap { item -> UIAction? in
            guard let key = item["key"], let title = item["title"] else { return nil }
            let image = item["symbol"].flatMap { UIImage(systemName: $0, withConfiguration: UIImage.SymbolConfiguration(weight: .bold)) }
            return UIAction(title: title, image: image) { [weak self] _ in
                self?.onSelectAction(["key": key])
            }
        }
        plusButton.menu = UIMenu(children: menuActions)
    }
}

private extension UIColor {
    /// "#RRGGBB" -> UIColor; falls back to the brand orange on malformed input.
    convenience init(zealHex hex: String) {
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
