const $ = (id) => document.getElementById(id);
let s, page = null;
async function draw() {
  s = await chrome.storage.local.get(LIPSINK.DEFAULTS);
  const d = LIPSINK.current(s), eff = LIPSINK.effective(s);
  $("dev").textContent = s.device || msg("unknown");
  $("val").textContent = d + " ms"; $("range").value = d;
  document.querySelectorAll("[data-m]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.m === s.mode));
  $("state").textContent = eff ? (page === "protected" ? msg("stProtected") : msg("stOn", String(eff)))
    : s.mode === "off" ? msg("stOff") : !s.device ? msg("stUnknown") : msg("stNone");
}
const save = (ms) => chrome.storage.local.set(LIPSINK.withDelay(s, ms));
const open = (url) => chrome.tabs.create({ url });
$("range").oninput = (e) => save(+e.target.value);
$("minus").onclick = () => save(LIPSINK.current(s) - 10);
$("plus").onclick = () => save(LIPSINK.current(s) + 10);
document.querySelectorAll("[data-m]").forEach((b) => (b.onclick = () => chrome.storage.local.set({ mode: b.dataset.m })));
$("measure").onclick = () => open("measure.html");
$("file").onclick = () => open("player.html");
chrome.storage.onChanged.addListener(draw);
(async () => {
  chrome.runtime.sendMessage({ type: "wake" }).catch(() => {});
  await draw();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let u; try { u = new URL(tab.url); } catch { return; }
  page = (await chrome.tabs.sendMessage(tab.id, { type: "status" }).catch(() => null))?.reason; draw();
  if (!/^https?:$/.test(u.protocol) || /(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname)) return;
  const origins = [`${u.protocol}//${u.hostname}/*`], has = await chrome.permissions.contains({ origins });
  const b = $("site"); b.hidden = false;
  b.textContent = msg(has ? "siteOff" : "siteOn", u.hostname);
  b.onclick = async () => { has ? await chrome.permissions.remove({ origins }) : await chrome.permissions.request({ origins }); window.close(); };
})();
