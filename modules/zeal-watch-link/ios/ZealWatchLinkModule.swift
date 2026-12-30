import ExpoModulesCore

/// The link has to be listening as soon as the app launches, also when iOS wakes it in the background for the watch.
public class ZealWatchLinkAppDelegate: ExpoAppDelegateSubscriber {
    public func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        WatchLink.shared.start()
        return true
    }
}

/// WatchLink for TypeScript (src/index.ts).
public class ZealWatchLinkModule: Module {
    private var observers: [NSObjectProtocol] = []

    public func definition() -> ModuleDefinition {
        Name("ZealWatchLink")

        Events("onLogs", "onStatus")

        OnStartObserving {
            WatchLink.shared.start()
            guard self.observers.isEmpty else { return }
            let center = NotificationCenter.default
            self.observers = [
                center.addObserver(forName: WatchLink.logsArrived, object: nil, queue: .main) { [weak self] _ in
                    self?.sendEvent("onLogs", [:])
                },
                center.addObserver(forName: WatchLink.statusChanged, object: nil, queue: .main) { [weak self] _ in
                    self?.sendEvent("onStatus", WatchLink.shared.status)
                },
            ]
        }

        OnStopObserving {
            self.observers.forEach { NotificationCenter.default.removeObserver($0) }
            self.observers = []
        }

        Function("status") { () -> [String: Bool] in WatchLink.shared.status }
        Function("publish") { (plan: String) in WatchLink.shared.publish(plan) }
        Function("inbox") { () -> String in WatchLink.shared.inboxText() }
        Function("drop") { (ids: [String]) in WatchLink.shared.drop(ids) }
    }
}
