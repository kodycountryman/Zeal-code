import SceneKit
import UIKit
import simd

// ─────────────────────────────────────────────────────────────────
// What Home's ridges and the Run road share: a camera set up in screen
// points, lines of light, water and sky. Distances are metres on the road
// and points on Home; y is up and the camera looks along -z.
// ─────────────────────────────────────────────────────────────────

typealias V3 = SIMD3<Float>

enum Night {
    /// "#rrggbb" as the straight-line light the shaders work in.
    static func lin(_ hex: String) -> V3 {
        let n = UInt32(hex.replacingOccurrences(of: "#", with: ""), radix: 16) ?? 0
        let c = [Float((n >> 16) & 255), Float((n >> 8) & 255), Float(n & 255)].map { pow(($0 / 255 + 0.055) / 1.055, 2.4) }
        return V3(c[0], c[1], c[2])
    }

    static func ramp(_ stops: [(Float, String)], _ t: Float) -> V3 {
        guard var last = stops.first else { return .one }
        for s in stops.dropFirst() {
            if t <= s.0 { return simd_mix(lin(last.1), lin(s.1), V3(repeating: max(0, (t - last.0) / max(0.0001, s.0 - last.0)))) }
            last = s
        }
        return lin(last.1)
    }

    /// The sky, drawn once per size: stops are shares of the screen from the top.
    static func sky(_ size: CGSize, _ stops: [(CGFloat, String)]) -> UIImage {
        let h = max(2, size.height / 4)
        return UIGraphicsImageRenderer(size: CGSize(width: 4, height: h)).image { c in
            let colors = stops.map { s -> CGColor in
                let n = UInt32(s.1, radix: 16) ?? 0
                return UIColor(red: CGFloat((n >> 16) & 255) / 255, green: CGFloat((n >> 8) & 255) / 255, blue: CGFloat(n & 255) / 255, alpha: 1).cgColor
            }
            guard let g = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: colors as CFArray, locations: stops.map { $0.0 }) else { return }
            c.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: h), options: [.drawsAfterEndLocation, .drawsBeforeStartLocation])
        }
    }

    /// A material that only glows. `body` sets `zf_c` (light) and `zf_a` (cover).
    static func glow(_ body: String, args: String = "", geometry: String? = nil, blend: SCNBlendMode = .add, depth: Bool = true) -> SCNMaterial {
        let m = SCNMaterial()
        m.lightingModel = .constant
        m.isDoubleSided = true
        m.blendMode = blend
        m.writesToDepthBuffer = false
        m.readsFromDepthBuffer = depth
        var mods: [SCNShaderModifierEntryPoint: String] = [.fragment: "#pragma arguments\nfloat u_time;\nfloat u_dim;\n\(args)\n#pragma declaration\n\(noise)\n#pragma body\nfloat3 zf_c = in.vertexColor.rgb; float zf_a = 1.0; float2 zf_uv = _surface.diffuseTexcoord;\n\(body)\n_output.color = float4(zf_c * zf_a * u_dim * _output.color.a, 0.0);"]
        if let geometry { mods[.geometry] = geometry }
        m.shaderModifiers = mods
        m.setValue(NSNumber(value: Float(0)), forKey: "u_time")
        m.setValue(NSNumber(value: Float(1)), forKey: "u_dim")
        return m
    }

    static let noise = """
    float zn_hash(float2 p) { p = fract(p * float2(0.1031, 0.1030) + 0.07); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13 + p.y); }
    float zn_noise(float2 p) { float2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(zn_hash(i), zn_hash(i + float2(1,0)), f.x), mix(zn_hash(i + float2(0,1)), zn_hash(i + float2(1,1)), f.x), f.y); }
    """

    /// A flat square, one unit across, for rings and points of light.
    static func square(_ material: SCNMaterial, order: Int) -> SCNNode {
        let white = SIMD4<Float>(repeating: 1)
        return mesh([[-0.5, -0.5, 0], [0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, 0.5, 0]], [white, white, white, white], [[0, 0], [1, 0], [0, 1], [1, 1]], [0, 1, 2, 2, 1, 3], material, order: order)
    }

    static func mesh(_ p: [V3], _ color: [SIMD4<Float>], _ uv: [SIMD2<Float>], _ index: [UInt32], _ material: SCNMaterial, order: Int) -> SCNNode {
        func source<T>(_ v: [T], _ kind: SCNGeometrySource.Semantic, _ n: Int) -> SCNGeometrySource {
            SCNGeometrySource(data: v.withUnsafeBufferPointer { Data(buffer: $0) }, semantic: kind, vectorCount: v.count, usesFloatComponents: true, componentsPerVector: n, bytesPerComponent: 4, dataOffset: 0, dataStride: MemoryLayout<T>.stride)
        }
        let g = SCNGeometry(sources: [source(p, .vertex, 3), source(color, .color, 4), source(uv, .texcoord, 2)],
                            elements: [SCNGeometryElement(indices: index, primitiveType: .triangles)])
        g.materials = [material]
        let n = SCNNode(geometry: g)
        n.renderingOrder = order
        n.castsShadow = false
        return n
    }
}

/// A camera described the way the screens are drawn: where the horizon sits and how high it stands.
struct ScreenCamera {
    /// The board every scene was drawn on.
    static let board = CGSize(width: 390, height: 844)
    let size: CGSize
    let height: Float
    let pitch: Float
    /// Focal length in points of this screen.
    let focal: Float
    /// Points on this screen for each point on the board.
    let scale: Float

    init(size: CGSize, horizon: Float, height: Float) {
        self.size = size
        self.height = height
        scale = Float(size.height / Self.board.height)
        focal = 905 * scale
        pitch = atan((422 - horizon) / 905)
    }

    func apply(_ node: SCNNode) {
        let c = node.camera ?? SCNCamera()
        c.projectionDirection = .vertical
        c.fieldOfView = CGFloat(2 * atan(Float(size.height) / 2 / focal) * 180 / .pi)
        c.zNear = 20
        c.zFar = 60000
        node.camera = c
        node.simdPosition = V3(0, height, 0)
        node.eulerAngles = SCNVector3(-pitch, 0, 0)
    }

    /// The way a point on the screen looks out into the scene.
    private func ray(_ x: Float, _ y: Float) -> V3 {
        let dx = (x - Float(size.width) / 2) / focal, dy = (Float(size.height) / 2 - y) / focal
        return V3(dx, -sin(pitch) + dy * cos(pitch), -(cos(pitch) + dy * sin(pitch)))
    }

    /// Screen point -> the ground under it.
    func ground(_ x: Float, _ y: Float) -> V3 { let r = ray(x, y), t = -height / r.y; return V3(r.x * t, 0, r.z * t) }

    /// Screen point -> the upright wall `away` from the camera.
    func wall(_ x: Float, _ y: Float, _ away: Float) -> V3 { let r = ray(x, y), t = -away / r.z; return V3(r.x * t, height + r.y * t, -away) }

    func screen(_ p: V3) -> CGPoint {
        let q = p - V3(0, height, 0), z = -q.z * cos(pitch) - q.y * sin(pitch), u = -q.z * sin(pitch) + q.y * cos(pitch)
        return CGPoint(x: CGFloat(Float(size.width) / 2 + focal * q.x / z), y: CGFloat(Float(size.height) / 2 - focal * u / z))
    }
}
