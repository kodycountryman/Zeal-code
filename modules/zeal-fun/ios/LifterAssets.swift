import Foundation
import Metal
import SceneKit
import simd

// ─────────────────────────────────────────────────────────────────
// The lifter's files (ios/Assets, written by tools/export.py): one body
// with muscle regions painted on it, and one small file per exercise.
// ─────────────────────────────────────────────────────────────────

struct FileReader {
    let data: Data
    var at = 0

    init?(_ name: String) {
        guard let bundleURL = Bundle.main.url(forResource: "ZealFun", withExtension: "bundle") ?? Bundle(for: LifterBody.self).url(forResource: "ZealFun", withExtension: "bundle"),
              let url = Bundle(url: bundleURL)?.url(forResource: name, withExtension: "bin"),
              let packed = try? Data(contentsOf: url),
              let raw = try? (packed as NSData).decompressed(using: .zlib) as Data else { return nil }
        data = raw
    }

    mutating func header() -> [String: Any]? {
        guard let n = numbers(UInt32.self, 1)?.first, at + Int(n) <= data.count else { return nil }
        defer { at += Int(n) }
        return (try? JSONSerialization.jsonObject(with: data.subdata(in: at..<(at + Int(n))))) as? [String: Any]
    }

    mutating func numbers<T>(_ type: T.Type, _ count: Int) -> [T]? {
        let bytes = count * MemoryLayout<T>.stride
        guard count >= 0, at + bytes <= data.count else { return nil }
        defer { at += bytes }
        return Array(unsafeUninitializedCapacity: count) { buffer, done in
            data.copyBytes(to: UnsafeMutableRawBufferPointer(buffer), from: at..<(at + bytes))
            done = count
        }
    }
}

final class LifterBody {
    static let shared: LifterBody? = LifterBody()

    let count: Int
    let muscles: [String]
    let bones: [String]
    let positions: [SIMD3<Float>]
    let normals: [SIMD3<Float>]
    let fibers: [SIMD3<Float>]
    let boneIndex: [UInt8]
    let boneWeight: [UInt8]
    /// count x muscles, 0 to 255.
    let paint: [UInt8]
    let triangles: [UInt16]
    let inverseBind: [simd_float4x4]
    let rest: [simd_float4x4]

    private init?() {
        guard var file = FileReader("lifter"), let head = file.header(),
              let n = head["verts"] as? Int, let tris = head["tris"] as? Int, let bones = head["bones"] as? [String],
              let muscles = head["muscles"] as? [String], let reach = head["fiber"] as? Double,
              let bind = file.numbers(Float.self, bones.count * 16),
              let p = file.numbers(Int16.self, n * 3), let nn = file.numbers(Int8.self, n * 3),
              let bi = file.numbers(UInt8.self, n * 4), let bw = file.numbers(UInt8.self, n * 4),
              let f = file.numbers(Int16.self, n * 3), let paint = file.numbers(UInt8.self, n * muscles.count),
              let t = file.numbers(UInt16.self, tris * 3) else { return nil }
        count = n
        self.muscles = muscles
        self.bones = bones
        positions = (0..<n).map { SIMD3(Float(p[$0 * 3]), Float(p[$0 * 3 + 1]), Float(p[$0 * 3 + 2])) * (2 / 32767) }
        normals = (0..<n).map { simd_normalize(SIMD3(Float(nn[$0 * 3]), Float(nn[$0 * 3 + 1]), Float(nn[$0 * 3 + 2]))) }
        fibers = (0..<n).map { SIMD3(Float(f[$0 * 3]), Float(f[$0 * 3 + 1]), Float(f[$0 * 3 + 2])) * (Float(reach) / 32767) }
        boneIndex = bi
        boneWeight = bw
        self.paint = paint
        triangles = t
        inverseBind = (0..<bones.count).map { b in
            let r = (0..<4).map { SIMD4(bind[b * 16 + $0 * 4], bind[b * 16 + $0 * 4 + 1], bind[b * 16 + $0 * 4 + 2], bind[b * 16 + $0 * 4 + 3]) }
            return simd_float4x4(rows: r)
        }
        rest = inverseBind.map { $0.inverse }
    }
}

struct BonePlace {
    var turn: simd_quatf
    var at: SIMD3<Float>

    static func mix(_ a: BonePlace, _ b: BonePlace, _ t: Float) -> BonePlace {
        BonePlace(turn: simd_slerp(a.turn, b.turn, t), at: simd_mix(a.at, b.at, SIMD3(repeating: t)))
    }
}

/// What the hands hold: one bar, or two dumbbells.
struct GearPlace {
    var at: SIMD3<Float>
    var axis: SIMD3<Float>

    static func mix(_ a: GearPlace, _ b: GearPlace, _ t: Float) -> GearPlace {
        GearPlace(at: simd_mix(a.at, b.at, SIMD3(repeating: t)), axis: simd_normalize(simd_mix(a.axis, b.axis, SIMD3(repeating: t))))
    }
}

/// One rep that loops.
final class LifterMotion {
    let seconds: Float
    let scale: Float
    private let frames: Int
    private let fps: Float
    private let places: [[BonePlace]]
    private let gear: [[GearPlace]]

    init?(_ name: String, bones: Int) {
        guard var file = FileReader(name), let head = file.header(),
              let frames = head["frames"] as? Int, frames > 1, let fps = head["fps"] as? Double, let scale = head["scale"] as? Double,
              let reach = head["reach"] as? Double, let held = head["gear"] as? [String],
              let steps = file.numbers(Int16.self, bones * 7 * frames), let g = file.numbers(Float.self, held.count * 6 * frames) else { return nil }
        self.frames = frames
        self.fps = Float(fps)
        self.scale = Float(scale)
        seconds = Float(frames) / Float(fps)
        // Each number was stored as its step from the frame before.
        var values = [Float](repeating: 0, count: steps.count)
        for k in 0..<(bones * 7) {
            var sum = 0
            for f in 0..<frames { sum += Int(steps[k * frames + f]); values[k * frames + f] = Float(sum) / 32767 }
        }
        places = (0..<frames).map { f in
            (0..<bones).map { b in
                let v = { (c: Int) in values[(b * 7 + c) * frames + f] }
                return BonePlace(turn: simd_normalize(simd_quatf(ix: v(0), iy: v(1), iz: v(2), r: v(3))), at: SIMD3(v(4), v(5), v(6)) * Float(reach))
            }
        }
        gear = (0..<frames).map { f in
            held.indices.map { h in
                let i = (f * held.count + h) * 6
                return GearPlace(at: SIMD3(g[i], g[i + 1], g[i + 2]), axis: SIMD3(g[i + 3], g[i + 4], g[i + 5]))
            }
        }
    }

    func pose(_ time: Float) -> ([BonePlace], [GearPlace]) {
        let x = (time * fps).truncatingRemainder(dividingBy: Float(frames))
        let a = min(frames - 1, Int(x)), b = (a + 1) % frames, t = x - Float(a)
        return (zip(places[a], places[b]).map { BonePlace.mix($0, $1, t) }, zip(gear[a], gear[b]).map { GearPlace.mix($0, $1, t) })
    }
}
