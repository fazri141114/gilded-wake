// The Gilded Wake — audio.js
// Sound made from nothing: a tiny WebAudio synth for the boom of a broadside,
// the splash of a near miss, the thud of a hit and the chink of salvaged gold.
// No files, no network — every sound is an oscillator and a noise buffer,
// shaped on the spot. Browsers demand a gesture first, so the synth wakes on
// the first key or click (input.js calls wake()).

export function makeAudio() {
  let ctx = null;
  let master = null;

  function wake() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
    }
  }

  // A burst of filtered noise: the body of booms and splashes.
  function noise(dur, freq, gain, type = 'lowpass') {
    if (!ctx) return;
    const n = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    src.connect(filter).connect(g).connect(master);
    src.start();
  }

  // A sine thump that falls in pitch: the weight under the noise.
  function thump(from, to, dur, gain) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(from, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g).connect(master);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  return {
    wake,
    // A broadside: layered thumps and noise, heavier with more guns.
    boom(guns) {
      thump(120, 38, 0.5, 0.8);
      noise(0.45, 500, 0.5 + Math.min(0.4, guns * 0.05));
      setTimeout(() => noise(0.3, 300, 0.25), 60);
    },
    splash() { noise(0.35, 1400, 0.22, 'bandpass'); },
    thud() { thump(200, 70, 0.22, 0.6); noise(0.15, 900, 0.3); },
    coin() {
      if (!ctx) return;
      thump(1320, 1760, 0.09, 0.16);
      setTimeout(() => thump(1760, 2200, 0.12, 0.12), 55);
    },
    bell() { thump(880, 860, 0.7, 0.2); thump(1320, 1300, 0.5, 0.08); },
  };
}
