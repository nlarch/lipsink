import { chromium } from "playwright"; import http from "http"; import fs from "fs"; import os from "os"; import path from "path";
const root = path.resolve("t"), E = root + "/ext";
const page = (fps, attrs) => `<!doctype html><body style="margin:0;background:#222"><div style="position:relative;width:960px;height:540px;margin:20px"><div style="position:relative;z-index:10;width:100%;height:100%"><video id=v src=/code${fps}.webm loop ${attrs} style="position:absolute;left:0;top:0;width:960px;height:540px"></video></div><button id=over style="position:absolute;z-index:20;left:10px;bottom:10px">player button</button></div><script>window.clicks=0;v.onclick=()=>clicks++</script>`;
export async function launch({ muted = true, args = [] } = {}) {
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, "http://x"); if (u.pathname === "/") { s.writeHead(200, { "content-type": "text/html" }); return s.end(page(u.searchParams.get("fps") || 60, u.searchParams.get("attrs") || "")); }
    const f = root + u.pathname; if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
    const b = fs.readFileSync(f), R = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ""), h = { "content-type": "video/webm", "accept-ranges": "bytes" };
    if (!R) { s.writeHead(200, h); return s.end(b); }
    const a = +R[1], e = R[2] ? +R[2] : b.length - 1; s.writeHead(206, { ...h, "content-range": `bytes ${a}-${e}/${b.length}`, "content-length": e - a + 1 }); s.end(b.subarray(a, e + 1));
  }).listen(0);
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "lipsink-"));
  // --mute-audio: tests never make a sound.
  const c = await chromium.launchPersistentContext(prof, { ...(process.env.BROWSER ? { executablePath: process.env.BROWSER } : { channel: "chromium" }), headless: false, viewport: { width: 1100, height: 700 }, args: [`--disable-extensions-except=${E}`, `--load-extension=${E}`, ...(muted ? ["--mute-audio"] : []), "--autoplay-policy=no-user-gesture-required", ...args], ignoreDefaultArgs: ["--disable-extensions", "--mute-audio"] });
  const sw = c.serviceWorkers()[0] || await c.waitForEvent("serviceworker"), id = sw.url().split("/")[2], errors = [];
  const t = {
    c, sw, id, errors, prof, tag: path.basename(prof), base: `http://localhost:${srv.address().port}/`,
    set: (o) => sw.evaluate((o) => chrome.storage.local.set(o), o), get: () => sw.evaluate(() => chrome.storage.local.get()),
    async open(url) { const p = await c.newPage(); p.on("pageerror", (e) => errors.push(e.message)); await p.goto(url); await p.bringToFront(); return p; },
    // Engine internals, read in the extension's own world.
    stats: (p) => sw.evaluate(async (url) => { const [tab] = await chrome.tabs.query({ url: url.split("#")[0] + "*" }); const r = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => { const e = __lipsink.engine; return { reason: __lipsink.reason, ...(e && { ...e.stats, period: e.period, w: e.c.width, h: e.c.height, queue: e.queue.length }) }; } }); return r[0].result; }, p.url()),
    async close() { await c.close(); srv.close(); fs.rmSync(prof, { recursive: true, force: true }); },
  };
  await t.set({ mode: "on", lastDelay: 200, delays: {}, device: null });
  return t;
}
// Ground truth: the canvas is clipped to the lower half, so one composited screenshot holds the live frame (top) and the delayed one (bottom).
export async function onScreen(p, n = 24) {
  await p.evaluate(() => { document.querySelector(".lipsink-canvas").style.clipPath = "inset(50% 0 0 0)"; });
  const cdp = await p.context().newCDPSession(p), shots = [];
  for (let i = 0; i < n; i++) { shots.push((await cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, clip: { x: 20, y: 20, width: 960, height: 540, scale: 1 } })).data); await p.waitForTimeout(37); }
  await p.evaluate(() => { document.querySelector(".lipsink-canvas").style.clipPath = ""; });
  return p.evaluate(async (shots) => {
    const g = new OffscreenCanvas(960, 540).getContext("2d", { willReadFrequently: true }), out = [];
    for (const d of shots) {
      g.drawImage(await createImageBitmap(new Blob([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))])), 0, 0, 960, 540);
      const read = (y) => { const r = g.getImageData(0, y, 960, 1).data; let n = 0; for (let b = 0; b < 11; b++) if (r[Math.round((80 + b * 100) * 0.75) * 4] > 125) n |= 1 << b; return n; };
      out.push(read(188) - read(450));
    }
    return out;
  }, shots);
}
export const summary = (frames, fps) => { const a = frames.filter((x) => x > -fps).map((x) => (x * 1000) / fps).sort((x, y) => x - y); return { median: Math.round(a[a.length >> 1]), mean: Math.round(a.reduce((x, y) => x + y, 0) / a.length), lo: Math.round(a[1]), hi: Math.round(a.at(-2)) }; };
