import * as THREE from 'three';
import { roundedBox, createEnvTexture, setupRenderer } from './gfx.js';

export const WEAPONS = {
  pistola: {
    name: 'Pistola', desc: 'Precisa',
    damage: { body: 34, head: 100 },
    fireDelay: 0.26, auto: false, mag: 12, reload: 1.1,
    pellets: 1, spread: 0.003, recoil: 0.05, sound: 'pistol',
  },
  rifle: {
    name: 'Rifle', desc: 'Automático',
    damage: { body: 20, head: 60 },
    fireDelay: 0.1, auto: true, mag: 30, reload: 1.8,
    pellets: 1, spread: 0.014, recoil: 0.03, sound: 'rifle',
  },
  escopeta: {
    name: 'Escopeta', desc: 'Corta distancia',
    damage: { body: 15, head: 32 },
    fireDelay: 0.75, auto: false, mag: 6, reload: 2.2,
    pellets: 8, spread: 0.07, recoil: 0.13, sound: 'shotgun',
  },
};

const metal = () => new THREE.MeshPhysicalMaterial({ color: 0x262b33, metalness: 0.9, roughness: 0.3, clearcoat: 0.3, fog: false });
const darkMetal = () => new THREE.MeshPhysicalMaterial({ color: 0x15181d, metalness: 0.85, roughness: 0.4, clearcoat: 0.2, fog: false });
const polymer = () => new THREE.MeshStandardMaterial({ color: 0x2c3036, metalness: 0.08, roughness: 0.75, fog: false });
const wood = () => new THREE.MeshPhysicalMaterial({ color: 0x7a4a26, metalness: 0.0, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.3, fog: false });
const accent = () => new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.3, roughness: 0.4, emissive: 0x331000, fog: false });
const greenDot = () => new THREE.MeshBasicMaterial({ color: 0x4cff88, toneMapped: false, fog: false });
const redDotMat = () => new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false, fog: false });
const brassMat = () => new THREE.MeshStandardMaterial({ color: 0xd4a64a, metalness: 0.9, roughness: 0.25, fog: false });
const shellRedMat = () => new THREE.MeshStandardMaterial({ color: 0xcc2222, metalness: 0.15, roughness: 0.45, fog: false });

function rbox(w, h, d, mat, x = 0, y = 0, z = 0, r = 0.004) {
  const m = new THREE.Mesh(roundedBox(w, h, d, r), mat);
  m.position.set(x, y, z);
  return m;
}

function tube(r, len, mat, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

function addGlovedHand(g, gx, gy, gz, rotX = -0.25) {
  const glove = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.85, metalness: 0.05, fog: false });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x3b4a3a, roughness: 0.9, metalness: 0.02, fog: false });

  const hand = new THREE.Group();
  hand.position.set(gx, gy, gz);
  hand.rotation.x = rotX;

  // Palma
  hand.add(rbox(0.044, 0.068, 0.058, glove, 0, 0, 0.004, 0.008));
  // 4 dedos envueltos
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.026, 3, 6), glove);
    f.rotation.z = Math.PI / 2;
    f.position.set(-0.004, 0.022 - i * 0.015, -0.026);
    hand.add(f);
  }
  // Manga hacia atrás y abajo
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.24, 12), sleeve);
  arm.rotation.x = Math.PI / 2.6;
  arm.position.set(0.01, -0.075, 0.11);
  hand.add(arm);

  g.add(hand);
}

/**
 * Construye el modelo 3D del arma.
 * El arma apunta hacia -Z. Devuelve { group, muzzle, slide, pump, ejectPort }.
 */
export function buildWeaponModel(id, withHand = true) {
  const g = new THREE.Group();
  const muzzle = new THREE.Object3D();
  const ejectPort = new THREE.Object3D();
  let slide = null;
  let pump = null;

  if (id === 'pistola') {
    const m = metal(), p = polymer(), d = darkMetal(), ac = accent(), gd = greenDot();
    // Corredera animada
    slide = new THREE.Group();
    slide.position.set(0, 0.02, -0.02);
    slide.add(rbox(0.032, 0.034, 0.19, m, 0, 0, 0, 0.004));
    for (let i = 0; i < 5; i++) {
      slide.add(rbox(0.035, 0.022, 0.004, d, 0, 0, 0.045 + i * 0.01, 0.001));
    }
    // Miras con puntos verdes emisivos
    slide.add(rbox(0.008, 0.008, 0.01, d, 0, 0.021, -0.08, 0.001));
    slide.add(new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.003), gd)).position.set(0, 0.023, -0.076);
    slide.add(rbox(0.016, 0.007, 0.008, d, 0, 0.02, 0.082, 0.001));
    slide.add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.003), gd)).position.set(-0.005, 0.022, 0.086);
    slide.add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.003), gd)).position.set(0.005, 0.022, 0.086);
    g.add(slide);

    g.add(rbox(0.028, 0.022, 0.17, p, 0, -0.006, -0.01, 0.004));
    const grip = rbox(0.03, 0.11, 0.045, p, 0, -0.06, 0.05, 0.005);
    grip.rotation.x = -0.25; g.add(grip);
    // Base de cargador
    const magBase = rbox(0.033, 0.012, 0.048, d, 0, -0.115, 0.064, 0.003);
    magBase.rotation.x = -0.25; g.add(magBase);
    // Guardamonte + gatillo
    g.add(rbox(0.006, 0.03, 0.038, d, 0, -0.03, 0.005, 0.001));
    const trig = rbox(0.005, 0.018, 0.006, m, 0, -0.024, 0.01, 0.001);
    trig.rotation.x = 0.35; g.add(trig);
    g.add(tube(0.008, 0.022, d, 0, 0.02, -0.12));
    g.add(rbox(0.034, 0.004, 0.055, ac, 0, 0.0, -0.05, 0.001));

    muzzle.position.set(0, 0.02, -0.138);
    ejectPort.position.set(0.02, 0.028, -0.01);
    if (withHand) addGlovedHand(g, 0, -0.058, 0.052, -0.25);
  } else if (id === 'rifle') {
    const m = metal(), p = polymer(), d = darkMetal(), ac = accent();
    g.add(rbox(0.04, 0.06, 0.28, m, 0, 0.0, -0.05, 0.005));
    g.add(rbox(0.044, 0.05, 0.21, p, 0, -0.005, -0.27, 0.005));
    // Riel superior con muescas
    for (let i = 0; i < 10; i++) {
      g.add(rbox(0.022, 0.006, 0.012, d, 0, 0.033, -0.16 - i * 0.02, 0.001));
    }
    // Mira Red Dot + lente azulada + punto rojo
    g.add(rbox(0.026, 0.018, 0.065, d, 0, 0.04, -0.05, 0.003));
    const opticBody = tube(0.02, 0.075, d, 0, 0.065, -0.05);
    g.add(opticBody);
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x3377aa, transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.1, clearcoat: 1.0, fog: false,
    });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.003, 16), lensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.065, -0.05);
    g.add(lens);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.0025, 8, 8), redDotMat())).position.set(0, 0.065, -0.05);

    // Cañón + freno de boca con ranuras
    g.add(tube(0.011, 0.22, d, 0, 0.005, -0.45));
    g.add(tube(0.017, 0.055, d, 0, 0.005, -0.57));
    for (let i = 0; i < 2; i++) {
      g.add(rbox(0.036, 0.008, 0.008, m, 0, 0.005, -0.56 - i * 0.016, 0.001));
    }
    // Manija de carga
    g.add(rbox(0.032, 0.01, 0.016, d, 0.022, 0.018, -0.02, 0.002));
    // Empuñadura frontal
    g.add(rbox(0.026, 0.065, 0.032, p, 0, -0.055, -0.28, 0.004));
    // Cargador con nervaduras
    const mag = rbox(0.028, 0.13, 0.052, d, 0, -0.09, -0.08, 0.004);
    mag.rotation.x = 0.2; g.add(mag);
    for (let i = 0; i < 3; i++) {
      const rib = rbox(0.031, 0.008, 0.05, m, 0, -0.065 - i * 0.025, -0.075 - i * 0.005, 0.001);
      rib.rotation.x = 0.2; g.add(rib);
    }
    const grip = rbox(0.03, 0.09, 0.04, p, 0, -0.07, 0.06, 0.005);
    grip.rotation.x = -0.3; g.add(grip);
    g.add(rbox(0.035, 0.072, 0.2, p, 0, -0.02, 0.19, 0.006));
    g.add(rbox(0.046, 0.004, 0.12, ac, 0, 0.022, -0.27, 0.001));

    muzzle.position.set(0, 0.005, -0.605);
    ejectPort.position.set(0.025, 0.012, -0.06);
    if (withHand) addGlovedHand(g, 0, -0.065, 0.062, -0.3);
  } else {
    const m = metal(), w = wood(), d = darkMetal(), ac = accent();
    g.add(rbox(0.046, 0.062, 0.22, m, 0, 0, -0.02, 0.005));
    g.add(tube(0.016, 0.5, d, 0, 0.012, -0.36));
    g.add(tube(0.013, 0.42, d, 0, -0.02, -0.32));
    // Mira de bola
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.005, 8, 8), brassMat())).position.set(0, 0.031, -0.59);

    // Corredera (pump) animada con estrías
    pump = new THREE.Group();
    pump.position.set(0, -0.02, -0.3);
    pump.add(tube(0.025, 0.15, w, 0, 0, 0, 12));
    for (let i = 0; i < 4; i++) {
      pump.add(tube(0.0265, 0.008, d, 0, 0, -0.045 + i * 0.03, 12));
    }
    g.add(pump);

    // Cartuchos en el costado
    for (let i = 0; i < 4; i++) {
      const shellZ = -0.06 + i * 0.026;
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.042, 10), shellRedMat());
      sh.position.set(0.028, 0.004, shellZ);
      g.add(sh);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 10), brassMat());
      base.position.set(0.028, -0.015, shellZ);
      g.add(base);
    }

    g.add(rbox(0.04, 0.08, 0.26, w, 0, -0.035, 0.2, 0.006));
    const grip = rbox(0.032, 0.08, 0.04, w, 0, -0.06, 0.07, 0.005);
    grip.rotation.x = -0.4; g.add(grip);
    g.add(rbox(0.05, 0.004, 0.06, ac, 0, 0.032, -0.05, 0.001));

    muzzle.position.set(0, 0.012, -0.62);
    ejectPort.position.set(0.026, 0.01, -0.03);
    if (withHand) addGlovedHand(g, 0, -0.058, 0.072, -0.4);
  }

  g.add(muzzle);
  g.add(ejectPort);
  g.traverse(o => {
    if (o.isMesh) {
      o.renderOrder = 10;
      o.castShadow = false;
    }
  });
  return { group: g, muzzle, slide, pump, ejectPort };
}

/** Dibuja una miniatura de cada arma para el menú. */
export function renderWeaponPreviews(canvases) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setupRenderer(r);
  const w = 160, h = 80;
  r.setSize(w, h, false);
  const scene = new THREE.Scene();
  const envTex = createEnvTexture(r);
  scene.environment = envTex;
  scene.environmentIntensity = 1.0;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 1.4));
  const dl = new THREE.DirectionalLight(0xffffff, 2.5);
  dl.position.set(0.5, 2, 3);
  scene.add(dl);
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.01, 10);

  for (const [id, canvas] of Object.entries(canvases)) {
    const { group } = buildWeaponModel(id, false);
    group.rotation.y = Math.PI / 2;
    const bbox = new THREE.Box3().setFromObject(group);
    const size = bbox.getSize(new THREE.Vector3());
    const center = bbox.getCenter(new THREE.Vector3());
    group.position.sub(center);
    scene.add(group);
    cam.position.set(0, 0.03, Math.max(size.x, size.y * 2) * 1.2);
    cam.lookAt(0, 0, 0);
    r.render(scene, cam);
    canvas.width = r.domElement.width; canvas.height = r.domElement.height;
    canvas.getContext('2d').drawImage(r.domElement, 0, 0);
    scene.remove(group);
  }
  envTex.dispose();
  r.dispose();
}
