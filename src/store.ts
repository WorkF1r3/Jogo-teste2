// Perfil do convidado + configurações, salvos só neste aparelho (localStorage).
// Código novo, feito do zero para a Parte 1 (Android).

import {
  applyMatchToPass, applyTrainingToPass, characterById, emptyPassState, ensurePassPeriods, migrateCharacterId,
  type CharacterId, type MatchStats, type PassState,
} from './progression.ts';
import type { BrMapChoice, CsResult, GameModeId, TrainingResult } from './modesLogic.ts';
export { BR_MAPS, brMapById, resolveBrMap } from './modesLogic.ts';
export type { BrMapChoice, BrMapId } from './modesLogic.ts';
import { defaultHudLayout, sanitizeHudLayout, type HudLayout } from './hudLayout.ts';
export type { HudLayout, HudButtonId, HudButtonLayout } from './hudLayout.ts';
import {
  zombieDifficultyById, type ZombieDifficulty, type ZombieResult,
} from './zombieLogic.ts';
import { suggestedFrameRate, type DeviceProfile } from './perfLogic.ts';
export { ZOMBIE_DIFFICULTIES, ZOMBIE_SHOP, zombieDifficultyById, zombieRewards } from './zombieLogic.ts';
export type { ZombieDifficulty, ZombieResult } from './zombieLogic.ts';
import {
  BACKPACKS, LEGACY_BACKPACK_LEVEL, OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, applyToEvents, backpackIdForLevel, doubleCoinsActive,
  backpackById, DEFAULT_WARDROBE, emptyEventsState, encodeWardrobe, ensureEventPeriods, outfitById, sanitizeWardrobe, vehicleSkinById, wardrobeHex, weaponSkinById,
  type CsMapChoice, type EquippedWeaponSkins, type EventsState, type WardrobeState,
} from './cosmetics.ts';
export {
  BACKPACKS, LOGIN_REWARDS, OUTFITS, RARITY_LABEL, VEHICLE_SKINS, WEAPON_SKINS, WHEEL_PRIZES,
  claimDailyLogin, claimEvent, cosmeticPrice, csMapById, deleteSkinPack,
  doubleCoinsActive, downloadSkinPack, downloadedSkinKb, ensureEventPeriods,
  eventActive, eventClaimId, eventDeadlineLabel, eventDefs, isSkinDownloaded,
  backpackById, BOTTOM_STYLES, DEFAULT_WARDROBE, encodeWardrobe, HAIR_STYLES, HAT_STYLES, loginDayAvailable, outfitById, sanitizeWardrobe, skinPackCatalog, skinRarity, skinSizeKb, WARDROBE_CATEGORIES, WARDROBE_COLORS, wardrobeHex,
  spinWheel, totalSkinKb, vehicleSkinById, weaponSkinById, wheelAvailable,
} from './cosmetics.ts';
export type { SkinPackItem, SkinPackKind, SkinRarity, WardrobeState } from './cosmetics.ts';
export type { CsMapChoice, CsMapId, EventsState } from './cosmetics.ts';
export { CS_MAPS } from './cosmetics.ts';
export type { CsResult, GameModeId, TrainingResult };
export type { CharacterId, MatchStats, PassState };
export { CHARACTERS, MISSIONS, PASS_REWARDS, PASS_LEVEL_XP, characterById, ensurePassPeriods, migrateCharacterId, missionClaimId, passLevel } from './progression.ts';
import {
  LEAGUES, applyRankedDelta, applyToClan, claimClanMission, clanChatMessages, clanLevel,
  clanMembers, createClanState, emptyRankedState, ensureClanWeek, ensureSeason, sanitizeClanName,
  joinPresetClan, leagueForPoints, rankedDeltaBR, rankedDeltaCS,
  seasonDaysLeft, seasonEndsAt,
  type ClanState, type RankedApplyResult, type RankedState,
} from './meta.ts';
export {
  CLAN_MAX_LEVEL, CLAN_MISSIONS, CLAN_PRESETS, LEAGUES, RANKED_PROTECTION_POINTS,
  botDifficultyForPoints, claimClanMission, clanChatMessages, clanLevel, clanMembers,
  createClanState, ensureClanWeek, ensureSeason, joinPresetClan, leagueForPoints,
  seasonDaysLeft, seasonEndsAt,
} from './meta.ts';
export type { ClanState, RankedApplyResult, RankedState } from './meta.ts';

export interface Profile {
  nickname: string;
  playerId: string;
  level: number;
  xp: number; // 0..99 dentro do nível atual
  coins: number;
  gems: number;
  jacket: number; // índice da cor da jaqueta/avatar
  mode: 'solo' | 'duo' | 'squad';
  matches: number;
  wins: number;
  kills: number;
  unlockedJackets: number[];
  claimedMail: boolean;
  claimedMissions: string[]; // ids com data, ex.: "login-2026-12-11"
  friends: string[];
  createdAt: number;
  // Parte 3
  character: CharacterId;
  unlockedCharacters: CharacterId[];
  pass: PassState;
  // Parte 4
  gameMode: GameModeId;
  csMatches: number;
  csWins: number;
  csKills: number;
  trainingBest30: number;
  trainingBest60: number;
  // v34: sem skins; campos antigos ficam só para migração do save
  unlockedWeaponSkins: string[];
  weaponSkins: EquippedWeaponSkins; // skin equipada por arma
  unlockedVehicleSkins: string[];
  vehicleSkin: string;
  unlockedOutfits: string[];
  outfit: string;
  /** guarda-roupa: roupa principal equipada (base apropriada sempre) */
  mainOutfitEquipped: boolean;
  wardrobe: WardrobeState; // cores/cabelo grátis do guarda-roupa
  disabledOutfits: string[];
  disabledWeaponSkins: string[];
  disabledVehicleSkins: string[];
  unlockedBackpacks: string[]; // mochilas realistas nível 1/2/3
  backpack: string;
  disabledBackpacks: string[];
  csMap: CsMapChoice;
  brMap: BrMapChoice; // mapa único: Ilha Bermuda
  events: EventsState;
  // Parte 6: Ranqueada local + Clã local
  ranked: RankedState;
  rankedOn: boolean;
  clan: ClanState | null;
  // Parte 7: Noite dos Infectados
  zombieDifficulty: ZombieDifficulty;
  zombieMatches: number;
  zombieWins: number;
  zombieKills: number;
  zombieRevives: number;
  zombieBestWave: Record<ZombieDifficulty, number>;
  // Parte 8: online com amigos
  onlineMatches: number;
  onlineWins: number;
  onlineRewardIds: string[]; // partidas online já recompensadas (sem duplicar)
}

export interface Settings {
  quality: 'auto' | 'baixo' | 'medio' | 'alto' | 'ultra';
  volume: number; // 0..100 efeitos
  music: number; // 0..100 música/ambiente
  muted: boolean;
  sensitivity: number; // 10..300 (%) câmera livre
  sensitivityAds: number; // mira de ferro/red dot
  sensitivityScope2: number; // luneta 2x
  sensitivityScope4: number; // luneta 4x
  sensitivityScope8: number; // luneta 8x
  aimAssist: number; // 0..100 força da mira que gruda
  joystickSide: 'left' | 'right';
  joystickSize: number; // 80..140 (%)
  hudOpacity: number; // 40..100
  hudScale: 'compact' | 'standard' | 'large';
  hudShowHealth: boolean;
  hudShowMatchCounter: boolean;
  hudShowControls: boolean;
  hudLayout: HudLayout; // layout ativo (espelho do preset escolhido)
  hudPreset: 1 | 2; // HUD 1 ou HUD 2 do editor
  hudLayouts: { 1: HudLayout; 2: HudLayout }; // dois HUDs salvos
  showFps: boolean;
  frameRate: 30 | 60 | 90 | 120; // meta de FPS (30 fraco / 60 / 90 / 120 forte)
  batterySaver: boolean; // economia: FPS alto com menos resolução/efeito
}

export const JACKETS = [
  { name: 'Tempestade Neon', color: 0x7c3aed, accent: 0x22d3ee, css: '#7c3aed' },
  { name: 'Vermelho Asfalto', color: 0xdc2626, accent: 0xfacc15, css: '#dc2626' },
  { name: 'Verde Selva', color: 0x16a34a, accent: 0xfde047, css: '#16a34a' },
  { name: 'Azul Oceano', color: 0x2563eb, accent: 0x67e8f9, css: '#2563eb' },
  { name: 'Dourado Lendário', color: 0xd97706, accent: 0xfff7cc, css: '#d97706' },
] as const;

const PROFILE_KEY = 'ilha_bermuda_profile_v2';
const SETTINGS_KEY = 'ilha_bermuda_settings_v2';
const TERMS_KEY = 'ilha_bermuda_terms_v2';

function readJson<T>(key: string): Partial<T> | null {
  // v53: se o save principal estiver corrompido (app morto no meio da
  // escrita), tenta o backup em vez de zerar o progresso em silêncio.
  for (const k of [key, `${key}_backup`]) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<T>;
      if (parsed && typeof parsed === 'object') return parsed;
    } catch { /* tenta o backup */ }
  }
  return null;
}
function writeJson(key: string, value: unknown): void {
  try {
    // guarda a versão anterior válida como backup antes de sobrescrever
    const prev = localStorage.getItem(key);
    if (prev) {
      try { JSON.parse(prev); localStorage.setItem(`${key}_backup`, prev); }
      catch { /* anterior já estava quebrado: não vira backup */ }
    }
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // sem espaço: solta o backup e tenta gravar o principal uma vez
    try {
      localStorage.removeItem(`${key}_backup`);
      localStorage.setItem(key, JSON.stringify(value));
    } catch { /* armazenamento indisponível: segue sem salvar */ }
  }
}
// v53: inteiro sempre (jacket 2.5 de save quebrado quebrava o lobby)
const clamp = (v: unknown, min: number, max: number, fb: number): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.floor(Math.min(max, Math.max(min, v))) : fb;

export function sanitizeNickname(raw: string): string {
  const clean = raw.replace(/[^\p{L}\p{N}_ .-]/gu, '').trim().slice(0, 16);
  return clean.length >= 2 ? clean : '';
}

export function peekNickname(): string {
  const p = readJson<Profile>(PROFILE_KEY);
  return typeof p?.nickname === 'string' ? p.nickname : '';
}

function sanitizePass(raw: unknown): PassState {
  const base = emptyPassState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<PassState>;
  const progress: Record<string, number> = {};
  if (r.missionProgress && typeof r.missionProgress === 'object') {
    for (const [k, v] of Object.entries(r.missionProgress)) {
      if (typeof v === 'number' && Number.isFinite(v)) progress[k] = Math.max(0, v);
    }
  }
  return {
    passXp: clamp(r.passXp, 0, 9_999_999, 0),
    claimedPassLevels: Array.isArray(r.claimedPassLevels)
      ? r.claimedPassLevels.filter((n) => typeof n === 'number') : [],
    missionProgress: progress,
    claimedPassMissions: Array.isArray(r.claimedPassMissions)
      ? r.claimedPassMissions.filter((x) => typeof x === 'string') : [],
    missionDay: typeof r.missionDay === 'string' ? r.missionDay : base.missionDay,
    missionWeek: typeof r.missionWeek === 'string' ? r.missionWeek : base.missionWeek,
  };
}

function sanitizeEvents(raw: unknown): EventsState {
  const base = emptyEventsState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<EventsState>;
  const progress: Record<string, number> = {};
  if (r.progress && typeof r.progress === 'object') {
    for (const [k, v] of Object.entries(r.progress)) {
      if (typeof v === 'number' && Number.isFinite(v)) progress[k] = Math.max(0, v);
    }
  }
  const state: EventsState = {
    progress,
    claimed: Array.isArray(r.claimed) ? r.claimed.filter((x) => typeof x === 'string') : [],
    dailyKey: typeof r.dailyKey === 'string' ? r.dailyKey : base.dailyKey,
    weekKey: typeof r.weekKey === 'string' ? r.weekKey : base.weekKey,
    weekendKey: typeof r.weekendKey === 'string' ? r.weekendKey : base.weekendKey,
    loginStreak: clamp(r.loginStreak, 0, 7, 0),
    lastLoginDay: typeof r.lastLoginDay === 'string' ? r.lastLoginDay : '',
    wheelLastDay: typeof r.wheelLastDay === 'string' ? r.wheelLastDay : '',
  };
  ensureEventPeriods(state);
  return state;
}

function sanitizeIdList(raw: unknown, valid: string[]): string[] {
  const list = Array.isArray(raw)
    ? raw.filter((x): x is string => typeof x === 'string' && valid.includes(x))
    : [];
  return [...new Set(['padrao', ...list])];
}

function sanitizeRanked(raw: unknown): RankedState {
  const base = emptyRankedState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<RankedState>;
  const state: RankedState = {
    points: clamp(r.points, 0, 99_999, 0),
    seasonId: typeof r.seasonId === 'string' ? r.seasonId : base.seasonId,
    peakPoints: clamp(r.peakPoints, 0, 99_999, 0),
    peakLeagueId: LEAGUES.some((l) => l.id === r.peakLeagueId) ? String(r.peakLeagueId) : 'bronze',
    claimedLeagueRewards: Array.isArray(r.claimedLeagueRewards)
      ? r.claimedLeagueRewards.filter((x) => typeof x === 'string') : [],
    pendingSeasonReward: r.pendingSeasonReward && typeof r.pendingSeasonReward === 'object'
      ? {
          seasonId: String(r.pendingSeasonReward.seasonId ?? ''),
          leagueId: String(r.pendingSeasonReward.leagueId ?? 'bronze'),
          coins: clamp(r.pendingSeasonReward.coins, 0, 99_999, 0),
          gems: clamp(r.pendingSeasonReward.gems, 0, 99_999, 0),
        }
      : null,
    history: Array.isArray(r.history)
      ? r.history.filter((h) => h && typeof h === 'object').slice(-6)
          .map((h) => ({ seasonId: String(h.seasonId ?? ''), leagueId: String(h.leagueId ?? 'bronze'), points: clamp(h.points, 0, 99_999, 0) }))
      : [],
    matches: clamp(r.matches, 0, 9_999_999, 0),
    wins: clamp(r.wins, 0, 9_999_999, 0),
    kills: clamp(r.kills, 0, 9_999_999, 0),
  };
  ensureSeason(state);
  return state;
}

function sanitizeClan(raw: unknown): ClanState | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ClanState>;
  if (typeof r.name !== 'string' || typeof r.tag !== 'string') return null;
  const progress: Record<string, number> = {};
  if (r.progress && typeof r.progress === 'object') {
    for (const [k, v] of Object.entries(r.progress)) {
      if (typeof v === 'number' && Number.isFinite(v)) progress[k] = Math.max(0, v);
    }
  }
  const clan: ClanState = {
    clanId: typeof r.clanId === 'string' ? r.clanId : 'proprio',
    name: sanitizeClanName(r.name), // v53: sem HTML
    tag: r.tag.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'CLA',
    icon: typeof r.icon === 'string' ? r.icon : '🛡️',
    xp: clamp(r.xp, 0, 9_999_999, 0),
    week: typeof r.week === 'string' ? r.week : '',
    progress,
    claimed: Array.isArray(r.claimed) ? r.claimed.filter((x) => typeof x === 'string') : [],
    joinedAt: typeof r.joinedAt === 'number' ? r.joinedAt : Date.now(),
    frameUnlocked: Boolean(r.frameUnlocked),
  };
  ensureClanWeek(clan);
  return clan;
}

export function loadOrCreateProfile(nicknameWanted: string): Profile {
  const saved = readJson<Profile>(PROFILE_KEY);
  const wanted = sanitizeNickname(nicknameWanted);
  if (saved && typeof saved.playerId === 'string') {
    const profile: Profile = {
      nickname: wanted || sanitizeNickname(String(saved.nickname ?? '')) || 'Sobrevivente',
      playerId: saved.playerId,
      level: clamp(saved.level, 1, 100, 1),
      xp: clamp(saved.xp, 0, 99, 0),
      coins: clamp(saved.coins, 0, 9_999_999, 1500),
      gems: clamp(saved.gems, 0, 9_999_999, 300),
      jacket: clamp(saved.jacket, 0, JACKETS.length - 1, 0),
      mode: saved.mode === 'duo' || saved.mode === 'squad' ? saved.mode : 'solo',
      matches: clamp(saved.matches, 0, 9_999_999, 0),
      wins: clamp(saved.wins, 0, 9_999_999, 0),
      kills: clamp(saved.kills, 0, 9_999_999, 0),
      unlockedJackets: Array.isArray(saved.unlockedJackets)
        ? saved.unlockedJackets.filter((n) => typeof n === 'number')
        : [0, 1, 2, 3],
      claimedMail: Boolean(saved.claimedMail),
      claimedMissions: Array.isArray(saved.claimedMissions)
        ? saved.claimedMissions.filter((s) => typeof s === 'string')
        : [],
      friends: Array.isArray(saved.friends)
        ? saved.friends.filter((s) => typeof s === 'string').slice(0, 50)
        : [],
      createdAt: typeof saved.createdAt === 'number' ? saved.createdAt : Date.now(),
      character: characterById(saved.character).id,
      unlockedCharacters: ['nina', 'vex'] as CharacterId[], // v37: só Aurora/Atlas
      pass: sanitizePass(saved.pass),
      gameMode: 'br', csMatches: 0, csWins: 0, csKills: 0, trainingBest30: 0, trainingBest60: 0,
      unlockedWeaponSkins: ['padrao'], weaponSkins: {},
      unlockedVehicleSkins: ['padrao'], vehicleSkin: 'padrao',
      unlockedOutfits: ['padrao'], outfit: 'padrao', mainOutfitEquipped: true, wardrobe: { ...DEFAULT_WARDROBE }, disabledOutfits: [],
      disabledWeaponSkins: [], disabledVehicleSkins: [],
      unlockedBackpacks: ['padrao'], backpack: 'padrao', disabledBackpacks: [],
      csMap: 'aleatorio', brMap: 'bermuda', events: emptyEventsState(),
      ranked: emptyRankedState(), rankedOn: false, clan: null,
      zombieDifficulty: 'normal', zombieMatches: 0, zombieWins: 0,
      zombieKills: 0, zombieRevives: 0,
      zombieBestWave: { facil: 0, normal: 0, pesadelo: 0 },
      onlineMatches: 0, onlineWins: 0, onlineRewardIds: [],
    };
    profile.gameMode = saved.gameMode === 'cs' || saved.gameMode === 'training' || saved.gameMode === 'zombies'
      ? saved.gameMode : 'br';
    profile.csMatches = clamp(saved.csMatches, 0, 9_999_999, 0);
    profile.csWins = clamp(saved.csWins, 0, 9_999_999, 0);
    profile.csKills = clamp(saved.csKills, 0, 9_999_999, 0);
    profile.trainingBest30 = clamp(saved.trainingBest30, 0, 9_999_999, 0);
    profile.trainingBest60 = clamp(saved.trainingBest60, 0, 9_999_999, 0);
    profile.character = migrateCharacterId(profile.character);
    // Parte 5: migração sem perda (perfis antigos ganham os campos novos)
    profile.unlockedWeaponSkins = sanitizeIdList(saved.unlockedWeaponSkins, WEAPON_SKINS.map((x) => x.id));
    profile.weaponSkins = {};
    if (saved.weaponSkins && typeof saved.weaponSkins === 'object') {
      for (const [weapon, skin] of Object.entries(saved.weaponSkins)) {
        if (typeof skin === 'string' && profile.unlockedWeaponSkins.includes(skin)) {
          profile.weaponSkins[weapon as keyof EquippedWeaponSkins] = skin;
        }
      }
    }
    profile.unlockedVehicleSkins = sanitizeIdList(saved.unlockedVehicleSkins, VEHICLE_SKINS.map((x) => x.id));
    profile.vehicleSkin = profile.unlockedVehicleSkins.includes(String(saved.vehicleSkin))
      ? vehicleSkinById(saved.vehicleSkin).id : 'padrao';
    profile.unlockedOutfits = sanitizeIdList(saved.unlockedOutfits, OUTFITS.map((x) => x.id));
    profile.outfit = profile.unlockedOutfits.includes(String(saved.outfit))
      ? outfitById(saved.outfit).id : 'padrao';
    profile.mainOutfitEquipped =
      (saved as Partial<Profile>).mainOutfitEquipped !== false;
    profile.wardrobe = sanitizeWardrobe((saved as Partial<Profile>).wardrobe);
    profile.disabledOutfits = sanitizeIdList(
      (saved as Partial<Profile>).disabledOutfits, OUTFITS.map((x) => x.id))
      .filter((id) => id !== 'padrao');
    profile.disabledWeaponSkins = sanitizeIdList(
      (saved as Partial<Profile>).disabledWeaponSkins, WEAPON_SKINS.map((x) => x.id))
      .filter((id) => id !== 'padrao');
    profile.disabledVehicleSkins = sanitizeIdList(
      (saved as Partial<Profile>).disabledVehicleSkins, VEHICLE_SKINS.map((x) => x.id))
      .filter((id) => id !== 'padrao');
    // v34: mochila fantasia antiga vira a realista do mesmo nível
    const rawBackpacks = Array.isArray((saved as Partial<Profile>).unlockedBackpacks)
      ? (saved as Partial<Profile>).unlockedBackpacks as string[] : [];
    profile.unlockedBackpacks = [...new Set(['padrao',
      ...rawBackpacks.map((id) => BACKPACKS.some((b) => b.id === id)
        ? id : backpackIdForLevel(LEGACY_BACKPACK_LEVEL[id] ?? 1))])];
    const rawEquipped = String((saved as Partial<Profile>).backpack ?? 'padrao');
    const migratedEquipped = BACKPACKS.some((b) => b.id === rawEquipped)
      ? rawEquipped : backpackIdForLevel(LEGACY_BACKPACK_LEVEL[rawEquipped] ?? 1);
    profile.backpack = profile.unlockedBackpacks.includes(migratedEquipped)
      ? backpackById(migratedEquipped).id : 'padrao';
    profile.disabledBackpacks = sanitizeIdList(
      (saved as Partial<Profile>).disabledBackpacks, BACKPACKS.map((x) => x.id))
      .filter((id) => id !== 'padrao');
    profile.csMap = 'aleatorio'; // arenas internas da Bermuda giram sozinhas, sem seleção
    profile.brMap = 'bermuda'; // save antigo de outro mapa cai na Bermuda
    profile.events = sanitizeEvents(saved.events);
    // Parte 6: migração sem perda
    profile.ranked = sanitizeRanked(saved.ranked);
    profile.rankedOn = Boolean(saved.rankedOn);
    profile.clan = sanitizeClan(saved.clan);
    // Parte 7: migração sem perda
    profile.zombieDifficulty = zombieDifficultyById(saved.zombieDifficulty).id;
    profile.zombieMatches = clamp(saved.zombieMatches, 0, 9_999_999, 0);
    profile.zombieWins = clamp(saved.zombieWins, 0, 9_999_999, 0);
    profile.zombieKills = clamp(saved.zombieKills, 0, 9_999_999, 0);
    profile.zombieRevives = clamp(saved.zombieRevives, 0, 9_999_999, 0);
    profile.zombieBestWave = {
      facil: clamp(saved.zombieBestWave?.facil, 0, 999, 0),
      normal: clamp(saved.zombieBestWave?.normal, 0, 999, 0),
      pesadelo: clamp(saved.zombieBestWave?.pesadelo, 0, 999, 0),
    };
    // Parte 8: migração sem perda
    profile.onlineMatches = clamp(saved.onlineMatches, 0, 9_999_999, 0);
    profile.onlineWins = clamp(saved.onlineWins, 0, 9_999_999, 0);
    profile.onlineRewardIds = Array.isArray(saved.onlineRewardIds)
      ? saved.onlineRewardIds.filter((x) => typeof x === 'string').slice(-60)
      : [];
    ensurePassPeriods(profile.pass);
    saveProfile(profile);
    return profile;
  }
  const id = String(Math.floor(100_000_000 + Math.random() * 900_000_000));
  const profile: Profile = {
    nickname: wanted || `Convidado_${id.slice(-4)}`,
    playerId: id,
    level: 1,
    xp: 0,
    coins: 1500,
    gems: 300,
    jacket: 0,
    mode: 'solo',
    matches: 0,
    wins: 0,
    kills: 0,
    unlockedJackets: [0, 1, 2, 3],
    claimedMail: false,
    claimedMissions: [],
    friends: [],
    createdAt: Date.now(),
    character: 'nina',
    unlockedCharacters: ['nina', 'vex'],
    pass: emptyPassState(),
    gameMode: 'br', csMatches: 0, csWins: 0, csKills: 0, trainingBest30: 0, trainingBest60: 0,
    unlockedWeaponSkins: ['padrao'], weaponSkins: {},
    unlockedVehicleSkins: ['padrao'], vehicleSkin: 'padrao',
    unlockedOutfits: ['padrao'], outfit: 'padrao', mainOutfitEquipped: true, wardrobe: { ...DEFAULT_WARDROBE }, disabledOutfits: [],
      disabledWeaponSkins: [], disabledVehicleSkins: [],
      unlockedBackpacks: ['padrao'], backpack: 'padrao', disabledBackpacks: [],
    csMap: 'aleatorio', brMap: 'bermuda', events: emptyEventsState(),
    ranked: emptyRankedState(), rankedOn: false, clan: null,
    zombieDifficulty: 'normal', zombieMatches: 0, zombieWins: 0,
    zombieKills: 0, zombieRevives: 0,
    zombieBestWave: { facil: 0, normal: 0, pesadelo: 0 },
    onlineMatches: 0, onlineWins: 0, onlineRewardIds: [],
  };
  saveProfile(profile);
  return profile;
}

export function saveProfile(p: Profile): void {
  writeJson(PROFILE_KEY, p);
}

/** Aplica o resultado de uma partida ao perfil e salva no aparelho. */
export function applyMatchResult(
  p: Profile,
  result: { kills: number; won: boolean; placement?: number; quit?: boolean },
  rewards: { coins: number; xp: number },
  stats?: MatchStats,
): { coins: number; xp: number; doubled: boolean; ranked: RankedApplyResult | null } {
  const doubled = doubleCoinsActive();
  const coins = Math.max(0, Math.floor(rewards.coins)) * (doubled ? 2 : 1);
  p.matches += 1;
  if (result.won) p.wins += 1;
  p.kills += Math.max(0, Math.floor(result.kills));
  p.coins += coins;
  p.xp += Math.max(0, Math.floor(rewards.xp));
  while (p.xp >= 100) {
    p.xp -= 100;
    p.level = Math.min(100, p.level + 1);
  }
  if (p.rankedOn && stats) stats.rankedMatches = (stats.rankedMatches ?? 0) + 1;
  if (!p.pass) p.pass = emptyPassState();
  if (stats) {
    applyMatchToPass(p.pass, {
      kills: result.kills, won: result.won,
      placement: result.placement ?? 20, quit: Boolean(result.quit),
    }, stats);
  }
  if (!p.events) p.events = emptyEventsState();
  applyToEvents(p.events, {
    matches: 1, kills: result.kills, headshots: stats?.headshots ?? 0,
    csRoundsWon: 0, csWins: 0,
    rides: (stats?.vehicleUses ?? 0) + (stats?.ziplineUses ?? 0) + (stats?.launcherUses ?? 0),
    wins: result.won ? 1 : 0, zombieWaves: 0, onlineMatches: 0,
  });
  // Parte 6: Ranqueada (se ligada) + missões do clã
  let ranked: RankedApplyResult | null = null;
  if (!p.ranked) p.ranked = emptyRankedState();
  if (p.rankedOn) {
    ranked = applyRankedDelta(p.ranked, rankedDeltaBR({
      placement: result.placement ?? 20, kills: result.kills,
      won: result.won, quit: result.quit, points: p.ranked.points,
    }), { won: result.won, kills: result.kills });
    p.coins += ranked.rewardCoins;
    p.gems += ranked.rewardGems;
  }
  if (p.clan) {
    applyToClan(p.clan, {
      kills: result.kills, wins: result.won && !result.quit ? 1 : 0,
      csRoundsWon: 0, trainingChallenges: 0,
      headshots: stats?.headshots ?? 0, matches: 1,
    });
  }
  saveProfile(p);
  return { coins, xp: rewards.xp, doubled, ranked };
}

/** Contra Squad: estatísticas próprias + recompensas + missões do passe. */
export function applyCsResult(
  p: Profile, result: CsResult, rewards: { coins: number; xp: number },
  opts: { online?: boolean } = {},
): { coins: number; xp: number; doubled: boolean; ranked: RankedApplyResult | null } {
  const doubled = doubleCoinsActive();
  const coins = Math.max(0, Math.floor(rewards.coins)) * (doubled ? 2 : 1);
  p.csMatches = (p.csMatches ?? 0) + 1;
  if (result.won) p.csWins = (p.csWins ?? 0) + 1;
  p.csKills = (p.csKills ?? 0) + Math.max(0, Math.floor(result.kills));
  p.coins += coins;
  p.xp += Math.max(0, Math.floor(rewards.xp));
  while (p.xp >= 100) { p.xp -= 100; p.level = Math.min(100, p.level + 1); }
  // Online com amigos NÃO conta na Ranqueada local (ela é contra bots).
  if (!opts.online && p.rankedOn && result.stats) result.stats.rankedMatches = (result.stats.rankedMatches ?? 0) + 1;
  if (!p.pass) p.pass = emptyPassState();
  if (result.stats) {
    applyMatchToPass(p.pass, {
      kills: result.kills, won: result.won,
      placement: result.won ? 1 : 9, quit: result.quit,
    }, result.stats);
  }
  if (!p.events) p.events = emptyEventsState();
  applyToEvents(p.events, {
    matches: 1, kills: result.kills, headshots: result.stats?.headshots ?? 0,
    csRoundsWon: result.stats?.csRoundsWon ?? result.scoreUs,
    csWins: result.won && !result.quit ? 1 : 0,
    rides: 0, wins: result.won ? 1 : 0, zombieWaves: 0,
    onlineMatches: result.stats?.onlineMatches ?? 0,
  });
  let ranked: RankedApplyResult | null = null;
  if (!p.ranked) p.ranked = emptyRankedState();
  if (!opts.online && p.rankedOn) {
    ranked = applyRankedDelta(p.ranked, rankedDeltaCS({
      won: result.won, kills: result.kills, deaths: result.deaths,
      scoreUs: result.scoreUs, scoreThem: result.scoreThem,
      quit: result.quit, points: p.ranked.points,
    }), { won: result.won, kills: result.kills });
    p.coins += ranked.rewardCoins;
    p.gems += ranked.rewardGems;
  }
  if (p.clan) {
    applyToClan(p.clan, {
      kills: result.kills, wins: result.won && !result.quit ? 1 : 0,
      csRoundsWon: result.stats?.csRoundsWon ?? result.scoreUs,
      trainingChallenges: 0, headshots: result.stats?.headshots ?? 0, matches: 1,
      onlineMatches: result.stats?.onlineMatches ?? 0,
    });
  }
  saveProfile(p);
  return { coins, xp: rewards.xp, doubled, ranked };
}

/** Desafio do treino: recorde por duração + recompensa anti-farm já calculada. */
export function applyTrainingResult(p: Profile, result: TrainingResult): void {
  if (result.duration <= 30) p.trainingBest30 = Math.max(p.trainingBest30 ?? 0, result.score);
  else p.trainingBest60 = Math.max(p.trainingBest60 ?? 0, result.score);
  p.coins += Math.max(0, Math.floor(result.rewards.coins));
  p.xp += Math.max(0, Math.floor(result.rewards.xp));
  while (p.xp >= 100) { p.xp -= 100; p.level = Math.min(100, p.level + 1); }
  if (!p.pass) p.pass = emptyPassState();
  applyTrainingToPass(p.pass);
  if (!p.events) p.events = emptyEventsState();
  applyToEvents(p.events, {
    matches: 0, kills: 0, headshots: result.headshots,
    csRoundsWon: 0, csWins: 0, rides: 0, wins: 0, zombieWaves: 0, onlineMatches: 0,
  });
  if (p.clan) {
    applyToClan(p.clan, {
      kills: 0, wins: 0, csRoundsWon: 0, trainingChallenges: 1,
      headshots: result.headshots, matches: 0,
    });
  }
  saveProfile(p);
}

/** Noite dos Infectados: recorde por dificuldade + recompensas + missões/eventos/clã. */
export function applyZombieResult(
  p: Profile, result: ZombieResult, rewards: { coins: number; xp: number },
): { coins: number; xp: number; doubled: boolean; newRecord: boolean } {
  const doubled = doubleCoinsActive();
  const coins = Math.max(0, Math.floor(rewards.coins)) * (doubled ? 2 : 1);
  if (!p.zombieBestWave) p.zombieBestWave = { facil: 0, normal: 0, pesadelo: 0 };
  const prevBest = p.zombieBestWave[result.difficulty] ?? 0;
  const newRecord = result.waveReached > prevBest;
  p.zombieBestWave[result.difficulty] = Math.max(prevBest, result.waveReached);
  p.zombieMatches = (p.zombieMatches ?? 0) + 1;
  if (result.won) p.zombieWins = (p.zombieWins ?? 0) + 1;
  p.zombieKills = (p.zombieKills ?? 0) + Math.max(0, Math.floor(result.kills));
  p.zombieRevives = (p.zombieRevives ?? 0) + Math.max(0, Math.floor(result.revives));
  p.coins += coins;
  p.xp += Math.max(0, Math.floor(rewards.xp));
  while (p.xp >= 100) { p.xp -= 100; p.level = Math.min(100, p.level + 1); }
  if (!p.pass) p.pass = emptyPassState();
  if (result.stats) {
    applyMatchToPass(p.pass, {
      kills: result.kills, won: result.won,
      placement: result.won ? 1 : 9, quit: result.quit,
    }, result.stats);
  }
  if (!p.events) p.events = emptyEventsState();
  applyToEvents(p.events, {
    matches: 1, kills: result.kills, headshots: result.headshots,
    csRoundsWon: 0, csWins: 0, rides: 0,
    wins: result.won ? 1 : 0, zombieWaves: result.wavesCleared,
    onlineMatches: result.stats?.onlineMatches ?? 0,
  });
  if (p.clan) {
    applyToClan(p.clan, {
      kills: result.kills, wins: result.won && !result.quit ? 1 : 0,
      csRoundsWon: 0, trainingChallenges: 0,
      headshots: result.headshots, matches: 1, zombieWaves: result.wavesCleared,
      onlineMatches: result.stats?.onlineMatches ?? 0,
    });
  }
  saveProfile(p);
  return { coins, xp: rewards.xp, doubled, newRecord };
}

/**
 * Parte 8: recompensa de partida online salva localmente em cada aparelho,
 * uma única vez por partida (o id impede duplicar se o fim for reenviado).
 * Retorna null se essa partida já foi recompensada neste aparelho.
 */
export function applyOnlineResult(
  p: Profile,
  matchId: string,
  mode: 'br' | 'cs' | 'zombies',
  result: CsResult | ZombieResult | { kills: number; won: boolean; placement?: number; quit?: boolean; stats?: MatchStats },
  rewards: { coins: number; xp: number },
): { coins: number; xp: number; doubled: boolean } | null {
  if (!p.onlineRewardIds) p.onlineRewardIds = [];
  if (matchId && p.onlineRewardIds.includes(matchId)) return null;
  if (matchId) {
    p.onlineRewardIds.push(matchId);
    p.onlineRewardIds = p.onlineRewardIds.slice(-60);
  }
  p.onlineMatches = (p.onlineMatches ?? 0) + 1;
  if (result.won && !result.quit) p.onlineWins = (p.onlineWins ?? 0) + 1;
  if (mode === 'br') {
    // BR online: recompensa/colocação iguais ao BR, sem Ranqueada local.
    const rankedOn = p.rankedOn;
    p.rankedOn = false;
    const r = applyMatchResult(p, result, rewards, result.stats);
    p.rankedOn = rankedOn;
    saveProfile(p);
    return { coins: r.coins, xp: r.xp, doubled: r.doubled };
  }
  if (mode === 'cs') {
    const r = applyCsResult(p, result as CsResult, rewards, { online: true });
    return { coins: r.coins, xp: r.xp, doubled: r.doubled };
  }
  const r = applyZombieResult(p, result as ZombieResult, rewards);
  return { coins: r.coins, xp: r.xp, doubled: r.doubled };
}

export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto',
  volume: 80,
  music: 60,
  muted: false,
  sensitivity: 100,
  sensitivityAds: 100,
  sensitivityScope2: 100,
  sensitivityScope4: 100,
  sensitivityScope8: 100,
  aimAssist: 70,
  joystickSide: 'left',
  joystickSize: 100,
  hudOpacity: 92,
  hudScale: 'standard',
  hudShowHealth: true,
  hudShowMatchCounter: true,
  hudShowControls: true,
  hudLayout: defaultHudLayout(),
  hudPreset: 1,
  hudLayouts: { 1: defaultHudLayout(), 2: defaultHudLayout() },
  showFps: true,
  frameRate: 120,
  batterySaver: false,
};

export function loadSettings(profile?: DeviceProfile): Settings {
  const s = readJson<Settings>(SETTINGS_KEY);
  // v61: instalação nova nasce com a meta do aparelho (fraco 30, médio 60,
  // forte 120) — antes todo mundo nascia mirando 120 e o fraco despencava
  // de degrau tentando alcançar uma meta impossível p/ ele.
  if (!s) return { ...DEFAULT_SETTINGS, frameRate: suggestedFrameRate(profile ?? 'forte') };
  const legacy = s.frameRate === undefined; // config antiga (antes da meta de FPS)
  return {
    // quem estava preso no Alto fixo (20 FPS no Ace 2 Pro) migra p/ Automático
    quality:
      legacy && (s.quality === 'alto' || s.quality === undefined)
        ? 'auto'
        : s.quality === 'auto' || s.quality === 'baixo' || s.quality === 'medio'
            || s.quality === 'alto' || s.quality === 'ultra'
          ? s.quality
          : 'auto',
    volume: clamp(s.volume, 0, 100, DEFAULT_SETTINGS.volume),
    music: clamp(s.music, 0, 100, DEFAULT_SETTINGS.music),
    muted: Boolean(s.muted),
    sensitivity: clamp(s.sensitivity, 10, 300, 100),
    sensitivityAds: clamp(s.sensitivityAds, 10, 300, clamp(s.sensitivity, 10, 300, 100)),
    sensitivityScope2: clamp(s.sensitivityScope2, 10, 300, clamp(s.sensitivity, 10, 300, 100)),
    sensitivityScope4: clamp(s.sensitivityScope4, 10, 300, clamp(s.sensitivity, 10, 300, 100)),
    sensitivityScope8: clamp(s.sensitivityScope8, 10, 300, clamp(s.sensitivity, 10, 300, 100)),
    aimAssist: clamp(s.aimAssist, 0, 100, 70),
    joystickSide: s.joystickSide === 'right' ? 'right' : 'left',
    joystickSize: clamp(s.joystickSize, 80, 140, 100),
    hudOpacity: clamp(s.hudOpacity, 40, 100, 92),
    hudScale: s.hudScale === 'compact' || s.hudScale === 'large' ? s.hudScale : 'standard',
    hudShowHealth: s.hudShowHealth !== false,
    hudShowMatchCounter: s.hudShowMatchCounter !== false,
    hudShowControls: s.hudShowControls !== false,
    hudPreset: s.hudPreset === 2 ? 2 : 1,
    hudLayouts: {
      1: sanitizeHudLayout(s.hudLayouts?.[1] ?? s.hudLayout),
      2: sanitizeHudLayout(s.hudLayouts?.[2]),
    },
    hudLayout: sanitizeHudLayout(
      (s.hudPreset === 2 ? s.hudLayouts?.[2] : s.hudLayouts?.[1]) ?? s.hudLayout),
    showFps: legacy ? true : Boolean(s.showFps),
    frameRate: s.frameRate === 30 || s.frameRate === 60 || s.frameRate === 90 || s.frameRate === 120 ? s.frameRate : suggestedFrameRate(profile ?? 'forte'),
    batterySaver: Boolean(s.batterySaver),
  };
}

export function saveSettings(s: Settings): void {
  writeJson(SETTINGS_KEY, s);
}

export function termsAccepted(): boolean {
  try {
    return localStorage.getItem(TERMS_KEY) === '1';
  } catch {
    return false;
  }
}
export function setTermsAccepted(v: boolean): void {
  try {
    if (v) localStorage.setItem(TERMS_KEY, '1');
    else localStorage.removeItem(TERMS_KEY);
  } catch {
    /* ignore */
  }
}
