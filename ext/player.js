const $ = (id) => document.getElementById(id), v = $("v"), stage = $("stage");
const clock = (s) => { s = Math.floor(s || 0); const m = Math.floor(s / 60) % 60, h = Math.floor(s / 3600); return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s % 60).padStart(2, "0"); };
let url, idle;
async function load(files) {
  const all = [...files], sub = all.find((f) => /\.(srt|vtt)$/i.test(f.name)), film = all.find((f) => f !== sub);
  if (film) {
    $("note").textContent = ""; URL.revokeObjectURL(url); url = URL.createObjectURL(film);
    document.title = film.name; v.querySelectorAll("track").forEach((t) => t.remove()); $("subs").textContent = "";
    $("empty").hidden = true; stage.hidden = false; v.src = url; v.play().catch(() => {});
  }
  if (sub) subtitles(await sub.text());
}
// The canvas covers the video, so subtitles are drawn above it, with the same delay as the picture.
function subtitles(text) {
  if (!/^\uFEFF?WEBVTT/.test(text)) text = "WEBVTT\n\n" + text.replace(/\r/g, "").replace(/(\d\d:\d\d:\d\d),(\d{3})/g, "$1.$2");
  v.querySelectorAll("track").forEach((t) => t.remove());
  const t = document.createElement("track"); t.kind = "subtitles"; t.src = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
  v.append(t); t.track.mode = "hidden";
  t.track.oncuechange = () => {
    const lines = [...t.track.activeCues].map((c) => c.getCueAsHTML());
    setTimeout(() => $("subs").replaceChildren(...lines.map((l) => { const d = document.createElement("div"); d.append(l); return d; })), v.paused ? 0 : __lipsink.delay);
  };
}
v.onerror = () => { stage.hidden = true; $("empty").hidden = false; $("note").textContent = msg("pBad"); };
v.addEventListener("playing", () => setTimeout(() => { if (!v.paused && v.currentTime > 1 && !v.webkitAudioDecodedByteCount) $("note").textContent = msg("pMute"); }, 2500));
v.onplay = v.onpause = () => { $("play").innerHTML = v.paused ? "&#9654;" : "&#10074;&#10074;"; };
v.ontimeupdate = () => { $("seek").value = (1000 * v.currentTime) / v.duration || 0; $("time").textContent = `${clock(v.currentTime)} / ${clock(v.duration)}`; };
const toggle = () => (v.paused ? v.play() : v.pause()), full = () => (document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen());
$("play").onclick = v.onclick = toggle; $("fs").onclick = v.ondblclick = full;
$("seek").oninput = (e) => { v.currentTime = (e.target.value / 1000) * v.duration; };
$("vol").oninput = (e) => { v.volume = +e.target.value; };
$("pick").onclick = () => $("input").click(); $("input").onchange = (e) => load(e.target.files);
document.ondragover = (e) => e.preventDefault(); document.ondrop = (e) => { e.preventDefault(); load(e.dataTransfer.files); };
document.onkeydown = (e) => {
  if (stage.hidden || e.altKey || e.metaKey || e.ctrlKey || e.target.matches("input,button")) return;
  const k = { " ": toggle, k: toggle, f: full, ArrowLeft: () => (v.currentTime -= 5), ArrowRight: () => (v.currentTime += 5) }[e.key];
  if (k) { e.preventDefault(); k(); }
};
stage.onpointermove = () => { stage.classList.remove("idle"); clearTimeout(idle); idle = setTimeout(() => !v.paused && stage.classList.add("idle"), 2500); };
