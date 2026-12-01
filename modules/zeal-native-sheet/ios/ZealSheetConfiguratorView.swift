import ExpoModulesCore
import UIKit

// ─────────────────────────────────────────────────────────────────
// ZealSheetConfiguratorView — finds the view controller presenting it
// (via the responder chain, so stacked sheets each configure their own
// sheet) and applies detents and grabber visibility to its
// UISheetPresentationController. It runs when the view joins the window,
// which happens before the presentation animation lays out, so the sheet
// opens at the right height instead of jumping from full height.
// ─────────────────────────────────────────────────────────────────

final class ZealSheetConfiguratorView: ExpoView {

    var detents: [String] = ["large"] { didSet { applyConfiguration() } }
    var grabberVisible: Bool = true { didSet { applyConfiguration() } }
    var transparentBackground: Bool = false { didSet { applyConfiguration() } }

    required init(appContext: AppContext? = nil) {
        super.init(appContext: appContext)
        isUserInteractionEnabled = false
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        applyConfiguration()
    }

    private var presentedController: UIViewController? {
        var responder: UIResponder? = self
        while let current = responder {
            if let controller = current as? UIViewController,
               controller.sheetPresentationController != nil {
                return controller
            }
            responder = current.next
        }
        return nil
    }

    private func sheetDetents() -> [UISheetPresentationController.Detent] {
        let resolved: [UISheetPresentationController.Detent] = detents.compactMap { value in
            switch value {
            case "medium":
                return .medium()
            case "large":
                return .large()
            default:
                guard let height = Double(value), height > 0 else { return nil }
                return .custom(identifier: .init("zeal.height.\(Int(height))")) { context in
                    min(CGFloat(height), context.maximumDetentValue)
                }
            }
        }
        return resolved.isEmpty ? [.large()] : resolved
    }

    private func applyConfiguration() {
        guard window != nil,
              let controller = presentedController,
              let sheet = controller.sheetPresentationController else { return }
        // Changing detents while the sheet is closing fights the dismiss animation.
        guard !controller.isBeingDismissed else { return }

        let newDetents = sheetDetents()
        let detentsChanged = sheet.detents.map(\.identifier) != newDetents.map(\.identifier)

        let update = {
            sheet.detents = newDetents
            // Content-fit detents have a height-based identifier, so when the
            // content is measured the previously selected detent no longer
            // exists. Select the first of the new detents or UIKit keeps the old height.
            if let selected = sheet.selectedDetentIdentifier,
               !newDetents.contains(where: { $0.identifier == selected }) {
                sheet.selectedDetentIdentifier = newDetents.first?.identifier
            }
            sheet.prefersGrabberVisible = self.grabberVisible
            sheet.prefersScrollingExpandsWhenScrolledToEdge = true
            if #available(iOS 16.0, *), detentsChanged {
                sheet.invalidateDetents()
            }
        }

        // Animate only when the sheet is already on screen (e.g. content
        // height changed); during presentation apply immediately.
        if controller.isBeingPresented || !detentsChanged {
            update()
        } else {
            sheet.animateChanges(update)
        }

        if transparentBackground {
            controller.view.backgroundColor = .clear
        }
    }
}
