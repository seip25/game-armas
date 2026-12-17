import * as THREE from 'three';
import { WEAPONS, buildWeaponModel, renderWeaponPreviews } from './weapons.js';
import { Enemy, ENEMY_TYPES, THEMES, pickEnemyType, pickBossType } from './enemies.js';
import { FX } from './fx.js';
import { LookController, requestOrientationPermission } from './look.js';
import { initAudio, sfx, vibrate } from './audio.js';
import { setupRenderer, createEnvTexture, createShadowCatcher, createArena, glowTexture } from './gfx.js';
import { Pickup } from './pickups.js';
import { Grenade } from './grenades.js';
import { PoseDetector } from './pose.js';
import { OnlineClient } from './online.js';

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
  gameover: $('gameover'), goTitle: $('go-title'), goSub: $('go-sub'),
  goWave: $('go-wave'), goScore: $('go-score'),
  goDetail: $('go-detail'), goStreak: $('go-streak'),
  retry: $('retry-btn'), backLobbyBtn: $('back-lobby-btn'), backMenu: $('menu-btn'),
  themeList: $('theme-list'), themeDesc: $('theme-desc'),
  createBotsRow: $('create-bots-row'), createExtra: $('create-extra'), createBotsHint: $('create-bots-hint'),
  lobbySettings: $('lobby-settings'), lobbyTheme: $('lobby-theme'), lobbyExtra: $('lobby-extra'),
  coopBoard: $('coop-board'), goRank: $('go-rank'),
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

scene.environment = createEnvTexture(renderer);
scene.environmentIntensity = 0.9;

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
camera.add(new THREE.PointLight(0xffffff, 0.5, 2));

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
  weaponId: 'pistola',
  running: false,
  phase: 'idle',          // idle | scan | play | over
  hp: 100, score: 0, wave: 0, kills: 0, headshots: 0, shots: 0, hits: 0,
  ammo: 0, cooldown: 0, reloading: 0, triggerHeld: false,
  enemies: [],
  pickups: [],
  grenadesLive: [],
  grenades: 1,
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
};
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
const recoil = { kick: 0, reloadDip: 0, pumpT: 0, swayX: 0, swayY: 0, prevYaw: 0, prevPitch: 0 };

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
    if (online.room) online.updatePlayer({ weaponId: id });
  });
  ui.weaponList.append(btn);
}
try { renderWeaponPreviews(previewCanvases); } catch (e) { console.warn('Sin miniaturas', e); }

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

// ---------------------------------------------------------------- Salas Online
const MODE_LABELS = { '1v1': '1 vs 1', teams: 'Equipos', ffa: 'Todos contra todos', race: 'Carrera contra bots', horde: 'Horda cooperativa' };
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

function renderLobby(room, myId) {
  if (!room) return;
  if (state.coop && room.status === 'playing') {
    renderCoopBoard(room);
    return;
  }
  if (state.mode === 'online' && room.status === 'playing') {
    updateOnlineStats(room, myId);
    return;
  }
  if (state.coop && room.status !== 'playing') {
    // Volvió al lobby desde una partida contra bots
    leaveCoopPlay();
  }
  if (state.mode === 'online' && room.status === 'lobby') {
    // Volvió al lobby desde fin de partida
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
  const goal = room.mode === 'race' ? `${Math.round(room.duration / 60)} min · ${themeName}`
    : room.mode === 'horde' ? `${room.hordeSize} enemigos · ${themeName}`
      : `Meta ${room.scoreLimit} bajas`;
  ui.lobbyMode.textContent = `${MODE_LABELS[room.mode] || room.mode} · ${goal}${room.hasPassword ? ' · Con clave' : ''}`;
  ui.lobbyTeamRow.hidden = room.mode !== 'teams';
  const isHostNow = room.hostId === myId;
  ui.lobbySettings.hidden = !(bots && isHostNow);
  if (bots && isHostNow) {
    ui.lobbyTheme.value = room.theme;
    fillExtra(ui.lobbyExtra, room.mode, room.mode === 'race' ? room.duration : room.hordeSize);
  }

  const me = room.players.find(p => p.id === myId);
  if (me && room.mode === 'teams') {
    ui.lobbyTeamRow.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.team === me.team));
  }

  ui.lobbyPlayers.innerHTML = '';
  for (const p of room.players) {
    const li = document.createElement('li');
    const teamTag = p.team ? `<span class="badge ${p.team}">${p.team === 'red' ? 'Rojo' : 'Azul'}</span>` : '';
    const hostTag = p.id === room.hostId ? '<span class="badge">Anfitrión</span>' : '';
    const connTag = p.connected === false ? '<span class="badge offline">Reconectando…</span>' : '';
    const wName = WEAPONS[p.weaponId]?.name || p.weaponId;
    const cName = COLOR_LABELS[p.shirtColor] || p.shirtColor;
    li.innerHTML = `<span><b>${p.name}</b> <small>(${wName} · ${cName})</small></span><span>${connTag} ${teamTag} ${hostTag}</span>`;
    ui.lobbyPlayers.append(li);
  }

  const isHost = room.hostId === myId;
  ui.lobbyStart.hidden = !isHost;
  ui.lobbyStart.disabled = room.players.length < (bots ? 1 : 2);
}

async function startOnlinePlay(room) {
  if (room.kind === 'bots') { startCoopPlay(room); return; }
  await requestOrientationPermission();
  const noCam = new URLSearchParams(location.search).has('nocam');
  let camOk = false;
  if (!noCam) {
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
  ui.grenadeBtn.hidden = true;

  state.mode = 'online';
  state.running = true;
  state.phase = 'play';
  state.onlineAlive = true;
  state.hp = 100;
  state.shots = 0;
  state.hits = 0;
  state.kills = 0;
  state.cooldown = 0;
  state.reloading = 0;
  state.triggerHeld = false;

  equipWeapon(state.weaponId);
  updateOnlineStats(room, online.playerId);
  updateHUD();

  if (camOk) {
    showBanner('Cargando detector de personas…', 'Apuntá con la cámara a tus rivales', 0);
    const ok = await poseDetector.init();
    if (ok) showBanner('¡A jugar!', 'Tiro a la cabeza hace más daño', 2000);
    else showBanner('Sin detector de personas', poseDetector.error || 'Probá recargar la página', 3500);
  } else {
    showBanner('Modo online sin cámara', 'Necesitás cámara trasera para detectar personas', 3500);
  }
}

function updateOnlineStats(room, myId) {
  if (!room) return;
  if (room.mode === 'teams') {
    ui.statALabel.textContent = 'ROJO';
    ui.statBLabel.textContent = 'AZUL';
    ui.wave.textContent = room.teamScores?.red ?? 0;
    ui.score.textContent = room.teamScores?.blue ?? 0;
  } else {
    const me = room.players.find(p => p.id === myId);
    ui.statALabel.textContent = 'BAJAS';
    ui.statBLabel.textContent = 'META';
    ui.wave.textContent = me?.kills ?? 0;
    ui.score.textContent = room.scoreLimit ?? 5;
  }
}

function handleOnlineDamaged(msg) {
  if (state.mode !== 'online') return;
  if (msg.victimId === online.playerId) {
    state.hp = msg.hp;
    sfx.hurt();
    vibrate(120);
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

function handleOnlineKilled(msg) {
  if (state.mode !== 'online') return;
  const head = msg.zone === 'head';
  addKillFeed(`${msg.killerName} → ${msg.victimName} (${head ? 'CABEZA' : 'CUERPO'})`, head);
  updateOnlineStats(msg.room, online.playerId);
  if (msg.killerId === online.playerId) {
    sfx.kill();
    vibrate([20, 30, 40]);
  }
  if (msg.victimId === online.playerId) {
    state.onlineAlive = false;
    state.hp = 0;
    updateHUD();
    showBanner('ELIMINADO', 'Reaparecés en 4 segundos…', 3800);
  }
}

function handleOnlineRespawned(msg) {
  if (state.mode !== 'online') return;
  if (msg.playerId === online.playerId) {
    state.onlineAlive = true;
    state.hp = 100;
    updateHUD();
    showBanner('¡DE VUELTA!', '', 1200);
  }
}

function handleOnlineGameOver(msg) {
  if (state.coop) { handleCoopGameOver(msg); return; }
  if (state.mode !== 'online') return;
  ui.goRank.hidden = true;
  state.phase = 'over';
  state.triggerHeld = false;
  const me = msg.room?.players?.find(p => p.id === online.playerId);
  const isHost = msg.room?.hostId === online.playerId;

  ui.goTitle.innerHTML = 'FIN DE <span>PARTIDA</span>';
  ui.goSub.innerHTML = `Ganador: <b>${msg.winner}</b>`;
  ui.goScore.textContent = me?.kills ?? 0;
  ui.goDetail.textContent = `${me?.kills ?? 0} bajas · ${me?.deaths ?? 0} muertes`;
  ui.goStreak.textContent = isHost ? '' : 'Esperando al anfitrión…';
  ui.retry.hidden = true;
  ui.backLobbyBtn.hidden = !isHost;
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
function equipWeapon(id) {
  if (weapon) { weaponRig.remove(weapon.group); fx.disposeMuzzleFlash(weapon.flash); }
  const stats = WEAPONS[id];
  const { group, muzzle, slide, pump, ejectPort } = buildWeaponModel(id, true);
  weaponRig.add(group);
  weapon = {
    id, stats, group, muzzle, slide, pump, ejectPort,
    slideBaseZ: slide ? slide.position.z : 0,
    pumpBaseZ: pump ? pump.position.z : 0,
    flash: fx.createMuzzleFlash(muzzle),
  };
  state.ammo = stats.mag;
  ui.weaponName.textContent = stats.name;
  ui.mag.textContent = stats.mag;
  ui.ammoPips.innerHTML = '<i></i>'.repeat(stats.mag);
  layoutWeapon();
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
  Object.assign(state, {
    running: true, hp: 100, score: 0, wave: 0, kills: 0, headshots: 0, shots: 0, hits: 0,
    cooldown: 0, reloading: 0, triggerHeld: false,
    grenades: 1, streak: 0, streakTimer: 0, bestStreak: 0, mult: 1,
    firstGrenadeShown: false, bossSpawnedThisWave: false, reviveHintShown: false,
    spawnQueue: 0, spawnTimer: 0, waveDelay: state.coop ? 0 : 1.2,
    coopDown: false,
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
    stopDist: ar ? 1.8 + Math.random() * 1.2 : 3.5 + Math.random() * 2,
    meleeDist: ar ? 0.9 : 1.5,
    speed: (ar ? 0.45 : 0.8) + n * 0.04,
    damage: 8 + Math.min(n, 10),
    aimTime: Math.max(0.75, 1.5 - n * 0.07),
  });
  state.enemies.push(enemy);
  fx.spawnEffect(cfg.spawn, pos, cfg.model === 'vampire' || cfg.model === 'bat' ? 0x4a0a14 : cfg.emissive, cfg.scale);
  (sfx[`spawn_${cfg.model}`] || sfx.spawn)();

  if (cfg.boss) {
    showBanner(`¡${cfg.name}!`, cfg.bossText || '', 2600, true);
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
    state.grenades = Math.min(3, state.grenades + 1);
    sfx.pickup();
    flashText(sp.x, sp.y, '+1 GRANADA', 'head');
  } else {
    state.hp = Math.min(100, state.hp + 35);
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
    const maxAlive = Math.round(Math.min(2 + Math.floor(state.wave / 2), 5) * swarm);
    if (state.spawnTimer <= 0 && alive < maxAlive) {
      spawnEnemy();
      state.spawnQueue--;
      state.spawnTimer = (1.2 + Math.random() * 1.2) / swarm;
    }
  } else if (alive === 0) {
    state.waveDelay -= dt;
    if (state.waveDelay <= 0) {
      if (state.wave > 0) {
        state.score += 250;
        flashText(window.innerWidth / 2, window.innerHeight * 0.36, '+250 oleada', 'head');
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

function registerHit(enemy, dmg, head = false, point = null, impulseDir = null, boom = false) {
  if (!enemy.alive) return false;
  state.hits++;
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
    addKillFeed(`${enemy.cfg.name} derribado · ¡se levanta!`);
    if (!state.reviveHintShown) {
      state.reviveHintShown = true;
      showBanner('¡Se va a levantar!', 'Rematalo en el piso o apuntá a la cabeza', 2200);
    }
  }

  if (killed) {
    enemy.killedHere = true;
    if (!net) creditKill(enemy, head, boom);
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
  state.streak = serverStreak ?? (state.streakTimer > 0 ? state.streak + 1 : 1);
  state.streakTimer = 3.0;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.mult = streakMult(state.streak);

  const cfg = enemy?.cfg;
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
  const granChance = enemy.isBoss ? 1.0 : cfg.heavy ? 0.6 : 0.16;
  if (Math.random() < granChance) spawnPickup('grenade', dropPos);
  else if (Math.random() < (state.coop ? 0.16 : 0.12)) spawnPickup('medkit', dropPos);
}
function explodeAt(pos, radius = null, palette = 'fire', hurtEnemies = true) {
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
      setTimeout(() => {
        p.dispose();
        if (state.running) explodeAt(chainPos, rad);
      }, 150);
    }
  }

  // Daño al jugador si está muy cerca
  if (state.phase === 'play' && !state.coopDown && dCam < rad * 0.9) {
    const selfDmg = Math.round(35 * (1 - dCam / (rad * 0.9)));
    if (selfDmg > 0) damagePlayer(selfDmg, null);
  }
  updateHUD();
}
function grenadeThrowParams() {
  camera.updateMatrixWorld(true);
  camera.getWorldPosition(camPos);
  camera.getWorldDirection(camDir);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);

  const start = camPos.clone().addScaledVector(right, 0.15).addScaledVector(up, -0.1).addScaledVector(camDir, 0.3);
  const speed = state.mode === 'ar' ? 5.5 : 11.0;
  const vel = camDir.clone().multiplyScalar(speed).addScaledVector(up, 2.5);
  return { start, vel };
}

function updateGrenadeTrajectory() {
  if (!state.aimingGrenade || state.phase !== 'play') {
    trajPoints.visible = false;
    trajRing.visible = false;
    return;
  }
  const { start, vel } = grenadeThrowParams();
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
    const rad = state.mode === 'ar' ? 2.2 : 3.5;
    trajRing.position.set(p.x, floorY + 0.02, p.z);
    trajRing.scale.setScalar(rad);
    trajRing.visible = true;
  } else {
    trajRing.visible = false;
  }
}

function startAimGrenade() {
  if (state.phase !== 'play' || state.grenades <= 0 || state.aimingGrenade) return;
  state.aimingGrenade = true;
  ui.grenadeBtn.classList.add('aiming');
  sfx.pin();
}

function throwGrenade() {
  if (state.phase !== 'play' || state.grenades <= 0) return null;
  state.aimingGrenade = false;
  ui.grenadeBtn.classList.remove('aiming');
  trajPoints.visible = false;
  trajRing.visible = false;

  state.grenades--;
  const { start, vel } = grenadeThrowParams();
  const g = new Grenade(scene, start, vel, currentFloorY(), 1.6, (pos) => explodeAt(pos));
  state.grenadesLive.push(g);
  sfx.throw();
  updateHUD();
  return g;
}

// ---------------------------------------------------------------- Disparo
function tryFire() {
  if (state.phase !== 'play' || !weapon) return;
  if (state.mode === 'online' && !state.onlineAlive) return;
  if (state.coopDown) return;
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

  if (state.mode === 'online') {
    fx.tracer(muzzlePos, tmpV.copy(camPos).addScaledVector(camDir, 18));
    const hit = poseDetector.checkCrosshair(ui.video);
    if (hit.hit) {
      state.hits++;
      online.sendHit(hit.zone, weapon.id, hit.color);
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
      const hit = raycaster.intersectObjects(targets, false)[0];
      if (hit) {
        const { enemy, part, pickup } = hit.object.userData;
        if (pickup && pickup.alive && pickup.kind === 'grenade') {
          const boomPos = pickup.root.position.clone();
          pickup.dispose();
          fx.tracer(muzzlePos, hit.point);
          explodeAt(boomPos);
          break;
        }
        if (enemy) {
          const dmg = w.damage[part];
          const r = results.get(enemy) || { dmg: 0, head: false, point: hit.point, dir };
          r.dmg += dmg;
          r.head = r.head || part === 'head';
          results.set(enemy, r);
          fx.tracer(muzzlePos, hit.point);
          fx.impact(hit.point, part === 'head' ? 0xff4040 : 0xffd080);
        }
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
      registerHit(enemy, r.dmg, r.head, r.point, r.dir, false);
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
  fx.showMuzzleFlash(weapon.flash, w.pellets > 1 ? 0.22 : 0.14);
  fx.shake = Math.max(fx.shake, w.pellets > 1 ? 0.25 : 0.08);
  recoil.kick = Math.min(recoil.kick + w.recoil, 0.25);

  if (weapon.id === 'escopeta') {
    recoil.pumpT = 0.35;
    setTimeout(() => { if (weapon?.id === 'escopeta') ejectShell(right, up, 0xcc2222); }, 220);
  } else {
    ejectShell(right, up, 0xc9a14a);
  }

  restartAnim(ui.crosshair, 'kick', 90);
  if (state.ammo === 0) setTimeout(() => { if (state.ammo === 0 && state.reloading <= 0) startReload(); }, 250);
  updateHUD();
}

function ejectShell(right, up, color) {
  if (!weapon?.ejectPort) return;
  const pos = weapon.ejectPort.getWorldPosition(new THREE.Vector3());
  const vel = right.clone().multiplyScalar(1.4 + Math.random() * 0.5)
    .addScaledVector(up, 1.1 + Math.random() * 0.4)
    .add(new THREE.Vector3((Math.random() - 0.5) * 0.3, 0, (Math.random() - 0.5) * 0.3));
  fx.shell(pos, vel, color, currentFloorY());
}

function hitTargets(includeGrenadePickups = false) {
  const list = [];
  for (const e of state.enemies) if (e.alive) list.push(...e.hitMeshes);
  if (includeGrenadePickups) {
    for (const p of state.pickups) if (p.alive && p.kind === 'grenade') list.push(p.hitMesh);
  }
  return list;
}

function startReload() {
  if (!weapon || state.reloading > 0 || state.ammo === weapon.stats.mag || state.phase !== 'play') return;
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
  state.hp = Math.max(0, state.hp - dmg);
  sfx.hurt();
  vibrate(120);
  restartAnim(ui.vignette, 'hit', 60);
  if (fromPos) showDamageDirection(fromPos);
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
  if (state.coop) { coopGoDown(); return; }
  state.phase = 'over';
  state.triggerHeld = false;
  state.aimingGrenade = false;
  trajPoints.visible = false;
  trajRing.visible = false;
  for (const e of state.enemies) e.hideTelegraph();
  const acc = state.shots ? Math.round((state.hits / state.shots) * 100) : 0;
  ui.goTitle.innerHTML = 'GAME <span>OVER</span>';
  ui.goSub.innerHTML = `Llegaste a la oleada <b id="go-wave">${state.wave}</b>`;
  ui.goScore.textContent = state.score;
  ui.goDetail.textContent = `${state.kills} eliminados · ${state.headshots} a la cabeza · ${acc}% de precisión`;
  ui.goStreak.textContent = state.bestStreak >= 2 ? `Mejor racha: ${state.bestStreak} seguidos` : '';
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
  const rows = players.slice(0, 6).map(p =>
    `<li class="${p.id === me ? 'me' : ''}${p.down ? ' down' : ''}"><span>${esc(p.name)}</span><b>${room.mode === 'race' ? p.score : p.kills}</b></li>`
  ).join('');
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
  const isHost = room?.hostId === online.playerId;
  if (room?.mode === 'race') {
    ui.goTitle.innerHTML = 'FIN DE LA <span>CARRERA</span>';
    ui.goSub.innerHTML = `Ganador: <b>${esc(msg.winner)}</b>`;
  } else if (msg.result === 'victory') {
    ui.goTitle.innerHTML = '¡HORDA <span>DERROTADA</span>!';
    ui.goSub.innerHTML = `Eliminaron <b>${room?.totalKills ?? 0}</b> enemigos entre todos`;
  } else {
    ui.goTitle.innerHTML = 'LA HORDA <span>GANÓ</span>';
    ui.goSub.innerHTML = `Eliminaron <b>${room?.totalKills ?? 0}</b> de ${room?.hordeSize ?? '?'}`;
  }
  ui.goScore.textContent = me?.score ?? state.score;
  ui.goDetail.textContent = `${me?.kills ?? state.kills} bajas · ${state.headshots} a la cabeza · ${me?.deaths ?? 0} caídas`;
  ui.goRank.innerHTML = (msg.ranking || []).map((r, i) =>
    `<li class="${r.id === online.playerId ? 'me' : ''}"><span>${i + 1}. ${esc(r.name)}</span><span>${r.score} pts · ${r.kills}</span></li>`
  ).join('');
  ui.goRank.hidden = !(msg.ranking || []).length;
  ui.goStreak.textContent = isHost ? '' : 'Esperando al anfitrión…';
  ui.retry.hidden = true;
  ui.backLobbyBtn.hidden = !isHost;
  ui.gameover.hidden = false;
  showBanner('', '', 0);
}
// ---------------------------------------------------------------- HUD
function updateHUD() {
  ui.hpValue.textContent = state.hp;
  ui.hpFill.style.width = state.hp + '%';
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

  const pips = ui.ammoPips.children;
  for (let i = 0; i < pips.length; i++) {
    pips[i].classList.toggle('spent', i >= state.ammo);
  }

  ui.grenadeCount.textContent = state.grenades;
  ui.grenadeBtn.classList.toggle('empty', state.grenades <= 0);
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

ui.grenadeBtn.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  initAudio();
  startAimGrenade();
});
ui.grenadeBtn.addEventListener('pointerup', (e) => {
  e.stopPropagation();
  if (state.aimingGrenade) throwGrenade();
});
ui.grenadeBtn.addEventListener('pointercancel', () => {
  state.aimingGrenade = false;
  ui.grenadeBtn.classList.remove('aiming');
});

ui.reload.addEventListener('click', () => startReload());
ui.exit.addEventListener('click', () => exitToMenu());
ui.retry.addEventListener('click', () => newGame());
ui.backMenu.addEventListener('click', () => exitToMenu());

let downAt = 0;
renderer.domElement.addEventListener('pointerdown', () => { downAt = performance.now(); });
renderer.domElement.addEventListener('pointerup', () => {
  if (state.mode !== 'camera' && state.mode !== 'online') return;
  if (look.moved < 8 && performance.now() - downAt < 350) tryFire();
});

window.addEventListener('keydown', (e) => {
  if (ui.hud.hidden) return;
  if (e.code === 'Space') { e.preventDefault(); if (!state.triggerHeld) { state.triggerHeld = true; tryFire(); } }
  if (e.code === 'KeyR') startReload();
  if (e.code === 'KeyG' && !e.repeat) startAimGrenade();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') state.triggerHeld = false;
  if (e.code === 'KeyG' && state.aimingGrenade) throwGrenade();
});

function exitToMenu() {
  state.running = false;
  state.phase = 'idle';
  state.triggerHeld = false;
  if (state.mode === 'online' || online.ws) online.disconnect();
  state.mode = 'camera';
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
  const dt = Math.min(clock.getDelta(), 0.05);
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

  // Sol sigue la posición de la cámara para mantener nítidas las sombras
  camera.getWorldPosition(camPos);
  const fY = currentFloorY();
  sun.target.position.set(camPos.x, fY, camPos.z);
  sun.position.set(camPos.x + 4, fY + 10, camPos.z + 3);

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
        poseDetector.drawOverlay(poseCtx, ui.video, ui.poseOverlay.width, ui.poseOverlay.height);
        ui.crosshair.classList.toggle('on-target', poseDetector.checkCrosshair(ui.video).hit);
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
      recoil.swayX + xrShakeX,
      bob - recoil.reloadDip * 0.12 + recoil.swayY + xrShakeY,
      recoil.kick * 0.6
    );
    weapon.group.rotation.set(
      recoil.kick * 2.2 - recoil.reloadDip * 0.6,
      recoil.swayX * 1.2,
      recoil.reloadDip * 0.5 - recoil.swayX * 1.5
    );

    if (weapon.slide) {
      weapon.slide.position.z = weapon.slideBaseZ + recoil.kick * 0.25;
    }
    if (weapon.pump && recoil.pumpT > 0) {
      recoil.pumpT = Math.max(0, recoil.pumpT - dt);
      const pPhase = Math.sin((1 - recoil.pumpT / 0.35) * Math.PI);
      weapon.pump.position.z = weapon.pumpBaseZ + pPhase * 0.065;
    }

    fx.updateMuzzleFlash(weapon.flash, dt);
  }
  prevCamPos.copy(camPos);
  fx.update(dt);

  updateLightEstimate(dt);
  updateAdaptiveResolution(dt);
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- Iluminación según la cámara real
// Cada medio segundo se mide el color y brillo promedio del video y se ajustan las luces,
// así los enemigos quedan iluminados parecido al lugar real (más oscuros de noche, cálidos con luz amarilla…).
const lightProbe = { canvas: null, ctx: null, t: 0, target: null };
const baseLights = { hemi: 0.6, sun: 2.5, env: 0.9 };
function updateLightEstimate(dt) {
  const videoOn = ui.video.classList.contains('on') && ui.video.readyState >= 2 && !renderer.xr.isPresenting;
  let tHemi = baseLights.hemi, tSun = baseLights.sun, tEnv = baseLights.env;
  let tColor = null;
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
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
        const n = d.length / 4 * 255;
        r /= n; g /= n; b /= n;
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lightProbe.target = { r, g, b, lum };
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
    }
  }
  const a = Math.min(1, dt * 2);
  hemi.intensity += (tHemi - hemi.intensity) * a;
  sun.intensity += (tSun - sun.intensity) * a;
  scene.environmentIntensity += (tEnv - scene.environmentIntensity) * a;
  if (tColor) { hemi.color.lerp(tColor, a); sun.color.lerp(tColor, a * 0.5); }
  else { hemi.color.lerp(WHITE, a); sun.color.lerp(WHITE, a); }
}
const WHITE = new THREE.Color(1, 1, 1);

// ---------------------------------------------------------------- Resolución adaptativa
// Si el celular no llega a ~45 fps baja la resolución interna; si sobra, la sube.
const MAX_PR = Math.min(window.devicePixelRatio, 2);
const perf = { acc: 0, frames: 0, cooldown: 3, pr: renderer.getPixelRatio() };
function updateAdaptiveResolution(dt) {
  if (renderer.xr.isPresenting || state.phase !== 'play') return;
  perf.acc += dt;
  perf.frames++;
  perf.cooldown -= dt;
  if (perf.acc < 1.5) return;
  const avg = perf.acc / perf.frames;
  perf.acc = 0;
  perf.frames = 0;
  if (perf.cooldown > 0) return;
  let pr = perf.pr;
  if (avg > 1 / 42 && pr > 1) pr = Math.max(1, pr - 0.25);
  else if (avg < 1 / 57 && pr < MAX_PR) pr = Math.min(MAX_PR, pr + 0.25);
  if (pr !== perf.pr) {
    perf.pr = pr;
    perf.cooldown = 4;
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    fx.setScale(window.innerHeight * pr);
  }
}

// ---------------------------------------------------------------- Precompilar shaders
// Compila de antemano todos los materiales (enemigos de cada tipo, efectos, ítems, con y sin niebla)
// para que la primera aparición de algo no trabe el juego.
function prewarmShaders() {
  const tmp = new THREE.Group();
  scene.add(tmp);
  const types = ['jefe', 'zombi', 'escupidor', 'vampiro', 'murcielago', 'arana', 'aranaLaser'];
  const list = types.map((t, i) => new Enemy(tmp, new THREE.Vector3(i - 3, 0, -6), { type: t }));
  for (const e of list) for (const h of e.halos) h.visible = true;
  const pk = [new Pickup(tmp, new THREE.Vector3(0, 0, -4), 'grenade'), new Pickup(tmp, new THREE.Vector3(1, 0, -4), 'medkit')];
  const prevShadow = shadowCatcher.visible;
  shadowCatcher.visible = true;
  fx.prewarm(() => {
    renderer.compile(scene, camera);
    const fog = scene.fog;
    scene.fog = null;
    renderer.compile(scene, camera);
    scene.fog = fog;
  });
  shadowCatcher.visible = prevShadow;
  for (const e of list) e.dispose();
  for (const p of pk) p.dispose();
  scene.remove(tmp);
}
try { prewarmShaders(); } catch (e) { console.warn('prewarm', e); }

renderer.setAnimationLoop(loop);

// Para pruebas automatizadas
window.__game = {
  state, camera, scene, tryFire, newGame, fx, renderer,
  spawnPickup, throwGrenade, spawnEnemy, collectPickup, selectTheme, online, netEnemies,
};
