import AppKit
import QuartzCore
import ScreenCaptureKit

func hostSeconds(_ t: UInt64) -> Double {
  var b = mach_timebase_info(); mach_timebase_info(&b)
  return Double(t) * Double(b.numer) / Double(b.denom) / 1e9
}

/// Captures one window and redraws it `delay` seconds later, exactly on top of itself. Clicks go through.
final class Delayer: NSObject, SCStreamOutput, SCStreamDelegate {
  let id: CGWindowID
  var delay: Double
  var onStop: (() -> Void)?
  var inspect: ((IOSurface, Double, Bool) -> Void)?   // tests only: surface, display time, redrawn?
  private(set) var captured = 0, drawn = 0, skipped = 0, refreshes = 0, shownDelays: [Double] = []

  private let layer = CALayer(), lock = NSLock()
  private var queue: [(t: Double, s: IOSurface)] = [], pool: [IOSurface] = [], onLayer: [IOSurface] = []
  private var stream: SCStream?, link: CADisplayLink?, panel: NSPanel!, frame = CGRect.zero, scale: CGFloat = 1
  private let device = MTLCreateSystemDefaultDevice()!
  private lazy var commands = device.makeCommandQueue()!

  @MainActor var panelID: CGWindowID { CGWindowID(panel.windowNumber) }

  init(window: CGWindowID, delay: Double) { id = window; self.delay = delay }

  @MainActor func start(_ w: SCWindow) async throws {
    panel = NSPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
    panel.ignoresMouseEvents = true; panel.hasShadow = false; panel.hidesOnDeactivate = false; panel.isReleasedWhenClosed = false
    // A fully covered window stops drawing. An overlay that is not opaque does not count as cover.
    panel.isOpaque = false; panel.backgroundColor = .clear; panel.alphaValue = 0.999
    panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle, .stationary]
    panel.contentView!.wantsLayer = true; panel.contentView!.layer = layer
    layer.contentsGravity = .resize; layer.actions = ["contents": NSNull(), "bounds": NSNull(), "position": NSNull()]
    place(w.frame)
    let s = SCStream(filter: SCContentFilter(desktopIndependentWindow: w), configuration: configuration(), delegate: self)
    try s.addStreamOutput(self, type: .screen, sampleHandlerQueue: DispatchQueue(label: "lipsink.capture", qos: .userInteractive))
    try await s.startCapture()
    stream = s
    link = panel.contentView!.displayLink(target: self, selector: #selector(tick(_:))); link!.add(to: .main, forMode: .common)
  }

  private func configuration() -> SCStreamConfiguration {
    let c = SCStreamConfiguration()
    c.width = Int(frame.width * scale); c.height = Int(frame.height * scale)
    c.minimumFrameInterval = CMTime(value: 1, timescale: 120); c.queueDepth = 8; c.showsCursor = false
    c.pixelFormat = kCVPixelFormatType_32BGRA; c.ignoreShadowsSingleWindow = true
    return c
  }

  @MainActor private func place(_ f: CGRect) {
    let top = NSScreen.screens.first?.frame.maxY ?? 0
    let r = NSRect(x: f.minX, y: top - f.maxY, width: f.width, height: f.height)
    scale = NSScreen.screens.max { $0.frame.intersection(r).area < $1.frame.intersection(r).area }?.backingScaleFactor ?? 1
    frame = f; panel.setFrame(r, display: false); layer.contentsScale = scale
  }

  /// Follows the window. `above` is the window right in front of the target, to know whether we are still in place.
  @MainActor func follow(_ f: CGRect, above: CGWindowID?) {
    guard stream != nil else { return }
    if f != frame {
      let resized = f.size != frame.size
      panel.orderOut(nil); place(f)       // while it moves, show the real window; come back at the next check
      if resized { lock.lock(); queue = []; pool = []; lock.unlock(); stream?.updateConfiguration(configuration()) { _ in } }
      return
    }
    if !panel.isVisible || above != CGWindowID(panel.windowNumber) { panel.order(.above, relativeTo: Int(id)) }
  }

  @MainActor func stop() {
    link?.invalidate(); link = nil; panel?.orderOut(nil); inspect = nil; onStop = nil
    let s = stream; stream = nil; s?.stopCapture { _ in }
  }

  func stream(_ s: SCStream, didStopWithError e: Error) { DispatchQueue.main.async { self.onStop?() } }

  func stream(_ s: SCStream, didOutputSampleBuffer b: CMSampleBuffer, of type: SCStreamOutputType) {
    guard let a = (CMSampleBufferGetSampleAttachmentsArray(b, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first,
          a[.status] as? Int == SCFrameStatus.complete.rawValue, let shown = a[.displayTime] as? UInt64,
          let p = b.imageBuffer, let surface = CVPixelBufferGetIOSurface(p)?.takeUnretainedValue(), let mine = copy(surface) else { return }
    let t = hostSeconds(shown)
    inspect?(mine, t, false)
    lock.lock(); defer { lock.unlock() }
    // Two updates within one refresh: only the newer one was ever visible.
    if let last = queue.last, t - last.t < 0.006 { pool.append(last.s); queue[queue.count - 1].s = mine; return }
    captured += 1; queue.append((t, mine))
    if queue.count > 240 { pool.append(queue.removeFirst().s) }
  }

  /// ScreenCaptureKit reuses a handful of surfaces, so a queue of 300 ms needs its own copies.
  private func copy(_ s: IOSurface) -> IOSurface? {
    let w = IOSurfaceGetWidth(s), h = IOSurfaceGetHeight(s)
    lock.lock(); var spare = pool.popLast(); lock.unlock()
    if let o = spare, IOSurfaceGetWidth(o) != w || IOSurfaceGetHeight(o) != h { spare = nil }
    guard let o = spare ?? IOSurfaceCreate([kIOSurfaceWidth: w, kIOSurfaceHeight: h, kIOSurfaceBytesPerElement: 4, kIOSurfacePixelFormat: kCVPixelFormatType_32BGRA] as CFDictionary) else { return nil }
    let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: w, height: h, mipmapped: false)
    guard let from = device.makeTexture(descriptor: d, iosurface: s, plane: 0), let to = device.makeTexture(descriptor: d, iosurface: o, plane: 0),
          let b = commands.makeCommandBuffer(), let e = b.makeBlitCommandEncoder() else { return nil }
    e.copy(from: from, to: to); e.endEncoding(); b.commit(); b.waitUntilCompleted()
    return o
  }

  @objc private func tick(_ l: CADisplayLink) {
    refreshes += 1
    lock.lock(); defer { lock.unlock() }
    // One frame per refresh, in order. Timestamps wobble around the refresh boundary, so skip only when truly behind.
    let due = l.targetTimestamp + 1.5 * l.duration - delay
    guard let first = queue.first, first.t <= due else { return }
    var f = queue.removeFirst()
    while let n = queue.first, n.t <= due - 1.25 * l.duration { skipped += 1; pool.append(f.s); f = queue.removeFirst() }
    layer.contents = f.s; drawn += 1
    onLayer.append(f.s); if onLayer.count > 3 { pool.append(onLayer.removeFirst()) }
    if pool.count > 6 { pool.removeFirst(pool.count - 6) }
    if inspect != nil { shownDelays.append(l.targetTimestamp - f.t); inspect?(f.s, l.targetTimestamp, true) }
  }
}
extension CGRect { var area: CGFloat { isNull ? 0 : width * height } }
