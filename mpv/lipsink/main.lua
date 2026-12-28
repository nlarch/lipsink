-- LipSink for mpv: plays the sound early by the lag of the current audio output, one delay per output.
-- Alt+Shift+Up / Down: adjust by 10 ms. Alt+Shift+s: on / off. Alt+Shift+m: measure with the microphone (macOS, needs ffmpeg).
local utils = require "mp.utils"
local here = mp.get_script_directory()
local analyse = dofile(utils.join_path(here, "analyse.lua"))
local opts = { store = "~~state/lipsink.json", ffmpeg = "ffmpeg", microphone = "" }
require("mp.options").read_options(opts, "lipsink")
local store = mp.command_native({ "expand-path", opts.store })
local delays, output, on, busy = {}, nil, true, false

local f = io.open(store); if f then delays = utils.parse_json(f:read("*a")) or {}; f:close() end
local function save()
  local dir = utils.split_path(store); if not utils.file_info(dir) then mp.command_native({ name = "subprocess", args = { "mkdir", "-p", dir } }) end
  local h = io.open(store, "w"); if h then h:write(utils.format_json(delays)); h:close() else mp.msg.error("cannot write " .. store) end
end
local function apply()
  if busy then return end
  local ms = on and output and delays[output] or 0
  mp.set_property_number("audio-delay", -ms / 1000)
end
local function say(s) mp.osd_message("LipSink: " .. s, 4); mp.msg.info(s) end

local function mac_devices(cb)
  mp.command_native_async({ name = "subprocess", playback_only = false, capture_stdout = true, args = { "/usr/sbin/system_profiler", "SPAudioDataType", "-json" } }, function(ok, r)
    local j = ok and utils.parse_json(r.stdout or ""); cb(j and j.SPAudioDataType[1] and j.SPAudioDataType[1]._items or {})
  end)
end
-- mpv says "auto" for the system's default output, so ask the system which one that is.
local function detect(cb)
  local function done(name) if name ~= output then output = name; mp.msg.info("output: " .. tostring(name)); apply() end; if cb then cb() end end
  local dev = mp.get_property("audio-device")
  if dev ~= "auto" and not dev:match("^%w+$") then
    for _, d in ipairs(mp.get_property_native("audio-device-list")) do if d.name == dev then return done(d.description) end end
    return done(dev)
  end
  if mp.get_property("platform") == "darwin" then
    mac_devices(function(items)
      for _, d in ipairs(items) do if d.coreaudio_default_audio_output_device == "spaudio_yes" then return done(d._name) end end
      done(nil)
    end)
  elseif mp.get_property("platform") == "linux" then
    mp.command_native_async({ name = "subprocess", playback_only = false, capture_stdout = true, args = { "pactl", "get-default-sink" } }, function(ok, r)
      done(ok and r.status == 0 and r.stdout:gsub("%s+$", "") or nil)
    end)
  else done("default") end
end
local function change(step)
  if not output then return say("audio output unknown") end
  delays[output] = math.max(0, math.min(1000, (delays[output] or 0) + step)); on = true; save(); apply()
  say(output .. ": " .. delays[output] .. " ms")
end

local function play(file, device, cb)
  mp.set_property("audio-device", device)
  local zeros = {}
  local timer = mp.add_periodic_timer(0.02, function()
    local p = mp.get_property_number("time-pos"); if p and p > 0.7 then zeros[#zeros + 1] = mp.get_time() - p end
  end)
  local function ended(e)
    if e.reason ~= "eof" then return end
    mp.unregister_event(ended); timer:kill(); table.sort(zeros); cb(zeros[math.ceil(#zeros / 2)])
  end
  mp.register_event("end-file", ended); mp.commandv("loadfile", file, "replace")
end
local function measure()
  if busy then return end
  mac_devices(function(items)
    local ref, mic = nil, opts.microphone
    for _, d in ipairs(items) do
      if d.coreaudio_device_transport == "coreaudio_device_type_builtin" then
        if d.coreaudio_device_input and mic == "" then mic = d._name end
        if d.coreaudio_device_output then for _, m in ipairs(mp.get_property_native("audio-device-list")) do if m.description == d._name then ref = m.name end end end
      end
    end
    if not ref or mic == "" or not output then return say("built-in speakers or microphone not found") end
    busy = true
    local was = { path = mp.get_property("path"), pos = mp.get_property_number("time-pos"), dev = mp.get_property("audio-device"), idle = mp.get_property("idle"), keep = mp.get_property("keep-open") }
    local raw = os.tmpname(); local target = output
    mp.set_property("idle", "yes"); mp.set_property("keep-open", "no"); mp.set_property_number("audio-delay", 0)
    local runs, t0 = {}, mp.get_time()
    local function finish(text)
      busy = false; os.remove(raw); mp.set_property("audio-device", was.dev); mp.set_property("idle", was.idle); mp.set_property("keep-open", was.keep)
      if was.path then mp.commandv("loadfile", was.path, "replace", -1, "start=" .. (was.pos or 0)) end
      apply(); say(text)
    end
    local failed = false
    mp.command_native_async({ name = "subprocess", playback_only = false, capture_stderr = true, args = { opts.ffmpeg, "-v", "error", "-y", "-f", "avfoundation", "-i", ":" .. mic, "-t", "27", "-ac", "1", "-ar", "16000", "-f", "s16le", raw } }, function(ok, r)
      if not ok or r.status ~= 0 or #runs < 2 then failed = true; return finish("recording failed. " .. (r and r.stderr or ""):sub(1, 200)) end
      local h = io.open(raw, "rb"); local data = h:read("*a"); h:close()
      local lag, which = analyse(data, runs)
      if not lag then return finish(which == 1 and "can't hear the built-in speakers" or "can't hear " .. target) end
      delays[target] = math.max(0, math.floor(lag * 200 + 0.5) * 5); on = true; save(); finish(target .. ": " .. delays[target] .. " ms")
    end)
    local file = utils.join_path(here, "test.webm")
    play(file, ref, function(z) runs[1] = z - t0; if not failed then play(file, was.dev, function(y) runs[2] = y - t0 end) end end)
  end)
end

mp.add_key_binding("Alt+Shift+UP", "later", function() change(10) end, { repeatable = true })
mp.add_key_binding("Alt+Shift+DOWN", "earlier", function() change(-10) end, { repeatable = true })
mp.add_key_binding("Alt+S", "toggle", function() on = not on; apply(); say(on and "on" or "off") end)
mp.add_key_binding("Alt+M", "measure", measure)
mp.observe_property("audio-device", "string", function() if not busy then detect() end end)
mp.observe_property("audio-device-list", "native", function() if not busy then detect() end end)
mp.add_periodic_timer(5, function() if not busy and not mp.get_property_bool("pause") then detect() end end)
