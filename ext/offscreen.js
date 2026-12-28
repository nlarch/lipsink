let last;
async function check() {
  const name = await currentOutput().catch(() => null);
  if (name === last) return;
  last = name;
  chrome.runtime.sendMessage({ type: "device", name }).catch(() => { last = undefined; });
}
navigator.mediaDevices.addEventListener("devicechange", () => { check(); setTimeout(check, 800); });
setInterval(check, 3000);
check();
