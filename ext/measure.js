const $ = (id) => document.getElementById(id), v = $("v"), out = $("out");
const RATE = 48000, DEC = 3, FS = RATE / DEC, BEEPS = [1, 2, 3, 4, 5, 6, 7, 8];
const say = (t, err) => { out.textContent = t; out.className = err ? "err" : ""; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };

// Same sound as in test.webm: a 60 ms sweep from 1.5 to 6 kHz.
const TPL = Float32Array.from({ length: 0.06 * FS }, (_, i) => {
  const t = i / FS, T = 0.06;
  return Math.sin(2 * Math.PI * (1500 * t + (4500 * t * t) / (2 * T))) * Math.sin((Math.PI * t) / T) ** 2;
});

// Mean gap (ms) between the flash on screen and the beep reaching the microphone, for one output.
async function measure(sinkId, mic) {
  await v.setSinkId(sinkId);
  v.pause(); v.currentTime = 0; await wait(400);
  mic.blocks.length = 0;
  const map = []; let live = true;
  const cb = (_n, m) => { map.push([m.mediaTime, m.expectedDisplayTime]); if (live) v.requestVideoFrameCallback(cb); };
  v.requestVideoFrameCallback(cb);
  await v.play();
  await new Promise((r) => { v.onended = r; }); await wait(900); live = false;
  const toPerf = median(map.filter(([m]) => m > 0.5).map(([m, t]) => t - m * 1000)); // media time -> clock
  const b = mic.blocks, t0 = b[0].t, n = b.reduce((k, x) => k + x.d.length, 0), x = new Float32Array(Math.floor(n / DEC));
  let i = 0, acc = 0, c = 0;
  for (const k of b) for (const s of k.d) { acc += s; if (++c === DEC) { if (i < x.length) x[i++] = acc / DEC; acc = 0; c = 0; } }
  const off = [];
  for (const beep of BEEPS) {
    const start = Math.round(((toPerf + beep * 1000 - 100 - mic.offset()) / 1000 - t0) * FS), len = Math.round(0.95 * FS);
    if (start < 0 || start + len + TPL.length > x.length) continue;
    const env = new Float32Array(len); let max = 0, sum = 0;
    for (let k = 0; k < len; k++) { let a = 0; for (let j = 0; j < TPL.length; j++) a += TPL[j] * x[start + k + j]; env[k] = Math.abs(a); sum += env[k]; if (env[k] > max) max = env[k]; }
    if (max < 8 * (sum / len)) continue;                 // lost in the noise
    let k = env.findIndex((e) => e > 0.6 * max);         // first arrival, not an echo
    const end = Math.min(len, k + FS * 0.002); for (let q = k; q < end; q++) if (env[q] > env[k]) k = q;
    off.push((k / FS) * 1000 - 100);
  }
  if (!off.length) return null;
  const m = median(off), good = off.filter((o) => Math.abs(o - m) < 15);
  return good.length >= 4 ? good.reduce((a, o) => a + o, 0) / good.length : null;
}

async function openMic(id) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(id && { deviceId: { exact: id } }), echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  let ctx; try { ctx = new AudioContext({ sampleRate: RATE, sinkId: { type: "none" } }); } catch { ctx = new AudioContext({ sampleRate: RATE }); }
  await ctx.audioWorklet.addModule("capture.js"); await ctx.resume();
  const node = new AudioWorkletNode(ctx, "capture", { channelCount: 1, channelCountMode: "explicit" }), blocks = []; let off = Infinity;
  node.port.onmessage = ({ data }) => { off = Math.min(off, performance.now() - data.t * 1000); blocks.push(data); };
  ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination);
  return { blocks, offset: () => off, close() { stream.getTracks().forEach((t) => t.stop()); ctx.close(); } };
}

const BUILTIN = /built-?in|intégré|macbook/i;
$("go").onclick = async () => {
  $("go").disabled = true; let mic;
  try {
    say(msg("mAllow"));
    // First access unlocks device names. Closed right away.
    (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
    const all = await navigator.mediaDevices.enumerateDevices(), name = await currentOutput();
    await chrome.storage.local.set({ device: name });
    const micro = all.find((d) => d.kind === "audioinput" && BUILTIN.test(d.label) && !["default", "communications"].includes(d.deviceId));
    const ref = all.find((d) => d.kind === "audiooutput" && BUILTIN.test(d.label) && !["default", "communications"].includes(d.deviceId));
    if (/eqmac/i.test(name)) throw new Error(msg("eEq"));
    if (!ref) throw new Error(msg("eNoRef"));
    if (name === ref.label) throw new Error(msg("eIsRef"));
    mic = await openMic(micro?.deviceId); await wait(500);
    say(msg("mStep1")); const a = await measure(ref.deviceId, mic);
    if (a == null) throw new Error(msg("eQuietRef"));
    say(msg("mStep2", name)); const b = await measure("", mic);
    if (b == null) throw new Error(msg("eQuietDev"));
    const ms = Math.max(0, Math.min(LIPSINK.MAX, Math.round((b - a) / 5) * 5));
    const s = await chrome.storage.local.get(LIPSINK.DEFAULTS);
    await chrome.storage.local.set({ ...LIPSINK.withDelay({ ...s, device: name }, ms), mode: "auto" });
    window.__result = { a, b, ms };
    say(ms < 25 ? msg("mTiny", String(ms)) : msg("mDone", [name, String(ms)]));
  } catch (e) {
    window.__result = { error: e.message };
    say(e.name === "NotAllowedError" ? msg("eMic") : e.message, true);
  } finally { mic?.close(); $("go").disabled = false; }
};
