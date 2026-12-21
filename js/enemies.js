import * as THREE from 'three';
import { roundedBox, glowTexture, cachedGeo, applyRim, surfaceTex } from './gfx.js';
import { createEnemyRig, makeEnemyMaterial } from './enemyModels.js';
import { enemySource } from './models.js';

// ======================================================================= Tipos
/**
 * model:  robot | zombie | vampire | spider | bat
 * attack: ranged (láser de aviso + disparo) | melee (se acerca, carga y golpea)
 * Habilidades: revive (se levanta si no es tiro a la cabeza), teleport, drain (roba vida),
 *              summon (invoca esbirros), lunge (salto), fly (vuela), zigzag, explode (explota al morir)
 */
export const ENEMY_TYPES = {
  // ---------------- Robots
  soldado: {
    name: 'Soldado', model: 'robot', attack: 'ranged', spawn: 'beam', death: 'debris',
    armor: 0xe8672a, accent: 0x29323d, emissive: 0x00e5ff,
    hp: 100, scale: 1.0, speedMult: 1.0, aimMult: 1.0, dmgMult: 1.0, burst: 1, points: 100,
  },
  explorador: {
    name: 'Explorador', model: 'robot', attack: 'ranged', spawn: 'beam', death: 'debris',
    armor: 0xd8e4ea, accent: 0x16c0b0, emissive: 0x40ff9a,
    hp: 60, scale: 0.9, speedMult: 1.6, aimMult: 0.8, dmgMult: 0.7, burst: 1, slim: true, zigzag: true, points: 90,
  },
  fantasma: {
    name: 'Fantasma', model: 'robot', attack: 'ranged', spawn: 'mist', death: 'debris',
    armor: 0x2a2f3a, accent: 0x7b5cff, emissive: 0xc07bff,
    hp: 80, scale: 0.95, speedMult: 1.0, aimMult: 0.9, dmgMult: 0.9, burst: 1, slim: true, teleport: true, points: 130,
  },
  pesado: {
    name: 'Pesado', model: 'robot', attack: 'ranged', spawn: 'beam', death: 'debris',
    armor: 0x8a1c24, accent: 0x4a5058, emissive: 0xff2a6a,
    hp: 250, scale: 1.25, speedMult: 0.6, aimMult: 1.15, dmgMult: 1.5, burst: 3, heavy: true, points: 200,
  },
  jefe: {
    name: 'JEFE', model: 'robot', attack: 'ranged', spawn: 'beam', death: 'debris',
    armor: 0x7a1620, accent: 0xd4a017, emissive: 0xffb020,
    hp: 600, scale: 1.5, speedMult: 0.5, aimMult: 1.0, dmgMult: 1.8, burst: 5, heavy: true, boss: true, points: 500,
    bossText: 'Blindaje pesado y ráfagas de 5 tiros',
  },

  // ---------------- Zombis
  zombi: {
    name: 'Zombi', model: 'zombie', attack: 'melee', spawn: 'rise', death: 'gore',
    skin: 0x7f9a64, cloth: 0x3c4a5a, pants: 0x2b2f3a, emissive: 0xd8ff3c, blood: 0x5a0606,
    hp: 90, scale: 1.0, speedMult: 0.7, aimMult: 1.0, dmgMult: 1.2, revive: true, points: 100,
  },
  corredor: {
    name: 'Corredor', model: 'zombie', attack: 'melee', spawn: 'rise', death: 'gore',
    skin: 0x9aa37a, cloth: 0x6a2a24, pants: 0x34302a, emissive: 0xff5a2a, blood: 0x5a0606,
    hp: 60, scale: 0.95, speedMult: 1.9, aimMult: 0.8, dmgMult: 0.8, slim: true, zigzag: true, points: 110,
  },
  escupidor: {
    name: 'Escupidor', model: 'zombie', attack: 'ranged', spawn: 'rise', death: 'gore',
    skin: 0x6f8a52, cloth: 0x4a5a2a, pants: 0x2a2d22, emissive: 0x9cff30, blood: 0x2f6a10,
    laserColor: 0x8cff3c, shotColor: 0x9cff30, shotWidth: 0.03,
    hp: 80, scale: 1.0, speedMult: 0.75, aimMult: 1.1, dmgMult: 1.0, burst: 1, revive: true, points: 120,
  },
  tanque: {
    name: 'Tanque', model: 'zombie', attack: 'melee', spawn: 'rise', death: 'gore',
    skin: 0x6d8a5a, cloth: 0x5a4a3a, pants: 0x262420, emissive: 0xb8ff40, blood: 0x2f6a10,
    hp: 280, scale: 1.25, speedMult: 0.55, aimMult: 1.2, dmgMult: 2.0, heavy: true, explode: true, points: 220,
  },
  abominacion: {
    name: 'ABOMINACIÓN', model: 'zombie', attack: 'melee', spawn: 'rise', death: 'gore',
    skin: 0x5c7a4a, cloth: 0x3a2a22, pants: 0x1e1c18, emissive: 0xff3030, blood: 0x5a0606,
    hp: 900, scale: 1.65, speedMult: 0.55, aimMult: 1.2, dmgMult: 2.2, heavy: true, boss: true, summon: 'zombi', points: 600,
    bossText: 'Invoca zombis · golpe brutal',
  },

  // ---------------- Arañas robot
  arana: {
    name: 'Araña', model: 'spider', attack: 'melee', spawn: 'drop', death: 'debris',
    armor: 0x30343c, accent: 0xd0d6de, emissive: 0xff3030,
    hp: 45, scale: 1.0, speedMult: 2.0, aimMult: 0.7, dmgMult: 0.7, lunge: true, zigzag: true, points: 70,
  },
  aranaLaser: {
    name: 'Araña láser', model: 'spider', attack: 'ranged', spawn: 'drop', death: 'debris',
    armor: 0x3a4048, accent: 0xe8672a, emissive: 0x00e5ff,
    hp: 110, scale: 1.35, speedMult: 1.1, aimMult: 1.0, dmgMult: 1.0, burst: 2, turret: true, points: 140,
  },
  reina: {
    name: 'REINA ARAÑA', model: 'spider', attack: 'ranged', spawn: 'drop', death: 'debris',
    armor: 0x2a1a22, accent: 0xb02040, emissive: 0xff2a6a,
    hp: 750, scale: 2.4, speedMult: 0.55, aimMult: 1.0, dmgMult: 1.5, burst: 4, turret: true, boss: true, summon: 'arana', points: 600,
    bossText: 'Suelta arañas · ráfagas de 4',
  },

  // ---------------- Vampiros
  vampiro: {
    name: 'Vampiro', model: 'vampire', attack: 'melee', spawn: 'mist', death: 'ash',
    skin: 0xd8d0d8, cloth: 0x16131c, cape: 0x6a0a18, emissive: 0xff2040, blood: 0x7a0010,
    hp: 110, scale: 1.0, speedMult: 1.0, aimMult: 0.9, dmgMult: 1.1, teleport: true, drain: true, points: 140,
  },
  murcielago: {
    name: 'Murciélago', model: 'bat', attack: 'melee', spawn: 'mist', death: 'ash',
    skin: 0x2a2228, cloth: 0x1a1418, emissive: 0xff3030, blood: 0x7a0010,
    hp: 30, scale: 1.0, speedMult: 2.1, aimMult: 0.6, dmgMult: 0.5, fly: true, zigzag: true, points: 60,
  },
  conde: {
    name: 'EL CONDE', model: 'vampire', attack: 'melee', spawn: 'mist', death: 'ash',
    skin: 0xe8e0e8, cloth: 0x0e0b12, cape: 0x8a0014, emissive: 0xff1030, blood: 0x7a0010,
    hp: 800, scale: 1.45, speedMult: 0.9, aimMult: 1.0, dmgMult: 1.8, teleport: true, drain: true, boss: true, summon: 'murcielago', points: 600,
    bossText: 'Se teletransporta · invoca murciélagos',
  },
};

/** Temas elegibles antes de la partida: [tipo, peso, oleada mínima]. */
export const THEMES = {
  zombis: {
    name: 'Zombis', desc: 'Se levantan si no les das en la cabeza',
    pool: [['zombi', 1, 0], ['corredor', 0.4, 2], ['escupidor', 0.3, 3], ['tanque', 0.14, 4]],
    boss: 'abominacion', showcase: ['zombi', 'corredor', 'tanque'],
  },
  robots: {
    name: 'Robots', desc: 'Láseres, ráfagas y teletransporte',
    pool: [['soldado', 1, 0], ['explorador', 0.35, 3], ['fantasma', 0.3, 2], ['pesado', 0.15, 4]],
    boss: 'jefe', showcase: ['soldado', 'explorador', 'pesado'],
  },
  aranas: {
    name: 'Arañas robot', desc: 'Rápidas, saltan y vienen en enjambre',
    pool: [['arana', 1, 0], ['aranaLaser', 0.4, 2]],
    boss: 'reina', showcase: ['arana', 'aranaLaser', 'arana'], swarm: 1.5,
  },
  vampiros: {
    name: 'Vampiros', desc: 'Se teletransportan y te roban vida',
    pool: [['vampiro', 1, 0], ['murcielago', 0.7, 1]],
    boss: 'conde', showcase: ['vampiro', 'murcielago', 'vampiro'],
  },
  mixto: {
    name: 'Mixto', desc: 'Un poco de todo',
    pool: [['zombi', 1, 0], ['soldado', 0.8, 0], ['arana', 0.6, 1], ['vampiro', 0.5, 2], ['murcielago', 0.4, 2],
      ['corredor', 0.3, 3], ['fantasma', 0.3, 3], ['escupidor', 0.25, 3], ['aranaLaser', 0.25, 4], ['tanque', 0.12, 5], ['pesado', 0.12, 5]],
    boss: ['abominacion', 'jefe', 'reina', 'conde'], showcase: ['zombi', 'soldado', 'vampiro'],
  },
};

/** Elige un tipo según el tema y la oleada. */
export function pickEnemyType(themeKey, wave, aliveTypes = []) {
  const theme = THEMES[themeKey] || THEMES.zombis;
  const opts = theme.pool.filter(([, , min]) => wave >= min);
  let total = 0;
  for (const [, w] of opts) total += w;
  let r = Math.random() * total;
  for (const [t, w] of opts) {
    r -= w;
    if (r <= 0) {
      // Limita los pesados a uno vivo a la vez
      if ((t === 'tanque' || t === 'pesado') && aliveTypes.includes(t)) return opts[0][0];
      return t;
    }
  }
  return opts[0][0];
}

export function pickBossType(themeKey) {
  const b = (THEMES[themeKey] || THEMES.zombis).boss;
  return Array.isArray(b) ? b[Math.floor(Math.random() * b.length)] : b;
}

// ======================================================================= Recursos compartidos
const G = {
  box: (w, h, d) => cachedGeo(`bx${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  rbox: (w, h, d, r = 0.02) => roundedBox(w, h, d, r),
  cap: (r, l, cs = 4, rs = 10) => cachedGeo(`cp${r},${l},${cs},${rs}`, () => new THREE.CapsuleGeometry(r, l, cs, rs)),
  sph: (r, ws = 16, hs = 12) => cachedGeo(`sp${r},${ws},${hs}`, () => new THREE.SphereGeometry(r, ws, hs)),
  cyl: (rt, rb, h, s = 12) => cachedGeo(`cy${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)),
  cone: (r, h, s = 8) => cachedGeo(`cn${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)),
};

const MAT = {};
function shared(key, factory) {
  if (!MAT[key]) MAT[key] = factory();
  return MAT[key];
}
const stdMat = (hex, metalness = 0.3, roughness = 0.6) =>
  shared(`std${hex},${metalness},${roughness}`, () => new THREE.MeshStandardMaterial({ color: hex, metalness, roughness }));
const clothMat = (hex, roughness = 0.92) =>
  shared(`clth${hex},${roughness}`, () => new THREE.MeshStandardMaterial({
    color: hex, metalness: 0.0, roughness, bumpMap: surfaceTex('clothWeave', 2, 2), bumpScale: 0.003,
  }));
const visorGlassMat = () => shared('visorGlass', () => new THREE.MeshPhysicalMaterial({
  color: 0x0a0e14, metalness: 0.2, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.05, transparent: true, opacity: 0.55,
}));
const glowMat = (hex, intensity = 2.5) =>
  shared(`glow${hex},${intensity}`, () => new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: intensity, toneMapped: false }));
const haloMat = (hex, opacity = 0.7) =>
  shared(`halo${hex},${opacity}`, () => new THREE.SpriteMaterial({
    map: glowTexture('255,255,255'), color: hex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity,
  }));
const darkMat = () => stdMat(0x1c2128, 0.55, 0.5);
const jointMat = () => stdMat(0x3b424b, 0.75, 0.32);
const silverJointMat = () => stdMat(0x8894a2, 0.9, 0.25);
const gunMetalMat = () => stdMat(0x181c22, 0.8, 0.35);

let shadowMatShared = null;
function shadowMaterial() {
  if (shadowMatShared) return shadowMatShared;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  shadowMatShared = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.7 });
  return shadowMatShared;
}

const laserGeo = cachedGeo('laserCore', () => {
  const g = new THREE.CylinderGeometry(0.004, 0.004, 1, 6);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
});
const laserGlowGeo = cachedGeo('laserGlow', () => {
  const g = new THREE.CylinderGeometry(0.015, 0.015, 1, 6);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, 0.5);
  return g;
});
const hpBgMat = new THREE.SpriteMaterial({ color: 0x0a0d12, transparent: true, opacity: 0.75, depthTest: false });
const muzzleSpriteMat = new THREE.SpriteMaterial({
  map: glowTexture('255,210,120'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
});

const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpSide = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

/** Material principal por enemigo (se usa para el destello de impacto). Lleva luz de borde y relieve PBR. */
function makeMainMat(cfg) {
  let m;
  if (cfg.model === 'robot' || cfg.model === 'spider') {
    m = new THREE.MeshPhysicalMaterial({
      color: cfg.armor, metalness: 0.35, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.28,
      bumpMap: surfaceTex('hexArmor', 2, 2), bumpScale: 0.004,
    });
  } else if (cfg.model === 'zombie') {
    const zTex = surfaceTex('zombieSkin', 2, 2);
    m = new THREE.MeshStandardMaterial({
      color: cfg.skin, metalness: 0.0, roughness: 0.85,
      bumpMap: zTex, bumpScale: 0.005, roughnessMap: zTex,
    });
  } else {
    const rough = cfg.model === 'bat' ? 0.95 : 0.52;
    m = new THREE.MeshStandardMaterial({ color: cfg.skin, metalness: 0.0, roughness: rough });
  }
  return applyRim(m, cfg.emissive, cfg.model === 'zombie' ? 0.35 : 0.52);
}

// ======================================================================= Constructores de modelos
function buildRobot(e, cfg) {
  const body = e.body;
  const slim = cfg.slim ? 0.85 : 1.0;
  const bulk = cfg.heavy ? 1.18 : 1.0;
  const armor = e.mainMat;
  const accent = stdMat(cfg.accent, 0.45, 0.4);
  const dark = darkMat(), joint = jointMat(), silver = silverJointMat(), gunMetal = gunMetalMat();
  const glow = glowMat(cfg.emissive, 3.0);
  const add = e._add.bind(e);

  e.legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0.11 * side * slim, 0.85, 0);
    body.add(hip);
    add(new THREE.Mesh(G.cap(0.062 * slim, 0.28), dark), 'body', hip).position.y = -0.2;
    // Pistón hidráulico lateral en muslo
    add(new THREE.Mesh(G.cyl(0.012, 0.012, 0.26, 8), silver), 'body', hip).position.set(0.065 * side * slim, -0.2, 0.01);
    add(new THREE.Mesh(G.rbox(0.115 * slim, 0.1, 0.115, 0.02), accent), 'body', hip).position.set(0, -0.4, -0.02);
    add(new THREE.Mesh(G.rbox(0.125 * slim, 0.32, 0.135, 0.025), armor), 'body', hip).position.y = -0.6;
    add(new THREE.Mesh(G.box(0.02, 0.2, 0.145), glow), null, hip, false).position.set(0.056 * side * slim, -0.6, 0);
    add(new THREE.Mesh(G.rbox(0.13 * slim, 0.07, 0.23, 0.02), dark), 'body', hip).position.set(0, -0.81, -0.04);
    e.legs.push(hip);
  }

  add(new THREE.Mesh(G.rbox(0.32 * slim * bulk, 0.14, 0.22 * bulk, 0.02), dark), 'body').position.y = 0.88;
  add(new THREE.Mesh(G.rbox(0.34 * slim * bulk, 0.08, 0.24 * bulk, 0.015), accent), 'body').position.y = 0.92;
  add(new THREE.Mesh(G.rbox(0.28 * slim * bulk, 0.08, 0.2, 0.015), joint), 'body').position.y = 1.0;
  add(new THREE.Mesh(G.rbox(0.3 * slim * bulk, 0.08, 0.21, 0.015), dark), 'body').position.y = 1.07;

  // Pecho esculpido con placas pectorales anguladas y ranuras de ventilación
  add(new THREE.Mesh(G.rbox(0.44 * slim * bulk, 0.34, 0.28 * bulk, 0.03), armor), 'body').position.y = 1.24;
  add(new THREE.Mesh(G.rbox(0.32 * slim * bulk, 0.2, 0.06, 0.02), accent), 'body').position.set(0, 1.25, -0.14 * bulk);
  for (const sx of [-1, 1]) {
    const pPlate = add(new THREE.Mesh(G.rbox(0.14 * slim * bulk, 0.22, 0.04, 0.015), armor), 'body');
    pPlate.position.set(0.11 * sx * slim * bulk, 1.27, -0.155 * bulk);
    pPlate.rotation.y = sx * -0.22;
    add(new THREE.Mesh(G.box(0.06, 0.012, 0.02), glow), null, body, false).position.set(0.12 * sx * slim * bulk, 1.18, -0.165 * bulk);
  }

  const coreGeo = cachedGeo('robotCore', () => new THREE.CylinderGeometry(0.055, 0.055, 0.03, 18).rotateX(Math.PI / 2));
  add(new THREE.Mesh(coreGeo, glow), 'body', body, false).position.set(0, 1.26, -0.175 * bulk);
  e._halo(body, cfg.emissive, 0.28, 0, 1.26, -0.195 * bulk, true);

  // Mochila trasera con rejillas, luz y variantes por tipo
  const packW = cfg.heavy ? 0.38 : 0.26;
  const packH = cfg.heavy ? 0.36 : 0.26;
  add(new THREE.Mesh(G.rbox(packW, packH, 0.14, 0.02), dark), 'body').position.set(0, 1.24, 0.18 * bulk);
  for (const sx of [-0.07, 0.07]) {
    add(new THREE.Mesh(G.box(0.06, 0.14, 0.02), joint), 'body').position.set(sx, 1.25, 0.25 * bulk);
  }
  add(new THREE.Mesh(G.box(0.08, 0.025, 0.02), glow), null, body, false).position.set(0, 1.36, 0.25 * bulk);

  if (cfg.slim) {
    // Explorador: aletas aerodinámicas en espalda
    for (const sx of [-1, 1]) {
      const fin = add(new THREE.Mesh(G.rbox(0.02, 0.26, 0.12, 0.005), accent), 'body');
      fin.position.set(0.1 * sx, 1.4, 0.2);
      fin.rotation.set(-0.3, 0, sx * -0.25);
    }
  }
  if (cfg.heavy) {
    // Blindaje de cuello y cañones/aletas dorsales
    add(new THREE.Mesh(G.rbox(0.28, 0.1, 0.22, 0.02), accent), 'body').position.set(0, 1.45, 0.02);
    for (const sx of [-0.14, 0.14]) {
      add(new THREE.Mesh(G.cyl(0.028, 0.032, 0.24, 10), silver), 'body').position.set(sx, 1.48, 0.18 * bulk);
    }
  } else {
    add(new THREE.Mesh(G.cyl(0.06, 0.075, 0.09), joint), 'body').position.y = 1.44;
  }

  // Cabeza con visor brillante sobre luz interior
  const head = new THREE.Group();
  head.position.y = 1.58;
  body.add(head);
  e.head = head;
  add(new THREE.Mesh(G.sph(0.135, 20, 16), armor), 'head', head).scale.set(0.95, 0.92, 1.05);
  add(new THREE.Mesh(G.rbox(0.18, 0.09, 0.16, 0.02), accent), 'head', head).position.set(0, -0.05, -0.03);
  const visorGeo = cachedGeo('robotVisor', () => new THREE.CylinderGeometry(0.138, 0.138, 0.048, 24, 1, true, Math.PI - 1.1, 2.2));
  const visorGlassGeo = cachedGeo('robotVisorGlass', () => new THREE.CylinderGeometry(0.143, 0.143, 0.065, 24, 1, true, Math.PI - 1.15, 2.3));
  add(new THREE.Mesh(visorGeo, e.eyeMat), 'head', head, false).position.set(0, 0.01, -0.01);
  add(new THREE.Mesh(visorGlassGeo, visorGlassMat()), 'head', head, false).position.set(0, 0.01, -0.01);
  const vh = e._halo(head, cfg.emissive, 0.34, 0, 0.01, -0.155, false, 0.48);
  vh.scale.set(0.34, 0.14, 1);
  add(new THREE.Mesh(G.cyl(0.007, 0.009, 0.14, 6), joint), null, head).position.set(0.09, 0.14, 0.02);
  add(new THREE.Mesh(G.sph(0.016, 8, 8), glow), null, head, false).position.set(0.09, 0.21, 0.02);

  if (cfg.boss) {
    // Cresta dorada luminosa de Jefe
    add(new THREE.Mesh(G.rbox(0.04, 0.08, 0.2, 0.01), accent), 'head', head).position.set(0, 0.14, 0);
    add(new THREE.Mesh(G.box(0.045, 0.025, 0.16), glow), null, head, false).position.set(0, 0.175, -0.01);
  } else if (cfg.teleport) {
    // Fantasma: aletas en casco
    for (const sx of [-1, 1]) {
      const horn = add(new THREE.Mesh(G.cone(0.02, 0.1, 6), accent), 'head', head);
      horn.position.set(0.1 * sx, 0.11, 0.02);
      horn.rotation.set(-0.35, 0, -sx * 0.4);
    }
  }

  e.arms = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.28 * side * slim * bulk, 1.35, 0);
    body.add(sh);
    const ps = cfg.heavy ? 0.17 : 0.115;
    add(new THREE.Mesh(G.rbox(ps, ps, ps * 1.15, 0.025), accent), 'body', sh);
    if (cfg.teleport) {
      const spike = add(new THREE.Mesh(G.rbox(ps * 0.9, 0.04, ps * 1.3, 0.01), glow), null, sh, false);
      spike.position.set(0.02 * side, 0.06, 0); spike.rotation.z = side * -0.35;
    }
    add(new THREE.Mesh(G.cap(0.048 * slim, 0.2, 4, 8), armor), 'body', sh).position.y = -0.17;
    const fore = add(new THREE.Mesh(G.rbox(0.092 * slim, 0.24, 0.092 * slim, 0.02), dark), 'body', sh);
    fore.position.set(0, -0.32, -0.1);
    fore.rotation.x = Math.PI / 2.4;
    add(new THREE.Mesh(G.box(0.018, 0.16, 0.098 * slim), glow), null, sh, false).position.set(0.042 * side * slim, -0.32, -0.1);
    add(new THREE.Mesh(G.rbox(0.06, 0.06, 0.07, 0.015), joint), 'body', sh).position.set(0, -0.37, -0.23);
    e.arms.push(sh);
  }

  const gun = new THREE.Group();
  gun.position.set(0, -0.36, -0.3);
  e.arms[1].add(gun);
  add(new THREE.Mesh(G.rbox(cfg.heavy ? 0.085 : 0.065, 0.09, 0.32, 0.015), gunMetal), 'body', gun);
  if (cfg.heavy) {
    for (const bx of [-0.02, 0.02]) {
      const b = add(new THREE.Mesh(G.cyl(0.012, 0.012, 0.26, 10), silver), 'body', gun);
      b.rotation.x = Math.PI / 2; b.position.set(bx, 0.015, -0.24);
    }
  } else {
    const barrel = add(new THREE.Mesh(G.cyl(0.014, 0.014, 0.22, 10), silver), 'body', gun);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.015, -0.22);
  }
  add(new THREE.Mesh(G.rbox(0.032, 0.11, 0.05, 0.008), dark), 'body', gun).position.set(0, -0.07, -0.04);
  add(new THREE.Mesh(G.box(cfg.heavy ? 0.09 : 0.07, 0.014, 0.24), glow), null, gun, false).position.set(0, 0.02, -0.04);
  e.gunTip.position.set(0, 0.015, -0.36);
  gun.add(e.gunTip);

  e.arms[0].rotation.x = -0.6;
  e.arms[1].rotation.x = -0.2;
  e.centerY = 1.1;
  e.topY = 2.0;
}

function buildZombie(e, cfg) {
  const body = e.body;
  const bulk = cfg.heavy ? 1.35 : 1.0;
  const slim = cfg.slim ? 0.88 : 1.0;
  const skin = e.mainMat;
  const cloth = clothMat(cfg.cloth, 0.94);
  const pants = clothMat(cfg.pants ?? 0x2b2f3a, 0.94);
  const blood = stdMat(0x4a0505, 0.1, 0.3);
  const bone = stdMat(0xd8cfb8, 0.05, 0.72);
  const dark = stdMat(0x161412, 0.1, 0.85);
  const hair = stdMat(0x1d1a16, 0.0, 1.0);
  const acidGlow = glowMat(cfg.emissive, 2.2);
  const add = e._add.bind(e);

  e.legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0.1 * side * bulk * slim, 0.86, 0);
    body.add(hip);
    add(new THREE.Mesh(G.cap(0.07 * bulk * slim, 0.28), pants), 'body', hip).position.y = -0.2;
    add(new THREE.Mesh(G.cap(0.056 * bulk * slim, 0.28), side < 0 ? skin : pants), 'body', hip).position.y = -0.56;
    add(new THREE.Mesh(G.rbox(0.11 * bulk, 0.07, 0.21, 0.02), dark), 'body', hip).position.set(0, -0.82, -0.04);
    e.legs.push(hip);
  }

  add(new THREE.Mesh(G.rbox(0.32 * bulk * slim, 0.16, 0.2 * bulk, 0.03), pants), 'body').position.y = 0.9;

  // Torso encorvado con costillas expuestas y jirones de tela
  const torso = new THREE.Group();
  torso.position.y = 0.95;
  torso.rotation.x = -0.28;
  body.add(torso);
  e.torso = torso;

  if (cfg.heavy) {
    add(new THREE.Mesh(G.sph(0.19), skin), 'body', torso).position.set(0, 0.14, -0.05);
    // Joroba muscular de Tanque + pústulas tóxicas brillantes
    add(new THREE.Mesh(G.sph(0.21), skin), 'body', torso).position.set(0.04, 0.36, 0.12);
    for (const [px, py, pz] of [[-0.1, 0.2, -0.17], [0.11, 0.32, -0.16], [0.05, 0.44, 0.26], [-0.08, 0.28, 0.24]]) {
      add(new THREE.Mesh(G.sph(0.05, 10, 8), acidGlow), 'body', torso, false).position.set(px, py, pz);
    }
    e._halo(torso, cfg.emissive, 0.34, 0, 0.25, -0.18, true, 0.6);
  } else {
    add(new THREE.Mesh(G.rbox(0.3 * slim, 0.18, 0.2, 0.04), skin), 'body', torso).position.y = 0.1;
  }
  add(new THREE.Mesh(G.rbox(0.4 * bulk * slim, 0.3, 0.26 * bulk, 0.05), cloth), 'body', torso).position.y = 0.32;
  // Herida en el pecho con costillas expuestas
  add(new THREE.Mesh(G.box(0.16 * bulk, 0.16, 0.015), blood), 'body', torso, false).position.set(0.03, 0.33, -0.132 * bulk);
  for (let i = 0; i < 3; i++) {
    add(new THREE.Mesh(G.rbox(0.13 * bulk, 0.016, 0.022, 0.005), bone), 'body', torso, false).position.set(0.03, 0.28 + i * 0.045, -0.138 * bulk);
  }
  // Jirones de tela en cintura
  for (const jx of [-0.14, 0.02, 0.15]) {
    const rag = add(new THREE.Mesh(G.box(0.07, 0.14, 0.015), cloth), 'body', torso, false);
    rag.position.set(jx * bulk, 0.12, -0.125 * bulk); rag.rotation.z = jx * 1.2;
  }

  if (cfg.boss) {
    // Abominación: púas óseas en espalda y núcleo infectado
    for (const sx of [-0.16, 0.16]) {
      const sp = add(new THREE.Mesh(G.cone(0.035, 0.22, 6), bone), 'body', torso);
      sp.position.set(sx * bulk, 0.45, 0.14 * bulk);
      sp.rotation.set(0.4, 0, -sx * 2);
    }
    e._halo(torso, cfg.emissive, 0.4, 0.03, 0.33, -0.16 * bulk, true, 0.75);
  }
  add(new THREE.Mesh(G.cyl(0.05 * bulk, 0.06 * bulk, 0.1), skin), 'body', torso).position.y = 0.5;

  const head = new THREE.Group();
  head.position.set(0, 0.63, -0.02);
  torso.add(head);
  e.head = head;
  add(new THREE.Mesh(G.sph(0.12, 18, 14), skin), 'head', head).scale.set(0.95, 1.06, 1.0);
  const hairCap = add(new THREE.Mesh(G.sph(0.124, 14, 10), hair), 'head', head);
  hairCap.scale.set(1, 0.55, 1.02);
  hairCap.position.set(0.01, 0.05, 0.01);
  add(new THREE.Mesh(G.box(0.05, 0.03, 0.01), blood), 'head', head, false).position.set(0.05, 0.05, -0.115);

  // Mandíbula móvil con dientes irregulares
  const jaw = new THREE.Group();
  jaw.position.set(0, -0.06, -0.02);
  head.add(jaw);
  add(new THREE.Mesh(G.rbox(0.13, 0.045, 0.11, 0.015), skin), 'head', jaw).position.set(0, -0.03, -0.03);
  add(new THREE.Mesh(G.box(0.1, 0.03, 0.02), dark), 'head', jaw, false).position.set(0, -0.005, -0.08);
  for (let t = -2; t <= 2; t++) {
    add(new THREE.Mesh(G.cone(0.007, 0.02, 4), bone), null, jaw, false).position.set(t * 0.019, 0.008, -0.088);
  }
  jaw.rotation.x = 0.25;
  e.jaw = jaw;

  // Escupidor: saco gutural verde ácido brillante bajo la mandíbula
  if (cfg.attack === 'ranged') {
    add(new THREE.Mesh(G.sph(0.075, 12, 10), acidGlow), 'body', torso, false).position.set(0, 0.48, -0.11);
    e._halo(torso, cfg.emissive, 0.26, 0, 0.48, -0.16, true, 0.7);
  }

  // Cuencas oculares hundidas + ojos brillantes
  for (const sx of [-0.045, 0.045]) {
    add(new THREE.Mesh(G.sph(0.028, 10, 8), dark), 'head', head, false).position.set(sx, 0.02, -0.098);
    add(new THREE.Mesh(G.sph(0.02, 10, 8), e.eyeMat), 'head', head, false).position.set(sx, 0.02, -0.11);
  }
  const eh = e._halo(head, cfg.emissive, 0.16, 0, 0.02, -0.125, false, 0.55);
  eh.scale.set(0.2, 0.08, 1);

  e.arms = [];
  e.attackHalos = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.23 * side * bulk * slim, 0.42, 0);
    torso.add(sh);
    add(new THREE.Mesh(G.cap(0.052 * bulk, 0.2), cloth), 'body', sh).position.y = -0.14;
    add(new THREE.Mesh(G.cap(0.045 * bulk, 0.22), skin), 'body', sh).position.y = -0.4;
    add(new THREE.Mesh(G.rbox(0.07 * bulk, 0.1, 0.045, 0.015), skin), 'body', sh).position.y = -0.6;
    for (const cx of [-0.02, 0, 0.02]) {
      const cl = add(new THREE.Mesh(G.cone(0.006, 0.045, 5), dark), null, sh, false);
      cl.position.set(cx, -0.665, 0); cl.rotation.x = Math.PI;
    }
    const ah = e._halo(sh, 0xff2020, 0.22 * bulk, 0, -0.64, 0, false, 0.85);
    ah.visible = false;
    e.attackHalos.push(ah);
    sh.rotation.x = 1.3;
    sh.rotation.z = side * 0.08;
    e.arms.push(sh);
  }

  e.gunTip.position.set(0, -0.06, -0.14);
  head.add(e.gunTip);
  e.centerY = 1.05;
  e.topY = 1.95;
}

function buildVampire(e, cfg) {
  const body = e.body;
  const skin = e.mainMat;
  const cloth = clothMat(cfg.cloth, 0.65);
  const capeMat = shared(`cape${cfg.cape}`, () => new THREE.MeshStandardMaterial({
    color: cfg.cape, roughness: 0.55, metalness: 0.1, bumpMap: surfaceTex('clothWeave', 2, 2), bumpScale: 0.0025, side: THREE.DoubleSide,
  }));
  const shirt = clothMat(0xe8e2dc, 0.72);
  const hair = stdMat(0x0c0a0e, 0.2, 0.35);
  const fang = stdMat(0xf4f0ea, 0.0, 0.4);
  const clawRed = stdMat(0x6e0a14, 0.2, 0.35);
  const glow = glowMat(cfg.emissive, 2.6);
  const gold = stdMat(0xd4aa42, 0.92, 0.25);
  const add = e._add.bind(e);

  e.legs = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0.09 * side, 0.9, 0);
    body.add(hip);
    add(new THREE.Mesh(G.cap(0.055, 0.36), cloth), 'body', hip).position.y = -0.24;
    add(new THREE.Mesh(G.cap(0.048, 0.3), cloth), 'body', hip).position.y = -0.6;
    add(new THREE.Mesh(G.rbox(0.09, 0.06, 0.22, 0.02), hair), 'body', hip).position.set(0, -0.86, -0.05);
    e.legs.push(hip);
  }
  add(new THREE.Mesh(G.rbox(0.27, 0.14, 0.18, 0.03), cloth), 'body').position.y = 0.95;
  add(new THREE.Mesh(G.rbox(0.36, 0.44, 0.2, 0.05), cloth), 'body').position.y = 1.22;
  add(new THREE.Mesh(G.rbox(0.11, 0.32, 0.02, 0.008), shirt), 'body').position.set(0, 1.26, -0.105);
  // Solapas en V con bordes dorados
  for (const side of [-1, 1]) {
    const lapel = add(new THREE.Mesh(G.rbox(0.05, 0.26, 0.018, 0.004), capeMat), 'body');
    lapel.position.set(0.065 * side, 1.3, -0.108); lapel.rotation.z = side * -0.22;
    add(new THREE.Mesh(G.sph(0.01, 8, 6), gold), null, body, false).position.set(0.045 * side, 1.15 - (side > 0 ? 0 : 0.05), -0.112);
  }
  const med = add(new THREE.Mesh(cachedGeo('medallion', () => new THREE.CylinderGeometry(0.03, 0.03, 0.012, 16).rotateX(Math.PI / 2)), glow), 'body', body, false);
  med.position.set(0, 1.16, -0.12);
  add(new THREE.Mesh(G.cyl(0.036, 0.036, 0.01, 16), gold), null, body, false).position.set(0, 1.16, -0.114);
  e._halo(body, cfg.emissive, cfg.boss ? 0.24 : 0.16, 0, 1.16, -0.14, true);

  // Cuello alto rígido y capa
  for (const side of [-1, 1]) {
    const col = add(new THREE.Mesh(G.rbox(0.17, 0.24, 0.016, 0.005), capeMat), 'body');
    col.position.set(0.11 * side, 1.51, 0.05);
    col.rotation.set(-0.25, side * 0.55, 0);
  }
  const cape = new THREE.Group();
  cape.position.set(0, 1.44, 0.1);
  body.add(cape);
  const capeGeo = cachedGeo('capeGeo', () => {
    const g = new THREE.CylinderGeometry(0.22, 0.44, 1.25, 18, 4, true, -1.25, 2.5);
    g.translate(0, -0.62, 0);
    return g;
  });
  add(new THREE.Mesh(capeGeo, capeMat), 'body', cape);
  e.cape = cape;

  add(new THREE.Mesh(G.cyl(0.045, 0.05, 0.09), skin), 'body').position.y = 1.48;
  const head = new THREE.Group();
  head.position.y = 1.61;
  body.add(head);
  e.head = head;
  add(new THREE.Mesh(G.sph(0.11, 18, 14), skin), 'head', head).scale.set(0.88, 1.1, 0.95);
  const hairCap = add(new THREE.Mesh(G.sph(0.114, 14, 10), hair), 'head', head);
  hairCap.scale.set(0.95, 0.6, 1.0);
  hairCap.position.set(0, 0.05, 0.012);
  // Pico de viuda + colmillos blancos visibles
  add(new THREE.Mesh(G.cone(0.024, 0.05, 4), hair), 'head', head, false).position.set(0, 0.05, -0.095);
  for (const side of [-1, 1]) {
    const ear = add(new THREE.Mesh(G.cone(0.02, 0.07, 6), skin), 'head', head);
    ear.position.set(0.1 * side, 0.02, 0.01);
    ear.rotation.z = -side * 1.2;
    add(new THREE.Mesh(G.sph(0.018, 10, 8), e.eyeMat), 'head', head, false).position.set(0.038 * side, 0.015, -0.094);
    const f = add(new THREE.Mesh(G.cone(0.006, 0.026, 4), fang), null, head, false);
    f.position.set(0.018 * side, -0.058, -0.096);
    f.rotation.x = Math.PI;
  }
  const eh = e._halo(head, cfg.emissive, 0.16, 0, 0.015, -0.11, false, 0.6);
  eh.scale.set(0.18, 0.07, 1);

  if (cfg.boss) {
    // Corona gótica dorada con rubí luminoso
    add(new THREE.Mesh(G.cyl(0.088, 0.078, 0.04, 12), gold), 'head', head).position.set(0, 0.125, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(new THREE.Mesh(G.cone(0.016, 0.06, 4), gold), 'head', head).position.set(Math.sin(a) * 0.082, 0.165, Math.cos(a) * 0.082);
    }
    add(new THREE.Mesh(G.sph(0.02, 8, 8), glow), null, head, false).position.set(0, 0.13, -0.086);
  }

  e.arms = [];
  e.attackHalos = [];
  for (const side of [-1, 1]) {
    const sh = new THREE.Group();
    sh.position.set(0.22 * side, 1.38, 0);
    body.add(sh);
    if (cfg.boss) add(new THREE.Mesh(G.rbox(0.14, 0.09, 0.14, 0.02), gold), 'body', sh);
    add(new THREE.Mesh(G.cap(0.046, 0.24), cloth), 'body', sh).position.y = -0.16;
    add(new THREE.Mesh(G.cap(0.04, 0.22), cloth), 'body', sh).position.y = -0.42;
    add(new THREE.Mesh(G.rbox(0.06, 0.085, 0.03, 0.01), skin), 'body', sh).position.y = -0.6;
    for (const cx of [-0.018, 0, 0.018]) {
      const claw = add(new THREE.Mesh(G.cone(0.007, 0.065, 5), clawRed), null, sh, false);
      claw.position.set(cx, -0.675, 0);
      claw.rotation.x = Math.PI;
    }
    const ah = e._halo(sh, 0xff2040, 0.22, 0, -0.65, 0, false, 0.85);
    ah.visible = false;
    e.attackHalos.push(ah);
    sh.rotation.x = 0.1;
    e.arms.push(sh);
  }
  e.gunTip.position.set(0, 1.3, -0.3);
  body.add(e.gunTip);
  e.centerY = 1.15;
  e.topY = 2.0;
}

function buildBat(e, cfg) {
  const body = e.body;
  const fur = e.mainMat;
  const membrane = shared('batWing', () => new THREE.MeshStandardMaterial({ color: 0x3a2228, roughness: 0.8, metalness: 0.0, side: THREE.DoubleSide }));
  const earIn = stdMat(0x5a2832, 0.0, 0.8);
  const bone = stdMat(0x140e12, 0.2, 0.7);
  const fang = stdMat(0xf0ece4, 0.0, 0.5);
  const add = e._add.bind(e);

  add(new THREE.Mesh(G.sph(0.092, 14, 10), fur), 'body').scale.set(0.92, 1.15, 1.0);
  // Patitas traseras con garras
  for (const side of [-1, 1]) {
    add(new THREE.Mesh(G.cyl(0.008, 0.006, 0.07, 6), bone), null, body).position.set(0.03 * side, -0.1, 0.04);
  }
  const head = new THREE.Group();
  head.position.set(0, 0.1, -0.06);
  body.add(head);
  e.head = head;
  add(new THREE.Mesh(G.sph(0.065, 14, 10), fur), 'head', head);
  for (const side of [-1, 1]) {
    const ear = add(new THREE.Mesh(G.cone(0.028, 0.085, 6), fur), 'head', head);
    ear.position.set(0.035 * side, 0.072, 0.005);
    ear.rotation.z = -side * 0.3;
    const earI = add(new THREE.Mesh(G.cone(0.016, 0.055, 5), earIn), null, head, false);
    earI.position.set(0.035 * side, 0.068, -0.003); earI.rotation.z = -side * 0.3;
    add(new THREE.Mesh(G.sph(0.013, 8, 6), e.eyeMat), 'head', head, false).position.set(0.025 * side, 0.012, -0.055);
    const f = add(new THREE.Mesh(G.cone(0.005, 0.024, 4), fang), null, head, false);
    f.position.set(0.012 * side, -0.035, -0.05);
    f.rotation.x = Math.PI;
  }
  e._halo(head, cfg.emissive, 0.12, 0, 0.012, -0.07, false, 0.5);

  const wingGeo = cachedGeo('batWingGeo', () => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.05);
    s.lineTo(0.2, 0.11);
    s.lineTo(0.44, 0.06);
    s.lineTo(0.52, -0.08);
    s.lineTo(0.42, -0.04);
    s.lineTo(0.35, -0.15);
    s.lineTo(0.25, -0.07);
    s.lineTo(0.15, -0.14);
    s.lineTo(0.07, -0.06);
    s.lineTo(0, -0.07);
    s.closePath();
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  e.wings = [];
  for (const side of [-1, 1]) {
    const w = new THREE.Group();
    w.position.set(0.05 * side, 0.02, 0);
    w.scale.x = side;
    body.add(w);
    add(new THREE.Mesh(wingGeo, membrane), 'body', w, false);
    // 3 nervaduras óseas radiales por ala
    const b1 = add(new THREE.Mesh(G.cyl(0.006, 0.006, 0.45, 5), bone), null, w, false);
    b1.rotation.z = Math.PI / 2; b1.position.set(0.22, 0.002, -0.08);
    const b2 = add(new THREE.Mesh(G.cyl(0.004, 0.003, 0.24, 5), bone), null, w, false);
    b2.rotation.set(0, -0.45, Math.PI / 2); b2.position.set(0.28, 0.002, 0.04);
    const b3 = add(new THREE.Mesh(G.cyl(0.004, 0.003, 0.2, 5), bone), null, w, false);
    b3.rotation.set(0, -0.9, Math.PI / 2); b3.position.set(0.2, 0.002, 0.06);
    w.userData.side = side;
    e.wings.push(w);
  }
  e.legs = [];
  e.arms = [];
  e.gunTip.position.set(0, 0.06, -0.12);
  body.add(e.gunTip);
  e.centerY = 0.05;
  e.topY = 0.35;
}

function legSegment(e, parent, from, to, radius, mat, part = 'body') {
  const len = from.distanceTo(to);
  const m = e._add(new THREE.Mesh(G.cyl(radius * 0.8, radius, +len.toFixed(3), 8), mat), part, parent);
  m.position.copy(from).add(to).multiplyScalar(0.5);
  tmpV.copy(to).sub(from).normalize();
  m.quaternion.setFromUnitVectors(UP, tmpV);
  return m;
}

function buildSpider(e, cfg) {
  const body = e.body;
  const armor = e.mainMat;
  const accent = stdMat(cfg.accent, 0.5, 0.35);
  const dark = darkMat(), joint = jointMat(), silver = silverJointMat();
  const glow = glowMat(cfg.emissive, 3.0);
  const add = e._add.bind(e);

  // Cefalotórax blindado multifacético
  const head = new THREE.Group();
  head.position.set(0, 0.42, -0.16);
  body.add(head);
  e.head = head;
  add(new THREE.Mesh(G.rbox(0.27, 0.15, 0.27, 0.05), armor), 'head', head);
  add(new THREE.Mesh(G.rbox(0.21, 0.045, 0.21, 0.015), accent), 'head', head).position.y = 0.085;
  const eyes = [[-0.06, 0.03], [0.06, 0.03], [-0.035, -0.005], [0.035, -0.005], [-0.09, 0.0], [0.09, 0.0]];
  for (const [x, y] of eyes) {
    add(new THREE.Mesh(G.sph(0.02, 8, 6), e.eyeMat), 'head', head, false).position.set(x, y, -0.135);
  }
  const eh = e._halo(head, cfg.emissive, 0.24, 0, 0.015, -0.155, false, 0.55);
  eh.scale.set(0.28, 0.1, 1);

  if (cfg.boss) {
    // Corona blindada de la Reina Araña
    for (const sx of [-1, 0, 1]) {
      const cr = add(new THREE.Mesh(G.cone(0.032, 0.12, 5), accent), 'head', head);
      cr.position.set(sx * 0.08, 0.13, -0.04); cr.rotation.x = 0.2;
    }
  }

  // Quelíceros articulados que se abren al atacar
  e.mandibles = [];
  for (const side of [-1, 1]) {
    const md = add(new THREE.Mesh(G.cone(0.024, 0.11, 6), silver), 'head', head);
    md.position.set(0.05 * side, -0.06, -0.15);
    md.rotation.set(-Math.PI / 2 - 0.5, 0, side * 0.2);
    md.userData.side = side;
    e.mandibles.push(md);
  }

  // Abdomen segmentado con núcleo reactor trasero y anillos metálicos
  add(new THREE.Mesh(G.sph(0.22, 18, 14), armor), 'body').position.set(0, 0.5, 0.2);
  body.children[body.children.length - 1].scale.set(1, 0.78, 1.25);
  add(new THREE.Mesh(G.rbox(0.07, 0.03, 0.42, 0.01), accent), 'body').position.set(0, 0.67, 0.2);
  add(new THREE.Mesh(G.cyl(0.08, 0.08, 0.04, 14).rotateX(Math.PI / 2), joint), 'body').position.set(0, 0.52, 0.45);
  add(new THREE.Mesh(G.sph(0.065, 12, 10), glow), null, body, false).position.set(0, 0.52, 0.47);
  if (cfg.boss) {
    for (const sx of [-0.18, 0.18]) {
      add(new THREE.Mesh(G.sph(0.06, 10, 8), glow), null, body, false).position.set(sx, 0.55, 0.24);
    }
  }
  e._halo(body, cfg.emissive, 0.34, 0, 0.55, 0.49, true);
  add(new THREE.Mesh(G.cyl(0.07, 0.09, 0.1), joint), 'body').position.set(0, 0.46, 0.0);
  body.children[body.children.length - 1].rotation.x = Math.PI / 2;

  // 8 patas con pistón hidráulico y luz LED en rodilla
  e.spiderLegs = [];
  const angles = [0.8, 0.28, -0.22, -0.72];
  const knee = new THREE.Vector3(0.22, 0.2, 0);
  const foot = new THREE.Vector3(0.46, -0.42, 0);
  const origin = new THREE.Vector3();
  const pistonFrom = new THREE.Vector3(0.04, -0.05, 0);
  const pistonTo = new THREE.Vector3(0.18, 0.13, 0);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.1, 0.44, -0.12 + i * 0.09);
      const baseY = side > 0 ? angles[i] : Math.PI - angles[i];
      pivot.rotation.y = baseY;
      body.add(pivot);
      legSegment(e, pivot, origin, knee, 0.024, dark);
      legSegment(e, pivot, pistonFrom, pistonTo, 0.011, silver);
      legSegment(e, pivot, knee, foot, 0.018, armor);
      e._add(new THREE.Mesh(G.sph(0.036, 10, 8), accent), 'body', pivot).position.copy(knee);
      e._add(new THREE.Mesh(G.sph(0.014, 6, 6), glow), null, pivot, false).position.set(knee.x, knee.y + 0.03, 0);
      const tip = e._add(new THREE.Mesh(G.cone(0.016, 0.065, 6), silver), null, pivot);
      tip.position.copy(foot);
      tip.rotation.x = Math.PI;
      e.spiderLegs.push({ pivot, baseY, side, i, phase: (i % 2 === 0 ? 0 : Math.PI) + (side > 0 ? 0 : Math.PI) });
    }
  }

  if (cfg.turret) {
    const tur = new THREE.Group();
    tur.position.set(0, 0.62, -0.05);
    body.add(tur);
    add(new THREE.Mesh(G.rbox(cfg.boss ? 0.18 : 0.13, 0.085, 0.18, 0.02), dark), 'body', tur);
    if (cfg.boss) {
      for (const bx of [-0.04, 0.04]) {
        const b = add(new THREE.Mesh(G.cyl(0.015, 0.015, 0.24, 10), silver), 'body', tur);
        b.rotation.x = Math.PI / 2; b.position.set(bx, 0.01, -0.18);
      }
    } else {
      const barrel = add(new THREE.Mesh(G.cyl(0.016, 0.016, 0.2, 10), silver), 'body', tur);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.01, -0.16);
    }
    add(new THREE.Mesh(G.box(0.14, 0.012, 0.1), glow), null, tur, false).position.set(0, 0.048, 0);
    e.gunTip.position.set(0, 0.01, -0.28);
    tur.add(e.gunTip);
    e.turret = tur;
  } else {
    e.gunTip.position.set(0, -0.05, -0.2);
    head.add(e.gunTip);
  }
  e.legs = [];
  e.arms = [];
  e.centerY = 0.45;
  e.topY = 0.95;
}

const BUILDERS = { robot: buildRobot, zombie: buildZombie, vampire: buildVampire, bat: buildBat, spider: buildSpider };

/** Arma el enemigo con el modelo de Blender: una malla por pieza animada y un solo material. */
function buildRig(e, cfg) {
  const rig = createEnemyRig(e.typeKey, cfg, e.mainMat);
  if (!rig) return false;
  const { root, nodes } = rig;
  e.body.add(root);
  e.rigged = true;

  const headNode = nodes.Head || root;
  const headSet = new Set();
  headNode.traverse(o => headSet.add(o));
  root.traverse(o => {
    if (!o.isMesh) return;
    o.userData = { enemy: e, part: headSet.has(o) ? 'head' : 'body' };
    o.castShadow = true;
    o.onBeforeRender = e._syncEyes;
    e.hitMeshes.push(o);
  });

  e.head = headNode;
  e.legs = nodes.LegL ? [nodes.LegL, nodes.LegR] : [];
  e.shins = nodes.ShinL ? [nodes.ShinL, nodes.ShinR] : [];
  e.arms = nodes.ArmL ? [nodes.ArmL, nodes.ArmR] : [];
  e.fores = nodes.ForeL ? [nodes.ForeL, nodes.ForeR] : [];
  if (nodes.GunTip) e.gunTip = nodes.GunTip;

  const hands = (color, size) => {
    e.attackHalos = e.fores.map(f => {
      const h = e._halo(f, color, size, 0, -0.34, -0.03, false, 0.85);
      h.visible = false;
      return h;
    });
  };

  if (cfg.model === 'robot') {
    e.arms[0].rotation.x = 0.25; e.fores[0].rotation.x = 0.6;
    e.arms[1].rotation.x = 0.2; e.fores[1].rotation.x = 1.15;
    e._halo(root, cfg.emissive, 0.24, 0, 1.292, cfg.heavy ? -0.2 : -0.16, true);
    e._halo(headNode, cfg.emissive, 0.34, 0, 0.012, -0.14, false, 0.4).scale.set(0.32, 0.12, 1);
    e.centerY = 1.1; e.topY = 1.95;
  } else if (cfg.model === 'zombie') {
    e.torso = nodes.Torso; e.torso.rotation.x = -0.28;
    e.jaw = nodes.Jaw; e.jaw.rotation.x = 0.25;
    e.arms.forEach((a, i) => { a.rotation.x = 1.1; a.rotation.z = (i ? 1 : -1) * 0.08; });
    e.fores.forEach((f, i) => { f.rotation.x = i ? 0.35 : 0.15; });
    hands(0xff2020, 0.22);
    e._halo(headNode, cfg.emissive, 0.16, 0, 0.008, -0.115, false, 0.45).scale.set(0.18, 0.07, 1);
    if (cfg.attack === 'ranged') e._halo(e.torso, cfg.emissive, 0.3, 0, 0.5, -0.17, true, 0.6);
    if (cfg.heavy) e._halo(e.torso, cfg.emissive, 0.4, 0, 0.3, -0.2, true, 0.45);
    e.centerY = 1.05; e.topY = 1.85;
  } else if (cfg.model === 'vampire') {
    e.cape = nodes.Cape;
    e.fores.forEach(f => { f.rotation.x = 0.25; });
    hands(0xff2040, 0.22);
    e._halo(root, cfg.emissive, cfg.boss ? 0.2 : 0.13, 0, 1.405, -0.13, true);
    e._halo(headNode, cfg.emissive, 0.16, 0, 0.007, -0.1, false, 0.5).scale.set(0.16, 0.06, 1);
    e.centerY = 1.15; e.topY = 1.95;
  } else if (cfg.model === 'bat') {
    e.wings = [nodes.WingL, nodes.WingR]; e.tips = [nodes.TipL, nodes.TipR];
    e.wings.forEach((w, i) => { w.userData.side = i ? 1 : -1; });
    e._halo(headNode, cfg.emissive, 0.12, 0, 0.01, -0.055, false, 0.45);
    e.centerY = 0.05; e.topY = 0.35;
  } else if (cfg.model === 'spider') {
    const angles = [0.8, 0.28, -0.22, -0.72];
    e.spiderLegs = [];
    for (let idx = 0; idx < 8; idx++) {
      const pivot = nodes[`SpiderLeg${idx}`];
      const side = idx < 4 ? -1 : 1, i = idx % 4;
      const baseY = side > 0 ? angles[i] : Math.PI - angles[i];
      pivot.rotation.y = baseY;
      e.spiderLegs.push({ pivot, baseY, side, i, phase: (i % 2 === 0 ? 0 : Math.PI) + (side > 0 ? 0 : Math.PI) });
    }
    e.mandibles = [nodes.MandibleL, nodes.MandibleR];
    e.mandibles.forEach((m, i) => { m.userData.side = i ? 1 : -1; });
    if (nodes.Turret) e.turret = nodes.Turret;
    else { e.gunTip.position.set(0, -0.05, -0.2); headNode.add(e.gunTip); }
    e._halo(headNode, cfg.emissive, 0.24, 0, 0, -0.14, false, 0.4).scale.set(0.26, 0.09, 1);
    e._halo(root, cfg.emissive, 0.3, 0, 0.495, 0.45, true);
    e.centerY = 0.45; e.topY = 0.95;
  }
  return true;
}

// ======================================================================= Enemigo
/** Mecánicas propias de los jefes (solo offline: online los maneja el servidor). */
const BOSS_TIPS = {
  jefe: 'El escudo solo cae si le das al núcleo del pecho',
  conde: 'Se vuelve murciélagos: matalos a todos y queda aturdido',
  reina: 'Pone huevos: rompelos antes de que nazcan',
  abominacion: 'Cuando embiste, llenalo de tiros para que tropiece',
};
export const bossTip = (typeKey) => BOSS_TIPS[typeKey] || '';

export class Enemy {
  constructor(scene, position, opts = {}) {
    let typeKey = opts.type || 'soldado';
    if (opts.boss && !ENEMY_TYPES[typeKey]?.boss) typeKey = 'jefe';
    const cfg = ENEMY_TYPES[typeKey] || ENEMY_TYPES.soldado;

    this.scene = scene;
    this.typeKey = typeKey;
    this.cfg = cfg;
    this.isBoss = !!cfg.boss;
    this.showcase = !!opts.showcase;
    this.special = !!opts.special && this.isBoss;
    this.melee = cfg.attack === 'melee';

    this.maxHp = Math.round(cfg.hp * (opts.hpMult ?? 1));
    this.hp = this.maxHp;
    this.alive = true;
    this.removed = false;
    this.scale = cfg.scale;
    this.stopDist = this.melee ? (opts.meleeDist ?? 1.5) * (cfg.fly ? 0.8 : 1) + (cfg.heavy ? 0.3 : 0) : (opts.stopDist ?? 3);
    this.speed = (opts.speed ?? 0.7) * cfg.speedMult;
    this.baseSpeed = this.speed;
    this.stunT = 0;   // granada cegadora: tambalea y no ataca
    this.frozenT = 0; // granada de hielo: quieto
    this.slowT = 0;   // después del hielo: lento
    this.damage = Math.round((opts.damage ?? 10) * cfg.dmgMult);
    this.aimTime = (opts.aimTime ?? 1.3) * cfg.aimMult;
    this.windupTime = 0.65 * cfg.aimMult;

    this.state = this.showcase ? 'idle' : 'spawn';
    this.timer = 0;
    this.spawnT = 0;
    this.walkPhase = Math.random() * Math.PI * 2;
    this.zigzagPhase = Math.random() * Math.PI * 2;
    this.flash = 0;
    this.deathT = 0;
    this.hpBarTimer = this.isBoss ? 9999 : 0;
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.burstDidHit = false;
    this.lockedAim = new THREE.Vector3();
    this.hitMeshes = [];
    this.debris = [];
    this.halos = [];
    this.revived = false;
    this.downed = false;
    this.teleT = 3 + Math.random() * 3;
    this.summonT = 5 + Math.random() * 2;
    this.leapReady = true;
    this.leapFrom = new THREE.Vector3();
    this.leapTo = new THREE.Vector3();
    this.dropVel = 0;
    this.attackAnim = 0; // 0..1 (carga), -1 (golpe)
    // Reacción a los tiros
    this.kick = { hx: 0, hz: 0, tx: 0, tz: 0, ax: [0, 0] };
    this._applied = null;
    this.armDmg = [0, 0];
    this.armsLost = 0;
    this.limpT = 0; this.limpSide = 0;
    this.loose = [];      // brazos arrancados volando
    // Jefes
    this.hidden = false;  // el conde mientras es murciélagos: ni se ve ni recibe daño
    this.phases = [0.66, 0.33];
    this.shield = 0;
    this.eggT = 3;
    this.chargeT = 5;
    this.chargeDmg = 0;

    this.emissiveColor = new THREE.Color(cfg.emissive);
    const useRig = !!enemySource(cfg.model);
    this.mainMat = useRig ? makeEnemyMaterial(cfg) : makeMainMat(cfg);
    // Con el modelo de Blender los ojos no son otro material: se copian a un uniform antes de dibujar
    this.eyeMat = useRig ? { emissive: new THREE.Color(cfg.emissive), emissiveIntensity: 2.4, dispose() {} } : new THREE.MeshStandardMaterial({
      color: 0x111111, emissive: cfg.emissive, emissiveIntensity: 2.4, toneMapped: false, side: THREE.DoubleSide,
    });

    const root = new THREE.Group();
    root.position.copy(position);
    this.root = root;
    const body = new THREE.Group();
    body.scale.setScalar(this.scale);
    root.add(body);
    this.body = body;
    this.gunTip = new THREE.Object3D();

    if (useRig) {
      const uEye = this.mainMat.userData.u.uEye.value, eye = this.eyeMat;
      this._syncEyes = () => { uEye.copy(eye.emissive).multiplyScalar(eye.emissiveIntensity * 0.75); };
      buildRig(this, cfg);
    } else BUILDERS[cfg.model](this, cfg);

    this.muzzleSprite = new THREE.Sprite(muzzleSpriteMat);
    this.muzzleSprite.scale.setScalar(0.24);
    this.muzzleSprite.visible = false;
    this.gunTip.add(this.muzzleSprite);
    this.muzzleT = 0;

    // Láser de aviso (solo a distancia)
    this.laser = null;
    this.laserGlow = null;
    if (!this.melee && !this.showcase) {
      const lc = cfg.laserColor ?? 0xff2020;
      this.laser = new THREE.Mesh(laserGeo, new THREE.MeshBasicMaterial({ color: lc, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
      this.laserGlow = new THREE.Mesh(laserGlowGeo, new THREE.MeshBasicMaterial({
        color: lc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      this.laser.visible = false;
      this.laserGlow.visible = false;
      if (cfg.shotWidth) { this.laser.scale.x = this.laser.scale.y = 2; }
      scene.add(this.laser);
      scene.add(this.laserGlow);
    }

    const shadow = new THREE.Mesh(cachedGeo('shadowPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), shadowMaterial());
    shadow.scale.set(0.95 * this.scale, 1, 0.95 * this.scale);
    shadow.position.y = 0.005;
    root.add(shadow);
    this.shadow = shadow;

    if (!this.showcase) {
      this.hpGroup = new THREE.Group();
      this.hpGroup.visible = this.isBoss;
      this.hpBg = new THREE.Sprite(hpBgMat);
      this.hpBg.scale.set(0.54, 0.065, 1);
      this.hpBg.renderOrder = 30;
      this.hpGroup.add(this.hpBg);
      this.hpFill = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x36d26b, depthTest: false }));
      this.hpFill.center.set(0, 0.5);
      this.hpFill.position.set(-0.25, 0, 0);
      this.hpFill.scale.set(0.5, 0.04, 1);
      this.hpFill.renderOrder = 31;
      this.hpGroup.add(this.hpFill);
      if (this.isBoss) this.hpGroup.scale.setScalar(1.6);
      scene.add(this.hpGroup);

      // Aparición
      if (cfg.spawn === 'drop') {
        root.position.y += 2.6;
        this.dropVel = 0;
      } else {
        body.scale.set(this.scale, 0.01, this.scale);
        if (cfg.spawn === 'beam') {
          this.mainMat.emissive.copy(this.emissiveColor);
          this.mainMat.emissiveIntensity = 2.0;
        }
      }
    }
    if (cfg.fly) this.flyBase = 1.15 + Math.random() * 0.3;
    if (this.special && typeKey === 'jefe') this._makeShield();
    scene.add(root);
  }

  _add(mesh, part, parent = this.body, shadow = true) {
    mesh.userData = { enemy: this, part };
    mesh.castShadow = shadow;
    mesh.receiveShadow = false;
    parent.add(mesh);
    if (part) this.hitMeshes.push(mesh);
    return mesh;
  }

  _halo(parent, color, size, x, y, z, pulse = false, opacity = 0.7) {
    const s = new THREE.Sprite(haloMat(color, opacity));
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    s.userData.baseSize = size;
    s.userData.pulse = pulse;
    parent.add(s);
    this.halos.push(s);
    return s;
  }

  /** Altura del centro del cuerpo en el mundo. */
  centerWorld(out = new THREE.Vector3()) {
    out.copy(this.root.position);
    out.y += this.centerY * this.scale;
    return out;
  }

  get headHeight() { return this.topY * this.scale; }

  get telegraphing() { return this.state === 'aim' || this.state === 'windup' || this.state === 'roar' || this.state === 'charge'; }

  hideTelegraph() {
    if (this.laser) { this.laser.visible = false; this.laserGlow.visible = false; }
    this.eyeMat.emissive.copy(this.emissiveColor);
  }

  /** Animación pasiva para el menú principal. */
  idle(dt, t) {
    this.head.rotation.y = Math.sin(t * 0.9 + this.walkPhase) * 0.25;
    this.body.position.y = Math.sin(t * 2.0 + this.walkPhase) * 0.015 + (this.cfg.fly ? 1.2 + Math.sin(t * 3) * 0.08 : 0);
    this._pulseHalos(t);
    this._modelAnim(dt, false, t);
  }

  _pulseHalos(t) {
    const pulse = 0.8 + 0.2 * Math.sin(t * 4 + this.walkPhase);
    for (const h of this.halos) if (h.userData.pulse) h.scale.setScalar(h.userData.baseSize * pulse);
  }

  /**
   * Aplica daño. Devuelve true si este disparo lo mató.
   * Zombis: si el golpe letal no es a la cabeza, caen y se levantan (this.justDowned = true).
   */
  hit(amount, impulseDir = null, headshot = false) {
    if (!this.alive || this.hidden) return false;
    // El conde no baja de cada umbral de una: ahí se transforma en murciélagos
    if (this.special && this.typeKey === 'conde' && this.phases.length && this.hp - amount <= this.maxHp * this.phases[0]) {
      amount = this.hp - this.maxHp * this.phases.shift();
      this._toBats = true;
      this.frozenT = this.stunT = 0;
      this.body.rotation.z = 0;
    }
    this.chargeDmg += amount;
    this.flash = 0.08;
    this.hpBarTimer = this.isBoss ? 9999 : 3.0;

    if (this.downed) {
      // En el piso: cualquier golpe lo remata
      this.hp = 0;
    } else {
      this.hp -= amount;
    }
    this._updateHpBar();

    if ((this.state === 'aim' || this.state === 'windup') && !this.isBoss && Math.random() < 0.35) {
      this.setState('cooldown', 0.6 + Math.random() * 0.6);
      this.hideTelegraph();
    }

    if (this.hp <= 0) {
      if (this.cfg.revive && !this.revived && !this.downed && !headshot && !this.showcase) {
        this.downed = true;
        this.justDowned = true;
        this.hp = 1;
        this.hideTelegraph();
        this.setState('downed', 3.2);
        return false;
      }
      this.alive = false;
      this.downed = false;
      this.setState('dead', 0);
      this.hideTelegraph();
      for (const h of this.halos) h.visible = false;
      if (this.hpGroup) this.hpGroup.visible = false;
      this.eyeMat.emissive.setHex(0x220000);
      this._pendingBreak = { impulseDir: impulseDir ? impulseDir.clone() : null, headshot };
      return true;
    }

    // Vampiros: a veces esquivan desvaneciéndose
    if (this.cfg.teleport && this.cfg.model === 'vampire' && !this.isBoss && Math.random() < 0.18 && this.state !== 'spawn') {
      this.teleT = 0;
    }
    return false;
  }

  // ------------------------------------------------ Efectos de granadas
  _canBeAffected() {
    return this.alive && !this.hidden && !this.showcase && this.state !== 'downed' && this.state !== 'rising';
  }

  /** Granada cegadora. Los jefes se recuperan en la mitad del tiempo. */
  stun(t) {
    if (!this._canBeAffected()) return;
    this.stunT = Math.max(this.stunT, t * (this.isBoss ? 0.5 : 1));
    this.hideTelegraph();
  }

  /** Granada de hielo: quieto un rato y después lento. */
  freeze(t) {
    if (!this._canBeAffected()) return;
    const tt = t * (this.isBoss ? 0.5 : 1);
    this.frozenT = Math.max(this.frozenT, tt);
    this.slowT = Math.max(this.slowT, tt + 2.5);
    this.hideTelegraph();
  }

  get frozen() { return this.frozenT > 0; }

  /** Devuelve true si el efecto lo tiene ocupado este cuadro (no se mueve ni ataca). */
  _updateStatus(dt, now, fx) {
    if (this.slowT > 0) this.slowT -= dt;
    this.speed = this.baseSpeed * (this.slowT > 0 && this.frozenT <= 0 ? 0.45 : 1) * (this.limpT > 0 ? 0.55 : 1);
    if (this.frozenT <= 0 && this.stunT <= 0) return false;
    const st = this.state;
    if (st === 'spawn' || st === 'downed' || st === 'rising' || st === 'blinkOut' || st === 'blinkIn' || st === 'leap') return false;
    this.hideTelegraph();
    if (this.frozenT > 0) {
      this.frozenT -= dt;
      this.mainMat.emissive.setHex(0x9fe8ff);
      this.mainMat.emissiveIntensity = 0.95;
      if (fx && Math.random() < dt * 8) {
        this.centerWorld(tmpV);
        fx.sparks.emit({
          pos: { x: tmpV.x + (Math.random() - 0.5) * 0.5, y: tmpV.y + (Math.random() - 0.5) * 0.6, z: tmpV.z + (Math.random() - 0.5) * 0.5 },
          vel: { x: (Math.random() - 0.5) * 0.3, y: 0.4 + Math.random() * 0.4, z: (Math.random() - 0.5) * 0.3 },
          color: 0xbff0ff, size: 0.045, sizeEnd: 0, life: 0.45,
        });
      }
      if (this.frozenT <= 0) this.setState('cooldown', 0.4);
    } else {
      this.stunT -= dt;
      this.body.rotation.z = Math.sin(now * 9 + this.walkPhase) * 0.16;
      this.eyeMat.emissiveIntensity = Math.sin(now * 22) > 0 ? 0.3 : 2.4;
      if (fx && Math.random() < dt * 10) {
        fx.sparks.emit({
          pos: { x: this.root.position.x + (Math.random() - 0.5) * 0.3, y: this.root.position.y + this.headHeight, z: this.root.position.z + (Math.random() - 0.5) * 0.3 },
          vel: { x: (Math.random() - 0.5) * 0.8, y: 0.6 + Math.random() * 0.6, z: (Math.random() - 0.5) * 0.8 },
          color: 0xffe066, size: 0.04, sizeEnd: 0, life: 0.3,
        });
      }
      if (this.stunT <= 0) {
        this.body.rotation.z = 0;
        this.eyeMat.emissiveIntensity = 2.4;
        this.setState('cooldown', 0.4);
      }
    }
    return true;
  }

  // ------------------------------------------------ Sincronización con el servidor (enemigos compartidos)
  /** Vida que informa el servidor (incluye el daño de los demás jugadores). */
  netSetHp(hp) {
    if (!this.alive || this.downed || !(hp < this.hp)) return;
    this.hp = hp;
    this.hpBarTimer = this.isBoss ? 9999 : 3.0;
    this._updateHpBar();
  }

  /** Otro jugador lo derribó (zombis). */
  netDown() {
    if (!this.alive || this.downed || this.revived || !this.cfg.revive) return;
    this.hp = 1;
    this.hit(1, null, false);
    this.justDowned = false;
  }

  /** El servidor confirmó su muerte. Devuelve true si seguía vivo en esta pantalla. */
  netKill(headshot = false) {
    if (!this.alive) return false;
    this.downed = true; // así hit() lo remata sin volver a derribarlo
    this.hit(1, null, headshot);
    return true;
  }

  _updateHpBar() {
    if (!this.hpFill) return;
    const ratio = Math.max(0, this.hp / this.maxHp);
    this.hpFill.scale.x = Math.max(0.001, 0.5 * ratio);
    if (ratio > 0.5) this.hpFill.material.color.setHex(0x36d26b);
    else if (ratio > 0.25) this.hpFill.material.color.setHex(0xffd23f);
    else this.hpFill.material.color.setHex(0xff2d2d);
  }

  // ------------------------------------------------ Reacción a los tiros
  /**
   * El cuerpo acusa el golpe según dónde pega: la cabeza va hacia atrás, el brazo se sacude, la pierna renguea.
   * parts: Map nombre de pieza → daño. Devuelve 'arm' si le arrancó un brazo (zombis).
   */
  react(parts, dir) {
    if (!this.alive || this.downed || this.hidden || this.state === 'spawn') return null;
    const K = this.kick, k = this.isBoss ? 0.3 : this.cfg.heavy ? 0.55 : 1;
    let result = null;
    for (const [name, dmg] of parts) {
      const arm = /^(Arm|Fore)[LR]$/.test(name) ? (name.endsWith('R') ? 1 : 0) : -1;
      if (name === 'Head' || name === 'Jaw' || name.startsWith('Mandible')) {
        K.hx = Math.min(0.75, K.hx + 0.6 * k);
        K.hz = (Math.random() - 0.5) * 0.6 * k;
        K.tx = Math.min(0.3, K.tx + 0.1 * k);
      } else if (arm >= 0) {
        K.ax[arm] = Math.max(-1.1, K.ax[arm] - 0.8 * k);
        K.tz = (arm ? -1 : 1) * 0.1 * k;
        this.armDmg[arm] += dmg;
        if (this.rigged && this.cfg.model === 'zombie' && !this.isBoss && this.arms[arm].isMesh && this.armDmg[arm] >= this.maxHp * 0.3) {
          this._sever(arm, dir);
          result = 'arm';
        }
      } else if (/^(Leg|Shin)[LR]$|^SpiderLeg/.test(name)) {
        if (this.isBoss) continue;
        if (this.limpT <= 0) K.tx = -0.28 * k; // tropieza hacia adelante
        this.limpT = this.cfg.model === 'spider' ? 1.6 : 3.5;
        this.limpSide = name.endsWith('R') ? 1 : 0;
      } else {
        K.tx = Math.min(0.3, K.tx + 0.13 * k);
        K.tz = (Math.random() - 0.5) * 0.16 * k;
      }
    }
    return result;
  }

  /** Arranca un brazo: sale volando y el zombi sigue, pero pega menos. */
  _sever(i, dir) {
    const arm = this.arms[i];
    this._unreact();
    this.scene.attach(arm);
    arm.traverse(o => { if (o.isMesh) o.castShadow = false; });
    const gone = new Set();
    arm.traverse(o => gone.add(o));
    this.hitMeshes = this.hitMeshes.filter(m => !gone.has(m));
    this.halos = this.halos.filter(h => !gone.has(h));
    // Piezas vacías en su lugar: la animación sigue funcionando sin preguntar por el brazo
    this.arms[i] = new THREE.Object3D();
    this.fores[i] = new THREE.Object3D();
    if (this.attackHalos) {
      this.attackHalos[i].visible = false;
      this.attackHalos[i] = new THREE.Object3D();
      this.attackHalos[i].userData.baseSize = 1;
    }
    const vel = new THREE.Vector3((Math.random() - 0.5) * 1.5, 2.4 + Math.random(), (Math.random() - 0.5) * 1.5);
    if (dir) vel.addScaledVector(dir, 1.6);
    this.loose.push({ mesh: arm, vel, ang: new THREE.Vector3(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5), t: 0, scale: arm.scale.clone() });
    this.armsLost++;
    this.damage = Math.round(this.damage * 0.65);
  }

  _updateLoose(dt, floorY) {
    for (const d of this.loose) {
      d.t += dt;
      d.vel.y -= 9.8 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += d.ang.x * dt; d.mesh.rotation.y += d.ang.y * dt; d.mesh.rotation.z += d.ang.z * dt;
      if (d.mesh.position.y < floorY + 0.05) {
        d.mesh.position.y = floorY + 0.05;
        d.vel.y = Math.abs(d.vel.y) * 0.25; d.vel.x *= 0.6; d.vel.z *= 0.6;
        d.ang.multiplyScalar(0.4);
      }
      if (d.t > 3) d.mesh.scale.copy(d.scale).multiplyScalar(Math.max(0.001, 1 - (d.t - 3) / 0.6));
      if (d.t > 3.6) { this.scene.remove(d.mesh); d.done = true; }
    }
    if (this.loose[0].done) this.loose = this.loose.filter(d => !d.done);
  }

  /** La reacción se suma a la animación al final del cuadro y se quita al empezar el siguiente. */
  _unreact() {
    if (!this._applied) return;
    for (const [o, x, z] of this._applied) { o.rotation.x -= x; o.rotation.z -= z; }
    this._applied = null;
  }

  _applyReact(dt) {
    const K = this.kick, f = Math.pow(0.004, dt);
    const limp = this.limpT > 0 && this.legs?.length;
    if (!limp && Math.abs(K.hx) + Math.abs(K.tx) + Math.abs(K.tz) + Math.abs(K.ax[0]) + Math.abs(K.ax[1]) < 0.004) return;
    const list = [], add = (o, x, z) => { if (o) { o.rotation.x += x; o.rotation.z += z; list.push([o, x, z]); } };
    add(this.head, K.hx, K.hz);
    add(this.torso || this.body, K.tx, K.tz + (limp ? Math.sin(this.walkPhase) * 0.13 : 0));
    if (this.arms?.length) { add(this.arms[0], K.ax[0], 0); add(this.arms[1], K.ax[1], 0); }
    if (limp && this.shins?.length) add(this.shins[this.limpSide], -0.45, 0);
    this._applied = list;
    K.hx *= f; K.hz *= f; K.tx *= f; K.tz *= f; K.ax[0] *= f; K.ax[1] *= f;
  }

  // ------------------------------------------------ Mecánicas de los jefes
  _makeShield() {
    this.shieldMax = this.shield = Math.round(this.maxHp * 0.3);
    this.shieldT = 0;
    this.shieldFlash = 0;
    const m = new THREE.Mesh(cachedGeo('bossShield', () => new THREE.SphereGeometry(1, 24, 16)), new THREE.MeshBasicMaterial({
      color: 0x38c8ff, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    m.scale.set(0.66, 1.08, 0.56);
    m.position.y = 1.0;
    m.renderOrder = 5;
    this.body.add(m);
    this.bubble = m;
    // Núcleo: blanco invisible delante del pecho
    const core = new THREE.Mesh(cachedGeo('bossCore', () => new THREE.SphereGeometry(0.13, 10, 8)), m.material);
    core.position.set(0, 1.292, -0.2);
    core.visible = false;
    core.userData = { enemy: this, part: 'core' };
    this.body.add(core);
    this.core = core;
    this.hitMeshes.push(core);
    this.coreHalo = this._halo(this.body, 0x60f0ff, 0.42, 0, 1.292, -0.26, true, 0.9);
  }

  /** Daño contra el escudo. Devuelve 'core' (le diste al núcleo), 'broken' (cayó) o 'blocked'. */
  absorb(dmg, core, boom) {
    this.shieldFlash = 1;
    if (!core && !boom) return 'blocked';
    this.shield -= core ? dmg : dmg * 0.4;
    if (this.shield > 0) return core ? 'core' : 'blocked';
    this.shield = 0;
    this.shieldT = 11;
    this.hideTelegraph();
    this.stunT = 2.5;
    return 'broken';
  }

  _bossUpdate(dt, ctx, dist, active) {
    if (this.bubble) {
      this.shieldFlash = Math.max(0, this.shieldFlash - dt * 4);
      if (this.shield <= 0 && this.hp > this.maxHp * 0.2) {
        this.shieldT -= dt;
        if (this.shieldT <= 0) { this.shield = this.shieldMax; this.shieldFlash = 1; ctx.onShieldUp?.(this); }
      }
      this.bubble.visible = this.shield > 0;
      this.coreHalo.visible = this.shield > 0;
      this.bubble.material.opacity = 0.07 + 0.09 * (this.shield / this.shieldMax) + this.shieldFlash * 0.25;
    }
    if (this._toBats && this.state !== 'spawn' && this.state !== 'blinkOut' && this.state !== 'blinkIn') {
      this._toBats = false;
      this.hideTelegraph();
      this.attackAnim = 0;
      this.hidden = true;
      this.body.visible = this.shadow.visible = false;
      ctx.onTeleport?.(this, this.root.position);
      this.bats = ctx.spawnBats?.(this.root.position, 4) || [];
      this.batPos = this.root.position.clone();
      this.setState('bats', 10);
      return;
    }
    if (!active) return;
    if (this.typeKey === 'reina') {
      this.eggT -= dt;
      if (this.eggT <= 0) { this.eggT = 10; ctx.layEggs?.(this, 3); }
    } else if (this.typeKey === 'abominacion') {
      this.chargeT -= dt;
      if (this.chargeT <= 0 && dist > this.stopDist + 1.2) {
        this.chargeT = 9 + Math.random() * 3;
        this.chargeDmg = 0;
        this.attackAnim = 0;
        this.eyeMat.emissive.setHex(0xff2020);
        this.setState('roar', 1.2);
        ctx.onRoar?.(this);
      }
    }
  }

  /** Vuelve de ser murciélagos; si el jugador los mató a todos, aparece aturdido. */
  _fromBats(ctx, floorY, beaten) {
    this.root.position.set(this.batPos.x, floorY, this.batPos.z);
    this.hidden = false;
    this.body.visible = this.shadow.visible = true;
    this.bats = null;
    this.teleT = 4;
    if (beaten) { this.stunT = 3; ctx.onBossBroken?.(this, '¡ATURDIDO!'); }
    ctx.onTeleportIn?.(this, this.root.position);
    this.setState('blinkIn', 0.22);
  }

  /** Desaparece sin contar como baja. */
  vanish(ctx) {
    ctx.onTeleportIn?.(this, this.root.position);
    this.alive = false;
    this.dispose();
  }

  _dropBossParts() {
    if (!this.bubble) return;
    this.body.remove(this.bubble, this.core, this.coreHalo);
    this.bubble.material.dispose();
    this.bubble = null;
  }

  breakApart(impulseDir, headshot, floorY = 0, fx = null) {
    this._dropBossParts();
    this.shadow.visible = false;
    this.mainMat.emissiveIntensity = 0; // sin el destello del impacto o de la aparición en los pedazos
    const style = this.cfg.death;
    this.centerWorld(tmpV);

    if (style === 'ash') {
      // Se deshace en cenizas: sin escombros
      if (fx) {
        fx.mist(this.root.position, this.cfg.blood ?? 0x7a0010, this.topY * this.scale, 18);
        fx.impact(tmpV, this.cfg.emissive, 0.4 * this.scale);
        fx.decal('blood', this.root.position, 1.0 * this.scale, floorY, 8.0);
      }
      return;
    }

    const meshes = [];
    this.body.traverse(o => { if (o.isMesh) meshes.push(o); });
    const headSet = new Set();
    this.head.traverse(o => { if (o.isMesh) headSet.add(o); });
    const gore = style === 'gore';

    for (const m of meshes) this.scene.attach(m);
    for (const m of meshes) {
      m.castShadow = false;
      const isHead = headSet.has(m);
      const sp = (gore ? 1.0 : 1.5) + Math.random() * (gore ? 1.6 : 2.5);
      const ang = Math.random() * Math.PI * 2;
      const vel = new THREE.Vector3(
        Math.cos(ang) * sp,
        (isHead && headshot ? 4.2 : gore ? 1.4 : 2.0) + Math.random() * 2.0,
        Math.sin(ang) * sp
      );
      if (impulseDir) vel.addScaledVector(impulseDir, 2.2);
      this.debris.push({
        mesh: m,
        vel,
        ang: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12),
        baseScale: m.scale.clone(),
        floorY,
      });
    }

    if (fx) {
      if (gore) {
        fx.blood(tmpV, this.cfg.blood ?? 0x5a0606, 26, 0.07 * this.scale);
        fx.decal('blood', this.root.position, 1.15 * this.scale, floorY, 9.5);
        if (headshot) {
          this.head.getWorldPosition(tmpV2);
          fx.blood(tmpV2, this.cfg.blood ?? 0x5a0606, 18, 0.06);
        }
      } else {
        fx.impact(tmpV, this.cfg.emissive, 0.45 * this.scale);
        fx.decal('oil', this.root.position, 1.05 * this.scale, floorY, 9.0);
        for (let i = 0; i < 6; i++) {
          fx.smoke.emit({
            pos: tmpV,
            vel: { x: (Math.random() - 0.5) * 1.5, y: 0.8 + Math.random() * 1.2, z: (Math.random() - 0.5) * 1.5 },
            color: 0x444850, size: 0.2, sizeEnd: 0.7, life: 0.7 + Math.random() * 0.4, alphaStart: 0.45,
          });
        }
      }
    }
  }

  setState(s, t) { this.state = s; this.timer = t; }

  update(dt, ctx) {
    const root = this.root;
    const cfg = this.cfg;
    this.timer -= dt;
    const floorY = ctx.floorY ?? 0;
    const now = performance.now() * 0.001;
    this._unreact();
    if (this.limpT > 0) this.limpT -= dt;
    if (this.loose.length) this._updateLoose(dt, floorY);

    if (this._pendingBreak) {
      const b = this._pendingBreak;
      this._pendingBreak = null;
      this.breakApart(b.impulseDir, b.headshot, floorY, ctx.fx);
      if (cfg.explode) ctx.onDeathExplode?.(this);
    }

    if (this.muzzleT > 0) {
      this.muzzleT -= dt;
      if (this.muzzleT <= 0) this.muzzleSprite.visible = false;
    }

    if (this.state === 'dead') {
      this.deathT += dt;
      if (cfg.death === 'ash') {
        const k = Math.min(1, this.deathT / 0.6);
        this.body.scale.set(this.scale * (1 - k * 0.6), this.scale * Math.max(0.01, 1 - k), this.scale * (1 - k * 0.6));
        if (ctx.fx && this.deathT < 0.7) {
          ctx.fx.ash(root.position, this.topY * this.scale * (1 - k));
          ctx.fx.ash(root.position, this.topY * this.scale * (1 - k));
        }
        if (this.deathT >= 0.75) this.dispose();
        return;
      }
      const shrink = this.deathT > 1.6 ? Math.max(0.001, 1 - (this.deathT - 1.6) / 0.6) : 1;
      for (const d of this.debris) {
        d.vel.y -= 9.8 * dt;
        d.mesh.position.addScaledVector(d.vel, dt);
        d.mesh.rotation.x += d.ang.x * dt;
        d.mesh.rotation.y += d.ang.y * dt;
        d.mesh.rotation.z += d.ang.z * dt;
        if (d.mesh.position.y < d.floorY + 0.04) {
          d.mesh.position.y = d.floorY + 0.04;
          d.vel.y = Math.abs(d.vel.y) * 0.3;
          d.vel.x *= 0.65;
          d.vel.z *= 0.65;
          d.ang.multiplyScalar(0.5);
        }
        if (shrink < 1) d.mesh.scale.copy(d.baseScale).multiplyScalar(shrink);
      }
      if (this.deathT >= 2.2) this.dispose();
      return;
    }

    // Destello de impacto
    if (this.flash > 0) {
      this.flash -= dt;
      this.mainMat.emissive.setHex(this.flash > 0 ? 0xffffff : 0x000000);
      this.mainMat.emissiveIntensity = this.flash > 0 ? 0.9 : 0;
    } else if (this.state !== 'spawn') {
      this.mainMat.emissiveIntensity = 0;
    }

    this._pulseHalos(now);

    // Daño visual progresivo cuando el enemigo baja del 50 % de vida
    if (this.alive && !this.hidden && !this.showcase && this.state !== 'spawn' && this.hp < this.maxHp * 0.5 && ctx.fx) {
      const dmgRatio = 1 - this.hp / (this.maxHp * 0.5);
      const isMech = cfg.model === 'robot' || cfg.model === 'spider';
      if (isMech) {
        // Visor parpadeante + chispas eléctricas y humo oscuro
        if (!this.telegraphing) {
          this.eyeMat.emissiveIntensity = Math.sin(now * 28 + this.walkPhase) > -0.3 ? 2.4 : 0.4;
        }
        if (Math.random() < dt * (3.5 + dmgRatio * 6)) {
          this.centerWorld(tmpV);
          ctx.fx.sparks.emit({
            pos: { x: tmpV.x + (Math.random() - 0.5) * 0.35, y: tmpV.y + (Math.random() - 0.3) * 0.4, z: tmpV.z + (Math.random() - 0.5) * 0.35 },
            vel: { x: (Math.random() - 0.5) * 2.2, y: 1.0 + Math.random() * 1.5, z: (Math.random() - 0.5) * 2.2 },
            color: Math.random() < 0.5 ? 0x60e8ff : 0xffd060, size: 0.045, sizeEnd: 0, life: 0.28, gravity: 9.8,
          });
        }
        if (Math.random() < dt * (2.5 + dmgRatio * 4)) {
          this.centerWorld(tmpV);
          ctx.fx.smoke.emit({
            pos: { x: tmpV.x, y: tmpV.y + 0.25 * this.scale, z: tmpV.z },
            vel: { x: (Math.random() - 0.5) * 0.3, y: 0.65 + Math.random() * 0.5, z: (Math.random() - 0.5) * 0.3 },
            color: 0x262a32, size: 0.14, sizeEnd: 0.48, life: 0.85, drag: 1.2, alphaStart: 0.42,
          });
        }
      } else if (cfg.model === 'zombie') {
        if (Math.random() < dt * (3.0 + dmgRatio * 4)) {
          this.centerWorld(tmpV);
          ctx.fx.smoke.emit({
            pos: { x: tmpV.x + (Math.random() - 0.5) * 0.25, y: tmpV.y, z: tmpV.z + (Math.random() - 0.5) * 0.25 },
            vel: { x: (Math.random() - 0.5) * 0.4, y: 0.2, z: (Math.random() - 0.5) * 0.4 },
            color: cfg.blood ?? 0x5a0606, size: 0.045, sizeEnd: 0.02, life: 0.45, gravity: 9.8, alphaStart: 0.9,
          });
        }
      } else {
        // Vampiros y murciélagos: bruma oscura carmesí
        if (Math.random() < dt * (3.0 + dmgRatio * 5)) {
          this.centerWorld(tmpV);
          ctx.fx.smoke.emit({
            pos: { x: tmpV.x + (Math.random() - 0.5) * 0.3, y: tmpV.y, z: tmpV.z + (Math.random() - 0.5) * 0.3 },
            vel: { x: (Math.random() - 0.5) * 0.4, y: 0.45 + Math.random() * 0.4, z: (Math.random() - 0.5) * 0.4 },
            color: 0x450610, size: 0.15, sizeEnd: 0.45, life: 0.65, drag: 1.5, alphaStart: 0.45,
          });
        }
      }
    }

    if (this.hpGroup) {
      if (!this.isBoss && this.hpBarTimer > 0) this.hpBarTimer -= dt;
      this.hpGroup.visible = !this.hidden && (this.isBoss || this.hpBarTimer > 0);
      if (this.hpGroup.visible && ctx.camera) {
        this.hpGroup.position.set(root.position.x, root.position.y + (this.topY + 0.15) * this.scale, root.position.z);
        this.hpGroup.quaternion.copy(ctx.camera.quaternion);
      }
    }

    if (this._updateStatus(dt, now, ctx.fx)) return;

    // Vuelo (murciélagos)
    if (cfg.fly && this.state !== 'spawn') {
      const targetY = floorY + this.flyBase + Math.sin(now * 3 + this.walkPhase) * 0.12;
      root.position.y += (targetY - root.position.y) * Math.min(1, dt * 3);
      const h = root.position.y - floorY;
      this.shadow.position.y = -h + 0.005;
      const s = 0.6 * Math.max(0.3, 1 - h * 0.35);
      this.shadow.scale.set(s, 1, s);
    }

    // Mirar al jugador
    tmpV.copy(ctx.playerPos).sub(root.position);
    tmpV.y = 0;
    const dist = tmpV.length();
    if (this.state !== 'downed' && this.state !== 'rising') {
      const targetYaw = Math.atan2(-tmpV.x, -tmpV.z);
      let dy = targetYaw - root.rotation.y;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      root.rotation.y += dy * Math.min(1, dt * 6);
    }

    const headH = ctx.playerPos.y - root.position.y;
    const pitch = Math.atan2(headH - this.centerY * 1.2 * this.scale, Math.max(dist, 0.5));
    if (cfg.model === 'robot') {
      const aim = this.state === 'aim' || this.state === 'burst', ka = Math.min(1, dt * 8);
      if (this.rigged) {
        // El rifle sigue la línea del antebrazo: codo + hombro = horizontal + inclinación hacia el jugador
        const armT = aim ? 0.5 + pitch * 0.5 : 0.2, foreT = aim ? Math.PI / 2 + pitch - armT : 1.15;
        this.arms[1].rotation.x += (armT - this.arms[1].rotation.x) * ka;
        this.fores[1].rotation.x += (foreT - this.fores[1].rotation.x) * ka;
        this.arms[0].rotation.z += ((aim ? 0.45 : 0) - this.arms[0].rotation.z) * ka;
      } else this.arms[1].rotation.x = THREE.MathUtils.lerp(this.arms[1].rotation.x, aim ? pitch : -0.2, ka);
      this.head.rotation.x = pitch * 0.45;
    } else if (cfg.model === 'spider' && this.turret) {
      this.turret.rotation.x = THREE.MathUtils.lerp(this.turret.rotation.x, this.state === 'aim' ? -pitch : 0, Math.min(1, dt * 8));
    }

    // Habilidades: invocar y teletransporte
    const active = this.state === 'approach' || this.state === 'cooldown';
    if (cfg.summon && active && !(this.special && this.typeKey !== 'abominacion')) {
      this.summonT -= dt;
      if (this.summonT <= 0) {
        this.summonT = 6.5 + Math.random() * 2;
        ctx.spawnMinion?.(cfg.summon, root.position, 2);
      }
    }
    if (cfg.teleport && active) {
      this.teleT -= dt;
      if (this.teleT <= 0 && dist > this.stopDist * 0.8) {
        this.teleT = (this.isBoss ? 4 : 3.5) + Math.random() * 3;
        this.setState('blinkOut', 0.22);
        ctx.onTeleport?.(this, root.position);
      }
    }

    if (this.special) this._bossUpdate(dt, ctx, dist, active);

    let walking = false;

    switch (this.state) {
      case 'bats': {
        let left = 0;
        for (const b of this.bats) if (b.alive) { left++; this.batPos.copy(b.root.position); }
        if (left === 0) this._fromBats(ctx, floorY, this.bats.length > 0);
        else if (this.timer <= 0) {
          this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.05 * left));
          this._updateHpBar();
          for (const b of this.bats) if (b.alive) b.vanish(ctx);
          this._fromBats(ctx, floorY, false);
        }
        break;
      }
      case 'roar':
      case 'charge': {
        // Embestida: si le entra suficiente daño, tropieza y queda aturdido
        if (this.chargeDmg >= this.maxHp * 0.12) {
          this.attackAnim = 0;
          this.kick.tx = -0.5;
          this.hideTelegraph();
          this.eyeMat.emissiveIntensity = 2.4;
          this.stunT = 3;
          this.setState('cooldown', 0.4);
          ctx.onBossBroken?.(this, '¡TROPEZÓ!');
          break;
        }
        if (this.state === 'roar') {
          this.attackAnim = 1 - Math.max(0, this.timer) / 1.2;
          this.eyeMat.emissiveIntensity = 2.4 + 3 * this.attackAnim;
          if (this.timer <= 0) this.setState('charge', 4);
          break;
        }
        if (dist > this.stopDist) {
          tmpV.normalize();
          root.position.addScaledVector(tmpV, this.speed * (ctx.dodgeable ? 5 : 7) * dt);
          this.walkPhase += dt * 9;
          walking = true;
        }
        if (dist <= this.stopDist + 0.2 || this.timer <= 0) this.startWindup(ctx, 0.2);
        break;
      }
      case 'spawn': {
        if (cfg.spawn === 'drop') {
          this.dropVel -= 9.8 * dt;
          root.position.y += this.dropVel * dt;
          if (root.position.y <= floorY) {
            root.position.y = floorY;
            ctx.onLand?.(this);
            this.setState('approach', 0.6 + Math.random());
          }
          break;
        }
        this.spawnT += dt;
        const dur = cfg.spawn === 'rise' ? 0.9 : 0.5;
        const k = Math.min(1, this.spawnT / dur);
        this.body.scale.set(this.scale, Math.max(0.01, k) * this.scale, this.scale);
        if (cfg.spawn === 'beam') {
          this.mainMat.emissive.copy(this.emissiveColor);
          this.mainMat.emissiveIntensity = (1 - k) * 2.0;
        }
        if (k >= 1) {
          this.mainMat.emissiveIntensity = 0;
          this.setState('approach', this.melee ? 0.3 : 1.2 + Math.random() * 2.0);
        }
        break;
      }
      case 'approach': {
        const range = this.stopDist;
        if (dist > range) {
          tmpV.normalize();
          let sp = this.speed;
          if (this.melee && dist < range + 2) sp *= 0.8;
          root.position.addScaledVector(tmpV, sp * dt);
          if (cfg.zigzag && dist > range + 1.2) {
            this.zigzagPhase += dt * 3;
            tmpSide.set(-tmpV.z, 0, tmpV.x);
            root.position.addScaledVector(tmpSide, Math.sin(this.zigzagPhase) * this.speed * 0.9 * dt);
          }
          walking = true;
          // Salto de araña
          if (cfg.lunge && this.leapReady && dist < 3.4 * (ctx.distScale ?? 1) && dist > range + 0.6) {
            this.leapReady = false;
            this.leapFrom.copy(root.position);
            this.leapTo.copy(root.position).addScaledVector(tmpV, dist - range);
            this.leapTo.y = floorY;
            this.setState('leap', 0.42);
            ctx.onLeap?.(this);
          }
        }
        if (this.melee) {
          if (dist <= range + 0.3 && this.timer <= 0) this.startWindup(ctx);
        } else if (this.timer <= 0) {
          this.startAim(ctx);
        }
        break;
      }
      case 'leap': {
        const k = 1 - Math.max(0, this.timer) / 0.42;
        root.position.lerpVectors(this.leapFrom, this.leapTo, k);
        root.position.y = floorY + Math.sin(k * Math.PI) * 0.55 * this.scale;
        if (this.timer <= 0) {
          root.position.y = floorY;
          this.startWindup(ctx, 0.25);
        }
        break;
      }
      case 'aim': {
        this.updateLaser(ctx);
        if (this.timer <= 0) {
          this.burstLeft = cfg.burst || 1;
          this.burstTimer = 0;
          this.burstDidHit = this.computeHit(ctx);
          this.fireOne(ctx);
          if (this.burstLeft > 0) this.setState('burst', 0.12);
        }
        break;
      }
      case 'burst': {
        this.burstTimer -= dt;
        if (this.burstTimer <= 0) {
          this.fireOne(ctx);
          this.burstTimer = 0.12;
        }
        break;
      }
      case 'windup': {
        const k = 1 - Math.max(0, this.timer) / this.windupTime;
        this.attackAnim = k;
        const blink = k > 0.6 ? (Math.sin(k * 60) > 0 ? 1 : 0.4) : 1;
        this.eyeMat.emissiveIntensity = 2.4 + 3 * k * blink;
        if (this.timer <= 0) {
          // Golpe: en AR se puede esquivar alejándose
          const reach = this.stopDist + 0.75 * this.scale;
          const hit = ctx.dodgeable ? dist <= reach : Math.random() < 0.85;
          ctx.onMelee?.(this, hit);
          this.attackAnim = -1;
          this.eyeMat.emissiveIntensity = 2.4;
          this.eyeMat.emissive.copy(this.emissiveColor);
          this.setState('strike', 0.28);
        }
        break;
      }
      case 'strike': {
        if (this.timer <= 0) {
          this.attackAnim = 0;
          this.leapReady = true;
          this.setState('cooldown', (cfg.heavy ? 1.4 : 0.9) + Math.random() * 0.8);
        }
        break;
      }
      case 'cooldown': {
        if (this.melee && dist > this.stopDist + 0.4) {
          tmpV.normalize();
          root.position.addScaledVector(tmpV, this.speed * 0.7 * dt);
          walking = true;
        }
        if (this.timer <= 0) this.setState('approach', this.melee ? 0 : 1.2 + Math.random() * 2.2);
        break;
      }
      case 'downed': {
        const k = Math.min(1, (3.2 - this.timer) / 0.35);
        this.body.rotation.x = -1.45 * k;
        this.eyeMat.emissiveIntensity = 0.4;
        if (this.timer <= 0) {
          this.setState('rising', 0.9);
          ctx.onRise?.(this);
        }
        break;
      }
      case 'rising': {
        const k = 1 - Math.max(0, this.timer) / 0.9;
        this.body.rotation.x = -1.45 * (1 - k);
        if (this.timer <= 0) {
          this.body.rotation.x = 0;
          this.downed = false;
          this.revived = true;
          this.hp = Math.round(this.maxHp * 0.5);
          this._updateHpBar();
          this.eyeMat.emissiveIntensity = 2.4;
          this.setState('approach', 0.3);
        }
        break;
      }
      case 'blinkOut': {
        const k = 1 - Math.max(0, this.timer) / 0.22;
        this.body.scale.set(this.scale * (1 - k * 0.9), this.scale * (1 + k * 0.4), this.scale * (1 - k * 0.9));
        if (this.timer <= 0) {
          const to = ctx.teleportPos?.(this);
          if (to) { root.position.x = to.x; root.position.z = to.z; if (!cfg.fly) root.position.y = floorY; }
          ctx.onTeleportIn?.(this, root.position);
          this.setState('blinkIn', 0.22);
        }
        break;
      }
      case 'blinkIn': {
        const k = 1 - Math.max(0, this.timer) / 0.22;
        this.body.scale.set(this.scale * (0.1 + k * 0.9), this.scale * (1.4 - k * 0.4), this.scale * (0.1 + k * 0.9));
        if (this.timer <= 0) {
          this.body.scale.setScalar(this.scale);
          this.setState('approach', this.melee ? 0.2 : 0.5 + Math.random());
        }
        break;
      }
    }

    this._modelAnim(dt, walking, now);
  }

  /** Animación propia de cada modelo. */
  _modelAnim(dt, walking, now) {
    const m = this.cfg.model;
    const k = Math.min(1, dt * 10);

    if (walking) this.walkPhase += dt * this.speed * (m === 'spider' ? 16 : m === 'zombie' ? 7 : 9);

    // Rodillas: la pierna que avanza se flexiona, la que apoya se estira
    if (this.shins?.length) {
      const c = Math.cos(this.walkPhase), amp = m === 'zombie' ? 0.7 : m === 'robot' ? 0.85 : 0.6;
      for (let i = 0; i < 2; i++) {
        const t = walking ? -0.08 - Math.max(0, i ? -c : c) * amp : -0.04;
        this.shins[i].rotation.x += (t - this.shins[i].rotation.x) * Math.min(1, dt * 14);
      }
    }

    if (m === 'robot') {
      if (walking) {
        const sw = Math.sin(this.walkPhase) * 0.5;
        this.legs[0].rotation.x = sw;
        this.legs[1].rotation.x = -sw;
        if (this.rigged) {
          this.arms[0].rotation.x = 0.2 - sw * 0.7;
          this.fores[0].rotation.x = 0.6 - sw * 0.35;
        } else this.arms[0].rotation.x = -0.6 - sw * 0.4;
        this.body.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.03;
      } else {
        this.legs[0].rotation.x *= 0.85;
        this.legs[1].rotation.x *= 0.85;
        this.body.position.y *= 0.85;
      }
    } else if (m === 'zombie') {
      if (walking) {
        const sw = Math.sin(this.walkPhase) * 0.42;
        this.legs[0].rotation.x = sw;
        this.legs[1].rotation.x = -sw * 0.8;
        this.torso.rotation.z = Math.sin(this.walkPhase) * 0.09;
        this.body.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.025;
      } else {
        this.legs[0].rotation.x *= 0.85;
        this.legs[1].rotation.x *= 0.85;
      }
      this.head.rotation.z = Math.sin(now * 1.3 + this.walkPhase) * 0.18;
      let armX = 1.3 + Math.sin(now * 2 + this.walkPhase) * 0.1;
      let lean = -0.28;
      let jaw = 0.25 + Math.max(0, Math.sin(now * 5 + this.walkPhase)) * 0.15;
      if (this.state === 'windup' || this.state === 'roar') { armX = 1.3 + this.attackAnim * 1.3; lean = this.state === 'roar' ? 0.2 : -0.1; jaw = 0.7; }
      else if (this.state === 'charge') { armX = 1.7; lean = -0.55; jaw = 0.7; }
      else if (this.state === 'strike') { armX = 0.5; lean = -0.55; jaw = 0.5; }
      else if (this.state === 'aim') { lean = 0.05; jaw = 0.3 + (1 - Math.max(0, this.timer) / this.aimTime) * 0.5; }
      for (let i = 0; i < 2; i++) {
        const target = armX + (i === 0 ? Math.sin(now * 3) * 0.05 : 0);
        this.arms[i].rotation.x += (target - this.arms[i].rotation.x) * (this.state === 'strike' ? Math.min(1, dt * 25) : k);
      }
      if (this.rigged) {
        const st = this.state;
        for (let i = 0; i < 2; i++) {
          const t = st === 'windup' ? 0.35 + this.attackAnim * 0.9 : st === 'strike' ? 0.05 : (i ? 0.4 : 0.12) + Math.sin(now * 1.7 + this.walkPhase + i * 2) * 0.14;
          this.fores[i].rotation.x += (t - this.fores[i].rotation.x) * (st === 'strike' ? Math.min(1, dt * 25) : k);
        }
      }
      this.torso.rotation.x += (lean - this.torso.rotation.x) * k;
      this.jaw.rotation.x += (jaw - this.jaw.rotation.x) * k;
    } else if (m === 'vampire') {
      if (walking) {
        const sw = Math.sin(this.walkPhase) * 0.3;
        this.legs[0].rotation.x = sw;
        this.legs[1].rotation.x = -sw;
      } else {
        this.legs[0].rotation.x *= 0.85;
        this.legs[1].rotation.x *= 0.85;
      }
      this.body.position.y = Math.sin(now * 2 + this.walkPhase) * 0.02;
      let armX = 0.1, capeX = 0.12 + (walking ? 0.15 : 0) + Math.sin(now * 2.5 + this.walkPhase) * 0.06, capeS = 1;
      if (this.state === 'windup') { armX = 0.4 + this.attackAnim * 1.2; capeS = 1 + this.attackAnim * 0.5; capeX = 0.35; }
      else if (this.state === 'strike') { armX = 1.4; capeS = 1.4; capeX = 0.4; }
      for (const a of this.arms) a.rotation.x += (armX - a.rotation.x) * (this.state === 'strike' ? Math.min(1, dt * 25) : k);
      if (this.rigged) {
        const st = this.state, sw = walking ? Math.sin(this.walkPhase) * 0.18 : 0;
        for (let i = 0; i < 2; i++) {
          const t = st === 'windup' ? 0.4 + this.attackAnim * 0.9 : st === 'strike' ? 0.1 : 0.3 + (i ? sw : -sw);
          this.fores[i].rotation.x += (t - this.fores[i].rotation.x) * (st === 'strike' ? Math.min(1, dt * 25) : k);
        }
      }
      this.cape.rotation.x += (capeX - this.cape.rotation.x) * k;
      this.cape.scale.x += (capeS - this.cape.scale.x) * k;
    } else if (m === 'bat') {
      const flapSpeed = this.state === 'windup' ? 26 : 16;
      const flap = Math.sin(now * flapSpeed + this.walkPhase) * 0.75;
      for (const w of this.wings) w.rotation.z = w.userData.side * flap;
      if (this.tips) {   // la punta del ala llega un instante después: aleteo flexible
        const lag = Math.sin(now * flapSpeed + this.walkPhase - 1.1) * 0.7;
        for (let i = 0; i < 2; i++) this.tips[i].rotation.z = (i ? 1 : -1) * lag;
      }
      this.body.rotation.x = this.state === 'strike' ? -0.6 : this.state === 'windup' ? 0.3 : 0;
    } else if (m === 'spider') {
      for (const L of this.spiderLegs) {
        if (walking) {
          const ph = this.walkPhase + L.phase;
          L.pivot.rotation.y = L.baseY + Math.sin(ph) * 0.28;
          L.pivot.rotation.z = Math.max(0, Math.cos(ph)) * 0.3;
        } else {
          L.pivot.rotation.y += (L.baseY - L.pivot.rotation.y) * k;
          L.pivot.rotation.z *= 0.85;
        }
      }
      this.head.rotation.x = this.state === 'windup' ? -0.25 * this.attackAnim : this.state === 'strike' ? 0.35 : 0;
      if (this.mandibles) {
        const open = this.state === 'windup' ? 0.45 * this.attackAnim : this.state === 'strike' ? -0.15 : 0;
        for (const md of this.mandibles) md.rotation[this.rigged ? 'y' : 'z'] = this.rigged ? -md.userData.side * open : md.userData.side * (0.2 + open);
      }
      this.body.position.y = walking ? Math.abs(Math.sin(this.walkPhase * 2)) * 0.02 : this.body.position.y * 0.85;
    }
    if (this.attackHalos) {
      const show = this.state === 'windup' || this.state === 'strike';
      for (const ah of this.attackHalos) {
        ah.visible = show;
        if (show) ah.scale.setScalar(ah.userData.baseSize * (0.7 + Math.max(0, this.attackAnim) * 0.6));
      }
    }
    if (!this.showcase && this.alive && !this.downed && this.state !== 'rising') this._applyReact(dt);
  }

  startAim(ctx) {
    this.setState('aim', this.aimTime);
    this.lockedAim.copy(ctx.playerPos);
    this.lockedAim.y -= 0.1;
    if (this.laser) { this.laser.visible = true; this.laserGlow.visible = true; }
    this.eyeMat.emissive.setHex(this.cfg.laserColor ?? 0xff2020);
    ctx.onAimStart?.(this);
  }

  startWindup(ctx, time = null) {
    this.setState('windup', time ?? this.windupTime);
    this.attackAnim = 0;
    this.eyeMat.emissive.setHex(0xff2020);
    ctx.onWindup?.(this);
  }

  updateLaser(ctx) {
    if (!this.laser) return;
    const progress = 1 - Math.max(0, this.timer) / this.aimTime;
    this.gunTip.getWorldPosition(tmpV2);
    const target = ctx.dodgeable ? this.lockedAim : tmpV.copy(ctx.playerPos).setY(ctx.playerPos.y - 0.1);
    const dist = tmpV2.distanceTo(target);
    this.laser.position.copy(tmpV2);
    this.laser.lookAt(target);
    this.laser.scale.z = dist;
    this.laserGlow.position.copy(tmpV2);
    this.laserGlow.lookAt(target);
    this.laserGlow.scale.z = dist;
    const blink = progress > 0.7 ? (Math.sin(progress * 80) > 0 ? 1 : 0.3) : 1;
    const op = (0.25 + progress * 0.6) * blink;
    this.laser.material.opacity = op;
    this.laserGlow.material.opacity = op * 0.35;
  }

  computeHit(ctx) {
    if (ctx.dodgeable) {
      const moved = tmpV.copy(ctx.playerPos).setY(ctx.playerPos.y - 0.1).distanceTo(this.lockedAim);
      return moved < 0.45;
    }
    const d = this.root.position.distanceTo(ctx.playerPos);
    return Math.random() < THREE.MathUtils.clamp(0.8 - d * 0.05, 0.4, 0.8);
  }

  fireOne(ctx) {
    if (this.laser) { this.laser.visible = false; this.laserGlow.visible = false; }
    this.eyeMat.emissive.copy(this.emissiveColor);
    this.muzzleSprite.visible = true;
    this.muzzleT = 0.05;
    if (ctx.fx) {
      this.gunTip.getWorldPosition(tmpV2);
      ctx.fx.flashLight(tmpV2, this.cfg.shotColor ?? 0xffaa44, 5, 3, 0.06);
    }
    const multi = (this.cfg.burst || 1) > 1;
    const factor = multi ? 0.45 : 1;
    const hit = multi ? this.computeHit(ctx) : this.burstDidHit;
    ctx.onFire?.(this, hit, factor);

    this.burstLeft--;
    if (this.burstLeft <= 0) {
      this.setState('cooldown', 1.2 + Math.random() * 1.6);
    }
  }

  dispose() {
    if (this.removed) return;
    this.removed = true;
    this.scene.remove(this.root);
    if (this.laser) {
      this.scene.remove(this.laser);
      this.scene.remove(this.laserGlow);
      this.laser.material.dispose();
      this.laserGlow.material.dispose();
    }
    if (this.hpGroup) {
      this.scene.remove(this.hpGroup);
      this.hpFill.material.dispose();
    }
    for (const d of this.debris) this.scene.remove(d.mesh);
    for (const d of this.loose) this.scene.remove(d.mesh);
    this._dropBossParts();
    // Geometrías compartidas en caché: no se liberan. Solo los materiales propios.
    this.mainMat.dispose();
    this.eyeMat.dispose();
  }
}
