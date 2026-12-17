const VISION_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs';
const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

/**
 * Detector de personas con MediaPipe Pose para distinguir cuerpo y cabeza en modo online.
 */
export class PoseDetector {
  constructor() {
    this.landmarker = null;
    this.ready = false;
    this.loading = false;
    this.error = null;
    this.poses = [];
    this.lastRun = 0;

    this.sampleCanvas = document.createElement('canvas');
    this.sampleCanvas.width = 12;
    this.sampleCanvas.height = 12;
    this.sampleCtx = this.sampleCanvas.getContext('2d', { willReadFrequently: true });
  }

  async init() {
    if (this.ready || this.loading) return this.ready;
    this.loading = true;
    this.error = null;
    try {
      const vision = await import(/* webpackIgnore: true */ VISION_URL);
      const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
      try {
        this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numPoses: 4,
          minPoseDetectionConfidence: 0.45,
          minTrackingConfidence: 0.45,
        });
      } catch {
        this.landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 4,
          minPoseDetectionConfidence: 0.45,
          minTrackingConfidence: 0.45,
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
    try {
      const res = this.landmarker.detectForVideo(videoEl, nowMs);
      this.poses = res?.landmarks || [];
    } catch {
      // ignorar frame puntual si el video cambia de tamaño
    }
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

  /** Comprueba si la mira central (0.5, 0.5) apunta a la cabeza o cuerpo de una persona. */
  checkCrosshair(videoEl) {
    if (!this.poses.length || !videoEl || videoEl.readyState < 2) return { hit: false };
    const m = this._coverMetrics(videoEl);

    for (const lm of this.poses) {
      const nose = lm[0];
      const ls = lm[11], rs = lm[12];
      const lh = lm[23], rh = lm[24];
      const lk = lm[25], rk = lm[26];
      if (!ls || !rs) continue;

      const sL = this._toScreen(ls, m);
      const sR = this._toScreen(rs, m);
      const shoulderDist = Math.hypot(sL.x - sR.x, sL.y - sR.y);

      if (nose) {
        const sN = this._toScreen(nose, m);
        const headR = Math.max(0.05, shoulderDist * 0.45);
        if (Math.hypot(0.5 - sN.x, 0.5 - sN.y) <= headR) {
          return { hit: true, zone: 'head', color: this.sampleShirtColor(videoEl, lm) };
        }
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
        return { hit: true, zone: 'body', color: this.sampleShirtColor(videoEl, lm) };
      }
    }
    return { hit: false };
  }

  /**
   * Persona cuyo cuerpo (ampliado en `pad`) contiene el punto (x, y) de la pantalla, en 0..1.
   * Sirve para las granadas en el modo online contra personas.
   */
  personAt(videoEl, x, y, pad = 0.1) {
    if (!this.poses.length || !videoEl || videoEl.readyState < 2) return null;
    const m = this._coverMetrics(videoEl);
    for (const lm of this.poses) {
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
        return { color: this.sampleShirtColor(videoEl, lm) };
      }
    }
    return null;
  }

  /** Dibuja un marco táctico sutil sobre cada persona detectada. */
  drawOverlay(ctx, videoEl, w, h) {
    ctx.clearRect(0, 0, w, h);
    if (!this.poses.length || !videoEl || videoEl.readyState < 2) return;
    const m = this._coverMetrics(videoEl);

    ctx.strokeStyle = 'rgba(255, 210, 63, 0.75)';
    ctx.lineWidth = 2;

    for (const lm of this.poses) {
      const nose = lm[0], ls = lm[11], rs = lm[12], lh = lm[23], rh = lm[24];
      if (!ls || !rs) continue;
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

      ctx.beginPath();
      ctx.moveTo(x1, y1 + c); ctx.lineTo(x1, y1); ctx.lineTo(x1 + c, y1);
      ctx.moveTo(x2 - c, y1); ctx.lineTo(x2, y1); ctx.lineTo(x2, y1 + c);
      ctx.moveTo(x1, y2 - c); ctx.lineTo(x1, y2); ctx.lineTo(x1 + c, y2);
      ctx.moveTo(x2 - c, y2); ctx.lineTo(x2, y2); ctx.lineTo(x2, y2 - c);
      ctx.stroke();
    }
  }
}
