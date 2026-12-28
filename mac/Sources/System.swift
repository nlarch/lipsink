import AppKit
import CoreAudio

/// The audio outputs, straight from CoreAudio: no microphone permission needed.
enum Audio {
  static func get<T>(_ id: AudioObjectID, _ sel: AudioObjectPropertySelector, _ v: T) -> T? {
    var a = AudioObjectPropertyAddress(mSelector: sel, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), n = UInt32(MemoryLayout<T>.size), v = v
    return withUnsafeMutablePointer(to: &v) { AudioObjectGetPropertyData(id, &a, 0, nil, &n, $0) } == noErr ? v : nil
  }
  static var output: AudioDeviceID { return get(AudioObjectID(kAudioObjectSystemObject), kAudioHardwarePropertyDefaultOutputDevice, AudioDeviceID(0)) ?? 0 }
  static func name(_ d: AudioDeviceID) -> String { (get(d, kAudioObjectPropertyName, Optional<Unmanaged<CFString>>.none) ?? nil)?.takeRetainedValue() as String? ?? "?" }
  static func isBuiltIn(_ d: AudioDeviceID) -> Bool { get(d, kAudioDevicePropertyTransportType, UInt32(0)) == kAudioDeviceTransportTypeBuiltIn }
  static var builtInMicrophone: AudioDeviceID? {
    var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDevices, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain), n: UInt32 = 0
    let sys = AudioObjectID(kAudioObjectSystemObject)
    guard AudioObjectGetPropertyDataSize(sys, &a, 0, nil, &n) == noErr else { return nil }
    var ids = [AudioDeviceID](repeating: 0, count: Int(n) / MemoryLayout<AudioDeviceID>.size)
    guard AudioObjectGetPropertyData(sys, &a, 0, nil, &n, &ids) == noErr else { return nil }
    return ids.first { d in
      var s = AudioObjectPropertyAddress(mSelector: kAudioDevicePropertyStreams, mScope: kAudioObjectPropertyScopeInput, mElement: kAudioObjectPropertyElementMain), k: UInt32 = 0
      return isBuiltIn(d) && AudioObjectGetPropertyDataSize(d, &s, 0, nil, &k) == noErr && k > 0
    }
  }
  static func onOutputChange(_ f: @escaping () -> Void) {
    var a = AudioObjectPropertyAddress(mSelector: kAudioHardwarePropertyDefaultOutputDevice, mScope: kAudioObjectPropertyScopeGlobal, mElement: kAudioObjectPropertyElementMain)
    AudioObjectAddPropertyListenerBlock(AudioObjectID(kAudioObjectSystemObject), &a, .main) { _, _ in f() }
  }
}

/// The largest normal window of an app that is on screen now, and the nearest window of another app covering it.
struct Target { let id: CGWindowID, frame: CGRect, above: CGWindowID? }
private func cover(_ front: ArraySlice<[String: Any]>, _ pid: pid_t, _ target: CGRect) -> CGWindowID? {
  front.last { w in
    guard w[kCGWindowOwnerPID as String] as? pid_t != pid, let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b) else { return false }
    return r.intersection(target).area > 1
  }?[kCGWindowNumber as String] as? CGWindowID
}
func mainWindow(of pid: pid_t) -> Target? {
  let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
  var best: Target?
  for (i, w) in all.enumerated() where w[kCGWindowOwnerPID as String] as? pid_t == pid && w[kCGWindowLayer as String] as? Int == 0 {
    guard let id = w[kCGWindowNumber as String] as? CGWindowID, let b = w[kCGWindowBounds as String] as? NSDictionary, let r = CGRect(dictionaryRepresentation: b), r.width > 200, r.height > 120 else { continue }
    if r.area > best?.frame.area ?? 0 { best = Target(id: id, frame: r, above: cover(all[..<i], pid, r)) }
  }
  return best
}

/// One delay per audio output AND app: some apps already make up for part of the Bluetooth lag.
enum Store {
  static let d = UserDefaults.standard
  static var on: Bool { get { d.object(forKey: "on") as? Bool ?? true } set { d.set(newValue, forKey: "on") } }
  static var all: [String: [String: Int]] { get { d.dictionary(forKey: "delays") as? [String: [String: Int]] ?? [:] } set { d.set(newValue, forKey: "delays") } }
  static func delay(_ output: String, _ app: String) -> Int { all[output]?[app] ?? 0 }
  static func set(_ output: String, _ app: String, _ ms: Int) { all[output, default: [:]][app] = max(0, min(1000, ms)) }
}
