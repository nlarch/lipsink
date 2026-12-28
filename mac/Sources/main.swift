import AppKit
import ScreenCaptureKit
import ServiceManagement

let french = Locale.preferredLanguages.first?.hasPrefix("fr") == true
func tr(_ en: String, _ fr: String) -> String { french ? fr : en }

@MainActor final class App: NSObject, NSApplicationDelegate, NSMenuDelegate {
  let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength), menu = NSMenu()
  var delayer: Delayer?, starting = false, last: NSRunningApplication?, output = Audio.name(Audio.output), measuring = false, retryAt = Date.distantPast
  weak var valueLabel: NSTextField?

  func applicationDidFinishLaunching(_: Notification) {
    item.button?.image = NSImage(systemSymbolName: "hifispeaker.and.appletv", accessibilityDescription: "LipSink") ?? NSImage(systemSymbolName: "hifispeaker", accessibilityDescription: "LipSink")
    item.menu = menu; menu.delegate = self
    Audio.onOutputChange { [weak self] in MainActor.assumeIsolated { self?.output = Audio.name(Audio.output); self?.check() } }
    remember(NSWorkspace.shared.frontmostApplication)
    NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { [weak self] n in
      let a = n.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication
      MainActor.assumeIsolated { self?.remember(a); self?.check() }
    }
    let t = Timer(timeInterval: 0.2, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.check() } }
    RunLoop.main.add(t, forMode: .common)
  }
  func remember(_ a: NSRunningApplication?) { if let a, a.processIdentifier != getpid(), a.activationPolicy == .regular { last = a } }

  /// Picks the app to delay: the front one if it has a delay for this output, else any other that has one and is visible.
  func check() {
    let set = Store.on && !measuring ? Store.all[output] ?? [:] : [:]
    let apps = ([last].compactMap { $0 } + NSWorkspace.shared.runningApplications).filter { !$0.isTerminated && !$0.isHidden && set[$0.bundleIdentifier ?? ""] ?? 0 > 0 }
    var found: (Target, Int)?
    for a in apps { if let t = mainWindow(of: a.processIdentifier) { found = (t, set[a.bundleIdentifier!]!); break } }
    guard let (t, ms) = found else { halt(); return }
    if let d = delayer, d.id == t.id { d.delay = Double(ms) / 1000; d.follow(t.frame, above: t.above); return }
    halt(); guard !starting, Date() > retryAt else { return }
    starting = true
    Task {
      defer { starting = false }
      do {
        guard let w = try await SCShareableContent.excludingDesktopWindows(true, onScreenWindowsOnly: true).windows.first(where: { $0.windowID == t.id }) else { return }
        let d = Delayer(window: t.id, delay: Double(ms) / 1000); d.onStop = { [weak self] in MainActor.assumeIsolated { self?.halt() } }
        try await d.start(w); delayer = d; mark()
      } catch { retryAt = Date().addingTimeInterval(5) }
    }
  }
  func halt() { if let d = delayer { d.stop(); delayer = nil; mark() } }
  func mark() { item.button?.title = delayer.map { " \(Int($0.delay * 1000))" } ?? "" }

  func menuNeedsUpdate(_ m: NSMenu) {
    m.removeAllItems()
    func text(_ s: String) { let i = NSMenuItem(title: s, action: nil, keyEquivalent: ""); i.isEnabled = false; m.addItem(i) }
    func action(_ s: String, _ a: Selector, _ on: Bool = false) { let i = NSMenuItem(title: s, action: a, keyEquivalent: ""); i.target = self; i.state = on ? .on : .off; m.addItem(i) }
    text(tr("Sound: ", "Son : ") + output)
    if !CGPreflightScreenCaptureAccess() { action(tr("Allow screen recording...", "Autoriser l'enregistrement de l'écran..."), #selector(allow)) }
    if let a = last, let id = a.bundleIdentifier {
      m.addItem(.separator()); text(tr("Picture delay for ", "Retard de l'image pour ") + (a.localizedName ?? id))
      let v = NSView(frame: NSRect(x: 0, y: 0, width: 280, height: 28)), s = NSSlider(value: Double(Store.delay(output, id)), minValue: 0, maxValue: 800, target: self, action: #selector(slide(_:)))
      s.frame = NSRect(x: 16, y: 4, width: 190, height: 20); s.setAccessibilityLabel(tr("Picture delay", "Retard de l'image"))
      let l = NSTextField(labelWithString: "\(Store.delay(output, id)) ms"); l.frame = NSRect(x: 214, y: 5, width: 60, height: 18); l.font = .monospacedDigitSystemFont(ofSize: 12, weight: .regular)
      v.addSubview(s); v.addSubview(l); valueLabel = l; let i = NSMenuItem(); i.view = v; m.addItem(i)
      action(tr("Measure in this app...", "Mesurer dans cette app..."), #selector(measure))
      if isBrowser(id) { text(tr("In a browser, prefer the LipSink extension", "Dans un navigateur, préfère l'extension LipSink")) }
    }
    m.addItem(.separator()); action(tr("On", "Activé"), #selector(toggle), Store.on)
    action(tr("Open at login", "Ouvrir au démarrage"), #selector(login), SMAppService.mainApp.status == .enabled)
    m.addItem(.separator()); m.addItem(NSMenuItem(title: tr("Quit LipSink", "Quitter LipSink"), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"))
  }
  func isBrowser(_ id: String) -> Bool { ["com.google.Chrome", "com.brave.Browser", "com.microsoft.edgemac", "company.thebrowser.Browser"].contains(id) }
  @objc func allow() { CGRequestScreenCaptureAccess() }
  @objc func toggle() { Store.on.toggle(); check() }
  @objc func login() { let s = SMAppService.mainApp; do { if s.status == .enabled { try s.unregister() } else { try s.register() } } catch { say(error.localizedDescription) } }
  @objc func slide(_ s: NSSlider) {
    guard let id = last?.bundleIdentifier else { return }
    let ms = Int((s.doubleValue / 5).rounded()) * 5; Store.set(output, id, ms); valueLabel?.stringValue = "\(ms) ms"; check()
  }
  func say(_ s: String) { NSApp.activate(); let a = NSAlert(); a.messageText = "LipSink"; a.informativeText = s; a.runModal() }

  @objc func measure() {
    guard let a = last, let id = a.bundleIdentifier, let app = a.bundleURL, let clip = Bundle.main.url(forResource: "test", withExtension: "mp4") else { return }
    let name = a.localizedName ?? id
    if output.lowercased().contains("eqmac") { return say(tr("eqMac is routing the sound and can add its own delay. Quit it, then try again.", "eqMac gère le son et peut ajouter son propre retard. Quitte-le, puis relance.")) }
    NSApp.activate(); let q = NSAlert(); q.messageText = tr("Measure \(name) on \(output)", "Mesurer \(name) sur \(output)")
    q.informativeText = tr("A 10-second test clip with 8 beeps opens in \(name). Press play if it doesn't start by itself, and keep the window visible. LipSink watches the flashes and listens to the beeps with the built-in microphone.", "Un clip de test de 10 secondes, avec 8 petits sons, s'ouvre dans \(name). Lance la lecture si elle ne démarre pas toute seule, et garde la fenêtre visible. LipSink regarde les flashs et écoute les sons avec le micro intégré.")
    q.addButton(withTitle: tr("Start", "Commencer")); q.addButton(withTitle: tr("Cancel", "Annuler")); guard q.runModal() == .alertFirstButtonReturn else { return }
    measuring = true; check()
    Task {
      defer { measuring = false; check() }
      do {
        let c = NSWorkspace.OpenConfiguration(); let running = try await NSWorkspace.shared.open([clip], withApplicationAt: app, configuration: c)
        let lag = try await Measure().run(pid: running.processIdentifier, seconds: 40), ms = max(0, Int((lag * 200).rounded()) * 5)
        Store.set(output, id, ms); say(tr("\(name) on \(output): the sound is \(ms) ms late. The picture will now wait for it.", "\(name) sur \(output) : le son a \(ms) ms de retard. L'image l'attendra."))
      } catch Measure.Failure.microphone { say(tr("Microphone blocked. Allow LipSink in System Settings > Privacy & Security > Microphone.", "Micro refusé. Autorise LipSink dans Réglages Système > Confidentialité et sécurité > Micro."))
      } catch Measure.Failure.noFlash { say(tr("I didn't see the test clip play in \(name).", "Je n'ai pas vu le clip de test défiler dans \(name)."))
      } catch Measure.Failure.noBeep { say(tr("I couldn't hear \(output) well enough. Turn it up and try again.", "Je n'entends pas assez bien \(output). Monte le volume et relance."))
      } catch { say(error.localizedDescription) }
    }
  }
}

let app = NSApplication.shared
if CommandLine.arguments.contains("--selftest") || CommandLine.arguments.contains("--probe") { Task { @MainActor in await selftest() } ; app.setActivationPolicy(.accessory); app.run() }
let delegate = MainActor.assumeIsolated { App() }
app.delegate = delegate; app.setActivationPolicy(.accessory); app.run()
