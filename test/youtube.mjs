// Real YouTube, by hand: `node test/youtube.mjs [shots folder]`. Not run in CI. Muted, and declines cookies.
import { launch } from "./lib.mjs"; import { prepare } from "./prepare.mjs"; import fs from "fs";
await prepare(); const dir = process.argv[2] || "t"; fs.mkdirSync(dir, { recursive: true });
const t = await launch(); await t.set({ lastDelay: 250 });
const p = await t.open("https://www.youtube.com/watch?v=aqz-KE-bpKQ"), wait = (ms) => p.waitForTimeout(ms);
await wait(2500);
for (const b of await p.locator("button").all()) { const l = ((await b.getAttribute("aria-label").catch(() => "")) || "") + (await b.textContent().catch(() => "")); if (/reject all|tout refuser|reject the use/i.test(l)) { await b.click().catch(() => {}); break; } }
await wait(2500);
await p.evaluate(() => document.querySelector("video.html5-main-video")?.play());
const look = async (name) => {
  await wait(2500);
  const g = await p.evaluate(() => { const c = document.querySelector(".lipsink-canvas"); if (!c) return { canvas: false, ad: !!document.querySelector(".ad-showing") }; const r = c.getBoundingClientRect(), s = c.previousSibling.getBoundingClientRect(); return { covers: ["x", "y", "width", "height"].every((k) => Math.abs(r[k] - s[k]) < 1.5), vis: c.style.visibility, size: `${Math.round(r.width)}x${Math.round(r.height)}`, source: c.previousSibling.videoWidth + "x" + c.previousSibling.videoHeight, ad: !!document.querySelector(".ad-showing"), paused: c.previousSibling.paused }; });
  let s = ""; try { const a = await t.stats(p); await wait(3000); const b = await t.stats(p); s = `${b.drawn - a.drawn}/${b.captured - a.captured} frames in 3 s, canvas ${b.w}x${b.h}`; } catch (e) { s = e.message.slice(0, 80); }
  console.log(name.padEnd(14), JSON.stringify(g), s); await p.screenshot({ path: `${dir}/yt-${name}.png` });
};
await look("watch");
await p.keyboard.press("t"); await look("theater");
await p.keyboard.press("f"); await look("fullscreen"); await p.keyboard.press("f"); await wait(800);
await p.locator("a[href*='/watch?v=']:visible").filter({ hasNotText: /^$/ }).last().click().catch((e) => console.log("nav", e.message.slice(0, 60))); await look("next-video"); console.log(p.url().slice(0, 45));
await p.goto("https://www.youtube.com/shorts"); await look("shorts"); await p.keyboard.press("ArrowDown"); await look("next-short");
console.log("script errors from us:", t.errors.filter((e) => /lipsink/i.test(e)).length); await t.close(); process.exit(0);
