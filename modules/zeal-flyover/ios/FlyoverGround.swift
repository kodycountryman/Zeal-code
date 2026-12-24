import MapKit
import Metal
import UIKit
import simd

// ─────────────────────────────────────────────────────────────────
// The ground: Apple satellite pictures around the route, plus a small map of
// "how far is this spot from the run, and when did the run pass it", which lets
// the shader light the world up behind the runner.
// ─────────────────────────────────────────────────────────────────

/// One square of ground: where it lies in the world, its picture, and which part of the picture to use.
struct FlyoverTile {
    let min: SIMD2<Float>
    let max: SIMD2<Float>
    let image: UIImage
    let uvMin: SIMD2<Float>
    let uvMax: SIMD2<Float>
}

struct FlyoverGround {
    var far: FlyoverTile?
    var near: [FlyoverTile] = []
    /// The edge of the world, for the fade into the sky.
    var halfSize: Float = 0
    var hasImagery: Bool { far != nil || !near.isEmpty }
}

enum FlyoverGroundLoader {
    /// Lit area on each side of the route, in world units.
    static let reach: Float = 5
    private static let margin: Float = 13
    private static let maxTiles = 9
    /// Pictures are kept while the app runs, so a replay or a saved video does not load them again.
    private static let cache: NSCache<NSString, CachedTile> = {
        let c = NSCache<NSString, CachedTile>()
        c.countLimit = 24
        return c
    }()
    private final class CachedTile { let tile: FlyoverTile; init(_ t: FlyoverTile) { tile = t } }

    static func halfSize(_ path: FlyoverPath) -> Float {
        max(path.maxXZ.x - path.minXZ.x, path.maxXZ.y - path.minXZ.y) * 1.9 + 55
    }

    static func load(_ path: FlyoverPath) async -> FlyoverGround {
        let half = halfSize(path)
        let squares = nearSquares(path)
        return await withTaskGroup(of: (Int, FlyoverTile?).self) { group in
            group.addTask { (-1, await tile(path, min: SIMD2(-half, -half), size: half * 2)) }
            for (i, square) in squares.origins.enumerated() {
                group.addTask { (i, await tile(path, min: square, size: squares.size)) }
            }
            var ground = FlyoverGround(halfSize: half)
            for await (i, tile) in group {
                guard let tile else { continue }
                if i < 0 { ground.far = tile } else { ground.near.append(tile) }
            }
            return ground
        }
    }

    /// Sharp squares only where the camera goes. They grow until there are few enough to hold in memory.
    private static func nearSquares(_ path: FlyoverPath) -> (origins: [SIMD2<Float>], size: Float) {
        var size: Float = 15
        while true {
            let lo = path.minXZ - margin, hi = path.maxXZ + margin
            let nx = max(1, Int(ceil((hi.x - lo.x) / size))), ny = max(1, Int(ceil((hi.y - lo.y) / size)))
            let offset = SIMD2(Float(nx) * size - (hi.x - lo.x), Float(ny) * size - (hi.y - lo.y)) / 2
            var origins: [SIMD2<Float>] = []
            for y in 0..<ny {
                for x in 0..<nx {
                    let a = lo - offset + SIMD2(Float(x), Float(y)) * size, b = a + size
                    let near = path.ground.contains { p in
                        let dx = max(a.x - p.x, 0, p.x - b.x), dz = max(a.y - p.z, 0, p.z - b.y)
                        return dx * dx + dz * dz < margin * margin * 0.6
                    }
                    if near { origins.append(a) }
                }
            }
            if origins.count <= maxTiles { return (origins, size) }
            size *= 1.18
        }
    }

    private static func tile(_ path: FlyoverPath, min lo: SIMD2<Float>, size: Float) async -> FlyoverTile? {
        let perUnit = 1 / path.unitsPerMapPoint
        let rect = MKMapRect(x: path.center.x + Double(lo.x) * perUnit, y: path.center.y + Double(lo.y) * perUnit,
                             width: Double(size) * perUnit, height: Double(size) * perUnit)
        guard MKMapRect.world.contains(rect) else { return nil }
        let key = "\(Int(rect.minX)),\(Int(rect.minY)),\(Int(rect.width))" as NSString
        if let hit = cache.object(forKey: key) { return hit.tile }

        let options = MKMapSnapshotter.Options()
        // Asks for a little more than needed: the edge holds Apple's credit, which the overlay shows instead.
        options.mapRect = rect.insetBy(dx: -rect.width * 0.06, dy: -rect.height * 0.06)
        options.size = CGSize(width: 1024, height: 1024)
        options.traitCollection = UITraitCollection(displayScale: 2)
        options.mapType = .satellite
        let snapshotter = MKMapSnapshotter(options: options)
        for attempt in 0..<2 {
            if let shot = try? await snapshotter.start(with: .global(qos: .userInitiated)) {
                let a = shot.point(for: MKMapPoint(x: rect.minX, y: rect.minY).coordinate)
                let b = shot.point(for: MKMapPoint(x: rect.maxX, y: rect.maxY).coordinate)
                let s = shot.image.size
                let tile = FlyoverTile(min: lo, max: lo + size, image: shot.image,
                                       uvMin: SIMD2(Float(a.x / s.width), Float(a.y / s.height)),
                                       uvMax: SIMD2(Float(b.x / s.width), Float(b.y / s.height)))
                cache.setObject(CachedTile(tile), forKey: key)
                return tile
            }
            if Task.isCancelled { return nil }
            if attempt == 0 { try? await Task.sleep(nanoseconds: 700_000_000) }
        }
        return nil
    }

    /// For each spot: when the run was nearest (0 to 1) and how far away it was (0 to 1 over `reach`),
    /// once for the first half of the run (red, green) and once for the second (blue, alpha).
    /// `rect` is (min x, min z, 1/width, 1/height).
    static func mask(_ path: FlyoverPath, device: MTLDevice) -> (texture: MTLTexture, rect: SIMD4<Float>)? {
        let lo = path.minXZ - reach * 1.1, hi = path.maxXZ + reach * 1.1
        let side = max(hi.x - lo.x, hi.y - lo.y)
        // The glow is soft, so a small route needs no more than this many pixels.
        let size = min(1024, max(256, Int(side * 20)))
        let origin = (lo + hi) / 2 - side / 2
        let px = Float(size) / side
        let radius = Int(ceil(reach * px))
        var pixels = [Float16](repeating: 1, count: size * size * 4)
        // Steps short enough that the line has no gaps.
        let steps = min(6000, max(400, Int(path.length / max(0.16, 2 / px))))

        for part in 0..<2 {
            var near = [Float](repeating: .infinity, count: size * size)
            var when = [Float](repeating: part == 0 ? 0 : 1, count: size * size)
            near.withUnsafeMutableBufferPointer { near in
                when.withUnsafeMutableBufferPointer { when in
                    for pass in 0..<2 {
                        // The second pass runs backward, so where the run repeats itself the earliest visit wins.
                        for k in 0...(steps / 2) {
                            let step = (pass == 0 ? k : steps / 2 - k) + part * (steps / 2)
                            let s = min(1, Float(step) / Float(steps / 2 * 2))
                            let p = path.groundAt(s)
                            let cx = (p.x - origin.x) * px, cy = (p.z - origin.y) * px
                            let x0 = max(0, Int(cx) - radius), x1 = min(size - 1, Int(cx) + radius)
                            let y0 = max(0, Int(cy) - radius), y1 = min(size - 1, Int(cy) + radius)
                            if x0 > x1 || y0 > y1 { continue }
                            for y in y0...y1 {
                                let dy = Float(y) + 0.5 - cy
                                for x in x0...x1 {
                                    let dx = Float(x) + 0.5 - cx, i = y * size + x
                                    let d = (dx * dx + dy * dy).squareRoot() / px
                                    if pass == 0 { if d < near[i] { near[i] = d } } else if d <= near[i] + 0.35 { when[i] = s }
                                }
                            }
                        }
                    }
                }
            }
            for i in 0..<(size * size) {
                pixels[i * 4 + part * 2] = Float16(when[i])
                pixels[i * 4 + part * 2 + 1] = Float16(min(1, near[i] / reach))
            }
        }
        let descriptor = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba16Float, width: size, height: size, mipmapped: false)
        descriptor.usage = .shaderRead
        guard let texture = device.makeTexture(descriptor: descriptor) else { return nil }
        pixels.withUnsafeBytes {
            texture.replace(region: MTLRegionMake2D(0, 0, size, size), mipmapLevel: 0, withBytes: $0.baseAddress!, bytesPerRow: size * 8)
        }
        return (texture, SIMD4(origin.x, origin.y, 1 / side, 1 / side))
    }
}
