// Parte 3: personagens originais selecionáveis + passe de missões.
// Lógica pura e testável em Node; o perfil salvo fica em store.ts.

export type CharacterId = 'vex' | 'nina' | 'rafa' | 'iara';

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  icon: string;
  abilityName: string;
  abilityDesc: string;
  priceCoins: number; // 0 = grátis
  // habilidade passiva real na partida
  speedMult: number; // multiplicador de corrida/caminhada
  healMult: number; // multiplicador de cura do kit médico
  startShield: number; // escudo ao pousar
  reloadMult: number; // multiplicador do tempo de recarga (<1 = mais rápido)
  // visual
  skin: number;
  hair: number;
  hairStyle: 'dj' | 'ponytail' | 'cap' | 'antenna';
  // Parte 6: habilidade ATIVA com botão e recarga (só a Iara, por enquanto)
  activeAbility?: { id: 'pulse'; name: string; icon: string; cooldown: number; duration: number; radius: number };
  pants: number;
  css: string;
  gender: 'f' | 'm'; // modelo 3D adulto feminino/masculino
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'vex', name: 'Vex', title: 'DJ da Tempestade', icon: '🎧',
    abilityName: 'Ritmo Acelerado',
    abilityDesc: 'Recarrega as armas 20% mais rápido.',
    priceCoins: 0,
    speedMult: 1, healMult: 1, startShield: 0, reloadMult: 0.8,
    skin: 0xc98a5e, hair: 0x1d1526, hairStyle: 'dj', pants: 0x232733, css: '#7c3aed', gender: 'm',
  },
  {
    id: 'nina', name: 'Nina Névoa', title: 'Corredora da Maré', icon: '🌊',
    abilityName: 'Passo da Maré',
    abilityDesc: 'Corre e anda 9% mais rápido e cura 40% mais com o kit.',
    priceCoins: 0, // feminina grátis: referência do Erick
    speedMult: 1.09, healMult: 1.4, startShield: 0, reloadMult: 1,
    skin: 0x8d5a3b, hair: 0x0e7490, hairStyle: 'ponytail', pants: 0x164e63, css: '#0891b2', gender: 'f',
  },
  {
    id: 'rafa', name: 'Rafa Rocha', title: 'Muralha da Ilha', icon: '🪨',
    abilityName: 'Pele de Rocha',
    abilityDesc: 'Começa a partida com 50 de escudo.',
    priceCoins: 1500,
    speedMult: 0.98, healMult: 1, startShield: 50, reloadMult: 1,
    skin: 0xe8b48c, hair: 0x3f2d20, hairStyle: 'cap', pants: 0x3f3f46, css: '#b45309', gender: 'm',
  },
  {
    id: 'iara', name: 'Iara Sonda', title: 'Olhos da Ilha', icon: '📡',
    abilityName: 'Pulso Sonda',
    abilityDesc: 'Habilidade ativa: toque em 📡 e revele rivais a até 90m no minimapa por 6s. Recarga de 35s.',
    priceCoins: 1800,
    speedMult: 1, healMult: 1, startShield: 0, reloadMult: 1,
    skin: 0x7a4a2b, hair: 0x111827, hairStyle: 'antenna', pants: 0x1e3a5f, css: '#0ea5e9', gender: 'f',
    activeAbility: { id: 'pulse', name: 'Pulso Sonda', icon: '📡', cooldown: 35, duration: 6, radius: 90 },
  },
];

export function characterById(id: string | undefined): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

/* ---------------- Passe de missões ---------------- */

export interface MatchStats {
  damageDealt: number;
  vehicleUses: number;
  ziplineUses: number;
  launcherUses: number;
  grenadesUsed: number;
  wallsPlaced: number;
  // Parte 4
  csMatches: number;
  csWins: number;
  csRoundsWon: number;
  trainingChallenges: number;
  // Parte 5
  headshots: number;
  // Parte 6
  rankedMatches: number;
  abilityUses: number;
  // Parte 7: Noite dos Infectados
  zombieMatches: number;
  zombieWins: number;
  zombieWaves: number;
  zombieKills: number;
  zombieRevives: number;
  // Parte 8: online com amigos
  onlineMatches: number;
  onlineWins: number;
}

export const EMPTY_STATS: MatchStats = {
  damageDealt: 0, vehicleUses: 0, ziplineUses: 0,
  launcherUses: 0, grenadesUsed: 0, wallsPlaced: 0,
  csMatches: 0, csWins: 0, csRoundsWon: 0, trainingChallenges: 0, headshots: 0,
  rankedMatches: 0, abilityUses: 0,
  zombieMatches: 0, zombieWins: 0, zombieWaves: 0, zombieKills: 0, zombieRevives: 0,
  onlineMatches: 0, onlineWins: 0,
};

export type MissionPeriod = 'daily' | 'weekly';
export interface MissionDef {
  id: string;
  period: MissionPeriod;
  icon: string;
  title: string;
  goal: number;
  rewardCoins: number;
  rewardGems: number;
  passXp: number;
}

export const MISSIONS: MissionDef[] = [
  { id: 'd-play', period: 'daily', icon: '🪂', title: 'Jogar 1 partida', goal: 1, rewardCoins: 200, rewardGems: 0, passXp: 20 },
  { id: 'd-kills', period: 'daily', icon: '💀', title: 'Eliminar 3 rivais', goal: 3, rewardCoins: 300, rewardGems: 0, passXp: 30 },
  { id: 'd-top5', period: 'daily', icon: '🎖️', title: 'Ficar no Top 5', goal: 1, rewardCoins: 250, rewardGems: 10, passXp: 30 },
  { id: 'd-vehicle', period: 'daily', icon: '🚗', title: 'Dirigir um veículo ou barco', goal: 1, rewardCoins: 200, rewardGems: 0, passXp: 25 },
  { id: 'd-zipline', period: 'daily', icon: '🛝', title: 'Usar tirolesa ou lançador', goal: 1, rewardCoins: 200, rewardGems: 0, passXp: 25 },
  { id: 'd-damage', period: 'daily', icon: '🎯', title: 'Causar 300 de dano', goal: 300, rewardCoins: 250, rewardGems: 0, passXp: 30 },
  { id: 'w-play', period: 'weekly', icon: '🏝️', title: 'Jogar 5 partidas', goal: 5, rewardCoins: 600, rewardGems: 20, passXp: 60 },
  { id: 'w-kills', period: 'weekly', icon: '🔥', title: 'Eliminar 15 rivais', goal: 15, rewardCoins: 900, rewardGems: 30, passXp: 80 },
  { id: 'w-win', period: 'weekly', icon: '👑', title: 'Vencer 1 partida', goal: 1, rewardCoins: 1000, rewardGems: 50, passXp: 100 },
  { id: 'w-top5', period: 'weekly', icon: '🏅', title: 'Ficar no Top 5 três vezes', goal: 3, rewardCoins: 700, rewardGems: 20, passXp: 70 },
  { id: 'w-ride', period: 'weekly', icon: '🚤', title: 'Usar veículos/tirolesas/lançadores 5 vezes', goal: 5, rewardCoins: 600, rewardGems: 20, passXp: 60 },
  { id: 'w-damage', period: 'weekly', icon: '💥', title: 'Causar 1.500 de dano', goal: 1500, rewardCoins: 800, rewardGems: 30, passXp: 80 },
  // Parte 4: Contra Squad + Treino de Mira
  { id: 'd-cs-play', period: 'daily', icon: '⚔️', title: 'Jogar 1 Contra Squad', goal: 1, rewardCoins: 250, rewardGems: 0, passXp: 30 },
  { id: 'd-cs-rounds', period: 'daily', icon: '🏁', title: 'Vencer 4 rounds no Contra Squad', goal: 4, rewardCoins: 300, rewardGems: 10, passXp: 35 },
  { id: 'd-training', period: 'daily', icon: '🎯', title: 'Completar 1 desafio no Treino de Mira', goal: 1, rewardCoins: 200, rewardGems: 0, passXp: 25 },
  { id: 'w-cs-win', period: 'weekly', icon: '🏆', title: 'Vencer 2 Contra Squad', goal: 2, rewardCoins: 900, rewardGems: 40, passXp: 90 },
  { id: 'd-headshots', period: 'daily', icon: '🎯', title: 'Acertar 5 headshots', goal: 5, rewardCoins: 300, rewardGems: 10, passXp: 35 },
  { id: 'w-headshots', period: 'weekly', icon: '💥', title: 'Acertar 20 headshots', goal: 20, rewardCoins: 800, rewardGems: 30, passXp: 80 },
  { id: 'w-cs-rounds', period: 'weekly', icon: '⚔️', title: 'Vencer 12 rounds no Contra Squad', goal: 12, rewardCoins: 800, rewardGems: 30, passXp: 80 },
  // Parte 6: Ranqueada + habilidade ativa
  { id: 'd-ranked', period: 'daily', icon: '🏆', title: 'Jogar 1 partida Ranqueada', goal: 1, rewardCoins: 300, rewardGems: 10, passXp: 35 },
  { id: 'w-ranked', period: 'weekly', icon: '🏆', title: 'Jogar 5 partidas Ranqueadas', goal: 5, rewardCoins: 900, rewardGems: 40, passXp: 90 },
  { id: 'd-pulse', period: 'daily', icon: '📡', title: 'Usar o Pulso Sonda 2 vezes (Iara)', goal: 2, rewardCoins: 250, rewardGems: 0, passXp: 30 },
  // Parte 7: Noite dos Infectados
  { id: 'd-zombie-waves', period: 'daily', icon: '🧟', title: 'Sobreviver a 5 ondas de infectados', goal: 5, rewardCoins: 350, rewardGems: 10, passXp: 40 },
  { id: 'd-zombie-kills', period: 'daily', icon: '🌙', title: 'Eliminar 30 infectados', goal: 30, rewardCoins: 350, rewardGems: 0, passXp: 40 },
  { id: 'w-zombie-win', period: 'weekly', icon: '🚁', title: 'Ser extraído da Noite dos Infectados', goal: 1, rewardCoins: 1200, rewardGems: 60, passXp: 110 },
  { id: 'w-zombie-waves', period: 'weekly', icon: '🧟', title: 'Sobreviver a 25 ondas de infectados', goal: 25, rewardCoins: 900, rewardGems: 40, passXp: 90 },
  // Parte 8: online com amigos (sala por código)
  { id: 'd-online', period: 'daily', icon: '🌐', title: 'Jogar 1 partida online com um amigo', goal: 1, rewardCoins: 400, rewardGems: 15, passXp: 45 },
  { id: 'w-online', period: 'weekly', icon: '🌐', title: 'Jogar 3 partidas online com amigos', goal: 3, rewardCoins: 1000, rewardGems: 50, passXp: 100 },
  { id: 'w-online-win', period: 'weekly', icon: '👑', title: 'Vencer 1 partida online', goal: 1, rewardCoins: 1000, rewardGems: 50, passXp: 100 },
];

/** Recompensa de cada nível do passe (nível 1..10, 100 XP de passe por nível). */
export const PASS_LEVEL_XP = 100;
export const PASS_REWARDS: Array<{ coins: number; gems: number }> = [
  { coins: 300, gems: 0 }, { coins: 0, gems: 30 }, { coins: 500, gems: 0 },
  { coins: 0, gems: 50 }, { coins: 800, gems: 0 }, { coins: 400, gems: 40 },
  { coins: 1000, gems: 0 }, { coins: 0, gems: 80 }, { coins: 1500, gems: 50 },
  { coins: 2000, gems: 100 },
];

export function passLevel(passXp: number): number {
  return Math.min(PASS_REWARDS.length, Math.floor(Math.max(0, passXp) / PASS_LEVEL_XP));
}

export function dayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}
export function weekKey(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export interface PassState {
  passXp: number;
  claimedPassLevels: number[];
  missionProgress: Record<string, number>;
  claimedPassMissions: string[]; // "d-play@2026-12-11"
  missionDay: string;
  missionWeek: string;
}

export function emptyPassState(now = new Date()): PassState {
  return {
    passXp: 0, claimedPassLevels: [], missionProgress: {},
    claimedPassMissions: [], missionDay: dayKey(now), missionWeek: weekKey(now),
  };
}

/** Zera progresso/resgates quando o dia ou a semana viram. */
export function ensurePassPeriods(p: PassState, now = new Date()): void {
  const today = dayKey(now);
  const week = weekKey(now);
  if (p.missionDay !== today) {
    p.missionDay = today;
    for (const m of MISSIONS) if (m.period === 'daily') delete p.missionProgress[m.id];
    p.claimedPassMissions = p.claimedPassMissions.filter((id) => !id.startsWith('d-'));
  }
  if (p.missionWeek !== week) {
    p.missionWeek = week;
    for (const m of MISSIONS) if (m.period === 'weekly') delete p.missionProgress[m.id];
    p.claimedPassMissions = p.claimedPassMissions.filter((id) => !id.startsWith('w-'));
  }
}

export function missionClaimId(m: MissionDef, p: PassState): string {
  return `${m.id}@${m.period === 'daily' ? p.missionDay : p.missionWeek}`;
}

/** Soma o resultado de uma partida ao progresso das missões e ao XP do passe. */
export function applyMatchToPass(
  p: PassState,
  result: { kills: number; placement: number; won: boolean; quit: boolean },
  stats: MatchStats,
  now = new Date(),
): void {
  ensurePassPeriods(p, now);
  const add = (id: string, amount: number): void => {
    if (amount <= 0) return;
    p.missionProgress[id] = (p.missionProgress[id] ?? 0) + amount;
  };
  const rides = stats.vehicleUses + stats.ziplineUses + stats.launcherUses;
  add('d-play', 1); add('w-play', 1);
  add('d-kills', result.kills); add('w-kills', result.kills);
  if (result.placement <= 5 && !result.quit) { add('d-top5', 1); add('w-top5', 1); }
  if (result.won) add('w-win', 1);
  add('d-vehicle', stats.vehicleUses);
  add('d-zipline', stats.ziplineUses + stats.launcherUses);
  add('w-ride', rides);
  add('d-damage', Math.round(stats.damageDealt));
  add('w-damage', Math.round(stats.damageDealt));
  // Parte 4: Contra Squad
  add('d-cs-play', stats.csMatches ?? 0);
  add('d-cs-rounds', stats.csRoundsWon ?? 0);
  add('w-cs-win', stats.csWins ?? 0);
  add('w-cs-rounds', stats.csRoundsWon ?? 0);
  add('d-headshots', stats.headshots ?? 0);
  add('w-headshots', stats.headshots ?? 0);
  add('d-ranked', stats.rankedMatches ?? 0);
  add('w-ranked', stats.rankedMatches ?? 0);
  add('d-pulse', stats.abilityUses ?? 0);
  add('d-zombie-waves', stats.zombieWaves ?? 0);
  add('w-zombie-waves', stats.zombieWaves ?? 0);
  add('d-zombie-kills', stats.zombieKills ?? 0);
  add('w-zombie-win', stats.zombieWins ?? 0);
  add('d-online', stats.onlineMatches ?? 0);
  add('w-online', stats.onlineMatches ?? 0);
  add('w-online-win', stats.onlineWins ?? 0);
  // XP do passe também vem de jogar: base + abates + colocação
  p.passXp += 15 + result.kills * 5 + (result.won ? 40 : result.placement <= 5 ? 20 : 0);
}

/** Desafio do Treino de Mira concluído: missão diária + um pouco de XP do passe. */
export function applyTrainingToPass(p: PassState, now = new Date()): void {
  ensurePassPeriods(p, now);
  p.missionProgress['d-training'] = (p.missionProgress['d-training'] ?? 0) + 1;
  p.passXp += 8;
}
