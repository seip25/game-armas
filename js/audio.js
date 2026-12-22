// Sonidos sintetizados con WebAudio: no hace falta descargar archivos.
let ctx = null;
let noiseBuf = null;
let master = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 18;
  comp.ratio.value = 8;
  master.connect(comp).connect(ctx.destination);

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
}

function noiseBurst({ dur = 0.15, freq = 1500, q = 0.8, gain = 0.8, type = 'lowpass', delay = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.4);
  src.stop(t + dur + 0.02);
}

function tone({ freq = 200, to = 60, dur = 0.12, gain = 0.6, type = 'sine', delay = 0 }) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  pistol() { noiseBurst({ dur: 0.18, freq: 2200, gain: 0.9 }); tone({ freq: 160, to: 45, dur: 0.12, gain: 0.8 }); },
  rifle() { noiseBurst({ dur: 0.12, freq: 3000, gain: 0.7 }); tone({ freq: 220, to: 60, dur: 0.08, gain: 0.6 }); },
  shotgun() { noiseBurst({ dur: 0.35, freq: 1200, gain: 1.0 }); tone({ freq: 110, to: 35, dur: 0.25, gain: 1.0 }); },
  sniper() {
    noiseBurst({ dur: 0.5, freq: 1600, gain: 1.0 }); tone({ freq: 140, to: 30, dur: 0.4, gain: 1.0 });
    tone({ freq: 900, to: 600, dur: 0.05, gain: 0.2, type: 'square', delay: 0.55 });
    tone({ freq: 600, to: 900, dur: 0.05, gain: 0.2, type: 'square', delay: 0.75 });
  },
  smg() { noiseBurst({ dur: 0.07, freq: 2600, gain: 0.45, type: 'bandpass', q: 1.2 }); tone({ freq: 260, to: 90, dur: 0.05, gain: 0.35 }); },
  revolver() { noiseBurst({ dur: 0.28, freq: 1800, gain: 1.0 }); tone({ freq: 130, to: 38, dur: 0.2, gain: 0.95 }); },
  swap() { tone({ freq: 500, to: 800, dur: 0.05, gain: 0.18, type: 'square' }); tone({ freq: 900, to: 700, dur: 0.04, gain: 0.15, type: 'square', delay: 0.12 }); },
  zoom() { tone({ freq: 1200, to: 1500, dur: 0.06, gain: 0.08, type: 'sine' }); },
  flashbang() {
    noiseBurst({ dur: 0.25, freq: 5000, gain: 0.9, type: 'highpass' });
    tone({ freq: 3800, to: 3600, dur: 2.2, gain: 0.07, type: 'sine', delay: 0.05 });
  },
  freeze() {
    noiseBurst({ dur: 0.5, freq: 4200, gain: 0.5, type: 'bandpass', q: 3 });
    for (let i = 0; i < 4; i++) tone({ freq: 2400 + i * 400, to: 2600 + i * 300, dur: 0.08, gain: 0.08, type: 'triangle', delay: i * 0.06 });
  },
  fireWhoosh() { noiseBurst({ dur: 0.7, freq: 700, gain: 0.8 }); tone({ freq: 90, to: 50, dur: 0.5, gain: 0.5 }); },
  empty() { tone({ freq: 1800, to: 1200, dur: 0.03, gain: 0.3, type: 'square' }); },
  reload() {
    tone({ freq: 900, to: 500, dur: 0.05, gain: 0.25, type: 'square' });
    tone({ freq: 700, to: 1100, dur: 0.06, gain: 0.25, type: 'square', delay: 0.35 });
  },
  hit() { tone({ freq: 1400, to: 900, dur: 0.06, gain: 0.25, type: 'triangle' }); },
  headshot() { tone({ freq: 1800, to: 1700, dur: 0.18, gain: 0.3, type: 'triangle' }); tone({ freq: 2700, to: 2600, dur: 0.15, gain: 0.15, type: 'sine' }); },
  kill() { tone({ freq: 500, to: 120, dur: 0.3, gain: 0.35, type: 'sawtooth' }); },
  enemyShot() { noiseBurst({ dur: 0.14, freq: 1700, gain: 0.35, type: 'bandpass', q: 1.5 }); },
  laserCharge() { tone({ freq: 300, to: 1200, dur: 0.5, gain: 0.07, type: 'sawtooth' }); },
  whizz() { noiseBurst({ dur: 0.25, freq: 4000, gain: 0.25, type: 'bandpass', q: 6 }); },
  hurt() { tone({ freq: 90, to: 40, dur: 0.25, gain: 0.9 }); noiseBurst({ dur: 0.1, freq: 600, gain: 0.5 }); },
  /** Campana del duelo: golpe y varios armónicos que se apagan despacio. */
  bell() {
    noiseBurst({ dur: 0.05, freq: 5200, gain: 0.35, type: 'highpass' });
    for (const [f, g, d] of [[523, 0.4, 1.8], [1046, 0.28, 1.4], [1412, 0.2, 1.0], [2093, 0.12, 0.7]]) tone({ freq: f, to: f * 0.995, dur: d, gain: g });
  },
  wave() { tone({ freq: 440, to: 440, dur: 0.12, gain: 0.25, type: 'square' }); tone({ freq: 660, to: 660, dur: 0.2, gain: 0.25, type: 'square', delay: 0.14 }); },
  explosion() {
    noiseBurst({ dur: 1.2, freq: 900, gain: 1.2 });
    tone({ freq: 80, to: 25, dur: 0.8, gain: 1.0 });
    noiseBurst({ dur: 0.18, freq: 3000, gain: 0.7, type: 'bandpass', q: 1.2 });
  },
  pin() {
    tone({ freq: 1900, to: 1400, dur: 0.03, gain: 0.22, type: 'square' });
    tone({ freq: 2400, to: 2100, dur: 0.04, gain: 0.22, type: 'square', delay: 0.05 });
  },
  throw() { noiseBurst({ dur: 0.14, freq: 1800, gain: 0.35, type: 'bandpass', q: 2 }); },
  bounce() { tone({ freq: 600, to: 300, dur: 0.05, gain: 0.16, type: 'triangle' }); },
  pickup() {
    tone({ freq: 660, to: 660, dur: 0.08, gain: 0.22 });
    tone({ freq: 880, to: 880, dur: 0.08, gain: 0.22, delay: 0.07 });
    tone({ freq: 1320, to: 1320, dur: 0.14, gain: 0.24, delay: 0.14 });
  },
  heal() {
    tone({ freq: 520, to: 520, dur: 0.1, gain: 0.2 });
    tone({ freq: 660, to: 660, dur: 0.1, gain: 0.2, delay: 0.09 });
    tone({ freq: 780, to: 780, dur: 0.18, gain: 0.22, delay: 0.18 });
  },
  spawn() {
    tone({ freq: 200, to: 800, dur: 0.3, gain: 0.12, type: 'sawtooth' });
    noiseBurst({ dur: 0.22, freq: 2400, gain: 0.18, type: 'highpass' });
  },
  boss() {
    tone({ freq: 70, to: 55, dur: 0.35, gain: 0.4, type: 'square' });
    tone({ freq: 65, to: 42, dur: 0.5, gain: 0.4, type: 'square', delay: 0.28 });
  },
  heartbeat() {
    tone({ freq: 60, to: 42, dur: 0.09, gain: 0.35 });
    tone({ freq: 58, to: 40, dur: 0.11, gain: 0.28, delay: 0.16 });
  },
  streak() {
    tone({ freq: 700, to: 900, dur: 0.08, gain: 0.22, type: 'triangle' });
    tone({ freq: 1050, to: 1350, dur: 0.12, gain: 0.22, type: 'triangle', delay: 0.07 });
  },
  // ---- Criaturas
  growl() {
    tone({ freq: 95 + Math.random() * 30, to: 60, dur: 0.55, gain: 0.3, type: 'sawtooth' });
    noiseBurst({ dur: 0.45, freq: 380, gain: 0.25, type: 'bandpass', q: 3 });
  },
  claw() {
    noiseBurst({ dur: 0.12, freq: 2600, gain: 0.5, type: 'highpass' });
    tone({ freq: 140, to: 60, dur: 0.15, gain: 0.5 });
  },
  screech() {
    tone({ freq: 2400, to: 3600, dur: 0.18, gain: 0.08, type: 'sawtooth' });
    noiseBurst({ dur: 0.15, freq: 5000, gain: 0.15, type: 'bandpass', q: 4 });
  },
  teleport() {
    tone({ freq: 900, to: 180, dur: 0.3, gain: 0.12, type: 'sine' });
    noiseBurst({ dur: 0.28, freq: 1200, gain: 0.18, type: 'bandpass', q: 2 });
  },
  land() { tone({ freq: 160, to: 70, dur: 0.12, gain: 0.3 }); noiseBurst({ dur: 0.08, freq: 900, gain: 0.25 }); },
  spawn_zombie() { tone({ freq: 80, to: 55, dur: 0.6, gain: 0.25, type: 'sawtooth' }); noiseBurst({ dur: 0.35, freq: 500, gain: 0.3 }); },
  spawn_vampire() { tone({ freq: 600, to: 120, dur: 0.45, gain: 0.12, type: 'triangle' }); noiseBurst({ dur: 0.4, freq: 1500, gain: 0.15, type: 'bandpass', q: 2 }); },
  spawn_bat() { tone({ freq: 3200, to: 4200, dur: 0.1, gain: 0.06, type: 'square' }); tone({ freq: 3400, to: 4400, dur: 0.1, gain: 0.06, type: 'square', delay: 0.12 }); },
  spawn_spider() { noiseBurst({ dur: 0.25, freq: 3200, gain: 0.15, type: 'bandpass', q: 5 }); },
  windup_zombie() { sfx.growl(); },
  windup_vampire() { tone({ freq: 300, to: 900, dur: 0.35, gain: 0.12, type: 'sawtooth' }); },
  windup_bat() { sfx.screech(); },
  windup_spider() { tone({ freq: 1400, to: 2200, dur: 0.25, gain: 0.08, type: 'square' }); },
};

export function vibrate(pattern) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* sin soporte */ } }
}
