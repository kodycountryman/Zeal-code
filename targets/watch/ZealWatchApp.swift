import SwiftUI
import WatchKit

// ─────────────────────────────────────────────────────────────────
// Zeal+ on Apple Watch.
//
//   Link/     what goes between the iPhone and the watch, and what is saved
//   Session/  a workout, a run, heart rate and Health, counting reps
//   Views/    the screens, as on the artboards ("Edge")
//
// docs/APPLE-WATCH.md has the whole picture.
// ─────────────────────────────────────────────────────────────────

@main
struct ZealWatchApp: App {
    @StateObject private var model: WatchModel

    init() {
        #if DEBUG
        _model = StateObject(wrappedValue: WatchModel(store: Demo.isOn ? Demo.store : .shared))
        #else
        _model = StateObject(wrappedValue: WatchModel(store: .shared))
        #endif
    }

    var body: some Scene {
        WindowGroup {
            Root()
                .environmentObject(model)
                .environmentObject(model.store)
                .task {
                    #if DEBUG
                    if Demo.start(model) { return }
                    #endif
                    await model.open()
                }
        }
    }
}

/// The ring goes round the corners, where watchOS keeps the time. With something in the top right, watchOS moves the
/// time to the middle itself, so a clear spot goes there.
struct CenteredTime<Content: View>: View {
    var on = true
    @ViewBuilder var content: Content

    var body: some View {
        NavigationStack {
            content.toolbar {
                if on { ToolbarItem(placement: .topBarTrailing) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) } }
            }
        }
    }
}

struct Root: View {
    @EnvironmentObject private var model: WatchModel
    @EnvironmentObject private var store: WatchStore

    var body: some View {
        Group {
            switch model.showing {
            case .today: today
            case .askHealth: AskHealth()
            case .lift, .liftDone:
                if let lift = model.lift {
                    CenteredTime { if model.showing == .liftDone { LiftDone(session: lift) } else { LiftScreen(session: lift) } }
                } else { today }
            case .run:
                if let run = model.run { RunScreen(session: run) } else { today }
            }
        }
        .environment(\.accent, store.plan.flatMap { Color(hexText: $0.accentHex) } ?? Color(hex: 0x89BFFF))
        .onChange(of: store.plan) { _, plan in if let plan { model.planChanged(plan) } }
    }

    private var today: some View {
        NavigationStack(path: $model.path) {
            TodayScreen()
                .navigationDestination(for: WatchModel.Ready.self) { page in
                    switch page {
                    case .lift: LiftReady()
                    case .run: RunReady()
                    }
                }
        }
    }
}
