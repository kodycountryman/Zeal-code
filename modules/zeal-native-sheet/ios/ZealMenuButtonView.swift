import ExpoModulesCore
import UIKit

// ─────────────────────────────────────────────────────────────────
// ZealMenuButtonView — an invisible UIButton laid over a list row's value.
// A tap opens the system pop-up menu (the one Apple's Settings and Calendar
// rows use), with a checkmark on the current choice. The row's text is drawn
// by React Native underneath.
// ─────────────────────────────────────────────────────────────────

final class ZealMenuButtonView: ExpoView {

    let onMenuSelect = EventDispatcher()

    /// Each option: ["title": ..., "subtitle": ... (optional)].
    var options: [[String: String]] = [] {
        didSet { if oldValue != options { rebuild() } }
    }
    var selectedIndex: Int = 0 {
        didSet { if oldValue != selectedIndex { rebuild() } }
    }
    var label: String = "" {
        didSet { button.accessibilityLabel = label }
    }

    private let button = UIButton(type: .custom)

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        backgroundColor = .clear
        button.showsMenuAsPrimaryAction = true
        addSubview(button)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        button.frame = bounds
    }

    private func rebuild() {
        let actions = options.enumerated().map { index, option -> UIAction in
            let action = UIAction(title: option["title"] ?? "") { [weak self] _ in
                self?.onMenuSelect(["index": index])
            }
            if let subtitle = option["subtitle"], !subtitle.isEmpty { action.subtitle = subtitle }
            action.state = index == selectedIndex ? .on : .off
            return action
        }
        button.menu = UIMenu(options: .singleSelection, children: actions)
    }
}
