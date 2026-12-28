#!/bin/sh
# Tests the mpv script without any sound. MPV=path/to/mpv to pick a build.
cd "$(dirname "$0")/.." && mkdir -p t && export ROOT="$PWD" STORE="$PWD/t/mpv-store.json"
case $(uname) in
  Darwin) OUT=$(system_profiler SPAudioDataType -json | python3 -c 'import json,sys;print(next(d["_name"] for d in json.load(sys.stdin)["SPAudioDataType"][0]["_items"] if d.get("coreaudio_default_audio_output_device")=="spaudio_yes"))') ;;
  *) OUT=$(pactl get-default-sink) ;;
esac
OUT="$OUT" python3 -c 'import json,os;json.dump({os.environ["OUT"]:210},open(os.environ["STORE"],"w"))'
"${MPV:-mpv}" --no-config --ao=null --vo=null --idle --really-quiet=no --msg-level=all=warn,mpv=info,lipsink=info --script=mpv/lipsink --script=test/mpv.lua --script-opts=lipsink-store="$STORE" --loop t/code60.webm
