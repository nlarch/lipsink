// Is the picture delayed by the requested amount, on screen, and is it smooth? Run alone: it is sensitive to load.
import { launch, onScreen, summary } from "./lib.mjs"; import { prepare } from "./prepare.mjs";
await prepare();
const slack = process.env.CI ? 45 : 14, t = await launch(); let bad = 0;
for (const fps of [60, 24]) {
  const p = await t.open(t.base + "?fps=" + fps); await p.evaluate(() => v.play());
  for (const d of fps === 60 ? [100, 200, 300, 500] : [200]) {
    await t.set({ lastDelay: d }); await p.waitForTimeout(1500);
    const a = await t.stats(p); await p.waitForTimeout(3000); const b = await t.stats(p);
    const captured = b.captured - a.captured, drawn = b.drawn - a.drawn, s = summary(await onScreen(p), fps);
    const ok = Math.abs(s.mean - d) <= slack + (fps === 24 ? 14 : 0) && (process.env.CI || drawn >= captured * 0.97); if (!ok) bad++;
    console.log(ok ? "ok  " : "FAIL", `${fps} fps, asked ${d} ms: on screen mean ${s.mean}, median ${s.median}, range ${s.lo}-${s.hi}; ${drawn}/${captured} frames shown, ${((b.ticks - a.ticks) / 3).toFixed(0)} refreshes/s`);
  }
  await p.close();
}
await t.close(); process.exit(bad ? 1 : 0);
