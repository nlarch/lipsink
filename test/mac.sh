#!/bin/sh
# Universal mode against a silent mpv window, frame by frame. Needs the screen recording permission and mpv (MPV=path).
cd "$(dirname "$0")/.." && node test/prepare.mjs; A=dist/LipSink.app/Contents/MacOS/LipSink; bad=0
probe() { # file, probe arguments, mpv arguments
  f=$1; p=$2; shift 2; "${MPV:-mpv}" --no-config --ao=null --loop --no-border --really-quiet "$@" "$f" & P=$!; sleep 4; "$A" --probe $P $p || bad=1; kill $P; wait $P 2>/dev/null; }
probe t/code60.webm "250 5" --geometry=2400x1350+20+60
probe t/code24.webm "200 5" --geometry=1280x720+100+100
probe t/code60.webm "300 5" --fullscreen
probe ext/test.webm "0 9 --flashes" --geometry=1280x720+100+100
exit $bad
