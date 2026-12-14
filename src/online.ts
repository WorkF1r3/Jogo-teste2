// Parte 8: online com amigos — transporte WebRTC ponto a ponto (PeerJS).
// Sem servidor próprio, sem conta e sem Firebase: a sinalização pública
// gratuita do PeerJS só apresenta os aparelhos; a partida trafega direto
// entre os celulares (data channel), com um jogador como anfitrião
// autoritativo. A biblioteca vai embutida no APK (sem CDN em tempo de jogo).

import Peer, { util, type DataConnection } from 'peerjs';
import {
  ONLINE_MAX_PLAYERS, ONLINE_VERSION, RateLimiter, hostPeerId, makeGuestToken,
  makeMatchId, makeRoomCode, normalizeRoomCode, parseGuestMessage,
  parseHostMessage, sanitizeChatText, teamForGuestIndex,
  type HostMessage, type OnlineConfig, type OnlineHumanSetup,
  type OnlinePlayerInfo, type RemoteInput,
} from './onlineLogic.ts';

export interface OnlineIdentity {
  name: string;
  character: string;
  jacket: number;
  outfit: string;
  backpack: string;
  clanTag: string;
  weaponSkins: Record<string, string>;
}

export interface OnlineCallbacks {
  onStatus(text: string): void;
  onRoom(players: OnlinePlayerInfo[], config: OnlineConfig): void;
  onChat(from: string, text: string): void;
  onStart(matchId: string, config: OnlineConfig, humans: OnlineHumanSetup[], seed: number): void;
  onSnap(snap: unknown): void;
  onEnd(matchId: string, mode: 'br' | 'cs' | 'zombies', result: unknown): void;
  onHostLeft(reason: string): void;
  onError(message: string): void;
  /** Anfitrião: entrada validada de um convidado. */
  onGuestInput(id: string, input: RemoteInput): void;
  onGuestBuy(id: string, itemId: string): void;
  /** Anfitrião: convidado caiu (vira bot) ou voltou. */
  onGuestConnection(id: string, connected: boolean): void;
  onPing(ms: number | null): void;
}

const TOKEN_KEY = 'ilha_bermuda_online_token';

function guestToken(): string {
  try {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (saved && /^g[a-z0-9]{8,24}$/.test(saved)) return saved;
    const token = makeGuestToken();
    localStorage.setItem(TOKEN_KEY, token);
    return token;
  } catch {
    return makeGuestToken();
  }
}

function iceConfig(): { iceServers: RTCIceServer[] } {
  const defaults = (util.defaultConfig.iceServers ?? []) as RTCIceServer[];
  return {
    iceServers: [
      ...defaults,
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };
}

interface GuestConn {
  conn: DataConnection;
  limiter: RateLimiter;
  chatLimiter: RateLimiter;
  helloTimer: number;
}

export class OnlineSession {
  role: 'host' | 'guest' = 'guest';
  code = '';
  selfId = '';
  config: OnlineConfig = { mode: 'br', csMap: 'vilarejo', zombieDifficulty: 'normal', brMap: 'bermuda' };
  players: OnlinePlayerInfo[] = [];
  inMatch = false;
  matchId = '';
  pingMs: number | null = null;

  private peer: Peer | null = null;
  private identity: OnlineIdentity | null = null;
  private cb: OnlineCallbacks | null = null;
  private guestConns = new Map<string, GuestConn>(); // anfitrião: por token
  private hostConn: DataConnection | null = null; // convidado
  private hostLimiter = new RateLimiter(80);
  private pingTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private hostGone = false;
  private closed = false;
  private lastStart: { matchId: string; config: OnlineConfig; humans: OnlineHumanSetup[]; seed: number } | null = null;
  private guestIdentities = new Map<string, OnlineIdentity>();

  static supported(): boolean {
    return typeof RTCPeerConnection !== 'undefined'
      && typeof RTCDataChannel !== 'undefined';
  }

  /* ---------------- anfitrião ---------------- */

  async createRoom(
    identity: OnlineIdentity, config: OnlineConfig, cb: OnlineCallbacks,
  ): Promise<string> {
    this.role = 'host';
    this.identity = identity;
    this.cb = cb;
    this.config = config;
    this.selfId = 'host';
    this.players = [{
      id: 'host', name: identity.name, character: identity.character,
      jacket: identity.jacket, outfit: identity.outfit, backpack: identity.backpack, clanTag: identity.clanTag,
      host: true, ready: true, connected: true, team: 'us',
    }];
    // código aleatório; se colidir com outra sala, sorteia outro
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = makeRoomCode();
      try {
        await this.openPeer(hostPeerId(code));
        this.code = code;
        cb.onStatus(`Sala criada! Código ${code} — mande para seus amigos.`);
        cb.onRoom(this.players, this.config);
        return code;
      } catch (err) {
        if ((err as { type?: string }).type === 'unavailable-id') continue;
        throw err;
      }
    }
    throw new Error('Não consegui criar a sala agora. Tente de novo.');
  }

  private openPeer(id: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const peer = new Peer(id, { config: iceConfig(), debug: 0 });
      this.peer = peer;
      const timeout = window.setTimeout(() => {
        reject(new Error('A sinalização gratuita não respondeu. Confira a internet e tente de novo.'));
      }, 15000);
      let opened = false;
      peer.on('open', () => {
        opened = true;
        window.clearTimeout(timeout);
        resolve();
      });
      peer.on('close', () => {
        if (!opened) {
          window.clearTimeout(timeout);
          // código colidiu com outra sala (ou sinalização fechou): tenta outro
          reject(Object.assign(
            new Error('A sinalização gratuita fechou a conexão. Confira a internet e tente de novo.'),
            { type: 'unavailable-id' }));
        }
      });
      peer.on('error', (err) => {
        window.clearTimeout(timeout);
        const type = (err as { type?: string }).type ?? '';
        if (type === 'unavailable-id' && this.role === 'host' && !this.code) {
          reject(err);
          return;
        }
        this.handlePeerError(type);
      });
      peer.on('disconnected', () => {
        // sinalização caiu, mas os data channels existentes continuam
        this.cb?.onStatus('Sinalização instável — tentando reconectar...');
        try { peer.reconnect(); } catch { /* segue sem sinalização */ }
      });
      peer.on('connection', (conn) => this.acceptGuest(conn));
    });
  }

  private handlePeerError(type: string): void {
    if (this.closed) return;
    if (type === 'peer-unavailable') {
      this.cb?.onError('Sala não encontrada. Confira o código e se o anfitrião está com a sala aberta.');
    } else if (type === 'browser-incompatible' || type === 'webrtc') {
      this.cb?.onError('Este aparelho/navegador não suporta WebRTC, necessário para o online.');
    } else if (type === 'network' || type === 'server-error' || type === 'socket-error'
      || type === 'socket-closed') {
      this.cb?.onStatus('Sem conexão com a sinalização gratuita. Confira a internet.');
    } else if (type) {
      this.cb?.onStatus(`Aviso de conexão (${type}).`);
    }
  }

  private acceptGuest(conn: DataConnection): void {
    if (this.role !== 'host' || this.closed) {
      conn.close();
      return;
    }
    const entry: GuestConn = {
      conn,
      limiter: new RateLimiter(90),
      chatLimiter: new RateLimiter(3),
      helloTimer: window.setTimeout(() => {
        if (![...this.guestConns.values()].includes(entry)) conn.close();
      }, 10000),
    };
    conn.on('data', (data) => {
      if (!entry.limiter.allow(Date.now())) return;
      const msg = parseGuestMessage(data);
      if (!msg) return;
      if (msg.type === 'hello') {
        this.handleHello(entry, msg);
        return;
      }
      const id = [...this.guestConns.entries()]
        .find(([, v]) => v === entry)?.[0];
      if (!id) return; // sem hello válido, ignora o resto
      const player = this.players.find((p) => p.id === id);
      if (!player) return;
      switch (msg.type) {
        case 'ready':
          player.ready = msg.ready;
          this.broadcastRoom();
          break;
        case 'chat':
          if (entry.chatLimiter.allow(Date.now())) {
            this.cb?.onChat(player.name, msg.text);
            this.broadcast({ type: 'chat', from: player.name, text: msg.text });
          }
          break;
        case 'input':
          if (this.inMatch) this.cb?.onGuestInput(id, msg.input);
          break;
        case 'buy':
          if (this.inMatch) this.cb?.onGuestBuy(id, msg.id);
          break;
        case 'ping':
          this.sendTo(id, { type: 'pong', t: msg.t });
          break;
        case 'leave':
          this.dropGuest(id, true);
          break;
        default:
          break;
      }
    });
    conn.on('close', () => {
      const id = [...this.guestConns.entries()]
        .find(([, v]) => v === entry)?.[0];
      if (id) this.dropGuest(id, false);
    });
    conn.on('error', () => {
      const id = [...this.guestConns.entries()]
        .find(([, v]) => v === entry)?.[0];
      if (id) this.dropGuest(id, false);
    });
  }

  private handleHello(
    entry: GuestConn,
    msg: Extract<ReturnType<typeof parseGuestMessage>, { type: 'hello' }>,
  ): void {
    window.clearTimeout(entry.helloTimer);
    if (msg.version !== ONLINE_VERSION) {
      entry.conn.send(JSON.stringify({
        type: 'error',
        message: 'Versão diferente do jogo! Todos precisam do mesmo APK (Parte 13).',
      } satisfies HostMessage));
      window.setTimeout(() => entry.conn.close(), 300);
      return;
    }
    const existing = this.players.find((p) => p.id === msg.token);
    if (!existing && this.players.length >= ONLINE_MAX_PLAYERS) {
      entry.conn.send(JSON.stringify({
        type: 'error', message: 'Sala cheia (máximo de 4 jogadores).',
      } satisfies HostMessage));
      window.setTimeout(() => entry.conn.close(), 300);
      return;
    }
    // reconexão do mesmo amigo: troca a conexão antiga pela nova
    const old = this.guestConns.get(msg.token);
    if (old && old !== entry) {
      try { old.conn.close(); } catch { /* já fechada */ }
    }
    this.guestConns.set(msg.token, entry);
    this.guestIdentities.set(msg.token, {
      name: msg.name, character: msg.character, jacket: msg.jacket,
      outfit: msg.outfit, backpack: msg.backpack, clanTag: msg.clanTag, weaponSkins: msg.weaponSkins,
    });
    if (existing) {
      existing.name = msg.name;
      existing.character = msg.character;
      existing.jacket = msg.jacket;
      existing.outfit = msg.outfit;
      existing.backpack = msg.backpack;
      existing.clanTag = msg.clanTag;
      existing.connected = true;
    } else {
      const guestIndex = this.players.filter((p) => !p.host).length;
      this.players.push({
        id: msg.token, name: msg.name, character: msg.character,
        jacket: msg.jacket, outfit: msg.outfit, backpack: msg.backpack, clanTag: msg.clanTag,
        host: false, ready: false, connected: true,
        team: this.config.mode !== 'cs' ? 'us' : teamForGuestIndex(guestIndex),
      });
    }
    this.sendTo(msg.token, {
      type: 'welcome', code: this.code, selfId: msg.token,
      config: this.config, players: this.players, inMatch: this.inMatch,
    });
    this.broadcastRoom();
    if (existing && this.inMatch && this.lastStart) {
      // voltou no meio da partida: reenvia o início para reconstruir a tela
      this.sendTo(msg.token, { type: 'start', ...this.lastStart });
      this.cb?.onGuestConnection(msg.token, true);
      this.cb?.onStatus(`${msg.name} voltou para a partida!`);
    } else if (!existing) {
      this.cb?.onStatus(`${msg.name} entrou na sala!`);
      this.cb?.onChat('Sistema', `${msg.name} entrou na sala 👋`);
    }
  }

  private dropGuest(id: string, intentional: boolean): void {
    const player = this.players.find((p) => p.id === id);
    this.guestConns.delete(id);
    if (!player) return;
    if (this.inMatch && !intentional) {
      // mantém a vaga: personagem vira bot e ele pode voltar com o código
      player.connected = false;
      player.ready = false;
      this.broadcastRoom();
      this.cb?.onGuestConnection(id, false);
      this.cb?.onStatus(`${player.name} caiu — personagem virou bot. Ele pode voltar com o mesmo código.`);
    } else {
      this.players = this.players.filter((p) => p.id !== id);
      this.guestIdentities.delete(id);
      this.broadcastRoom();
      if (this.inMatch) this.cb?.onGuestConnection(id, false);
      this.cb?.onStatus(`${player.name} saiu da sala.`);
    }
  }

  setConfig(config: OnlineConfig): void {
    if (this.role !== 'host') return;
    this.config = config;
    // times do CS dependem do modo; zumbi é todo mundo junto
    let guestIndex = 0;
    for (const player of this.players) {
      if (player.host) { player.team = 'us'; continue; }
      player.team = config.mode !== 'cs'
        ? 'us' : teamForGuestIndex(guestIndex);
      guestIndex += 1;
    }
    this.broadcastRoom();
  }

  /** Anfitrião começa a partida com quem está conectado. */
  startMatch(): { matchId: string; humans: OnlineHumanSetup[]; seed: number } {
    const humans: OnlineHumanSetup[] = this.players
      .filter((p) => p.host || p.connected)
      .map((p) => {
        const identity = p.host ? this.identity! : this.guestIdentities.get(p.id);
        return {
          id: p.id,
          name: p.name,
          character: p.character,
          jacket: p.jacket,
          outfit: p.outfit,
          backpack: p.backpack,
          clanTag: p.clanTag,
          team: this.config.mode !== 'cs' || p.team === 'us'
            ? 'ally' as const : 'enemy' as const,
          weaponSkins: identity?.weaponSkins ?? {},
        };
      });
    this.matchId = makeMatchId(this.code);
    const seed = Math.floor(Math.random() * 1e9);
    this.inMatch = true;
    this.lastStart = {
      matchId: this.matchId, config: this.config, humans, seed,
    };
    this.broadcast({ type: 'start', ...this.lastStart });
    return { matchId: this.matchId, humans, seed };
  }

  sendSnap(guestId: string, snap: unknown): void {
    this.sendTo(guestId, { type: 'snap', snap });
  }

  sendEnd(guestId: string, mode: 'br' | 'cs' | 'zombies', result: unknown): void {
    this.sendTo(guestId, {
      type: 'end', matchId: this.matchId, mode, result,
    });
  }

  /** Anfitrião: partida acabou, volta todo mundo para a sala. */
  finishMatchToRoom(): void {
    this.inMatch = false;
    this.lastStart = null;
    for (const player of this.players) {
      if (!player.host) player.ready = false;
    }
    // quem caiu e não voltou perde a vaga ao voltar para a sala
    this.players = this.players.filter((p) => p.host || p.connected);
    this.broadcastRoom();
  }

  private broadcastRoom(): void {
    this.cb?.onRoom(this.players, this.config);
    this.broadcast({ type: 'room', config: this.config, players: this.players });
  }

  private broadcast(msg: HostMessage): void {
    const raw = JSON.stringify(msg);
    for (const entry of this.guestConns.values()) {
      try { entry.conn.send(raw); } catch { /* conexão caindo */ }
    }
  }

  private sendTo(id: string, msg: HostMessage): void {
    const entry = this.guestConns.get(id);
    if (!entry) return;
    try { entry.conn.send(JSON.stringify(msg)); } catch { /* conexão caindo */ }
  }

  /* ---------------- convidado ---------------- */

  async joinRoom(
    rawCode: string, identity: OnlineIdentity, cb: OnlineCallbacks,
  ): Promise<void> {
    const code = normalizeRoomCode(rawCode);
    if (!code) throw new Error('Código inválido: são 6 letras/números, sem 0, O, 1, I ou L.');
    this.role = 'guest';
    this.identity = identity;
    this.cb = cb;
    this.code = code;
    this.selfId = guestToken();
    await this.openPeer(`ilha-bermuda-v8-${code.toLowerCase()}-${this.selfId}`);
    await this.connectToHost();
  }

  private connectToHost(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.peer) {
        reject(new Error('Sem conexão de sinalização.'));
        return;
      }
      const conn = this.peer.connect(hostPeerId(this.code), {
        reliable: true,
      });
      this.hostConn = conn;
      let settled = false;
      const timeout = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error(
            'Não consegui conectar na sala. Confira o código, a internet dos dois '
            + 'e se o anfitrião está com a sala aberta. Algumas redes bloqueiam '
            + 'conexão direta entre celulares.'));
        }
      }, 20000);
      conn.on('open', () => {
        const identity = this.identity!;
        conn.send(JSON.stringify({
          type: 'hello', version: ONLINE_VERSION, token: this.selfId,
          name: identity.name, character: identity.character,
          jacket: identity.jacket, outfit: identity.outfit, backpack: identity.backpack,
          clanTag: identity.clanTag, weaponSkins: identity.weaponSkins,
        }));
        this.startPing();
      });
      conn.on('data', (data) => {
        if (!this.hostLimiter.allow(Date.now())) return;
        const msg = parseHostMessage(data);
        if (!msg) return;
        switch (msg.type) {
          case 'welcome':
            this.config = msg.config;
            this.players = msg.players;
            this.inMatch = msg.inMatch;
            this.reconnectAttempts = 0;
            this.cb?.onStatus(`Você entrou na sala ${msg.code}!`);
            this.cb?.onRoom(this.players, this.config);
            if (!settled) {
              settled = true;
              window.clearTimeout(timeout);
              resolve();
            }
            break;
          case 'room':
            this.config = msg.config;
            this.players = msg.players;
            this.cb?.onRoom(this.players, this.config);
            break;
          case 'chat':
            this.cb?.onChat(msg.from, msg.text);
            break;
          case 'start':
            this.matchId = msg.matchId;
            this.config = msg.config;
            this.inMatch = true;
            this.cb?.onStart(msg.matchId, msg.config, msg.humans, msg.seed);
            break;
          case 'snap':
            if (this.inMatch) this.cb?.onSnap(msg.snap);
            break;
          case 'end':
            this.inMatch = false;
            this.cb?.onEnd(msg.matchId, msg.mode, msg.result);
            break;
          case 'host-left':
            this.hostGone = true;
            this.inMatch = false;
            this.cb?.onHostLeft(msg.reason);
            break;
          case 'error':
            this.cb?.onError(msg.message);
            if (!settled) {
              settled = true;
              window.clearTimeout(timeout);
              reject(new Error(msg.message));
            }
            break;
          case 'pong':
            this.pingMs = Math.max(0, Math.round(performance.now() - msg.t));
            this.cb?.onPing(this.pingMs);
            break;
          default:
            break;
        }
      });
      const onDrop = (): void => {
        if (this.closed || this.hostGone) return;
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          reject(new Error(
            'Não consegui conectar na sala. Confira o código e a internet dos dois.'));
          return;
        }
        this.scheduleReconnect();
      };
      conn.on('close', onDrop);
      conn.on('error', onDrop);
    });
  }

  private scheduleReconnect(): void {
    if (this.closed || this.hostGone || this.reconnectTimer !== null) return;
    this.reconnectAttempts += 1;
    if (this.reconnectAttempts > 4) {
      this.inMatch = false;
      this.cb?.onHostLeft(
        'A conexão com o anfitrião caiu e não voltou. A partida encerrou neste aparelho.');
      return;
    }
    const delay = 2000 * this.reconnectAttempts;
    this.cb?.onStatus(
      `Conexão caiu — tentando voltar para a sala (${this.reconnectAttempts}/4)...`);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      void this.connectToHost().catch(() => this.scheduleReconnect());
    }, delay);
  }

  private startPing(): void {
    if (this.pingTimer !== null) return;
    this.pingTimer = window.setInterval(() => {
      if (this.role !== 'guest' || !this.hostConn?.open) return;
      try {
        this.hostConn.send(JSON.stringify({ type: 'ping', t: performance.now() }));
      } catch { /* conexão caindo */ }
    }, 2000);
  }

  setReady(ready: boolean): void {
    if (this.role !== 'guest') return;
    this.sendGuest({ type: 'ready', ready });
    const me = this.players.find((p) => p.id === this.selfId);
    if (me) {
      me.ready = ready;
      this.cb?.onRoom(this.players, this.config);
    }
  }

  sendChat(text: string): void {
    const clean = sanitizeChatText(text);
    if (!clean) return;
    if (this.role === 'host') {
      const name = this.identity?.name ?? 'Anfitrião';
      this.cb?.onChat(name, clean);
      this.broadcast({ type: 'chat', from: name, text: clean });
    } else {
      this.sendGuest({ type: 'chat', text: clean });
    }
  }

  sendInput(input: RemoteInput): void {
    if (this.role === 'guest') this.sendGuest({ type: 'input', input });
  }

  sendBuy(itemId: string): void {
    if (this.role === 'guest') this.sendGuest({ type: 'buy', id: itemId });
  }

  private sendGuest(msg: Record<string, unknown>): void {
    if (!this.hostConn?.open) return;
    try { this.hostConn.send(JSON.stringify(msg)); } catch { /* conexão caindo */ }
  }

  /** Sai da sala/partida e fecha tudo. */
  leave(reason = 'O anfitrião saiu da sala. A partida encerrou.'): void {
    if (this.closed) return;
    this.closed = true;
    if (this.pingTimer !== null) window.clearInterval(this.pingTimer);
    if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
    if (this.role === 'host') {
      this.broadcast({ type: 'host-left', reason });
    } else {
      this.sendGuest({ type: 'leave' });
    }
    window.setTimeout(() => {
      try { this.peer?.destroy(); } catch { /* já fechado */ }
    }, 250);
  }
}
