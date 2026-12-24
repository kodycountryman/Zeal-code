import Metal
import SceneKit
import UIKit
import simd

// ─────────────────────────────────────────────────────────────────
// The lifter made of light. Holds the scene and draws any moment of it.
// The bar is also the line that runs across the whole screen: outside the
// plates it bends back to `lineY`, where the Home and Run lines leave off.
// ─────────────────────────────────────────────────────────────────

struct LifterLayout: Equatable {
    var size = CGSize.zero
    /// Where the line meets both edges of the screen, points from the top.
    var lineY: CGFloat = 300
    /// Where the feet stand, points from the top.
    var footY: CGFloat = 580
    /// Points per metre.
    var scale: CGFloat = 187
}

final class LifterEngine {
    let scene = SCNScene()
    let camera = SCNNode()
    private let body: LifterBody
    private let turner = SCNNode()
    private let bodyNode = SCNNode()
    private var boneNodes: [SCNNode] = []
    private let paintBuffer: MTLBuffer
    private let skin = SCNMaterial()
    private var materials: [SCNMaterial] = []

    private var motions: [String: LifterMotion] = [:]
    private var motion: LifterMotion?
    private var motionName = ""
    private var clock: Float = 0
    private var lifeTime: Float = 0

    // Moving from one pose, camera or heat to the next.
    private var shown: [BonePlace] = []
    private var shownGear: [GearPlace] = []
    private var from: [BonePlace] = []
    private var blend: Float = 1
    private var yaw: Float = 0
    private var yawGoal: Float = 0
    private var pitch: Float = 0
    private var pitchGoal: Float = 0
    private var heat: [Float]
    private var heatGoal: [Float]
    private var barFade: Float = 0
    private var bellFade: Float = 0

    private let line = SCNNode(), lineGlow = SCNNode()
    private let barNode = SCNNode(), shaft = SCNNode()
    private var plateNodes: [SCNNode] = []
    private var plates: [Double] = []
    private var bells: [SCNNode] = []
    private let bench = SCNNode()

    var layout = LifterLayout() { didSet { if layout != oldValue { place(snap: oldValue.size == .zero) } } }

    init?(device: MTLDevice) {
        guard let body = LifterBody.shared, let buffer = device.makeBuffer(length: body.count * 16, options: .storageModeShared) else { return nil }
        self.body = body
        paintBuffer = buffer
        heat = [Float](repeating: 0, count: body.muscles.count)
        heatGoal = heat
        shown = body.rest.map { m in BonePlace(turn: simd_quatf(m), at: SIMD3(m.columns.3.x, m.columns.3.y, m.columns.3.z) * 0.963) }
        from = shown
        let cam = SCNCamera()
        cam.usesOrthographicProjection = true
        cam.zNear = 0.1
        cam.zFar = 30
        camera.camera = cam
        scene.rootNode.addChildNode(camera)
        scene.rootNode.addChildNode(turner)
        buildBody()
        buildGear()
        paintHeat()
    }

    // MARK: Building

    private func buildBody() {
        let n = body.count
        func source(_ v: [SIMD3<Float>], _ kind: SCNGeometrySource.Semantic) -> SCNGeometrySource {
            var flat = [Float](); flat.reserveCapacity(n * 3)
            for p in v { flat.append(p.x); flat.append(p.y); flat.append(p.z) }
            return SCNGeometrySource(data: flat.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: kind, vectorCount: n, usesFloatComponents: true, componentsPerVector: 3, bytesPerComponent: 4, dataOffset: 0, dataStride: 12)
        }
        // Fibre directions ride along as two texture coordinates; heat as the colour, rewritten in place as it changes.
        var fa = [Float](), fb = [Float]()
        for f in body.fibers { fa += [f.x, f.y]; fb += [f.z, 0] }
        func uv(_ v: [Float]) -> SCNGeometrySource {
            SCNGeometrySource(data: v.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: .texcoord, vectorCount: n, usesFloatComponents: true, componentsPerVector: 2, bytesPerComponent: 4, dataOffset: 0, dataStride: 8)
        }
        let color = SCNGeometrySource(buffer: paintBuffer, vertexFormat: .float4, semantic: .color, vertexCount: n, dataOffset: 0, dataStride: 16)
        let element = SCNGeometryElement(indices: body.triangles, primitiveType: .triangles)
        let geometry = SCNGeometry(sources: [source(body.positions, .vertex), source(body.normals, .normal), color, uv(fa), uv(fb)], elements: [element])
        skin.lightingModel = .constant
        skin.isDoubleSided = false
        skin.shaderModifiers = [.geometry: Self.fiberShader, .surface: Self.bodyShader]
        skin.setValue(NSNumber(value: Float(1)), forKey: "u_bright")
        geometry.materials = [skin]
        bodyNode.geometry = geometry
        for b in body.bones {
            let node = SCNNode()
            node.name = b
            boneNodes.append(node)
            turner.addChildNode(node)
        }
        let weights = SCNGeometrySource(data: Data(body.boneWeight.flatMap { w -> [UInt8] in withUnsafeBytes(of: Float(w) / 255) { Array($0) } }), semantic: .boneWeights, vectorCount: n, usesFloatComponents: true, componentsPerVector: 4, bytesPerComponent: 4, dataOffset: 0, dataStride: 16)
        let indices = SCNGeometrySource(data: Data(body.boneIndex), semantic: .boneIndices, vectorCount: n, usesFloatComponents: false, componentsPerVector: 4, bytesPerComponent: 1, dataOffset: 0, dataStride: 4)
        let skinner = SCNSkinner(baseGeometry: geometry, bones: boneNodes, boneInverseBindTransforms: body.inverseBind.map { NSValue(scnMatrix4: SCNMatrix4($0)) }, boneWeights: weights, boneIndices: indices)
        bodyNode.skinner = skinner
        bodyNode.boundingBox = (SCNVector3(-3, -3, -3), SCNVector3(3, 3, 3))
        turner.addChildNode(bodyNode)
    }

    private func light(_ shader: String, _ color: UIColor, add: Bool = true) -> SCNMaterial {
        let m = SCNMaterial()
        m.lightingModel = .constant
        m.diffuse.contents = color
        m.isDoubleSided = true
        m.shaderModifiers = [.fragment: shader]
        if add { m.blendMode = .add; m.writesToDepthBuffer = false }
        m.setValue(NSNumber(value: Float(1)), forKey: "u_dim")
        materials.append(m)
        return m
    }

    private func strip(_ height: Float) -> SCNGeometry {
        let n = 240, reach: Float = 2
        var p: [SCNVector3] = [], t: [CGPoint] = [], i: [Int32] = []
        for k in 0...n {
            let x = -reach + 2 * reach * Float(k) / Float(n)
            for (row, y) in [-height / 2, height / 2].enumerated() { p.append(SCNVector3(x, y, 0)); t.append(CGPoint(x: Double(k) / Double(n), y: Double(row))) }
            if k > 0 { let q = Int32(k * 2); i += [q - 2, q - 1, q, q, q - 1, q + 1] }
        }
        return SCNGeometry(sources: [SCNGeometrySource(vertices: p), SCNGeometrySource(textureCoordinates: t)], elements: [SCNGeometryElement(indices: i, primitiveType: .triangles)])
    }

    private func buildGear() {
        for (node, height, shader, order) in [(lineGlow, Float(0.30), Self.glowShader, 2), (line, Float(0.030), Self.coreShader, 3)] {
            let g = strip(height)
            let m = light(shader, Glow.blue)
            m.shaderModifiers = [.geometry: Self.bendShader, .fragment: shader]
            for (k, v) in ["u_edge": Float(0), "u_from": 0.62, "u_to": 1.0] { m.setValue(NSNumber(value: v), forKey: k) }
            g.materials = [m]
            node.geometry = g
            node.renderingOrder = order
            node.boundingBox = (SCNVector3(-3, -3, -1), SCNVector3(3, 3, 1))
            scene.rootNode.addChildNode(node)
        }
        turner.addChildNode(barNode)
        let rod = SCNCylinder(radius: 0.0135, height: 1.36)
        rod.materials = [solid(Glow.white)]
        shaft.geometry = rod
        shaft.eulerAngles.z = .pi / 2
        barNode.addChildNode(shaft)
        // The pad a bench press lies on.
        let pad = SCNBox(width: 0.31, height: 1.32, length: 0.09, chamferRadius: 0.04)
        let legs = [(-0.5), 0.5].map { y -> SCNNode in
            let n = SCNNode(geometry: SCNBox(width: 0.22, height: 0.06, length: 0.35, chamferRadius: 0.02))
            n.position = SCNVector3(0, Float(y) - 0.18, 0.175)
            return n
        }
        let padNode = SCNNode(geometry: pad)
        padNode.position = SCNVector3(0, -0.18, 0.395)
        for n in [padNode] + legs {
            let m = SCNMaterial()
            m.lightingModel = .constant
            m.shaderModifiers = [.surface: Self.padShader]
            n.geometry?.materials = [m]
            bench.addChildNode(n)
        }
        bench.opacity = 0
        turner.addChildNode(bench)
    }

    private func solid(_ color: UIColor) -> SCNMaterial {
        let m = light(Self.plateShader, color, add: false)
        return m
    }

    /// Radius and thickness of a plate, metres. A little bigger for the small ones than life, so they can be told apart.
    private static func plate(_ lb: Double) -> (r: CGFloat, t: CGFloat) {
        switch lb {
        case 45...: return (0.225, 0.052)
        case 35...: return (0.195, 0.046)
        case 25...: return (0.165, 0.042)
        case 10...: return (0.115, 0.032)
        case 5...: return (0.088, 0.026)
        default: return (0.068, 0.022)
        }
    }

    private func halo(_ w: CGFloat, _ h: CGFloat, corner: CGFloat, strength: Float) -> SCNNode {
        let pad: CGFloat = 0.13
        let g = SCNPlane(width: w + pad * 2, height: h + pad * 2)
        let m = light(Self.haloShader, Glow.blue)
        m.setValue(NSValue(cgSize: CGSize(width: w + pad * 2, height: h + pad * 2)), forKey: "u_size")
        m.setValue(NSNumber(value: Float(pad)), forKey: "u_pad")
        m.setValue(NSNumber(value: Float(corner)), forKey: "u_corner")
        m.setValue(NSNumber(value: strength), forKey: "u_strength")
        g.materials = [m]
        let n = SCNNode(geometry: g)
        n.renderingOrder = 2
        let b = SCNBillboardConstraint()
        n.constraints = [b]
        return n
    }

    /// The plates on one side, heaviest first; both sides are drawn. New ones slide on, taken ones slide off.
    func setPlates(_ next: [Double], animated: Bool) {
        guard next != plates else { return }
        var keep = 0
        while keep < min(next.count, plates.count), next[keep] == plates[keep] { keep += 1 }
        plates = next
        for node in plateNodes[(keep * 2)...] {
            let side: Float = node.position.x < 0 ? -1 : 1
            if animated {
                node.runAction(.sequence([.group([.moveBy(x: CGFloat(side * 0.4), y: 0, z: 0, duration: 0.22), .fadeOut(duration: 0.2)]), .removeFromParentNode()]))
            } else { node.removeFromParentNode() }
        }
        plateNodes.removeSubrange((keep * 2)...)
        var x: CGFloat = 0.46
        for (i, lb) in next.enumerated() {
            let (r, t) = Self.plate(lb)
            x += t / 2
            if i >= keep {
                for side in [-1.0, 1.0] as [CGFloat] {
                    let disc = SCNCylinder(radius: r, height: t * 0.9)
                    disc.radialSegmentCount = 64
                    disc.materials = [solid(Glow.plate)]
                    let turn = SCNNode(geometry: disc)
                    turn.eulerAngles.z = .pi / 2
                    let node = SCNNode()
                    node.addChildNode(turn)
                    node.addChildNode(halo(t, r * 2, corner: 0.012, strength: 0.5))
                    node.position = SCNVector3(Float(x * side), 0, 0)
                    barNode.addChildNode(node)
                    plateNodes.append(node)
                    if animated {
                        node.opacity = 0
                        node.position.x += Float(side) * 0.4
                        let on = SCNAction.moveBy(x: -side * 0.4, y: 0, z: 0, duration: 0.3)
                        on.timingMode = .easeOut
                        node.runAction(.sequence([.wait(duration: 0.06 * Double(i - keep)), .group([on, .fadeIn(duration: 0.15)])]))
                    }
                }
            }
            x += t / 2 + 0.006
        }
    }

    private func buildBells() {
        guard bells.isEmpty else { return }
        for _ in 0..<2 {
            let bell = SCNNode()
            let grip = SCNNode(geometry: SCNCylinder(radius: 0.015, height: 0.2))
            grip.geometry?.materials = [solid(Glow.white)]
            bell.addChildNode(grip)
            for y in [-0.105, 0.105] as [Float] {
                let head = SCNCylinder(radius: 0.062, height: 0.085)
                head.materials = [solid(Glow.plate)]
                let n = SCNNode(geometry: head)
                n.position.y = y
                n.addChildNode(halo(0.1, 0.12, corner: 0.03, strength: 0.42))
                bell.addChildNode(n)
            }
            bell.opacity = 0
            turner.addChildNode(bell)
            bells.append(bell)
        }
    }

    // MARK: What to show

    /// Sets again what may have been lost while the scene was being prepared.
    func resend() {
        let shown = bench.opacity
        bench.opacity = shown > 0.5 ? 0 : 1
        SCNTransaction.flush()
        bench.opacity = shown
    }

    /// "" is the standing lifter.
    func setMotion(_ name: String, animated: Bool) {
        guard name != motionName else { return }
        motionName = name
        if name.isEmpty { motion = nil } else {
            if motions[name] == nil, let m = LifterMotion(name, bones: body.bones.count) { motions[name] = m }
            motion = motions[name]
        }
        let held = motion?.pose(0).1.count ?? 0
        if held == 2 { buildBells() }
        from = shown
        blend = animated ? 0 : 1
        clock = 0
        pitchGoal = name.contains("bench") ? 0.86 : 0
        if !animated { pitch = pitchGoal; barFade = held == 1 ? 1 : 0; bellFade = held == 2 ? 1 : 0 }
        place(snap: !animated)
    }

    func setSide(back: Bool, animated: Bool) {
        yawGoal = back ? .pi : 0
        if !animated { yaw = yawGoal }
    }

    func setHeat(_ levels: [String: Double], animated: Bool) {
        heatGoal = body.muscles.map { Float(levels[$0] ?? 0) }
        if !animated { heat = heatGoal; paintHeat() }
    }

    private func paintHeat() {
        let out = paintBuffer.contents().bindMemory(to: SIMD4<Float>.self, capacity: body.count)
        let m = body.muscles.count
        let lit = heat.enumerated().filter { $0.element > 0.001 }
        body.paint.withUnsafeBufferPointer { paint in
            for i in 0..<body.count {
                var top: Float = 0
                for (k, level) in lit { top = max(top, Float(paint[i * m + k]) / 255 * level) }
                out[i] = SIMD4(top, 0, 0, 1)
            }
        }
    }

    // MARK: Drawing a moment

    private var bends = false

    private func place(snap: Bool) {
        guard layout.size.height > 0, layout.scale > 0 else { return }
        camera.camera?.orthographicScale = Double(layout.size.height / layout.scale / 2)
        if snap { update(0, still: true) }
    }

    /// Moves everything on by `step` seconds. `still` holds one good moment of the rep.
    func update(_ step: Float, still: Bool = false) {
        guard layout.size.height > 0 else { return }
        let ease = still ? 1 : 1 - exp(-step * 7)
        lifeTime += step
        clock = still ? (motion?.seconds ?? 0) * 0.5 * (motionName.contains("curl") || motionName.contains("squat") ? 0.8 : 0) : clock + step
        blend = still ? 1 : min(1, blend + step / 0.55)

        // Pose
        var next: [BonePlace], gear: [GearPlace] = []
        if let motion { (next, gear) = motion.pose(clock) } else {
            let breath = sin(lifeTime * 1.7) * 0.004
            next = body.rest.map { m in
                let at = SIMD3(m.columns.3.x, m.columns.3.y, m.columns.3.z) * 0.963
                let up = simd_smoothstep(1.0, 1.4, at.z)
                return BonePlace(turn: simd_quatf(m), at: at + SIMD3(0, -breath * 0.6, breath) * up)
            }
        }
        if blend < 1 {
            let t = blend * blend * (3 - 2 * blend)
            next = zip(from, next).map { BonePlace.mix($0, $1, t) }
        }
        shown = next
        let scale: Float = motion?.scale ?? 0.963
        for (node, place) in zip(boneNodes, next) {
            var m = simd_float4x4(place.turn)
            m.columns.0 *= scale; m.columns.1 *= scale; m.columns.2 *= scale
            m.columns.3 = SIMD4(place.at, 1)
            node.simdTransform = m
        }

        // Heat
        if heat != heatGoal {
            var moved: Float = 0
            for i in heat.indices { let d = (heatGoal[i] - heat[i]) * (still ? 1 : 1 - exp(-step * 5)); heat[i] += d; moved = max(moved, abs(heatGoal[i] - heat[i])) }
            if moved < 0.004 { heat = heatGoal }
            paintHeat()
        }

        // Turn and camera
        yaw += (yawGoal - yaw) * (still ? 1 : 1 - exp(-step * 4.5))
        pitch += (pitchGoal - pitch) * ease
        let sway: Float = motion == nil && !still ? sin(lifeTime * 0.55) * 0.3 : 0
        turner.eulerAngles.z = yaw + sway
        let up = SIMD3<Float>(0, sin(pitch), cos(pitch)), back = SIMD3<Float>(0, -cos(pitch), sin(pitch))
        let ppm = Float(layout.scale), half = Float(layout.size.height) / 2
        // Standing, the feet hold still on the floor. Lying down, the top of the press sits on the line.
        let standing = (Float(layout.footY) - half) / ppm
        let barTop = simd_dot(SIMD3<Float>(0, 0.089, 1.105), up)
        let lying = barTop + (Float(layout.lineY) - half) / ppm
        let lie = simd_smoothstep(0, 0.86, pitch)
        let height = standing * (1 - lie) + lying * lie
        let eye = up * height + back * 8
        camera.simdPosition = eye
        camera.simdOrientation = simd_quatf(simd_float3x3(SIMD3(1, 0, 0), up, back))
        bench.opacity = CGFloat(lie)

        // Bar and line
        let hasBar = gear.count == 1, hasBells = gear.count == 2
        barFade += ((hasBar ? 1 : 0) - barFade) * ease
        bellFade += ((hasBells ? 1 : 0) - bellFade) * ease
        if hasBar { shownGear = gear }
        if hasBells { for (n, g) in zip(bells, gear) { n.simdPosition = g.at; n.simdOrientation = simd_quatf(from: SIMD3(0, 1, 0), to: g.axis) } }
        bells.forEach { $0.opacity = CGFloat(bellFade) }
        barNode.opacity = CGFloat(barFade)
        barNode.isHidden = barFade < 0.01
        let edgeWorld = up * (height + (half - Float(layout.lineY)) / ppm)
        let edge = simd_dot(edgeWorld, up)
        let turned = simd_quatf(angle: yaw, axis: SIMD3(0, 0, 1))
        var middle = edgeWorld - back * 1.2
        if let bar = shownGear.first, barFade > 0.001 {
            barNode.simdPosition = bar.at
            let onBar = turned.act(bar.at)
            let rise = edge + (simd_dot(onBar, up) - edge) * barFade
            // Sits at the bar's own depth, so the neck and hands cover it as they should.
            middle = up * rise + back * (barFade > 0.5 ? simd_dot(onBar, back) : -1.2)
        }
        let bend = edge - simd_dot(middle, up)
        for n in [line, lineGlow] {
            n.simdPosition = middle
            n.simdOrientation = camera.simdOrientation
            n.geometry?.firstMaterial?.setValue(NSNumber(value: bend), forKey: "u_edge")
        }
        let wide = Float(layout.size.width) / ppm / 2
        for n in [line, lineGlow] {
            n.geometry?.firstMaterial?.setValue(NSNumber(value: min(0.72, wide * 0.7)), forKey: "u_from")
            n.geometry?.firstMaterial?.setValue(NSNumber(value: wide), forKey: "u_to")
        }
        // Halos belong to plates seen on edge; they fade while the lifter turns.
        let onEdge = pow(abs(cos(yaw + sway)), 6)
        for p in plateNodes where p.childNodes.count > 1 { p.childNodes[1].opacity = CGFloat(onEdge) }
    }
}

enum Glow {
    static let white = UIColor(red: 0.90, green: 0.95, blue: 1, alpha: 1)
    static let plate = UIColor(red: 0.54, green: 0.75, blue: 1, alpha: 1)
    static let blue = UIColor(red: 0.42, green: 0.66, blue: 1, alpha: 1)
}

extension LifterEngine {
    static let fiberShader = """
    #pragma varyings
    float3 fiber;
    #pragma body
    out.fiber = float3(_geometry.texcoords[0].x, _geometry.texcoords[0].y, _geometry.texcoords[1].x);
    """

    static let bodyShader = """
    #pragma arguments
    float u_bright;
    #pragma declaration
    float zf_hash(float3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float zf_noise(float3 x) {
        float3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(zf_hash(i), zf_hash(i + float3(1,0,0)), f.x), mix(zf_hash(i + float3(0,1,0)), zf_hash(i + float3(1,1,0)), f.x), f.y),
                   mix(mix(zf_hash(i + float3(0,0,1)), zf_hash(i + float3(1,0,1)), f.x), mix(zf_hash(i + float3(0,1,1)), zf_hash(i + float3(1,1,1)), f.x), f.y), f.z);
    }
    float3 zf_ramp(float x) {
        float3 a = float3(0.0), b = float3(0.023, 0.028, 0.48), c = float3(0.35, 0.03, 0.75), d = float3(1.0, 0.05, 0.21), e = float3(1.0, 0.32, 0.074);
        if (x < 0.14) return mix(a, b, x / 0.14);
        if (x < 0.32) return mix(b, c, (x - 0.14) / 0.18);
        if (x < 0.55) return mix(c, d, (x - 0.32) / 0.23);
        return mix(d, e, saturate((x - 0.55) / 0.30));
    }
    #pragma body
    float3 n = normalize(_surface.normal), v = normalize(_surface.view);
    float face = saturate(dot(n, v));
    float rim = pow(1.0 - face, 2.6);
    float right = saturate(dot(n, normalize(float3(0.85, 0.15, -0.35))));
    float left = saturate(dot(n, normalize(float3(-0.85, 0.05, -0.35))));
    float top = saturate(dot(n, normalize(float3(-0.25, 0.8, 0.55))));
    float shine = pow(saturate(dot(n, normalize(v + normalize(float3(-0.5, 0.75, 0.5))))), 26.0);
    float shine2 = pow(saturate(dot(n, normalize(v + normalize(float3(0.9, 0.35, 0.1))))), 18.0);
    float3 c = float3(0.004, 0.006, 0.013);
    c += float3(0.145, 0.39, 1.0) * rim * 0.80;
    c += float3(0.10, 0.24, 0.85) * right * right * 0.50 + float3(0.36, 0.13, 0.95) * left * left * 0.42;
    c += float3(0.05, 0.085, 0.16) * top * 0.20;
    c += float3(0.42, 0.62, 1.0) * shine * 0.22 + float3(0.30, 0.45, 1.0) * shine2 * 0.20;
    float strands = zf_noise(in.fiber * 2.2) * 0.65 + zf_noise(in.fiber * 5.1) * 0.35;
    float mask = in.vertexColor.r;
    float heat = mask * (0.16 + 1.10 * strands) * (0.42 + 0.62 * face);
    c += zf_ramp(heat) * 1.1;
    _surface.diffuse = float4(c * u_bright, 1.0);
    """

    static let padShader = """
    float3 n = normalize(_surface.normal), v = normalize(_surface.view);
    float rim = pow(1.0 - saturate(dot(n, v)), 2.0);
    _surface.diffuse = float4(float3(0.008, 0.012, 0.024) + float3(0.10, 0.26, 0.75) * rim * 0.5, 1.0);
    """

    static let plateShader = """
    #pragma arguments
    float u_dim;
    #pragma body
    float zf_face = saturate(dot(normalize(_surface.normal), normalize(_surface.view)));
    float3 zf_c = _output.color.rgb;
    _output.color = float4((zf_c * (0.35 + 0.65 * zf_face) + float3(0.30, 0.36, 0.30) * pow(zf_face, 5.0)) * u_dim, 1.0) * _output.color.a;
    """

    static let bendShader = """
    #pragma arguments
    float u_edge;
    float u_from;
    float u_to;
    #pragma body
    // The strip keeps its thickness round the bend.
    float zf_x = _geometry.position.x, zf_w = u_to - u_from;
    float zf_t = saturate((abs(zf_x) - u_from) / zf_w);
    float zf_s = u_edge * 6.0 * zf_t * (1.0 - zf_t) / zf_w * sign(zf_x);
    _geometry.position.y = u_edge * zf_t * zf_t * (3.0 - 2.0 * zf_t) + _geometry.position.y * sqrt(1.0 + zf_s * zf_s);
    """

    static let coreShader = """
    #pragma arguments
    float u_dim;
    #pragma body
    float zf_v = abs(_surface.diffuseTexcoord.y * 2.0 - 1.0);
    float zf_a = 1.0 - smoothstep(0.35, 1.0, zf_v);
    _output.color = float4(mix(float3(0.35, 0.60, 1.0), float3(0.92, 0.97, 1.0), saturate(1.6 - zf_v * 1.8)), 1.0) * zf_a * u_dim * _output.color.a;
    """

    static let glowShader = """
    #pragma arguments
    float u_dim;
    #pragma body
    float zf_v = abs(_surface.diffuseTexcoord.y * 2.0 - 1.0);
    float zf_a = pow(saturate(1.0 - zf_v), 4.6);
    _output.color = float4(0.09, 0.30, 1.0, 1.0) * zf_a * 0.8 * u_dim * _output.color.a;
    """

    static let haloShader = """
    #pragma arguments
    float u_dim;
    float2 u_size;
    float u_pad;
    float u_corner;
    float u_strength;
    #pragma body
    float2 zf_p = abs((_surface.diffuseTexcoord - 0.5) * u_size) - (u_size * 0.5 - u_pad) + u_corner;
    float zf_d = length(max(zf_p, 0.0)) + min(max(zf_p.x, zf_p.y), 0.0) - u_corner;
    float zf_a = pow(saturate(1.0 - max(zf_d, 0.0) / u_pad), 3.0);
    _output.color = float4(0.10, 0.32, 1.0, 1.0) * zf_a * u_strength * u_dim * _output.color.a;
    """
}
