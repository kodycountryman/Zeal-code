import Foundation
import CoreLocation
import MapKit
import simd

// ─────────────────────────────────────────────────────────────────
// The run as the 3D scene sees it (see services/flyover.ts for where the
// numbers come from), and the camera move. No drawing here.
//
// World: x = east, z = south, y = up. The scale is chosen per run so the chase
// camera always sits about 10 units behind the runner. Trail width, beams and
// glow are in those units too, so a 1 mile walk and a marathon look equally good.
// ─────────────────────────────────────────────────────────────────

struct FlyoverScript: Decodable {
    struct Point: Decodable {
        let lat: Double, lon: Double
        let alt: Double?
        let d: Double, t: Double, pace: Double, heat: Double
    }
    struct Mark: Decodable { let d: Double; let title: String; let detail: String; let best: Bool }
    struct Stat: Decodable { let label: String; let value: String }
    let points: [Point]
    let marks: [Mark]
    let metric: Bool
    let title: String
    let date: String
    let startHour: Double
    let distanceMeters: Double
    let durationSeconds: Double
    let stats: [Stat]
    let badge: String?
    /// Slow to fast, "#rrggbb".
    let palette: [String]
    /// The plus in the logo, "#rrggbb".
    let brand: String

    static func parse(_ json: String) -> FlyoverScript? {
        guard let data = json.data(using: .utf8),
              let script = try? JSONDecoder().decode(FlyoverScript.self, from: data),
              script.points.count >= 8, script.palette.count >= 2 else { return nil }
        return script
    }
}

func mixf(_ a: Float, _ b: Float, _ t: Float) -> Float { a + (b - a) * t }
func clampf(_ v: Float, _ lo: Float = 0, _ hi: Float = 1) -> Float { min(hi, max(lo, v)) }
func smoothf(_ a: Float, _ b: Float, _ v: Float) -> Float { let t = clampf((v - a) / (b - a)); return t * t * (3 - 2 * t) }
/// Starts and stops with no jerk; used for every big camera move.
func glide(_ v: Float) -> Float { let t = clampf(v); return t * t * t * (t * (t * 6 - 15) + 10) }
func easeOutBack(_ v: Float) -> Float { let t = clampf(v) - 1; return 1 + 2.4 * t * t * t + 1.4 * t * t }

/// Where the camera is: it looks at `target` from `dist` away, along heading `az`, `el` above the ground.
struct FlyoverPose {
    var target: SIMD3<Float>
    var az: Float
    var el: Float
    var dist: Float

    var position: SIMD3<Float> {
        target + SIMD3(-cos(az) * cos(el), sin(el), -sin(az) * cos(el)) * dist
    }

    static func blend(_ a: FlyoverPose, _ b: FlyoverPose, _ t: Float) -> FlyoverPose {
        var turn = (b.az - a.az).truncatingRemainder(dividingBy: 2 * .pi)
        if turn > .pi { turn -= 2 * .pi }
        if turn < -.pi { turn += 2 * .pi }
        return FlyoverPose(target: a.target + (b.target - a.target) * t, az: a.az + turn * t,
                           el: mixf(a.el, b.el, t), dist: exp(mixf(log(a.dist), log(b.dist), t)))
    }
}

final class FlyoverPath {
    let script: FlyoverScript
    let count: Int
    /// Trail on the ground, and how tall the wall of light is there.
    private(set) var ground: [SIMD3<Float>] = []
    private(set) var height: [Float] = []
    /// Route length and size in world units.
    private(set) var length: Float = 0
    private var orbit: Float = 12
    let aspect: Float
    private(set) var passes: Float = 1
    private(set) var minXZ = SIMD2<Float>.zero
    private(set) var maxXZ = SIMD2<Float>.zero

    // Map conversion.
    let center: MKMapPoint
    let unitsPerMapPoint: Double

    // Timeline, seconds.
    let total: Float
    let intro: Float
    let chase: Float
    let outro: Float
    var chaseEnd: Float { intro + chase }

    private static let rate: Float = 60
    private var headAt: [Float] = []        // progress 0...1 at each chase tick
    private var poseAt: [FlyoverPose] = []
    private(set) var markTime: [Float] = []
    private(set) var markProgress: [Float] = []
    private var overview = FlyoverPose(target: .zero, az: 0, el: 1, dist: 50)

    /// `aspect` is width over height: a phone screen is narrower than the video, so the whole route needs more room.
    init(script: FlyoverScript, total: Float, aspect: Float = 9 / 16) {
        self.aspect = aspect
        self.script = script
        self.total = total
        count = script.points.count
        intro = total <= 20 ? 2.4 : 3.6
        outro = total <= 20 ? 3.8 : 6.0
        chase = total - intro - outro

        let mapPoints = script.points.map { MKMapPoint(CLLocationCoordinate2D(latitude: $0.lat, longitude: $0.lon)) }
        let xs = mapPoints.map(\.x), ys = mapPoints.map(\.y)
        center = MKMapPoint(x: (xs.min()! + xs.max()!) / 2, y: (ys.min()! + ys.max()!) / 2)
        let metersPerMapPoint = MKMetersPerMapPointAtLatitude(center.coordinate.latitude)
        var meters = 0.0
        for i in 1..<mapPoints.count { meters += hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]) * metersPerMapPoint }
        let span = hypot(xs.max()! - xs.min()!, ys.max()! - ys.min()!) * metersPerMapPoint
        // A faster flight flies higher, so the ground never blurs past.
        let chaseMeters = min(max(140, 0.1 * meters * pow(Double(22 / chase), 0.4)), span * 0.9 + 60)
        unitsPerMapPoint = metersPerMapPoint * 10 / chaseMeters

        ground = zip(xs, ys).map { SIMD3(Float(($0 - center.x) * unitsPerMapPoint), 0, Float(($1 - center.y) * unitsPerMapPoint)) }
        for i in 1..<count { length += simd_distance(ground[i], ground[i - 1]) }
        minXZ = SIMD2(ground.map(\.x).min()!, ground.map(\.z).min()!)
        maxXZ = SIMD2(ground.map(\.x).max()!, ground.map(\.z).max()!)

        // Hills are drawn taller than life so they read, but never taller than the shot.
        let alts = script.points.map { $0.alt ?? 0 }
        let low = alts.min()!, range = max(0.1, alts.max()! - low)
        let perMeter = min(6 * 10 / chaseMeters, 1.7 / range)
        height = alts.map { 0.6 + Float(($0 - low) * perMeter) }

        passes = averagePasses()
        buildTimeline()
    }

    /// How many times the run goes by a typical spot: 1 for a loop, 2 for out and back, 12 for 12 laps.
    private func averagePasses() -> Float {
        var total = 0, spots = 0
        for i in stride(from: 0, to: count, by: max(1, count / 60)) {
            var inside = false
            for p in ground {
                let near = simd_distance_squared(p, ground[i]) < 0.5
                if near && !inside { total += 1 }
                inside = near
            }
            spots += 1
        }
        return max(1, Float(total) / Float(spots))
    }

    // MARK: Reading the path

    func at(_ values: [SIMD3<Float>], _ s: Float) -> SIMD3<Float> {
        let f = clampf(s) * Float(count - 1), i = min(count - 2, Int(f))
        return values[i] + (values[i + 1] - values[i]) * (f - Float(i))
    }
    func groundAt(_ s: Float) -> SIMD3<Float> { at(ground, s) }
    func heightAt(_ s: Float) -> Float {
        let f = clampf(s) * Float(count - 1), i = min(count - 2, Int(f))
        return mixf(height[i], height[i + 1], f - Float(i))
    }
    /// Distance (m), time (s) and pace (s/m) for the counters.
    func numbers(_ s: Float) -> (d: Double, t: Double, pace: Double) {
        let f = Double(clampf(s)) * Double(count - 1), i = min(count - 2, Int(f)), k = f - Double(i)
        let a = script.points[i], b = script.points[i + 1]
        return (a.d + (b.d - a.d) * k, a.t + (b.t - a.t) * k, a.pace + (b.pace - a.pace) * k)
    }

    /// 0 = slow end, 1 = fast end.
    func heat(_ s: Float) -> Double {
        let f = Double(clampf(s)) * Double(count - 1), i = min(count - 2, Int(f))
        return script.points[i].heat + (script.points[i + 1].heat - script.points[i].heat) * (f - Double(i))
    }

    /// How far along the run the light is at time `t`.
    func head(_ t: Float) -> Float {
        if t <= intro { return 0 }
        if t >= chaseEnd { return 1 }
        let f = (t - intro) * Self.rate, i = min(headAt.count - 2, Int(f))
        return mixf(headAt[i], headAt[i + 1], f - Float(i))
    }

    func pose(_ t: Float) -> FlyoverPose {
        let first = poseAt[0], last = poseAt[poseAt.count - 1]
        if t < intro {
            var start = overview
            start.az = first.az - 1.1
            start.dist *= 1.12
            start.az += t * 0.05
            // Hold on the whole route for a beat, then dive.
            return .blend(start, first, glide((t - intro * 0.22) / (intro * 0.78)))
        }
        if t >= chaseEnd {
            let u = (t - chaseEnd) / outro
            var end = overview
            end.el = 0.86
            end.dist *= 1.28
            end.az += (t - chaseEnd) * 0.075
            // Room under the route for the closing numbers.
            end.target -= SIMD3(cos(end.az), 0, sin(end.az)) * end.dist * 0.035
            var from = last
            from.az += (t - chaseEnd) * 0.1
            return .blend(from, end, glide(u / 0.62))
        }
        let f = (t - intro) * Self.rate, i = min(poseAt.count - 2, Int(f))
        return .blend(poseAt[i], poseAt[i + 1], f - Float(i))
    }

    // MARK: Building the move

    private func buildTimeline() {
        markProgress = script.marks.map { mark in
            let i = script.points.firstIndex { $0.d >= mark.d } ?? count - 1
            return Float(i) / Float(count - 1)
        }
        let bestAt = zip(script.marks, markProgress).first { $0.0.best }?.1

        // Speed along the run: gentle start and landing, slow motion at the fastest mile.
        let steps = 2400
        var clock: [Float] = [0]
        for i in 1...steps {
            let s = (Float(i) - 0.5) / Float(steps)
            var speed = 0.3 + 0.7 * smoothf(0, 0.05, s) * (1 - smoothf(0.95, 1, s))
            if let best = bestAt { speed *= 1 - 0.6 * exp(-pow((s - best) / 0.022, 2)) }
            clock.append(clock[i - 1] + 1 / speed)
        }
        let whole = clock[steps]
        let ticks = Int((chase * Self.rate).rounded()) + 1
        var j = 0
        for tick in 0..<ticks {
            let want = whole * Float(tick) / Float(ticks - 1)
            while j < steps - 1 && clock[j + 1] < want { j += 1 }
            headAt.append(clampf((Float(j) + (want - clock[j]) / (clock[j + 1] - clock[j])) / Float(steps)))
        }
        headAt[ticks - 1] = 1
        markTime = markProgress.map { p in intro + Float(headAt.firstIndex { $0 >= p } ?? ticks - 1) / Self.rate }

        // The camera follows a calmer version of the path, looking where the run is about to go.
        let perPoint = length / Float(count - 1)
        let calm = blur(ground, radius: max(1, Int(1.6 / perPoint)))
        var angles: [Float] = []
        for s in headAt {
            let back = at(calm, s - 5 / length), ahead = at(calm, s + 8 / length)
            let dir = ahead - back
            var a = simd_length(dir) > 0.2 ? atan2(dir.z, dir.x) : (angles.last ?? 0)
            if let prev = angles.last {
                while a - prev > .pi { a -= 2 * .pi }
                while a - prev < -.pi { a += 2 * .pi }
            }
            angles.append(a)
        }
        let window = Int(Self.rate * 0.9)
        for _ in 0..<3 { angles = blur(angles, radius: window) }

        frameOverview()

        // Laps of a track would spin the camera, so those get a slow circle around the whole thing.
        var turning: Float = 0
        for i in 1..<angles.count { turning += abs(angles[i] - angles[i - 1]) }
        let orbiting = turning / chase > 1.0

        let bestTime = zip(script.marks, markTime).first { $0.0.best }.map { $0.1 - intro }
        for tick in 0..<ticks {
            let t = Float(tick) / Self.rate, s = headAt[tick]
            if orbiting {
                var p = overview
                p.az = overview.az + t * 0.22
                p.el = 0.72 + 0.1 * sin(t * 0.4)
                p.dist = orbit
                p.target += (at(calm, s) - p.target) * 0.1
                poseAt.append(p)
                continue
            }
            var pose = FlyoverPose(target: at(calm, s) + SIMD3(0, 0.75 + 0.5 * heightAt(s), 0), az: angles[tick], el: 0.47, dist: 10)
            var lead: Float = 1.4
            // A slow drift from side to side, so it feels flown and not bolted on.
            let settle = smoothf(0, 2, t)
            pose.az += 0.42 * sin(t * 0.5) * settle
            pose.el += 0.09 * sin(t * 0.37 + 1) * settle
            pose.dist += 1.3 * sin(t * 0.29) * settle
            if let best = bestTime {
                // Swing round and drop low for the fastest mile.
                let k = exp(-pow((t - best) / 1.15, 2))
                lead *= 1 - k
                pose.az += 0.75 * k
                pose.el -= 0.17 * k
                pose.dist -= 2.2 * k
            }
            pose.target += SIMD3(cos(angles[tick]), 0, sin(angles[tick])) * lead
            poseAt.append(pose)
        }
    }

    /// The pose that shows the whole route on a tall screen, long side up.
    private func frameOverview() {
        let mid = SIMD2((minXZ.x + maxXZ.x) / 2, (minXZ.y + maxXZ.y) / 2)
        var xx: Float = 0, zz: Float = 0, xz: Float = 0
        for p in ground {
            let dx = p.x - mid.x, dz = p.z - mid.y
            xx += dx * dx; zz += dz * dz; xz += dx * dz
        }
        let az = 0.5 * atan2(2 * xz, xx - zz)
        let el: Float = 1.05
        var along: Float = 0, across: Float = 0
        for p in ground {
            let dx = p.x - mid.x, dz = p.z - mid.y
            along = max(along, abs(dx * cos(az) + dz * sin(az)))
            across = max(across, abs(-dx * sin(az) + dz * cos(az)))
        }
        let halfH = tan(FlyoverEngine.fieldOfView * .pi / 360), halfW = halfH * aspect
        let dist = max(across / (halfW * 0.8), along * sin(el) / (halfH * 0.62) + along * cos(el) * 0.6, 12)
        overview = FlyoverPose(target: SIMD3(mid.x, 0, mid.y), az: az, el: el, dist: dist)
        // Far enough back that the whole loop stays in view as the camera circles it.
        let radius = ground.map { simd_distance(SIMD2($0.x, $0.z), mid) }.max() ?? 0
        orbit = max(dist * 0.9, radius / (halfW * 0.86) + radius * 0.35)
    }

    private func blur(_ values: [Float], radius: Int) -> [Float] {
        guard radius > 0, values.count > 2 else { return values }
        var sums: [Float] = [0]
        sums.reserveCapacity(values.count + 1)
        let base = values[0]                      // keeps the running sum small, so it stays exact
        for v in values { sums.append(sums[sums.count - 1] + v - base) }
        return values.indices.map { i in
            let lo = max(0, i - radius), hi = min(values.count - 1, i + radius)
            return base + (sums[hi + 1] - sums[lo]) / Float(hi - lo + 1)
        }
    }
    private func blur(_ values: [SIMD3<Float>], radius: Int) -> [SIMD3<Float>] {
        let x = blur(blur(values.map(\.x), radius: radius), radius: radius)
        let z = blur(blur(values.map(\.z), radius: radius), radius: radius)
        return zip(x, z).map { SIMD3($0, 0, $1) }
    }
}
