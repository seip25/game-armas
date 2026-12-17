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
  master.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.0, ctx.sampleRate);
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
  src.start(t, Math.random() * 0.5);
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
  wave() { tone({ freq: 440, to: 440, dur: 0.12, gain: 0.25, type: 'square' }); tone({ freq: 660, to: 660, dur: 0.2, gain: 0.25, type: 'square', delay: 0.14 }); },
};

export function vibrate(pattern) {
  if (navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* sin soporte */ } }
}
