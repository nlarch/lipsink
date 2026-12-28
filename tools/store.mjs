// Store pictures (1280x800) and popup shots, from the real extension. Muted.
import fs from "fs"; import { execSync } from "child_process"; import { launch } from "../test/lib.mjs"; import { prepare } from "../test/prepare.mjs";
await prepare(); const t = await launch(); await t.set({ mode: "auto", delays: { "Living-room speaker (Bluetooth)": 230 }, device: "Living-room speaker (Bluetooth)" });
const q = await t.open(`chrome-extension://${t.id}/popup.html`); await q.setViewportSize({ width: 300, height: 400 });
await q.evaluate(() => { s.device; }); await t.sw.evaluate(() => chrome.storage.local.set({ device: "Living-room speaker (Bluetooth)" })); await q.waitForTimeout(200);
await q.locator("body").screenshot({ path: "docs/popup.png" });
const p = await t.open(`chrome-extension://${t.id}/measure.html`); await p.setViewportSize({ width: 1280, height: 800 }); await p.screenshot({ path: "store/2-measure.png" });
const pop = fs.readFileSync("docs/popup.png").toString("base64"), h = await t.c.newPage(); await h.setViewportSize({ width: 1280, height: 800 });
await h.setContent(`<body style="margin:0;height:800px;background:#111618;color:#fff;font-family:system-ui;display:grid;grid-template-columns:1fr 420px;align-items:center;padding:0 90px;box-sizing:border-box;gap:60px"><div><h1 style="font-size:58px;line-height:1.1;margin:0 0 24px">Bluetooth sound is late.<br>Make the picture wait.</h1><p style="font-size:25px;line-height:1.45;color:#a9b8b3;margin:0">LipSink measures the lag of your speaker with the microphone, then delays the video by the same amount.</p></div><img src="data:image/png;base64,${pop}" style="width:400px;border-radius:16px;zoom:1"></body>`);
await h.screenshot({ path: "store/1-main.png" }); await t.close(); process.exit(0);
