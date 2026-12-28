import AppKit
import ScreenCaptureKit

/// `LipSink --selftest`: maths only. `LipSink --probe <pid> <ms> <seconds>`: delays a window playing t/code60.webm and counts film frames.
@MainActor func selftest() async {
  let args = CommandLine.arguments; var bad = 0
  func check(_ name: String, _ ok: Bool, _ info: String = "") { if !ok { bad += 1 }; print(ok ? "ok  " : "FAIL", name, info) }
  if args.contains("--selftest") {
    for lag in [0.0, 0.23, 0.61] {
      let rate = 48000.0; var g = SystemRandomNumberGenerator(), x = (0..<Int(12 * rate)).map { _ in Float.random(in: -0.05...0.05, using: &g) }
      let flashes = (1...8).map { 100.4 + Double($0) }
      for f in flashes { for (gain, late) in [(Float(0.1), 0.0), (0.07, 0.011)] { let at = Int((f - 100 + lag + late) * rate); for i in 0..<Int(0.06 * rate) { let t = Double(i) / rate; x[at + i] += gain * Float(sin(2 * .pi * (1500 * t + 37500 * t * t)) * pow(sin(.pi * t / 0.06), 2)) } } }
      let got = Lag.find(flashes: flashes, samples: x, rate: rate, start: 100); check("finds \(Int(lag * 1000)) ms with noise and echo", got.map { abs($0 - lag) < 0.002 } ?? false, "\(got ?? -1)")
    }
    check("silence is refused", Lag.find(flashes: [101, 102, 103, 104, 105], samples: (0..<480000).map { _ in Float.random(in: -0.05...0.05) }, rate: 48000, start: 100) == nil)
    check("flash edges", Lag.flashes([(0, 18), (0.9, 18), (1.0, 170), (1.05, 170), (1.1, 18), (2.0, 170)]) == [1.0, 2.0])
    print("output: \(Audio.name(Audio.output).isEmpty ? "none" : "found"), built-in microphone: \(Audio.builtInMicrophone == nil ? "none" : "found")")
    exit(bad == 0 ? 0 : 1)
  }
  let i = args.firstIndex(of: "--probe")!, pid = pid_t(args[i + 1])!, ms = Double(args[i + 2])!, secs = Double(args[i + 3])!
  guard let t = mainWindow(of: pid), let w = try? await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true).windows.first(where: { $0.windowID == t.id }) else { print("no window, or screen recording not allowed"); exit(1) }
  if args.contains("--flashes") { print("flash times:", (try? await Measure().watch(pid: pid, seconds: secs))?.map { String(format: "%.3f", $0) } ?? []); exit(0) }
  let d = Delayer(window: t.id, delay: ms / 1000), lock = NSLock(); var seen: [(Double, Int)] = [], drawn: [(Double, Int)] = []
  d.inspect = { s, time, redrawn in let n = number(s); lock.lock(); if redrawn { drawn.append((time, n)) } else { seen.append((time, n)) }; lock.unlock() }
  do { try await d.start(w) } catch { print(error); exit(1) }
  let timer = Timer(timeInterval: 0.2, repeats: true) { _ in MainActor.assumeIsolated { if let t = mainWindow(of: pid) { d.follow(t.frame, above: t.above) } } }; RunLoop.main.add(timer, forMode: .common)
  try? await Task.sleep(for: .seconds(1.5)); lock.lock(); seen = []; drawn = []; lock.unlock(); let k = d.skipped
  try? await Task.sleep(for: .seconds(secs)); lock.lock()
  var first: [Int: Double] = [:]; for (t, n) in seen where first[n] == nil { first[n] = t }
  var u: [(Double, Int)] = []; for x in drawn where u.last?.1 != x.1 { u.append(x) }
  let lags = u.compactMap { x in first[x.1].map { (x.0 - $0) * 1000 } }.sorted(), jumps = zip(u.dropFirst(), u).map { $0.1 - $1.1 }
  guard lags.count > 20 else { print("window looks frozen: \(u.count) different frames"); exit(1) }
  let missing = jumps.filter { $0 > 1 && $0 < 60 }.reduce(0) { $0 + $1 - 1 }, onTop = mainWindow(of: pid)?.above == d.panelID
  print(String(format: "asked %.0f ms, got median %.0f (p5 %.0f, p95 %.0f); %d film frames redrawn, %d missing, %d skipped; placed right above: %@", ms, lags[lags.count / 2], lags[lags.count / 20], lags[lags.count * 19 / 20], u.count, missing, d.skipped - k, onTop ? "yes" : "no"))
  exit(abs(lags[lags.count / 2] - ms) < 20 && missing <= u.count / 50 && onTop ? 0 : 1)
}
/// Test videos carry their frame number in binary, see test/prepare.mjs.
func number(_ s: IOSurface) -> Int {
  IOSurfaceLock(s, .readOnly, nil); defer { IOSurfaceUnlock(s, .readOnly, nil) }
  let w = IOSurfaceGetWidth(s), y = IOSurfaceGetHeight(s) * 250 / 720, p = IOSurfaceGetBaseAddress(s) + y * IOSurfaceGetBytesPerRow(s)
  return (0..<11).reduce(0) { n, b in p.load(fromByteOffset: ((80 + b * 100) * w / 1280) * 4 + 1, as: UInt8.self) > 125 ? n | 1 << b : n }
}
