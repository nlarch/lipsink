// mode: "auto" (depends on the audio output), "on" (always), "off" (never).
// delays: ms, one per audio output, for this browser only. device: current output, null when unknown.
var LIPSINK = {
  MAX: 800,
  DEFAULTS: { mode: "auto", delays: {}, lastDelay: 200, device: null },
  effective(s) {
    if (s.mode === "off") return 0;
    const own = s.device ? s.delays[s.device] : undefined;
    if (s.mode === "auto") return own || 0;
    return own ?? s.lastDelay;
  },
  current(s) { return (s.device ? s.delays[s.device] : undefined) ?? (s.device ? 0 : s.lastDelay); },
  withDelay(s, ms) {
    ms = Math.max(0, Math.min(LIPSINK.MAX, Math.round(ms)));
    const out = { lastDelay: ms || s.lastDelay };
    if (s.device) out.delays = { ...s.delays, [s.device]: ms };
    return out;
  },
};
