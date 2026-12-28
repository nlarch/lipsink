#!/bin/sh
# The real menu bar app, end to end and silent: a delay stored for this output + mpv must bring the overlay up by itself, and "off" must remove it.
cd "$(dirname "$0")/.."; A=dist/LipSink.app/Contents/MacOS/LipSink; D=io.github.nlarch.lipsink
if defaults read $D 2>/dev/null | grep -q "="; then echo "LipSink already has settings here: not touching them"; exit 1; fi
OUT=$(system_profiler SPAudioDataType -json | python3 -c 'import json,sys;print(next(d["_name"] for d in json.load(sys.stdin)["SPAudioDataType"][0]["_items"] if d.get("coreaudio_default_audio_output_device")=="spaudio_yes"))')
OUT="$OUT" python3 -c 'import os,plistlib,sys;plistlib.dump({"delays":{os.environ["OUT"]:{"io.mpv":250},"Other speaker":{"io.mpv":99}}},open("t/pref.plist","wb"))'
defaults import $D t/pref.plist
"${MPV:-mpv}" --no-config --ao=null --loop --really-quiet --geometry=1280x720+100+100 t/code60.webm & P=$!
sleep 3; "$A" & L=$!; sleep 3
panel() { swift -e 'import CoreGraphics
let pid = Int(CommandLine.arguments[1])!; print((CGWindowListCopyWindowInfo([.optionOnScreenOnly], 0) as! [[String: Any]]).filter { $0["kCGWindowOwnerPID"] as? Int == pid && ($0["kCGWindowBounds"] as! [String: Any])["Width"] as! Double > 300 }.count)' $L; }
bad=0; [ "$(panel)" = 1 ] && echo "ok   overlay appears by itself" || { echo "FAIL overlay missing"; bad=1; }
ps -o %cpu= -p $L | sed 's/^/     app cpu %/'
kill $P; wait $P 2>/dev/null; sleep 1; [ "$(panel)" = 0 ] && echo "ok   overlay leaves with the window" || { echo "FAIL overlay stays"; bad=1; }
kill $L; defaults delete $D; exit $bad
