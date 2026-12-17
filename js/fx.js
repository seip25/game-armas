import * as THREE from 'three';
import { glowTexture } from './gfx.js';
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

  // Rayos triangulares de estrella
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
  const grd = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  grd.addColorStop(0, 'rgba(10,10,12,0.9)');
  grd.addColorStop(0.55, 'rgba(18,16,14,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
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

/** Efectos visuales: fogonazo, trazadoras, partículas, explosiones, casquillos y sacudida. */
export class FX {
  constructor(scene, pixelRatio = 1) {
    this.scene = scene;
    this.starTex = starTexture();
    this.glowTex = glowTexture('255,255,255');
    this.smokeTex = smokeTexture();
    this.scorchTex = scorchTexture();
    this.beamTex = beamTexture();

    this.sparks = new ParticleSystem(scene, {
      max: 900,
      blending: THREE.AdditiveBlending,
      texture: this.glowTex,
      pixelRatio,
    });
    this.smoke = new ParticleSystem(scene, {
      max: 450,
      blending: THREE.NormalBlending,
      texture: this.smokeTex,
      pixelRatio,
    });

    this.tracerGeo = new THREE.BoxGeometry(1, 1, 1);
    this.tracerGeo.translate(0, 0, 0.5);
    this.ringGeo = new THREE.RingGeometry(0.8, 1.0, 48);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.planeGeo = new THREE.PlaneGeometry(1, 1);
    this.planeGeo.rotateX(-Math.PI / 2);
    this.beamGeo = new THREE.CylinderGeometry(0.45, 0.45, 3, 24, 1, true);
    this.beamGeo.translate(0, 1.5, 0);
    this.shellGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.018, 8);
    this.shellGeo.rotateZ(Math.PI / 2);

    this.items = [];
    this.shells = [];
    this.lights = [];
    this.shake = 0;
  }

  setScale(heightPx) {
    this.sparks.setScale(heightPx);
    this.smoke.setScale(heightPx);
  }

  /** Fogonazo pegado a la boca del arma (muzzle es hijo de la cámara). */
  createMuzzleFlash(muzzle) {
    const mat = new THREE.SpriteMaterial({
      map: this.starTex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.setScalar(0.14);
    sprite.visible = false;
    sprite.renderOrder = 20;
    muzzle.add(sprite);

    const coreMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffffff,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      transparent: true,
    });
    const core = new THREE.Sprite(coreMat);
    core.scale.setScalar(0.09);
    core.visible = false;
    core.renderOrder = 21;
    muzzle.add(core);

    const light = new THREE.PointLight(0xffb060, 0, 4);
    muzzle.add(light);
    return { sprite, core, light, muzzle, t: 0 };
  }

  showMuzzleFlash(flash, size = 0.14) {
    flash.t = 0.055;
    flash.sprite.visible = true;
    flash.core.visible = true;
    flash.sprite.scale.setScalar(size * (0.85 + Math.random() * 0.5));
    flash.core.scale.setScalar(size * 0.65);
    flash.sprite.material.rotation = Math.random() * Math.PI * 2;
    flash.light.intensity = 6;

    // Humo sutil de boca de cañón
    if (flash.muzzle) {
      flash.muzzle.getWorldPosition(tmpV);
      flash.muzzle.getWorldDirection(tmpDir).negate();
      for (let i = 0; i < 4; i++) {
        this.smoke.emit({
          pos: tmpV,
          vel: {
            x: tmpDir.x * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.25,
            y: 0.2 + Math.random() * 0.25,
            z: tmpDir.z * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 0.25,
          },
          color: 0xd0d4da,
          size: 0.05,
          sizeEnd: 0.25,
          life: 0.6 + Math.random() * 0.4,
          drag: 2.2,
          alphaStart: 0.35,
        });
      }
    }
  }

  updateMuzzleFlash(flash, dt) {
    if (flash.t > 0) {
      flash.t -= dt;
      if (flash.t <= 0) {
        flash.sprite.visible = false;
        flash.core.visible = false;
        flash.light.intensity = 0;
      }
    }
  }

  tracer(from, to, color = 0xffe08a, thickness = null) {
    const dist = from.distanceTo(to);
    if (dist < 0.02) return;
    const w = thickness ?? (color === 0xff5050 ? 0.012 : 0.006);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.position.copy(from);
    mesh.lookAt(to);
    mesh.scale.set(w, w, dist);
    this.scene.add(mesh);
    this.items.push({ obj: mesh, life: 0.06, max: 0.06, kind: 'tracer' });

    // Destello en la punta
    const tipMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    const tip = new THREE.Sprite(tipMat);
    tip.position.copy(to);
    tip.scale.setScalar(0.08);
    this.scene.add(tip);
    this.items.push({ obj: tip, life: 0.06, max: 0.06, kind: 'sprite', size: 0.08 });
  }

  impact(point, color = 0xffd080, size = 0.2) {
    const mat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    const s = new THREE.Sprite(mat);
    s.position.copy(point);
    s.scale.setScalar(size * 0.5);
    this.scene.add(s);
    this.items.push({ obj: s, life: 0.16, max: 0.16, kind: 'sprite', size });

    const count = 8 + Math.floor(Math.random() * 7);
    const sparkColor = color === 0xff4040 ? 0xff5040 : 0xffb84d;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 3;
      this.sparks.emit({
        pos: point,
        vel: {
          x: Math.cos(a) * sp * (0.4 + Math.random() * 0.6),
          y: 1.0 + Math.random() * 3.0,
          z: Math.sin(a) * sp * (0.4 + Math.random() * 0.6),
        },
        color: sparkColor,
        size: 0.035,
        sizeEnd: 0,
        life: 0.25 + Math.random() * 0.25,
        gravity: 9.8,
        alphaStart: 1,
      });
    }
  }

  groundImpact(point) {
    for (let i = 0; i < 5; i++) {
      this.smoke.emit({
        pos: point,
        vel: { x: (Math.random() - 0.5) * 1.2, y: 0.6 + Math.random() * 0.9, z: (Math.random() - 0.5) * 1.2 },
        color: 0xb8a890,
        size: 0.1,
        sizeEnd: 0.4,
        life: 0.45 + Math.random() * 0.3,
        drag: 3,
        alphaStart: 0.4,
      });
    }
    for (let i = 0; i < 4; i++) {
      this.sparks.emit({
        pos: point,
        vel: { x: (Math.random() - 0.5) * 3, y: 1.5 + Math.random() * 2, z: (Math.random() - 0.5) * 3 },
        color: 0xffd080,
        size: 0.03,
        sizeEnd: 0,
        life: 0.25,
        gravity: 9.8,
      });
    }
  }

  explosion(pos, radius = 3.5, floorY = 0) {
    // Flash central
    const flashMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: 0xffcc70,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    const flash = new THREE.Sprite(flashMat);
    flash.position.copy(pos);
    flash.position.y += 0.2;
    this.scene.add(flash);
    this.items.push({ obj: flash, life: 0.35, max: 0.35, kind: 'expFlash', size: radius * 1.6 });

    // Luz temporal
    const light = new THREE.PointLight(0xff9030, 40, radius * 4);
    light.position.copy(pos);
    light.position.y += 0.4;
    this.scene.add(light);
    this.lights.push({ light, life: 0.4, max: 0.4, intensity: 40 });

    // Chispas rápidas
    for (let i = 0; i < 40; i++) {
      const th = Math.random() * Math.PI * 2;
      const sp = 6 + Math.random() * 6;
      this.sparks.emit({
        pos,
        vel: { x: Math.cos(th) * sp, y: 2 + Math.random() * 8, z: Math.sin(th) * sp },
        color: Math.random() < 0.5 ? 0xffe070 : 0xff7720,
        size: 0.08,
        sizeEnd: 0,
        life: 0.4 + Math.random() * 0.5,
        gravity: 9.8,
      });
    }

    // Fuego
    for (let i = 0; i < 25; i++) {
      const th = Math.random() * Math.PI * 2;
      const sp = Math.random() * 3.5;
      this.sparks.emit({
        pos: { x: pos.x + (Math.random() - 0.5) * 0.4, y: pos.y + 0.15, z: pos.z + (Math.random() - 0.5) * 0.4 },
        vel: { x: Math.cos(th) * sp, y: 1.5 + Math.random() * 3, z: Math.sin(th) * sp },
        color: Math.random() < 0.5 ? 0xffbb33 : 0xff3b10,
        size: 0.4,
        sizeEnd: 1.2,
        life: 0.3 + Math.random() * 0.3,
        drag: 3,
        alphaStart: 0.9,
      });
    }

    // Humo oscuro
    for (let i = 0; i < 20; i++) {
      const th = Math.random() * Math.PI * 2;
      const sp = Math.random() * 2.0;
      this.smoke.emit({
        pos: { x: pos.x + (Math.random() - 0.5) * 0.6, y: pos.y + 0.2, z: pos.z + (Math.random() - 0.5) * 0.6 },
        vel: { x: Math.cos(th) * sp, y: 1.0 + Math.random() * 1.2, z: Math.sin(th) * sp },
        color: 0x3a3a3a,
        size: 0.5,
        sizeEnd: 2.2,
        life: 1.2 + Math.random() * 1.0,
        drag: 1.2,
        alphaStart: 0.55,
      });
    }

    // Onda expansiva en el piso
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffaa44,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(pos.x, floorY + 0.03, pos.z);
    ring.scale.setScalar(0.1);
    this.scene.add(ring);
    this.items.push({ obj: ring, life: 0.35, max: 0.35, kind: 'ring', radius });

    // Marca de quemado
    const scorchMat = new THREE.MeshBasicMaterial({
      map: this.scorchTex,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const scorch = new THREE.Mesh(this.planeGeo, scorchMat);
    scorch.position.set(pos.x, floorY + 0.012, pos.z);
    scorch.scale.setScalar(radius * 1.15);
    this.scene.add(scorch);
    this.items.push({ obj: scorch, life: 6.0, max: 6.0, kind: 'scorch' });
  }

  spawnBeam(pos, color = 0x00e5ff) {
    const mat = new THREE.MeshBasicMaterial({
      map: this.beamTex,
      color,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const beam = new THREE.Mesh(this.beamGeo, mat);
    beam.position.copy(pos);
    beam.scale.set(0.05, 1, 0.05);
    this.scene.add(beam);
    this.items.push({ obj: beam, life: 0.8, max: 0.8, kind: 'beam' });

    const ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(pos.x, pos.y + 0.03, pos.z);
    this.scene.add(ring);
    this.items.push({ obj: ring, life: 0.65, max: 0.65, kind: 'ring', radius: 1.4 });

    for (let i = 0; i < 20; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.35;
      this.sparks.emit({
        pos: { x: pos.x + Math.cos(a) * r, y: pos.y + Math.random() * 0.4, z: pos.z + Math.sin(a) * r },
        vel: { x: (Math.random() - 0.5) * 0.4, y: 1.8 + Math.random() * 2.4, z: (Math.random() - 0.5) * 0.4 },
        color,
        size: 0.06,
        sizeEnd: 0,
        life: 0.5 + Math.random() * 0.35,
      });
    }
  }

  shell(worldPos, velocity, color = 0xc9a14a, floorY = 0) {
    if (this.shells.length >= 40) {
      const old = this.shells.shift();
      this.scene.remove(old.mesh);
      old.mesh.material.dispose();
    }
    const isShotgun = color === 0xcc2222;
    const mat = new THREE.MeshStandardMaterial({
      color,
      metalness: isShotgun ? 0.2 : 1.0,
      roughness: isShotgun ? 0.45 : 0.25,
    });
    const mesh = new THREE.Mesh(this.shellGeo, mat);
    mesh.position.copy(worldPos);
    mesh.scale.setScalar(isShotgun ? 1.5 : 1.0);
    this.scene.add(mesh);
    this.shells.push({
      mesh,
      vel: velocity.clone(),
      ang: new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20),
      floorY,
      bounced: false,
      life: 1.2,
    });
  }

  update(dt) {
    this.shake *= Math.pow(0.02, dt);
    if (this.shake < 0.001) this.shake = 0;

    this.sparks.update(dt);
    this.smoke.update(dt);

    for (let i = this.lights.length - 1; i >= 0; i--) {
      const l = this.lights[i];
      l.life -= dt;
      l.light.intensity = l.intensity * Math.max(0, l.life / l.max);
      if (l.life <= 0) {
        this.scene.remove(l.light);
        this.lights.splice(i, 1);
      }
    }

    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i];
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
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.shells.splice(i, 1);
      }
    }

    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      const k = Math.max(0, it.life / it.max);
      const t = 1 - k;

      if (it.kind === 'sprite') {
        it.obj.material.opacity = k;
        it.obj.scale.setScalar(it.size * (1.2 - k * 0.7));
      } else if (it.kind === 'tracer') {
        it.obj.material.opacity = k;
      } else if (it.kind === 'expFlash') {
        const grow = t < 0.3 ? t / 0.3 : 1;
        it.obj.scale.setScalar(it.size * grow);
        it.obj.material.opacity = t < 0.3 ? 1 : Math.max(0, 1 - (t - 0.3) / 0.7);
      } else if (it.kind === 'ring') {
        it.obj.scale.setScalar(0.1 + t * it.radius);
        it.obj.material.opacity = k * 0.85;
      } else if (it.kind === 'scorch') {
        it.obj.material.opacity = Math.min(0.6, k * 0.75);
      } else if (it.kind === 'beam') {
        const w = Math.sin(t * Math.PI);
        it.obj.scale.set(w, 1, w);
        it.obj.material.opacity = w * 0.85;
      }

      if (it.life <= 0) {
        this.scene.remove(it.obj);
        it.obj.material.dispose();
        this.items.splice(i, 1);
      }
    }
  }
}
