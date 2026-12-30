import ExpoModulesCore
import UIKit

// ─────────────────────────────────────────────────────────────────
// ZealGlassButtonView — a real UIButton for the app's buttons.
//   kind "primary":   iOS 26+ prominentGlass() tinted with `tint`; earlier a filled button
//   kind "secondary": iOS 26+ glass(); earlier a gray button
//   kind "tertiary":  glass() with `tint` text; earlier a tinted button
// Title and/or SF Symbol; capsule shape (a circle when it's icon-only and
// the JS side gives it equal width and height).
//
// The button reports its natural size through onSize so React Native can lay
// it out hugging its content; callers that stretch it simply ignore that.
// ─────────────────────────────────────────────────────────────────

final class ZealGlassButtonView: ExpoView {

    let onButtonPress = EventDispatcher()
    let onSize = EventDispatcher()

    var title: String? { didSet { apply() } }
    var symbol: String? { didSet { apply() } }
    var kind: String = "primary" { didSet { apply() } }
    var tintHex: String = "#f87116" { didSet { apply() } }
    /// Words and symbol of a primary button: dark on a theme whose button is light. White when unset.
    var inkHex: String? { didSet { apply() } }
    /// Colors only the symbol (the title keeps the button's own foreground color).
    var iconTintHex: String? { didSet { apply() } }
    var destructive: Bool = false { didSet { apply() } }
    var sizeName: String = "medium" { didSet { apply() } }
    var loading: Bool = false { didSet { apply() } }
    var disabled: Bool = false { didSet { apply() } }

    /// What VoiceOver says. Without it an icon button would read out its symbol's name.
    var spokenLabel: String? { didSet { apply() } }

    private let button = UIButton(type: .system)
    private var lastReported: CGSize = .zero

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        button.addAction(UIAction { [weak self] _ in self?.onButtonPress([:]) }, for: .touchUpInside)
        addSubview(button)
        apply()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        button.frame = bounds
    }

    private func apply() {
        let tint = destructive ? UIColor.systemRed : UIColor(zealHex: tintHex)
        let ink = inkHex.map { UIColor(zealHex: $0) } ?? .white
        var configuration: UIButton.Configuration

        if #available(iOS 26.0, *) {
            switch kind {
            case "primary":
                configuration = .prominentGlass()
                configuration.baseBackgroundColor = tint
                configuration.baseForegroundColor = ink
            case "tertiary":
                configuration = .glass()
                configuration.baseForegroundColor = tint
            default:
                configuration = .glass()
                if destructive { configuration.baseForegroundColor = tint }
            }
        } else {
            switch kind {
            case "primary":
                configuration = .filled()
                configuration.baseBackgroundColor = tint
                configuration.baseForegroundColor = ink
            case "tertiary":
                configuration = .tinted()
                configuration.baseForegroundColor = tint
                configuration.baseBackgroundColor = tint
            default:
                configuration = .gray()
                if destructive { configuration.baseForegroundColor = tint }
            }
        }

        configuration.cornerStyle = .capsule
        switch sizeName {
        case "small": configuration.buttonSize = .small
        case "large": configuration.buttonSize = .large
        default: configuration.buttonSize = .medium
        }
        configuration.title = title
        configuration.titleLineBreakMode = .byTruncatingTail
        configuration.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { attributes in
            var attributes = attributes
            attributes.font = UIFont.boldSystemFont(ofSize: attributes.font?.pointSize ?? 17)
            return attributes
        }
        if let symbol {
            let pointSize: CGFloat = sizeName == "small" ? 13 : (sizeName == "large" ? 19 : 16)
            var symbolImage = UIImage(
                systemName: symbol,
                withConfiguration: UIImage.SymbolConfiguration(pointSize: pointSize, weight: .bold)
            )
            // A pre-tinted original image keeps its own color under glass and vibrancy.
            if let iconTintHex {
                symbolImage = symbolImage?.withTintColor(UIColor(zealHex: iconTintHex), renderingMode: .alwaysOriginal)
            }
            configuration.image = symbolImage
            configuration.imagePadding = 6
        } else {
            configuration.image = nil
        }
        configuration.showsActivityIndicator = loading
        if title == nil && symbol != nil {
            // Icon-only buttons are sized by the caller; don't pad the glyph off-center.
            configuration.contentInsets = .zero
        } else {
            // Tighter than the system default so labels fit in narrow slots (e.g. a third of a row).
            var insets = configuration.contentInsets
            insets.leading = min(insets.leading, 12)
            insets.trailing = min(insets.trailing, 12)
            configuration.contentInsets = insets
        }

        button.configuration = configuration
        // Shrink the label a little to fit a narrow slot rather than truncating it.
        button.titleLabel?.adjustsFontSizeToFitWidth = true
        button.titleLabel?.minimumScaleFactor = 0.7
        button.titleLabel?.lineBreakMode = .byTruncatingTail
        button.isEnabled = !disabled
        button.accessibilityLabel = spokenLabel ?? title ?? symbol

        reportSize()
    }

    private func reportSize() {
        let fit = button.sizeThatFits(CGSize(width: CGFloat.greatestFiniteMagnitude,
                                             height: CGFloat.greatestFiniteMagnitude))
        guard fit != lastReported, fit.width > 0, fit.height > 0 else { return }
        lastReported = fit
        onSize(["width": Double(fit.width), "height": Double(fit.height)])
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
