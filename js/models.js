import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { surfaceTex, applyRim } from './gfx.js';

export const WEAPON_GLBS = ['pistola', 'revolver', 'subfusil', 'rifle', 'escopeta', 'francotirador'];
export const ENEMY_GLBS = ['robot', 'zombie', 'vampire', 'spider', 'bat'];
export const PROP_GLBS = ['hand_right', 'hand_support', 'grenade_frag', 'grenade_flash', 'grenade_ice', 'grenade_fire', 'medkit'];

export const SKINS = {
  tactico: { name: 'Táctico', desc: 'Acero y polímero', req: null, swatch: '#4a5566' },
  cromo:   { name: 'Cromo',   desc: '15 bajas',         req: { stat: 'kills', count: 15 }, swatch: '#d6e4f2' },
  neon:    { name: 'Neón',    desc: '10 cabezas',       req: { stat: 'headshots', count: 10 }, swatch: '#00f0ff' },
  oro:     { name: 'Oro',     desc: '30 cabezas',       req: { stat: 'headshots', count: 30 }, swatch: '#f5c242' },
  hielo:   { name: 'Hielo',   desc: '3 misiones diarias',  req: { stat: 'missions', count: 3 }, swatch: '#a8e4ff' },
  lava:    { name: 'Lava',    desc: '8 misiones diarias',  req: { stat: 'missions', count: 8 }, swatch: '#ff4a14' },
  esmeralda: { name: 'Esmeralda', desc: '15 misiones diarias', req: { stat: 'missions', count: 15 }, swatch: '#18c06a' },
};

export function isSkinUnlocked(skinKey, stats) {
  const s = SKINS[skinKey];
  if (!s) return false;
  if (!s.req) return true;
  return (stats?.[s.req.stat] || 0) >= s.req.count;
}

const WEAPON_CACHE = {};
const ENEMY_CACHE = {};
const PROP_CACHE = {};
let loaded = false;
let loadingPromise = null;

function markSharedGeos(root) {
  root.traverse((o) => {
    if (o.isMesh && o.geometry) o.geometry.userData.shared = true;
  });
}

// Nodos que el juego mueve o usa como referencia: no se fusionan con el resto.
const PIVOTS = new Set(['Muzzle', 'EjectPort', 'Slide', 'Pump', 'Bolt', 'Hammer']);

/**
 * Une las piezas que se mueven juntas y comparten material en una sola malla.
 * Un arma pasa de 23-43 dibujos por cuadro a unos 10, y se ve igual.
 */
function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  const inv = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh) return;
    let piv = o;
    while (piv !== root && !PIVOTS.has(piv.name)) piv = piv.parent;
    const key = `${piv.uuid}|${o.material?.name || o.material?.uuid}|${Object.keys(o.geometry.attributes).sort()}`;
    if (!groups.has(key)) groups.set(key, { piv, mat: o.material, meshes: [] });
    groups.get(key).meshes.push(o);
  });
  for (const { piv, mat, meshes } of groups.values()) {
    if (meshes.length < 2) continue;
    inv.copy(piv.matrixWorld).invert();
    const geos = meshes.map(m => m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld)));
    const geo = mergeGeometries(geos);
    if (!geo) continue;
    // Si el propio pivote era una malla (corredera, cerrojo...) sigue siendo el nodo que se anima
    const host = meshes.includes(piv) ? piv : null;
    for (const m of meshes) if (m !== host && !m.children.length) m.removeFromParent();
    if (host) host.geometry = geo;
    else {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `${mat?.name || 'pieza'}_unida`;
      piv.add(mesh);
    }
  }
}

/** Precarga todos los modelos 3D exportados desde Blender (armas, enemigos, manos, granadas y botiquín). */
export function preloadModels(onReady) {
  if (loaded) { onReady?.(); return Promise.resolve(); }
  if (loadingPromise) return loadingPromise.then(() => onReady?.());

  const loader = new GLTFLoader();
  const jobs = [];

  for (const id of WEAPON_GLBS) {
    jobs.push(new Promise((resolve) => {
      loader.load(`./models/weapons/${id}.glb`, (gltf) => {
        mergeByMaterial(gltf.scene);
        markSharedGeos(gltf.scene);
        WEAPON_CACHE[id] = gltf.scene;
        resolve();
      }, undefined, (err) => {
        console.warn(`GLB arma ${id} no cargó, se usa fallback:`, err);
        resolve();
      });
    }));
  }
  for (const id of ENEMY_GLBS) {
    jobs.push(new Promise((resolve) => {
      loader.load(`./models/enemies/${id}.glb`, (gltf) => {
        markSharedGeos(gltf.scene);
        ENEMY_CACHE[id] = gltf.scene;
        resolve();
      }, undefined, (err) => {
        console.warn(`GLB enemigo ${id} no cargó, se usa fallback:`, err);
        resolve();
      });
    }));
  }
  for (const id of PROP_GLBS) {
    jobs.push(new Promise((resolve) => {
      loader.load(`./models/props/${id}.glb`, (gltf) => {
        mergeByMaterial(gltf.scene);
        markSharedGeos(gltf.scene);
        PROP_CACHE[id] = gltf.scene;
        resolve();
      }, undefined, (err) => {
        console.warn(`GLB prop ${id} no cargó, se usa fallback:`, err);
        resolve();
      });
    }));
  }

  loadingPromise = Promise.all(jobs).then(() => {
    loaded = true;
    onReady?.();
  });
  return loadingPromise;
}

export function hasWeaponGLB(id) { return !!WEAPON_CACHE[id]; }
export function hasEnemyGLB(id) { return !!ENEMY_CACHE[id]; }
export function hasPropGLB(id) { return !!PROP_CACHE[id]; }

// ======================================================================= Materiales PBR por skin (con AO por vértice)
const SKIN_MATS = {};

export function getWeaponSkinMats(skinKey = 'tactico') {
  if (!SKINS[skinKey]) skinKey = 'tactico';
  if (SKIN_MATS[skinKey]) return SKIN_MATS[skinKey];

  const brush = surfaceTex('brushedMetal', 2, 1);
  const stipple = surfaceTex('stippledPolymer', 3, 3);
  const wg = surfaceTex('woodGrain', 1, 2);

  let metalHex = 0x363e4a, metalR = 0.28, metalM = 0.9, rimHex = 0x88bbee, rimStr = 0.26;
  let darkHex = 0x1a1f26, darkR = 0.40, darkM = 0.85;
  let silvHex = 0xa2acb8, silvR = 0.19, silvM = 0.95;
  let polyHex = 0x282d34, polyR = 0.78, polyM = 0.08;
  let accentHex = 0xff5a1f, accentEmit = 0x331000, accentEmitInt = 0.8;
  let cyanHex = 0x28c8ff, cyanEmit = 0x062535, cyanEmitInt = 0.8;
  let glowHex = 0x4cff88;
  let woodTint = 0xffffff, woodUseMap = true, woodR = 0.48, woodM = 0.0;

  if (skinKey === 'cromo') {
    metalHex = 0xdbe5f2; metalR = 0.10; metalM = 0.98; rimHex = 0xffffff; rimStr = 0.34;
    darkHex = 0x2c3440; darkR = 0.22; darkM = 0.92;
    silvHex = 0xf4f8ff; silvR = 0.07; silvM = 1.0;
    polyHex = 0x1a1f28; polyR = 0.55; polyM = 0.25;
    accentHex = 0x38d0ff; accentEmit = 0x0a3855; accentEmitInt = 1.2;
    glowHex = 0x60f0ff;
    woodTint = 0x5c6878; woodUseMap = false; woodR = 0.26; woodM = 0.58;
  } else if (skinKey === 'neon') {
    metalHex = 0x161b2a; metalR = 0.24; metalM = 0.88; rimHex = 0x00f0ff; rimStr = 0.6;
    darkHex = 0x0b0e18; darkR = 0.34; darkM = 0.82;
    silvHex = 0x2e3a56; silvR = 0.20; silvM = 0.92;
    polyHex = 0x151424; polyR = 0.64; polyM = 0.2;
    accentHex = 0x00f0ff; accentEmit = 0x00f0ff; accentEmitInt = 2.6;
    cyanHex = 0xff2a9d; cyanEmit = 0xff2a9d; cyanEmitInt = 2.6;
    glowHex = 0xff2a9d;
    woodTint = 0x24183c; woodUseMap = false; woodR = 0.34; woodM = 0.36;
  } else if (skinKey === 'oro') {
    metalHex = 0xebb938; metalR = 0.16; metalM = 0.97; rimHex = 0xfff0a8; rimStr = 0.38;
    darkHex = 0x181512; darkR = 0.26; darkM = 0.88;
    silvHex = 0xf8db6e; silvR = 0.12; silvM = 0.99;
    polyHex = 0x1c1816; polyR = 0.50; polyM = 0.22;
    accentHex = 0xffd54a; accentEmit = 0x442a00; accentEmitInt = 1.0;
    glowHex = 0xffdf60;
    woodTint = 0xf0e7d4; woodUseMap = false; woodR = 0.30; woodM = 0.08;
  } else if (skinKey === 'hielo') {
    metalHex = 0x9fd4ee; metalR = 0.14; metalM = 0.82; rimHex = 0xd8f6ff; rimStr = 0.55;
    darkHex = 0x2a4a60; darkR = 0.22; darkM = 0.85;
    silvHex = 0xe8f8ff; silvR = 0.08; silvM = 0.95;
    polyHex = 0x36586c; polyR = 0.42; polyM = 0.2;
    accentHex = 0x7fe4ff; accentEmit = 0x2aa8e0; accentEmitInt = 1.2;
    glowHex = 0x9ff0ff;
    woodTint = 0x86b4c8; woodUseMap = false; woodR = 0.25; woodM = 0.3;
  } else if (skinKey === 'lava') {
    metalHex = 0x241a18; metalR = 0.36; metalM = 0.85; rimHex = 0xff5a1a; rimStr = 0.7;
    darkHex = 0x120c0b; darkR = 0.45; darkM = 0.8;
    silvHex = 0x6a2a18; silvR = 0.3; silvM = 0.9;
    polyHex = 0x1c1210; polyR = 0.7; polyM = 0.15;
    accentHex = 0xff4a10; accentEmit = 0xff3a00; accentEmitInt = 1.8;
    cyanHex = 0xffa020; cyanEmit = 0xff7000; cyanEmitInt = 1.6;
    glowHex = 0xff7a20;
    woodTint = 0x4a1c12; woodUseMap = false; woodR = 0.4; woodM = 0.3;
  } else if (skinKey === 'esmeralda') {
    metalHex = 0x0f8a50; metalR = 0.15; metalM = 0.92; rimHex = 0x9fffc8; rimStr = 0.45;
    darkHex = 0x0c2018; darkR = 0.28; darkM = 0.88;
    silvHex = 0xe8c860; silvR = 0.14; silvM = 0.98;
    polyHex = 0x12241c; polyR = 0.5; polyM = 0.22;
    accentHex = 0x40ffa0; accentEmit = 0x0a6a3a; accentEmitInt = 1.1;
    glowHex = 0x70ffb0;
    woodTint = 0x1c4a34; woodUseMap = false; woodR = 0.3; woodM = 0.3;
  }

  const M = {
    Mat_Metal: applyRim(new THREE.MeshPhysicalMaterial({
      color: metalHex, metalness: metalM, roughness: metalR, clearcoat: 0.45, clearcoatRoughness: 0.22,
      bumpMap: brush, bumpScale: 0.0018, roughnessMap: brush, vertexColors: true, fog: false,
    }), rimHex, rimStr, 3.0),
    Mat_DarkMetal: applyRim(new THREE.MeshPhysicalMaterial({
      color: darkHex, metalness: darkM, roughness: darkR, clearcoat: 0.25,
      bumpMap: brush, bumpScale: 0.0014, vertexColors: true, fog: false,
    }), rimHex, rimStr * 0.7, 3.2),
    Mat_Silver: applyRim(new THREE.MeshPhysicalMaterial({
      color: silvHex, metalness: silvM, roughness: silvR, clearcoat: 0.5, clearcoatRoughness: 0.18,
      bumpMap: brush, bumpScale: 0.0012, vertexColors: true, fog: false,
    }), 0xffffff, 0.22, 3.0),
    Mat_Bronze: new THREE.MeshPhysicalMaterial({
      color: skinKey === 'oro' ? 0xd49b28 : 0x5c4734, metalness: 0.88, roughness: 0.32, clearcoat: 0.25,
      bumpMap: brush, bumpScale: 0.0012, vertexColors: true, fog: false,
    }),
    Mat_Polymer: applyRim(new THREE.MeshStandardMaterial({
      color: polyHex, metalness: polyM, roughness: polyR,
      bumpMap: stipple, bumpScale: 0.0025, vertexColors: true, fog: false,
    }), rimHex, rimStr * 0.55, 3.2),
    Mat_Rubber: new THREE.MeshStandardMaterial({ color: 0x16181c, metalness: 0.02, roughness: 0.92, vertexColors: true, fog: false }),
    Mat_Wood: new THREE.MeshPhysicalMaterial({
      color: woodTint,
      map: woodUseMap ? wg.map : null,
      bumpMap: wg.bump, bumpScale: 0.002,
      metalness: woodM, roughness: woodR, clearcoat: 0.45, clearcoatRoughness: 0.28, vertexColors: true, fog: false,
    }),
    Mat_Accent: new THREE.MeshStandardMaterial({
      color: accentHex, metalness: 0.35, roughness: 0.34,
      emissive: accentEmit, emissiveIntensity: accentEmitInt, toneMapped: skinKey !== 'neon', vertexColors: true, fog: false,
    }),
    Mat_CyanAccent: new THREE.MeshStandardMaterial({
      color: cyanHex, metalness: 0.35, roughness: 0.34,
      emissive: cyanEmit, emissiveIntensity: cyanEmitInt, toneMapped: skinKey !== 'neon', vertexColors: true, fog: false,
    }),
    Mat_Glow: new THREE.MeshBasicMaterial({ color: glowHex, toneMapped: false, fog: false }),
    Mat_RedDot: new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false, fog: false }),
    Mat_Brass: new THREE.MeshStandardMaterial({ color: 0xd4a64a, metalness: 0.92, roughness: 0.22, vertexColors: true, fog: false }),
    Mat_ShellRed: new THREE.MeshStandardMaterial({ color: 0xcc2222, metalness: 0.15, roughness: 0.42, vertexColors: true, fog: false }),
    Mat_Lens: new THREE.MeshPhysicalMaterial({
      color: 0x3388cc, transparent: true, opacity: 0.42, roughness: 0.05, metalness: 0.1, clearcoat: 1.0, fog: false,
    }),
    Mat_LensGreen: new THREE.MeshPhysicalMaterial({
      color: 0x2a9a78, transparent: true, opacity: 0.48, roughness: 0.05, metalness: 0.15, clearcoat: 1.0, fog: false,
    }),
  };

  SKIN_MATS[skinKey] = M;
  return M;
}

// ======================================================================= Materiales compartidos de props (manos, granadas, botiquín)
let PROP_MATS = null;
const AO_MATS = new Map();
function getPropMats() {
  if (PROP_MATS) return PROP_MATS;
  const stipple = surfaceTex('stippledPolymer', 3, 3);
  const cloth = surfaceTex('clothWeave', 3, 3);
  const brush = surfaceTex('brushedMetal', 2, 1);
  PROP_MATS = {
    Mat_Glove: new THREE.MeshStandardMaterial({
      color: 0x282c32, roughness: 0.84, metalness: 0.06, bumpMap: stipple, bumpScale: 0.0022, vertexColors: true, fog: false,
    }),
    Mat_Knuckle: new THREE.MeshPhysicalMaterial({
      color: 0x1a1d22, roughness: 0.32, metalness: 0.45, clearcoat: 0.55, vertexColors: true, fog: false,
    }),
    Mat_Rubber: new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.92, metalness: 0.02, vertexColors: true, fog: false }),
    Mat_Sleeve: new THREE.MeshStandardMaterial({
      color: 0x384836, roughness: 0.90, metalness: 0.02, bumpMap: cloth, bumpScale: 0.0025, vertexColors: true, fog: false,
    }),
    Mat_DarkMetal: new THREE.MeshPhysicalMaterial({
      color: 0x1b2028, roughness: 0.35, metalness: 0.86, bumpMap: brush, bumpScale: 0.0014, vertexColors: true, fog: false,
    }),
    Mat_CyanLed: new THREE.MeshBasicMaterial({ color: 0x40e8ff, toneMapped: false, fog: false }),
    Mat_MedCase: new THREE.MeshPhysicalMaterial({
      color: 0xf0f4f8, metalness: 0.12, roughness: 0.32, clearcoat: 0.45, vertexColors: true,
    }),
    Mat_MedTrim: new THREE.MeshStandardMaterial({ color: 0x202834, metalness: 0.65, roughness: 0.4, vertexColors: true }),
    Mat_MedGlow: new THREE.MeshStandardMaterial({
      color: 0x2ce878, emissive: 0x2ce878, emissiveIntensity: 2.2, toneMapped: false,
    }),
  };
  return PROP_MATS;
}

/** Clona un arma GLB ya cargada y le aplica el skin + AO horneado. */
export function cloneWeaponGLB(id, skinKey = 'tactico', dualLeft = false) {
  const src = WEAPON_CACHE[id];
  if (!src) return null;

  const group = src.clone(true);
  const M = getWeaponSkinMats(skinKey);

  group.traverse((o) => {
    if (!o.isMesh) return;
    const mName = o.material?.name || '';
    if (dualLeft && mName === 'Mat_Accent') {
      o.material = M.Mat_CyanAccent;
    } else if (M[mName]) {
      o.material = M[mName];
    } else if (o.material) {
      o.material = o.material.clone();
      o.material.fog = false;
    }
    o.renderOrder = 10;
    o.castShadow = false;
  });

  const muzzle = group.getObjectByName('Muzzle') || new THREE.Object3D();
  const ejectPort = group.getObjectByName('EjectPort') || new THREE.Object3D();
  const slide = group.getObjectByName('Slide') || null;
  const pump = group.getObjectByName('Pump') || null;
  const bolt = group.getObjectByName('Bolt') || null;
  const hammer = group.getObjectByName('Hammer') || null;

  return { group, muzzle, ejectPort, slide, pump, bolt, hammer };
}

/** Escena original de un enemigo (la arma enemyModels.js). */
export function enemySource(modelKey) { return ENEMY_CACHE[modelKey] || null; }

/** Clona un prop GLB de Blender (hand_right, hand_support, grenade_*, medkit). */
export function clonePropGLB(propKey, customMats = null) {
  const src = PROP_CACHE[propKey];
  if (!src) return null;
  const root = src.clone(true);
  const baseMats = getPropMats();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const mName = o.material?.name || '';
    if (customMats && customMats[mName]) {
      o.material = customMats[mName];
    } else if (baseMats[mName]) {
      o.material = baseMats[mName];
    } else if (o.material && o.geometry?.attributes?.color) {
      // Habilitar AO horneado manteniendo el material PBR exportado por Blender
      // (una sola copia por material: antes se creaba una por granada y quedaban sin liberar)
      const base = o.material;
      if (!AO_MATS.has(base)) {
        const m = base.clone();
        m.vertexColors = true;
        AO_MATS.set(base, m);
      }
      o.material = AO_MATS.get(base);
    }
  });
  return root;
}
