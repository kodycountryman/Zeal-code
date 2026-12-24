import SceneKit
import UIKit
import simd

// ─────────────────────────────────────────────────────────────────
// Home: this week's heartbeat in front, today as the big beat, and the
// weeks behind it as ridges. Every peak is a day's real training.
// ─────────────────────────────────────────────────────────────────

struct RidgeDay: Equatable {
    /// 0 for nothing, up to 1 for the hardest day shown.
    var effort: Float
    /// Still to come.
    var ahead = false
}

struct RidgeData: Equatable {
    /// Seven days with today in the middle, then the seven before those, and so on back.
    var weeks: [[RidgeDay]] = []
    var todayDone = false
}

final class RidgesEngine {
    let scene = SCNScene()
    let camera = SCNNode()
    private var view = ScreenCamera(size: ScreenCamera.board, horizon: 150, height: 150)
    private var lineY: Float = 300
    private var glows: [SCNMaterial] = []
    private var ridges: [(node: SCNNode, share: Float)] = []
    private var time: Float = 0
    private let world = SCNNode()

    /// The middle of each day on the board, today in the centre.
    static let dayX: [Float] = [20, 54, 88, 195, 302, 336, 368]
    private static let away: Float = 503
    private static let colors = ["6fb0ff", "62a0ff", "5a8cff", "5a78ff", "6467fb", "7058f0", "7a4fe2", "8049d2", "8544c0", "8640ab", "853c98"]
    /// The app's own beat.
    private static let mark: [SIMD2<Float>] = [[188, 466], [233, 378], [290, 530], [424, 262], [434, 392], [345, 640], [515, 436], [541, 464], [593, 406], [622, 465]]

    init() {
        camera.camera = SCNCamera()
        scene.rootNode.addChildNode(camera)
        scene.rootNode.addChildNode(world)
    }

    private func keep(_ m: SCNMaterial) -> SCNMaterial { glows.append(m); return m }

    func build(_ data: RidgeData, size: CGSize, lineY: Float) {
        guard size.width > 0, size.height > 0 else { return }
        self.lineY = lineY
        world.childNodes.forEach { $0.removeFromParentNode() }
        glows = []; ridges = []
        // Stand where the wall 503 away meets the water exactly on the line.
        view = ScreenCamera(size: size, horizon: 150, height: 150)
        let foot = view.wall(0, lineY, Self.away).y
        view = ScreenCamera(size: size, horizon: 150, height: 150 - foot)
        view.apply(camera)
        let horizon = CGFloat(150.0 / 844)
        scene.background.contents = Night.sky(size, [(0, "080b1a"), (horizon * 0.35, "10143a"), (horizon * 0.75, "24246a"), (horizon * 1.15, "3a2f86"), (0.3, "1a1a4a"), (1, "04050b")])
        water()
        let last = min(Self.colors.count, max(0, data.weeks.count - 1))
        if last > 0 { for k in stride(from: last, through: 1, by: -1) { ridge(k, data) } }
        front(data)
    }

    private func water() {
        let m = SCNMaterial()
        m.lightingModel = .constant
        m.shaderModifiers = [.surface: """
        #pragma arguments
        float u_time;
        #pragma declaration
        \(Night.noise)
        #pragma body
        float3 zf_w = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0)).xyz;
        float zf_far = smoothstep(900.0, 7000.0, -zf_w.z);
        float zf_r = zn_noise(float2(zf_w.x * 0.012, zf_w.z * 0.085 + u_time * 0.5)) * zn_noise(float2(zf_w.x * 0.03 + 9.0, zf_w.z * 0.05 - u_time * 0.35));
        float3 zf_c = float3(0.0016, 0.0022, 0.0055) + float3(0.012, 0.022, 0.085) * smoothstep(0.30, 0.75, zf_r) * smoothstep(260.0, 900.0, -zf_w.z);
        _surface.diffuse = float4(mix(zf_c, float3(0.030, 0.022, 0.130), zf_far * 0.75), 1.0);
        """]
        m.setValue(NSNumber(value: Float(0)), forKey: "u_time")
        let plane = SCNPlane(width: 30000, height: 26000)
        plane.materials = [keep(m)]
        let n = SCNNode(geometry: plane)
        n.eulerAngles.x = -.pi / 2
        n.position.z = -13000 + 400
        n.renderingOrder = 0
        world.addChildNode(n)
    }

    private func ridge(_ k: Int, _ data: RidgeData) {
        let d = 640 * pow(Float(1.2), Float(k - 1)), scale = sqrt(640 / d), W = Float(view.size.width), s = view.scale
        let foot = Float(view.screen(V3(0, 0, -d)).y), unit = d / view.focal
        let bright = 0.62 * pow(1 - Float(k) / Float(Self.colors.count + 3), 0.8)
        // Days line up down the page; the days either side belong to the weeks before and after.
        var beats: [(x: Float, h: Float)] = []
        for j in -4..<11 {
            let week = k + (j < 0 ? 1 : j > 6 ? -1 : 0), day = (j + 7) % 7
            guard week < data.weeks.count, day < data.weeks[week].count else { continue }
            let e = data.weeks[week][day]
            if e.effort > 0, !e.ahead { beats.append(((Float(j) + 0.5) * W / 7, (20 + 44 * e.effort) * s)) }
        }
        var p: [V3] = [], c: [SIMD4<Float>] = [], uv: [SIMD2<Float>] = [], idx: [UInt32] = []
        var lp: [V3] = [], lc: [SIMD4<Float>] = [], luv: [SIMD2<Float>] = [], li: [UInt32] = []
        let color = Night.lin(Self.colors[k - 1]), n = 300
        var tops: [V3] = []
        for i in 0...n {
            let x = -W * 0.7 + W * 2.4 * Float(i) / Float(n), sx = (x - W / 2) / scale + W / 2
            var h = (7 + 1.5 * sin(x / s * 0.05 + Float(k))) * s
            for b in beats {
                let u = (sx - b.x) / s
                guard abs(u) < 50 else { continue }
                h += b.h * (exp(-pow(u / 8.5, 2)) + 0.28 * exp(-pow((u - 17) / 6, 2)) + 0.2 * exp(-pow((u + 19) / 7, 2)))
            }
            // Room for today's beat to be read.
            if k < 9 { let w = (x - W / 2) / s; h *= 1 - 0.6 * exp(-pow(w / 62, 2)) }
            let q = view.wall(x, foot, d)
            tops.append(V3(q.x, h * scale * unit, -d))
        }
        for (i, q) in tops.enumerated() {
            p += [V3(q.x, 0, q.z - 1), V3(q.x, q.y, q.z - 1)]; uv += [[0, 0], [0, 1]]
            c += [SIMD4(color, bright), SIMD4(color, bright)]
            let a = tops[max(0, i - 1)], b = tops[min(n, i + 1)], t = simd_normalize(b - a), side = V3(-t.y, t.x, 0) * 4.2 * s * unit
            lp += [q - side, q + side]; luv += [[Float(i) / Float(n), 0], [Float(i) / Float(n), 1]]; lc += [SIMD4(color, bright), SIMD4(color, bright)]
            if i > 0 {
                let v = UInt32(i * 2)
                idx += [v - 2, v - 1, v, v, v - 1, v + 1]; li += [v - 2, v - 1, v, v, v - 1, v + 1]
            }
        }
        // The body of the ridge hides the ones behind it and catches a little light near its edge.
        let bodyM = SCNMaterial()
        bodyM.lightingModel = .constant
        bodyM.isDoubleSided = true
        bodyM.shaderModifiers = [.surface: """
        float zf_h = _surface.diffuseTexcoord.y;
        _surface.diffuse = float4(float3(0.0018, 0.0022, 0.0062) + in.vertexColor.rgb * pow(zf_h, 2.6) * in.vertexColor.a * 0.17, 1.0);
        """]
        let node = SCNNode()
        node.addChildNode(Night.mesh(p, c, uv, idx, bodyM, order: 1))
        let lineM = keep(Night.glow("""
        float zf_v = abs(zf_uv.y * 2.0 - 1.0);
        float zf_wave = 0.75 + 0.5 * zn_noise(float2(zf_uv.x * 14.0 - u_time * 0.35, u_time * 0.2));
        zf_a = (1.0 - smoothstep(0.10, 0.26, zf_v)) * 1.3 + pow(1.0 - zf_v, 3.0) * 0.55;
        zf_a *= in.vertexColor.a * zf_wave;
        """))
        node.addChildNode(Night.mesh(lp, lc, luv, li, lineM, order: 1))
        world.addChildNode(node)
        ridges.append((node, 1 - Self.away / d))
    }

    /// One sharp beat of `h` points at `x`.
    private func beat(_ x: Float, _ h: Float, _ w: Float) -> [SIMD2<Float>] {
        [[x - w, 0], [x - w * 0.45, 0], [x - w * 0.3, h * 0.2], [x - w * 0.16, -h * 0.06], [x, h], [x + w * 0.2, -h * 0.14], [x + w * 0.38, h * 0.2], [x + w * 0.55, 0], [x + w, 0]]
    }

    private func front(_ data: RidgeData) {
        let mid = Float(view.size.width) / 2, s = view.scale, week = data.weeks.first ?? []
        let half = 86 * s
        var before: [SIMD2<Float>] = [[-90 * s, 0]], after: [SIMD2<Float>] = [[mid + half, 0]]
        for (i, day) in week.enumerated() where i != 3 && day.effort > 0 && i < 7 {
            let x = mid + (Self.dayX[i] - 195) * s, h = (24 + 40 * day.effort) * s * (i > 3 ? 0.68 : 1)
            if i < 3 { before += beat(x, h, 15 * s) } else { after += beat(x, h, 15 * s) }
        }
        before.append([mid - half, 0]); after.append([Float(view.size.width) + 90 * s, 0])
        var today: [SIMD2<Float>] = [[mid - half, 0]]
        today += Self.mark.map { [mid + ($0.x - 405) * 0.35 * 0.92 * s, (466 - $0.y) * 0.35 * 1.28 * s] }
        today.append([mid + half, 0])
        let blue = Night.lin("89bfff"), white = Night.lin("b9dbff")
        let W = Float(view.size.width)
        light(before, width: 1.7 * s, glow: 15 * s, color: blue, power: 1.5, span: W)
        light(after, width: 1.5 * s, glow: 9 * s, color: blue, power: 0.42, span: W)
        light(today, width: 2.7 * s, glow: 26 * s, color: white, power: data.todayDone ? 2.4 : 1.7, span: W, echo: 0.2)
    }

    /// A line of light and its reflection. Each piece knows how far every pixel is from the line, so corners stay clean.
    private func light(_ line: [SIMD2<Float>], width: Float, glow: Float, color: V3, power: Float, span: Float, echo: Float = 0.34) {
        var p: [V3] = [], c: [SIMD4<Float>] = [], uv: [SIMD2<Float>] = [], idx: [UInt32] = [], ends: [SIMD2<Float>] = []
        for (a, b) in zip(line, line.dropFirst()) {
            let len = simd_length(b - a)
            guard len > 0.01 else { continue }
            let t = (b - a) / len, n = SIMD2(-t.y, t.x)
            for (along, across) in [(-glow, -glow), (-glow, glow), (len + glow, -glow), (len + glow, glow)] {
                let q = a + t * along + n * across
                p.append(view.wall(q.x, lineY - q.y, Self.away)); uv.append([along, across]); ends.append([len, q.x / span])
                c.append(SIMD4(color * power, 1))
            }
            let v = UInt32(p.count - 4)
            idx += [v, v + 1, v + 2, v + 2, v + 1, v + 3]
        }
        guard !p.isEmpty else { return }
        for mirror in [true, false] {
            let body = """
            float zf_x = max(max(-zf_uv.x, zf_uv.x - in.span.x), 0.0);
            float zf_d = length(float2(zf_x, zf_uv.y));
            float zf_core = 1.0 - smoothstep(\(width * 0.55), \(width * 0.55 + 0.9), zf_d);
            float zf_halo = pow(saturate(1.0 - zf_d / \(glow)), 3.6);
            // A pulse runs along the week, as it does on a monitor.
            float zf_p = fract(in.span.y * 0.62 - u_time * 0.22);
            float zf_pulse = pow(zf_p, 14.0) * 1.6;
            zf_c = mix(zf_c * float3(0.35, 0.62, 1.0), zf_c, zf_core);
            zf_a = zf_core * (1.0 + zf_pulse) + zf_halo * (0.40 + zf_pulse * 0.45);
            \(mirror ? "zf_a *= \(echo) * exp(-in.depth * \(0.022 / view.scale)) * (0.25 + 1.2 * zn_noise(float2(in.span.y * 26.0, in.depth * 0.16 + u_time * 1.1)));" : "")
            """
            let move = mirror ? "_geometry.position.x += (sin(_geometry.position.y * 0.11 + u_time * 1.6) + sin(_geometry.position.y * 0.047 - u_time)) * 2.2;" : ""
            // Brightest wins, so two pieces of one line do not add up where they meet.
            let m = keep(Night.glow(body, geometry: "#pragma arguments\nfloat u_time;\n#pragma varyings\nfloat2 span;\nfloat depth;\n#pragma body\nout.span = _geometry.texcoords[1];\nout.depth = max(_geometry.position.y, 0.0);\n\(move)", blend: .max, depth: false))
            let n = Night.mesh(p, c, uv, idx, m, order: mirror ? 2 : 4)
            if let g = n.geometry {
                let extra = SCNGeometrySource(data: ends.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: .texcoord, vectorCount: ends.count, usesFloatComponents: true, componentsPerVector: 2, bytesPerComponent: 4, dataOffset: 0, dataStride: 8)
                let both = SCNGeometry(sources: g.sources + [extra], elements: g.elements)
                both.materials = [m]
                n.geometry = both
            }
            if mirror { n.scale.y = -1 }
            world.addChildNode(n)
        }
    }

    func update(_ step: Float) {
        time += step
        let t = NSNumber(value: time)
        for m in glows { m.setValue(t, forKey: "u_time") }
        // The far weeks drift a little against the near ones; this week never moves, so the days stay under their beats.
        let sway = sin(time * 0.35) * 26
        for r in ridges {
            r.node.position.x = sway * r.share * 3
            r.node.scale.y = 1 + 0.045 * sin(time * 0.8 + r.share * 9)
        }
    }
}
