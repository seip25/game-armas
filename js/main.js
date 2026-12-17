import * as THREE from 'three';
import { WEAPONS, buildWeaponModel, renderWeaponPreviews } from './weapons.js';
import { Enemy } from './enemies.js';
import { FX } from './fx.js';
import { LookController, requestOrientationPermission } from './look.js';
import { initAudio, sfx, vibrate } from './audio.js';

const $ = (id) => document.getElementById(id);
const ui = {
  menu: $('menu'), hud: $('hud'), video: $('camera-feed'), noCamBg: $('no-camera-bg'),
  weaponList: $('weapon-list'), arStatus: $('ar-status'), arLabel: $('mode-ar-label'),
  start: $('start-btn'), exit: $('exit-btn'), fire: $('fire-btn'), reload: $('reload-btn'),
  hpValue: $('hp-value'), hpFill: $('hp-fill'), wave: $('wave-value'), score: $('score-value'),
  ammo: $('ammo-value'), mag: $('mag-value'), weaponName: $('weapon-name'),
  crosshair: $('crosshair'), hitmarker: $('hitmarker'), banner: $('banner'),
  vignette: $('damage-vignette'), indicators: $('indicators'), floaters: $('floaters'),
  gameover: $('gameover'), goWave: $('go-wave'), goScore: $('go-score'), goDetail: $('go-detail'),
  retry: $('retry-btn'), backMenu: $('menu-btn'),
};

// ---------------------------------------------------------------- Escena
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.xr.enabled = true;
renderer.domElement.className = 'game';
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.01, 100);
scene.add(camera);

scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(2, 5, 3);
scene.add(sun);
camera.add(new THREE.PointLight(0xffffff, 0.6, 2)); // ilumina el arma

const fx = new FX(scene);
const look = new LookController(camera, renderer.domElement);
const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();

// Piso de referencia para probar en PC sin cámara
const testGrid = new THREE.GridHelper(40, 40, 0x6a7b8c, 0x3a4652);
testGrid.visible = false;
scene.add(testGrid);

// Retícula de detección de piso (AR)
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.08, 0.11, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x36d26b, transparent: true, opacity: 0.85 })
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

// ---------------------------------------------------------------- Estado
const state = {
  mode: 'camera',
  weaponId: 'pistola',
  running: false,
  phase: 'idle',          // idle | scan | play | over
  hp: 100, score: 0, wave: 0, kills: 0, headshots: 0, shots: 0, hits: 0,
  ammo: 0, cooldown: 0, reloading: 0, triggerHeld: false,
  enemies: [],
  spawnQueue: 0, spawnTimer: 0, waveDelay: 0,
  floorY: null, floorPoints: [],
  scanTimer: 0,
};

let weapon = null;           // { id, stats, group, muzzle, flash }
const weaponRig = new THREE.Group();
camera.add(weaponRig);
const recoil = { kick: 0, reloadDip: 0 };

let xrSession = null;
let hitTestSource = null;
let cameraStream = null;

// ---------------------------------------------------------------- Menú
const previewCanvases = {};
for (const [id, w] of Object.entries(WEAPONS)) {
  const btn = document.createElement('button');
  btn.className = 'weapon' + (id === state.weaponId ? ' selected' : '');
  btn.dataset.id = id;
  const c = document.createElement('canvas');
  previewCanvases[id] = c;
  btn.append(c);
  btn.insertAdjacentHTML('beforeend', `<b>${w.name}</b><small>${w.desc}</small>`);
  btn.addEventListener('click', () => {
    state.weaponId = id;
    ui.weaponList.querySelectorAll('.weapon').forEach(b => b.classList.toggle('selected', b.dataset.id === id));
  });
  ui.weaponList.append(btn);
}
try { renderWeaponPreviews(previewCanvases); } catch (e) { console.warn('Sin miniaturas', e); }

async function detectAR() {
  const radio = ui.arLabel.querySelector('input');
  let ok = false;
  if (!window.isSecureContext) {
    ui.arStatus.textContent = 'Necesita HTTPS';
  } else if (navigator.xr && navigator.xr.isSessionSupported) {
    try { ok = await navigator.xr.isSessionSupported('immersive-ar'); } catch { ok = false; }
    ui.arStatus.textContent = ok ? 'Ancla los enemigos al piso real (Android)' : 'No disponible en este navegador';
  } else {
    ui.arStatus.textContent = 'No disponible (en iPhone usá el modo cámara)';
  }
  radio.disabled = !ok;
  ui.arLabel.classList.toggle('disabled', !ok);
  if (ok) radio.checked = true;
}
detectAR();

ui.start.addEventListener('click', async () => {
  initAudio();
  state.mode = document.querySelector('input[name="mode"]:checked').value;
  ui.start.disabled = true;
  try {
    if (state.mode === 'ar') await startAR();
    else await startCameraMode();
  } catch (err) {
    console.error(err);
    alert('No se pudo iniciar: ' + (err.message || err));
    exitToMenu();
  } finally {
    ui.start.disabled = false;
  }
});

// ---------------------------------------------------------------- Modo cámara + giroscopio
async function startCameraMode() {
  // iOS pide el permiso del giroscopio dentro del toque, por eso va primero
  await requestOrientationPermission();
  let camOk = false;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    ui.video.srcObject = cameraStream;
    await ui.video.play();
    ui.video.classList.add('on');
    camOk = true;
  } catch (e) {
    console.warn('Sin cámara', e);
  }
  ui.noCamBg.hidden = camOk;
  testGrid.visible = !camOk;

  resetProjection();
  camera.position.set(0, 1.6, 0);
  camera.quaternion.identity();
  look.yaw = 0; look.pitch = 0; look.yawOffset = 0;
  look.start();
  document.body.classList.remove('xr');
  ui.menu.hidden = true;
  ui.hud.hidden = false;
  newGame();
  if (!camOk) showBanner('Modo de prueba sin cámara', 'Arrastrá para mirar · clic o espacio para disparar · R recarga', 3500);
}

// ---------------------------------------------------------------- Modo WebXR AR (Android)
async function startAR() {
  ui.menu.hidden = true;
  ui.hud.hidden = false;
  document.body.classList.add('xr');
  const session = await navigator.xr.requestSession('immersive-ar', {
    requiredFeatures: ['hit-test'],
    optionalFeatures: ['dom-overlay'],
    domOverlay: { root: ui.hud },
  });
  xrSession = session;
  renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(session);
  const viewerSpace = await session.requestReferenceSpace('viewer');
  hitTestSource = await session.requestHitTestSource({ space: viewerSpace });

  session.addEventListener('selectstart', () => {
    if (state.phase !== 'play') return;
    state.triggerHeld = true;
    tryFire();
  });
  session.addEventListener('selectend', () => { state.triggerHeld = false; });
  session.addEventListener('end', () => {
    xrSession = null;
    hitTestSource = null;
    reticle.visible = false;
    if (!ui.hud.hidden) exitToMenu();
  });

  newGame();
}

// Los botones del HUD no deben contar como disparo en AR
ui.hud.addEventListener('beforexrselect', (e) => {
  if (e.target.closest('button, .overlay')) e.preventDefault();
});

function handleHitTest(frame) {
  if (!frame || !hitTestSource) return;
  const refSpace = renderer.xr.getReferenceSpace();
  const results = frame.getHitTestResults(hitTestSource);
  if (!results.length) { reticle.visible = false; return; }
  const pose = results[0].getPose(refSpace);
  if (!pose) return;
  reticle.matrix.fromArray(pose.transform.matrix);
  reticle.visible = state.phase === 'scan';

  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  reticle.matrix.decompose(p, q, s);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  // Solo superficies horizontales bastante más abajo que el celular (el piso)
  if (up.y < 0.85 || p.y > camera.position.y - 0.6) return;
  if (state.floorY === null || p.y < state.floorY - 0.05) state.floorY = p.y;
  if (Math.abs(p.y - state.floorY) > 0.12) return;
  if (state.floorPoints.every(fp => fp.distanceToSquared(p) > 0.25 * 0.25)) {
    state.floorPoints.push(p.clone());
    if (state.floorPoints.length > 80) state.floorPoints.shift();
  }
}

// ---------------------------------------------------------------- Partida
function equipWeapon(id) {
  if (weapon) weaponRig.remove(weapon.group);
  const stats = WEAPONS[id];
  const { group, muzzle } = buildWeaponModel(id);
  weaponRig.add(group);
  weapon = { id, stats, group, muzzle, flash: fx.createMuzzleFlash(muzzle) };
  state.ammo = stats.mag;
  ui.weaponName.textContent = stats.name;
  ui.mag.textContent = stats.mag;
  layoutWeapon();
}

function layoutWeapon() {
  const aspect = window.innerWidth / window.innerHeight;
  const portrait = aspect < 1;
  weaponRig.position.set(portrait ? 0.075 : 0.14, portrait ? -0.12 : -0.11, -0.34);
  weaponRig.rotation.set(0, 0.06, 0);
  weaponRig.scale.setScalar(0.62);
}

function newGame() {
  for (const e of state.enemies) e.dispose();
  Object.assign(state, {
    running: true, hp: 100, score: 0, wave: 0, kills: 0, headshots: 0, shots: 0, hits: 0,
    cooldown: 0, reloading: 0, triggerHeld: false, enemies: [],
    spawnQueue: 0, spawnTimer: 0, waveDelay: 1.2,
  });
  equipWeapon(state.weaponId);
  ui.gameover.hidden = true;
  if (state.mode === 'ar') {
    state.phase = 'scan';
    state.floorY = null;
    state.floorPoints = [];
    state.scanTimer = 0;
    showBanner('Apuntá al piso', 'Mové el celular despacio para detectarlo', 0);
  } else {
    state.phase = 'play';
  }
  updateHUD();
}

function nextWave() {
  state.wave++;
  state.spawnQueue = Math.min(2 + state.wave, 12);
  state.spawnTimer = 0.3;
  showBanner(`OLEADA ${state.wave}`, state.wave === 1 ? 'Apuntá con la mira y disparale a los bots. La cabeza hace más daño.' : '', 2200);
  sfx.wave();
  updateHUD();
}

const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const camPos = new THREE.Vector3();
const camDir = new THREE.Vector3();

function cameraYaw() {
  camera.getWorldDirection(camDir);
  return Math.atan2(-camDir.x, -camDir.z);
}

function spawnEnemy() {
  camera.getWorldPosition(camPos);
  const n = state.wave;
  const alive = state.enemies.filter(e => e.alive).length;
  const firstOfWave = alive === 0;
  let pos = null;

  if (state.mode === 'ar') {
    // Preferir puntos reales del piso que el celular ya vio
    const candidates = state.floorPoints.filter(p => {
      const dx = p.x - camPos.x, dz = p.z - camPos.z;
      const d = Math.hypot(dx, dz);
      return d > 2 && d < 7;
    });
    if (candidates.length) pos = candidates[Math.floor(Math.random() * candidates.length)].clone();
  }
  if (!pos) {
    const spread = firstOfWave ? 0.35 : 1.2;
    const yaw = cameraYaw() + (Math.random() * 2 - 1) * spread;
    const d = state.mode === 'ar' ? 3 + Math.random() * 2.5 : 6 + Math.random() * 4;
    pos = new THREE.Vector3(camPos.x - Math.sin(yaw) * d, 0, camPos.z - Math.cos(yaw) * d);
    pos.y = state.mode === 'ar' ? (state.floorY ?? camPos.y - 1.4) : 0;
  }

  const enemy = new Enemy(scene, pos, {
    stopDist: state.mode === 'ar' ? 1.8 + Math.random() * 1.2 : 3.5 + Math.random() * 2,
    speed: (state.mode === 'ar' ? 0.45 : 0.8) + n * 0.04,
    damage: 8 + Math.min(n, 10),
    aimTime: Math.max(0.75, 1.5 - n * 0.07),
  });
  state.enemies.push(enemy);
}

function updateWaves(dt) {
  const alive = state.enemies.filter(e => e.alive).length;
  if (state.spawnQueue > 0) {
    state.spawnTimer -= dt;
    const maxAlive = Math.min(2 + Math.floor(state.wave / 2), 5);
    if (state.spawnTimer <= 0 && alive < maxAlive) {
      spawnEnemy();
      state.spawnQueue--;
      state.spawnTimer = 1.2 + Math.random() * 1.2;
    }
  } else if (alive === 0) {
    state.waveDelay -= dt;
    if (state.waveDelay <= 0) {
      if (state.wave > 0) { state.score += 250; flashText(window.innerWidth / 2, window.innerHeight * 0.36, '+250 oleada', 'head'); }
      nextWave();
      state.waveDelay = 2.5;
    }
  }
}

// ---------------------------------------------------------------- Disparo
function tryFire() {
  if (state.phase !== 'play' || !weapon) return;
  if (state.reloading > 0 || state.cooldown > 0) return;
  const w = weapon.stats;
  if (state.ammo <= 0) { sfx.empty(); startReload(); return; }

  state.ammo--;
  state.shots++;
  state.cooldown = w.fireDelay;

  camera.updateMatrixWorld(true);
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const muzzlePos = weapon.muzzle.getWorldPosition(new THREE.Vector3());
  const targets = hitTargets();
  const results = new Map(); // enemigo -> { dmg, head, point }

  for (let i = 0; i < w.pellets; i++) {
    const dir = camDir.clone()
      .addScaledVector(right, (Math.random() * 2 - 1) * w.spread)
      .addScaledVector(up, (Math.random() * 2 - 1) * w.spread)
      .normalize();
    raycaster.set(camPos, dir);
    raycaster.far = 60;
    const hit = raycaster.intersectObjects(targets, false)[0];
    if (hit) {
      const { enemy, part } = hit.object.userData;
      const dmg = w.damage[part];
      const r = results.get(enemy) || { dmg: 0, head: false, point: hit.point };
      r.dmg += dmg;
      r.head = r.head || part === 'head';
      results.set(enemy, r);
      fx.tracer(muzzlePos, hit.point);
      fx.impact(hit.point, part === 'head' ? 0xff4040 : 0xffd080);
    } else {
      fx.tracer(muzzlePos, tmpV.copy(camPos).addScaledVector(dir, 25));
    }
  }

  let anyHead = false;
  for (const [enemy, r] of results) {
    if (!enemy.alive) continue;
    state.hits++;
    const killed = enemy.hit(r.dmg);
    anyHead = anyHead || r.head;
    state.score += r.head ? 25 : 10;
    const sp = toScreen(r.point);
    flashText(sp.x, sp.y, (r.head ? '¡CABEZA! ' : '') + r.dmg, r.head ? 'head' : '');
    if (killed) {
      state.kills++;
      state.score += 100;
      if (r.head) { state.headshots++; state.score += 50; }
      sfx.kill();
      vibrate([20, 30, 40]);
    }
  }
  if (results.size) {
    anyHead ? sfx.headshot() : sfx.hit();
    ui.hitmarker.classList.toggle('head', anyHead);
    restartAnim(ui.hitmarker, 'show');
  }

  sfx[w.sound]();
  vibrate(w.pellets > 1 ? 40 : 15);
  fx.showMuzzleFlash(weapon.flash, w.pellets > 1 ? 0.2 : 0.12);
  recoil.kick = Math.min(recoil.kick + w.recoil, 0.25);
  restartAnim(ui.crosshair, 'kick', 90);
  if (state.ammo === 0) setTimeout(() => { if (state.ammo === 0 && state.reloading <= 0) startReload(); }, 250);
  updateHUD();
}

function hitTargets() {
  const list = [];
  for (const e of state.enemies) if (e.alive) list.push(...e.hitMeshes);
  return list;
}

function startReload() {
  if (!weapon || state.reloading > 0 || state.ammo === weapon.stats.mag || state.phase !== 'play') return;
  state.reloading = weapon.stats.reload;
  sfx.reload();
  updateHUD();
}

// ---------------------------------------------------------------- Daño al jugador
const enemyCtx = {
  playerPos: new THREE.Vector3(),
  dodgeable: false,
  onAimStart() { sfx.laserCharge(); },
  onFire(enemy, didHit) {
    if (state.phase !== 'play') return;
    sfx.enemyShot();
    const from = enemy.gunTip.getWorldPosition(new THREE.Vector3());
    const to = enemyCtx.playerPos.clone();
    to.y -= 0.15;
    if (!didHit) {
      const side = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      to.addScaledVector(side, Math.random() < 0.5 ? -0.6 : 0.6);
    }
    fx.tracer(from, to, 0xff5050);
    if (didHit) {
      state.hp = Math.max(0, state.hp - enemy.damage);
      sfx.hurt();
      vibrate(120);
      restartAnim(ui.vignette, 'hit', 60);
      if (state.hp <= 0) gameOver();
    } else {
      sfx.whizz();
    }
    updateHUD();
  },
};

function gameOver() {
  state.phase = 'over';
  state.triggerHeld = false;
  for (const e of state.enemies) { e.laser.visible = false; }
  const acc = state.shots ? Math.round((state.hits / state.shots) * 100) : 0;
  ui.goWave.textContent = state.wave;
  ui.goScore.textContent = state.score;
  ui.goDetail.textContent = `${state.kills} bots eliminados · ${state.headshots} a la cabeza · ${acc}% de precisión`;
  ui.gameover.hidden = false;
  showBanner('', '', 0);
  vibrate([200, 100, 200]);
}

// ---------------------------------------------------------------- HUD
function updateHUD() {
  ui.hpValue.textContent = state.hp;
  ui.hpFill.style.width = state.hp + '%';
  ui.hpFill.classList.toggle('low', state.hp <= 30);
  ui.wave.textContent = Math.max(1, state.wave);
  ui.score.textContent = state.score;
  ui.ammo.textContent = state.reloading > 0 ? '…' : state.ammo;
  ui.ammo.parentElement.parentElement.classList.toggle('empty', state.ammo === 0);
}

let bannerTimer = null;
function showBanner(title, sub = '', ms = 2000) {
  ui.banner.innerHTML = title ? `${title}${sub ? `<small>${sub}</small>` : ''}` : '';
  ui.banner.classList.toggle('show', !!title);
  clearTimeout(bannerTimer);
  if (title && ms > 0) bannerTimer = setTimeout(() => ui.banner.classList.remove('show'), ms);
}

function restartAnim(el, cls, removeAfter) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  if (removeAfter) setTimeout(() => el.classList.remove(cls), removeAfter);
}

function flashText(x, y, text, cls = '') {
  const d = document.createElement('div');
  d.className = 'floater ' + cls;
  d.textContent = text;
  d.style.left = x + 'px';
  d.style.top = y + 'px';
  ui.floaters.append(d);
  setTimeout(() => d.remove(), 800);
}

function toScreen(p) {
  const v = p.clone().project(camera);
  return { x: (v.x + 1) / 2 * window.innerWidth, y: (1 - v.y) / 2 * window.innerHeight };
}

// Flechas en el borde que señalan enemigos fuera de la vista
const indicatorPool = [];
const invCam = new THREE.Matrix4();
function updateIndicators() {
  const alive = state.phase === 'play' ? state.enemies.filter(e => e.alive) : [];
  while (indicatorPool.length < alive.length) {
    const d = document.createElement('div');
    d.className = 'ind';
    ui.indicators.append(d);
    indicatorPool.push(d);
  }
  invCam.copy(camera.matrixWorld).invert();
  const W = window.innerWidth, H = window.innerHeight;
  indicatorPool.forEach((el, i) => {
    const e = alive[i];
    if (!e) { el.style.display = 'none'; return; }
    tmpV.copy(e.root.position); tmpV.y += 1.2;
    tmpV2.copy(tmpV).project(camera);
    tmpV.applyMatrix4(invCam);
    const onScreen = tmpV.z < 0 && Math.abs(tmpV2.x) < 0.95 && Math.abs(tmpV2.y) < 0.95;
    if (onScreen) { el.style.display = 'none'; return; }
    let x = tmpV.x, y = tmpV.y;
    if (tmpV.z > 0) { y = Math.min(y, 0) * 0.2; if (Math.abs(x) < 0.01) x = 0.01; }
    const ang = Math.atan2(x, y);
    const R = Math.min(W, H) * 0.42;
    el.style.display = 'block';
    el.style.left = (W / 2 + Math.sin(ang) * R) + 'px';
    el.style.top = (H / 2 - Math.cos(ang) * R) + 'px';
    el.style.transform = `rotate(${ang}rad)`;
    el.classList.toggle('aiming', e.state === 'aim');
  });
}

// ---------------------------------------------------------------- Controles
ui.fire.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  initAudio();
  state.triggerHeld = true;
  ui.fire.classList.add('pressed');
  tryFire();
});
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) {
  ui.fire.addEventListener(ev, () => { state.triggerHeld = false; ui.fire.classList.remove('pressed'); });
}
ui.reload.addEventListener('click', () => startReload());
ui.exit.addEventListener('click', () => exitToMenu());
ui.retry.addEventListener('click', () => newGame());
ui.backMenu.addEventListener('click', () => exitToMenu());

// Tocar la pantalla (sin arrastrar) también dispara en modo cámara
let downAt = 0;
renderer.domElement.addEventListener('pointerdown', () => { downAt = performance.now(); });
renderer.domElement.addEventListener('pointerup', () => {
  if (state.mode !== 'camera') return;
  if (look.moved < 8 && performance.now() - downAt < 350) tryFire();
});

window.addEventListener('keydown', (e) => {
  if (ui.hud.hidden) return;
  if (e.code === 'Space') { e.preventDefault(); if (!state.triggerHeld) { state.triggerHeld = true; tryFire(); } }
  if (e.code === 'KeyR') startReload();
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') state.triggerHeld = false; });

function exitToMenu() {
  state.running = false;
  state.phase = 'idle';
  state.triggerHeld = false;
  for (const e of state.enemies) e.dispose();
  state.enemies = [];
  if (xrSession) { const s = xrSession; xrSession = null; s.end().catch(() => {}); }
  if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
  ui.video.classList.remove('on');
  ui.noCamBg.hidden = true;
  testGrid.visible = false;
  look.stop();
  showBanner('', '', 0);
  ui.gameover.hidden = true;
  ui.hud.hidden = true;
  ui.menu.hidden = false;
  document.body.classList.remove('xr');
  resetProjection();
}

function resetProjection() {
  camera.fov = 62;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', () => {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  layoutWeapon();
});

// ---------------------------------------------------------------- Bucle principal
let onTargetCheck = 0;
function loop(time, frame) {
  const dt = Math.min(clock.getDelta(), 0.05);

  if (renderer.xr.isPresenting) {
    renderer.xr.updateCamera(camera);
    handleHitTest(frame);
  } else {
    look.update();
  }
  camera.updateMatrixWorld(true);

  if (state.running) {
    camera.getWorldPosition(enemyCtx.playerPos);
    enemyCtx.dodgeable = state.mode === 'ar';

    if (state.phase === 'scan') {
      if (state.floorPoints.length >= 3) {
        state.scanTimer += dt;
        if (state.scanTimer > 0.5) {
          state.phase = 'play';
          reticle.visible = false;
          showBanner('¡Piso detectado!', 'Movete para esquivar los láseres rojos', 1800);
        }
      }
    } else if (state.phase === 'play') {
      updateWaves(dt);
      if (state.cooldown > 0) state.cooldown -= dt;
      if (state.reloading > 0) {
        state.reloading -= dt;
        if (state.reloading <= 0) { state.ammo = weapon.stats.mag; updateHUD(); }
      }
      if (state.triggerHeld && weapon?.stats.auto) tryFire();

      // Mira roja cuando apunta a un enemigo
      if ((onTargetCheck += dt) > 0.08) {
        onTargetCheck = 0;
        camera.getWorldPosition(camPos);
        camera.getWorldDirection(camDir);
        raycaster.set(camPos, camDir);
        ui.crosshair.classList.toggle('on-target', raycaster.intersectObjects(hitTargets(), false).length > 0);
      }
    }

    for (const e of state.enemies) {
      if (state.phase === 'over' && e.alive) continue; // congelados al perder
      e.update(dt, enemyCtx);
    }
    state.enemies = state.enemies.filter(e => !e.removed);
    updateIndicators();
  }

  // Retroceso y animación de recarga del arma
  if (weapon) {
    recoil.kick *= Math.pow(0.0005, dt);
    const reloadT = state.reloading > 0 ? 1 : 0;
    recoil.reloadDip += (reloadT - recoil.reloadDip) * Math.min(1, dt * 10);
    const bob = Math.sin(time * 0.002) * 0.003;
    weapon.group.position.set(0, bob - recoil.reloadDip * 0.12, recoil.kick * 0.6);
    weapon.group.rotation.set(recoil.kick * 2.2 - recoil.reloadDip * 0.6, 0, recoil.reloadDip * 0.5);
    fx.updateMuzzleFlash(weapon.flash, dt);
  }
  fx.update(dt);

  renderer.render(scene, camera);
}
renderer.setAnimationLoop(loop);

// Para pruebas automatizadas
window.__game = { state, camera, scene, tryFire, newGame };
