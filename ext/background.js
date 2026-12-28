importScripts("shared.js");
let creating = null;
async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  creating ??= chrome.offscreen.createDocument({
    url: "offscreen.html", reasons: ["USER_MEDIA"],
    justification: "Reads the name of the audio output, to turn the delay on with your Bluetooth speaker.",
  }).catch(() => {}).finally(() => { creating = null; });
  await creating;
}
const get = () => chrome.storage.local.get(LIPSINK.DEFAULTS);

async function badge() {
  const d = LIPSINK.effective(await get());
  await chrome.action.setBadgeText({ text: d ? String(d) : "" });
  await chrome.action.setBadgeBackgroundColor({ color: "#0F6E56" });
}
async function syncSites() {
  const { origins = [] } = await chrome.permissions.getAll();
  const extra = origins.filter((o) => !/youtube(-nocookie)?\.com/.test(o));
  const old = await chrome.scripting.getRegisteredContentScripts({ ids: ["sites"] });
  if (old.length) await chrome.scripting.unregisterContentScripts({ ids: ["sites"] });
  if (extra.length) await chrome.scripting.registerContentScripts([{
    id: "sites", matches: extra, js: ["shared.js", "content.js"], allFrames: true, runAt: "document_idle",
  }]);
}
async function injectOpenTabs(origins) {
  for (const t of await chrome.tabs.query({ url: origins }))
    chrome.scripting.executeScript({ target: { tabId: t.id, allFrames: true }, files: ["shared.js", "content.js"] }).catch(() => {});
}
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  await ensureOffscreen(); await syncSites(); await badge();
  await injectOpenTabs(["https://*.youtube.com/*"]);
  if (reason === "install") chrome.tabs.create({ url: "measure.html" });
});
chrome.runtime.onStartup.addListener(async () => { await ensureOffscreen(); await badge(); });
chrome.permissions.onAdded.addListener(async (p) => { await syncSites(); if (p.origins?.length) await injectOpenTabs(p.origins); });
chrome.permissions.onRemoved.addListener(syncSites);
chrome.storage.onChanged.addListener(badge);
chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m.type === "device") chrome.storage.local.set({ device: m.name });
  if (m.type === "wake") { ensureOffscreen().then(() => reply(true)); return true; }
});
chrome.commands.onCommand.addListener(async (c) => {
  const s = await get();
  if (c === "toggle") await chrome.storage.local.set({ mode: s.mode === "off" ? "auto" : "off" });
  else await chrome.storage.local.set(LIPSINK.withDelay(s, LIPSINK.current(s) + (c === "plus" ? 10 : -10)));
});
ensureOffscreen();
