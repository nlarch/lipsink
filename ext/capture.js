registerProcessor("capture", class extends AudioWorkletProcessor {
  process([input]) { if (input[0]) this.port.postMessage({ t: currentTime, d: input[0].slice() }); return true; }
});
