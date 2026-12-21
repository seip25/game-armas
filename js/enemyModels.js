import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { enemySource } from './models.js';

/**
 * Enemigos de Blender (tools/blender/*.py). Cada pieza animada es UNA malla y todo el enemigo usa UN material:
 * el color de cada zona sale del atributo _surf = (ranura 0..7, sombra AO, mancha) y de la paleta del tipo.
 * Así un enemigo son ~12 dibujos por cuadro (antes 50 a 78) y todos comparten un solo shader.
 */
const MAIN = 0, CLOTH = 1, DARK = 2, HAIR = 3, BONE = 4, EXTRA = 5, GLOW = 6;

// ======================================================================= Material
/** Ruido chico repetible: rompe el color plano (mugre, rayones, piel despareja) con una sola textura. */
let noiseTex = null;
function grimeTexture() {
  if (noiseTex) return noiseTex;
  const N = 64, d = new Uint8Array(N * N * 4);
  const lat = (n, seed) => {
    const g = new Float32Array(n * n);
    let s = seed;
    for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; }
    return (x, y) => {
      const fx = x * n / N, fy = y * n / N, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const u = fx - x0, v = fy - y0, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      const at = (a, b) => g[(b % n) * n + (a % n)];
      return (at(x0, y0) * (1 - su) + at(x0 + 1, y0) * su) * (1 - sv) + (at(x0, y0 + 1) * (1 - su) + at(x0 + 1, y0 + 1) * su) * sv;
    };
  };
  const a = lat(4, 11), b = lat(9, 23), c = lat(21, 37), e = lat(48, 53);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4;
      d[i] = 255 * (a(x, y) * 0.35 + b(x, y) * 0.3 + c(x, y) * 0.2 + e(x, y) * 0.15);
      d[i + 1] = 255 * (c(x, y) * 0.5 + e(x, y) * 0.5);
      d[i + 3] = 255;
    }
  }
  noiseTex = new THREE.DataTexture(d, N, N);
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter;
  noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true;
  noiseTex.needsUpdate = true;
  return noiseTex;
}

function onBeforeCompile(shader) {
  Object.assign(shader.uniforms, this.userData.u);
  shader.vertexShader = `
    attribute vec3 _surf;
    uniform vec3 uCol[8];
    uniform vec2 uMR[8];
    uniform vec3 uStain;
    varying vec3 vCol; varying vec2 vMR; varying vec2 vLight; varying vec3 vObj;
    ` + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      int slotI = int(_surf.x + 0.5);
      vCol = mix(uCol[slotI], uStain, _surf.z) * _surf.y;
      vMR = uMR[slotI];
      vLight = vec2(slotI == 6 ? 1.0 : 0.0, slotI == 7 ? 1.0 : 0.0);
      vObj = position;`);
  shader.fragmentShader = `
    uniform sampler2D uNoise; uniform vec3 uGlow; uniform vec3 uEye; uniform vec3 uRim; uniform float uGrime;
    varying vec3 vCol; varying vec2 vMR; varying vec2 vLight; varying vec3 vObj;
    ` + shader.fragmentShader
    .replace('#include <color_fragment>', `
      vec2 grime = texture2D(uNoise, vObj.xy * 2.6 + vObj.z * vec2(1.9, 2.3)).rg - 0.5;
      diffuseColor.rgb = vCol * (1.0 + (grime.r * 1.5 + grime.g * 0.6) * uGrime);`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vMR.y + grime.g * 0.45 * uGrime + grime.r * 0.3 * uGrime, 0.08, 1.0);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMR.x;')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uGlow * vLight.x + uEye * vLight.y;')
    .replace('#include <opaque_fragment>', `{
      float rimF = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      outgoingLight += uRim * rimF * rimF * rimF;
    }
    #include <opaque_fragment>`);
}

const col = (hex) => new THREE.Color(hex);

/** Paleta de cada modelo: 8 ranuras [color, metal, rugosidad]. */
function palette(cfg) {
  const glow = [cfg.emissive, 0, 0.5];
  if (cfg.model === 'zombie') {
    return { grime: 0.55, rim: 0.12, stain: cfg.explode || cfg.attack === 'ranged' ? 0x22300c : 0x3a0d08, slots: [
      [cfg.skin, 0, 0.72], [cfg.cloth, 0, 0.92], [cfg.pants, 0, 0.92], [0x1a1612, 0, 0.8],
      [0xd8cfb8, 0, 0.6], [cfg.blood, 0, 0.32], glow, glow] };
  }
  if (cfg.model === 'vampire') {
    return { grime: 0.18, rim: 0.2, stain: 0x2a0812, slots: [
      [cfg.skin, 0, 0.5], [col(cfg.cloth).lerp(col(0x4a4270), 0.35), 0, 0.68], [cfg.cape, 0, 0.6], [0x121016, 0, 0.45],
      [0xe8e2dc, 0, 0.6], [0xd4aa42, 0.9, 0.28], glow, glow] };
  }
  if (cfg.model === 'bat') {
    return { grime: 0.35, rim: 0.3, stain: 0x120a0e, slots: [
      [col(cfg.skin).lerp(col(0x5a4450), 0.4), 0, 0.92], [0x5a2832, 0, 0.62], [0x140e12, 0, 0.5], [0x1c1216, 0, 0.6],
      [0xf0ece4, 0, 0.45], [0x5a0808, 0, 0.4], glow, glow] };
  }
  return { grime: 0.42, rim: 0.22, stain: 0x14100c, slots: [      // robot y araña
    [cfg.armor, 0.3, 0.38], [cfg.accent, 0.5, 0.42], [0x1c2128, 0.55, 0.5], [0x3b424b, 0.75, 0.36],
    [0x9aa6b4, 0.9, 0.25], [0xd4a017, 0.95, 0.28], glow, glow] };
}

/** Material único por enemigo (el destello de impacto y el hielo cambian solo a este). El shader es el mismo para todos. */
export function makeEnemyMaterial(cfg) {
  const P = palette(cfg);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.FrontSide });
  m.userData.u = {
    uCol: { value: P.slots.map(s => (s[0].isColor ? s[0] : col(s[0]))) },
    uMR: { value: P.slots.map(s => new THREE.Vector2(s[1], s[2])) },
    uStain: { value: col(P.stain) },
    uNoise: { value: grimeTexture() },
    uGlow: { value: col(cfg.emissive).multiplyScalar(1.35) },
    uEye: { value: col(cfg.emissive).multiplyScalar(3) },
    uRim: { value: col(cfg.emissive).lerp(col(0x9fb8d8), 0.45).multiplyScalar(P.rim) },
    uGrime: { value: P.grime },
  };
  m.onBeforeCompile = onBeforeCompile;
  m.customProgramCacheKey = () => 'enemy1';
  return m;
}

// ======================================================================= Variantes por tipo (se hornean en la geometría)
const shape = (g, slot, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) => {
  g.scale(...scale); g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); g.translate(...pos);
  return surf(g, slot);
};
function surf(g, slot) {
  if (!g.index) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = slot; a[i * 3 + 1] = 1; }
  const out = new THREE.BufferGeometry();
  out.setIndex(g.index); out.setAttribute('position', g.attributes.position); out.setAttribute('normal', g.attributes.normal);
  out.setAttribute('_surf', new THREE.BufferAttribute(a, 3));
  return out;
}
const sph = (r, slot, p, s = [1, 1, 1]) => shape(new THREE.SphereGeometry(r, 10, 7), slot, p, [0, 0, 0], s);
const cone = (r, h, slot, p, rot, seg = 6) => shape(new THREE.ConeGeometry(r, h, seg).translate(0, h / 2, 0), slot, p, rot);
const box = (w, h, d, slot, p, rot) => shape(new THREE.BoxGeometry(w, h, d), slot, p, rot);
const cyl = (a, b, h, slot, p, rot, seg = 10) => shape(new THREE.CylinderGeometry(a, b, h, seg), slot, p, rot);

const HUMAN_WIDE = (k, arm, leg) => ({
  Body: [k, 1, k], Hips: [k * 0.96, 1, k], Torso: [k, 1.02, k], ArmL: [arm, 1, arm], ArmR: [arm, 1, arm], ForeL: [arm, 1, arm], ForeR: [arm, 1, arm],
  LegL: [leg, 1, leg], LegR: [leg, 1, leg], ShinL: [leg, 1, leg], ShinR: [leg, 1, leg],
});

/** scale: engorda o afina piezas. add: detalles extra pegados a una pieza (no suman dibujos). hide: piezas que no lleva. */
function variant(typeKey, cfg) {
  const v = { scale: {}, add: {}, hide: [] };
  const add = (part, ...g) => { (v.add[part] ??= []).push(...g); };
  switch (typeKey) {
    case 'corredor': v.scale = HUMAN_WIDE(0.86, 0.84, 0.86); break;
    case 'escupidor':
      add('Torso', sph(0.078, GLOW, [0, 0.50, -0.095], [1, 0.9, 0.85]), sph(0.034, GLOW, [-0.07, 0.42, -0.10]), sph(0.028, GLOW, [0.075, 0.44, -0.095]), sph(0.03, GLOW, [0.03, 0.48, 0.13]));
      break;
    case 'tanque':
    case 'abominacion': {
      v.scale = HUMAN_WIDE(1.38, 1.5, 1.32);
      v.scale.Jaw = [1.18, 1.1, 1.22];
      add('Torso', shape(new THREE.SphereGeometry(0.17, 14, 10), MAIN, [0.02, 0.45, 0.13], [0, 0, 0], [1.25, 0.85, 0.9]));
      for (const [x, y, z, r] of [[-0.075, 0.14, -0.092, 0.042], [0.15, 0.39, -0.112, 0.045], [0.06, 0.52, 0.22, 0.05], [-0.13, 0.42, 0.21, 0.04], [-0.2, 0.32, 0.05, 0.036]]) add('Torso', sph(r, GLOW, [x, y, z]));
      for (const s of [-1, 1]) add(s < 0 ? 'ArmL' : 'ArmR', cone(0.026, 0.13, BONE, [0.03 * s, 0.04, 0], [0, 0, -s * 0.7]), cone(0.02, 0.09, BONE, [0.05 * s, -0.03, 0.02], [0, 0, -s * 1.2]));
      if (cfg.boss) {
        for (let i = 0; i < 5; i++) for (const s of [-1, 1]) add('Torso', cone(0.026, 0.24 - i * 0.022, BONE, [s * (0.05 + i * 0.018), 0.50 - i * 0.075, 0.175 - i * 0.022], [0.9 + i * 0.12, 0, -s * 0.35]));
        for (const s of [-1, 1]) add('Head', cone(0.024, 0.17, BONE, [s * 0.062, 0.11, -0.02], [-0.55, 0, -s * 0.55]));
        for (const s of ['ForeL', 'ForeR']) add(s, cone(0.024, 0.17, BONE, [0, -0.05, 0.03], [2.3, 0, 0]));
      }
      break;
    }
    case 'explorador':
      v.scale = HUMAN_WIDE(0.86, 0.88, 0.88);
      for (const s of [-1, 1]) add('Body', box(0.014, 0.30, 0.10, CLOTH, [s * 0.115, 1.43, 0.19], [-0.35, 0, -s * 0.3]), box(0.017, 0.20, 0.02, GLOW, [s * 0.128, 1.46, 0.145], [-0.35, 0, -s * 0.3]));
      break;
    case 'fantasma':
      v.scale = HUMAN_WIDE(0.86, 0.9, 0.88);
      for (const s of [-1, 1]) {
        add('Head', cone(0.024, 0.17, CLOTH, [s * 0.085, 0.09, 0.02], [0.5, 0, -s * 0.5], 5));
        add(s < 0 ? 'ArmL' : 'ArmR', cone(0.03, 0.20, CLOTH, [s * 0.05, 0.05, 0], [0, 0, -s * 0.75], 4), cone(0.012, 0.13, GLOW, [s * 0.03, 0.085, 0], [0, 0, -s * 0.55], 4));
      }
      break;
    case 'pesado':
    case 'jefe':
      v.scale = HUMAN_WIDE(1.22, 1.32, 1.24);
      v.scale.Head = [1.04, 1, 1.04];
      for (const s of [-1, 1]) {
        add('Body', cyl(0.036, 0.042, 0.30, HAIR, [s * 0.17, 1.50, 0.13], [Math.PI / 2 - 0.12, 0, 0]), cyl(0.028, 0.028, 0.012, GLOW, [s * 0.17, 1.518, -0.026], [Math.PI / 2 - 0.12, 0, 0]),
          box(0.09, 0.07, 0.13, DARK, [s * 0.17, 1.46, 0.20], [0, 0, 0]));
      }
      if (cfg.boss) {
        add('Head', cone(0.03, 0.16, EXTRA, [0, 0.15, -0.03], [-0.25, 0, 0], 4));
        for (const s of [-1, 1]) add('Head', cone(0.026, 0.19, EXTRA, [s * 0.075, 0.10, 0], [0, 0, -s * 0.55], 4), cone(0.02, 0.12, EXTRA, [s * 0.1, 0.05, 0.03], [0.3, 0, -s * 1.0], 4));
        for (const s of [-1, 1]) add(s < 0 ? 'ArmL' : 'ArmR', cone(0.034, 0.17, EXTRA, [s * 0.06, 0.07, 0.03], [0, 0, -s * 0.6], 4), cone(0.03, 0.14, EXTRA, [s * 0.08, 0.05, -0.05], [0, 0, -s * 0.85], 4));
      }
      break;
    case 'arana': v.hide = ['Turret']; break;
    case 'reina':
      for (let i = -2; i <= 2; i++) add('Head', cone(0.017, 0.13 - Math.abs(i) * 0.022, CLOTH, [i * 0.036, 0.055, 0.02], [-0.35, 0, -i * 0.28], 5));
      for (const [x, y, z, r] of [[-0.12, 0.53, 0.2, 0.045], [0.12, 0.53, 0.2, 0.045], [-0.135, 0.52, 0.3, 0.05], [0.135, 0.52, 0.3, 0.05]]) add('Body', sph(r, GLOW, [x, y, z]));
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add('Body', cone(0.014, 0.11, CLOTH, [s * 0.05, 0.585, 0.13 + i * 0.075], [0.45, 0, -s * 0.55], 5));
      break;
    case 'conde':
      add('Head', cyl(0.083, 0.076, 0.030, EXTRA, [0, 0.112, 0.012], [0, 0, 0], 16), sph(0.014, GLOW, [0, 0.115, -0.072]));
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI; add('Head', cone(0.013, i ? 0.052 : 0.085, EXTRA, [Math.sin(a) * 0.077, 0.122, 0.012 + Math.cos(a) * 0.077], [0, 0, 0], 4)); }
      for (const s of [-1, 1]) {
        const arm = s < 0 ? 'ArmL' : 'ArmR';
        for (let i = 0; i < 3; i++) add(arm, shape(new THREE.SphereGeometry(0.068 - i * 0.004, 12, 6, 0, Math.PI * 2, 0, 1.25), EXTRA, [s * i * 0.012, 0.012 - i * 0.026, 0], [0, 0, -s * (0.25 + i * 0.16)], [1.05, 0.8, 1.05]));
      }
      break;
  }
  return v;
}

let eggGeo = null;
/** Huevo de la reina araña: usa el mismo material que los enemigos (sin shader nuevo). */
export function eggGeometry() {
  if (eggGeo) return eggGeo;
  const parts = [shape(new THREE.SphereGeometry(0.2, 18, 14), MAIN, [0, 0.26, 0], [0, 0, 0], [1, 1.35, 1])];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, y = 0.1 + (i / 9) * 0.34, r = 0.2 * Math.sqrt(Math.max(0, 1 - ((y - 0.26) / 0.27) ** 2));
    parts.push(sph(0.03 + (i % 3) * 0.008, GLOW, [Math.cos(a) * r, y, Math.sin(a) * r], [1, 1.2, 1]));
  }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; parts.push(cone(0.035, 0.2, HAIR, [Math.cos(a) * 0.19, 0, Math.sin(a) * 0.19], [Math.sin(a) * -0.6, 0, Math.cos(a) * 0.6], 5)); }
  eggGeo = mergeGeometries(parts);
  eggGeo.computeBoundingSphere();
  eggGeo.userData.shared = true;
  return eggGeo;
}

const TEMPLATES = {};
/** Plantilla por tipo: [{name, parent, pos, geo}] con las variantes ya fusionadas. Se arma una vez y se comparte. */
function template(typeKey, cfg) {
  if (TEMPLATES[typeKey]) return TEMPLATES[typeKey];
  const src = enemySource(cfg.model);
  if (!src) return null;
  const v = variant(typeKey, cfg);
  const list = [];
  const visit = (o, parent, ps) => {
    if (v.hide.includes(o.name)) return;
    const s = v.scale[o.name] || [1, 1, 1];
    const pos = o.position.clone().multiply(new THREE.Vector3(...ps));
    let geo = null;
    if (o.isMesh) {
      geo = o.geometry.clone();
      geo.scale(...s);
      if (v.add[o.name]) geo = mergeGeometries([geo, ...v.add[o.name]]) || geo;
      // Las piezas con el pivote en los pies se recentran: así, al morir, giran sobre sí mismas y no flotan
      if (!parent && pos.lengthSq() === 0) {
        geo.computeBoundingBox();
        const c = geo.boundingBox.getCenter(new THREE.Vector3()); c.x = 0; c.z = 0;
        geo.translate(0, -c.y, 0); pos.copy(c);
      }
      geo.computeBoundingSphere();
      geo.computeBoundingBox();
      geo.userData.shared = true;
    }
    list.push({ name: o.name, parent, pos, geo });
    for (const c of o.children) visit(c, o.name, s);
  };
  for (const c of src.children) visit(c, null, [1, 1, 1]);
  TEMPLATES[typeKey] = list;
  return list;
}

/** Crea las piezas de un enemigo. Devuelve { root, nodes } o null si el modelo todavía no cargó. */
export function createEnemyRig(typeKey, cfg, material) {
  const list = template(typeKey, cfg);
  if (!list) return null;
  const root = new THREE.Group();
  const nodes = {};
  for (const t of list) {
    const o = t.geo ? new THREE.Mesh(t.geo, material) : new THREE.Object3D();
    o.name = t.name;
    o.position.copy(t.pos);
    (t.parent ? nodes[t.parent] : root).add(o);
    nodes[t.name] = o;
  }
  return { root, nodes };
}
