import CoreLocation
import Foundation
import HealthKit

/// The watch's own workout session: heart rate, calories, distance and route, and the one saved workout in Apple Health.
/// It also keeps the app running with the wrist down, which the rest timer and the run need.
///
/// Everything still works without permission or on a watch that refuses: the numbers are then missing, never made up.
@MainActor
final class Recorder: NSObject, ObservableObject {
    @Published private(set) var heart: Double?
    @Published private(set) var heartAverage: Double?
    @Published private(set) var heartMax: Double?
    @Published private(set) var calories: Double?
    @Published private(set) var meters: Double = 0
    @Published private(set) var paused = false
    /// Meters of accuracy, once there is a fix.
    @Published private(set) var fix: Double?

    /// This session will be in Apple Health, so the iPhone must not add its own.
    private(set) var saves = false
    private(set) var route: [CLLocation] = []
    private(set) var climb = 0.0
    private(set) var drop = 0.0

    private let health = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var routeBuilder: HKWorkoutRouteBuilder?
    private var pausedAt: Date?
    private let places = CLLocationManager()
    private var climbFrom: Double?
    private var pretend: Task<Void, Never>?

    private static let share: Set<HKSampleType> = [
        HKObjectType.workoutType(), HKSeriesType.workoutRoute(), HKQuantityType(.activeEnergyBurned), HKQuantityType(.distanceWalkingRunning),
    ]
    private static let read: Set<HKObjectType> = [
        HKQuantityType(.heartRate), HKQuantityType(.activeEnergyBurned), HKQuantityType(.distanceWalkingRunning),
    ]

    /// Health hasn't been asked for yet, so our own screen comes first.
    func needsToAsk() async -> Bool {
        guard HKHealthStore.isHealthDataAvailable() else { return false }
        return (try? await health.statusForAuthorizationRequest(toShare: Self.share, read: Self.read)) == .shouldRequest
    }

    func ask() async {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        try? await health.requestAuthorization(toShare: Self.share, read: Self.read)
    }

    // ── Outside: the fix before a run ─────────────────────────────

    func findPlace() {
        places.delegate = self
        places.desiredAccuracy = kCLLocationAccuracyBest
        places.activityType = .fitness
        if places.authorizationStatus == .notDetermined { places.requestWhenInUseAuthorization() }
        places.startUpdatingLocation()
    }

    func stopLooking() { places.stopUpdatingLocation() }

    var placeRefused: Bool { [.denied, .restricted].contains(places.authorizationStatus) }

    // ── The session ───────────────────────────────────────────────

    func start(_ type: HKWorkoutActivityType, indoor: Bool, at date: Date = Date()) async {
        pretendIfSimulator(running: type == .running)
        let setup = HKWorkoutConfiguration()
        setup.activityType = type
        setup.locationType = indoor ? .indoor : .outdoor
        guard HKHealthStore.isHealthDataAvailable(), let made = try? HKWorkoutSession(healthStore: health, configuration: setup) else { return }
        let live = made.associatedWorkoutBuilder()
        live.dataSource = HKLiveWorkoutDataSource(healthStore: health, workoutConfiguration: setup)
        made.delegate = self
        live.delegate = self
        session = made
        builder = live
        made.startActivity(with: date)
        do { try await live.beginCollection(at: date) } catch { return }
        saves = health.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized
        if !indoor {
            routeBuilder = HKWorkoutRouteBuilder(healthStore: health, device: nil)
            route = []
            places.allowsBackgroundLocationUpdates = true
            findPlace()
        }
    }

    /// The app was closed in the middle: watchOS still holds the session.
    func recover() async -> Bool {
        guard let found = try? await health.recoverActiveWorkoutSession() else { return false }
        let live = found.associatedWorkoutBuilder()
        live.dataSource = HKLiveWorkoutDataSource(healthStore: health, workoutConfiguration: found.workoutConfiguration)
        found.delegate = self
        live.delegate = self
        session = found
        builder = live
        saves = health.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized
        readNumbers(live)
        if found.workoutConfiguration.locationType == .outdoor {
            routeBuilder = HKWorkoutRouteBuilder(healthStore: health, device: nil)
            places.allowsBackgroundLocationUpdates = true
            findPlace()
        }
        return true
    }

    func pause() {
        guard !paused else { return }
        paused = true
        pausedAt = Date()
        session?.pause()
    }

    /// Seconds it was paused.
    func resume() -> Double {
        guard paused, let from = pausedAt else { return 0 }
        paused = false
        pausedAt = nil
        session?.resume()
        return Date().timeIntervalSince(from)
    }

    func end(save: Bool) async {
        pretend?.cancel()
        places.stopUpdatingLocation()
        guard let session, let builder else { return }
        self.session = nil
        self.builder = nil
        session.end()
        try? await builder.endCollection(at: Date())
        if save, saves {
            let workout = try? await builder.finishWorkout()
            if let workout, route.count > 1 { _ = try? await routeBuilder?.finishRoute(with: workout, metadata: nil) }
        } else {
            builder.discardWorkout()
        }
    }

    private func readNumbers(_ live: HKLiveWorkoutBuilder) {
        let beats = HKUnit.count().unitDivided(by: .minute())
        if let pulse = live.statistics(for: HKQuantityType(.heartRate)) {
            heart = pulse.mostRecentQuantity()?.doubleValue(for: beats) ?? heart
            heartAverage = pulse.averageQuantity()?.doubleValue(for: beats) ?? heartAverage
            heartMax = pulse.maximumQuantity()?.doubleValue(for: beats) ?? heartMax
        }
        if let burned = live.statistics(for: HKQuantityType(.activeEnergyBurned))?.sumQuantity() { calories = burned.doubleValue(for: .kilocalorie()) }
        if let far = live.statistics(for: HKQuantityType(.distanceWalkingRunning))?.sumQuantity() { meters = max(meters, far.doubleValue(for: .meter())) }
    }

    #if DEBUG
    /// For Demo: as if this far already.
    func jump(to far: Double) { meters = far }
    #endif

    // ── Simulator ─────────────────────────────────────────────────

    /// The simulator has no wrist. If no heart rate has come after a few seconds, made-up numbers stand in there,
    /// and only there: this isn't compiled for a watch.
    private func pretendIfSimulator(running: Bool) {
        #if targetEnvironment(simulator)
        pretend = Task { [weak self] in
            try? await Task.sleep(for: .seconds(6))
            guard let self, self.heart == nil else { return }
            var beat = running ? 138.0 : 112.0
            while !Task.isCancelled {
                if !self.paused {
                    beat = min(168, max(96, beat + Double.random(in: -2...2.4)))
                    self.heart = beat
                    self.heartMax = max(self.heartMax ?? 0, beat)
                    self.heartAverage = (self.heartAverage ?? beat) * 0.98 + beat * 0.02
                    self.calories = (self.calories ?? 0) + (running ? 0.18 : 0.09)
                    if running { self.meters += Double.random(in: 2.3...2.8) }
                }
                try? await Task.sleep(for: .seconds(1))
            }
        }
        #endif
    }
}

extension Recorder: HKWorkoutSessionDelegate, HKLiveWorkoutBuilderDelegate {
    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState, from fromState: HKWorkoutSessionState, date: Date) {}
    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {}
    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
    nonisolated func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        Task { @MainActor in self.readNumbers(workoutBuilder) }
    }
}

extension Recorder: CLLocationManagerDelegate {
    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in self.add(locations) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {}

    private func add(_ found: [CLLocation]) {
        let good = found.filter { $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= 50 }
        if let last = found.last, last.horizontalAccuracy >= 0 { fix = last.horizontalAccuracy }
        guard routeBuilder != nil, !paused, !good.isEmpty else { return }
        route.append(contentsOf: good)
        routeBuilder?.insertRouteData(good) { _, _ in }
        // Up and down only count past three meters, so a wobbling reading doesn't build a hill.
        for place in good where place.verticalAccuracy >= 0 && place.verticalAccuracy <= 15 {
            guard let from = climbFrom else { climbFrom = place.altitude; continue }
            let step = place.altitude - from
            if abs(step) >= 3 {
                if step > 0 { climb += step } else { drop -= step }
                climbFrom = place.altitude
            }
        }
    }
}
