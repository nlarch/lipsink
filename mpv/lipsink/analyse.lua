-- Finds how much later the beeps of run 2 arrive than those of run 1, in one continuous recording.
-- raw: 16 kHz mono s16le. runs[i]: recording time (s, any constant error is fine) at which media time was 0.
local FS, T = 16000, 0.06
local N = math.floor(FS * T)
local tpl = {}
for i = 0, N - 1 do
  local t = i / FS
  tpl[i + 1] = math.sin(2 * math.pi * (1500 * t + 4500 * t * t / (2 * T))) * math.sin(math.pi * t / T) ^ 2
end
local function phase(raw, zero)
  local found = {}
  for beep = 1, 8 do
    local from = math.floor((zero + beep) * FS)
    if from >= 0 and (from + FS + N) * 2 <= #raw then
      local x = {}
      for i = 1, FS + N do local a, b = raw:byte((from + i) * 2 - 1, (from + i) * 2); local s = a + b * 256; x[i] = s > 32767 and s - 65536 or s end
      local best, at, sum = 0, 0, 0
      for k = 0, FS - 1 do
        local c = 0
        for j = 1, N do c = c + tpl[j] * x[k + j] end
        c = math.abs(c); sum = sum + c
        if c > best then best, at = c, k end
      end
      if best > 8 * sum / FS then found[#found + 1] = at / FS end
    end
  end
  -- The beeps repeat every second, so positions live on a circle: average around the best supported one.
  local top, group = 0, nil
  for _, a in ipairs(found) do
    local n, s = 0, 0
    for _, b in ipairs(found) do local d = (b - a + 0.5) % 1 - 0.5; if math.abs(d) < 0.015 then n = n + 1; s = s + d end end
    if n > top then top, group = n, a + s / n end
  end
  if top >= 4 then return group end
end
return function(raw, runs)
  local a = phase(raw, runs[1]); if not a then return nil, 1 end
  local b = phase(raw, runs[2]); if not b then return nil, 2 end
  return (b - a + 0.15) % 1 - 0.15
end
