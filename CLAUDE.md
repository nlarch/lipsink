# LipSink

Delays the picture to match late Bluetooth sound. Three parts, no runtime dependency:
`ext/` (Chromium extension, MV3), `mpv/lipsink/` (Lua script), `mac/` (Swift menu bar app, Command Line Tools only).

- `npm test`: extension, in a real muted browser. `test/mpv.sh`: script. `mac/build.sh && dist/LipSink.app/Contents/MacOS/LipSink --selftest`: app. `test/mac.sh`, `test/app.sh`: app on screen (needs mpv and screen recording).
- Run `test/timing.mjs` alone: load distorts it.
- Tests never make a sound. Anything audible is run by a person.
- Never work around DRM. Never put a device name, local path or personal address in the repository.
- Text shown to users lives in `ext/_locales` (en + fr) and `tr()` in `mac/`.
- Surprising choices: `docs/decisions.md`. Store texts: `store/listing.md`.
