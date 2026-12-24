import SceneKit
import UIKit
import simd

// ─────────────────────────────────────────────────────────────────
// The Flyover scene: a dark satellite world under the sky the run started in.
// The run burns across it as a wall of light (height = the hills, color = the
// pace), and the ground wakes up in color behind the runner.
//
// Everything is a function of the time `t`, so the live view and the saved video
// draw exactly the same frames, and scrubbing works in both directions.
// ─────────────────────────────────────────────────────────────────

final class FlyoverEngine {
    static let fieldOfView: Float = 58

    let path: FlyoverPath
    let scene = SCNScene()
    let cameraNode = SCNNode()

    private let mood: FlyoverMood
    private var materials: [SCNMaterial] = []       // everything that needs `u_head` and friends
    private let comet = SCNNode()
    private let core = SCNNode()
    private var sparks: [SCNNode] = []
    private var burst: [SCNNode] = []
    private let burstRing = SCNNode()

    private struct Beam {
        let time: Float
        let best: Bool
        let base: SIMD3<Float>
        let top: Float
        let beam: SCNNode
        let ring: SCNNode
        let label: SCNNode?
        let labelSize: SIMD2<Float>
    }
    private var beams: [Beam] = []

    init(path: FlyoverPath, ground: FlyoverGround, device: MTLDevice) {
        self.path = path
        mood = FlyoverMood.at(hour: path.script.startHour)
        buildSky()
        buildCamera()
        buildGround(ground, device: device)
        buildTrail()
        buildComet()
        buildBeams()
        update(0)
    }

    // MARK: Building

    private func buildSky() {
        scene.background.contents = mood.skyImage()
        scene.background.intensity = 1
    }

    private func buildCamera() {
        let camera = SCNCamera()
        camera.fieldOfView = CGFloat(Self.fieldOfView)
        camera.zNear = 0.1
        camera.zFar = 6000
        camera.wantsHDR = true
        camera.wantsExposureAdaptation = false
        camera.bloomThreshold = 0.72
        camera.bloomIntensity = 0.85
        camera.vignettingIntensity = 0.75
        camera.vignettingPower = 0.7
        cameraNode.camera = camera
        scene.rootNode.addChildNode(cameraNode)
    }

    /// The glow spreads by pixels, so it is set from the picture's height to look the same on a phone and in the video.
    private var aspect: Float { path.aspect }
    /// How high a label may go before it touches the title: 1 is the top edge, 0 the middle.
    var labelTop: Float = 0.55 { didSet { if labelTop != oldValue { aside = nil } } }
    private var aside: SIMD2<Float>?

    func setPixelHeight(_ height: CGFloat) {
        cameraNode.camera?.bloomBlurRadius = height / 95
    }

    private lazy var ramp: UIImage = {
        let colors = path.script.palette.map { UIColor(flyoverHex: $0) }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: CGSize(width: 2048, height: 4), format: format).image { ctx in
            for x in 0..<2048 {
                let f = Double(x) / 2047 * Double(path.count - 1), i = min(path.count - 2, Int(f))
                let a = path.script.points[i].heat, b = path.script.points[i + 1].heat
                UIColor.flyoverBlend(colors, CGFloat(a + (b - a) * (f - Double(i)))).setFill()
                ctx.fill(CGRect(x: x, y: 0, width: 1, height: 4))
            }
        }
    }()

    private func light(_ material: SCNMaterial) {
        material.lightingModel = .constant
        material.blendMode = .add
        material.isDoubleSided = true
        material.writesToDepthBuffer = false
        material.readsFromDepthBuffer = false
    }

    private func buildGround(_ ground: FlyoverGround, device: MTLDevice) {
        let half = ground.halfSize
        var tiles: [(FlyoverTile, Int)] = []
        if let far = ground.far { tiles.append((far, -20)) }
        tiles += ground.near.map { ($0, -19) }
        if !ground.hasImagery {
            // No connection: a drawn grid instead of satellite pictures.
            tiles = [(FlyoverTile(min: SIMD2(-half, -half), max: SIMD2(half, half), image: FlyoverArt.dot(size: 8, soft: false), uvMin: .zero, uvMax: SIMD2(1, 1)), -20)]
        }
        let mask = FlyoverGroundLoader.mask(path, device: device)
        for (tile, order) in tiles {
            let geometry = order == -20 ? Self.quad(tile, around: ground.near) : Self.quad(tile)
            let m = SCNMaterial()
            m.lightingModel = .constant
            m.blendMode = .alpha
            m.isDoubleSided = true
            m.writesToDepthBuffer = false
            m.readsFromDepthBuffer = false
            m.diffuse.contents = tile.image
            m.diffuse.wrapS = .clamp
            m.diffuse.wrapT = .clamp
            m.diffuse.mipFilter = .linear
            m.diffuse.maxAnisotropy = 8
            m.shaderModifiers = [.surface: Self.groundShader]
            if let mask {
                m.setValue(SCNMaterialProperty(contents: mask.texture), forKey: "u_mask")
                m.setValue(NSValue(scnVector4: SCNVector4(mask.rect.x, mask.rect.y, mask.rect.z, mask.rect.w)), forKey: "u_rect")
            }
            m.setValue(SCNMaterialProperty(contents: ramp), forKey: "u_ramp")
            m.setValue(NSNumber(value: FlyoverGroundLoader.reach), forKey: "u_reach")
            m.setValue(NSNumber(value: path.length), forKey: "u_length")
            m.setValue(NSNumber(value: half), forKey: "u_half")
            m.setValue(NSNumber(value: Float(ground.hasImagery ? 0 : 1)), forKey: "u_grid")
            m.setValue(NSValue(scnVector3: mood.linear(mood.ground)), forKey: "u_night")
            m.setValue(NSValue(scnVector3: mood.linear(mood.sun)), forKey: "u_sun")
            materials.append(m)
            geometry.materials = [m]
            let node = SCNNode(geometry: geometry)
            node.renderingOrder = order
            scene.rootNode.addChildNode(node)
        }
    }

    private func buildTrail() {
        // The wall of light.
        var positions: [SCNVector3] = [], uvs: [CGPoint] = [], normals: [SCNVector3] = []
        var linePositions: [SCNVector3] = [], topPositions: [SCNVector3] = []
        var indices: [Int32] = []
        let n = path.count
        for i in 0..<n {
            let p = path.ground[i], h = path.height[i]
            let a = path.ground[max(0, i - 1)], b = path.ground[min(n - 1, i + 1)]
            let dir = simd_length(b - a) > 1e-6 ? simd_normalize(b - a) : SIMD3<Float>(1, 0, 0)
            let side = SCNVector3(-dir.z, 0, dir.x)
            let u = CGFloat(i) / CGFloat(n - 1)
            positions += [SCNVector3(p.x, 0, p.z), SCNVector3(p.x, h, p.z)]
            linePositions += [SCNVector3(p.x, 0.01, p.z), SCNVector3(p.x, 0.01, p.z)]
            topPositions += [SCNVector3(p.x, h, p.z), SCNVector3(p.x, h, p.z)]
            uvs += [CGPoint(x: u, y: 0), CGPoint(x: u, y: 1)]
            normals += [side, side]
            if i > 0 {
                let k = Int32(i * 2)
                indices += [k - 2, k - 1, k, k, k - 1, k + 1]
            }
        }
        let element = SCNGeometryElement(indices: indices, primitiveType: .triangles)
        // Laps stack their light, so each one is dimmer.
        let dim = pow(1 / path.passes, 0.8)
        func strip(_ vertices: [SCNVector3], _ shaders: [SCNShaderModifierEntryPoint: String], order: Int) {
            let geometry = SCNGeometry(sources: [SCNGeometrySource(vertices: vertices), SCNGeometrySource(normals: normals), SCNGeometrySource(textureCoordinates: uvs)], elements: [element])
            let m = SCNMaterial()
            light(m)
            m.diffuse.contents = ramp
            m.diffuse.wrapS = .clamp
            m.shaderModifiers = shaders
            m.setValue(NSNumber(value: path.length), forKey: "u_length")
            m.setValue(NSNumber(value: dim), forKey: "u_dim")
            materials.append(m)
            geometry.materials = [m]
            let node = SCNNode(geometry: geometry)
            node.renderingOrder = order
            // Its corners move in the shader, so SceneKit's own bounds would hide it too early.
            node.boundingBox = (SCNVector3(path.minXZ.x - 5, -1, path.minXZ.y - 5), SCNVector3(path.maxXZ.x + 5, 12, path.maxXZ.y + 5))
            scene.rootNode.addChildNode(node)
        }
        strip(linePositions, [.geometry: Self.widenShader, .fragment: Self.lineShader], order: 1)
        strip(positions, [.fragment: Self.wallShader], order: 2)
        strip(topPositions, [.geometry: Self.widenShader, .fragment: Self.crestShader], order: 3)
    }

    private func sprite(_ image: UIImage, _ color: UIColor, size: CGFloat, order: Int, bright: CGFloat = 1) -> SCNNode {
        let plane = SCNPlane(width: size, height: size)
        let m = SCNMaterial()
        light(m)
        m.diffuse.contents = image
        m.multiply.contents = color
        m.diffuse.intensity = bright
        plane.materials = [m]
        let node = SCNNode(geometry: plane)
        node.renderingOrder = order
        return node
    }

    private func buildComet() {
        let glow = FlyoverArt.dot(size: 256, soft: true)
        comet.addChildNode(sprite(glow, UIColor(flyoverHex: "#ffd9a0"), size: 3.4, order: 10, bright: 0.55))
        core.addChildNode(sprite(glow, .white, size: 0.95, order: 11, bright: 2.2))
        scene.rootNode.addChildNode(comet)
        scene.rootNode.addChildNode(core)

        let spark = FlyoverArt.dot(size: 64, soft: true)
        for i in 0..<44 {
            let node = sprite(spark, UIColor(flyoverHex: i % 3 == 0 ? "#ffffff" : "#ffc46b"), size: 0.2, order: 9, bright: 1.6)
            sparks.append(node)
            scene.rootNode.addChildNode(node)
        }
        for i in 0..<70 {
            let node = sprite(spark, UIColor.flyoverBlend(path.script.palette.map { UIColor(flyoverHex: $0) }, CGFloat(i % 10) / 9), size: 0.42, order: 9, bright: 1.8)
            burst.append(node)
            scene.rootNode.addChildNode(node)
        }
        burstRing.addChildNode(flat(FlyoverArt.ring(), .white))
        scene.rootNode.addChildNode(burstRing)
    }

    /// A picture lying on the ground, 1 unit wide.
    private func flat(_ image: UIImage, _ color: UIColor) -> SCNNode {
        let node = sprite(image, color, size: 1, order: 4)
        node.eulerAngles.x = -.pi / 2
        node.position.y = 0.03
        return node
    }

    private func buildBeams() {
        let gold = UIColor(flyoverHex: "#ffd25e"), ice = UIColor(flyoverHex: "#a9d2ff")
        // Long runs label every fifth mile, so the numbers never pile up.
        let every = path.script.marks.count > 13 ? 5 : 1
        for (i, mark) in path.script.marks.enumerated() {
            let s = path.markProgress[i]
            let base = path.groundAt(s), top = path.heightAt(s)
            let color = mark.best ? gold : ice
            let plane = SCNPlane(width: mark.best ? 0.75 : 0.45, height: 1)
            let m = SCNMaterial()
            light(m)
            m.diffuse.contents = FlyoverArt.beam()
            m.multiply.contents = color
            m.diffuse.intensity = mark.best ? 1.7 : 1.1
            plane.materials = [m]
            let beam = SCNNode(geometry: plane)
            beam.pivot = SCNMatrix4MakeTranslation(0, -0.5, 0)
            beam.renderingOrder = 5
            scene.rootNode.addChildNode(beam)

            let ring = SCNNode()
            ring.simdPosition = base
            ring.addChildNode(flat(FlyoverArt.ring(), color))
            scene.rootNode.addChildNode(ring)

            var label: SCNNode?
            var size = SIMD2<Float>.zero
            if mark.best || (i + 1) % every == 0 {
                let image = FlyoverArt.label(title: mark.best ? "Fastest \(path.script.metric ? "km" : "mile")" : mark.title, detail: mark.detail, color: color)
                let plane = SCNPlane(width: 1, height: image.size.height / image.size.width)
                let m = SCNMaterial()
                m.lightingModel = .constant
                m.diffuse.contents = image
                m.isDoubleSided = true
                m.writesToDepthBuffer = false
                m.readsFromDepthBuffer = false
                plane.materials = [m]
                let node = SCNNode(geometry: plane)
                node.renderingOrder = 20
                scene.rootNode.addChildNode(node)
                label = node
                size = SIMD2(1, Float(image.size.height / image.size.width))
            }
            beams.append(Beam(time: path.markTime[i], best: mark.best, base: base, top: top, beam: beam, ring: ring, label: label, labelSize: size))
        }
    }

    // MARK: Every frame

    func update(_ t: Float) {
        SCNTransaction.begin()
        SCNTransaction.animationDuration = 0
        defer { SCNTransaction.commit() }

        let pose = path.pose(t)
        let eye = pose.position
        cameraNode.simdPosition = eye
        cameraNode.simdLook(at: pose.target, up: SIMD3(0, 1, 0), localFront: SIMD3(0, 0, -1))
        let facing = cameraNode.simdOrientation

        let s = path.head(t)
        let ground = path.groundAt(s)
        let headY = path.heightAt(s)
        let at = SIMD3(ground.x, headY, ground.z)
        let finish = clampf((t - path.chaseEnd) / 1.6)
        // From far away lines would vanish, so they grow with the camera's distance.
        let zoom = max(1, pose.dist / 11)
        // The light appears as the camera dives.
        let arrive = smoothf(path.intro * 0.35, path.intro, t)

        for m in materials {
            m.setValue(NSNumber(value: s), forKey: "u_head")
            m.setValue(NSNumber(value: t), forKey: "u_time")
            m.setValue(NSNumber(value: zoom), forKey: "u_zoom")
            m.setValue(NSNumber(value: finish), forKey: "u_finish")
            m.setValue(NSValue(scnVector3: SCNVector3(at.x, at.y, at.z)), forKey: "u_at")
            m.setValue(NSNumber(value: pose.dist), forKey: "u_dist")
            m.setValue(NSNumber(value: arrive), forKey: "u_lamp")
        }

        // The light itself breathes a little.
        let pulse = 1 + 0.08 * sin(t * 9) + 0.05 * sin(t * 23)
        let leave = 1 - 0.55 * finish
        comet.simdPosition = at
        comet.simdOrientation = facing
        comet.simdScale = SIMD3(repeating: max(0.001, zoom * pulse * arrive * leave))
        core.simdPosition = at
        core.simdOrientation = facing
        core.simdScale = SIMD3(repeating: max(0.001, zoom * arrive * leave))

        updateSparks(t, facing: facing)
        updateBurst(t, at: SIMD3(ground.x, 0, ground.z), top: headY, facing: facing, zoom: zoom)
        updateBeams(t, eye: eye, facing: facing, zoom: zoom)
    }

    private func updateSparks(_ t: Float, facing: simd_quatf) {
        let life: Float = 1.25, rate = Float(sparks.count) / life
        let newest = Int(floor(t * rate))
        for back in 0..<sparks.count {
            let k = newest - back
            let node = sparks[((k % sparks.count) + sparks.count) % sparks.count]
            let born = Float(k) / rate, age = (t - born) / life
            guard k > 0, born > path.intro, born < path.chaseEnd, age >= 0, age < 1 else { node.isHidden = true; continue }
            let s = path.head(born)
            var p = path.groundAt(s)
            p.y = path.heightAt(s)
            let a = Self.noise(k, 1) * 2 * .pi, out = 0.25 + 0.9 * Self.noise(k, 2), up = 0.5 + 1.5 * Self.noise(k, 3)
            p += SIMD3(cos(a) * out * age, up * age - 1.1 * age * age, sin(a) * out * age)
            node.isHidden = false
            node.simdPosition = p
            node.simdOrientation = facing
            node.simdScale = SIMD3(repeating: (0.5 + Self.noise(k, 4)) * (1 - age))
        }
    }

    private func updateBurst(_ t: Float, at: SIMD3<Float>, top: Float, facing: simd_quatf, zoom: Float) {
        let age = t - path.chaseEnd
        let life: Float = 2.6
        guard age > 0, age < life else {
            burst.forEach { $0.isHidden = true }
            burstRing.isHidden = true
            return
        }
        let k = age / life, out = 1 - pow(1 - k, 3)
        for (i, node) in burst.enumerated() {
            let a = Self.noise(i, 11) * 2 * .pi, el = Self.noise(i, 12) * 1.35, r = (3 + 5.5 * Self.noise(i, 13)) * out
            node.isHidden = false
            node.simdPosition = at + SIMD3(cos(a) * cos(el) * r, top + sin(el) * r - 3.2 * k * k, sin(a) * cos(el) * r)
            node.simdOrientation = facing
            node.simdScale = SIMD3(repeating: (0.6 + Self.noise(i, 14)) * (1 - k) * min(zoom, 3))
        }
        burstRing.isHidden = false
        burstRing.simdPosition = at
        burstRing.simdScale = SIMD3(repeating: 1 + 26 * out)
        burstRing.opacity = CGFloat(pow(1 - k, 1.5))
    }

    private func updateBeams(_ t: Float, eye: SIMD3<Float>, facing: simd_quatf, zoom: Float) {
        let right = facing.act(SIMD3<Float>(1, 0, 0))
        let ending = smoothf(path.chaseEnd, path.chaseEnd + 1.5, t)
        for (i, b) in beams.enumerated() {
            // Starts rising just before the light gets there.
            let age = t - b.time + 0.3
            guard age > 0 else {
                b.beam.isHidden = true; b.ring.isHidden = true; b.label?.isHidden = true
                continue
            }
            let rise = easeOutBack(age / 0.55)
            let tall = (b.best ? 8 : 5) * rise * mixf(1, min(zoom, 4), 0.6)
            b.beam.isHidden = false
            b.beam.simdPosition = b.base
            b.beam.simdOrientation = simd_quatf(angle: atan2(-right.z, right.x), axis: SIMD3(0, 1, 0))
            b.beam.simdScale = SIMD3(min(zoom, 5), max(0.001, tall), 1)
            // A flash, then a soft marker that stays.
            b.beam.opacity = CGFloat(mixf(1, b.best ? 0.75 : 0.42, smoothf(0.3, 1.6, age)))

            let ringAge = (age - 0.25) / 1.3
            b.ring.isHidden = !(ringAge > 0 && ringAge < 1)
            if ringAge > 0 && ringAge < 1 {
                b.ring.simdScale = SIMD3(repeating: 0.4 + (b.best ? 12 : 7) * (1 - pow(1 - ringAge, 3)))
                b.ring.opacity = CGFloat(pow(1 - ringAge, 1.6))
            }

            guard let label = b.label else { continue }
            let position = b.base + SIMD3(0, b.top + (b.best ? 1.7 : 1.35) * mixf(min(zoom, 2.5), zoom * 0.7, ending), 0)
            let spot = place(position, best: b.best, ending: ending, eye: eye, facing: facing)
            // Gone before the next one comes up, which matters in a short video.
            let life = i + 1 < beams.count ? clampf(beams[i + 1].time - b.time, 1.4, 4) : 4
            var show = smoothf(0, 0.3, age) * (1 - smoothf(life * 0.75, life, age)) * spot.seen
            // The fastest mile gets its name back in the closing shot.
            show = b.best ? max(show, smoothf(path.chaseEnd + 0.7, path.chaseEnd + 1.6, t)) : show * (1 - ending)
            label.isHidden = show < 0.01
            label.opacity = CGFloat(show)
            label.simdPosition = spot.at
            label.simdOrientation = facing
            // The same size on screen at any distance.
            let size = spot.depth * (b.best ? 0.3 : 0.23) * mixf(1, 0.62, ending) * mixf(0.6, 1, easeOutBack(age / 0.45))
            label.simdScale = SIMD3(repeating: size)
        }
    }

    /// Where a label goes: never off the sides or under the title and, in the closing shot, clear of the trail.
    /// `seen` drops to 0 as the camera passes it.
    private func place(_ position: SIMD3<Float>, best: Bool, ending: Float, eye: SIMD3<Float>, facing: simd_quatf) -> (at: SIMD3<Float>, depth: Float, seen: Float) {
        let halfH = tan(Self.fieldOfView * .pi / 360)
        // Points on screen: up is 1 at the top edge, across is 1 at the side edge.
        func screen(_ p: SIMD3<Float>, _ eye: SIMD3<Float>, _ facing: simd_quatf) -> (at: SIMD2<Float>, depth: Float) {
            let v = facing.inverse.act(p - eye), depth = max(0.1, -v.z)
            return (SIMD2(v.x / depth / (halfH * aspect), v.y / depth / halfH), -v.z)
        }
        let (from, depth) = screen(position, eye, facing)
        let limit = SIMD2<Float>(best ? 0.6 : 0.72, labelTop)
        var to = simd_clamp(from, SIMD2(-limit.x, -0.4), limit)
        let seen = smoothf(2, 5, depth) * smoothf(-0.4, -0.2, from.y)
        let far = max(3, depth)
        if best && ending > 0 {
            if aside == nil {
                // Chosen once, for the last frame, so it does not hop about as the camera turns
                // and a scrub gives the same picture as playing.
                let last = path.pose(path.total), camera = SCNNode()
                camera.simdPosition = last.position
                camera.simdLook(at: last.target, up: SIMD3(0, 1, 0), localFront: SIMD3(0, 0, -1))
                let trail = (0...120).map { screen(path.groundAt(Float($0) / 120), camera.simdPosition, camera.simdOrientation).at }
                let home = screen(position, camera.simdPosition, camera.simdOrientation).at
                var top: Float = -.infinity
                for x in stride(from: Float(-0.62), through: 0.62, by: 0.155) {
                    for y in stride(from: Float(-0.15), through: labelTop, by: 0.08) {
                        let spot = SIMD2(x, y)
                        // Measured against the label's own shape, which is wider than it is tall.
                        let room = trail.map { simd_length((($0 - spot) * SIMD2(1 / 0.24, 1 / 0.085))) }.min() ?? 9
                        let score = min(room, 1.7) * 3 - simd_length((spot - home) * SIMD2(aspect, 1)) * 2
                        if score > top { top = score; aside = spot }
                    }
                }
            }
            if let aside { to += (aside - to) * ending }
        }
        return (eye + facing.act(SIMD3(to.x * halfH * aspect, to.y * halfH, -1) * far), far, seen)
    }

    /// The same "random" number every time for the same input, so a scrub or an export repeats exactly.
    private static func noise(_ i: Int, _ salt: Int) -> Float {
        var x = UInt64(bitPattern: Int64(i &* 73856093 ^ salt &* 19349663)) &+ 0x9E3779B97F4A7C15
        x = (x ^ (x >> 30)) &* 0xBF58476D1CE4E5B9
        x = (x ^ (x >> 27)) &* 0x94D049BB133111EB
        return Float((x ^ (x >> 31)) % 10000) / 10000
    }

    /// The wide picture with holes where the sharp ones lie. Laid over each other, the haze would count twice.
    private static func quad(_ t: FlyoverTile, around holes: [FlyoverTile]) -> SCNGeometry {
        func lines(_ lo: Float, _ hi: Float, _ cuts: [Float]) -> [Float] {
            ([lo, hi] + cuts.filter { $0 > lo && $0 < hi }).sorted().reduce(into: []) { if $0.isEmpty || $1 - $0[$0.count - 1] > 0.01 { $0.append($1) } }
        }
        let xs = lines(t.min.x, t.max.x, holes.flatMap { [$0.min.x, $0.max.x] })
        let zs = lines(t.min.y, t.max.y, holes.flatMap { [$0.min.y, $0.max.y] })
        var v: [SCNVector3] = [], uvs: [CGPoint] = [], indices: [Int32] = []
        for z in zs {
            for x in xs {
                let k = (SIMD2(x, z) - t.min) / (t.max - t.min), uv = t.uvMin + (t.uvMax - t.uvMin) * k
                v.append(SCNVector3(x, 0, z))
                uvs.append(CGPoint(x: CGFloat(uv.x), y: CGFloat(uv.y)))
            }
        }
        for j in 0..<(zs.count - 1) {
            for i in 0..<(xs.count - 1) {
                let mid = SIMD2((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)
                if holes.contains(where: { mid.x > $0.min.x && mid.x < $0.max.x && mid.y > $0.min.y && mid.y < $0.max.y }) { continue }
                let a = Int32(j * xs.count + i), b = a + 1, c = a + Int32(xs.count), d = c + 1
                indices += [a, c, b, b, c, d]
            }
        }
        return SCNGeometry(sources: [SCNGeometrySource(vertices: v), SCNGeometrySource(textureCoordinates: uvs)],
                           elements: [SCNGeometryElement(indices: indices, primitiveType: .triangles)])
    }

    private static func quad(_ t: FlyoverTile) -> SCNGeometry {
        let v = [SCNVector3(t.min.x, 0, t.min.y), SCNVector3(t.max.x, 0, t.min.y), SCNVector3(t.min.x, 0, t.max.y), SCNVector3(t.max.x, 0, t.max.y)]
        func uv(_ x: Float, _ y: Float) -> CGPoint { CGPoint(x: CGFloat(x), y: CGFloat(y)) }
        let uvs = [uv(t.uvMin.x, t.uvMin.y), uv(t.uvMax.x, t.uvMin.y), uv(t.uvMin.x, t.uvMax.y), uv(t.uvMax.x, t.uvMax.y)]
        return SCNGeometry(sources: [SCNGeometrySource(vertices: v), SCNGeometrySource(textureCoordinates: uvs)],
                           elements: [SCNGeometryElement(indices: [Int32(0), 2, 1, 1, 2, 3], primitiveType: .triangles)])
    }

    // MARK: Shaders

    /// Dark, cool ground that lights up in real color where the run has been.
    private static let groundShader = """
    #pragma arguments
    texture2d<float> u_mask;
    texture2d<float> u_ramp;
    float4 u_rect;
    float u_head;
    float u_time;
    float u_zoom;
    float u_finish;
    float u_dist;
    float u_lamp;
    float u_reach;
    float u_length;
    float u_half;
    float u_grid;
    float3 u_at;
    float3 u_night;
    float3 u_sun;
    #pragma transparent
    #pragma body
    constexpr sampler smp(filter::linear, address::clamp_to_edge);
    float3 wp = (scn_frame.inverseViewTransform * float4(_surface.position, 1.0)).xyz;
    float2 muv = (wp.xz - u_rect.xy) * u_rect.zw;
    // First and second half of the run apart, so a loop closes without a seam.
    float4 m = u_mask.sample(smp, muv);
    float inside = step(0.0, muv.x) * step(muv.x, 1.0) * step(0.0, muv.y) * step(muv.y, 1.0);
    float2 away = mix(float2(u_reach), m.ga * u_reach, inside);

    float3 photo = _surface.diffuse.rgb;
    float grey = dot(photo, float3(0.3, 0.59, 0.11));
    float2 cell = abs(fract(wp.xz * 0.5) - 0.5);
    float lines = smoothstep(0.03 * max(1.0, u_zoom * 0.6), 0.0, 0.5 - max(cell.x, cell.y));
    photo = mix(photo, float3(0.05 + lines * 0.35), u_grid);
    grey = mix(grey, 0.03 + lines * 0.22, u_grid);

    // The wave of light: narrow at the runner, wide a moment later.
    float2 behind = max((u_head - m.rb) * u_length, 0.0);
    float2 spread = max(mix(u_reach * (1.0 - exp(-behind / 3.0)), float2(u_reach * 1.6), u_finish), 0.001);
    float2 glow = (1.0 - smoothstep(spread * 0.25, spread, away)) * step(0.0001, behind);
    float lit = max(glow.x, glow.y);
    float2 toHead = wp.xz - u_at.xz;
    float lamp = exp(-dot(toHead, toHead) / (5.0 * u_zoom)) * (1.0 - 0.7 * u_finish) * u_lamp;

    float3 night = mix(float3(grey), photo, 0.25) * u_night;
    float3 day = pow(photo, float3(0.92)) * u_sun;
    float3 color = mix(night, day, clamp(lit * 0.85 + lamp * 0.8, 0.0, 1.0));

    // Color from the wall spilling onto the ground.
    float2 spill = (0.5 * exp(-away * 1.5) + 0.06 * exp(-away * 0.5) * (1.0 - away / u_reach)) * smoothstep(0.0, 0.6, behind) * inside;
    float3 one = u_ramp.sample(smp, float2(m.r, 0.5)).rgb * spill.x;
    float3 two = u_ramp.sample(smp, float2(m.b, 0.5)).rgb * spill.y;
    color += max(one, two);

    // Fades into the horizon before the pictures end.
    float eye = length(_surface.position);
    float haze = smoothstep(u_dist * 1.9 + 8.0, u_dist * 3.0 + 45.0, eye);
    float edge = smoothstep(u_half * 0.72, u_half * 0.98, max(abs(wp.x), abs(wp.z)));
    // See-through, so the ground melts into whatever sky is behind it.
    float keep = 1.0 - max(haze, edge);
    _surface.diffuse = float4(color * keep, keep);
    """

    /// Gives the thin lines their width, growing with the camera's distance.
    private static let widenShader = """
    #pragma arguments
    float u_zoom;
    #pragma body
    _geometry.position.xyz += _geometry.normal * (_geometry.texcoords[0].y - 0.5) * 0.2 * u_zoom;
    """

    private static let wallShader = """
    #pragma arguments
    float u_dim;
    float u_head;
    float u_time;
    float u_length;
    float u_finish;
    #pragma transparent
    #pragma body
    float s = _surface.diffuseTexcoord.x;
    float v = _surface.diffuseTexcoord.y;
    float behind = (u_head - s) * u_length;
    float on = step(0.0, behind);
    // Curtains of light that sway like an aurora.
    float x = s * u_length;
    float sway = sin(x * 2.1 + u_time * 1.3) * 0.5 + sin(x * 5.3 - u_time * 1.9) * 0.3 + sin(x * 11.7 + u_time * 2.7) * 0.2;
    float curtain = 0.62 + 0.38 * sway;
    float body = (0.10 + 0.55 * pow(v, 2.2)) * curtain + 0.12 * exp(-v * 9.0);
    float hot = exp(-max(behind, 0.0) * 0.9);
    float3 color = _surface.diffuse.rgb * body * (1.0 + 1.6 * hot) + float3(1.0, 0.92, 0.8) * hot * (0.15 + 0.5 * v);
    color *= on * (1.0 + 0.35 * u_finish);
    _output.color = float4(color * u_dim, 0.0);
    """

    private static let crestShader = """
    #pragma arguments
    float u_dim;
    float u_head;
    float u_length;
    float u_time;
    float u_finish;
    #pragma transparent
    #pragma body
    float s = _surface.diffuseTexcoord.x;
    float across = abs(_surface.diffuseTexcoord.y - 0.5) * 2.0;
    float behind = (u_head - s) * u_length;
    float hot = exp(-max(behind, 0.0) * 0.8);
    float line = pow(1.0 - across, 1.3);
    // Pulses of light that run along the finished trail.
    float run = pow(0.5 + 0.5 * sin(s * u_length * 0.35 - u_time * 3.2), 18.0);
    float3 color = _surface.diffuse.rgb * (1.15 + 0.9 * run) + float3(1.0, 0.95, 0.88) * (hot * 1.8 + run * 0.25);
    _output.color = float4(color * line * step(0.0, behind) * u_dim, 0.0);
    """

    /// The road ahead: faint until the light has passed.
    private static let lineShader = """
    #pragma arguments
    float u_dim;
    float u_head;
    float u_length;
    float u_finish;
    #pragma transparent
    #pragma body
    float s = _surface.diffuseTexcoord.x;
    float across = abs(_surface.diffuseTexcoord.y - 0.5) * 2.0;
    float ahead = step(u_head, s);
    float line = pow(1.0 - across, 1.6);
    _output.color = float4(mix(_surface.diffuse.rgb * 0.35, float3(0.20, 0.24, 0.30), ahead) * line * u_dim, 0.0);
    """
}

// MARK: - Sky and light by time of day

struct FlyoverMood {
    let zenith: UIColor, middle: UIColor, horizon: UIColor
    /// Tint of the sleeping ground, and of the ground the run has lit.
    let ground: UIColor, sun: UIColor
    let stars: CGFloat
    /// Where the sun sits along the sky picture, or nil.
    let sunSide: CGFloat?

    static func at(hour: Double) -> FlyoverMood {
        func mood(_ z: String, _ m: String, _ h: String, _ g: String, _ s: String, _ stars: CGFloat, _ side: CGFloat? = nil) -> FlyoverMood {
            FlyoverMood(zenith: .init(flyoverHex: z), middle: .init(flyoverHex: m), horizon: .init(flyoverHex: h), ground: .init(flyoverHex: g), sun: .init(flyoverHex: s), stars: stars, sunSide: side)
        }
        switch hour {
        case 5..<9: return mood("#070b22", "#332a5c", "#b8623f", "#6f7bb0", "#ffe3c4", 0.55, 0.75)      // sunrise
        case 9..<16: return mood("#04101f", "#0d3150", "#2f6d8f", "#6c8fb4", "#fff4e2", 0.2)      // daytime, kept dark
        case 16..<20: return mood("#090a26", "#4a2160", "#c4566a", "#7f74ae", "#ffd9b5", 0.55, 0.25)    // sunset
        default: return mood("#02030b", "#07112a", "#17305a", "#6a83b8", "#e6edff", 1)            // night
        }
    }

    func linear(_ color: UIColor) -> SCNVector3 {
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0
        color.getRed(&r, green: &g, blue: &b, alpha: nil)
        func lin(_ v: CGFloat) -> Float { Float(v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4)) }
        return SCNVector3(lin(r), lin(g), lin(b))
    }

    /// A wrap-around sky: glow at the horizon, stars above.
    func skyImage() -> UIImage {
        let size = CGSize(width: 2048, height: 1024)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            let gradient = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: [zenith.cgColor, zenith.cgColor, middle.cgColor, horizon.cgColor, horizon.cgColor] as CFArray, locations: [0, 0.2, 0.41, 0.5, 1])!
            ctx.cgContext.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
            if let sunSide {
                // Brighter where the sun is: east in the morning, west in the evening.
                let center = CGPoint(x: size.width * sunSide, y: size.height * 0.5)
                let glow = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: [sun.withAlphaComponent(0.6).cgColor, horizon.withAlphaComponent(0.45).cgColor, horizon.withAlphaComponent(0).cgColor] as CFArray, locations: [0, 0.3, 1])!
                ctx.cgContext.drawRadialGradient(glow, startCenter: center, startRadius: 0, endCenter: center, endRadius: 420, options: [])
            }
            var seed: UInt64 = 7
            func next() -> CGFloat { seed = seed &* 6364136223846793005 &+ 1442695040888963407; return CGFloat((seed >> 33) % 10000) / 10000 }
            for _ in 0..<900 {
                let y = pow(next(), 0.8) * 0.47, x = next(), r = 0.5 + 1.1 * pow(next(), 4), a = next()
                UIColor(white: 1, alpha: stars * (0.2 + 0.8 * a) * (1 - pow(y / 0.48, 3))).setFill()
                ctx.cgContext.fillEllipse(in: CGRect(x: x * size.width - r, y: y * size.height - r, width: r * 2, height: r * 2))
            }
        }
    }
}

// MARK: - Small pictures

enum FlyoverArt {
    static func dot(size: CGFloat, soft: Bool) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: CGSize(width: size, height: size), format: format).image { ctx in
            UIColor.black.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
            guard soft else { return }
            let stops: [(CGFloat, CGFloat)] = [(0, 1), (0.12, 0.85), (0.3, 0.32), (0.55, 0.08), (0.8, 0.015), (1, 0)]
            let gradient = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: stops.map { UIColor(white: $0.1, alpha: 1).cgColor } as CFArray, locations: stops.map(\.0))!
            let c = CGPoint(x: size / 2, y: size / 2)
            ctx.cgContext.drawRadialGradient(gradient, startCenter: c, startRadius: 0, endCenter: c, endRadius: size / 2, options: [])
        }
    }

    static func ring() -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = true
        return UIGraphicsImageRenderer(size: CGSize(width: 512, height: 512), format: format).image { ctx in
            UIColor.black.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: 512, height: 512))
            let stops: [(CGFloat, CGFloat)] = [(0, 0), (0.6, 0.02), (0.9, 0.3), (0.955, 0.95), (0.985, 0.2), (1, 0)]
            let gradient = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: stops.map { UIColor(white: $0.1, alpha: 1).cgColor } as CFArray, locations: stops.map(\.0))!
            ctx.cgContext.drawRadialGradient(gradient, startCenter: CGPoint(x: 256, y: 256), startRadius: 0, endCenter: CGPoint(x: 256, y: 256), endRadius: 256, options: [])
        }
    }

    /// Bright at the foot, gone at the top, soft at the sides.
    static func beam() -> UIImage {
        let w = 64, h = 256
        var pixels = [UInt8](repeating: 255, count: w * h * 4)
        for y in 0..<h {
            for x in 0..<w {
                let side = 1 - abs(Double(x) + 0.5 - Double(w) / 2) / (Double(w) / 2)
                let up = Double(y) / Double(h - 1)          // 0 at the top
                let v = (0.35 * pow(side, 1.6) + 0.65 * pow(side, 7)) * pow(up, 1.35)
                let b = UInt8(max(0, min(255, v * 255))), i = (y * w + x) * 4
                pixels[i] = b; pixels[i + 1] = b; pixels[i + 2] = b
            }
        }
        let ctx = CGContext(data: &pixels, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        return UIImage(cgImage: ctx.makeImage()!)
    }

    static func label(title: String, detail: String, color: UIColor) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        format.opaque = false
        let size = CGSize(width: 300, height: 150)
        return UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            let style = NSMutableParagraphStyle()
            style.alignment = .center
            ctx.cgContext.setShadow(offset: .zero, blur: 10, color: UIColor.black.withAlphaComponent(0.7).cgColor)
            (title as NSString).draw(in: CGRect(x: 0, y: 14, width: 300, height: 40), withAttributes: [.font: FlyoverFont.semibold(30), .foregroundColor: color, .paragraphStyle: style])
            (detail as NSString).draw(in: CGRect(x: 0, y: 46, width: 300, height: 90), withAttributes: [.font: FlyoverFont.heavy(72), .foregroundColor: UIColor.white, .paragraphStyle: style, .kern: -1.5])
        }
    }
}

extension UIColor {
    convenience init(flyoverHex hex: String) {
        let v = UInt32(hex.replacingOccurrences(of: "#", with: "").prefix(6), radix: 16) ?? 0xffffff
        self.init(red: CGFloat((v >> 16) & 255) / 255, green: CGFloat((v >> 8) & 255) / 255, blue: CGFloat(v & 255) / 255, alpha: 1)
    }
    static func flyoverBlend(_ colors: [UIColor], _ t: CGFloat) -> UIColor {
        let f = max(0, min(1, t)) * CGFloat(colors.count - 1), i = min(colors.count - 2, Int(f)), k = f - CGFloat(i)
        func rgb(_ color: UIColor) -> [CGFloat] {
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0
            color.getRed(&r, green: &g, blue: &b, alpha: nil)
            return [r, g, b]
        }
        let a = rgb(colors[i]), b = rgb(colors[i + 1])
        return UIColor(red: a[0] + (b[0] - a[0]) * k, green: a[1] + (b[1] - a[1]) * k, blue: a[2] + (b[2] - a[2]) * k, alpha: 1)
    }
}
