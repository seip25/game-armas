import * as THREE from 'three';
import { roundedBox, createEnvTexture, setupRenderer, surfaceTex, latheGeo, applyRim, glowTexture } from './gfx.js';
import { cloneWeaponGLB, clonePropGLB } from './models.js';

/**
 * slot: 'primary' (arma principal) o 'secondary' (secundaria, se cambia con el botón ⇄).
 * dual: dispara alternando dos armas. scope: tiene mira con zoom.
 */
export const WEAPONS = {
  rifle: {
    name: 'Rifle', desc: 'Automático', slot: 'primary',
    damage: { body: 20, head: 60 },
    fireDelay: 0.1, auto: true, mag: 30, reload: 1.8,
    pellets: 1, spread: 0.014, recoil: 0.03, sound: 'rifle',
  },
  escopeta: {
    name: 'Escopeta', desc: 'Corta distancia', slot: 'primary',
    damage: { body: 15, head: 32 },
    fireDelay: 0.75, auto: false, mag: 6, reload: 2.2,
    pellets: 8, spread: 0.07, recoil: 0.13, sound: 'shotgun',
  },
  francotirador: {
    name: 'Francotirador', desc: 'Mira con zoom', slot: 'primary',
    damage: { body: 85, head: 250 },
    fireDelay: 1.1, auto: false, mag: 5, reload: 2.4,
    pellets: 1, spread: 0.0005, recoil: 0.16, sound: 'sniper', scope: true, pierce: 2,
  },
  subfusil: {
    name: 'Subfusil', desc: 'Muy rápido', slot: 'primary',
    damage: { body: 13, head: 38 },
    fireDelay: 0.065, auto: true, mag: 40, reload: 1.6,
    pellets: 1, spread: 0.022, recoil: 0.018, sound: 'smg',
  },
  pistola: {
    name: 'Pistola', desc: 'Precisa', slot: 'secondary',
    damage: { body: 34, head: 100 },
    fireDelay: 0.26, auto: false, mag: 12, reload: 1.1,
    pellets: 1, spread: 0.003, recoil: 0.05, sound: 'pistol',
  },
  revolver: {
    name: 'Revólver', desc: 'Mucho daño', slot: 'secondary',
    damage: { body: 58, head: 160 },
    fireDelay: 0.55, auto: false, mag: 6, reload: 2.0,
    pellets: 1, spread: 0.002, recoil: 0.11, sound: 'revolver',
  },
  dobles: {
    name: 'Doble pistola', desc: 'Una en cada mano', slot: 'secondary',
    damage: { body: 24, head: 75 },
    fireDelay: 0.13, auto: false, mag: 24, reload: 1.9,
    pellets: 1, spread: 0.012, recoil: 0.035, sound: 'pistol', dual: true,
  },
};

export const PRIMARY_IDS = Object.keys(WEAPONS).filter(id => WEAPONS[id].slot === 'primary');
export const SECONDARY_IDS = Object.keys(WEAPONS).filter(id => WEAPONS[id].slot === 'secondary');

let MATS = null;
function mats() {
  if (MATS) return MATS;
  const brush = surfaceTex('brushedMetal', 2, 1);
  const stipple = surfaceTex('stippledPolymer', 3, 3);
  const wg = surfaceTex('woodGrain', 1, 2);
  const cloth = surfaceTex('clothWeave', 3, 3);

  MATS = {
    metal: applyRim(new THREE.MeshPhysicalMaterial({
      color: 0x323944, metalness: 0.9, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.25,
      bumpMap: brush, bumpScale: 0.0018, roughnessMap: brush, fog: false,
    }), 0x88bbee, 0.25, 3.0),
    darkMetal: applyRim(new THREE.MeshPhysicalMaterial({
      color: 0x171b21, metalness: 0.85, roughness: 0.42, clearcoat: 0.2,
      bumpMap: brush, bumpScale: 0.0014, fog: false,
    }), 0x7799bb, 0.2, 3.2),
    silverMetal: applyRim(new THREE.MeshPhysicalMaterial({
      color: 0x9aa4b2, metalness: 0.95, roughness: 0.22, clearcoat: 0.45, clearcoatRoughness: 0.2,
      bumpMap: brush, bumpScale: 0.0012, fog: false,
    }), 0xffffff, 0.2, 3.0),
    bronzeMetal: new THREE.MeshPhysicalMaterial({
      color: 0x5c4734, metalness: 0.85, roughness: 0.35, clearcoat: 0.2,
      bumpMap: brush, bumpScale: 0.0012, fog: false,
    }),
    polymer: applyRim(new THREE.MeshStandardMaterial({
      color: 0x262a30, metalness: 0.08, roughness: 0.78,
      bumpMap: stipple, bumpScale: 0.0025, fog: false,
    }), 0x667788, 0.18, 3.2),
    rubber: new THREE.MeshStandardMaterial({ color: 0x141619, metalness: 0.02, roughness: 0.92, fog: false }),
    wood: new THREE.MeshPhysicalMaterial({
      map: wg.map, bumpMap: wg.bump, bumpScale: 0.002,
      metalness: 0.0, roughness: 0.48, clearcoat: 0.45, clearcoatRoughness: 0.3, fog: false,
    }),
    accent: new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.35, roughness: 0.38, emissive: 0x331000, fog: false }),
    cyanAccent: new THREE.MeshStandardMaterial({ color: 0x28c8ff, metalness: 0.35, roughness: 0.38, emissive: 0x062535, fog: false }),
    greenDot: new THREE.MeshBasicMaterial({ color: 0x4cff88, toneMapped: false, fog: false }),
    redDot: new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false, fog: false }),
    cyanLed: new THREE.MeshBasicMaterial({ color: 0x40e8ff, toneMapped: false, fog: false }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd4a64a, metalness: 0.92, roughness: 0.22, fog: false }),
    shellRed: new THREE.MeshStandardMaterial({ color: 0xcc2222, metalness: 0.15, roughness: 0.42, fog: false }),
    lensBlue: new THREE.MeshPhysicalMaterial({
      color: 0x3388cc, transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.1, clearcoat: 1.0, fog: false,
    }),
    lensGreen: new THREE.MeshPhysicalMaterial({
      color: 0x2a9a78, transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.15, clearcoat: 1.0, fog: false,
    }),
    glove: new THREE.MeshStandardMaterial({
      color: 0x25282c, roughness: 0.85, metalness: 0.05, bumpMap: stipple, bumpScale: 0.002, fog: false,
    }),
    knuckle: new THREE.MeshPhysicalMaterial({
      color: 0x181a1e, roughness: 0.35, metalness: 0.4, clearcoat: 0.5, fog: false,
    }),
    sleeve: new THREE.MeshStandardMaterial({
      color: 0x364435, roughness: 0.9, metalness: 0.02, bumpMap: cloth, bumpScale: 0.0025, fog: false,
    }),
  };
  return MATS;
}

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

function fiberGlow(parent, color, x, y, z, size = 0.013) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('255,255,255'),
    color,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity: 0.75,
  }));
  s.position.set(x, y, z);
  s.scale.setScalar(size);
  parent.add(s);
}

/** Mano enguantada táctica (usa el modelo 3D de Blender si ya cargó, o fallback procedural). */
function addGlovedHand(g, gx, gy, gz, rotX = -0.25, mirror = false) {
  const glb = clonePropGLB('hand_right');
  if (glb) {
    const hand = new THREE.Group();
    hand.position.set(gx, gy, gz);
    hand.rotation.x = rotX;
    if (mirror) hand.scale.x = -1;
    hand.add(glb);
    hand.traverse(o => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = false; } });
    g.add(hand);
    return;
  }
  const M = mats();
  const sgn = mirror ? -1 : 1;

  const hand = new THREE.Group();
  hand.position.set(gx, gy, gz);
  hand.rotation.x = rotX;

  // Palma ergonómica y placa protectora de nudillos
  hand.add(rbox(0.046, 0.068, 0.056, M.glove, 0, 0, 0.004, 0.009));
  hand.add(rbox(0.048, 0.022, 0.02, M.knuckle, 0, 0.022, -0.014, 0.004));

  // Dedo índice extendido hacia el gatillo
  const idxBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.0068, 0.026, 4, 8), M.glove);
  idxBase.rotation.set(Math.PI / 2.2, 0, 0);
  idxBase.position.set(0.012 * sgn, 0.026, -0.032);
  hand.add(idxBase);

  // 3 dedos inferiores envueltos en la empuñadura
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.028, 4, 8), M.glove);
    f.rotation.z = Math.PI / 2;
    f.position.set(-0.004 * sgn, 0.006 - i * 0.015, -0.026);
    hand.add(f);
  }

  // Pulgar articulado abrazando el lado interno
  const thumb1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0075, 0.022, 4, 8), M.glove);
  thumb1.rotation.set(0.7, 0, 0.45 * sgn);
  thumb1.position.set(-0.024 * sgn, 0.022, -0.012);
  hand.add(thumb1);

  // Muñequera táctica con reloj / sensor LED cian
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.032, 12), M.rubber);
  cuff.rotation.x = Math.PI / 2.6;
  cuff.position.set(0.008 * sgn, -0.032, 0.038);
  hand.add(cuff);
  hand.add(rbox(0.016, 0.012, 0.022, M.darkMetal, -0.024 * sgn, -0.015, 0.038, 0.002));
  hand.add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.006, 0.012), M.cyanLed)).position.set(-0.032 * sgn, -0.015, 0.038);

  // Manga con borde doblado
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.044, 0.24, 14), M.sleeve);
  arm.rotation.x = Math.PI / 2.6;
  arm.position.set(0.012 * sgn, -0.078, 0.115);
  hand.add(arm);

  g.add(hand);
}

/** Mano izquierda de soporte para armas largas (usa modelo 3D de Blender o fallback). */
function addSupportHand(parent, x, y, z) {
  const glb = clonePropGLB('hand_support');
  if (glb) {
    const hand = new THREE.Group();
    hand.position.set(x, y, z);
    hand.add(glb);
    hand.traverse(o => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = false; } });
    parent.add(hand);
    return;
  }
  const M = mats();
  const hand = new THREE.Group();
  hand.position.set(x, y, z);

  hand.add(rbox(0.048, 0.036, 0.068, M.glove, 0, -0.014, 0, 0.008));
  hand.add(rbox(0.05, 0.016, 0.02, M.knuckle, -0.005, -0.024, -0.012, 0.004));
  // Dedos abrazando desde abajo hacia la derecha
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.026, 4, 8), M.glove);
    f.rotation.z = 0.2;
    f.position.set(0.024, 0.004, -0.022 + i * 0.015);
    hand.add(f);
  }
  // Antebrazo izquierdo extendido hacia atrás-abajo-izquierda
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.042, 0.26, 12), M.sleeve);
  arm.rotation.set(Math.PI / 2.4, 0, -0.35);
  arm.position.set(-0.075, -0.095, 0.11);
  hand.add(arm);

  parent.add(hand);
}

/** Mini display holográfico de balas montado en la parte trasera del arma. */
function attachAmmoDisplay(parent, x, y, z, tiltX = -0.25) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const bezel = rbox(0.024, 0.014, 0.004, mats().darkMetal, x, y, z, 0.0015);
  bezel.rotation.x = tiltX;
  parent.add(bezel);
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.020, 0.010), screenMat);
  screen.position.set(0, 0, 0.0024);
  bezel.add(screen);

  let lastKey = '';
  const update = (ammo, mag, reloading) => {
    const txt = reloading ? 'REL' : String(ammo).padStart(2, '0');
    const ratio = mag > 0 ? ammo / mag : 0;
    const col = reloading ? '#ffaa30' : ratio <= 0.25 ? '#ff3838' : ratio <= 0.5 ? '#ffd23f' : '#38f2ff';
    const key = txt + col;
    if (key === lastKey) return;
    lastKey = key;
    ctx.fillStyle = '#050a12';
    ctx.fillRect(0, 0, 64, 32);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 60, 28);
    ctx.fillStyle = col;
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 32, 17);
    tex.needsUpdate = true;
  };
  update(12, 12, false);
  return { update, dispose: () => { tex.dispose(); screenMat.dispose(); screen.geometry.dispose(); } };
}

/** Posiciones de manos tácticas, display de balas y brillos de mira para los modelos GLB exportados desde Blender. */
const GLB_HAND_SPEC = {
  pistola:       { main: [0, -0.058, 0.052, -0.25], display: [0, 0.020, 0.080, -0.12], glows: [[0x4cff88, 0, 0.023, -0.075, 0.012, 'slide']] },
  revolver:      { main: [0, -0.055, 0.062, -0.35], glows: [[0xff6620, 0, 0.043, -0.188, 0.012, 'root']] },
  subfusil:      { main: [0, -0.068, 0.022, -0.22], support: [-0.008, -0.026, -0.155], display: [0, 0.036, 0.092, -0.18], parallaxDot: [0, 0.062, -0.045], glows: [[0xff2a2a, 0, 0.062, -0.02, 0.011, 'root']] },
  rifle:         { main: [0, -0.076, 0.032, -0.28], support: [-0.008, -0.024, -0.23], display: [0, 0.040, 0.072, -0.18], parallaxDot: [0, 0.073, -0.085], glows: [[0xff2a2a, 0, 0.073, -0.04, 0.012, 'root'], [0x4cff88, 0, 0.058, -0.452, 0.01, 'root']] },
  escopeta:      { main: [0, -0.058, 0.072, -0.40], supportPump: [-0.006, -0.016, 0.0], glows: [[0xffaa30, 0, 0.039, -0.598, 0.012, 'root']] },
  francotirador: { main: [0, -0.068, 0.042, -0.30], support: [-0.008, -0.022, -0.24], display: [0.026, 0.032, 0.048, -0.12], glows: [[0x40e8ff, 0, 0.088, -0.02, 0.01, 'root']] },
};

/**
 * Construye el modelo 3D del arma (usa el modelo GLB de Blender si ya cargó, o fallback procedural).
 * El arma apunta hacia -Z.
 */
export function buildWeaponModel(id, withHand = true, skinKey = 'tactico', dualLeft = false) {
  const M = mats();
  const g = new THREE.Group();

  if (id === 'dobles') {
    const right = buildWeaponModel('pistola', withHand, skinKey, false);
    const left = buildWeaponModel('pistola', false, skinKey, true);
    if (withHand) addGlovedHand(left.group, 0, -0.058, 0.052, -0.25, true);

    right.group.position.set(0.04, 0, 0);
    left.group.position.set(-0.46, 0.005, 0.01);
    left.group.rotation.y = -0.12;
    g.add(right.group, left.group);
    g.traverse(o => { if (o.isMesh) { o.renderOrder = 10; o.castShadow = false; } });
    return {
      group: g, muzzle: right.muzzle, slide: right.slide, pump: null, ejectPort: right.ejectPort,
      muzzle2: left.muzzle, slide2: left.slide, ejectPort2: left.ejectPort,
      hammer: right.hammer, hammer2: left.hammer, ammoDisplay: right.ammoDisplay || null,
    };
  }

  const glb = cloneWeaponGLB(id, skinKey, dualLeft);
  if (glb) {
    g.add(glb.group);
    const spec = GLB_HAND_SPEC[id];
    let ammoDisplay = null;
    if (spec) {
      if (withHand && spec.main) {
        const [hx, hy, hz, rx] = spec.main;
        addGlovedHand(g, hx, hy, hz, rx, dualLeft);
      }
      if (withHand && spec.support) {
        const [sx, sy, sz] = spec.support;
        addSupportHand(g, sx, sy, sz);
      }
      if (withHand && spec.supportPump && glb.pump) {
        const [sx, sy, sz] = spec.supportPump;
        addSupportHand(glb.pump, sx, sy, sz);
      }
      if (withHand && !dualLeft && spec.display) {
        const [dx, dy, dz, rx] = spec.display;
        ammoDisplay = attachAmmoDisplay(glb.group, dx, dy, dz, rx);
      }
      if (withHand && spec.parallaxDot) {
        const [px, py, pz] = spec.parallaxDot;
        fiberGlow(glb.group, 0xff2828, px, py, pz, 0.007);
      }
      if (spec.glows) {
        for (const [col, gx, gy, gz, sz, target] of spec.glows) {
          const parent = target === 'slide' && glb.slide ? glb.slide : glb.group;
          fiberGlow(parent, col, gx, gy, gz, sz);
        }
      }
    }
    g.traverse(o => {
      if (o.isMesh) {
        o.renderOrder = 10;
        o.castShadow = false;
      }
    });
    return {
      group: g,
      muzzle: glb.muzzle,
      slide: glb.slide,
      pump: glb.pump,
      ejectPort: glb.ejectPort,
      bolt: glb.bolt,
      hammer: glb.hammer,
      ammoDisplay,
    };
  }

  const muzzle = new THREE.Object3D();
  const ejectPort = new THREE.Object3D();
  let slide = null;
  let pump = null;
  let bolt = null;
  let hammer = null;

  if (id === 'pistola') {
    // Corredera bitono titanio cepillado
    slide = new THREE.Group();
    slide.position.set(0, 0.02, -0.02);
    slide.add(rbox(0.032, 0.034, 0.192, M.metal, 0, 0, 0, 0.004));
    // Estrías traseras y delanteras
    for (let i = 0; i < 5; i++) {
      slide.add(rbox(0.034, 0.022, 0.0035, M.darkMetal, 0, 0, 0.044 + i * 0.009, 0.001));
    }
    for (let i = 0; i < 3; i++) {
      slide.add(rbox(0.034, 0.018, 0.0035, M.darkMetal, 0, 0.002, -0.056 - i * 0.009, 0.001));
    }
    // Ventana de expulsión dejando ver recámara metálica clara
    slide.add(rbox(0.016, 0.014, 0.036, M.silverMetal, 0.01, 0.008, -0.005, 0.002));
    // Miras de fibra óptica verde
    slide.add(rbox(0.007, 0.008, 0.012, M.darkMetal, 0, 0.021, -0.082, 0.001));
    slide.add(new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.004), M.greenDot)).position.set(0, 0.023, -0.077);
    fiberGlow(slide, 0x4cff88, 0, 0.023, -0.075, 0.012);
    slide.add(rbox(0.018, 0.007, 0.009, M.darkMetal, 0, 0.02, 0.084, 0.001));
    slide.add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.003), M.greenDot)).position.set(-0.005, 0.022, 0.089);
    slide.add(new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.003, 0.003), M.greenDot)).position.set(0.005, 0.022, 0.089);
    g.add(slide);

    // Armazón polímero con cola de castor y riel inferior
    g.add(rbox(0.028, 0.022, 0.172, M.polymer, 0, -0.006, -0.01, 0.004));
    g.add(rbox(0.022, 0.01, 0.025, M.polymer, 0, 0.003, 0.082, 0.003));
    const grip = rbox(0.03, 0.11, 0.045, M.polymer, 0, -0.06, 0.05, 0.005);
    grip.rotation.x = -0.25; g.add(grip);
    // Magwell ensanchado + base de cargador
    const magwell = rbox(0.035, 0.01, 0.052, M.darkMetal, 0, -0.108, 0.062, 0.003);
    magwell.rotation.x = -0.25; g.add(magwell);
    const magBase = rbox(0.032, 0.012, 0.048, M.accent, 0, -0.118, 0.065, 0.003);
    magBase.rotation.x = -0.25; g.add(magBase);
    // Módulo láser/linterna bajo el riel
    g.add(rbox(0.022, 0.018, 0.046, M.darkMetal, 0, -0.023, -0.068, 0.003));
    g.add(new THREE.Mesh(new THREE.CircleGeometry(0.006, 10), M.lensBlue)).position.set(0, -0.023, -0.092);
    // Guardamonte, gatillo y martillo
    g.add(rbox(0.006, 0.03, 0.038, M.darkMetal, 0, -0.03, 0.005, 0.001));
    const trig = rbox(0.005, 0.018, 0.006, M.silverMetal, 0, -0.024, 0.01, 0.001);
    trig.rotation.x = 0.35; g.add(trig);
    hammer = rbox(0.007, 0.014, 0.012, M.silverMetal, 0, 0.015, 0.078, 0.002);
    g.add(hammer);
    // Boca de cañón torneada
    const bbl = new THREE.Mesh(latheGeo('pistBbl', [[0.005, 0], [0.0085, 0], [0.0085, 0.024], [0.005, 0.024]], 14), M.silverMetal);
    bbl.rotation.x = Math.PI / 2;
    bbl.position.set(0, 0.02, -0.125);
    g.add(bbl);
    g.add(rbox(0.034, 0.0035, 0.055, M.accent, 0, 0.0, -0.05, 0.001));

    muzzle.position.set(0, 0.02, -0.138);
    ejectPort.position.set(0.02, 0.028, -0.01);
    if (withHand) addGlovedHand(g, 0, -0.058, 0.052, -0.25);
  } else if (id === 'rifle') {
    // Receptor superior e inferior diferenciados + pines
    g.add(rbox(0.04, 0.036, 0.28, M.metal, 0, 0.012, -0.05, 0.004));
    g.add(rbox(0.038, 0.028, 0.24, M.darkMetal, 0, -0.016, -0.04, 0.004));
    for (const pz of [-0.12, 0.03]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.042, 8), M.silverMetal);
      pin.rotation.z = Math.PI / 2; pin.position.set(0, -0.015, pz); g.add(pin);
    }
    // Portacerrojo móvil visible en ventana de expulsión
    bolt = rbox(0.01, 0.016, 0.055, M.silverMetal, 0.018, 0.012, -0.055, 0.002);
    g.add(bolt);
    g.add(rbox(0.012, 0.018, 0.014, M.darkMetal, 0.022, 0.01, -0.01, 0.002)); // deflector

    // Guardamanos ventilado dejando ver el cañón y bloque de gas
    g.add(tube(0.011, 0.36, M.darkMetal, 0, 0.008, -0.38));
    g.add(rbox(0.02, 0.024, 0.025, M.silverMetal, 0, 0.01, -0.34, 0.002)); // bloque de gas
    g.add(rbox(0.044, 0.014, 0.22, M.metal, 0, 0.02, -0.27, 0.003));
    g.add(rbox(0.044, 0.014, 0.22, M.polymer, 0, -0.022, -0.27, 0.003));
    for (let i = 0; i < 4; i++) {
      g.add(rbox(0.045, 0.032, 0.014, M.darkMetal, 0, 0, -0.18 - i * 0.055, 0.002));
    }
    // Módulo láser lateral táctico
    g.add(rbox(0.018, 0.02, 0.055, M.darkMetal, 0.028, 0.012, -0.31, 0.003));
    g.add(new THREE.Mesh(new THREE.CircleGeometry(0.005, 8), M.redDot)).position.set(0.028, 0.012, -0.339);

    // Riel superior
    for (let i = 0; i < 11; i++) {
      g.add(rbox(0.022, 0.006, 0.012, M.darkMetal, 0, 0.033, -0.15 - i * 0.02, 0.001));
    }
    // Mira Red Dot con carcasa protectora, cristal y retícula
    g.add(rbox(0.026, 0.018, 0.065, M.darkMetal, 0, 0.04, -0.05, 0.003));
    g.add(tube(0.021, 0.075, M.darkMetal, 0, 0.065, -0.05));
    g.add(rbox(0.046, 0.028, 0.028, M.metal, 0, 0.065, -0.05, 0.003));
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.003, 18), M.lensBlue);
    lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.065, -0.05); g.add(lens);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.0025, 8, 8), M.redDot)).position.set(0, 0.065, -0.05);
    fiberGlow(g, 0xff2a2a, 0, 0.065, -0.048, 0.014);

    // Freno de boca torneado de doble cámara
    const mb = new THREE.Mesh(latheGeo('rifleMB', [
      [0.011, 0], [0.017, 0.005], [0.017, 0.022], [0.012, 0.024], [0.017, 0.026], [0.017, 0.05], [0.011, 0.055],
    ], 14), M.metal);
    mb.rotation.x = Math.PI / 2; mb.position.set(0, 0.008, -0.595); g.add(mb);

    // Empuñadura frontal y cargador con ventana de balas
    g.add(rbox(0.026, 0.065, 0.032, M.polymer, 0, -0.056, -0.28, 0.004));
    const mag = rbox(0.028, 0.13, 0.052, M.darkMetal, 0, -0.09, -0.08, 0.004);
    mag.rotation.x = 0.2; g.add(mag);
    const magWin = rbox(0.03, 0.045, 0.016, M.brass, 0, -0.092, -0.08, 0.001);
    magWin.rotation.x = 0.2; g.add(magWin);
    for (let i = 0; i < 3; i++) {
      const rib = rbox(0.031, 0.008, 0.05, M.metal, 0, -0.065 - i * 0.025, -0.075 - i * 0.005, 0.001);
      rib.rotation.x = 0.2; g.add(rib);
    }

    const grip = rbox(0.03, 0.09, 0.04, M.polymer, 0, -0.07, 0.06, 0.005);
    grip.rotation.x = -0.3; g.add(grip);
    // Culata táctica + cantonera de goma
    g.add(rbox(0.035, 0.072, 0.19, M.polymer, 0, -0.02, 0.19, 0.006));
    g.add(rbox(0.037, 0.078, 0.02, M.rubber, 0, -0.022, 0.285, 0.004));
    g.add(rbox(0.046, 0.004, 0.12, M.accent, 0, 0.022, -0.27, 0.001));

    muzzle.position.set(0, 0.008, -0.605);
    ejectPort.position.set(0.025, 0.014, -0.055);
    if (withHand) {
      addGlovedHand(g, 0, -0.065, 0.062, -0.3);
      addSupportHand(g, -0.008, -0.036, -0.28);
    }
  } else if (id === 'francotirador') {
    g.add(rbox(0.042, 0.056, 0.3, M.metal, 0, 0, -0.02, 0.005));
    g.add(rbox(0.052, 0.072, 0.35, M.polymer, 0, -0.03, -0.18, 0.006));
    // Culata con carrillera ajustable y cantonera
    g.add(rbox(0.04, 0.085, 0.24, M.polymer, 0, -0.03, 0.24, 0.008));
    g.add(rbox(0.044, 0.032, 0.11, M.rubber, 0, 0.004, 0.31, 0.006));
    g.add(rbox(0.042, 0.09, 0.022, M.rubber, 0, -0.032, 0.36, 0.004));
    // Bípode plegado bajo el guardamanos
    for (const sx of [-0.024, 0.024]) {
      g.add(tube(0.005, 0.18, M.darkMetal, sx, -0.058, -0.42));
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), M.rubber)).position.set(sx, -0.058, -0.51);
    }
    // Cañón pesado acanalado + freno de boca tipo flecha
    g.add(tube(0.011, 0.48, M.darkMetal, 0, 0.008, -0.55));
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.add(rbox(0.004, 0.004, 0.34, M.silverMetal, Math.cos(a) * 0.011, 0.008 + Math.sin(a) * 0.011, -0.54, 0.001));
    }
    g.add(rbox(0.036, 0.024, 0.075, M.metal, 0, 0.008, -0.8, 0.003));
    for (let i = 0; i < 3; i++) g.add(rbox(0.04, 0.007, 0.007, M.darkMetal, 0, 0.008, -0.78 - i * 0.018, 0.001));

    // Mira telescópica con parasol, torretas y lentes verdes
    g.add(rbox(0.018, 0.03, 0.032, M.darkMetal, 0, 0.04, -0.09, 0.002));
    g.add(rbox(0.018, 0.03, 0.032, M.darkMetal, 0, 0.04, 0.05, 0.002));
    g.add(tube(0.022, 0.25, M.darkMetal, 0, 0.068, -0.02));
    const bell = new THREE.Mesh(latheGeo('sniperBell', [[0.022, 0], [0.032, 0.05], [0.032, 0.11], [0.029, 0.11], [0.029, 0.052]], 20), M.metal);
    bell.rotation.x = -Math.PI / 2; bell.position.set(0, 0.068, -0.11); g.add(bell);
    g.add(tube(0.026, 0.045, M.metal, 0, 0.068, 0.115));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.042, 12), M.silverMetal)).position.set(0, 0.098, -0.02);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 10), M.silverMetal)).rotateZ(Math.PI / 2);
    g.children[g.children.length - 1].position.set(-0.02, 0.068, -0.02);

    const lensF = new THREE.Mesh(new THREE.CircleGeometry(0.028, 20), M.lensGreen);
    lensF.position.set(0, 0.068, -0.215); lensF.rotation.y = Math.PI; g.add(lensF);
    const lensB = new THREE.Mesh(new THREE.CircleGeometry(0.022, 18), M.lensBlue);
    lensB.position.set(0, 0.068, 0.138); g.add(lensB);

    // Cerrojo animado (grupo)
    bolt = new THREE.Group();
    bolt.position.set(0.022, 0.015, 0.05);
    const stem = tube(0.006, 0.045, M.silverMetal, 0.014, 0, 0);
    stem.rotation.set(0, 0, Math.PI / 2);
    bolt.add(stem);
    bolt.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 10), M.darkMetal)).position.set(0.038, 0, 0);
    g.add(bolt);

    g.add(rbox(0.028, 0.06, 0.06, M.darkMetal, 0, -0.065, -0.06, 0.003));
    const grip = rbox(0.03, 0.09, 0.04, M.polymer, 0, -0.08, 0.09, 0.005);
    grip.rotation.x = -0.35; g.add(grip);
    g.add(rbox(0.054, 0.004, 0.11, M.accent, 0, 0.006, -0.25, 0.001));

    muzzle.position.set(0, 0.008, -0.845);
    ejectPort.position.set(0.025, 0.02, 0.0);
    if (withHand) {
      addGlovedHand(g, 0, -0.075, 0.09, -0.35);
      addSupportHand(g, -0.01, -0.046, -0.26);
    }
  } else if (id === 'subfusil') {
    g.add(rbox(0.042, 0.064, 0.24, M.polymer, 0, 0, -0.06, 0.006));
    g.add(rbox(0.038, 0.022, 0.21, M.metal, 0, 0.04, -0.06, 0.003));
    bolt = rbox(0.01, 0.012, 0.035, M.silverMetal, 0.02, 0.024, -0.045, 0.002);
    g.add(bolt);
    // Manija de carga lateral delantera
    g.add(rbox(0.022, 0.009, 0.012, M.silverMetal, -0.026, 0.032, -0.14, 0.002));
    // Silenciador con anillos y tinte térmico bronceado
    g.add(tube(0.019, 0.12, M.darkMetal, 0, 0.012, -0.24));
    g.add(tube(0.019, 0.05, M.bronzeMetal, 0, 0.012, -0.325));
    for (let i = 0; i < 4; i++) g.add(tube(0.0198, 0.004, M.silverMetal, 0, 0.012, -0.205 - i * 0.035));

    // Mira holográfica tipo EOTech
    g.add(rbox(0.034, 0.038, 0.046, M.darkMetal, 0, 0.07, -0.05, 0.004));
    g.add(rbox(0.026, 0.026, 0.004, M.metal, 0, 0.074, -0.073, 0.001));
    const holoLens = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.02), M.lensBlue);
    holoLens.position.set(0, 0.074, -0.05); g.add(holoLens);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.002), M.greenDot)).position.set(0, 0.074, -0.049);
    fiberGlow(g, 0x4cff88, 0, 0.074, -0.048, 0.016);

    // Empuñadura angular y cargador extendido
    const afg = rbox(0.024, 0.035, 0.055, M.polymer, 0, -0.038, -0.145, 0.004);
    afg.rotation.x = 0.35; g.add(afg);
    g.add(rbox(0.024, 0.175, 0.034, M.darkMetal, 0, -0.11, -0.08, 0.003));
    g.add(rbox(0.027, 0.012, 0.038, M.accent, 0, -0.195, -0.08, 0.002));
    const grip = rbox(0.03, 0.085, 0.04, M.polymer, 0, -0.065, 0.04, 0.005);
    grip.rotation.x = -0.3; g.add(grip);

    // Culata retráctil de doble varilla
    g.add(tube(0.006, 0.18, M.silverMetal, -0.014, 0.015, 0.15));
    g.add(tube(0.006, 0.18, M.silverMetal, 0.014, 0.015, 0.15));
    g.add(rbox(0.04, 0.072, 0.014, M.rubber, 0, -0.005, 0.24, 0.003));
    g.add(rbox(0.044, 0.004, 0.08, M.accent, 0, 0.034, -0.12, 0.001));

    muzzle.position.set(0, 0.012, -0.355);
    ejectPort.position.set(0.024, 0.02, -0.04);
    if (withHand) {
      addGlovedHand(g, 0, -0.065, 0.045, -0.3);
      addSupportHand(g, -0.008, -0.032, -0.145);
    }
  } else if (id === 'revolver') {
    // Armazón en acero satinado claro contrastando con el tambor oscuro
    g.add(rbox(0.026, 0.052, 0.105, M.silverMetal, 0, 0.004, -0.005, 0.004));
    // Tambor acanalado con culotes de bronce visibles atrás
    slide = new THREE.Group();
    slide.position.set(0, 0.006, -0.005);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.052, 20), M.metal);
    cyl.rotation.x = Math.PI / 2;
    slide.add(cyl);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.054, 8), M.darkMetal);
      fl.rotation.x = Math.PI / 2;
      fl.position.set(Math.cos(a) * 0.024, Math.sin(a) * 0.024, 0);
      slide.add(fl);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 8), M.brass);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(Math.cos(a) * 0.015, Math.sin(a) * 0.015, 0.027);
      slide.add(rim);
    }
    g.add(slide);

    // Cañón pesado con contrapeso inferior (full underlug) y banda ventilada
    g.add(tube(0.012, 0.155, M.silverMetal, 0, 0.018, -0.125));
    g.add(rbox(0.018, 0.024, 0.145, M.silverMetal, 0, -0.002, -0.12, 0.004));
    g.add(rbox(0.01, 0.011, 0.155, M.metal, 0, 0.032, -0.125, 0.002));
    // Mira delantera naranja brillante
    g.add(rbox(0.004, 0.011, 0.01, M.darkMetal, 0, 0.041, -0.19, 0.001));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.005, 0.005), M.accent)).position.set(0, 0.043, -0.188);

    // Martillo móvil, guardamonte y cachas de nogal con medallón
    hammer = rbox(0.008, 0.022, 0.013, M.silverMetal, 0, 0.034, 0.052, 0.002);
    hammer.rotation.x = -0.5; g.add(hammer);
    g.add(rbox(0.006, 0.028, 0.034, M.silverMetal, 0, -0.03, 0.01, 0.001));
    const grip = rbox(0.032, 0.098, 0.044, M.wood, 0, -0.05, 0.062, 0.009);
    grip.rotation.x = -0.35; g.add(grip);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.035, 10), M.brass)).rotateZ(Math.PI / 2);
    g.children[g.children.length - 1].position.set(0, -0.055, 0.064);

    muzzle.position.set(0, 0.018, -0.205);
    ejectPort.position.set(0.02, 0.01, 0.0);
    if (withHand) addGlovedHand(g, 0, -0.055, 0.062, -0.35);
  } else {
    // Escopeta con banda ventilada, escudo térmico y madera veteada
    g.add(rbox(0.048, 0.064, 0.225, M.metal, 0, 0, -0.02, 0.005));
    g.add(tube(0.016, 0.52, M.darkMetal, 0, 0.014, -0.37));
    g.add(tube(0.013, 0.43, M.metal, 0, -0.02, -0.325));
    // Banda ventilada superior
    g.add(rbox(0.012, 0.006, 0.48, M.metal, 0, 0.032, -0.36, 0.001));
    for (let i = 0; i < 6; i++) {
      g.add(rbox(0.014, 0.005, 0.02, M.darkMetal, 0, 0.028, -0.17 - i * 0.065, 0.001));
    }
    // Escudo térmico perforado sobre el tramo trasero del cañón
    g.add(tube(0.0185, 0.2, M.darkMetal, 0, 0.014, -0.23, 12));
    // Mira de bola en latón + fibra óptica
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), M.brass)).position.set(0, 0.037, -0.6);
    fiberGlow(g, 0xffaa30, 0, 0.039, -0.598, 0.012);

    // Corredera (pump) animada en madera veteada + estrías + mano de soporte acoplada
    pump = new THREE.Group();
    pump.position.set(0, -0.02, -0.3);
    pump.add(tube(0.025, 0.16, M.wood, 0, 0, 0, 14));
    for (let i = 0; i < 4; i++) {
      pump.add(tube(0.0265, 0.007, M.darkMetal, 0, 0, -0.045 + i * 0.03, 14));
    }
    if (withHand) addSupportHand(pump, -0.006, -0.016, 0.0);
    g.add(pump);

    // Cartuchos calibre 12 en porta-cartuchos lateral
    g.add(rbox(0.008, 0.032, 0.115, M.darkMetal, 0.024, 0.002, -0.02, 0.002));
    for (let i = 0; i < 4; i++) {
      const shellZ = -0.06 + i * 0.026;
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.042, 10), M.shellRed);
      sh.position.set(0.029, 0.004, shellZ); g.add(sh);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.01, 10), M.brass);
      base.position.set(0.029, -0.015, shellZ); g.add(base);
    }

    // Culata de madera con cantonera de goma
    g.add(rbox(0.04, 0.08, 0.25, M.wood, 0, -0.035, 0.195, 0.006));
    g.add(rbox(0.042, 0.084, 0.02, M.rubber, 0, -0.036, 0.325, 0.004));
    const grip = rbox(0.032, 0.08, 0.04, M.wood, 0, -0.06, 0.07, 0.005);
    grip.rotation.x = -0.4; g.add(grip);
    g.add(rbox(0.05, 0.004, 0.06, M.accent, 0, 0.033, -0.05, 0.001));

    muzzle.position.set(0, 0.014, -0.635);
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
  return { group: g, muzzle, slide, pump, ejectPort, bolt, hammer };
}

/** Dibuja una miniatura de cada arma para el menú. */
export function renderWeaponPreviews(canvases, skinKey = 'tactico') {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  setupRenderer(r);
  const w = 200, h = 100;
  r.setSize(w, h, false);
  const scene = new THREE.Scene();
  const envTex = createEnvTexture(r);
  scene.environment = envTex;
  scene.environmentIntensity = 1.15;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 1.3));
  const dl = new THREE.DirectionalLight(0xffffff, 2.8);
  dl.position.set(0.8, 2.2, 3);
  scene.add(dl);
  const rim = new THREE.DirectionalLight(0x88ccff, 1.2);
  rim.position.set(-1.5, 1.0, -2.5);
  scene.add(rim);
  const cam = new THREE.PerspectiveCamera(28, w / h, 0.01, 10);

  for (const [id, canvas] of Object.entries(canvases)) {
    const { group } = buildWeaponModel(id, false, skinKey);
    group.rotation.set(0.06, Math.PI / 2 - 0.12, 0);
    const bbox = new THREE.Box3().setFromObject(group);
    const size = bbox.getSize(new THREE.Vector3());
    const center = bbox.getCenter(new THREE.Vector3());
    group.position.sub(center);
    scene.add(group);
    cam.position.set(0, 0.025, Math.max(size.x * 1.08, size.y * 2.1) * 1.18);
    cam.lookAt(0, 0, 0);
    r.render(scene, cam);
    canvas.width = r.domElement.width; canvas.height = r.domElement.height;
    canvas.getContext('2d').drawImage(r.domElement, 0, 0);
    scene.remove(group);
  }
  envTex.dispose();
  r.dispose();
}
