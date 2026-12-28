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

    /// Each option: ["title": ..., "subtitle": ... (optional)]. With "section", options under the
    /// same heading are grouped, and each group ticks its own one ("on": "1").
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
        var groups: [(title: String, actions: [UIMenuElement])] = []
        for (index, option) in options.enumerated() {
            let action = UIAction(title: option["title"] ?? "") { [weak self] _ in
                self?.onMenuSelect(["index": index])
            }
            if let subtitle = option["subtitle"], !subtitle.isEmpty { action.subtitle = subtitle }
            let ticked = option["on"].map { $0 == "1" } ?? (index == selectedIndex)
            action.state = ticked ? .on : .off
            let section = option["section"] ?? ""
            if let last = groups.indices.last, groups[last].title == section {
                groups[last].actions.append(action)
            } else {
                groups.append((section, [action]))
            }
        }
        if groups.count == 1 && groups[0].title.isEmpty {
            button.menu = UIMenu(options: .singleSelection, children: groups[0].actions)
        } else {
            button.menu = UIMenu(children: groups.map {
                UIMenu(title: $0.title, options: [.displayInline, .singleSelection], children: $0.actions)
            })
        }
    }
}
