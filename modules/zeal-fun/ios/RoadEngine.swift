import SceneKit
import UIKit
import simd

// ─────────────────────────────────────────────────────────────────
// The road of light through a city at night. Before a run it is the week:
// lit as far as you have run, with the runs still to come as stops. During
// a run it is the real route, followed from behind.
// ─────────────────────────────────────────────────────────────────

struct RoadMark: Equatable {
    /// Metres along the road, or a share of it (0 to 1) for the week.
    var at: Float
    var title: String
    var text: String
    /// "stop" is a ring on the road; "mile" and "finish" stand up as beams.
    var kind: String
}

final class RoadEngine {
    let scene = SCNScene()
    let camera = SCNNode()
    private let world = SCNNode(), city = SCNNode(), road = SCNNode(), marksNode = SCNNode()
    private var view = ScreenCamera(size: ScreenCamera.board, horizon: 212, height: 430)
    private var clocked: [SCNMaterial] = []
    private var roadMaterials: [SCNMaterial] = []
    private var time: Float = 0

    private var head = SCNNode(), rings = SCNNode()
    private var headAt = V3.zero
    private(set) var spots: [(mark: RoadMark, at: V3)] = []

    private static let sky: [(CGFloat, String)] = [(0, "05070f"), (0.35, "0a0d22"), (0.62, "24183f"), (0.82, "4d2450"), (1, "6d3344")]
    static let pace: [(Float, String)] = [(0, "89bfff"), (0.18, "6f7cff"), (0.42, "b04cff"), (0.66, "ff4d9a"), (0.86, "ff8a3d"), (1, "ffd54a")]

    init() {
        camera.camera = SCNCamera()
        scene.rootNode.addChildNode(camera)
        scene.rootNode.addChildNode(world)
        for n in [city, road, marksNode] { world.addChildNode(n) }
        buildHead()
    }

    // MARK: The week

    /// The bends of the week's road, on the board. It leaves the left edge on the line, where Train's bar arrives.
    private static let bends: [SIMD2<Float>] = [
        [-70, 300], [-6, 300], [70, 297], [165, 287], [262, 291], [322, 313], [286, 341], [190, 360], [96, 389], [66, 430], [122, 464], [228, 484],
        [316, 508], [334, 540], [236, 568], [80, 590], [-60, 610], [-160, 640]]
    /// The part of the road that stands for the whole week.
    private static let weekEnd: Float = 0.90
    private var weekPath: [V3] = []

    func buildWeek(size: CGSize, lineY: Float, done: Float, marks: [RoadMark]) {
        guard size.width > 0, size.height > 0 else { return }
        if view.size != size || weekPath.isEmpty {
            view = ScreenCamera(size: size, horizon: 212, height: 430)
            view.apply(camera)
            backdrop(horizon: 212)
            let s = view.scale, mid = Float(size.width) / 2, drop = lineY - 300 * s
            let ground = Self.bends.map { b in view.ground(mid + (b.x - 195) * s, b.y * s + drop * max(0, 1 - (b.y - 300) / 120)) }
            weekPath = Self.curve(ground, 40)
            clear(city)
            city.addChildNode(cityMesh(weekCells(), near: weekPath))
        }
        clear(road); clear(marksNode); roadMaterials = []
        let n = weekPath.count - 1, lit = Int((max(0, min(1, done)) * Self.weekEnd * Float(n)).rounded())
        // Some light always comes in on the line, even before the week's first run.
        let start = max(lit, 46)
        strip(Array(weekPath[0...start]), colors: (0...start).map { Night.ramp(Self.pace, Float($0) / Float(max(start, 160))) }, curtain: true)
        strip(Array(weekPath[start...]), colors: weekPath[start...].map { _ in Night.lin("c9dcff") * 0.42 }, curtain: false)
        headAt = weekPath[start]
        spots = marks.map { m in (m, weekPath[min(n, max(0, Int(m.at * Self.weekEnd * Float(n))))]) }
        for s in spots { stop(s.at) }
        placeHead()
    }

    private func weekCells() -> [(Float, Float)] {
        var out: [(Float, Float)] = []
        let c = cos(Float(0.32)), s = sin(Float(0.32))
        for i in -130..<130 { for j in 0..<150 {
            let x0 = Float(i) * 104, y0 = Float(j) * 104 + 300, x = x0 * c - y0 * s, y = x0 * s + y0 * c
            if y < 350 || y > 14500 || abs(x) > y * 0.27 + 260 { continue }
            out.append((x, y))
        } }
        return out
    }

    // MARK: A run

    private var chase = false
    private var headGoal = V3.zero, heading: Float = 0, headingGoal: Float = 0
    private var blocks: [SIMD2<Int32>: SCNNode] = [:]
    private var path: [V3] = []
    /// Metres run at each point of `path`.
    private var length: [Float] = [0]
    private var planned: [V3] = []
    private let builder = DispatchQueue(label: "zeal.fun.city", qos: .utility)
    private var ringOfTowers: SCNNode?
    /// How far behind the runner the camera stands, set from where they should sit on the screen.
    private var trail: Float = 600

    /// `route`: metres east and north of the start, oldest first. `heat`: how fast each point was, 0 to 1. `left`: metres to go, or nil.
    func setRun(size: CGSize, route: [SIMD2<Float>], heat: [Float], left: Float?, ahead: [SIMD2<Float>], marks: [RoadMark]) {
        guard size.width > 0, size.height > 0 else { return }
        if !chase || view.size != size {
            chase = true
            view = ScreenCamera(size: size, horizon: 236, height: 270)
            view.apply(camera)
            backdrop(horizon: 236)
            trail = -view.ground(Float(size.width) / 2, 452 * view.scale).z
            towers()
        }
        var pts: [V3] = [], heat = heat
        var warm: [Float] = []
        for (i, r) in route.enumerated() {
            let p = V3(r.x, 0, -r.y), h = i < heat.count ? heat[i] : 0.3
            // Where GPS dropped out, points are filled in so the street under the road still clears.
            if let last = pts.last, let was = warm.last {
                let gap = simd_distance(last, p), n = min(60, Int(gap / 30))
                if n > 0 { for k in 1...n { let t = Float(k) / Float(n + 1); pts.append(last + (p - last) * t); warm.append(was + (h - was) * t) } }
            }
            pts.append(p); warm.append(h)
        }
        heat = warm
        if pts.isEmpty { pts = [.zero] }
        let first = path.isEmpty
        path = pts
        length = [0]
        for (a, b) in zip(pts, pts.dropFirst()) { length.append(length[length.count - 1] + simd_distance(a, b)) }
        planned = ahead.map { V3($0.x, 0, -$0.y) }
        // The way the last 60 metres went.
        var back = pts.count - 1, walked: Float = 0
        while back > 0, walked < 60 { walked += simd_distance(pts[back], pts[back - 1]); back -= 1 }
        if walked > 6 { let d = pts[pts.count - 1] - pts[back]; headingGoal = atan2(d.x, -d.z) }
        headGoal = pts[pts.count - 1]
        if first { headAt = headGoal; heading = headingGoal }

        clear(road); clear(marksNode); roadMaterials = []
        if pts.count > 1 { strip(pts, colors: pts.indices.map { Night.ramp(Self.pace, $0 < heat.count ? heat[$0] : 0.3) }, curtain: true) }
        // The road still to come: the planned route, or straight on for as long as is left.
        var next = planned
        if next.isEmpty, let left, left > 1 {
            let d = V3(sin(headingGoal), 0, -cos(headingGoal)), side = V3(d.z, 0, -d.x)
            next = (0...60).map { i in let t = Float(i) / 60, m = left * t; return headGoal + d * m + side * sin(m / 330) * min(60, m * 0.16) }
        }
        if next.count > 1 { strip(next, colors: next.map { _ in Night.lin("c9dcff") * 0.6 }, curtain: false) }

        spots = marks.compactMap { m in
            if m.kind == "finish" { return next.last.map { (m, $0) } }
            if let i = length.firstIndex(where: { $0 >= m.at }) { return (m, pts[i]) }
            // The mile being run: it stands where the road will be.
            var more = length[length.count - 1]
            for (a, b) in zip(next, next.dropFirst()) { more += simd_distance(a, b); if more >= m.at { return (m, b) } }
            return nil
        }
        for s in spots { beam(s.at, finish: s.mark.kind == "finish") }
        streets()
        placeHead()
    }

    /// City blocks around the runner: new ones come up ahead, old ones go, and none stands on the road.
    private func streets() {
        let size: Float = 832, reach: Int32 = 4
        let at = SIMD2(Int32((headGoal.x / size).rounded()), Int32((-headGoal.z / size).rounded()))
        for (k, node) in blocks where abs(k.x - at.x) > reach + 1 || abs(k.y - at.y) > reach + 1 { node.removeFromParentNode(); blocks[k] = nil }
        // The street just ahead opens before the runner gets there.
        let on = V3(sin(headingGoal), 0, -cos(headingGoal))
        let way = path + planned + (1...12).map { headGoal + on * Float($0) * 14 }
        for dx in -reach...reach { for dy in -reach...reach where dx * dx + dy * dy <= reach * reach + 1 {
            let k = SIMD2(at.x + dx, at.y + dy)
            // The road only grows at its end, so only the blocks beside the runner can need clearing.
            let stale = abs(dx) <= 1 && abs(dy) <= 1 && blocks[k] != nil && moved(k)
            guard blocks[k] == nil || stale else { continue }
            let holder = blocks[k] ?? SCNNode()
            blocks[k] = holder
            if holder.parent == nil { city.addChildNode(holder) }
            holder.setValue(NSNumber(value: length[length.count - 1]), forKey: "seen")
            builder.async { [weak self] in
                guard let self else { return }
                var cells: [(Float, Float)] = []
                for i in 0..<8 { for j in 0..<8 { cells.append((Float(k.x) * size + (Float(i) - 3.5) * 104, Float(k.y) * size + (Float(j) - 3.5) * 104)) } }
                let near = way.filter { abs($0.x - Float(k.x) * size) < size && abs(-$0.z - Float(k.y) * size) < size }
                let mesh = self.cityMesh(cells, near: near, straight: true)
                DispatchQueue.main.async {
                    let old = holder.childNodes
                    holder.addChildNode(mesh)
                    if old.isEmpty { mesh.scale.y = 0.02; mesh.runAction(.customAction(duration: 0.9) { n, t in let u = Float(t / 0.9); n.scale.y = max(0.02, 1 - pow(1 - u, 3)) }) }
                    old.forEach { $0.removeFromParentNode() }
                }
            }
        } }
    }

    private func moved(_ k: SIMD2<Int32>) -> Bool {
        let seen = (blocks[k]?.value(forKey: "seen") as? NSNumber)?.floatValue ?? 0
        guard let last = length.last, last > seen + 12 else { return false }
        let x = Float(k.x) * 832, y = Float(k.y) * 832
        return zip(path, length).contains { $1 >= seen - 12 && abs($0.x - x) < 480 && abs(-$0.z - y) < 480 }
    }

    /// The skyline in the distance goes where the runner goes.
    private func towers() {
        ringOfTowers?.removeFromParentNode()
        var cells: [(Float, Float)] = []
        for i in 0..<620 {
            let a = Float(i) / 620 * 2 * .pi, r = 5200 + 3600 * Self.dice(i, 7)
            cells.append((sin(a) * r, cos(a) * r))
        }
        let n = cityMesh(cells, near: [], straight: true, skyline: true)
        world.addChildNode(n)
        ringOfTowers = n
    }

    // MARK: Pieces

    private func clear(_ n: SCNNode) { n.childNodes.forEach { $0.removeFromParentNode() } }

    private func backdrop(horizon: CGFloat) {
        let h = horizon / 844
        scene.background.contents = Night.sky(view.size, Self.sky.map { ($0.0 * h * 1.02, $0.1) } + [(1, "6d3344")])
        world.childNode(withName: "ground", recursively: false)?.removeFromParentNode()
        let m = SCNMaterial()
        m.lightingModel = .constant
        m.shaderModifiers = [.surface: """
        #pragma arguments
        float u_time;
        #pragma declaration
        \(Night.noise)
        #pragma body
        float3 zf_w = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0)).xyz;
        float zf_dist = length(_surface.position);
        float zf_n = zn_noise(float2(zf_w.x * 0.022, zf_w.z * 0.05 + u_time * 0.25)) * zn_noise(float2(zf_w.x * 0.05 + 3.0, zf_w.z * 0.021 - u_time * 0.2));
        float3 zf_c = float3(0.0020, 0.0024, 0.0055) + float3(0.030, 0.016, 0.050) * smoothstep(0.32, 0.8, zf_n) * smoothstep(400.0, 2600.0, zf_dist);
        \(Self.fog)
        _surface.diffuse = float4(zf_c, 1.0);
        """]
        m.setValue(NSNumber(value: Float(0)), forKey: "u_time")
        let plane = SCNPlane(width: 60000, height: 60000)
        plane.materials = [m]
        clocked = [m]
        let n = SCNNode(geometry: plane)
        n.name = "ground"
        n.eulerAngles.x = -.pi / 2
        n.renderingOrder = 0
        world.addChildNode(n)
    }

    /// Far things melt into the glow at the horizon.
    private static let fog = """
    float zf_f = saturate((zf_dist - 3000.0) / 19000.0);
    zf_c = mix(zf_c, float3(0.150, 0.033, 0.058), pow(zf_f, 0.8));
    """

    static func dice(_ a: Int, _ b: Int) -> Float {
        var h = UInt32(truncatingIfNeeded: a &* 374761393 &+ b &* 668265263)
        h = (h ^ (h >> 13)) &* 1274126177
        return Float((h ^ (h >> 16)) & 0xffff) / 65535
    }

    /// Four buildings to a cell, with room left for the road. Flat color; the windows are lit in the shader.
    private func cityMesh(_ cells: [(Float, Float)], near way: [V3], straight: Bool = false, skyline: Bool = false) -> SCNNode {
        let ang: Float = straight ? 0 : 0.32, ca = cos(ang), sa = sin(ang)
        let line = stride(from: 0, to: way.count, by: straight ? 1 : 4).map { way[$0] }
        var p: [V3] = [], c: [SIMD4<Float>] = [], uv: [SIMD2<Float>] = [], idx: [UInt32] = []
        for (x, y) in cells {
            var close = Float.infinity, at = 0
            for (i, q) in line.enumerated() { let d = pow(q.x - x, 2) + pow(-q.z - y, 2); if d < close { close = d; at = i } }
            close = sqrt(close)
            if close < 62 { continue }
            if !straight, line.count > 2 {
                // Open water on the near side of the week's road.
                let a = line[max(0, at - 1)], b = line[min(line.count - 1, at + 1)], q = line[at]
                if (b.x - a.x) * (y + q.z) - (a.z - b.z) * (x - q.x) < 0, close < 250 { continue }
            }
            let id = Int(x * 3) &* 7919 &+ Int(y * 3), r = { (k: Int) in Self.dice(id, k) }
            let base: Float = r(1) > 0.75 ? 2 : 1
            let tall: Float = skyline ? 240 + 420 * pow(max(0, Self.dice(Int(atan2(x, y) * 9), 3)), 2)
                : straight ? 0
                : 600 * exp(-(pow((x - 1150) / 900, 2) + pow((y - 9300) / 1100, 2))) + 330 * exp(-(pow((x + 1500) / 500, 2) + pow((y - 8600) / 800, 2)))
            for q in 0..<4 {
                let k = 10 + q * 8
                if r(k) < 0.08 { continue }
                var h = (9 + 25 * r(k + 1)) * base + tall * (0.25 + 0.75 * r(k + 2)) * (r(k + 3) < 0.8 ? 1 : 0)
                if close < 190 { h = min(h, 20) }
                if !straight, y < 1500 { h = min(h, 26) }
                let big: Float = skyline ? 2.2 : 1
                let w = (15 + 6 * r(k + 4)) * big, l = (15 + 6 * r(k + 5)) * big
                let bx: Float = q & 1 == 0 ? -23 : 23, bz: Float = q & 2 == 0 ? -23 : 23
                let cx = x + bx * big * ca - bz * big * sa, cy = y + bx * big * sa + bz * big * ca
                let corner = [(-w, -l), (w, -l), (w, l), (-w, l)].map { (ax, ay) in V3(cx + ax * ca - ay * sa, 0, -(cy + ax * sa + ay * ca)) }
                let tone = SIMD4<Float>(r(k + 6), r(k + 7), 0, 1)
                for e in 0..<4 {
                    let a = corner[e], b = corner[(e + 1) % 4], v = UInt32(p.count), wide = e % 2 == 0 ? w * 2 : l * 2
                    p += [a, b, V3(b.x, h, b.z), V3(a.x, h, a.z)]
                    // Window cells: 3.6 m across, 3.8 m a floor.
                    let u0 = Float(e) * 17
                    uv += [[u0, 0], [u0 + (wide / 3.6).rounded(), 0], [u0 + (wide / 3.6).rounded(), h / 3.8], [u0, h / 3.8]]
                    c += [tone, tone, tone, tone]
                    idx += [v, v + 1, v + 2, v, v + 2, v + 3]
                }
                let v = UInt32(p.count), roof = SIMD4<Float>(tone.x, tone.y, 1, 1)
                p += corner.map { V3($0.x, h, $0.z) }; uv += [[0, 0], [1, 0], [1, 1], [0, 1]]; c += [roof, roof, roof, roof]
                idx += [v, v + 1, v + 2, v, v + 2, v + 3]
            }
        }
        guard !p.isEmpty else { return SCNNode() }
        return Night.mesh(p, c, uv, idx, windows, order: 3)
    }

    private lazy var windows: SCNMaterial = {
        let m = SCNMaterial()
        m.lightingModel = .constant
        m.isDoubleSided = true
        m.shaderModifiers = [.surface: """
        #pragma declaration
        \(Night.noise)
        #pragma body
        float2 zf_uv = _surface.diffuseTexcoord, zf_cell = floor(zf_uv), zf_in = fract(zf_uv);
        float4 zf_t = in.vertexColor;
        float zf_dist = length(_surface.position);
        float zf_h = zn_hash(zf_cell + floor(zf_t.xy * 97.0));
        float zf_k = zn_hash(zf_cell * 1.7 + 11.0);
        float zf_pane = step(0.14, zf_in.x) * step(zf_in.x, 0.86) * step(0.2, zf_in.y) * step(zf_in.y, 0.84);
        float3 zf_warm = mix(float3(1.0, 0.48, 0.16), float3(0.33, 0.55, 1.0), smoothstep(0.35, 0.75, zf_k));
        float zf_lit = step(0.80, zf_h) * zf_pane;
        // Far away a window is smaller than a pixel: show the average instead of sparkle.
        float zf_blur = saturate(max(fwidth(zf_uv.x), fwidth(zf_uv.y)) * 1.5 - 0.35);
        zf_lit = mix(zf_lit, 0.035 + 0.075 * zn_hash(floor(zf_uv * 0.25) + zf_t.y * 50.0), zf_blur);
        float3 zf_c = float3(0.0014, 0.0018, 0.0042) + float3(0.0010, 0.0013, 0.0040) * zf_t.x + float3(0.0012, 0.0016, 0.0040) * zf_t.z;
        zf_c += zf_warm * zf_lit * 0.42 * (1.0 - zf_t.z);
        \(RoadEngine.fog)
        _surface.diffuse = float4(zf_c, 1.0);
        """]
        return m
    }()

    /// Lines that keep their width on screen, however far away: the shader spreads them out towards the camera.
    private static func spread(_ body: String) -> String {
        """
        #pragma arguments
        float u_focal;
        float u_time;
        #pragma varyings
        float along;
        #pragma body
        float3 zf_eye = (scn_frame.inverseViewTransform * float4(0.0, 0.0, 0.0, 1.0)).xyz;
        float zf_px = dot(_geometry.position.xyz - zf_eye, -scn_frame.inverseViewTransform[2].xyz) / u_focal;
        float2 zf_u = _geometry.texcoords[0];
        out.along = zf_u.x;
        \(body)
        """
    }

    private func roadMaterial(_ body: String, _ spread: String, blend: SCNBlendMode = .add, depth: Bool = true) -> SCNMaterial {
        let m = Night.glow(body, geometry: Self.spread(spread), blend: blend, depth: depth)
        m.setValue(NSNumber(value: view.focal), forKey: "u_focal")
        m.setValue(NSNumber(value: time), forKey: "u_time")
        roadMaterials.append(m)
        return m
    }

    private func strip(_ pts: [V3], colors: [V3], curtain: Bool) {
        guard pts.count > 1 else { return }
        var p: [V3] = [], c: [SIMD4<Float>] = [], uv: [SIMD2<Float>] = [], t: [V3] = [], idx: [UInt32] = [], run: Float = 0
        let n = pts.count - 1
        for i in 0...n {
            let d = pts[min(n, i + 1)] - pts[max(0, i - 1)], len = simd_length(d)
            if i > 0 { run += simd_distance(pts[i], pts[i - 1]) }
            for side in [Float(0), 1] { p.append(pts[i]); c.append(SIMD4(colors[i], Float(i) / Float(n))); uv.append([run, side]); t.append(len > 0.001 ? d / len : V3(0, 0, -1)) }
            if i > 0 { let v = UInt32(i * 2); idx += [v - 2, v - 1, v, v, v - 1, v + 1] }
        }
        func node(_ m: SCNMaterial, _ order: Int) -> SCNNode {
            let made = Night.mesh(p, c, uv, idx, m, order: order)
            guard let g = made.geometry else { return made }
            let normal = SCNGeometrySource(data: t.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: .normal, vectorCount: t.count, usesFloatComponents: true, componentsPerVector: 3, bytesPerComponent: 4, dataOffset: 0, dataStride: MemoryLayout<V3>.stride)
            let both = SCNGeometry(sources: g.sources + [normal], elements: g.elements)
            both.materials = [m]
            made.geometry = both
            made.boundingBox = (SCNVector3(-60000, -500, -60000), SCNVector3(60000, 900, 60000))
            return made
        }
        let s = view.scale
        let wide = { (w: Float) in "float3 zf_side = normalize(cross(_geometry.normal, zf_eye - _geometry.position.xyz)); _geometry.position.xyz += zf_side * (zf_u.y - 0.5) * \(w * s) * zf_px; _geometry.position.y += 1.5;" }
        // The light on the wet ground under the road, then the curtain, then the road itself.
        if curtain {
            let up = { (h: Float) in """
            float zf_i = _geometry.position.x * 0.004 + _geometry.position.z * 0.003;
            float zf_tall = \(h * s) * (0.72 + 0.26 * sin(zf_u.x * 0.0052 + u_time * 0.5) + 0.14 * sin(zf_u.x * 0.017 - u_time * 0.8 + zf_i));
            _geometry.position.y += zf_u.y * zf_tall * zf_px * smoothstep(0.0, 0.12, _geometry.color.a);
            """ }
            let fade = """
            float zf_fine = 0.8 + 0.4 * zn_noise(float2(in.along * 0.03, u_time * 0.7));
            zf_a = pow(1.0 - zf_uv.y, 1.8) * zf_fine;
            """
            let echo = node(roadMaterial(fade + "zf_a *= 0.20 * (0.5 + zn_noise(float2(in.along * 0.05, zf_uv.y * 9.0 + u_time)));", up(40) + "_geometry.position.y *= -1.0;", depth: false), 1)
            road.addChildNode(echo)
            road.addChildNode(node(roadMaterial(fade + "zf_a *= 0.95;", up(44)), 5))
            road.addChildNode(node(roadMaterial("zf_a = pow(1.0 - abs(zf_uv.y * 2.0 - 1.0), 2.6) * 0.55;", wide(26)), 4))
        }
        let core = curtain ? """
        float zf_v = abs(zf_uv.y * 2.0 - 1.0);
        float zf_go = pow(fract(in.along * 0.0011 - u_time * 0.32), 10.0);
        zf_c = mix(zf_c, float3(1.0), 0.55 + 0.45 * zf_go);
        zf_a = (1.0 - smoothstep(0.55, 1.0, zf_v)) * (1.0 + zf_go);
        """ : "zf_a = 1.0 - smoothstep(0.45, 1.0, abs(zf_uv.y * 2.0 - 1.0));"
        road.addChildNode(node(roadMaterial(core, wide(curtain ? 4.2 : 2.6), depth: curtain || !chase), 6))
    }

    private func buildHead() {
        let m = Night.glow("""
        float zf_d = length(zf_uv - 0.5) * 2.0;
        float zf_b = 1.0 + 0.12 * sin(u_time * 3.0);
        zf_c = mix(float3(1.0, 0.62, 0.20), float3(1.0), smoothstep(0.42, 0.10, zf_d));
        zf_a = (1.0 - smoothstep(0.13, 0.17, zf_d)) * 1.3 + pow(saturate(1.0 - zf_d), 2.6) * 0.75 * zf_b;
        """, depth: false)
        head = Night.square(m, order: 8)
        head.constraints = [SCNBillboardConstraint()]
        let rm = Night.glow("""
        float zf_d = length(zf_uv - 0.5) * 2.0;
        float zf_a1 = fract(u_time * 0.38), zf_a2 = fract(u_time * 0.38 + 0.5);
        zf_c = float3(1.0, 0.80, 0.42);
        zf_a = (1.0 - smoothstep(0.0, 0.05, abs(zf_d - zf_a1))) * (1.0 - zf_a1) + (1.0 - smoothstep(0.0, 0.05, abs(zf_d - zf_a2))) * (1.0 - zf_a2);
        zf_a *= 0.75 * step(zf_d, 1.0);
        """)
        rings = Night.square(rm, order: 7)
        rings.eulerAngles.x = -.pi / 2
        for n in [head, rings] { world.addChildNode(n) }
        headClock = [m, rm]
    }
    private var headClock: [SCNMaterial] = []

    /// How many metres one screen point covers at `p`.
    private func perPoint(_ p: V3) -> Float {
        let front = camera.presentation.simdWorldFront
        return max(0.05, simd_dot(p - camera.simdPosition, simd_length(front) > 0 ? camera.simdWorldFront : V3(0, 0, -1)) / view.focal)
    }

    private func placeHead() {
        let k = perPoint(headAt) * view.scale
        head.simdPosition = headAt + V3(0, 4 * k, 0)
        head.simdScale = V3(repeating: 74 * k)
        rings.simdPosition = headAt + V3(0, 1, 0)
        rings.simdScale = V3(repeating: 92 * k)
    }

    private func stop(_ at: V3) {
        let n = Night.square(Night.glow("""
        float zf_d = length(zf_uv - 0.5) * 2.0;
        zf_c = float3(1.0);
        zf_a = 1.0 - smoothstep(0.10, 0.18, abs(zf_d - 0.72));
        """, depth: false), order: 7)
        n.constraints = [SCNBillboardConstraint()]
        n.simdPosition = at
        n.simdScale = V3(repeating: 13 * perPoint(at) * view.scale)
        marksNode.addChildNode(n)
    }

    private func beam(_ at: V3, finish: Bool) {
        let c = SIMD4(finish ? V3(repeating: 1) : Night.lin("89bfff"), 1), s = view.scale
        let m = roadMaterial("float zf_v = abs(in.along); zf_a = pow(1.0 - zf_uv.y, 1.5) * ((1.0 - smoothstep(0.10, 0.22, zf_v)) + pow(1.0 - zf_v, 3.0) * 0.45);",
            "float3 zf_side = normalize(scn_frame.inverseViewTransform[0].xyz); _geometry.position.xyz += zf_side * zf_u.x * \(9 * s) * zf_px; _geometry.position.y += zf_u.y * \((finish ? 130 : 96) * s) * zf_px;")
        let n = Night.mesh([at, at, at, at], [c, c, c, c], [[-1, 0], [1, 0], [-1, 1], [1, 1]], [0, 1, 2, 2, 1, 3], m, order: 7)
        n.boundingBox = (SCNVector3(-60000, -500, -60000), SCNVector3(60000, 900, 60000))
        marksNode.addChildNode(n)
    }

    /// A smooth line through the points.
    static func curve(_ c: [V3], _ steps: Int) -> [V3] {
        var out: [V3] = []
        for i in 1..<(c.count - 2) {
            let (a, b, d, e) = (c[i - 1], c[i], c[i + 1], c[i + 2])
            for k in 0..<steps {
                let t = Float(k) / Float(steps)
                let u = 2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * (t * t) + (3 * b - a - 3 * d + e) * (t * t * t)
                out.append(u * 0.5)
            }
        }
        return out
    }

    /// Where a mark is on the screen; `up` is a share of its beam. Nil behind the camera.
    func point(_ at: V3, up: Float) -> CGPoint? {
        let front = camera.simdWorldFront, from = at - camera.simdPosition, z = simd_dot(from, front)
        guard z > 30 else { return nil }
        let x = simd_dot(from, camera.simdWorldRight), y = simd_dot(from, camera.simdWorldUp)
        return CGPoint(x: CGFloat(Float(view.size.width) / 2 + view.focal * x / z), y: CGFloat(Float(view.size.height) / 2 - view.focal * y / z - up * 110 * view.scale))
    }

    // MARK: Drawing a moment

    func update(_ step: Float, still: Bool = false) {
        time += step
        let t = NSNumber(value: time)
        for m in clocked + roadMaterials + headClock { m.setValue(t, forKey: "u_time") }
        guard chase else { return }
        let k = still ? 1 : 1 - exp(-step * 1.6)
        headAt += (headGoal - headAt) * k
        var turn = (headingGoal - heading).truncatingRemainder(dividingBy: 2 * .pi)
        if turn > .pi { turn -= 2 * .pi } else if turn < -.pi { turn += 2 * .pi }
        heading += turn * (still ? 1 : 1 - exp(-step * 0.7))
        let front = V3(sin(heading), 0, -cos(heading))
        camera.simdPosition = headAt - front * trail + V3(0, view.height, 0)
        camera.simdOrientation = simd_quatf(angle: -heading, axis: V3(0, 1, 0)) * simd_quatf(angle: -view.pitch, axis: V3(1, 0, 0))
        ringOfTowers?.simdPosition = headAt
        placeHead()
    }
}
