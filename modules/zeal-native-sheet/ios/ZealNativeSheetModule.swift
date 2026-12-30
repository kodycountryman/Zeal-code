import ExpoModulesCore

// ─────────────────────────────────────────────────────────────────
// Native views for the iOS 27+ interface:
//  • ZealSheetConfigurator: an invisible view placed inside the content of a
//    React Native <Modal presentationStyle="pageSheet"> that configures the
//    UISheetPresentationController presenting it.
//  • ZealTabBarView: the Photos-style bottom bar (tab pill + "+" menu button).
//  • ZealGlassButtonView / ZealSliderView / ZealSegmentedControlView: the system
//    button, slider and segmented control.
//  • ZealMenuButtonView: an invisible button that opens the system pop-up menu.
// ─────────────────────────────────────────────────────────────────

public class ZealNativeSheetModule: Module {
    public func definition() -> ModuleDefinition {
        Name("ZealNativeSheet")

        View(ZealSheetConfiguratorView.self) {
            // Detents: "medium", "large", or a height in points as a numeric string.
            Prop("detents") { (view: ZealSheetConfiguratorView, detents: [String]) in
                view.detents = detents
            }
            Prop("grabberVisible") { (view: ZealSheetConfiguratorView, visible: Bool) in
                view.grabberVisible = visible
            }
            // Lets the system sheet material (Liquid Glass on iOS 26+) show through.
            Prop("transparentBackground") { (view: ZealSheetConfiguratorView, transparent: Bool) in
                view.transparentBackground = transparent
            }
        }

        View(ZealTabBarView.self) {
            Events("onSelectTab", "onSelectAction")
            Prop("tabs") { (view: ZealTabBarView, tabs: [[String: String]]) in
                view.tabs = tabs
            }
            Prop("selectedKey") { (view: ZealTabBarView, key: String) in
                view.selectedKey = key
            }
            Prop("actions") { (view: ZealTabBarView, actions: [[String: String]]) in
                view.actions = actions
            }
            Prop("tint") { (view: ZealTabBarView, hex: String) in
                view.tintHex = hex
            }
            Prop("plusTint") { (view: ZealTabBarView, hex: String) in
                view.plusTintHex = hex
            }
            Prop("plusInk") { (view: ZealTabBarView, hex: String) in
                view.plusInkHex = hex
            }
            Prop("plusHidden") { (view: ZealTabBarView, hidden: Bool) in
                view.plusHidden = hidden
            }
            Prop("plusIcon") { (view: ZealTabBarView, icon: String) in
                view.plusIcon = icon
            }
            Prop("showTitles") { (view: ZealTabBarView, show: Bool) in
                view.showTitles = show
            }
        }

        View(ZealGlassButtonView.self) {
            Events("onButtonPress", "onSize")
            Prop("title") { (view: ZealGlassButtonView, title: String?) in view.title = title }
            Prop("symbol") { (view: ZealGlassButtonView, symbol: String?) in view.symbol = symbol }
            Prop("kind") { (view: ZealGlassButtonView, kind: String) in view.kind = kind }
            Prop("tint") { (view: ZealGlassButtonView, hex: String) in view.tintHex = hex }
            Prop("ink") { (view: ZealGlassButtonView, hex: String?) in view.inkHex = hex }
            Prop("iconTint") { (view: ZealGlassButtonView, hex: String?) in view.iconTintHex = hex }
            Prop("destructive") { (view: ZealGlassButtonView, value: Bool) in view.destructive = value }
            Prop("buttonSize") { (view: ZealGlassButtonView, size: String) in view.sizeName = size }
            Prop("loading") { (view: ZealGlassButtonView, value: Bool) in view.loading = value }
            Prop("disabled") { (view: ZealGlassButtonView, value: Bool) in view.disabled = value }
            Prop("spokenLabel") { (view: ZealGlassButtonView, label: String?) in view.spokenLabel = label }
        }

        View(ZealSliderView.self) {
            Events("onSliderChange", "onSliderEnd")
            Prop("min") { (view: ZealSliderView, value: Double) in view.minimumValue = value }
            Prop("max") { (view: ZealSliderView, value: Double) in view.maximumValue = value }
            Prop("step") { (view: ZealSliderView, value: Double) in view.step = value }
            Prop("value") { (view: ZealSliderView, value: Double) in view.value = value }
            Prop("minTrackColor") { (view: ZealSliderView, hex: String?) in view.minimumTrackHex = hex }
            Prop("maxTrackColor") { (view: ZealSliderView, hex: String?) in view.maximumTrackHex = hex }
        }

        View(ZealSegmentedControlView.self) {
            Events("onSegmentChange")
            Prop("items") { (view: ZealSegmentedControlView, items: [[String: String]]) in view.items = items }
            Prop("selectedIndex") { (view: ZealSegmentedControlView, index: Int) in view.selectedIndex = index }
            Prop("tint") { (view: ZealSegmentedControlView, hex: String) in view.tintHex = hex }
        }

        View(ZealMenuButtonView.self) {
            Events("onMenuSelect")
            Prop("options") { (view: ZealMenuButtonView, options: [[String: String]]) in view.options = options }
            Prop("selectedIndex") { (view: ZealMenuButtonView, index: Int) in view.selectedIndex = index }
            Prop("label") { (view: ZealMenuButtonView, label: String) in view.label = label }
        }
    }
}
