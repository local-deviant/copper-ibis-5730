// audio.mjs — semua suara disintesis dengan WebAudio, tanpa file aset.
// Dipanggil hanya setelah interaksi user (klik/tombol) supaya AudioContext boleh jalan.

export function makeAudio() {
  const a = {
    ctx: null,
    muted: false,
    crowdLevel: 0, // 0..1 — bed sorakan penonton yang naik saat gol
    crowdNodes: null,
  };

  function ensure() {
    if (!a.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      a.ctx = new AC();
      startCrowdBed(a);
    }
    if (a.ctx.state === 'suspended') a.ctx.resume().catch(() => {});
    return a.ctx;
  }

  a.unlock = () => ensure();

  a.kick = (power = 0.6) => {
    const ctx = ensure();
    if (!ctx || a.muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.5 * (0.4 + power), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  };

  a.whistle = (blasts = 1) => {
    const ctx = ensure();
    if (!ctx || a.muted) return;
    for (let b = 0; b < blasts; b++) {
      const t = ctx.currentTime + b * 0.32;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(2350, t);
      osc.frequency.setValueAtTime(2100, t + 0.1);
      osc.frequency.setValueAtTime(2350, t + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.setValueAtTime(0.12, t + 0.22);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.3);
    }
  };

  a.cheer = () => {
    const ctx = ensure();
    if (!ctx || a.muted) return;
    a.crowdLevel = 1;
    // Tiupan "horn" gol: dua nada naik.
    const t = ctx.currentTime;
    for (const [f, dt] of [[392, 0], [523, 0.12], [659, 0.24]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + dt);
      g.gain.exponentialRampToValueAtTime(0.14, t + dt + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + dt + 0.5);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + dt);
      osc.stop(t + dt + 0.55);
    }
  };

  a.click = () => {
    const ctx = ensure();
    if (!ctx || a.muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 660;
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  };

  /** Turunkan sorakan perlahan tiap frame (dipanggil dari loop). */
  a.tick = (dt) => {
    if (a.crowdLevel > 0.12) a.crowdLevel = Math.max(0.12, a.crowdLevel - dt * 0.45);
    if (a.crowdNodes) {
      a.crowdNodes.gain.gain.value = a.muted ? 0 : 0.02 + a.crowdLevel * 0.05;
    }
  };

  return a;
}

/** Bed noise penonton: looped noise buffer pelan, gain diatur tick(). */
function startCrowdBed(a) {
  const ctx = a.ctx;
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02; // brown-ish
    data[i] = last * 3.0;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 500;
  filter.Q.value = 0.6;
  const gain = ctx.createGain();
  gain.gain.value = 0.02;
  src.connect(filter).connect(gain).connect(ctx.destination);
  src.start();
  a.crowdNodes = { gain };
}
