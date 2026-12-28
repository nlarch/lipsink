# LipSink

**Bluetooth sound is late. LipSink measures by how much, and makes the picture wait.**

![A ball lands before its sound; with LipSink both land together](docs/demo.gif)

*The picture is the real engine, recorded. The circle on the right is a drawing of the sound, since a GIF is silent.*

## Pick your tool

| You watch in | Use | Status |
| --- | --- | --- |
| Chrome, Brave, other Chromium browsers | [Extension](#browser-extension-1-minute) | beta |
| A video file the browser can play | The extension's own player ("Play a video file") | beta |
| mpv | [Script](#mpv) | beta |
| QuickTime Player and other Mac apps | [Mac app](#mac-app) | experimental |

Each keeps **one delay per audio output**, and the Mac app one per output *and* app, because some apps already make up for part of the lag.

## Browser extension (1 minute)

1. Download `lipsink-extension.zip` from the [latest release](https://github.com/nlarch/lipsink/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, pick the folder.
3. The measuring page opens. Connect your speaker, click **Start measuring**, allow the microphone.

That's all. On YouTube the delay turns on when this speaker is the output, and off when it isn't. For any other site, open the popup and click **Turn on for …**.

<img src="docs/popup.png" width="260" alt="The popup: audio output, mode, delay, measure button">

Shortcuts: `Alt+Shift+S` on/off, `Alt+Shift+Up` / `Down` ±10 ms.

## mpv

Copy the `mpv/lipsink` folder into `~/.config/mpv/scripts/`. mpv can play the sound *early*, so nothing is redrawn and it costs nothing.

`Alt+Shift+Up` / `Down` ±10 ms, `Alt+Shift+S` on/off, `Alt+Shift+M` measure with the microphone (macOS, needs `ffmpeg`).

VLC and IINA have the same setting by hand: *Track Synchronization* in VLC, *Audio Delay* in IINA. Use a negative value.

## Mac app

macOS 14 or later. Download `LipSink-mac.zip` from the [latest release](https://github.com/nlarch/lipsink/releases/latest), or run `mac/build.sh`. The app isn't notarized: on first launch, allow it in *System Settings > Privacy & Security > Open Anyway*. It asks for screen recording, which is how it sees the window it delays. Nothing is saved or sent.

Click your video app, then the LipSink icon in the menu bar: set the delay, or choose **Measure in this app**.

## How it works

Sound can't be played before it exists, so the picture is delayed instead.

- **Extension.** Each video frame is copied (`requestVideoFrameCallback`) and drawn N ms later on a canvas placed over the video, below the player's buttons. The browser's display times wobble by a few milliseconds, so frames are scheduled on the video's own clock. Audio is never touched.
- **Measuring.** A clip with 8 flashes and beeps plays on the built-in speakers, then on the Bluetooth device, while the microphone listens. Subtracting the two cancels the latency of the screen and of the microphone.
- **Mac app.** ScreenCaptureKit captures one window; a click-through window placed right above redraws it N ms later. To measure, it watches the flashes and listens to the beeps in the app itself.

## What was measured

On a MacBook Air M2 with a 60 Hz screen, reading frame numbers off the composited screen:

| | Asked | On screen | Frames lost |
| --- | --- | --- | --- |
| Extension, 720p60 | 100 / 200 / 300 / 500 ms | 90 / 199 / 302 / 499 ms | 1 of 717 |
| Extension, 720p24 | 200 ms | 208 ms | 1 of 73 |
| Mac app over mpv, 60 fps, 2400×1350 pixels | 250 ms | 258 ms | 0 of 316 |
| Mac app over QuickTime Player, 60 fps | 250 ms | 259 ms | 0 of 303 |

Cost: about 27% of one core more for the extension (720p60), about 8% for the Mac app itself.

Real sites tried: YouTube (watch page, theater, full screen, next video, Shorts), Twitch and Arte. Also checked in Brave.

Run them yourself: `npm test`, `test/mac.sh`, `node test/youtube.mjs`, `node test/sites.mjs`.

## Limits

- **Netflix, Disney+, Prime Video and other protected video: no.** Copies of protected video come out black. LipSink detects it in the browser, leaves the video alone, and will never try to get around it. In the Mac app, turn the delay off for such windows.
- **Video calls and games: no.** Delaying the picture doesn't help when you interact with it.
- Captions drawn by the site (YouTube's, for instance) are not delayed.
- Picture-in-picture shows the original, undelayed video.
- Chrome hides the name of the audio output until the microphone is allowed. Without it, use the **Always** mode.
- Automatic measuring needs built-in speakers and a built-in microphone. Otherwise, set the delay by ear.
- Audio tools such as eqMac add their own delay. Quit them while measuring.
- In the Mac app the whole window is delayed, its controls included.
- Not tested: YouTube ads, Vimeo, Dailymotion, Plex, Jellyfin, Windows, 120 Hz screens, VLC, IINA.

## Privacy

No account, no analytics, no network request. The microphone is used only while measuring, and nothing is recorded. The mpv script writes one temporary recording and deletes it right after.

## Similar projects

[LateFrame](https://github.com/keiji58/lateframe-youtube) (open source, YouTube), [Bluetooth Video Sync](https://chromewebstore.google.com/detail/bluetooth-video-sync/bhnihdijffbamemdghdljbnafgedankj), [BT-Latency](https://chromewebstore.google.com/detail/bt-latency-fix-for-wirele/ngajmckbgaffpkbbbmdlmobjbpgleojn), [Video Delay](https://chromewebstore.google.com/detail/video-delay-bluetooth-syn/filgmkafnnmcicmjndgmclkhpgcpgkdn) and [LagSync](https://chromewebstore.google.com/detail/lagsync-bluetooth-audio-f/ijhhkocgkagcfkoinilkjdcadljdjmaf) tackle the same problem in the browser. We haven't benchmarked them.

## License

[MIT](LICENSE)
