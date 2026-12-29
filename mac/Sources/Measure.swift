import AppKit
import AVFoundation
import Accelerate
import ScreenCaptureKit

/// Pure part: given flash times and a recording, how late are the beeps? (seconds)
enum Lag {
  static let sweep = 0.06
  /// The test sound: 1.5 to 6 kHz in 60 ms.
  static func beep(_ t: Double) -> Float {
    let turns: Double = 1500 * t + 37500 * t * t
    let wave: Double = sin(2 * Double.pi * turns), fade: Double = sin(Double.pi * t / sweep)
    return Float(wave * fade * fade)
  }
  static func find(flashes: [Double], samples x: [Float], rate: Double, start: Double) -> Double? {
    let n = Int(sweep * rate)
    let tpl: [Float] = (0..<n).map { beep(Double($0) / rate) }
    var lags: [Double] = []
    for f in flashes {
      let from = Int((f - 0.1 - start) * rate), len = Int(0.95 * rate)
      guard from >= 0, from + len + n <= x.count else { continue }
      var env = [Float](repeating: 0, count: len)
      x.withUnsafeBufferPointer { p in vDSP_conv(p.baseAddress! + from, 1, tpl, 1, &env, 1, vDSP_Length(len), vDSP_Length(n)) }
      env = env.map(abs)
      let top = env.max()!, mean = env.reduce(0, +) / Float(len)
      guard top > 8 * mean, var k = env.firstIndex(where: { $0 > 0.6 * top }) else { continue }   // first arrival, not an echo
      for q in k..<min(len, k + Int(0.002 * rate)) where env[q] > env[k] { k = q }
      lags.append(Double(k) / rate - 0.1)
    }
    guard !lags.isEmpty else { return nil }
    let m = lags.sorted()[lags.count / 2], good = lags.filter { abs($0 - m) < 0.02 }
    return good.count >= 4 ? good.reduce(0, +) / Double(good.count) : nil
  }
  /// Turns brightness over time into flash start times.
  static func flashes(_ light: [(t: Double, v: Double)]) -> [Double] {
    var out: [Double] = []
    for (a, b) in zip(light, light.dropFirst()) where a.v < 90 && b.v >= 90 && b.t - (out.last ?? -9) > 0.5 { out.append(b.t) }
    return out
  }
}

/// Watches a window for flashes and listens for beeps, while the test clip plays in any app.
final class Measure: NSObject, SCStreamOutput {
  enum Failure: Error { case microphone, noFlash, noBeep }
  private var light: [(t: Double, v: Double)] = [], samples: [Float] = [], start = 0.0, rate = 48000.0
  private let lock = NSLock()

  func run(pid: pid_t, seconds: Double) async throws -> Double {
    guard await AVCaptureDevice.requestAccess(for: .audio), let mic = Audio.builtInMicrophone else { throw Failure.microphone }
    let engine = AVAudioEngine()   // the built-in microphone, never the headset's: that would switch it to call quality
    try engine.inputNode.auAudioUnit.setDeviceID(mic)
    let f = engine.inputNode.inputFormat(forBus: 0); rate = f.sampleRate
    engine.inputNode.installTap(onBus: 0, bufferSize: 2048, format: f) { [self] b, t in
      lock.lock(); if samples.isEmpty { start = hostSeconds(t.hostTime) }
      samples.append(contentsOf: UnsafeBufferPointer(start: b.floatChannelData![0], count: Int(b.frameLength))); lock.unlock()
    }
    try engine.start(); defer { engine.stop() }
    let seen = try await watch(pid: pid, seconds: seconds)
    guard seen.count >= 4 else { throw Failure.noFlash }
    lock.lock(); let x = samples, s = start; lock.unlock()
    guard let lag = Lag.find(flashes: seen, samples: x, rate: rate, start: s) else { throw Failure.noBeep }
    return lag
  }
  /// Stops early once the 8 flashes have been seen.
  func watch(pid: pid_t, seconds: Double) async throws -> [Double] {
    let end = Date().addingTimeInterval(seconds); var stream: SCStream?, id: CGWindowID = 0
    while Date() < end {
      if let t = mainWindow(of: pid), t.id != id {
        try? await stream?.stopCapture(); id = t.id
        if let w = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true).windows.first(where: { $0.windowID == t.id }) {
          let c = SCStreamConfiguration(); c.width = 64; c.height = 36; c.minimumFrameInterval = CMTime(value: 1, timescale: 120); c.pixelFormat = kCVPixelFormatType_32BGRA
          let s = SCStream(filter: SCContentFilter(desktopIndependentWindow: w), configuration: c, delegate: nil)
          try s.addStreamOutput(self, type: .screen, sampleHandlerQueue: DispatchQueue(label: "lipsink.flash", qos: .userInteractive)); try await s.startCapture(); stream = s
        }
      }
      try await Task.sleep(for: .milliseconds(200))
      lock.lock(); let n = Lag.flashes(light).count; lock.unlock()
      if n >= 8 { try await Task.sleep(for: .milliseconds(1100)); break }
    }
    try? await stream?.stopCapture()
    lock.lock(); defer { lock.unlock() }; return Lag.flashes(light)
  }
  func stream(_ s: SCStream, didOutputSampleBuffer b: CMSampleBuffer, of type: SCStreamOutputType) {
    guard let a = (CMSampleBufferGetSampleAttachmentsArray(b, createIfNecessary: false) as? [[SCStreamFrameInfo: Any]])?.first, a[.status] as? Int == SCFrameStatus.complete.rawValue, let t = a[.displayTime] as? UInt64, let p = b.imageBuffer else { return }
    CVPixelBufferLockBaseAddress(p, .readOnly); defer { CVPixelBufferUnlockBaseAddress(p, .readOnly) }
    let base = CVPixelBufferGetBaseAddress(p)!, row = CVPixelBufferGetBytesPerRow(p); var sum = 0
    for y in 14..<22 { for x in 24..<40 { sum += Int(base.load(fromByteOffset: y * row + x * 4 + 1, as: UInt8.self)) } }   // green, at the centre
    lock.lock(); light.append((hostSeconds(t), Double(sum) / 128)); lock.unlock()
  }
}
