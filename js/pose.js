import { RivalLock } from './target.js';

const VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

/**
 * Detector de personas con MediaPipe Pose:
 * - Distingue tiro a la cabeza y al cuerpo.
 * - Usa máscara de segmentación + visibilidad de landmarks para detectar cobertura real detrás de cajas/paredes.
 * - En 1 vs 1, duelo y todos contra todos solo cuentan los rivales fijados (`rival`, ver target.js): los demás no reciben tiros.
 * - Estima la distancia del rival para trazadores 3D exactos, dibuja barra de vida sobre la cabeza y captura Killcam.
 */
export class PoseDetector {
  constructor() {
    this.landmarker = null;
    this.ready = false;
    this.loading = false;
    this.error = null;
    this.poses = [];
    this.lastRun = 0;

    this.rival = new RivalLock();
    this.onScan = null;    // aviso del escaneo de un rival: { type: 'locked' | 'lost', id, alike? }
    this.maskCenter = [];  // por persona: cuánto de ella hay justo en la mira (0..1)

    this.sampleCanvas = document.createElement('canvas');
    this.sampleCanvas.width = 12;
    this.sampleCanvas.height = 12;
    this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });

    this.killCanvas = document.createElement('canvas');
    this.killCanvas.width = 320;
    this.killCanvas.height = 180;
    this.killCtx = this.killCanvas.getContext('2d');
  }

  async init() {
    if (this.ready || this.loading) return this.ready;
    this.loading = true;
    this.error = null;
    try {
      const vision = await import(/* webpackIgnore: true */ VISION_URL);
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
      const baseOpts = {
        runningMode: 'VIDEO',
        numPoses: 4,
        minPoseDetectionConfidence: 0.45,
        minTrackingConfidence: 0.45,
        outputSegmentationMasks: true,
      };
      try {
        this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
          ...baseOpts,
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
        });
      } catch {
        this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
          ...baseOpts,
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        });
      }
      this.ready = true;
    } catch (err) {
      this.error = err?.message || 'No se pudo cargar el detector de personas';
      this.ready = false;
    } finally {
      this.loading = false;
    }
    return this.ready;
  }

  update(videoEl, nowMs) {
    if (!this.ready || !this.landmarker || !videoEl || videoEl.readyState < 2) return;
    if (nowMs - this.lastRun < 75) return;
    this.lastRun = nowMs;
    let res = null;
    try {
      res = this.landmarker.detectForVideo(videoEl, nowMs);
      this.poses = res?.landmarks || [];
      this._readMasks(videoEl, res?.segmentationMasks || []);
      const ev = this.rival.update(videoEl, this.poses, this._aimed(videoEl), nowMs);
      if (ev) this.onScan?.(ev);
    } catch {
      // ignorar frame puntual si el video cambia de tamaño
    } finally {
      if (res?.segmentationMasks) {
        for (const mask of res.segmentationMasks) {
          try { mask.close(); } catch { /* noop */ }
        }
      }
    }
  }

  /** Vuelve a detectar si lo último que se vio es viejo: al apuntar rápido, el tiro usa lo que hay ahora en la mira. */
  refresh(videoEl, maxAgeMs = 40) {
    const now = performance.now();
    if (now - this.lastRun <= maxAgeMs) return;
    this.lastRun = 0;
    this.update(videoEl, now);
  }

  /**
   * Distancia real aproximada en metros: por el alto del torso (unos 0,5 m) y el ancho de hombros (0,38 m),
   * lo que se vea más grande (de perfil se achican los hombros y al inclinarse, el torso).
   * Usa los píxeles del video, así da lo mismo con el celular parado o acostado.
   */
  metres(videoEl, lm) {
    const vw = videoEl.videoWidth, vh = videoEl.videoHeight;
    const ls = lm[11], rs = lm[12], lh = lm[23], rh = lm[24];
    if (!vw || !ls || !rs) return 0;
    const focal = Math.max(vw, vh) * 0.785; // cámara trasera común: unos 65° en el lado largo
    let size = Math.hypot((ls.x - rs.x) * vw, (ls.y - rs.y) * vh) / 0.38;
    if (lh && rh) {
      size = Math.max(size, Math.hypot((ls.x + rs.x - lh.x - rh.x) * vw, (ls.y + rs.y - lh.y - rh.y) * vh) / 2 / 0.5);
    }
    return size > 0 ? Math.min(30, focal / size) : 0;
  }

  _coverMetrics(videoEl) {
    const vw = videoEl?.videoWidth || 1280;
    const vh = videoEl?.videoHeight || 720;
    const cw = window.innerWidth || 1;
    const ch = window.innerHeight || 1;
    const scale = Math.max(cw / vw, ch / vh);
    const dispW = vw * scale;
    const dispH = vh * scale;
    return {
      cw, ch, dispW, dispH,
      offX: (dispW - cw) / 2,
      offY: (dispH - ch) / 2,
    };
  }

  _toScreen(lm, m) {
    return {
      x: (lm.x * m.dispW - m.offX) / m.cw,
      y: (lm.y * m.dispH - m.offY) / m.ch,
    };
  }

  /** Lee la máscara de cada persona en el centro de la pantalla. Solo baja de la GPU las que tocan la mira. */
  _readMasks(videoEl, masks) {
    const m = this._coverMetrics(videoEl);
    const vx = (0.5 * m.cw + m.offX) / m.dispW;
    const vy = (0.5 * m.ch + m.offY) / m.dispH;
    this.maskCenter = this.poses.map((lm, i) => {
      const mask = masks[i];
      if (!mask || !this._zoneAt(lm, m)) return 1;
      const px = Math.min(mask.width - 1, Math.max(0, Math.floor(vx * mask.width)));
      const py = Math.min(mask.height - 1, Math.max(0, Math.floor(vy * mask.height)));
      return mask.getAsFloat32Array()[py * mask.width + px];
    });
  }

  /** Personas a las que se les puede pegar: todas, o solo los rivales fijados. */
  _targets() {
    if (!this.rival.required) return this.poses;
    return this.poses.filter((_, i) => this.rival.who[i]);
  }

  /** Id del jugador que es esa persona (null si no se fijó a nadie o no juega). */
  _idOf(lm) { return this.rival.who[this.poses.indexOf(lm)] ?? null; }

  /** Persona que está en la mira (índice en `poses`, -1 si no hay). La más cercana si hay varias. */
  _aimed(videoEl) {
    const m = this._coverMetrics(videoEl);
    let best = -1, bestDist = Infinity;
    this.poses.forEach((lm, i) => {
      const z = this._zoneAt(lm, m);
      if (z && this.maskCenter[i] >= 0.42 && z.dist < bestDist) { best = i; bestDist = z.dist; }
    });
    return best;
  }

  sampleShirtColor(videoEl, lm) {
    if (!videoEl || videoEl.readyState < 2) return null;
    const ls = lm[11], rs = lm[12], lh = lm[23], rh = lm[24];
    if (!ls || !rs || !lh || !rh) return null;
    const cx = (ls.x + rs.x + lh.x + rh.x) * 0.25;
    const cy = (ls.y + rs.y + lh.y + rh.y) * 0.25;
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (!vw || !vh) return null;

    const sx = Math.max(0, Math.min(vw - 24, cx * vw - 12));
    const sy = Math.max(0, Math.min(vh - 24, cy * vh - 12));
    this.sampleCtx.drawImage(videoEl, sx, sy, 24, 24, 0, 0, 12, 12);
    const data = this.sampleCtx.getImageData(0, 0, 12, 12).data;
    let r = 0, g = 0, b = 0;
    const px = 144;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i]; g += data[i + 1]; b += data[i + 2];
    }
    r /= px; g /= px; b /= px;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    if (max < 65) return 'dark';
    if (min > 175 && max - min < 40) return 'light';
    if (r > g * 1.35 && r > b * 1.35) return 'red';
    if (b > r * 1.3 && b > g * 1.15) return 'blue';
    if (g > r * 1.25 && g > b * 1.25) return 'green';
    if (r > 140 && g > 130 && b < 95) return 'yellow';
    return null;
  }

  /** Zona del cuerpo que está en la mira central: { zone, dist, visible, headScreen? }, { near } si pasa cerca, o null. */
  _zoneAt(lm, m, withNear = false) {
    const nose = lm[0];
    const ls = lm[11], rs = lm[12];
    const lh = lm[23], rh = lm[24];
    const lk = lm[25], rk = lm[26];
    if (!ls || !rs) return null;
    let near = false;

    const sL = this._toScreen(ls, m);
    const sR = this._toScreen(rs, m);
    const shoulderDist = Math.hypot(sL.x - sR.x, sL.y - sR.y);
    const dist = Math.min(18, Math.max(1.2, 0.45 / Math.max(shoulderDist, 0.05)));

    if (nose) {
      const sN = this._toScreen(nose, m);
      const headR = Math.max(0.05, shoulderDist * 0.45);
      const dHead = Math.hypot(0.5 - sN.x, 0.5 - sN.y);
      if (dHead <= headR) {
        return { zone: 'head', dist, visible: typeof nose.visibility !== 'number' || nose.visibility >= 0.45, headScreen: sN };
      }
      if (dHead <= headR * 2.4) near = true;
    }

    const pts = [sL, sR];
    if (lh) pts.push(this._toScreen(lh, m));
    if (rh) pts.push(this._toScreen(rh, m));
    if (lk) pts.push(this._toScreen(lk, m));
    if (rk) pts.push(this._toScreen(rk, m));

    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const padX = Math.max(0.04, (maxX - minX) * 0.25);
    const padY = Math.max(0.04, (maxY - minY) * 0.12);
    if (0.5 >= minX - padX && 0.5 <= maxX + padX && 0.5 >= minY - padY && 0.5 <= maxY + padY) {
      return { zone: 'body', dist, visible: ((ls.visibility ?? 1) + (rs.visibility ?? 1)) * 0.5 >= 0.45 };
    }
    if (0.5 >= minX - padX * 2.8 && 0.5 <= maxX + padX * 2.8 && 0.5 >= minY - padY * 2.2 && 0.5 <= maxY + padY * 2.2) {
      near = true;
    }
    return withNear && near ? { near: true } : null;
  }

  /**
   * Comprueba si la mira central (0.5, 0.5) apunta a la cabeza/cuerpo, o si el rival está cubierto.
   * Con rivales fijados, `id` dice a cuál y `bystander` que en la mira hay otra persona, que no recibe el tiro.
   */
  checkCrosshair(videoEl) {
    if (!this.poses.length || !videoEl || videoEl.readyState < 2) return { hit: false, near: false };
    const m = this._coverMetrics(videoEl);
    const targets = this._targets();
    let blocked = null, near = false, best = null;

    for (const lm of targets) {
      const z = this._zoneAt(lm, m, true);
      if (!z) continue;
      if (z.near) { near = true; continue; }
      if (z.visible && (this.maskCenter[this.poses.indexOf(lm)] ?? 1) >= 0.42) {
        // Sin rivales fijados vale el primero, como siempre; con varios fijados, el que está más cerca
        if (!best || (this.rival.required && z.dist < best.z.dist)) best = { z, lm };
        continue;
      }
      blocked ??= { hit: false, blocked: true, zone: z.zone, dist: z.dist, id: this._idOf(lm) };
    }
    if (best) {
      const { z, lm } = best;
      return {
        hit: true, zone: z.zone, id: this._idOf(lm), color: this.sampleShirtColor(videoEl, lm),
        dist: z.dist, metres: this.metres(videoEl, lm), headScreen: z.headScreen,
      };
    }
    if (this.rival.required) {
      const other = this.poses[this._aimed(videoEl)];
      if (other && !targets.includes(other)) {
        return { hit: false, bystander: true, near: near || !!blocked, dist: this._zoneAt(other, m).dist };
      }
    }
    return blocked || { hit: false, near };
  }

  /** Posición en pantalla (0..1) y distancia estimada de un rival, o de la primera persona visible (para trazadores entrantes). */
  firstPersonScreen(videoEl, id = null) {
    if (!this.poses.length || !videoEl || videoEl.readyState < 2) return null;
    const lm = this.rival.required && id ? this.poses[this.rival.who.indexOf(id)] : this._targets()[0];
    if (!lm) return null;
    const m = this._coverMetrics(videoEl);
    const ls = lm[11], rs = lm[12];
    if (!ls || !rs) return null;
    const sL = this._toScreen(ls, m);
    const sR = this._toScreen(rs, m);
    const shoulderDist = Math.hypot(sL.x - sR.x, sL.y - sR.y);
    return {
      x: (sL.x + sR.x) * 0.5,
      y: (sL.y + sR.y) * 0.5,
      dist: Math.min(18, Math.max(1.5, 0.45 / Math.max(shoulderDist, 0.05))),
    };
  }

  /** Captura una foto liviana (JPEG 320x180 < 20 KB) del instante del impacto para la Killcam. */
  captureKillcam(videoEl, zone = 'body') {
    if (!videoEl || videoEl.readyState < 2) return null;
    try {
      const w = this.killCanvas.width;
      const h = this.killCanvas.height;
      const vw = videoEl.videoWidth || 1280;
      const vh = videoEl.videoHeight || 720;
      const scale = Math.max(w / vw, h / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      const ctx = this.killCtx;
      ctx.drawImage(videoEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
      // Mira y sello de impacto
      ctx.strokeStyle = zone === 'head' ? '#ff3838' : '#ffd23f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 12, 0, Math.PI * 2);
      ctx.moveTo(w / 2 - 18, h / 2); ctx.lineTo(w / 2 - 7, h / 2);
      ctx.moveTo(w / 2 + 7, h / 2); ctx.lineTo(w / 2 + 18, h / 2);
      ctx.moveTo(w / 2, h / 2 - 18); ctx.lineTo(w / 2, h / 2 - 7);
      ctx.moveTo(w / 2, h / 2 + 7); ctx.lineTo(w / 2, h / 2 + 18);
      ctx.stroke();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(8, 8, zone === 'head' ? 128 : 94, 20);
      ctx.fillStyle = zone === 'head' ? '#ff5050' : '#ffd23f';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.fillText(zone === 'head' ? 'KILLCAM · CABEZA' : 'KILLCAM', 14, 22);
      return this.killCanvas.toDataURL('image/jpeg', 0.55);
    } catch {
      return null;
    }
  }

  /**
   * Persona cuyo cuerpo (ampliado en `pad`) contiene el punto (x, y) de la pantalla, en 0..1.
   * Sirve para las granadas en el modo online contra personas.
   */
  personAt(videoEl, x, y, pad = 0.1) {
    if (!this.poses.length || !videoEl || videoEl.readyState < 2) return null;
    const m = this._coverMetrics(videoEl);
    for (const lm of this._targets()) {
      const idx = [0, 11, 12, 23, 24, 25, 26];
      let minX = 1, maxX = 0, minY = 1, maxY = 0, n = 0;
      for (const i of idx) {
        if (!lm[i]) continue;
        const p = this._toScreen(lm[i], m);
        n++;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      if (n < 3) continue;
      if (x >= minX - pad && x <= maxX + pad && y >= minY - pad && y <= maxY + pad * 1.6) {
        return { id: this._idOf(lm), color: this.sampleShirtColor(videoEl, lm) };
      }
    }
    return null;
  }

  /**
   * Dibuja marco táctico, indicador de cobertura y barra de vida sobre la cabeza de cada rival.
   * `infoOf(id)` da los datos del jugador; con id null, el rival a mostrar cuando no se fijó a nadie.
   */
  drawOverlay(ctx, videoEl, w, h, infoOf = () => null, crossState = null, scanning = false) {
    ctx.clearRect(0, 0, w, h);
    if (!this.poses.length || !videoEl || videoEl.readyState < 2) return;
    const m = this._coverMetrics(videoEl);

    const lock = this.rival;
    const aimed = scanning ? this._aimed(videoEl) : -1;

    this.poses.forEach((lm, idx) => {
      const nose = lm[0], ls = lm[11], rs = lm[12], lh = lm[23], rh = lm[24];
      if (!ls || !rs) return;
      const pts = [this._toScreen(ls, m), this._toScreen(rs, m)];
      if (nose) pts.push(this._toScreen(nose, m));
      if (lh) pts.push(this._toScreen(lh, m));
      if (rh) pts.push(this._toScreen(rh, m));

      let minX = 1, maxX = 0, minY = 1, maxY = 0;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const x1 = (minX - 0.04) * w, x2 = (maxX + 0.04) * w;
      const y1 = (minY - 0.06) * h, y2 = (maxY + 0.04) * h;
      const c = 14;
      const id = lock.required ? lock.who[idx] ?? null : null;
      const info = id || (!lock.required && idx === 0) ? infoOf(id) : null; // a quién se le dibuja la vida
      const other = lock.required && !id && idx !== aimed; // no juega: marco tenue
      const inCross = !lock.required || (id && crossState?.id === id);
      const isHead = inCross && crossState?.hit && crossState.zone === 'head';
      const isBlocked = inCross && !!crossState?.blocked;

      ctx.strokeStyle = other || info?.alive === false ? 'rgba(180, 195, 210, 0.35)'
        : idx === aimed ? 'rgba(255, 210, 63, 0.9)'
        : info?.shield ? 'rgba(90, 200, 255, 0.95)'
        : isBlocked ? 'rgba(180, 195, 210, 0.65)'
        : isHead ? 'rgba(255, 64, 64, 0.9)' : 'rgba(255, 210, 63, 0.78)';
      ctx.lineWidth = isHead ? 2.5 : 2;

      ctx.beginPath();
      ctx.moveTo(x1, y1 + c); ctx.lineTo(x1, y1); ctx.lineTo(x1 + c, y1);
      ctx.moveTo(x2 - c, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + c);
      ctx.moveTo(x1, y2 - c); ctx.lineTo(x1, y2); ctx.lineTo(x1 + c, y2);
      ctx.moveTo(x2 - c, y2); ctx.lineTo(x2, y2); ctx.lineTo(x2, y2 - c);
      ctx.stroke();

      if (other) {
        ctx.fillStyle = 'rgba(200, 214, 229, 0.7)';
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        if (lock.rivals.size) ctx.fillText(lock.locked ? 'NO JUEGA' : 'SIN FIJAR', (x1 + x2) * 0.5, y1 - 6);
        return;
      }

      // Barra de vida y nombre flotante sobre la cabeza de cada rival fijado (o del primer objetivo)
      if (info) {
        const cx = (x1 + x2) * 0.5;
        const barW = Math.min(120, Math.max(72, (x2 - x1) * 0.7));
        const barH = 7;
        const bx = cx - barW / 2;
        const by = Math.max(94, y1 - 22); // por debajo de la barra de vida propia
        const ratio = Math.max(0, Math.min(1, (info.hp ?? 100) / (info.maxHp || 100)));

        ctx.fillStyle = 'rgba(8, 12, 18, 0.78)';
        ctx.font = 'bold 11px system-ui, sans-serif';
        const m2 = lock.required ? this.metres(videoEl, lm) : 0;
        const label = (info.role === 'zombie' ? '🧟 ' : info.crown ? '👑 ' : '') + (info.name || 'Rival')
          + (info.alive === false ? ' · CAÍDO' : info.shield ? ' · ESCUDO' : m2 ? ` · ${Math.round(m2)} m` : '');
        const labelW = Math.max(barW, ctx.measureText(label).width + 8);
        ctx.fillRect(cx - labelW / 2 - 2, by - 16, labelW + 4, barH + 20);
        ctx.fillStyle = info.role === 'zombie' ? '#8cff40' : info.crown ? '#ffd23f' : '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, by - 5);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.fillRect(bx, by, barW, barH);
        ctx.fillStyle = info.shield ? '#5ac8ff' : ratio > 0.5 ? '#36d26b' : ratio > 0.25 ? '#ffd23f' : '#ff3535';
        ctx.fillRect(bx, by, barW * ratio, barH);
      }

      if (isBlocked && (id || idx === 0)) {
        ctx.fillStyle = 'rgba(10, 14, 20, 0.75)';
        ctx.fillRect(w / 2 - 48, h / 2 + 22, 96, 20);
        ctx.fillStyle = '#c8d6e5';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CUBIERTO', w / 2, h / 2 + 36);
      }
    });
  }
}
