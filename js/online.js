const DEFAULT_WS_URL = 'wss://vps-5161722-x.dattaweb.com/ws';

/** Cliente WebSocket para salas online (1v1, equipos, todos contra todos). */
export class OnlineClient {
  constructor(callbacks = {}) {
    this.url = new URLSearchParams(location.search).get('ws') || DEFAULT_WS_URL;
    this.cb = callbacks;
    this.ws = null;
    this.playerId = null;
    this.room = null;
    this.pingTimer = null;
  }

  connect() {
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
        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => this.send({ type: 'ping' }), 20000);
        resolve();
      });

      ws.addEventListener('message', (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg.type === 'joined') {
          this.playerId = msg.playerId;
          this.room = msg.room;
          this.cb.onState?.(msg.room, this.playerId);
        } else if (msg.type === 'room_state') {
          this.room = msg.room;
          this.cb.onState?.(msg.room, this.playerId);
        } else if (msg.type === 'game_started') {
          this.room = msg.room;
          this.cb.onStart?.(msg.room);
        } else if (msg.type === 'damaged') {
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
        } else if (msg.type === 'error') {
          this.cb.onError?.(msg.message || 'Error del servidor');
        }
      });

      ws.addEventListener('close', () => {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
        if (this.ws === ws) {
          this.ws = null;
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

  disconnect() {
    clearInterval(this.pingTimer);
    this.pingTimer = null;
    if (this.ws) {
      const ws = this.ws;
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

  createRoom({ name, mode, password, weaponId, shirtColor }) {
    this.send({ type: 'create', name, mode, password, weaponId, shirtColor });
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

  sendHit(zone, weaponId, detectedColor) {
    this.send({ type: 'hit', zone, weaponId, detectedColor });
  }

  backToLobby() {
    this.send({ type: 'back_lobby' });
  }
}
