import * as THREE from 'three';

// Estadísticas de cada arma. El daño se separa por zona: cuerpo y cabeza.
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

const metal = () => new THREE.MeshStandardMaterial({ color: 0x23272e, metalness: 0.7, roughness: 0.35 });
const darkMetal = () => new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.6, roughness: 0.5 });
const polymer = () => new THREE.MeshStandardMaterial({ color: 0x2f3338, metalness: 0.1, roughness: 0.8 });
const wood = () => new THREE.MeshStandardMaterial({ color: 0x7a4a26, metalness: 0.0, roughness: 0.65 });
const accent = () => new THREE.MeshStandardMaterial({ color: 0xff5a1f, metalness: 0.3, roughness: 0.4, emissive: 0x331000 });

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}
// Cilindro orientado sobre el eje Z (hacia donde apunta el arma).
function tube(r, len, mat, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

/**
 * Construye el modelo 3D del arma con primitivas.
 * El arma apunta hacia -Z. Devuelve { group, muzzle } donde muzzle marca la boca del cañón.
 */
export function buildWeaponModel(id) {
  const g = new THREE.Group();
  const muzzle = new THREE.Object3D();

  if (id === 'pistola') {
    const m = metal(), p = polymer();
    g.add(box(0.032, 0.034, 0.19, m, 0, 0.02, -0.02));          // corredera
    g.add(box(0.028, 0.022, 0.17, p, 0, -0.006, -0.01));        // armazón
    const grip = box(0.03, 0.11, 0.045, p, 0, -0.06, 0.05);
    grip.rotation.x = -0.25; g.add(grip);
    g.add(box(0.006, 0.03, 0.035, darkMetal(), 0, -0.03, 0.005)); // guardamonte
    g.add(tube(0.008, 0.02, darkMetal(), 0, 0.02, -0.12));      // boca
    g.add(box(0.008, 0.008, 0.01, accent(), 0, 0.041, -0.1));   // mira delantera
    g.add(box(0.034, 0.003, 0.05, accent(), 0, 0.0, -0.05));    // franja
    muzzle.position.set(0, 0.02, -0.135);
  } else if (id === 'rifle') {
    const m = metal(), p = polymer(), d = darkMetal();
    g.add(box(0.04, 0.06, 0.28, m, 0, 0.0, -0.05));             // cajón
    g.add(box(0.044, 0.05, 0.2, p, 0, -0.005, -0.27));          // guardamanos
    g.add(tube(0.011, 0.2, d, 0, 0.005, -0.45));                // cañón
    g.add(tube(0.016, 0.05, d, 0, 0.005, -0.56));               // bocacha
    const mag = box(0.028, 0.12, 0.05, d, 0, -0.09, -0.08);
    mag.rotation.x = 0.2; g.add(mag);
    const grip = box(0.03, 0.09, 0.04, p, 0, -0.07, 0.06);
    grip.rotation.x = -0.3; g.add(grip);
    g.add(box(0.035, 0.07, 0.2, p, 0, -0.02, 0.19));            // culata
    g.add(tube(0.018, 0.13, d, 0, 0.06, -0.05));                // mira óptica
    g.add(box(0.012, 0.022, 0.06, m, 0, 0.038, -0.05));         // montura
    g.add(box(0.046, 0.004, 0.12, accent(), 0, 0.022, -0.27));  // franja
    muzzle.position.set(0, 0.005, -0.59);
  } else {
    const m = metal(), w = wood(), d = darkMetal();
    g.add(box(0.045, 0.06, 0.22, m, 0, 0, -0.02));              // cajón
    g.add(tube(0.016, 0.5, d, 0, 0.012, -0.36));                // cañón
    g.add(tube(0.013, 0.42, d, 0, -0.02, -0.32));               // tubo cargador
    g.add(tube(0.024, 0.14, w, 0, -0.02, -0.3, 10));            // corredera (pump)
    g.add(box(0.04, 0.08, 0.26, w, 0, -0.035, 0.2));            // culata
    const grip = box(0.032, 0.08, 0.04, w, 0, -0.06, 0.07);
    grip.rotation.x = -0.4; g.add(grip);
    g.add(box(0.05, 0.004, 0.06, accent(), 0, 0.031, -0.05));
    muzzle.position.set(0, 0.012, -0.62);
  }

  g.add(muzzle);
  g.traverse(o => { if (o.isMesh) { o.renderOrder = 10; } });
  return { group: g, muzzle };
}

/** Dibuja una miniatura de cada arma para el menú. */
export function renderWeaponPreviews(canvases) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const w = 160, h = 80;
  r.setSize(w, h, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 3.5));
  const dl = new THREE.DirectionalLight(0xffffff, 3.5);
  dl.position.set(0.5, 2, 3);
  scene.add(dl);
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.01, 10);

  for (const [id, canvas] of Object.entries(canvases)) {
    const { group } = buildWeaponModel(id);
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
  r.dispose();
}
