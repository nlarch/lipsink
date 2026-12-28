# Decisions

- **Frames are scheduled on the media clock.** `expectedDisplayTime` wobbles by a few ms; near a refresh boundary that doubled or dropped frames. The engine keeps the median distance between both clocks and starts over after a jump.
- **`LEAD` is 1.5 refreshes.** A canvas reaches the screen one refresh after the video frame it copies. The first version aimed 8 ms ahead and was 17 to 33 ms late on screen. Checked on composited screenshots holding the live and delayed frame together.
- **2D canvas copies rather than `VideoFrame`.** Holding 300 ms of decoder frames can starve the decoder. Memory is capped at about 400 MB by lowering the resolution of the copies.
- **`mediaKeys` set means hands off**, even if this particular video would be readable.
- **Mac app: the overlay is declared non-opaque (alpha 0.999).** macOS stops drawing fully covered windows: with an opaque overlay the source froze while every pacing counter looked perfect. Hence tests that read frame numbers.
- **Mac app: one frame per refresh, in order**, skipping only when more than a refresh behind.
- **Mac app: absolute measurement** (flash seen by ScreenCaptureKit, beep heard by the microphone), since another app can't be told which output to use. It includes the microphone's own latency as far as CoreAudio doesn't report it.
- **mpv shifts the audio** instead of the picture: it reads ahead, so it can.
- **Version 0.9**: measuring has been tested on synthetic recordings, not yet on many real speakers.
