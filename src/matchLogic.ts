// Lógica pura da partida (Parte 2), feita do zero e testável em Node:
// armas, mira que gruda, zona segura, loot e recompensas.

export interface Vec3Like { x: number; y: number; z: number }

export type WeaponId = 'mini-uzi' | 'pistola' | 'xm8' | 'rifle' | 'mp5' | 'mp40' | 'smg' | 'escopeta' | 'sniper';
export interface WeaponDef {
  id: WeaponId;
  name: string;
  icon: string;
  damage: number; // por projétil
  pellets: number;
  fireInterval: number; // segundos entre tiros
  magazine: number;
  reloadTime: number;
  range: number;
  spread: number; // radianos (sem mira)
  headshotMult: number;
  auto: boolean;
  recoil: number; // chute vertical por tiro (rad)
  drawTime: number; // saque/troca rápida (s)
  zoomFov: number; // FOV ao mirar
  color: number;
  length: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  'mini-uzi': {
    // Arma inicial fraca do Battle Royale: cai com ela, 120 munições no
    // total (20 no pente + 100 de reserva), sem munição infinita.
    id: 'mini-uzi', name: 'Mini Uzi', icon: '🔫', damage: 9, pellets: 1,
    fireInterval: 0.075, magazine: 20, reloadTime: 1.25, range: 85, spread: 0.030,
    headshotMult: 1.5, auto: true,
    recoil: 0.0075, drawTime: 0.16, zoomFov: 45, color: 0x23272c, length: 0.46,
  },
  pistola: {
    id: 'pistola', name: 'Pistola P9', icon: '🔫', damage: 16, pellets: 1,
    fireInterval: 0.28, magazine: 12, reloadTime: 1.1, range: 90, spread: 0.016,
    headshotMult: 1.8, auto: false,
    recoil: 0.010, drawTime: 0.14, zoomFov: 44, color: 0x2b3036, length: 0.22,
  },
  xm8: {
    id: 'xm8', name: 'XM8', icon: '🎯', damage: 18, pellets: 1,
    fireInterval: 0.105, magazine: 30, reloadTime: 1.6, range: 185, spread: 0.011,
    headshotMult: 2.0, auto: true,
    recoil: 0.0085, drawTime: 0.24, zoomFov: 40, color: 0x3f4448, length: 0.84,
  },
  rifle: {
    id: 'rifle', name: 'Rifle Tempestade', icon: '🎯', damage: 19, pellets: 1,
    fireInterval: 0.115, magazine: 30, reloadTime: 1.7, range: 190, spread: 0.013,
    headshotMult: 2.0, auto: true,
    recoil: 0.010, drawTime: 0.26, zoomFov: 40, color: 0x2e343a, length: 0.92,
  },
  smg: {
    id: 'smg', name: 'SMG Vespa', icon: '🐝', damage: 13, pellets: 1,
    fireInterval: 0.07, magazine: 36, reloadTime: 1.4, range: 110, spread: 0.024,
    headshotMult: 1.7, auto: true,
    recoil: 0.0075, drawTime: 0.18, zoomFov: 44, color: 0x2b3036, length: 0.62,
  },
  mp5: {
    id: 'mp5', name: 'MP5', icon: '🐝', damage: 14, pellets: 1,
    fireInterval: 0.075, magazine: 32, reloadTime: 1.35, range: 120, spread: 0.021,
    headshotMult: 1.7, auto: true,
    recoil: 0.007, drawTime: 0.18, zoomFov: 44, color: 0x23272c, length: 0.68,
  },
  mp40: {
    id: 'mp40', name: 'MP40', icon: '⚙️', damage: 17, pellets: 1,
    fireInterval: 0.115, magazine: 32, reloadTime: 1.55, range: 105, spread: 0.026,
    headshotMult: 1.75, auto: true,
    recoil: 0.009, drawTime: 0.2, zoomFov: 45, color: 0x2b2f33, length: 0.83,
  },
  escopeta: {
    id: 'escopeta', name: 'Escopeta Trovão', icon: '💥', damage: 11, pellets: 7,
    fireInterval: 0.85, magazine: 6, reloadTime: 2.3, range: 42, spread: 0.048,
    headshotMult: 1.5, auto: false,
    recoil: 0.027, drawTime: 0.3, zoomFov: 46, color: 0x33383d, length: 0.92,
  },
  sniper: {
    id: 'sniper', name: 'Sniper Falcão', icon: '🦅', damage: 78, pellets: 1,
    fireInterval: 1.45, magazine: 5, reloadTime: 2.6, range: 380, spread: 0.0015,
    headshotMult: 2.2, auto: false,
    recoil: 0.034, drawTime: 0.38, zoomFov: 24, color: 0x2f3a33, length: 1.18,
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

/** Arma inicial do Battle Royale e munição total ao pousar. */
export const STARTING_WEAPON_ID: WeaponId = 'mini-uzi';
export const STARTING_AMMO_TOTAL = 120;
export function startingWeaponSlot(): { id: WeaponId; ammo: number; reserve: number; attachments: [] } {
  const def = WEAPONS[STARTING_WEAPON_ID];
  return {
    id: STARTING_WEAPON_ID,
    ammo: def.magazine,
    reserve: STARTING_AMMO_TOTAL - def.magazine,
    attachments: [],
  };
}

/* ---------------- Slots de arma (v47) ----------------
 * Dois slots principais (0 e 1) para AR/SMG e armas longas coerentes
 * (rifle, XM8, MP5, MP40, SMG, escopeta e sniper) e um último slot
 * secundário (2) só para pistola e Mini Uzi. O soco/corpo a corpo é
 * separado do seletor, no índice 3, e não ocupa slot de arma. */
export const PRIMARY_WEAPON_SLOTS = [0, 1] as const;
export const SIDEARM_SLOT = 2;
export const MELEE_SLOT = 3;
export const WEAPON_SLOT_COUNT = 3;
export type WeaponSlotCategory = 'primary' | 'sidearm';

export function weaponSlotCategory(id: WeaponId): WeaponSlotCategory {
  return id === 'pistola' || id === 'mini-uzi' ? 'sidearm' : 'primary';
}
export function isSidearmWeapon(id: WeaponId): boolean {
  return weaponSlotCategory(id) === 'sidearm';
}
export function isPrimaryWeapon(id: WeaponId): boolean {
  return weaponSlotCategory(id) === 'primary';
}
export function weaponFitsSlot(id: WeaponId, slotIndex: number): boolean {
  return slotIndex === SIDEARM_SLOT
    ? isSidearmWeapon(id)
    : PRIMARY_WEAPON_SLOTS.includes(slotIndex as 0 | 1) && isPrimaryWeapon(id);
}

/**
 * Onde uma arma pega/comprada entra:
 * - pistola/Mini Uzi sempre no último slot (substitui a secundária);
 * - arma principal no primeiro slot principal livre; se os dois
 *   estiverem ocupados, substitui a principal ativa (ou o slot 0
 *   quando o jogador está na secundária/corpo a corpo).
 */
export function weaponPickupTarget(
  slots: ReadonlyArray<{ id: WeaponId } | null>,
  id: WeaponId,
  activeSlot: number,
): number {
  if (isSidearmWeapon(id)) return SIDEARM_SLOT;
  const empty = PRIMARY_WEAPON_SLOTS.find((i) => !slots[i]);
  if (empty !== undefined) return empty;
  return activeSlot === 0 || activeSlot === 1 ? activeSlot : 0;
}

/** Normaliza qualquer lista antiga/curta para [principal, principal, secundária]. */
export function normalizeWeaponSlots<T extends { id: WeaponId }>(
  input: ReadonlyArray<T | null | undefined>,
): Array<T | null> {
  const out: Array<T | null> = [null, null, null];
  const pending: T[] = [];
  for (let i = 0; i < WEAPON_SLOT_COUNT; i++) {
    const slot = input[i];
    if (!slot) continue;
    if (weaponFitsSlot(slot.id, i)) out[i] = slot;
    else pending.push(slot);
  }
  for (const slot of pending) {
    const target = weaponPickupTarget(out, slot.id, MELEE_SLOT);
    if (!out[target]) out[target] = slot;
  }
  return out;
}

/** RNG determinístico (para loot/testes reproduzíveis). */
export function makeRng(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function rollWeapon(rng: () => number, luck = 0): WeaponId {
  const r = rng() + luck;
  if (r < 0.16) return 'pistola';
  if (r < 0.34) return 'xm8';
  if (r < 0.48) return 'rifle';
  if (r < 0.62) return 'mp5';
  if (r < 0.74) return 'mp40';
  if (r < 0.84) return 'smg';
  if (r < 0.95) return 'escopeta';
  return 'sniper';
}

export type LootKind = 'weapon' | 'ammo' | 'medkit' | 'vest' | 'coins' | 'crate' | 'grenade' | 'wall' | 'scope2' | 'scope4' | 'scope8'
  | 'helmet1' | 'helmet2' | 'helmet3' | 'vest1' | 'vest2' | 'vest3';
/** Capacete loot nível 1/2/3: reduz o dano de headshot. */
export function helmetLevelOfKind(kind: LootKind): number {
  return kind === 'helmet3' ? 3 : kind === 'helmet2' ? 2 : kind === 'helmet1' ? 1 : 0;
}
export function helmetHeadshotReduction(level: number): number {
  return level >= 3 ? 0.55 : level === 2 ? 0.4 : level === 1 ? 0.25 : 0;
}
/** Colete loot nível 1/2/3: escudo + redução de dano no corpo. */
export function vestLevelOfKind(kind: LootKind): number {
  return kind === 'vest3' ? 3 : kind === 'vest2' ? 2
    : kind === 'vest1' || kind === 'vest' ? 1 : 0;
}
export function vestShieldOfLevel(level: number): number {
  return level >= 3 ? 100 : level === 2 ? 75 : level === 1 ? 50 : 0;
}
export function vestDamageReduction(level: number): number {
  return level >= 3 ? 0.28 : level === 2 ? 0.18 : level === 1 ? 0.1 : 0;
}
export function rollLootKind(rng: () => number): LootKind {
  const r = rng();
  if (r < 0.34) return 'weapon';
  if (r < 0.52) return 'ammo';
  if (r < 0.64) return 'medkit';
  if (r < 0.685) return 'vest1';
  if (r < 0.71) return 'vest2';
  if (r < 0.72) return 'vest3';
  if (r < 0.78) return 'helmet1';
  if (r < 0.825) return 'helmet2';
  if (r < 0.85) return 'helmet3';
  if (r < 0.885) return 'grenade';
  if (r < 0.92) return 'wall';
  if (r < 0.945) return 'scope2';
  if (r < 0.965) return 'scope4';
  if (r < 0.978) return 'scope8';
  return 'coins';
}

/* ---------------- Parte 3: granada e Parede Tempestade ---------------- */
export const GRENADE_RADIUS = 7.5;
export const GRENADE_MAX_DAMAGE = 95;
export const WALL_HP = 240;
export const WALL_DURATION = 18; // segundos até derreter
export const WALL_START = 1; // começa a partida com 1 parede de gel
export const WALL_MAX_CARRIED = 4; // máximo carregado
export const WALL_RECHARGE_SECONDS = 50; // +1 parede de gel automática a cada 50s

/** Dano da explosão com queda por distância (0 fora do raio). */
export function explosionDamage(distance: number): number {
  if (distance >= GRENADE_RADIUS) return 0;
  const t = distance / GRENADE_RADIUS;
  return Math.round(GRENADE_MAX_DAMAGE * (1 - 0.82 * t * t));
}

/* ---------------- Sensibilidade da câmera/mira ----------------
 * Valor das Configurações em % (padrão 100). A faixa é ampla de propósito:
 * 10% gira bem devagar, 300% gira 30x mais rápido que 10% pelo mesmo
 * arrastar. Mirando (ADS/zoom) a câmera gira mais devagar (45%), mas a
 * sensibilidade escolhida continua valendo proporcionalmente.
 */
export const SENSITIVITY_MIN = 10;
export const SENSITIVITY_MAX = 300;
export const SENSITIVITY_DEFAULT = 100;
/** v42: base um pouco menor que os 0,0046 da v41 (26° a cada 100px
 *  tremia no dedo); 0,0042 = 24°/100px, linear e previsível. */
export const AIM_BASE_SENSITIVITY = 0.0042;
/** pitch: negativo mira pra cima. Antes o teto era -0,55 (31° pra
 *  cima) e 1,2 pra baixo — subir capa batia no teto. Agora 60°/66°. */
export const AIM_PITCH_MIN = -1.05;
export const AIM_PITCH_MAX = 1.15;

export function clampSensitivity(value: number): number {
  if (!Number.isFinite(value)) return SENSITIVITY_DEFAULT;
  return Math.max(SENSITIVITY_MIN, Math.min(SENSITIVITY_MAX, value));
}

/** Radianos de rotação da câmera por pixel arrastado. */
export function lookSensitivity(sensitivity: number, scoped = false): number {
  return (clampSensitivity(sensitivity) / 100) * AIM_BASE_SENSITIVITY * (scoped ? 0.55 : 1);
}

/* Sensibilidade separada por modo de mira, como nos BR mobile (FF2019):
 * câmera livre, mira de ferro/red dot (ADS) e luneta 2x/4x/8x têm
 * slider próprio. O fator por zoom deixa a luneta mais fina sem o
 * jogador precisar baixar a sensibilidade geral. Resposta linear:
 * mesmo arrastar = rotação proporcional ao slider, sem aceleração. */
export type SensitivityMode = 'free' | 'ads' | 'scope2' | 'scope4' | 'scope8';
export interface SensitivitySettings {
  sensitivity: number;
  sensitivityAds?: number;
  sensitivityScope2?: number;
  sensitivityScope4?: number;
  sensitivityScope8?: number;
}
export const SENSITIVITY_MODE_FACTOR: Record<SensitivityMode, number> = {
  free: 1, ads: 0.85, scope2: 0.62, scope4: 0.45, scope8: 0.32,
};
export function sensitivityModeFor(scoped: boolean, scopeZoomValue: number): SensitivityMode {
  if (!scoped) return 'free';
  if (scopeZoomValue >= 8) return 'scope8';
  if (scopeZoomValue >= 4) return 'scope4';
  if (scopeZoomValue >= 2) return 'scope2';
  return 'ads';
}
export function lookSensitivityForMode(s: SensitivitySettings, mode: SensitivityMode): number {
  const raw = mode === 'free' ? s.sensitivity
    : mode === 'ads' ? s.sensitivityAds ?? s.sensitivity
    : mode === 'scope2' ? s.sensitivityScope2 ?? s.sensitivity
    : mode === 'scope4' ? s.sensitivityScope4 ?? s.sensitivity
    : s.sensitivityScope8 ?? s.sensitivity;
  return (clampSensitivity(raw) / 100) * AIM_BASE_SENSITIVITY * SENSITIVITY_MODE_FACTOR[mode];
}

/* ---------------- Nadar / mergulhar ----------------
 * Água funda: terreno abaixo de WATER_DEPTH_MIN sob a superfície (y=0).
 * Na superfície o corpo flutua com a cabeça fora (pés ~1,25m abaixo);
 * mergulhar desce, subir volta, e na margem rasa sai andando.
 * Lógica pura: a partida chama a cada frame com terreno e entrada. */
export const SWIM_SURFACE_Y = -1.25; // y dos pés flutuando na superfície
export const SWIM_DEEP_TERRAIN = -0.95; // terreno abaixo disso = água funda
export const SWIM_SPEED = 4.6;
export const SWIM_SPRINT_SPEED = 6.4;
export const DIVE_SPEED = 3.6;
export const OXYGEN_MAX = 100;

export interface SwimState {
  swimming: boolean;
  underwater: boolean;
  vy: number;
  oxygen: number; // 0..100
}

export function isDeepWater(terrainY: number, playerY: number): boolean {
  return terrainY < SWIM_DEEP_TERRAIN && playerY < 0.45;
}

/**
 * Um passo de nado. vertInput: +1 subir, -1 mergulhar, 0 flutuar.
 * Devolve novo y/vy/oxigênio; não deixa afundar no fundo nem voar
 * acima da superfície, e oxigênio só cai com a cabeça submersa.
 */
export function swimStep(
  y: number, vy: number, oxygen: number,
  terrainY: number, vertInput: number, dt: number,
): { y: number; vy: number; underwater: boolean; oxygen: number; drowning: boolean } {
  const step = Math.min(Math.max(dt, 0), 0.05);
  const vert = Math.max(-1, Math.min(1, vertInput));
  const targetVy = vert > 0.05 ? vert * DIVE_SPEED
    : vert < -0.05 ? vert * DIVE_SPEED
    : (SWIM_SURFACE_Y - y) * 2.4; // flutuação volta pra superfície
  const nextVy = vy + (targetVy - vy) * (1 - Math.exp(-6 * step));
  let nextY = y + nextVy * step;
  const floorY = terrainY + 0.35;
  if (nextY < floorY) nextY = floorY;
  if (nextY > SWIM_SURFACE_Y && vert >= 0) nextY = Math.min(nextY, SWIM_SURFACE_Y + 0.02);
  const underwater = nextY + 1.35 < 0; // v59: cabeça visual (corpo inclinado) abaixo da superfície
  const nextOxygen = underwater
    ? Math.max(0, oxygen - (100 / 28) * step) // ~28s de fôlego
    : Math.min(OXYGEN_MAX, oxygen + 38 * step); // recupera respirando, sem encher instantâneo
  return {
    y: nextY, vy: nextVy, underwater,
    oxygen: nextOxygen, drowning: underwater && nextOxygen <= 0,
  };
}

/* ---------------- Mira que gruda (assistência) ----------------
 * assist: 0..100 vindo das Configurações (padrão 70).
 * - Cone de captura: quanto maior o ajuste, maior o ângulo em que a mira
 *   reconhece o alvo e gruda nele.
 * - Snap do tiro: a direção do disparo é puxada em direção ao alvo dentro
 *   do cone, proporcional ao ajuste.
 * - Desaceleração: arrastar a câmera perto do alvo fica mais lento.
 * Com 0% tudo desliga.
 */
export function aimAssistCone(assist: number): number {
  const a = Math.max(0, Math.min(100, assist)) / 100;
  return a * 0.15; // até ~8,6° com 100% (6° no padrão 70): gruda no peito
}

export function aimAssistSnap(assist: number): number {
  const a = Math.max(0, Math.min(100, assist)) / 100;
  return a * 0.92;
}

/** Fator de velocidade do arrasto da câmera (1 = normal, menor = gruda). */
export function aimAssistSlowdown(assist: number, angleToTarget: number): number {
  const cone = aimAssistCone(assist);
  if (cone <= 0 || angleToTarget >= cone) return 1;
  const a = Math.max(0, Math.min(100, assist)) / 100;
  const proximity = 1 - angleToTarget / cone; // 0 na borda, 1 no centro
  return 1 - 0.5 * a * (0.3 + 0.7 * proximity); // freio firme perto do alvo
}

export function normalize(v: Vec3Like): Vec3Like {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}
export function dot(a: Vec3Like, b: Vec3Like): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
export function angleBetween(a: Vec3Like, b: Vec3Like): number {
  const d = Math.max(-1, Math.min(1, dot(normalize(a), normalize(b))));
  return Math.acos(d);
}

/**
 * Puxa a direção do tiro em direção ao alvo se ele estiver dentro do cone.
 * Retorna a nova direção (normalizada) e se houve "grude".
 */
export function applyAimAssist(
  shotDir: Vec3Like,
  dirToTarget: Vec3Like,
  assist: number,
): { dir: Vec3Like; stuck: boolean; angle: number } {
  const dir = normalize(shotDir);
  const target = normalize(dirToTarget);
  const angle = angleBetween(dir, target);
  const cone = aimAssistCone(assist);
  if (cone <= 0 || angle > cone || angle < 1e-6) return { dir, stuck: false, angle };
  // Perto da borda do cone gruda menos; perto do centro, gruda forte.
  // v42: sem piso fixo — o +0,12 antigo fazia o tiro pular ao entrar
  // no cone, sensação de puxão.
  const edge = 1 - (angle / cone) * 0.35;
  const snap = Math.min(1, aimAssistSnap(assist) * edge);
  const blended = normalize({
    x: dir.x + (target.x - dir.x) * snap,
    y: dir.y + (target.y - dir.y) * snap,
    z: dir.z + (target.z - dir.z) * snap,
  });
  return { dir: blended, stuck: true, angle };
}

export interface ShotSpreadOptions {
  scoped?: boolean;
  scopeZoom?: number;
  speedMps?: number;
  stance?: 'stand' | 'crouch' | 'prone';
  airborne?: boolean;
  assistStuck?: boolean;
  assist?: number;
  bloom?: number; // 0..1, cresce segurando o gatilho
  attachmentSpreadMult?: number;
}

/**
 * Dispersão dinâmica: primeiro tiro firme, rajada abre; correr/pular
 * abre mais, agachar/deitar e mirar fecham. É a mesma conta para o
 * jogador, convidado online e para o tamanho da mira na tela.
 */
export function shotSpread(def: WeaponDef, opts: ShotSpreadOptions = {}): number {
  const speed = Math.max(0, opts.speedMps ?? 0);
  let mult = 1 + Math.min(1.15, speed / 7) * 0.55;
  if (opts.airborne) mult *= 1.45;
  if (opts.stance === 'crouch') mult *= 0.68;
  if (opts.stance === 'prone') mult *= 0.48;
  if (opts.scoped) mult *= (opts.scopeZoom ?? 0) >= 2 ? 0.16 : 0.30;
  mult *= 1 + Math.max(0, Math.min(1, opts.bloom ?? 0)) * 0.55;
  mult *= Math.max(0.2, Math.min(1.5, opts.attachmentSpreadMult ?? 1));
  if (opts.assistStuck) {
    mult *= 1 - 0.45 * (Math.max(0, Math.min(100, opts.assist ?? 0)) / 100);
  }
  return def.spread * mult;
}

/** Recuo acumulado tem teto por arma; recuperar é exponencial e rápido. */
export function recoilAfterShot(current: number, def: WeaponDef, attachmentMult = 1): number {
  const cap = def.id === 'sniper' || def.id === 'escopeta' ? 0.06 : 0.042;
  return Math.min(cap, Math.max(0, current) + def.recoil * Math.max(0.2, attachmentMult));
}
export function recoilRecovered(current: number, dt: number): number {
  return Math.max(0, current) * Math.exp(-9 * Math.max(0, dt));
}
export function bloomAfterShot(current: number, def: WeaponDef): number {
  const gain = def.auto ? 0.12 : 0.24;
  return Math.min(1, Math.max(0, current) + gain);
}
export function bloomRecovered(current: number, dt: number): number {
  return Math.max(0, current) * Math.exp(-5.2 * Math.max(0, dt));
}

/** Dano com queda por distância (escopeta/SMG perdem força longe). */
export function damageAtDistance(def: WeaponDef, distance: number): number {
  if (distance <= def.range * 0.45) return def.damage;
  const t = Math.min(1, (distance - def.range * 0.45) / Math.max(1, def.range * 0.55));
  return def.damage * (1 - 0.55 * t);
}

/* ---------------- Zona segura ---------------- */
export interface ZonePhase {
  wait: number; // segundos parado antes de encolher
  shrink: number; // segundos encolhendo
  radius: number; // raio final da fase
  dps: number; // dano por segundo fora da zona
}
/** Fases da zona: soma ~20 minutos até fechar total (pedido do Erick). */
export const ZONE_PHASES: ZonePhase[] = [
  { wait: 150, shrink: 110, radius: 300, dps: 2 },
  { wait: 130, shrink: 95, radius: 200, dps: 4 },
  { wait: 110, shrink: 85, radius: 132, dps: 7 },
  { wait: 95, shrink: 75, radius: 82, dps: 11 },
  { wait: 80, shrink: 65, radius: 46, dps: 16 },
  { wait: 65, shrink: 50, radius: 24, dps: 22 },
  { wait: 50, shrink: 40, radius: 10, dps: 30 },
];
export const ZONE_TOTAL_SECONDS = ZONE_PHASES.reduce((a, p) => a + p.wait + p.shrink, 0);
export const ZONE_START_RADIUS = 440;

/* ---------------- Bots e recompensas ---------------- */
export const BOT_NAMES = [
  'RafaTrovão', 'LunaVeloz', 'CaioFumaça', 'BiaRelâmpago', 'PedroPonte',
  'GabiSelva', 'ThiagoVoo', 'MariMaré', 'LucasLobo', 'AnaAurora',
  'FelipeFoco', 'JuliaJade', 'BrunoBrisa', 'CamilaCais', 'DiegoDuna',
  'LarissaLuz', 'ViníciusVento', 'PaulaPedra', 'GustavoGelo', 'RenataRio',
  'OtávioOnda', 'BeatrizBruma', 'HeitorHorizonte', 'SofiaSerra',
  'EnzoEco', 'ValentinaVoo', 'MiguelMapa', 'AliceAlvo', 'DaviDrop',
  'ManuelaMira', 'BernardoBase', 'HelenaHeli', 'ArthurArena', 'LauraLoot',
  'GabrielGel', 'IsabelaIlha', 'RafaelRush', 'MariaMinimapa', 'LucasLuneta',
  'JuliaJump', 'PedroParede', 'AnaAirdrop', 'FelipeFarol', 'CamilaCapa',
  'ThiagoTorre', 'BeatrizBarco', 'GustavoGranada', 'LarissaLenda', 'CaioCírculo',
  'BiaBooyah', 'RenanRanqueada', 'VexFãClube',
];

export interface MatchResult {
  placement: number; // 1 = campeão
  totalPlayers: number;
  kills: number;
  coinsCollected: number;
  won: boolean;
  quit: boolean;
  stats?: import('./progression.ts').MatchStats;
}

/**
 * Colocação ao cair no BR: quem ainda está vivo fica na frente.
 * Com esquadrão, vale quando o esquadrão inteiro cai.
 */
export function resultPlacement(aliveAfterDeath: number, enemiesAlive: number): number {
  void enemiesAlive;
  return Math.min(50, Math.max(2, aliveAfterDeath + 1));
}

export function matchRewards(r: MatchResult): { coins: number; xp: number } {
  const placementCoins = r.won ? 500 : r.placement <= 3 ? 300 : r.placement <= 5 ? 200 : r.placement <= 10 ? 100 : 40;
  const placementXp = r.won ? 80 : r.placement <= 5 ? 45 : r.placement <= 10 ? 28 : 15;
  return {
    coins: placementCoins + r.kills * 40 + r.coinsCollected,
    xp: placementXp + r.kills * 15,
  };
}
