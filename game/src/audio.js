// Fully synthesized WebAudio: engine hum, scan ping, discovery chime, alarms,
// dock clunks and jingles. No audio files. Starts on first user gesture.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(master);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol = 0.2, freq = 800, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    setMuted(value) { muted = value; if (master) master.gain.value = muted ? 0 : 0.5; },
    get muted() { return muted; },
    /** Engine hum follows thrust: level 0..1, boost raises pitch. */
    engine(level, boost) {
      if (!ctx || !engineGain) return;
      const t = ctx.currentTime;
      engineGain.gain.setTargetAtTime(muted ? 0 : level * 0.07, t, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + level * 40 + (boost ? 38 : 0), t, 0.1);
    },
    scanPing(progress) { tone(520 + progress * 720, 0.16, 'sine', 0.12); },
    discovery() { tone(660, 0.14, 'sine', 0.22); tone(880, 0.18, 'sine', 0.22, null, 0.09); tone(1320, 0.3, 'sine', 0.2, null, 0.18); },
    mission() { tone(523, 0.12, 'triangle', 0.22); tone(784, 0.22, 'triangle', 0.22, null, 0.1); },
    alarm() { tone(880, 0.12, 'square', 0.1); tone(880, 0.12, 'square', 0.1, null, 0.16); },
    hit() { noise(0.18, 0.3, 300); tone(140, 0.2, 'sawtooth', 0.18, 60); },
    bolt() { tone(1400, 0.1, 'sawtooth', 0.06, 500); },
    pulse() { tone(180, 0.35, 'sine', 0.28, 900); noise(0.25, 0.12, 1200); },
    salvage() { tone(990, 0.1, 'triangle', 0.18); tone(1480, 0.14, 'triangle', 0.16, null, 0.06); },
    dock() { tone(220, 0.12, 'square', 0.16); noise(0.1, 0.2, 500, 0.05); tone(330, 0.2, 'triangle', 0.18, null, 0.14); },
    buy() { tone(740, 0.09, 'triangle', 0.2); tone(1100, 0.16, 'triangle', 0.2, null, 0.07); },
    deny() { tone(200, 0.16, 'square', 0.12, 150); },
    victory() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.24, 'triangle', 0.22, null, i * 0.13)); },
    wreck() { noise(0.6, 0.35, 200); tone(300, 0.8, 'sawtooth', 0.2, 40); },
    ui() { tone(600, 0.06, 'sine', 0.1); },
    sample() { tone(880, 0.1, 'triangle', 0.2); tone(1174, 0.16, 'triangle', 0.2, null, 0.07); tone(1568, 0.22, 'sine', 0.16, null, 0.14); },
    sampleTick(progress) { tone(700 + progress * 500, 0.09, 'sine', 0.08); },
    relic() { [659, 880, 1108, 1318, 1760].forEach((f, i) => tone(f, 0.3, 'sine', 0.2, null, i * 0.11)); },
    landfall() { tone(220, 0.5, 'sawtooth', 0.14, 90); noise(0.45, 0.16, 350, 0.1); tone(440, 0.18, 'triangle', 0.18, null, 0.42); },
    liftoff() { tone(160, 0.6, 'sawtooth', 0.14, 520); noise(0.5, 0.14, 600, 0.05); },
    event() { tone(494, 0.16, 'triangle', 0.2); tone(740, 0.24, 'triangle', 0.2, null, 0.12); },
    roverHit() { noise(0.12, 0.2, 420); tone(180, 0.12, 'square', 0.1, 90); },
  };
}
