const PORT = Number(process.env.PORT) || 3006;
const HOSTNAME = process.env.HOST || '127.0.0.1';

const WEAPON_DAMAGE = {
  pistola: { body: 34, head: 100 },
  rifle: { body: 20, head: 60 },
  escopeta: { body: 55, head: 100 },
};

const MODES = {
  '1v1': { maxPlayers: 2, scoreLimit: 5 },
  teams: { maxPlayers: 12, scoreLimit: 10 },
  ffa: { maxPlayers: 12, scoreLimit: 8 },
};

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
    rooms.delete(roomId);
    return;
  }

  if (room.hostId === playerId) {
    const first = room.players.values().next().value;
    if (first) room.hostId = first.id;
  }

  if (room.status === 'playing' && room.players.size < 2) {
    room.status = 'lobby';
  }

  broadcast(room, { type: 'room_state', room: serializeRoom(room) });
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
      players: new Map(),
    };
    const player = {
      id: playerId,
      ws,
      name: sanitizeName(msg.name),
      weaponId: sanitizeWeapon(msg.weaponId),
      team: mode === 'teams' ? 'red' : null,
      shirtColor: sanitizeColor(msg.shirtColor),
      hp: 100,
      alive: true,
      connected: true,
      kills: 0,
      deaths: 0,
      respawnTimer: null,
      disconnectTimer: null,
    };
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
    const player = {
      id: playerId,
      ws,
      name: sanitizeName(msg.name),
      weaponId: sanitizeWeapon(msg.weaponId),
      team: room.mode === 'teams' ? pickBalancedTeam(room) : null,
      shirtColor: sanitizeColor(msg.shirtColor),
      hp: 100,
      alive: room.status === 'playing',
      connected: true,
      kills: 0,
      deaths: 0,
      respawnTimer: null,
      disconnectTimer: null,
    };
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

  if (msg.type === 'start') {
    if (room.hostId !== playerId) return;
    if (room.players.size < 2) {
      send(ws, { type: 'error', message: 'Se necesitan al menos 2 jugadores' });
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
    for (const p of room.players.values()) {
      if (p.respawnTimer) { clearTimeout(p.respawnTimer); p.respawnTimer = null; }
      p.hp = 100;
      p.alive = true;
      p.kills = 0;
      p.deaths = 0;
    }
    const serialized = serializeRoom(room);
    broadcast(room, { type: 'game_started', room: serialized });
    broadcast(room, { type: 'room_state', room: serialized });
    return;
  }

  if (msg.type === 'back_lobby') {
    if (room.hostId !== playerId) return;
    room.status = 'lobby';
    for (const p of room.players.values()) {
      if (p.respawnTimer) { clearTimeout(p.respawnTimer); p.respawnTimer = null; }
      p.hp = 100;
      p.alive = true;
      p.kills = 0;
      p.deaths = 0;
    }
    broadcast(room, { type: 'room_state', room: serializeRoom(room) });
    return;
  }

  if (msg.type === 'hit') {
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
