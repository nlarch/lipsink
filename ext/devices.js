// Name of the default audio output. Chrome hides it until microphone access is granted.
async function currentOutput() {
  const outs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audiooutput");
  const def = outs.find((d) => d.deviceId === "default") || outs[0];
  if (!def?.label) return null;
  const real = outs.find((d) => !["default", "communications"].includes(d.deviceId) && def.label.endsWith(d.label));
  return (real?.label || def.label.replace(/^[^-]{3,20} - /, "")).trim();
}
