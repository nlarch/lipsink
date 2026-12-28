-- Run by test/mpv.sh inside mpv. Silent.
local root = os.getenv("ROOT")
local analyse = dofile(root .. "/mpv/lipsink/analyse.lua")
local FS, bad = 16000, 0
local function check(name, ok, info) if not ok then bad = bad + 1 end; print((ok and "ok   " or "FAIL ") .. name .. " " .. tostring(info or "")) end
local function fake(lag, noise, hush)   -- 24 s: run 1 starts at 0.4 s, run 2 at 11.3 s and arrives `lag` later
  local x = {}; math.randomseed(1)
  for i = 1, FS * 24 do x[i] = (math.random() - 0.5) * noise end
  for r, start in ipairs({ 0.4, 11.3 + lag }) do for b = 1, 8 do
    if not (hush and r == 2) then local at = math.floor((start + 0.137 + b) * FS)
      for i = 0, 959 do local t = i / FS; x[at + i] = x[at + i] + 6000 * math.sin(2 * math.pi * (1500 * t + 37500 * t * t)) * math.sin(math.pi * t / 0.06) ^ 2 end end
  end end
  local o = {}; for i = 1, #x do local s = math.floor(math.max(-32768, math.min(32767, x[i]))); if s < 0 then s = s + 65536 end; o[i] = string.char(s % 256, math.floor(s / 256)) end
  return table.concat(o)
end
for _, lag in ipairs({ 0, 0.23, 0.61 }) do local got = analyse(fake(lag, 4000), { 0.4, 11.3 }); check("finds " .. lag * 1000 .. " ms", got and math.abs(got - lag) < 0.002, got) end
local got, which = analyse(fake(0.2, 4000, true), { 0.4, 11.3 }); check("silent speaker is refused", got == nil and which == 2)
-- The script itself: a stored delay for the current output must be applied.
mp.add_timeout(2.5, function()
  local d = mp.get_property_number("audio-delay"); check("stored delay applied", math.abs(d + 0.21) < 1e-6, d)
  mp.commandv("script-binding", "lipsink/later")
  mp.add_timeout(0.3, function()
    check("key adds 10 ms", math.abs(mp.get_property_number("audio-delay") + 0.22) < 1e-6, mp.get_property_number("audio-delay"))
    mp.commandv("script-binding", "lipsink/toggle")
    mp.add_timeout(0.3, function() check("off means 0", mp.get_property_number("audio-delay") == 0); mp.commandv("quit", bad > 0 and 1 or 0) end)
  end)
end)
