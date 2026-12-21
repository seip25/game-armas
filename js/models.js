import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { surfaceTex, applyRim } from './gfx.js';

export const WEAPON_GLBS = ['pistola', 'revolver', 'subfusil', 'rifle', 'escopeta', 'francotirador'];
export const ENEMY_GLBS = ['robot', 'zombie', 'vampire', 'spider', 'bat'];

export const SKINS = {
  tactico: { name: 'Táctico', desc: 'Acero y polímero', req: null, swatch: '#4a5566' },
  cromo:   { name: 'Cromo',   desc: '15 bajas',         req: { stat: 'kills', count: 15 }, swatch: '#d6e4f2' },
  neon:    { name: 'Neón',    desc: '10 cabezas',       req: { stat: 'headshots', count: 10 }, swatch: '#00f0ff' },
  oro:     { name: 'Oro',     desc: '30 cabezas',       req: { stat: 'headshots', count: 30 }, swatch: '#f5c242' },
};

export function isSkinUnlocked(skinKey, stats) {
  const s = SKINS[skinKey];
  if (!s) return false;
  if (!s.req) return true;
  return (stats?.[s.req.stat] || 0) >= s.req.count;
}

const WEAPON_CACHE = {};
const ENEMY_CACHE = {};
let loaded = false;
let loadingPromise = null;

/** Precarga los 6 modelos de armas y 5 de enemigos exportados desde Blender. */
export function preloadModels(onReady) {
  if (loaded) { onReady?.(); return Promise.resolve(); }
  if (loadingPromise) return loadingPromise.then(() => onReady?.());

  const loader = new GLTFLoader();
  const jobs = [];

  for (const id of WEAPON_GLBS) {
    jobs.push(new Promise((resolve) => {
      loader.load(`./models/weapons/${id}.glb`, (gltf) => {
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
        ENEMY_CACHE[id] = gltf.scene;
        resolve();
      }, undefined, (err) => {
        console.warn(`GLB enemigo ${id} no cargó, se usa fallback:`, err);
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

// ======================================================================= Materiales PBR por skin
const SKIN_MATS = {};

export function getWeaponSkinMats(skinKey = 'tactico') {
  if (!SKINS[skinKey]) skinKey = 'tactico';
  if (SKIN_MATS[skinKey]) return SKIN_MATS[skinKey];

  const brush = surfaceTex('brushedMetal', 2, 1);
  const stipple = surfaceTex('stippledPolymer', 3, 3);
  const wg = surfaceTex('woodGrain', 1, 2);

  let metalHex = 0x323944, metalR = 0.28, metalM = 0.9, rimHex = 0x88bbee, rimStr = 0.26;
  let darkHex = 0x171b21, darkR = 0.40, darkM = 0.85;
  let silvHex = 0x9aa4b2, silvR = 0.20, silvM = 0.95;
  let polyHex = 0x262a30, polyR = 0.78, polyM = 0.08;
  let accentHex = 0xff5a1f, accentEmit = 0x331000, accentEmitInt = 0.8;
  let cyanHex = 0x28c8ff, cyanEmit = 0x062535, cyanEmitInt = 0.8;
  let glowHex = 0x4cff88;
  let woodTint = 0xffffff, woodUseMap = true, woodR = 0.48, woodM = 0.0;

  if (skinKey === 'cromo') {
    metalHex = 0xdbe5f2; metalR = 0.12; metalM = 0.98; rimHex = 0xffffff; rimStr = 0.32;
    darkHex = 0x2a313c; darkR = 0.24; darkM = 0.92;
    silvHex = 0xf2f7ff; silvR = 0.08; silvM = 1.0;
    polyHex = 0x181c24; polyR = 0.55; polyM = 0.25;
    accentHex = 0x38d0ff; accentEmit = 0x0a3855; accentEmitInt = 1.1;
    glowHex = 0x60f0ff;
    woodTint = 0x5c6878; woodUseMap = false; woodR = 0.28; woodM = 0.55;
  } else if (skinKey === 'neon') {
    metalHex = 0x151926; metalR = 0.25; metalM = 0.88; rimHex = 0x00f0ff; rimStr = 0.55;
    darkHex = 0x0b0e18; darkR = 0.35; darkM = 0.82;
    silvHex = 0x2b3650; silvR = 0.22; silvM = 0.9;
    polyHex = 0x141322; polyR = 0.65; polyM = 0.2;
    accentHex = 0x00f0ff; accentEmit = 0x00f0ff; accentEmitInt = 2.4;
    cyanHex = 0xff2a9d; cyanEmit = 0xff2a9d; cyanEmitInt = 2.4;
    glowHex = 0xff2a9d;
    woodTint = 0x221638; woodUseMap = false; woodR = 0.35; woodM = 0.35;
  } else if (skinKey === 'oro') {
    metalHex = 0xe8b938; metalR = 0.18; metalM = 0.96; rimHex = 0xfff0a8; rimStr = 0.38;
    darkHex = 0x181512; darkR = 0.28; darkM = 0.88;
    silvHex = 0xf7d86c; silvR = 0.14; silvM = 0.98;
    polyHex = 0x1c1816; polyR = 0.52; polyM = 0.22;
    accentHex = 0xffd54a; accentEmit = 0x442a00; accentEmitInt = 1.0;
    glowHex = 0xffdf60;
    woodTint = 0xede4d0; woodUseMap = false; woodR = 0.32; woodM = 0.08; // marfil
  }

  const M = {
    Mat_Metal: applyRim(new THREE.MeshPhysicalMaterial({
      color: metalHex, metalness: metalM, roughness: metalR, clearcoat: 0.45, clearcoatRoughness: 0.22,
      bumpMap: brush, bumpScale: 0.0018, roughnessMap: brush, fog: false,
    }), rimHex, rimStr, 3.0),
    Mat_DarkMetal: applyRim(new THREE.MeshPhysicalMaterial({
      color: darkHex, metalness: darkM, roughness: darkR, clearcoat: 0.25,
      bumpMap: brush, bumpScale: 0.0014, fog: false,
    }), rimHex, rimStr * 0.7, 3.2),
    Mat_Silver: applyRim(new THREE.MeshPhysicalMaterial({
      color: silvHex, metalness: silvM, roughness: silvR, clearcoat: 0.5, clearcoatRoughness: 0.18,
      bumpMap: brush, bumpScale: 0.0012, fog: false,
    }), 0xffffff, 0.22, 3.0),
    Mat_Bronze: new THREE.MeshPhysicalMaterial({
      color: skinKey === 'oro' ? 0xd49b28 : 0x5c4734, metalness: 0.88, roughness: 0.32, clearcoat: 0.25,
      bumpMap: brush, bumpScale: 0.0012, fog: false,
    }),
    Mat_Polymer: applyRim(new THREE.MeshStandardMaterial({
      color: polyHex, metalness: polyM, roughness: polyR,
      bumpMap: stipple, bumpScale: 0.0025, fog: false,
    }), rimHex, rimStr * 0.55, 3.2),
    Mat_Rubber: new THREE.MeshStandardMaterial({ color: 0x141619, metalness: 0.02, roughness: 0.92, fog: false }),
    Mat_Wood: new THREE.MeshPhysicalMaterial({
      color: woodTint,
      map: woodUseMap ? wg.map : null,
      bumpMap: wg.bump, bumpScale: 0.002,
      metalness: woodM, roughness: woodR, clearcoat: 0.45, clearcoatRoughness: 0.28, fog: false,
    }),
    Mat_Accent: new THREE.MeshStandardMaterial({
      color: accentHex, metalness: 0.35, roughness: 0.34,
      emissive: accentEmit, emissiveIntensity: accentEmitInt, toneMapped: skinKey !== 'neon', fog: false,
    }),
    Mat_CyanAccent: new THREE.MeshStandardMaterial({
      color: cyanHex, metalness: 0.35, roughness: 0.34,
      emissive: cyanEmit, emissiveIntensity: cyanEmitInt, toneMapped: skinKey !== 'neon', fog: false,
    }),
    Mat_Glow: new THREE.MeshBasicMaterial({ color: glowHex, toneMapped: false, fog: false }),
    Mat_RedDot: new THREE.MeshBasicMaterial({ color: 0xff2a2a, toneMapped: false, fog: false }),
    Mat_Brass: new THREE.MeshStandardMaterial({ color: 0xd4a64a, metalness: 0.92, roughness: 0.22, fog: false }),
    Mat_ShellRed: new THREE.MeshStandardMaterial({ color: 0xcc2222, metalness: 0.15, roughness: 0.42, fog: false }),
    Mat_Lens: new THREE.MeshPhysicalMaterial({
      color: 0x3388cc, transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.1, clearcoat: 1.0, fog: false,
    }),
    Mat_LensGreen: new THREE.MeshPhysicalMaterial({
      color: 0x2a9a78, transparent: true, opacity: 0.5, roughness: 0.05, metalness: 0.15, clearcoat: 1.0, fog: false,
    }),
  };

  SKIN_MATS[skinKey] = M;
  return M;
}

/** Clona un arma GLB ya cargada y le aplica el skin elegido. */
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

/** Clona un enemigo GLB ya cargado y remapea sus materiales al arquetipo/subtipo. */
export function cloneEnemyGLB(modelKey, matMap) {
  const src = ENEMY_CACHE[modelKey];
  if (!src) return null;

  const root = src.clone(true);
  const nodes = {};

  root.traverse((o) => {
    if (o.name) nodes[o.name] = o;
    if (!o.isMesh) return;
    const mName = o.material?.name || '';
    if (matMap[mName]) {
      o.material = matMap[mName];
    }
  });

  return { root, nodes };
}
