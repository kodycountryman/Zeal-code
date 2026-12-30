import ExpoModulesCore
import UIKit

// ─────────────────────────────────────────────────────────────────
// ZealTabBarView — the bottom bar, laid out like the iOS Photos app: Apple's own
// UISegmentedControl (the same control as the Workout | Run toggle, so the system
// draws the Liquid Glass, selection bubble, press shimmer and haptics) with the tabs pinned to the leading edge and a separate round glass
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
    /// Color of the mark on the "+" button: dark on a theme whose button is light.
    var plusInkHex: String = "#ffffff" { didSet { applyColors() } }
    /// Hides the "+" so JS can draw a different round action in its place (the Run tab).
    var plusHidden: Bool = false { didSet { plusButton.isHidden = plusHidden; setNeedsLayout() } }
    /// "plus" or "menu" (two lines: a long one over a shorter one).
    var plusIcon: String = "plus" { didSet { if oldValue != plusIcon { applyColors() } } }
    /// Draws each tab's title under its icon.
    var showTitles: Bool = false { didSet { if oldValue != showTitles { applyColors() } } }

    private let horizontalInset: CGFloat = 20
    private let itemWidth: CGFloat = 82
    private let pillPadding: CGFloat = 4

    private let control = UISegmentedControl()
    /// A plain dark/light wash right behind the system glass (no blur, so the color stays the
    /// same as the glass) to make the pill less see-through.
    /// The pill's own glass: a real blur of what is behind (the segmented control's glass is only a clear lens).
    private let backing = UIVisualEffectView(effect: nil)
    private let plusButton = UIButton(type: .system)
    private let haptics = UISelectionFeedbackGenerator()

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        backgroundColor = .clear

        // Dark selected bubble, like the Workout | Run toggle in the header.
        control.selectedSegmentTintColor = UIColor { trait in
            trait.userInterfaceStyle == .dark ? UIColor.black.withAlphaComponent(0.65) : UIColor.black.withAlphaComponent(0.1)
        }
        if #available(iOS 26.0, *) {
            // Dark smoked glass (like Instagram's bar): still blurs and refracts, content behind stays faint.
            let glass = UIGlassEffect(style: .regular)
            glass.tintColor = UIColor { trait in
                trait.userInterfaceStyle == .dark ? UIColor.black.withAlphaComponent(0.6) : UIColor.white.withAlphaComponent(0.25)
            }
            backing.effect = glass
        } else {
            backing.effect = UIBlurEffect(style: .systemThinMaterial)
        }
        backing.layer.cornerCurve = .continuous
        backing.clipsToBounds = true
        addSubview(backing)
        control.addTarget(self, action: #selector(tabChanged), for: .valueChanged)
        addSubview(control)

        plusButton.showsMenuAsPrimaryAction = true
        plusButton.accessibilityLabel = "Quick Actions"
        addSubview(plusButton)
        applyColors()
    }

    // MARK: Layout

    override func layoutSubviews() {
        super.layoutSubviews()
        let height = bounds.height
        let idealWidth = CGFloat(tabs.count) * itemWidth + pillPadding * 2
        // Reserve the detached action and, while running, the extra End target and gap.
        // RunDockControls uses a 54 pt End target and 12 pt spacing.
        let trailing = height + (plusHidden ? 54 + 12 : 0)
        let available = max(0, bounds.width - 2 * horizontalInset - trailing - 16)
        let width = tabs.count > 2 ? min(idealWidth, available) : idealWidth

        // With no tabs (the "+"-only configuration) the control is hidden entirely.
        control.isHidden = tabs.isEmpty
        control.frame = CGRect(x: horizontalInset, y: 0, width: width, height: height)
        backing.isHidden = tabs.isEmpty
        backing.frame = control.frame
        backing.layer.cornerRadius = height / 2

        plusButton.frame = CGRect(
            x: bounds.width - horizontalInset - height,
            y: 0,
            width: height,
            height: height
        )
    }

    // MARK: Tabs

    @objc private func tabChanged() {
        let index = control.selectedSegmentIndex
        guard index != UISegmentedControl.noSegment, tabs.indices.contains(index), let key = tabs[index]["key"] else { return }
        if selectedKey != key { haptics.selectionChanged() }
        onSelectTab(["key": key])
        applyColors()
    }

    private func rebuildTabs() {
        control.removeAllSegments()
        // Segments share the frame equally, so the control always fills exactly the area the wash sits on.
        control.apportionsSegmentWidthsByContent = false
        for index in tabs.indices {
            control.insertSegment(with: UIImage(), at: index, animated: false)
        }
        control.accessibilityLabel = tabs.compactMap { $0["accessibilityTitle"] ?? $0["title"] }.joined(separator: ", ")
        updateSelection(animated: false)
        setNeedsLayout()
    }

    private func updateSelection(animated: Bool) {
        let index = tabs.firstIndex(where: { $0["key"] == selectedKey }) ?? UISegmentedControl.noSegment
        if control.selectedSegmentIndex != index { control.selectedSegmentIndex = index }
        applyColors()
    }

    // MARK: Colors

    // The titled images are drawn once in a fixed color, so light and dark each need their own.
    override func traitCollectionDidChange(_ previous: UITraitCollection?) {
        super.traitCollectionDidChange(previous)
        if previous?.userInterfaceStyle != traitCollection.userInterfaceStyle { applyColors() }
    }

    private func applyColors() {
        let tint = UIColor(zealHex: tintHex)
        let label = UIColor.label.withAlphaComponent(0.92).resolvedColor(with: traitCollection)
        // The tint is too pale for small text on light glass, so there only the icon takes it.
        let isDark = traitCollection.userInterfaceStyle == .dark

        for index in tabs.indices where index < control.numberOfSegments {
            let isSelected = index == control.selectedSegmentIndex
            let tab = tabs[index]
            let symbolName = isSelected ? (tab["selectedSymbol"] ?? tab["symbol"]) : tab["symbol"]
            let color = isSelected ? tint : label
            let base = symbolName.flatMap {
                $0 == "zeal.dumbbell"
                    ? ZealTabBarView.dumbbellGlyph()
                    : UIImage(systemName: $0, withConfiguration: UIImage.SymbolConfiguration(pointSize: 21, weight: .bold))
            } ?? UIImage()
            let title = tab["accessibilityTitle"] ?? tab["title"] ?? ""
            // alwaysOriginal so the system keeps our color instead of re-tinting the segment.
            let image = showTitles && !title.isEmpty
                ? ZealTabBarView.titled(base, title: title, color: color, titleColor: isDark ? color : label)
                : base.withTintColor(color, renderingMode: .alwaysOriginal)
            image.accessibilityLabel = title
            control.setImage(image, forSegmentAt: index)
        }

        var plus: UIButton.Configuration
        if #available(iOS 26.0, *) {
            plus = .prominentGlass()
        } else {
            plus = .filled()
        }
        plus.cornerStyle = .capsule
        plus.image = plusIcon == "menu"
            ? ZealTabBarView.menuGlyph()
            : UIImage(
                systemName: "plus",
                withConfiguration: UIImage.SymbolConfiguration(pointSize: 24, weight: .bold)
            )
        plus.baseBackgroundColor = UIColor(zealHex: plusTintHex)
        plus.baseForegroundColor = UIColor(zealHex: plusInkHex)
        plus.contentInsets = .zero
        plusButton.configuration = plus
    }

    /// The icon over its title, as one image: a segment shows an image or a text, never both.
    /// Every icon gets the same box, so the titles line up.
    private static func titled(_ icon: UIImage, title: String, color: UIColor, titleColor: UIColor) -> UIImage {
        let text = NSAttributedString(string: title, attributes: [
            .font: UIFont.systemFont(ofSize: 10, weight: .semibold),
            .foregroundColor: titleColor,
        ])
        let textSize = text.size()
        let iconBox: CGFloat = 25
        let gap: CGFloat = 3
        let size = CGSize(width: ceil(max(icon.size.width, textSize.width)), height: iconBox + gap + ceil(textSize.height))
        return UIGraphicsImageRenderer(size: size).image { _ in
            let scale = min(1, iconBox / icon.size.height)
            let drawn = CGSize(width: icon.size.width * scale, height: icon.size.height * scale)
            icon.withTintColor(color, renderingMode: .alwaysOriginal).draw(in: CGRect(
                x: (size.width - drawn.width) / 2, y: (iconBox - drawn.height) / 2, width: drawn.width, height: drawn.height
            ))
            text.draw(at: CGPoint(x: (size.width - textSize.width) / 2, y: iconBox + gap))
        }.withRenderingMode(.alwaysOriginal)
    }

    /// Two rounded lines, long over short, right aligned. Template image so the button tints it.
    private static func menuGlyph() -> UIImage {
        let size = CGSize(width: 26, height: 26)
        let image = UIGraphicsImageRenderer(size: size).image { _ in
            UIColor.black.setFill()
            let thick: CGFloat = 3.4
            UIBezierPath(roundedRect: CGRect(x: 1, y: 7.5, width: 24, height: thick), cornerRadius: thick / 2).fill()
            UIBezierPath(roundedRect: CGRect(x: 10, y: 15, width: 15, height: thick), cornerRadius: thick / 2).fill()
        }
        return image.withRenderingMode(.alwaysTemplate)
    }

    /// The Train tab's dumbbell: chunky, two plates a side, the same shape as
    /// components/icons/TwoPlateDumbbell.tsx. Drawn here because the system symbol
    /// has one plate a side on some iOS versions.
    private static func dumbbellGlyph() -> UIImage {
        let size = CGSize(width: 30, height: 17)
        let scale = size.width / 158
        // x, y, width, height, corner radius on a 158 x 90 grid: cap, plate, handle, plate, cap.
        let bars: [(CGFloat, CGFloat, CGFloat, CGFloat, CGFloat)] = [
            (0, 13, 20, 64, 10), (26, 0, 30, 90, 15),
            (62, 32, 34, 26, 2),
            (102, 0, 30, 90, 15), (138, 13, 20, 64, 10),
        ]
        let image = UIGraphicsImageRenderer(size: size).image { _ in
            UIColor.black.setFill()
            for (x, y, width, height, radius) in bars {
                let rect = CGRect(x: x * scale, y: y * scale, width: width * scale, height: height * scale)
                UIBezierPath(roundedRect: rect, cornerRadius: radius * scale).fill()
            }
        }
        return image.withRenderingMode(.alwaysTemplate)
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
