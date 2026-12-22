const DEFAULT_WS_URL = 'wss://vps-5161722-x.dattaweb.com/ws';

/** Cliente WebSocket para salas online (1v1, equipos, todos contra todos, carrera y horda) con reconexión automática. */
export class OnlineClient {
  constructor(callbacks = {}) {
    this.url = new URLSearchParams(location.search).get('ws') || DEFAULT_WS_URL;
    this.cb = callbacks;
    this.ws = null;
    this.playerId = null;
    this.room = null;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.manualClose = false;
    this.lastSession = null; // { roomId, playerId }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && !this.manualClose && this.lastSession) {
        if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
          clearTimeout(this.reconnectTimer);
          this._tryRejoin();
        }
      }
    });
  }

  connect() {
    this.manualClose = false;
    clearTimeout(this.reconnectTimer);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((res, rej) => {
        this.ws.addEventListener('open', () => res(), { once: true });
        this.ws.addEventListener('error', () => rej(new Error('Error de conexión')), { once: true });
      });
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.url);
      this.ws = ws;

      ws.addEventListener('open', () => {
        settled = true;
        this.reconnectAttempts = 0;
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => this.send({ type: 'ping' }), 20000);
        resolve();
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.room) msg.room.at = performance.now(); // para descontar los tiempos que vienen en ms
        if (msg.type === 'joined') {
          this.playerId = msg.playerId;
          this.room = msg.room;
          this.lastSession = { roomId: msg.room.id, playerId: msg.playerId };
          this.cb.onState?.(msg.room, this.playerId);
        } else if (msg.type === 'room_state') {
          this.room = msg.room;
          this.cb.onState?.(msg.room, this.playerId);
        } else if (msg.type === 'game_started') {
          this.room = msg.room;
          this.cb.onStart?.(msg.room);
        } else if (msg.type === 'damaged') {
          const hurt = this.room?.players.find((p) => p.id === msg.victimId);
          if (hurt) hurt.hp = msg.hp; // barra de vida sobre el rival
          this.cb.onDamaged?.(msg);
        } else if (msg.type === 'killed') {
          this.room = msg.room;
          this.cb.onKilled?.(msg);
        } else if (msg.type === 'respawned') {
          this.room = msg.room;
          this.cb.onRespawned?.(msg);
        } else if (msg.type === 'game_over') {
          this.room = msg.room;
          this.cb.onGameOver?.(msg);
        } else if (msg.type === 'coop_update') {
          this.room = msg.room;
          this.cb.onCoopUpdate?.(msg);
        } else if (msg.type === 'round_over') {
          this.room = msg.room;
          this.cb.onRoundOver?.(msg);
        } else if (msg.type === 'round_start') {
          this.room = msg.room;
          this.cb.onRoundStart?.(msg);
        } else if (msg.type === 'status') {
          this.cb.onStatus?.(msg);
        } else if (msg.type === 'near_miss') {
          this.cb.onNearMiss?.(msg);
        } else if (msg.type === 'fight_start') {
          this.room = msg.room;
          this.cb.onFightStart?.(msg);
        } else if (msg.type === 'shielded') {
          this.cb.onShielded?.(msg);
        } else if (msg.type === 'duel_foul') {
          this.room = msg.room;
          this.cb.onDuelFoul?.(msg);
        } else if (msg.type === 'duel_repeat') {
          this.room = msg.room;
          this.cb.onDuelRepeat?.(msg);
        } else if (msg.type === 'duel_result') {
          this.cb.onDuelResult?.(msg);
        } else if (msg.type === 'duel_wait') {
          this.room = msg.room;
          this.cb.onDuelWait?.(msg);
        } else if (msg.type === 'duel_draw') {
          this.room = msg.room;
          this.cb.onDuelDraw?.(msg);
        } else if (msg.type === 'rtc') {
          this.cb.onRtc?.(msg.from, msg.data);
        } else if (msg.type === 'bot_spawn') {
          this.cb.onBotSpawn?.(msg.bot);
        } else if (msg.type === 'bot_hp') {
          this.cb.onBotHp?.(msg);
        } else if (msg.type === 'bot_down') {
          this.cb.onBotDown?.(msg);
        } else if (msg.type === 'bot_sync') {
          this.cb.onBotSync?.(msg.bots || []);
        } else if (msg.type === 'coop_down') {
          this.room = msg.room;
          this.cb.onCoopDown?.(msg);
        } else if (msg.type === 'rejoin_failed') {
          this.lastSession = null;
          this.manualClose = true;
          this.disconnect();
          this.cb.onClose?.(msg.message || 'La sala expiró');
        } else if (msg.type === 'error') {
          this.cb.onError?.(msg.message || 'Error del servidor');
        }
      });

      ws.addEventListener('close', () => {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
        if (this.ws !== ws) return;
        this.ws = null;
        if (!this.manualClose && this.lastSession) {
          this._scheduleReconnect();
        } else {
          this.room = null;
          this.cb.onClose?.();
        }
      });

      ws.addEventListener('error', () => {
        if (!settled) {
          settled = true;
          reject(new Error('No se pudo conectar al servidor online'));
        }
      });
    });
  }

  _scheduleReconnect() {
    if (this.manualClose || !this.lastSession) return;
    if (this.reconnectAttempts >= 12) {
      this.lastSession = null;
      this.room = null;
      this.cb.onClose?.('Se perdió la conexión con la sala');
      return;
    }
    const delays = [500, 1500, 3000, 5000];
    const delay = delays[Math.min(this.reconnectAttempts, delays.length - 1)];
    this.reconnectAttempts++;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this._tryRejoin(), delay);
  }

  async _tryRejoin() {
    if (this.manualClose || !this.lastSession) return;
    const { roomId, playerId } = this.lastSession;
    try {
      await this.connect();
      this.send({ type: 'rejoin', roomId, playerId });
    } catch {
      this._scheduleReconnect();
    }
  }

  disconnect() {
    this.manualClose = true;
    this.lastSession = null;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.ws) {
      const ws = this.ws;
      if (ws.readyState === WebSocket.OPEN) {
        try { ws.send(JSON.stringify({ type: 'leave' })); } catch { /* noop */ }
      }
      this.ws = null;
      this.room = null;
      this.playerId = null;
      try { ws.close(); } catch { /* noop */ }
    }
  }

  send(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  createRoom({ name, mode, password, weaponId, shirtColor, theme, duration, hordeSize, difficulty }) {
    this.send({ type: 'create', name, mode, password, weaponId, shirtColor, theme, duration, hordeSize, difficulty });
  }

  setRoomSettings(settings) {
    this.send({ type: 'room_settings', ...settings });
  }

  /** Daño a un enemigo compartido. El servidor decide si muere y para quién es la baja. */
  sendBotHit(id, dmg, head, boom) {
    this.send({ type: 'bot_hit', id, dmg, head, boom });
  }

  /** Granada online contra personas: a quién le cayó (o el color de remera, si no se fijó a nadie). */
  sendGrenade(kind, detectedColor, victimId = null) {
    this.send({ type: 'grenade', kind, detectedColor, victimId });
  }

  /** Mensajes de WebRTC (transmisión para espectadores) reenviados por el servidor. */
  sendRtc(to, data) {
    this.send({ type: 'rtc', to, data });
  }

  sendDown() {
    this.send({ type: 'player_down' });
  }

  sendUp() {
    this.send({ type: 'player_up' });
  }

  joinRoom({ roomId, password, name, weaponId, shirtColor }) {
    this.send({ type: 'join', roomId, password, name, weaponId, shirtColor });
  }

  updatePlayer(data) {
    this.send({ type: 'update_player', ...data });
  }

  startGame() {
    this.send({ type: 'start' });
  }

  /** `extra`: { victimId, dist (metros), t (duelo: ms desde la señal) }. */
  sendHit(zone, weaponId, detectedColor, killcam = null, extra = {}) {
    this.send({ type: 'hit', zone, weaponId, detectedColor, killcam, ...extra });
  }

  /** Disparó: se terminó el escudo de reaparición. */
  sendShieldOff() {
    this.send({ type: 'shield_off' });
  }

  sendMiss() {
    this.send({ type: 'miss' });
  }

  /** Ya fijó a sus rivales. La pelea arranca cuando lo hicieron todos. */
  sendScanDone() {
    this.send({ type: 'scan_done' });
  }

  sendDuelReady(ready) {
    this.send({ type: 'duel_ready', ready: !!ready });
  }

  /** Duelo: disparó antes de la señal. */
  sendDuelEarly() {
    this.send({ type: 'duel_early' });
  }

  /** Duelo: gastó la bala sin acertar. */
  sendDuelMiss(t) {
    this.send({ type: 'duel_miss', t });
  }

  /** Quiere revancha (o se arrepintió). Arranca cuando la aceptan todos. */
  sendRematch(on) {
    this.send({ type: 'rematch', on: !!on });
  }

  backToLobby() {
    this.send({ type: 'back_lobby' });
  }
}
