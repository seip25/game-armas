/**
 * Transmisión en vivo para espectadores con WebRTC.
 *
 * El video va directo de celular a celular; el servidor WebSocket solo reenvía los mensajes
 * para conectarse (oferta, respuesta y candidatos ICE). Sin servidor TURN funciona bien en la
 * misma red Wi-Fi; entre redes móviles distintas puede no conectar.
 *
 * Cada celular cumple dos papeles:
 * - Emisor: cuando un espectador le pide video, le manda su cámara (o, sin cámara, la vista del juego).
 * - Espectador: pide el video de un jugador vivo y lo muestra.
 */
const RTC_CONFIG = {
  iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }],
};
const MAX_BITRATE = 700_000;
const MAX_FPS = 20;

export class StreamHub {
  /**
   * @param {(to: string, data: object) => void} sendRtc  envía un mensaje a otro jugador por el servidor
   * @param {() => MediaStream|null} getLocalStream       qué transmitir cuando alguien mira
   * @param {{ onRemoteStream?: (stream: MediaStream) => void, onStatus?: (text: string) => void }} cb
   */
  constructor(sendRtc, getLocalStream, cb = {}) {
    this.sendRtc = sendRtc;
    this.getLocalStream = getLocalStream;
    this.cb = cb;
    this.outgoing = new Map(); // espectadorId → { pc, pending }
    this.watch = null;         // { targetId, pc, pending, timer }
  }

  // ------------------------------------------------ Espectador
  /** Empieza a mirar a un jugador. */
  watchPlayer(targetId) {
    this.stopWatching();
    this.watch = { targetId, pc: null, pending: [], timer: null };
    this.cb.onStatus?.('Conectando…');
    this.sendRtc(targetId, { t: 'watch' });
    this.watch.timer = setTimeout(() => {
      if (this.watch?.targetId === targetId && !this.watch.connected) this.cb.onStatus?.('No se pudo conectar el video');
    }, 9000);
  }

  stopWatching() {
    const w = this.watch;
    if (!w) return;
    this.watch = null;
    clearTimeout(w.timer);
    try { w.pc?.close(); } catch { /* noop */ }
    this.sendRtc(w.targetId, { t: 'stop' });
  }

  async _onOffer(from, sdp) {
    const w = this.watch;
    if (!w || w.targetId !== from) { this.sendRtc(from, { t: 'stop' }); return; }
    try { w.pc?.close(); } catch { /* noop */ }
    const pc = new RTCPeerConnection(RTC_CONFIG);
    w.pc = pc;
    w.pending = w.pending || [];
    pc.ontrack = (e) => {
      const stream = e.streams[0] || new MediaStream([e.track]);
      w.connected = true;
      this.cb.onRemoteStream?.(stream);
      this.cb.onStatus?.('');
    };
    pc.onicecandidate = (e) => { if (e.candidate) this.sendRtc(from, { t: 'ice', c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => {
      if (this.watch !== w) return;
      if (pc.connectionState === 'failed') this.cb.onStatus?.('Se cortó el video');
    };
    await pc.setRemoteDescription(sdp);
    await this._flush(pc, w);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    this.sendRtc(from, { t: 'answer', sdp: pc.localDescription.toJSON() });
  }

  // ------------------------------------------------ Emisor
  async _onWatchRequest(from) {
    this._closeOutgoing(from);
    const stream = this.getLocalStream();
    const track = stream?.getVideoTracks().find(t => t.readyState === 'live');
    if (!track) { this.sendRtc(from, { t: 'nostream' }); return; }
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const entry = { pc, pending: [] };
    this.outgoing.set(from, entry);
    const sender = pc.addTrack(track, stream);
    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) params.encodings = [{}];
      params.encodings[0].maxBitrate = MAX_BITRATE;
      params.encodings[0].maxFramerate = MAX_FPS;
      await sender.setParameters(params);
    } catch { /* algunos navegadores no lo permiten antes de conectar */ }
    pc.onicecandidate = (e) => { if (e.candidate) this.sendRtc(from, { t: 'ice', c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this._closeOutgoing(from);
    };
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.sendRtc(from, { t: 'offer', sdp: pc.localDescription.toJSON() });
  }

  _closeOutgoing(id) {
    const entry = this.outgoing.get(id);
    if (!entry) return;
    this.outgoing.delete(id);
    try { entry.pc.close(); } catch { /* noop */ }
  }

  /** Deja de transmitir a todos (por ejemplo al morir o al salir). */
  stopAllOutgoing() {
    for (const id of [...this.outgoing.keys()]) this._closeOutgoing(id);
  }

  closeAll() {
    this.stopWatching();
    this.stopAllOutgoing();
  }

  // ------------------------------------------------ Mensajes
  async handle(from, data) {
    if (!data || typeof data.t !== 'string') return;
    try {
      if (data.t === 'watch') await this._onWatchRequest(from);
      else if (data.t === 'stop') this._closeOutgoing(from);
      else if (data.t === 'offer') await this._onOffer(from, data.sdp);
      else if (data.t === 'answer') {
        const entry = this.outgoing.get(from);
        if (entry) { await entry.pc.setRemoteDescription(data.sdp); await this._flush(entry.pc, entry); }
      } else if (data.t === 'ice') {
        const target = this.watch?.targetId === from ? this.watch : this.outgoing.get(from);
        if (!target) return;
        if (target.pc?.remoteDescription) await target.pc.addIceCandidate(data.c);
        else (target.pending ||= []).push(data.c);
      } else if (data.t === 'nostream') {
        if (this.watch?.targetId === from) this.cb.onStatus?.('Ese jugador no tiene cámara');
      }
    } catch (e) {
      console.warn('WebRTC', e);
    }
  }

  async _flush(pc, holder) {
    const list = holder.pending || [];
    holder.pending = [];
    for (const c of list) {
      try { await pc.addIceCandidate(c); } catch { /* candidato viejo */ }
    }
  }
}
