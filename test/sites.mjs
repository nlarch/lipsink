// The engine on other real sites, by hand: `node test/sites.mjs`. Muted. The test copy is allowed everywhere; users allow sites one by one.
import fs from "fs"; import { launch } from "./lib.mjs"; import { prepare } from "./prepare.mjs";
await prepare(); const m = JSON.parse(fs.readFileSync("t/ext/manifest.json")); m.host_permissions.push("https://*/*"); m.content_scripts[0].matches.push("https://*/*"); fs.writeFileSync("t/ext/manifest.json", JSON.stringify(m));
const sites = process.argv.slice(2).length ? process.argv.slice(2) : ["https://player.vimeo.com/video/76979871?autoplay=1&muted=1", "https://www.twitch.tv/directory/all", "https://www.dailymotion.com/video/x8jnjq0", "https://archive.org/details/BigBuckBunny_124", "https://www.arte.tv/fr/direct/"];
const t = await launch(); await t.set({ lastDelay: 250 });
await Promise.all(sites.map(async (u) => {
  const p = await t.c.newPage(); let r = "";
  try {
    await p.goto(u, { timeout: 20000, waitUntil: "domcontentloaded" }); await p.waitForTimeout(4000);
    if (u.includes("twitch.tv/directory")) { const h = await p.locator("a[data-a-target='preview-card-image-link']").first().getAttribute("href"); await p.goto("https://www.twitch.tv" + h); await p.waitForTimeout(6000); }
    for (const f of p.frames()) await f.evaluate(() => document.querySelectorAll("video").forEach((v) => { v.muted = true; v.play().catch(() => {}); })).catch(() => {});
    await p.bringToFront(); await p.waitForTimeout(3500);
    const [tab] = await t.sw.evaluate((x) => chrome.tabs.query({ url: x.split("?")[0].split("#")[0] + "*" }), p.url());
    const all = await t.sw.evaluate(async (id) => (await chrome.scripting.executeScript({ target: { tabId: id, allFrames: true }, func: () => ({ reason: __lipsink?.reason, drawn: __lipsink?.engine?.stats.drawn, captured: __lipsink?.engine?.stats.captured, size: __lipsink?.engine && __lipsink.engine.c.width + "x" + __lipsink.engine.c.height, drm: [...document.querySelectorAll("video")].map((v) => !!v.mediaKeys) }) })).map((x) => x.result), tab.id);
    r = JSON.stringify(all.filter((x) => x?.drm.length));
  } catch (e) { r = "error " + e.message.split("\n")[0].slice(0, 120); }
  console.log(new URL(u).hostname.padEnd(22), r);
}));
await t.close(); process.exit(0);
