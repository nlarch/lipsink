// Makes docs/demo.gif: the real engine at work on a bouncing ball, next to a drawing of the sound arriving 230 ms late.
import fs from "fs"; import { spawn, execSync } from "child_process"; import { once } from "events"; import { launch } from "../test/lib.mjs"; import { prepare } from "../test/prepare.mjs";
await prepare(); const W = 480, H = 270, LAG = 230;
const ff = spawn("ffmpeg", `-v error -y -f rawvideo -pix_fmt rgb24 -s ${W}x${H} -r 60 -i - -c:v libvpx -b:v 4M -pix_fmt yuv420p t/ball.webm`.split(" "), { stdio: ["pipe", "inherit", "inherit"] });
for (let i = 0; i < 720; i++) {
  const p = (i / 60) % 1, y = 218 - 4 * 170 * p * (1 - p), hit = p < 0.12 ? 1 - p / 0.12 : 0, f = Buffer.alloc(W * H * 3);
  for (let yy = 0; yy < H; yy++) for (let x = 0; x < W; x++) { const o = (yy * W + x) * 3, d = Math.hypot(x - 240, yy - y), k = Math.max(0, Math.min(1, 24.5 - d)), fl = yy > 243 ? 1 : 0, g = fl ? [30 + 63 * hit, 60 + 142 * hit, 55 + 110 * hit] : [24, 28, 30]; for (let c = 0; c < 3; c++) f[o + c] = g[c] * (1 - k) + [255, 255, 255][c] * k; }
  if (!ff.stdin.write(f)) await once(ff.stdin, "drain");
}
ff.stdin.end(); await once(ff, "close");
const t = await launch(); await t.set({ mode: "off", lastDelay: LAG }); const p = await t.open(t.base);
await p.setViewportSize({ width: 800, height: 340 });
await p.evaluate((LAG) => {
  document.body.style.cssText = "margin:0;background:#111618;color:#e8eeec;font:500 17px system-ui;display:grid;grid-template-columns:480px 1fr;gap:12px 24px;padding:14px 20px";
  document.body.innerHTML = `<div id=h style="grid-column:1/3;font-size:20px"></div><div style="position:relative;width:480px;height:270px"><video id=v src=/ball.webm muted loop style="position:absolute;left:0;top:0;width:480px;height:270px;border-radius:10px"></video></div><div style="display:grid;place-content:center;justify-items:center;gap:22px"><div id=s style="width:110px;height:110px;border-radius:50%;background:#5DCAA5"></div><div style="text-align:center">sound from the speaker<br><span style="color:#93a29d">arrives ${LAG} ms late</span></div></div>`;
  let base; const cb = (n, m) => { base = m.expectedDisplayTime - m.mediaTime * 1000; v.requestVideoFrameCallback(cb); }; v.requestVideoFrameCallback(cb);
  const draw = () => { const q = (((performance.now() + 16 - base - LAG) / 1000) % 1 + 1) % 1, a = q < 0.22 ? 1 - q / 0.22 : 0; s.style.transform = `scale(${0.45 + 0.55 * a})`; s.style.opacity = 0.18 + 0.82 * a; requestAnimationFrame(draw); }; draw(); v.play();
}, LAG);
const cdp = await t.c.newCDPSession(p), shots = []; cdp.on("Page.screencastFrame", (f) => { shots.push([f.metadata.timestamp, f.data]); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }); });
const title = (h) => p.evaluate((x) => { h.innerHTML = x; }, h);
await title("Without LipSink: the ball lands, <b>then</b> you hear it"); await p.waitForTimeout(1500); await cdp.send("Page.startScreencast", { format: "png" });
await p.waitForTimeout(4000); await t.set({ mode: "on" }); await title("With LipSink: <b>the picture waits</b>, both land together"); await p.waitForTimeout(5000);
await cdp.send("Page.stopScreencast"); await t.close();
fs.rmSync("t/shots", { recursive: true, force: true }); fs.mkdirSync("t/shots");
let list = ""; shots.forEach(([ts, d], i) => { fs.writeFileSync(`t/shots/${i}.png`, Buffer.from(d, "base64")); list += `file 'shots/${i}.png'\nduration ${Math.max(0.001, (shots[i + 1]?.[0] ?? ts + 0.03) - ts)}\n`; }); fs.writeFileSync("t/list.txt", list);
execSync(`ffmpeg -v error -y -f concat -safe 0 -i t/list.txt -vf "fps=25,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=64[p];[b][p]paletteuse=dither=none" docs/demo.gif`);
console.log(shots.length, "frames,", (fs.statSync("docs/demo.gif").size / 1e6).toFixed(1), "MB"); process.exit(0);
