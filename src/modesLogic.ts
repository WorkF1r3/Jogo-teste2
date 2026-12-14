// Parte 4: lógica pura dos modos novos (Contra Squad + Treino de Mira),
// feita do zero e testável em Node. Sem nomes/assets de terceiros.
import { WEAPONS, type WeaponId } from './matchLogic.ts';

export type GameModeId = 'br' | 'cs' | 'training' | 'zombies';

/* ---------------- Parte 10: mapas do Battle Royale ---------------- */
export type BrMapId = 'bermuda' | 'vale' | 'terra' | 'aurora';
export type BrMapChoice = BrMapId | 'aleatorio';
export interface BrMapDef {
  id: BrMapId; icon: string; name: string; desc: string;
  center: { x: number; z: number }; zoneRadius: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}
export const BR_MAPS: BrMapDef[] = [
  { id: 'bermuda', icon: '🏝️', name: 'Ilha Bermuda', desc: 'Ilha grande clássica: vilas, Peak, porto, plataforma, Sentosa e o Parque Estrela do Sul na ponta leste. 50 jogadores.',
    center: { x: 35, z: 80 }, zoneRadius: 490, bounds: { minX: -430, maxX: 545, minZ: -330, maxZ: 470 } },
  { id: 'vale', icon: '🌋', name: 'Vale da Brasa', desc: 'Mapa novo compacto industrial/vulcânico: forja, mina, fundição e vila de cinzas. Luta mais rápida, 50 jogadores.',
    center: { x: 30, z: -10 }, zoneRadius: 345, bounds: { minX: -330, maxX: 390, minZ: -280, maxZ: 250 } },
  { id: 'terra', icon: '🏙️', name: 'Terra Nova', desc: 'Cidade moderna vertical original: centro Aurora, torres, shopping, estação e parque neon. 50 jogadores.',
    center: { x: 20, z: -10 }, zoneRadius: 360, bounds: { minX: -340, maxX: 400, minZ: -290, maxZ: 260 } },
  { id: 'aurora', icon: '🌅', name: 'Ilha Aurora', desc: 'Mapa novo do zero (auditoria): arquipelago sul, farol, cabo leste, vila densa e porto. 50 jogadores.',
    center: { x: 60, z: 90 }, zoneRadius: 430, bounds: { minX: -360, maxX: 440, minZ: -300, maxZ: 460 } },
];
export function brMapById(id: unknown): BrMapDef {
  return BR_MAPS.find((m) => m.id === id) ?? BR_MAPS[0];
}
export function resolveBrMap(choice: unknown, rng: () => number = Math.random): BrMapDef {
  if (choice === 'aleatorio') return BR_MAPS[Math.floor(rng() * BR_MAPS.length)] ?? BR_MAPS[0];
  return brMapById(choice);
}

export const GAME_MODES: Array<{ id: GameModeId; icon: string; name: string; desc: string }> = [
  { id: 'br', icon: '👑', name: 'Battle Royale', desc: '50 sobreviventes em 4 mapas. Solo, Duo ou Esquadrão.' },
  { id: 'cs', icon: '⚔️', name: 'Contra Squad', desc: '4x4 por rounds no Vilarejo Pochinok ou no Porto Tempestade. Primeiro a vencer 4 rounds leva!' },
  { id: 'training', icon: '🎯', name: 'Treino de Mira', desc: 'Alvos parados e móveis, desafios cronometrados e calibração da mira que gruda.' },
  { id: 'zombies', icon: '🧟', name: 'Noite dos Infectados', desc: 'Cooperativo offline: você + 3 aliados defendem o Porto Tempestade por 10 ondas de infectados, com chefões, barricadas e resgates.' },
];

/* ---------------- Acessórios (Parte 4) ---------------- */
export type AttachmentId = 'scope' | 'scope2' | 'scope4' | 'scope8' | 'silencer' | 'mag';
export interface AttachmentDef {
  id: AttachmentId;
  name: string;
  icon: string;
  desc: string;
  price: number; // moedas do round no Contra Squad
}
export const ATTACHMENTS: Record<AttachmentId, AttachmentDef> = {
  scope: {
    id: 'scope', name: 'Luneta 4x', icon: '🔭', price: 300,
    desc: 'Zoom 4x ao mirar, visor de luneta e menos dispersão.',
  },
  scope2: {
    id: 'scope2', name: 'Luneta 2x', icon: '🔭', price: 200,
    desc: 'Zoom 2x: enxerga longe sem perder o entorno.',
  },
  scope4: {
    id: 'scope4', name: 'Luneta 4x', icon: '🔭', price: 350,
    desc: 'Zoom 4x com retículo mil-dot para tiros longos.',
  },
  scope8: {
    id: 'scope8', name: 'Luneta 8x', icon: '🔭', price: 600,
    desc: 'Zoom 8x de sniper: alvo enorme no visor, sensibilidade mais fina.',
  },
  silencer: {
    id: 'silencer', name: 'Silenciador', icon: '🤫', price: 250,
    desc: 'Tiro mais silencioso e metade do recuo.',
  },
  mag: {
    id: 'mag', name: 'Carregador Estendido', icon: '🧰', price: 250,
    desc: '+50% de balas no carregador.',
  },
};
export const ATTACHMENT_IDS = Object.keys(ATTACHMENTS) as AttachmentId[];

/** Capacidade do carregador com/sem carregador estendido. */
export function magazineCapacity(weapon: WeaponId, attachments: AttachmentId[]): number {
  const base = WEAPONS[weapon].magazine;
  return attachments.includes('mag') ? Math.ceil(base * 1.5) : base;
}
/** Zoom da luneta equipada (0 = mira de ferro/ponto, sem luneta). */
export function scopeZoom(attachments: AttachmentId[]): number {
  if (attachments.includes('scope8')) return 8;
  if (attachments.includes('scope4') || attachments.includes('scope')) return 4;
  if (attachments.includes('scope2')) return 2;
  return 0;
}
export function scopeLabel(attachments: AttachmentId[]): string {
  const z = scopeZoom(attachments);
  return z > 0 ? `🔭 Luneta ${z}x` : '🎯 Mira de ferro';
}
export type ReticleKind = 'cross' | 'mildot' | 'circle' | 'dot';
/** Retículo muda conforme a arma e a luneta, como nos battle royales mobile. */
export function reticleFor(weapon: WeaponId, attachments: AttachmentId[]): ReticleKind {
  const z = scopeZoom(attachments);
  if (weapon === 'sniper' || z >= 4) return 'mildot';
  if (weapon === 'escopeta') return 'circle';
  if (weapon === 'pistola' || weapon === 'smg' || weapon === 'mp5' || weapon === 'mp40') return 'dot';
  return 'cross';
}
/** FOV ao mirar: luneta manda no zoom; sem luneta, zoom da arma. */
export function scopedFov(weapon: WeaponId, attachments: AttachmentId[]): number {
  const z = scopeZoom(attachments);
  if (z > 0) return Math.max(7, Math.round(58 / z));
  return WEAPONS[weapon].zoomFov;
}
/** Multiplicador de recuo (silenciador corta pela metade). */
export function recoilMult(attachments: AttachmentId[]): number {
  return attachments.includes('silencer') ? 0.5 : 1;
}
/** Multiplicador de dispersão ao mirar (mira telescópica firma o tiro). */
export function spreadMult(attachments: AttachmentId[], scoped: boolean): number {
  return scoped && scopeZoom(attachments) > 0 ? 0.55 : 1;
}

/* ---------------- Contra Squad: economia e loja do round ---------------- */
export const CS_ROUNDS_TO_WIN = 4; // melhor de 7
export const CS_BUY_SECONDS = 20;
export const CS_ROUND_SECONDS = 100;
export const CS_START_COINS = 800;
export const CS_KILL_COINS = 300;
export const CS_ROUND_WIN_COINS = 1400;
export const CS_ROUND_LOSS_COINS = 800;
export const CS_MAX_COINS = 8000;

export type CsShopItemId =
  | WeaponId | 'vest' | 'medkit' | 'grenade' | 'wall' | AttachmentId;
export interface CsShopItem {
  id: CsShopItemId;
  name: string;
  icon: string;
  desc: string;
  price: number;
  kind: 'weapon' | 'item' | 'attachment';
}
export const CS_SHOP: CsShopItem[] = [
  { id: 'pistola', name: WEAPONS.pistola.name, icon: WEAPONS.pistola.icon, desc: 'Leve e precisa de perto.', price: 400, kind: 'weapon' },
  { id: 'smg', name: WEAPONS.smg.name, icon: WEAPONS.smg.icon, desc: 'Cadência altíssima no rush.', price: 1200, kind: 'weapon' },
  { id: 'escopeta', name: WEAPONS.escopeta.name, icon: WEAPONS.escopeta.icon, desc: '7 projéteis: apaga de perto.', price: 1400, kind: 'weapon' },
  { id: 'xm8', name: WEAPONS.xm8.name, icon: WEAPONS.xm8.icon, desc: 'Fuzil futurista preciso, ótica integrada.', price: 2100, kind: 'weapon' },
  { id: 'rifle', name: WEAPONS.rifle.name, icon: WEAPONS.rifle.icon, desc: 'Equilíbrio de dano e alcance.', price: 2000, kind: 'weapon' },
  { id: 'mp5', name: WEAPONS.mp5.name, icon: WEAPONS.mp5.icon, desc: 'SMG clássica, controle fino no rush.', price: 1300, kind: 'weapon' },
  { id: 'mp40', name: WEAPONS.mp40.name, icon: WEAPONS.mp40.icon, desc: 'SMG antiga de dano alto e cadência firme.', price: 1250, kind: 'weapon' },
  { id: 'sniper', name: WEAPONS.sniper.name, icon: WEAPONS.sniper.icon, desc: 'Um tiro, um tombo (quase).', price: 2600, kind: 'weapon' },
  { id: 'vest', name: 'Colete reforçado', icon: '🦺', desc: '100 de escudo no round.', price: 600, kind: 'item' },
  { id: 'medkit', name: 'Kit médico', icon: '🩹', desc: '+1 kit para curar no round.', price: 300, kind: 'item' },
  { id: 'grenade', name: 'Granada', icon: '💣', desc: '+1 granada de dano em área.', price: 300, kind: 'item' },
  { id: 'wall', name: 'Parede Tempestade', icon: '🧊', desc: '+1 parede de gelo de cobertura.', price: 300, kind: 'item' },
  { id: 'scope2', name: ATTACHMENTS.scope2.name, icon: ATTACHMENTS.scope2.icon, desc: ATTACHMENTS.scope2.desc, price: ATTACHMENTS.scope2.price, kind: 'attachment' },
  { id: 'scope4', name: ATTACHMENTS.scope4.name, icon: ATTACHMENTS.scope4.icon, desc: ATTACHMENTS.scope4.desc, price: ATTACHMENTS.scope4.price, kind: 'attachment' },
  { id: 'scope8', name: ATTACHMENTS.scope8.name, icon: ATTACHMENTS.scope8.icon, desc: ATTACHMENTS.scope8.desc, price: ATTACHMENTS.scope8.price, kind: 'attachment' },
  { id: 'silencer', name: ATTACHMENTS.silencer.name, icon: ATTACHMENTS.silencer.icon, desc: ATTACHMENTS.silencer.desc, price: ATTACHMENTS.silencer.price, kind: 'attachment' },
  { id: 'mag', name: ATTACHMENTS.mag.name, icon: ATTACHMENTS.mag.icon, desc: ATTACHMENTS.mag.desc, price: ATTACHMENTS.mag.price, kind: 'attachment' },
];
export function csShopItem(id: CsShopItemId): CsShopItem {
  return CS_SHOP.find((i) => i.id === id) ?? CS_SHOP[0];
}

/** Moedas do round ao fim de um round (vitória/derrota + abates já somados à parte). */
export function csCoinsAfterRound(coins: number, roundWon: boolean): number {
  return Math.min(CS_MAX_COINS, coins + (roundWon ? CS_ROUND_WIN_COINS : CS_ROUND_LOSS_COINS));
}

/** Compra sensata de bot conforme as moedas (retorna o que ele leva ao round). */
export function csBotLoadout(coins: number, rng: () => number): {
  weapon: WeaponId; shield: number; grenades: number; walls: number; spent: number;
} {
  let left = coins;
  let weapon: WeaponId = 'pistola';
  const choices: Array<[WeaponId, number]> = [
    ['sniper', 2600], ['rifle', 2000], ['escopeta', 1400], ['smg', 1200], ['pistola', 400],
  ];
  // nem sempre compra a mais cara: às vezes economiza para o próximo round
  for (const [id, price] of choices) {
    if (left >= price && (price <= 1400 || rng() > 0.25)) {
      weapon = id;
      left -= price;
      break;
    }
  }
  let shield = 0;
  if (left >= 600 && rng() > 0.3) { shield = 100; left -= 600; }
  let grenades = 0;
  if (left >= 300 && rng() > 0.5) { grenades = 1; left -= 300; }
  let walls = 0;
  if (left >= 300 && rng() > 0.55) { walls = 1; left -= 300; }
  return { weapon, shield, grenades, walls, spent: coins - left };
}

export interface CsResult {
  won: boolean;
  quit: boolean;
  scoreUs: number;
  scoreThem: number;
  kills: number;
  deaths: number;
  mvpName: string;
  mvpKills: number;
  stats?: import('./progression.ts').MatchStats;
}

export function csRewards(r: CsResult): { coins: number; xp: number } {
  if (r.quit) return { coins: 30 + r.kills * 15, xp: 8 + r.kills * 5 };
  return {
    coins: (r.won ? 450 : 180) + r.scoreUs * 60 + r.kills * 35,
    xp: (r.won ? 70 : 30) + r.scoreUs * 8 + r.kills * 12,
  };
}

/* ---------------- Treino de mira: pontuação e desafios ---------------- */
export const TRAINING_CHALLENGES = [30, 60] as const;

/** Pontos de um acerto: dano + bônus de headshot + bônus de distância. */
export function trainingHitPoints(damage: number, headshot: boolean, distance: number): number {
  const distBonus = distance >= 45 ? 30 : distance >= 30 ? 18 : distance >= 18 ? 8 : 0;
  return Math.round(damage) + (headshot ? 50 : 0) + distBonus;
}

export function trainingAccuracy(hits: number, shots: number): number {
  return shots <= 0 ? 100 : Math.round((hits / shots) * 100);
}

/**
 * Recompensa do desafio cronometrado. Anti-farm: só paga bem ao bater o
 * recorde pessoal; repetir sem recorde paga uma gorjeta pequena, e desafio
 * muito fraco não paga nada.
 */
export function trainingChallengeReward(
  score: number, previousBest: number,
): { coins: number; xp: number; newRecord: boolean } {
  const newRecord = score > previousBest && score >= 150;
  if (newRecord) {
    return { coins: Math.min(400, 100 + Math.floor(score / 4)), xp: 25, newRecord: true };
  }
  if (score >= 300) return { coins: 25, xp: 5, newRecord: false };
  return { coins: 0, xp: 0, newRecord: false };
}

export interface TrainingResult {
  score: number;
  hits: number;
  shots: number;
  headshots: number;
  accuracy: number;
  duration: number; // segundos do desafio (30/60)
  newRecord: boolean;
  rewards: { coins: number; xp: number };
}
