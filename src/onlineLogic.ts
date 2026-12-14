// Parte 8: online com amigos — protocolo puro e testável em Node.
// Transporte: WebRTC ponto a ponto (PeerJS) com sinalização pública gratuita;
// um jogador é o anfitrião autoritativo. Sem conta, sem Firebase, sem servidor
// próprio: só apelido/personagem/skins trafegam, e toda mensagem é validada
// e limitada aqui antes de tocar no motor do jogo.

export const ONLINE_VERSION = 14;
export const ONLINE_MAX_PLAYERS = 4;
export const ONLINE_MAX_MESSAGE_BYTES = 24_000;

export type OnlineModeId = 'br' | 'cs' | 'zombies';
export type OnlineBrMapId = 'bermuda' | 'vale' | 'terra' | 'aurora';

export interface OnlineConfig {
  mode: OnlineModeId;
  csMap: 'vilarejo' | 'porto';
  zombieDifficulty: 'facil' | 'normal' | 'pesadelo';
  /** Parte 13: mapa do Battle Royale online (esquadrão de amigos + bots = 50). */
  brMap: OnlineBrMapId;
}

export interface OnlinePlayerInfo {
  id: string; // 'host' ou token do convidado
  name: string;
  character: string;
  jacket: number;
  outfit: string;
  backpack: string;
  clanTag: string;
  host: boolean;
  ready: boolean;
  connected: boolean;
  team: 'us' | 'them'; // relativo ao anfitrião (CS); zumbi = todos 'us'
}

export interface OnlineHumanSetup {
  id: string;
  name: string;
  character: string;
  jacket: number;
  outfit: string;
  backpack: string;
  clanTag: string;
  team: 'ally' | 'enemy'; // relativo ao anfitrião
  weaponSkins: Record<string, string>;
}

/** Entrada de um convidado (o anfitrião valida e simula; nunca confia em dano/vida). */
export interface RemoteInput {
  seq: number;
  moveX: number;
  moveY: number;
  yaw: number;
  pitch: number;
  firing: boolean;
  sprint: boolean;
  scoped: boolean;
  revive: boolean;
  repair: boolean;
  heliVert: number; // v33: -1 descer, 0 pairar, +1 subir (helicóptero)
  aimAssist: number; // ajuste do convidado (0-100), o anfitrião limita
  actions: string[];
}

export const EMPTY_REMOTE_INPUT: RemoteInput = {
  seq: 0, moveX: 0, moveY: 0, yaw: 0, pitch: 0.22,
  firing: false, sprint: false, scoped: false, revive: false, repair: false, heliVert: 0,
  aimAssist: 70, actions: [],
};

export const REMOTE_ACTIONS = [
  'jump', 'crouch', 'prone', 'scope', 'reload', 'heal', 'grenade', 'wall',
  'ability', 'slot0', 'slot1', 'slot2', 'ready', 'continue-infinite', 'punch',
  'jump-plane', 'pickup', 'interact', 'ready-prep',
] as const;

export const CS_BUY_IDS = [
  'pistola', 'smg', 'rifle', 'escopeta', 'sniper',
  'vest', 'medkit', 'grenade', 'wall', 'scope', 'silencer', 'mag',
] as const;

export const ZOMBIE_BUY_IDS = [
  'pistola', 'smg', 'rifle', 'escopeta', 'sniper',
  'ammo', 'medkit', 'vest', 'grenade', 'wall', 'scope', 'silencer', 'mag', 'mystery',
] as const;

/* ---------------- código da sala ---------------- */

// Sem caracteres confusos (0/O, 1/I/L): código fácil de ditar para o amigo.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export function makeRoomCode(rand: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[Math.min(CODE_ALPHABET.length - 1, Math.floor(rand() * CODE_ALPHABET.length))];
  }
  return code;
}

export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== ROOM_CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

/** Id do anfitrião na sinalização pública, derivado do código da sala. */
export function hostPeerId(code: string): string {
  return `ilha-bermuda-v14-${code.toLowerCase()}-host`;
}

export function makeGuestToken(rand: () => number = Math.random): string {
  let token = 'g';
  for (let i = 0; i < 14; i++) token += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length)].toLowerCase();
  return token;
}

/**
 * Times do Contra Squad online (relativo ao anfitrião): anfitrião + convidado 2
 * contra convidados 1 e 3, completando com bots até 4x4.
 */
export function teamForGuestIndex(index: number): 'us' | 'them' {
  return index % 2 === 0 ? 'them' : 'us';
}

/* ---------------- validação de mensagens ---------------- */

const clampNum = (v: unknown, min: number, max: number, fb: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb;

const cleanText = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v.replace(/[<>"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, max)
    : '';

export function sanitizeOnlineName(raw: unknown): string {
  const name = cleanText(raw, 16);
  return name.length >= 2 ? name : 'Sobrevivente';
}

export function sanitizeChatText(raw: unknown): string {
  return cleanText(raw, 120);
}

const CHARACTER_IDS = ['vex', 'nina', 'rafa', 'iara'];
const SKIN_ID_RE = /^[a-z0-9-]{1,24}$/;

export function sanitizeWeaponSkins(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [weapon, skin] of Object.entries(raw as Record<string, unknown>)) {
    if (['pistola', 'xm8', 'rifle', 'mp5', 'mp40', 'smg', 'escopeta', 'sniper'].includes(weapon)
      && typeof skin === 'string' && SKIN_ID_RE.test(skin)) {
      out[weapon] = skin;
    }
  }
  return out;
}

export function sanitizeConfig(raw: unknown): OnlineConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    mode: r.mode === 'zombies' ? 'zombies' : r.mode === 'br' ? 'br' : 'cs',
    csMap: r.csMap === 'porto' ? 'porto' : 'vilarejo',
    zombieDifficulty: r.zombieDifficulty === 'facil' || r.zombieDifficulty === 'pesadelo'
      ? r.zombieDifficulty : 'normal',
    brMap: r.brMap === 'vale' || r.brMap === 'terra' || r.brMap === 'aurora' ? r.brMap : 'bermuda',
  };
}

export function sanitizeInput(raw: unknown): RemoteInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const actions = Array.isArray(r.actions)
    ? r.actions.filter((a): a is string =>
        typeof a === 'string' && (REMOTE_ACTIONS as readonly string[]).includes(a)).slice(0, 8)
    : [];
  return {
    seq: Math.floor(clampNum(r.seq, 0, 1e9, 0)),
    moveX: clampNum(r.moveX, -1, 1, 0),
    moveY: clampNum(r.moveY, -1, 1, 0),
    yaw: clampNum(r.yaw, -Math.PI * 2, Math.PI * 2, 0),
    pitch: clampNum(r.pitch, -0.55, 1.2, 0.22),
    firing: r.firing === true,
    sprint: r.sprint === true,
    scoped: r.scoped === true,
    revive: r.revive === true,
    repair: r.repair === true,
    heliVert: clampNum(r.heliVert, -1, 1, 0),
    aimAssist: clampNum(r.aimAssist, 0, 100, 70),
    actions,
  };
}

export type GuestMessage =
  | { type: 'hello'; version: number; token: string; name: string; character: string;
      jacket: number; outfit: string; backpack: string; clanTag: string; weaponSkins: Record<string, string> }
  | { type: 'ready'; ready: boolean }
  | { type: 'chat'; text: string }
  | { type: 'input'; input: RemoteInput }
  | { type: 'buy'; id: string }
  | { type: 'ping'; t: number }
  | { type: 'leave' };

export type HostMessage =
  | { type: 'welcome'; code: string; selfId: string; config: OnlineConfig;
      players: OnlinePlayerInfo[]; inMatch: boolean }
  | { type: 'room'; config: OnlineConfig; players: OnlinePlayerInfo[] }
  | { type: 'chat'; from: string; text: string }
  | { type: 'start'; matchId: string; config: OnlineConfig; humans: OnlineHumanSetup[]; seed: number }
  | { type: 'snap'; snap: unknown }
  | { type: 'events'; events: unknown[] }
  | { type: 'end'; matchId: string; mode: OnlineModeId; result: unknown }
  | { type: 'host-left'; reason: string }
  | { type: 'error'; message: string }
  | { type: 'pong'; t: number };

function parseRaw(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'string') return null;
  if (raw.length > ONLINE_MAX_MESSAGE_BYTES) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Valida uma mensagem vinda de um convidado. Retorna null se for inválida. */
export function parseGuestMessage(raw: unknown): GuestMessage | null {
  const m = parseRaw(raw);
  if (!m) return null;
  switch (m.type) {
    case 'hello': {
      const token = typeof m.token === 'string' && /^g[a-z0-9]{8,24}$/.test(m.token) ? m.token : null;
      if (!token) return null;
      return {
        type: 'hello',
        version: Math.floor(clampNum(m.version, 0, 999, 0)),
        token,
        name: sanitizeOnlineName(m.name),
        character: CHARACTER_IDS.includes(String(m.character)) ? String(m.character) : 'vex',
        jacket: Math.floor(clampNum(m.jacket, 0, 4, 0)),
        outfit: typeof m.outfit === 'string' && SKIN_ID_RE.test(m.outfit) ? m.outfit : 'padrao',
        backpack: typeof m.backpack === 'string' && SKIN_ID_RE.test(m.backpack) ? m.backpack : 'padrao',
        clanTag: cleanText(m.clanTag, 4).toUpperCase().replace(/[^A-Z0-9]/g, ''),
        weaponSkins: sanitizeWeaponSkins(m.weaponSkins),
      };
    }
    case 'ready':
      return { type: 'ready', ready: m.ready === true };
    case 'chat': {
      const text = sanitizeChatText(m.text);
      return text ? { type: 'chat', text } : null;
    }
    case 'input': {
      const input = sanitizeInput(m.input);
      return input ? { type: 'input', input } : null;
    }
    case 'buy': {
      const id = typeof m.id === 'string' ? m.id : '';
      const valid = (CS_BUY_IDS as readonly string[]).includes(id)
        || (ZOMBIE_BUY_IDS as readonly string[]).includes(id);
      return valid ? { type: 'buy', id } : null;
    }
    case 'ping':
      return { type: 'ping', t: clampNum(m.t, 0, 1e15, 0) };
    case 'leave':
      return { type: 'leave' };
    default:
      return null;
  }
}

function sanitizePlayers(raw: unknown): OnlinePlayerInfo[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, ONLINE_MAX_PLAYERS).flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const p = entry as Record<string, unknown>;
    const id = typeof p.id === 'string' ? p.id.slice(0, 32) : '';
    if (!id) return [];
    return [{
      id,
      name: sanitizeOnlineName(p.name),
      character: CHARACTER_IDS.includes(String(p.character)) ? String(p.character) : 'vex',
      jacket: Math.floor(clampNum(p.jacket, 0, 4, 0)),
      outfit: typeof p.outfit === 'string' && SKIN_ID_RE.test(p.outfit) ? p.outfit : 'padrao',
      backpack: typeof p.backpack === 'string' && SKIN_ID_RE.test(p.backpack) ? p.backpack : 'padrao',
      clanTag: cleanText(p.clanTag, 4).toUpperCase().replace(/[^A-Z0-9]/g, ''),
      host: p.host === true,
      ready: p.ready === true,
      connected: p.connected !== false,
      team: p.team === 'them' ? 'them' as const : 'us' as const,
    }];
  });
}

function sanitizeHumans(raw: unknown): OnlineHumanSetup[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, ONLINE_MAX_PLAYERS).flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const h = entry as Record<string, unknown>;
    const id = typeof h.id === 'string' ? h.id.slice(0, 32) : '';
    if (!id) return [];
    return [{
      id,
      name: sanitizeOnlineName(h.name),
      character: CHARACTER_IDS.includes(String(h.character)) ? String(h.character) : 'vex',
      jacket: Math.floor(clampNum(h.jacket, 0, 4, 0)),
      outfit: typeof h.outfit === 'string' && SKIN_ID_RE.test(h.outfit) ? h.outfit : 'padrao',
      backpack: typeof h.backpack === 'string' && SKIN_ID_RE.test(h.backpack) ? h.backpack : 'padrao',
      clanTag: cleanText(h.clanTag, 4).toUpperCase().replace(/[^A-Z0-9]/g, ''),
      team: h.team === 'enemy' ? 'enemy' as const : 'ally' as const,
      weaponSkins: sanitizeWeaponSkins(h.weaponSkins),
    }];
  });
}

/** Valida uma mensagem vinda do anfitrião (o convidado também não confia cegamente). */
export function parseHostMessage(raw: unknown): HostMessage | null {
  const m = parseRaw(raw);
  if (!m) return null;
  switch (m.type) {
    case 'welcome': {
      const code = normalizeRoomCode(m.code);
      const selfId = typeof m.selfId === 'string' ? m.selfId.slice(0, 32) : '';
      if (!code || !selfId) return null;
      return {
        type: 'welcome', code, selfId,
        config: sanitizeConfig(m.config),
        players: sanitizePlayers(m.players),
        inMatch: m.inMatch === true,
      };
    }
    case 'room':
      return { type: 'room', config: sanitizeConfig(m.config), players: sanitizePlayers(m.players) };
    case 'chat': {
      const text = sanitizeChatText(m.text);
      return text ? { type: 'chat', from: sanitizeOnlineName(m.from), text } : null;
    }
    case 'start': {
      const matchId = typeof m.matchId === 'string' ? m.matchId.slice(0, 48) : '';
      const humans = sanitizeHumans(m.humans);
      if (!matchId || humans.length === 0) return null;
      return {
        type: 'start', matchId,
        config: sanitizeConfig(m.config),
        humans,
        seed: Math.floor(clampNum(m.seed, 0, 1e9, 1)),
      };
    }
    case 'snap':
      return m.snap && typeof m.snap === 'object' ? { type: 'snap', snap: m.snap } : null;
    case 'events':
      return Array.isArray(m.events)
        ? { type: 'events', events: m.events.slice(0, 24) }
        : null;
    case 'end': {
      const matchId = typeof m.matchId === 'string' ? m.matchId.slice(0, 48) : '';
      if (!matchId || !m.result || typeof m.result !== 'object') return null;
      return {
        type: 'end', matchId,
        mode: m.mode === 'zombies' ? 'zombies' : m.mode === 'br' ? 'br' : 'cs',
        result: m.result,
      };
    }
    case 'host-left':
      return { type: 'host-left', reason: cleanText(m.reason, 120) || 'O anfitrião saiu da sala.' };
    case 'error':
      return { type: 'error', message: cleanText(m.message, 160) || 'Erro na sala online.' };
    case 'pong':
      return { type: 'pong', t: clampNum(m.t, 0, 1e15, 0) };
    default:
      return null;
  }
}

/** Limita mensagens por segundo de um par (anti-spam/anti-travamento). */
export class RateLimiter {
  private stamps: number[] = [];
  private maxPerSecond: number;
  constructor(maxPerSecond: number) {
    this.maxPerSecond = maxPerSecond;
  }
  allow(nowMs: number): boolean {
    const cutoff = nowMs - 1000;
    this.stamps = this.stamps.filter((t) => t > cutoff);
    if (this.stamps.length >= this.maxPerSecond) return false;
    this.stamps.push(nowMs);
    return true;
  }
}

/** Id único da partida online, para recompensa não duplicar em cada aparelho. */
export function makeMatchId(code: string, rand: () => number = Math.random): string {
  return `${code}-${Date.now().toString(36)}-${Math.floor(rand() * 1e9).toString(36)}`;
}
