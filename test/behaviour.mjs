// Everything around the delay: clicks, seeking, pausing, full screen, protected video, switching per output, popup, file player.
import { launch } from "./lib.mjs"; import { prepare } from "./prepare.mjs";
await prepare();
const t = await launch(); let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(info)); };
const p = await t.open(t.base), wait = (ms) => p.waitForTimeout(ms);
const canvas = (q = p) => q.evaluate(() => { const c = document.querySelector(".lipsink-canvas"); if (!c) return null; const r = c.getBoundingClientRect(); return { vis: c.style.visibility, w: r.width, h: r.height, x: r.x, y: r.y, popover: c.matches(":popover-open") }; });
// Frame number seen on the canvas and on the video.
const numbers = () => p.evaluate(() => { const g = new OffscreenCanvas(1280, 720).getContext("2d", { willReadFrequently: true }); return [v, document.querySelector(".lipsink-canvas")].map((s) => { g.drawImage(s, 0, 0, 1280, 720); const d = g.getImageData(0, 250, 1280, 1).data; let n = 0; for (let b = 0; b < 11; b++) if (d[(80 + b * 100) * 4] > 125) n |= 1 << b; return n; }); });
await p.evaluate(() => v.play()); await wait(1500);
let k = await canvas(); check("canvas covers the video", k?.vis === "visible" && k.w === 960 && k.h === 540 && k.x === 20 && k.y === 20, k);
await p.mouse.click(500, 250); check("clicks reach the video", (await p.evaluate(() => clicks)) === 1);
check("player buttons stay on top", await p.evaluate(() => document.elementFromPoint(40, 540)?.id === "over"));
await p.evaluate(() => { v.currentTime = 10; }); await wait(1200);
let [a, b] = await numbers(); check("seek: picture follows", a > 600 && a - b >= 9 && a - b <= 16, [a, b]);
await p.evaluate(() => v.pause()); await wait(700); [a, b] = await numbers(); check("pause: same picture", a === b, [a, b]);
await p.evaluate(() => { v.currentTime = 3; }); await wait(500); [a, b] = await numbers(); check("seek while paused: shown at once", a === b && a === 180, [a, b]);
await p.evaluate(() => { v.playbackRate = 2; return v.play(); }); await wait(1500); [a, b] = await numbers(); check("2x speed: twice the frames behind", a - b >= 20 && a - b <= 30, [a, b]);
await p.evaluate(() => { v.playbackRate = 1; });
await p.evaluate(() => v.requestFullscreen()); await wait(1200); k = await canvas();
check("video element full screen", k?.popover && k.vis === "visible" && k.w === (await p.evaluate(() => innerWidth)), k);
await p.evaluate(() => document.exitFullscreen()); await wait(1000); k = await canvas(); check("back from full screen", !k.popover && k.w === 960, k);
const drm = await t.open(t.base + "?fps=24"); await drm.evaluate(async () => { v.play(); const a = await navigator.requestMediaKeySystemAccess("org.w3.clearkey", [{ initDataTypes: ["webm"], videoCapabilities: [{ contentType: 'video/webm; codecs="vp8"' }] }]); await v.setMediaKeys(await a.createMediaKeys()); }); await wait(1300);
check("protected video left alone", !(await canvas(drm)) && (await t.stats(drm)).reason === "protected"); await drm.close(); await p.bringToFront();
await t.set({ mode: "off" }); await wait(300); check("off removes the canvas", !(await canvas()));
// One delay per output
const D = { mode: "auto", delays: { Speaker: 230, Laptop: 0 } };
await t.set({ ...D, device: "Speaker" }); await wait(1300); check("auto: on with the speaker", (await canvas())?.vis === "visible");
await t.set({ device: "Laptop" }); await wait(300); check("auto: off on the laptop", !(await canvas()));
await t.set({ device: "Never seen" }); await wait(300); check("auto: off on an unknown output", !(await canvas()));
// Popup
const q = await t.open(`chrome-extension://${t.id}/popup.html`); await t.set({ device: "Speaker" }); await q.waitForTimeout(200);
check("popup shows the output's delay", (await q.textContent("#val")) === "230 ms" && (await q.textContent("#dev")) === "Speaker");
await q.click("#plus"); await q.waitForTimeout(200); check("popup changes only this output", JSON.stringify((await t.get()).delays) === '{"Speaker":240,"Laptop":0}' || (await t.get()).delays.Speaker === 240 && (await t.get()).delays.Laptop === 0);
check("no untranslated text", !(await q.evaluate(() => [...document.querySelectorAll("[data-i18n]")].some((e) => !e.textContent))));
// Local file
const f = await t.open(`chrome-extension://${t.id}/player.html`); await f.setInputFiles("#input", ["t/code60.webm", "t/film.srt"]); await f.waitForTimeout(2600);
check("file player: delayed picture", (await canvas(f))?.vis === "visible", await canvas(f));
check("file player: subtitles", (await f.textContent("#subs")).includes("Hello subtitle"));
check("no script errors", !t.errors.length, t.errors);
await t.close(); console.log(bad ? `${bad} failed` : "all passed"); process.exit(bad ? 1 : 0);
