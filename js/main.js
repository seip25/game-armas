import * as THREE from 'three';
import { WEAPONS, PRIMARY_IDS, SECONDARY_IDS, buildWeaponModel, renderWeaponPreviews } from './weapons.js';
import { Enemy, ENEMY_TYPES, THEMES, pickEnemyType, pickBossType, bossTip } from './enemies.js';
import { FX } from './fx.js';
import { LookController, requestOrientationPermission } from './look.js';
import { initAudio, sfx, vibrate } from './audio.js';
import { setupRenderer, createEnvTexture, CameraEnvProbe, createShadowCatcher, createArena, glowTexture } from './gfx.js';
import { SelectiveBloom } from './bloom.js';
import { AutoQuality, FpsMeter, qualityLevels } from './perf.js';
import { Pickup, buildGrenadeModel } from './pickups.js';
import { Egg } from './egg.js';
import { CARDS, RARITY, drawCards, boostWeapon } from './perks.js';
import { DailyMissions } from './missions.js';
import { Grenade } from './grenades.js';
import { PoseDetector } from './pose.js';
import { OnlineClient } from './online.js';
import { StreamHub } from './spectate.js';
import { preloadModels, SKINS, isSkinUnlocked } from './models.js';

const $ = (id) => document.getElementById(id);
const ui = {
  menu: $('menu'), hud: $('hud'), video: $('camera-feed'), noCamBg: $('no-camera-bg'),
  weaponList: $('weapon-list'), arStatus: $('ar-status'), arLabel: $('mode-ar-label'),
  panelOffline: $('panel-offline'), panelOnline: $('panel-online'),
  onlineName: $('online-name'), onlineColor: $('online-color'),
  createMode: $('create-mode'), createPass: $('create-pass'), createRoomBtn: $('create-room-btn'),
  joinCode: $('join-code'), joinPass: $('join-pass'), joinRoomBtn: $('join-room-btn'),
  onlineMsg: $('online-msg'), installBtn: $('install-btn'),
  lobby: $('lobby'), lobbyCode: $('lobby-code'), lobbyCopy: $('lobby-copy'), lobbyWhatsapp: $('lobby-whatsapp'),
  lobbyMode: $('lobby-mode'), lobbyTeamRow: $('lobby-team-row'),
  lobbyPlayers: $('lobby-players'), lobbyStart: $('lobby-start'), lobbyLeave: $('lobby-leave'),
  poseOverlay: $('pose-overlay'),
  start: $('start-btn'), exit: $('exit-btn'), fire: $('fire-btn'), reload: $('reload-btn'),
  grenadeBtn: $('grenade-btn'), grenadeCount: $('grenade-count'),
  hpValue: $('hp-value'), hpFill: $('hp-fill'), wave: $('wave-value'), score: $('score-value'),
  statALabel: $('stat-a-label'), statBLabel: $('stat-b-label'),
  ammo: $('ammo-value'), mag: $('mag-value'), weaponName: $('weapon-name'), ammoPips: $('ammo-pips'),
  crosshair: $('crosshair'), gazeRing: $('gaze-ring'), hitmarker: $('hitmarker'),
  banner: $('banner'), streak: $('streak'), killfeed: $('killfeed'),
  vignette: $('damage-vignette'), dmgDir: $('dmg-dir'), healFlash: $('heal-flash'),
  indicators: $('indicators'), floaters: $('floaters'),
  cards: $('cards'), cardsList: $('cards-list'), cardsTitle: $('cards-title'), missionList: $('mission-list'), missionHint: $('mission-hint'),
  goMissions: $('go-missions'),
  gameover: $('gameover'), goTitle: $('go-title'), goSub: $('go-sub'),
  goWave: $('go-wave'), goScore: $('go-score'),
  goDetail: $('go-detail'), goStreak: $('go-streak'),
  retry: $('retry-btn'), backLobbyBtn: $('back-lobby-btn'), backMenu: $('menu-btn'),
  themeList: $('theme-list'), themeDesc: $('theme-desc'),
  createBotsRow: $('create-bots-row'), createExtra: $('create-extra'), createBotsHint: $('create-bots-hint'),
  lobbySettings: $('lobby-settings'), lobbyTheme: $('lobby-theme'), lobbyExtra: $('lobby-extra'),
  coopBoard: $('coop-board'), goRank: $('go-rank'),
  diffList: $('diff-list'), diffDesc: $('diff-desc'), lobbyDiff: $('lobby-diff'),
  qualityList: $('quality-list'), qualityDesc: $('quality-desc'), fpsToggle: $('fps-toggle'), fpsMeter: $('fps-meter'),
  swap: $('swap-btn'), swapName: $('swap-name'), scopeBtn: $('scope-btn'), scopeOverlay: $('scope-overlay'),
  grenadeTypes: $('grenade-types'), grenadeGhost: $('grenade-ghost'), blind: $('blind'), frost: $('frost'),
  skinList: $('skin-list'), skinDesc: $('skin-desc'),
  killcam: $('killcam'), killcamImg: $('killcam-img'), killcamCap: $('killcam-cap'), duelBtn: $('duel-btn'),
  scanBox: $('scan-box'), scanTitle: $('scan-title'), scanSub: $('scan-sub'), scanFill: $('scan-fill'), rescanBtn: $('rescan-btn'),
  scanChips: $('scan-chips'), scanSkip: $('scan-skip'), shieldTag: $('shield-tag'), finish: $('duel-finish'),
  lobbyCount: $('lobby-count'), rematchBtn: $('rematch-btn'), goUnit: $('go-unit'), goSummary: $('go-summary'),
  spectate: $('spectate'), specVideo: $('spec-video'), specName: $('spec-name'), specStatus: $('spec-status'),
  specPrev: $('spec-prev'), specNext: $('spec-next'),
};

// ---------------------------------------------------------------- Escena
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.xr.enabled = true;
setupRenderer(renderer);
renderer.domElement.className = 'game';
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.01, 100);
scene.add(camera);

const defaultEnv = createEnvTexture(renderer);
scene.environment = defaultEnv;
scene.environmentIntensity = 0.9;
const envProbe = new CameraEnvProbe(renderer, defaultEnv);
const bloom = new SelectiveBloom(renderer);

const hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 0.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.5);
sun.position.set(4, 10, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -12;
sun.shadow.camera.right = 12;
sun.shadow.camera.top = 12;
sun.shadow.camera.bottom = -12;
sun.shadow.camera.near = 0.5;
sun.shadow.camera.far = 40;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(sun.target);
// Luz fija pegada a la cámara: en reposo da un leve relleno al arma y al disparar ilumina guantes/metal con el fogonazo
const weaponFlashLight = new THREE.PointLight(0xffffff, 0.5, 2.4);
camera.add(weaponFlashLight);
let weaponFlashT = 0;
let weaponHeat = 0;

const fx = new FX(scene, renderer.getPixelRatio());
const look = new LookController(camera, renderer.domElement);
const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();

const shadowCatcher = createShadowCatcher();
shadowCatcher.visible = false;
scene.add(shadowCatcher);

const arena = createArena(renderer);
scene.add(arena);
scene.fog = arena.userData.fog;

// Showcase del menú (3 enemigos del tema elegido haciendo idle detrás de la tarjeta)
const showcaseGroup = new THREE.Group();
scene.add(showcaseGroup);
let showcaseBots = [];
function buildShowcase(themeKey) {
  for (const b of showcaseBots) b.dispose();
  const types = (THEMES[themeKey] || THEMES.zombis).showcase;
  const spots = [[0, 0, 0, Math.PI], [-1.45, 0, -0.5, Math.PI - 0.25], [1.55, 0, -0.6, Math.PI + 0.25]];
  showcaseBots = types.map((t, i) => {
    const [x, y, z, ry] = spots[i];
    const e = new Enemy(showcaseGroup, new THREE.Vector3(x, y, z), { type: t, showcase: true });
    e.root.rotation.y = ry;
    return e;
  });
}

// Retícula de detección de piso (AR)
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.08, 0.11, 32).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x36d26b, transparent: true, opacity: 0.85 })
);
reticle.matrixAutoUpdate = false;
reticle.visible = false;
scene.add(reticle);

// Trayectoria de previsualización de granada
const TRAJ_STEPS = 40;
const trajPos = new Float32Array(TRAJ_STEPS * 3);
const trajGeo = new THREE.BufferGeometry();
trajGeo.setAttribute('position', new THREE.BufferAttribute(trajPos, 3).setUsage(THREE.DynamicDrawUsage));
const trajPoints = new THREE.Points(trajGeo, new THREE.PointsMaterial({
  size: 0.08,
  color: 0xffd23f,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
  sizeAttenuation: true,
  map: glowTexture('255,255,255'),
}));
trajPoints.frustumCulled = false;
trajPoints.visible = false;
scene.add(trajPoints);

const trajRing = new THREE.Mesh(
  new THREE.RingGeometry(0.92, 1.0, 48).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({
    color: 0xffd23f, transparent: true, opacity: 0.35,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  })
);
trajRing.visible = false;
scene.add(trajRing);

// ---------------------------------------------------------------- Estado
const state = {
  mode: 'camera',
  weaponId: 'rifle',       // arma en la mano
  primaryId: WEAPONS[localStorage.getItem('ga_primary')]?.slot === 'primary' ? localStorage.getItem('ga_primary') : 'rifle',
  secondaryId: WEAPONS[localStorage.getItem('ga_secondary')]?.slot === 'secondary' ? localStorage.getItem('ga_secondary') : 'pistola',
  ammoBy: {},             // balas que quedaron en cada arma al cambiar
  holsterAt: 0,           // cuándo se guardó la otra arma (se recarga sola a los 3 s)
  scoped: false,
  running: false,
  phase: 'idle',          // idle | scan | play | cards | over
  maxHp: 100, perks: {}, regenT: 0, // mejoras de la partida (offline)
  hp: 100, score: 0, wave: 0, kills: 0, headshots: 0, shots: 0, hits: 0,
  ammo: 0, cooldown: 0, reloading: 0, triggerHeld: false,
  enemies: [],
  pickups: [],
  grenadesLive: [],
  gInv: { frag: 1, flash: 1, ice: 1, fire: 1 }, // granadas por tipo
  gType: 'frag',
  grenadeTarget: null,    // punto del piso al arrastrar la granada
  fireZones: [],          // fuego de granadas incendiarias
  blindT: 0, blindMax: 1, // encandilado por una cegadora
  pvpFrozenT: 0,          // congelado por una granada de hielo de un rival (online)
  aimingGrenade: false,
  streak: 0, streakTimer: 0, bestStreak: 0, mult: 1,
  gaze: { target: null, t: 0 },
  firstGrenadeShown: false,
  bossSpawnedThisWave: false,
  spawnQueue: 0, spawnTimer: 0, waveDelay: 0,
  floorY: null, floorPoints: [],
  scanTimer: 0,
  onlineAlive: true,
  roomPass: '',
  theme: localStorage.getItem('ga_theme') || 'zombis',
  coop: null,             // null | 'race' | 'horde' (online contra bots)
  coopEndAt: 0, coopStartAt: 0, coopDown: false, coopRespawnT: 0, coopLastCount: -1,
  coopReady: false,       // la vista ya está armada para recibir enemigos del servidor
  coopPending: [],        // enemigos que llegaron mientras se armaba la vista
  skin: localStorage.getItem('ga_skin') || 'tactico',
  duelReady: false, duelManualReady: false,
  scanTarget: null,       // a qué rival hay que fijar ahora (id), o null si se puede disparar
  leaderId: null,         // todos contra todos: quién lleva la corona
  shotPhoto: null,        // foto del último tiro acertado (online)
  bestShot: null,         // la mejor baja de la partida: { img, name, head, metres, score }
  drawAt: 0,              // duelo: cuándo llegó la señal
  roundOver: false,       // entre rondas o sets
  roundNote: '',          // detalle de cómo terminó la ronda
  duelBest: 0,            // duelo: mejor reacción de esta partida (ms)
  slowT: 0,               // cámara lenta al ganar el duelo
  infectionEndAt: 0,
};
// Estadísticas persistentes para desbloquear skins de armas
const career = (() => {
  try {
    const d = JSON.parse(localStorage.getItem('ga_stats') || '{}');
    return { kills: d.kills || 0, headshots: d.headshots || 0, wins: d.wins || 0, missions: d.missions || 0 };
  } catch { return { kills: 0, headshots: 0, wins: 0, missions: 0 }; }
})();
if (!isSkinUnlocked(state.skin, career)) state.skin = 'tactico';
/** Enemigos compartidos de los modos contra bots: id del servidor → Enemy local. */
const netEnemies = new Map();
if (!THEMES[state.theme]) state.theme = 'zombis';
buildShowcase(state.theme);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  ui.installBtn.hidden = false;
});
ui.installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  ui.installBtn.hidden = true;
});

const poseDetector = new PoseDetector();
poseDetector.onScan = (ev) => handleRivalScan(ev);
const poseCtx = ui.poseOverlay.getContext('2d');
const online = new OnlineClient({
  onState(room, myId) { renderLobby(room, myId); },
  onStart(room) { startOnlinePlay(room); },
  onDamaged(msg) { handleOnlineDamaged(msg); },
  onKilled(msg) { handleOnlineKilled(msg); },
  onRespawned(msg) { handleOnlineRespawned(msg); },
  onGameOver(msg) { handleOnlineGameOver(msg); },
  onCoopUpdate(msg) { handleCoopUpdate(msg); },
  onCoopDown(msg) { handleCoopDown(msg); },
  onBotSpawn(bot) { handleBotSpawn(bot); },
  onBotHp(msg) { netEnemies.get(msg.id)?.netSetHp(msg.hp); },
  onBotDown(msg) { if (msg.by !== online.playerId) netEnemies.get(msg.id)?.netDown(); },
  onBotSync(bots) { handleBotSync(bots); },
  onRoundOver(msg) { handleRoundOver(msg); },
  onRoundStart(msg) { handleRoundStart(msg); },
  onStatus(msg) { handleStatus(msg); },
  onNearMiss(msg) { handleNearMiss(msg); },
  onFightStart(msg) { handleFightStart(msg); },
  onDuelWait(msg) { handleDuelWait(msg); },
  onDuelDraw(msg) { handleDuelDraw(msg); },
  onDuelFoul(msg) { handleDuelFoul(msg); },
  onDuelRepeat(msg) { handleDuelRepeat(msg); },
  onDuelResult(msg) { handleDuelResult(msg); },
  onShielded(msg) { handleShielded(msg); },
  onRtc(from, data) { streamHub.handle(from, data); },
  onError(message) { setOnlineMsg(message, true); },
  onClose(reason) {
    if (state.mode === 'online' || !ui.lobby.hidden) {
      exitToMenu();
      setOnlineMsg(reason || 'Se cerró la conexión con el servidor', true);
    }
  },
});

let weapon = null;
const weaponRig = new THREE.Group();
camera.add(weaponRig);
const recoil = { kick: 0, reloadDip: 0, pumpT: 0, boltT: 0, hammerT: 0, swayX: 0, swayY: 0, prevYaw: 0, prevPitch: 0 };

let xrSession = null;
let hitTestSource = null;
let cameraStream = null;
let heartbeatTimer = 0;

function currentFloorY() {
  return state.mode === 'ar' ? (state.floorY ?? camera.position.y - 1.4) : 0;
}

// ---------------------------------------------------------------- Menú
function setOnlineMsg(text, isErr = false) {
  ui.onlineMsg.textContent = text || '';
  ui.onlineMsg.classList.toggle('err', isErr);
}

function selectTab(tabName) {
  document.querySelectorAll('#menu .tabs .tab').forEach(b => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  ui.panelOffline.hidden = tabName !== 'offline';
  ui.panelOnline.hidden = tabName !== 'online';
}

document.querySelectorAll('#menu .tabs .tab').forEach(btn => {
  btn.addEventListener('click', () => selectTab(btn.dataset.tab));
});

ui.onlineName.value = localStorage.getItem('ga_name') || 'Jugador';
ui.onlineColor.value = localStorage.getItem('ga_color') || 'red';
ui.onlineName.addEventListener('change', () => localStorage.setItem('ga_name', ui.onlineName.value));
ui.onlineColor.addEventListener('change', () => localStorage.setItem('ga_color', ui.onlineColor.value));

const urlSala = new URLSearchParams(location.search).get('sala');
if (urlSala) {
  selectTab('online');
  ui.joinCode.value = urlSala.toUpperCase();
}

const previewCanvases = {};
function buildWeaponRow(label, ids, slotKey) {
  const lab = document.createElement('div');
  lab.className = 'slot-label';
  lab.textContent = label;
  const row = document.createElement('div');
  row.className = 'weapon-row' + (slotKey === 'secondaryId' ? ' sec' : '');
  for (const id of ids) {
    const w = WEAPONS[id];
    const btn = document.createElement('button');
    btn.className = 'weapon' + (id === state[slotKey] ? ' selected' : '');
    btn.dataset.id = id;
    const c = document.createElement('canvas');
    previewCanvases[id] = c;
    btn.append(c);
    btn.insertAdjacentHTML('beforeend', `<b>${w.name}</b><small>${w.desc}</small>`);
    btn.addEventListener('click', () => {
      state[slotKey] = id;
      localStorage.setItem(slotKey === 'primaryId' ? 'ga_primary' : 'ga_secondary', id);
      row.querySelectorAll('.weapon').forEach(b => b.classList.toggle('selected', b.dataset.id === id));
      state.weaponId = state.primaryId;
      if (online.room) online.updatePlayer({ weaponId: state.primaryId });
    });
    row.append(btn);
  }
  ui.weaponList.append(lab, row);
}
buildWeaponRow('Principal', PRIMARY_IDS, 'primaryId');
buildWeaponRow('Secundaria', SECONDARY_IDS, 'secondaryId');
state.weaponId = state.primaryId;

// ---- Skins de armas desbloqueables
function renderSkinList() {
  ui.skinList.innerHTML = '';
  for (const [key, s] of Object.entries(SKINS)) {
    const unlocked = isSkinUnlocked(key, career);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip skin-chip' + (state.skin === key ? ' selected' : '') + (unlocked ? '' : ' locked');
    b.dataset.skin = key;
    b.innerHTML = `<i class="swatch" style="background:${s.swatch}"></i>${unlocked ? s.name : '🔒 ' + s.name}`;
    b.addEventListener('click', () => {
      if (!isSkinUnlocked(key, career)) {
        const have = career[s.req.stat] || 0;
        ui.skinDesc.textContent = `Bloqueada · Necesitás ${s.desc} (llevás ${have}/${s.req.count})`;
        sfx.empty?.();
        return;
      }
      selectSkin(key);
    });
    ui.skinList.append(b);
  }
  const cur = SKINS[state.skin] || SKINS.tactico;
  ui.skinDesc.textContent = `${cur.name} · ${cur.req ? 'Desbloqueada' : cur.desc} · Total: ${career.kills} bajas, ${career.headshots} cabezas`;
}

function selectSkin(key) {
  if (!SKINS[key] || !isSkinUnlocked(key, career)) return;
  state.skin = key;
  localStorage.setItem('ga_skin', key);
  renderSkinList();
  try { renderWeaponPreviews(previewCanvases, state.skin); } catch (e) { console.warn('Sin miniaturas', e); }
  if (weapon && state.running) {
    const savedAmmo = state.ammo;
    equipWeapon(weapon.id);
    state.ammo = savedAmmo;
    updateHUD();
  }
}

function recordCareerStat(killsD = 0, headsD = 0, winsD = 0, missionsD = 0) {
  const before = {};
  for (const k of Object.keys(SKINS)) before[k] = isSkinUnlocked(k, career);
  career.kills += killsD;
  career.headshots += headsD;
  career.wins += winsD;
  career.missions += missionsD;
  try { localStorage.setItem('ga_stats', JSON.stringify(career)); } catch { /* noop */ }
  let unlockedNew = null;
  for (const k of Object.keys(SKINS)) {
    if (!before[k] && isSkinUnlocked(k, career)) unlockedNew = SKINS[k];
  }
  if (unlockedNew) {
    showBanner(`¡SKIN ${unlockedNew.name.toUpperCase()} DESBLOQUEADA!`, 'Elegila en el menú de armas', 3200, true);
    sfx.streak();
  }
  if (!ui.menu.hidden) renderSkinList(); // en partida no hace falta rehacer el menú en cada baja
  return unlockedNew;
}

// ---- Misiones diarias
const missions = new DailyMissions(localStorage, (m) => {
  const skin = recordCareerStat(0, 0, 0, 1);
  if (!skin) showBanner('¡MISIÓN CUMPLIDA!', m.text, 2600, true);
  sfx.streak();
  vibrate([40, 40, 80]);
});
const missionRows = () => missions.list.map((m) => {
  const done = m.have >= m.goal;
  return `<li class="${done ? 'done' : ''}"><span>${done ? '✓ ' : ''}${m.text}</span><b>${m.have}/${m.goal}</b><i style="width:${(m.have / m.goal) * 100}%"></i></li>`;
}).join('');
function renderMissions() {
  missions.refresh();
  ui.missionList.innerHTML = missionRows();
  const next = Object.values(SKINS).filter(s => s.req?.stat === 'missions' && s.req.count > career.missions)[0];
  ui.missionHint.textContent = next
    ? `Cambian todos los días · Skin ${next.name}: ${career.missions}/${next.req.count} misiones`
    : `Cambian todos los días · Cumpliste ${career.missions}`;
}
renderMissions();

renderSkinList();
try { renderWeaponPreviews(previewCanvases, state.skin); } catch (e) { console.warn('Sin miniaturas', e); }

let modelsReady = false;
// Precargar modelos 3D reales exportados desde Blender (.glb) y refrescar menú/arma en cuanto estén listos
preloadModels(() => {
  try { renderWeaponPreviews(previewCanvases, state.skin); } catch (e) { console.warn('Miniaturas GLB', e); }
  if (state.phase === 'idle') buildShowcase(state.theme);
  modelsReady = true;
  try { prewarmShaders(); } catch (e) { console.warn('prewarm', e); }
  if (weapon && state.running) {
    const savedAmmo = state.ammo;
    equipWeapon(weapon.id);
    state.ammo = savedAmmo;
    updateHUD();
  }
});

// ---- Tema de enemigos
function selectTheme(key) {
  if (!THEMES[key]) return;
  state.theme = key;
  localStorage.setItem('ga_theme', key);
  ui.themeList.querySelectorAll('.chip').forEach(b => b.classList.toggle('selected', b.dataset.theme === key));
  ui.themeDesc.textContent = THEMES[key].desc;
  buildShowcase(key);
}
for (const [key, th] of Object.entries(THEMES)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.dataset.theme = key;
  b.textContent = th.name;
  b.addEventListener('click', () => selectTheme(key));
  ui.themeList.append(b);
}
selectTheme(state.theme);

// ---- Dificultad (offline y salas contra bots; en la sala la elige el anfitrión)
// En las salas, cuántos aparecen y qué tan seguido lo controla el servidor (BOT_DIFFICULTY).
const DIFFICULTIES = {
  facil: { name: 'Fácil', desc: 'Menos enemigos a la vez, salen más despacio y pegan menos', dmg: 0.65, aim: 1.25, spawn: 1.35, alive: 0.75 },
  normal: { name: 'Normal', desc: 'El equilibrio de siempre', dmg: 1, aim: 1, spawn: 1, alive: 1 },
  dificil: { name: 'Difícil', desc: 'Más enemigos, salen más seguido, apuntan más rápido y pegan más fuerte', dmg: 1.35, aim: 0.8, spawn: 0.75, alive: 1.25 },
};
state.difficulty = DIFFICULTIES[localStorage.getItem('ga_diff')] ? localStorage.getItem('ga_diff') : 'normal';
/** Dificultad en juego: la de la sala si es online contra bots, si no la del menú. */
function currentDifficulty() {
  const key = state.coop ? online.room?.difficulty : state.difficulty;
  return DIFFICULTIES[key] || DIFFICULTIES.normal;
}
function selectDifficulty(key) {
  if (!DIFFICULTIES[key]) return;
  state.difficulty = key;
  localStorage.setItem('ga_diff', key);
  ui.diffList.querySelectorAll('.chip').forEach(b => b.classList.toggle('selected', b.dataset.diff === key));
  ui.diffDesc.textContent = DIFFICULTIES[key].desc;
}
for (const [key, d] of Object.entries(DIFFICULTIES)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.dataset.diff = key;
  b.textContent = d.name;
  b.addEventListener('click', () => selectDifficulty(key));
  ui.diffList.append(b);
}
selectDifficulty(state.difficulty);
ui.lobbyDiff.innerHTML = Object.entries(DIFFICULTIES).map(([k, d]) => `<option value="${k}">${d.name}</option>`).join('');
ui.lobbyDiff.addEventListener('change', () => online.setRoomSettings({ difficulty: ui.lobbyDiff.value }));

// ---- Calidad gráfica (Normal / Ultra con Bloom selectivo transparente)
const QUALITIES = {
  normal: { name: 'Normal', desc: 'Máximo rendimiento y batería en cualquier celular' },
  ultra:  { name: 'Ultra · Bloom', desc: 'Halo luminoso y metales que reflejan el lugar real. Para celulares potentes' },
};
state.quality = QUALITIES[localStorage.getItem('ga_quality')] ? localStorage.getItem('ga_quality') : 'normal';
function selectQuality(key) {
  if (!QUALITIES[key]) return;
  state.quality = key;
  localStorage.setItem('ga_quality', key);
  ui.qualityList.querySelectorAll('.chip').forEach(b => b.classList.toggle('selected', b.dataset.quality === key));
  ui.qualityDesc.textContent = QUALITIES[key].desc;
}
function chooseQuality(key) {
  selectQuality(key);
  resetAutoQuality();
  if (modelsReady && state.phase === 'idle') prewarmShaders(); // Ultra usa otras versiones de los shaders
}
for (const [key, q] of Object.entries(QUALITIES)) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.dataset.quality = key;
  b.textContent = q.name;
  b.addEventListener('click', () => chooseQuality(key));
  ui.qualityList.append(b);
}
selectQuality(state.quality);

// ---- Opciones de los modos contra bots (crear sala y lobby)
const DURATION_OPTS = [[60, '1 minuto'], [120, '2 minutos'], [180, '3 minutos']];
const HORDE_OPTS = [[30, '30 enemigos'], [50, '50 enemigos'], [100, '100 enemigos'], [150, '150 enemigos']];
function fillExtra(select, mode, value) {
  const opts = mode === 'race' ? DURATION_OPTS : HORDE_OPTS;
  select.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  if (value) select.value = String(value);
}
function refreshCreateRow() {
  const m = ui.createMode.value;
  const bots = m === 'race' || m === 'horde';
  ui.createBotsRow.hidden = !bots;
  if (bots) {
    fillExtra(ui.createExtra, m, m === 'race' ? 60 : 50);
    ui.createBotsHint.textContent = m === 'race'
      ? `Cada uno contra sus ${THEMES[state.theme].name.toLowerCase()}: gana quien sume más puntos.`
      : `Entre todos eliminan la horda de ${THEMES[state.theme].name.toLowerCase()}. Si caen todos, pierden.`;
  }
}
ui.createMode.addEventListener('change', refreshCreateRow);
ui.themeList.addEventListener('click', refreshCreateRow);
refreshCreateRow();

ui.lobbyTheme.innerHTML = Object.entries(THEMES).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join('');
ui.lobbyTheme.addEventListener('change', () => online.setRoomSettings({ theme: ui.lobbyTheme.value }));
ui.lobbyExtra.addEventListener('change', () => {
  const m = online.room?.mode;
  online.setRoomSettings(m === 'race' ? { duration: Number(ui.lobbyExtra.value) } : { hordeSize: Number(ui.lobbyExtra.value) });
});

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
  // Cámara + giroscopio queda seleccionada por defecto en todos los celulares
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

// ---------------------------------------------------------------- Salas Online
const MODE_LABELS = {
  '1v1': '1 vs 1', duel: 'Duelo del Oeste', infection: 'Infección',
  teams: 'Equipos', ffa: 'Todos contra todos', elim: 'Eliminación',
  race: 'Carrera contra bots', horde: 'Horda cooperativa',
};
const COLOR_LABELS = { red: 'Roja', blue: 'Azul', green: 'Verde', yellow: 'Amarilla', dark: 'Negra', light: 'Blanca' };

async function connectAndRun(fn) {
  initAudio();
  setOnlineMsg('Conectando al servidor…');
  try {
    await online.connect();
    setOnlineMsg('');
    fn();
  } catch (err) {
    setOnlineMsg(err.message || 'No se pudo conectar', true);
  }
}

ui.createRoomBtn.addEventListener('click', () => {
  requestOrientationPermission(); // iOS: el permiso del giroscopio necesita un toque
  state.roomPass = ui.createPass.value.trim();
  connectAndRun(() => {
    const mode = ui.createMode.value;
    online.createRoom({
      name: ui.onlineName.value,
      mode,
      password: state.roomPass,
      weaponId: state.weaponId,
      shirtColor: ui.onlineColor.value,
      theme: state.theme,
      duration: mode === 'race' ? Number(ui.createExtra.value) : undefined,
      hordeSize: mode === 'horde' ? Number(ui.createExtra.value) : undefined,
      difficulty: state.difficulty,
    });
  });
});

ui.joinRoomBtn.addEventListener('click', () => {
  const code = ui.joinCode.value.trim().toUpperCase();
  if (!code) { setOnlineMsg('Ingresá el código de sala', true); return; }
  requestOrientationPermission();
  state.roomPass = ui.joinPass.value.trim();
  connectAndRun(() => {
    online.joinRoom({
      roomId: code,
      password: state.roomPass,
      name: ui.onlineName.value,
      weaponId: state.weaponId,
      shirtColor: ui.onlineColor.value,
    });
  });
});

ui.lobbyWhatsapp.addEventListener('click', () => {
  if (!online.room) return;
  const link = `${location.origin}${location.pathname}?sala=${online.room.id}`;
  const passTxt = state.roomPass ? `\nClave: ${state.roomPass}` : '';
  const text = `¡Unite a mi sala de Game Armas!\nCódigo: ${online.room.id}${passTxt}\n${link}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
});

ui.lobbyCopy.addEventListener('click', async () => {
  if (!online.room) return;
  const link = `${location.origin}${location.pathname}?sala=${online.room.id}`;
  try {
    await navigator.clipboard.writeText(link);
    ui.lobbyCopy.textContent = '¡Copiado!';
    setTimeout(() => { ui.lobbyCopy.textContent = 'Copiar link'; }, 1600);
  } catch {
    prompt('Copiá este link:', link);
  }
});

ui.lobbyTeamRow.querySelectorAll('.tab').forEach(btn => {
  btn.addEventListener('click', () => online.updatePlayer({ team: btn.dataset.team }));
});

ui.lobbyStart.addEventListener('click', () => online.startGame());
ui.lobbyLeave.addEventListener('click', () => {
  online.disconnect();
  ui.lobby.hidden = true;
  ui.menu.hidden = false;
});
ui.backLobbyBtn.addEventListener('click', () => online.backToLobby());
ui.rematchBtn.addEventListener('click', () => {
  const me = online.room?.players.find(p => p.id === online.playerId);
  online.sendRematch(!me?.rematch);
});

/** Botón de revancha: lo tienen todos y arranca cuando aceptan los que siguen conectados. */
function updateRematchUI(room) {
  const isHost = room?.hostId === online.playerId;
  ui.backLobbyBtn.hidden = !isHost;
  ui.rematchBtn.hidden = room?.maxPlayers == null; // servidor viejo: no la conoce
  if (ui.rematchBtn.hidden) { ui.goStreak.textContent = isHost ? '' : 'Esperando al anfitrión…'; return; }
  const list = room.players.filter(p => p.connected);
  const yes = list.filter(p => p.rematch);
  const mine = yes.some(p => p.id === online.playerId);
  const others = yes.filter(p => p.id !== online.playerId).map(p => p.name);
  ui.rematchBtn.classList.toggle('waiting', mine);
  ui.rematchBtn.textContent = mine ? `✓ REVANCHA (${yes.length}/${list.length})` : 'REVANCHA';
  ui.goStreak.textContent = mine ? 'Arranca cuando acepten todos'
    : others.length ? `${others.join(', ')} ${others.length > 1 ? 'quieren' : 'quiere'} revancha` : '';
}

function renderLobby(room, myId) {
  if (!room) return;
  if (room.status === 'finished' && (state.coop || state.mode === 'online')) {
    // Si el final llegó durante un corte de conexión, la pantalla todavía no se mostró
    if (state.phase !== 'over') handleOnlineGameOver({ room, winner: null });
    updateRematchUI(room);
    return;
  }
  if (state.coop && room.status === 'playing') {
    renderCoopBoard(room);
    return;
  }
  if (state.mode === 'online' && room.status === 'playing') {
    syncRivals(room);
    // El aviso se pudo perder en un corte de conexión
    if (room.scanPhase && poseDetector.rival.locked && !room.players.find(p => p.id === myId)?.scanned) online.sendScanDone();
    updateOnlineStats(room, myId);
    return;
  }
  if (state.coop && room.status !== 'playing') {
    // Volvió al lobby desde una partida contra bots
    leaveCoopPlay();
  }
  if (state.mode === 'online' && room.status === 'lobby') {
    // Volvió al lobby desde fin de partida
    exitSpectate();
    streamHub.closeAll();
    setScope(false);
    hideKillcam();
    updateDuelUI();
    updateShieldUI();
    updateScanUI();
    document.body.classList.remove('duel');
    ui.coopBoard.hidden = true;
    ui.hud.hidden = true;
    ui.gameover.hidden = true;
    state.running = false;
    state.phase = 'idle';
    if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
    ui.video.classList.remove('on');
    arena.visible = true;
    scene.fog = arena.userData.fog;
    showcaseGroup.visible = true;
    look.stop();
  }

  ui.menu.hidden = true;
  ui.lobby.hidden = false;
  ui.lobbyCode.textContent = room.id;
  const bots = room.kind === 'bots';
  const themeName = THEMES[room.theme]?.name || room.theme;
  const diffName = DIFFICULTIES[room.difficulty]?.name || 'Normal';
  const goal = room.mode === 'race' ? `${Math.round(room.duration / 60)} min · ${themeName} · ${diffName}`
    : room.mode === 'horde' ? `${room.hordeSize} enemigos · ${themeName} · ${diffName}`
      : room.mode === 'duel' ? `Gana quien sume ${room.scoreLimit} rondas · una sola bala`
        : room.mode === 'infection' ? 'Sobreviví 90 s · Zombis (200 HP) vs Humanos'
          : room.mode === 'elim' ? `Gana quien sume ${room.scoreLimit} rondas`
            : room.setGoal ? `Al mejor de ${room.scoreLimit * 2 - 1} sets de ${room.setGoal} bajas`
              : room.mode === 'ffa' && room.maxPlayers ? `Meta ${room.scoreLimit} puntos · el líder vale doble`
                : `Meta ${room.scoreLimit} bajas`;
  ui.lobbyMode.textContent = `${MODE_LABELS[room.mode] || room.mode} · ${goal}${room.hasPassword ? ' · Con clave' : ''}`;
  ui.lobbyTeamRow.hidden = room.mode !== 'teams';
  const isHostNow = room.hostId === myId;
  ui.lobbySettings.hidden = !(bots && isHostNow);
  if (bots && isHostNow) {
    ui.lobbyTheme.value = room.theme;
    ui.lobbyDiff.value = DIFFICULTIES[room.difficulty] ? room.difficulty : 'normal';
    fillExtra(ui.lobbyExtra, room.mode, room.mode === 'race' ? room.duration : room.hordeSize);
  }

  const me = room.players.find(p => p.id === myId);
  if (me && room.mode === 'teams') {
    ui.lobbyTeamRow.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.team === me.team));
  }

  ui.lobbyCount.textContent = room.maxPlayers ? `${room.players.length}/${room.maxPlayers}` : '';
  ui.lobbyPlayers.innerHTML = '';
  for (const p of room.players) {
    const li = document.createElement('li');
    const teamTag = p.team ? `<span class="badge ${p.team}">${p.team === 'red' ? 'Rojo' : 'Azul'}</span>` : '';
    const hostTag = p.id === room.hostId ? '<span class="badge">Anfitrión</span>' : '';
    const connTag = p.connected === false ? '<span class="badge offline">Reconectando…</span>' : '';
    const wName = WEAPONS[p.weaponId]?.name || p.weaponId;
    const cName = COLOR_LABELS[p.shirtColor] || p.shirtColor;
    li.innerHTML = `<span><b>${esc(p.name)}</b> <small>(${wName} · ${cName})</small></span><span>${connTag} ${teamTag} ${hostTag}</span>`;
    ui.lobbyPlayers.append(li);
  }

  const isHost = room.hostId === myId;
  ui.lobbyStart.hidden = !isHost;
  ui.lobbyStart.disabled = room.players.length < (bots ? 1 : 2);
}

/** Prende la cámara trasera. En la revancha reutiliza la que ya estaba abierta. */
async function openCamera() {
  if (!cameraStream?.getVideoTracks().some(t => t.readyState === 'live')) {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    ui.video.srcObject = cameraStream;
  }
  await ui.video.play();
  ui.video.classList.add('on');
}

async function startOnlinePlay(room) {
  if (room.kind === 'bots') { startCoopPlay(room); return; }
  await requestOrientationPermission();
  const noCam = new URLSearchParams(location.search).has('nocam');
  let camOk = false;
  if (!noCam) {
    try {
      await openCamera();
      camOk = true;
    } catch (e) {
      console.warn('Sin cámara en modo online', e);
    }
  }

  ui.noCamBg.hidden = true;
  arena.visible = false;
  scene.fog = null;
  shadowCatcher.visible = false;
  showcaseGroup.visible = false;
  clearEntities();

  resetProjection();
  camera.position.set(0, 1.6, 0);
  camera.quaternion.identity();
  look.yaw = 0; look.pitch = 0; look.yawOffset = 0;
  look.start();
  document.body.classList.remove('xr');

  ui.lobby.hidden = true;
  ui.menu.hidden = true;
  ui.gameover.hidden = true;
  ui.hud.hidden = false;

  state.mode = 'online';
  state.running = true;
  state.phase = 'play';
  state.onlineAlive = true;
  const meStart = room.players.find(p => p.id === online.playerId);
  state.hp = meStart?.hp ?? 100;
  state.duelReady = false;
  state.duelManualReady = false;
  state.infectionEndAt = room.mode === 'infection' ? performance.now() + (room.remainingMs ?? 90000) : 0;
  hideKillcam();
  setupRivalScan(room);
  document.body.classList.toggle('duel', room.mode === 'duel');
  state.roundOver = false;
  state.roundNote = '';
  state.duelBest = 0;
  state.leaderId = null;
  state.shotPhoto = null;
  state.bestShot = null;
  state.headshots = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.shots = 0;
  state.hits = 0;
  state.kills = 0;
  state.cooldown = 0;
  state.reloading = 0;
  state.triggerHeld = false;
  refillPvpGrenades();
  resetLoadout();
  updateOnlineStats(room, online.playerId);
  updateHUD();

  if (camOk) {
    showBanner('Cargando detector de personas…', 'Apuntá con la cámara a tus rivales', 0);
    const ok = await poseDetector.init();
    if (state.mode !== 'online') return; // salió mientras cargaba
    if (rivalScanMode(room) && (!ok || !needsRivalScan())) online.sendScanDone();
    if (ok) {
      if (needsRivalScan()) {
        const many = poseDetector.rival.ids.length > 1;
        showBanner(many ? 'FIJÁ A TUS RIVALES' : 'FIJÁ A TU RIVAL', many ? 'Uno por uno: solo ellos van a recibir tus tiros' : 'Solo esa persona va a recibir tus tiros', 2600);
      } else if (room.mode === 'duel') showBanner('DUELO DEL OESTE', 'Bajá el celular hacia el piso y esperá la campana', 3200);
      else if (room.mode === 'infection') {
        const z = meStart?.role === 'zombie';
        showBanner(z ? '¡SOS EL ZOMBI!' : '¡SOS HUMANO!', z ? 'Infectá a los humanos · Tenés 200 de vida' : 'Sobreviví 90 segundos sin que te infecten', 3400, z);
      } else showBanner('¡A jugar!', 'Tiro a la cabeza hace más daño · Cubrite detrás de objetos', 2400);
    } else showBanner('Sin detector de personas', poseDetector.error || 'Probá recargar la página', 3500);
  } else {
    if (rivalScanMode(room)) online.sendScanDone();
    showBanner('Modo online sin cámara', 'Necesitás cámara trasera para detectar personas', 3500);
  }
  // Entró a una eliminación ya empezada: mira como espectador hasta la próxima ronda
  const meNow = (online.room || room).players.find(p => p.id === online.playerId);
  if (room.mode === 'elim' && meNow && !meNow.alive) {
    state.onlineAlive = false;
    state.hp = 0;
    updateHUD();
    enterSpectate();
  }
}

// ---------------------------------------------------------------- Fijar a los rivales (1 vs 1, duelo y todos contra todos)
const rivalScanMode = (room) => room?.mode === '1v1' || room?.mode === 'duel' || !!room?.scan;
const rivalIds = (room) => room.players.filter(p => p.id !== online.playerId && p.playing !== false).map(p => p.id);
const playerById = (id) => online.room?.players.find(p => p.id === id) || null;

/** Falta fijar a un rival: el botón de fuego fija en vez de disparar. */
function needsRivalScan() {
  return state.mode === 'online' && state.scanTarget !== null;
}

/** Al empezar la partida. En la revancha contra las mismas personas se conserva lo ya escaneado. */
function setupRivalScan(room) {
  poseDetector.rival.reset(rivalScanMode(room) ? rivalIds(room) : [], true);
  state.scanTarget = poseDetector.rival.pending[0] ?? null;
  updateScanUI();
}

/** Alguien se fue en medio de la partida: ya no hay que fijarlo. */
function syncRivals(room) {
  const lock = poseDetector.rival;
  if (!lock.required) return;
  lock.keepOnly(rivalIds(room));
  if (state.scanTarget !== null && !lock.ids.includes(state.scanTarget)) state.scanTarget = lock.pending[0] ?? null;
}

function handleRivalScan(ev) {
  if (state.mode !== 'online') return;
  if (ev.type === 'lost') {
    showBanner('No veo a nadie en la mira', 'Acercate un poco y que se le vea la ropa', 2200);
    updateScanUI();
    return;
  }
  sfx.streak();
  vibrate([30, 40, 30]);
  state.triggerHeld = false; // que el dedo con el que fijó no empiece a disparar
  const lock = poseDetector.rival;
  const name = esc(playerById(ev.id)?.name || 'Rival');
  state.scanTarget = lock.pending[0] ?? null;
  const room = online.room;
  if (state.scanTarget === null) online.sendScanDone();
  const waiting = room?.scanPhase && room.players.some(p => p.id !== online.playerId && p.playing !== false && !p.scanned);
  if (ev.alike) showBanner(`¡OJO CON ${name}!`, `Viste casi igual que ${esc(playerById(ev.alike)?.name || 'otro')}: se pueden confundir`, 3600);
  else if (state.scanTarget !== null) showBanner(`¡${name} FIJADO!`, `Ahora buscá a ${esc(playerById(state.scanTarget)?.name || 'otro rival')}`, 1800);
  else {
    showBanner('¡RIVAL FIJADO!', room?.mode === 'duel' ? 'Ahora bajá el celular hacia el piso'
      : waiting ? (lock.ids.length > 1 ? 'Esperando a que fijen los demás…' : 'Esperando a que tu rival te fije…')
        : lock.ids.length > 1 ? 'Solo ellos reciben tus tiros' : 'Solo él recibe tus tiros', 2200);
  }
  updateScanUI();
}

/** Todos fijaron a sus rivales: empiezan a valer los tiros. */
function handleFightStart(msg) {
  if (state.mode !== 'online') return;
  updateOnlineStats(msg.room, online.playerId);
  sfx.wave();
  showBanner('¡A JUGAR!', needsRivalScan() ? 'Fijá a tu rival para poder dispararle' : 'Tiro a la cabeza hace más daño · Cubrite detrás de objetos', 2400);
}

let scanChipsKey = '';
function updateScanUI() {
  const lock = poseDetector.rival;
  const live = poseDetector.ready && state.phase === 'play';
  const need = needsRivalScan() && live && state.onlineAlive;
  const many = lock.ids.length > 1;
  if (ui.scanBox.hidden === need) ui.scanBox.hidden = !need;
  const canRedo = state.mode === 'online' && lock.required && live && !needsRivalScan();
  if (ui.rescanBtn.hidden === canRedo) ui.rescanBtn.hidden = !canRedo;
  const redo = many ? (lock.pending.length ? `Fijar rivales (faltan ${lock.pending.length})` : '↺ Fijar rivales') : '↺ Fijar rival';
  if (ui.rescanBtn.textContent !== redo) ui.rescanBtn.textContent = redo;
  const label = need ? 'FIJAR' : 'FUEGO';
  if (ui.fire.textContent !== label) ui.fire.textContent = label;
  if (!need) return;
  const who = many ? playerById(state.scanTarget)?.name || 'tu rival' : 'tu rival';
  const title = lock.scanning ? (many ? `Fijando a ${who}…` : 'Fijando…') : `Apuntá a ${who} y tocá FIJAR`;
  if (ui.scanTitle.textContent !== title) {
    ui.scanTitle.textContent = title;
    ui.scanSub.textContent = lock.scanning ? 'Mantenelo en la mira' : 'Que se le vean la remera y el pantalón';
  }
  ui.scanFill.style.transform = `scaleX(${lock.progress})`;
  // Con varios rivales: uno por nombre, para elegir a quién fijar o repetir
  const list = many ? lock.ids.map(id => ({ id, name: playerById(id)?.name || '?', ok: lock.has(id), on: id === state.scanTarget })) : [];
  const key = JSON.stringify(list);
  if (key !== scanChipsKey) {
    scanChipsKey = key;
    ui.scanChips.innerHTML = list.map(r =>
      `<button type="button" data-id="${esc(r.id)}" class="${r.ok ? 'ok' : ''}${r.on ? ' on' : ''}">${r.ok ? '✓ ' : ''}${esc(r.name)}</button>`).join('');
  }
  const canSkip = many && (!online.room?.scanPhase || !lock.pending.length);
  if (ui.scanSkip.hidden === canSkip) ui.scanSkip.hidden = !canSkip;
  const skip = lock.pending.length ? 'Seguir jugando' : 'Listo';
  if (ui.scanSkip.textContent !== skip) ui.scanSkip.textContent = skip;
}

ui.scanChips.addEventListener('click', (e) => {
  const id = e.target.closest('button')?.dataset.id;
  if (!id || !poseDetector.rival.ids.includes(id)) return;
  poseDetector.rival.cancelScan();
  state.scanTarget = id;
  updateScanUI();
});
ui.scanSkip.addEventListener('click', () => {
  poseDetector.rival.cancelScan();
  state.scanTarget = null;
  updateScanUI();
});

// ---- Escudo al reaparecer
/** Milisegundos de escudo que le quedan a un jugador. */
function shieldLeft(p) {
  if (!p?.shieldMs || !p.alive) return 0;
  return Math.max(0, p.shieldMs - (performance.now() - (online.room?.at ?? 0)));
}

function updateShieldUI() {
  const left = state.mode === 'online' && state.phase === 'play' ? shieldLeft(playerById(online.playerId)) : 0;
  const on = left > 0;
  if (ui.shieldTag.hidden === on) ui.shieldTag.hidden = !on;
  if (!on) return;
  const text = `ESCUDO ${Math.ceil(left / 1000)}`;
  if (ui.shieldTag.textContent !== text) ui.shieldTag.textContent = text;
}

function handleShielded(msg) {
  if (state.mode !== 'online') return;
  sfx.empty();
  flashText(window.innerWidth / 2, window.innerHeight * 0.44, 'TIENE ESCUDO', 'blocked');
}

function updateOnlineStats(room, myId) {
  if (!room) return;
  const me = room.players.find(p => p.id === myId);
  if (room.leaderId !== state.leaderId && room.status === 'playing') {
    state.leaderId = room.leaderId ?? null;
    if (state.leaderId === myId) flashText(window.innerWidth / 2, window.innerHeight * 0.36, '👑 VAS PRIMERO: VALÉS DOBLE', 'head');
  }
  if (room.setGoal) {
    ui.statALabel.textContent = 'SETS';
    ui.statBLabel.textContent = 'BAJAS';
    ui.wave.textContent = `${me?.wins ?? 0}/${room.scoreLimit}`;
    ui.score.textContent = `${me?.setKills ?? 0}/${room.setGoal}`;
  } else if (room.mode === 'ffa' && room.maxPlayers) {
    ui.statALabel.textContent = 'PUNTOS';
    ui.statBLabel.textContent = 'META';
    ui.wave.textContent = me?.score ?? 0;
    ui.score.textContent = room.scoreLimit;
  } else if (room.mode === 'teams') {
    ui.statALabel.textContent = 'ROJO';
    ui.statBLabel.textContent = 'AZUL';
    ui.wave.textContent = room.teamScores?.red ?? 0;
    ui.score.textContent = room.teamScores?.blue ?? 0;
  } else if (room.mode === 'elim' || room.mode === 'duel') {
    ui.statALabel.textContent = 'RONDA';
    ui.statBLabel.textContent = 'GANADAS';
    ui.wave.textContent = room.round || 1;
    ui.score.textContent = `${me?.wins ?? 0}/${room.scoreLimit}`;
  } else if (room.mode === 'infection') {
    const humans = room.players.filter(p => p.role === 'human' && p.connected !== false).length;
    ui.statALabel.textContent = 'HUMANOS';
    ui.statBLabel.textContent = 'ROL';
    ui.wave.textContent = humans;
    ui.score.textContent = me?.role === 'zombie' ? 'ZOMBI' : 'HUMANO';
  } else {
    ui.statALabel.textContent = 'BAJAS';
    ui.statBLabel.textContent = 'META';
    ui.wave.textContent = me?.kills ?? 0;
    ui.score.textContent = room.scoreLimit ?? 5;
  }
  renderPvpBoard(room, myId);
}

/** Marcador de la partida contra personas: bajas/muertes (o rondas ganadas) y quién sigue vivo. */
function renderPvpBoard(room, myId) {
  if (!room || state.mode !== 'online' || state.coop) return;
  const elim = room.mode === 'elim' || room.mode === 'duel';
  const inf = room.mode === 'infection';
  const sets = !!room.setGoal;
  const pts = room.mode === 'ffa' && !!room.maxPlayers;
  const players = [...room.players].sort((a, b) =>
    sets ? (b.wins - a.wins) || (b.setKills - a.setKills) : pts ? (b.score - a.score) || (a.deaths - b.deaths) : elim ? (b.wins - a.wins) || (b.kills - a.kills) : (b.kills - a.kills) || (a.deaths - b.deaths));
  let head;
  if (room.mode === 'duel') {
    const st = room.duelPhase === 'draw' ? '¡DISPARÁ!' : room.duelPhase === 'wait' ? 'ESPERÁ…' : 'BAJEN EL ARMA';
    head = `<div>DUELO · RONDA ${room.round || 1}</div><div class="big">${st}</div>`;
  } else if (inf) {
    const sec = Math.max(0, (state.infectionEndAt - performance.now()) / 1000);
    head = `<div>INFECCIÓN</div><div class="big" id="coop-timer">${fmtTime(sec)}</div>`;
  } else if (elim) {
    head = `<div>ELIMINACIÓN · RONDA ${room.round || 1}</div><div class="big">${players.filter(p => p.alive).length} en pie</div>`;
  } else {
    head = `<div>${esc(MODE_LABELS[room.mode] || room.mode).toUpperCase()} · ${sets ? `SET ${room.round || 1}` : `A ${room.scoreLimit}`}</div>`
      + (room.scanPhase ? '<div class="big">FIJANDO…</div>' : '');
  }
  const rows = players.slice(0, 8).map(p => {
    const badge = room.mode === 'teams' ? (p.team === 'red' ? '🔴 ' : '🔵 ')
      : inf ? (p.role === 'zombie' ? '🧟 ' : '🧑 ')
        : p.id === room.leaderId ? '👑 ' : (room.scanPhase && p.scanned) || (room.mode === 'duel' && p.duelReady && room.duelPhase !== 'draw') ? '✓ ' : '';
    const val = sets ? `${p.wins}★ · ${p.setKills}` : pts ? `${p.score} pts` : elim ? `${p.wins}★ · ${p.kills}` : `${p.kills} / ${p.deaths}`;
    return `<li class="${p.id === myId ? 'me' : ''}${p.alive ? '' : ' down'}"><span>${badge}${esc(p.name)}</span><b>${val}</b></li>`;
  }).join('');
  ui.coopBoard.innerHTML = `${head}<ol>${rows}</ol>`;
  ui.coopBoard.classList.add('pvp');
  ui.coopBoard.hidden = false;
  if (spec.active) refreshSpectateTarget(room);
}

let killcamTimer = null;
function showKillcam(src, caption) {
  if (!src) return;
  ui.killcamImg.src = src;
  ui.killcamCap.textContent = caption;
  ui.killcam.hidden = false;
  clearTimeout(killcamTimer);
  killcamTimer = setTimeout(() => { ui.killcam.hidden = true; }, 3500);
}
function hideKillcam() {
  clearTimeout(killcamTimer);
  ui.killcam.hidden = true;
}

/** Trazador entrante desde el rival visible en cámara (o desde el frente) cuando recibís un tiro o rozón. */
function spawnIncomingPvpTracer(hitMe = true, attackerId = null) {
  camera.updateMatrixWorld(true);
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const p = poseDetector.firstPersonScreen(ui.video, attackerId);
  const dist = p ? p.dist : 7;
  const offX = p ? (p.x - 0.5) * dist * 1.1 : (Math.random() - 0.5) * 1.6;
  const offY = p ? (0.5 - p.y) * dist * 0.7 : 0.1;
  const from = camPos.clone().addScaledVector(camDir, dist).addScaledVector(right, offX).addScaledVector(up, offY);
  const to = camPos.clone().addScaledVector(up, -0.15).addScaledVector(right, hitMe ? 0 : (Math.random() < 0.5 ? -0.55 : 0.55));
  fx.tracer(from, to, 0xff4040, hitMe ? 0.018 : 0.012);
}

function handleNearMiss(msg) {
  if (state.mode !== 'online' || !state.onlineAlive) return;
  sfx.whizz();
  spawnIncomingPvpTracer(false, msg.attackerId);
}

// ---------------------------------------------------------------- Duelo del Oeste
const inDuel = () => state.mode === 'online' && online.room?.mode === 'duel';
const fmtMs = (ms) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
const DOWN_ENTER = -0.6;  // la cámara mira unos 37° hacia abajo: arma baja
const DOWN_EXIT = -0.42;  // y vuelve a subir de los 25°: la levantó

/** Listo = celular apuntando al piso. El botón queda solo para equipos sin giroscopio. */
function updateDuelReady() {
  const room = online.room;
  if (!inDuel() || !state.onlineAlive || state.roundOver || room.duelPhase === 'draw') return;
  camera.getWorldDirection(camDir);
  const down = camDir.y < (state.duelReady ? DOWN_EXIT : DOWN_ENTER);
  const ready = !(needsRivalScan() && poseDetector.ready) && (down || (!look.hasGyro && state.duelManualReady));
  if (ready === state.duelReady) return;
  state.duelReady = ready;
  online.sendDuelReady(ready);
}

function updateDuelUI() {
  const phase = online.room?.duelPhase;
  const show = inDuel() && state.phase === 'play' && state.onlineAlive && !state.roundOver && phase !== 'draw'
    && !(needsRivalScan() && poseDetector.ready);
  if (ui.duelBtn.hidden === show) ui.duelBtn.hidden = !show;
  if (!show) return;
  const text = phase === 'wait' ? 'ESPERÁ LA CAMPANA…'
    : state.duelReady ? '✓ LISTO · ESPERANDO'
      : look.hasGyro ? '⬇ BAJÁ EL CELULAR' : 'BAJAR ARMA (LISTO)';
  if (ui.duelBtn.textContent !== text) ui.duelBtn.textContent = text;
  ui.duelBtn.classList.toggle('ready', state.duelReady);
  ui.duelBtn.classList.toggle('info', look.hasGyro || phase === 'wait'); // solo informa: no se toca
}

function handleDuelWait(msg) {
  if (state.mode !== 'online') return;
  updateOnlineStats(msg.room, online.playerId);
  showBanner('ESPERÁ LA CAMPANA…', 'Si te movés antes es falta', 0);
}

function handleDuelDraw(msg) {
  if (state.mode !== 'online') return;
  state.drawAt = performance.now();
  updateOnlineStats(msg.room, online.playerId);
  sfx.bell();
  vibrate([60, 30, 80]);
  showBanner('¡DESENFUNDÁ!', 'Tenés una sola bala', 1600, true);
}

function handleDuelFoul(msg) {
  if (state.mode !== 'online') return;
  updateOnlineStats(msg.room, online.playerId);
  sfx.empty();
  const mine = msg.playerId === online.playerId;
  if (msg.lost) {
    state.roundNote = mine ? 'Te adelantaste dos veces' : `${esc(msg.name)} se adelantó dos veces`;
    if (mine) state.onlineAlive = false;
    return; // enseguida llega el fin de la ronda
  }
  vibrate(mine ? [120, 60, 120] : 40);
  showBanner(mine ? '¡TE ADELANTASTE!' : `${esc(msg.name)} SE ADELANTÓ`, mine ? 'Si pasa otra vez perdés la ronda' : 'Bajen el arma: se vuelve a empezar', 2400, mine);
}

function handleDuelRepeat(msg) {
  if (state.mode !== 'online') return;
  updateOnlineStats(msg.room, online.playerId);
  state.duelReady = false;
  state.duelManualReady = false;
  resetLoadout();
  updateHUD();
  showBanner(msg.reason === 'time' ? 'SE ACABÓ EL TIEMPO' : 'NADIE ACERTÓ', 'Se repite la ronda: bajen el arma', 2400);
}

/** Quién desenfundó más rápido, con el tiempo que midió cada celular. */
function handleDuelResult(msg) {
  if (state.mode !== 'online') return;
  const mine = msg.shots.find(s => s.id === online.playerId);
  const other = msg.shots.find(s => s.id !== online.playerId);
  const won = msg.winnerId === online.playerId;
  const parts = [];
  if (mine?.hit) {
    let best = 0;
    try { best = Number(localStorage.getItem('ga_duel_best')) || 0; } catch { /* sin guardar */ }
    const record = !best || mine.t < best;
    if (record) { try { localStorage.setItem('ga_duel_best', String(mine.t)); } catch { /* sin guardar */ } }
    state.duelBest = state.duelBest ? Math.min(state.duelBest, mine.t) : mine.t;
    parts.push(`Desenfundaste en ${fmtMs(mine.t)}${record && best ? ' · ¡Récord!' : ''}`);
  } else if (mine) parts.push('Tu bala no pegó');
  if (other?.hit) parts.push(`${esc(playerById(other.id)?.name || 'Rival')}: ${fmtMs(other.t)}`);
  state.roundNote = parts.join(' · ');
  if (won) playDuelFinish();
}

/** Guarda la imagen de la cámara en el momento del disparo, para la cámara lenta. */
function grabDuelFrame() {
  const v = ui.video, c = ui.finish;
  c.dataset.ok = '';
  if (v.readyState < 2 || !v.videoWidth) return;
  c.width = window.innerWidth;
  c.height = window.innerHeight;
  const k = Math.max(c.width / v.videoWidth, c.height / v.videoHeight);
  const w = v.videoWidth * k, h = v.videoHeight * k;
  c.getContext('2d').drawImage(v, (c.width - w) / 2, (c.height - h) / 2, w, h);
  c.dataset.ok = '1';
}

/** Cámara lenta al ganar: se congela el instante del tiro con el impacto en cámara lenta. */
let finishTimer = 0;
function playDuelFinish() {
  if (ui.finish.dataset.ok !== '1') return;
  ui.finish.hidden = false;
  document.body.classList.add('duel-finish');
  state.slowT = 1.8;
  camera.updateMatrixWorld(true);
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  tmpV.copy(camPos).addScaledVector(camDir, 5);
  if (weapon) fx.tracer(weapon.muzzle.getWorldPosition(new THREE.Vector3()), tmpV, 0xffd080, 0.03);
  fx.impact(tmpV, 0xffd080, 0.3, true);
  fx.blood(tmpV, 0x8a0808, 16, 0.05);
  clearTimeout(finishTimer);
  finishTimer = setTimeout(stopDuelFinish, 1800);
}
function stopDuelFinish() {
  clearTimeout(finishTimer);
  state.slowT = 0;
  ui.finish.hidden = true;
  ui.finish.dataset.ok = '';
  document.body.classList.remove('duel-finish');
}

function handleOnlineDamaged(msg) {
  if (state.mode !== 'online') return;
  if (msg.grenade && msg.attackerId === online.playerId) {
    restartAnim(ui.hitmarker, 'show');
    flashText(window.innerWidth / 2, window.innerHeight * 0.44, `¡${GRENADES[msg.grenade]?.name.toUpperCase() || 'GRANADA'}! ${msg.dmg}`, 'head');
    return;
  }
  if (msg.victimId === online.playerId) {
    state.hp = msg.hp;
    sfx.hurt();
    vibrate(120);
    fx.shake = Math.max(fx.shake, 0.3);
    if (!msg.grenade) spawnIncomingPvpTracer(true, msg.attackerId);
    restartAnim(ui.vignette, 'hit', 60);
    updateHUD();
  } else if (msg.attackerId === online.playerId) {
    const head = msg.zone === 'head';
    head ? sfx.headshot() : sfx.hit();
    ui.hitmarker.classList.toggle('head', head);
    restartAnim(ui.hitmarker, 'show');
    flashText(window.innerWidth / 2, window.innerHeight * 0.44, (head ? '¡CABEZA! ' : '') + msg.dmg, head ? 'head' : '');
  }
}

/** Se queda con la foto de la mejor baja: primero las de cabeza, después las más lejanas. */
function keepBestShot(msg, head) {
  const shot = state.shotPhoto;
  if (!shot || msg.grenade || (shot.id && shot.id !== msg.victimId)) return;
  const score = (head ? 100 : 0) + (shot.metres || 0);
  if (state.bestShot && state.bestShot.score >= score) return;
  state.bestShot = { img: shot.img, name: msg.victimName, head, metres: shot.metres, score };
}

function handleOnlineKilled(msg) {
  if (state.mode !== 'online') return;
  const head = msg.zone === 'head';
  const how = msg.grenade ? (GRENADES[msg.grenade]?.name.toUpperCase() || 'GRANADA') : head ? 'CABEZA' : 'CUERPO';
  addKillFeed(`${msg.killerName} → ${msg.victimName} (${how})`, head || !!msg.grenade);
  updateOnlineStats(msg.room, online.playerId);
  if (msg.killerId === online.playerId) {
    sfx.kill();
    vibrate([20, 30, 40]);
    state.streak++;
    state.bestStreak = Math.max(state.bestStreak, state.streak);
    if (head) state.headshots++;
    if (msg.bounty) flashText(window.innerWidth / 2, window.innerHeight * 0.38, '👑 ¡ERA EL LÍDER! ×2', 'head');
    keepBestShot(msg, head);
    recordCareerStat(1, head ? 1 : 0, 0);
  }
  if (msg.victimId === online.playerId) {
    state.streak = 0;
    state.onlineAlive = false;
    state.hp = 0;
    setScope(false);
    cancelAimGrenade();
    state.triggerHeld = false;
    updateHUD();
    if (msg.killcam) showKillcam(msg.killcam, `Te eliminó ${msg.killerName} (${how})`);
    if (msg.room?.mode === 'elim') {
      streamHub.stopAllOutgoing();
      showBanner('ELIMINADO', 'Mirá la ronda desde la cámara de otro jugador', 2000);
      setTimeout(() => { if (state.mode === 'online' && !state.onlineAlive && state.phase === 'play') enterSpectate(); }, 1800);
    } else if (msg.room?.mode === 'duel') {
      showBanner('¡TE GANARON EL DUELO!', 'Preparate para la próxima ronda', 2800);
    } else if (msg.infected) {
      showBanner('¡TE INFECTARON!', 'Reaparecés como ZOMBI (200 HP) en 3 s…', 2900, true);
    } else {
      showBanner('ELIMINADO', 'Reaparecés en 4 segundos…', 3800);
    }
  } else if (spec.active && msg.victimId === spec.targetId) {
    setTimeout(() => refreshSpectateTarget(online.room, true), 900);
  }
}

function handleOnlineRespawned(msg) {
  if (state.mode !== 'online') return;
  if (msg.playerId === online.playerId) {
    const me = msg.room?.players?.find(p => p.id === online.playerId);
    state.onlineAlive = true;
    state.hp = me?.hp ?? 100;
    hideKillcam();
    refillPvpGrenades();
    updateHUD();
    showBanner(me?.role === 'zombie' ? '¡SOS ZOMBI! (200 HP)' : '¡DE VUELTA!', me?.role === 'zombie' ? 'Infectá a los humanos' : me?.shieldMs ? 'Tenés escudo: se pierde si disparás' : '', 1500, me?.role === 'zombie');
  }
  updateOnlineStats(msg.room, online.playerId);
}

// ---------------------------------------------------------------- Eliminación por rondas
function handleRoundOver(msg) {
  if (state.mode !== 'online') return;
  updateOnlineStats(msg.room, online.playerId);
  const mine = msg.winnerId === online.playerId;
  state.roundOver = true;
  state.triggerHeld = false;
  const set = !!msg.room?.setGoal;
  const note = state.roundNote || (set ? msg.room.players.map(p => `${esc(p.name)} ${p.wins}`).join(' · ') : '');
  state.roundNote = '';
  showBanner(mine ? (set ? '¡GANASTE EL SET!' : '¡GANASTE LA RONDA!') : `${esc(msg.winnerName)} gana ${set ? 'el set' : 'la ronda'} ${msg.round}`,
    note || `${set ? 'El próximo' : 'La próxima'} arranca en 4 segundos`, 3600, mine);
  if (mine) sfx.streak();
}

function handleRoundStart(msg) {
  if (state.mode !== 'online') return;
  exitSpectate();
  hideKillcam();
  state.onlineAlive = true;
  state.hp = 100;
  state.blindT = 0;
  state.pvpFrozenT = 0;
  state.duelReady = false;
  state.duelManualReady = false;
  state.roundOver = false;
  state.roundNote = '';
  stopDuelFinish();
  const isDuel = msg.room?.mode === 'duel';
  refillPvpGrenades();
  resetLoadout();
  updateOnlineStats(msg.room, online.playerId);
  updateHUD();
  const set = msg.room?.setGoal;
  showBanner(`${set ? 'SET' : 'RONDA'} ${msg.round}`, isDuel ? 'Bajá el celular hacia el piso para empezar'
    : set ? `Gana el set quien llegue a ${set} bajas` : '¡El último en pie gana!', 2000);
  sfx.wave();
}

/** Efecto de una granada de un rival sobre mí (cegadora, hielo o fuego). */
function handleStatus(msg) {
  if (state.mode !== 'online') return;
  if (msg.attackerId === online.playerId && msg.victimId !== online.playerId) {
    const txt = { blind: '¡CEGADO!', freeze: '¡CONGELADO!', burn: '¡EN LLAMAS!' }[msg.kind];
    if (txt) flashText(window.innerWidth / 2, window.innerHeight * 0.4, txt, 'head');
    return;
  }
  if (msg.victimId !== online.playerId) return;
  const secs = (msg.ms || 2000) / 1000;
  if (msg.kind === 'blind') { blindPlayer(secs, 1); sfx.flashbang(); }
  else if (msg.kind === 'freeze') { state.pvpFrozenT = secs; sfx.freeze(); }
  else if (msg.kind === 'burn') { restartAnim(ui.vignette, 'hit', 60); sfx.fireWhoosh(); }
  vibrate([80, 40, 80]);
}

// ---------------------------------------------------------------- Espectador (transmisión en vivo)
let canvasStream = null;
/** Qué transmite este celular: la cámara; sin cámara (PC de prueba), la vista del juego. */
function localBroadcastStream() {
  const cam = cameraStream?.getVideoTracks().some(t => t.readyState === 'live') ? cameraStream : null;
  if (cam) return cam;
  if (!canvasStream && renderer.domElement.captureStream) canvasStream = renderer.domElement.captureStream(15);
  return canvasStream;
}

const streamHub = new StreamHub(
  (to, data) => online.sendRtc(to, data),
  () => (state.mode === 'online' && state.onlineAlive ? localBroadcastStream() : null),
  {
    onRemoteStream(stream) {
      ui.specVideo.srcObject = stream;
      ui.specVideo.play().catch(() => {});
    },
    onStatus(text) { ui.specStatus.textContent = text; },
  }
);

const spec = { active: false, targetId: null };

function spectateCandidates(room) {
  return (room?.players || []).filter(p => p.alive && p.connected && p.id !== online.playerId);
}

function enterSpectate() {
  if (spec.active) return;
  spec.active = true;
  ui.spectate.hidden = false;
  document.body.classList.add('spectating');
  refreshSpectateTarget(online.room, true);
}

function exitSpectate() {
  if (!spec.active) return;
  spec.active = false;
  spec.targetId = null;
  streamHub.stopWatching();
  ui.specVideo.srcObject = null;
  ui.spectate.hidden = true;
  document.body.classList.remove('spectating');
}

/** Si el jugador que mirabas murió o se fue, pasa a otro. */
function refreshSpectateTarget(room, force = false) {
  if (!spec.active) return;
  const list = spectateCandidates(room);
  if (!force && list.some(p => p.id === spec.targetId)) return;
  if (!list.length) {
    spec.targetId = null;
    streamHub.stopWatching();
    ui.specVideo.srcObject = null;
    ui.specName.textContent = '—';
    ui.specStatus.textContent = 'No queda nadie para mirar';
    return;
  }
  const cur = list.find(p => p.id === spec.targetId) || list[0];
  watchSpecTarget(cur);
}

function cycleSpectate(step) {
  const list = spectateCandidates(online.room);
  if (!list.length) return;
  const i = list.findIndex(p => p.id === spec.targetId);
  watchSpecTarget(list[(i + step + list.length) % list.length]);
}

function watchSpecTarget(p) {
  if (spec.targetId === p.id && ui.specVideo.srcObject) return;
  spec.targetId = p.id;
  ui.specName.textContent = p.name;
  ui.specVideo.srcObject = null;
  streamHub.watchPlayer(p.id);
}

ui.specPrev.addEventListener('click', () => cycleSpectate(-1));
ui.specNext.addEventListener('click', () => cycleSpectate(1));

/** Resumen de la partida contra personas: puntería, cabezas, racha y la foto de la mejor baja. */
function renderMatchSummary(room) {
  const acc = state.shots ? Math.min(100, Math.round((state.hits / state.shots) * 100)) : 0;
  const cells = [[`${acc}%`, 'puntería'], [state.headshots, 'a la cabeza'], [state.bestStreak, 'mejor racha']];
  if (room?.mode === 'duel') cells[2] = [state.duelBest ? fmtMs(state.duelBest) : '—', 'mejor reacción'];
  const b = state.bestShot;
  const how = b ? [b.head ? 'a la cabeza' : '', b.metres ? `a ${Math.round(b.metres)} m` : ''].filter(Boolean).join(' ') : '';
  ui.goSummary.innerHTML = `<div class="sum-row">${cells.map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('')}</div>`
    + (b ? `<figure><img alt="Tu mejor baja" src="${b.img}"><figcaption>Tu mejor baja: ${esc(b.name)}${how ? ` ${how}` : ''}</figcaption></figure>` : '');
  ui.goSummary.hidden = false;
}

function handleOnlineGameOver(msg) {
  if (state.coop) { handleCoopGameOver(msg); return; }
  if (state.mode !== 'online') return;
  exitSpectate();
  streamHub.closeAll();
  setScope(false);
  ui.goRank.hidden = true;
  state.phase = 'over';
  state.triggerHeld = false;
  const me = msg.room?.players?.find(p => p.id === online.playerId);

  ui.goTitle.innerHTML = 'FIN DE <span>PARTIDA</span>';
  const room = msg.room;
  ui.goSub.innerHTML = msg.winner ? `Ganador: <b>${esc(msg.winner)}</b>${state.roundNote ? `<br>${state.roundNote}` : ''}` : '';
  state.roundNote = '';
  state.roundOver = false;
  const [value, unit] = room?.setGoal ? [me?.wins, 'sets'] : room?.mode === 'duel' || room?.mode === 'elim' ? [me?.wins, 'rondas']
    : room?.mode === 'ffa' && room.maxPlayers ? [me?.score, 'puntos'] : [me?.kills, 'bajas'];
  ui.goScore.textContent = value ?? 0;
  ui.goUnit.textContent = unit;
  ui.goDetail.textContent = `${me?.kills ?? 0} bajas · ${me?.deaths ?? 0} muertes`;
  renderMatchSummary(room);
  ui.retry.hidden = true;
  updateRematchUI(room);
  updateScanUI();
  updateDuelUI();
  updateShieldUI();
  if (state.slowT > 0) {
    // Ganó el duelo: primero se ve la cámara lenta
    showBanner('¡GANASTE EL DUELO!', '', 1600, true);
    setTimeout(() => { if (state.phase === 'over' && state.mode === 'online') ui.gameover.hidden = false; }, 1700);
    return;
  }
  ui.gameover.hidden = false;
  showBanner('', '', 0);
}

// ---------------------------------------------------------------- Modo cámara + giroscopio
async function startCameraMode() {
  const camOk = await setupCameraView();
  newGame();
  if (!camOk) showBanner('Modo de prueba sin cámara', 'Arrastrá para mirar · clic/espacio dispara · G granada · R recarga', 3500);
}

/** Cámara trasera de fondo + giroscopio. Devuelve true si hay video. */
async function setupCameraView() {
  await requestOrientationPermission();
  const noCam = new URLSearchParams(location.search).has('nocam');
  let camOk = false;
  if (!noCam) {
    try {
      await openCamera();
      camOk = true;
    } catch (e) {
      console.warn('Sin cámara', e);
    }
  }
  ui.noCamBg.hidden = true;
  arena.visible = !camOk;
  scene.fog = !camOk ? arena.userData.fog : null;
  shadowCatcher.visible = camOk;
  shadowCatcher.position.y = 0;
  showcaseGroup.visible = false;

  resetProjection();
  camera.position.set(0, 1.6, 0);
  camera.quaternion.identity();
  look.yaw = 0; look.pitch = 0; look.yawOffset = 0;
  look.start();
  document.body.classList.remove('xr');
  ui.menu.hidden = true;
  ui.hud.hidden = false;
  return camOk;
}

// ---------------------------------------------------------------- Modo WebXR AR (Android)
async function startAR() {
  ui.menu.hidden = true;
  ui.hud.hidden = false;
  document.body.classList.add('xr');
  arena.visible = false;
  scene.fog = null;
  shadowCatcher.visible = false;
  showcaseGroup.visible = false;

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
  if (up.y < 0.85 || p.y > camera.position.y - 0.6) return;
  if (state.floorY === null || p.y < state.floorY - 0.05) state.floorY = p.y;
  if (state.floorY !== null) {
    shadowCatcher.visible = true;
    shadowCatcher.position.y = state.floorY;
  }
  if (Math.abs(p.y - state.floorY) > 0.12) return;
  if (state.floorPoints.every(fp => fp.distanceToSquared(p) > 0.25 * 0.25)) {
    state.floorPoints.push(p.clone());
    if (state.floorPoints.length > 80) state.floorPoints.shift();
  }
}

// ---------------------------------------------------------------- Partida
/** Arma con las cartas de la partida aplicadas (online no hay cartas). */
const weaponStats = (id) => {
  const w = boostWeapon(WEAPONS[id] || WEAPONS.pistola, state.perks);
  return inDuel() ? { ...w, mag: 1 } : w; // duelo: una sola bala
};

function equipWeapon(id) {
  if (weapon) {
    state.ammoBy[weapon.id] = state.ammo;
    weaponRig.remove(weapon.group);
    fx.disposeMuzzleFlash(weapon.flash);
    if (weapon.flash2) fx.disposeMuzzleFlash(weapon.flash2);
    weapon.ammoDisplay?.dispose();
  }
  const stats = weaponStats(id);
  const m = buildWeaponModel(id, true, state.skin);
  weaponRig.add(m.group);
  weapon = {
    id, stats, group: m.group, muzzle: m.muzzle, slide: m.slide, pump: m.pump, ejectPort: m.ejectPort,
    bolt: m.bolt || null, hammer: m.hammer || null, hammer2: m.hammer2 || null,
    muzzle2: m.muzzle2 || null, slide2: m.slide2 || null, ejectPort2: m.ejectPort2 || null, alt: false,
    ammoDisplay: m.ammoDisplay || null,
    slideBaseZ: m.slide ? m.slide.position.z : 0,
    pumpBaseZ: m.pump ? m.pump.position.z : 0,
    boltBaseZ: m.bolt ? m.bolt.position.z : 0,
    flash: fx.createMuzzleFlash(m.muzzle),
    flash2: m.muzzle2 ? fx.createMuzzleFlash(m.muzzle2) : null,
  };
  state.weaponId = id;
  state.ammo = state.ammoBy[id] ?? stats.mag;
  ui.weaponName.textContent = stats.name;
  ui.mag.textContent = stats.mag;
  ui.ammoPips.innerHTML = '<i></i>'.repeat(Math.min(stats.mag, 30));
  ui.scopeBtn.hidden = !stats.scope;
  const other = id === state.primaryId ? state.secondaryId : state.primaryId;
  ui.swapName.textContent = WEAPONS[other]?.name || '';
  layoutWeapon();
}

/** Arranca con el arma principal y todo cargado. */
function resetLoadout() {
  setScope(false);
  state.ammoBy = {};
  state.holsterAt = 0;
  weapon = disposeWeaponKeepNothing();
  equipWeapon(inDuel() ? 'revolver' : state.primaryId);
}
function disposeWeaponKeepNothing() {
  if (weapon) {
    weaponRig.remove(weapon.group);
    fx.disposeMuzzleFlash(weapon.flash);
    if (weapon.flash2) fx.disposeMuzzleFlash(weapon.flash2);
    weapon.ammoDisplay?.dispose();
  }
  return null;
}

function swapWeapon() {
  if (state.phase !== 'play' || !weapon || state.swapLock > 0) return;
  if (state.mode === 'online' && !state.onlineAlive) return;
  if (inDuel()) return;
  const next = weapon.id === state.primaryId ? state.secondaryId : state.primaryId;
  if (next === weapon.id) return;
  setScope(false);
  state.reloading = 0;
  equipWeapon(next);
  state.holsterAt = performance.now();
  state.cooldown = Math.max(state.cooldown, 0.3);
  state.swapLock = 0.35;
  recoil.reloadDip = 1; // baja y vuelve a subir: animación de cambio
  sfx.swap();
  updateHUD();
}

const SCOPE_FOV = 22;
/** El arma guardada se recarga sola a los 3 segundos (por ejemplo, el rifle mientras usás el revólver). */
const HOLSTER_RELOAD_MS = 3000;
function updateHolsterReload() {
  if (!weapon || !state.holsterAt) return;
  const other = weapon.id === state.primaryId ? state.secondaryId : state.primaryId;
  const mag = WEAPONS[other] && weaponStats(other).mag;
  if (!mag || (state.ammoBy[other] ?? mag) >= mag) return;
  if (performance.now() - state.holsterAt < HOLSTER_RELOAD_MS) return;
  state.ammoBy[other] = mag;
  const r = ui.swap.getBoundingClientRect();
  flashText(r.left + r.width / 2, r.top - 14, `${WEAPONS[other].name.toUpperCase()} CARGADO`, 'heal');
  ui.swap.animate?.([
    { boxShadow: '0 0 0 0 rgba(80,255,140,.9)', borderColor: '#4cff88' },
    { boxShadow: '0 0 0 14px rgba(80,255,140,0)', borderColor: 'rgba(255,255,255,.45)' },
  ], { duration: 700, easing: 'ease-out' });
  sfx.reload();
}

function setScope(on) {
  on = !!on && !!weapon?.stats.scope && state.phase === 'play' && !renderer.xr.isPresenting;
  if (state.scoped === on) return;
  state.scoped = on;
  camera.fov = on ? SCOPE_FOV : 62;
  camera.updateProjectionMatrix();
  const zoom = Math.tan(THREE.MathUtils.degToRad(31)) / Math.tan(THREE.MathUtils.degToRad(SCOPE_FOV / 2));
  document.body.style.setProperty('--zoom', zoom.toFixed(3));
  document.body.classList.toggle('scoped', on);
  ui.scopeOverlay.hidden = !on;
  ui.scopeBtn.classList.toggle('on', on);
  weaponRig.visible = !on;
  look.sensitivity = on ? 0.35 : 1;
  sfx.zoom();
}

function layoutWeapon() {
  const aspect = window.innerWidth / window.innerHeight;
  const portrait = aspect < 1;
  weaponRig.position.set(portrait ? 0.075 : 0.14, portrait ? -0.12 : -0.11, -0.34);
  weaponRig.rotation.set(0, 0.06, 0);
  weaponRig.scale.setScalar(0.62);
}

function clearEntities() {
  for (const e of state.enemies) e.dispose();
  for (const p of state.pickups) p.dispose();
  for (const g of state.grenadesLive) g.dispose();
  state.enemies = [];
  netEnemies.clear();
  state.pickups = [];
  state.grenadesLive = [];
  state.gaze = { target: null, t: 0 };
  state.aimingGrenade = false;
  trajPoints.visible = false;
  trajRing.visible = false;
  fx.clear();
  ui.gazeRing.classList.remove('show');
  ui.grenadeBtn.classList.remove('aiming');
  ui.killfeed.innerHTML = '';
  document.body.classList.remove('low-hp');
}
function newGame() {
  clearEntities();
  ui.cards.hidden = true;
  Object.assign(state, {
    maxHp: 100, perks: {}, regenT: 0,
    running: true, hp: 100, score: 0, wave: 0, kills: 0, headshots: 0, shots: 0, hits: 0,
    cooldown: 0, reloading: 0, triggerHeld: false,
    gInv: { frag: 1, flash: 1, ice: 1, fire: 1 }, gType: 'frag', fireZones: [], blindT: 0, pvpFrozenT: 0,
    streak: 0, streakTimer: 0, bestStreak: 0, mult: 1,
    firstGrenadeShown: false, bossSpawnedThisWave: false, reviveHintShown: false,
    spawnQueue: 0, spawnTimer: 0, waveDelay: state.coop ? 0 : 1.2,
    coopDown: false,
  });
  resetLoadout();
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

// ---- Cartas entre oleadas (offline)
let cardChoices = [];
let cardsOpenAt = 0;
function openCards() {
  cardChoices = drawCards(state.perks, state.wave);
  if (!cardChoices.length) return false; // ya tiene todas
  setScope(false);
  cancelAimGrenade();
  state.triggerHeld = false;
  state.phase = 'cards';
  cardsOpenAt = performance.now();
  ui.cardsTitle.textContent = `Oleada ${state.wave} superada`;
  ui.cardsList.innerHTML = cardChoices.map((k, i) => {
    const c = CARDS[k], lv = state.perks[k] || 0;
    return `<button type="button" class="card r${c.rar}" data-i="${i}"><span class="card-ico" aria-hidden="true">${c.icon}</span>
      <span class="card-txt"><b>${c.name}</b><small>${c.desc}</small></span>
      <span class="card-lv">${RARITY[c.rar]}${c.max > 1 ? `<br>Nivel ${lv + 1}/${c.max}` : ''}</span></button>`;
  }).join('');
  showBanner('', '', 0);
  document.body.classList.remove('low-hp');
  ui.cards.hidden = false;
  sfx.pickup();
  return true;
}

function chooseCard(i) {
  const key = cardChoices[i];
  // Medio segundo de gracia: el dedo que venía disparando no elige sin querer
  if (state.phase !== 'cards' || !key || performance.now() - cardsOpenAt < 500) return;
  state.perks[key] = (state.perks[key] || 0) + 1;
  if (key === 'vida') {
    state.maxHp += 25;
    state.hp = Math.min(state.maxHp, state.hp + 40);
  } else if (key === 'mochila') for (const t of GRENADE_ORDER) addGrenade(t);
  ui.cards.hidden = true;
  state.phase = 'play';
  // Las dos armas quedan cargadas y con las mejoras puestas
  state.ammoBy = {};
  state.reloading = 0;
  weapon.stats = weaponStats(weapon.id);
  state.ammo = weapon.stats.mag;
  ui.mag.textContent = weapon.stats.mag;
  ui.ammoPips.innerHTML = '<i></i>'.repeat(Math.min(weapon.stats.mag, 30));
  sfx.streak();
  vibrate(30);
  missions.event('card');
  nextWave();
  state.waveDelay = 2.5;
}
ui.cardsList.addEventListener('click', (e) => {
  const b = e.target.closest('.card');
  if (b) chooseCard(+b.dataset.i);
});

/** Efectos continuos de las cartas: enemigos quemándose. */
function updatePerkEffects(dt) {
  if (!state.perks.fuego) return;
  for (const e of state.enemies) {
    if (!e.alive || !(e.burnT > 0)) continue;
    e.burnT -= dt;
    e.burnTick = (e.burnTick ?? 0.5) - dt;
    const c = e.centerWorld(tmpV);
    if (Math.random() < dt * 14) fx.sparks.emit({
      pos: { x: c.x + (Math.random() - 0.5) * 0.35, y: c.y + (Math.random() - 0.5) * 0.7, z: c.z + (Math.random() - 0.5) * 0.35 },
      vel: { x: 0, y: 0.9, z: 0 }, color: Math.random() < 0.5 ? 0xffb030 : 0xff4a10, size: 0.14, sizeEnd: 0.02, life: 0.4, alphaStart: 0.9,
    });
    if (e.burnTick <= 0) { e.burnTick = 0.5; registerHit(e, 4 + 3 * state.perks.fuego); }
  }
}

function nextWave() {
  state.wave++;
  if (!state.coop) missions.event('wave', { wave: state.wave });
  if (state.perks.mochila) for (let i = 0; i < state.perks.mochila; i++) addGrenade(randomGrenadeType());
  state.bossSpawnedThisWave = false;
  const swarm = THEMES[state.theme]?.swarm ?? 1;
  state.spawnQueue = Math.round(Math.min(2 + state.wave, 12) * swarm);
  state.spawnTimer = 0.3;
  const tip = state.wave === 1
    ? (state.theme === 'zombis' ? 'Si no les das en la cabeza, se levantan.' : 'Apuntá con la mira. La cabeza hace más daño.')
    : '';
  showBanner(`OLEADA ${state.wave}`, tip, 2200);
  sfx.wave();
  if (state.wave >= 2) {
    spawnPickup('grenade');
  }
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

function findSpawnPos(minD, maxD, spread = 1.2) {
  camera.getWorldPosition(camPos);
  if (state.mode === 'ar') {
    const candidates = state.floorPoints.filter(p => {
      const d = Math.hypot(p.x - camPos.x, p.z - camPos.z);
      return d > minD * 0.6 && d < maxD;
    });
    if (candidates.length) return candidates[Math.floor(Math.random() * candidates.length)].clone();
  }
  const yaw = cameraYaw() + (Math.random() * 2 - 1) * spread;
  const d = minD + Math.random() * (maxD - minD);
  return new THREE.Vector3(camPos.x - Math.sin(yaw) * d, currentFloorY(), camPos.z - Math.cos(yaw) * d);
}

function spawnEnemy(typeOverride = null, bossOverride = false, nearPos = null) {
  const n = Math.max(1, state.wave);
  const aliveList = state.enemies.filter(e => e.alive);
  const firstOfWave = aliveList.length === 0;
  const ar = state.mode === 'ar';

  let type = typeOverride;
  if (!type && bossOverride) type = pickBossType(state.theme);
  if (!type) {
    if (!state.coop && n % 5 === 0 && !state.bossSpawnedThisWave) {
      type = pickBossType(state.theme);
      state.bossSpawnedThisWave = true;
    } else {
      type = pickEnemyType(state.theme, n, aliveList.map(e => e.typeKey));
    }
  }
  const cfg = ENEMY_TYPES[type] || ENEMY_TYPES.zombi;
  const diff = currentDifficulty();

  let pos;
  if (nearPos) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.8 + Math.random() * 0.8;
    pos = new THREE.Vector3(nearPos.x + Math.cos(a) * r, currentFloorY(), nearPos.z + Math.sin(a) * r);
  } else {
    pos = findSpawnPos(ar ? 2.5 : 6, ar ? 5.5 : 10, firstOfWave ? 0.35 : 1.2);
  }

  const enemy = new Enemy(scene, pos, {
    type,
    special: !state.coop,
    // Desde la oleada 4 aguantan un poco más, para acompañar las cartas
    hpMult: state.coop ? 1 : Math.min(2.4, 1 + Math.max(0, n - 3) * 0.06),
    stopDist: ar ? 1.8 + Math.random() * 1.2 : 3.5 + Math.random() * 2,
    meleeDist: ar ? 0.9 : 1.5,
    speed: (ar ? 0.45 : 0.8) + n * 0.04,
    damage: (8 + Math.min(n, 10)) * diff.dmg,
    aimTime: Math.max(0.75, 1.5 - n * 0.07) * diff.aim,
  });
  state.enemies.push(enemy);
  fx.spawnEffect(cfg.spawn, pos, cfg.model === 'vampire' || cfg.model === 'bat' ? 0x4a0a14 : cfg.emissive, cfg.scale);
  (sfx[`spawn_${cfg.model}`] || sfx.spawn)();

  if (cfg.boss) {
    showBanner(`¡${cfg.name}!`, (!state.coop && bossTip(type)) || cfg.bossText || '', 3200, true);
    sfx.boss();
  }
  return enemy;
}
function spawnPickup(kind = 'grenade', pos = null) {
  const aliveCount = state.pickups.filter(p => p.alive).length;
  if (aliveCount >= 4) return null;

  const p = pos ? pos.clone() : findSpawnPos(
    state.mode === 'ar' ? 1.5 : 3.0,
    state.mode === 'ar' ? 3.5 : 6.0,
    0.6
  );
  p.y = currentFloorY();

  const pickup = new Pickup(scene, p, kind);
  if (kind === 'grenade') {
    pickup.gtype = randomGrenadeType();
    pickup.setGrenadeType(pickup.gtype);
  }
  state.pickups.push(pickup);
  if (kind === 'grenade' && !state.firstGrenadeShown) {
    state.firstGrenadeShown = true;
    showBanner('¡Granada en el piso!', 'Mirala para agarrarla · disparale para que explote', 3000);
  }
  return pickup;
}

function collectPickup(pickup) {
  if (!pickup || !pickup.alive) return;
  pickup.collect();
  const sp = toScreen(pickup.root.position.clone().setY(pickup.root.position.y + 0.35));
  if (pickup.kind === 'grenade') {
    const gt = pickup.gtype || 'frag';
    addGrenade(gt);
    sfx.pickup();
    flashText(sp.x, sp.y, `+1 ${GRENADES[gt].name.toUpperCase()}`, 'head');
  } else {
    state.hp = Math.max(state.hp, Math.min(state.maxHp, state.hp + 35));
    sfx.heal();
    restartAnim(ui.healFlash, 'show');
    flashText(sp.x, sp.y, '+35 VIDA', 'heal');
  }
  updateHUD();
}

function updateWaves(dt) {
  if (state.coop) return; // online contra bots: los enemigos los manda el servidor
  const alive = state.enemies.filter(e => e.alive).length;
  const swarm = THEMES[state.theme]?.swarm ?? 1;
  if (state.spawnQueue > 0) {
    state.spawnTimer -= dt;
    const diff = currentDifficulty();
    const maxAlive = Math.max(2, Math.round(Math.min(2 + Math.floor(state.wave / 2), 5) * swarm * diff.alive));
    if (state.spawnTimer <= 0 && alive < maxAlive) {
      spawnEnemy();
      state.spawnQueue--;
      state.spawnTimer = ((1.2 + Math.random() * 1.2) / swarm) * diff.spawn;
    }
  } else if (alive === 0) {
    state.waveDelay -= dt;
    if (state.waveDelay <= 0) {
      if (state.wave > 0) {
        state.score += 250;
        flashText(window.innerWidth / 2, window.innerHeight * 0.36, '+250 oleada', 'head');
        updateHUD();
        if (openCards()) return;
      }
      nextWave();
      state.waveDelay = 2.5;
    }
  }
}

// ---------------------------------------------------------------- Combate y granadas
function addKillFeed(text, head = false) {
  const d = document.createElement('div');
  d.className = 'kf-item' + (head ? ' head' : '');
  d.textContent = text;
  ui.killfeed.prepend(d);
  while (ui.killfeed.children.length > 4) ui.killfeed.lastElementChild.remove();
  setTimeout(() => d.remove(), 3000);
}

function registerHit(enemy, dmg, head = false, point = null, impulseDir = null, boom = false, core = false) {
  if (!enemy.alive || enemy.hidden) return false;
  state.hits++;
  if (enemy.shield > 0) {
    // Jefe robot: solo el núcleo (o una explosión, menos) le baja el escudo
    const r = enemy.absorb(dmg, core, boom);
    if (r === 'broken') enemyCtx.onBossBroken(enemy, '¡ESCUDO ROTO!');
    else if (point) {
      const sp = toScreen(point);
      flashText(sp.x, sp.y, r === 'core' ? '¡NÚCLEO!' : 'ESCUDO', r === 'core' ? 'head' : 'blocked');
    }
    return false;
  }
  // Online contra bots: el servidor lleva la vida de verdad. Acá se muestra el golpe al instante
  // y la baja (puntos, racha, botín) llega cuando el servidor la confirma.
  const net = state.coop && enemy.netId != null;
  if (net) online.sendBotHit(enemy.netId, dmg, head, boom);
  const killed = enemy.hit(dmg, impulseDir, head);
  if (!state.coop) state.score += head ? 25 : 10;

  if (point) {
    const sp = toScreen(point);
    const label = boom ? `¡BOOM! ${dmg}` : (head ? '¡CABEZA! ' : '') + dmg;
    flashText(sp.x, sp.y, label, head || boom ? 'head' : '');
    const gore = enemy.cfg.death === 'gore' || enemy.cfg.death === 'ash';
    if (gore && !boom) fx.blood(point, enemy.cfg.blood ?? 0x5a0606, head ? 12 : 6, 0.045);
  }

  if (enemy.justDowned) {
    enemy.justDowned = false;
    enemy.burnT = 0;
    addKillFeed(`${enemy.cfg.name} derribado · ¡se levanta!`);
    if (!state.reviveHintShown) {
      state.reviveHintShown = true;
      showBanner('¡Se va a levantar!', 'Rematalo en el piso o apuntá a la cabeza', 2200);
    }
  }

  if (killed) {
    enemy.killedHere = true;
    if (enemy.isEgg) {
      state.score += enemy.cfg.points;
      addKillFeed('Huevo roto');
      sfx.hit();
    } else if (!net) creditKill(enemy, head, boom);
  }
  return killed;
}

const streakMult = (n) => (n >= 4 ? 2.5 : n === 3 ? 2 : n === 2 ? 1.5 : 1);

/**
 * Baja propia: contador, racha, cartel y botín.
 * Offline se calcula acá; online llegan los puntos y la racha que contó el servidor.
 */
function creditKill(enemy, head, boom, serverPts = null, serverStreak = null) {
  state.kills++;
  if (head) state.headshots++;
  recordCareerStat(1, head ? 1 : 0, 0);
  state.streak = serverStreak ?? (state.streakTimer > 0 ? state.streak + 1 : 1);
  state.streakTimer = 3.0;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.mult = streakMult(state.streak);

  const cfg = enemy?.cfg;
  missions.event('kill', { weapon: weapon?.id, head, boom, model: cfg?.model, boss: !!cfg?.boss });
  missions.event('streak', { n: state.streak });
  if (state.perks.robo && state.hp < state.maxHp) state.hp = Math.min(state.maxHp, state.hp + 3 * state.perks.robo);
  if (state.perks.bomba && enemy && !enemy.isBoss && Math.random() < 0.2 * state.perks.bomba) {
    const at = enemy.centerWorld(new THREE.Vector3());
    setTimeout(() => { if (state.running && state.phase === 'play') explodeAt(at, state.mode === 'ar' ? 1.4 : 2, 'fire', true, false); }, 160);
  }
  if (serverPts == null) {
    const base = (cfg?.points ?? 100) + (boom ? 50 : head ? 50 : 0);
    state.score += Math.round(base * state.mult);
  }

  if (state.streak >= 2) {
    const titles = { 2: 'DOBLE ×1.5', 3: 'TRIPLE ×2' };
    ui.streak.textContent = titles[state.streak] || '¡IMPARABLE! ×2.5';
    playAnim(ui.streak, ANIM.streak);
    sfx.streak();
  }

  const multTxt = state.mult > 1 ? ` ×${state.mult}` : '';
  const how = boom ? 'EXPLOSIÓN' : head ? 'CABEZA' : 'BAJA';
  addKillFeed(`${cfg?.name ?? 'Enemigo'} · ${how}${multTxt}`, head || boom);

  sfx.kill();
  vibrate([20, 30, 40]);

  // Drops en el piso
  if (!enemy) return;
  const dropPos = enemy.root.position.clone();
  dropPos.y = currentFloorY();
  const luck = 1 + 0.6 * (state.perks.suerte || 0);
  const granChance = enemy.isBoss ? 1.0 : (cfg.heavy ? 0.6 : 0.16) * luck;
  if (Math.random() < granChance) spawnPickup('grenade', dropPos);
  else if (Math.random() < (state.coop ? 0.16 : 0.12) * luck) spawnPickup('medkit', dropPos);
}
function explodeAt(pos, radius = null, palette = 'fire', hurtEnemies = true, hurtSelf = true) {
  const rad = radius ?? (state.mode === 'ar' ? 2.2 : 3.5);
  const floorY = currentFloorY();
  fx.explosion(pos, rad, floorY, palette);

  camera.getWorldPosition(camPos);
  const dCam = camPos.distanceTo(pos);
  fx.shake = Math.max(fx.shake, THREE.MathUtils.clamp(1 - dCam / (rad * 3), 0.2, 1.0));
  sfx.explosion();
  vibrate([60, 40, 120]);

  for (const enemy of state.enemies) {
    if (!hurtEnemies || !enemy.alive) continue;
    const center = enemy.centerWorld(new THREE.Vector3());
    const d = center.distanceTo(pos);
    if (d < rad) {
      const dmg = Math.round(60 + 160 * (1 - d / rad));
      const dir = center.sub(pos).normalize();
      registerHit(enemy, dmg, false, enemy.root.position.clone().setY(enemy.root.position.y + enemy.headHeight * 0.6), dir, true);
    }
  }

  // Reacción en cadena con granadas del piso
  for (const p of state.pickups) {
    if (p.alive && p.kind === 'grenade' && p.root.position.distanceTo(pos) < rad) {
      p.alive = false;
      const chainPos = p.root.position.clone();
      const gt = p.gtype || 'frag';
      setTimeout(() => {
        p.dispose();
        if (state.running) detonate(gt, chainPos);
      }, 150);
    }
  }

  // Daño al jugador si está muy cerca
  if (hurtSelf && state.phase === 'play' && !state.coopDown && dCam < rad * 0.9) {
    const selfDmg = Math.round(35 * (1 - dCam / (rad * 0.9)));
    if (selfDmg > 0) damagePlayer(selfDmg, null);
  }
  updateHUD();
}
// ---------------------------------------------------------------- Granadas
const GRENADES = {
  frag: { name: 'Explosiva', color: '#ff8a3a', led: '255,60,40' },
  flash: { name: 'Cegadora', color: '#f2f6ff', led: '255,255,255' },
  ice: { name: 'Hielo', color: '#6fd6ff', led: '90,200,255' },
  fire: { name: 'Incendiaria', color: '#ff5a1a', led: '255,140,30' },
};
const GRENADE_ORDER = ['frag', 'flash', 'ice', 'fire'];
const GRENADE_MAX = 3;

function randomGrenadeType() {
  const r = Math.random();
  return r < 0.4 ? 'frag' : r < 0.6 ? 'flash' : r < 0.8 ? 'ice' : 'fire';
}
function grenadeTotal() { return GRENADE_ORDER.reduce((n, t) => n + (state.gInv[t] || 0), 0); }
function addGrenade(type) {
  state.gInv[type] = Math.min(GRENADE_MAX, (state.gInv[type] || 0) + 1);
  if (!state.gInv[state.gType]) state.gType = type;
  renderGrenadeHUD();
}
function selectGrenade(type) {
  if (!GRENADES[type]) return;
  state.gType = type;
  renderGrenadeHUD();
}
/** Si la elegida se acabó, pasa a la siguiente que quede. */
function ensureGrenadeType() {
  if (state.gInv[state.gType] > 0) return;
  const next = GRENADE_ORDER.find(t => state.gInv[t] > 0);
  if (next) state.gType = next;
}
function refillPvpGrenades() {
  state.gInv = { frag: 1, flash: 1, ice: 1, fire: 1 };
  state.gType = 'flash';
}

let grenadeHudKey = '';
function renderGrenadeHUD() {
  ensureGrenadeType();
  const key = state.gType + GRENADE_ORDER.map(t => state.gInv[t] || 0).join('');
  ui.grenadeCount.textContent = state.gInv[state.gType] || 0;
  ui.grenadeBtn.classList.toggle('empty', grenadeTotal() <= 0);
  if (key === grenadeHudKey) return;
  grenadeHudKey = key;
  ui.grenadeBtn.style.setProperty('--gcolor', GRENADES[state.gType].color);
  ui.grenadeGhost.style.setProperty('--gcolor', GRENADES[state.gType].color);
  ui.grenadeTypes.innerHTML = GRENADE_ORDER.filter(t => t !== state.gType).map(t => {
    const n = state.gInv[t] || 0;
    return `<button type="button" data-g="${t}" class="${n ? '' : 'none'}" style="--gcolor:${GRENADES[t].color}" aria-label="${GRENADES[t].name}"><i></i><b>${n}</b></button>`;
  }).join('');
}
ui.grenadeTypes.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button[data-g]');
  if (b && state.gInv[b.dataset.g] > 0) { selectGrenade(b.dataset.g); sfx.pin(); }
});

/** Punto del piso bajo un punto de la pantalla (para tirar arrastrando). */
const ndc = new THREE.Vector2();
function screenToFloor(x, y) {
  ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const o = raycaster.ray.origin, d = raycaster.ray.direction;
  const floorY = currentFloorY();
  const maxD = state.mode === 'ar' ? 7 : 16;
  const minD = state.mode === 'ar' ? 0.8 : 1.5;
  let t = d.y < -0.01 ? (floorY - o.y) / d.y : Infinity;
  const p = new THREE.Vector3();
  const horiz = Math.hypot(d.x, d.z) || 1;
  if (!isFinite(t) || t * horiz > maxD) t = maxD / horiz;
  p.copy(o).addScaledVector(d, t);
  const dx = p.x - o.x, dz = p.z - o.z;
  const dist = Math.hypot(dx, dz);
  if (dist < minD) { const k = minD / Math.max(dist, 0.001); p.x = o.x + dx * k; p.z = o.z + dz * k; }
  p.y = floorY;
  return p;
}

function grenadeThrowParams(target = null) {
  camera.updateMatrixWorld(true);
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);

  const start = camPos.clone().addScaledVector(right, 0.15).addScaledVector(up, -0.1).addScaledVector(camDir, 0.3);
  if (target) {
    // Tiro parabólico que cae justo en el punto elegido
    const dist = Math.hypot(target.x - start.x, target.z - start.z);
    const T = THREE.MathUtils.clamp(0.45 + dist * 0.05, 0.55, 1.3);
    const vel = new THREE.Vector3(
      (target.x - start.x) / T,
      (target.y + 0.07 - start.y + 0.5 * 9.8 * T * T) / T,
      (target.z - start.z) / T
    );
    return { start, vel, fuse: T + 0.3 };
  }
  const speed = state.mode === 'ar' ? 5.5 : 11.0;
  const vel = camDir.clone().multiplyScalar(speed).addScaledVector(up, 2.5);
  return { start, vel, fuse: 1.6 };
}

function grenadeRadius(type = state.gType) {
  const base = state.mode === 'ar' ? 2.2 : 3.5;
  return type === 'flash' ? base * 1.6 : type === 'fire' ? base * 0.85 : base;
}

function updateGrenadeTrajectory() {
  if (!state.aimingGrenade || state.phase !== 'play') {
    trajPoints.visible = false;
    trajRing.visible = false;
    return;
  }
  const { start, vel } = grenadeThrowParams(state.grenadeTarget);
  const floorY = currentFloorY();
  const p = start.clone();
  const v = vel.clone();
  const dtStep = 0.05;
  let count = 0;
  let hitFloor = false;

  for (let i = 0; i < TRAJ_STEPS; i++) {
    trajPos[i * 3] = p.x;
    trajPos[i * 3 + 1] = p.y;
    trajPos[i * 3 + 2] = p.z;
    count++;
    v.y -= 9.8 * dtStep;
    p.addScaledVector(v, dtStep);
    if (p.y <= floorY + 0.05) {
      p.y = floorY + 0.03;
      hitFloor = true;
      break;
    }
  }
  trajGeo.setDrawRange(0, count);
  trajGeo.attributes.position.needsUpdate = true;
  trajPoints.visible = true;

  if (hitFloor) {
    trajRing.position.set(p.x, floorY + 0.02, p.z);
    trajRing.scale.setScalar(grenadeRadius());
    trajRing.material.color.set(GRENADES[state.gType].color);
    trajRing.visible = true;
  } else {
    trajRing.visible = false;
  }
}

function canThrowGrenade() {
  if (state.phase !== 'play' || state.coopDown || inDuel()) return false;
  if (state.mode === 'online' && !state.onlineAlive) return false;
  ensureGrenadeType();
  return (state.gInv[state.gType] || 0) > 0;
}

function startAimGrenade() {
  if (!canThrowGrenade() || state.aimingGrenade) return;
  state.aimingGrenade = true;
  ui.grenadeBtn.classList.add('aiming');
  sfx.pin();
}

function cancelAimGrenade() {
  state.aimingGrenade = false;
  state.grenadeTarget = null;
  ui.grenadeBtn.classList.remove('aiming');
  ui.grenadeGhost.classList.remove('on');
  trajPoints.visible = false;
  trajRing.visible = false;
}

function throwGrenade(target = null) {
  if (!canThrowGrenade()) { cancelAimGrenade(); return null; }
  const type = state.gType;
  const params = grenadeThrowParams(target);
  cancelAimGrenade();
  state.gInv[type]--;
  const g = new Grenade(scene, params.start, params.vel, currentFloorY(), params.fuse,
    (pos) => detonate(type, pos, true), GRENADES[type].led, type);
  state.grenadesLive.push(g);
  sfx.throw();
  renderGrenadeHUD();
  updateHUD();
  return g;
}

/**
 * Explota una granada de cualquier tipo.
 * mine: la tiré yo (online contra personas: solo la mía puede afectar a un rival).
 */
function detonate(type, pos, mine = false) {
  if (!state.running) return;
  const floorY = currentFloorY();
  const rad = grenadeRadius(type);
  if (type === 'frag') explodeAt(pos);
  else if (type === 'flash') {
    fx.explosion(pos, rad * 0.35, floorY, 'flash');
    sfx.flashbang();
    vibrate([30, 20, 60]);
    for (const e of state.enemies) {
      if (e.alive && e.centerWorld(new THREE.Vector3()).distanceTo(pos) < rad) e.stun(4.2);
    }
  } else if (type === 'ice') {
    fx.explosion(pos, rad * 0.7, floorY, 'ice');
    sfx.freeze();
    vibrate([40, 30, 40]);
    for (const e of state.enemies) {
      if (!e.alive) continue;
      const c = e.centerWorld(new THREE.Vector3());
      if (c.distanceTo(pos) < rad) {
        e.freeze(3.8);
        registerHit(e, 15, false, null, null, false);
      }
    }
  } else if (type === 'fire') {
    fx.explosion(pos, rad * 0.5, floorY, 'napalm');
    sfx.fireWhoosh();
    vibrate([60, 30, 60]);
    state.fireZones.push({ pos: new THREE.Vector3(pos.x, floorY, pos.z), radius: rad, t: 5.5, tick: 0 });
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.root.position.x - pos.x, e.root.position.z - pos.z) < rad) registerHit(e, 25, false, null, null, false);
    }
  }

  // Encandilarse con la propia cegadora si estás mirando
  if (type === 'flash') {
    camera.getWorldPosition(camPos);
    camera.getWorldDirection(camDir);
    tmpV.copy(pos).sub(camPos);
    const d = tmpV.length();
    const facing = tmpV.normalize().dot(camDir);
    if (d < 10 && facing > 0.35) {
      const amount = THREE.MathUtils.clamp((facing - 0.35) / 0.65, 0, 1) * THREE.MathUtils.clamp(1.4 - d / 10, 0.3, 1);
      blindPlayer(0.5 + amount * 2.2, 0.6 + amount * 0.4);
    }
  }

  // Online contra personas: si la explosión cae sobre un rival que ve la cámara, el servidor le aplica el efecto
  if (mine && state.mode === 'online' && state.onlineAlive) {
    const sp = tmpV2.copy(pos).setY(pos.y + 0.8).project(camera);
    if (sp.z < 1 && Math.abs(sp.x) < 1.2 && Math.abs(sp.y) < 1.2) {
      const near = poseDetector.personAt(ui.video, (sp.x + 1) / 2, (1 - sp.y) / 2, type === 'flash' ? 0.25 : 0.12);
      if (near) online.sendGrenade(type, near.color, near.id);
    }
  }
}

function blindPlayer(seconds, strength = 1) {
  if (seconds <= 0) return;
  state.blindT = Math.max(state.blindT, seconds);
  state.blindMax = Math.max(state.blindT, 0.01);
  state.blindStrength = Math.max(state.blindStrength || 0, strength);
}

/** Fuego en el piso: daño cada 0,4 s a los enemigos (y a vos si estás parado encima). */
function updateFireZones(dt) {
  if (!state.fireZones.length) return;
  camera.getWorldPosition(camPos);
  for (const z of state.fireZones) {
    z.t -= dt;
    fx.flames(z.pos, z.radius * (z.t < 1 ? Math.max(0.2, z.t) : 1), dt);
    z.tick -= dt;
    if (z.tick > 0) continue;
    z.tick = 0.4;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.root.position.x - z.pos.x, e.root.position.z - z.pos.z) < z.radius) {
        registerHit(e, 9, false, null, null, false);
      }
    }
    if (state.mode !== 'online' && Math.hypot(camPos.x - z.pos.x, camPos.z - z.pos.z) < z.radius * 0.7) damagePlayer(4, null);
  }
  state.fireZones = state.fireZones.filter(z => z.t > 0);
}

/** Pantalla blanca (cegadora) y escarcha (hielo del rival). */
function updateStatusOverlays(dt) {
  if (state.blindT > 0) {
    state.blindT = Math.max(0, state.blindT - dt);
    const k = state.blindT / state.blindMax;
    ui.blind.style.opacity = (Math.min(1, k * 1.6) * (state.blindStrength || 1)).toFixed(3);
    if (state.blindT === 0) state.blindStrength = 0;
  } else if (ui.blind.style.opacity !== '0') ui.blind.style.opacity = '0';
  if (state.pvpFrozenT > 0) {
    state.pvpFrozenT = Math.max(0, state.pvpFrozenT - dt);
    ui.frost.style.opacity = Math.min(1, state.pvpFrozenT * 1.5).toFixed(3);
  } else if (ui.frost.style.opacity !== '0') ui.frost.style.opacity = '0';
}

// ---------------------------------------------------------------- Disparo
function tryFire() {
  if (state.phase !== 'play' || !weapon) return;
  if (state.mode === 'online' && !state.onlineAlive) return;
  if (state.coopDown) return;
  if (needsRivalScan() && poseDetector.ready) {
    poseDetector.rival.startScan(state.scanTarget, performance.now());
    return;
  }
  if (state.mode === 'online' && online.room?.scanPhase) {
    if (state.cooldown > 0) return;
    state.cooldown = 0.5;
    sfx.empty();
    flashText(window.innerWidth / 2, window.innerHeight * 0.44, poseDetector.rival.ids.length > 1 ? 'ESPERANDO A LOS DEMÁS' : 'ESPERANDO AL RIVAL', 'blocked');
    return;
  }
  if (state.mode === 'online' && state.roundOver) return;
  const duel = inDuel();
  if (duel && online.room.duelPhase !== 'draw') {
    if (state.cooldown > 0) return;
    state.cooldown = 0.5;
    sfx.empty();
    if (online.room.duelPhase === 'wait') online.sendDuelEarly(); // disparar antes de la señal es falta
    else flashText(window.innerWidth / 2, window.innerHeight * 0.44, '¡ESPERÁ LA CAMPANA!', 'blocked');
    return;
  }
  const reaction = duel ? performance.now() - state.drawAt : 0;
  if (state.pvpFrozenT > 0) { sfx.empty(); return; }
  if (state.reloading > 0 || state.cooldown > 0) return;
  const w = weapon.stats;
  // Doble pistola: alterna la mano que dispara
  const leftHand = !!(w.dual && weapon.muzzle2 && (weapon.alt = !weapon.alt));
  if (state.ammo <= 0) { sfx.empty(); startReload(); return; }

  state.ammo--;
  state.shots++;
  state.cooldown = w.fireDelay;

  camera.updateMatrixWorld(true);
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const muzzlePos = (leftHand ? weapon.muzzle2 : weapon.muzzle).getWorldPosition(new THREE.Vector3());
  if (state.scoped) muzzlePos.copy(camPos).addScaledVector(up, -0.05).addScaledVector(camDir, 0.3);

  if (state.mode === 'online') {
    const self = playerById(online.playerId);
    if (shieldLeft(self) > 0) {
      online.sendShieldOff();
      self.shieldMs = 0;
    }
    if (!w.auto) poseDetector.refresh(ui.video);
    const hit = poseDetector.checkCrosshair(ui.video);
    if (hit.hit && hit.id && playerById(hit.id)?.alive === false) {
      fx.tracer(muzzlePos, tmpV.copy(camPos).addScaledVector(camDir, 18));
      flashText(window.innerWidth / 2, window.innerHeight * 0.44, 'YA CAYÓ', 'blocked');
    } else if (hit.hit) {
      const dist = hit.dist || 8;
      tmpV.copy(camPos).addScaledVector(camDir, dist);
      fx.tracer(muzzlePos, tmpV, hit.zone === 'head' ? 0xffe066 : 0xffd080, 0.018);
      fx.impact(tmpV, hit.zone === 'head' ? 0xff4040 : 0xffd080, 0.25, hit.zone === 'head');
      fx.blood(tmpV, 0x8a0808, hit.zone === 'head' ? 14 : 7, 0.05);
      state.hits++;
      const kc = poseDetector.captureKillcam(ui.video, hit.zone);
      state.shotPhoto = kc ? { img: kc, id: hit.id, metres: hit.metres } : null;
      if (duel) grabDuelFrame();
      online.sendHit(hit.zone, weapon.id, hit.color, kc, {
        victimId: hit.id || undefined, dist: hit.metres || undefined, t: duel ? Math.round(reaction) : undefined,
      });
    } else if (hit.bystander) {
      // Alguien que no juega: el tiro no cuenta
      fx.tracer(muzzlePos, tmpV.copy(camPos).addScaledVector(camDir, 18));
      flashText(window.innerWidth / 2, window.innerHeight * 0.44, poseDetector.rival.locked ? 'NO ES TU RIVAL' : 'SIN FIJAR', 'blocked');
      if (duel) state.ammo++; // la única bala no se pierde por apuntarle a otro
      if (hit.near) online.sendMiss();
    } else if (hit.blocked) {
      const dist = Math.max(1.0, (hit.dist || 4) * 0.85);
      tmpV.copy(camPos).addScaledVector(camDir, dist);
      fx.tracer(muzzlePos, tmpV, 0xc8d8e8, 0.014);
      fx.groundImpact(tmpV);
      flashText(window.innerWidth / 2, window.innerHeight * 0.44, 'CUBIERTO', 'blocked');
      online.sendMiss();
      if (duel) online.sendDuelMiss(Math.round(reaction));
    } else {
      fx.tracer(muzzlePos, tmpV.copy(camPos).addScaledVector(camDir, 18));
      if (hit.near) online.sendMiss();
      if (duel) {
        online.sendDuelMiss(Math.round(reaction));
        flashText(window.innerWidth / 2, window.innerHeight * 0.44, '¡FALLASTE!', 'blocked');
      }
    }
  } else {
    const targets = hitTargets(true);
    const results = new Map();
    const floorY = currentFloorY();

    for (let i = 0; i < w.pellets; i++) {
      const dir = camDir.clone()
        .addScaledVector(right, (Math.random() * 2 - 1) * w.spread)
        .addScaledVector(up, (Math.random() * 2 - 1) * w.spread)
        .normalize();
      raycaster.set(camPos, dir);
      raycaster.far = 60;
      const hits = raycaster.intersectObjects(targets, false);
      // El francotirador atraviesa hasta `pierce` enemigos
      const pierce = w.pierce || 1;
      const hitEnemies = new Set();
      let lastPoint = null;
      let boomed = false;
      for (const hit of hits) {
        const { enemy, part, pickup } = hit.object.userData;
        if (pickup && pickup.alive && pickup.kind === 'grenade') {
          const boomPos = pickup.root.position.clone();
          const gt = pickup.gtype || 'frag';
          pickup.dispose();
          lastPoint = hit.point;
          detonate(gt, boomPos);
          boomed = true;
          break;
        }
        if (!enemy || hitEnemies.has(enemy)) continue;
        hitEnemies.add(enemy);
        let dmg = w.damage[part] ?? w.damage.head; // 'core': el núcleo del jefe
        if (state.perks.critico && Math.random() < 0.1 * state.perks.critico) dmg *= 2;
        if (enemy.frozen) dmg = Math.round(dmg * 1.5); // congelado: más frágil
        const r = results.get(enemy) || { dmg: 0, head: false, core: false, parts: new Map(), point: hit.point, dir };
        r.dmg += dmg;
        r.core = r.core || part === 'core';
        r.parts.set(hit.object.name, (r.parts.get(hit.object.name) || 0) + dmg);
        r.head = r.head || part === 'head';
        results.set(enemy, r);
        lastPoint = hit.point;
        fx.impact(hit.point, enemy.frozen ? 0xbff0ff : part === 'head' ? 0xff4040 : 0xffd080, 0.22, part === 'head');
        if (hitEnemies.size >= pierce) break;
      }
      if (lastPoint) {
        fx.tracer(muzzlePos, lastPoint, w.scope ? 0xfff2c0 : 0xffe08a, w.scope ? 0.022 : 0.015);
        if (boomed) break;
      } else {
        fx.tracer(muzzlePos, tmpV.copy(camPos).addScaledVector(dir, 25));
        if (dir.y < -0.01) {
          const t = (floorY - camPos.y) / dir.y;
          if (t > 0.5 && t < 40) {
            fx.groundImpact(tmpV2.copy(camPos).addScaledVector(dir, t));
          }
        }
      }
    }

    let anyHead = false;
    for (const [enemy, r] of results) {
      if (!enemy.alive) continue;
      const shielded = enemy.shield > 0;
      const killed = registerHit(enemy, r.dmg, r.head, r.point, r.dir, false, r.core);
      if (!state.coop && !shielded && !killed) {
        if (enemy.react(r.parts, r.dir) === 'arm') {
          fx.blood(r.point, enemy.cfg.blood ?? 0x5a0606, 20, 0.055);
          const sp = toScreen(r.point);
          flashText(sp.x, sp.y - 26, '¡BRAZO!', 'head');
          sfx.claw();
          missions.event('arm');
        }
        if (state.perks.fuego) enemy.burnT = 2;
        if (state.perks.hielo && Math.random() < 0.1 * state.perks.hielo) { enemy.freeze(1.6); sfx.freeze(); }
      }
      anyHead = anyHead || r.head;
    }
    if (results.size) {
      anyHead ? sfx.headshot() : sfx.hit();
      ui.hitmarker.classList.toggle('head', anyHead);
      restartAnim(ui.hitmarker, 'show');
    }
  }

  sfx[w.sound]();
  vibrate(w.pellets > 1 ? 40 : 15);
  fx.showMuzzleFlash(
    leftHand ? weapon.flash2 : weapon.flash,
    w.pellets > 1 || w.scope ? 0.22 : weapon.id === 'subfusil' ? 0.09 : 0.14,
    weapon.id === 'subfusil' ? 0x99d8ff : 0xffffff
  );
  // Iluminar el metal del arma y los guantes con el destello del disparo + acumular calor de cañón
  weaponFlashT = 0.07;
  weaponFlashLight.color.setHex(weapon.id === 'subfusil' ? 0x99d8ff : 0xffaa44);
  weaponFlashLight.intensity = w.pellets > 1 ? 5.5 : 3.8;
  weaponHeat = Math.min(1, weaponHeat + (w.auto ? 0.14 : 0.34));
  fx.shake = Math.max(fx.shake, w.pellets > 1 ? 0.25 : 0.08);
  recoil.kick = Math.min(recoil.kick + w.recoil, 0.25);

  if (weapon.id === 'escopeta') {
    recoil.pumpT = 0.35;
    setTimeout(() => { if (weapon?.id === 'escopeta') ejectShell(right, up, 0xcc2222); }, 220);
  } else if (weapon.id === 'revolver') {
    weapon.slide.rotation.z += Math.PI / 3; // gira el tambor; los casquillos salen al recargar
    recoil.hammerT = 0.14;
  } else if (weapon.id === 'francotirador') {
    recoil.boltT = 0.45;
    setTimeout(() => { if (weapon?.id === 'francotirador') ejectShell(right, up, 0xc9a14a); }, 340);
  } else {
    if (weapon.hammer || weapon.hammer2) recoil.hammerT = 0.1;
    ejectShell(right, up, 0xc9a14a, leftHand);
  }

  restartAnim(ui.crosshair, 'kick', 90);
  if (state.ammo === 0) setTimeout(() => { if (state.ammo === 0 && state.reloading <= 0) startReload(); }, 250);
  updateHUD();
}

function ejectShell(right, up, color, leftHand = false) {
  const port = leftHand ? weapon?.ejectPort2 : weapon?.ejectPort;
  if (!port) return;
  const pos = port.getWorldPosition(new THREE.Vector3());
  const vel = right.clone().multiplyScalar(1.4 + Math.random() * 0.5)
    .addScaledVector(up, 1.1 + Math.random() * 0.4)
    .add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3));
  fx.shell(pos, vel, color, currentFloorY());
}

function hitTargets(includeGrenadePickups = false) {
  const list = [];
  for (const e of state.enemies) if (e.alive && !e.hidden) list.push(...e.hitMeshes);
  if (includeGrenadePickups) {
    for (const p of state.pickups) if (p.alive && p.kind === 'grenade') list.push(p.hitMesh);
  }
  return list;
}

function startReload() {
  if (!weapon || state.reloading > 0 || state.ammo === weapon.stats.mag || state.phase !== 'play' || inDuel()) return;
  setScope(false);
  state.reloading = weapon.stats.reload;
  sfx.reload();
  updateHUD();
}

// ---------------------------------------------------------------- Daño al jugador
const invCam = new THREE.Matrix4();
function showDamageDirection(worldPos) {
  invCam.copy(camera.matrixWorld).invert();
  tmpV.copy(worldPos).applyMatrix4(invCam);
  const ang = Math.atan2(tmpV.x, -tmpV.z);
  ui.dmgDir.style.transform = `rotate(${ang}rad)`;
  restartAnim(ui.dmgDir, 'show');
}

/** Daño al jugador (disparos, golpes, explosiones). */
function damagePlayer(dmg, fromPos) {
  if (state.phase !== 'play' || state.coopDown) return;
  if (state.perks.chaleco) dmg = Math.max(1, Math.round(dmg * Math.pow(0.88, state.perks.chaleco)));
  state.hp = Math.max(0, state.hp - dmg);
  sfx.hurt();
  vibrate(120);
  restartAnim(ui.vignette, 'hit', 60);
  if (fromPos) showDamageDirection(fromPos);
  if (state.hp <= 0 && state.perks.segunda === 1) {
    state.perks.segunda = 2; // usada
    state.hp = Math.round(state.maxHp / 2);
    camera.getWorldPosition(camPos);
    for (const e of state.enemies) e.stun(5);
    fx.explosion(camPos.clone().setY(currentFloorY()), 2.5, currentFloorY(), 'flash');
    restartAnim(ui.healFlash, 'show');
    showBanner('¡SEGUNDA VIDA!', 'Los enemigos quedaron aturdidos', 2200);
    sfx.heal();
  }
  if (state.hp <= 0) gameOver();
  updateHUD();
}

const enemyCtx = {
  playerPos: new THREE.Vector3(),
  dodgeable: false,
  camera,
  fx,
  floorY: 0,
  onAimStart() { sfx.laserCharge(); },
  onWindup(enemy) { (sfx[`windup_${enemy.cfg.model}`] || sfx.growl)(); },
  onFire(enemy, didHit, factor = 1) {
    if (state.phase !== 'play' || state.coopDown) return;
    sfx.enemyShot();
    const from = enemy.gunTip.getWorldPosition(new THREE.Vector3());
    const to = enemyCtx.playerPos.clone();
    to.y -= 0.15;
    if (!didHit) {
      const side = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      to.addScaledVector(side, Math.random() < 0.5 ? -0.6 : 0.6);
    }
    fx.tracer(from, to, enemy.cfg.shotColor ?? 0xff5050, enemy.cfg.shotWidth ?? 0.012);
    if (didHit) damagePlayer(Math.max(1, Math.round(enemy.damage * factor)), enemy.root.position);
    else sfx.whizz();
  },
  onMelee(enemy, didHit) {
    if (state.phase !== 'play' || state.coopDown) return;
    if (didHit) {
      sfx.claw();
      fx.shake = Math.max(fx.shake, enemy.isBoss ? 0.6 : 0.3);
      if (enemy.cfg.drain) {
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + 15);
        enemy._updateHpBar();
        flashText(window.innerWidth / 2, window.innerHeight * 0.62, '¡TE ROBÓ VIDA!', 'head');
      }
      damagePlayer(enemy.damage, enemy.root.position);
    } else {
      sfx.whizz();
    }
  },
  onTeleport(enemy, pos) {
    fx.mist(pos, enemy.cfg.model === 'robot' ? enemy.cfg.emissive : 0x3a0610, enemy.headHeight, 16);
    sfx.teleport();
  },
  onTeleportIn(enemy, pos) {
    fx.mist(pos, enemy.cfg.model === 'robot' ? enemy.cfg.emissive : 0x3a0610, enemy.headHeight, 16);
  },
  teleportPos() {
    const ar = state.mode === 'ar';
    return findSpawnPos(ar ? 1.8 : 3.5, ar ? 3.8 : 7.5, 1.0);
  },
  spawnMinion(type, pos, count) {
    if (state.coop) return; // online: las invocaciones las manda el servidor
    const alive = state.enemies.filter(e => e.alive).length;
    if (alive >= 9) return;
    for (let i = 0; i < count; i++) spawnEnemy(type, false, pos);
  },
  // Mecánicas de los jefes (offline)
  spawnBats(pos, n) { return Array.from({ length: n }, () => spawnEnemy('murcielago', false, pos)); },
  layEggs(boss, n) {
    if (state.enemies.filter(e => e.alive && e.isEgg).length >= 3) return;
    const r = state.mode === 'ar' ? 1.0 : 2.1; // en abanico delante de ella, a la vista
    for (let i = 0; i < n; i++) {
      const a = boss.root.rotation.y + (i - (n - 1) / 2) * 0.85;
      const p = boss.root.position.clone();
      const d = r * (0.85 + Math.random() * 0.3);
      p.x -= Math.sin(a) * d; p.z -= Math.cos(a) * d; p.y = currentFloorY();
      fx.dirt(p, 0.4);
      state.enemies.push(new Egg(scene, p, (at) => { if (state.phase === 'play') spawnEnemy('arana', false, at); }));
    }
    sfx.screech();
  },
  onRoar() { sfx.boss(); sfx.growl(); fx.shake = Math.max(fx.shake, 0.35); },
  onShieldUp() { sfx.laserCharge(); showBanner('¡Escudo activado!', 'Apuntale al núcleo del pecho', 1500); },
  onBossBroken(enemy, text) {
    const c = enemy.centerWorld(new THREE.Vector3());
    const sp = toScreen(c);
    flashText(sp.x, sp.y - 40, text, 'head');
    fx.impact(c, enemy.cfg.emissive, 0.7);
    sfx.explosion();
    vibrate([40, 30, 80]);
    state.score += 100;
    updateHUD();
  },
  onDeathExplode(enemy) {
    // Online, el Tanque explota en todas las pantallas pero solo la de quien lo mató daña a los demás
    // enemigos: si no, ese daño llegaría al servidor una vez por jugador.
    const hurt = !state.coop || !!enemy.killedHere;
    explodeAt(enemy.centerWorld(new THREE.Vector3()), state.mode === 'ar' ? 1.6 : 2.6, 'acid', hurt);
  },
  onRise(enemy) { sfx.growl(); fx.dirt(enemy.root.position, 0.6); },
  onLand(enemy) { fx.groundImpact(enemy.root.position); sfx.land(); },
  onLeap() { sfx.screech(); },
};
function gameOver() {
  setScope(false);
  if (state.coop) { coopGoDown(); return; }
  state.phase = 'over';
  state.triggerHeld = false;
  state.aimingGrenade = false;
  trajPoints.visible = false;
  trajRing.visible = false;
  for (const e of state.enemies) e.hideTelegraph();
  const acc = state.shots ? Math.min(100, Math.round((state.hits / state.shots) * 100)) : 0;
  ui.goTitle.innerHTML = 'GAME <span>OVER</span>';
  ui.goSub.innerHTML = `Llegaste a la oleada <b id="go-wave">${state.wave}</b>`;
  ui.goScore.textContent = state.score;
  ui.goUnit.textContent = 'puntos';
  ui.goSummary.hidden = true;
  ui.rematchBtn.hidden = true;
  ui.goDetail.textContent = `${state.kills} eliminados · ${state.headshots} a la cabeza · ${acc}% de precisión`;
  ui.goStreak.textContent = state.bestStreak >= 2 ? `Mejor racha: ${state.bestStreak} seguidos` : '';
  const got = Object.entries(state.perks).map(([k, n]) => CARDS[k].icon + (n > 1 && CARDS[k].max > 1 ? `×${n}` : ''));
  if (got.length) ui.goStreak.textContent += `${ui.goStreak.textContent ? ' · ' : ''}Cartas: ${got.join(' ')}`;
  ui.goMissions.innerHTML = missionRows();
  ui.goMissions.hidden = false;
  ui.goRank.hidden = true;
  ui.retry.hidden = false;
  ui.backLobbyBtn.hidden = true;
  ui.gameover.hidden = false;
  showBanner('', '', 0);
  vibrate([200, 100, 200]);
}

// ---------------------------------------------------------------- Online contra bots (carrera / horda)
async function startCoopPlay(room) {
  state.coop = room.mode;
  state.coopReady = false;
  state.coopPending = [];
  state.theme = THEMES[room.theme] ? room.theme : 'zombis';
  state.mode = 'camera'; // el inicio llega por la red (sin toque), y WebXR necesita un toque del usuario
  ui.lobby.hidden = true;
  await setupCameraView();
  newGame();
  const now = performance.now();
  state.coopStartAt = now + (room.startInMs ?? 3000);
  state.coopEndAt = room.mode === 'race' ? now + (room.remainingMs ?? room.duration * 1000 + 3000) : 0;
  state.coopLastCount = -1;
  state.coopRaceOver = false;
  ui.statALabel.textContent = room.mode === 'race' ? 'TIEMPO' : 'RESTAN';
  ui.statBLabel.textContent = room.mode === 'race' ? 'PUNTOS' : 'BAJAS';
  ui.retry.hidden = true;
  ui.coopBoard.classList.remove('pvp');
  ui.coopBoard.hidden = false;
  renderCoopBoard(online.room || room);
  updateHUD();
  state.coopReady = true;
  const pending = state.coopPending;
  state.coopPending = [];
  for (const item of pending) {
    if (item.sync) handleBotSync(item.sync);
    else handleBotSpawn(item.bot);
  }
}

function leaveCoopPlay() {
  state.coop = null;
  state.coopReady = false;
  state.coopPending = [];
  state.coopDown = false;
  state.running = false;
  state.phase = 'idle';
  state.mode = 'camera';
  clearEntities();
  if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
  ui.video.classList.remove('on');
  ui.hud.hidden = true;
  ui.gameover.hidden = true;
  ui.coopBoard.hidden = true;
  ui.statALabel.textContent = 'OLEADA';
  ui.statBLabel.textContent = 'PUNTOS';
  arena.visible = true;
  scene.fog = arena.userData.fog;
  shadowCatcher.visible = false;
  showcaseGroup.visible = true;
  selectTheme(state.theme);
  look.stop();
  showBanner('', '', 0);
  resetProjection();
}

function fmtTime(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderCoopBoard(room) {
  if (!room || !state.coop) return;
  const me = online.playerId;
  const mine = room.players.find(p => p.id === me);
  if (mine) {
    state.score = mine.score;
    state.kills = mine.kills;
  }
  const players = [...room.players].sort((a, b) => (b.score - a.score) || (b.kills - a.kills));
  let head;
  if (room.mode === 'horde') {
    const pct = Math.round(100 * (1 - (room.remaining ?? 0) / (room.hordeSize || 1)));
    head = `<div>HORDA · ${THEMES[room.theme]?.name || ''}</div><div class="big">${room.remaining ?? 0}</div>
      <div class="bar"><i style="width:${pct}%"></i></div>`;
    ui.wave.textContent = room.remaining ?? 0;
  } else {
    head = `<div>CARRERA · ${THEMES[room.theme]?.name || ''}</div><div class="big" id="coop-timer">${fmtTime((state.coopEndAt - performance.now()) / 1000)}</div>`;
  }
  // Hasta 10 jugadores: los primeros, vos y cuántos más hay (en un celular acostado no entran todos)
  const shown = players.length <= 6 ? players : players.filter((p, i) => i < 5 || p.id === me);
  const rows = shown.map(p =>
    `<li class="${p.id === me ? 'me' : ''}${p.down ? ' down' : ''}"><span>${esc(p.name)}</span><b>${room.mode === 'race' ? p.score : p.kills}</b></li>`
  ).join('') + (shown.length < players.length ? `<li><span>y ${players.length - shown.length} más</span></li>` : '');
  ui.coopBoard.innerHTML = `${head}<ol>${rows}</ol>`;
}

function handleCoopUpdate(msg) {
  if (!state.coop) return;
  const mine = msg.by === online.playerId;
  const enemy = netEnemies.get(msg.eid) || null;
  netEnemies.delete(msg.eid);
  if (!state.coopReady) {
    state.coopPending = state.coopPending.filter(it => it.bot?.id !== msg.eid);
    for (const it of state.coopPending) if (it.sync) it.sync = it.sync.filter(b => b.id !== msg.eid);
  }
  // Lo mató otro, o en esta pantalla todavía no había muerto
  if (enemy?.alive) enemy.netKill(msg.head);
  if (mine) creditKill(enemy, msg.head, msg.boom, msg.pts, msg.streak);
  else {
    const name = ENEMY_TYPES[msg.enemy]?.name || msg.enemy;
    addKillFeed(`${msg.byName} → ${name}${msg.head ? ' (CABEZA)' : ''}`, msg.head);
  }
  renderCoopBoard(msg.room);
  updateHUD();
}

/** El servidor hizo aparecer un enemigo compartido. Cada celular lo ubica en su propio espacio. */
function handleBotSpawn(bot) {
  if (!state.coop || !bot) return;
  if (!state.coopReady) { state.coopPending.push({ bot }); return; }
  if (netEnemies.has(bot.id)) return;
  const near = bot.near != null ? netEnemies.get(bot.near) : null;
  state.wave = bot.w || 1;
  const enemy = spawnEnemy(bot.type, false, near?.alive ? near.root.position : null);
  enemy.netId = bot.id;
  netEnemies.set(bot.id, enemy);
  if (bot.downed) enemy.netDown();
  else if (bot.hp != null) enemy.netSetHp(bot.hp);
}

/** Lista completa del servidor (al entrar a mitad de partida o al reconectar). */
function handleBotSync(bots) {
  if (!state.coop) return;
  if (!state.coopReady) { state.coopPending.push({ sync: bots }); return; }
  const ids = new Set(bots.map(b => b.id));
  for (const [id, enemy] of netEnemies) {
    if (ids.has(id)) continue;
    netEnemies.delete(id);
    enemy.netKill(false); // murió mientras no estabas conectado
  }
  for (const bot of bots) {
    const enemy = netEnemies.get(bot.id);
    if (!enemy) handleBotSpawn(bot);
    else if (bot.downed) enemy.netDown();
    else enemy.netSetHp(bot.hp);
  }
}

function handleCoopDown(msg) {
  if (!state.coop) return;
  renderCoopBoard(msg.room);
  if (msg.playerId !== online.playerId) addKillFeed(`${msg.name} cayó`, true);
}

function coopGoDown() {
  if (state.coopDown) return;
  state.coopDown = true;
  state.coopRespawnT = state.coop === 'race' ? 3 : 8;
  state.triggerHeld = false;
  state.aimingGrenade = false;
  trajPoints.visible = false;
  trajRing.visible = false;
  online.sendDown();
  for (const e of state.enemies) {
    if (!e.alive) continue;
    e.hideTelegraph();
    if (!e.downed && e.state !== 'spawn' && e.state !== 'dead') e.setState('cooldown', state.coopRespawnT + 1.5);
  }
  showBanner('CAÍSTE', state.coop === 'race' ? 'Volvés en 3 s (−100 puntos)' : 'Volvés en 8 s si tu equipo aguanta', 0);
  vibrate([200, 100, 200]);
}

function coopTick(dt) {
  const now = performance.now();
  // Cuenta regresiva inicial
  if (now < state.coopStartAt) {
    const c = Math.ceil((state.coopStartAt - now) / 1000);
    if (c !== state.coopLastCount) {
      state.coopLastCount = c;
      showBanner(String(c), state.coop === 'race' ? '¡Quien mate más gana!' : '¡Entre todos contra la horda!', 0);
      sfx.wave();
    }
  } else if (state.coopLastCount > 0) {
    state.coopLastCount = 0;
    showBanner('¡YA!', '', 900);
  }

  if (state.coop === 'race') {
    const left = (state.coopEndAt - now) / 1000;
    const txt = fmtTime(Math.min(left, (state.coopEndAt - state.coopStartAt) / 1000));
    if (ui.wave.textContent !== txt) {
      ui.wave.textContent = txt;
      const t = document.getElementById('coop-timer');
      if (t) { t.textContent = txt; t.classList.toggle('warn', left <= 10); }
    }
    if (left <= 0 && !state.coopRaceOver) {
      state.coopRaceOver = true;
      showBanner('¡TIEMPO!', 'Esperando resultados…', 0);
      for (const e of state.enemies) e.hideTelegraph();
    }
  }

  if (state.coopDown) {
    state.coopRespawnT -= dt;
    if (state.coopRespawnT <= 0) {
      state.coopDown = false;
      state.hp = 100;
      online.sendUp();
      showBanner('¡DE VUELTA!', '', 1200);
      updateHUD();
    }
  }
}

function handleCoopGameOver(msg) {
  state.phase = 'over';
  state.triggerHeld = false;
  state.coopDown = false;
  for (const e of state.enemies) e.hideTelegraph();
  const room = msg.room;
  const me = room?.players?.find(p => p.id === online.playerId);
  if (room?.mode === 'race') {
    ui.goTitle.innerHTML = 'FIN DE LA <span>CARRERA</span>';
    ui.goSub.innerHTML = msg.winner ? `Ganador: <b>${esc(msg.winner)}</b>` : '';
  } else if (msg.result === 'victory') {
    ui.goTitle.innerHTML = '¡HORDA <span>DERROTADA</span>!';
    ui.goSub.innerHTML = `Eliminaron <b>${room?.totalKills ?? 0}</b> enemigos entre todos`;
  } else {
    ui.goTitle.innerHTML = 'LA HORDA <span>GANÓ</span>';
    ui.goSub.innerHTML = `Eliminaron <b>${room?.totalKills ?? 0}</b> de ${room?.hordeSize ?? '?'}`;
  }
  ui.goScore.textContent = me?.score ?? state.score;
  ui.goUnit.textContent = 'puntos';
  ui.goSummary.hidden = true;
  ui.goDetail.textContent = `${me?.kills ?? state.kills} bajas · ${state.headshots} a la cabeza · ${me?.deaths ?? 0} caídas`;
  ui.goRank.innerHTML = (msg.ranking || []).map((r, i) =>
    `<li class="${r.id === online.playerId ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><span>${r.score} pts · ${r.kills}</span></li>`
  ).join('');
  ui.goRank.hidden = !(msg.ranking || []).length;
  ui.retry.hidden = true;
  updateRematchUI(room);
  ui.gameover.hidden = false;
  showBanner('', '', 0);
}
// ---------------------------------------------------------------- HUD
function updateHUD() {
  const meOnline = state.mode === 'online' ? online.room?.players?.find(p => p.id === online.playerId) : null;
  const maxHp = meOnline?.maxHp || state.maxHp;
  ui.hpValue.textContent = state.hp;
  ui.hpFill.style.width = Math.min(100, (state.hp / maxHp) * 100) + '%';
  ui.hpFill.classList.toggle('low', state.hp <= 30);
  document.body.classList.toggle('low-hp', state.running && state.phase === 'play' && state.hp > 0 && state.hp <= 30);

  if (state.coop) {
    ui.score.textContent = state.coop === 'race' ? state.score : state.kills;
  } else if (state.mode !== 'online') {
    ui.wave.textContent = Math.max(1, state.wave);
    ui.score.textContent = state.score;
  }
  ui.ammo.textContent = state.reloading > 0 ? '…' : state.ammo;
  ui.ammo.parentElement.parentElement.classList.toggle('empty', state.ammo === 0);
  weapon?.ammoDisplay?.update(state.ammo, weapon.stats.mag, state.reloading > 0);

  const pips = ui.ammoPips.children;
  const perPip = weapon ? Math.max(1, weapon.stats.mag / pips.length) : 1;
  for (let i = 0; i < pips.length; i++) {
    pips[i].classList.toggle('spent', i * perPip >= state.ammo);
  }

  renderGrenadeHUD();
}
let bannerTimer = null;
function showBanner(title, sub = '', ms = 2000, isBoss = false) {
  ui.banner.innerHTML = title ? `${title}${sub ? `<small>${sub}</small>` : ''}` : '';
  ui.banner.classList.toggle('show', !!title);
  ui.banner.classList.toggle('boss', !!isBoss);
  clearTimeout(bannerTimer);
  if (title && ms > 0) bannerTimer = setTimeout(() => ui.banner.classList.remove('show'), ms);
}

// Animaciones del HUD con Web Animations: no fuerzan recálculo de layout (antes se usaba
// void el.offsetWidth en cada disparo, que en celulares provoca tirones).
const ANIM = {
  hit: [[{ opacity: 1, transform: 'scale(1.3)' }, { opacity: 0, transform: 'scale(1)' }], { duration: 250, easing: 'ease-out' }],
  vignette: [[{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }],
  dmgDir: [[{ opacity: 1 }, { opacity: 0 }], { duration: 800, easing: 'ease-out' }],
  heal: [[{ opacity: 1 }, { opacity: 0 }], { duration: 550, easing: 'ease-out' }],
  streak: [[
    { opacity: 0, transform: 'translateX(-50%) scale(0.6)' },
    { opacity: 1, transform: 'translateX(-50%) scale(1.15)', offset: 0.18 },
    { opacity: 1, transform: 'translateX(-50%) scale(1)', offset: 0.75 },
    { opacity: 0, transform: 'translateX(-50%) translateY(-10px) scale(0.95)' },
  ], { duration: 1100, easing: 'ease-out' }],
  float: [[
    { transform: 'translate(-50%, -50%)', opacity: 1 },
    { transform: 'translate(-50%, -150%)', opacity: 0 },
  ], { duration: 800, easing: 'ease-out' }],
};

function playAnim(el, [keyframes, opts]) {
  if (el.animate) return el.animate(keyframes, opts);
  return null;
}

let kickTimer = 0;
function restartAnim(el, cls) {
  if (el === ui.crosshair) {
    el.classList.add('kick');
    clearTimeout(kickTimer);
    kickTimer = setTimeout(() => el.classList.remove('kick'), 90);
    return;
  }
  const key = el === ui.hitmarker ? 'hit' : el === ui.vignette ? 'vignette' : el === ui.dmgDir ? 'dmgDir'
    : el === ui.healFlash ? 'heal' : el === ui.streak ? 'streak' : null;
  if (key && el.animate) { playAnim(el, ANIM[key]); return; }
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
// Textos flotantes reciclados (sin crear nodos en cada impacto)
const floaterPool = [];
let floaterNext = 0;
for (let i = 0; i < 14; i++) {
  const d = document.createElement('div');
  d.className = 'floater';
  ui.floaters.append(d);
  floaterPool.push(d);
}
function flashText(x, y, text, cls = '') {
  const d = floaterPool[floaterNext];
  floaterNext = (floaterNext + 1) % floaterPool.length;
  d.className = 'floater ' + cls;
  d.textContent = text;
  d.style.left = x + 'px';
  d.style.top = y + 'px';
  d.style.display = 'block';
  const a = playAnim(d, ANIM.float);
  if (a) a.onfinish = () => { d.style.display = 'none'; };
  else setTimeout(() => { d.style.display = 'none'; }, 800);
}
function toScreen(p) {
  const v = p.clone().project(camera);
  return { x: (v.x + 1) / 2 * window.innerWidth, y: (1 - v.y) / 2 * window.innerHeight };
}

const indicatorPool = [];
function updateIndicators() {
  const alive = state.phase === 'play' ? state.enemies.filter(e => e.alive && !e.hidden) : [];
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
    tmpV.copy(e.root.position); tmpV.y += e.headHeight * 0.6;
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
    el.classList.toggle('aiming', e.telegraphing);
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

// Granada: mantener y soltar tira hacia adelante; arrastrar el ícono la tira donde lo soltás.
// Usa su propio dedo (pointer capture), así se puede seguir disparando con el otro.
let gDrag = null;
ui.grenadeBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  initAudio();
  if (gDrag) return;
  if (!canThrowGrenade()) { sfx.empty(); return; }
  gDrag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dragging: false };
  try { ui.grenadeBtn.setPointerCapture(e.pointerId); } catch { /* noop */ }
  startAimGrenade();
});
ui.grenadeBtn.addEventListener('pointermove', (e) => {
  if (!gDrag || e.pointerId !== gDrag.id) return;
  if (!gDrag.dragging && Math.hypot(e.clientX - gDrag.x0, e.clientY - gDrag.y0) > 22) {
    gDrag.dragging = true;
    ui.grenadeGhost.classList.add('on');
  }
  if (gDrag.dragging) {
    ui.grenadeGhost.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    state.grenadeTarget = screenToFloor(e.clientX, e.clientY);
  }
});
ui.grenadeBtn.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  if (!gDrag || e.pointerId !== gDrag.id) return;
  const drag = gDrag;
  gDrag = null;
  if (!state.aimingGrenade) return;
  if (drag.dragging) {
    const r = ui.grenadeBtn.getBoundingClientRect();
    const backOnButton = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (backOnButton) { cancelAimGrenade(); return; } // soltarla sobre el botón cancela
    throwGrenade(screenToFloor(e.clientX, e.clientY));
  } else {
    throwGrenade();
  }
});
ui.grenadeBtn.addEventListener('pointercancel', () => {
  gDrag = null;
  cancelAimGrenade();
});

ui.swap.addEventListener('pointerdown', (e) => { e.stopPropagation(); initAudio(); swapWeapon(); });
ui.scopeBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); initAudio(); setScope(!state.scoped); });

ui.reload.addEventListener('click', () => startReload());
ui.exit.addEventListener('click', () => exitToMenu());
ui.retry.addEventListener('click', () => newGame());
ui.backMenu.addEventListener('click', () => exitToMenu());
ui.duelBtn.addEventListener('click', () => {
  if (!inDuel() || look.hasGyro || online.room.duelPhase !== 'holster') return;
  state.duelManualReady = !state.duelManualReady;
});

ui.rescanBtn.addEventListener('click', () => {
  const lock = poseDetector.rival;
  if (state.mode !== 'online' || !lock.required) return;
  state.triggerHeld = false;
  if (lock.ids.length === 1) lock.reset(lock.ids);
  state.scanTarget = lock.pending[0] ?? lock.ids[0];
  updateScanUI();
});

// Recarga agitando el celular (sacudida firme con 1.2 s de enfriamiento)
let lastAcc = null;
let lastShakeReload = 0;
window.addEventListener('devicemotion', (e) => {
  if (state.phase !== 'play' || !weapon || state.reloading > 0 || state.ammo >= weapon.stats.mag || inDuel()) return;
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  if (lastAcc) {
    const delta = Math.hypot(a.x - lastAcc.x, a.y - lastAcc.y, a.z - lastAcc.z);
    const now = performance.now();
    if (delta > 16 && now - lastShakeReload > 1200) {
      lastShakeReload = now;
      vibrate(35);
      startReload();
    }
  }
  lastAcc = { x: a.x, y: a.y, z: a.z };
});

let downAt = 0;
renderer.domElement.addEventListener('pointerdown', () => { downAt = performance.now(); });
renderer.domElement.addEventListener('pointerup', () => {
  if (state.mode !== 'camera' && state.mode !== 'online') return;
  if (look.moved < 8 && performance.now() - downAt < 350) tryFire();
});

window.addEventListener('keydown', (e) => {
  if (ui.hud.hidden) return;
  if (state.phase === 'cards') { chooseCard(['Digit1', 'Digit2', 'Digit3'].indexOf(e.code)); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!state.triggerHeld) { state.triggerHeld = true; tryFire(); } }
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyG' && !e.repeat) startAimGrenade();
  if (e.code === 'KeyQ' && !e.repeat) swapWeapon();
  if (e.code === 'KeyE' && !e.repeat) setScope(!state.scoped);
  const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
  if (n >= 0 && state.gInv[GRENADE_ORDER[n]] > 0) selectGrenade(GRENADE_ORDER[n]);
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') state.triggerHeld = false;
  if (e.code === 'KeyG' && state.aimingGrenade) throwGrenade();
});

function exitToMenu() {
  setScope(false);
  hideKillcam();
  stopDuelFinish();
  document.body.classList.remove('duel');
  exitSpectate();
  streamHub.closeAll();
  state.running = false;
  state.phase = 'idle';
  state.triggerHeld = false;
  state.perks = {};
  state.maxHp = 100;
  ui.cards.hidden = true;
  ui.goMissions.hidden = true;
  renderMissions();
  renderSkinList();
  if (state.mode === 'online' || online.ws) online.disconnect();
  state.mode = 'camera';
  state.scanTarget = null;
  state.roundOver = false;
  poseDetector.rival.reset();
  updateScanUI();
  updateDuelUI();
  updateShieldUI();
  ui.rematchBtn.hidden = true;
  ui.goSummary.hidden = true;
  state.coop = null;
  state.coopDown = false;
  ui.coopBoard.hidden = true;
  ui.goRank.hidden = true;
  clearEntities();
  if (xrSession) { const s = xrSession; xrSession = null; s.end().catch(() => {}); }
  if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
  ui.video.classList.remove('on');
  ui.noCamBg.hidden = true;
  ui.grenadeBtn.hidden = false;
  ui.retry.hidden = false;
  ui.backLobbyBtn.hidden = true;
  ui.statALabel.textContent = 'OLEADA';
  ui.statBLabel.textContent = 'PUNTOS';
  poseCtx.clearRect(0, 0, ui.poseOverlay.width, ui.poseOverlay.height);
  arena.visible = true;
  scene.fog = arena.userData.fog;
  shadowCatcher.visible = false;
  showcaseGroup.visible = true;
  selectTheme(state.theme);
  look.stop();
  showBanner('', '', 0);
  ui.gameover.hidden = true;
  ui.lobby.hidden = true;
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
  fx.setScale(window.innerHeight * renderer.getPixelRatio());
  if (weapon) layoutWeapon();
});

// ---------------------------------------------------------------- Bucle principal
let onTargetCheck = 0;
let gazeAccDt = 0;
const prevCamPos = new THREE.Vector3();

function loop(time, frame) {
  const cpuStart = performance.now();
  let dt = Math.min(clock.getDelta(), 0.05);
  if (state.slowT > 0) { state.slowT -= dt; dt *= 0.25; }
  const tSec = time * 0.001;

  if (state.phase === 'idle' && !renderer.xr.isPresenting) {
    const orbitAng = Math.sin(tSec * 0.25) * 0.55;
    camera.position.set(Math.sin(orbitAng) * 4.2, 1.5, Math.cos(orbitAng) * 4.2);
    camera.lookAt(0, 1.05, 0);
    for (const b of showcaseBots) b.idle(dt, tSec);
  } else if (renderer.xr.isPresenting) {
    renderer.xr.updateCamera(camera);
    handleHitTest(frame);
  } else {
    look.update();
    if (fx.shake > 0.001) {
      camera.rotateX((Math.random() - 0.5) * 0.04 * fx.shake);
      camera.rotateY((Math.random() - 0.5) * 0.04 * fx.shake);
    }
  }
  camera.updateMatrixWorld(true);

  // Sol sigue la posición de la cámara y la dirección de la luz real medida por la cámara
  camera.getWorldPosition(camPos);
  const fY = currentFloorY();
  sun.target.position.set(camPos.x, fY, camPos.z);
  sun.position.set(camPos.x + sunOffset.x, fY + sunOffset.y, camPos.z + sunOffset.z);

  if (state.running) {
    enemyCtx.playerPos.copy(camPos);
    enemyCtx.dodgeable = state.mode === 'ar';
    enemyCtx.floorY = fY;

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
      if (state.coop) coopTick(dt);
      if (state.cooldown > 0) state.cooldown -= dt;
      if (state.swapLock > 0) state.swapLock -= dt;
      updateHolsterReload();
      updateStatusOverlays(dt);
      updateFireZones(dt);
      updatePerkEffects(dt);
      if (state.reloading > 0) {
        state.reloading -= dt;
        if (state.reloading <= 0) { state.ammo = weapon.stats.mag; updateHUD(); }
      }
      if (state.triggerHeld && weapon?.stats.auto) tryFire();

      if (state.mode === 'online') {
        poseDetector.update(ui.video, time);
        if (ui.poseOverlay.width !== window.innerWidth || ui.poseOverlay.height !== window.innerHeight) {
          ui.poseOverlay.width = window.innerWidth;
          ui.poseOverlay.height = window.innerHeight;
        }
        const crossState = poseDetector.checkCrosshair(ui.video);
        const room = online.room;
        const me = room?.players?.find(p => p.id === online.playerId);
        const rival = room?.players?.find(p =>
          p.id !== online.playerId && p.alive &&
          (room.mode !== 'teams' || p.team !== me?.team) &&
          (room.mode !== 'infection' || p.role !== me?.role)
        ) || null;
        const infoOf = (id) => {
          const p = id ? playerById(id) : rival;
          return p && { ...p, shield: shieldLeft(p) > 0, crown: p.id === room.leaderId };
        };
        poseDetector.drawOverlay(poseCtx, ui.video, ui.poseOverlay.width, ui.poseOverlay.height, infoOf, crossState, needsRivalScan());
        ui.crosshair.classList.toggle('on-target', crossState.hit || (needsRivalScan() && !!crossState.bystander));
        updateScanUI();

        updateShieldUI();
        updateDuelReady();
        updateDuelUI();
        // Infección: actualizar contador de 90 s
        if (room?.mode === 'infection' && state.infectionEndAt) {
          const el = document.getElementById('coop-timer');
          if (el) {
            const sec = Math.max(0, (state.infectionEndAt - performance.now()) / 1000);
            el.textContent = fmtTime(sec);
            el.classList.toggle('warn', sec <= 15);
          }
        }
      } else {
        updateWaves(dt);

        // Racha
        if (state.streakTimer > 0) {
          state.streakTimer -= dt;
          if (state.streakTimer <= 0) { state.streak = 0; state.mult = 1; }
        }

        // Latido con vida baja
        if (state.hp > 0 && state.hp <= 30) {
          heartbeatTimer -= dt;
          if (heartbeatTimer <= 0) { sfx.heartbeat(); heartbeatTimer = 0.9; }
        }

        // Mira sobre enemigo o pickup (mirar para agarrar)
        onTargetCheck += dt;
        gazeAccDt += dt;
        if (onTargetCheck > 0.08) {
          const stepDt = gazeAccDt;
          onTargetCheck = 0;
          gazeAccDt = 0;
          camera.getWorldDirection(camDir);
          raycaster.set(camPos, camDir);
          raycaster.far = 60;
          ui.crosshair.classList.toggle('on-target', raycaster.intersectObjects(hitTargets(false), false).length > 0);

          const pickupMeshes = state.pickups.filter(p => p.alive).map(p => p.hitMesh);
          const pHit = pickupMeshes.length ? raycaster.intersectObjects(pickupMeshes, false)[0] : null;
          if (pHit && pHit.object.userData.pickup) {
            const target = pHit.object.userData.pickup;
            if (state.gaze.target === target) {
              state.gaze.t += stepDt;
            } else {
              state.gaze.target = target;
              state.gaze.t = stepDt;
            }
            const prog = Math.min(1, state.gaze.t / 0.6);
            ui.gazeRing.style.setProperty('--p', prog.toFixed(3));
            ui.gazeRing.classList.add('show');
            if (state.gaze.t >= 0.6) {
              collectPickup(target);
              state.gaze = { target: null, t: 0 };
              ui.gazeRing.classList.remove('show');
            }
          } else {
            state.gaze = { target: null, t: 0 };
            ui.gazeRing.classList.remove('show');
          }
        }

        // En AR se agarran pickups al caminar encima
        if (state.mode === 'ar') {
          for (const p of state.pickups) {
            if (p.alive && Math.hypot(p.root.position.x - camPos.x, p.root.position.z - camPos.z) < 0.8) {
              collectPickup(p);
            }
          }
        }

        updateGrenadeTrajectory();
      }
    }

    for (const e of state.enemies) {
      if ((state.phase === 'over' || state.coopRaceOver) && e.alive) continue;
      e.update(dt, enemyCtx);
    }
    state.enemies = state.enemies.filter(e => !e.removed);

    if (state.phase === 'cards') for (const p of state.pickups) p.life += dt; // no vencen mientras elegís
    for (const p of state.pickups) p.update(dt, camPos);
    state.pickups = state.pickups.filter(p => !p.removed);

    for (const g of state.grenadesLive) g.update(dt);
    state.grenadesLive = state.grenadesLive.filter(g => !g.removed);

    updateIndicators();
  }

  // Retroceso, balanceo (sway), corredera y recarga del arma
  if (weapon) {
    recoil.kick *= Math.pow(0.0005, dt);
    const reloadT = state.reloading > 0 ? 1 : 0;
    recoil.reloadDip += (reloadT - recoil.reloadDip) * Math.min(1, dt * 10);

    const curYaw = cameraYaw();
    const curPitch = camera.rotation.x;
    let dYaw = curYaw - recoil.prevYaw;
    dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
    const dPitch = curPitch - recoil.prevPitch;
    recoil.prevYaw = curYaw;
    recoil.prevPitch = curPitch;

    const kSway = Math.min(1, dt * 10);
    recoil.swayX += (THREE.MathUtils.clamp(-dYaw * 0.4, -0.02, 0.02) - recoil.swayX) * kSway;
    recoil.swayY += (THREE.MathUtils.clamp(-dPitch * 0.4, -0.02, 0.02) - recoil.swayY) * kSway;

    const moveSpeed = prevCamPos.distanceTo(camPos) / Math.max(dt, 0.001);
    const walkBob = state.mode === 'ar' ? Math.sin(tSec * 10) * Math.min(0.012, moveSpeed * 0.005) : 0;
    const bob = Math.sin(time * 0.002) * 0.003 + walkBob;

    const xrShakeX = renderer.xr.isPresenting ? (Math.random() - 0.5) * 0.02 * fx.shake : 0;
    const xrShakeY = renderer.xr.isPresenting ? (Math.random() - 0.5) * 0.02 * fx.shake : 0;

    weapon.group.position.set(
      recoil.swayX + xrShakeX + recoil.reloadDip * 0.03,
      bob - recoil.reloadDip * 0.13 + recoil.swayY + xrShakeY,
      recoil.kick * 0.6 + recoil.reloadDip * 0.04
    );
    weapon.group.rotation.set(
      recoil.kick * 2.2 - recoil.reloadDip * 0.55,
      recoil.swayX * 1.2 + recoil.reloadDip * 0.25,
      recoil.reloadDip * 0.58 - recoil.swayX * 1.5
    );

    if (weapon.slide && weapon.id !== 'revolver') {
      const kickR = weapon.stats.dual ? (weapon.alt ? 0.3 : 1) : 1;
      weapon.slide.position.z = weapon.slideBaseZ + recoil.kick * 0.25 * kickR;
      if (weapon.slide2) weapon.slide2.position.z = weapon.slideBaseZ + recoil.kick * 0.25 * (weapon.alt ? 1 : 0.3);
    }
    if (weapon.bolt) {
      if (weapon.id === 'francotirador') {
        if (recoil.boltT > 0) {
          recoil.boltT = Math.max(0, recoil.boltT - dt);
          const bp = 1 - recoil.boltT / 0.45;
          const lift = Math.sin(bp * Math.PI);
          const pull = bp > 0.2 && bp < 0.85 ? Math.sin(((bp - 0.2) / 0.65) * Math.PI) : 0;
          weapon.bolt.rotation.z = -lift * 0.9;
          weapon.bolt.position.z = weapon.boltBaseZ + pull * 0.055;
        } else {
          weapon.bolt.rotation.z = 0;
          weapon.bolt.position.z = weapon.boltBaseZ;
        }
      } else {
        weapon.bolt.position.z = weapon.boltBaseZ + recoil.kick * 0.28;
      }
    }
    if (recoil.hammerT > 0) {
      recoil.hammerT = Math.max(0, recoil.hammerT - dt);
      const hRot = -0.5 - Math.sin((1 - recoil.hammerT / 0.14) * Math.PI) * 0.5;
      if (weapon.hammer) weapon.hammer.rotation.x = hRot;
      if (weapon.hammer2) weapon.hammer2.rotation.x = hRot;
    } else {
      if (weapon.hammer) weapon.hammer.rotation.x = -0.5;
      if (weapon.hammer2) weapon.hammer2.rotation.x = -0.5;
    }
    if (weapon.pump && recoil.pumpT > 0) {
      recoil.pumpT = Math.max(0, recoil.pumpT - dt);
      const pPhase = Math.sin((1 - recoil.pumpT / 0.35) * Math.PI);
      weapon.pump.position.z = weapon.pumpBaseZ + pPhase * 0.065;
    }

    fx.updateMuzzleFlash(weapon.flash, dt);
    if (weapon.flash2) fx.updateMuzzleFlash(weapon.flash2, dt);

    // Enfriamiento del destello sobre el arma/guantes y humo caliente saliendo del cañón
    if (weaponFlashT > 0) {
      weaponFlashT = Math.max(0, weaponFlashT - dt);
      const k = weaponFlashT / 0.07;
      weaponFlashLight.intensity = 0.5 + 3.5 * k;
      if (weaponFlashT === 0) weaponFlashLight.color.setHex(0xffffff);
    }
    if (weaponHeat > 0) {
      weaponHeat = Math.max(0, weaponHeat - dt * 0.22);
      if (weaponHeat > 0.35 && !state.scoped && Math.random() < dt * (4 + weaponHeat * 9)) {
        weapon.muzzle.getWorldPosition(tmpV);
        fx.barrelSmoke(tmpV);
      }
    }
  }
  prevCamPos.copy(camPos);
  fx.update(dt);

  updateLightEstimate(dt);
  bloom.render(scene, camera);
  updatePerf(time, performance.now() - cpuStart);
}

// ---------------------------------------------------------------- Iluminación según la cámara real
// Cada medio segundo se mide el color y brillo promedio del video y se ajustan las luces,
// así los enemigos quedan iluminados parecido al lugar real (más oscuros de noche, cálidos con luz amarilla…).
const lightProbe = { canvas: null, ctx: null, t: 0, target: null };
const baseLights = { hemi: 0.6, sun: 2.5, env: 0.9 };
const sunOffset = new THREE.Vector3(4, 10, 3);
const sunTargetOffset = new THREE.Vector3(4, 10, 3);
function updateLightEstimate(dt) {
  const videoOn = ui.video.classList.contains('on') && ui.video.readyState >= 2 && !renderer.xr.isPresenting;
  // Reflejos del lugar real: recalcularlos frena la GPU, así que es solo de la calidad Ultra
  envProbe.update(dt, ui.video, scene, videoOn && bloom.enabled);
  let tHemi = baseLights.hemi, tSun = baseLights.sun, tEnv = baseLights.env;
  let tColor = null;
  sunTargetOffset.set(4, 10, 3);
  if (videoOn) {
    lightProbe.t -= dt;
    if (lightProbe.t <= 0) {
      lightProbe.t = 0.5;
      try {
        if (!lightProbe.canvas) {
          lightProbe.canvas = document.createElement('canvas');
          lightProbe.canvas.width = 16; lightProbe.canvas.height = 9;
          lightProbe.ctx = lightProbe.canvas.getContext('2d', { willReadFrequently: true });
        }
        lightProbe.ctx.drawImage(ui.video, 0, 0, 16, 9);
        const d = lightProbe.ctx.getImageData(0, 0, 16, 9).data;
        let r = 0, g = 0, b = 0;
        let lLum = 0, rLum = 0, tLum = 0, bLum = 0;
        for (let y = 0; y < 9; y++) {
          for (let x = 0; x < 16; x++) {
            const idx = (y * 16 + x) * 4;
            const pr = d[idx] / 255, pg = d[idx + 1] / 255, pb = d[idx + 2] / 255;
            const lumPx = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
            r += pr; g += pg; b += pb;
            if (x < 8) lLum += lumPx; else rLum += lumPx;
            if (y < 5) tLum += lumPx; else bLum += lumPx;
          }
        }
        const n = 16 * 9;
        r /= n; g /= n; b /= n;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lLum /= 72; rLum /= 72; tLum /= 80; bLum /= 64;
        lightProbe.target = { r, g, b, lum, dx: rLum - lLum, dy: tLum - bLum };
      } catch { lightProbe.target = null; }
    }
    const L = lightProbe.target;
    if (L) {
      const k = THREE.MathUtils.clamp(L.lum / 0.45, 0.25, 1.4);
      tHemi = 0.35 + 0.55 * k;
      tSun = 0.9 + 1.8 * k;
      tEnv = 0.45 + 0.6 * k;
      const m = Math.max(L.r, L.g, L.b, 0.01);
      tColor = new THREE.Color(0.55 + 0.45 * L.r / m, 0.55 + 0.45 * L.g / m, 0.55 + 0.45 * L.b / m);
      // Orientar el sol hacia el lado más luminoso de la cámara (ventana / foco real)
      const camY = cameraYaw();
      const sideX = THREE.MathUtils.clamp(L.dx * 16, -7, 7);
      const fwdZ = 3.5;
      sunTargetOffset.set(
        sideX * Math.cos(camY) + fwdZ * Math.sin(camY),
        THREE.MathUtils.clamp(9.5 + L.dy * 6, 6.5, 13),
        -sideX * Math.sin(camY) + fwdZ * Math.cos(camY)
      );
    }
  }
  const a = Math.min(1, dt * 2);
  hemi.intensity += (tHemi - hemi.intensity) * a;
  sun.intensity += (tSun - sun.intensity) * a;
  scene.environmentIntensity += (tEnv - scene.environmentIntensity) * a;
  sunOffset.lerp(sunTargetOffset, a);
  if (tColor) { hemi.color.lerp(tColor, a); sun.color.lerp(tColor, a * 0.5); }
  else { hemi.color.lerp(WHITE, a); sun.color.lerp(WHITE, a); }
}
const WHITE = new THREE.Color(1, 1, 1);

// ---------------------------------------------------------------- Calidad automática e indicador de FPS
// Si el celular no llega a ~45 fps se recorta de a un nivel (js/perf.js); si después sobra, vuelve a subir.
// El nivel queda guardado para que la próxima partida ya arranque bien.
const MAX_PR = Math.min(window.devicePixelRatio, 2);
let levels = qualityLevels(state.quality === 'ultra', MAX_PR);
const autoQ = new AutoQuality(levels.length, +localStorage.getItem('ga_auto_level') || 0);
const fpsMeter = new FpsMeter(ui.fpsMeter);
let lastFrameT = 0;

function applyQualityLevel() {
  const L = levels[autoQ.level];
  bloom.enabled = L.ultra;
  // Apagar castShadow recompilaría todos los shaders en plena partida; así solo se deja de dibujar la sombra
  sun.shadow.intensity = L.shadows ? 1 : 0;
  sun.shadow.autoUpdate = L.shadows;
  fx.setDensity(L.particles);
  if (!renderer.xr.isPresenting && renderer.getPixelRatio() !== L.pr) {
    renderer.setPixelRatio(L.pr);
    fx.setScale(window.innerHeight * L.pr);
  }
}

/** Al elegir Normal o Ultra a mano se empieza otra vez desde la calidad completa. */
function resetAutoQuality() {
  levels = qualityLevels(state.quality === 'ultra', MAX_PR);
  autoQ.reset(levels.length);
  localStorage.removeItem('ga_auto_level');
  applyQualityLevel();
}

function updatePerf(time, cpuMs) {
  const sec = (time - lastFrameT) / 1000;
  lastFrameT = time;
  if (!(sec > 0)) return;
  if (state.phase !== 'play') autoQ.pause();
  else if (autoQ.frame(sec)) {
    applyQualityLevel();
    localStorage.setItem('ga_auto_level', autoQ.level);
  }
  fpsMeter.show(state.phase !== 'idle'); // en el menú taparía los botones
  fpsMeter.frame(sec, cpuMs, () => `Calidad ${levels[autoQ.level].name} · ${renderer.domElement.width}×${renderer.domElement.height}`);
}

function setFpsMeter(on) {
  localStorage.setItem('ga_fps', on ? '1' : '0');
  fpsMeter.setEnabled(on);
  ui.fpsToggle.classList.toggle('selected', on);
  ui.fpsToggle.setAttribute('aria-pressed', on);
}
ui.fpsToggle.addEventListener('click', () => setFpsMeter(!fpsMeter.enabled));
setFpsMeter(localStorage.getItem('ga_fps') === '1');
applyQualityLevel();

// ---------------------------------------------------------------- Precompilar shaders
// Dibuja una vez, durante el menú, todo lo que puede aparecer en la partida (con y sin niebla) para que
// la primera aparición no trabe el juego. Se llama cuando los modelos ya cargaron: si se hace antes,
// se compilan los materiales equivocados y el tirón vuelve en plena partida.
const keepWarm = []; // materiales que no se liberan nunca: three.js borra un shader cuando nadie lo usa
const warmed = new Set();
function prewarmShaders() {
  // Si es Ultra se preparan las dos versiones: la calidad automática puede apagar el brillo en plena partida
  const modes = (state.quality === 'ultra' ? [true, false] : [false]).filter((m) => !warmed.has(m));
  if (renderer.xr.isPresenting || !modes.length) return;
  for (const m of modes) warmed.add(m);
  const tmp = new THREE.Group();
  camera.getWorldPosition(tmpV);
  camera.getWorldDirection(tmpV2);
  tmp.position.copy(tmpV).addScaledVector(tmpV2, 6);
  scene.add(tmp);
  // Un tipo por modelo alcanza: todos comparten el mismo shader
  const list = ['zombi', 'soldado', 'aranaLaser', 'vampiro', 'murcielago'].map((t) => new Enemy(tmp, new THREE.Vector3(), { type: t }));
  for (const e of list) {
    for (const h of e.halos) h.visible = true;
    for (const o of [e.laser, e.laserGlow, e.hpGroup]) if (o) o.visible = true;
    e.muzzleSprite.visible = true;
  }
  const extras = [
    ...['frag', 'flash', 'ice', 'fire'].map((t) => buildGrenadeModel(t)),
    ...[state.primaryId, state.secondaryId].map((id) => buildWeaponModel(id, true, state.skin).group),
  ];
  tmp.add(...extras);
  const pk = new Pickup(tmp, new THREE.Vector3(), 'medkit');
  tmp.traverse((o) => { o.frustumCulled = false; });

  const prev = { catcher: shadowCatcher.visible, arena: arena.visible, fog: scene.fog };
  shadowCatcher.visible = true;
  arena.visible = true;
  fx.prewarm(() => {
    for (const mode of modes) {
      bloom.enabled = mode;
      scene.fog = prev.fog;
      bloom.render(scene, camera);
      scene.fog = null;
      bloom.render(scene, camera);
    }
  });
  bloom.enabled = levels[autoQ.level].ultra;
  scene.fog = prev.fog;
  shadowCatcher.visible = prev.catcher;
  arena.visible = prev.arena;

  // El material de los enemigos es propio de cada uno: se guarda uno vivo para que el shader no se borre
  const [e, l] = list;
  for (const m of [e.mainMat, e.hpFill.material, l.laser.material, l.laserGlow.material]) { m.dispose = () => {}; keepWarm.push(m); }
  for (const e of list) e.dispose();
  pk.dispose();
  scene.remove(tmp);
  bloom.render(scene, camera); // tapa el cuadro de prueba antes de que se vea
}

renderer.setAnimationLoop(loop);

// Para pruebas automatizadas
window.__game = {
  state, camera, scene, tryFire, newGame, fx, renderer, career, bloom,
  autoQ, applyQualityLevel, chooseQuality, missions, chooseCard, openCards, damagePlayer, exitToMenu,
  spawnPickup, throwGrenade, spawnEnemy, collectPickup, selectTheme, selectSkin, selectQuality, equipWeapon, recordCareerStat, online, netEnemies,
};
