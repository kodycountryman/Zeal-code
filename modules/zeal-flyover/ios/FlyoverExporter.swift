import AVFoundation
import CoreVideo
import Metal
import SceneKit
import UIKit

// ─────────────────────────────────────────────────────────────────
// Draws the flyover frame by frame into a 1080 x 1920 video. It does not record
// the screen, so a slow phone takes longer but never drops a frame.
// ─────────────────────────────────────────────────────────────────

@MainActor
final class FlyoverExporter {
    enum Failure: Error { case setup, writing, cancelled }

    static let size = CGSize(width: 1080, height: 1920)
    private static let fps: Int32 = 30

    private let engine: FlyoverEngine
    private let hud: FlyoverHUDView
    private let device: MTLDevice
    private let renderer: SCNRenderer
    private let queue: MTLCommandQueue
    private var cache: CVMetalTextureCache?
    var cancelled = false
    /// True while a video is being made: the preview behind it holds still and leaves the graphics chip alone.
    private(set) static var working = false

    init(path: FlyoverPath, ground: FlyoverGround, device: MTLDevice, showsStats: Bool) throws {
        self.device = device
        guard let queue = device.makeCommandQueue() else { throw Failure.setup }
        self.queue = queue
        engine = FlyoverEngine(path: path, ground: ground, device: device)
        engine.setPixelHeight(Self.size.height)
        renderer = SCNRenderer(device: device, options: nil)
        renderer.scene = engine.scene
        renderer.pointOfView = engine.cameraNode
        hud = FlyoverHUDView(path: path)
        hud.frame = CGRect(x: 0, y: 0, width: 360, height: 640)
        hud.showsStats = showsStats
        hud.layoutIfNeeded()
        CVMetalTextureCacheCreate(nil, nil, device, nil, &cache)
    }

    /// One finished frame (scene plus words) in `buffer`.
    func draw(_ t: Float, into buffer: CVPixelBuffer) throws {
        try finish(t, buffer, start(t, into: buffer))
    }

    /// Sends the 3D part of a frame to the graphics chip and returns without waiting for it.
    private func start(_ t: Float, into buffer: CVPixelBuffer) throws -> MTLCommandBuffer {
        engine.update(t)
        let w = Int(Self.size.width), h = Int(Self.size.height)
        var wrapped: CVMetalTexture?
        guard let cache,
              CVMetalTextureCacheCreateTextureFromImage(nil, cache, buffer, nil, .bgra8Unorm_srgb, w, h, 0, &wrapped) == kCVReturnSuccess,
              let wrapped, let target = CVMetalTextureGetTexture(wrapped),
              let commands = queue.makeCommandBuffer() else { throw Failure.setup }
        let pass = MTLRenderPassDescriptor()
        pass.colorAttachments[0].texture = target
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].storeAction = .store
        pass.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 1)
        renderer.render(atTime: TimeInterval(t), viewport: CGRect(origin: .zero, size: Self.size), commandBuffer: commands, passDescriptor: pass)
        commands.commit()
        return commands
    }

    /// Waits for the 3D part, then draws the words over it.
    private func finish(_ t: Float, _ buffer: CVPixelBuffer, _ commands: MTLCommandBuffer) throws {
        commands.waitUntilCompleted()
        if let error = commands.error { throw error }
        let w = Int(Self.size.width), h = Int(Self.size.height)
        hud.update(t)
        CVPixelBufferLockBaseAddress(buffer, [])
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        guard let ctx = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: w, height: h, bitsPerComponent: 8,
                                  bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue) else { throw Failure.setup }
        ctx.translateBy(x: 0, y: CGFloat(h))
        ctx.scaleBy(x: CGFloat(w) / hud.bounds.width, y: -CGFloat(h) / hud.bounds.height)
        hud.layer.render(in: ctx)
    }

    static func makeBuffer() -> CVPixelBuffer? {
        var buffer: CVPixelBuffer?
        CVPixelBufferCreate(nil, Int(size.width), Int(size.height), kCVPixelFormatType_32BGRA,
                            [kCVPixelBufferMetalCompatibilityKey: true, kCVPixelBufferIOSurfacePropertiesKey: [:]] as CFDictionary, &buffer)
        return buffer
    }

    func export(to url: URL, progress: @escaping (Double) -> Void) async throws {
        try? FileManager.default.removeItem(at: url)
        let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
            AVVideoCodecKey: AVVideoCodecType.h264,
            AVVideoWidthKey: Int(Self.size.width),
            AVVideoHeightKey: Int(Self.size.height),
            AVVideoColorPropertiesKey: [
                AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
                AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
                AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
            ],
            AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 10_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel],
        ])
        input.expectsMediaDataInRealTime = false
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
            kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
            kCVPixelBufferWidthKey as String: Int(Self.size.width),
            kCVPixelBufferHeightKey as String: Int(Self.size.height),
            kCVPixelBufferMetalCompatibilityKey as String: true,
            kCVPixelBufferIOSurfacePropertiesKey as String: [:] as [String: Any],
        ])
        guard writer.canAdd(input) else { throw Failure.setup }
        writer.add(input)
        guard writer.startWriting() else { throw writer.error ?? Failure.writing }
        writer.startSession(atSourceTime: .zero)

        Self.working = true
        defer { Self.working = false }
        do {
            let frames = Int(engine.path.total * Float(Self.fps))
            // The next frame's 3D is drawn while this one gets its words, which saves about a third of the time.
            var waiting: (frame: Int, buffer: CVPixelBuffer, commands: MTLCommandBuffer)?
            for frame in 0...frames {
                if cancelled || Task.isCancelled { throw Failure.cancelled }
                while !input.isReadyForMoreMediaData {
                    if writer.status == .failed { throw writer.error ?? Failure.writing }
                    try await Task.sleep(nanoseconds: 4_000_000)
                }
                try autoreleasepool {
                    var next: (frame: Int, buffer: CVPixelBuffer, commands: MTLCommandBuffer)?
                    if frame < frames {
                        guard let pool = adaptor.pixelBufferPool else { throw Failure.setup }
                        var buffer: CVPixelBuffer?
                        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer)
                        guard let buffer else { throw Failure.setup }
                        next = (frame, buffer, try start(Float(frame) / Float(Self.fps), into: buffer))
                    }
                    if let done = waiting {
                        try finish(Float(done.frame) / Float(Self.fps), done.buffer, done.commands)
                        guard adaptor.append(done.buffer, withPresentationTime: CMTime(value: CMTimeValue(done.frame), timescale: Self.fps)) else { throw writer.error ?? Failure.writing }
                    }
                    waiting = next
                }
                if frame % 6 == 0 {
                    progress(Double(frame) / Double(frames))
                    await Task.yield()          // lets taps (Cancel) through
                }
            }
            input.markAsFinished()
            await writer.finishWriting()
            guard writer.status == .completed else { throw writer.error ?? Failure.writing }
            progress(1)
        } catch {
            if writer.status == .writing { writer.cancelWriting() }
            try? FileManager.default.removeItem(at: url)
            throw error
        }
    }
}
