import * as THREE from 'three';

const zee = new THREE.Vector3(0, 0, 1);
const euler = new THREE.Euler();
const q0 = new THREE.Quaternion();
const q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // -90° en X
const qYaw = new THREE.Quaternion();
const qGyro = new THREE.Quaternion();
const yAxis = new THREE.Vector3(0, 1, 0);
const DEG = Math.PI / 180;

/** Pide permiso del giroscopio (iOS lo exige dentro de un toque del usuario). */
export async function requestOrientationPermission() {
  const DOE = window.DeviceOrientationEvent;
  if (!DOE) return false;
  if (typeof DOE.requestPermission === 'function') {
    try { return (await DOE.requestPermission()) === 'granted'; } catch { return false; }
  }
  return true;
}

/**
 * Controla la cámara con el giroscopio del celular.
 * Si no hay giroscopio (PC), se mira arrastrando el mouse o el dedo.
 * Arrastrar también corrige el giro horizontal con giroscopio.
 */
export class LookController {
  constructor(camera, element) {
    this.camera = camera;
    this.el = element;
    this.orient = null;      // último evento de orientación
    this.hasGyro = false;
    this.yawOffset = 0;      // corrección por arrastre
    this.pitch = 0;          // solo sin giroscopio
    this.yaw = 0;
    this.enabled = false;
    this.dragging = false;
    this.lastX = 0; this.lastY = 0;
    this.moved = 0;
    this.sensitivity = 1;    // baja con la mira del francotirador
    this.pointerId = null;   // solo sigue al dedo que empezó a arrastrar (multitáctil)

    this._onOrient = (e) => {
      if (e.alpha == null && e.beta == null) return;
      this.orient = e;
      this.hasGyro = true;
    };
    this._down = (e) => {
      this.dragging = true; this.moved = 0; this.pointerId = e.pointerId;
      this.lastX = e.clientX; this.lastY = e.clientY;
    };
    this._move = (e) => {
      if (!this.dragging || !this.enabled || e.pointerId !== this.pointerId) return;
      const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
      this.moved += Math.abs(dx) + Math.abs(dy);
      const k = 0.005 * this.sensitivity;
      if (this.hasGyro) {
        this.yawOffset += dx * k;
      } else {
        this.yaw += dx * k;
        this.pitch = THREE.MathUtils.clamp(this.pitch + dy * k, -1.3, 1.3);
      }
    };
    this._up = (e) => { if (e.pointerId === this.pointerId) this.dragging = false; };
  }

  start() {
    this.enabled = true;
    window.addEventListener('deviceorientation', this._onOrient);
    this.el.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
    window.addEventListener('pointercancel', this._up);
  }

  stop() {
    this.enabled = false;
    window.removeEventListener('deviceorientation', this._onOrient);
    this.el.removeEventListener('pointerdown', this._down);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._up);
  }

  update() {
    if (!this.enabled) return;
    const cam = this.camera;
    if (this.hasGyro && this.orient) {
      const o = this.orient;
      const alpha = (o.alpha || 0) * DEG;
      const beta = (o.beta || 0) * DEG;
      const gamma = (o.gamma || 0) * DEG;
      const screenAngle = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * DEG;
      euler.set(beta, alpha, -gamma, 'YXZ');
      qGyro.setFromEuler(euler);
      qGyro.multiply(q1);
      qGyro.multiply(q0.setFromAxisAngle(zee, -screenAngle));
      qYaw.setFromAxisAngle(yAxis, -this.yawOffset);
      cam.quaternion.copy(qYaw).multiply(qGyro);
    } else {
      euler.set(-this.pitch, -this.yaw, 0, 'YXZ');
      cam.quaternion.setFromEuler(euler);
    }
  }
}
