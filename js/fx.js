import * as THREE from 'three';
import { glowTexture, latheGeo } from './gfx.js';
import { ParticleSystem } from './particles.js';

function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);

  const grd = g.createRadialGradient(0, 0, 2, 0, 0, 56);
  grd.addColorStop(0, 'rgba(255,255,245,1)');
  grd.addColorStop(0.25, 'rgba(255,205,100,0.85)');
  grd.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = grd;
  g.fillRect(-64, -64, 128, 128);

  const rays = 7;
  g.fillStyle = 'rgba(255,240,190,0.8)';
  for (let i = 0; i < rays; i++) {
    g.save();
    g.rotate((i / rays) * Math.PI * 2);
    g.beginPath();
    g.moveTo(-6, 0);
    g.lineTo(0, -60);
    g.lineTo(6, 0);
    g.closePath();
    g.fill();
    g.restore();
  }
  return new THREE.CanvasTexture(c);
}

function smokeTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.5, 'rgba(220,220,220,0.45)');
  grd.addColorStop(1, 'rgba(200,200,200,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 40; i++) {
    const x = 14 + Math.random() * 36;
    const y = 14 + Math.random() * 36;
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.beginPath();
    g.arc(x, y, 3 + Math.random() * 6, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function scorchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 60);
  grd.addColorStop(0, 'rgba(6,6,8,0.95)');
  grd.addColorStop(0.45, 'rgba(16,14,12,0.65)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  // Rayos radiales de hollín
  g.translate(64, 64);
  for (let i = 0; i < 14; i++) {
    g.save();
    g.rotate((i / 14) * Math.PI * 2 + (i % 3) * 0.15);
    g.fillStyle = 'rgba(10,10,12,0.35)';
    g.beginPath();
    g.moveTo(-4, 10);
    g.lineTo(0, 48 + (i % 4) * 4);
    g.lineTo(4, 10);
    g.closePath();
    g.fill();
    g.restore();
  }
  return new THREE.CanvasTexture(c);
}

function splatterTexture(rgb, rays = 10) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 6, 64, 64, 52);
  grd.addColorStop(0, `rgba(${rgb},0.88)`);
  grd.addColorStop(0.55, `rgba(${rgb},0.55)`);
  grd.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  g.translate(64, 64);
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + (i % 3) * 0.25;
    const dist = 26 + (i % 4) * 9;
    const r = 4 + (i % 3) * 3;
    g.fillStyle = `rgba(${rgb},0.65)`;
    g.beginPath();
    g.arc(Math.cos(a) * dist, Math.sin(a) * dist, r, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

function frostDecalTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 8, 64, 64, 60);
  grd.addColorStop(0, 'rgba(210,245,255,0.75)');
  grd.addColorStop(0.5, 'rgba(130,215,255,0.42)');
  grd.addColorStop(1, 'rgba(120,210,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  g.translate(64, 64);
  g.strokeStyle = 'rgba(240,252,255,0.7)';
  g.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    g.save();
    g.rotate((i / 8) * Math.PI * 2);
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(0, 52);
    g.moveTo(0, 22); g.lineTo(10, 32);
    g.moveTo(0, 22); g.lineTo(-10, 32);
    g.moveTo(0, 38); g.lineTo(8, 46);
    g.moveTo(0, 38); g.lineTo(-8, 46);
    g.stroke();
    g.restore();
  }
  return new THREE.CanvasTexture(c);
}

function axialFlashTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 32, 128, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,195,90,0.85)');
  grd.addColorStop(1, 'rgba(255,100,20,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(0, 26);
  g.quadraticCurveTo(55, 4, 128, 32);
  g.quadraticCurveTo(55, 60, 0, 38);
  g.closePath();
  g.fill();
  return new THREE.CanvasTexture(c);
}

function tracerTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 32, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.65)');
  grd.addColorStop(0.5, 'rgba(255,255,255,1)');
  grd.addColorStop(0.7, 'rgba(255,255,255,0.65)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 64);
  return new THREE.CanvasTexture(c);
}

function makeCrossTracerGeo() {
  const p1 = new THREE.PlaneGeometry(1, 1);
  p1.rotateX(Math.PI / 2);
  p1.translate(0, 0, 0.5);
  const p2 = new THREE.PlaneGeometry(1, 1);
  p2.rotateX(Math.PI / 2);
  p2.rotateZ(Math.PI / 2);
  p2.translate(0, 0, 0.5);
  const geo = new THREE.BufferGeometry();
  const pos1 = p1.attributes.position.array, pos2 = p2.attributes.position.array;
  const uv1 = p1.attributes.uv.array, uv2 = p2.attributes.uv.array;
  const idx1 = p1.index.array, idx2 = p2.index.array;
  const pos = new Float32Array(pos1.length + pos2.length);
  pos.set(pos1, 0); pos.set(pos2, pos1.length);
  const uv = new Float32Array(uv1.length + uv2.length);
  uv.set(uv1, 0); uv.set(uv2, uv1.length);
  const idx = [];
  for (const i of idx1) idx.push(i);
  const off = pos1.length / 3;
  for (const i of idx2) idx.push(i + off);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  p1.dispose(); p2.dispose();
  return geo;
}

function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 128, 0, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 128);
  return new THREE.CanvasTexture(c);
}

const tmpV = new THREE.Vector3();
const tmpDir = new THREE.Vector3();
const tmpP = { x: 0, y: 0, z: 0 };
const tmpVel = { x: 0, y: 0, z: 0 };

/**
 * Efectos visuales: fogonazo, trazadoras, partículas, explosiones, casquillos y sacudida.
 *
 * Rendimiento: todos los objetos (trazadoras, destellos, anillos, luces) se crean una sola vez
 * y se reciclan. Antes se creaba una PointLight por explosión/enemigo/granada: cambiar la
 * cantidad de luces de la escena obliga a three.js a recompilar TODOS los shaders, y eso era
 * el micro corte al matar o al explotar algo.
 */
const PALETTES = {
  fire: { c1: 0xffe070, c2: 0xff7720, fire1: 0xffbb33, fire2: 0xff3b10, smokeC: 0x3a3a3a, flash: 0xffcc70, light: 0xff9030, ring: 0xffaa44, scorch: true },
  acid: { c1: 0xb8ff40, c2: 0x40c020, fire1: 0x9cff30, fire2: 0x2f8a10, smokeC: 0x3a4a22, flash: 0xc8ff70, light: 0x9cff40, ring: 0x9cff40, scorch: true },
  flash: { c1: 0xffffff, c2: 0xd8ecff, fire1: 0xffffff, fire2: 0xe6f0ff, smokeC: 0xb8b8b8, smokeAlpha: 0.35, flash: 0xffffff, light: 0xffffff, ring: 0xffffff, scorch: false },
  ice: { c1: 0xe8fbff, c2: 0x6fd6ff, fire1: 0xbff0ff, fire2: 0x4aa8ff, smokeC: 0xd8f4ff, smokeAlpha: 0.45, flash: 0xbff0ff, light: 0x7fd8ff, ring: 0x9fe8ff, scorch: false },
  napalm: { c1: 0xffd060, c2: 0xff5a10, fire1: 0xffa020, fire2: 0xff2a00, smokeC: 0x2a2420, flash: 0xffb050, light: 0xff7020, ring: 0xff7a2a, scorch: true },
};

export class FX {
  constructor(scene, pixelRatio = 1) {
    this.scene = scene;
    this.starTex = starTexture();
    this.glowTex = glowTexture('255,255,255');
    this.smokeTex = smokeTexture();
    this.scorchTex = scorchTexture();
    this.bloodDecalTex = splatterTexture('92,10,12', 12);
    this.oilDecalTex = splatterTexture('16,18,22', 9);
    this.frostDecalTex = frostDecalTexture();
    this.beamTex = beamTexture();
    this.axialTex = axialFlashTexture();
    this.tracerTex = tracerTexture();

    this.sparks = new ParticleSystem(scene, { max: 1200, blending: THREE.AdditiveBlending, texture: this.glowTex, pixelRatio });
    this.smoke = new ParticleSystem(scene, { max: 600, blending: THREE.NormalBlending, texture: this.smokeTex, pixelRatio });

    this.tracerGeo = makeCrossTracerGeo();
    this.ringGeo = new THREE.RingGeometry(0.8, 1.0, 48);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.sphereGeo = new THREE.SphereGeometry(1, 20, 14);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.planeGeo.rotateX(-Math.PI / 2);
    this.axialPlaneGeo = new THREE.PlaneGeometry(0.24, 0.11);
    this.beamGeo = new THREE.CylinderGeometry(0.45, 0.45, 3, 24, 1, true);
    this.beamGeo.translate(0, 1.5, 0);
    this.shellGeo = latheGeo('shellVaina', [
      [0, -0.009], [0.0048, -0.009], [0.0048, -0.007], [0.004, -0.006],
      [0.004, 0.005], [0.003, 0.007], [0.003, 0.011], [0, 0.011],
    ], 10);
    this.shellGeo.rotateZ(Math.PI / 2);

    this.items = [];
    this.shells = [];
    this.shake = 0;

    // ---- Pools
    this.pools = {};
    this._makePool('tracer', 64, () => new THREE.Mesh(this.tracerGeo, new THREE.MeshBasicMaterial({
      map: this.tracerTex, color: 0xffffff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    })));
    this._makePool('sprite', 96, () => new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
    })));
    this._makePool('ring', 12, () => new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, toneMapped: false,
    })));
    this._makePool('shockSphere', 6, () => new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false,
      toneMapped: false,
    })));
    this._makePool('scorch', 22, () => new THREE.Mesh(this.planeGeo, new THREE.MeshBasicMaterial({
      map: this.scorchTex, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    })));
    this._makePool('beam', 8, () => new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({
      map: this.beamTex, color: 0xffffff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    })));

    // Casquillos: materiales compartidos (no cambian de opacidad)
    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a14a, metalness: 1.0, roughness: 0.25 });
    this.redShellMat = new THREE.MeshStandardMaterial({ color: 0xcc2222, metalness: 0.2, roughness: 0.45 });
    this.shellPool = [];
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(this.shellGeo, this.brassMat);
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.shellPool.push(m);
    }
    this.shellNext = 0;

    // Luces fijas recicladas (la cantidad de luces NUNCA cambia)
    this.lightPool = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 4, 2);
      scene.add(l);
      this.lightPool.push({ light: l, life: 0, max: 1, intensity: 0 });
    }
  }

  _makePool(kind, n, factory) {
    const list = [];
    for (let i = 0; i < n; i++) {
      const o = factory();
      o.visible = false;
      o.frustumCulled = false;
      o.userData.item = null;
      this.scene.add(o);
      list.push(o);
    }
    this.pools[kind] = { list, next: 0 };
  }

  _acquire(kind) {
    const p = this.pools[kind];
    const len = p.list.length;
    for (let k = 0; k < len; k++) {
      const idx = (p.next + k) % len;
      const o = p.list[idx];
      if (!o.userData.item) { p.next = (idx + 1) % len; return o; }
    }
    // Todos ocupados: recicla el más viejo
    const o = p.list[p.next];
    p.next = (p.next + 1) % len;
    if (o.userData.item) o.userData.item.stale = true;
    o.userData.item = null;
    return o;
  }

  _track(obj, data) {
    const item = { obj, ...data };
    obj.userData.item = item;
    obj.visible = true;
    this.items.push(item);
    return item;
  }

  /** Compila de antemano los shaders de todos los efectos para que el primer disparo no trabe. */
  prewarm(compile) {
    const shown = [];
    for (const p of Object.values(this.pools)) { p.list[0].visible = true; shown.push(p.list[0]); }
    this.shellPool[0].visible = true; shown.push(this.shellPool[0]);
    try { compile(); } catch (e) { console.warn('prewarm', e); }
    for (const o of shown) o.visible = false;
  }

  /** 1 = todas las partículas; 0.5 = la mitad (calidad automática). */
  setDensity(k) { this.sparks.density = this.smoke.density = k; }

  setScale(heightPx) {
    this.sparks.setScale(heightPx);
    this.smoke.setScale(heightPx);
  }

  /** Destello de luz reciclado (no agrega luces nuevas a la escena). */
  flashLight(pos, color = 0xffb060, intensity = 6, distance = 4, life = 0.06) {
    let best = this.lightPool[0];
    for (const l of this.lightPool) {
      if (l.life <= 0) { best = l; break; }
      if (l.life / l.max < best.life / best.max) best = l;
    }
    best.light.position.copy(pos);
    best.light.color.setHex(color);
    best.light.distance = distance;
    best.light.intensity = intensity;
    best.intensity = intensity;
    best.life = life;
    best.max = life;
  }

  /** Fogonazo pegado a la boca del arma (muzzle es hijo de la cámara). */
  createMuzzleFlash(muzzle) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.starTex, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true,
    }));
    sprite.scale.setScalar(0.14);
    sprite.visible = false;
    sprite.renderOrder = 20;
    muzzle.add(sprite);

    const core = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.glowTex, color: 0xffffff, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true,
    }));
    core.scale.setScalar(0.09);
    core.visible = false;
    core.renderOrder = 21;
    muzzle.add(core);

    // 2 planos axiales cruzados para el fogonazo volumétrico 3D
    const axial = new THREE.Group();
    const axialMat = new THREE.MeshBasicMaterial({
      map: this.axialTex, color: 0xffffff, blending: THREE.AdditiveBlending,
      depthWrite: false, depthTest: false, transparent: true, side: THREE.DoubleSide, toneMapped: false,
    });
    for (const rx of [0, Math.PI / 2]) {
      const p = new THREE.Mesh(this.axialPlaneGeo, axialMat);
      p.rotation.y = Math.PI / 2;
      p.rotation.x = rx;
      p.position.z = -0.11;
      p.renderOrder = 19;
      axial.add(p);
    }
    axial.visible = false;
    muzzle.add(axial);

    return { sprite, core, axial, axialMat, muzzle, t: 0 };
  }

  disposeMuzzleFlash(flash) {
    if (!flash) return;
    flash.sprite.removeFromParent();
    flash.core.removeFromParent();
    flash.axial?.removeFromParent();
    flash.sprite.material.dispose();
    flash.core.material.dispose();
    flash.axialMat?.dispose();
  }

  showMuzzleFlash(flash, size = 0.14, color = 0xffffff) {
    flash.t = 0.055;
    flash.sprite.visible = true;
    flash.core.visible = true;
    flash.sprite.scale.setScalar(size * (0.85 + Math.random() * 0.5));
    flash.core.scale.setScalar(size * 0.65);
    flash.sprite.material.rotation = Math.random() * Math.PI * 2;
    if (flash.axial) {
      flash.axial.visible = true;
      flash.axialMat.color.setHex(color);
      flash.axial.scale.setScalar(size / 0.14);
      flash.axial.rotation.z = Math.random() * Math.PI;
    }

    flash.muzzle.getWorldPosition(tmpV);
    this.flashLight(tmpV, color === 0xffffff ? 0xffb060 : color, 6, 4, 0.07);

    flash.muzzle.getWorldDirection(tmpDir).negate();
    for (let i = 0; i < 4; i++) {
      tmpVel.x = tmpDir.x * (2.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 0.8;
      tmpVel.y = tmpDir.y * (2.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 0.8;
      tmpVel.z = tmpDir.z * (2.5 + Math.random() * 2.5) + (Math.random() - 0.5) * 0.8;
      this.sparks.emit({ pos: tmpV, vel: tmpVel, color: 0xffd080, size: 0.025, sizeEnd: 0, life: 0.12 + Math.random() * 0.1 });
    }
    for (let i = 0; i < 3; i++) {
      tmpVel.x = tmpDir.x * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.25;
      tmpVel.y = 0.2 + Math.random() * 0.25;
      tmpVel.z = tmpDir.z * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.25;
      this.smoke.emit({ pos: tmpV, vel: tmpVel, color: 0xd0d4da, size: 0.05, sizeEnd: 0.25, life: 0.6 + Math.random() * 0.4, drag: 2.2, alphaStart: 0.3 });
    }
  }

  updateMuzzleFlash(flash, dt) {
    if (flash.t > 0) {
      flash.t -= dt;
      if (flash.t <= 0) {
        flash.sprite.visible = false;
        flash.core.visible = false;
        if (flash.axial) flash.axial.visible = false;
      }
    }
  }

  _sprite(pos, color, size, life, kind = 'sprite') {
    const s = this._acquire('sprite');
    s.material.color.setHex(color);
    s.material.opacity = 1;
    s.position.copy(pos);
    s.scale.setScalar(size * 0.5);
    this._track(s, { life, max: life, kind, size });
    return s;
  }

  tracer(from, to, color = 0xffe08a, thickness = null) {
    const dist = from.distanceTo(to);
    if (dist < 0.02) return;
    const w = thickness ?? 0.016;
    const mesh = this._acquire('tracer');
    mesh.material.color.setHex(color);
    mesh.material.opacity = 0.95;
    mesh.position.copy(from);
    mesh.lookAt(to);
    mesh.scale.set(w, w, dist);
    this._track(mesh, { life: 0.07, max: 0.07, kind: 'tracer' });
    this._sprite(to, color, 0.1, 0.07);

    // Estela de aire en disparos potentes (francotirador)
    if (w >= 0.02) {
      for (let i = 1; i <= 5; i++) {
        tmpV.lerpVectors(from, to, i / 6);
        tmpVel.x = (Math.random() - 0.5) * 0.2; tmpVel.y = 0.15 + Math.random() * 0.2; tmpVel.z = (Math.random() - 0.5) * 0.2;
        this.smoke.emit({ pos: tmpV, vel: tmpVel, color: 0xe8edf4, size: 0.04, sizeEnd: 0.18, life: 0.45, drag: 2, alphaStart: 0.22 });
      }
    }
  }

  impact(point, color = 0xffd080, size = 0.2, headshot = false) {
    this._sprite(point, headshot ? 0xff4040 : color, size * (headshot ? 1.5 : 1), 0.18);
    if (headshot) {
      this._sprite(point, 0xffd23f, size * 0.9, 0.14);
      const ring = this._acquire('ring');
      ring.material.color.setHex(0xff5040);
      ring.material.opacity = 0.9;
      ring.position.copy(point);
      ring.scale.setScalar(0.05);
      this._track(ring, { life: 0.2, max: 0.2, kind: 'ring', radius: 0.55 });
    }
    const count = (headshot ? 15 : 8) + Math.floor(Math.random() * 6);
    const sparkColor = headshot ? 0xff5040 : color;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (headshot ? 2.5 : 2) + Math.random() * 3.5;
      tmpVel.x = Math.cos(a) * sp * (0.4 + Math.random() * 0.6);
      tmpVel.y = 1.0 + Math.random() * (headshot ? 4.0 : 3.0);
      tmpVel.z = Math.sin(a) * sp * (0.4 + Math.random() * 0.6);
      this.sparks.emit({
        pos: point, vel: tmpVel,
        color: headshot && i % 3 === 0 ? 0xffd23f : sparkColor,
        size: headshot ? 0.045 : 0.035, sizeEnd: 0, life: 0.25 + Math.random() * 0.25, gravity: 9.8,
      });
    }
  }

  /** Salpicadura de "sangre" (zombis, vampiros) o aceite (robots). */
  blood(point, color = 0x8a0a0a, amount = 14, size = 0.05) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 2.8;
      tmpVel.x = Math.cos(a) * sp;
      tmpVel.y = 0.5 + Math.random() * 2.8;
      tmpVel.z = Math.sin(a) * sp;
      this.smoke.emit({ pos: point, vel: tmpVel, color, size, sizeEnd: size * 0.35, life: 0.35 + Math.random() * 0.35, gravity: 9.8, alphaStart: 0.95 });
    }
    // Bruma carmesí corta
    for (let i = 0; i < 3; i++) {
      tmpVel.x = (Math.random() - 0.5) * 0.6; tmpVel.y = 0.2 + Math.random() * 0.5; tmpVel.z = (Math.random() - 0.5) * 0.6;
      this.smoke.emit({ pos: point, vel: tmpVel, color, size: size * 2.4, sizeEnd: size * 4.2, life: 0.38, drag: 2.5, alphaStart: 0.4 });
    }
  }

  groundImpact(point) {
    for (let i = 0; i < 4; i++) {
      tmpVel.x = (Math.random() - 0.5) * 1.2; tmpVel.y = 0.6 + Math.random() * 0.9; tmpVel.z = (Math.random() - 0.5) * 1.2;
      this.smoke.emit({ pos: point, vel: tmpVel, color: 0xb8a890, size: 0.1, sizeEnd: 0.4, life: 0.45 + Math.random() * 0.3, drag: 3, alphaStart: 0.4 });
    }
    for (let i = 0; i < 4; i++) {
      tmpVel.x = (Math.random() - 0.5) * 3; tmpVel.y = 1.5 + Math.random() * 2; tmpVel.z = (Math.random() - 0.5) * 3;
      this.sparks.emit({ pos: point, vel: tmpVel, color: 0xffd080, size: 0.03, sizeEnd: 0, life: 0.25, gravity: 9.8 });
    }
  }

  explosion(pos, radius = 3.5, floorY = 0, palette = 'fire') {
    const P = PALETTES[palette] || PALETTES.fire;
    const { c1, c2, fire1, fire2, smokeC } = P;
    tmpV.copy(pos); tmpV.y += 0.2;
    this._sprite(tmpV, P.flash, radius * (palette === 'flash' ? 2.6 : 1.6), palette === 'flash' ? 0.5 : 0.35, 'expFlash');
    tmpV.y += 0.2;
    this.flashLight(tmpV, P.light, palette === 'flash' ? 90 : 40, radius * 4, palette === 'flash' ? 0.6 : 0.4);

    for (let i = 0; i < 40; i++) {
      const th = Math.random() * Math.PI * 2;
      const sp = 6 + Math.random() * 6;
      tmpVel.x = Math.cos(th) * sp; tmpVel.y = 2 + Math.random() * 8; tmpVel.z = Math.sin(th) * sp;
      this.sparks.emit({ pos, vel: tmpVel, color: Math.random() < 0.5 ? c1 : c2, size: 0.08, sizeEnd: 0, life: 0.4 + Math.random() * 0.5, gravity: 9.8 });
    }
    for (let i = 0; i < 25; i++) {
      const th = Math.random() * Math.PI * 2;
      const sp = Math.random() * 3.5;
      tmpP.x = pos.x + (Math.random() - 0.5) * 0.4; tmpP.y = pos.y + 0.15; tmpP.z = pos.z + (Math.random() - 0.5) * 0.4;
      tmpVel.x = Math.cos(th) * sp; tmpVel.y = 1.5 + Math.random() * 3; tmpVel.z = Math.sin(th) * sp;
      this.sparks.emit({ pos: tmpP, vel: tmpVel, color: Math.random() < 0.5 ? fire1 : fire2, size: 0.4, sizeEnd: 1.2, life: 0.3 + Math.random() * 0.3, drag: 3, alphaStart: 0.9 });
    }
    for (let i = 0; i < 18; i++) {
      const th = Math.random() * Math.PI * 2;
      const sp = Math.random() * 2.0;
      tmpP.x = pos.x + (Math.random() - 0.5) * 0.6; tmpP.y = pos.y + 0.2; tmpP.z = pos.z + (Math.random() - 0.5) * 0.6;
      tmpVel.x = Math.cos(th) * sp; tmpVel.y = 1.0 + Math.random() * 1.2; tmpVel.z = Math.sin(th) * sp;
      this.smoke.emit({ pos: tmpP, vel: tmpVel, color: smokeC, size: 0.5, sizeEnd: 2.2, life: 1.2 + Math.random() * 1.0, drag: 1.2, alphaStart: P.smokeAlpha ?? 0.55 });
    }
    if (palette === 'ice') {
      // Esquirlas de hielo que caen
      for (let i = 0; i < 30; i++) {
        const th = Math.random() * Math.PI * 2;
        const sp = 1.5 + Math.random() * 4;
        tmpVel.x = Math.cos(th) * sp; tmpVel.y = 2 + Math.random() * 4; tmpVel.z = Math.sin(th) * sp;
        this.smoke.emit({ pos, vel: tmpVel, color: Math.random() < 0.5 ? 0xe8fbff : 0x9fe4ff, size: 0.06, sizeEnd: 0.03, life: 0.7 + Math.random() * 0.5, gravity: 9.8, alphaStart: 1 });
      }
    }

    const ring = this._acquire('ring');
    ring.material.color.setHex(P.ring);
    ring.material.opacity = 0.85;
    ring.position.set(pos.x, floorY + 0.03, pos.z);
    ring.scale.setScalar(0.1);
    this._track(ring, { life: 0.35, max: 0.35, kind: 'ring', radius });

    // Onda de presión 3D
    const sh = this._acquire('shockSphere');
    sh.material.color.setHex(P.flash);
    sh.material.opacity = 0.45;
    sh.position.copy(pos);
    sh.scale.setScalar(0.1);
    this._track(sh, { life: 0.22, max: 0.22, kind: 'shockSphere', radius: radius * 1.15 });

    if (palette === 'ice') {
      this.decal('frost', pos, radius * 1.1, floorY, 7.5);
    } else if (P.scorch) {
      this.decal('scorch', pos, radius * 1.15, floorY, 9.0);
    }
  }

  /** Marca persistente en el piso (sangre, aceite, escarcha o quemadura) que se desvanece suavemente. */
  decal(kind, pos, radius = 1.1, floorY = 0, life = 9.0) {
    const tex = kind === 'blood' ? this.bloodDecalTex
      : kind === 'oil' ? this.oilDecalTex
        : kind === 'frost' ? this.frostDecalTex
          : this.scorchTex;
    const d = this._acquire('scorch');
    if (d.material.map !== tex) {
      d.material.map = tex;
      d.material.needsUpdate = true;
    }
    d.material.opacity = kind === 'frost' ? 0.72 : kind === 'blood' ? 0.75 : 0.62;
    d.position.set(pos.x, floorY + 0.012, pos.z);
    d.rotation.y = Math.random() * Math.PI * 2;
    d.scale.setScalar(radius);
    this._track(d, { life, max: life, kind: 'scorch' });
  }

  /** Hilo de humo caliente saliendo del cañón tras ráfagas seguidas. */
  barrelSmoke(worldPos) {
    tmpVel.x = (Math.random() - 0.5) * 0.08;
    tmpVel.y = 0.22 + Math.random() * 0.14;
    tmpVel.z = (Math.random() - 0.5) * 0.08;
    this.smoke.emit({
      pos: worldPos,
      vel: tmpVel,
      color: 0xd8dfe8,
      size: 0.028,
      sizeEnd: 0.14,
      life: 0.55 + Math.random() * 0.35,
      drag: 1.4,
      alphaStart: 0.24,
    });
  }

  spawnBeam(pos, color = 0x00e5ff) {
    const beam = this._acquire('beam');
    beam.material.color.setHex(color);
    beam.position.copy(pos);
    beam.scale.set(0.05, 1, 0.05);
    this._track(beam, { life: 0.8, max: 0.8, kind: 'beam' });

    const ring = this._acquire('ring');
    ring.material.color.setHex(color);
    ring.position.set(pos.x, pos.y + 0.03, pos.z);
    ring.scale.setScalar(0.1);
    this._track(ring, { life: 0.65, max: 0.65, kind: 'ring', radius: 1.4 });

    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.35;
      tmpP.x = pos.x + Math.cos(a) * r; tmpP.y = pos.y + Math.random() * 0.4; tmpP.z = pos.z + Math.sin(a) * r;
      tmpVel.x = (Math.random() - 0.5) * 0.4; tmpVel.y = 1.8 + Math.random() * 2.4; tmpVel.z = (Math.random() - 0.5) * 0.4;
      this.sparks.emit({ pos: tmpP, vel: tmpVel, color, size: 0.06, sizeEnd: 0, life: 0.5 + Math.random() * 0.35 });
    }
  }

  /** Tierra que salta del piso (zombis que salen de abajo). */
  dirt(pos, scale = 1) {
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.35 * scale;
      tmpP.x = pos.x + Math.cos(a) * r; tmpP.y = pos.y + 0.05; tmpP.z = pos.z + Math.sin(a) * r;
      tmpVel.x = Math.cos(a) * (0.5 + Math.random()); tmpVel.y = 1.5 + Math.random() * 2.5; tmpVel.z = Math.sin(a) * (0.5 + Math.random());
      this.smoke.emit({ pos: tmpP, vel: tmpVel, color: Math.random() < 0.5 ? 0x4a3a28 : 0x2e2418, size: 0.07, sizeEnd: 0.03, life: 0.6 + Math.random() * 0.4, gravity: 9.8, alphaStart: 1 });
    }
    for (let i = 0; i < 8; i++) {
      tmpP.x = pos.x + (Math.random() - 0.5) * 0.6 * scale; tmpP.y = pos.y + 0.1; tmpP.z = pos.z + (Math.random() - 0.5) * 0.6 * scale;
      tmpVel.x = (Math.random() - 0.5) * 0.6; tmpVel.y = 0.4 + Math.random() * 0.6; tmpVel.z = (Math.random() - 0.5) * 0.6;
      this.smoke.emit({ pos: tmpP, vel: tmpVel, color: 0x6a5a48, size: 0.3, sizeEnd: 0.9, life: 0.9 + Math.random() * 0.5, drag: 1.5, alphaStart: 0.45 });
    }
  }

  /** Niebla / humo de color (aparición y teletransporte de vampiros y fantasmas). */
  mist(pos, color = 0x7a0f1e, height = 1.6, amount = 22) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.4;
      tmpP.x = pos.x + Math.cos(a) * r; tmpP.y = pos.y + Math.random() * height; tmpP.z = pos.z + Math.sin(a) * r;
      tmpVel.x = Math.cos(a) * 0.6; tmpVel.y = 0.2 + Math.random() * 0.6; tmpVel.z = Math.sin(a) * 0.6;
      this.smoke.emit({ pos: tmpP, vel: tmpVel, color, size: 0.25, sizeEnd: 0.8, life: 0.6 + Math.random() * 0.5, drag: 1.8, alphaStart: 0.7 });
    }
    for (let i = 0; i < 10; i++) {
      tmpP.x = pos.x + (Math.random() - 0.5) * 0.5; tmpP.y = pos.y + Math.random() * height; tmpP.z = pos.z + (Math.random() - 0.5) * 0.5;
      tmpVel.x = (Math.random() - 0.5) * 2; tmpVel.y = Math.random() * 2; tmpVel.z = (Math.random() - 0.5) * 2;
      this.sparks.emit({ pos: tmpP, vel: tmpVel, color, size: 0.05, sizeEnd: 0, life: 0.4 + Math.random() * 0.3 });
    }
  }

  /** Fuego en el piso (granada incendiaria). Se llama cada cuadro mientras dura. */
  flames(pos, radius, dt) {
    this._flameAcc = (this._flameAcc || 0) + dt * radius * 26;
    while (this._flameAcc >= 1) {
      this._flameAcc -= 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      tmpP.x = pos.x + Math.cos(a) * r; tmpP.y = pos.y + 0.05; tmpP.z = pos.z + Math.sin(a) * r;
      tmpVel.x = (Math.random() - 0.5) * 0.4; tmpVel.y = 0.9 + Math.random() * 1.4; tmpVel.z = (Math.random() - 0.5) * 0.4;
      this.sparks.emit({ pos: tmpP, vel: tmpVel, color: Math.random() < 0.5 ? 0xffb030 : 0xff4a10, size: 0.22, sizeEnd: 0.02, life: 0.45 + Math.random() * 0.35, drag: 1.2, alphaStart: 0.9 });
      if (Math.random() < 0.18) {
        tmpVel.y = 0.8 + Math.random();
        this.smoke.emit({ pos: tmpP, vel: tmpVel, color: 0x2a2420, size: 0.25, sizeEnd: 0.9, life: 1.0 + Math.random() * 0.6, drag: 0.8, alphaStart: 0.35 });
      }
    }
  }

  /** Brasas y ceniza (muerte de vampiros). */
  ash(pos, height = 1.5, color = 0xff5a2a) {
    tmpP.x = pos.x + (Math.random() - 0.5) * 0.4; tmpP.y = pos.y + Math.random() * height; tmpP.z = pos.z + (Math.random() - 0.5) * 0.4;
    tmpVel.x = (Math.random() - 0.5) * 0.6; tmpVel.y = 0.6 + Math.random() * 1.2; tmpVel.z = (Math.random() - 0.5) * 0.6;
    this.smoke.emit({ pos: tmpP, vel: tmpVel, color: 0x2a2626, size: 0.12, sizeEnd: 0.45, life: 0.8 + Math.random() * 0.6, drag: 1.0, alphaStart: 0.6 });
    tmpVel.y += 0.8;
    this.sparks.emit({ pos: tmpP, vel: tmpVel, color, size: 0.04, sizeEnd: 0, life: 0.6 + Math.random() * 0.5, drag: 0.5 });
  }

  spawnEffect(style, pos, color, scale = 1) {
    if (style === 'rise') this.dirt(pos, scale);
    else if (style === 'mist') this.mist(pos, color, 1.6 * scale);
    else if (style === 'drop') { /* cae desde arriba: el impacto se ve al aterrizar */ }
    else this.spawnBeam(pos, color);
  }

  shell(worldPos, velocity, color = 0xc9a14a, floorY = 0) {
    const isShotgun = color === 0xcc2222;
    const mesh = this.shellPool[this.shellNext];
    this.shellNext = (this.shellNext + 1) % this.shellPool.length;
    let s = this.shells.find(x => x.mesh === mesh);
    if (!s) {
      s = { mesh, vel: new THREE.Vector3(), ang: new THREE.Vector3() };
      this.shells.push(s);
    }
    mesh.material = isShotgun ? this.redShellMat : this.brassMat;
    mesh.position.copy(worldPos);
    mesh.scale.setScalar(isShotgun ? 1.5 : 1.0);
    mesh.visible = true;
    s.vel.copy(velocity);
    s.ang.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20);
    s.floorY = floorY;
    s.bounced = false;
    s.life = 1.2;
    tmpVel.x = velocity.x * 0.15; tmpVel.y = 0.2; tmpVel.z = velocity.z * 0.15;
    this.smoke.emit({ pos: worldPos, vel: tmpVel, color: 0xc8ccd2, size: 0.03, sizeEnd: 0.12, life: 0.35, drag: 2, alphaStart: 0.22 });
  }

  clear() {
    for (const it of this.items) {
      if (!it.stale) { it.obj.visible = false; it.obj.userData.item = null; }
    }
    this.items.length = 0;
    for (const s of this.shells) { s.mesh.visible = false; s.life = 0; }
    for (const l of this.lightPool) { l.life = 0; l.light.intensity = 0; }
  }

  update(dt) {
    this.shake *= Math.pow(0.02, dt);
    if (this.shake < 0.001) this.shake = 0;

    this.sparks.update(dt);
    this.smoke.update(dt);

    for (const l of this.lightPool) {
      if (l.life > 0) {
        l.life -= dt;
        l.light.intensity = l.intensity * Math.max(0, l.life / l.max);
      }
    }

    for (const s of this.shells) {
      if (s.life <= 0) continue;
      s.life -= dt;
      s.vel.y -= 9.8 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += s.ang.x * dt;
      s.mesh.rotation.y += s.ang.y * dt;
      s.mesh.rotation.z += s.ang.z * dt;
      if (s.mesh.position.y < s.floorY + 0.01) {
        s.mesh.position.y = s.floorY + 0.01;
        if (!s.bounced) {
          s.vel.y = Math.abs(s.vel.y) * 0.35;
          s.vel.x *= 0.4;
          s.vel.z *= 0.4;
          s.ang.multiplyScalar(0.3);
          s.bounced = true;
        } else {
          s.vel.set(0, 0, 0);
          s.ang.set(0, 0, 0);
        }
      }
      if (s.life <= 0) s.mesh.visible = false;
    }

    let w = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.stale) continue;
      it.life -= dt;
      const k = Math.max(0, it.life / it.max);
      const t = 1 - k;
      const o = it.obj;

      if (it.kind === 'sprite') {
        o.material.opacity = k;
        o.scale.setScalar(it.size * (1.2 - k * 0.7));
      } else if (it.kind === 'tracer') {
        o.material.opacity = k;
      } else if (it.kind === 'expFlash') {
        const grow = t < 0.3 ? t / 0.3 : 1;
        o.scale.setScalar(it.size * grow);
        o.material.opacity = t < 0.3 ? 1 : Math.max(0, 1 - (t - 0.3) / 0.7);
      } else if (it.kind === 'ring') {
        o.scale.setScalar(0.1 + t * it.radius);
        o.material.opacity = k * 0.85;
      } else if (it.kind === 'shockSphere') {
        o.scale.setScalar(0.1 + t * it.radius);
        o.material.opacity = k * 0.45;
      } else if (it.kind === 'scorch') {
        o.material.opacity = Math.min(0.6, k * 0.75);
      } else if (it.kind === 'beam') {
        const wv = Math.sin(t * Math.PI);
        o.scale.set(wv, 1, wv);
        o.material.opacity = wv * 0.85;
      }

      if (it.life <= 0) {
        o.visible = false;
        o.userData.item = null;
        continue;
      }
      this.items[w++] = it;
    }
    this.items.length = w;
  }
}
