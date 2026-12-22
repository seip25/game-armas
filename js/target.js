/**
 * Fijar al rival (1 vs 1 y duelo): distingue al jugador de los que solo están parados mirando.
 *
 * Al empezar, cada jugador le apunta a su rival y lo escanea. Se guarda una "firma" con los colores de
 * la ropa de arriba y de abajo; durante la partida cada persona que ve la cámara se compara con esa
 * firma y solo cuenta la que coincide. No guarda fotos ni sale del celular.
 */

const HUES = 12, GREYS = 4;
const BINS = HUES + GREYS;
const SAMPLE = 16;            // píxeles por lado de cada muestra de ropa

const ON = 0.82;              // parecido para reconocer al rival
const OFF = 0.74;            // y para dejar de reconocerlo (evita parpadeos)
const SMOOTH = 0.4;           // peso de cada lectura nueva
const TIE = 0.06;             // con dos candidatos así de parejos deciden la continuidad y la postura
const ADAPT = 0.04;           // qué tan rápido se acostumbra a otra luz
const ADAPT_FROM = 0.9;       // solo aprende de lecturas muy seguras
const TRACK_MS = 500;         // cuánto se recuerda a alguien que dejó de verse
const SCAN_SAMPLES = 8;       // lecturas para fijar al rival (~0,7 s)
const SCAN_SAME = 0.7;        // si una lectura no se parece a las anteriores, cambió la persona: se empieza de nuevo
const SCAN_TIMEOUT_MS = 4000; // sin nadie en la mira

const visible = (p, min = 0.5) => !!p && (typeof p.visibility !== 'number' || p.visibility >= min);

/** Reparte un valor entre los dos casilleros vecinos: un cambio chico de luz o tono no cambia todo. */
function addSoft(h, from, n, pos, w, wrap) {
  const i = Math.floor(pos), f = pos - i;
  const a = wrap ? (i + n) % n : Math.max(0, Math.min(n - 1, i));
  const b = wrap ? (i + 1 + n) % n : Math.max(0, Math.min(n - 1, i + 1));
  h[from + a] += w * (1 - f);
  h[from + b] += w * f;
}

/** Histograma de colores (RGBA): tonos para lo que tiene color y escala de grises para lo que no. */
export function colorHistogram(data) {
  const h = new Float32Array(BINS);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b), c = max - Math.min(r, g, b);
    // En lo muy oscuro el tono es ruido de la cámara
    const color = Math.max(0, Math.min(1, (c / (max + 1) - 0.12) / 0.25)) * Math.max(0, Math.min(1, (max - 30) / 50));
    if (color > 0) {
      const hue = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
      addSoft(h, 0, HUES, (hue / 6) * HUES, color, true);
    }
    if (color < 1) addSoft(h, HUES, GREYS, (max / 255) * (GREYS - 1), 1 - color, false);
    total++;
  }
  if (total) for (let i = 0; i < BINS; i++) h[i] /= total;
  return h;
}

/** Parecido entre dos histogramas (0 distinto, 1 igual). */
function likeness(a, b) {
  let s = 0;
  for (let i = 0; i < BINS; i++) s += Math.sqrt(a[i] * b[i]);
  return s;
}

/** Parecido entre dos firmas. Las piernas solo cuentan si se ven en las dos. */
export function compareSignatures(a, b) {
  const top = likeness(a.top, b.top);
  if (!a.legs || !b.legs) return top;
  const legs = likeness(a.legs, b.legs);
  // Que coincida una sola prenda no alcanza: pesa más la que menos se parece
  return Math.min(top, legs) * 0.6 + (top * 0.6 + legs * 0.4) * 0.4;
}

function blend(into, from, k) {
  for (let i = 0; i < BINS; i++) into.top[i] += (from.top[i] - into.top[i]) * k;
  if (!from.legs) return;
  if (!into.legs) into.legs = from.legs.slice();
  else for (let i = 0; i < BINS; i++) into.legs[i] += (from.legs[i] - into.legs[i]) * k;
}

const copySignature = (s) => ({ top: s.top.slice(), legs: s.legs ? s.legs.slice() : null });

export class RivalLock {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = SAMPLE;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.reset();
  }

  /** Olvida al rival. `required`: los tiros solo cuentan contra el rival fijado. */
  reset(required = false) {
    this.required = required;
    this.anchor = null;   // firma del escaneo
    this.live = null;     // la misma, acostumbrándose a la luz
    this.index = -1;      // posición del rival en la lista de personas del cuadro actual
    this.tracks = [];
    this.scan = null;
  }

  get locked() { return !!this.anchor; }
  get scanning() { return !!this.scan; }
  /** Avance del escaneo, 0..1. */
  get progress() { return this.scan ? this.scan.n / SCAN_SAMPLES : 0; }

  startScan(nowMs) {
    if (this.scan) return;
    this.anchor = this.live = null;
    this.index = -1;
    this.scan = { sig: null, n: 0, seenAt: nowMs };
  }

  _histogram(video, cx, cy, w, h) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const x0 = Math.max(0, (cx - w / 2) * vw), x1 = Math.min(vw, (cx + w / 2) * vw);
    const y0 = Math.max(0, (cy - h / 2) * vh), y1 = Math.min(vh, (cy + h / 2) * vh);
    if (x1 - x0 < 3 || y1 - y0 < 3) return null;
    this.ctx.drawImage(video, x0, y0, x1 - x0, y1 - y0, 0, 0, SAMPLE, SAMPLE);
    return colorHistogram(this.ctx.getImageData(0, 0, SAMPLE, SAMPLE).data);
  }

  /** Firma de una persona: remera y, si se ven, muslos. */
  signature(video, lm) {
    const ls = lm[11], rs = lm[12], lh = lm[23], rh = lm[24];
    if (!ls || !rs || !lh || !rh) return null;
    const aspect = video.videoWidth / video.videoHeight;
    const sx = (ls.x + rs.x) / 2, sy = (ls.y + rs.y) / 2, hx = (lh.x + rh.x) / 2, hy = (lh.y + rh.y) / 2;
    const torso = Math.hypot((hx - sx) * aspect, hy - sy); // en altos de cuadro
    if (torso < 0.03) return null; // demasiado lejos para distinguir colores
    // De perfil los hombros se juntan: el ancho nunca baja de una parte del alto
    const w = Math.max(Math.abs(ls.x - rs.x) * 0.6, (torso * 0.25) / aspect);
    const top = this._histogram(video, sx + (hx - sx) * 0.45, sy + (hy - sy) * 0.45, w, torso * 0.6);
    if (!top) return null;

    let legs = null;
    for (const [hip, knee] of [[lh, lm[25]], [rh, lm[26]]]) {
      if (!visible(hip) || !visible(knee) || knee.y > 0.98) continue;
      const one = this._histogram(video, hip.x + (knee.x - hip.x) * 0.55, hip.y + (knee.y - hip.y) * 0.55, (torso * 0.16) / aspect, torso * 0.3);
      if (!one) continue;
      if (!legs) legs = one;
      else for (let i = 0; i < BINS; i++) legs[i] = (legs[i] + one[i]) / 2;
    }
    return { top, legs };
  }

  /** Quien juega sostiene el celular en alto: 1 con una mano arriba, 0 con los brazos caídos. */
  _armed(lm) {
    const sy = (lm[11].y + lm[12].y) / 2, hy = (lm[23].y + lm[24].y) / 2;
    let up = 0;
    for (const w of [lm[15], lm[16]]) if (visible(w)) up = Math.max(up, (hy - w.y) / Math.max(0.01, hy - sy));
    return up > 0.35 ? 1 : 0;
  }

  /**
   * Se llama una vez por detección. `aimed` es la persona que está en la mira (-1 si no hay).
   * Devuelve 'locked' en el cuadro en que termina el escaneo, 'lost' si no encontró a nadie, o null.
   */
  update(video, poses, aimed, nowMs) {
    if (!this.required) return null;
    if (this.scan) return this._scan(video, poses[aimed], nowMs);
    if (this.anchor) this._identify(video, poses, nowMs);
    return null;
  }

  _scan(video, lm, nowMs) {
    const s = this.scan;
    const sig = lm ? this.signature(video, lm) : null;
    if (!sig) {
      if (nowMs - s.seenAt < SCAN_TIMEOUT_MS) return null;
      this.scan = null;
      return 'lost';
    }
    s.seenAt = nowMs;
    if (s.sig && compareSignatures(s.sig, sig) < SCAN_SAME) { s.sig = null; s.n = 0; }
    s.n++;
    if (!s.sig) s.sig = copySignature(sig);
    else blend(s.sig, sig, 1 / s.n);
    if (s.n < SCAN_SAMPLES) return null;
    this.anchor = s.sig;
    this.live = copySignature(s.sig);
    this.scan = null;
    this.tracks = [];
    return 'locked';
  }

  _identify(video, poses, nowMs) {
    const aspect = video.videoWidth / video.videoHeight;
    const free = this.tracks.filter(t => nowMs - t.at < TRACK_MS);
    const next = [];
    let best = null;

    poses.forEach((lm, i) => {
      const sig = this.signature(video, lm);
      if (!sig) return;
      const raw = Math.max(compareSignatures(this.anchor, sig), compareSignatures(this.live, sig));
      const x = ((lm[11].x + lm[12].x + lm[23].x + lm[24].x) / 4) * aspect;
      const y = (lm[11].y + lm[12].y + lm[23].y + lm[24].y) / 4;
      const size = Math.abs((lm[23].y + lm[24].y - lm[11].y - lm[12].y) / 2) + 0.03;

      // Misma persona del cuadro anterior: la más cercana que además no cambió de ropa
      let prev = null, bestD = size * 0.9;
      for (const t of free) {
        const d = Math.hypot(t.x - x, t.y - y);
        if (d < bestD && Math.abs(t.raw - raw) < 0.2) { bestD = d; prev = t; }
      }
      if (prev) free.splice(free.indexOf(prev), 1);

      const score = prev ? prev.score + (raw - prev.score) * SMOOTH : raw;
      const t = { x, y, raw, score, at: nowMs, index: i, rival: false };
      next.push(t);
      if (score < (prev?.rival ? OFF : ON)) return;
      const rank = score + (prev?.rival ? TIE : 0) + this._armed(lm) * TIE * 0.5;
      if (!best || rank > best.rank) best = { t, rank, sig };
    });

    if (best) {
      best.t.rival = true;
      if (best.t.raw >= ADAPT_FROM) blend(this.live, best.sig, ADAPT);
    }
    this.index = best ? best.t.index : -1;
    this.tracks = next.concat(free);
  }
}
