// v34: limpeza geral — SEM skins (personagem, arma ou veículo).
// Personagem usa a roupa padrão atual; equipamento é capacete
// nível 1/2/3 (loot na partida) e mochila realista nível 1/2/3.
// Lógica pura e testável em Node; tudo original, sem dinheiro real.
import { dayKey, weekKey } from './progression.ts';
import type { WeaponId } from './matchLogic.ts';

/* ---------------- Arma sem skin (só o padrão) ---------------- */
export type SkinRarity = 'comum' | 'raro' | 'epico' | 'lendario';
export const RARITY_LABEL: Record<SkinRarity, string> = {
  comum: 'Comum', raro: 'Raro', epico: 'Épico', lendario: 'Lendário',
};
export interface WeaponSkinDef {
  rarity?: SkinRarity;
  sizeKb?: number;
  id: string;
  name: string;
  icon: string;
  desc: string;
  priceCoins: number;
  priceGems: number;
  eventOnly?: boolean;
  body: number;
  accent: number;
  emissive: number;
  emissiveIntensity: number;
  css: string; // gradiente de prévia na loja
}

export const WEAPON_SKINS: WeaponSkinDef[] = [
  {
    id: 'padrao', name: 'Arma Original', icon: '🔫', desc: 'A arma realista do jogo, sem skin.',
    priceCoins: 0, priceGems: 0, body: 0x334155, accent: 0x111827,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#475569,#1e293b)',
  },
];

export function weaponSkinById(id: string | undefined): WeaponSkinDef {
  return WEAPON_SKINS.find((s) => s.id === id) ?? WEAPON_SKINS[0];
}

/* ---------------- Veículo sem skin (só o padrão) ---------------- */
export interface VehicleSkinDef {
  rarity?: SkinRarity;
  sizeKb?: number;
  id: string;
  name: string;
  icon: string;
  desc: string;
  priceCoins: number;
  priceGems: number;
  body: number;
  accent: number;
  emissive: number;
  emissiveIntensity: number;
  css: string;
}

export const VEHICLE_SKINS: VehicleSkinDef[] = [
  {
    id: 'padrao', name: 'Pintura Original', icon: '🚗', desc: 'Cor de fábrica de cada veículo, sem skin.',
    priceCoins: 0, priceGems: 0, body: 0x64748b, accent: 0x111827,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#94a3b8,#475569)',
  },
];

export function vehicleSkinById(id: string | undefined): VehicleSkinDef {
  return VEHICLE_SKINS.find((s) => s.id === id) ?? VEHICLE_SKINS[0];
}

/* ---------------- Personagem sem skin (roupa padrão) ---------------- */
export interface OutfitDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  priceCoins: number;
  priceGems: number;
  color: number; // jaqueta
  accent: number;
  css: string;
  rarity?: SkinRarity;
  sizeKb?: number;
}
export const OUTFITS: OutfitDef[] = [
  {
    id: 'padrao', name: 'Roupa do Personagem', icon: '🧍',
    desc: 'A roupa padrão atual: top/camiseta branca, shorts bege com cinto preto e tênis preto.',
    priceCoins: 0, priceGems: 0, color: 0xf8fafc, accent: 0x15181d,
    css: 'linear-gradient(135deg,#f8fafc,#c9b18c 60%,#15181d)',
  },
];

/* ---------------- Mochilas realistas nível 1/2/3 ---------------- */
export type BackpackStyle = 'realista';
export interface BackpackDef {
  id: string; name: string; icon: string; desc: string;
  priceCoins: number; priceGems: number; color: number; accent: number;
  css: string; rarity?: SkinRarity; sizeKb?: number; style: BackpackStyle; level: 1|2|3;
}
export const BACKPACKS: BackpackDef[] = [
  { id:'padrao', name:'Mochila Nível 1', icon:'🎒', desc:'Mochila pequena de verdade: bolso frontal, zíper, alças acolchoadas e fecho.', priceCoins:0, priceGems:0, color:0x4b5563, accent:0x1f2937, style:'realista', level:1, css:'linear-gradient(135deg,#6b7280,#374151)' },
  { id:'mochila-nv2', name:'Mochila Nível 2', icon:'🎒', desc:'Mochila média de verdade: tampa, bolso frontal e laterais, zíperes e fivelas.', priceCoins:1200, priceGems:0, color:0x556b2f, accent:0x2f3a1c, style:'realista', level:2, rarity:'raro', sizeKb:12, css:'linear-gradient(135deg,#6b7f3e,#3f4d24)' },
  { id:'mochila-nv3', name:'Mochila Nível 3', icon:'🎒', desc:'Mochilão grande de verdade: compartimento alto, bolsos, alças reforçadas e fechos.', priceCoins:2600, priceGems:0, color:0x334155, accent:0x111827, style:'realista', level:3, rarity:'epico', sizeKb:14, css:'linear-gradient(135deg,#475569,#1e293b)' },
];
/** Mochilas antigas (fantasia) viram a realista do mesmo nível no save. */
export const LEGACY_BACKPACK_LEVEL: Record<string, 1|2|3> = {
  'militar-nv2': 2, 'neon-nv2': 2, 'sakura-nv2': 2, 'resgate-nv2': 2,
  'ouro-nv3': 3, 'gelo-nv3': 3, 'magma-nv3': 3, 'galaxia-nv3': 3, 'pirata-nv3': 3,
};
export function backpackIdForLevel(level: number): string {
  return level >= 3 ? 'mochila-nv3' : level === 2 ? 'mochila-nv2' : 'padrao';
}
export function backpackById(id: string | undefined): BackpackDef {
  return BACKPACKS.find((b) => b.id === id) ?? BACKPACKS[0];
}

/* ---------------- Guarda-roupa grátis (v37) ----------------
 * Cores de camisa/top, bermuda/shorts, tênis, olhos, pele, cabelo
 * e estilos de cabelo — tudo grátis, sem skin fantasia, p/ ninguém
 * ficar igual. Salvo no perfil e aplicado lobby/partida/online. */
export interface WardrobeColor { id: string; name: string; hex: number; css: string }
const wc = (id: string, name: string, hex: number): WardrobeColor => ({
  id, name, hex, css: `#${hex.toString(16).padStart(6, '0')}`,
});
export const WARDROBE_COLORS: Record<string, WardrobeColor[]> = {
  shirt: [wc('branco','Branco',0xf8fafc), wc('verde','Verde',0x22c55e),
    wc('azul','Azul',0x2563eb), wc('amarelo','Amarelo',0xfacc15),
    wc('vermelho','Vermelho',0xdc2626), wc('preto','Preto',0x1f2937),
    wc('rosa','Rosa',0xec4899), wc('laranja','Laranja',0xf97316)],
  shorts: [wc('bege','Bege',0xc9b18c), wc('verde','Verde',0x4d7c0f),
    wc('azul','Azul',0x1d4ed8), wc('preto','Preto',0x1f2937),
    wc('branco','Branco',0xf1f5f9), wc('vermelho','Vermelho',0xb91c1c),
    wc('amarelo','Amarelo',0xeab308), wc('cinza','Cinza',0x6b7280)],
  shoes: [wc('preto','Preto',0x15181d), wc('branco','Branco',0xf8fafc),
    wc('vermelho','Vermelho',0xdc2626), wc('azul','Azul',0x2563eb),
    wc('verde','Verde',0x16a34a), wc('amarelo','Amarelo',0xfacc15)],
  eyes: [wc('castanho','Castanho',0x4a2c14), wc('preto','Preto',0x111111),
    wc('azul','Azul',0x2563eb), wc('verde','Verde',0x16a34a),
    wc('mel','Mel',0xb45309), wc('cinza','Cinza',0x6b7280)],
  skin: [wc('natural','Natural',0xffffff), wc('claro','Claro',0xffe9d6),
    wc('medio','Médio',0xe8b48c), wc('bronze','Bronze',0xc98a5e),
    wc('escuro','Escuro',0x8d5a3b), wc('bem-escuro','Bem escuro',0x5c3a21)],
  hair: [wc('castanho','Castanho',0x2a1c12), wc('preto','Preto',0x111111),
    wc('loiro','Loiro',0xd9a441), wc('ruivo','Ruivo',0xa63d14),
    wc('azul','Azul',0x2563eb), wc('verde','Verde',0x16a34a),
    wc('rosa','Rosa',0xec4899), wc('branco','Branco',0xe5e7eb)],
  hatColor: [wc('preto','Preto',0x1f2937), wc('verde','Verde militar',0x4d5b3a),
    wc('azul','Azul',0x2563eb), wc('vermelho','Vermelho',0xdc2626),
    wc('bege','Bege',0xc9b18c), wc('amarelo','Amarelo',0xfacc15),
    wc('branco','Branco',0xf8fafc), wc('marrom','Marrom',0x6b4226)],
};
export const WARDROBE_CATEGORIES = [
  { id: 'shirt', name: 'Camisa / Top', icon: '👕' },
  { id: 'shorts', name: 'Bermuda / Calça', icon: '👖' },
  { id: 'shoes', name: 'Tênis', icon: '👟' },
  { id: 'eyes', name: 'Cor dos olhos', icon: '👁️' },
  { id: 'skin', name: 'Tom de pele', icon: '🧑' },
  { id: 'hair', name: 'Cor do cabelo', icon: '💇' },
  { id: 'hatColor', name: 'Cor do chapéu', icon: '🧢' },
] as const;
export type WardrobeCategory = typeof WARDROBE_CATEGORIES[number]['id'];
export const HAIR_STYLES = [
  { id: 'preso', name: 'Preso (coque/rabo)', icon: '💇' },
  { id: 'solto', name: 'Solto', icon: '💇‍♀️' },
  { id: 'curto', name: 'Curto', icon: '✂️' },
  { id: 'espetado', name: 'Espetado', icon: '⚡' },
] as const;
/** Parte de baixo da roupa principal: bermuda curta ou calça longa. */
export const HAT_STYLES = [
  { id: 'nenhum', name: 'Sem chapéu', icon: '🚫' },
  { id: 'bone', name: 'Boné', icon: '🧢' },
  { id: 'bucket', name: 'Bucket', icon: '🪣' },
  { id: 'aba', name: 'Chapéu de aba', icon: '👒' },
  { id: 'gorro', name: 'Gorro', icon: '🧶' },
] as const;
export const BOTTOM_STYLES = [
  { id: 'shorts', name: 'Bermuda / Shorts', icon: '🩳' },
  { id: 'calca', name: 'Calça longa', icon: '👖' },
] as const;
export interface WardrobeState {
  shirt: string; shorts: string; shoes: string;
  eyes: string; skin: string; hair: string; hairStyle: string; hatColor: string;
  bottom: string; // 'shorts' | 'calca' (v38)
  hat: string; // estilo do chapéu grátis (v39)
}
export const DEFAULT_WARDROBE: WardrobeState = {
  shirt: 'branco', shorts: 'bege', shoes: 'preto',
  eyes: 'castanho', skin: 'natural', hair: 'castanho', hairStyle: 'preso', hatColor: 'preto',
  bottom: 'shorts', hat: 'nenhum',
};
export function sanitizeWardrobe(raw: unknown): WardrobeState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<WardrobeState>;
  const pick = (cat: WardrobeCategory): string =>
    WARDROBE_COLORS[cat].some((c) => c.id === r[cat]) ? String(r[cat]) : DEFAULT_WARDROBE[cat];
  return {
    shirt: pick('shirt'), shorts: pick('shorts'), shoes: pick('shoes'),
    eyes: pick('eyes'), skin: pick('skin'), hair: pick('hair'), hatColor: pick('hatColor'),
    hairStyle: HAIR_STYLES.some((h) => h.id === r.hairStyle)
      ? String(r.hairStyle) : DEFAULT_WARDROBE.hairStyle,
    bottom: BOTTOM_STYLES.some((b) => b.id === r.bottom)
      ? String(r.bottom) : DEFAULT_WARDROBE.bottom,
    hat: HAT_STYLES.some((h) => h.id === r.hat)
      ? String(r.hat) : DEFAULT_WARDROBE.hat,
  };
}
export function wardrobeHex(cat: WardrobeCategory, id: string): number {
  return (WARDROBE_COLORS[cat].find((c) => c.id === id)
    ?? WARDROBE_COLORS[cat][0]).hex;
}
/** Codifica p/ online: principal|base + cores (sem skin fantasia). */
export function encodeWardrobe(equipped: boolean, w: WardrobeState): string {
  return [equipped ? 'principal' : 'base', w.shirt, w.shorts, w.shoes,
    w.eyes, w.skin, w.hair, w.hairStyle, w.bottom, w.hat, w.hatColor].join(':');
}
export function decodeWardrobe(code: string | undefined):
  { equipped: boolean; wardrobe: WardrobeState } {
  const parts = String(code ?? '').split(':');
  return {
    equipped: parts[0] !== 'base',
    wardrobe: sanitizeWardrobe({
      shirt: parts[1], shorts: parts[2], shoes: parts[3], eyes: parts[4],
      skin: parts[5], hair: parts[6], hairStyle: parts[7], bottom: parts[8],
      hat: parts[9], hatColor: parts[10],
    }),
  };
}

export function outfitById(id: string | undefined): OutfitDef {
  return OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
}

/** Preço formatado de um item cosmético (moedas ou gemas). */
export function cosmeticPrice(item: { priceCoins: number; priceGems: number }): string {
  if (item.priceGems > 0) return `${item.priceGems} 💎`;
  if (item.priceCoins > 0) return `${item.priceCoins.toLocaleString('pt-BR')} 🪙`;
  return 'Grátis';
}

export function skinRarity(item: { rarity?: SkinRarity; priceCoins: number; priceGems: number }): SkinRarity {
  if (item.rarity) return item.rarity;
  if (item.priceGems >= 200 || item.priceCoins >= 3000) return 'lendario';
  if (item.priceGems > 0 || item.priceCoins >= 2000) return 'epico';
  if (item.priceCoins >= 1200) return 'raro';
  return 'comum';
}
export function skinSizeKb(item: { sizeKb?: number }): number {
  return item.sizeKb ?? 10;
}

/* -------- Gerenciador de pacotes de skin (Parte 11) --------
   Sem servidor de pacotes: as peças 3D procedurais já vêm no APK.
   "Baixar" ativa o pacote local e "apagar" desativa no aparelho
   (personagem/arma/veículo voltam ao padrão e o jogo fica leve).
   A lógica é pura para o estado salvo ser testável e migrável. */
export type SkinPackKind = 'outfit' | 'weapon' | 'vehicle' | 'backpack';
export interface SkinPackLists {
  disabledOutfits: string[];
  disabledWeaponSkins: string[];
  disabledVehicleSkins: string[];
  disabledBackpacks: string[];
}
export interface SkinPackItem {
  kind: SkinPackKind; id: string; name: string; icon: string;
  rarity: SkinRarity; sizeKb: number; css: string;
}
export function skinPackCatalog(): SkinPackItem[] {
  // v34: sem skins — o gerenciador só tem as mochilas realistas.
  return BACKPACKS.map((o) => ({ kind: 'backpack' as const, id: o.id, name: o.name, icon: o.icon, rarity: skinRarity(o), sizeKb: skinSizeKb(o), css: o.css }));
}
function packList(lists: SkinPackLists, kind: SkinPackKind): string[] {
  return kind === 'outfit' ? lists.disabledOutfits
    : kind === 'weapon' ? lists.disabledWeaponSkins
    : kind === 'vehicle' ? lists.disabledVehicleSkins : lists.disabledBackpacks;
}
export function isSkinDownloaded(lists: SkinPackLists, kind: SkinPackKind, id: string): boolean {
  return id === 'padrao' || !packList(lists, kind).includes(id);
}
/** Apaga (desativa) um pacote. Padrão nunca apaga. Retorna se mudou. */
export function deleteSkinPack(lists: SkinPackLists, kind: SkinPackKind, id: string): boolean {
  if (id === 'padrao' || !isSkinDownloaded(lists, kind, id)) return false;
  packList(lists, kind).push(id);
  return true;
}
/** Baixa (ativa) um pacote local. Retorna se mudou. */
export function downloadSkinPack(lists: SkinPackLists, kind: SkinPackKind, id: string): boolean {
  const list = packList(lists, kind);
  const i = list.indexOf(id);
  if (i < 0) return false;
  list.splice(i, 1);
  return true;
}
export function downloadedSkinKb(lists: SkinPackLists): number {
  return skinPackCatalog()
    .filter((i) => i.id !== 'padrao' && isSkinDownloaded(lists, i.kind, i.id))
    .reduce((a, i) => a + i.sizeKb, 0);
}
export function totalSkinKb(): number {
  return skinPackCatalog().filter((i) => i.id !== 'padrao').reduce((a, i) => a + i.sizeKb, 0);
}

/* ---------------- Eventos temporários ---------------- */

export interface EventProgressInput {
  matches: number; // BR + CS
  kills: number;
  headshots: number;
  csRoundsWon: number;
  csWins: number;
  rides: number; // veículo + tirolesa + lançador
  wins: number;
  zombieWaves: number; // Parte 7: ondas sobrevividas
  onlineMatches: number; // Parte 8: partidas online com amigos
}

export const EMPTY_EVENT_INPUT: EventProgressInput = {
  matches: 0, kills: 0, headshots: 0, csRoundsWon: 0, csWins: 0, rides: 0, wins: 0, zombieWaves: 0,
  onlineMatches: 0,
};

export interface EventsState {
  progress: Record<string, number>;
  claimed: string[]; // "festival-cs@2026-W50"
  dailyKey: string;
  weekKey: string;
  weekendKey: string;
  loginStreak: number; // 0..7 dias seguidos já resgatados no ciclo
  lastLoginDay: string;
  wheelLastDay: string;
}

export function emptyEventsState(now = new Date()): EventsState {
  return {
    progress: {}, claimed: [],
    dailyKey: dayKey(now), weekKey: weekKey(now), weekendKey: weekendKey(now),
    loginStreak: 0, lastLoginDay: '', wheelLastDay: '',
  };
}

/** Chave do fim de semana (sábado da semana local). */
export function weekendKey(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = d.getDay(); // 0 dom .. 6 sáb
  const diffToSat = dow === 0 ? -1 : 6 - dow;
  d.setDate(d.getDate() + diffToSat);
  return dayKey(d);
}

export function isWeekend(now = new Date()): boolean {
  const dow = now.getDay();
  return dow === 0 || dow === 6;
}

/** Moedas em dobro nas recompensas de partida durante o fim de semana. */
export function doubleCoinsActive(now = new Date()): boolean {
  return isWeekend(now);
}

export type EventKind = 'daily' | 'weekend' | 'weekly';
export interface EventDef {
  id: string;
  kind: EventKind;
  icon: string;
  name: string;
  desc: string;
  goal: number;
  metric: keyof EventProgressInput;
  rewardCoins: number;
  rewardGems: number;
}

/** Desafio do dia: gira entre 3 objetivos conforme o dia do ano. */
const DAILY_ROTATION: EventDef[] = [
  {
    id: 'desafio-dia', kind: 'daily', icon: '🎯', name: 'Desafio do Dia: Caçador de Cabeças',
    desc: 'Acerte 10 headshots hoje (vale Battle Royale, Contra Squad e Treino).',
    goal: 10, metric: 'headshots', rewardCoins: 500, rewardGems: 20,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '⚔️', name: 'Desafio do Dia: Rei dos Rounds',
    desc: 'Vença 6 rounds no Contra Squad hoje.',
    goal: 6, metric: 'csRoundsWon', rewardCoins: 500, rewardGems: 20,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '🚗', name: 'Desafio do Dia: Turista da Ilha',
    desc: 'Use veículo, barco, tirolesa ou lançador 3 vezes hoje.',
    goal: 3, metric: 'rides', rewardCoins: 450, rewardGems: 15,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '🧟', name: 'Desafio do Dia: Caçador da Noite',
    desc: 'Sobreviva a 8 ondas na Noite dos Infectados hoje.',
    goal: 8, metric: 'zombieWaves', rewardCoins: 550, rewardGems: 25,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '🌐', name: 'Desafio do Dia: Chama um Amigo',
    desc: 'Jogue 1 partida online com um amigo hoje (sala por código no lobby).',
    goal: 1, metric: 'onlineMatches', rewardCoins: 600, rewardGems: 25,
  },
];

export function dailyEventDef(now = new Date()): EventDef {
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);
  return DAILY_ROTATION[dayOfYear % DAILY_ROTATION.length];
}

export function eventDefs(now = new Date()): EventDef[] {
  return [
    dailyEventDef(now),
    {
      id: 'moedas-dobro', kind: 'weekend', icon: '🪙', name: 'Fim de Semana: Moedas em Dobro',
      desc: 'Sábado e domingo as recompensas de partida pagam o dobro de moedas. Jogue 3 partidas no fim de semana e resgate o bônus!',
      goal: 3, metric: 'matches', rewardCoins: 800, rewardGems: 30,
    },
    {
      id: 'noite-infectados', kind: 'weekly', icon: '🧟', name: 'Semana da Noite dos Infectados',
      desc: 'Sobreviva a 20 ondas de infectados nesta semana defendendo o Porto Tempestade.',
      goal: 20, metric: 'zombieWaves', rewardCoins: 800, rewardGems: 50,
    },
    {
      id: 'festival-cs', kind: 'weekly', icon: '🎆', name: 'Festival Contra Squad',
      desc: 'Vença 2 partidas de Contra Squad nesta semana e ganhe moedas e gemas do Festival.',
      goal: 2, metric: 'csWins', rewardCoins: 900, rewardGems: 60,
    },
    {
      id: 'semana-bermuda', kind: 'weekly', icon: '🏝️', name: 'Semana da Bermuda',
      desc: 'Jogue 5 partidas na Ilha Bermuda nesta semana e ganhe moedas e gemas.',
      goal: 5, metric: 'matches', rewardCoins: 900, rewardGems: 50,
    },
    {
      id: 'semana-online', kind: 'weekly', icon: '🌐', name: 'Semana Online com Amigos',
      desc: 'Jogue 3 partidas online com amigos nesta semana (Contra Squad ou Zumbi Cooperativo, sala por código).',
      goal: 3, metric: 'onlineMatches', rewardCoins: 900, rewardGems: 60,
    },
  ];
}

export function eventPeriodKey(def: EventDef, now = new Date()): string {
  return def.kind === 'daily' ? dayKey(now) : def.kind === 'weekend' ? weekendKey(now) : weekKey(now);
}

export function eventClaimId(def: EventDef, now = new Date()): string {
  return `${def.id}@${eventPeriodKey(def, now)}`;
}

/** O evento está valendo agora? (o de moedas em dobro só no fim de semana) */
export function eventActive(def: EventDef, now = new Date()): boolean {
  return def.kind !== 'weekend' || isWeekend(now);
}

/** Texto de prazo/contagem para a tela de Eventos. */
export function eventDeadlineLabel(def: EventDef, now = new Date()): string {
  if (def.kind === 'daily') return 'Termina hoje à meia-noite';
  if (def.kind === 'weekly') return 'Termina no domingo';
  if (isWeekend(now)) return 'Valendo agora — termina domingo à noite!';
  const days = (6 - now.getDay() + 7) % 7;
  return days === 1 ? 'Começa amanhã (sábado)' : `Começa sábado (em ${days} dias)`;
}

/** Zera progresso/resgates quando o período de cada evento vira. */
export function ensureEventPeriods(s: EventsState, now = new Date()): void {
  const today = dayKey(now);
  const week = weekKey(now);
  const weekend = weekendKey(now);
  if (s.dailyKey !== today) {
    s.dailyKey = today;
    delete s.progress['desafio-dia'];
    s.claimed = s.claimed.filter((id) => !id.startsWith('desafio-dia@'));
  }
  if (s.weekKey !== week) {
    s.weekKey = week;
    delete s.progress['festival-cs'];
    delete s.progress['noite-infectados'];
    delete s.progress['semana-skins']; delete s.progress['semana-bermuda'];
    delete s.progress['semana-online'];
    s.claimed = s.claimed.filter((id) => !id.startsWith('festival-cs@') && !id.startsWith('noite-infectados@')
      && !id.startsWith('semana-skins@') && !id.startsWith('semana-bermuda@') && !id.startsWith('semana-online@'));
  }
  if (s.weekendKey !== weekend) {
    s.weekendKey = weekend;
    delete s.progress['moedas-dobro'];
    s.claimed = s.claimed.filter((id) => !id.startsWith('moedas-dobro@'));
  }
}

/** Soma o resultado de partidas ao progresso dos eventos ativos. */
export function applyToEvents(s: EventsState, input: EventProgressInput, now = new Date()): void {
  ensureEventPeriods(s, now);
  for (const def of eventDefs(now)) {
    if (!eventActive(def, now)) continue;
    const amount = Math.max(0, Math.floor(input[def.metric] ?? 0));
    if (amount > 0) s.progress[def.id] = (s.progress[def.id] ?? 0) + amount;
  }
}

export interface EventClaimResult {
  coins: number;
  gems: number;
}

/** Resgata a recompensa do evento (uma vez por período). Null se não pode. */
export function claimEvent(s: EventsState, eventId: string, now = new Date()): EventClaimResult | null {
  ensureEventPeriods(s, now);
  const def = eventDefs(now).find((d) => d.id === eventId);
  if (!def || !eventActive(def, now)) return null;
  if ((s.progress[def.id] ?? 0) < def.goal) return null;
  const claimId = eventClaimId(def, now);
  if (s.claimed.includes(claimId)) return null;
  s.claimed.push(claimId);
  return { coins: def.rewardCoins, gems: def.rewardGems };
}

/* ---------------- Login diário (7 dias) ---------------- */
export const LOGIN_REWARDS: Array<{ coins: number; gems: number }> = [
  { coins: 200, gems: 0 }, { coins: 0, gems: 20 }, { coins: 400, gems: 0 },
  { coins: 0, gems: 40 }, { coins: 700, gems: 0 }, { coins: 0, gems: 70 },
  { coins: 1200, gems: 100 },
];

function shiftDay(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

/** Qual dia do ciclo seria resgatado hoje (1..7), ou 0 se já resgatou hoje. */
export function loginDayAvailable(s: EventsState, now = new Date()): number {
  const today = dayKey(now);
  if (s.lastLoginDay === today) return 0;
  if (s.lastLoginDay === shiftDay(today, -1) && s.loginStreak < 7) return s.loginStreak + 1;
  return 1; // quebrou a sequência ou completou o ciclo: recomeça
}

/** Resgata o login do dia. Null se já resgatou hoje (sem farm). */
export function claimDailyLogin(
  s: EventsState, now = new Date(),
): { day: number; coins: number; gems: number } | null {
  const day = loginDayAvailable(s, now);
  if (day <= 0) return null;
  s.loginStreak = day;
  s.lastLoginDay = dayKey(now);
  const reward = LOGIN_REWARDS[day - 1];
  return { day, coins: reward.coins, gems: reward.gems };
}

/* ---------------- Roleta gratuita diária ---------------- */
export const WHEEL_PRIZES: Array<{ label: string; coins: number; gems: number; weight: number }> = [
  { label: '100 🪙', coins: 100, gems: 0, weight: 30 },
  { label: '250 🪙', coins: 250, gems: 0, weight: 25 },
  { label: '20 💎', coins: 0, gems: 20, weight: 18 },
  { label: '500 🪙', coins: 500, gems: 0, weight: 12 },
  { label: '50 💎', coins: 0, gems: 50, weight: 8 },
  { label: '1.000 🪙', coins: 1000, gems: 0, weight: 5 },
  { label: '120 💎', coins: 0, gems: 120, weight: 2 },
];

export function wheelAvailable(s: EventsState, now = new Date()): boolean {
  return s.wheelLastDay !== dayKey(now);
}

/** Gira a roleta (1x por dia, grátis, sem dinheiro real). Null se já girou hoje. */
export function spinWheel(
  s: EventsState, now = new Date(), rng: () => number = Math.random,
): { label: string; coins: number; gems: number; index: number } | null {
  if (!wheelAvailable(s, now)) return null;
  s.wheelLastDay = dayKey(now);
  const total = WHEEL_PRIZES.reduce((a, p) => a + p.weight, 0);
  let roll = rng() * total;
  for (let i = 0; i < WHEEL_PRIZES.length; i++) {
    roll -= WHEEL_PRIZES[i].weight;
    if (roll < 0) {
      const p = WHEEL_PRIZES[i];
      return { label: p.label, coins: p.coins, gems: p.gems, index: i };
    }
  }
  const last = WHEEL_PRIZES[WHEEL_PRIZES.length - 1];
  return { label: last.label, coins: last.coins, gems: last.gems, index: WHEEL_PRIZES.length - 1 };
}

/* ---------------- Mapas do Contra Squad ---------------- */
export type CsMapId = 'vilarejo' | 'porto' | 'relogio';
export type CsMapChoice = CsMapId | 'aleatorio';

export interface CsMapDef {
  id: CsMapId;
  name: string;
  icon: string;
  desc: string;
  axis: 'z' | 'x'; // direção do avanço entre os spawns
  centerX: number;
  centerZ: number;
  spawnUs: number; // coordenada no eixo do time azul
  spawnThem: number;
  laneOffsets: number[]; // deslocamento perpendicular de cada jogador
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export const CS_MAPS: CsMapDef[] = [
  {
    id: 'vilarejo', name: 'Vilarejo Pochinok', icon: '🏘️',
    desc: 'Casas agrupadas e ruas estreitas. Rush de escopeta e SMG!',
    axis: 'z', centerX: 205, centerZ: 112, spawnUs: 58, spawnThem: 166,
    laneOffsets: [-12, -4, 4, 12],
    bounds: { minX: 152, maxX: 258, minZ: 46, maxZ: 178 },
  },
  {
    id: 'relogio', name: 'Torre do Relógio', icon: '🕰️',
    desc: 'Recorte do mapa principal: praça da Clock Tower, torre no meio e ruas ao redor. Domine o alto!',
    axis: 'z', centerX: -206, centerZ: -24, spawnUs: -54, spawnThem: 6,
    laneOffsets: [-12, -4, 4, 12],
    bounds: { minX: -240, maxX: -172, minZ: -62, maxZ: 14 },
  },
  {
    id: 'porto', name: 'Porto Tempestade', icon: '⚓',
    desc: 'Cais com contêineres, caixas e guindaste. Lanes curtas e muita cobertura — mapa original nosso!',
    axis: 'x', centerX: -148, centerZ: 176, spawnUs: -170, spawnThem: -126,
    laneOffsets: [-8, -3, 3, 8],
    bounds: { minX: -174, maxX: -122, minZ: 164, maxZ: 188 },
  },
];

export function csMapById(id: string | undefined): CsMapDef {
  return CS_MAPS.find((m) => m.id === id) ?? CS_MAPS[0];
}

export function resolveCsMap(choice: CsMapChoice | undefined, rng: () => number): CsMapDef {
  if (choice === 'aleatorio') return CS_MAPS[Math.floor(rng() * CS_MAPS.length) % CS_MAPS.length];
  return csMapById(choice);
}

/** Posição de spawn (x,z) de um jogador do time no mapa. */
export function csSpawnXZ(map: CsMapDef, team: 'us' | 'them', index: number): { x: number; z: number } {
  const offset = map.laneOffsets[index % map.laneOffsets.length];
  if (map.axis === 'z') {
    return { x: map.centerX + offset, z: team === 'us' ? map.spawnUs : map.spawnThem };
  }
  return { x: team === 'us' ? map.spawnUs : map.spawnThem, z: map.centerZ + offset };
}

/** Direção (yaw do boneco) olhando para o time rival a partir do spawn. */
export function csFacingYaw(map: CsMapDef, team: 'us' | 'them'): number {
  if (map.axis === 'z') return team === 'us' ? 0 : Math.PI;
  return team === 'us' ? Math.PI / 2 : -Math.PI / 2;
}

/** Skins de arma equipadas por arma (perfil). */
export type EquippedWeaponSkins = Partial<Record<WeaponId, string>>;
