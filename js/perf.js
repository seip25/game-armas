/**
 * Rendimiento: calidad automática por niveles e indicador de FPS.
 * Sin dependencias del juego: main.js le pasa los tiempos y aplica el nivel que devuelve.
 */

/** Niveles de mayor a menor calidad. Cada uno incluye los recortes de los anteriores. */
export function qualityLevels(ultra, maxPr) {
  const min = Math.min(1, maxPr * 0.75);
  const pr = (k) => Math.max(min, Math.round(maxPr * k * 100) / 100);
  const L = [{ name: 'completa', pr: maxPr, shadows: true, particles: 1, ultra }];
  if (ultra) L.push({ name: 'sin brillo', pr: maxPr, shadows: true, particles: 1, ultra: false });
  L.push(
    { name: 'resolución media', pr: pr(0.8), shadows: true, particles: 1, ultra: false },
    { name: 'sin sombras', pr: pr(0.8), shadows: false, particles: 1, ultra: false },
    { name: 'menos partículas', pr: pr(0.65), shadows: false, particles: 0.5, ultra: false },
    { name: 'mínima', pr: min, shadows: false, particles: 0.35, ultra: false },
  );
  return L;
}

const WINDOW = 1.5;        // segundos por medición
const LOW_FPS = 45;        // por debajo (dos mediciones seguidas) baja un nivel
const VERY_LOW_FPS = 25;   // por debajo baja sin esperar la segunda
const HIGH_FPS = 57;       // por encima, y sostenido, prueba subir
const UP_AFTER = 20;       // segundos fluidos antes de subir
const SETTLE = 2.5;        // pausa después de cada cambio (el cambio en sí ensucia la medición)
const MIN_GAIN = 1.08;     // tres recortes que no mejoran ni 8% = el límite no es la gráfica

export class AutoQuality {
  constructor(count, level = 0) { this.reset(count, level); }

  reset(count, level = 0) {
    this.count = count;
    this.level = Math.max(0, Math.min(count - 1, level | 0));
    this.fails = new Array(count).fill(0); // veces que un nivel no dio abasto
    this.locked = false;
    this.start = null; // { level, fps } al empezar a bajar
    this._clear(SETTLE);
  }

  _clear(settle) { this.acc = 0; this.frames = 0; this.bad = 0; this.good = 0; this.wait = settle; }

  /** Al pausar o cambiar de pantalla: no mezclar mediciones. */
  pause() { this._clear(SETTLE); }

  /** Suma un cuadro (segundos reales). Devuelve true si cambió el nivel. */
  frame(sec) {
    if (this.locked) return false;
    if (sec > 0.5) { this._clear(SETTLE); return false; } // pestaña oculta, permiso, llamada…
    if (this.wait > 0) { this.wait -= sec; return false; }
    this.acc += sec;
    this.frames++;
    if (this.acc < WINDOW) return false;
    const fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;

    if (fps < LOW_FPS) {
      this.good = 0;
      if (++this.bad < 2 && fps >= VERY_LOW_FPS) return false;
      return this._down(fps);
    }
    this.bad = 0;
    this.start = null; // el recorte sirvió
    if (fps < HIGH_FPS || this.level === 0 || this.fails[this.level - 1] >= 2) { this.good = 0; return false; }
    this.good += WINDOW;
    if (this.good < UP_AFTER) return false;
    this.level--;
    this._clear(SETTLE);
    return true;
  }

  _down(fps) {
    this.start ??= { level: this.level, fps };
    const steps = this.level - this.start.level, last = this.level >= this.count - 1;
    if ((steps >= 3 || last) && steps > 0 && fps < this.start.fps * MIN_GAIN) {
      // Recortar no ayudó: ahorro de batería a 30 fps u otra cosa que no es el dibujo. Se devuelve la calidad.
      this.level = this.start.level;
      this.locked = true;
      return true;
    }
    if (last) { this._clear(0); return false; }
    this.fails[this.level]++;
    this.level++;
    this._clear(SETTLE);
    return true;
  }
}

/** Indicador en pantalla: FPS, peor cuadro, tiempo de código por cuadro y nivel de calidad. */
export class FpsMeter {
  constructor(el) {
    this.el = el;
    this.enabled = false;
    this._zero();
  }
  _zero() { this.t = 0; this.n = 0; this.worst = 0; this.cpu = 0; }

  setEnabled(on) {
    this.enabled = on;
    this.el.textContent = '… FPS';
    this._zero();
  }

  show(visible) {
    const hidden = !(visible && this.enabled);
    if (this.el.hidden !== hidden) this.el.hidden = hidden;
  }

  frame(sec, cpuMs, info) {
    if (!this.enabled || sec > 0.5) return;
    this.t += sec;
    this.n++;
    this.cpu += cpuMs;
    if (sec > this.worst) this.worst = sec;
    if (this.t < 0.5) return;
    const fps = Math.round(this.n / this.t);
    this.el.textContent = `${fps} FPS · peor ${Math.round(this.worst * 1000)} ms · CPU ${(this.cpu / this.n).toFixed(1)} ms\n${info()}`;
    this.el.dataset.state = fps >= 50 ? 'ok' : fps >= 35 ? 'mid' : 'bad';
    this._zero();
  }
}
