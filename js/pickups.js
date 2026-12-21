import * as THREE from 'three';
import { roundedBox, glowTexture, cachedGeo } from './gfx.js';
import { clonePropGLB } from './models.js';

let beamTex = null;
function getBeamTexture() {
  if (beamTex) return beamTex;
  const c = document.createElement('canvas');
  c.width = 32; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 128, 0, 0);
  grd.addColorStop(0, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 32, 128);
  beamTex = new THREE.CanvasTexture(c);
  return beamTex;
}

const oliveMat = new THREE.MeshPhysicalMaterial({
  color: 0x4b5a2a, metalness: 0.25, roughness: 0.45, clearcoat: 0.25,
});
const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, metalness: 0.85, roughness: 0.3 });
const whiteMat = new THREE.MeshPhysicalMaterial({
  color: 0xf0f4f8, metalness: 0.05, roughness: 0.35, clearcoat: 0.4,
});
const redCrossMat = new THREE.MeshStandardMaterial({
  color: 0xff2d2d, emissive: 0xff1a1a, emissiveIntensity: 0.7, roughness: 0.4,
});

/** Construye el modelo 3D de una granada (usa GLB de Blender según tipo, o fallback procedural). */
export function buildGrenadeModel(type = 'frag') {
  const propKey = ['frag', 'flash', 'ice', 'fire'].includes(type) ? `grenade_${type}` : 'grenade_frag';
  const glb = clonePropGLB(propKey);
  if (glb) {
    glb.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return glb;
  }
  const g = new THREE.Group();

  const body = new THREE.Mesh(cachedGeo('gBody', () => new THREE.SphereGeometry(0.068, 16, 12)), oliveMat);
  body.scale.set(0.9, 1.15, 0.9);
  body.castShadow = true;
  g.add(body);

  // Anillos de fragmentación
  for (const y of [-0.028, 0, 0.028]) {
    const r = y === 0 ? 0.062 : 0.056;
    const ring = new THREE.Mesh(cachedGeo('gRing' + r, () => new THREE.TorusGeometry(r, 0.004, 6, 16)), oliveMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    g.add(ring);
  }

  // Cuello metálico
  const neck = new THREE.Mesh(cachedGeo('gNeck', () => new THREE.CylinderGeometry(0.022, 0.025, 0.032, 12)), steelMat);
  neck.position.y = 0.085;
  neck.castShadow = true;
  g.add(neck);

  // Palanca
  const lever = new THREE.Mesh(roundedBox(0.016, 0.085, 0.012, 0.002), steelMat);
  lever.position.set(0.035, 0.052, 0);
  lever.rotation.z = -0.22;
  g.add(lever);

  // Anilla
  const pin = new THREE.Mesh(cachedGeo('gPin', () => new THREE.TorusGeometry(0.018, 0.003, 6, 14)), steelMat);
  pin.position.set(-0.026, 0.092, 0);
  pin.rotation.y = Math.PI / 2;
  g.add(pin);

  return g;
}

function buildMedkitModel() {
  const glb = clonePropGLB('medkit');
  if (glb) {
    glb.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return glb;
  }
  const g = new THREE.Group();
  const box = new THREE.Mesh(roundedBox(0.28, 0.18, 0.14, 0.02), whiteMat);
  box.castShadow = true;
  g.add(box);

  // Cruz roja en ambas caras
  for (const sz of [-0.072, 0.072]) {
    const h = new THREE.Mesh(cachedGeo('mkH', () => new THREE.BoxGeometry(0.11, 0.032, 0.008)), redCrossMat);
    h.position.z = sz;
    g.add(h);
    const v = new THREE.Mesh(cachedGeo('mkV', () => new THREE.BoxGeometry(0.032, 0.11, 0.008)), redCrossMat);
    v.position.z = sz;
    g.add(v);
  }

  // Manija superior
  const handle = new THREE.Mesh(roundedBox(0.1, 0.025, 0.025, 0.005), steelMat);
  handle.position.y = 0.105;
  g.add(handle);
  return g;
}

export class Pickup {
  constructor(scene, pos, kind = 'grenade') {
    this.scene = scene;
    this.kind = kind;
    this.floorY = pos.y;
    this.alive = true;
    this.removed = false;
    this.collecting = false;
    this.collectT = 0;
    this.collectFrom = new THREE.Vector3();
    this.life = 25;
    this.phase = Math.random() * Math.PI * 2;

    const color = kind === 'grenade' ? 0xff7a2a : 0x36d26b;
    const root = new THREE.Group();
    root.position.copy(pos);
    this.root = root;

    this.model = kind === 'grenade' ? buildGrenadeModel() : buildMedkitModel();
    this.model.position.y = 0.22;
    if (kind === 'grenade') {
      this.model.scale.setScalar(1.35);
      // Franja de color para distinguir el tipo de granada en el piso
      this.typeMat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
      const stripe = new THREE.Mesh(cachedGeo('gStripe', () => new THREE.TorusGeometry(0.064, 0.006, 6, 18).rotateX(Math.PI / 2)), this.typeMat);
      this.model.add(stripe);
    }
    root.add(this.model);

    // Baliza vertical aditiva
    const beamGeo = cachedGeo('pkBeam', () => new THREE.CylinderGeometry(0.18, 0.18, 1.4, 18, 1, true).translate(0, 0.7, 0));
    this.beamMat = new THREE.MeshBasicMaterial({
      map: getBeamTexture(),
      color,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.beam = new THREE.Mesh(beamGeo, this.beamMat);
    root.add(this.beam);

    // Anillo pulsante en el piso
    const ringGeo = cachedGeo('pkRing', () => new THREE.RingGeometry(0.24, 0.3, 32).rotateX(-Math.PI / 2));
    this.ringMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.ring = new THREE.Mesh(ringGeo, this.ringMat);
    this.ring.position.y = 0.015;
    root.add(this.ring);

    // Halo aditivo
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture('255,255,255'),
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.5,
    }));
    this.halo.position.y = 0.24;
    this.halo.scale.setScalar(0.65);
    root.add(this.halo);

    // Hitbox invisible para raycaster (mirar para agarrar / disparar)
    this.hitMesh = new THREE.Mesh(
      cachedGeo('pkHit', () => new THREE.SphereGeometry(0.35, 10, 8)),
      new THREE.MeshBasicMaterial({ opacity: 0, transparent: true, depthWrite: false })
    );
    this.hitMesh.position.y = 0.26;
    this.hitMesh.userData = { pickup: this };
    root.add(this.hitMesh);

    scene.add(root);
  }

  setGrenadeType(type) {
    const colors = { frag: 0xff7a2a, flash: 0xf2f6ff, ice: 0x6fd6ff, fire: 0xff4510 };
    const c = colors[type] || 0xff7a2a;
    this.beamMat.color.setHex(c);
    this.ringMat.color.setHex(c);
    this.halo.material.color.setHex(c);
    if (this.typeMat) this.typeMat.color.setHex(c);
    if (this.kind === 'grenade') {
      const next = clonePropGLB(`grenade_${type}`);
      if (next) {
        const y = this.model.position.y;
        const ry = this.model.rotation.y;
        this.root.remove(this.model);
        next.position.y = y;
        next.rotation.y = ry;
        next.scale.setScalar(1.35);
        next.traverse(o => { if (o.isMesh) o.castShadow = true; });
        this.model = next;
        this.root.add(next);
      }
    }
  }

  collect() {
    if (!this.alive || this.collecting) return;
    this.alive = false;
    this.collecting = true;
    this.collectT = 0;
    this.collectFrom.copy(this.root.position);
    this.beam.visible = false;
    this.ring.visible = false;
    this.hitMesh.visible = false;
  }

  update(dt, cameraPos) {
    if (this.removed) return;

    if (this.collecting) {
      this.collectT += dt;
      const k = Math.min(1, this.collectT / 0.25);
      this.root.position.lerpVectors(this.collectFrom, cameraPos, k);
      this.root.position.y -= k * 0.15;
      this.model.scale.setScalar((this.kind === 'grenade' ? 1.35 : 1) * Math.max(0.01, 1 - k));
      if (k >= 1) this.dispose();
      return;
    }

    this.life -= dt;
    if (this.life <= 0) { this.dispose(); return; }

    this.phase += dt;
    this.model.position.y = 0.22 + Math.sin(this.phase * 2.4) * 0.05;
    this.model.rotation.y += dt * 1.5;

    const pulse = 0.9 + 0.18 * Math.sin(this.phase * 4);
    this.ring.scale.setScalar(pulse);

    // Parpadeo en los últimos 5 s
    if (this.life < 5) {
      const vis = Math.sin(this.life * 16) > 0;
      this.model.visible = vis;
      this.beamMat.opacity = vis ? 0.45 : 0.1;
    }
  }

  dispose() {
    if (this.removed) return;
    this.removed = true;
    this.alive = false;
    this.scene.remove(this.root);
    this.root.traverse(o => {
      if (o.isMesh && o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    });
    this.beamMat.dispose();
    this.ringMat.dispose();
    this.halo.material.dispose();
    this.hitMesh.material.dispose();
    this.typeMat?.dispose();
  }
}
