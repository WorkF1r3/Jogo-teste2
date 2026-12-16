// Parte 6: Ranqueada local (ligas, pontos, temporada) + Clã local offline.
// Lógica pura e testável em Node. Tudo fica salvo só neste aparelho e os
// rivais/membros são bots — não é online (isso é uma etapa futura).

import { weekKey } from './progression.ts';

/* ================= RANQUEADA ================= */

export interface LeagueDef {
  id: string;
  name: string;
  icon: string;
  minPoints: number;
  color: string;
  /** recompensa ao alcançar a liga pela 1ª vez na temporada */
  rewardCoins: number;
  rewardGems: number;
  /** recompensa de fim de temporada pela maior liga alcançada */
  seasonCoins: number;
  seasonGems: number;
}

export const LEAGUES: LeagueDef[] = [
  { id: 'bronze', name: 'Bronze', icon: '🥉', minPoints: 0, color: '#b45309', rewardCoins: 0, rewardGems: 0, seasonCoins: 300, seasonGems: 0 },
  { id: 'prata', name: 'Prata', icon: '🥈', minPoints: 300, color: '#94a3b8', rewardCoins: 400, rewardGems: 20, seasonCoins: 600, seasonGems: 20 },
  { id: 'ouro', name: 'Ouro', icon: '🥇', minPoints: 700, color: '#eab308', rewardCoins: 700, rewardGems: 40, seasonCoins: 1000, seasonGems: 40 },
  { id: 'platina', name: 'Platina', icon: '💠', minPoints: 1200, color: '#22d3ee', rewardCoins: 1000, rewardGems: 60, seasonCoins: 1500, seasonGems: 70 },
  { id: 'diamante', name: 'Diamante', icon: '💎', minPoints: 1900, color: '#38bdf8', rewardCoins: 1500, rewardGems: 100, seasonCoins: 2200, seasonGems: 120 },
  { id: 'mestre', name: 'Mestre', icon: '👑', minPoints: 2800, color: '#a855f7', rewardCoins: 2200, rewardGems: 160, seasonCoins: 3200, seasonGems: 200 },
  { id: 'lenda', name: 'Lenda da Ilha', icon: '🏆', minPoints: 4000, color: '#f59e0b', rewardCoins: 3500, rewardGems: 300, seasonCoins: 5000, seasonGems: 400 },
];

/** Abaixo desta liga não se perde ponto (proteção inicial). */
export const RANKED_PROTECTION_POINTS = 700; // até o Ouro

export interface LeagueInfo {
  league: LeagueDef;
  index: number;
  division: string; // III, II, I (Lenda não tem divisão)
  label: string; // ex.: "🥇 Ouro II"
  /** 0..1 até a próxima divisão/liga */
  progress: number;
  pointsToNext: number;
  nextLabel: string | null;
}

export function leagueForPoints(points: number): LeagueInfo {
  const pts = Math.max(0, Math.floor(points));
  let index = 0;
  for (let i = 0; i < LEAGUES.length; i++) {
    if (pts >= LEAGUES[i].minPoints) index = i;
  }
  const league = LEAGUES[index];
  const next = LEAGUES[index + 1] ?? null;
  if (!next) {
    return {
      league, index, division: '', label: `${league.icon} ${league.name}`,
      progress: 1, pointsToNext: 0, nextLabel: null,
    };
  }
  const span = next.minPoints - league.minPoints;
  const into = pts - league.minPoints;
  const third = Math.min(2, Math.floor((into / span) * 3));
  const division = ['III', 'II', 'I'][third];
  const divStart = league.minPoints + (span / 3) * third;
  const divEnd = league.minPoints + (span / 3) * (third + 1);
  const nextLabel = third < 2
    ? `${league.icon} ${league.name} ${['III', 'II', 'I'][third + 1]}`
    : `${next.icon} ${next.name} III`;
  return {
    league, index, division,
    label: `${league.icon} ${league.name} ${division}`,
    progress: Math.min(1, Math.max(0, (pts - divStart) / (divEnd - divStart))),
    pointsToNext: Math.max(0, Math.ceil(divEnd - pts)),
    nextLabel,
  };
}

/** Pontos de uma partida Battle Royale ranqueada. */
export function rankedDeltaBR(input: {
  placement: number; kills: number; won: boolean; quit?: boolean; points: number;
}): number {
  if (input.quit) return input.points >= RANKED_PROTECTION_POINTS ? -25 : 0;
  const p = Math.max(1, input.placement);
  let base = 0;
  if (input.won || p === 1) base = 60;
  else if (p <= 3) base = 40;
  else if (p <= 5) base = 28;
  else if (p <= 10) base = 14;
  else if (p <= 15) base = 2;
  else base = -16;
  // ligas altas: colocação ruim pesa mais
  if (base < 0 && input.points >= 1900) base = -26;
  else if (base < 0 && input.points >= 1200) base = -20;
  const delta = base + Math.max(0, Math.floor(input.kills)) * 6;
  // proteção inicial: Bronze/Prata nunca perdem ponto
  if (input.points < RANKED_PROTECTION_POINTS) return Math.max(0, delta);
  return delta;
}

/** Pontos de um Contra Squad ranqueado (mesma escada de ligas). */
export function rankedDeltaCS(input: {
  won: boolean; kills: number; deaths: number; scoreUs: number; scoreThem: number;
  quit?: boolean; points: number;
}): number {
  if (input.quit) return input.points >= RANKED_PROTECTION_POINTS ? -25 : 0;
  let delta: number;
  if (input.won) {
    delta = 34 + input.scoreUs * 2 + Math.max(0, input.kills) * 3 - Math.max(0, input.deaths);
  } else {
    delta = -16 + input.scoreUs * 3 + Math.max(0, input.kills) * 2 - Math.max(0, input.deaths);
    if (input.points >= 1900) delta -= 8;
  }
  if (input.points < RANKED_PROTECTION_POINTS) return Math.max(0, delta);
  return delta;
}

/** Dificuldade dos bots conforme a liga (declarada na tela da Ranqueada). */
export function botDifficultyForPoints(points: number): {
  leagueIndex: number;
  skillBonus: number; // soma na habilidade do bot
  reactionMult: number; // <1 = reage mais rápido
  hitMult: number; // multiplicador da chance de acerto
  gearLuck: number; // sorte de arma melhor no loot/compra
  label: string;
} {
  const info = leagueForPoints(points);
  const i = info.index;
  return {
    leagueIndex: i,
    skillBonus: i * 0.07,
    reactionMult: 1 - i * 0.06,
    hitMult: 1 + i * 0.08,
    gearLuck: i * 0.04,
    label: ['Bots tranquilos', 'Bots atentos', 'Bots treinados', 'Bots afiados',
      'Bots veteranos', 'Bots elite', 'Bots lenda (quase perfeitos, sem aimbot)'][i],
  };
}

/* ---- Temporada local de 30 dias ---- */

export const SEASON_DAYS = 30;
const DAY_MS = 86_400_000;

export function seasonIndexAt(now = new Date()): number {
  return Math.floor(now.getTime() / (SEASON_DAYS * DAY_MS));
}
export function seasonIdAt(now = new Date()): string {
  return `T${seasonIndexAt(now)}`;
}
export function seasonEndsAt(now = new Date()): Date {
  return new Date((seasonIndexAt(now) + 1) * SEASON_DAYS * DAY_MS);
}
export function seasonDaysLeft(now = new Date()): number {
  return Math.max(0, Math.ceil((seasonEndsAt(now).getTime() - now.getTime()) / DAY_MS));
}

export interface RankedState {
  points: number;
  seasonId: string;
  peakPoints: number;
  peakLeagueId: string;
  claimedLeagueRewards: string[]; // ligas já premiadas nesta temporada
  pendingSeasonReward: { seasonId: string; leagueId: string; coins: number; gems: number } | null;
  history: Array<{ seasonId: string; leagueId: string; points: number }>;
  matches: number;
  wins: number;
  kills: number;
}

export function emptyRankedState(now = new Date()): RankedState {
  return {
    points: 0, seasonId: seasonIdAt(now), peakPoints: 0, peakLeagueId: 'bronze',
    claimedLeagueRewards: [], pendingSeasonReward: null, history: [],
    matches: 0, wins: 0, kills: 0,
  };
}

/**
 * Vira a temporada se a data passou: guarda a recompensa da maior liga
 * alcançada para resgatar, registra histórico e reseta parcialmente os
 * pontos (40% do que tinha, no máximo 1.000). Retorna true se virou.
 */
export function ensureSeason(s: RankedState, now = new Date()): boolean {
  const current = seasonIdAt(now);
  if (s.seasonId === current) return false;
  const peak = LEAGUES.find((l) => l.id === s.peakLeagueId) ?? LEAGUES[0];
  if (s.matches > 0 || s.peakPoints > 0) {
    s.pendingSeasonReward = {
      seasonId: s.seasonId, leagueId: peak.id,
      coins: peak.seasonCoins, gems: peak.seasonGems,
    };
    s.history = [...s.history, { seasonId: s.seasonId, leagueId: peak.id, points: s.peakPoints }].slice(-6);
  }
  s.points = Math.min(1000, Math.floor(s.points * 0.4));
  s.seasonId = current;
  s.peakPoints = s.points;
  s.peakLeagueId = leagueForPoints(s.points).league.id;
  s.claimedLeagueRewards = LEAGUES.filter((l) => l.minPoints <= s.points).map((l) => l.id);
  s.matches = 0;
  s.wins = 0;
  s.kills = 0;
  return true;
}

export interface RankedApplyResult {
  delta: number;
  before: number;
  after: number;
  leagueBefore: LeagueInfo;
  leagueAfter: LeagueInfo;
  promotedLeague: boolean;
  rewardCoins: number;
  rewardGems: number;
}

/** Aplica o delta de pontos, atualiza pico e premia liga nova (1x/temporada). */
export function applyRankedDelta(
  s: RankedState, delta: number, input: { won: boolean; kills: number }, now = new Date(),
): RankedApplyResult {
  ensureSeason(s, now);
  const before = s.points;
  const leagueBefore = leagueForPoints(before);
  s.points = Math.max(0, before + Math.round(delta));
  s.matches += 1;
  if (input.won) s.wins += 1;
  s.kills += Math.max(0, Math.floor(input.kills));
  if (s.points > s.peakPoints) {
    s.peakPoints = s.points;
    s.peakLeagueId = leagueForPoints(s.points).league.id;
  }
  const leagueAfter = leagueForPoints(s.points);
  let rewardCoins = 0;
  let rewardGems = 0;
  for (const league of LEAGUES) {
    if (s.points >= league.minPoints && !s.claimedLeagueRewards.includes(league.id)) {
      s.claimedLeagueRewards.push(league.id);
      rewardCoins += league.rewardCoins;
      rewardGems += league.rewardGems;
    }
  }
  return {
    delta: s.points - before, before, after: s.points,
    leagueBefore, leagueAfter,
    promotedLeague: leagueAfter.index > leagueBefore.index,
    rewardCoins, rewardGems,
  };
}

/* ================= CLÃ LOCAL ================= */

export interface ClanMissionDef {
  id: string;
  icon: string;
  title: string;
  goal: number;
  rewardCoins: number;
  rewardGems: number;
  clanXp: number;
}

export const CLAN_MISSIONS: ClanMissionDef[] = [
  { id: 'c-kills', icon: '💀', title: 'O clã elimina 40 rivais na semana', goal: 40, rewardCoins: 600, rewardGems: 20, clanXp: 60 },
  { id: 'c-wins', icon: '👑', title: 'O clã vence 3 partidas (BR ou CS)', goal: 3, rewardCoins: 800, rewardGems: 40, clanXp: 80 },
  { id: 'c-cs', icon: '⚔️', title: 'Vencer 10 rounds de Contra Squad', goal: 10, rewardCoins: 500, rewardGems: 20, clanXp: 50 },
  { id: 'c-training', icon: '🎯', title: 'Completar 3 desafios de treino', goal: 3, rewardCoins: 400, rewardGems: 10, clanXp: 40 },
  { id: 'c-headshots', icon: '🎯', title: 'Acertar 25 headshots', goal: 25, rewardCoins: 600, rewardGems: 30, clanXp: 60 },
  { id: 'c-zombies', icon: '🧟', title: 'O clã sobrevive a 20 ondas de infectados', goal: 20, rewardCoins: 700, rewardGems: 30, clanXp: 70 },
  { id: 'c-online', icon: '🌐', title: 'Jogar 3 partidas online com amigos', goal: 3, rewardCoins: 800, rewardGems: 40, clanXp: 80 },
];

export interface ClanPreset {
  id: string;
  name: string;
  tag: string;
  icon: string;
  motto: string;
  members: string[];
}

export const CLAN_PRESETS: ClanPreset[] = [
  {
    id: 'tempestade', name: 'Filhos da Tempestade', tag: 'TMP', icon: '⛈️',
    motto: 'A gente cai junto e sai junto.',
    members: ['CapitãRita', 'DJdaIlha', 'SombraVeloz', 'FenixBR', 'TrovãoAzul', 'MiraFina'],
  },
  {
    id: 'porto', name: 'Guarda do Porto', tag: 'PRT', icon: '⚓',
    motto: 'Ninguém passa pelo cais.',
    members: ['VelhoLobo', 'NinaNévoa', 'ContêinerKing', 'MaréAlta', 'Bússola', 'Farol'],
  },
  {
    id: 'selva', name: 'Predadores da Selva', tag: 'SLV', icon: '🌿',
    motto: 'Silêncio, depois o headshot.',
    members: ['OnçaPintada', 'Camuflado', 'RioBravo', 'FolhaSeca', 'ArcoVerde', 'NoiteNaMata'],
  },
];

export interface ClanState {
  clanId: string; // preset id ou 'proprio'
  name: string;
  tag: string;
  icon: string;
  xp: number; // XP total do clã (define o nível)
  week: string;
  progress: Record<string, number>;
  claimed: string[]; // ids de missão resgatados nesta semana
  joinedAt: number;
  frameUnlocked: boolean; // moldura de avatar do clã (nível 3+)
}

export const CLAN_LEVEL_XP = 150;
export const CLAN_MAX_LEVEL = 10;

export function clanLevel(xp: number): number {
  return Math.min(CLAN_MAX_LEVEL, 1 + Math.floor(Math.max(0, xp) / CLAN_LEVEL_XP));
}

/** v53: nome de clã sem HTML (antes <svg onload=...> rodava na tela do clã). */
export function sanitizeClanName(raw: string): string {
  const clean = String(raw ?? '')
    .replace(/[<>"'`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim().slice(0, 24);
  return clean || 'Meu Clã';
}
const escHtml = (v: string): string => v
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

export function createClanState(name: string, tag: string, now = new Date()): ClanState {
  return {
    clanId: 'proprio',
    name: sanitizeClanName(name),
    tag: (tag.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'CLA'),
    icon: '🛡️', xp: 0, week: weekKey(now), progress: {}, claimed: [],
    joinedAt: now.getTime(), frameUnlocked: false,
  };
}

export function joinPresetClan(presetId: string, now = new Date()): ClanState {
  const preset = CLAN_PRESETS.find((c) => c.id === presetId) ?? CLAN_PRESETS[0];
  return {
    clanId: preset.id, name: preset.name, tag: preset.tag, icon: preset.icon,
    xp: 320, week: weekKey(now), progress: {}, claimed: [],
    joinedAt: now.getTime(), frameUnlocked: false,
  };
}

/** Membros do clã (você + bots nomeados) com cargo e contribuição da semana. */
export function clanMembers(
  clan: ClanState, nickname: string,
): Array<{ name: string; role: string; points: number; you: boolean }> {
  const preset = CLAN_PRESETS.find((c) => c.id === clan.clanId);
  const bots = preset ? preset.members : ['CapitãRita', 'DJdaIlha', 'SombraVeloz', 'FenixBR', 'MiraFina'];
  const seed = [...clan.week].reduce((a, c) => a + c.charCodeAt(0), 0);
  const list = bots.map((name, i) => ({
    name,
    role: i === 0 ? 'Líder' : i < 3 ? 'Oficial' : 'Membro',
    points: 40 + ((seed * (i + 3)) % 160),
    you: false,
  }));
  const yourPoints = Object.values(clan.progress).reduce((a, b) => a + b, 0);
  list.push({
    name: nickname,
    role: clan.clanId === 'proprio' ? 'Líder' : 'Membro',
    points: yourPoints,
    you: true,
  });
  return list.sort((a, b) => b.points - a.points);
}

export interface ClanProgressInput {
  kills: number;
  wins: number;
  csRoundsWon: number;
  trainingChallenges: number;
  headshots: number;
  matches: number;
  zombieWaves?: number;
  onlineMatches?: number;
}

export const EMPTY_CLAN_INPUT: ClanProgressInput = {
  kills: 0, wins: 0, csRoundsWon: 0, trainingChallenges: 0, headshots: 0, matches: 0,
};

/** Zera progresso/resgates quando a semana vira. */
export function ensureClanWeek(clan: ClanState, now = new Date()): void {
  const week = weekKey(now);
  if (clan.week !== week) {
    clan.week = week;
    clan.progress = {};
    clan.claimed = [];
  }
}

/**
 * Soma a sua contribuição real + a contribuição simulada dos membros bots
 * (eles jogam enquanto você joga: por partida, o clã ganha um empurrão).
 */
export function applyToClan(clan: ClanState, input: ClanProgressInput, now = new Date()): void {
  ensureClanWeek(clan, now);
  const add = (id: string, amount: number): void => {
    if (amount > 0) clan.progress[id] = (clan.progress[id] ?? 0) + amount;
  };
  const m = Math.max(0, input.matches);
  add('c-kills', input.kills + m * 3); // membros: ~3 abates por partida sua
  add('c-wins', input.wins);
  add('c-cs', input.csRoundsWon + (input.csRoundsWon > 0 ? 2 : 0));
  add('c-training', input.trainingChallenges);
  add('c-headshots', input.headshots + m * 2);
  add('c-zombies', (input.zombieWaves ?? 0) + ((input.zombieWaves ?? 0) > 0 ? 2 : 0));
  add('c-online', input.onlineMatches ?? 0);
}

/** Resgata a recompensa de uma missão do clã (1x por semana) e sobe o nível. */
export function claimClanMission(
  clan: ClanState, missionId: string, now = new Date(),
): { coins: number; gems: number; clanXp: number; levelBefore: number; levelAfter: number; frameJustUnlocked: boolean } | null {
  ensureClanWeek(clan, now);
  const def = CLAN_MISSIONS.find((x) => x.id === missionId);
  if (!def) return null;
  if ((clan.progress[def.id] ?? 0) < def.goal) return null;
  if (clan.claimed.includes(def.id)) return null;
  const levelBefore = clanLevel(clan.xp);
  clan.claimed.push(def.id);
  clan.xp += def.clanXp;
  const levelAfter = clanLevel(clan.xp);
  const frameJustUnlocked = !clan.frameUnlocked && levelAfter >= 3;
  if (frameJustUnlocked) clan.frameUnlocked = true;
  return {
    coins: def.rewardCoins, gems: def.rewardGems, clanXp: def.clanXp,
    levelBefore, levelAfter, frameJustUnlocked,
  };
}

/** Mensagens simuladas do chat do clã (reagem ao nível/missões). */
export function clanChatMessages(clan: ClanState, nickname: string): string[] {
  const preset = CLAN_PRESETS.find((c) => c.id === clan.clanId);
  const members = preset ? preset.members : ['CapitãRita', 'DJdaIlha', 'SombraVeloz'];
  const done = CLAN_MISSIONS.filter((m) => (clan.progress[m.id] ?? 0) >= m.goal).length;
  const msgs = [
    `<b>${members[0]}:</b> Bem-vindo ao ${escHtml(clan.name)}, ${escHtml(nickname)}! 🛡️`,
    `<b>${members[1]}:</b> Missões da semana tão andando — ${done}/${CLAN_MISSIONS.length} completas.`,
    `<b>${members[2]}:</b> Quem fecha um CS no Porto hoje? ⚓`,
  ];
  if (clanLevel(clan.xp) >= 3) {
    msgs.push(`<b>Sistema:</b> Clã nível ${clanLevel(clan.xp)} — moldura de avatar desbloqueada! ✨`);
  }
  return msgs;
}
