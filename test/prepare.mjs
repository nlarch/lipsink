// Builds t/: a copy of the extension allowed on localhost, and videos whose every frame carries its number in binary.
import fs from "fs"; import { spawn } from "child_process"; import { once } from "events";
const W = 1280, H = 720;
export async function prepare() {
  fs.rmSync("t/ext", { recursive: true, force: true }); fs.mkdirSync("t", { recursive: true });
  fs.cpSync("ext", "t/ext", { recursive: true });
  const m = JSON.parse(fs.readFileSync("t/ext/manifest.json"));
  m.host_permissions.push("http://localhost/*"); m.content_scripts[0].matches.push("http://localhost/*");
  fs.writeFileSync("t/ext/manifest.json", JSON.stringify(m));
  await Promise.all([60, 24].map((fps) => fs.existsSync(`t/code${fps}.webm`) || video(fps)));
  fs.writeFileSync("t/film.srt", "1\n00:00:01,000 --> 00:00:09,000\nHello subtitle\n");
}
async function video(fps) {
  const ff = spawn("ffmpeg", `-v error -y -f rawvideo -pix_fmt gray -s ${W}x${H} -r ${fps} -i - -f lavfi -i sine=300:d=20 -shortest -c:v libvpx -deadline realtime -cpu-used 8 -b:v 6M -pix_fmt yuv420p -c:a libopus t/tmp${fps}.webm`.split(" "), { stdio: ["pipe", "inherit", "inherit"] });
  for (let i = 0; i < fps * 20; i++) {
    const row = Buffer.alloc(W, 60), blank = Buffer.alloc(W, 60);
    for (let b = 0; b < 11; b++) row.fill((i >> b) & 1 ? 235 : 16, 40 + b * 100, 120 + b * 100);
    const f = Buffer.concat(Array.from({ length: H }, (_, y) => ((y >= 200 && y < 300) || (y >= 540 && y < 660) ? row : blank)));
    if (!ff.stdin.write(f)) await once(ff.stdin, "drain");
  }
  ff.stdin.end(); const [code] = await once(ff, "close"); if (code) throw new Error("ffmpeg failed");
  fs.renameSync(`t/tmp${fps}.webm`, `t/code${fps}.webm`);
}
if (process.argv[1].endsWith("prepare.mjs")) await prepare();
