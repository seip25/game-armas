const PORT = Number(process.env.PORT) || 3006;
const HOSTNAME = process.env.HOST || '127.0.0.1';

const WEAPON_DAMAGE = {
  pistola: { body: 34, head: 100 },
  rifle: { body: 20, head: 60 },
  escopeta: { body: 55, head: 100 },
};

const MODES = {
  '1v1': { kind: 'pvp', maxPlayers: 2, scoreLimit: 5, minPlayers: 2 },
  teams: { kind: 'pvp', maxPlayers: 12, scoreLimit: 10, minPlayers: 2 },
  ffa: { kind: 'pvp', maxPlayers: 12, scoreLimit: 8, minPlayers: 2 },
  // Cooperativos / contra bots: cada celular pelea contra sus propios bots y el servidor suma.
  race: { kind: 'bots', maxPlayers: 8, scoreLimit: 0, minPlayers: 1 },
  horde: { kind: 'bots', maxPlayers: 6, scoreLimit: 0, minPlayers: 1 },
};

const THEMES = new Set(['zombis', 'robots', 'aranas', 'vampiros', 'mixto']);
const DURATIONS = new Set([60, 120, 180]);
const HORDE_SIZES = new Set([30, 50, 100, 150]);

function sanitizeTheme(t) {
  return THEMES.has(t) ? t : 'zombis';
}
function sanitizeDuration(d) {
  const n = Number(d);
  return DURATIONS.has(n) ? n : 60;
}
function sanitizeHorde(h) {
  const n = Number(h);
  return HORDE_SIZES.has(n) ? n : 50;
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
    remaining: room.remaining,
    totalKills: room.totalKills,
    remainingMs: room.endsAt ? Math.max(0, room.endsAt - Date.now()) : null,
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
      shirtColor: p.shirtColor,
      hp: p.hp,
      alive: p.alive,
      connected: p.connected !== false,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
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

  broadcast(room, { type: 'room_state', room: serializeRoom(room) });
}

function clearRoomTimers(room) {
  if (room.timer) { clearTimeout(room.timer); room.timer = null; }
  room.endsAt = null;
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

function newPlayer(ws, id, msg, team) {
  return {
    id,
    ws,
    name: sanitizeName(msg.name),
    weaponId: sanitizeWeapon(msg.weaponId),
    team,
    shirtColor: sanitizeColor(msg.shirtColor),
    hp: 100,
    alive: true,
    connected: true,
    kills: 0,
    deaths: 0,
    score: 0,
    down: false,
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

function pickVictim(room, attacker, detectedColor) {
  const candidates = [];
  for (const p of room.players.values()) {
    if (p.id === attacker.id || !p.alive) continue;
    if (room.mode === 'teams' && p.team === attacker.team) continue;
    candidates.push(p);
  }
  if (!candidates.length) return null;

  if (room.mode === '1v1') return candidates[0];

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
      remaining: null,
      totalKills: 0,
      bossMarks: [],
      endsAt: null,
      timer: null,
      players: new Map(),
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
    player.alive = room.status === 'playing';
    room.players.set(playerId, player);
    ws.data.roomId = room.id;
    send(ws, { type: 'joined', playerId, room: serializeRoom(room) });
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
    room.status = 'playing';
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
    }
    if (room.mode === 'race') {
      room.endsAt = Date.now() + room.duration * 1000 + 3000; // +3 s de cuenta regresiva
      room.timer = setTimeout(() => finishBots(room, 'time'), room.duration * 1000 + 3000);
    }
    const serialized = serializeRoom(room);
    broadcast(room, { type: 'game_started', room: serialized });
    broadcast(room, { type: 'room_state', room: serialized });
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
      p.down = false;
    }
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  // ---------------------------------------------- Modos contra bots
  if (msg.type === 'bot_kill') {
    if (room.status !== 'playing' || MODES[room.mode].kind !== 'bots') return;
    const pts = Math.max(0, Math.min(3000, Math.round(Number(msg.points) || 0)));
    player.kills++;
    player.score += pts;
    room.totalKills++;
    let boss = false;
    if (room.mode === 'horde') {
      room.remaining = Math.max(0, room.remaining - 1);
      const killed = room.hordeSize - room.remaining;
      if (room.bossMarks.length && killed >= room.bossMarks[0]) {
        room.bossMarks.shift();
        boss = true;
      }
    }
    broadcast(room, {
      type: 'coop_update',
      by: player.id,
      byName: player.name,
      enemy: String(msg.enemy || '').slice(0, 24),
      head: !!msg.head,
      boss,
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
    if (room.status !== 'playing' || !player.alive) return;
    const zone = msg.zone === 'head' ? 'head' : 'body';
    const wId = sanitizeWeapon(msg.weaponId || player.weaponId);
    const dmg = WEAPON_DAMAGE[wId][zone];
    const victim = pickVictim(room, player, msg.detectedColor);
    if (!victim) return;

    victim.hp = Math.max(0, victim.hp - dmg);
    broadcast(room, {
      type: 'damaged',
      attackerId: player.id,
      attackerName: player.name,
      victimId: victim.id,
      dmg,
      zone,
      hp: victim.hp,
    });

    if (victim.hp <= 0) {
      victim.alive = false;
      victim.deaths++;
      player.kills++;
      if (room.mode === 'teams' && player.team) {
        room.teamScores[player.team] = (room.teamScores[player.team] || 0) + 1;
      }

      let winner = null;
      if (room.mode === 'teams') {
        if (room.teamScores.red >= room.scoreLimit) winner = 'Equipo Rojo';
        else if (room.teamScores.blue >= room.scoreLimit) winner = 'Equipo Azul';
      } else if (player.kills >= room.scoreLimit) {
        winner = player.name;
      }

      if (winner) {
        room.status = 'finished';
        const serialized = serializeRoom(room);
        broadcast(room, {
          type: 'killed',
          killerId: player.id,
          killerName: player.name,
          victimId: victim.id,
          victimName: victim.name,
          zone,
          room: serialized,
        });
        broadcast(room, { type: 'game_over', winner, room: serialized });
      } else {
        const serialized = serializeRoom(room);
        broadcast(room, {
          type: 'killed',
          killerId: player.id,
          killerName: player.name,
          victimId: victim.id,
          victimName: victim.name,
          zone,
          room: serialized,
        });
        victim.respawnTimer = setTimeout(() => {
          victim.respawnTimer = null;
          if (!rooms.has(room.id) || room.status !== 'playing') return;
          victim.hp = 100;
          victim.alive = true;
          broadcast(room, { type: 'respawned', playerId: victim.id, room: serializeRoom(room) });
        }, 4000);
      }
    }
  }
}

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
