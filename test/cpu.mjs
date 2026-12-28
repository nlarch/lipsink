// CPU used by the whole browser with LipSink off, then on. By hand: `node test/cpu.mjs`. BROWSER=path picks another Chromium.
import { launch } from "./lib.mjs"; import { prepare } from "./prepare.mjs"; import { execSync } from "child_process";
await prepare(); const t = await launch(), p = await t.open(t.base + "?fps=60"); await p.evaluate(() => v.play());
const cpu = () => execSync("ps -A -o cputime=,command=").toString().split("\n").filter((l) => l.includes(t.prof) || l.includes(t.tag)).reduce((a, l) => { const [m, s] = l.trim().split(" ")[0].split(":").slice(-2); return a + +m * 60 + +s; }, 0);
for (const mode of ["off", "on", "off", "on"]) { await t.set({ mode, lastDelay: 250 }); await p.waitForTimeout(2000); const a = cpu(); await p.waitForTimeout(8000); console.log(mode, (((cpu() - a) / 8) * 100).toFixed(0) + "% of one core"); }
const s = await t.stats(p).catch(() => null); console.log("stats", s); await t.close(); process.exit(0);
