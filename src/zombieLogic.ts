// Parte 7: lógica pura do modo cooperativo "Noite dos Infectados".
// Feita do zero e testável em Node. Nomes/visuais originais, sem terceiros.
import { WEAPONS, type WeaponId } from './matchLogic.ts';
import { ATTACHMENTS, type AttachmentId } from './modesLogic.ts';

export type ZombieDifficulty = 'facil' | 'normal' | 'pesadelo';
export interface ZombieDifficultyDef {
  id: ZombieDifficulty;
  icon: string;
  name: string;
  desc: string;
  hpMult: number;
  speedMult: number;
  damageMult: number;
  countMult: number;
  rewardMult: number;
}
export const ZOMBIE_DIFFICULTIES: ZombieDifficultyDef[] = [
  {
    id: 'facil', icon: '🌙', name: 'Fácil',
    desc: 'Para aprender: zumbis mais fracos e lentos, recompensa menor.',
    hpMult: 0.75, speedMult: 0.88, damageMult: 0.7, countMult: 0.8, rewardMult: 0.8,
  },
  {
    id: 'normal', icon: '🧟', name: 'Normal',
    desc: 'A noite como ela é: 10 ondas, chefões e trabalho em equipe.',
    hpMult: 1, speedMult: 1, damageMult: 1, countMult: 1, rewardMult: 1,
  },
  {
    id: 'pesadelo', icon: '💀', name: 'Pesadelo',
    desc: 'Horda maior, rápida e brutal. Recompensa bem maior para quem sobrevive.',
    hpMult: 1.45, speedMult: 1.14, damageMult: 1.45, countMult: 1.3, rewardMult: 1.6,
  },
];
export function zombieDifficultyById(id: string | undefined): ZombieDifficultyDef {
  return ZOMBIE_DIFFICULTIES.find((d) => d.id === id) ?? ZOMBIE_DIFFICULTIES[1];
}

export type ZombieKind = 'comum' | 'corredor' | 'tanque' | 'cuspidor' | 'chefao';
export interface ZombieDef {
  kind: ZombieKind;
  name: string;
  icon: string;
  hp: number;
  speed: number; // m/s
  damage: number; // por pancada
  barricadeDamage: number;
  points: number; // pontos ao eliminar
  scale: number;
  color: number;
  attackRange: number;
  attackCooldown: number;
}
export const ZOMBIES: Record<ZombieKind, ZombieDef> = {
  comum: {
    kind: 'comum', name: 'Infectado', icon: '🧟', hp: 150, speed: 2.55,
    damage: 13, barricadeDamage: 9, points: 70, scale: 1, color: 0x4d7c0f,
    attackRange: 1.9, attackCooldown: 1.05,
  },
  corredor: {
    kind: 'corredor', name: 'Corredor Pálido', icon: '🏃', hp: 95, speed: 5.1,
    damage: 10, barricadeDamage: 6, points: 90, scale: 0.94, color: 0xa3a380,
    attackRange: 1.8, attackCooldown: 0.72,
  },
  tanque: {
    kind: 'tanque', name: 'Tanque da Maré', icon: '🦍', hp: 720, speed: 1.75,
    damage: 30, barricadeDamage: 34, points: 240, scale: 1.38, color: 0x3f6212,
    attackRange: 2.5, attackCooldown: 1.45,
  },
  cuspidor: {
    kind: 'cuspidor', name: 'Cuspidor Ácido', icon: '🧪', hp: 180, speed: 2.9,
    damage: 9, barricadeDamage: 7, points: 130, scale: 1.05, color: 0x65a30d,
    attackRange: 17, attackCooldown: 2.6,
  },
  chefao: {
    kind: 'chefao', name: 'Chefão do Cais', icon: '👹', hp: 3200, speed: 2.35,
    damage: 42, barricadeDamage: 70, points: 1200, scale: 1.85, color: 0x365314,
    attackRange: 3.2, attackCooldown: 1.25,
  },
};

export const ZOMBIE_FINAL_WAVE = 10;
export const ZOMBIE_MAX_ALIVE = 14; // teto simultâneo para performance no celular
export const ZOMBIE_START_POINTS = 500;
export const ZOMBIE_HIT_POINTS = 10;
export const ZOMBIE_HEADSHOT_KILL_BONUS = 40;
export const ZOMBIE_REPAIR_POINTS = 25;
export const ZOMBIE_BARRICADE_HP = 900;
export const ZOMBIE_DOWN_SECONDS = 25;
export const ZOMBIE_REVIVE_SECONDS = 3;

export function isBossWave(wave: number): boolean {
  return wave > 0 && wave % 5 === 0;
}

/** Quantidade total da onda (sem contar o chefão) e ritmo de nascimento. */
export function zombieWavePlan(wave: number, difficulty: ZombieDifficulty = 'normal'): {
  total: number; spawnInterval: number; maxAlive: number; boss: boolean;
} {
  const d = zombieDifficultyById(difficulty);
  const base = 7 + wave * 4 + Math.max(0, wave - 10) * 2;
  return {
    total: Math.max(6, Math.round(base * d.countMult)),
    spawnInterval: Math.max(0.55, 1.7 - wave * 0.09),
    maxAlive: Math.min(ZOMBIE_MAX_ALIVE, 7 + Math.ceil(wave * 0.7)),
    boss: isBossWave(wave),
  };
}

/** Sorteia o tipo conforme a onda (chefão é tratado à parte). */
export function rollZombieKind(wave: number, rng: () => number): Exclude<ZombieKind, 'chefao'> {
  const r = rng();
  const runner = wave >= 2 ? Math.min(0.3, 0.1 + wave * 0.02) : 0;
  const spitter = wave >= 3 ? Math.min(0.18, 0.05 + wave * 0.014) : 0;
  const tank = wave >= 4 ? Math.min(0.16, 0.04 + wave * 0.012) : 0;
  if (r < tank) return 'tanque';
  if (r < tank + spitter) return 'cuspidor';
  if (r < tank + spitter + runner) return 'corredor';
  return 'comum';
}

/** Vida/velocidade/dano escalados por onda + dificuldade. */
export function zombieStats(kind: ZombieKind, wave: number, difficulty: ZombieDifficulty): {
  hp: number; speed: number; damage: number; barricadeDamage: number; points: number;
} {
  const def = ZOMBIES[kind];
  const d = zombieDifficultyById(difficulty);
  const waveHp = 1 + (wave - 1) * (kind === 'chefao' ? 0.16 : 0.11);
  const waveSpeed = 1 + Math.min(0.35, (wave - 1) * 0.025);
  const waveDamage = 1 + (wave - 1) * 0.045;
  return {
    hp: Math.round(def.hp * waveHp * d.hpMult),
    speed: def.speed * waveSpeed * d.speedMult,
    damage: def.damage * waveDamage * d.damageMult,
    barricadeDamage: def.barricadeDamage * waveDamage * d.damageMult,
    points: Math.round(def.points * (1 + (wave - 1) * 0.06)),
  };
}

export type ZombieShopItemId =
  | WeaponId | 'ammo' | 'medkit' | 'grenade' | 'wall' | 'vest' | 'mystery' | AttachmentId;
export interface ZombieShopItem {
  id: ZombieShopItemId;
  name: string;
  icon: string;
  desc: string;
  price: number; // pontos da noite
  kind: 'weapon' | 'item' | 'attachment' | 'mystery';
  station: 'armas' | 'itens' | 'surpresa';
}
export const ZOMBIE_SHOP: ZombieShopItem[] = [
  { id: 'pistola', name: WEAPONS.pistola.name, icon: WEAPONS.pistola.icon, desc: 'Reserva confiável.', price: 500, kind: 'weapon', station: 'armas' },
  { id: 'smg', name: WEAPONS.smg.name, icon: WEAPONS.smg.icon, desc: 'Cadência para segurar a horda.', price: 900, kind: 'weapon', station: 'armas' },
  { id: 'escopeta', name: WEAPONS.escopeta.name, icon: WEAPONS.escopeta.icon, desc: 'Apaga infectado de perto.', price: 1100, kind: 'weapon', station: 'armas' },
  { id: 'xm8', name: WEAPONS.xm8.name, icon: WEAPONS.xm8.icon, desc: 'Precisão futurista para a horda.', price: 1500, kind: 'weapon', station: 'armas' },
  { id: 'rifle', name: WEAPONS.rifle.name, icon: WEAPONS.rifle.icon, desc: 'Equilíbrio para a noite toda.', price: 1400, kind: 'weapon', station: 'armas' },
  { id: 'mp5', name: WEAPONS.mp5.name, icon: WEAPONS.mp5.icon, desc: 'Controle fino de perto.', price: 1000, kind: 'weapon', station: 'armas' },
  { id: 'mp40', name: WEAPONS.mp40.name, icon: WEAPONS.mp40.icon, desc: 'Dano firme contra infectados.', price: 950, kind: 'weapon', station: 'armas' },
  { id: 'sniper', name: WEAPONS.sniper.name, icon: WEAPONS.sniper.icon, desc: 'Headshot no chefão!', price: 1800, kind: 'weapon', station: 'armas' },
  { id: 'ammo', name: 'Munição', icon: '🧰', desc: 'Reserva cheia para suas armas.', price: 250, kind: 'item', station: 'itens' },
  { id: 'medkit', name: 'Kit médico', icon: '🩹', desc: '+1 kit para curar.', price: 400, kind: 'item', station: 'itens' },
  { id: 'vest', name: 'Colete reforçado', icon: '🦺', desc: '100 de escudo.', price: 600, kind: 'item', station: 'itens' },
  { id: 'grenade', name: 'Granada', icon: '💣', desc: '+1 granada de dano em área.', price: 350, kind: 'item', station: 'itens' },
  { id: 'wall', name: 'Parede Tempestade', icon: '🧊', desc: '+1 parede de cobertura.', price: 350, kind: 'item', station: 'itens' },
  { id: 'scope', name: ATTACHMENTS.scope.name, icon: ATTACHMENTS.scope.icon, desc: ATTACHMENTS.scope.desc, price: 500, kind: 'attachment', station: 'armas' },
  { id: 'silencer', name: ATTACHMENTS.silencer.name, icon: ATTACHMENTS.silencer.icon, desc: ATTACHMENTS.silencer.desc, price: 500, kind: 'attachment', station: 'armas' },
  { id: 'mag', name: ATTACHMENTS.mag.name, icon: ATTACHMENTS.mag.icon, desc: ATTACHMENTS.mag.desc, price: 500, kind: 'attachment', station: 'armas' },
  { id: 'mystery', name: 'Caixa Surpresa', icon: '🎁', desc: 'Arma, acessório ou item aleatório. Pode vir coisa rara!', price: 950, kind: 'mystery', station: 'surpresa' },
];
export function zombieShopItem(id: ZombieShopItemId): ZombieShopItem {
  return ZOMBIE_SHOP.find((i) => i.id === id) ?? ZOMBIE_SHOP[0];
}

/** Sorteio da Caixa Surpresa (arma boa é mais rara). */
export function rollMystery(rng: () => number): Exclude<ZombieShopItemId, 'mystery'> {
  const r = rng();
  if (r < 0.1) return 'sniper';
  if (r < 0.24) return 'xm8';
  if (r < 0.38) return 'rifle';
  if (r < 0.52) return 'escopeta';
  if (r < 0.62) return 'mp5';
  if (r < 0.7) return 'mp40';
  if (r < 0.78) return 'smg';
  if (r < 0.86) return (['scope', 'silencer', 'mag'] as AttachmentId[])[Math.floor(rng() * 3)];
  if (r < 0.92) return 'vest';
  if (r < 0.97) return 'grenade';
  return 'wall';
}

export interface ZombieResult {
  won: boolean; // sobreviveu às 10 ondas (extração)
  quit: boolean;
  endless: boolean;
  difficulty: ZombieDifficulty;
  waveReached: number;
  wavesCleared: number;
  kills: number;
  headshots: number;
  revives: number;
  downs: number;
  pointsEarned: number;
  stats?: import('./progression.ts').MatchStats;
}

export function zombieRewards(r: ZombieResult): { coins: number; xp: number } {
  const d = zombieDifficultyById(r.difficulty);
  if (r.quit) {
    return {
      coins: Math.round((40 + r.wavesCleared * 25 + r.kills * 3) * d.rewardMult),
      xp: 8 + r.wavesCleared * 3,
    };
  }
  return {
    coins: Math.round(((r.won ? 900 : 220) + r.wavesCleared * 110 + r.kills * 6
      + Math.max(0, r.waveReached - ZOMBIE_FINAL_WAVE) * 90) * d.rewardMult),
    xp: (r.won ? 110 : 35) + r.wavesCleared * 12 + Math.floor(r.kills / 4),
  };
}
