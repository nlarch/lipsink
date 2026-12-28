(() => {
  if (globalThis.__lipsink) return;
  const MEMORY = 400e6;            // bytes of delayed frames we allow ourselves to keep
  const FULL = 2560 * 1440, MIN = 1280 * 720;
  const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  let delay = 0, engine = null, reason = "off";

  // An opaque canvas sits exactly on top of the video, below the player's buttons.
  // Every frame is copied, then drawn there `delay` ms after its normal display time. Audio is untouched.
  class Engine {
    constructor(video) {
      this.v = video; this.queue = []; this.pool = []; this.on = true;
      this.offsets = []; this.outliers = 0;    // media clock -> display clock
      this.period = 1000 / 60; this.steps = [];
      this.stats = { captured: 0, drawn: 0, skipped: 0, ticks: 0 };
      this.c = document.createElement("canvas");
      this.c.className = "lipsink-canvas"; this.c.setAttribute("aria-hidden", "true");
      this.c.style.cssText = "position:absolute;pointer-events:none;visibility:hidden;margin:0;padding:0;border:0;max-width:none;max-height:none;background:transparent;";
      this.g = this.c.getContext("2d", { alpha: false });
      this.place();
      this.ro = new ResizeObserver(() => this.place()); this.ro.observe(video);
      this.move = () => { this.peekUntil = performance.now() + 2500; };
      this.full = () => this.place();
      video.addEventListener("pointermove", this.move);
      document.addEventListener("fullscreenchange", this.full);
      this.onFrame = this.onFrame.bind(this); this.tick = this.tick.bind(this);
      this.id = video.requestVideoFrameCallback(this.onFrame);
      this.raf = requestAnimationFrame(this.tick);
    }
    place() {
      const v = this.v, c = this.c;
      if (v.parentNode && c.previousSibling !== v) v.after(c);
      const cs = getComputedStyle(v), s = c.style, set = (k, x) => { if (s[k] !== x) s[k] = x; };
      // When the <video> itself is full screen, only the top layer is visible: join it as a popover.
      const top = document.fullscreenElement === v;
      if (top !== !!this.top) {
        this.top = top;
        if (top) { c.popover = "manual"; c.showPopover(); } else { c.hidePopover(); c.removeAttribute("popover"); }
      }
      set("position", top ? "fixed" : "absolute");
      set("left", top ? "0px" : v.offsetLeft + "px"); set("top", top ? "0px" : v.offsetTop + "px");
      set("width", top ? "100vw" : v.offsetWidth + "px"); set("height", top ? "100vh" : v.offsetHeight + "px");
      set("objectFit", cs.objectFit); set("objectPosition", cs.objectPosition);
      set("transform", cs.transform); set("transformOrigin", cs.transformOrigin);
      set("borderRadius", cs.borderRadius); set("zIndex", cs.zIndex); set("opacity", cs.opacity); set("filter", cs.filter);
    }
    size() {
      const v = this.v, dpr = devicePixelRatio || 1, frames = (delay / 1000) * 60 + 6;
      const cap = Math.max(MIN, Math.min(FULL, MEMORY / 4 / frames));
      const shown = Math.max(v.offsetWidth / v.videoWidth, v.offsetHeight / v.videoHeight) * dpr || 1;
      const k = Math.min(1, shown, Math.sqrt(cap / (v.videoWidth * v.videoHeight)));
      return [Math.max(2, Math.round(v.videoWidth * k)), Math.max(2, Math.round(v.videoHeight * k))];
    }
    // Display times reported by the browser wobble by a few ms. The media clock does not, so we learn
    // the (stable) distance between the two and schedule on it: no doubled or dropped frames.
    clock(m, t) {
      const o = t - m;
      if (this.offsets.length && Math.abs(o - this.offset) > 60) {
        if (++this.outliers < 3) return o;      // a jump or a hiccup: trust this frame alone
        this.offsets = [];
      }
      this.outliers = 0;
      this.offsets.push(o); if (this.offsets.length > 45) this.offsets.shift();
      const x = median(this.offsets);
      if (this.offsets.length < 10 || Math.abs(x - this.offset) > 3) this.offset = x;
      return this.offset;
    }
    onFrame(now, meta) {
      if (!this.on) return;
      const v = this.v;
      this.id = v.requestVideoFrameCallback(this.onFrame);
      if (!v.videoWidth) return;
      const [w, h] = this.size(), f = this.pool.pop() || { c: new OffscreenCanvas(w, h) };
      if (f.c.width !== w || f.c.height !== h) { f.c.width = w; f.c.height = h; }
      f.g ??= f.c.getContext("2d", { alpha: false });
      try { f.g.drawImage(v, 0, 0, w, h); } catch { this.pool.push(f); return; }
      const shown = Math.max(meta.expectedDisplayTime || now, now);
      const rate = v.playbackRate || 1, media = (meta.mediaTime * 1000) / rate;
      if (rate !== this.rate) { this.rate = rate; this.offsets = []; }
      if (v.paused || v.seeking) { this.offsets = []; f.t = shown; f.still = v.paused; }  // no sound to wait for
      else { f.t = media + this.clock(media, shown); f.still = false; }
      const last = this.queue.at(-1);
      if (last && f.t < last.t && !f.still) f.t = last.t;   // keep the order
      f.m = meta.mediaTime; this.queue.push(f); this.stats.captured++;
      if (this.queue.length > 120) this.recycle(this.queue.shift());
    }
    recycle(f) { if (this.pool.length < 6) this.pool.push(f); }
    tick(now) {
      if (!this.on) return;
      this.raf = requestAnimationFrame(this.tick);
      if (this.last) { this.steps.push(now - this.last); if (this.steps.length >= 30) { const p = median(this.steps); if (p > 3 && p < 50) this.period = p; this.steps = []; } }
      this.last = now;
      if (++this.stats.ticks % 20 === 0) this.place();
      // What we draw now reaches the screen one refresh later than what the video element shows by itself.
      const horizon = now + this.period * LEAD;
      let f = null;
      while (this.queue.length && this.queue[0].t + (this.queue[0].still ? 0 : delay) <= horizon) {
        if (f) { this.stats.skipped++; this.recycle(f); }
        f = this.queue.shift();
      }
      if (f) {
        if (this.c.width !== f.c.width || this.c.height !== f.c.height) { this.c.width = f.c.width; this.c.height = f.c.height; }
        this.g.drawImage(f.c, 0, 0);
        this.ready = true; this.stats.drawn++; this.recycle(f);
      }
      // Native browser controls are part of the video: let them through while the mouse moves.
      const peek = this.v.controls && (this.v.paused || now < (this.peekUntil || 0));
      const vis = this.ready && !peek ? "visible" : "hidden";
      if (this.c.style.visibility !== vis) this.c.style.visibility = vis;
    }
    stop() {
      this.on = false; this.ro.disconnect();
      this.v.removeEventListener("pointermove", this.move); document.removeEventListener("fullscreenchange", this.full);
      this.v.cancelVideoFrameCallback(this.id); cancelAnimationFrame(this.raf);
      this.c.remove(); this.queue = []; this.pool = [];
    }
  }
  const LEAD = 1.5;

  let scan = 0;
  function videos() {
    const list = [...document.querySelectorAll("video")];
    if (list.length || ++scan % 3) return list;
    const root = globalThis.chrome?.dom?.openOrClosedShadowRoot; if (!root) return list;
    const walk = (n) => { for (const e of n.querySelectorAll("*")) { if (e.localName === "video") list.push(e); else if (e.localName.includes("-") || e.localName === "div") { const r = root(e); if (r) walk(r); } } };
    walk(document);
    return list;
  }
  function mainVideo() {
    let best = null, area = 200 * 110;
    const known = engine?.v.isConnected ? [engine.v] : [];
    for (const v of new Set([...videos(), ...known])) {
      const r = v.getBoundingClientRect(), a = r.width * r.height * (v.paused ? 0.5 : 1);
      if (v.videoWidth && a > area) { best = v; area = a; }
    }
    return best;
  }
  function update() {
    let v = delay > 0 ? mainVideo() : null;
    reason = !delay ? "off" : !v ? "novideo" : "active";
    // Protected video (DRM) would come out black. We never try to copy it.
    if (v?.mediaKeys) { v = null; reason = "protected"; }
    if (engine && engine.v !== v) { engine.stop(); engine = null; }
    if (v && !engine) engine = new Engine(v);
  }

  let toastTimer;
  function toast(text) {
    const v = mainVideo(); if (!v) return;
    const fs = document.fullscreenElement, host = fs && fs !== v ? fs : document.body;
    let el = document.querySelector(".lipsink-toast");
    if (!el) { el = document.createElement("div"); el.className = "lipsink-toast"; }
    if (el.parentNode !== host) host.append(el);
    const r = v.getBoundingClientRect();
    el.style.cssText = `position:fixed;z-index:2147483647;left:${r.left + 16}px;top:${r.top + 16}px;padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.8);color:#fff;font:500 14px system-ui,sans-serif;pointer-events:none`;
    el.textContent = text;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.remove(), 1500);
  }

  async function read(first) {
    const d = LIPSINK.effective(await chrome.storage.local.get(LIPSINK.DEFAULTS)), changed = d !== delay;
    delay = d; update();
    if (changed && !first) toast(d ? chrome.i18n.getMessage("toastOn", String(d)) : chrome.i18n.getMessage("toastOff"));
  }
  globalThis.__lipsink = { get engine() { return engine; }, get delay() { return delay; }, get reason() { return reason; } };
  chrome.storage.onChanged.addListener(() => read(false));
  chrome.runtime.onMessage.addListener((m, _s, reply) => {
    if (m.type !== "status") return;
    update(); if (reason !== "novideo" && reason !== "off") reply({ reason });   // frames without a video stay silent
  });
  document.addEventListener("playing", update, true);
  document.addEventListener("loadeddata", update, true);
  const timer = setInterval(() => { if (!chrome.runtime?.id) { clearInterval(timer); engine?.stop(); return; } update(); }, 1000);
  read(true);
  chrome.runtime.sendMessage({ type: "wake" }).catch(() => {});
})();
