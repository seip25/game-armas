const PORT = Number(process.env.PORT) || 3006;
const HOSTNAME = process.env.HOST || '127.0.0.1';

// Daño contra personas (100 de vida). Mantener los ids en sincronía con js/weapons.js.
const WEAPON_DAMAGE = {
  pistola: { body: 34, head: 100 },
  rifle: { body: 20, head: 60 },
  escopeta: { body: 55, head: 100 },
  francotirador: { body: 80, head: 100 },
  subfusil: { body: 13, head: 40 },
  revolver: { body: 50, head: 100 },
  dobles: { body: 22, head: 70 },
};

// Granadas contra personas: daño y efecto en la pantalla del que la recibe
const GRENADE_EFFECTS = {
  frag: { dmg: 55 },
  fire: { dmg: 35, status: 'burn', ms: 2500 },
  ice: { dmg: 15, status: 'freeze', ms: 2500 },
  flash: { dmg: 0, status: 'blind', ms: 3500 },
};
const ROUND_PAUSE_MS = 4000;
// Si un jugador no logra fijar a sus rivales, la pelea arranca igual después de este tiempo.
const SCAN_LIMIT_MS = 45000;
const SCAN_EXTRA_MS = 20000;   // por cada rival de más (todos contra todos)
// Con más jugadores fijar a cada uno se hace eterno: la sala usa el color de remera, como antes.
const FFA_SCAN_MAX_PLAYERS = 5;

// Al reaparecer (1 vs 1 y todos contra todos) no se recibe daño. Se pierde al disparar.
const SHIELD_MS = 3000;
// Todos contra todos: el que va primero lleva la corona desde esta cantidad de puntos y vale el doble.
const CROWN_FROM = 2;

// Daño según la distancia estimada: [metros, multiplicador]. Entre puntos se interpola.
const FALLOFF = {
  escopeta: [[2.5, 1.4], [5, 1], [10, 0.3]],
  subfusil: [[4, 1.15], [10, 0.5]],
  dobles: [[4, 1.1], [10, 0.55]],
  pistola: [[6, 1], [14, 0.6]],
  revolver: [[7, 1], [15, 0.7]],
  rifle: [[8, 1], [16, 0.75]],
  francotirador: [[3, 0.6], [7, 1]],
};

// Duelo del Oeste
const DUEL_FOULS_TO_LOSE = 2;    // adelantarse: primero un aviso, después se pierde la ronda
const DUEL_WINDOW_MS = 450;      // espera al tiro del otro: gana quien tardó menos, no el de mejor internet
const DUEL_DRAW_LIMIT_MS = 12000; // sin aciertos en este tiempo se repite la ronda
const DUEL_HOLD_MS = 2500;       // pausa después de una falta o de una ronda repetida
const DUEL_MAX_LAG_MS = 1500;    // ida y vuelta máxima que se le reconoce a un celular
const DUEL_MIN_REACTION_MS = 100;

const MODES = {
  // scan: antes de pelear cada uno fija a sus rivales con la cámara (js/target.js).
  // 1v1: al mejor de 3 sets (scoreLimit = sets para ganar) de setGoal bajas cada uno.
  '1v1': { kind: 'pvp', maxPlayers: 2, scoreLimit: 2, setGoal: 3, minPlayers: 2, scan: true, shield: true, falloff: true },
  teams: { kind: 'pvp', maxPlayers: 12, scoreLimit: 10, minPlayers: 2 },
  ffa: { kind: 'pvp', maxPlayers: 12, scoreLimit: 8, minPlayers: 2, scan: true, shield: true, falloff: true },
  // Eliminación: sin reaparecer hasta la próxima ronda; gana la ronda el último en pie.
  elim: { kind: 'pvp', maxPlayers: 12, scoreLimit: 3, minPlayers: 2, rounds: true },
  // Duelo del Oeste: 1v1 a 3 rondas ganadas. Bajan el celular, señal aleatoria, una sola bala y gana el más rápido.
  duel: { kind: 'pvp', maxPlayers: 2, scoreLimit: 3, minPlayers: 2, rounds: true, duel: true },
  // Infección: 1 zombi (200 HP) vs humanos (100 HP) durante 90 s; humano eliminado se vuelve zombi.
  infection: { kind: 'pvp', maxPlayers: 12, scoreLimit: 0, minPlayers: 2, infection: true },
  // Cooperativos / contra bots: cada celular pelea contra sus propios bots y el servidor suma.
  race: { kind: 'bots', maxPlayers: 10, scoreLimit: 0, minPlayers: 1 },
  horde: { kind: 'bots', maxPlayers: 10, scoreLimit: 0, minPlayers: 1 },
};

const THEMES = new Set(['zombis', 'robots', 'aranas', 'vampiros', 'mixto']);
const DURATIONS = new Set([60, 120, 180]);
const HORDE_SIZES = new Set([30, 50, 100, 150]);

// Dificultad de las salas contra bots. El daño y la puntería de los enemigos los aplica cada celular
// (DIFFICULTIES en js/main.js); acá se controla cuántos aparecen y qué tan seguido.
const BOT_DIFFICULTY = {
  facil: { delay: 1.35, alive: 0.75 },
  normal: { delay: 1, alive: 1 },
  dificil: { delay: 0.75, alive: 1.25 },
};

function sanitizeTheme(t) {
  return THEMES.has(t) ? t : 'zombis';
}
function sanitizeDuration(d) {
  const n = Number(d);
  return DURATIONS.has(n) ? n : 60;
}
function sanitizeDifficulty(d) {
  return BOT_DIFFICULTY[d] ? d : 'normal';
}
function sanitizeHorde(h) {
  const n = Number(h);
  return HORDE_SIZES.has(n) ? n : 50;
}

// ---------------------------------------------- Enemigos compartidos (modos contra bots)
// El servidor decide qué enemigo aparece, cuánta vida tiene y quién lo mató.
// Cada celular lo dibuja en su propia vista. Mantener en sincronía con js/enemies.js
// (hp, points, revive, summon, boss, heavy de ENEMY_TYPES y pool/boss/swarm de THEMES).
const BOT_TYPES = {
  soldado: { hp: 100, points: 100 },
  explorador: { hp: 60, points: 90 },
  fantasma: { hp: 80, points: 130 },
  pesado: { hp: 250, points: 200, heavy: true },
  jefe: { hp: 600, points: 500, boss: true, heavy: true },
  zombi: { hp: 90, points: 100, revive: true },
  corredor: { hp: 60, points: 110 },
  escupidor: { hp: 80, points: 120, revive: true },
  tanque: { hp: 280, points: 220, heavy: true },
  abominacion: { hp: 900, points: 600, boss: true, heavy: true, summon: 'zombi' },
  arana: { hp: 45, points: 70 },
  aranaLaser: { hp: 110, points: 140 },
  reina: { hp: 750, points: 600, boss: true, summon: 'arana' },
  vampiro: { hp: 110, points: 140 },
  murcielago: { hp: 30, points: 60 },
  conde: { hp: 800, points: 600, boss: true, summon: 'murcielago' },
};

const BOT_THEMES = {
  zombis: { pool: [['zombi', 1, 0], ['corredor', 0.4, 2], ['escupidor', 0.3, 3], ['tanque', 0.14, 4]], boss: ['abominacion'] },
  robots: { pool: [['soldado', 1, 0], ['explorador', 0.35, 3], ['fantasma', 0.3, 2], ['pesado', 0.15, 4]], boss: ['jefe'] },
  aranas: { pool: [['arana', 1, 0], ['aranaLaser', 0.4, 2]], boss: ['reina'], swarm: 1.5 },
  vampiros: { pool: [['vampiro', 1, 0], ['murcielago', 0.7, 1]], boss: ['conde'] },
  mixto: {
    pool: [['zombi', 1, 0], ['soldado', 0.8, 0], ['arana', 0.6, 1], ['vampiro', 0.5, 2], ['murcielago', 0.4, 2],
      ['corredor', 0.3, 3], ['fantasma', 0.3, 3], ['escupidor', 0.25, 3], ['aranaLaser', 0.25, 4], ['tanque', 0.12, 5], ['pesado', 0.12, 5]],
    boss: ['abominacion', 'jefe', 'reina', 'conde'],
  },
};

const BOT_TICK_MS = 250;
const BOT_MAX_ALIVE = 14;

// Ritmo de aparición de enemigos comunes (carrera y horda).
// Espera base entre uno y otro: 1,2 a 2,1 s con un jugador.
const BOT_SPAWN_MIN_MS = 1200;
const BOT_SPAWN_RAND_MS = 900;
// Cuantos más jugadores, más fácil: la espera se acorta de a poco (índice = cantidad de jugadores).
const BOT_SPAWN_DELAY_BY_PLAYERS = [1, 1, 0.85, 0.72, 0.62, 0.55, 0.5, 0.46, 0.42, 0.39, 0.36];
// Y entran algunos más a la vez: +30 % por cada jugador extra.
const BOT_ALIVE_PER_EXTRA_PLAYER = 0.3;
const BOT_COUNTDOWN_MS = 3000;
// Un zombi en el piso tarda 3,2 s + 0,9 s en levantarse en el celular. El servidor espera un poco
// más: así un disparo que en tu pantalla todavía lo remata también lo remata acá.
const BOT_REVIVE_MS = 4100 + 500;
const BOT_MAX_DMG = 400;

function pickBotType(themeKey, wave, aliveTypes) {
  const theme = BOT_THEMES[themeKey] || BOT_THEMES.zombis;
  const opts = theme.pool.filter(([, , min]) => wave >= min);
  let total = 0;
  for (const [, w] of opts) total += w;
  let r = Math.random() * total;
  for (const [t, w] of opts) {
    r -= w;
    if (r <= 0) {
      if (BOT_TYPES[t].heavy && aliveTypes.includes(t)) return opts[0][0];
      return t;
    }
  }
  return opts[0][0];
}

function pickBotBoss(themeKey) {
  const b = (BOT_THEMES[themeKey] || BOT_THEMES.zombis).boss;
  return b[Math.floor(Math.random() * b.length)];
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map();

function genRoomCode() {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 6).toUpperCase();
}

function serializeRoom(room) {
  return {
    id: room.id,
    mode: room.mode,
    kind: MODES[room.mode].kind,
    theme: room.theme,
    duration: room.duration,
    hordeSize: room.hordeSize,
    difficulty: room.difficulty,
    remaining: room.remaining,
    totalKills: room.totalKills,
    round: room.round || 0,
    duelPhase: room.duelPhase || null,
    scanPhase: !!room.scanPhase,
    scan: !!room.scan,
    setGoal: MODES[room.mode].setGoal || null,
    leaderId: room.leaderId || null,
    maxPlayers: MODES[room.mode].maxPlayers,
    remainingMs: room.endsAt ? Math.max(0, room.endsAt - Date.now()) : null,
    startInMs: room.botStartAt ? Math.max(0, room.botStartAt - Date.now()) : null,
    hasPassword: Boolean(room.password),
    hostId: room.hostId,
    status: room.status,
    scoreLimit: room.scoreLimit,
    teamScores: { ...room.teamScores },
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      weaponId: p.weaponId,
      team: p.team,
      role: p.role || null,
      duelReady: !!p.duelReady,
      scanned: !!p.scanned,
      playing: !!p.playing,
      shieldMs: Math.max(0, (p.shieldUntil || 0) - Date.now()),
      setKills: p.setKills || 0,
      fouls: p.fouls || 0,
      rematch: !!p.rematch,
      shirtColor: p.shirtColor,
      hp: p.hp,
      maxHp: p.role === 'zombie' ? 200 : 100,
      alive: p.alive,
      connected: p.connected !== false,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      wins: p.wins || 0,
      down: !!p.down,
    })),
  };
}

function send(ws, msg) {
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // socket cerrado
  }
}

function broadcast(room, msg) {
  const raw = JSON.stringify(msg);
  for (const p of room.players.values()) {
    try {
      p.ws.send(raw);
    } catch {
      // socket cerrado
    }
  }
}

function sanitizeName(name) {
  const clean = String(name || 'Jugador').trim().slice(0, 16);
  return clean || 'Jugador';
}

function sanitizeWeapon(id) {
  return WEAPON_DAMAGE[id] ? id : 'pistola';
}

function sanitizeColor(c) {
  const allowed = new Set(['red', 'blue', 'green', 'yellow', 'dark', 'light']);
  return allowed.has(c) ? c : 'red';
}

function pickBalancedTeam(room) {
  let red = 0;
  let blue = 0;
  for (const p of room.players.values()) {
    if (p.team === 'red') red++;
    else if (p.team === 'blue') blue++;
  }
  return red <= blue ? 'red' : 'blue';
}

function finalizeRemove(roomId, playerId) {
  const room = rooms.get(roomId);
  if (!room) return;
  const player = room.players.get(playerId);
  if (!player) return;

  if (player.disconnectTimer) {
    clearTimeout(player.disconnectTimer);
    player.disconnectTimer = null;
  }
  if (player.respawnTimer) {
    clearTimeout(player.respawnTimer);
    player.respawnTimer = null;
  }
  room.players.delete(playerId);

  if (room.players.size === 0) {
    clearRoomTimers(room);
    rooms.delete(roomId);
    return;
  }

  if (room.hostId === playerId) {
    const first = room.players.values().next().value;
    if (first) room.hostId = first.id;
  }

  if (room.status === 'playing' && MODES[room.mode].kind === 'pvp' && room.players.size < 2) {
    room.status = 'lobby';
  }
  if (room.status === 'playing' && room.mode === 'horde') checkHordeWipe(room);
  if (room.status === 'playing' && MODES[room.mode].rounds) checkRoundEnd(room);
  if (room.status === 'playing' && room.mode === 'infection') checkInfectionEnd(room);
  updateLeader(room);
  checkScans(room);
  if (checkRematch(room)) return;

  broadcast(room, { type: 'room_state', room: serializeRoom(room) });
}

// ---------------------------------------------- Infección (Zombis vs Humanos)
function finishInfection(room, winnerSide) {
  if (room.status !== 'playing' || room.mode !== 'infection') return;
  clearRoomTimers(room);
  room.status = 'finished';
  const winner = winnerSide === 'zombies' ? '¡Los Zombis!' : '¡Los Humanos sobrevivieron!';
  broadcast(room, { type: 'game_over', winner, result: winnerSide, room: serializeRoom(room) });
}

function checkInfectionEnd(room) {
  if (room.status !== 'playing' || room.mode !== 'infection') return;
  const connected = Array.from(room.players.values()).filter((p) => p.connected !== false);
  const humans = connected.filter((p) => p.role === 'human');
  const zombies = connected.filter((p) => p.role === 'zombie');
  if (!humans.length && zombies.length) finishInfection(room, 'zombies');
  else if (!zombies.length && humans.length) finishInfection(room, 'humans');
}

// ---------------------------------------------- Rondas (eliminación)
function checkRoundEnd(room) {
  if (room.status !== 'playing' || room.roundOver) return;
  const alive = Array.from(room.players.values()).filter((p) => p.alive && p.connected !== false);
  if (alive.length > 1) return;
  finishRound(room, alive[0] || null);
}

/** Cierra una ronda (eliminación, duelo) o un set (1 vs 1): suma, y arranca la siguiente o termina. */
function finishRound(room, winner) {
  room.roundOver = true;
  if (winner) winner.wins = (winner.wins || 0) + 1;
  if (winner && winner.wins >= room.scoreLimit) {
    room.status = 'finished';
    const serialized = serializeRoom(room);
    broadcast(room, { type: 'game_over', winner: winner.name, room: serialized });
    return;
  }
  broadcast(room, {
    type: 'round_over', round: room.round, winnerId: winner?.id ?? null, winnerName: winner?.name ?? 'Nadie',
    room: serializeRoom(room),
  });
  room.roundTimer = setTimeout(() => {
    room.roundTimer = null;
    if (!rooms.has(room.id) || room.status !== 'playing') return;
    startRound(room, room.round + 1);
  }, ROUND_PAUSE_MS);
}

function startRound(room, n) {
  room.round = n;
  room.roundOver = false;
  if (room.duelTimer) { clearTimeout(room.duelTimer); room.duelTimer = null; }
  room.duelPhase = MODES[room.mode].duel ? 'holster' : null;
  room.duelShots = new Map();
  room.duelHoldUntil = 0;
  for (const p of room.players.values()) {
    if (p.respawnTimer) { clearTimeout(p.respawnTimer); p.respawnTimer = null; }
    p.hp = 100;
    p.alive = true;
    p.playing = true;
    p.duelReady = false;
    p.fouls = 0;
    p.setKills = 0;
    p.shieldUntil = 0;
  }
  broadcast(room, { type: 'round_start', round: n, room: serializeRoom(room) });
}

/** Daño de un jugador a otro (disparo o granada). Maneja muerte, puntaje, fin de partida y reaparición. */
/** Todos contra todos: quién lleva la corona. En un empate la conserva el que ya la tenía. */
function updateLeader(room) {
  if (room.mode !== 'ffa') { room.leaderId = null; return; }
  const list = Array.from(room.players.values()).filter((p) => p.playing);
  const top = Math.max(0, ...list.map((p) => p.score));
  const first = list.filter((p) => p.score === top);
  if (top < CROWN_FROM) room.leaderId = null;
  else if (first.length === 1) room.leaderId = first[0].id;
  else if (!first.some((p) => p.id === room.leaderId)) room.leaderId = null;
}

function falloff(weaponId, dist) {
  const pts = FALLOFF[weaponId];
  if (!pts || !(dist > 0)) return 1;
  if (dist <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [d0, k0] = pts[i - 1], [d1, k1] = pts[i];
    if (dist <= d1) return k0 + (k1 - k0) * ((dist - d0) / (d1 - d0));
  }
  return pts[pts.length - 1][1];
}

/** El escudo de quien reapareció se pierde al atacar. */
function dropShield(room, player) {
  if ((player.shieldUntil || 0) <= Date.now()) return;
  player.shieldUntil = 0;
  broadcast(room, { type: 'room_state', room: serializeRoom(room) });
}

/** Si la víctima tiene escudo avisa al atacante y devuelve true. */
function shielded(player, victim) {
  if ((victim.shieldUntil || 0) <= Date.now()) return false;
  send(player.ws, { type: 'shielded', victimId: victim.id, victimName: victim.name });
  return true;
}

function applyPvpDamage(room, player, victim, dmg, zone, extra = {}) {
  victim.hp = Math.max(0, victim.hp - dmg);
  broadcast(room, {
    type: 'damaged',
    attackerId: player.id,
    attackerName: player.name,
    victimId: victim.id,
    dmg,
    zone,
    hp: victim.hp,
    grenade: extra.grenade || null,
  });
  if (victim.hp > 0) return;

  victim.alive = false;
  victim.deaths++;
  player.kills++;
  player.setKills++;
  const bounty = room.mode === 'ffa' && victim.id === room.leaderId;
  if (room.mode === 'ffa') player.score += bounty ? 2 : 1;
  updateLeader(room);
  if (room.mode === 'teams' && player.team) {
    room.teamScores[player.team] = (room.teamScores[player.team] || 0) + 1;
  }

  let infectedNow = false;
  if (room.mode === 'infection' && victim.role === 'human') {
    victim.role = 'zombie';
    infectedNow = true;
  }

  let winner = null;
  if (room.mode === 'teams') {
    if (room.teamScores.red >= room.scoreLimit) winner = 'Equipo Rojo';
    else if (room.teamScores.blue >= room.scoreLimit) winner = 'Equipo Azul';
  } else if (room.mode === 'ffa' && player.score >= room.scoreLimit) {
    winner = player.name;
  }

  if (winner) room.status = 'finished';
  const serialized = serializeRoom(room);
  broadcast(room, {
    type: 'killed',
    killerId: player.id,
    killerName: player.name,
    victimId: victim.id,
    victimName: victim.name,
    zone,
    grenade: extra.grenade || null,
    killcam: extra.killcam || null,
    infected: infectedNow,
    bounty,
    room: serialized,
  });
  if (winner) {
    broadcast(room, { type: 'game_over', winner, room: serialized });
    return;
  }
  if (room.mode === 'infection') {
    checkInfectionEnd(room);
    if (room.status !== 'playing') return;
    victim.respawnTimer = setTimeout(() => {
      victim.respawnTimer = null;
      if (!rooms.has(room.id) || room.status !== 'playing') return;
      victim.hp = victim.role === 'zombie' ? 200 : 100;
      victim.alive = true;
      broadcast(room, { type: 'respawned', playerId: victim.id, room: serializeRoom(room) });
    }, infectedNow ? 3000 : 4000);
    return;
  }
  if (MODES[room.mode].rounds) {
    checkRoundEnd(room); // en eliminación y duelo no se reaparece hasta la próxima ronda
    return;
  }
  if (MODES[room.mode].setGoal && player.setKills >= MODES[room.mode].setGoal) {
    finishRound(room, player);
    return;
  }
  victim.respawnTimer = setTimeout(() => {
    victim.respawnTimer = null;
    if (!rooms.has(room.id) || room.status !== 'playing') return;
    victim.hp = 100;
    victim.alive = true;
    if (MODES[room.mode].shield) victim.shieldUntil = Date.now() + SHIELD_MS;
    broadcast(room, { type: 'respawned', playerId: victim.id, room: serializeRoom(room) });
  }, 4000);
}

function clearRoomTimers(room) {
  if (room.timer) { clearTimeout(room.timer); room.timer = null; }
  if (room.roundTimer) { clearTimeout(room.roundTimer); room.roundTimer = null; }
  if (room.duelTimer) { clearTimeout(room.duelTimer); room.duelTimer = null; }
  if (room.scanTimer) { clearTimeout(room.scanTimer); room.scanTimer = null; }
  room.scanPhase = false;
  room.endsAt = null;
  room.botStartAt = null;
  room.duelPhase = null;
  if (room.bots) room.bots.clear();
}

/** Arranca la pelea cuando fijaron todos los que están jugando y siguen conectados. */
function checkScans(room) {
  if (!room.scanPhase || room.status !== 'playing') return;
  const list = Array.from(room.players.values()).filter((p) => p.playing && p.connected !== false);
  if (list.length >= 2 && list.every((p) => p.scanned)) startFight(room);
}

/** Todos fijaron a sus rivales (o se acabó el tiempo) y empiezan a valer los tiros. */
function startFight(room) {
  if (room.scanTimer) { clearTimeout(room.scanTimer); room.scanTimer = null; }
  if (!room.scanPhase || room.status !== 'playing' || !rooms.has(room.id)) return;
  room.scanPhase = false;
  broadcast(room, { type: 'fight_start', room: serializeRoom(room) });
}

// ---------------------------------------------- Duelo del Oeste
const duelists = (room) => Array.from(room.players.values()).filter((p) => p.alive && p.connected !== false);

function duelTimer(room, fn, ms) {
  if (room.duelTimer) clearTimeout(room.duelTimer);
  room.duelTimer = setTimeout(() => {
    room.duelTimer = null;
    if (rooms.has(room.id) && room.status === 'playing' && !room.roundOver) fn(room);
  }, ms);
}

/** Los dos con el arma baja: espera un tiempo al azar y da la señal. */
function tryDuelWait(room) {
  if (room.duelPhase !== 'holster' || room.roundOver) return;
  const alive = duelists(room);
  if (alive.length < 2 || !alive.every((p) => p.duelReady)) return;
  const hold = room.duelHoldUntil - Date.now();
  if (hold > 0) { duelTimer(room, tryDuelWait, hold); return; }
  room.duelPhase = 'wait';
  broadcast(room, { type: 'duel_wait', room: serializeRoom(room) });
  duelTimer(room, () => {
    if (room.duelPhase !== 'wait') return;
    room.duelPhase = 'draw';
    room.drawAt = Date.now();
    room.duelShots = new Map();
    broadcast(room, { type: 'duel_draw', round: room.round, room: serializeRoom(room) });
    duelTimer(room, () => repeatDuel(room, 'time'), DUEL_DRAW_LIMIT_MS);
  }, 2000 + Math.random() * 2500);
}

/**
 * ¿Un aviso de "se movió antes" vale como falta? El celular deja de mandarlos cuando recibe la señal,
 * así que si llega uno con la señal recién dada es que se movió antes de verla.
 */
const duelEarly = (room) => room.duelPhase === 'wait' || (room.duelPhase === 'draw' && !room.duelShots.size);

/** Levantó el celular o disparó antes de la señal. */
function duelFoul(room, player) {
  if (room.duelTimer) { clearTimeout(room.duelTimer); room.duelTimer = null; }
  room.duelPhase = 'holster';
  room.duelHoldUntil = Date.now() + DUEL_HOLD_MS;
  player.fouls++;
  const lost = player.fouls >= DUEL_FOULS_TO_LOSE;
  if (lost) player.alive = false;
  broadcast(room, { type: 'duel_foul', playerId: player.id, name: player.name, lost, room: serializeRoom(room) });
  if (lost) checkRoundEnd(room);
  else tryDuelWait(room); // si los dos siguen con el arma baja, vuelve a esperar después de la pausa
}

/** Nadie acertó: se repite la misma ronda. */
function repeatDuel(room, reason) {
  if (room.duelTimer) { clearTimeout(room.duelTimer); room.duelTimer = null; }
  room.duelPhase = 'holster';
  room.duelHoldUntil = Date.now() + DUEL_HOLD_MS;
  room.duelShots = new Map();
  for (const p of room.players.values()) p.duelReady = false;
  broadcast(room, { type: 'duel_repeat', reason, room: serializeRoom(room) });
}

/** Tiempo de reacción medido en el celular, acotado por lo que vio el servidor. */
function duelReaction(room, t) {
  const seen = Date.now() - room.drawAt;
  const ms = Number.isFinite(t) ? t : seen;
  return Math.round(Math.max(DUEL_MIN_REACTION_MS, seen - DUEL_MAX_LAG_MS, Math.min(seen, ms)));
}

/** Cada uno tiene una bala. Con el primer acierto se espera un momento al tiro del otro. */
function duelShot(room, player, shot) {
  if (room.duelPhase !== 'draw' || room.roundOver || room.duelShots.has(player.id)) return;
  room.duelShots.set(player.id, shot);
  const allShot = duelists(room).every((p) => room.duelShots.has(p.id));
  const anyHit = Array.from(room.duelShots.values()).some((s) => s.hit);
  if (allShot) anyHit ? resolveDuel(room) : repeatDuel(room, 'miss');
  else if (shot.hit) duelTimer(room, resolveDuel, DUEL_WINDOW_MS);
}

function resolveDuel(room) {
  if (room.duelTimer) { clearTimeout(room.duelTimer); room.duelTimer = null; }
  const hits = Array.from(room.duelShots, ([id, s]) => ({ id, ...s })).filter((s) => s.hit).sort((a, b) => a.t - b.t);
  const winner = room.players.get(hits[0]?.id);
  const victim = winner && Array.from(room.players.values()).find((p) => p.id !== winner.id && p.alive);
  if (!winner || !victim) return;
  broadcast(room, {
    type: 'duel_result',
    winnerId: winner.id,
    shots: Array.from(room.duelShots, ([id, s]) => ({ id, t: s.t, hit: s.hit })),
  });
  applyPvpDamage(room, winner, victim, 100, hits[0].zone, { killcam: hits[0].killcam });
}

function ranking(room) {
  return Array.from(room.players.values())
    .map((p) => ({ id: p.id, name: p.name, score: p.score, kills: p.kills, deaths: p.deaths }))
    .sort((a, b) => b.score - a.score || b.kills - a.kills);
}

function finishBots(room, result) {
  if (room.status !== 'playing') return;
  clearRoomTimers(room);
  room.status = 'finished';
  const rank = ranking(room);
  let winner;
  if (room.mode === 'race') winner = rank[0] ? rank[0].name : '—';
  else winner = result === 'victory' ? '¡El equipo!' : 'La horda';
  const serialized = serializeRoom(room);
  broadcast(room, { type: 'game_over', winner, result, ranking: rank, room: serialized });
}

function checkHordeWipe(room) {
  const players = Array.from(room.players.values()).filter((p) => p.connected !== false);
  if (players.length && players.every((p) => p.down)) finishBots(room, 'defeat');
}

function serializeBot(b) {
  return { id: b.id, type: b.type, w: b.wave, hp: b.hp, near: b.near ?? null, downed: b.downed };
}

function spawnBot(room, type, wave, near = null) {
  const def = BOT_TYPES[type];
  if (!def) return null;
  const now = Date.now();
  const bot = {
    id: room.nextBotId++,
    type,
    wave,
    hp: def.hp,
    maxHp: def.hp,
    near,
    downed: false,
    revived: false,
    reviveAt: 0,
    summonAt: def.summon ? now + 5000 + Math.random() * 2000 : 0,
  };
  room.bots.set(bot.id, bot);
  room.botsSpawned++;
  broadcast(room, { type: 'bot_spawn', bot: serializeBot(bot) });
  return bot;
}

function activePlayers(room) {
  let n = 0;
  for (const p of room.players.values()) if (p.connected !== false) n++;
  return Math.max(1, n);
}

/** Ritmo de aparición de una sala contra bots. Corre cada BOT_TICK_MS. */
function tickBots(room, now) {
  if (room.status !== 'playing' || !room.botStartAt || now < room.botStartAt) return;
  const horde = room.mode === 'horde';
  const killed = room.totalKills;
  const progress = horde
    ? killed / room.hordeSize
    : Math.min(1, (now - room.botStartAt) / (room.duration * 1000));
  if (!horde && now >= room.endsAt) return;
  const wave = 1 + Math.floor(progress * 8);
  const budget = () => (horde ? room.hordeSize - room.botsSpawned : Infinity);

  // Zombis que se levantan
  for (const b of room.bots.values()) {
    if (b.downed && now >= b.reviveAt) {
      b.downed = false;
      b.revived = true;
      b.hp = Math.round(b.maxHp * 0.5);
    }
  }

  // Jefes: en la horda según las bajas, en la carrera uno a mitad de tiempo
  let bossDue = false;
  if (horde && room.bossMarks.length && killed >= room.bossMarks[0]) {
    room.bossMarks.shift();
    bossDue = true;
  } else if (!horde && !room.raceBossDone && progress >= 0.5) {
    room.raceBossDone = true;
    bossDue = true;
  }
  if (bossDue && budget() > 0) spawnBot(room, pickBotBoss(room.theme), wave);

  // Invocaciones de los jefes
  for (const b of [...room.bots.values()]) {
    const def = BOT_TYPES[b.type];
    if (!def.summon || now < b.summonAt) continue;
    b.summonAt = now + 6500 + Math.random() * 2000;
    for (let i = 0; i < 2 && room.bots.size < BOT_MAX_ALIVE && budget() > 0; i++) {
      spawnBot(room, def.summon, wave, b.id);
    }
  }

  // Enemigos comunes: más jugadores, más enemigos a la vez
  const players = activePlayers(room);
  const aliveFactor = 1 + BOT_ALIVE_PER_EXTRA_PLAYER * (players - 1);
  const delayFactor = BOT_SPAWN_DELAY_BY_PLAYERS[Math.min(players, BOT_SPAWN_DELAY_BY_PLAYERS.length - 1)];
  const swarm = BOT_THEMES[room.theme]?.swarm ?? 1;
  const diff = BOT_DIFFICULTY[room.difficulty] || BOT_DIFFICULTY.normal;
  const maxAlive = Math.min(BOT_MAX_ALIVE, Math.max(2, Math.round(Math.min(3 + Math.floor(progress * 4), 7) * swarm * aliveFactor * diff.alive)));
  if (room.bots.size >= maxAlive || budget() <= 0 || now < room.botNextSpawnAt) return;
  const aliveTypes = Array.from(room.bots.values(), (b) => b.type);
  spawnBot(room, pickBotType(room.theme, wave, aliveTypes), wave);
  room.botNextSpawnAt = now + ((BOT_SPAWN_MIN_MS + Math.random() * BOT_SPAWN_RAND_MS) / swarm) * delayFactor * diff.delay;
}

function streakMult(streak) {
  return streak >= 4 ? 2.5 : streak === 3 ? 2 : streak === 2 ? 1.5 : 1;
}

function sendBotSync(ws, room) {
  send(ws, { type: 'bot_sync', bots: Array.from(room.bots.values(), serializeBot) });
}

function newPlayer(ws, id, msg, team) {
  return {
    id,
    ws,
    name: sanitizeName(msg.name),
    weaponId: sanitizeWeapon(msg.weaponId),
    team,
    role: null,
    duelReady: false,
    scanned: false,
    playing: false,
    shieldUntil: 0,
    setKills: 0,
    fouls: 0,
    rematch: false,
    shirtColor: sanitizeColor(msg.shirtColor),
    hp: 100,
    alive: true,
    connected: true,
    kills: 0,
    deaths: 0,
    score: 0,
    down: false,
    wins: 0,
    streak: 0,
    lastKillAt: 0,
    respawnTimer: null,
    disconnectTimer: null,
  };
}

function removePlayerFromRoom(ws, immediate = false) {
  const { id, roomId } = ws.data;
  if (!roomId) return;
  const room = rooms.get(roomId);
  ws.data.roomId = null;
  if (!room) return;

  const player = room.players.get(id);
  if (!player) return;

  if (immediate) {
    finalizeRemove(roomId, id);
    return;
  }

  // Período de gracia de 60s por si el jugador fue a WhatsApp a compartir el link
  player.connected = false;
  checkScans(room);
  if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
  player.disconnectTimer = setTimeout(() => {
    const currentRoom = rooms.get(roomId);
    const currentPlayer = currentRoom?.players.get(id);
    if (currentPlayer && !currentPlayer.connected) {
      finalizeRemove(roomId, id);
    }
  }, 60000);

  broadcast(room, { type: 'room_state', room: serializeRoom(room) });
}

/**
 * A quién le pegó. Con los rivales fijados el celular dice quién es (`victimId`): si esa persona no
 * puede recibir el tiro no lo recibe nadie. Sin eso se adivina por el color de remera.
 */
function pickVictim(room, attacker, detectedColor, victimId = null) {
  const candidates = [];
  for (const p of room.players.values()) {
    if (p.id === attacker.id || !p.alive) continue;
    if (room.mode === 'teams' && p.team === attacker.team) continue;
    if (room.mode === 'infection' && p.role === attacker.role) continue;
    candidates.push(p);
  }
  if (!candidates.length) return null;
  if (victimId) return candidates.find((p) => p.id === victimId) || null;

  if (room.mode === '1v1' || room.mode === 'duel') return candidates[0];

  if (detectedColor) {
    const byShirt = candidates.find((p) => p.shirtColor === detectedColor);
    if (byShirt) return byShirt;
    if (room.mode === 'teams' && (detectedColor === 'red' || detectedColor === 'blue')) {
      const byTeam = candidates.find((p) => p.team === detectedColor);
      if (byTeam) return byTeam;
    }
  }
  return candidates[0];
}

/** Arranca la partida (primera vez o revancha). */
function startMatch(room) {
  room.status = 'playing';
  room.round = MODES[room.mode].rounds || MODES[room.mode].setGoal ? 1 : 0;
  room.roundOver = false;
  room.teamScores = { red: 0, blue: 0 };
  clearRoomTimers(room);
  room.totalKills = 0;
  room.remaining = room.mode === 'horde' ? room.hordeSize : null;
  room.bossMarks = room.mode === 'horde'
    ? (room.hordeSize >= 100 ? [0.5, 0.9] : [0.6]).map((f) => Math.round(room.hordeSize * f))
    : [];
  for (const p of room.players.values()) {
    if (p.respawnTimer) { clearTimeout(p.respawnTimer); p.respawnTimer = null; }
    p.hp = 100;
    p.alive = true;
    p.kills = 0;
    p.deaths = 0;
    p.score = 0;
    p.down = false;
    p.wins = 0;
    p.streak = 0;
    p.lastKillAt = 0;
    p.role = null;
    p.duelReady = false;
    p.scanned = false;
    p.playing = true;
    p.shieldUntil = 0;
    p.setKills = 0;
    p.fouls = 0;
    p.rematch = false;
  }
  room.leaderId = null;
  room.duelShots = new Map();
  room.duelHoldUntil = 0;
  room.scan = !!MODES[room.mode].scan && (room.mode !== 'ffa' || room.players.size <= FFA_SCAN_MAX_PLAYERS);
  if (room.scan) {
    room.scanPhase = true;
    room.scanTimer = setTimeout(() => startFight(room), SCAN_LIMIT_MS + SCAN_EXTRA_MS * (room.players.size - 2));
  }
  if (MODES[room.mode].duel) {
    room.duelPhase = 'holster';
  }
  if (room.mode === 'infection') {
    const list = Array.from(room.players.values());
    const zIdx = Math.floor(Math.random() * list.length);
    list.forEach((p, i) => {
      p.role = i === zIdx ? 'zombie' : 'human';
      p.hp = i === zIdx ? 200 : 100;
    });
    room.endsAt = Date.now() + 90000;
    room.timer = setTimeout(() => finishInfection(room, 'humans'), 90000);
  }
  if (MODES[room.mode].kind === 'bots') {
    room.nextBotId = 1;
    room.botsSpawned = 0;
    room.botNextSpawnAt = 0;
    room.raceBossDone = false;
    room.botStartAt = Date.now() + BOT_COUNTDOWN_MS;
  }
  if (room.mode === 'race') {
    room.endsAt = Date.now() + room.duration * 1000 + BOT_COUNTDOWN_MS;
    room.timer = setTimeout(() => finishBots(room, 'time'), room.duration * 1000 + BOT_COUNTDOWN_MS);
  }
  const serialized = serializeRoom(room);
  broadcast(room, { type: 'game_started', room: serialized });
  broadcast(room, { type: 'room_state', room: serialized });
}

/** Revancha: arranca sola cuando la aceptaron todos los que siguen conectados. */
function checkRematch(room) {
  if (room.status !== 'finished') return false;
  const list = Array.from(room.players.values()).filter((p) => p.connected !== false);
  if (list.length < MODES[room.mode].minPlayers || !list.every((p) => p.rematch)) return false;
  if (room.mode === 'teams' && !['red', 'blue'].every((t) => list.some((p) => p.team === t))) return false;
  startMatch(room);
  return true;
}

function handleMessage(ws, raw) {
  let msg;
  try {
    msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'ping') {
    send(ws, { type: 'pong' });
    return;
  }

  const playerId = ws.data.id;

  if (msg.type === 'create') {
    removePlayerFromRoom(ws);
    const mode = MODES[msg.mode] ? msg.mode : '1v1';
    const roomId = genRoomCode();
    const room = {
      id: roomId,
      mode,
      password: String(msg.password || '').trim().slice(0, 24),
      hostId: playerId,
      status: 'lobby',
      scoreLimit: MODES[mode].scoreLimit,
      teamScores: { red: 0, blue: 0 },
      theme: sanitizeTheme(msg.theme),
      duration: sanitizeDuration(msg.duration),
      hordeSize: sanitizeHorde(msg.hordeSize),
      difficulty: sanitizeDifficulty(msg.difficulty),
      remaining: null,
      totalKills: 0,
      bossMarks: [],
      bots: new Map(),
      nextBotId: 1,
      botsSpawned: 0,
      botNextSpawnAt: 0,
      botStartAt: null,
      raceBossDone: false,
      endsAt: null,
      timer: null,
      players: new Map(),
      scan: false,
      leaderId: null,
      drawAt: 0,
      duelShots: new Map(),
      duelHoldUntil: 0,
    };
    const player = newPlayer(ws, playerId, msg, mode === 'teams' ? 'red' : null);
    room.players.set(playerId, player);
    rooms.set(roomId, room);
    ws.data.roomId = roomId;
    send(ws, { type: 'joined', playerId, room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'rejoin') {
    const code = String(msg.roomId || '').trim().toUpperCase();
    const room = rooms.get(code);
    const oldId = String(msg.playerId || '');
    const existing = room?.players.get(oldId);
    if (!room || !existing) {
      send(ws, { type: 'rejoin_failed', message: 'La sala expiró' });
      return;
    }
    if (existing.disconnectTimer) {
      clearTimeout(existing.disconnectTimer);
      existing.disconnectTimer = null;
    }
    existing.ws = ws;
    existing.connected = true;
    ws.data.id = oldId;
    ws.data.roomId = room.id;
    send(ws, { type: 'joined', playerId: oldId, room: serializeRoom(room) });
    if (room.status === 'playing' && MODES[room.mode].kind === 'bots') sendBotSync(ws, room);
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'leave') {
    removePlayerFromRoom(ws, true);
    return;
  }

  if (msg.type === 'join') {
    const code = String(msg.roomId || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      send(ws, { type: 'error', message: `No existe la sala "${code}"` });
      return;
    }
    if (room.password && room.password !== String(msg.password || '').trim()) {
      send(ws, { type: 'error', message: 'Contraseña incorrecta' });
      return;
    }
    const maxP = MODES[room.mode].maxPlayers;
    if (room.players.size >= maxP) {
      send(ws, { type: 'error', message: 'La sala está llena' });
      return;
    }
    if (room.status === 'finished') {
      send(ws, { type: 'error', message: 'La partida ya terminó' });
      return;
    }

    removePlayerFromRoom(ws);
    const player = newPlayer(ws, playerId, msg, room.mode === 'teams' ? pickBalancedTeam(room) : null);
    // En medio de una partida contra personas entra sin vida: en eliminación mira como espectador
    // y juega desde la próxima ronda.
    player.alive = room.status === 'playing' && MODES[room.mode].kind === 'bots';
    room.players.set(playerId, player);
    ws.data.roomId = room.id;
    send(ws, { type: 'joined', playerId, room: serializeRoom(room) });
    if (room.status === 'playing' && MODES[room.mode].kind === 'bots') {
      send(ws, { type: 'game_started', room: serializeRoom(room) });
      sendBotSync(ws, room);
    } else if (room.status === 'playing' && MODES[room.mode].rounds) {
      send(ws, { type: 'game_started', room: serializeRoom(room) });
    }
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  const room = ws.data.roomId ? rooms.get(ws.data.roomId) : null;
  if (!room) {
    send(ws, { type: 'error', message: 'No estás en ninguna sala' });
    return;
  }
  const player = room.players.get(playerId);
  if (!player) return;

  if (msg.type === 'update_player') {
    if (msg.weaponId) player.weaponId = sanitizeWeapon(msg.weaponId);
    if (msg.shirtColor) player.shirtColor = sanitizeColor(msg.shirtColor);
    if (room.mode === 'teams' && (msg.team === 'red' || msg.team === 'blue') && room.status === 'lobby') {
      player.team = msg.team;
    }
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'room_settings') {
    if (room.hostId !== playerId || room.status === 'playing') return;
    if (msg.theme) room.theme = sanitizeTheme(msg.theme);
    if (msg.duration) room.duration = sanitizeDuration(msg.duration);
    if (msg.hordeSize) room.hordeSize = sanitizeHorde(msg.hordeSize);
    if (msg.difficulty) room.difficulty = sanitizeDifficulty(msg.difficulty);
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'start') {
    if (room.hostId !== playerId) return;
    const minP = MODES[room.mode].minPlayers;
    if (room.players.size < minP) {
      send(ws, { type: 'error', message: `Se necesitan al menos ${minP} jugadores` });
      return;
    }
    if (room.mode === 'teams') {
      const hasRed = Array.from(room.players.values()).some((p) => p.team === 'red');
      const hasBlue = Array.from(room.players.values()).some((p) => p.team === 'blue');
      if (!hasRed || !hasBlue) {
        send(ws, { type: 'error', message: 'Debe haber al menos 1 jugador en cada equipo' });
        return;
      }
    }
    startMatch(room);
    return;
  }

  if (msg.type === 'back_lobby') {
    if (room.hostId !== playerId) return;
    room.status = 'lobby';
    clearRoomTimers(room);
    room.remaining = null;
    room.totalKills = 0;
    for (const p of room.players.values()) {
      if (p.respawnTimer) { clearTimeout(p.respawnTimer); p.respawnTimer = null; }
      p.hp = 100;
      p.alive = true;
      p.kills = 0;
      p.deaths = 0;
      p.score = 0;
      p.wins = 0;
      p.down = false;
      p.playing = false;
      p.shieldUntil = 0;
      p.setKills = 0;
      p.rematch = false;
    }
    room.leaderId = null;
    room.round = 0;
    room.roundOver = false;
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'rematch') {
    if (room.status !== 'finished') return;
    player.rematch = msg.on !== false;
    if (!checkRematch(room)) broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  // ---------------------------------------------- Modos contra bots
  if (msg.type === 'bot_hit') {
    if (room.status !== 'playing' || MODES[room.mode].kind !== 'bots') return;
    const bot = room.bots.get(Number(msg.id));
    if (!bot) return; // ya lo mató otro
    const head = !!msg.head;
    const boom = !!msg.boom;
    const dmg = Math.max(0, Math.min(BOT_MAX_DMG, Math.round(Number(msg.dmg) || 0)));
    const def = BOT_TYPES[bot.type];

    if (bot.downed) bot.hp = 0; // en el piso, cualquier golpe lo remata
    else bot.hp -= dmg;

    if (bot.hp > 0) {
      broadcast(room, { type: 'bot_hp', id: bot.id, hp: bot.hp });
      return;
    }
    if (def.revive && !bot.revived && !bot.downed && !head) {
      bot.downed = true;
      bot.hp = 1;
      bot.reviveAt = Date.now() + BOT_REVIVE_MS;
      broadcast(room, { type: 'bot_down', id: bot.id, by: player.id });
      return;
    }

    // Baja confirmada: el punto es para quien llegó primero
    room.bots.delete(bot.id);
    const now = Date.now();
    player.streak = now - player.lastKillAt < 3000 ? player.streak + 1 : 1;
    player.lastKillAt = now;
    const pts = Math.round((def.points + (boom || head ? 50 : 0)) * streakMult(player.streak));
    player.kills++;
    player.score += pts;
    room.totalKills++;
    if (room.mode === 'horde') room.remaining = Math.max(0, room.hordeSize - room.totalKills);
    broadcast(room, {
      type: 'coop_update',
      eid: bot.id,
      by: player.id,
      byName: player.name,
      enemy: bot.type,
      head,
      boom,
      pts,
      streak: player.streak,
      room: serializeRoom(room),
    });
    if (room.mode === 'horde' && room.remaining <= 0) finishBots(room, 'victory');
    return;
  }

  if (msg.type === 'player_down') {
    if (room.status !== 'playing' || MODES[room.mode].kind !== 'bots') return;
    player.down = true;
    player.deaths++;
    if (room.mode === 'race') player.score = Math.max(0, player.score - 100);
    broadcast(room, { type: 'coop_down', playerId: player.id, name: player.name, room: serializeRoom(room) });
    if (room.mode === 'horde') checkHordeWipe(room);
    return;
  }

  if (msg.type === 'player_up') {
    if (room.status !== 'playing') return;
    player.down = false;
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'hit') {
    if (MODES[room.mode].kind !== 'pvp') return;
    if (room.status !== 'playing' || room.scanPhase || room.roundOver || !player.alive) return;
    const zone = msg.zone === 'head' ? 'head' : 'body';
    const killcam = typeof msg.killcam === 'string' && msg.killcam.startsWith('data:image/jpeg') && msg.killcam.length < 32000
      ? msg.killcam : null;
    if (MODES[room.mode].duel) {
      duelShot(room, player, { hit: true, t: duelReaction(room, msg.t), zone, killcam });
      return;
    }
    dropShield(room, player);
    const wId = sanitizeWeapon(msg.weaponId || player.weaponId);
    const victim = pickVictim(room, player, msg.detectedColor, msg.victimId);
    if (!victim || shielded(player, victim)) return;
    let dmg = WEAPON_DAMAGE[wId][zone];
    if (MODES[room.mode].falloff) dmg = Math.max(1, Math.round(dmg * falloff(wId, Number(msg.dist))));
    if (room.mode === 'infection' && player.role === 'zombie') dmg = zone === 'head' ? 100 : 50;
    applyPvpDamage(room, player, victim, dmg, zone, { killcam });
    return;
  }

  if (msg.type === 'shield_off') {
    dropShield(room, player);
    return;
  }

  if (msg.type === 'scan_done') {
    if (!room.scanPhase || room.status !== 'playing') return;
    player.scanned = true;
    checkScans(room);
    if (room.scanPhase) broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'miss') {
    if (MODES[room.mode].kind !== 'pvp' || room.status !== 'playing' || !player.alive) return;
    for (const p of room.players.values()) {
      if (p.id === player.id || !p.alive) continue;
      if (room.mode === 'teams' && p.team === player.team) continue;
      send(p.ws, { type: 'near_miss', attackerId: player.id });
    }
    return;
  }

  if (msg.type === 'duel_ready') {
    if (!MODES[room.mode].duel || room.status !== 'playing' || !player.alive || room.roundOver) return;
    const ready = !!msg.ready;
    if (player.duelReady === ready) return;
    player.duelReady = ready;
    if (!ready && duelEarly(room)) { duelFoul(room, player); return; }
    tryDuelWait(room);
    if (room.duelPhase === 'holster') broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  // Disparó antes de la señal
  if (msg.type === 'duel_early') {
    if (!MODES[room.mode].duel || room.status !== 'playing' || !player.alive || room.roundOver) return;
    if (duelEarly(room)) duelFoul(room, player);
    return;
  }

  if (msg.type === 'duel_miss') {
    if (!MODES[room.mode].duel || room.status !== 'playing' || !player.alive) return;
    duelShot(room, player, { hit: false, t: duelReaction(room, msg.t) });
    return;
  }

  if (msg.type === 'grenade') {
    if (MODES[room.mode].kind !== 'pvp' || MODES[room.mode].duel || room.status !== 'playing') return;
    if (room.scanPhase || room.roundOver || !player.alive) return;
    const effect = GRENADE_EFFECTS[msg.kind];
    if (!effect) return;
    dropShield(room, player);
    const victim = pickVictim(room, player, msg.detectedColor, msg.victimId);
    if (!victim || shielded(player, victim)) return;
    if (effect.status) {
      broadcast(room, { type: 'status', kind: effect.status, ms: effect.ms, victimId: victim.id, attackerId: player.id, attackerName: player.name });
    }
    if (effect.dmg > 0) applyPvpDamage(room, player, victim, effect.dmg, 'body', { grenade: msg.kind });
    return;
  }

  // Transmisión para espectadores (WebRTC): el servidor solo reenvía, el video va directo entre celulares
  if (msg.type === 'rtc') {
    const target = room.players.get(String(msg.to || ''));
    if (!target || target.id === player.id) return;
    let size = 0;
    try { size = JSON.stringify(msg.data).length; } catch { return; }
    if (size > 30000) return;
    send(target.ws, { type: 'rtc', from: player.id, data: msg.data });
  }
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.status === 'playing' && MODES[room.mode].kind === 'bots') tickBots(room, now);
  }
}, BOT_TICK_MS);

const server = Bun.serve({
  port: PORT,
  hostname: HOSTNAME,
  fetch(req, srv) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      if (srv.upgrade(req, { data: { id: crypto.randomUUID(), roomId: null } })) {
        return;
      }
      return new Response('WebSocket upgrade required', { status: 400 });
    }
    if (url.pathname === '/health' || url.pathname === '/ws/health') {
      let players = 0;
      for (const r of rooms.values()) players += r.players.size;
      return new Response(JSON.stringify({ ok: true, rooms: rooms.size, players }), {
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }
    return new Response('Game Armas WS', { status: 200 });
  },
  websocket: {
    open() {},
    message(ws, raw) {
      handleMessage(ws, raw);
    },
    close(ws) {
      removePlayerFromRoom(ws);
    },
  },
});

console.log(`Game Armas WS escuchando en http://${HOSTNAME}:${server.port}/ws`);
