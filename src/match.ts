// Motor da partida (Partes 2-3), construído do zero sobre o mapa
// reaproveitado: avião, paraquedas, loot, bots, combate com mira que gruda,
// zona segura, airdrop, veículos/barcos, tirolesas, lançadores, granada e
// Parede Tempestade. Sem assets/nomes de terceiros.
import * as THREE from 'three';
import type { Hero } from './hero';
import type { Settings } from './store';
import { getTerrainHeight, WATER_LEVEL } from './map/terrain.ts';
import {
  POIS, VEHICLES, ZIPLINES, LAUNCH_PADS,
  buildWorldColliders, createVehicleStates, stepGroundVehicle, stepHelicopter, stepFighterJet,
  canExitHelicopter, syncDynamicVehicleColliders,
  findNearbyVehicle, findNearbyZipline, findNearbyLaunchPad,
  findSafeVehicleExitPoint, sampleZiplinePoint, getZiplineLength,
  applyVehicleWeaponDamage, getVehicleColliderDims,
  cameraClearFraction, moveWithWorldCollision, collidersInBox, stanceCollider,
  vehicleHitsPoint, vehicleRunOverDamage, vehicleRunOverImpulse, vehicleDriverSeat, vehicleSeats, vehicleSeatCount, vehicleSeatWorld, vehicleSeatFit,
  type VehicleState, type WorldColliders,
} from './map/worldData.ts';
import type { LaunchPadDef, ZiplineDef } from './map/types.ts';
import { characterById, EMPTY_STATS, type CharacterDef, type CharacterId, type MatchStats } from './progression.ts';
import {
  ATTACHMENT_IDS, CS_BUY_SECONDS, CS_KILL_COINS, CS_MAX_COINS, CS_ROUND_SECONDS,
  CS_ROUNDS_TO_WIN, CS_START_COINS, csBotLoadout, csCoinsAfterRound, csShopItem,
  magazineCapacity, recoilMult, reticleFor, scopeLabel, scopeZoom, scopedFov, spreadMult, trainingAccuracy,
  resolveBrMap, trainingChallengeReward, trainingHitPoints,
  type AttachmentId, type BrMapChoice, type BrMapDef, type CsResult, type CsShopItemId, type GameModeId,
  type TrainingResult,
} from './modesLogic.ts';
import {
  WEAPONS, BOT_NAMES, ZONE_PHASES, ZONE_START_RADIUS,
  WALL_DURATION, WALL_HP, WALL_MAX_CARRIED, WALL_RECHARGE_SECONDS, WALL_START, explosionDamage,
  aimAssistCone, aimAssistSlowdown, applyAimAssist, angleBetween, lookSensitivity,
  shotSpread, recoilAfterShot, recoilRecovered, bloomAfterShot, bloomRecovered,
  lookSensitivityForMode, sensitivityModeFor, isDeepWater, swimStep,
  AIM_PITCH_MIN, AIM_PITCH_MAX,
  SWIM_SPEED, SWIM_SPRINT_SPEED, OXYGEN_MAX,
  damageAtDistance, helmetHeadshotReduction, helmetLevelOfKind, makeRng, resultPlacement, rollLootKind, rollWeapon,
  vestDamageReduction, vestLevelOfKind, vestShieldOfLevel,
  STARTING_WEAPON_ID, startingWeaponSlot,
  MELEE_SLOT, SIDEARM_SLOT, normalizeWeaponSlots, weaponPickupTarget,
  type LootKind, type MatchResult, type Vec3Like, type WeaponDef, type WeaponId,
} from './matchLogic.ts';
import { botDifficultyForPoints } from './meta.ts';
import {
  ZOMBIES, ZOMBIE_BARRICADE_HP, ZOMBIE_DOWN_SECONDS, ZOMBIE_FINAL_WAVE,
  ZOMBIE_HEADSHOT_KILL_BONUS, ZOMBIE_HIT_POINTS, ZOMBIE_REPAIR_POINTS,
  ZOMBIE_REVIVE_SECONDS, ZOMBIE_START_POINTS, isBossWave, rollMystery,
  rollZombieKind, zombieDifficultyById, zombieShopItem, zombieStats,
  zombieWavePlan, type ZombieDifficulty, type ZombieKind, type ZombieResult,
  type ZombieShopItemId,
} from './zombieLogic.ts';
import {
  BACKPACKS, backpackById, csFacingYaw, csSpawnXZ,
  decodeWardrobe, resolveCsMap, vehicleSkinById, WARDROBE_COLORS, weaponSkinById,
  type CsMapChoice, type CsMapDef, type EquippedWeaponSkins,
} from './cosmetics.ts';
import { mergeStaticGroupMeshes } from './map/builders/meshOptimizer.ts';
import { buildWeaponMesh, WEAPON_MODEL_SPECS } from './weapons.ts';
import {
  createHumanFigure, loadHumanTemplates,
  type Gender, type HumanFigure, type HumanTemplate,
} from './characters.ts';
import {
  EMPTY_REMOTE_INPUT, type OnlineHumanSetup, type RemoteInput,
} from './onlineLogic.ts';
import {
  buildJumpPlane, buildParachute as buildRealParachute, buildPlaneCabin,
  chuteOpenStep, dragPlaneLook, planeCameraPosition,
  type JumpPlane, type ParachuteRig, type PlaneCabin, type PlaneLook,
} from './flight.ts';
import {
  angleDelta, cameraBobOffset, damp, drawWeights, gaitFrequency, groundMoveSpeed, isSprinting,
  landingAbsorb, normalizeMoveInput, recoilKick, reloadWeights,
  stepPlanarVelocity, stepStanceBlend, turnToward, type PoseOptions, type StanceBlend,
} from './movement.ts';

export type MatchPhase = 'prep' | 'plane' | 'falling' | 'chute' | 'ground' | 'ended';
export type Stance = 'stand' | 'crouch' | 'prone';

export interface MatchHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  hero: Hero;
  getSettings(): Settings;
  supportHeight(x: number, y: number, z: number): number;
  collideWalls(pos: { x: number; y: number; z: number }, radius?: number): void;
  walls(): Array<{ minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }>;
  colliders?(): WorldColliders | null;
  vehicleVisuals?(): {
    updateVisual(state: VehicleState): void;
    setDestroyed(id: string, destroyed: boolean): void;
  } | null;
  /** v58: plataforma do lançador gira/inclina acompanhando a mira. */
  launchPadVisuals?(): {
    setPadAim(id: string, dirX: number, dirZ: number, angleDeg: number): void;
  } | null;
  /** Parte 5: pinta/restaura a carroceria com a skin de veículo equipada. */
  paintVehicle?(id: string, paint: { body: number; emissive: number; emissiveIntensity: number } | null): void;
  onSnapshot(s: MatchSnapshot): void;
  onEvent(e: MatchEvent): void;
  onEnd(r: MatchResult): void;
  onCsEnd?(r: CsResult): void;
  onTrainingEnd?(r: TrainingResult): void;
  onZombieEnd?(r: ZombieResult): void;
  onQuit?(): void;
  sfx(name: string, arg?: string | boolean): void;
  /** v40: escala de efeitos por qualidade (fraco = menos partícula). */
  particleScale?(): number;
  /** v61: LOD de bot pelo degrau EFETIVO (automático incluído). */
  botLodDistance?(): number;
}

export type MatchEvent =
  | { type: 'hit'; damage: number; headshot: boolean; killed: boolean; x: number; y: number }
  | { type: 'hurt'; fromAngle: number }
  | { type: 'feed'; text: string }
  | { type: 'banner'; title: string; sub: string }
  | { type: 'toast'; text: string };

export interface WeaponSlot { id: WeaponId; ammo: number; reserve: number; attachments: AttachmentId[] }
export interface MatchSnapshot {
  phase: MatchPhase;
  prepLeft: number;
  altitude: number;
  alive: number;
  total: number;
  kills: number;
  hp: number;
  shield: number;
  helmetLevel: number; // capacete equipado 0..3
  vestLevel: number; // colete equipado 0..3 (v39)
  medkits: number;
  coins: number;
  slots: Array<{ id: WeaponId; icon: string; name: string; ammo: number; reserve: number; auto: boolean; attachments: AttachmentId[]; skin: string; skinName: string } | null>;
  activeSlot: number;
  reloading: boolean;
  drawing: boolean; // saque/troca rápida em andamento
  sprinting: boolean;
  autoSprint: boolean; // v46: corrida automática ligada (toggle)
  aimSpread: number; // radianos, p/ mira dinâmica na tela
  scoped: boolean;
  scopeZoom: number; // 0 ferro, 2/4/8 luneta
  scopeLabel: string;
  reticle: string;
  wallRechargeLeft: number; // segundos p/ próxima parede de gel (0 = cheia)
  stance: Stance;
  healing: boolean;
  swimming: boolean;
  underwater: boolean;
  oxygen: number; // 0..100
  prompt: string | null;
  player: { x: number; z: number; yaw: number };
  zone: { x: number; z: number; radius: number; tx: number; tz: number; tradius: number; timer: number; label: string; outside: boolean };
  airdrop: { x: number; z: number; landed: boolean } | null;
  shots: Array<{ x: number; z: number; t: number }>;
  allies: Array<{ x: number; z: number; name: string; hp: number; downed?: boolean }>;
  // Parte 3
  grenades: number;
  walls: number;
  context: { kind: 'vehicle' | 'zipline' | 'launcher' | 'launcherLaunch' | 'exit'; label: string } | null;
  launcherAim: { name: string; fromLabel: string; toLabel: string; angleDeg: number; distance: number } | null;
  driving: { name: string; kind: string; speedKmh: number; hp: number; maxHp: number; skin: string; skinName: string;
    altitude?: number; rotor?: number; airborne?: boolean } | null;
  ziplining: boolean;
  vehicles: Array<{ x: number; z: number; kind: string; destroyed: boolean }>;
  // Parte 4
  gameMode: GameModeId;
  // Mapa único Ilha Bermuda + locais (minimapa)
  brMap: { id: string; name: string; pois: Array<{ name: string; x: number; z: number }> };
  cs: {
    round: number; scoreUs: number; scoreThem: number;
    phase: 'buy' | 'fight' | 'roundEnd' | 'ended'; timer: number;
    coins: number; deaths: number; aliveUs: number; aliveThem: number; barrierActive: boolean;
    vest: boolean; ownedAttachments: AttachmentId[];
    mapId: string; mapName: string;
  } | null;
  training: {
    score: number; hits: number; shots: number; headshots: number; accuracy: number;
    challengeActive: boolean; challengeLeft: number; challengeDuration: number;
    attachments: AttachmentId[];
  } | null;
  // Parte 6: Ranqueada + habilidade ativa da Iara + tag do clã
  ranked: boolean;
  clanTag: string;
  ability: { icon: string; name: string; cooldownLeft: number; cooldown: number; activeLeft: number } | null;
  revealed: Array<{ x: number; z: number; name: string; hp: number }>;
  // Parte 8: online com amigos (sala por código, anfitrião autoritativo)
  online: {
    role: 'host' | 'guest'; code: string; pingMs: number | null;
    players: Array<{ name: string; host: boolean; connected: boolean }>;
    hostPaused: boolean;
  } | null;
  // Parte 7: Noite dos Infectados
  // v32: pré-jogo na cabine + voo externo + quem já pulou
  plane: {
    onboard: number; jumped: number; ready: number; playerReady: boolean;
    route: number; altitude: number; speedKmh: number;
    x: number; z: number; dirX: number; dirZ: number;
    jumpers: Array<{ x: number; z: number; state: string }>;
  } | null;
  zombie: {
    phase: 'break' | 'wave' | 'ended';
    wave: number; timer: number; remaining: number; aliveZombies: number;
    points: number; pointsEarned: number; difficulty: ZombieDifficulty;
    difficultyName: string; endless: boolean;
    playerDowned: boolean; downTimer: number;
    reviveProgress: number; reviveTarget: string | null;
    nearStation: string | null; nearBarricade: string | null;
    barricades: Array<{ side: string; hp: number; maxHp: number; alive: boolean }>;
    stations: Array<{ id: string; x: number; z: number; label: string }>;
    zombies: Array<{ x: number; z: number; kind: ZombieKind; boss: boolean }>;
    boss: { name: string; hp: number; maxHp: number } | null;
  } | null;
}

interface LootItem {
  kind: LootKind;
  weapon?: WeaponId;
  amount: number;
  pos: THREE.Vector3;
  group: THREE.Group;
  taken: boolean;
  airdrop?: boolean;
}

export interface Bot {
  name: string;
  team: 'ally' | 'enemy';
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  shield: number;
  alive: boolean;
  state: 'plane' | 'falling' | 'chute' | 'ground';
  target: THREE.Vector3;
  weapon: WeaponDef | null;
  skill: number;
  group: THREE.Group;
  chute: THREE.Group;
  chuteRig?: ParachuteRig; chuteOpen?: number; readyAt?: number;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armL: THREE.Mesh;
  armR: THREE.Mesh;
  weaponMesh: THREE.Group;
  figure?: HumanFigure; // v24: modelo humano novo (sem quadrado)
  animSpeed?: number; animTurnRate?: number; stanceBlend?: StanceBlend;
  kickAt?: number; kickStrength?: number; // v63 tranco do tiro no corpo
  velX?: number; velZ?: number; landImpact?: number; netStance?: Stance; knockUntil?: number;
  seatVehicle?: VehicleState | null; seatIndex?: number; // v59 passageiro bot
  gender?: Gender; outfitId?: string; backpackId?: string; helmetLevel?: number; vestLevel?: number;
  nameSprite: THREE.Sprite | null;
  jumpAt: number;
  landTime: number;
  think: number;
  fireCd: number;
  burst: number;
  reaction: number;
  strafeDir: number;
  strafeTimer: number;
  zonePoint: THREE.Vector3;
  combatBot: Bot | null;
  combatPlayer: boolean;
  healTimer: number;
  vy: number;
  grenades: number;
  grenadeCd: number;
  // Parte 4
  csCoins: number;
  csKills: number;
  csDeaths: number;
  csShield: number;
  walls: number;
  wallCd: number;
  csWaypoint: THREE.Vector3;
  training?: 'static' | 'moving' | 'dummy';
  basePos?: THREE.Vector3;
  moveRange?: number;
  moveSpeed?: number;
  respawnAt?: number;
  weaponSkin: string; // sempre 'padrao' (sem skins)
  hasPulse: boolean; // Parte 6: bot com Pulso Sonda simples
  pulseCd: number;
  // Parte 8: humano remoto na vaga (anfitrião) / entidade espelhada (convidado)
  netId?: string;
  human?: HumanState;
  netTarget?: { x: number; y: number; z: number; yaw: number };
  netWeaponKey?: string;
  netCharacter?: string; netOutfit?: string; netBackpack?: string;
  // Parte 7: infectados + derrubado/resgate
  zombie?: ZombieKind;
  zombieMaxHp?: number;
  zombieSpeed?: number;
  zombieDamage?: number;
  zombieBarricadeDamage?: number;
  zombiePoints?: number;
  zombieSide?: 'oeste' | 'leste';
  downed?: boolean;
  downTimer?: number;
  reviveProgress?: number;
  attackCd?: number;
  spitCd?: number;
  chargeCd?: number;
  chargeState?: 'none' | 'telegraph' | 'dash';
  chargeTimer?: number;
  chargeDir?: THREE.Vector3;
}

/** Parte 8: estado de um jogador humano remoto simulado pelo anfitrião. */
export interface HumanState {
  id: string;
  name: string;
  character: CharacterDef;
  jacket: number;
  outfit: string;
  backpack: string;
  clanTag: string;
  weaponSkins: Record<string, string>;
  connected: boolean;
  input: RemoteInput;
  lastSeq: number;
  slots: Array<WeaponSlot | null>;
  activeSlot: number;
  medkits: number;
  grenades: number;
  wallItems: number;
  stance: Stance;
  stanceBlend?: StanceBlend; velX?: number; velZ?: number;
  landAt?: number; landImpact?: number;
  scoped: boolean;
  pitch: number;
  vy: number;
  grounded: boolean;
  jumpQueued: boolean;
  fireCd: number;
  reloadLeft: number;
  drawLeft?: number;
  bloom?: number;
  recoil?: number; recoilYaw?: number; kickAt?: number;
  healLeft: number;
  grenadeCd: number;
  wallCd: number;
  abilityCd: number;
  pulseLeft: number;
  csVest: boolean;
  helmetLevel: number;
  vestLevel: number;
  csReady: boolean;
  prepReady?: boolean;
  csRoundsWon: number;
  zPoints: number;
  pointsEarned: number;
  kills: number;
  revives: number;
  downs: number;
  reviveProgress: number;
  repairAcc: number;
  wallRechargeT: number; // Parte 13: recarga da parede de gel do convidado (BR)
  driving: VehicleState | null; // Parte 14: veículo que o convidado dirige (host simula)
  passengerVehicle?: VehicleState | null; passengerSeat?: number; // v59 convidado passageiro
  launcherAimPadId?: string | null; // v46: convidado em cima do lançador apontando
  launchVel?: { x: number; y: number; z: number } | null; // v46: voo do lançador (host simula)
  coinsCollected: number;
  prevFiring: boolean;
  stats: MatchStats;
  events: Array<Record<string, unknown>>;
}

export interface NetEntity {
  id: string; name: string; team: 'ally' | 'enemy' | 'zombie';
  human: boolean; character: string; jacket: number; outfit?: string; backpack?: string;
  x: number; y: number; z: number; yaw: number; pitch: number;
  hp: number; maxHp: number; shield: number;
  alive: boolean; downed: boolean;
  weapon: string | null; weaponSkin: string; helmet?: number; vest?: number;
  zombieKind: string | null; scale: number; stance: Stance;
  state?: 'plane' | 'falling' | 'chute' | 'ground'; // Parte 13: BR online
}

export interface NetSnapshot {
  t: number;
  entities: NetEntity[];
  self: Record<string, unknown>;
  cs: MatchSnapshot['cs'];
  zombie: MatchSnapshot['zombie'];
  iceWalls: Array<{ id: number; x: number; y: number; z: number; yaw: number; hp: number }>;
  projectiles: Array<{ x: number; y: number; z: number; acid: boolean }>;
  tracers: Array<{ fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; color: number }>;
  events: Array<Record<string, unknown>>;
  hostPaused: boolean;
  ended: boolean;
  /** Parte 13: estado do Battle Royale online (zona/avião/loot/veículos). */
  br: {
    phase: MatchPhase;
    plane: { x: number; y: number; z: number; yaw: number };
    zone: { x: number; z: number; radius: number; tx: number; tz: number;
      tradius: number; timer: number; active: boolean; shrinking: boolean };
    alive: number;
    prepLeft: number; ready: number; onboard: number; jumped: number; route: number;
    lootTaken: number[];
    vehicles: Array<{ id: string; x: number; y: number; z: number; yaw: number;
      hp: number; destroyed: boolean; occupied: boolean; speed: number;
      pitch?: number; roll?: number; rotorAngle?: number; rotorSpeed?: number }>;
    airdrop: { x: number; y: number; z: number; landed: boolean } | null;
  } | null;
}

const TOTAL_PLAYERS = 50; // mínimo pedido: 50 por partida BR
const PLANE_Y = 175;
const clamp = THREE.MathUtils.clamp;
const UP_Y = new THREE.Vector3(0, 1, 0); // v61: sem alocar por tiro
const lerp = THREE.MathUtils.lerp;

function mat(color: number, rough = 0.7): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.08 });
}
function boxMesh(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}

const BOT_COLORS = [0xdc2626, 0x2563eb, 0x16a34a, 0xd97706, 0x7c3aed, 0x0891b2, 0xdb2777, 0x65a30d];
const SKIN_TONES = [0xc98a5e, 0x8d5a3b, 0xe8b48c, 0x6b4230];

export class Match {
  phase: MatchPhase = 'prep';
  paused = false;
  time = 0;
  kills = 0;

  // jogador
  playerPos = new THREE.Vector3(0, PLANE_Y, 0);
  yaw = 0;
  pitch = 0.3;
  hp = 200;
  shield = 0;
  helmetLevel = 0; // capacete loot equipado (0 sem, 1/2/3)
  vestLevel = 0; // colete loot equipado (0 sem, 1/2/3)
  medkits = 0;
  grenades = 0;
  wallItems = WALL_START;
  private wallRechargeT = 0;
  stats: MatchStats = { ...EMPTY_STATS };
  character: CharacterDef = characterById('nina');
  mainOutfitEquipped = true;
  coinsCollected = 0;
  slots: Array<WeaponSlot | null> = [null, null, null];
  activeSlot = SIDEARM_SLOT;
  stance: Stance = 'stand';

  bots: Bot[] = [];
  loot: LootItem[] = [];
  zone = {
    x: 0, z: 70, radius: ZONE_START_RADIUS,
    tx: 0, tz: 70, tradius: ZONE_START_RADIUS,
    phaseIndex: -1, timer: 0, shrinking: false, dps: 0, active: false,
    fromX: 0, fromZ: 70, fromR: ZONE_START_RADIUS,
  };

  private host: MatchHost;
  private rng: () => number;
  private root = new THREE.Group();
  private playerGroup = new THREE.Group();
  private playerWeapon = new THREE.Group();
  private playerChuteRig = buildRealParachute(0xdc2626, true);
  private playerChute = this.playerChuteRig.group;
  private chuteOpen = 0;
  private jumpPlane: JumpPlane = buildJumpPlane();
  private plane = this.jumpPlane.group;
  private cabin: PlaneCabin = buildPlaneCabin();
  private planeLook: PlaneLook = { yaw: 0, pitch: 0.18 };
  private cabinLook: PlaneLook = { yaw: 0, pitch: 0.05 };
  private playerReady = false;
  private planeDir = new THREE.Vector3(1, 0, 0);
  private planePos = new THREE.Vector3();
  // v61: câmera de veículo com feed-forward (sem atraso/solavanco no voo)
  private camPrevClear: THREE.Vector3 | null = null;
  private camScratchA = new THREE.Vector3();
  private camScratchB = new THREE.Vector3();
  private lastRotorLevelSent = -1;
  private planeT = 0;
  private prepLeft = 25; // v32: pré-jogo na cabine, contagem 25s
  private nickname: string;
  private mode: 'solo' | 'duo' | 'squad';
  readonly gameMode: GameModeId;
  readonly explore: boolean;
  readonly brMap: BrMapDef;
  // Parte 4: Contra Squad
  private csPhase: 'buy' | 'fight' | 'roundEnd' | 'ended' = 'buy';
  private csRound = 1;
  private csScoreUs = 0;
  private csScoreThem = 0;
  private csTimer = CS_BUY_SECONDS;
  private csCoins = CS_START_COINS;
  private csDeaths = 0;
  private csVest = false;
  private csEndDelay = -1;
  private csResult: CsResult | null = null;
  // Parte 4: Treino de Mira
  private training = {
    score: 0, hits: 0, shots: 0, headshots: 0,
    challengeActive: false, challengeLeft: 0, challengeDuration: 0,
  };
  private trainingBest30 = 0;
  private trainingBest60 = 0;
  // Sem skins; arenas do CS dentro da Bermuda
  // Parte 6
  readonly ranked: boolean;
  readonly clanTag: string;
  private difficulty = botDifficultyForPoints(0);
  private abilityCd = 0;
  private pulseLeft = 0;
  readonly weaponSkins: EquippedWeaponSkins;
  readonly vehicleSkinId: string;
  readonly csMap: CsMapDef;
  private arenaWalls: Array<{ minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number; shootThrough?: boolean; barrier?: boolean }> = [];
  private csBarrierGroup: THREE.Group | null = null;
  /** Barreira vermelha das bases ativa só na fase de compra do CS. */
  get csBarrierActive(): boolean { return this.gameMode === 'cs' && this.csPhase === 'buy'; }

  private moveX = 0;
  private moveY = 0;
  // v35: mobilidade contínua (acelera/freia/vira sem teleporte)
  private playerVel = { x: 0, z: 0 };
  private stanceBlend: StanceBlend = { crouch: 0, prone: 0 };
  private facingTurnRate = 0;
  private coyoteLeft = 0;
  private jumpBufferLeft = 0;
  private landImpact = 0;
  private cameraBobPhase = 0;
  private sprint = false;
  private jumpQueued = false;
  private vy = 0;
  private grounded = false;
  private swimming = false;
  private underwater = false;
  private oxygen = OXYGEN_MAX;
  private swimVert = 0; // +1 subir, -1 mergulhar (botões do HUD/teclas)
  private swimBlend = 0; // v59: transição suave superfície/submerso
  private underBlend = 0;
  private heliVert = 0; // v33: +1 subir, -1 descer (botões do HUD/teclas)
  private fallVel = new THREE.Vector3();
  private firing = false;
  private fighterFireCd = 0;
  private fireCd = 0;
  private reloadLeft = 0;
  private healLeft = 0;
  private scoped = false;
  private adsBlend = 0; // v63: ADS sobe em ~160ms, não salta
  private recoil = 0;
  private recoilYaw = 0;
  private recoilRoll = 0;
  private kickAt = -10;
  private kickStrength = 0;
  private fireBufferUntil = -1; // toque semi durante o cooldown não some
  private bloom = 0;
  // v42: cache do freio da assistência (recalcular alvo+paredes a cada
  // pointermove a 120Hz travava o dedo; 30Hz basta pro freio)
  private assistSlowCacheAt = -1;
  private assistSlowCache = 1;
  // v42b: magnetismo peito->cabeça. Arrastar pra cima no botão de
  // atirar registra intenção de capa; enquanto vale, o magnetismo
  // mira a cabeça e nunca puxa de volta pro peito.
  private headIntentUntil = -1;
  private lastDragUpAt = -10;
  private drawLeft = 0;
  private drawTotal = 0.2;
  private guestFireCd = 0;
  private weaponSway = 0;
  private sprintingNow = false;
  private facing = 0;
  private landedAt = -1;
  private endSent = false;
  private endDelay = -1;
  private endResult: MatchResult | null = null;
  private snapshotTimer = 0;
  private lootVisTimer = 0;
  private zoneTick = 0;
  private airdrop: { pos: THREE.Vector3; group: THREE.Group; chute: THREE.Group; landed: boolean; spawned: boolean } | null = null;
  private tracers: Array<{ mesh: THREE.Mesh; life: number }> = [];
  // v61: pool de tracers — antes cada tiro criava geometria+material novos
  // e descartava 90ms depois (lixo de GPU/CPU no meio do tiroteio).
  private tracerPool: THREE.Mesh[] = [];
  private tracerGeo: THREE.CylinderGeometry | null = null;
  private tracerDir = new THREE.Vector3();
  // v63 FX de tiro em pools (1 draw call p/ partículas, 1 p/ cápsulas)
  private fxPoints: THREE.Points | null = null;
  private fxPos: Float32Array | null = null;
  private fxCol: Float32Array | null = null;
  private fxVel: Float32Array | null = null;
  private fxLife: Float32Array | null = null;
  private fxMaxLife: Float32Array | null = null;
  private fxCursor = 0;
  private shellMesh: THREE.InstancedMesh | null = null;
  private shellState: Array<{ pos: THREE.Vector3; vel: THREE.Vector3; rot: number; spin: number; life: number }> = [];
  private shellCursor = 0;
  private shellDummy = new THREE.Object3D();
  private muzzleLight: THREE.PointLight | null = null;
  private muzzleLightLife = 0;
  private activeFlashes: Array<{ group: THREE.Group; life: number; max: number; seed: number }> = [];
  private fxScratch = new THREE.Vector3();
  private fxScratchB = new THREE.Vector3();
  private recentShots: Array<{ x: number; z: number; t: number; enemy?: boolean }> = [];
  // Parte 3: veículos / tirolesa / lançador / granada / parede
  vehicles: VehicleState[] = [];
  private collidersCache: WorldColliders | null = null;
  private driving: VehicleState | null = null;
  private passengerVehicle: VehicleState | null = null; // v59 jogador passageiro
  private passengerSeat = 1;
  private runOverCd = new Map<Bot, number>();
  private runOverPlayerCd = 0;
  private ziplineRide: { zip: ZiplineDef; reverse: boolean; t: number; length: number } | null = null;
  private launchVel: THREE.Vector3 | null = null;
  // v46: em cima do lançador apontando (não lança ao encostar/tocar)
  private launcherAimPad: LaunchPadDef | null = null;
  private launcherAimSince = -1;
  private launcherAimLine: THREE.Line | null = null;
  private launcherAimMarker: THREE.Mesh | null = null;
  private autoSprint = false;
  private noFallDamage = false;
  private grenadeCd = 0;
  private wallCd = 0;
  private projectiles: Array<{
    pos: THREE.Vector3; vel: THREE.Vector3; fuse: number; mesh: THREE.Mesh;
    owner: 'player' | Bot;
  }> = [];
  private iceWalls: Array<{
    id: number;
    pos: THREE.Vector3; yaw: number; hp: number; life: number; mesh: THREE.Group;
    aabb: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
  }> = [];
  private effects: Array<{ mesh: THREE.Mesh; life: number; maxLife: number; grow: number }> = [];
  private arcLine: THREE.Line | null = null;
  private allyCatchTimer = 0;
  // Parte 7: Noite dos Infectados
  readonly zombieDifficulty: ZombieDifficulty;
  private zPhase: 'break' | 'wave' | 'ended' = 'break';
  private zWave = 0;
  private zWavesCleared = 0;
  private zTimer = 12;
  private zQueue = 0;
  private zSpawnTimer = 0;
  private zPoints = ZOMBIE_START_POINTS;
  private zPointsEarned = 0;
  private zRevives = 0;
  private zDowns = 0;
  private zEndless = false;
  private zResult: ZombieResult | null = null;
  private zEndDelay = -1;
  private playerDowned = false;
  private playerDownTimer = 0;
  private reviveHeld = false;
  private playerReviveProgress = 0;
  private repairHeld = false;
  private repairPointAcc = 0;
  private barricades: Array<{
    side: 'oeste' | 'leste'; x: number; z: number; hp: number; maxHp: number;
    alive: boolean; mesh: THREE.Group;
    aabb: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number };
  }> = [];
  private zStations: Array<{ id: 'armas' | 'itens' | 'surpresa'; x: number; z: number; label: string }> = [];
  private acidProjectiles: Array<{ pos: THREE.Vector3; vel: THREE.Vector3; mesh: THREE.Mesh; owner: Bot }> = [];
  private lantern: THREE.PointLight | null = null;
  // Parte 8: online com amigos
  readonly netRole: 'offline' | 'host' | 'guest';
  readonly netSelfId: string;
  netInfo: MatchSnapshot['online'] = null;
  netEndResults = new Map<string, unknown>();
  netEnded = false;
  private netHumans: OnlineHumanSetup[] = [];
  private netBotCounter = 0;
  private netTracerQueue: NetSnapshot['tracers'] = [];
  private netWallCounter = 0;
  private pendingActions: string[] = [];
  private pendingBuys: string[] = [];
  private mirrorState: NetSnapshot | null = null;
  private mirrorWalls = new Map<number, THREE.Group>();
  private mirrorProjectiles: THREE.Mesh[] = [];
  private mirrorEnded = false;
  private mirrorBrPhase: MatchPhase = 'ground';
  private botFrame = 0;
  private humanTemplates: Map<Gender, HumanTemplate> | null = null;
  private zoneWall: THREE.Mesh;
  private zoneRing: THREE.Mesh;
  private disposed = false;

  constructor(host: MatchHost, opts: {
    nickname: string; mode: 'solo' | 'duo' | 'squad'; seed?: number;
    character?: CharacterId; gameMode?: GameModeId; brMap?: BrMapChoice;
    trainingBest30?: number; trainingBest60?: number;
    weaponSkins?: EquippedWeaponSkins; vehicleSkin?: string; csMap?: CsMapChoice;
    rankedPoints?: number | null; clanTag?: string;
    zombieDifficulty?: ZombieDifficulty;
    explore?: boolean; // v36: Explorar Bermuda, sem bots/zona
    mainOutfitEquipped?: boolean;
    // Parte 8: online — humanos da sala (inclui o anfitrião) e papel local
    online?: { role: 'host' | 'guest'; selfId: string; humans: OnlineHumanSetup[] };
  }) {
    this.host = host;
    this.nickname = opts.nickname;
    this.mode = opts.mode;
    this.gameMode = opts.gameMode ?? 'br';
    this.explore = Boolean(opts.explore);
    this.brMap = resolveBrMap(opts.brMap ?? 'bermuda', makeRng((opts.seed ?? 1) ^ 0x10a9));
    // Zona inicial no centro/tamanho do mapa escolhido
    this.zone.x = this.brMap.center.x; this.zone.z = this.brMap.center.z;
    this.zone.tx = this.brMap.center.x; this.zone.tz = this.brMap.center.z;
    this.zone.fromX = this.brMap.center.x; this.zone.fromZ = this.brMap.center.z;
    this.zone.radius = this.brMap.zoneRadius;
    this.zone.tradius = this.brMap.zoneRadius;
    this.zone.fromR = this.brMap.zoneRadius;
    this.trainingBest30 = opts.trainingBest30 ?? 0;
    this.trainingBest60 = opts.trainingBest60 ?? 0;
    this.character = characterById(opts.character);
    this.mainOutfitEquipped = opts.mainOutfitEquipped ?? true;
    this.weaponSkins = opts.weaponSkins ?? {};
    this.vehicleSkinId = vehicleSkinById(opts.vehicleSkin).id;
    this.csMap = resolveCsMap(opts.csMap, makeRng((opts.seed ?? 1) ^ 0x5eed));
    this.ranked = !this.explore && !opts.online && opts.rankedPoints !== null && opts.rankedPoints !== undefined
      && this.gameMode !== 'training' && this.gameMode !== 'zombies';
    this.zombieDifficulty = zombieDifficultyById(opts.zombieDifficulty).id;
    this.netRole = opts.online?.role ?? 'offline';
    this.netSelfId = opts.online?.selfId ?? 'host';
    this.netHumans = opts.online?.humans ?? [];
    this.difficulty = botDifficultyForPoints(this.ranked ? (opts.rankedPoints ?? 0) : 0);
    this.clanTag = (opts.clanTag ?? '').slice(0, 4);
    if (this.clanTag) this.nickname = `[${this.clanTag}] ${this.nickname}`;
    this.shield = this.character.startShield;
    this.rng = makeRng(opts.seed ?? Math.floor(Math.random() * 1e9));
    host.scene.add(this.root);
    // v24: modelos humanos para todos (bots/online/zumbis); até carregar
    // o grupo fica vazio — nenhum personagem quadrado aparece.
    loadHumanTemplates().then((templates) => {
      this.humanTemplates = templates;
      for (const bot of this.bots) this.attachBotFigure(bot);
    }).catch(() => { /* tenta de novo na próxima partida */ });

    // rota do avião: atravessa a ilha perto do centro
    const angle = this.rng() * Math.PI * 2;
    this.planeDir.set(Math.sin(angle), 0, Math.cos(angle));
    const perp = new THREE.Vector3(this.planeDir.z, 0, -this.planeDir.x);
    const offset = (this.rng() - 0.5) * 220;
    this.planePos.copy(perp.multiplyScalar(offset)).addScaledVector(this.planeDir, -560);
    this.planePos.y = PLANE_Y;
    this.yaw = Math.atan2(-this.planeDir.x, -this.planeDir.z);
    this.facing = this.yaw + Math.PI;

    this.plane.position.copy(this.planePos);
    this.plane.rotation.y = Math.atan2(this.planeDir.x, this.planeDir.z);
    this.plane.visible = false; // pré-jogo é dentro da cabine
    this.root.add(this.plane);
    this.cabin.group.position.set(this.planePos.x, this.planePos.y - 1.6, this.planePos.z);
    this.cabin.group.rotation.y = this.plane.rotation.y;
    this.root.add(this.cabin.group);
    const side0 = new THREE.Vector3(this.planeDir.z, 0, -this.planeDir.x);
    this.planeLook = { yaw: Math.atan2(side0.x, side0.z), pitch: 0.18 };

    // jogador
    this.playerGroup.add(host.hero.group);
    host.hero.group.position.set(0, 0, 0);
    host.hero.group.rotation.set(0, 0, 0);
    host.hero.group.scale.set(1, 1, 1);
    host.hero.setHelmet(0);
    host.hero.setVest(0);
    host.hero.group.visible = this.gameMode === 'br';
    this.playerWeapon.position.set(-0.2, 1.34, 0.25); // punho na mão direita (x<0)
    this.playerGroup.add(this.playerWeapon);
    this.playerGroup.add(this.playerChute);
    this.playerPos.copy(this.planePos);
    this.root.add(this.playerGroup);

    // zona visual
    this.zoneWall = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 150, 64, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9, transparent: true, opacity: 0.34,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    this.zoneWall.position.set(this.zone.x, 75, this.zone.z);
    this.zoneWall.scale.set(this.zone.radius, 1, this.zone.radius);
    this.zoneWall.visible = false; // começa sem zona; aparece ao marcar a 1ª bola
    this.root.add(this.zoneWall);
    this.zoneRing = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1, 64),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.zoneRing.rotation.x = -Math.PI / 2;
    this.zoneRing.position.set(this.zone.x, 1.2, this.zone.z);
    this.zoneRing.scale.set(this.zone.radius, this.zone.radius, 1);
    this.zoneRing.visible = false;
    this.root.add(this.zoneRing);

    if (this.gameMode === 'br' && this.explore) {
      // Explorar Bermuda: nasce em Pochinok, sem bots, sem zona, sem
      // avião; veículos/helicóptero/parque livres, sair quando quiser.
      this.phase = 'ground';
      this.plane.visible = false;
      this.cabin.group.visible = false;
      this.host.hero.group.visible = true;
      this.slots = [null, null, startingWeaponSlot()];
      this.activeSlot = SIDEARM_SLOT;
      this.refreshPlayerWeapon();
      this.playerPos.set(205, Math.max(this.host.supportHeight(205, 20, 86), 0.15), 86);
      this.yaw = Math.PI;
      this.facing = 0;
      this.grounded = true;
      this.resetVehicles();
      this.banner('🧭 Explorar Bermuda', 'Sem inimigos e sem zona · veículos, helicóptero e parque livres');
    } else if (this.gameMode === 'br') {
      // Cai já com a Mini Uzi fraca: 20 no pente + 100 de reserva = 120.
      this.slots = [null, null, startingWeaponSlot()];
      this.activeSlot = SIDEARM_SLOT;
      this.refreshPlayerWeapon();
      this.spawnBots();
      this.seatCabinPassengers();
      this.spawnLoot();
      this.resetVehicles();
      this.buildAirdrop();
    } else {
      // Contra Squad / Treino / Infectados: sem avião, zona, loot ou veículos.
      this.plane.visible = false;
      this.cabin.group.visible = false;
      this.zoneWall.visible = false;
      this.zoneRing.visible = false;
      this.phase = 'ground';
      this.host.hero.group.visible = true;
      this.grounded = true;
      if (this.gameMode === 'cs') this.setupContraSquad();
      else if (this.gameMode === 'zombies') this.setupZombies();
      else this.setupTraining();
    }
    if (this.netRole === 'host') this.assignOnlineHumans();
    else if (this.netRole === 'guest') this.setupMirror();
    this.emitSnapshot();
  }

  /* ================= construção ================= */
  private buildBotFigure(colorIdx: number): Pick<Bot, 'group' | 'legL' | 'legR' | 'armL' | 'armR' | 'weaponMesh'> {
    // Bot é o modelo humano novo (feminina/masculino), roupa padrão
    // atual, mochila realista e capacete por nível — sem skin/quadrado.
    const group = new THREE.Group();
    group.name = 'bot-humano';
    const gender: Gender = colorIdx % 2 === 0 ? 'f' : 'm';
    const backpack = Math.abs(colorIdx) % 3 === 0 ? BACKPACKS[Math.abs(colorIdx * 3 + 1) % BACKPACKS.length] : null;
    const helmetLevel = [0, 0, 0, 1, 0, 2, 0, 3][Math.abs(colorIdx) % 8]; // só alguns pegaram loot
    const vestLevel = [0, 1, 0, 2, 0, 1, 3, 0][Math.abs(colorIdx) % 8];
    group.userData.gender = gender;
    group.userData.outfitId = 'principal';
    // bots variam cores/pele/cabelo p/ não ficar todo mundo igual
    const pick = (cat: string, salt: number): string => {
      const list = WARDROBE_COLORS[cat];
      return list[Math.abs(colorIdx * salt + salt) % list.length].id;
    };
    group.userData.wardrobe = {
      shirt: pick('shirt', 3), shorts: pick('shorts', 5), shoes: pick('shoes', 7),
      eyes: pick('eyes', 11), skin: pick('skin', 13), hair: pick('hair', 17),
      hairStyle: ['preso', 'solto', 'curto', 'espetado'][Math.abs(colorIdx) % 4],
      bottom: Math.abs(colorIdx) % 2 === 0 ? 'calca' : 'shorts',
      hat: ['nenhum', 'bone', 'nenhum', 'bucket', 'aba', 'nenhum', 'gorro', 'bone'][Math.abs(colorIdx) % 8],
      hatColor: pick('hatColor', 19),
    };
    group.userData.backpackId = backpack?.id ?? 'nenhuma';
    group.userData.helmetLevel = helmetLevel;
    group.userData.vestLevel = vestLevel;
    const dummy = (): THREE.Mesh => new THREE.Mesh() as THREE.Mesh;
    const weaponMesh = new THREE.Group();
    weaponMesh.position.set(-0.2, 1.34, 0.25); // punho na mão direita do bot (x<0)
    group.add(weaponMesh);
    return { group, legL: dummy(), legR: dummy(), armL: dummy(), armR: dummy(), weaponMesh };
  }

  /** Anexa o modelo humano ao bot quando os .glb chegam (ou na hora). */
  private attachBotFigure(bot: Bot): void {
    if (!this.humanTemplates) return;
    if (bot.figure && (bot.figure.group.userData.zombieKind ?? null) !== (bot.zombie ?? null)) {
      bot.figure.group.removeFromParent();
      bot.figure = undefined;
    }
    if (bot.figure) return;
    const gender = (bot.gender ?? bot.group.userData.gender ?? 'f') as Gender;
    const outfitId = bot.outfitId ?? bot.group.userData.outfitId ?? 'principal';
    const backpackId = bot.backpackId ?? bot.group.userData.backpackId ?? 'padrao';
    const helmetLevel = bot.helmetLevel ?? bot.group.userData.helmetLevel ?? 0;
    const vestLevel = bot.vestLevel ?? bot.group.userData.vestLevel ?? 0;
    const template = this.humanTemplates.get(gender);
    if (!template) return;
    const decoded = decodeWardrobe(outfitId);
    const fig = createHumanFigure(template, gender, {
      outfit: null,
      outfitEquipped: decoded.equipped,
      wardrobe: outfitId.includes(':')
        ? decoded.wardrobe : (bot.group.userData.wardrobe ?? decoded.wardrobe),
      backpack: backpackId === 'nenhuma' ? null : backpackById(backpackId),
      helmetLevel: bot.zombie ? 0 : helmetLevel,
      vestLevel: bot.zombie ? 0 : vestLevel,
      lod: true,
      zombieKind: bot.zombie ?? null,
    });
    fig.group.userData.zombieKind = bot.zombie ?? null;
    bot.figure = fig;
    bot.gender = gender;
    bot.outfitId = outfitId;
    bot.backpackId = backpackId;
    bot.helmetLevel = helmetLevel;
    bot.vestLevel = vestLevel;
    bot.group.add(fig.group);
  }

  private poseBot(
    bot: Bot, t: number, moving: number, aiming = 0, swimming = false,
    opts: PoseOptions = {},
  ): void {
    if (!bot.figure) return;
    const stance = opts.stance ?? bot.human?.stance ?? 'stand';
    bot.stanceBlend = stepStanceBlend(
      bot.stanceBlend ?? { crouch: 0, prone: 0 }, stance, 1 / 60);
    bot.figure.pose(t, moving, aiming, swimming, {
      stance,
      crouchBlend: bot.stanceBlend.crouch,
      proneBlend: bot.stanceBlend.prone,
      speedMps: opts.speedMps ?? bot.animSpeed ?? moving * 6.5,
      turnRate: opts.turnRate ?? bot.animTurnRate ?? 0,
      pitch: opts.pitch ?? bot.human?.pitch ?? 0,
      airborne: opts.airborne ?? Boolean(bot.human && !bot.human.grounded),
      verticalVelocity: opts.verticalVelocity ?? bot.human?.vy ?? 0,
      landing: opts.landing ?? landingAbsorb(
        this.time - (bot.human?.landAt ?? bot.landTime), bot.landImpact ?? 8),
      reload: opts.reload ?? (bot.human && bot.human.reloadLeft > 0 ? 0.5 : -1),
      underwater: opts.underwater ?? false,
      swimSpeed: opts.swimSpeed,
      seated: opts.seated,
      seatedLean: opts.seatedLean,
      seatedDriver: opts.seatedDriver,
      strafe: opts.strafe,
      velocityStrafe: opts.velocityStrafe ?? opts.strafe,
      velocityForward: opts.velocityForward ?? 1,
      ads: opts.ads,
      firing: opts.firing,
      draw: opts.draw ?? (bot.human && (bot.human.drawLeft ?? 0) > 0
        ? 1 - (bot.human.drawLeft ?? 0) / Math.max(0.08, bot.weapon?.drawTime ?? 0.2) : -1),
      kick: opts.kick ?? recoilKick(this.time - (bot.kickAt ?? -10), bot.kickStrength ?? 0.8),
      recoil: opts.recoil,
      weaponReach: bot.weapon ? WEAPON_MODEL_SPECS[bot.weapon.id].foregrip.z - WEAPON_MODEL_SPECS[bot.weapon.id].grip.z : 0.28,
    });
    const crouch = bot.stanceBlend.crouch;
    const prone = bot.stanceBlend.prone;
    // v36: punho da arma PRESA na mão direita real do bot.
    const spec = bot.weapon ? WEAPON_MODEL_SPECS[bot.weapon.id] : null;
    const grip = spec?.grip ?? { x: 0, y: 0, z: 0 };
    const pitch = (opts.pitch ?? bot.human?.pitch ?? 0)
      + (bot.human && bot.human.reloadLeft > 0 ? 0.34 : 0);
    bot.weaponMesh.rotation.set(pitch, 0, bot.human && bot.human.reloadLeft > 0 ? 0.14 : 0);
    const hand = bot.figure?.handAnchor('R') ?? null;
    if (hand) {
      const off = new THREE.Vector3(grip.x, grip.y, grip.z)
        .applyEuler(bot.weaponMesh.rotation);
      // figura pode estar girada/deitada dentro do grupo do bot
      bot.figure!.group.updateMatrixWorld(true);
      const worldHand = bot.figure!.group.localToWorld(hand.clone());
      const localHand = bot.group.worldToLocal(worldHand);
      bot.weaponMesh.position.copy(localHand).sub(off);
    } else {
      bot.weaponMesh.position.set(-0.2 - grip.x, 1.34 - grip.y - crouch * 0.3 - prone * 0.72, 0.34 - grip.z + prone * 0.24);
    }
  }

  /** v36: arma FIXADA na mão direita real; esquerda apoia pelo alcance. */
  private updatePlayerWeaponTransform(
    speedMps: number, turnRate: number, t: number,
  ): void {
    void speedMps; void t;
    const slot = this.slots[this.activeSlot];
    const spec = slot ? WEAPON_MODEL_SPECS[slot.id] : null;
    const grip = spec?.grip ?? { x: 0, y: 0, z: 0 };
    const reloadP = this.reloadLeft > 0 && slot
      ? 1 - this.reloadLeft / Math.max(0.1, WEAPONS[slot.id].reloadTime) : -1;
    const rw = reloadP >= 0 ? reloadWeights(reloadP) : null;
    const dw = this.drawLeft > 0
      ? drawWeights(1 - this.drawLeft / Math.max(0.08, this.drawTotal)) : null;
    const kick = recoilKick(this.time - this.kickAt, this.kickStrength);
    this.weaponSway = damp(this.weaponSway, Math.max(-1, Math.min(1, turnRate * 0.22)), 8, 1 / 60);
    this.playerWeapon.rotation.set(
      this.pitch - this.recoil * 1.35 - kick * 0.085
        + (rw ? rw.tilt * 0.34 : 0) + (dw ? dw.tilt * 0.5 : 0)
        - this.stanceBlend.prone * 0.06,
      -this.weaponSway * 0.055 + this.recoilYaw * 1.4,
      this.weaponSway * 0.035 + (rw ? rw.tilt * 0.24 : 0)
        + (dw ? dw.tilt * 0.42 : 0) + this.recoilRoll * kick,
    );
    const hand = this.host.hero.handAnchor('R');
    if (hand) {
      // mão no espaço do herói -> espaço do playerGroup (herói pode
      // estar deitado/deslocado dentro do grupo)
      this.host.hero.group.updateMatrixWorld(true);
      const worldHand = this.host.hero.group.localToWorld(hand.clone());
      const localHand = this.playerGroup.worldToLocal(worldHand);
      const off = new THREE.Vector3(grip.x, grip.y, grip.z)
        .applyEuler(this.playerWeapon.rotation);
      this.playerWeapon.position.copy(localHand).sub(off);
      // arma recua p/ o ombro no tiro, desce no saque/recarga e
      // atrasa de leve na virada (sway) sem sair da mão direita
      this.playerWeapon.position.z -= kick * 0.04 + (dw ? (1 - dw.raise) * 0.1 : 0);
      this.playerWeapon.position.y -= (dw ? (1 - dw.raise) * 0.16 : 0)
        + (rw ? rw.tilt * 0.05 : 0);
      this.playerWeapon.position.x -= this.weaponSway * 0.018;
    } else {
      this.playerWeapon.position.set(-0.2 - grip.x, 1.34 - grip.y, 0.34 - grip.z);
    }
  }

  private makeNameSprite(bot: Bot): THREE.Sprite | null {
    if (typeof document === 'undefined') return null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 72;
      const tex = new THREE.CanvasTexture(canvas);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
      sprite.scale.set(3.4, 0.96, 1);
      sprite.position.y = 2.25;
      sprite.userData.canvas = canvas;
      bot.group.add(sprite);
      this.drawNameSprite(bot, sprite);
      return sprite;
    } catch {
      return null;
    }
  }

  /** Tiros recentes p/ minimapa, podando os velhos (não cresce a partida toda). */
  private prunedRecentShots(): Array<{ x: number; z: number; t: number; enemy?: boolean }> {
    let cut = 0;
    while (cut < this.recentShots.length && this.time - this.recentShots[cut].t >= 3.5) cut++;
    if (cut > 0) this.recentShots.splice(0, cut);
    return this.recentShots.filter((s) => s.enemy
      && Math.hypot(s.x - this.playerPos.x, s.z - this.playerPos.z) <= 150);
  }

  private drawNameSprite(bot: Bot, sprite: THREE.Sprite): void {
    const key = `${bot.name}|${Math.round(bot.hp)}|${bot.team}|${bot.zombie ?? ''}`;
    if (sprite.userData.drawKey === key) return;
    sprite.userData.drawKey = key;
    const canvas = sprite.userData.canvas as HTMLCanvasElement | undefined;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, 256, 72);
    ctx.font = '900 27px Arial';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,.9)';
    ctx.shadowBlur = 6;
    ctx.fillStyle = bot.team === 'ally' ? '#4ade80' : bot.zombie ? '#a3e635' : '#ffffff';
    ctx.fillText(bot.name, 128, 30);
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(0,0,0,.65)';
    ctx.fillRect(48, 42, 160, 13);
    ctx.fillStyle = bot.hp > 80 ? '#4ade80' : bot.hp > 35 ? '#facc15' : '#ef4444';
    ctx.fillRect(50, 44, 156 * clamp(bot.hp / Math.max(200, bot.zombieMaxHp ?? 200), 0, 1), 9);
    const tex = (sprite.material as THREE.SpriteMaterial).map;
    if (tex) tex.needsUpdate = true;
  }


  /* ================= v32: pré-jogo na cabine + voo externo ================= */
  private cabinLocal(x: number, y: number, z: number): THREE.Vector3 {
    this.cabin.group.updateMatrixWorld(true);
    return this.cabin.group.localToWorld(new THREE.Vector3(x, y, z));
  }
  /** Passageiros visíveis esperando na cabine (sentados + corredor). */
  private seatCabinPassengers(): void {
    const seats = this.cabin.seats;
    this.bots.forEach((bot, i) => {
      const seat = seats[i];
      if (seat) {
        bot.pos.copy(this.cabinLocal(seat.x, 0.28, seat.z));
      } else {
        // resto em pé no corredor/fundo, esperando a rampa abrir
        const k = i - seats.length;
        bot.pos.copy(this.cabinLocal((k % 2 === 0 ? -0.55 : 0.55), 0, -4 - Math.floor(k / 2) * 1.35));
      }
      bot.yaw = this.plane.rotation.y;
      bot.group.position.copy(bot.pos);
      bot.group.rotation.set(0, bot.yaw, 0);
      bot.group.visible = true;
      if (bot.nameSprite) bot.nameSprite.visible = true;
      bot.chute.visible = false;
    });
    // jogador em pé no corredor, de frente p/ a cabine de comando
    this.playerPos.copy(this.cabinLocal(0, 0, 6.2));
    this.facing = this.plane.rotation.y;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.host.hero.group.visible = true;
    this.playerWeapon.visible = false;
  }
  readyCount(): number {
    const elapsed = 25 - this.prepLeft;
    let n = this.playerReady ? 1 : 0;
    for (const bot of this.bots) {
      if (bot.human) { if (bot.human.prepReady) n++; }
      else if (elapsed >= (bot.readyAt ?? 20)) n++;
    }
    return Math.min(TOTAL_PLAYERS, n);
  }
  /** Botão PRONTO do pré-jogo: todos prontos = decola em 3s. */
  markReady(): void {
    if (this.netRole === 'guest') {
      this.playerReady = true;
      this.pendingActions.push('ready-prep');
      this.emitSnapshot();
      return;
    }
    if (this.phase !== 'prep' || this.playerReady) return;
    this.playerReady = true;
    this.host.sfx('pickup');
    if (this.readyCount() >= TOTAL_PLAYERS) this.prepLeft = Math.min(this.prepLeft, 3);
    this.emitSnapshot();
  }
  get isPlayerReady(): boolean { return this.playerReady; }
  /** Fim da contagem: sai da cabine, avião voando sobre o mapa. */
  startFlight(): void {
    if (this.phase !== 'prep') return;
    this.phase = 'plane';
    this.prepLeft = 0;
    this.cabin.group.visible = false;
    this.plane.visible = true;
    this.host.hero.group.visible = false;
    this.playerWeapon.visible = true;
    for (const bot of this.bots) {
      bot.group.visible = false;
      if (bot.nameSprite) bot.nameSprite.visible = false;
      bot.pos.copy(this.planePos);
    }
    this.playerPos.copy(this.planePos);
    this.host.sfx('plane-engine', true);
    this.banner('✈️ O avião decolou!', 'Arraste para olhar ao redor · escolha onde cair e toque em PULAR');
    this.emitSnapshot();
  }
  private planeInfo(): MatchSnapshot['plane'] {
    if (this.gameMode !== 'br') return null;
    const onboardBots = this.bots.filter((b) => b.alive && b.state === 'plane').length;
    const playerOnboard = this.phase === 'prep' || this.phase === 'plane' ? 1 : 0;
    const jumpers = this.bots
      .filter((b) => b.alive && (b.state === 'falling' || b.state === 'chute'))
      .map((b) => ({ x: b.pos.x, z: b.pos.z, state: b.state }));
    return {
      onboard: onboardBots + playerOnboard,
      jumped: TOTAL_PLAYERS - onboardBots - playerOnboard,
      ready: this.readyCount(),
      playerReady: this.playerReady,
      route: clamp(this.planeT, 0, 1),
      altitude: Math.round(this.planePos.y),
      speedKmh: Math.round(58 * 3.6),
      x: this.planePos.x, z: this.planePos.z,
      dirX: this.planeDir.x, dirZ: this.planeDir.z,
      jumpers,
    };
  }
  /** Câmera dentro da cabine no pré-jogo: arrastar olha p/ todos os lados. */
  private updateCabinCamera(t: number): void {
    const eye = this.cabinLocal(0, 2.05, 9.6);
    eye.y += Math.sin(t * 1.7) * 0.03; // balanço leve da espera
    this.host.camera.position.copy(eye);
    const yaw = this.plane.rotation.y + this.cabinLook.yaw;
    const dir = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(this.cabinLook.pitch),
      Math.sin(this.cabinLook.pitch),
      Math.cos(yaw) * Math.cos(this.cabinLook.pitch),
    );
    this.host.camera.lookAt(eye.clone().add(dir.multiplyScalar(10)));
    this.host.hero.update(t, 0, 0, false, { seated: true, seatedLean: 0.08, speedMps: 0 });
    this.bots.forEach((bot, i) => {
      this.poseBot(bot, t + i * 0.37, 0, 0, false, {
        seated: i < this.cabin.seats.length, seatedLean: 0.08, speedMps: 0,
      });
    });
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
  }
  /** Câmera fora do avião: órbita livre ao redor, mapa embaixo. */
  private updatePlaneCamera(dt: number): void {
    const camPos = planeCameraPosition(this.planePos, this.planeLook, 46);
    this.host.camera.position.lerp(camPos, Math.min(1, dt * 7));
    this.host.camera.lookAt(this.planePos.x, this.planePos.y - 1.5, this.planePos.z);
  }

  private spawnBots(count = TOTAL_PLAYERS - 1, allyCount = this.mode === 'duo' ? 1 : this.mode === 'squad' ? 3 : 0): void {
    const names = [...BOT_NAMES].sort(() => this.rng() - 0.5);
    for (let i = 0; i < count; i++) {
      const team: Bot['team'] = i < allyCount ? 'ally' : 'enemy';
      // Contra Squad: azul = seu time, vermelho = rival
      const fig = this.buildBotFigure(
        this.gameMode === 'cs' ? (team === 'ally' ? 1 : 0) : i + (team === 'ally' ? 2 : 0));
      const chuteRig = buildRealParachute(BOT_COLORS[i % BOT_COLORS.length], false);
      const chute = chuteRig.group;
      fig.group.add(chute);
      fig.group.visible = false;
      this.root.add(fig.group);
      const poi = POIS[Math.floor(this.rng() * POIS.length)];
      const bot: Bot = {
        name: names[i],
        team,
        pos: this.planePos.clone(),
        yaw: this.rng() * Math.PI * 2,
        hp: 200, shield: 0, alive: true, state: 'plane',
        target: new THREE.Vector3(poi.x + (this.rng() - 0.5) * 70, 0, poi.z + (this.rng() - 0.5) * 70),
        weapon: this.gameMode === 'br' ? WEAPONS[STARTING_WEAPON_ID] : null,
        skill: 0.75 + this.rng() * 0.6 + (team === 'enemy' ? this.difficulty.skillBonus : this.difficulty.skillBonus * 0.5),
        ...fig,
        chute, chuteRig, chuteOpen: 0,
        readyAt: team === 'ally' ? 2 + i * 2 : 3 + this.rng() * 19,
        nameSprite: null,
        jumpAt: team === 'ally' ? 0.32 + i * 0.05 : 0.06 + this.rng() * 0.86,
        landTime: -1,
        think: this.rng() * 0.4,
        fireCd: 0, burst: 0, reaction: 0,
        strafeDir: this.rng() > 0.5 ? 1 : -1,
        strafeTimer: 0,
        zonePoint: new THREE.Vector3(poi.x, 0, poi.z),
        combatBot: null, combatPlayer: false,
        healTimer: 0, vy: 0, grenades: this.rng() > 0.55 ? 1 : 0, grenadeCd: 6 + this.rng() * 14,
        csCoins: CS_START_COINS, csKills: 0, csDeaths: 0, csShield: 0,
        walls: 0, wallCd: 0, csWaypoint: new THREE.Vector3(205, 0, 112),
        weaponSkin: 'padrao',
        hasPulse: this.rng() < 0.25, pulseCd: 18 + this.rng() * 30,
        netId: `b${this.netBotCounter++}`,
      };
      if (bot.weapon) bot.weaponMesh.add(buildWeaponMesh(bot.weapon, bot.weaponSkin));
      bot.nameSprite = this.makeNameSprite(bot);
      this.bots.push(bot);
      this.attachBotFigure(bot);
    }
  }

  private lootMesh(kind: LootKind, weapon?: WeaponId): THREE.Group {
    const g = new THREE.Group();
    if (kind === 'weapon' && weapon) {
      const wm = buildWeaponMesh(WEAPONS[weapon]);
      wm.rotation.y = this.rng() * Math.PI * 2;
      wm.position.y = 0.32;
      g.add(wm);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.045, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1;
      g.add(ring);
    } else if (kind === 'crate') {
      g.add(boxMesh(0.95, 0.62, 0.95, mat(0x365314, 0.7), 0, 0.32, 0));
      g.add(boxMesh(1.0, 0.14, 1.0, mat(0xfacc15, 0.5), 0, 0.68, 0));
    } else {
      const colors: Record<string, number> = {
        ammo: 0xd97706, medkit: 0xf8fafc, vest: 0x2563eb, coins: 0xfacc15,
        grenade: 0x365314, wall: 0x7dd3fc, scope2: 0x155e75, scope4: 0x0e7490, scope8: 0x164e63,
        helmet1: 0x6b7c5e, helmet2: 0x4b5d3a, helmet3: 0x2f353b,
        vest1: 0x5b6b4a, vest2: 0x44513a, vest3: 0x2e3438,
      };
      g.add(boxMesh(0.52, 0.36, 0.52, mat(colors[kind] ?? 0x94a3b8, 0.55), 0, 0.24, 0));
      if (kind === 'medkit') {
        g.add(boxMesh(0.34, 0.1, 0.12, mat(0xdc2626, 0.5), 0, 0.44, 0));
        g.add(boxMesh(0.12, 0.1, 0.34, mat(0xdc2626, 0.5), 0, 0.44, 0));
      }
      if (kind === 'grenade') {
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), mat(0x3f6212, 0.45));
        ball.position.y = 0.55;
        ball.castShadow = true;
        g.add(ball);
        g.add(boxMesh(0.1, 0.16, 0.1, mat(0xfacc15, 0.4), 0, 0.82, 0));
      }
      if (kind === 'wall') {
        const ice = new THREE.Mesh(
          new THREE.BoxGeometry(0.62, 0.62, 0.16),
          new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.85, emissive: 0x0369a1, emissiveIntensity: 0.5 }),
        );
        ice.position.y = 0.55;
        g.add(ice);
      }
      if (kind.startsWith('helmet')) {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.34, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
          mat(colors[kind] ?? 0x4b5d3a, 0.5));
        dome.scale.set(0.94, 1.02, 1.08);
        dome.position.y = 0.48;
        dome.castShadow = true;
        g.add(dome);
        g.add(boxMesh(0.42, 0.07, 0.2, mat(0x111827, 0.6), 0, 0.46, 0.3)); // aba
      }
      if (kind.startsWith('vest')) {
        const lv = vestLevelOfKind(kind);
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.4, 0.62, 18, 1, false, -0.9, 1.8),
          mat(colors[kind] ?? 0x44513a, 0.6));
        body.scale.z = 0.72; body.position.y = 0.52; body.castShadow = true;
        g.add(body);
        g.add(boxMesh(0.5, 0.16, 0.1, mat(0x1f2937, 0.6), 0, 0.34, 0.26));
        if (lv >= 2) g.add(boxMesh(0.2, 0.22, 0.1, mat(colors[kind], 0.55), -0.16, 0.42, 0.3));
        if (lv >= 3) g.add(boxMesh(0.2, 0.22, 0.1, mat(colors[kind], 0.55), 0.16, 0.42, 0.3));
      }
      if (kind === 'coins') {
        const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 18), mat(0xfacc15, 0.3));
        coin.rotation.x = Math.PI / 2.4;
        coin.position.y = 0.55;
        g.add(coin);
      }
    }
    return g;
  }

  private addLoot(kind: LootKind, x: number, z: number, weapon?: WeaponId, amount = 0, airdrop = false): LootItem {
    const groundY = Math.max(getTerrainHeight(x, z), 0.15);
    const group = this.lootMesh(kind, weapon);
    group.position.set(x, groundY, z);
    this.root.add(group);
    const item: LootItem = {
      kind, weapon, amount,
      pos: new THREE.Vector3(x, groundY, z),
      group, taken: false, airdrop,
    };
    this.loot.push(item);
    return item;
  }

  private spawnLoot(): void {
    // Loot concentrado nos locais nomeados (dentro/perto das casas) + espalhado.
    for (const poi of POIS) {
      const count = poi.category === 'urban' || poi.category === 'village' ? 16 : 12;
      for (let i = 0; i < count; i++) {
        const a = this.rng() * Math.PI * 2;
        const r = 4 + this.rng() * 42;
        const x = poi.x + Math.cos(a) * r;
        const z = poi.z + Math.sin(a) * r;
        if (getTerrainHeight(x, z) < 0.4) continue;
        const kind = rollLootKind(this.rng);
        this.addLoot(kind, x, z, kind === 'weapon' ? rollWeapon(this.rng) : undefined,
          kind === 'coins' ? 30 + Math.floor(this.rng() * 70) : 0);
      }
      // garante arma perto de cada local de pouso
      this.addLoot('weapon', poi.x + (this.rng() - 0.5) * 14, poi.z + (this.rng() - 0.5) * 14,
        rollWeapon(this.rng, 0.08));
      this.addLoot('medkit', poi.x + (this.rng() - 0.5) * 18, poi.z + (this.rng() - 0.5) * 18);
      this.addLoot('grenade', poi.x + (this.rng() - 0.5) * 20, poi.z + (this.rng() - 0.5) * 20);
      this.addLoot('wall', poi.x + (this.rng() - 0.5) * 20, poi.z + (this.rng() - 0.5) * 20);
      this.addLoot(this.rng() > 0.75 ? 'helmet2' : 'helmet1',
        poi.x + (this.rng() - 0.5) * 18, poi.z + (this.rng() - 0.5) * 18);
      this.addLoot(this.rng() > 0.7 ? 'vest2' : 'vest1',
        poi.x + (this.rng() - 0.5) * 18, poi.z + (this.rng() - 0.5) * 18);
    }
    // v49: loot garantido dentro dos hangares enormes + torre/quartéis
    for (const hz of [-194, -118, -42]) {
      this.addLoot('weapon', -452, hz - 10, rollWeapon(this.rng, 0.22));
      this.addLoot('weapon', -452, hz + 10, rollWeapon(this.rng, 0.18));
      this.addLoot('vest3', -456, hz);
      this.addLoot('helmet3', -452, hz + 14);
      this.addLoot('medkit', -458, hz - 14);
      this.addLoot('grenade', -458, hz - 14);
      this.addLoot('wall', -454, hz + 15);
    }
    this.addLoot('weapon', -462, -222, rollWeapon(this.rng, 0.2));
    this.addLoot('coins', -416, -234, undefined, 120);
    this.addLoot('coins', -416, -2, undefined, 120);
    for (let i = 0; i < 70; i++) {
      const x = -560 + this.rng() * 1080; // loot espalhado da base aérea ao parque
      const z = 60 + (this.rng() - 0.5) * 760;
      if (getTerrainHeight(x, z) < 1) continue;
      const kind = rollLootKind(this.rng);
      this.addLoot(kind, x, z, kind === 'weapon' ? rollWeapon(this.rng) : undefined,
        kind === 'coins' ? 25 + Math.floor(this.rng() * 60) : 0);
    }
  }

  private buildAirdrop(): void {
    const group = new THREE.Group();
    group.add(boxMesh(1.7, 1.25, 1.7, mat(0xb91c1c, 0.55), 0, 0.65, 0));
    group.add(boxMesh(1.78, 0.22, 1.78, mat(0xfacc15, 0.45), 0, 1.38, 0));
    const chute = buildRealParachute(0xf59e0b, true).group;
    chute.scale.setScalar(1.7);
    chute.position.y = 0.6;
    group.add(chute);
    group.visible = false;
    this.root.add(group);
    this.airdrop = { pos: new THREE.Vector3(), group, chute, landed: false, spawned: false };
  }

  /* ================= Parte 3: veículos, tirolesa, lançador ================= */
  private colliders(): WorldColliders {
    const fromHost = this.host.colliders?.();
    const cols = fromHost ?? (this.collidersCache ??= buildWorldColliders());
    // veículo parado/movido é sólido para quem está a pé (menos o que dirige)
    if (this.vehicles.length) {
      syncDynamicVehicleColliders(cols, this.vehicles, this.driving?.def.id ?? null);
    }
    return cols;
  }

  private resetVehicles(): void {
    this.vehicles = createVehicleStates(VEHICLES);
    // A lancha do canal nasce dentro do colisor do porto no mapa;
    // reposiciona em água aberta logo ao sul para poder navegar.
    const canalBoat = this.vehicles.find((v) => v.def.id === 'boat-sentosa');
    if (canalBoat) {
      canalBoat.x = -230;
      canalBoat.z = 250;
      canalBoat.y = WATER_LEVEL + 0.15;
    }
    const visuals = this.host.vehicleVisuals?.();
    if (visuals) {
      for (const v of this.vehicles) {
        visuals.setDestroyed(v.def.id, false);
        visuals.updateVisual(v);
      }
    }
  }

  /** Colisão sólida completa (paredes, móveis, troncos, pedras, veículos). */
  private collideSolid(pos: { x: number; y: number; z: number }): void {
    this.colliders(); // sincroniza veículos na posição atual
    this.host.collideWalls(pos);
  }

  /** v36: deslocamento varrido em subpassos (canto não atravessa). */
  private moveSolid(
    pos: THREE.Vector3, dx: number, dz: number,
    b: { minX: number; maxX: number; minZ: number; maxZ: number },
  ): void {
    const cols = this.colliders();
    const sc = pos === this.playerPos && !this.swimming
      ? stanceCollider(this.stance) : { radius: 0.42, height: 1.7 };
    moveWithWorldCollision(pos, dx, dz, cols, sc.radius, sc.height);
    pos.x = clamp(pos.x, b.minX, b.maxX);
    pos.z = clamp(pos.z, b.minZ, b.maxZ);
    this.collideIce(pos);
  }

  /** v36: câmera não entra em parede/laje/teto (casa não fica preta). */
  private clearCameraPos(target: THREE.Vector3, desired: THREE.Vector3): THREE.Vector3 {
    const frac = cameraClearFraction(target, desired, this.colliders());
    if (frac >= 1) return desired;
    const k = Math.max(0.16, frac * 0.86);
    return target.clone().lerp(desired, k);
  }

  get isDriving(): boolean { return this.driving !== null; }
  get isZiplining(): boolean { return this.ziplineRide !== null; }
  get isLauncherAiming(): boolean { return this.launcherAimPad !== null; }
  get isAutoSprinting(): boolean { return this.autoSprint; }

  /** v59: assentos ocupados/livres (motorista, jogador, convidados, bots). */
  private takenSeats(v: VehicleState): Set<number> {
    const taken = new Set<number>();
    if (v.occupied) taken.add(0);
    if (this.passengerVehicle === v) taken.add(this.passengerSeat);
    for (const b of this.bots) {
      if (b.seatVehicle === v) taken.add(b.seatIndex ?? 1);
      if (b.human?.passengerVehicle === v) taken.add(b.human.passengerSeat ?? 1);
    }
    return taken;
  }
  private freeSeat(v: VehicleState): number {
    const taken = this.takenSeats(v);
    for (let i = 1; i < vehicleSeatCount(v.def.kind); i++) {
      if (!taken.has(i)) return i;
    }
    return -1;
  }
  private vehicleEnterable(v: VehicleState): boolean {
    return !v.destroyed && !v.sunkInWater && (!v.occupied || this.freeSeat(v) > 0);
  }
  /** Bots aliados sentam nos lugares livres quando o jogador para. */
  private boardAllyBots(v: VehicleState, t: number): void {
    if (Math.abs(v.speed) > 2.5) return;
    for (const bot of this.bots) {
      if (!bot.alive || bot.team !== 'ally' || bot.human || bot.downed) continue;
      if (bot.seatVehicle === v) continue;
      if (bot.pos.distanceTo(new THREE.Vector3(v.x, v.y, v.z)) > 16) continue;
      const seat = this.freeSeat(v);
      if (seat < 0) break;
      bot.seatVehicle = v; bot.seatIndex = seat;
      this.toast(`🪑 ${bot.name} sentou no lugar ${seat + 1}`);
    }
    this.poseSeatedBots(v, t);
  }
  private poseSeatedBots(v: VehicleState, t: number): void {
    for (const bot of this.bots) {
      if (bot.seatVehicle !== v || !bot.alive) continue;
      const w = vehicleSeatWorld(v, bot.seatIndex ?? 1);
      bot.pos.set(w.x, w.y + 1.02, w.z);
      bot.yaw = v.yaw;
      bot.group.position.set(w.x, w.y, w.z);
      bot.group.rotation.set(0.06, v.yaw, 0);
      bot.weaponMesh.visible = false;
      this.poseBot(bot, t, 0, 0, false, {
        seated: true, seatedLean: vehicleSeatFit(v.def.kind).lean, speedMps: 0,
      });
    }
  }
  private releaseSeatedBots(v: VehicleState): void {
    for (const bot of this.bots) {
      if (bot.seatVehicle !== v) continue;
      bot.seatVehicle = null;
      bot.weaponMesh.visible = true;
      const exit = findSafeVehicleExitPoint(v, this.colliders());
      bot.pos.set(exit.x + (bot.seatIndex ?? 1) * 0.8, Math.max(exit.y, 0.15), exit.z);
      bot.group.position.copy(bot.pos);
      bot.group.rotation.set(0, bot.yaw, 0);
    }
  }

  /** Ação contextual perto do jogador (veículo/tirolesa/lançador/sair). */
  contextAction(): MatchSnapshot['context'] {
    if (this.gameMode !== 'br') return null;
    if (this.phase !== 'ground' || this.hp <= 0) return null;
    if (this.launcherAimPad) {
      const info = this.launcherAimInfo();
      return { kind: 'launcherLaunch', label: `🚀 LANÇAR · ${Math.round(info.distance)}m` };
    }
    if (this.driving) {
      if ((this.driving.def.kind === 'helicopter' || this.driving.def.kind === 'fighter') && !canExitHelicopter(this.driving, this.colliders())) {
        return { kind: 'exit', label: '🪂 Pular de paraquedas' };
      }
      return { kind: 'exit', label: `🚪 Sair do ${this.driving.def.name}` };
    }
    if (this.passengerVehicle) {
      return { kind: 'exit', label: `🚪 Descer do ${this.passengerVehicle.def.name} (lugar ${this.passengerSeat + 1})` };
    }
    if (this.ziplineRide || this.launchVel) return null;
    const p = this.playerPos;
    const nearVeh = findNearbyVehicle(p.x, p.y, p.z, 4.4,
      this.vehicles.filter((v) => this.vehicleEnterable(v)));
    if (nearVeh) {
      const icon = nearVeh.vehicle.def.kind === 'fighter' ? '✈️' : nearVeh.vehicle.def.kind === 'helicopter' ? '🚁'
        : nearVeh.vehicle.def.kind === 'boat' ? '🚤' : nearVeh.vehicle.def.kind === 'moto' ? '🏍️' : '🚗';
      const verb = nearVeh.vehicle.occupied ? 'Entrar de passageiro'
        : (nearVeh.vehicle.def.kind === 'helicopter' || nearVeh.vehicle.def.kind === 'fighter') ? 'Pilotar' : 'Entrar';
      return { kind: 'vehicle', label: `${icon} ${verb}: ${nearVeh.vehicle.def.name}` };
    }
    const nearZip = findNearbyZipline(p.x, p.y, p.z, 5.2);
    if (nearZip) return { kind: 'zipline', label: `🛝 Usar tirolesa → ${nearZip.direction === 'forward' ? nearZip.zip.toLabel : nearZip.zip.fromLabel}` };
    const nearPad = findNearbyLaunchPad(p.x, p.y, p.z, 4.6);
    if (nearPad) return { kind: 'launcher', label: '🚀 Subir no lançador e apontar' };
    return null;
  }

  interact(): void {
    if (this.gameMode !== 'br') return;
    if (this.paused || this.phase !== 'ground') return;
    if (this.netRole === 'guest') {
      // v46: convidado também sobe/aponta localmente; o anfitrião
      // confirma montar, lançar e cancelar (nunca lança ao encostar).
      if (this.launcherAimPad) {
        const vel = this.launcherAimInfo().velocity;
        this.clearLauncherAimVisuals();
        this.launcherAimPad = null;
        this.launchVel = vel;
        this.noFallDamage = true;
        this.grounded = false;
        this.pendingActions.push('interact');
        this.banner('🚀 Lançado!', 'Controle o voo com o joystick · pouso sem dano');
        this.emitSnapshot();
        return;
      }
      const nearPadGuest = findNearbyLaunchPad(
        this.playerPos.x, this.playerPos.y, this.playerPos.z, 4.6);
      const mirrorPrompt = this.mirrorState?.self.prompt;
      if (nearPadGuest && !this.launchVel
        && (typeof mirrorPrompt !== 'string'
          || mirrorPrompt.startsWith('🚀') || mirrorPrompt.startsWith('✋'))) {
        this.mountLauncher(nearPadGuest.pad);
        this.pendingActions.push('interact');
        return;
      }
      this.pendingActions.push('interact');
      return;
    }
    if (this.driving || this.passengerVehicle) { this.exitVehicle(); return; }
    if (this.launcherAimPad) { this.launchFromLauncher(); return; }
    if (this.ziplineRide || this.launchVel) return;
    const p = this.playerPos;
    const nearVeh = findNearbyVehicle(p.x, p.y, p.z, 4.4,
      this.vehicles.filter((v) => this.vehicleEnterable(v)));
    if (nearVeh) { this.enterVehicle(nearVeh.vehicle); return; }
    const nearZip = findNearbyZipline(p.x, p.y, p.z, 5.2);
    if (nearZip) { this.startZipline(nearZip.zip, nearZip.direction === 'reverse'); return; }
    const nearPad = findNearbyLaunchPad(p.x, p.y, p.z, 4.6);
    if (nearPad) this.mountLauncher(nearPad.pad);
  }

  enterVehicle(v: VehicleState): void {
    if (v.destroyed || v.sunkInWater) return;
    if (v.occupied) {
      // v59: entra de passageiro no lugar livre (caçamba inclusive)
      const seat = this.freeSeat(v);
      if (seat < 0) { this.toast('🚗 Veículo lotado'); return; }
      this.passengerVehicle = v; this.passengerSeat = seat;
      this.scoped = false; this.firing = false; this.stance = 'stand';
      this.toast(`🪑 Passageiro no lugar ${seat + 1} do ${v.def.name} · Sair p/ descer`);
      this.emitSnapshot();
      return;
    }
    this.cancelAutoSprint();
    this.driving = v;
    v.occupied = true;
    v.seatIndex = 0;
    this.scoped = false;
    this.firing = false;
    this.stance = 'stand';
    this.yaw = v.yaw + Math.PI;
    this.stats.vehicleUses += 1;
    // Parte 5: aplica a pintura equipada enquanto dirige
    const paint = vehicleSkinById(this.vehicleSkinId);
    if (paint.id !== 'padrao') {
      this.host.paintVehicle?.(v.def.id, {
        body: paint.body, emissive: paint.emissive, emissiveIntensity: paint.emissiveIntensity,
      });
    }
    if (v.def.kind === 'helicopter') this.host.sfx('heli-rotor', true);
    else this.host.sfx('tone', 'engine');
    this.toast(v.def.kind === 'fighter'
      ? '✈️ Caça Águia: joystick p/ frente acelera na pista · segure SUBIR p/ decolar · arraste p/ virar · botão de atirar = canhão · DESCER p/ pousar'
      : v.def.kind === 'helicopter'
      ? '🚁 Rotor ligando: segure SUBIR p/ decolar · joystick frente/lados · arraste p/ girar · DESCER p/ pousar'
      : v.def.kind === 'boat'
        ? `🚤 ${v.def.name}: joystick acelera/vira · botão Sair para descer`
        : `🚗 ${v.def.name}: joystick acelera, freia e vira · botão Sair para descer`);
    this.emitSnapshot();
  }

  exitVehicle(): void {
    if (this.passengerVehicle) {
      const pv = this.passengerVehicle;
      this.passengerVehicle = null;
      const exit = findSafeVehicleExitPoint(pv, this.colliders());
      this.playerPos.set(exit.x, Math.max(this.host.supportHeight(exit.x, exit.y + 1, exit.z), 0.15), exit.z);
      this.playerWeapon.visible = true;
      this.grounded = true; this.vy = 0;
      this.emitSnapshot();
      return;
    }
    const v = this.driving;
    if (!v) return;
    this.releaseSeatedBots(v);
    this.host.paintVehicle?.(v.def.id, null); // restaura a cor original
    v.occupied = false;
    this.driving = null;
    this.heliVert = 0;
    if ((v.def.kind === 'helicopter' || v.def.kind === 'fighter')) this.host.sfx('heli-rotor', false);
    const hero = this.host.hero;
    hero.group.rotation.x = 0;
    hero.group.position.set(0, 0, 0);
    hero.group.scale.set(1, 1, 1);
    this.playerWeapon.visible = true;
    // v33: no ar, sair do helicóptero é pular de paraquedas (como no
    // script original); pousado, desce ao lado normalmente.
    if ((v.def.kind === 'helicopter' || v.def.kind === 'fighter') && !canExitHelicopter(v, this.colliders())) {
      const sideX = Math.cos(v.yaw); const sideZ = -Math.sin(v.yaw);
      this.playerPos.set(v.x + sideX * 3.4, v.y + 0.4, v.z + sideZ * 3.4);
      this.fallVel.set(v.vx + sideX * 5, Math.min(0, v.vy), v.vz + sideZ * 5);
      this.phase = 'falling';
      this.chuteOpen = 0;
      this.playerChute.visible = false;
      this.grounded = false;
      this.noFallDamage = true;
      this.host.sfx('tone', 'jump');
      this.banner('🪂 Você pulou do helicóptero!', 'O paraquedas abre sozinho · joystick mira o pouso');
      this.emitSnapshot();
      return;
    }
    const exit = findSafeVehicleExitPoint(v, this.colliders());
    this.playerPos.set(exit.x, Math.max(exit.y, 0.15), exit.z);
    this.playerPos.y = Math.max(this.host.supportHeight(exit.x, exit.y + 1, exit.z), 0.15);
    this.vy = 0;
    this.playerVel.x = 0; this.playerVel.z = 0;
    this.grounded = true;
    this.emitSnapshot();
  }

  startZipline(zip: ZiplineDef, reverse: boolean): void {
    this.ziplineRide = { zip, reverse, t: 0, length: Math.max(10, getZiplineLength(zip)) };
    this.scoped = false;
    this.firing = false;
    this.stats.ziplineUses += 1;
    this.host.sfx('tone', 'zip');
    this.toast('🛝 Na tirolesa! Toque em ⬆ pular para soltar no meio');
    this.emitSnapshot();
  }

  releaseZipline(withJump: boolean): void {
    const ride = this.ziplineRide;
    if (!ride) return;
    const a = sampleZiplinePoint(ride.zip, ride.t, ride.reverse);
    const b = sampleZiplinePoint(ride.zip, Math.min(1, ride.t + 0.03), ride.reverse);
    const dir = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    this.launchVel = dir.multiplyScalar(ride.zip.speed * 0.55);
    this.launchVel.y = withJump ? 3.5 : -0.5;
    this.noFallDamage = true;
    this.ziplineRide = null;
    this.emitSnapshot();
  }

  /** v46: sobe no lançador e fica apontando; NÃO lança sozinho. */
  mountLauncher(pad: LaunchPadDef): void {
    if (this.phase !== 'ground' || this.driving || this.ziplineRide || this.launchVel) return;
    this.cancelAutoSprint();
    this.launcherAimPad = pad;
    this.launcherAimSince = this.time;
    this.firing = false;
    this.scoped = false;
    this.stance = 'stand';
    this.swimming = false;
    this.underwater = false;
    this.playerVel.x = 0;
    this.playerVel.z = 0;
    this.vy = 0;
    this.grounded = true;
    // Em cima da plataforma/cradle, olhando inicialmente p/ o destino
    // sugerido do lançador; daí o jogador gira a câmera p/ onde quiser.
    this.playerPos.set(pad.x, pad.y + 1.18, pad.z);
    const dx = pad.targetX - pad.x;
    const dz = pad.targetZ - pad.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.facing = this.yaw + Math.PI;
    this.pitch = -0.08;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.refreshLauncherAimVisuals();
    this.host.sfx('click');
    this.banner('🚀 Em cima do lançador',
      'Arraste para apontar · veja a trajetória · toque em LANÇAR ou Cancelar');
    this.emitSnapshot();
  }

  /** Direção/ângulo atuais da mira sobre o lançador. */
  launcherAimInfo(): {
    angleDeg: number; velocity: THREE.Vector3;
    points: THREE.Vector3[]; landing: THREE.Vector3; distance: number;
  } {
    const pad = this.launcherAimPad;
    const origin = pad
      ? new THREE.Vector3(pad.x, pad.y + 1.18, pad.z)
      : this.playerPos.clone();
    // Olhar p/ cima (pitch negativo) levanta o ângulo; p/ baixo abaixa.
    const angleDeg = clamp(42 - this.pitch * 38, 20, 62);
    const angle = angleDeg * Math.PI / 180;
    const speed = 47;
    const dirX = -Math.sin(this.yaw);
    const dirZ = -Math.cos(this.yaw);
    const velocity = new THREE.Vector3(
      dirX * Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      dirZ * Math.cos(angle) * speed,
    );
    const points: THREE.Vector3[] = [];
    const pos = origin.clone();
    const vel = velocity.clone();
    const dt = 0.09;
    let landing = pos.clone();
    for (let i = 0; i < 72; i++) {
      points.push(pos.clone());
      vel.y -= 22 * dt;
      pos.addScaledVector(vel, dt);
      pos.x = clamp(pos.x, -630, 630);
      pos.z = clamp(pos.z, -630, 630);
      const support = Math.max(
        this.host.supportHeight(pos.x, pos.y, pos.z), 0.15);
      if (i > 4 && vel.y < 0 && pos.y <= support) {
        pos.y = support;
        points.push(pos.clone());
        landing = pos.clone();
        break;
      }
      landing = pos.clone();
    }
    return {
      angleDeg, velocity, points, landing,
      distance: Math.hypot(landing.x - origin.x, landing.z - origin.z),
    };
  }

  private clearLauncherAimVisuals(): void {
    if (this.launcherAimLine) {
      this.launcherAimLine.removeFromParent();
      this.launcherAimLine.geometry.dispose();
      (this.launcherAimLine.material as THREE.Material).dispose();
      this.launcherAimLine = null;
    }
    if (this.launcherAimMarker) {
      this.launcherAimMarker.removeFromParent();
      this.launcherAimMarker.geometry.dispose();
      (this.launcherAimMarker.material as THREE.Material).dispose();
      this.launcherAimMarker = null;
    }
  }

  /** Arco amarelo + anel no pouso previsto, atualizado com a câmera. */
  private refreshLauncherAimVisuals(): void {
    if (!this.launcherAimPad) { this.clearLauncherAimVisuals(); return; }
    const info = this.launcherAimInfo();
    // v58: a plataforma gira p/ o lado apontado e inclina com o ângulo
    this.host.launchPadVisuals?.()?.setPadAim(
      this.launcherAimPad.id, -Math.sin(this.yaw), -Math.cos(this.yaw), info.angleDeg);
    if (!this.launcherAimLine) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position',
        new THREE.BufferAttribute(new Float32Array(72 * 3), 3));
      this.launcherAimLine = new THREE.Line(geo, new THREE.LineDashedMaterial({
        color: 0xfacc15, transparent: true, opacity: 0.95,
        dashSize: 1.6, gapSize: 1.0, depthTest: false,
      }));
      this.launcherAimLine.renderOrder = 20;
      this.launcherAimLine.frustumCulled = false;
      this.root.add(this.launcherAimLine);
    }
    const attr = this.launcherAimLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = Math.min(72, info.points.length);
    for (let i = 0; i < count; i++) {
      attr.setXYZ(i, info.points[i].x, info.points[i].y + 0.15, info.points[i].z);
    }
    attr.needsUpdate = true;
    this.launcherAimLine.geometry.setDrawRange(0, count);
    this.launcherAimLine.computeLineDistances();
    if (!this.launcherAimMarker) {
      this.launcherAimMarker = new THREE.Mesh(
        new THREE.TorusGeometry(2.2, 0.14, 8, 36),
        new THREE.MeshBasicMaterial({
          color: 0xfacc15, transparent: true, opacity: 0.95, depthTest: false,
        }),
      );
      this.launcherAimMarker.rotation.x = Math.PI / 2;
      this.launcherAimMarker.renderOrder = 21;
      this.root.add(this.launcherAimMarker);
    }
    this.launcherAimMarker.position.set(
      info.landing.x, info.landing.y + 0.18, info.landing.z);
    const pulse = 1 + Math.sin(this.time * 5) * 0.07;
    this.launcherAimMarker.scale.set(pulse, pulse, 1);
  }

  /** Confirma o lançamento na direção apontada. */
  launchFromLauncher(): void {
    if (!this.launcherAimPad || this.phase !== 'ground') return;
    const info = this.launcherAimInfo();
    this.clearLauncherAimVisuals();
    this.launcherAimPad = null;
    this.launchVel = info.velocity;
    this.noFallDamage = true;
    this.grounded = false;
    this.firing = false;
    this.stats.launcherUses += 1;
    this.host.sfx('tone', 'launch');
    this.banner('🚀 Lançado!', 'Controle o voo com o joystick · pouso sem dano');
    this.emitSnapshot();
  }

  /** Desce do lançador sem voar. */
  cancelLauncherAim(): void {
    const pad = this.launcherAimPad;
    if (!pad) return;
    this.clearLauncherAimVisuals();
    this.launcherAimPad = null;
    if (this.netRole === 'guest') this.pendingActions.push('launcher-cancel');
    const sideX = Math.cos(this.yaw);
    const sideZ = -Math.sin(this.yaw);
    const x = pad.x + sideX * 3.4;
    const z = pad.z + sideZ * 3.4;
    this.playerPos.set(x, Math.max(
      this.host.supportHeight(x, pad.y + 2, z), 0.15), z);
    this.playerVel.x = 0;
    this.playerVel.z = 0;
    this.vy = 0;
    this.grounded = true;
    this.playerGroup.position.copy(this.playerPos);
    this.toast('🚀 Você desceu do lançador');
    this.emitSnapshot();
  }

  /** Compatibilidade: usar = subir e apontar, nunca lançar direto. */
  useLauncher(): void {
    const near = findNearbyLaunchPad(
      this.playerPos.x, this.playerPos.y, this.playerPos.z, 4.6);
    if (near) this.mountLauncher(near.pad);
  }

  /* ================= Parte 3: granada e Parede Tempestade ================= */
  throwGrenade(): void {
    if (this.netRole === 'guest') { this.setGrenadeAim(false); this.pendingActions.push('grenade'); return; }
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') return;
    if (this.phase !== 'ground' || this.paused || this.driving || this.ziplineRide || this.launcherAimPad) return;
    if (this.grenadeCd > 0) return;
    if (this.grenades <= 0) {
      this.toast(this.gameMode === 'zombies' ? 'Sem granadas — compre na estação de itens 💣' : 'Sem granadas — procure loot nas casas 💣');
      return;
    }
    this.grenades -= 1;
    this.host.hero.playAction('throw');
    this.grenadeCd = 0.7;
    this.stats.grenadesUsed += 1;
    this.setGrenadeAim(false);
    const origin = this.headPos().add(new THREE.Vector3(-Math.sin(this.yaw) * 0.6, 0.15, -Math.cos(this.yaw) * 0.6));
    const vel = this.aimDirection().multiplyScalar(25);
    vel.y += 8.5;
    this.spawnGrenade(origin, vel, 'player');
    this.host.sfx('tone', 'throw');
    this.emitSnapshot();
  }

  /** Mostra o arco de trajetória enquanto segura o botão da granada. */
  setGrenadeAim(on: boolean): void {
    if (this.arcLine) {
      this.arcLine.removeFromParent();
      this.arcLine.geometry.dispose();
      this.arcLine = null;
    }
    if (!on || this.grenades <= 0 || this.phase !== 'ground' || this.driving || this.launcherAimPad) return;
    const origin = this.headPos().add(new THREE.Vector3(-Math.sin(this.yaw) * 0.6, 0.15, -Math.cos(this.yaw) * 0.6));
    const vel = this.aimDirection().multiplyScalar(25);
    vel.y += 8.5;
    const pts: THREE.Vector3[] = [];
    const pos = origin.clone();
    const v = vel.clone();
    for (let i = 0; i < 34; i++) {
      pts.push(pos.clone());
      v.y -= 22 * 0.055;
      pos.addScaledVector(v, 0.055);
      if (pos.y < getTerrainHeight(pos.x, pos.z)) break;
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    this.arcLine = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.9 }));
    this.root.add(this.arcLine);
  }

  private spawnGrenade(origin: THREE.Vector3, vel: THREE.Vector3, owner: 'player' | Bot): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.5 }),
    );
    mesh.position.copy(origin);
    mesh.castShadow = true;
    this.root.add(mesh);
    this.projectiles.push({ pos: origin.clone(), vel: vel.clone(), fuse: 2.4, mesh, owner });
  }

  placeWall(): void {
    if (this.netRole === 'guest') { this.pendingActions.push('wall'); return; }
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') return;
    if (this.phase !== 'ground' || this.paused || this.driving || this.ziplineRide || this.launchVel || this.launcherAimPad) return;
    if (this.wallCd > 0) return;
    if (this.wallItems <= 0) {
      this.toast(this.gameMode === 'zombies' ? 'Sem parede de gel — compre na estação ou espere recarregar 🧊' : 'Sem parede de gel — ela recarrega sozinha, aguenta aí 🧊');
      return;
    }
    this.wallItems -= 1;
    this.wallCd = 0.6;
    this.stats.wallsPlaced += 1;
    this.placeWallAt(this.playerPos, this.yaw + Math.PI);
    this.host.sfx('tone', 'wall');
    this.toast('🧊 Parede de gel colocada!');
    this.emitSnapshot();
  }

  /** Coloca a parede 2,5m à frente de quem usa (jogador ou bot). */
  placeWallAt(from: THREE.Vector3, facingYaw: number): void {
    const fwd = new THREE.Vector3(Math.sin(facingYaw), 0, Math.cos(facingYaw));
    const pos = from.clone().addScaledVector(fwd, 2.5);
    pos.y = Math.max(this.host.supportHeight(pos.x, from.y + 1, pos.z), 0.1);
    const yaw = facingYaw;
    const group = new THREE.Group();
    const ice = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 2.25, 0.35),
      new THREE.MeshStandardMaterial({
        color: 0x7dd3fc, roughness: 0.15, metalness: 0.1,
        transparent: true, opacity: 0.82, emissive: 0x0369a1, emissiveIntensity: 0.35,
      }),
    );
    ice.position.y = 1.12;
    ice.castShadow = true;
    group.add(ice);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, roughness: 0.3, emissive: 0x38bdf8, emissiveIntensity: 0.5 });
    group.add(boxMesh(3.55, 0.14, 0.42, frameMat, 0, 2.3, 0));
    group.add(boxMesh(3.55, 0.14, 0.42, frameMat, 0, 0.07, 0));
    group.add(boxMesh(0.14, 2.25, 0.42, frameMat, -1.72, 1.12, 0));
    group.add(boxMesh(0.14, 2.25, 0.42, frameMat, 1.72, 1.12, 0));
    group.position.copy(pos);
    group.rotation.y = yaw;
    this.root.add(group);
    const hw = Math.abs(Math.cos(yaw)) * 1.72 + Math.abs(Math.sin(yaw)) * 0.2;
    const hd = Math.abs(Math.sin(yaw)) * 1.72 + Math.abs(Math.cos(yaw)) * 0.2;
    this.iceWalls.push({
      id: this.netWallCounter++,
      pos, yaw, hp: WALL_HP, life: WALL_DURATION, mesh: group,
      aabb: {
        minX: pos.x - hw, maxX: pos.x + hw,
        minY: pos.y, maxY: pos.y + 2.35,
        minZ: pos.z - hd, maxZ: pos.z + hd,
      },
    });
  }

  private damageIceWall(wall: (typeof this.iceWalls)[number], damage: number): void {
    wall.hp -= damage;
    const ice = wall.mesh.children[0] as THREE.Mesh;
    const m = ice.material as THREE.MeshStandardMaterial;
    m.opacity = 0.45 + 0.37 * Math.max(0, wall.hp / WALL_HP);
    if (wall.hp <= 0) {
      wall.mesh.removeFromParent();
      this.iceWalls = this.iceWalls.filter((w) => w !== wall);
      this.toast('🧊 Parede Tempestade destruída!');
    }
  }

  private collideIce(pos: { x: number; y: number; z: number }, radius = 0.42): void {
    const boxes = [...this.iceWalls.map((w) => w.aabb),
      ...this.arenaWalls.filter((w) => !w.barrier || this.csBarrierActive)];
    for (const w of boxes) {
      if (pos.y + 1.6 < w.minY || pos.y > w.maxY) continue;
      if (pos.x > w.minX - radius && pos.x < w.maxX + radius && pos.z > w.minZ - radius && pos.z < w.maxZ + radius) {
        const pushL = pos.x - (w.minX - radius);
        const pushR = w.maxX + radius - pos.x;
        const pushB = pos.z - (w.minZ - radius);
        const pushF = w.maxZ + radius - pos.z;
        const m = Math.min(pushL, pushR, pushB, pushF);
        if (m === pushL) pos.x = w.minX - radius;
        else if (m === pushR) pos.x = w.maxX + radius;
        else if (m === pushB) pos.z = w.minZ - radius;
        else pos.z = w.maxZ + radius;
      }
    }
  }

  private explosionEffect(pos: THREE.Vector3, big = false): void {
    const scale = this.host.particleScale?.() ?? 1;
    if (this.effects.length > Math.round(24 * scale)) return; // teto de efeitos no fraco
    const seg = scale < 0.6 ? 10 : 18;
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1, seg, Math.max(6, seg - 4)),
      new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    sphere.position.copy(pos).add(new THREE.Vector3(0, 0.7, 0));
    this.root.add(sphere);
    this.effects.push({ mesh: sphere, life: 0.45, maxLife: 0.45, grow: big ? 16 : 11 });
    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(1, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95, depthWrite: false }),
    );
    flash.position.copy(sphere.position);
    this.root.add(flash);
    this.effects.push({ mesh: flash, life: 0.22, maxLife: 0.22, grow: big ? 9 : 6 });
  }

  explode(pos: THREE.Vector3, owner: 'player' | Bot): void {
    this.explosionEffect(pos);
    this.host.sfx('explosion');
    this.recentShots.push({ x: pos.x, z: pos.z, t: this.time });
    const ownerBot = owner === 'player' ? null : owner;
    // bots
    for (const bot of [...this.bots]) {
      if (!bot.alive || bot.state !== 'ground') continue;
      if (ownerBot && bot === ownerBot) continue;
      if (owner === 'player' && bot.team === 'ally') continue; // sem fogo amigo nos parceiros
      if (ownerBot && ownerBot.team === 'ally' && bot.team === 'ally') continue;
      if (ownerBot?.human && bot.human && ownerBot.team === bot.team) continue; // sem fogo amigo online
      const dist = bot.pos.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(pos);
      const dmg = explosionDamage(dist);
      if (dmg > 0) {
        this.damageBot(bot, dmg, owner === 'player', false, ownerBot?.name ?? 'Granada', ownerBot ?? undefined);
      }
    }
    // jogador (inclusive dano próprio reduzido)
    if (this.phase === 'ground' && this.hp > 0 && !(ownerBot && ownerBot.team === 'ally')) {
      // granada de humano rival também machuca o anfitrião (com crédito)
      const dist = this.playerPos.clone().add(new THREE.Vector3(0, 1, 0)).distanceTo(pos);
      const dmg = explosionDamage(dist) * (owner === 'player' ? 0.55 : 1);
      if (dmg > 0) this.damagePlayer(dmg, owner === 'player' ? 'Sua granada' : `${ownerBot?.name ?? 'Rival'} (granada)`, pos, ownerBot ?? undefined);
    }
    // veículos e paredes
    for (const v of [...this.vehicles]) {
      if (v.destroyed) continue;
      const dist = Math.hypot(v.x - pos.x, v.y + 0.8 - pos.y, v.z - pos.z);
      const dmg = explosionDamage(dist) * 1.7;
      if (dmg > 0) this.damageVehicle(v, dmg, owner === 'player');
    }
    for (const wall of [...this.iceWalls]) {
      const dist = wall.pos.clone().add(new THREE.Vector3(0, 1.1, 0)).distanceTo(pos);
      const dmg = explosionDamage(dist) * 1.6;
      if (dmg > 0) this.damageIceWall(wall, dmg);
    }
    if (this.gameMode === 'zombies') {
      for (const bar of this.barricades) {
        const dist = Math.hypot(bar.x - pos.x, bar.z - pos.z);
        const dmg = explosionDamage(dist);
        if (dmg > 0) this.damageBarricade(bar, dmg * 0.6);
      }
    }
    this.emitSnapshot();
  }

  damageVehicle(v: VehicleState, damage: number, byPlayer: boolean): void {
    if (v.destroyed) return;
    const wasDriving = this.driving === v;
    const res = applyVehicleWeaponDamage(v, damage);
    const visuals = this.host.vehicleVisuals?.();
    visuals?.updateVisual(v);
    if (!res.destroyedNow) return;
    visuals?.setDestroyed(v.def.id, true);
    const pos = new THREE.Vector3(v.x, v.y + 0.6, v.z);
    this.explosionEffect(pos, true);
    this.host.sfx('explosion');
    this.feed(`💥 ${v.def.name} explodiu!`);
    if (wasDriving) {
      this.exitVehicle();
      this.damagePlayer(28, 'Explosão do veículo', pos);
      this.banner('💥 Veículo destruído!', 'Você foi ejetado da explosão');
    }
    // Parte 14: convidado dirigindo também é ejetado pelo anfitrião
    for (const bot of this.bots) {
      if (bot.human?.driving === v) {
        this.exitHumanVehicle(bot);
        this.damageBot(bot, 28, false, false, 'Explosão do veículo');
        this.netEventTo(bot.human, {
          type: 'banner', title: '💥 Veículo destruído!', sub: 'Você foi ejetado da explosão',
        });
      }
    }
    // dano em área da explosão do veículo
    for (const bot of [...this.bots]) {
      if (!bot.alive || bot.state !== 'ground') continue;
      const dist = bot.pos.distanceTo(pos);
      const dmg = explosionDamage(dist) * 0.8;
      if (dmg > 0 && !(byPlayer && bot.team === 'ally')) {
        this.damageBot(bot, dmg, byPlayer, false, 'Explosão');
      }
    }
    if (!wasDriving && this.phase === 'ground' && this.hp > 0) {
      const dist = this.playerPos.distanceTo(pos);
      const dmg = explosionDamage(dist) * 0.8;
      if (dmg > 0) this.damagePlayer(dmg, 'Explosão', pos);
    }
    this.emitSnapshot();
  }

  /* ================= entrada do jogador ================= */
  setMove(x: number, y: number): void {
    const input = normalizeMoveInput(x, y);
    this.moveX = input.x;
    this.moveY = input.y;
    // Puxar o joystick p/ trás é o "parar" da corrida automática.
    if (this.autoSprint && input.y < -0.25) this.cancelAutoSprint();
  }

  /** Movimento efetivo: corrida automática empurra p/ frente sozinha. */
  private effectiveMove(): { x: number; y: number } {
    if (!this.autoSprint || this.moveY < -0.25) {
      return { x: this.moveX, y: this.moveY };
    }
    return { x: this.moveX * 0.55, y: 1 };
  }

  cancelAutoSprint(): void {
    if (!this.autoSprint && !this.sprint) return;
    this.autoSprint = false;
    this.sprint = false;
    this.sprintingNow = false;
  }

  /** v46: toque no botão correr liga/desliga a corrida automática. */
  toggleAutoSprint(): void {
    if (this.autoSprint) {
      this.cancelAutoSprint();
      this.toast('🏃 Corrida automática desligada');
      this.emitSnapshot();
      return;
    }
    if (this.phase !== 'ground' || this.paused || this.hp <= 0
      || this.driving || this.ziplineRide || this.launchVel
      || this.launcherAimPad || this.swimming) return;
    if (this.stance !== 'stand') {
      const wasProne = this.stance === 'prone';
      this.stance = 'stand';
      if (this.netRole === 'guest') {
        if (wasProne) this.pendingActions.push('crouch');
        this.pendingActions.push('crouch');
      }
    }
    this.scoped = false;
    this.firing = false;
    this.autoSprint = true;
    this.sprint = true;
    this.toast('🏃 Corrida automática ligada · toque de novo, puxe p/ trás, atire ou agache p/ parar');
    this.emitSnapshot();
  }

  setSprint(v: boolean): void {
    if (!v) { this.cancelAutoSprint(); return; }
    this.sprint = v;
    // Botão de correr levanta do agachado/deitado, como no BR mobile.
    if (v && this.phase === 'ground' && !this.driving && !this.swimming
      && this.stance !== 'stand') {
      const wasProne = this.stance === 'prone';
      this.stance = 'stand';
      if (this.netRole === 'guest') {
        // host: deitado -> agachado -> em pé
        if (wasProne) this.pendingActions.push('crouch');
        this.pendingActions.push('crouch');
      }
      this.emitSnapshot();
    }
  }
  /** Botões de nado do HUD: +1 subir à superfície, -1 mergulhar, 0 flutuar. */
  setSwimVert(v: number): void { this.swimVert = Math.max(-1, Math.min(1, v)); }
  /** Botões de voo do HUD: +1 subir, -1 descer, 0 pairar. */
  setHeliVert(v: number): void { this.heliVert = Math.max(-1, Math.min(1, v)); }
  get isSwimming(): boolean { return this.swimming; }
  queueJump(): void {
    const mirrorDriving = this.mirrorState?.self.driving as { kind?: string; airborne?: boolean } | undefined;
    if (this.netRole === 'guest' && (mirrorDriving?.kind === 'helicopter' || mirrorDriving?.kind === 'fighter')) {
      if (mirrorDriving.airborne) this.interact();
      else this.toast('🚁 Segure SUBIR para decolar · depois PULAR vira paraquedas');
      return;
    }
    if ((this.driving?.def.kind === 'helicopter' || this.driving?.def.kind === 'fighter')) {
      // botão de pular no helicóptero = pular de paraquedas no ar;
      // pousado, só lembra como decola (não ejeta sem querer)
      if (!canExitHelicopter(this.driving, this.colliders())) this.interact();
      else this.toast('🚁 Segure SUBIR para decolar · depois PULAR vira paraquedas');
      return;
    }
    if (this.launcherAimPad) {
      this.toast('🚀 Aponte com a câmera · toque em LANÇAR ou Cancelar');
      return;
    }
    if (this.swimming) { this.swimVert = 1; return; }
    if (this.netRole === 'guest') { this.pendingActions.push('jump'); this.jumpQueued = true; return; }
    if (this.ziplineRide) { this.releaseZipline(true); return; }
    this.jumpQueued = true;
  }
  setPaused(v: boolean): void { this.paused = v; this.firing = false; }

  look(dx: number, dy: number, opts: { fireDrag?: boolean } = {}): void {
    if (this.phase === 'ended' || this.paused) return;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    // v42: teto por evento contra salto do toque (pointer que pula
    // dezenas de px num frame só); arrasto rápido a 120Hz fica abaixo.
    dx = clamp(dx, -140, 140);
    dy = clamp(dy, -140, 140);
    const s = this.host.getSettings();
    // v32: pré-jogo olha a cabine; no voo arrastar gira a câmera
    // externa 360° ao redor do avião, com a sensibilidade das configs
    if (this.phase === 'prep' && this.gameMode === 'br') {
      const sens = lookSensitivityForMode(s, 'free');
      this.cabinLook = dragPlaneLook(this.cabinLook, dx, -dy, sens);
      return;
    }
    if (this.phase === 'plane') {
      const sens = lookSensitivityForMode(s, 'free');
      this.planeLook = dragPlaneLook(this.planeLook, dx, dy, sens);
      return;
    }
    if ((this.driving?.def.kind === 'helicopter' || this.driving?.def.kind === 'fighter')) {
      const sens = lookSensitivityForMode(s, 'free');
      this.yaw -= dx * sens;
      this.pitch = clamp(this.pitch + dy * sens, -0.25, 0.95);
      return;
    }
    const zoom = scopeZoom(this.slots[this.activeSlot]?.attachments ?? []);
    const sensFree = lookSensitivityForMode(s, sensitivityModeFor(false, zoom));
    const sensAds = lookSensitivityForMode(s, sensitivityModeFor(true, zoom));
    let sens = sensFree + (sensAds - sensFree) * this.adsBlend;
    // v42: assistência SEM puxão por evento. Antes cada pointermove
    // puxava a mira pro alvo (a 120Hz virava grude/tremedeira e
    // dependia da taxa da tela). Agora só um freio leve enquanto
    // atira/mira — o grude do tiro continua no applyAimAssist.
    if (s.aimAssist > 0 && this.phase === 'ground' && (this.firing || this.scoped)) {
      if (this.time - this.assistSlowCacheAt >= 1 / 30) {
        this.assistSlowCacheAt = this.time;
        const target = this.bestAimTarget();
        this.assistSlowCache = target
          ? aimAssistSlowdown(s.aimAssist, target.angle) : 1;
      }
      sens *= this.assistSlowCache;
    }
    // Arrastar no botão de atirar: vertical um pouco mais viva pra
    // subir capa sem precisar arrastar a tela inteira.
    if (opts.fireDrag && dy < -1.5) {
      this.headIntentUntil = this.time + 0.45;
      this.lastDragUpAt = this.time;
    }
    const vSens = sens * (opts.fireDrag ? 1.18 : 1);
    this.yaw -= dx * sens;
    const pitchLim = this.phase === 'falling' || this.phase === 'chute'
      ? [-1.25, 1.35] : [AIM_PITCH_MIN, AIM_PITCH_MAX];
    this.pitch = clamp(this.pitch + dy * vSens, pitchLim[0], pitchLim[1]);
  }

  jumpFromPlane(): void {
    if (this.netRole === 'guest') {
      // Parte 13: convidado pede o pulo ao anfitrião e já cai localmente
      if (this.mirrorBrPhase !== 'plane') return;
      this.pendingActions.push('jump-plane');
      this.mirrorBrPhase = 'falling';
      this.phase = 'falling';
      this.fallVel.set(0, -4, 0);
      this.host.hero.group.visible = true;
      this.chuteOpen = 0;
      this.host.sfx('plane-engine', false);
      this.banner('Você pulou!', 'Use o joystick para mirar o pouso');
      this.emitSnapshot();
      return;
    }
    if (this.phase !== 'plane') return;
    this.phase = 'falling';
    this.playerPos.copy(this.planePos).add(new THREE.Vector3(0, -3, 0));
    this.fallVel.copy(this.planeDir).multiplyScalar(34);
    this.fallVel.y = -4;
    this.host.hero.group.visible = true;
    // parceiros (duo/esquadrão) pulam junto e miram perto de você
    for (const bot of this.bots) {
      if (bot.team === 'ally' && bot.state === 'plane') {
        bot.jumpAt = Math.min(bot.jumpAt, this.planeT + 0.005);
        bot.target.set(
          this.playerPos.x + this.planeDir.x * 90 + (this.rng() - 0.5) * 36,
          0,
          this.playerPos.z + this.planeDir.z * 90 + (this.rng() - 0.5) * 36,
        );
      }
    }
    this.chuteOpen = 0;
    this.playerChute.visible = false;
    this.host.sfx('plane-engine', false);
    this.host.sfx('tone', 'jump');
    this.banner('Você pulou!', 'Use o joystick para mirar o pouso · abra o paraquedas');
    this.emitSnapshot();
  }

  deployChute(): void {
    if (this.phase !== 'falling') return;
    this.phase = 'chute';
    this.chuteOpen = 0; // abre inflando suave
    this.playerChute.visible = true;
    this.host.sfx('chute-open');
    this.host.sfx('pickup');
    this.emitSnapshot();
  }

  /** v59: só levanta se houver espaço p/ a cabeça (vão baixo/teto):
   *  antes levantava dentro da laje e a câmera cortava o personagem. */
  private canRaiseTo(height: number): boolean {
    const cols = this.colliders();
    const r = 0.4;
    const x = this.playerPos.x; const z = this.playerPos.z;
    const feet = this.playerPos.y + 0.3;
    const head = this.playerPos.y + height;
    for (const w of cols.walls) {
      if (head <= w.minY || feet >= w.maxY) continue;
      if (x > w.minX - r && x < w.maxX + r && z > w.minZ - r && z < w.maxZ + r) return false;
    }
    for (const slab of cols.slabs) {
      const bottom = slab.topY - slab.thickness;
      if (head <= bottom || feet >= slab.topY) continue;
      if (x > slab.minX - r && x < slab.maxX + r && z > slab.minZ - r && z < slab.maxZ + r) return false;
    }
    return true;
  }
  toggleCrouch(): void {
    if (this.phase !== 'ground' || this.driving || this.ziplineRide || this.launcherAimPad || this.swimming) return;
    this.cancelAutoSprint();
    // Deitado -> agachado -> em pé, sem levantar de uma vez.
    if (this.stance === 'crouch') {
      if (!this.canRaiseTo(1.7)) { this.toast('Sem espaço p/ levantar aqui'); return; }
      this.stance = 'stand';
    } else {
      if (this.stance === 'prone' && !this.canRaiseTo(1.24)) return;
      this.stance = 'crouch';
    }
    if (this.netRole === 'guest') this.pendingActions.push('crouch');
    this.emitSnapshot();
  }
  toggleProne(): void {
    if (this.phase !== 'ground' || this.driving || this.ziplineRide || this.launcherAimPad || this.swimming) return;
    this.cancelAutoSprint();
    // v59: deitado levanta p/ agachado (não teleporta p/ em pé torto)
    if (this.stance === 'prone') {
      if (!this.canRaiseTo(1.24)) return;
      this.stance = 'crouch';
    } else {
      this.stance = 'prone';
      this.scoped = false;
    }
    if (this.netRole === 'guest') this.pendingActions.push('prone');
    this.emitSnapshot();
  }
  toggleScope(): void {
    if (this.phase !== 'ground' || this.driving || this.ziplineRide || this.launcherAimPad) return;
    this.cancelAutoSprint();
    this.scoped = !this.scoped;
    if (this.netRole === 'guest') this.pendingActions.push('scope');
    this.host.sfx('click');
    this.emitSnapshot();
  }
  get isScoped(): boolean { return this.scoped; }

  setFiring(v: boolean): void {
    if (v) this.cancelAutoSprint();
    if (this.launcherAimPad) { this.firing = false; return; }
    if (this.netRole === 'guest') {
      const was = this.firing;
      this.firing = v && !this.playerDowned && this.hp > 0 && !this.paused;
      if (this.firing && !was) {
        this.guestFireCd = Math.min(this.guestFireCd, 0);
        this.predictedGuestShot(true);
      }
      return;
    }
    if (this.playerDowned) { this.firing = false; return; }
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') { this.firing = false; return; }
    if (this.phase !== 'ground' || this.paused || (this.driving && this.driving.def.kind !== 'fighter') || this.ziplineRide) { this.firing = false; return; }
    const was = this.firing;
    this.firing = v;
    if (v && !was && !this.driving) {
      if (this.fireCd > 0) this.fireBufferUntil = this.time + 0.12;
      else this.tryFire(true);
    }
  }

  /** Soco/corpo a corpo (botão 👊 do HUD): funciona com ou sem arma. */
  punchLeft = 0;
  punch(): void {
    if (this.netRole === 'guest') { this.pendingActions.push('punch'); return; }
    if (this.phase !== 'ground' || this.paused || this.hp <= 0 || this.playerDowned
      || this.driving || this.ziplineRide || this.launcherAimPad || this.fireCd > 0) return;
    this.cancelAutoSprint();
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') return;
    this.fireCd = 0.45;
    this.punchLeft = 0.32;
    this.host.hero.playAction('punch');
    this.scoped = false;
    this.host.sfx('tone', 'punch');
    const origin = this.headPos(); // soco mede da cabeça, não da câmera
    const dir = this.aimDirection();
    let best: Bot | null = null; let bestDist = 2.7;
    for (const bot of this.bots) {
      if (!bot.alive || bot.team !== 'enemy') continue;
      const chest = bot.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
      const dist = origin.distanceTo(chest);
      if (dist < bestDist
        && angleBetween(dir as Vec3Like, chest.clone().sub(origin) as Vec3Like) < 0.75) {
        best = bot; bestDist = dist;
      }
    }
    if (best) this.damageBot(best, 18, true, false);
    this.emitSnapshot();
  }

  reload(): void {
    if (this.netRole === 'guest') { this.pendingActions.push('reload'); return; }
    const slot = this.slots[this.activeSlot];
    if (!slot || this.reloadLeft > 0) return;
    const def = WEAPONS[slot.id];
    if (slot.ammo >= magazineCapacity(slot.id, slot.attachments ?? []) || slot.reserve <= 0) return;
    this.scoped = false; // recarregar sai da luneta
    this.reloadLeft = def.reloadTime * this.character.reloadMult
      * (this.gameMode === 'training' ? 0.35 : 1); // Vex + treino rápido
    this.host.hero.playAction('reload');
    this.host.sfx('reload');
    this.emitSnapshot();
  }

  /** Slots: 0/1 principais AR/SMG, 2 pistola/Mini Uzi, 3 corpo a corpo. */
  switchWeapon(index: number): void {
    this.slots = normalizeWeaponSlots(this.slots);
    if (index < 0 || index > MELEE_SLOT || index === this.activeSlot) return;
    if (index !== MELEE_SLOT && !this.slots[index]) return;
    const draw = index === MELEE_SLOT ? 0.12 : WEAPONS[this.slots[index]!.id].drawTime;
    if (this.netRole === 'guest') {
      this.pendingActions.push(`slot${index}`);
      this.activeSlot = index; // espelho local imediato; host confirma
      this.scoped = false;
      this.reloadLeft = 0;
      this.drawLeft = draw;
      this.drawTotal = draw;
      this.bloom = 0;
      this.refreshPlayerWeapon();
      this.host.sfx('click');
      this.emitSnapshot();
      return;
    }
    this.activeSlot = index;
    this.scoped = false; // trocar de arma sai da luneta
    this.reloadLeft = 0; // cancela a recarga, mas o saque leva um instante
    this.drawLeft = draw;
    this.drawTotal = draw;
    this.bloom = 0;
    this.refreshPlayerWeapon();
    this.host.sfx('click');
    this.emitSnapshot();
  }

  heal(): void {
    if (this.netRole === 'guest') { this.pendingActions.push('heal'); return; }
    if (this.phase !== 'ground' || this.healLeft > 0 || this.driving || this.ziplineRide || this.launcherAimPad || this.playerDowned) return;
    this.cancelAutoSprint();
    if (this.medkits <= 0) {
      this.toast(this.gameMode === 'zombies'
        ? 'Sem kit médico — compre na estação de itens 🩹'
        : 'Sem kit médico — procure loot nas casas.');
      return;
    }
    if (this.hp >= 200) { this.toast('Vida cheia!'); return; }
    this.medkits -= 1;
    this.healLeft = 3;
    this.host.sfx('pickup');
    this.emitSnapshot();
  }

  quit(): void {
    if (this.endSent) return;
    if (this.gameMode === 'training') {
      this.endSent = true;
      this.phase = 'ended';
      this.host.onQuit?.();
      return;
    }
    if (this.gameMode === 'cs') {
      this.finishCs(true);
      return;
    }
    if (this.gameMode === 'zombies') {
      this.finishZombies(false, true);
      return;
    }
    this.finishMatch({
      placement: this.aliveCount(), totalPlayers: TOTAL_PLAYERS,
      kills: this.kills, coinsCollected: this.coinsCollected, won: false, quit: true,
    }, true);
  }

  /** Parte 6: Pulso Sonda da Iara — revela rivais próximos no minimapa. */
  useAbility(): boolean {
    if (this.netRole === 'guest') { this.pendingActions.push('ability'); return true; }
    const ability = this.character.activeAbility;
    if (!ability || this.phase !== 'ground' || this.hp <= 0 || this.abilityCd > 0) return false;
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') return false;
    this.abilityCd = ability.cooldown;
    this.pulseLeft = ability.duration;
    this.stats.abilityUses = (this.stats.abilityUses ?? 0) + 1;
    const found = this.revealedEnemies().length;
    this.host.sfx('tone', 'wall');
    this.toast(found > 0
      ? `📡 Pulso Sonda: ${found} ${this.gameMode === 'zombies' ? 'infectado' : 'rival'}${found === 1 ? '' : 'is'} no minimapa!`
      : `📡 Pulso Sonda: nenhum ${this.gameMode === 'zombies' ? 'infectado' : 'rival'} por perto.`);
    this.emitSnapshot();
    return true;
  }

  private revealedEnemies(): Bot[] {
    if (this.pulseLeft <= 0) return [];
    const radius = this.character.activeAbility?.radius ?? 90;
    return this.bots.filter((b) => b.alive && b.team === 'enemy' && !b.training
      && b.pos.distanceTo(this.playerPos) <= radius);
  }

  /** Bots com pulso: aliado revela rivais; rival sente você e vem atrás. */
  private updateBotPulse(dt: number): void {
    if (this.phase !== 'ground' || this.hp <= 0) return;
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') return;
    for (const bot of this.bots) {
      if (!bot.alive || !bot.hasPulse || bot.training || bot.zombie || bot.downed) continue;
      bot.pulseCd -= dt;
      if (bot.pulseCd > 0) continue;
      bot.pulseCd = 40 + this.rng() * 25;
      const dist = bot.pos.distanceTo(this.playerPos);
      if (bot.team === 'ally') {
        if (dist < 120) {
          this.pulseLeft = Math.max(this.pulseLeft, 4);
          if (!this.character.activeAbility) this.toast(`📡 ${bot.name} usou o Pulso Sonda!`);
        }
      } else if (dist <= 70) {
        bot.combatPlayer = true;
        bot.combatBot = null;
        bot.reaction = Math.min(bot.reaction || 0.6, 0.6);
        this.toast(`📡 ${bot.name} sentiu você com o Pulso Sonda!`);
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.driving) { this.driving.occupied = false; this.driving = null; }
    this.host.sfx('heli-rotor', false);
    this.host.sfx('plane-engine', false);
    this.clearLauncherAimVisuals();
    this.root.removeFromParent();
    // v53: libera geometrias/materiais/texturas da partida na GPU.
    // Antes só removia da cena: cada partida vazava buffers (bots, loot,
    // sprites de nome, avião, cabine) até o aparelho fraco fechar o jogo.
    // Recurso compartilhado (template do personagem) só é reenviado à GPU
    // no próximo uso — dispose não destrói o dado em JS.
    this.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh || (obj as THREE.Sprite).isSprite) {
        mesh.geometry?.dispose?.();
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
        for (const m of mats) {
          const withMap = m as THREE.MeshStandardMaterial;
          withMap.map?.dispose?.();
          m.dispose?.();
        }
      }
    });
    this.root.clear();
    this.bots = [];
    this.tracers = [];
    this.iceWalls = [];
    this.host.camera.fov = 58;
    this.host.camera.updateProjectionMatrix();
  }

  /* ================= utilidades ================= */
  aliveCount(): number {
    return (this.hp > 0 ? 1 : 0) + this.bots.filter((b) => b.alive).length;
  }
  private enemiesAlive(): number {
    return this.bots.filter((b) => b.alive && b.team === 'enemy').length;
  }
  private banner(title: string, sub: string): void {
    this.host.onEvent({ type: 'banner', title, sub });
    this.netBroadcastEvent({ type: 'banner', title, sub });
  }
  private toast(text: string): void {
    this.host.onEvent({ type: 'toast', text });
  }
  private feed(text: string): void {
    this.host.onEvent({ type: 'feed', text });
    this.netBroadcastEvent({ type: 'feed', text });
  }
  /** Parte 8: evento para todos os convidados (banner/feed). */
  private netBroadcastEvent(e: Record<string, unknown>): void {
    if (this.netRole !== 'host') return;
    for (const bot of this.bots) {
      if (bot.human && bot.human.events.length < 32) bot.human.events.push(e);
    }
  }
  private netEventTo(human: HumanState, e: Record<string, unknown>): void {
    if (human.events.length < 32) human.events.push(e);
  }

  private currentAimSpread(assistStuck = false): number {
    const slot = this.slots[this.activeSlot];
    if (!slot) return 0;
    return shotSpread(WEAPONS[slot.id], {
      scoped: this.adsBlend > 0.55,
      scopeZoom: scopeZoom(slot.attachments ?? []),
      speedMps: Math.hypot(this.playerVel.x, this.playerVel.z),
      stance: this.stance,
      airborne: !this.grounded && !this.swimming,
      assistStuck,
      assist: this.host.getSettings().aimAssist,
      bloom: this.bloom,
      attachmentSpreadMult: spreadMult(slot.attachments ?? [], this.adsBlend > 0.55),
    });
  }

  private aimDirection(): THREE.Vector3 {
    const p = this.pitch - this.recoil; // recoil chuta a mira para cima
    const y = this.yaw + this.recoilYaw; // e desvia de lado (padrão da arma)
    return new THREE.Vector3(
      -Math.sin(y) * Math.cos(p),
      -Math.sin(p),
      -Math.cos(y) * Math.cos(p),
    ).normalize();
  }

  /** Tiro predito do convidado: flash/tracer/som/recuo na hora. */
  private predictedGuestShot(firstPress = false): void {
    const slot = this.slots[this.activeSlot];
    if (!slot || this.drawLeft > 0 || this.reloadLeft > 0 || this.phase !== 'ground') return;
    const def = WEAPONS[slot.id];
    if (!def.auto && !firstPress) return;
    if (slot.ammo <= 0) return;
    slot.ammo -= 1;
    this.guestFireCd += def.fireInterval;
    this.kickAt = this.time;
    this.kickStrength = Math.max(0.45, Math.min(1.7, def.recoil / 0.011));
    this.recoil = recoilAfterShot(this.recoil, def, recoilMult(slot.attachments ?? []));
    this.recoilYaw = Math.max(-0.018, Math.min(0.018,
      this.recoilYaw + (this.rng() - 0.5) * def.recoil * 0.6));
    this.bloom = bloomAfterShot(this.bloom, def);
    this.host.sfx('shot', (slot.attachments ?? []).includes('silencer') ? `${def.id}:sil` : def.id);
    this.flashWeapon(this.playerWeapon, this.kickStrength);
    this.spawnShell(this.playerWeapon, this.facing);
    const ray = this.aimRay();
    const wallDist = this.wallHitDistance(ray.origin, ray.dir, def.range);
    const endDist = Math.min(def.range, wallDist);
    const end = ray.origin.clone().addScaledVector(ray.dir, endDist);
    this.tracer(this.muzzleWorld(), end);
    if (wallDist < def.range) this.spawnImpact(end, ray.dir, 'wall');
  }
  /** v36: tiro converge para o CENTRO da tela (antes saía paralelo ao
   *  ombro e errava a mira/crosshair, batendo na parede do lado). */
  private aimRay(): { origin: THREE.Vector3; dir: THREE.Vector3 } {
    const head = this.headPos();
    // v42: direção IMEDIATA do yaw/pitch (sem esperar a câmera, que
    // perseguia a posição com atraso e fazia o tiro sair atrás do
    // dedo), origem na câmera pra passar pelo centro da tela sem o
    // desvio lateral do ombro. Câmera longe (transição/teste): cabeça.
    if (this.host.camera.position.distanceTo(head) > 14) {
      return { origin: head, dir: this.aimDirection() };
    }
    return { origin: this.host.camera.position.clone(), dir: this.aimDirection() };
  }

  /** v59: peito/cabeça do alvo pela postura (deitado não é alvo em pé). */
  private botHitHeights(bot: Bot): { chest: number; head: number } {
    const stance = bot.human?.stance ?? bot.netStance ?? 'stand';
    if (bot.downed || stance === 'prone') return { chest: 0.34, head: 0.52 };
    if (stance === 'crouch') return { chest: 0.82, head: 1.18 };
    return { chest: 1.18, head: 1.68 };
  }
  private headPos(): THREE.Vector3 {
    const h = this.stance === 'prone' ? 0.55 : this.stance === 'crouch' ? 1.2 : 1.62;
    return this.playerPos.clone().add(new THREE.Vector3(0, h, 0));
  }

  /** Melhor alvo inimigo dentro/near do cone da mira que gruda. */
  private bestAimTarget(): { bot: Bot; angle: number; yawTo: number; pitchTo: number; point: THREE.Vector3; chest: THREE.Vector3; head: THREE.Vector3; useHead: boolean } | null {
    if (this.phase !== 'ground') return null;
    const s = this.host.getSettings();
    const cone = Math.max(aimAssistCone(s.aimAssist), 0.001);
    const origin = this.headPos();
    const dir = this.aimDirection();
    let best: { bot: Bot; angle: number; yawTo: number; pitchTo: number; point: THREE.Vector3; chest: THREE.Vector3; head: THREE.Vector3; useHead: boolean } | null = null;
    for (const bot of this.bots) {
      if (!bot.alive || bot.team !== 'enemy' || bot.state === 'plane') continue;
      const scale = bot.group.scale.x;
      const hh = this.botHitHeights(bot);
      const chest = bot.pos.clone().add(new THREE.Vector3(0, hh.chest * scale, 0));
      const head = bot.pos.clone().add(new THREE.Vector3(0, hh.head * scale, 0));
      const toChest = chest.clone().sub(origin);
      const dist = toChest.length();
      if (dist > 240) continue;
      const chestAngle = angleBetween(dir as Vec3Like, toChest as Vec3Like);
      const headAngle = angleBetween(
        dir as Vec3Like, head.clone().sub(origin) as Vec3Like);
      // Magnetismo gruda no PEITO; arrastar pra cima (intenção de
      // capa) ou mira já perto da cabeça transfere pra CABEÇA, sem
      // puxar de volta pra baixo.
      const useHead = this.time <= this.headIntentUntil
        || headAngle < chestAngle * 1.3;
      const point = useHead ? head : chest;
      const angle = useHead ? headAngle : chestAngle;
      if (angle > cone * 1.7) continue;
      if (this.segmentBlocked(origin, point)) continue;
      if (!best || angle < best.angle) {
        const to = point.clone().sub(origin);
        const yawTo = Math.atan2(-to.x, -to.z);
        const pitchTo = Math.asin(clamp(-to.y / Math.max(1, to.length()), -1, 1));
        best = { bot, angle, yawTo, pitchTo, point, chest, head, useHead };
      }
    }
    return best;
  }

  private rayAabb(origin: THREE.Vector3, dir: THREE.Vector3, w: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }): number {
    let tmin = 0;
    let tmax = Infinity;
    const axes: Array<[number, number, number, number]> = [
      [origin.x, dir.x, w.minX, w.maxX],
      [origin.y, dir.y, w.minY, w.maxY],
      [origin.z, dir.z, w.minZ, w.maxZ],
    ];
    for (const [o, d, lo, hi] of axes) {
      if (Math.abs(d) < 1e-8) {
        if (o < lo || o > hi) return Infinity;
      } else {
        let t1 = (lo - o) / d;
        let t2 = (hi - o) / d;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) return Infinity;
      }
    }
    return tmin;
  }

  private wallHitDistance(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): number {
    let best = maxDist;
    // v53: antes copiava as 2.066 paredes num array novo a cada tiro/visão
    // de bot. Agora consulta só as paredes da caixa do raio (índice espacial).
    const cols = this.host.colliders?.();
    const endX = origin.x + dir.x * maxDist;
    const endZ = origin.z + dir.z * maxDist;
    const walls = cols
      ? collidersInBox(cols,
        Math.min(origin.x, endX), Math.max(origin.x, endX),
        Math.min(origin.z, endZ), Math.max(origin.z, endZ)).walls
      : this.host.walls();
    for (const w of walls) {
      const t = this.rayAabb(origin, dir, w);
      if (t > 0.1 && t < best) best = t;
    }
    for (const w of this.arenaWalls) {
      if (w.barrier && !this.csBarrierActive) continue;
      if (w.shootThrough) continue; // barricada: bloqueia passagem, não tiros
      const t = this.rayAabb(origin, dir, w);
      if (t > 0.1 && t < best) best = t;
    }
    return best;
  }

  private segmentBlocked(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const dir = b.clone().sub(a);
    const dist = dir.length();
    if (dist < 0.01) return false;
    dir.divideScalar(dist);
    if (this.wallHitDistance(a, dir, dist) < dist - 0.6) return true;
    for (const wall of this.iceWalls) {
      const t = this.rayAabb(a, dir, wall.aabb);
      if (t > 0.1 && t < dist - 0.6) return true;
    }
    const steps = Math.min(24, Math.max(4, Math.floor(dist / 6)));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      if (y < getTerrainHeight(x, z) + 0.25) return true;
    }
    return false;
  }

  private raySphere(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, radius: number): number {
    const oc = origin.clone().sub(center);
    const b = oc.dot(dir);
    const c = oc.lengthSq() - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return Infinity;
    const t = -b - Math.sqrt(disc);
    return t > 0 ? t : Infinity;
  }

  private tracer(from: THREE.Vector3, to: THREE.Vector3, color = 0xffd34d): void {
    const len = from.distanceTo(to);
    if (len < 0.5) return;
    if (!this.tracerGeo) this.tracerGeo = new THREE.CylinderGeometry(0.016, 0.016, 1, 5);
    let mesh = this.tracerPool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(
        this.tracerGeo,
        new THREE.MeshBasicMaterial({
          transparent: true, opacity: 0.9, depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
    }
    const mat = mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(color);
    mat.opacity = 0.85;
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    // núcleo fino: perto não vira tubo, longe continua visível
    const thick = Math.max(0.55, Math.min(1.6, len / 55));
    mesh.scale.set(thick, len, thick);
    mesh.quaternion.setFromUnitVectors(
      UP_Y, this.tracerDir.copy(to).sub(from).normalize());
    mesh.visible = true;
    if (!mesh.parent) this.root.add(mesh);
    mesh.userData.maxLife = 0.055 + Math.min(0.06, len / 1400);
    this.tracers.push({ mesh, life: mesh.userData.maxLife as number });
    if (this.netRole === 'host' && this.netTracerQueue.length < 16) {
      const r1 = (v: number): number => Math.round(v * 10) / 10;
      this.netTracerQueue.push({
        fx: r1(from.x), fy: r1(from.y), fz: r1(from.z),
        tx: r1(to.x), ty: r1(to.y), tz: r1(to.z), color,
      });
    }
  }

  private muzzleWorld(): THREE.Vector3 {
    const v = new THREE.Vector3();
    const flash = this.playerWeapon.getObjectByName('muzzle-flash');
    if (flash) flash.getWorldPosition(v);
    else v.copy(this.headPos());
    return v;
  }

  /** Boca real da arma de um bot/humano (flash cacheado no grupo). */
  private botMuzzleWorld(bot: Bot): THREE.Vector3 {
    const flash = bot.weaponMesh.getObjectByName('muzzle-flash');
    if (flash) {
      const v = new THREE.Vector3();
      flash.getWorldPosition(v);
      return v;
    }
    const h = this.botHitHeights(bot);
    return bot.pos.clone().add(new THREE.Vector3(
      Math.sin(bot.yaw) * 0.55, h.chest + 0.22, Math.cos(bot.yaw) * 0.55));
  }

  private ensureShotFx(): void {
    if (this.fxPoints) return;
    const N = 320;
    this.fxPos = new Float32Array(N * 3);
    this.fxCol = new Float32Array(N * 3);
    this.fxVel = new Float32Array(N * 3);
    this.fxLife = new Float32Array(N);
    this.fxMaxLife = new Float32Array(N);
    for (let i = 0; i < N; i++) this.fxPos[i * 3 + 1] = -999;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.fxPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.fxCol, 3));
    this.fxPoints = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.085, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, sizeAttenuation: true,
    }));
    this.fxPoints.frustumCulled = false;
    this.root.add(this.fxPoints);
    const shellGeo = new THREE.CylinderGeometry(0.008, 0.009, 0.032, 6);
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xd8a928, roughness: 0.3, metalness: 0.9,
    });
    this.shellMesh = new THREE.InstancedMesh(shellGeo, shellMat, 48);
    this.shellMesh.frustumCulled = false;
    this.shellMesh.count = 48;
    for (let i = 0; i < 48; i++) {
      this.shellState.push({
        pos: new THREE.Vector3(0, -999, 0), vel: new THREE.Vector3(),
        rot: 0, spin: 0, life: 0,
      });
      this.shellDummy.position.set(0, -999, 0);
      this.shellDummy.updateMatrix();
      this.shellMesh.setMatrixAt(i, this.shellDummy.matrix);
    }
    this.root.add(this.shellMesh);
    this.muzzleLight = new THREE.PointLight(0xffa63d, 0, 9, 1.8);
    this.root.add(this.muzzleLight);
  }

  /**
   * Impacto da bala: poeira no chão/parede, faísca em metal/veículo,
   * puff no corpo, estilhaço no gel. Pool único, escala por qualidade.
   */
  private spawnImpact(
    pos: THREE.Vector3, dir: THREE.Vector3,
    kind: 'flesh' | 'ground' | 'wall' | 'metal' | 'ice',
  ): void {
    this.ensureShotFx();
    if (!this.fxPos || !this.fxCol || !this.fxVel || !this.fxLife || !this.fxMaxLife) return;
    const scale = this.host.particleScale?.() ?? 1;
    if (scale <= 0.05) return;
    const base = kind === 'flesh' ? 5 : kind === 'metal' ? 7 : 6;
    const count = Math.max(2, Math.round(base * scale));
    const palette: Record<typeof kind, [number, number, number]> = {
      flesh: [0.62, 0.16, 0.12],
      ground: [0.72, 0.62, 0.42],
      wall: [0.78, 0.76, 0.7],
      metal: [1, 0.72, 0.25],
      ice: [0.65, 0.9, 1],
    };
    const [r, g, b] = palette[kind];
    const speed = kind === 'metal' ? 4.6 : kind === 'flesh' ? 2.2 : 3.1;
    for (let n = 0; n < count; n++) {
      const i = this.fxCursor;
      this.fxCursor = (this.fxCursor + 1) % 320;
      const i3 = i * 3;
      this.fxPos[i3] = pos.x; this.fxPos[i3 + 1] = pos.y; this.fxPos[i3 + 2] = pos.z;
      const back = 0.35 + this.rng() * 0.8;
      this.fxVel[i3] = -dir.x * speed * back + (this.rng() - 0.5) * 2.4;
      this.fxVel[i3 + 1] = Math.abs(dir.y) * -1.2 + 1.1 + this.rng() * 2.2;
      this.fxVel[i3 + 2] = -dir.z * speed * back + (this.rng() - 0.5) * 2.4;
      const shade = 0.75 + this.rng() * 0.45;
      this.fxCol[i3] = r * shade; this.fxCol[i3 + 1] = g * shade; this.fxCol[i3 + 2] = b * shade;
      const life = kind === 'metal' ? 0.22 + this.rng() * 0.2 : 0.34 + this.rng() * 0.34;
      this.fxLife[i] = life;
      this.fxMaxLife[i] = life;
    }
  }

  /** Cápsula ejetada da janela da arma, com gravidade e um quique. */
  private spawnShell(weaponGroup: THREE.Group, yaw: number): void {
    const scale = this.host.particleScale?.() ?? 1;
    if (scale < 0.35) return; // celular fraco: sem cápsula
    this.ensureShotFx();
    if (!this.shellMesh) return;
    const port = (weaponGroup.children[0]?.userData.ejectPort
      ?? weaponGroup.userData.ejectPort) as { x: number; y: number; z: number } | undefined;
    const local = this.fxScratch.set(port?.x ?? 0.045, port?.y ?? 0.045, port?.z ?? 0.05);
    weaponGroup.updateWorldMatrix(true, false);
    const world = weaponGroup.localToWorld(local.clone());
    if (world.distanceTo(this.host.camera.position) > 55) return;
    const i = this.shellCursor;
    this.shellCursor = (this.shellCursor + 1) % 48;
    const sh = this.shellState[i];
    sh.pos.copy(world);
    // ejeta para a direita e para cima do atirador, girando
    const rightX = Math.cos(yaw); const rightZ = -Math.sin(yaw);
    sh.vel.set(
      rightX * (1.5 + this.rng() * 0.7) + (this.rng() - 0.5) * 0.4,
      2.1 + this.rng() * 0.8,
      rightZ * (1.5 + this.rng() * 0.7) + (this.rng() - 0.5) * 0.4);
    sh.rot = this.rng() * Math.PI * 2;
    sh.spin = 14 + this.rng() * 16;
    sh.life = 1.15;
  }

  /** Acende o clarão em camadas de qualquer arma (jogador/bot/humano). */
  private flashWeapon(weaponGroup: THREE.Group, strength = 1): void {
    const flash = weaponGroup.getObjectByName('muzzle-flash') as THREE.Group | null;
    if (!flash) return;
    this.ensureShotFx();
    flash.visible = true;
    flash.rotation.z = this.rng() * Math.PI * 2;
    const existing = this.activeFlashes.find((f) => f.group === flash);
    const entry = existing ?? { group: flash, life: 0, max: 0.16, seed: 0 };
    entry.life = entry.max = 0.16;
    entry.seed = this.rng();
    if (!existing) this.activeFlashes.push(entry);
    if (this.muzzleLight && strength > 0.05) {
      flash.getWorldPosition(this.fxScratch);
      if (this.fxScratch.distanceTo(this.host.camera.position) < 70) {
        this.muzzleLight.position.copy(this.fxScratch);
        this.muzzleLight.intensity = 14 * strength
          * (flash.userData.silenced ? 0.15 : 1);
        this.muzzleLightLife = 0.055;
      }
    }
  }

  private updateShotFx(dt: number): void {
    // clarões: núcleo some em ~50ms, fumaça sobe e dissipa em 160ms
    for (let i = this.activeFlashes.length - 1; i >= 0; i--) {
      const f = this.activeFlashes[i];
      f.life -= dt;
      const age = 1 - Math.max(0, f.life) / f.max;
      const baseScale = (f.group.userData.flashScale as number) ?? 1;
      const pop = age < 0.3 ? 0.7 + age * 1.6 : 1.18 - (age - 0.3) * 0.5;
      f.group.scale.setScalar(Math.max(0.05, baseScale * pop * (0.9 + f.seed * 0.25)));
      for (const child of f.group.children) {
        const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
        if (!mat) continue;
        if (child.name === 'flash-smoke') {
          mat.opacity = age < 0.25 ? age * 0.5 : Math.max(0, 0.16 * (1 - age));
          child.position.y = age * 0.14;
          child.position.z = 0.24 + age * 0.22;
          const ss = 0.7 + age * 2.1;
          child.scale.set(ss, ss * 0.72, ss);
        } else if (child.name === 'flash-core') {
          mat.opacity = Math.max(0, 0.98 * (1 - age / 0.34));
        } else if (child.name === 'flash-star') {
          mat.opacity = Math.max(0, 0.85 * (1 - age / 0.42));
        } else {
          mat.opacity = Math.max(0, 0.8 * (1 - age / 0.55));
        }
      }
      if (f.life <= 0) {
        f.group.visible = false;
        this.activeFlashes.splice(i, 1);
      }
    }
    if (this.muzzleLight && this.muzzleLightLife > 0) {
      this.muzzleLightLife -= dt;
      if (this.muzzleLightLife <= 0) this.muzzleLight.intensity = 0;
    }
    if (this.fxPoints && this.fxPos && this.fxVel && this.fxLife) {
      let dirty = false;
      for (let i = 0; i < 320; i++) {
        if (this.fxLife[i] <= 0) continue;
        dirty = true;
        this.fxLife[i] -= dt;
        const i3 = i * 3;
        if (this.fxLife[i] <= 0) { this.fxPos[i3 + 1] = -999; continue; }
        this.fxVel[i3 + 1] -= 7.5 * dt;
        const drag = Math.max(0, 1 - dt * 2.6);
        this.fxVel[i3] *= drag; this.fxVel[i3 + 2] *= drag;
        this.fxPos[i3] += this.fxVel[i3] * dt;
        this.fxPos[i3 + 1] += this.fxVel[i3 + 1] * dt;
        this.fxPos[i3 + 2] += this.fxVel[i3 + 2] * dt;
      }
      if (dirty) {
        (this.fxPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
        (this.fxPoints.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
      }
    }
    if (this.shellMesh) {
      let dirty = false;
      for (let i = 0; i < 48; i++) {
        const sh = this.shellState[i];
        if (sh.life <= 0) continue;
        dirty = true;
        sh.life -= dt;
        sh.vel.y -= 12.5 * dt;
        sh.pos.addScaledVector(sh.vel, dt);
        const floor = Math.max(getTerrainHeight(sh.pos.x, sh.pos.z), 0) + 0.02;
        if (sh.pos.y < floor && sh.vel.y < 0) {
          sh.pos.y = floor;
          sh.vel.y *= -0.32;
          sh.vel.x *= 0.55; sh.vel.z *= 0.55;
          sh.spin *= 0.4;
        }
        sh.rot += sh.spin * dt;
        this.shellDummy.position.copy(sh.pos);
        if (sh.life <= 0) this.shellDummy.position.y = -999;
        this.shellDummy.rotation.set(sh.rot, sh.rot * 0.7, 0);
        this.shellDummy.updateMatrix();
        this.shellMesh.setMatrixAt(i, this.shellDummy.matrix);
      }
      if (dirty) this.shellMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private refreshPlayerWeapon(): void {
    this.playerWeapon.clear();
    const slot = this.slots[this.activeSlot];
    if (slot) {
      // punho da arma encaixado na mão direita; coronha perto do ombro
      const grip = WEAPON_MODEL_SPECS[slot.id].grip;
      this.playerWeapon.position.set(-0.2 - grip.x, 1.34 - grip.y, 0.34 - grip.z);
    }
    if (slot) this.playerWeapon.add(buildWeaponMesh(WEAPONS[slot.id], this.weaponSkins[slot.id] ?? 'padrao', slot.attachments ?? []));
  }

  /* ================= combate do jogador ================= */
  private tryFire(firstPress = false): void {
    if (this.phase !== 'ground' || this.paused || this.hp <= 0) return;
    if (this.fireCd > 0 || this.reloadLeft > 0 || this.healLeft > 0 || this.drawLeft > 0) return;
    const slot = this.slots[this.activeSlot];

    if (!slot) {
      // soco
      this.fireCd = 0.45;
      this.host.sfx('tone', 'punch');
      const origin = this.headPos();
      const dir = this.aimDirection();
      for (const bot of this.bots) {
        if (!bot.alive || bot.team !== 'enemy') continue;
        const chest = bot.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
        if (origin.distanceTo(chest) < 2.6 && angleBetween(dir as Vec3Like, chest.clone().sub(origin) as Vec3Like) < 0.7) {
          this.damageBot(bot, 14, true, false);
          break;
        }
      }
      return;
    }

    const def = WEAPONS[slot.id];
    if (!def.auto && !firstPress) return;
    if (slot.ammo <= 0) {
      this.host.sfx('tone', 'empty');
      this.reload();
      this.fireCd = 0.3;
      return;
    }
    slot.ammo -= 1; // tranco vem do kick contínuo, sem reiniciar ação
    if (this.gameMode === 'training') {
      this.training.shots += 1;
      slot.reserve = 9999; // munição infinita no treino
    }
    this.fireCd += def.fireInterval; // acumulador: cadência igual em 30/60/120Hz
    this.kickAt = this.time;
    this.kickStrength = Math.max(0.45, Math.min(1.7, def.recoil / 0.011));
    this.host.sfx('shot', (slot.attachments ?? []).includes('silencer') ? `${def.id}:sil` : def.id);
    this.recentShots.push({ x: this.playerPos.x, z: this.playerPos.z, t: this.time });

    this.flashWeapon(this.playerWeapon, this.kickStrength);
    this.spawnShell(this.playerWeapon, this.facing);
    const settings = this.host.getSettings();
    const ray = this.aimRay();
    const origin = ray.origin;
    let baseDir = ray.dir;

    // Mira que gruda: puxa o tiro para o alvo dentro do cone.
    let assistStuck = false;
    const target = this.bestAimTarget();
    if (target && settings.aimAssist > 0) {
      // target.point já é cabeça quando o arrasto subiu pra capa,
      // senão peito — sem puxar de volta para baixo.
      const assisted = applyAimAssist(
        baseDir as Vec3Like,
        target.point.clone().sub(origin) as Vec3Like,
        settings.aimAssist,
      );
      assistStuck = assisted.stuck;
      baseDir = new THREE.Vector3(assisted.dir.x, assisted.dir.y, assisted.dir.z);
    }

    const spread = this.currentAimSpread(assistStuck);

    for (let pellet = 0; pellet < def.pellets; pellet++) {
      const dir = baseDir.clone();
      if (spread > 0) {
        const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(dir, up).normalize();
        const trueUp = new THREE.Vector3().crossVectors(right, dir).normalize();
        // disco, não quadrado: raio sqrt(u) distribui igual na área
        const ang = this.rng() * Math.PI * 2;
        const rad = Math.sqrt(this.rng()) * spread;
        dir.addScaledVector(right, Math.cos(ang) * rad)
          .addScaledVector(trueUp, Math.sin(ang) * rad)
          .normalize();
      }
      this.fireRay(origin, dir, def, pellet === 0);
    }
    // Recuo entra DEPOIS do tiro: o primeiro tiro vai no centro da
    // mira e os seguintes sobem, como no BR mobile.
    this.recoil = recoilAfterShot(this.recoil, def, recoilMult(slot.attachments ?? []));
    this.recoilYaw = Math.max(-0.018, Math.min(0.018,
      this.recoilYaw + (this.rng() - 0.5) * def.recoil * 0.6));
    this.recoilRoll = (this.rng() - 0.5) * 0.05;
    this.bloom = bloomAfterShot(this.bloom, def);
    if (slot.ammo === 0) this.reload();
    this.emitSnapshot();
  }

  private fireRay(origin: THREE.Vector3, dir: THREE.Vector3, def: WeaponDef, firstPellet = true): void {
    let bestDist = def.range;
    let hitBot: Bot | null = null;
    let headshot = false;
    for (const bot of this.bots) {
      if (!bot.alive || bot.team !== 'enemy' || bot.state === 'plane') continue;
      const bs = bot.group.scale.x;
      const hh = this.botHitHeights(bot);
      const headC = bot.pos.clone().add(new THREE.Vector3(0, (hh.head + 0.05) * bs, 0));
      const bodyC = bot.pos.clone().add(new THREE.Vector3(0, (hh.chest - 0.06) * bs, 0));
      const tHead = this.raySphere(origin, dir, headC, 0.3 * bs);
      const tBody = this.raySphere(origin, dir, bodyC, 0.52 * bs);
      const t = Math.min(tHead, tBody);
      if (t < bestDist) {
        bestDist = t;
        hitBot = bot;
        headshot = tHead <= tBody;
      }
    }
    // Parte 3: Parede Tempestade e veículos também recebem tiros
    let hitWall: (typeof this.iceWalls)[number] | null = null;
    let iceDist = Infinity;
    for (const wall of this.iceWalls) {
      const t = this.rayAabb(origin, dir, wall.aabb);
      if (t > 0.3 && t < iceDist) { iceDist = t; hitWall = wall; }
    }
    let hitVehicle: VehicleState | null = null;
    let vehicleDist = Infinity;
    for (const v of this.vehicles) {
      if (v.destroyed) continue;
      const dims = getVehicleColliderDims(v.def.kind);
      const center = new THREE.Vector3(v.x, v.y + dims.h * 0.55, v.z);
      const t = this.raySphere(origin, dir, center, Math.max(dims.hw, dims.hl) * 0.92);
      if (t > 0.5 && t < vehicleDist) { vehicleDist = t; hitVehicle = v; }
    }
    const wallDist = Math.min(this.wallHitDistance(origin, dir, bestDist), iceDist, vehicleDist);
    // terreno
    let terrainDist = Infinity;
    const steps = 40;
    for (let i = 1; i <= steps; i++) {
      const t = (bestDist * i) / steps;
      const p = origin.clone().addScaledVector(dir, t);
      if (p.y < getTerrainHeight(p.x, p.z)) {
        // bisseção: tracer/impacto param na superfície, não enterrados
        let lo = (bestDist * (i - 1)) / steps; let hi = t;
        for (let k = 0; k < 7; k++) {
          const mid = (lo + hi) / 2;
          const mp = origin.clone().addScaledVector(dir, mid);
          if (mp.y < getTerrainHeight(mp.x, mp.z)) hi = mid; else lo = mid;
        }
        terrainDist = hi;
        break;
      }
    }
    const endDist = Math.min(bestDist, wallDist, terrainDist);
    const end = origin.clone().addScaledVector(dir, endDist);
    this.tracer(this.muzzleWorld(), end);
    if (endDist < def.range) {
      const kind = hitBot && bestDist <= wallDist && bestDist <= terrainDist ? 'flesh'
        : hitVehicle && vehicleDist <= wallDist && vehicleDist <= terrainDist ? 'metal'
        : hitWall && iceDist <= terrainDist ? 'ice'
        : terrainDist <= wallDist ? 'ground' : 'wall';
      this.spawnImpact(end, dir, kind);
    }

    if (!hitBot || bestDist > wallDist) {
      // acertou parede de gelo ou veículo (o que estiver mais perto)
      if (hitWall && iceDist <= vehicleDist && iceDist <= terrainDist && iceDist < def.range) {
        const dmg = damageAtDistance(def, iceDist);
        this.damageIceWall(hitWall, dmg);
        if (firstPellet) this.host.sfx('hit', false);
        return;
      }
      if (hitVehicle && vehicleDist <= terrainDist && vehicleDist < def.range) {
        const dmg = damageAtDistance(def, vehicleDist) * 1.15;
        this.damageVehicle(hitVehicle, dmg, true);
        const proj = end.clone().project(this.host.camera);
        this.host.onEvent({
          type: 'hit', damage: Math.round(dmg), headshot: false, killed: hitVehicle.destroyed,
          x: (proj.x * 0.5 + 0.5) * 100, y: (-proj.y * 0.5 + 0.5) * 100,
        });
        if (firstPellet) this.host.sfx('hit', false);
        return;
      }
    }
    if (hitBot && bestDist <= wallDist && bestDist <= terrainDist) {
      if (headshot) this.stats.headshots += 1;
      const dmg = damageAtDistance(def, bestDist) * (headshot ? def.headshotMult : 1);
      const killed = this.damageBot(hitBot, dmg, true, headshot);
      const proj = end.clone().project(this.host.camera);
      this.host.onEvent({
        type: 'hit', damage: Math.round(dmg), headshot, killed,
        x: (proj.x * 0.5 + 0.5) * 100, y: (-proj.y * 0.5 + 0.5) * 100,
      });
      if (firstPellet) this.host.sfx('hit', headshot);
    }
  }

  /** Aplica dano num bot. Retorna true se morreu. */
  damageBot(bot: Bot, damage: number, byPlayer: boolean, headshot = false, killerName?: string, attacker?: Bot): boolean {
    if (headshot && !bot.zombie) damage *= 1 - helmetHeadshotReduction(bot.helmetLevel ?? 0);
    else if (!bot.zombie) damage *= 1 - vestDamageReduction(bot.vestLevel ?? 0);
    if (!bot.alive) return false;
    if (this.gameMode === 'training' && bot.training) {
      // alvo do treino: pontua, cai e renasce — sem feed nem abate de partida
      const dist = this.playerPos.distanceTo(bot.pos);
      const pts = trainingHitPoints(damage, headshot, dist);
      this.training.score += pts;
      this.training.hits += 1;
      if (headshot) { this.training.headshots += 1; this.stats.headshots += 1; }
      this.stats.damageDealt += damage;
      bot.hp -= damage;
      const down = bot.hp <= 0;
      if (down) {
        bot.alive = false;
        bot.respawnAt = this.time + 1.4;
        bot.group.rotation.x = -Math.PI / 2;
        bot.group.position.y = bot.pos.y + 0.3;
      }
      this.emitSnapshot();
      return down;
    }
    if (this.gameMode === 'zombies' && bot.zombie) {
      if (byPlayer) {
        this.stats.damageDealt += Math.min(damage, bot.hp);
        this.addZombiePoints(ZOMBIE_HIT_POINTS);
      }
      if (attacker?.human) {
        attacker.human.stats.damageDealt += Math.min(damage, bot.hp);
        this.addHumanZombiePoints(attacker.human, ZOMBIE_HIT_POINTS);
      }
      bot.hp -= damage;
      if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
      if (bot.hp > 0) return false;
      bot.hp = 0;
      bot.alive = false;
      bot.group.rotation.x = -Math.PI / 2;
      bot.group.position.y = bot.pos.y + 0.35 * bot.group.scale.x;
      if (bot.nameSprite) bot.nameSprite.visible = false;
      const def = ZOMBIES[bot.zombie];
      if (attacker?.human) {
        attacker.human.kills += 1;
        if (headshot) attacker.human.stats.headshots += 1;
        this.addHumanZombiePoints(attacker.human, (bot.zombiePoints ?? def.points)
          + (headshot ? ZOMBIE_HEADSHOT_KILL_BONUS : 0));
      }
      if (byPlayer) {
        this.kills += 1;
        this.addZombiePoints((bot.zombiePoints ?? def.points)
          + (headshot ? ZOMBIE_HEADSHOT_KILL_BONUS : 0));
        if (bot.zombie === 'chefao') {
          this.banner('👹 CHEFÃO DO CAIS DERROTADO!', `+${bot.zombiePoints ?? def.points} pontos · a horda recua...`);
          this.host.sfx('victory');
        }
      } else if (bot.zombie === 'chefao') {
        this.feed(`👹 ${killerName ?? 'Seu esquadrão'} derrubou o Chefão do Cais!`);
        this.host.sfx('victory');
      }
      this.emitSnapshot();
      return true;
    }
    if (this.gameMode === 'zombies' && bot.team === 'ally') {
      if (bot.downed) return false;
      let dmgAlly = damage;
      if (bot.shield > 0) {
        const absorbed = Math.min(bot.shield, dmgAlly);
        bot.shield -= absorbed;
        dmgAlly -= absorbed;
      }
      bot.hp -= dmgAlly;
      if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
      if (bot.hp > 0) return false;
      bot.hp = 0;
      bot.downed = true;
      if (bot.human) {
        bot.human.downs += 1;
        this.netEventTo(bot.human, { type: 'banner', title: '🆘 VOCÊ CAIU!', sub: `Seus aliados vêm te resgatar — aguente ${ZOMBIE_DOWN_SECONDS}s` });
        this.netEventTo(bot.human, { type: 'sfx', name: 'warning' });
      }
      bot.downTimer = ZOMBIE_DOWN_SECONDS;
      bot.reviveProgress = 0;
      bot.combatBot = null;
      bot.group.rotation.x = -Math.PI / 2;
      bot.group.position.y = bot.pos.y + 0.35;
      this.feed(`🆘 ${bot.name} caiu! Resgate em ${ZOMBIE_DOWN_SECONDS}s`);
      this.banner(`🆘 ${bot.name} caiu!`, 'Segure o botão de resgate perto dele');
      this.host.sfx('warning');
      this.checkZombieDefeat();
      this.emitSnapshot();
      return true;
    }
    if (byPlayer) this.stats.damageDealt += Math.min(damage, bot.hp + bot.shield);
    if (attacker?.human) attacker.human.stats.damageDealt += Math.min(damage, bot.hp + bot.shield);
    if (bot.human) this.netEventTo(bot.human, { type: 'hurt', fromAngle: 0 });
    let dmg = damage;
    if (bot.shield > 0) {
      const absorbed = Math.min(bot.shield, dmg);
      bot.shield -= absorbed;
      dmg -= absorbed;
    }
    bot.hp -= dmg;
    if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
    if (bot.hp > 0) return false;
    bot.hp = 0;
    bot.alive = false;
    bot.group.rotation.x = -Math.PI / 2;
    bot.group.position.y = bot.pos.y + 0.35;
    bot.chute.visible = false;
    if (bot.nameSprite) bot.nameSprite.visible = false;
    // caixa de loot do eliminado (só Battle Royale)
    if (bot.state === 'ground' && this.gameMode === 'br') {
      this.addLoot('crate', bot.pos.x + 0.8, bot.pos.z + 0.4, bot.weapon?.id, 40 + Math.floor(this.rng() * 60));
    }
    const killer = byPlayer ? this.nickname : (killerName ?? 'Zona');
    this.feed(`💀 ${killer} eliminou ${bot.name}${headshot ? ' (headshot!)' : ''}`);
    if (byPlayer) {
      this.kills += 1;
      if (this.gameMode === 'cs') {
        this.csCoins = Math.min(CS_MAX_COINS, this.csCoins + CS_KILL_COINS);
        this.toast(`Abate! +${CS_KILL_COINS} 🪙 do round (${this.kills} no total)`);
      } else {
        this.toast(`Abate confirmado! ${this.kills} no total`);
      }
    }
    if (attacker?.human) {
      attacker.human.kills += 1;
      if (headshot) attacker.human.stats.headshots += 1;
      this.netEventTo(attacker.human, {
        type: 'toast',
        text: this.gameMode === 'cs'
          ? `Abate! +${CS_KILL_COINS} 🪙 do round (${attacker.human.kills} no total)`
          : `Abate confirmado! ${attacker.human.kills} no total`,
      });
    }
    if (this.gameMode === 'cs') {
      bot.csDeaths += 1;
      const killerBot = attacker ?? this.bots.find((b) => b.name === killerName);
      if (killerBot) {
        killerBot.csKills += 1;
        killerBot.csCoins = Math.min(CS_MAX_COINS, killerBot.csCoins + CS_KILL_COINS);
      }
      this.csCheckRoundEnd();
    } else {
      setTimeout(() => { bot.group.visible = false; }, 6000);
      this.checkWin();
      // Parte 13: esquadrão inteiro caiu (anfitrião já morto) = derrota
      if (this.netRole === 'host' && this.gameMode === 'br' && this.hp <= 0
        && !this.endSent && this.enemiesAlive() > 0
        && !this.bots.some((b) => b.alive && b.team === 'ally')) {
        this.finishMatch({
          placement: resultPlacement(this.aliveCount(), this.enemiesAlive()),
          totalPlayers: TOTAL_PLAYERS,
          kills: this.kills, coinsCollected: this.coinsCollected,
          won: false, quit: false,
        });
      }
    }
    this.emitSnapshot();
    return true;
  }

  /** Aplica dano no jogador (bots, zona, queda). */
  damagePlayer(damage: number, sourceName = 'Zona', fromPos?: THREE.Vector3, attacker?: Bot, headshot = false): void {
    if (headshot) damage *= 1 - helmetHeadshotReduction(this.helmetLevel);
    else if (sourceName !== 'Zona' && sourceName !== 'Queda') damage *= 1 - vestDamageReduction(this.vestLevel);
    if (this.phase === 'ended') return;
    if (this.gameMode === 'zombies' && this.playerDowned) return;
    if (this.hp <= 0) return;
    if (this.driving && sourceName !== 'Zona' && sourceName !== 'Queda'
      && !sourceName.startsWith('Explosão') && !sourceName.startsWith('Sua granada')) {
      const vehicle = this.driving;
      this.damageVehicle(vehicle, damage * 1.4, false);
      damage *= 0.3;
      if (this.hp <= 0) return;
    }
    let dmg = damage;
    if (this.shield > 0 && sourceName !== 'Zona' && sourceName !== 'Queda') {
      const absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed;
      dmg -= absorbed;
    }
    this.hp -= dmg;
    if (attacker?.human) attacker.human.stats.damageDealt += damage;
    if (sourceName !== 'Zona') this.host.sfx('hurt');
    let fromAngle = 0;
    if (fromPos) {
      const to = Math.atan2(-(fromPos.x - this.playerPos.x), -(fromPos.z - this.playerPos.z));
      fromAngle = to - this.yaw;
    }
    this.host.onEvent({ type: 'hurt', fromAngle });
    if (this.hp <= 0 && this.explore) {
      this.hp = 200; this.shield = this.character.startShield;
      this.playerPos.set(205, Math.max(this.host.supportHeight(205, 20, 86), 0.15), 86);
      this.playerVel.x = 0; this.playerVel.z = 0; this.vy = 0;
      this.toast('🧭 Você voltou para Pochinok — exploração livre');
      this.emitSnapshot();
      return;
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.feed(`💀 ${sourceName} eliminou ${this.nickname}`);
      if (this.gameMode === 'cs') {
        this.csDeaths += 1;
        const killerBot = attacker ?? this.bots.find((b) => b.name === sourceName);
        if (attacker?.human) {
          attacker.human.kills += 1;
          this.netEventTo(attacker.human, { type: 'toast', text: `Abate! +${CS_KILL_COINS} 🪙 do round (${attacker.human.kills} no total)` });
        }
        if (killerBot) {
          killerBot.csKills += 1;
          killerBot.csCoins = Math.min(CS_MAX_COINS, killerBot.csCoins + CS_KILL_COINS);
        }
        this.firing = false;
        this.scoped = false;
        if (!this.host.hero.playAction('death')) this.host.hero.group.rotation.x = -Math.PI / 2;
        this.banner('Você caiu neste round 💀', 'Assista seu time — você volta no próximo round');
        this.csCheckRoundEnd();
      } else if (this.gameMode === 'zombies') {
        this.playerDowned = true;
        this.playerDownTimer = ZOMBIE_DOWN_SECONDS;
        this.zDowns += 1;
        this.firing = false;
        this.scoped = false;
        if (!this.host.hero.playAction('death')) this.host.hero.group.rotation.x = -Math.PI / 2;
        this.feed(`🆘 ${sourceName} derrubou ${this.nickname}`);
        this.banner('🆘 VOCÊ CAIU!', `Seus aliados vêm te resgatar — aguente ${ZOMBIE_DOWN_SECONDS}s`);
        this.host.sfx('warning');
        this.checkZombieDefeat();
      } else if (this.gameMode === 'br') {
        const squadAlive = this.bots.some((b) => b.alive && b.team === 'ally');
        if (this.netRole === 'host' && squadAlive && this.enemiesAlive() > 0) {
          // Parte 13: anfitrião caiu, mas o esquadrão continua — especta
          this.firing = false;
          this.scoped = false;
          if (!this.host.hero.playAction('death')) this.host.hero.group.rotation.x = -Math.PI / 2;
          this.banner('Você caiu 💀', 'Assista seu esquadrão — a partida continua!');
        } else {
          this.finishMatch({
            placement: resultPlacement(this.aliveCount(), this.enemiesAlive()),
            totalPlayers: TOTAL_PLAYERS,
            kills: this.kills, coinsCollected: this.coinsCollected, won: false, quit: false,
          });
        }
      }
    }
    this.emitSnapshot();
  }

  private checkWin(): void {
    if (this.gameMode !== 'br' || this.explore) return;
    if (this.phase !== 'ground' || this.endSent) return;
    if (this.hp <= 0 && this.netRole !== 'host') return;
    if (this.enemiesAlive() === 0
      && (this.hp > 0 || this.bots.some((b) => b.alive && b.team === 'ally'))) {
      this.finishMatch({
        placement: 1, totalPlayers: TOTAL_PLAYERS,
        kills: this.kills, coinsCollected: this.coinsCollected, won: true, quit: false,
      });
    }
  }

  /** Parte 13: resultado do BR online para cada convidado do esquadrão. */
  private buildNetBrResults(result: MatchResult): void {
    if (this.netRole !== 'host' || this.gameMode !== 'br') return;
    this.netEnded = true;
    for (const bot of this.bots) {
      if (!bot.human) continue;
      const human = bot.human;
      const stats: MatchStats = {
        ...human.stats, onlineMatches: 1,
        onlineWins: result.won && !result.quit ? 1 : 0,
      };
      const guestResult: MatchResult = {
        placement: result.placement,
        totalPlayers: TOTAL_PLAYERS,
        kills: human.kills,
        coinsCollected: human.coinsCollected,
        won: result.won,
        quit: result.quit,
        stats,
      };
      this.netEndResults.set(human.id, guestResult);
    }
  }

  private finishMatch(result: MatchResult, immediate = false): void {
    if (this.endSent) return;
    this.buildNetBrResults(result);
    result.stats = { ...this.stats };
    this.endResult = result;
    this.phase = 'ended';
    this.firing = false;
    this.scoped = false;
    if (result.won) { this.host.sfx('victory'); this.host.hero.playAction('cheer'); }
    else if (!result.quit) this.host.sfx('defeat');
    if (immediate) {
      this.endSent = true;
      this.host.onEnd(result);
    } else {
      this.endDelay = 1.6;
    }
    this.emitSnapshot();
  }

  /* ================= laço principal ================= */
  update(dt: number, t: number): void {
    if (this.disposed) return;
    // efeitos sempre animam, mesmo pausado/fim
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.life -= dt;
      (tr.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, tr.life / ((tr.mesh.userData.maxLife as number) ?? 0.09)) * 0.85;
      if (tr.life <= 0) {
        tr.mesh.visible = false;
        if (this.tracerPool.length < 64) this.tracerPool.push(tr.mesh);
        else {
          tr.mesh.removeFromParent();
          (tr.mesh.material as THREE.Material).dispose();
        }
        this.tracers.splice(i, 1);
      }
    }
    if (this.paused) return;
    this.time += dt;
    this.updateShotFx(dt);
    this.adsBlend = damp(this.adsBlend, this.scoped ? 1 : 0, 11, dt);
    this.recoilYaw *= Math.exp(-8 * dt);
    if (this.netRole === 'guest') {
      this.mirrorUpdate(dt, t);
      this.snapshotTimer -= dt;
      if (this.snapshotTimer <= 0) {
        this.snapshotTimer = 0.1;
        this.emitSnapshot();
      }
      return;
    }
    this.recoil = recoilRecovered(this.recoil, dt);
    this.bloom = bloomRecovered(this.bloom, dt);

    if (this.endDelay > 0) {
      this.endDelay -= dt;
      if (this.endDelay <= 0 && this.endResult && !this.endSent) {
        this.endSent = true;
        this.host.onEnd(this.endResult);
      }
    }

    switch (this.phase) {
      case 'prep': {
        // v32: pré-jogo dentro da cabine, contagem com jogadores prontos
        this.prepLeft -= dt;
        if (this.playerReady && this.readyCount() >= TOTAL_PLAYERS) {
          this.prepLeft = Math.min(this.prepLeft, 3);
        }
        this.cabin.update(t, Math.max(0, this.prepLeft));
        this.updateCabinCamera(t);
        if (this.prepLeft <= 0) this.startFlight();
        break;
      }
      case 'plane': {
        this.advancePlane(dt, t);
        this.playerPos.copy(this.planePos);
        this.updatePlaneCamera(dt);
        if (this.planeT >= 1) this.jumpFromPlane();
        break;
      }
      case 'falling':
      case 'chute': {
        this.advancePlane(dt, t);
        this.updateFalling(dt, t);
        break;
      }
      case 'ground': {
        this.advancePlane(dt, t);
        this.updateGroundPlayer(dt, t);
        break;
      }
      case 'ended': {
        const a = t * 0.35;
        const center = this.playerPos.clone().add(new THREE.Vector3(0, 1.2, 0));
        this.host.camera.position.set(
          center.x + Math.sin(a) * 7.5, center.y + 3.2, center.z + Math.cos(a) * 7.5,
        );
        this.host.camera.lookAt(center);
        if (this.endResult?.won) this.host.hero.update(t, 0);
        break;
      }
    }

    this.abilityCd = Math.max(0, this.abilityCd - dt);
    this.pulseLeft = Math.max(0, this.pulseLeft - dt);
    this.updateBotPulse(dt);
    if (this.gameMode === 'cs') this.updateContraSquad(dt);
    if (this.gameMode === 'training') this.updateTraining(dt);
    if (this.gameMode === 'zombies') this.updateZombieMode(dt);
    if (this.lantern) {
      this.lantern.position.copy(this.playerPos).add(new THREE.Vector3(0, 3.2, 0));
    }
    if (this.phase !== 'prep') {
      this.updatePart3(dt);
      this.updateBots(dt, t);
      if (this.gameMode === 'br' && !this.explore) {
        this.updateZone(dt);
        this.updateAirdrop(dt);
        this.updateLootVisuals(dt, t);
      }
    }
    this.updateCameraFov(dt);

    this.snapshotTimer -= dt;
    if (this.snapshotTimer <= 0) {
      this.snapshotTimer = 0.1;
      this.emitSnapshot();
    }
  }

  private syncPlaneMesh(): void {
    this.plane.position.copy(this.planePos);
    this.plane.position.y += Math.sin(this.time * 0.9) * 0.35;
  }

  private advancePlane(dt: number, t = this.time): void {
    if (this.plane.visible) this.jumpPlane.update(t, dt);
    if (this.planeT >= 1.15) { this.plane.visible = false; return; }
    const speed = 58;
    this.planePos.addScaledVector(this.planeDir, speed * dt);
    this.planeT += (speed * dt) / 1120;
    this.syncPlaneMesh();
    for (const bot of this.bots) {
      if (bot.state === 'plane' && this.planeT >= bot.jumpAt) {
        bot.state = 'falling';
        bot.chuteOpen = 0;
        bot.chute.visible = false;
        bot.pos.copy(this.planePos).add(new THREE.Vector3((this.rng() - 0.5) * 8, -3, (this.rng() - 0.5) * 8));
        bot.group.visible = true;
        if (bot.nameSprite) bot.nameSprite.visible = false;
      }
    }
  }

  private updateFalling(dt: number, t = this.time): void {
    const groundY = Math.max(getTerrainHeight(this.playerPos.x, this.playerPos.z), 0);
    const altitude = this.playerPos.y - groundY;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wishX = -sin * this.moveY + cos * this.moveX;
    const wishZ = -cos * this.moveY - sin * this.moveX;

    if (this.phase === 'falling') {
      this.fallVel.y = Math.max(-34, this.fallVel.y - 30 * dt);
      this.fallVel.x = lerp(this.fallVel.x, wishX * 26, dt * 1.4);
      this.fallVel.z = lerp(this.fallVel.z, wishZ * 26, dt * 1.4);
      if (altitude < 58) this.deployChute();
    } else {
      this.fallVel.y = lerp(this.fallVel.y, -7.2, dt * 3);
      this.fallVel.x = lerp(this.fallVel.x, wishX * 13, dt * 2.2);
      this.fallVel.z = lerp(this.fallVel.z, wishZ * 13, dt * 2.2);
    }
    this.playerPos.addScaledVector(this.fallVel, dt);
    this.playerPos.x = clamp(this.playerPos.x, -620, 620);
    this.playerPos.z = clamp(this.playerPos.z, -620, 620);

    const support = Math.max(this.host.supportHeight(this.playerPos.x, this.playerPos.y, this.playerPos.z), 0.15);
    if (this.playerPos.y <= support) {
      this.playerPos.y = support;
      const impact = Math.abs(this.fallVel.y);
      this.phase = 'ground';
      this.landedAt = this.time;
      this.playerChute.visible = false;
      this.grounded = true;
      this.vy = 0;
      this.pitch = clamp(this.pitch, 0.05, 0.6);
      if (impact > 16 && !this.noFallDamage) this.damagePlayer(Math.min(120, (impact - 12) * 6), 'Queda');
      this.noFallDamage = false;
      this.banner('Você pousou com a Mini Uzi!', '120 munições no total · ache uma arma melhor nas casas');
      this.host.sfx('pickup');
      this.emitSnapshot();
    }

    // visual: queda livre deitado, paraquedas em pé
    const hero = this.host.hero;
    if (this.phase === 'falling') {
      hero.group.rotation.x = lerp(hero.group.rotation.x, 1.25, dt * 4);
      hero.group.position.y = 0.4;
    } else {
      hero.group.rotation.x = lerp(hero.group.rotation.x, 0, dt * 4);
      hero.group.position.y = 0;
    }
    hero.update(t, 0, 0, false, {
      airborne: true,
      verticalVelocity: this.fallVel.y,
      speedMps: Math.hypot(this.fallVel.x, this.fallVel.z),
      strafe: this.moveX,
      pitch: this.pitch,
    });
    this.facing = this.yaw + Math.PI;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;

    if (this.phase === 'chute') {
      this.chuteOpen = chuteOpenStep(this.chuteOpen, dt);
      this.playerChuteRig.update(t, this.chuteOpen, this.moveX);
    }
    const camDist = this.phase === 'chute' ? 11.5 : 8.5;
    const camPos = new THREE.Vector3(
      this.playerPos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * camDist,
      this.playerPos.y + 3.0 + Math.sin(this.pitch) * camDist,
      this.playerPos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * camDist,
    );
    this.host.camera.position.lerp(camPos, Math.min(1, dt * 6));
    this.host.camera.lookAt(this.playerPos.clone().add(new THREE.Vector3(0, 0.6, 0)));
  }

  /* ================= Parte 3: laço de veículos/tirolesa/voo/efeitos ================= */
  private updatePart3(dt: number): void {
    this.grenadeCd = Math.max(0, this.grenadeCd - dt);
    this.wallCd = Math.max(0, this.wallCd - dt);
    // Parede de gel: +1 automática a cada WALL_RECHARGE_SECONDS, até o teto.
    // Vale BR/CS (round lutando)/zumbis/treino; não conta no avião/preparo.
    if (this.phase === 'ground' && this.hp > 0 && this.wallItems < WALL_MAX_CARRIED
      && !(this.gameMode === 'cs' && this.csPhase !== 'fight')) {
      this.wallRechargeT += dt;
      if (this.wallRechargeT >= WALL_RECHARGE_SECONDS) {
        this.wallRechargeT = 0;
        this.wallItems += 1;
        this.toast(`🧊 +1 Parede de gel (${this.wallItems}/${WALL_MAX_CARRIED})`);
        this.emitSnapshot();
      }
    } else if (this.wallItems >= WALL_MAX_CARRIED) {
      this.wallRechargeT = 0;
    }
    // v33: helicóptero sem piloto desacelera o rotor e pousa suave se
    // o piloto pulou de paraquedas (não fica congelado no ar).
    for (const v of this.vehicles) {
      if ((v.def.kind !== 'helicopter' && v.def.kind !== 'fighter') || v.occupied) continue;
      if (v.rotorSpeed > 0.015 || Math.abs(v.vy) > 0.05
        || Math.hypot(v.speed, v.strafeSpeed ?? 0) > 0.05
        || !canExitHelicopter(v, this.colliders())) {
        if (v.def.kind === 'fighter') stepFighterJet(v, 0, 0, 0, false, dt, this.colliders());
        else stepHelicopter(v, 0, 0, 0, 0, false, dt, this.colliders());
        this.host.vehicleVisuals?.()?.updateVisual(v);
      }
    }
    // projéteis (granadas)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.fuse -= dt;
      pr.vel.y -= 22 * dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);
      pr.mesh.rotation.x += dt * 9;
      const groundY = Math.max(getTerrainHeight(pr.pos.x, pr.pos.z), WATER_LEVEL);
      let boom = pr.fuse <= 0 || pr.pos.y <= groundY + 0.12;
      if (!boom) {
        for (const w of this.host.walls()) {
          if (pr.pos.x > w.minX && pr.pos.x < w.maxX && pr.pos.y > w.minY && pr.pos.y < w.maxY
            && pr.pos.z > w.minZ && pr.pos.z < w.maxZ) { boom = true; break; }
        }
      }
      if (!boom) {
        for (const wall of this.iceWalls) {
          const w = wall.aabb;
          if (pr.pos.x > w.minX && pr.pos.x < w.maxX && pr.pos.y > w.minY && pr.pos.y < w.maxY
            && pr.pos.z > w.minZ && pr.pos.z < w.maxZ) { boom = true; break; }
        }
      }
      if (boom) {
        pr.mesh.removeFromParent();
        this.projectiles.splice(i, 1);
        this.explode(pr.pos.clone(), pr.owner);
      }
    }
    // paredes de gelo: derretem com o tempo
    for (let i = this.iceWalls.length - 1; i >= 0; i--) {
      const wall = this.iceWalls[i];
      wall.life -= dt;
      if (wall.life < 2) wall.mesh.scale.y = Math.max(0.05, wall.life / 2);
      if (wall.life <= 0) {
        wall.mesh.removeFromParent();
        this.iceWalls.splice(i, 1);
      }
    }
    // efeitos de explosão
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      const t = 1 - Math.max(0, fx.life) / fx.maxLife;
      fx.mesh.scale.setScalar(0.4 + t * fx.grow);
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - t);
      if (fx.life <= 0) {
        fx.mesh.removeFromParent();
        this.effects.splice(i, 1);
      }
    }
  }

  private followCamera(dist: number, height: number, dt: number, usePitch = false): void {
    // v51: no voo, arrastar p/ cima/baixo mexe a câmera de verdade
    // (antes o pitch mudava mas a câmera ignorava — controle "bugado").
    const horiz = usePitch ? dist * Math.cos(this.pitch * 0.55) : dist;
    const camPos = new THREE.Vector3(
      this.playerPos.x + Math.sin(this.yaw) * horiz,
      this.playerPos.y + height + (usePitch ? Math.sin(this.pitch) * dist * 0.55 : 0),
      this.playerPos.z + Math.cos(this.yaw) * horiz,
    );
    const floorY = Math.max(getTerrainHeight(camPos.x, camPos.z), 0) + 0.6;
    camPos.y = Math.max(camPos.y, floorY);
    const anchor = this.camScratchA.set(this.playerPos.x, this.playerPos.y + 1.3, this.playerPos.z);
    const clear = this.clearCameraPos(anchor, camPos);
    // v61 (voo travando): o encaixe antigo disparava pelo ATRASO da
    // câmera — a 38–72 m/s o lerp ficava >3,2 m atrás do alvo e a
    // câmera teleportava quase todo frame (solavanco). Agora ela
    // acompanha o deslocamento do alvo (feed-forward, sem atraso) e
    // só suaviza o resíduo; encaixe direto só quando o ponto livre
    // PULA de verdade (parede/carro entrou no caminho — v59).
    const cam = this.host.camera.position;
    if (!this.camPrevClear) {
      cam.copy(clear);
      this.camPrevClear = clear.clone();
    } else {
      const jump = this.camScratchB.copy(clear).sub(this.camPrevClear);
      if (jump.length() > 3.2) {
        cam.copy(clear);
      } else {
        cam.add(jump);
        cam.lerp(clear, 1 - Math.exp(-14 * dt));
      }
      this.camPrevClear.copy(clear);
    }
    this.host.camera.lookAt(anchor);
  }

  /** v58: batida joga a pessoa longe e p/ cima — dano e voo crescem
   *  com a velocidade/massa; vale bot, jogador e convidado online. */
  private applyVehicleRunOver(
    v: VehicleState, driverTeam: 'ally' | 'enemy', byPlayer: boolean,
    driverName: string, attacker?: Bot,
  ): void {
    if ((v.def.kind === 'helicopter' || v.def.kind === 'fighter') && !canExitHelicopter(v, this.colliders())) return;
    const speed = Math.hypot(v.vx, v.vz);
    const imp = vehicleRunOverImpulse(speed, v.def.kind);
    // v59: devagar/aliado não atravessa a pessoa: empurra p/ fora
    // do carro e freia, sem dano (antes sobrepunha e passava).
    const dirX = speed > 0.01 ? v.vx / speed : Math.sin(v.yaw);
    const dirZ = speed > 0.01 ? v.vz / speed : Math.cos(v.yaw);
    let hitAny = false;
    for (const bot of this.bots) {
      if (!bot.alive || bot.state !== 'ground') continue;
      if (bot.team === driverTeam || imp.damage <= 0) {
        if (!bot.human?.driving && vehicleHitsPoint(v, bot.pos, 0.1)) {
          const dx = bot.pos.x - v.x; const dz = bot.pos.z - v.z;
          const d = Math.max(0.2, Math.hypot(dx, dz));
          bot.pos.x += (dx / d) * 0.55;
          bot.pos.z += (dz / d) * 0.55;
          v.speed *= 0.82; v.vx *= 0.82; v.vz *= 0.82;
        }
        continue;
      }
      if (attacker && bot === attacker) continue;
      if (bot.human?.driving) continue; // sentado em veículo não é atropelado
      if ((this.runOverCd.get(bot) ?? 0) > this.time) continue;
      if (!vehicleHitsPoint(v, bot.pos)) continue;
      this.runOverCd.set(bot, this.time + 1.1);
      bot.pos.x += dirX * 1.2; bot.pos.z += dirZ * 1.2;
      bot.velX = dirX * imp.horizontal;
      bot.velZ = dirZ * imp.horizontal;
      bot.vy = imp.vertical;
      bot.knockUntil = this.time + 0.9;
      if (bot.human) {
        bot.human.velX = bot.velX; bot.human.velZ = bot.velZ;
        bot.human.vy = imp.vertical;
        bot.human.grounded = false;
        bot.human.stance = 'stand';
      }
      this.damageBot(bot, imp.damage, byPlayer, false, `${driverName} (atropelamento)`, attacker);
      hitAny = true;
      if (byPlayer) this.toast(`🚗 Atropelou ${bot.name}: ${imp.damage} de dano`);
    }
    // convidado inimigo atropela o anfitrião: dano + voo igual
    if (driverTeam === 'enemy' && this.hp > 0 && this.phase === 'ground'
      && !this.driving && this.runOverPlayerCd <= this.time
      && vehicleHitsPoint(v, this.playerPos)) {
      this.runOverPlayerCd = this.time + 1.1;
      this.playerPos.x += dirX * 1.2;
      this.playerPos.z += dirZ * 1.2;
      this.playerVel.x = dirX * imp.horizontal;
      this.playerVel.z = dirZ * imp.horizontal;
      this.vy = imp.vertical;
      this.grounded = false;
      this.stance = 'stand';
      this.cancelAutoSprint();
      this.damagePlayer(imp.damage, `${driverName} (atropelamento)`,
        new THREE.Vector3(v.x, v.y, v.z), attacker);
      hitAny = true;
    }
    if (hitAny) {
      v.speed *= imp.vehicleSlow;
      v.vx *= imp.vehicleSlow;
      v.vz *= imp.vehicleSlow;
      if (v.strafeSpeed) v.strafeSpeed *= imp.vehicleSlow;
    }
  }


  /** v49: canhão do caça — rajada rápida na direção do nariz, acerta
   *  inimigos e veículos, com traçante e som. */
  private fireFighterCannon(v: VehicleState, attacker?: Bot): void {
    if (!attacker && this.fighterFireCd > 0) return;
    if (!attacker) this.fighterFireCd = 0.11;
    const dir = new THREE.Vector3(
      Math.sin(v.yaw) * Math.cos(-v.pitch), Math.sin(-v.pitch), Math.cos(v.yaw) * Math.cos(-v.pitch),
    ).normalize();
    const origin = new THREE.Vector3(v.x, v.y + 1.35, v.z).addScaledVector(dir, 9.5);
    const maxDist = 320;
    let endDist = Math.min(maxDist, this.wallHitDistance(origin, dir, maxDist));
    let hitBot: Bot | null = null; let hitVehicle: VehicleState | null = null;
    for (const bot of this.bots) {
      if (!bot.alive || bot === attacker) continue;
      if (attacker ? bot.team === attacker.team : bot.team !== 'enemy') continue;
      const center = bot.pos.clone().add(new THREE.Vector3(0, 1.05, 0));
      const t = this.raySphere(origin, dir, center, 1.05);
      if (t < endDist) { endDist = t; hitBot = bot; hitVehicle = null; }
    }
    for (const other of this.vehicles) {
      if (other === v || other.destroyed) continue;
      const center = new THREE.Vector3(other.x, other.y + 1.1, other.z);
      const t = this.raySphere(origin, dir, center, 2.6);
      if (t < endDist) { endDist = t; hitVehicle = other; hitBot = null; }
    }
    const end = origin.clone().addScaledVector(dir, endDist);
    this.tracer(origin, end, 0xffb020);
    if (!attacker) this.host.sfx('shot', 'mp40');
    if (hitBot) this.damageBot(hitBot, 26, !attacker, false, attacker?.name ?? `${this.nickname} (caça)`, attacker);
    else if (hitVehicle) this.damageVehicle(hitVehicle, 34, !attacker);
  }

  /** v51: joystick do helicóptero relativo à CÂMERA (frente = p/ onde
   *  a tela olha, lado = lado da tela), convertido p/ o referencial
   *  do nariz. Antes era só do nariz e com o lateral invertido. */
  private heliCameraInputs(
    v: VehicleState, camYaw: number, moveX: number, moveY: number,
  ): { forward: number; strafe: number } {
    const camFx = -Math.sin(camYaw); const camFz = -Math.cos(camYaw);
    const camRx = Math.cos(camYaw); const camRz = -Math.sin(camYaw);
    const wishX = camFx * moveY + camRx * moveX;
    const wishZ = camFz * moveY + camRz * moveX;
    const fwdX = Math.sin(v.yaw); const fwdZ = Math.cos(v.yaw);
    const rightX = -Math.cos(v.yaw); const rightZ = Math.sin(v.yaw);
    return {
      forward: clamp(wishX * fwdX + wishZ * fwdZ, -1, 1),
      strafe: clamp(wishX * rightX + wishZ * rightZ, -1, 1),
    };
  }

  private updateDriving(dt: number, t: number): void {
    const v = this.driving;
    if (!v) return;
    if (v.def.kind === 'fighter') {
      // caça: joystick acelera/freia e vira, arrastar aponta o nariz,
      // SUBIR/DESCER sobe e desce, botão de atirar dispara o canhão.
      // v51: segurar o joystick p/ lado gira a CÂMERA junto — antes o
      // nariz alinhava com a câmera fixa e a curva parava no meio
      // (tinha que botar p/ o outro lado p/ continuar virando).
      this.yaw -= this.moveX * 0.62 * dt;
      let dyaw = (this.yaw - Math.PI) - v.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const turn = clamp(-dyaw * 1.7 + this.moveX * 0.85, -1.35, 1.35);
      stepFighterJet(v, this.moveY, turn, this.heliVert, this.sprint, dt, this.colliders());
      this.fighterFireCd = Math.max(0, this.fighterFireCd - dt);
      if (this.firing) this.fireFighterCannon(v);
    } else if (v.def.kind === 'helicopter') {
      // arrastar gira a câmera com a sensibilidade; o nariz acompanha
      // com taxa de giro limitada (yaw), joystick = frente/trás + lados
      let dyaw = (this.yaw - Math.PI) - v.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const turn = clamp(-dyaw * 2.4, -1.5, 1.5);
      const heliIn = this.heliCameraInputs(v, this.yaw, this.moveX, this.moveY);
      stepHelicopter(v, heliIn.forward, turn, Math.max(0, this.heliVert),
        Math.max(0, -this.heliVert), this.sprint, dt, this.colliders(), heliIn.strafe);
      // v61: nível do rotor só quando muda (antes: chamada de áudio
      // todo frame a 120 Hz, churn à toa no caminho quente do voo)
      const rotorLevel = Math.round(v.rotorSpeed * 20);
      if (rotorLevel !== this.lastRotorLevelSent) {
        this.lastRotorLevelSent = rotorLevel;
        this.host.sfx('heli-rotor-level', String(rotorLevel * 5));
      }
    } else {
      stepGroundVehicle(v, this.moveY, this.moveX, false, this.sprint, dt, this.colliders(), this.iceWalls.map((w) => w.aabb));
    }
    const visuals = this.host.vehicleVisuals?.();
    visuals?.updateVisual(v);
    if (v.destroyed) {
      // destruído por batida: passa pelo fluxo de explosão/ejeção
      v.destroyed = false;
      v.hp = Math.max(1, v.hp);
      this.damageVehicle(v, 9999, false);
      return;
    }
    if (v.sunkInWater) {
      this.exitVehicle();
      this.toast('🌊 O veículo afundou! Você saiu nadando.');
      return;
    }
    if (v.lastCollisionDamage > 0) this.host.sfx('tone', 'crash');
    this.applyVehicleRunOver(v, 'ally', true, this.nickname);
    // jogador sentado no veículo (posição de jogo = centro)
    this.playerPos.set(v.x, v.y + 0.55, v.z);
    this.facing = v.yaw;
    // v59: visual no assento do modelo, cabeça abaixo do teto
    const sw = vehicleSeatWorld(v, 0);
    const seatWorld = new THREE.Vector3(sw.x, sw.y, sw.z);
    if (v.def.kind !== 'helicopter' && v.def.kind !== 'fighter') {
      // câmera/mira acompanham a direção do veículo terrestre
      // (no voo quem manda é o arrasto/joystick do piloto — v51)
      let dyaw = (v.yaw + Math.PI) - this.yaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      this.yaw += dyaw * Math.min(1, dt * 3.2);
      this.pitch = lerp(this.pitch, 0.34, dt * 3);
    }
    const hero = this.host.hero;
    hero.group.rotation.x = 0.06;
    hero.group.position.set(0, 0, 0);
    hero.group.scale.set(1, 1, 1);
    hero.update(t, 0, 0, false, {
      seated: true, seatedDriver: true,
      seatedLean: vehicleSeatFit(v.def.kind).lean, speedMps: 0,
    });
    this.playerGroup.position.copy(seatWorld);
    this.playerGroup.rotation.y = this.facing;
    this.playerWeapon.visible = false;
    this.boardAllyBots(v, t);
    this.poseSeatedBots(v, t);
    this.followCamera(v.def.kind === 'fighter' ? 21 : v.def.kind === 'helicopter' ? 15.5
      : v.def.kind === 'boat' ? 11.5 : v.def.kind === 'moto' ? 8 : 9.5,
    v.def.kind === 'fighter' ? 6.4 : v.def.kind === 'helicopter' ? 5.2 : 3.8, dt,
    v.def.kind === 'fighter' || v.def.kind === 'helicopter');
  }

  private updatePassenger(dt: number, t: number): void {
    const v = this.passengerVehicle;
    if (!v) return;
    if (v.destroyed || v.sunkInWater) { this.exitVehicle(); return; }
    this.host.vehicleVisuals?.()?.updateVisual(v);
    this.playerPos.set(v.x, v.y + 0.55, v.z);
    this.facing = v.yaw;
    const w = vehicleSeatWorld(v, this.passengerSeat);
    const hero = this.host.hero;
    hero.group.rotation.x = 0.06;
    hero.group.position.set(0, 0, 0);
    hero.group.scale.set(1, 1, 1);
    hero.update(t, 0, 0, false, {
      seated: true, seatedLean: vehicleSeatFit(v.def.kind).lean, speedMps: 0,
    });
    this.playerGroup.position.set(w.x, w.y, w.z);
    this.playerGroup.rotation.y = this.facing;
    this.playerWeapon.visible = false;
    this.poseSeatedBots(v, t);
    this.followCamera(v.def.kind === 'boat' ? 11.5 : v.def.kind === 'moto' ? 8 : 9.5, 3.8, dt);
  }

  private updateZipline(dt: number, t: number): void {
    const ride = this.ziplineRide;
    if (!ride) return;
    ride.t += (ride.zip.speed * dt) / ride.length;
    if (ride.t >= 1) {
      const end = sampleZiplinePoint(ride.zip, 1, ride.reverse);
      this.playerPos.set(end.x, end.y - 1.95, end.z);
      this.releaseZipline(false);
      return;
    }
    const pt = sampleZiplinePoint(ride.zip, ride.t, ride.reverse);
    const next = sampleZiplinePoint(ride.zip, Math.min(1, ride.t + 0.02), ride.reverse);
    const dir = new THREE.Vector3(next.x - pt.x, 0, next.z - pt.z).normalize();
    this.playerPos.set(pt.x, pt.y - 1.95, pt.z);
    this.facing = Math.atan2(dir.x, dir.z);
    this.yaw = this.facing + Math.PI;
    const hero = this.host.hero;
    hero.group.rotation.x = 0.12;
    hero.group.position.set(0, 0, 0);
    hero.group.scale.set(1, 1, 1);
    hero.update(t, 0, 0, false, {
      airborne: true, verticalVelocity: -2, speedMps: ride.zip.speed,
    });
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.playerWeapon.visible = false;
    this.followCamera(8.5, 3.2, dt);
  }

  private updateLaunched(dt: number, t: number): void {
    const vel = this.launchVel;
    if (!vel) return;
    // controle no ar com o joystick
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wishX = -sin * this.moveY + cos * this.moveX;
    const wishZ = -cos * this.moveY - sin * this.moveX;
    vel.x += wishX * 15 * dt;
    vel.z += wishZ * 15 * dt;
    const hSpeed = Math.hypot(vel.x, vel.z);
    if (hSpeed > 44) {
      vel.x *= 44 / hSpeed;
      vel.z *= 44 / hSpeed;
    }
    vel.y -= 22 * dt;
    this.playerPos.addScaledVector(vel, dt);
    this.playerPos.x = clamp(this.playerPos.x, -630, 630);
    this.playerPos.z = clamp(this.playerPos.z, -630, 630);
    const support = Math.max(this.host.supportHeight(this.playerPos.x, this.playerPos.y, this.playerPos.z), 0.15);
    const altitude = this.playerPos.y - support;
    // altura grande: paraquedas automático
    if (vel.y < -3 && altitude > 32) {
      this.phase = 'chute';
      this.fallVel.copy(vel);
      this.launchVel = null;
      this.chuteOpen = 0;
      this.playerChute.visible = true;
      this.banner('🪂 Paraquedas aberto!', 'Controle o pouso com o joystick');
      this.emitSnapshot();
      return;
    }
    if (this.playerPos.y <= support) {
      this.playerPos.y = support;
      this.launchVel = null;
      this.grounded = true;
      this.vy = 0;
      this.noFallDamage = false;
      const hero = this.host.hero;
      hero.group.rotation.x = 0;
      this.playerWeapon.visible = true;
      this.toast('Pouso perfeito, sem dano! 🛬');
      this.emitSnapshot();
      return;
    }
    if (hSpeed > 2) this.facing = Math.atan2(vel.x, vel.z);
    const hero = this.host.hero;
    hero.group.rotation.x = lerp(hero.group.rotation.x, vel.y > 2 ? -0.25 : 0.55, dt * 4);
    hero.update(t, 0, 0, false, {
      airborne: true, verticalVelocity: vel.y, speedMps: hSpeed, strafe: this.moveX,
    });
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.followCamera(9, 3.6, dt);
  }

  /**
   * Magnetismo estilo FF2019 (original): atirando, a mira gruda no
   * peito do inimigo no cone; arrastar pra cima no botão de atirar
   * transfere o grude pra cabeça sem soltar e sem puxar de volta.
   * Por dt (não por evento de toque): mesma sensação a 60/90/120Hz.
   */
  private applyAimMagnetism(dt: number): void {
    if (!this.firing || this.phase !== 'ground' || this.driving
      || this.ziplineRide || this.playerDowned || this.hp <= 0) return;
    const assist = this.host.getSettings().aimAssist;
    if (assist <= 0) return;
    const target = this.bestAimTarget();
    if (!target) return;
    const point = target.useHead ? target.head : target.chest;
    // Alinha pelo centro da tela: direção da câmera até o ponto.
    const head = this.headPos();
    const cam = this.host.camera.position;
    const origin = cam.distanceTo(head) <= 14 ? cam : head;
    const to = point.clone().sub(origin);
    const len = Math.max(0.001, to.length());
    const yawTo = Math.atan2(-to.x, -to.z);
    const pitchTo = Math.asin(clamp(-to.y / len, -1, 1));
    // Forte no peito, ainda mais firme na capa; exponencial por dt.
    const rate = (assist / 100) * (target.useHead ? 16 : 13);
    const k = 1 - Math.exp(-rate * Math.max(0, dt));
    let dyaw = yawTo - this.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.yaw += dyaw * k;
    // Nunca puxa pra baixo contra o arrasto pra cima recente.
    const draggingUp = this.time - this.lastDragUpAt < 0.25;
    if (!(draggingUp && pitchTo > this.pitch)) {
      this.pitch = clamp(
        this.pitch + (pitchTo - this.pitch) * k, AIM_PITCH_MIN, AIM_PITCH_MAX);
    }
  }

  private updateGroundPlayer(dt: number, t: number): void {
    if (this.gameMode === 'zombies' && this.playerDowned) {
      const a = t * 0.35;
      const center = this.playerPos.clone().add(new THREE.Vector3(0, 0.8, 0));
      this.host.camera.position.set(center.x + Math.sin(a) * 6.5, center.y + 3.4, center.z + Math.cos(a) * 6.5);
      this.host.camera.lookAt(center);
      this.playerGroup.position.copy(this.playerPos);
      this.playerGroup.rotation.y = this.facing;
      return;
    }
    if (this.gameMode === 'cs' && this.hp <= 0) {
      // espectador: câmera acompanha um aliado vivo
      const ally = this.bots.find((b) => b.alive && b.team === 'ally');
      const center = (ally ? ally.pos : this.playerPos).clone().add(new THREE.Vector3(0, 1.4, 0));
      const a = t * 0.4;
      this.host.camera.position.set(center.x + Math.sin(a) * 8, center.y + 3.4, center.z + Math.cos(a) * 8);
      this.host.camera.lookAt(center);
      this.playerGroup.position.copy(this.playerPos);
      return;
    }
    // timers
    this.fireCd -= dt; // pode ficar negativo: o resto vira o próximo tiro
    this.punchLeft = Math.max(0, this.punchLeft - dt);
    const wasDrawing = this.drawLeft > 0;
    this.drawLeft = Math.max(0, this.drawLeft - dt);
    this.applyAimMagnetism(dt);
    if (this.firing || this.time <= this.fireBufferUntil) {
      let shots = 0;
      while (this.fireCd <= 0 && shots < 2) {
        const before = this.fireCd;
        this.tryFire(wasDrawing && this.drawLeft <= 0);
        shots += 1;
        if (this.fireCd === before) { this.fireCd = 0; break; }
      }
      if (this.fireCd < -0.05) this.fireCd = 0;
    } else if (this.fireCd < 0) this.fireCd = 0;
    if (this.reloadLeft > 0) {
      this.reloadLeft -= dt;
      if (this.reloadLeft <= 0) {
        const slot = this.slots[this.activeSlot];
        if (slot) {
          const take = Math.min(magazineCapacity(slot.id, slot.attachments ?? []) - slot.ammo, slot.reserve);
          slot.ammo += take;
          slot.reserve -= take;
        }
        this.emitSnapshot();
      }
    }
    if (this.healLeft > 0) {
      this.healLeft -= dt;
      this.hp = Math.min(200, this.hp + (75 * this.character.healMult / 3) * dt); // habilidade da Nina
      if (this.healLeft <= 0) this.emitSnapshot();
    }

    // Parte 3: dirigindo / tirolesa / voo do lançador têm movimento próprio
    if (this.driving) { this.updateDriving(dt, t); return; }
    if (this.passengerVehicle) { this.updatePassenger(dt, t); return; }
    if (this.ziplineRide) { this.updateZipline(dt, t); return; }
    if (this.launchVel) { this.updateLaunched(dt, t); return; }
    if (this.launcherAimPad) {
      // Fica em cima do lançador apontando; joystick não anda nem lança.
      const pad = this.launcherAimPad;
      this.playerPos.set(pad.x, pad.y + 1.18, pad.z);
      this.facing = this.yaw + Math.PI;
      this.grounded = true;
      this.refreshLauncherAimVisuals();
      const heroAim = this.host.hero;
      heroAim.group.rotation.x = 0;
      heroAim.group.position.set(0, 0, 0);
      heroAim.group.scale.set(1, 1, 1);
      heroAim.update(t, 0, 0.48, false, {
        stance: 'stand', speedMps: 0, pitch: this.pitch,
      });
      this.playerGroup.position.copy(this.playerPos);
      this.playerGroup.rotation.y = this.facing;
      this.updatePlayerWeaponTransform(0, 0, t);
      this.playerWeapon.visible = true;
      this.followCamera(8.5, 3.4, dt);
      return;
    }
    this.playerWeapon.visible = true;

    // Nadar/mergulhar: água funda de verdade (antes o apoio era
    // limitado a 0,15m e o personagem andava sobre a água, bugado).
    const terrainY = getTerrainHeight(this.playerPos.x, this.playerPos.z);
    const rawSupport = this.host.supportHeight(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    const onDock = rawSupport > 0.25 && rawSupport > terrainY + 0.6;
    const deepWater = !onDock && isDeepWater(terrainY, this.playerPos.y);
    if (deepWater && !this.swimming) {
      this.swimming = true;
      this.scoped = false;
      this.stance = 'stand';
      this.toast('🏊 Nadando! Botão ⬆ sobe, ⬇ mergulha');
    }
    if (!deepWater && this.swimming && terrainY >= -0.95) {
      this.swimming = false;
      this.underwater = false;
      this.oxygen = OXYGEN_MAX;
      this.swimVert = 0;
    }
    // v35: velocidade por postura/direção. Sprint de verdade só para
    // frente; de lado/trás, mirando, curando, agachado ou deitado o
    // corpo perde velocidade como uma pessoa, sem travar a mobilidade.
    const effMove = this.effectiveMove();
    const inputMag = Math.min(1, Math.hypot(effMove.x, effMove.y));
    const moveInput = {
      x: effMove.x, y: effMove.y, magnitude: inputMag,
      forwardK: inputMag > 0.01 ? effMove.y / inputMag : 0,
    };
    const moveOpts = {
      stance: this.stance, sprintHeld: this.sprint, scoped: this.scoped,
      scopeZoom: scopeZoom(this.slots[this.activeSlot]?.attachments ?? []),
      firing: this.firing, reloading: this.reloadLeft > 0,
      healing: this.healLeft > 0, swimming: this.swimming,
      speedMult: this.character.speedMult,
    };
    this.sprintingNow = isSprinting(moveInput, moveOpts);
    const speed = groundMoveSpeed(moveInput, moveOpts);

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wishX = (-sin * effMove.y + cos * effMove.x) * speed;
    const wishZ = (-cos * effMove.y - sin * effMove.x) * speed;
    // Acelera/freia com inércia; no ar preserva impulso e só corrige.
    stepPlanarVelocity(
      this.playerVel, wishX, wishZ, dt, this.stance,
      this.grounded || this.swimming, this.swimming);
    const vx = this.playerVel.x;
    const vz = this.playerVel.z;
    const speedMps = Math.hypot(vx, vz);
    const moving = Math.min(1, speedMps / 6.9);
    if (speedMps > 0.03) {
      const b = this.gameMode === 'zombies'
        ? { minX: -161, maxX: -135, minZ: 165, maxZ: 187 }
        : this.gameMode === 'cs'
        ? this.csMap.bounds
        : this.gameMode === 'training'
          ? { minX: 8, maxX: 92, minZ: 272, maxZ: 372 }
          : { minX: -630, maxX: 630, minZ: -630, maxZ: 630 };
      const beforeX = this.playerPos.x;
      const beforeZ = this.playerPos.z;
      this.moveSolid(this.playerPos, vx * dt, vz * dt, b);
      // Parede cancela só o eixo bloqueado, sem grudar/deslizar torto.
      if (Math.abs(this.playerPos.x - beforeX) < Math.abs(vx * dt) * 0.25) this.playerVel.x *= 0.25;
      if (Math.abs(this.playerPos.z - beforeZ) < Math.abs(vz * dt) * 0.25) this.playerVel.z *= 0.25;
    }
    this.stanceBlend = stepStanceBlend(this.stanceBlend, this.stance, dt);
    if (this.swimming) {
      let vert = this.swimVert;
      if (this.jumpQueued) vert = 1;
      else if (vert === 0 && inputMag > 0.2 && this.pitch > 0.62) vert = -0.85;
      else if (vert === 0 && inputMag > 0.2 && this.pitch < -0.3) vert = 0.7;
      const terrainNow = getTerrainHeight(this.playerPos.x, this.playerPos.z);
      const step = swimStep(this.playerPos.y, this.vy, this.oxygen, terrainNow, vert, dt);
      this.playerPos.y = step.y;
      this.vy = step.vy;
      this.underwater = step.underwater;
      this.oxygen = step.oxygen;
      this.grounded = false;
      if (step.drowning) {
        this.hp -= 6 * dt;
        if (this.hp <= 0) this.damagePlayer(999, 'Afogamento', this.playerPos.clone());
      }
      this.jumpQueued = false;
    } else {
      const support = Math.max(
        this.host.supportHeight(this.playerPos.x, this.playerPos.y, this.playerPos.z), 0.15);
      this.coyoteLeft = this.grounded ? 0.12 : Math.max(0, this.coyoteLeft - dt);
      this.jumpBufferLeft = this.jumpQueued
        ? 0.14 : Math.max(0, this.jumpBufferLeft - dt);
      if (this.jumpBufferLeft > 0 && (this.grounded || this.coyoteLeft > 0)) {
        // Agachado levanta pulando; deitado levanta primeiro (sem voar do chão).
        if (this.stance === 'prone') {
          this.stance = 'crouch';
        } else {
          this.vy = this.stance === 'crouch' ? 7.6 : 8.8;
          this.stance = 'stand';
          this.grounded = false;
          this.coyoteLeft = 0;
          this.host.hero.playAction('jump');
        }
        this.jumpBufferLeft = 0;
      }
      this.jumpQueued = false;
      if (!this.grounded || this.playerPos.y > support + 0.03) {
        const fallBefore = this.vy;
        this.vy -= 24 * dt;
        this.playerPos.y += this.vy * dt;
        if (this.playerPos.y <= support) {
          this.playerPos.y = support;
          this.landImpact = Math.max(0, -Math.min(fallBefore, this.vy));
          this.landedAt = this.time;
          this.vy = 0;
          this.grounded = true;
          if (this.landImpact > 13) this.playerVel.x *= 0.72, this.playerVel.z *= 0.72;
        }
      } else {
        // v45: subindo piso/escada o pe cola no apoio (sem afundar);
        // descendo, suaviza o degrau.
        this.playerPos.y = support > this.playerPos.y
          ? support : damp(this.playerPos.y, support, 22, dt);
        if (Math.abs(this.playerPos.y - support) < 0.012) this.playerPos.y = support;
        this.grounded = true;
      }
    }

    // Orientação com limite angular: virar correndo inclina o corpo.
    const aimFacing = this.yaw + Math.PI;
    let targetFacing = aimFacing;
    if (speedMps > 0.35 && !this.scoped && !this.firing) targetFacing = Math.atan2(vx, vz);
    const prevFacing = this.facing;
    this.facing = turnToward(
      this.facing, targetFacing, dt, moving, this.stance);
    const rawTurnRate = dt > 0 ? angleDelta(this.facing, prevFacing) / dt : 0;
    this.facingTurnRate = damp(this.facingTurnRate, rawTurnRate, 10, dt);
    this.cameraBobPhase += dt * gaitFrequency(speedMps, this.stance) * Math.min(1, moving * 1.7);

    const hero = this.host.hero;
    const proneK = this.stanceBlend.prone;
    const crouchK = this.stanceBlend.crouch;
    // v59: corpo na água alinhado com a superfície: antes a origem
    // (pés a -1,25) + inclinação 0,82 deixava a cabeça submersa
    // nadando na superfície e o corpo torto. Agora o visual sobe
    // p/ a linha d'água, inclina ~65° na superfície e acompanha o
    // pitch mergulhando, com transição suave entre os dois.
    this.swimBlend = damp(this.swimBlend, this.swimming ? 1 : 0, 6, dt);
    this.underBlend = damp(this.underBlend, this.swimming && this.underwater ? 1 : 0, 5, dt);
    const swimK = this.swimBlend;
    const underK = this.underBlend;
    const swimTilt = (1.12 * (1 - underK)
      + Math.max(0.35, Math.min(1.3, 0.95 + this.pitch * 0.55)) * underK) * swimK;
    hero.group.rotation.x = damp(hero.group.rotation.x,
      swimK > 0.02 ? swimTilt : proneK * 1.32, 8, dt);
    hero.group.position.y = damp(hero.group.position.y,
      swimK > 0.02 ? swimK * (0.82 - underK * 0.3) : proneK * 0.18, 9, dt);
    hero.group.position.z = damp(hero.group.position.z,
      swimK > 0.02 ? -0.42 * swimK : -proneK * 0.72, 9, dt);
    hero.group.scale.set(1, 1, 1); // sem deformar para agachar
    const reloadProgress = this.reloadLeft > 0
      ? 1 - this.reloadLeft / Math.max(0.1, WEAPONS[this.slots[this.activeSlot]?.id ?? 'mini-uzi'].reloadTime)
      : -1;
    hero.update(t, moving,
      !this.swimming && (this.scoped || this.firing || this.punchLeft > 0)
        ? 1 : this.slots[this.activeSlot] ? 0.48 : 0,
      this.swimming, {
        stance: this.stance,
        crouchBlend: crouchK,
        proneBlend: proneK,
        speedMps,
        strafe: this.moveX,
        turnRate: this.facingTurnRate,
        pitch: this.pitch,
        airborne: !this.grounded && !this.swimming,
        verticalVelocity: this.vy,
        landing: landingAbsorb(this.time - this.landedAt, this.landImpact),
        reload: reloadProgress,
        recoil: this.recoil,
        kick: recoilKick(this.time - this.kickAt, this.kickStrength),
        draw: this.drawLeft > 0 ? 1 - this.drawLeft / Math.max(0.08, this.drawTotal) : -1,
        ads: this.adsBlend > 0.5,
        firing: this.firing,
        velocityForward: speedMps > 0.1
          ? (vx * Math.sin(this.facing) + vz * Math.cos(this.facing)) / speedMps : 0,
        velocityStrafe: speedMps > 0.1
          ? (vx * Math.cos(this.facing) - vz * Math.sin(this.facing)) / speedMps : 0,
        weaponReach: this.slots[this.activeSlot] ? WEAPON_MODEL_SPECS[this.slots[this.activeSlot]!.id].foregrip.z - WEAPON_MODEL_SPECS[this.slots[this.activeSlot]!.id].grip.z : 0.28,
        underwater: this.underwater,
        swimSpeed: speedMps,
      });
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.updatePlayerWeaponTransform(speedMps, this.facingTurnRate, t);
    this.playerWeapon.visible = !this.swimming;

    // Câmera: altura mistura pela postura, balanço leve ao correr e
    // mergulho de pouso, sem tirar a sensibilidade das configurações.
    const camDist = this.swimming ? 6.4 : 5.9 + (2.55 - 5.9) * this.adsBlend;
    const headH = this.swimming
      ? 0.62 - underK * 0.25
      : 1.7 - crouchK * 0.45 - proneK * 0.95;
    const bobOff = cameraBobOffset(
      this.cameraBobPhase, speedMps, this.adsBlend > 0.5, this.stance);
    const bob = bobOff.y * moving
      - landingAbsorb(this.time - this.landedAt, this.landImpact) * 0.09;
    const shoulder = new THREE.Vector3(cos, 0, -sin)
      .multiplyScalar(0.78 + (0.42 - 0.78) * this.adsBlend);
    const camPos = new THREE.Vector3(
      this.playerPos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * camDist,
      this.playerPos.y + headH + bob + Math.sin(this.pitch) * camDist,
      this.playerPos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * camDist,
    ).add(shoulder);
    const floorY = this.swimming
      ? getTerrainHeight(camPos.x, camPos.z) + 0.35
      : Math.max(getTerrainHeight(camPos.x, camPos.z), 0) + 0.45;
    camPos.y = Math.max(camPos.y, floorY);
    const clearCam = this.clearCameraPos(this.playerPos.clone().add(new THREE.Vector3(0, headH, 0)), camPos);
    this.host.camera.position.copy(clearCam); // v42: sem perseguição/atraso
    const lookTarget = this.playerPos.clone()
      .add(new THREE.Vector3(0, headH + bob * 0.55 + this.recoil * camDist, 0))
      .add(shoulder);
    this.host.camera.lookAt(lookTarget);
    this.host.camera.rotateZ(bobOff.roll * moving
      + this.recoilRoll * recoilKick(this.time - this.kickAt, this.kickStrength));
  }

  private updateCameraFov(dt: number): void {
    const slot = this.slots[this.activeSlot];
    const sprintK = this.sprintingNow && Math.hypot(this.playerVel.x, this.playerVel.z) > 8 ? 1 : 0;
    const hipFov = 58 + sprintK * 3.5;
    const adsFov = slot ? scopedFov(slot.id, slot.attachments ?? []) : 42;
    const target = hipFov + (adsFov - hipFov) * this.adsBlend;
    const cam = this.host.camera;
    if (Math.abs(cam.fov - target) > 0.1) {
      cam.fov = lerp(cam.fov, target, Math.min(1, dt * 16)); // v42: zoom sem nadar
      cam.updateProjectionMatrix();
    }
  }

  /* ================= bots ================= */
  private updateBots(dt: number, t: number): void {
    this.botFrame += 1;
    let botIndex = 0;
    for (const bot of this.bots) {
      botIndex += 1;
      if (!bot.alive) continue;
      if (bot.state === 'plane') {
        bot.pos.copy(this.planePos);
        continue;
      }
      if (bot.state === 'falling' || bot.state === 'chute') {
        const groundY = Math.max(getTerrainHeight(bot.pos.x, bot.pos.z), 0);
        const altitude = bot.pos.y - groundY;
        if (bot.state === 'falling' && altitude < 60) {
          bot.state = 'chute';
          bot.chuteOpen = 0;
          bot.chute.visible = true;
        }
        if (bot.state === 'chute' && bot.chuteRig) {
          bot.chuteOpen = chuteOpenStep(bot.chuteOpen ?? 0, dt);
          const far = bot.pos.distanceTo(this.playerPos) > (this.host.botLodDistance?.() ?? 190);
          bot.chute.visible = !far; // LOD: longe some o detalhe
          if (!far) bot.chuteRig.update(t + bot.pos.x * 0.01, bot.chuteOpen, 0);
        }
        const fallSpeed = bot.state === 'chute' ? 7.4 : 30;
        const steer = bot.state === 'chute' ? 12 : 20;
        if (bot.human && bot.human.connected && this.netRole === 'host') {
          // Parte 13: convidado mira o pouso com o joystick dele
          const inp = bot.human.input;
          const sin = Math.sin(inp.yaw); const cos = Math.cos(inp.yaw);
          const wx = -sin * inp.moveY + cos * inp.moveX;
          const wz = -cos * inp.moveY - sin * inp.moveX;
          bot.pos.x = clamp(bot.pos.x + wx * steer * dt, this.brMap.bounds.minX, this.brMap.bounds.maxX);
          bot.pos.z = clamp(bot.pos.z + wz * steer * dt, this.brMap.bounds.minZ, this.brMap.bounds.maxZ);
          bot.yaw = inp.yaw + Math.PI;
          bot.pos.y -= fallSpeed * dt;
          const supportH = Math.max(this.host.supportHeight(bot.pos.x, bot.pos.y, bot.pos.z), 0.15);
          if (bot.pos.y <= supportH) {
            bot.pos.y = supportH;
            bot.state = 'ground';
            bot.landTime = this.time;
            bot.chute.visible = false;
            this.netEventTo(bot.human, { type: 'banner', title: 'Você pousou!', sub: 'Mini Uzi com 120 munições · ache uma arma melhor nas casas' });
          }
          bot.group.position.copy(bot.pos);
          bot.group.rotation.y = bot.yaw;
          bot.group.rotation.x = bot.state === 'falling' ? 1.2 : 0;
          continue;
        }
        const to = bot.target.clone().sub(bot.pos);
        to.y = 0;
        const dist = to.length();
        if (dist > 1) {
          to.normalize();
          bot.pos.addScaledVector(to, Math.min(steer, dist * 0.55) * dt);
          bot.yaw = Math.atan2(to.x, to.z);
        }
        bot.pos.y -= fallSpeed * dt;
        const support = Math.max(this.host.supportHeight(bot.pos.x, bot.pos.y, bot.pos.z), 0.15);
        if (bot.pos.y <= support) {
          bot.pos.y = support;
          bot.state = 'ground';
          bot.landTime = this.time;
          bot.chute.visible = false;
        }
        bot.group.position.copy(bot.pos);
        bot.group.rotation.y = bot.yaw;
        bot.group.rotation.x = bot.state === 'falling' ? 1.2 : 0;
        continue;
      }
      if (this.gameMode === 'training' && bot.training) {
        this.updateTrainingTarget(bot, dt, t);
        continue;
      }
      if (bot.human && bot.human.connected && this.netRole === 'host') {
        this.updateHumanBot(bot, dt, t);
        continue;
      }
      if (this.gameMode === 'zombies') {
        this.updateZombieActor(bot, dt, t);
        continue;
      }
      // LOD p/ 50 jogadores: bot longe atualiza 1 a cada 3 frames (dt compensado)
      // e some do render; perto do jogador, IA cheia todo frame.
      const farDist = Math.hypot(bot.pos.x - this.playerPos.x, bot.pos.z - this.playerPos.z);
      // v61: antes 'auto' era sempre 180m, ignorando o degrau real —
      // fraco no Mínimo desenhava/pensava bot longe igual ao Alto.
      const lodDist = this.host.botLodDistance?.()
        ?? { minimo: 95, baixo: 120, medio: 160, alto: 190, ultra: 240, auto: 180 }[
          this.host.getSettings().quality] ?? 190;
      if (this.gameMode === 'br' && farDist > lodDist && !bot.combatPlayer
        && !(bot.human && bot.human.connected)) {
        bot.group.visible = false;
        if ((this.botFrame + botIndex) % 3 !== 0) continue;
        this.updateBotGround(bot, dt * 3, t);
      } else {
        if (this.gameMode === 'br') bot.group.visible = true;
        this.updateBotGround(bot, dt, t);
      }
    }
  }

  private botGainWeapon(bot: Bot): void {
    const id = rollWeapon(this.rng, 0.05);
    bot.weapon = WEAPONS[id];
    bot.weaponMesh.clear();
    bot.weaponMesh.add(buildWeaponMesh(bot.weapon, bot.weaponSkin));
    if (this.rng() > 0.45) bot.shield = this.rng() > 0.6 ? 100 : 50;
  }

  private updateBotGround(bot: Bot, dt: number, t: number): void {
    bot.think -= dt;
    bot.fireCd = Math.max(0, bot.fireCd - dt);
    const sinceLand = this.time - bot.landTime;

    // pegar arma logo após pousar (simula loot nas casas; só Battle Royale)
    if (this.gameMode === 'br' && (!bot.weapon || bot.weapon.id === STARTING_WEAPON_ID) && sinceLand > 2.5 + bot.skill) {
      const nearLoot = this.loot.find((l) => !l.taken && l.kind === 'weapon'
        && l.pos.distanceTo(bot.pos) < 26);
      if (nearLoot) {
        nearLoot.taken = true;
        nearLoot.group.visible = false;
      }
      this.botGainWeapon(bot);
    }

    if (bot.think <= 0) {
      bot.think = 0.28 + this.rng() * 0.25;
      this.botThink(bot);
    }

    // cura lenta fora de combate
    if (bot.hp < 110 && !bot.combatBot && !bot.combatPlayer && sinceLand > 8) {
      bot.healTimer += dt;
      if (bot.healTimer > 4) {
        bot.hp = Math.min(200, bot.hp + 9 * dt);
        if (bot.nameSprite && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) {
          this.drawNameSprite(bot, bot.nameSprite);
        }
      }
    } else {
      bot.healTimer = 0;
    }

    // destino de movimento
    let dest: THREE.Vector3 | null = null;
    let speed = 5.0 * (0.9 + bot.skill * 0.18);
    const combatTargetPos = bot.combatPlayer
      ? this.playerPos
      : bot.combatBot?.alive ? bot.combatBot.pos : null;

    if (combatTargetPos) {
      const dist = bot.pos.distanceTo(combatTargetPos);
      const ideal = bot.weapon?.id === 'sniper' ? 42 : bot.weapon?.id === 'escopeta' ? 10 : 20;
      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeTimer = 0.7 + this.rng() * 1.1;
        if (this.rng() > 0.45) bot.strafeDir *= -1;
      }
      const to = combatTargetPos.clone().sub(bot.pos);
      to.y = 0;
      to.normalize();
      const side = new THREE.Vector3(to.z, 0, -to.x).multiplyScalar(bot.strafeDir);
      const radial = dist > ideal + 6 ? 1 : dist < ideal - 5 ? -0.7 : 0;
      dest = bot.pos.clone().addScaledVector(to, radial * 8).addScaledVector(side, 7);
      speed = 4.4;
      bot.yaw = turnToward(bot.yaw, Math.atan2(to.x, to.z), dt, 0.5);
      this.botShoot(bot, dt);
    } else if (this.gameMode === 'cs') {
      // avança pela lane até o lado rival; cobertura = strafe em combate
      dest = bot.csWaypoint;
      if (bot.pos.distanceTo(dest) < 5) {
        bot.csWaypoint = this.csLaneWaypoint(bot, true);
        dest = bot.csWaypoint;
      }
      speed = 5.4;
    } else if (bot.team === 'ally') {
      const idx = this.bots.filter((b) => b.team === 'ally').indexOf(bot);
      const off = new THREE.Vector3(Math.sin(this.yaw + idx * 2.1) * 5, 0, Math.cos(this.yaw + idx * 2.1) * 5);
      dest = this.playerPos.clone().add(off);
      const allyDist = bot.pos.distanceTo(this.playerPos);
      if (allyDist > 78 && this.phase === 'ground') {
        // ficou muito para trás (veículo/tirolesa): reagrupa perto de você
        bot.pos.set(
          this.playerPos.x + off.x * 1.6,
          Math.max(this.host.supportHeight(this.playerPos.x, this.playerPos.y + 1, this.playerPos.z), 0.15),
          this.playerPos.z + off.z * 1.6,
        );
        dest = null;
      } else if (bot.pos.distanceTo(dest) < 3) dest = null;
      speed = allyDist > 30 ? 8.5 : 6.2;
    } else if (sinceLand < 14 && (!bot.weapon || bot.weapon.id === STARTING_WEAPON_ID)) {
      dest = bot.target;
      speed = 5.6;
    } else {
      dest = bot.zonePoint;
      if (bot.pos.distanceTo(dest) < 6) {
        bot.zonePoint = this.randomZonePoint();
        dest = bot.zonePoint;
      }
    }

    let moving = 0;
    let wishX = 0;
    let wishZ = 0;
    if (dest) {
      const to = dest.clone().sub(bot.pos);
      to.y = 0;
      const dist = to.length();
      if (dist > 1.2) {
        to.normalize();
        const nextX = bot.pos.x + to.x * 4;
        const nextZ = bot.pos.z + to.z * 4;
        if (getTerrainHeight(nextX, nextZ) < 0.25 && getTerrainHeight(bot.pos.x, bot.pos.z) >= 0.25) {
          const side = new THREE.Vector3(to.z, 0, -to.x).multiplyScalar(bot.strafeDir);
          to.copy(side);
        }
        // Chegando no destino, reduz a velocidade em vez de parar seco.
        const arriveK = Math.min(1, dist / 7);
        wishX = to.x * speed * (0.35 + arriveK * 0.65);
        wishZ = to.z * speed * (0.35 + arriveK * 0.65);
        if (!combatTargetPos) {
          const prevYaw = bot.yaw;
          bot.yaw = turnToward(bot.yaw, Math.atan2(to.x, to.z), dt, Math.min(1, speed / 10));
          bot.animTurnRate = dt > 0 ? angleDelta(bot.yaw, prevYaw) / dt : 0;
        }
      }
    }
    const botVel = { x: bot.velX ?? 0, z: bot.velZ ?? 0 };
    const knocked = (bot.knockUntil ?? 0) > this.time;
    stepPlanarVelocity(botVel, knocked ? 0 : wishX, knocked ? 0 : wishZ, dt,
      'stand', !knocked);
    bot.velX = botVel.x; bot.velZ = botVel.z;
    bot.animSpeed = Math.hypot(botVel.x, botVel.z);
    moving = Math.min(1, bot.animSpeed / 7.5);
    if (bot.animSpeed > 0.03) {
      const bb = this.gameMode === 'cs' ? this.csMap.bounds
        : { minX: -630, maxX: 630, minZ: -630, maxZ: 630 };
      this.moveSolid(bot.pos, botVel.x * dt, botVel.z * dt, bb);
    }
    const botTerrain = getTerrainHeight(bot.pos.x, bot.pos.z);
    const botSwimming = botTerrain < -0.95 && bot.pos.y < 0.45;
    const support = botSwimming
      ? -1.25
      : Math.max(this.host.supportHeight(bot.pos.x, bot.pos.y, bot.pos.z), 0.15);
    if (bot.vy !== 0 || bot.pos.y > support + 0.03) {
      // v58: voando do atropelamento — gravidade até pousar
      bot.vy -= 24 * dt;
      bot.pos.y += bot.vy * dt;
      if (bot.pos.y <= support) {
        bot.pos.y = support;
        bot.landImpact = Math.max(0, -bot.vy);
        bot.vy = 0;
        bot.knockUntil = 0;
      }
    } else {
      bot.pos.y = support > bot.pos.y ? support : lerp(bot.pos.y, support, Math.min(1, dt * 14));
      if (Math.abs(bot.pos.y - support) < 0.05) bot.pos.y = support;
    }

    bot.group.position.copy(bot.pos);
    bot.group.rotation.y = bot.yaw;
    bot.group.rotation.x = damp(bot.group.rotation.x, botSwimming ? 0.75 : 0, 7, dt);
    bot.group.scale.set(1, 1, 1);
    this.poseBot(bot, t, moving, bot.weapon ? (combatTargetPos ? 1 : 0.52) : 0, botSwimming, {
      speedMps: bot.animSpeed ?? 0,
      swimSpeed: bot.animSpeed ?? 0,
      strafe: combatTargetPos ? bot.strafeDir * 0.7 : 0,
    });
  }

  private randomZonePoint(): THREE.Vector3 {
    // v54: bot mira terra firme dentro da zona, não o meio da baía/estreito
    for (let i = 0; i < 16; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * Math.max(8, this.zone.tradius * 0.72);
      const x = this.zone.tx + Math.cos(a) * r;
      const z = this.zone.tz + Math.sin(a) * r;
      if (getTerrainHeight(x, z) > 1.2) return new THREE.Vector3(x, 0, z);
    }
    return new THREE.Vector3(this.zone.tx, 0, this.zone.tz);
  }

  private botThink(bot: Bot): void {
    bot.combatBot = null;
    bot.combatPlayer = false;
    if (!bot.weapon) return;
    const range = bot.team === 'ally' ? 85 : 62;
    let bestDist = range;
    const botChest = bot.pos.clone().add(new THREE.Vector3(0, 1.4, 0));

    if (bot.team === 'enemy' && this.phase === 'ground' && this.hp > 0) {
      const dist = bot.pos.distanceTo(this.playerPos);
      if (dist < bestDist && !this.segmentBlocked(botChest, this.headPos())) {
        bestDist = dist;
        bot.combatPlayer = true;
      }
    }
    for (const other of this.bots) {
      if (other === bot || !other.alive || other.state !== 'ground') continue;
      const hostile = this.gameMode === 'cs'
        ? other.team !== bot.team
        : bot.team === 'ally' ? other.team === 'enemy' : true;
      if (!hostile) continue;
      if (bot.team === 'enemy' && other.team === 'enemy' && this.rng() > 0.75) continue;
      const dist = bot.pos.distanceTo(other.pos);
      if (dist >= bestDist) continue;
      if (this.segmentBlocked(botChest, other.pos.clone().add(new THREE.Vector3(0, 1.3, 0)))) continue;
      bestDist = dist;
      bot.combatBot = other;
      bot.combatPlayer = false;
    }
    if ((bot.combatBot || bot.combatPlayer) && bot.reaction <= 0) {
      bot.reaction = Math.max(0.12, (1.15 - bot.skill * 0.35)) * (0.7 + this.rng() * 0.7)
        * (bot.team === 'enemy' ? this.difficulty.reactionMult : 1);
    }
    if (!bot.combatBot && !bot.combatPlayer) bot.reaction = 0;
  }

  private botShoot(bot: Bot, dt: number): void {
    if (bot.downed || bot.zombie) return;
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') return;
    if (this.gameMode === 'zombies' && this.zPhase !== 'wave') return;
    // Parede Tempestade do bot quando está machucado em combate (CS)
    bot.wallCd -= dt;
    if (this.gameMode === 'cs' && bot.walls > 0 && bot.wallCd <= 0 && bot.hp < 130
      && (bot.combatPlayer || bot.combatBot) && this.rng() > 0.6) {
      bot.walls -= 1;
      bot.wallCd = 14;
      this.placeWallAt(bot.pos, bot.yaw);
    }
    // granada ocasional dos bots (equilibrada: pouca munição e recarga longa)
    bot.grenadeCd -= dt;
    if (bot.grenades > 0 && bot.grenadeCd <= 0 && bot.reaction <= 0) {
      const targetPos = bot.combatPlayer
        ? this.playerPos
        : bot.combatBot?.alive ? bot.combatBot.pos : null;
      if (targetPos) {
        const dist = bot.pos.distanceTo(targetPos);
        if (dist > 13 && dist < 36 && !this.segmentBlocked(
          bot.pos.clone().add(new THREE.Vector3(0, 1.6, 0)),
          targetPos.clone().add(new THREE.Vector3(0, 1, 0)))) {
          bot.grenades -= 1;
          bot.grenadeCd = 20 + this.rng() * 16;
          const flight = 1.45;
          const aim = targetPos.clone();
          aim.x += (this.rng() - 0.5) * 5;
          aim.z += (this.rng() - 0.5) * 5;
          const origin = bot.pos.clone().add(new THREE.Vector3(0, 1.7, 0));
          const vel = aim.clone().sub(origin).divideScalar(flight);
          vel.y = 0.5 * 22 * flight + (aim.y - origin.y) / flight;
          this.spawnGrenade(origin, vel, bot);
          if (bot.pos.distanceTo(this.playerPos) < 90) this.toast(`💣 ${bot.name} jogou uma granada!`);
          return;
        }
      }
    }
    if (!bot.weapon || bot.fireCd > 0) return;
    if (bot.reaction > 0) {
      bot.reaction -= dt;
      return;
    }
    const def = bot.weapon;
    const targetStanceH = bot.combatPlayer
      ? (this.stance === 'prone' ? 0.36 : this.stance === 'crouch' ? 0.85 : 1.15)
      : bot.combatBot ? this.botHitHeights(bot.combatBot).chest : 1.15;
    const targetPos = bot.combatPlayer
      ? this.playerPos.clone().add(new THREE.Vector3(0, targetStanceH, 0))
      : bot.combatBot?.pos.clone().add(new THREE.Vector3(0, targetStanceH, 0));
    if (!targetPos) return;
    const from = bot.pos.clone().add(new THREE.Vector3(0, this.botHitHeights(bot).chest + 0.24, 0));
    const dist = from.distanceTo(targetPos);
    if (dist > def.range) return;
    if (this.segmentBlocked(from, targetPos)) return;

    bot.fireCd += def.fireInterval * (2.1 - bot.skill * 0.55) * (0.85 + this.rng() * 0.5);
    if (def.id === 'sniper' || def.id === 'escopeta') bot.fireCd *= 1.5;
    this.recentShots.push({ x: bot.pos.x, z: bot.pos.z, t: this.time, enemy: bot.team === 'enemy' });

    // precisão equilibrada: sem aimbot, pior longe e contra alvo se mexendo/agachado
    let hitChance = 0.34 * bot.skill * (bot.team === 'enemy' ? this.difficulty.hitMult : 1);
    hitChance *= clamp(1.25 - dist / 95, 0.3, 1.1);
    if (bot.combatPlayer) {
      if (Math.hypot(this.moveX, this.moveY) > 0.3) hitChance *= this.sprint ? 0.62 : 0.78;
      if (this.stance === 'crouch') hitChance *= 0.8;
      if (this.stance === 'prone') hitChance *= 0.62;
    }
    const hit = this.rng() < hitChance;
    const end = targetPos.clone();
    if (!hit) {
      end.x += (this.rng() - 0.5) * 3.2;
      end.y += (this.rng() - 0.5) * 1.8;
      end.z += (this.rng() - 0.5) * 3.2;
    }
    bot.kickAt = this.time;
    bot.kickStrength = Math.max(0.45, Math.min(1.7, def.recoil / 0.011));
    this.flashWeapon(bot.weaponMesh, bot.kickStrength);
    this.spawnShell(bot.weaponMesh, bot.yaw);
    const shotDir = end.clone().sub(from).normalize();
    this.tracer(this.botMuzzleWorld(bot), end, bot.team === 'ally' ? 0x4ade80 : 0xff8a5c);
    this.spawnImpact(end, shotDir, hit ? 'flesh' : 'ground');
    const playerDist = bot.pos.distanceTo(this.playerPos);
    if (playerDist < 190) {
      const toBot = bot.pos.clone().sub(this.playerPos);
      const pan = playerDist > 0.1
        ? (toBot.x * Math.cos(this.yaw) - toBot.z * Math.sin(this.yaw)) / playerDist : 0;
      this.host.sfx('shot', `${def.id}@${Math.round(playerDist)}#${pan.toFixed(2)}`);
    }

    if (!hit) return;
    const headshot = this.rng() < 0.18;
    const dmg = damageAtDistance(def, dist) * 0.52 * (headshot ? 1.6 : 1);
    if (bot.combatPlayer) {
      this.damagePlayer(dmg, bot.name, bot.pos, bot, headshot);
    } else if (bot.combatBot) {
      this.damageBot(bot.combatBot, dmg, false, headshot, bot.name, bot);
    }
  }

  /* ================= zona, airdrop e loot ================= */
  private updateZone(dt: number): void {
    const z = this.zone;
    if (!z.active) {
      if (this.phase === 'ground') {
        z.active = true;
        z.phaseIndex = 0;
        z.timer = ZONE_PHASES[0].wait;
        z.dps = 0;
        this.planNextZone();
        this.zoneWall.visible = true;
        this.zoneRing.visible = true;
        this.banner('🌀 Zona segura marcada!', 'Círculo azul = zona atual · amarelo = para onde fecha');
      }
      return;
    }
    z.timer -= dt;
    if (!z.shrinking && z.timer <= 0) {
      z.shrinking = true;
      z.timer = ZONE_PHASES[z.phaseIndex].shrink;
      z.fromX = z.x; z.fromZ = z.z; z.fromR = z.radius;
      z.dps = ZONE_PHASES[z.phaseIndex].dps;
      this.banner('⚠️ A zona está encolhendo!', 'Corra para o círculo amarelo');
      this.host.sfx('warning');
      if (z.phaseIndex === 1) this.spawnAirdrop();
      for (const bot of this.bots) if (bot.team === 'enemy') bot.zonePoint = this.randomZonePoint();
    } else if (z.shrinking) {
      const phase = ZONE_PHASES[z.phaseIndex];
      const t = clamp(1 - z.timer / phase.shrink, 0, 1);
      z.x = lerp(z.fromX, z.tx, t);
      z.z = lerp(z.fromZ, z.tz, t);
      z.radius = lerp(z.fromR, z.tradius, t);
      if (z.timer <= 0) {
        z.shrinking = false;
        z.x = z.tx; z.z = z.tz; z.radius = z.tradius;
        if (z.phaseIndex < ZONE_PHASES.length - 1) {
          z.phaseIndex += 1;
          z.timer = ZONE_PHASES[z.phaseIndex].wait;
          this.planNextZone();
        } else {
          z.timer = 999;
        }
      }
    }
    this.zoneWall.position.set(z.x, 75, z.z);
    this.zoneWall.scale.set(Math.max(1, z.radius), 1, Math.max(1, z.radius));
    this.zoneRing.position.set(z.tx, Math.max(1.2, getTerrainHeight(z.tx, z.tz) + 1), z.tz);
    this.zoneRing.scale.set(Math.max(1, z.tradius), Math.max(1, z.tradius), 1);

    // dano fora da zona
    this.zoneTick += dt;
    if (this.zoneTick >= 0.5) {
      const tickDt = this.zoneTick;
      this.zoneTick = 0;
      if (z.dps > 0) {
        if (this.phase === 'ground' && this.hp > 0
          && Math.hypot(this.playerPos.x - z.x, this.playerPos.z - z.z) > z.radius) {
          this.damagePlayer(z.dps * tickDt, 'Zona');
        }
        for (const bot of this.bots) {
          if (!bot.alive || bot.state !== 'ground') continue;
          if (Math.hypot(bot.pos.x - z.x, bot.pos.z - z.z) > z.radius) {
            bot.hp -= z.dps * tickDt * 0.85;
            if (bot.hp <= 0) this.damageBot(bot, 999, false, false, 'Zona');
            else if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
          }
        }
      }
    }
  }

  private planNextZone(): void {
    const z = this.zone;
    const phase = ZONE_PHASES[z.phaseIndex];
    const maxOffset = Math.max(0, z.radius - phase.radius) * 0.72;
    const b = this.brMap.bounds;
    // v54: centro da próxima zona em terra (não fecha no meio do mar)
    let bestX = z.x; let bestZ = z.z; let bestH = -Infinity;
    for (let i = 0; i < 24; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * maxOffset;
      const cx = clamp(z.x + Math.cos(a) * r, b.minX + 60, b.maxX - 60);
      const cz = clamp(z.z + Math.sin(a) * r, b.minZ + 60, b.maxZ - 60);
      const h = getTerrainHeight(cx, cz);
      if (h > bestH) { bestH = h; bestX = cx; bestZ = cz; }
      if (h > 2.2) break;
    }
    z.tx = bestX;
    z.tz = bestZ;
    z.tradius = phase.radius;
  }

  private spawnAirdrop(): void {
    if (!this.airdrop || this.airdrop.spawned) return;
    let x = this.zone.tx; let z = this.zone.tz;
    for (let i = 0; i < 16; i++) { // airdrop em terra, não na água
      const a = this.rng() * Math.PI * 2;
      const r = this.rng() * this.zone.tradius * 0.5;
      x = this.zone.tx + Math.cos(a) * r;
      z = this.zone.tz + Math.sin(a) * r;
      if (getTerrainHeight(x, z) > 1.2) break;
    }
    this.airdrop.pos.set(x, 150, z);
    this.airdrop.group.position.copy(this.airdrop.pos);
    this.airdrop.group.visible = true;
    this.airdrop.chute.visible = true;
    this.airdrop.spawned = true;
    this.banner('📦 Caixa especial caindo!', 'Veja o marcador no minimapa');
    this.host.sfx('warning');
  }

  private updateAirdrop(dt: number): void {
    const drop = this.airdrop;
    if (!drop?.spawned || drop.landed) return;
    drop.pos.y -= 6.5 * dt;
    const groundY = Math.max(getTerrainHeight(drop.pos.x, drop.pos.z), 0.15);
    if (drop.pos.y <= groundY) {
      drop.pos.y = groundY;
      drop.landed = true;
      drop.chute.visible = false;
      const item = this.addLoot('crate', drop.pos.x, drop.pos.z, 'sniper', 120, true);
      item.group.visible = false; // o visual é a própria caixa do airdrop
      this.banner('📦 Caixa especial pousou!', 'Pegue a Sniper Falcão e o colete');
    }
    drop.group.position.copy(drop.pos);
  }

  private nearestLoot(): LootItem | null {
    if (this.phase !== 'ground') return null;
    let best: LootItem | null = null;
    let bestDist = 3.4;
    for (const item of this.loot) {
      if (item.taken) continue;
      const d = item.pos.distanceTo(this.playerPos);
      if (d < bestDist && Math.abs(item.pos.y - this.playerPos.y) < 2.6) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  lootLabel(item: LootItem): string {
    switch (item.kind) {
      case 'weapon': return item.weapon ? `${WEAPONS[item.weapon].icon} ${WEAPONS[item.weapon].name}` : 'Arma';
      case 'ammo': return '🧰 Munição';
      case 'medkit': return '🩹 Kit médico';
      case 'vest': case 'vest1': return '🦺 Colete Nível 1';
      case 'vest2': return '🦺 Colete Nível 2';
      case 'vest3': return '🦺 Colete Nível 3';
      case 'helmet1': return '🪖 Capacete Nível 1';
      case 'helmet2': return '🪖 Capacete Nível 2';
      case 'helmet3': return '🪖 Capacete Nível 3';
      case 'coins': return `🪙 ${item.amount} moedas`;
      case 'grenade': return '💣 Granada';
      case 'wall': return '🧊 Parede de gel';
      case 'scope2': return '🔭 Luneta 2x';
      case 'scope4': return '🔭 Luneta 4x';
      case 'scope8': return '🔭 Luneta 8x';
      case 'crate': return item.airdrop ? '📦 Caixa especial' : '🎒 Caixa do eliminado';
    }
  }

  pickup(): void {
    if (this.netRole === 'guest') { this.pendingActions.push('pickup'); return; }
    const item = this.nearestLoot();
    if (!item) return;
    item.taken = true;
    item.group.visible = false;
    if (item.airdrop && this.airdrop) this.airdrop.group.visible = false;
    this.host.sfx('pickup');

    const giveWeapon = (id: WeaponId): void => {
      const def = WEAPONS[id];
      this.slots = normalizeWeaponSlots(this.slots);
      const ownedIndex = this.slots.findIndex((sl) => sl?.id === id);
      if (ownedIndex >= 0) {
        const owned = this.slots[ownedIndex]!;
        owned.ammo = Math.max(owned.ammo, def.magazine);
        owned.reserve += def.magazine * 2;
        this.activeSlot = ownedIndex;
        this.refreshPlayerWeapon();
        return;
      }
      const target = weaponPickupTarget(this.slots, id, this.activeSlot);
      const old = this.slots[target];
      if (old && old.id !== id) {
        this.addLoot('weapon', this.playerPos.x + 1, this.playerPos.z + 0.5, old.id);
      }
      this.slots[target] = { id, ammo: def.magazine, reserve: def.magazine * 2, attachments: [] };
      this.activeSlot = target;
      this.refreshPlayerWeapon();
    };

    switch (item.kind) {
      case 'weapon':
        if (item.weapon) {
          giveWeapon(item.weapon);
          this.toast(`Pegou ${WEAPONS[item.weapon].name}!`);
        }
        break;
      case 'ammo': {
        let added = 0;
        for (const slot of this.slots) {
          if (slot) { slot.reserve += WEAPONS[slot.id].magazine; added += WEAPONS[slot.id].magazine; }
        }
        this.toast(added > 0 ? `+${added} de munição` : 'Munição guardada (pegue uma arma)');
        if (added === 0) this.coinsCollected += 5;
        break;
      }
      case 'medkit':
        this.medkits = Math.min(6, this.medkits + 1);
        this.toast(`Kit médico guardado (${this.medkits})`);
        break;
      case 'vest': case 'vest1': case 'vest2': case 'vest3': {
        const level = vestLevelOfKind(item.kind);
        if (level > this.vestLevel) {
          if (this.vestLevel > 0) {
            this.addLoot(`vest${this.vestLevel}` as LootKind, this.playerPos.x + 1, this.playerPos.z + 0.5);
          }
          this.vestLevel = level;
          this.shield = Math.max(this.shield, vestShieldOfLevel(level));
          this.host.hero.setVest(level);
          this.toast(`🦺 Colete Nível ${level} equipado! ${this.shield} de escudo, dano no corpo ${Math.round(vestDamageReduction(level) * 100)}% menor`);
        } else {
          this.shield = Math.max(this.shield, vestShieldOfLevel(level));
          this.coinsCollected += 15;
          this.toast(`Colete Nível ${level} virou escudo/moedas (o seu é Nível ${this.vestLevel})`);
        }
        break;
      }
      case 'helmet1': case 'helmet2': case 'helmet3': {
        const level = helmetLevelOfKind(item.kind);
        if (level > this.helmetLevel) {
          if (this.helmetLevel > 0) {
            this.addLoot(`helmet${this.helmetLevel}` as LootKind, this.playerPos.x + 1, this.playerPos.z + 0.5);
          }
          this.helmetLevel = level;
          this.host.hero.setHelmet(level);
          this.toast(`🪖 Capacete Nível ${level} equipado! Headshot dói ${Math.round(helmetHeadshotReduction(level) * 100)}% menos`);
        } else {
          this.coinsCollected += 15;
          this.toast(`Capacete Nível ${level} guardado como moedas (o seu é Nível ${this.helmetLevel})`);
        }
        break;
      }
      case 'coins':
        this.coinsCollected += item.amount;
        this.toast(`+${item.amount} moedas da partida`);
        break;
      case 'grenade':
        this.grenades = Math.min(6, this.grenades + 1);
        this.toast(`💣 Granada guardada (${this.grenades}) — segure o botão para mirar o arco`);
        break;
      case 'wall':
        this.wallItems = Math.min(WALL_MAX_CARRIED, this.wallItems + 1);
        this.toast(`🧊 Parede de gel guardada (${this.wallItems})`);
        break;
      case 'scope2':
      case 'scope4':
      case 'scope8': {
        const slot = this.slots[this.activeSlot] ?? this.slots.find((sl) => sl !== null);
        if (!slot) {
          this.coinsCollected += 20;
          this.toast('🔭 Luneta guardada como moedas (pegue uma arma primeiro)');
        } else {
          slot.attachments = slot.attachments.filter(
            (a) => !['scope', 'scope2', 'scope4', 'scope8'].includes(a));
          slot.attachments.push(item.kind);
          this.toast(`🔭 ${scopeLabel(slot.attachments)} instalada na ${WEAPONS[slot.id].name}! Aperte 🔭 para mirar.`);
          this.refreshPlayerWeapon();
        }
        break;
      }
      case 'crate':
        if (item.weapon) giveWeapon(item.weapon);
        this.medkits = Math.min(6, this.medkits + 1);
        this.grenades = Math.min(6, this.grenades + 1);
        this.wallItems = Math.min(WALL_MAX_CARRIED, this.wallItems + 1);
        this.shield = Math.max(this.shield, item.airdrop ? 100 : 50);
        if (item.airdrop && this.helmetLevel < 3) { this.helmetLevel = 3; this.host.hero.setHelmet(3); }
        if (item.airdrop && this.vestLevel < 3) { this.vestLevel = 3; this.host.hero.setVest(3); }
        this.coinsCollected += item.amount;
        this.toast(item.airdrop
          ? 'Caixa especial: Sniper Falcão + colete Nível 3 + capacete Nível 3!'
          : 'Caixa aberta: arma, kit e moedas!');
        break;
    }
    this.emitSnapshot();
  }

  private updateLootVisuals(dt: number, t: number): void {
    this.lootVisTimer -= dt;
    const checkVis = this.lootVisTimer <= 0;
    if (checkVis) this.lootVisTimer = 0.3;
    for (const item of this.loot) {
      if (item.taken) continue;
      if (checkVis) {
        item.group.visible = item.pos.distanceTo(this.playerPos) < 110 || this.phase === 'plane';
      }
      if (item.group.visible) {
        item.group.rotation.y += dt * 1.4;
        item.group.position.y = item.pos.y + Math.sin(t * 2.6 + item.pos.x) * 0.07;
      }
    }
  }

  /* ================= Parte 4: Contra Squad 4x4 ================= */
  private setupContraSquad(): void {
    this.spawnBots(7, 3); // 3 aliados + 4 inimigos
    for (const bot of this.bots) {
      bot.state = 'ground';
      bot.chute.visible = false;
      bot.group.visible = true;
      bot.landTime = -30;
    }
    this.stats.csMatches = 1;
    if (this.csMap.id === 'porto') this.buildPortoContainers();
    this.buildCsArena();
    this.startCsRound(true);
    this.banner(`⚔️ Contra Squad · ${this.csMap.name}`,
      'Compre seu equipamento — primeiro a vencer 4 rounds!');
  }

  /** Parte 5: contêineres e caixas de cobertura do Porto Tempestade (original). */
  private buildPortoContainers(): void {
    const defs: Array<{ x: number; z: number; w: number; d: number; h: number; color: number }> = [
      { x: -158, z: 171, w: 7, d: 2.6, h: 2.7, color: 0x2563eb },
      { x: -158, z: 181, w: 7, d: 2.6, h: 2.7, color: 0xdc2626 },
      { x: -138, z: 171, w: 7, d: 2.6, h: 2.7, color: 0x16a34a },
      { x: -138, z: 181, w: 7, d: 2.6, h: 2.7, color: 0xd97706 },
      { x: -148, z: 167.5, w: 8, d: 2.4, h: 2.7, color: 0x7c3aed },
      { x: -148, z: 184.5, w: 8, d: 2.4, h: 2.7, color: 0x0891b2 },
      { x: -148, z: 176, w: 3.2, d: 3.2, h: 1.6, color: 0x92400e },
      { x: -164, z: 176, w: 2.4, d: 2.4, h: 1.4, color: 0x475569 },
      { x: -132, z: 176, w: 2.4, d: 2.4, h: 1.4, color: 0x475569 },
    ];
    for (const d of defs) {
      const baseY = Math.max(this.host.supportHeight(d.x, 30, d.z), 0.15);
      const group = new THREE.Group();
      const body = boxMesh(d.w, d.h, d.d, mat(d.color, 0.55), 0, d.h / 2, 0);
      group.add(body);
      // nervuras do contêiner + faixa clara no topo
      const ribs = Math.max(3, Math.floor(d.w / 1.1));
      for (let i = 0; i < ribs; i++) {
        const rx = -d.w / 2 + (i + 0.5) * (d.w / ribs);
        group.add(boxMesh(0.14, d.h * 0.92, d.d + 0.06, mat(0x111827, 0.6), rx, d.h / 2, 0));
      }
      group.add(boxMesh(d.w + 0.08, 0.16, d.d + 0.08, mat(0xf8fafc, 0.5), 0, d.h + 0.05, 0));
      group.position.set(d.x, baseY, d.z);
      this.root.add(group);
      this.arenaWalls.push({
        minX: d.x - d.w / 2, maxX: d.x + d.w / 2,
        minY: baseY, maxY: baseY + d.h,
        minZ: d.z - d.d / 2, maxZ: d.z + d.d / 2,
      });
    }
  }

  /** Zona da arena (limite visível) + barreira vermelha das bases. */
  private buildCsArena(): void {
    const map = this.csMap;
    const b = map.bounds;
    const group = new THREE.Group();
    const zoneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
    });
    const mkPlane = (w: number, h: number, x: number, y: number, z: number, rotY: number,
      material: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      group.add(mesh);
      return mesh;
    };
    const baseY = Math.max(this.host.supportHeight(map.centerX, 30, map.centerZ), 0.15);
    // limite da zona segura da arena (não sai daqui)
    mkPlane(b.maxX - b.minX, 5, (b.minX + b.maxX) / 2, baseY + 2.5, b.minZ, 0, zoneMat);
    mkPlane(b.maxX - b.minX, 5, (b.minX + b.maxX) / 2, baseY + 2.5, b.maxZ, 0, zoneMat);
    mkPlane(b.maxZ - b.minZ, 5, b.minX, baseY + 2.5, (b.minZ + b.maxZ) / 2, Math.PI / 2, zoneMat);
    mkPlane(b.maxZ - b.minZ, 5, b.maxX, baseY + 2.5, (b.minZ + b.maxZ) / 2, Math.PI / 2, zoneMat);

    // barreira vermelha translúcida tampando a saída de cada base
    const barrierMat = new THREE.MeshBasicMaterial({
      color: 0xef4444, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false,
    });
    const barrierGroup = new THREE.Group();
    const span = 40; // largura da boca da base
    const addBarrier = (aabb: (typeof this.arenaWalls)[number], mesh: THREE.Mesh): void => {
      this.arenaWalls.push({ ...aabb, barrier: true });
      barrierGroup.add(mesh);
    };
    if (map.axis === 'z') {
      for (const [spawn, dir] of [[map.spawnUs, 1], [map.spawnThem, -1]] as Array<[number, number]>) {
        const z = spawn + dir * 7;
        const y = Math.max(this.host.supportHeight(map.centerX, 30, z), 0.15);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, 4.2), barrierMat);
        mesh.position.set(map.centerX, y + 2.1, z);
        addBarrier({
          minX: map.centerX - span / 2, maxX: map.centerX + span / 2,
          minY: y - 1, maxY: y + 4.2, minZ: z - 0.25, maxZ: z + 0.25,
        }, mesh);
      }
    } else {
      for (const [spawn, dir] of [[map.spawnUs, 1], [map.spawnThem, -1]] as Array<[number, number]>) {
        const x = spawn + dir * 7;
        const y = Math.max(this.host.supportHeight(x, 30, map.centerZ), 0.15);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, 4.2), barrierMat);
        mesh.position.set(x, y + 2.1, map.centerZ);
        mesh.rotation.y = Math.PI / 2;
        addBarrier({
          minX: x - 0.25, maxX: x + 0.25,
          minY: y - 1, maxY: y + 4.2,
          minZ: map.centerZ - span / 2, maxZ: map.centerZ + span / 2,
        }, mesh);
      }
    }
    group.add(barrierGroup);
    this.csBarrierGroup = barrierGroup;
    this.root.add(group);
  }

  private csSpawnPos(team: 'us' | 'them', index: number): THREE.Vector3 {
    const { x, z } = csSpawnXZ(this.csMap, team, index);
    return new THREE.Vector3(x, Math.max(this.host.supportHeight(x, 30, z), 0.15), z);
  }

  /** Ponto de avanço (lane) do bot conforme o eixo do mapa. */
  private csLaneWaypoint(bot: Bot, advance: boolean): THREE.Vector3 {
    const map = this.csMap;
    const enemyCoord = bot.team === 'ally' ? map.spawnThem : map.spawnUs;
    const jitter = (this.rng() - 0.5) * (map.axis === 'z' ? 36 : 14);
    if (map.axis === 'z') {
      const nearEnemy = Math.abs(bot.pos.z - enemyCoord) < 18;
      return new THREE.Vector3(
        clamp(bot.pos.x + jitter, map.bounds.minX + 8, map.bounds.maxX - 8), 0,
        advance && !nearEnemy ? enemyCoord : map.centerZ + (this.rng() - 0.5) * 30);
    }
    const nearEnemy = Math.abs(bot.pos.x - enemyCoord) < 10;
    return new THREE.Vector3(
      advance && !nearEnemy ? enemyCoord : map.centerX + (this.rng() - 0.5) * 16, 0,
      clamp(bot.pos.z + jitter, map.bounds.minZ + 3, map.bounds.maxZ - 3));
  }

  private startCsRound(first = false): void {
    this.csPhase = 'buy';
    if (this.csBarrierGroup) this.csBarrierGroup.visible = true;
    this.csTimer = CS_BUY_SECONDS;
    this.firing = false;
    this.scoped = false;
    // limpa paredes/granadas do round anterior
    for (const w of this.iceWalls) w.mesh.removeFromParent();
    this.iceWalls = [];
    for (const pr of this.projectiles) pr.mesh.removeFromParent();
    this.projectiles = [];

    // jogador: quem sobreviveu mantém o equipamento; quem morreu volta de pistola
    const playerDied = !first && this.hp <= 0;
    if (first || playerDied) {
      this.slots = [
        null, null,
        { id: 'pistola', ammo: WEAPONS.pistola.magazine, reserve: 999, attachments: [] },
      ];
      this.activeSlot = SIDEARM_SLOT;
      this.medkits = 0;
      this.grenades = 0;
      this.wallItems = WALL_START;
      this.wallRechargeT = 0;
      this.csVest = false;
      this.vestLevel = 0; this.host.hero.setVest(0);
    } else {
      for (const slot of this.slots) {
        if (slot) {
          slot.ammo = magazineCapacity(slot.id, slot.attachments ?? []);
          slot.reserve = 999;
        }
      }
    }
    this.hp = 200;
    this.shield = this.csVest ? 100 : this.character.startShield;
    this.stance = 'stand';
    this.playerVel.x = 0; this.playerVel.z = 0;
    this.stanceBlend = { crouch: 0, prone: 0 };
    this.playerPos.copy(this.csSpawnPos('us', 1));
    this.facing = csFacingYaw(this.csMap, 'us'); // olhando para o time rival
    this.yaw = this.facing - Math.PI;
    this.pitch = 0.22;
    this.host.hero.group.rotation.x = 0;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.refreshPlayerWeapon();

    // bots: mortos (ou round 1) compram com as moedas deles; vivos mantêm a arma
    let allyIdx = 0;
    let enemyIdx = 0;
    for (const bot of this.bots) {
      const team = bot.team === 'ally' ? 'us' : 'them';
      const idx = bot.team === 'ally' ? [0, 2, 3][allyIdx++] : enemyIdx++;
      if (bot.human) {
        this.resetHumanForCsRound(bot, first);
      } else if (first || !bot.alive) {
        const loadout = csBotLoadout(bot.csCoins, this.rng);
        bot.csCoins -= loadout.spent;
        bot.weapon = WEAPONS[loadout.weapon];
        bot.weaponMesh.clear();
        bot.weaponMesh.add(buildWeaponMesh(bot.weapon, bot.weaponSkin));
        bot.csShield = loadout.shield;
        bot.grenades = loadout.grenades;
        bot.walls = loadout.walls;
      }
      bot.alive = true;
      bot.hp = 200;
      bot.shield = bot.human ? (bot.human.csVest ? 100 : bot.human.character.startShield) : bot.csShield;
      if (!bot.human && this.gameMode === 'cs') {
        bot.vestLevel = bot.csShield >= 100 ? 2 : bot.csShield >= 50 ? 1 : 0;
        bot.figure?.setVest(bot.vestLevel);
      }
      bot.state = 'ground';
      bot.combatBot = null;
      bot.combatPlayer = false;
      bot.reaction = 0;
      bot.fireCd = 0;
      bot.grenadeCd = 8 + this.rng() * 10;
      bot.wallCd = 5;
      bot.pos.copy(this.csSpawnPos(team, idx));
      bot.yaw = csFacingYaw(this.csMap, team);
      bot.csWaypoint = this.csLaneWaypoint(bot, false);
      bot.group.visible = true;
      bot.group.rotation.x = 0;
      bot.group.position.copy(bot.pos);
      bot.group.rotation.y = bot.yaw;
      if (bot.nameSprite) {
        bot.nameSprite.visible = true;
        this.drawNameSprite(bot, bot.nameSprite);
      }
    }
    this.emitSnapshot();
  }

  /** Compra na loja do round. Retorna true se comprou. */
  csBuy(id: CsShopItemId): boolean {
    if (this.netRole === 'guest') { this.pendingBuys.push(id); return true; }
    if (this.gameMode !== 'cs' || this.csPhase !== 'buy') return false;
    const item = csShopItem(id);
    if (this.csCoins < item.price) {
      this.toast(`Sem moedas do round para ${item.name} (${item.price} 🪙)`);
      return false;
    }
    if (item.kind === 'weapon') {
      const wid = id as WeaponId;
      this.slots = normalizeWeaponSlots(this.slots);
      const owned = this.slots.find((sl) => sl?.id === wid);
      if (owned) {
        owned.ammo = magazineCapacity(wid, owned.attachments);
        owned.reserve = 999;
        this.toast(`${item.name} recarregada!`);
        this.emitSnapshot();
        return true; // recarregar é grátis
      }
      const fresh: WeaponSlot = {
        id: wid, ammo: WEAPONS[wid].magazine, reserve: 999, attachments: [],
      };
      this.slots = normalizeWeaponSlots(this.slots);
      const target = weaponPickupTarget(this.slots, wid, this.activeSlot);
      this.slots[target] = fresh;
      this.activeSlot = target;
      this.refreshPlayerWeapon();
    } else if (item.kind === 'attachment') {
      const slot = this.slots[this.activeSlot] ?? this.slots[0] ?? this.slots[1] ?? this.slots[SIDEARM_SLOT];
      if (!slot) { this.toast('Compre uma arma antes do acessório.'); return false; }
      if (slot.attachments.includes(id as AttachmentId)) {
        this.toast(`${item.name} já está na sua ${WEAPONS[slot.id].name}.`);
        return false;
      }
      if (['scope', 'scope2', 'scope4', 'scope8'].includes(id)) {
        slot.attachments = slot.attachments.filter(
          (a) => !['scope', 'scope2', 'scope4', 'scope8'].includes(a));
      }
      slot.attachments.push(id as AttachmentId);
      if (id === 'mag') slot.ammo = magazineCapacity(slot.id, slot.attachments ?? []);
      this.toast(`${item.icon} ${item.name} instalada na ${WEAPONS[slot.id].name}!`);
      this.csCoins -= item.price;
      this.host.sfx('pickup');
      this.emitSnapshot();
      return true;
    } else if (id === 'vest') {
      if (this.csVest && this.shield >= 100) { this.toast('Colete já equipado.'); return false; }
      this.csVest = true;
      this.shield = 100;
      this.vestLevel = 2; this.host.hero.setVest(2);
    } else if (id === 'medkit') {
      if (this.medkits >= 3) { this.toast('Máximo de 3 kits.'); return false; }
      this.medkits += 1;
    } else if (id === 'grenade') {
      if (this.grenades >= 3) { this.toast('Máximo de 3 granadas.'); return false; }
      this.grenades += 1;
    } else if (id === 'wall') {
      if (this.wallItems >= WALL_MAX_CARRIED) { this.toast(`Máximo de ${WALL_MAX_CARRIED} paredes de gel.`); return false; }
      this.wallItems += 1;
    }
    this.csCoins -= item.price;
    this.host.sfx('pickup');
    this.toast(`${item.icon} ${item.name} comprado por ${item.price} 🪙`);
    this.emitSnapshot();
    return true;
  }

  /** Botão PRONTO da fase de compra: começa o round já. */
  csReady(): void {
    if (this.netRole === 'guest') { this.pendingActions.push('ready'); return; }
    if (this.gameMode !== 'cs' || this.csPhase !== 'buy') return;
    this.csTimer = 0;
    this.beginCsFight();
  }

  private beginCsFight(): void {
    this.csPhase = 'fight';
    if (this.csBarrierGroup) this.csBarrierGroup.visible = false; // barreira liberada!
    this.csTimer = CS_ROUND_SECONDS;
    this.banner(`⚔️ Round ${this.csRound} — VALENDO!`,
      `Placar ${this.csScoreUs} x ${this.csScoreThem} · elimine o time rival`);
    this.host.sfx('warning');
    this.emitSnapshot();
  }

  private csAlive(team: 'us' | 'them'): number {
    if (team === 'us') {
      return (this.hp > 0 ? 1 : 0) + this.bots.filter((b) => b.alive && b.team === 'ally').length;
    }
    return this.bots.filter((b) => b.alive && b.team === 'enemy').length;
  }

  private csCheckRoundEnd(): void {
    if (this.gameMode !== 'cs' || this.csPhase !== 'fight') return;
    const us = this.csAlive('us');
    const them = this.csAlive('them');
    if (us > 0 && them > 0) return;
    this.endCsRound(us > 0 ? 'us' : 'them', us > 0 ? 'Time rival eliminado!' : 'Seu time foi eliminado');
  }

  private endCsRound(winner: 'us' | 'them' | null, reason: string): void {
    if (winner === 'us') {
      this.csScoreUs += 1;
      this.stats.csRoundsWon += 1;
    } else if (winner === 'them') {
      this.csScoreThem += 1;
    }
    for (const bot of this.bots) {
      if (bot.human && winner !== null && (bot.team === 'ally') === (winner === 'us')) {
        bot.human.csRoundsWon += 1;
      }
    }
    // economia: todos ganham moedas do round
    this.csCoins = csCoinsAfterRound(this.csCoins, winner === 'us');
    for (const bot of this.bots) {
      const botWon = (bot.team === 'ally') === (winner === 'us');
      bot.csCoins = csCoinsAfterRound(bot.csCoins, winner !== null && botWon);
    }
    this.csPhase = 'roundEnd';
    this.csTimer = 3.6;
    this.firing = false;
    this.scoped = false;
    const matchPoint = this.csScoreUs === CS_ROUNDS_TO_WIN || this.csScoreThem === CS_ROUNDS_TO_WIN;
    this.banner(
      winner === 'us' ? '🏆 Round seu!' : winner === 'them' ? '💀 Round do rival' : '🤝 Round empatado',
      `${reason} · Placar ${this.csScoreUs} x ${this.csScoreThem}${matchPoint ? '' : ' · prepare a compra'}`);
    this.host.sfx(winner === 'us' ? 'victory' : 'defeat');
    this.emitSnapshot();
  }

  private updateContraSquad(dt: number): void {
    if (this.csEndDelay > 0) {
      this.csEndDelay -= dt;
      if (this.csEndDelay <= 0 && this.csResult && !this.endSent) {
        this.endSent = true;
        this.host.onCsEnd?.(this.csResult);
      }
      return;
    }
    if (this.csPhase === 'ended') return;
    this.csTimer -= dt;
    if (this.csPhase === 'buy' && this.csTimer <= 0) {
      this.beginCsFight();
    } else if (this.csPhase === 'fight' && this.csTimer <= 0) {
      // tempo acabou: vence quem tem mais vivos; depois, mais vida total
      const us = this.csAlive('us');
      const them = this.csAlive('them');
      if (us !== them) {
        this.endCsRound(us > them ? 'us' : 'them', 'Tempo esgotado — mais sobreviventes');
      } else {
        const hpUs = Math.max(0, this.hp) + this.bots
          .filter((b) => b.alive && b.team === 'ally').reduce((a, b) => a + b.hp + b.shield, 0);
        const hpThem = this.bots
          .filter((b) => b.alive && b.team === 'enemy').reduce((a, b) => a + b.hp + b.shield, 0);
        if (Math.abs(hpUs - hpThem) < 1) this.endCsRound(null, 'Tempo esgotado e empate total');
        else this.endCsRound(hpUs > hpThem ? 'us' : 'them', 'Tempo esgotado — mais vida no time');
      }
    } else if (this.csPhase === 'roundEnd' && this.csTimer <= 0) {
      if (this.csScoreUs >= CS_ROUNDS_TO_WIN || this.csScoreThem >= CS_ROUNDS_TO_WIN) {
        this.finishCs(false);
      } else {
        this.csRound += 1;
        this.startCsRound();
        this.banner(`🛒 Round ${this.csRound} — compra`,
          `Você tem ${this.csCoins} 🪙 · quem morreu volta de pistola`);
      }
    }
  }

  private finishCs(quit: boolean): void {
    if (this.endSent || this.csPhase === 'ended') return;
    const won = !quit && this.csScoreUs > this.csScoreThem;
    this.stats.csWins = won ? 1 : 0;
    if (this.netRole === 'host') {
      this.stats.onlineMatches = 1;
      this.stats.onlineWins = won ? 1 : 0;
      this.netEnded = true;
    }
    // MVP: maior número de abates da partida (você ou um bot)
    let mvpName = this.nickname;
    let mvpKills = this.kills;
    for (const bot of this.bots) {
      if (bot.csKills > mvpKills) {
        mvpKills = bot.csKills;
        mvpName = bot.name;
      }
    }
    this.csResult = {
      won, quit,
      scoreUs: this.csScoreUs, scoreThem: this.csScoreThem,
      kills: this.kills, deaths: this.csDeaths,
      mvpName, mvpKills,
      stats: { ...this.stats },
    };
    if (this.netRole === 'host') this.buildNetCsResults(quit, mvpName, mvpKills);
    this.csPhase = 'ended';
    this.phase = 'ended';
    this.firing = false;
    this.scoped = false;
    this.host.sfx(won ? 'victory' : 'defeat');
    this.csEndDelay = quit ? 0.01 : 1.4;
    this.emitSnapshot();
  }

  /* ================= Parte 4: Treino de Mira ================= */
  private setupTraining(): void {
    this.playerVel.x = 0; this.playerVel.z = 0;
    this.playerPos.set(48, Math.max(this.host.supportHeight(48, 20, 296), 0.15), 296);
    this.yaw = Math.PI; // mirando para o sul, para a fileira de alvos
    this.pitch = 0.2;
    this.facing = 0;
    this.hp = 200;
    this.shield = this.character.startShield;
    this.medkits = 3;
    this.grenades = 3;
    this.wallItems = 3;
    this.slots = [
      { id: 'rifle', ammo: WEAPONS.rifle.magazine, reserve: 9999, attachments: [] },
      null,
      { id: 'pistola', ammo: WEAPONS.pistola.magazine, reserve: 9999, attachments: [] },
    ];
    this.activeSlot = 0;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.refreshPlayerWeapon();
    this.buildTrainingTargets();
    this.banner('🎯 Treino de Mira', 'Bancada de armas e calibração no painel · desafios de 30s e 60s');
  }

  private buildTrainingTargets(): void {
    const defs: Array<{ kind: 'static' | 'moving' | 'dummy'; x: number; z: number; range: number; speed: number }> = [
      { kind: 'static', x: 34, z: 316, range: 0, speed: 0 },
      { kind: 'static', x: 48, z: 320, range: 0, speed: 0 },
      { kind: 'static', x: 62, z: 316, range: 0, speed: 0 },
      { kind: 'moving', x: 36, z: 334, range: 9, speed: 0.9 },
      { kind: 'moving', x: 60, z: 334, range: 9, speed: 1.25 },
      { kind: 'dummy', x: 42, z: 348, range: 12, speed: 1.5 },
      { kind: 'dummy', x: 56, z: 352, range: 12, speed: 1.9 },
      { kind: 'static', x: 48, z: 364, range: 0, speed: 0 },
    ];
    defs.forEach((d, i) => {
      const fig = this.buildBotFigure(i + 3);
      const y = Math.max(this.host.supportHeight(d.x, 20, d.z), 0.15);
      // placa de alvo no peito (vermelho/branco) para ler como alvo de treino
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.42, 0.08, 24),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }),
      );
      plate.rotation.x = Math.PI / 2;
      plate.position.set(0, 1.25, -0.24);
      const bullseye = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.1, 24),
        new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, emissive: 0x7f1d1d, emissiveIntensity: 0.4 }),
      );
      bullseye.rotation.x = Math.PI / 2;
      bullseye.position.set(0, 1.25, -0.26);
      const stand = boxMesh(0.12, 1.0, 0.12, mat(0x475569, 0.6), 0, 0.5, 0.18);
      fig.group.add(plate, bullseye, stand);
      fig.group.position.set(d.x, y, d.z);
      fig.group.rotation.y = Math.PI; // de frente para o jogador
      this.root.add(fig.group);
      const bot: Bot = {
        name: d.kind === 'dummy' ? 'Boneco' : 'Alvo',
        team: 'enemy',
        pos: new THREE.Vector3(d.x, y, d.z),
        yaw: Math.PI, hp: 120, shield: 0, alive: true, state: 'ground',
        target: new THREE.Vector3(d.x, 0, d.z),
        weapon: null, skill: 1, hasPulse: false, pulseCd: 999,
        ...fig,
        chute: buildRealParachute(0x94a3b8, false).group,
        nameSprite: null,
        jumpAt: 0, landTime: -30, think: 0, fireCd: 0, burst: 0, reaction: 0,
        strafeDir: i % 2 === 0 ? 1 : -1, strafeTimer: 0,
        zonePoint: new THREE.Vector3(d.x, 0, d.z),
        combatBot: null, combatPlayer: false,
        healTimer: 0, vy: 0, grenades: 0, grenadeCd: 0,
        csCoins: 0, csKills: 0, csDeaths: 0, csShield: 0, walls: 0, wallCd: 0,
        csWaypoint: new THREE.Vector3(d.x, 0, d.z),
        weaponSkin: 'padrao',
        netId: `b${this.netBotCounter++}`,
        training: d.kind,
        basePos: new THREE.Vector3(d.x, y, d.z),
        moveRange: d.range, moveSpeed: d.speed, respawnAt: 0,
      };
      bot.chute.visible = false;
      this.bots.push(bot);
      this.attachBotFigure(bot);
    });
  }

  private updateTrainingTarget(bot: Bot, dt: number, t: number): void {
    if (!bot.alive) {
      if (this.time >= (bot.respawnAt ?? 0)) {
        bot.alive = true;
        bot.hp = 120;
        bot.group.rotation.x = 0;
        if (bot.basePos) bot.pos.copy(bot.basePos);
      } else {
        return;
      }
    }
    if (bot.training !== 'static' && bot.basePos) {
      const range = bot.moveRange ?? 8;
      const speed = bot.moveSpeed ?? 1;
      // móvel: vai e volta lateral; boneco: strafe rápido e imprevisível
      const offset = bot.training === 'dummy'
        ? Math.sin(t * speed + bot.basePos.z) * range * 0.7
          + Math.sin(t * speed * 2.7 + bot.basePos.x) * range * 0.3
        : Math.sin(t * speed + bot.basePos.x) * range;
      const prevX = bot.pos.x;
      bot.pos.x = bot.basePos.x + offset;
      bot.pos.y = bot.basePos.y;
      bot.pos.z = bot.basePos.z + (bot.training === 'dummy' ? Math.sin(t * 0.9 + bot.basePos.x) * 2.5 : 0);
      const vx = dt > 0 ? (bot.pos.x - prevX) / dt : 0;
      bot.animSpeed = Math.abs(vx);
      this.poseBot(bot, t, Math.min(1, Math.abs(vx) / 6), 0, false, { speedMps: Math.abs(vx) });
    }
    bot.group.position.copy(bot.pos);
    bot.group.rotation.y = Math.PI;
  }

  /** Bancada do treino: troca a arma principal com munição infinita. */
  trainingGiveWeapon(id: WeaponId): void {
    if (this.gameMode !== 'training') return;
    this.slots = normalizeWeaponSlots(this.slots);
    const pickupTarget = weaponPickupTarget(this.slots, id, this.activeSlot);
    // Bancada: principal troca a principal ativa; pistola/Mini Uzi vão ao último slot.
    const target = pickupTarget !== SIDEARM_SLOT && this.activeSlot < SIDEARM_SLOT
      ? this.activeSlot : pickupTarget;
    const keep = this.slots[target]?.attachments ?? this.slots[0]?.attachments ?? [];
    this.slots[target] = {
      id, ammo: magazineCapacity(id, keep), reserve: 9999, attachments: [...keep],
    };
    this.activeSlot = target;
    this.reloadLeft = 0;
    this.refreshPlayerWeapon();
    this.host.sfx('click');
    this.toast(`${WEAPONS[id].icon} ${WEAPONS[id].name} na bancada — munição infinita`);
    this.emitSnapshot();
  }

  /** Bancada do treino: liga/desliga acessório grátis para testar o efeito. */
  trainingToggleAttachment(id: AttachmentId): void {
    if (this.gameMode !== 'training') return;
    const slot = this.slots[this.activeSlot];
    if (!slot) return;
    const idx = slot.attachments.indexOf(id);
    if (idx >= 0) slot.attachments.splice(idx, 1);
    else {
      if (['scope', 'scope2', 'scope4', 'scope8'].includes(id)) {
        slot.attachments = slot.attachments.filter(
          (a) => !['scope', 'scope2', 'scope4', 'scope8'].includes(a));
      }
      slot.attachments.push(id);
    }
    slot.ammo = magazineCapacity(slot.id, slot.attachments ?? []);
    this.host.sfx('click');
    this.emitSnapshot();
  }

  startTrainingChallenge(seconds: number): void {
    if (this.gameMode !== 'training' || this.training.challengeActive) return;
    this.training = {
      score: 0, hits: 0, shots: 0, headshots: 0,
      challengeActive: true, challengeLeft: seconds, challengeDuration: seconds,
    };
    for (const bot of this.bots) {
      bot.alive = true;
      bot.hp = 120;
      bot.group.rotation.x = 0;
      if (bot.basePos) bot.pos.copy(bot.basePos);
    }
    this.banner(`⏱️ Desafio de ${seconds}s!`, 'Acerte o máximo de alvos — headshot vale +50');
    this.host.sfx('warning');
    this.emitSnapshot();
  }

  private updateTraining(dt: number): void {
    if (!this.training.challengeActive) return;
    this.training.challengeLeft -= dt;
    if (this.training.challengeLeft > 0) return;
    this.training.challengeActive = false;
    this.training.challengeLeft = 0;
    const duration = this.training.challengeDuration;
    const previousBest = duration <= 30 ? this.trainingBest30 : this.trainingBest60;
    const rewards = trainingChallengeReward(this.training.score, previousBest);
    if (rewards.newRecord) {
      if (duration <= 30) this.trainingBest30 = this.training.score;
      else this.trainingBest60 = this.training.score;
    }
    const result: TrainingResult = {
      score: this.training.score,
      hits: this.training.hits,
      shots: this.training.shots,
      headshots: this.training.headshots,
      accuracy: trainingAccuracy(
        Math.min(this.training.hits, this.training.shots), this.training.shots),
      duration,
      newRecord: rewards.newRecord,
      rewards: { coins: rewards.coins, xp: rewards.xp },
    };
    this.stats.trainingChallenges += 1;
    this.banner(rewards.newRecord ? '🏆 Novo recorde!' : '⏱️ Fim do desafio',
      `${result.score} pontos · precisão ${result.accuracy}%`);
    this.host.sfx(rewards.newRecord ? 'victory' : 'pickup');
    this.host.onTrainingEnd?.(result);
    this.emitSnapshot();
  }

  /* ================= Parte 7: Noite dos Infectados ================= */
  private addZombiePoints(amount: number): void {
    const pts = Math.max(0, Math.round(amount));
    this.zPoints += pts;
    this.zPointsEarned += pts;
  }

  private buildZombieFigure(kind: ZombieKind): Pick<Bot, 'group' | 'legL' | 'legR' | 'armL' | 'armR' | 'weaponMesh'> {
    // v24: infectado também é modelo humano novo (tingido, olhos
    // brilhantes, peças do tipo) — nenhum zumbi quadrado.
    const fig = this.buildBotFigure(kind === 'chefao' ? 7 : kind === 'tanque' ? 4 : 2);
    fig.group.userData.zombieKind = kind;
    fig.group.scale.setScalar(ZOMBIES[kind].scale);
    return fig;
  }

  private buildBarricade(side: 'oeste' | 'leste', x: number): void {
    const z = 176;
    const baseY = Math.max(this.host.supportHeight(x, 30, z), 0.15);
    const group = new THREE.Group();
    const wood = mat(0x8a5a33, 0.85);
    const woodDark = mat(0x6b4423, 0.9);
    // tábuas horizontais atravessando o cais + postes
    for (let row = 0; row < 4; row++) {
      for (let seg = 0; seg < 5; seg++) {
        const plank = boxMesh(0.28, 0.42, 4.1, row % 2 ? woodDark : wood,
          (seg % 2 ? 0.08 : -0.08), 0.45 + row * 0.5, -8.2 + seg * 4.1);
        plank.rotation.x = (seg - 2) * 0.02;
        group.add(plank);
      }
    }
    for (let i = 0; i < 6; i++) {
      group.add(boxMesh(0.34, 2.5, 0.34, woodDark, 0, 1.25, -10 + i * 4));
    }
    // arame/fita de aviso no topo
    const tape = boxMesh(0.1, 0.16, 20.4,
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x854d0e, emissiveIntensity: 0.55 }),
      0, 2.42, 0);
    group.add(tape);
    group.position.set(x, baseY, z);
    this.root.add(group);
    const aabb = {
      minX: x - 0.45, maxX: x + 0.45,
      minY: baseY, maxY: baseY + 2.5,
      minZ: z - 10.2, maxZ: z + 10.2,
      shootThrough: true, // tábuas com vãos: dá para atirar nos infectados
    };
    this.arenaWalls.push(aabb);
    this.barricades.push({
      side, x, z, hp: ZOMBIE_BARRICADE_HP, maxHp: ZOMBIE_BARRICADE_HP,
      alive: true, mesh: group, aabb,
    });
  }

  private damageBarricade(
    bar: (typeof this.barricades)[number], damage: number,
  ): void {
    if (bar.hp <= 0) return;
    bar.hp = Math.max(0, bar.hp - damage);
    const frac = bar.hp / bar.maxHp;
    bar.mesh.scale.y = 0.35 + 0.65 * frac;
    bar.mesh.rotation.z = (1 - frac) * 0.05;
    if (bar.hp <= 0 && bar.alive) {
      bar.alive = false;
      this.arenaWalls = this.arenaWalls.filter((w) => w !== bar.aabb);
      bar.mesh.scale.y = 0.22;
      this.banner(`🪵 Barricada ${bar.side} caiu!`, 'Segure o botão de reparo perto dela para reconstruir');
      this.host.sfx('explosion');
      this.feed(`🧟 A horda derrubou a barricada ${bar.side}!`);
    }
    this.emitSnapshot();
  }

  private setupZombies(): void {
    this.buildPortoContainers();
    this.buildBarricade('oeste', -162);
    this.buildBarricade('leste', -134);
    this.zStations = [
      { id: 'armas', x: -156, z: 183, label: '🔫 Estação de Armas' },
      { id: 'itens', x: -140, z: 179, label: '🩹 Estação de Itens' },
      { id: 'surpresa', x: -148, z: 185, label: '🎁 Caixa Surpresa' },
    ];
    for (const st of this.zStations) {
      const y = Math.max(this.host.supportHeight(st.x, 30, st.z), 0.15);
      const g = new THREE.Group();
      g.add(boxMesh(1.5, 1.05, 0.8, mat(0x1f2937, 0.6), 0, 0.55, 0));
      const signColor = st.id === 'armas' ? 0xdc2626 : st.id === 'itens' ? 0x16a34a : 0x7c3aed;
      const sign = boxMesh(1.6, 0.42, 0.12,
        new THREE.MeshStandardMaterial({ color: signColor, emissive: signColor, emissiveIntensity: 0.85 }),
        0, 1.55, 0);
      g.add(sign);
      g.add(boxMesh(0.12, 0.6, 0.12, mat(0x475569, 0.6), -0.6, 1.05, 0));
      g.add(boxMesh(0.12, 0.6, 0.12, mat(0x475569, 0.6), 0.6, 1.05, 0));
      g.position.set(st.x, y, st.z);
      this.root.add(g);
      const light = new THREE.PointLight(signColor, 14, 13, 1.8);
      light.position.set(st.x, y + 2.4, st.z);
      this.root.add(light);
    }
    // lanterna do jogador (a cena escurece no modo zumbi)
    this.lantern = new THREE.PointLight(0xffd9a0, 70, 30, 1.55);
    this.root.add(this.lantern);

    // jogador no centro da defesa
    this.playerVel.x = 0; this.playerVel.z = 0;
    this.playerPos.set(-148, Math.max(this.host.supportHeight(-148, 30, 176), 0.15), 176);
    this.facing = -Math.PI / 2; // olhando para a barricada oeste
    this.yaw = Math.PI / 2;
    this.pitch = 0.22;
    this.hp = 200;
    this.shield = this.character.startShield;
    this.medkits = 1;
    this.grenades = 1;
    this.wallItems = 1;
    this.slots = [
      null, null,
      { id: 'pistola', ammo: WEAPONS.pistola.magazine, reserve: 120, attachments: [] },
    ];
    this.activeSlot = SIDEARM_SLOT;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.refreshPlayerWeapon();

    // 3 aliados cooperativos
    this.spawnBots(3, 3);
    const allyWeapons: WeaponId[] = ['smg', 'rifle', 'escopeta'];
    this.bots.forEach((bot, i) => {
      bot.state = 'ground';
      bot.chute.visible = false;
      bot.group.visible = true;
      bot.landTime = -30;
      bot.hp = 200;
      bot.shield = 50;
      bot.weapon = WEAPONS[allyWeapons[i % allyWeapons.length]];
      bot.weaponMesh.clear();
      bot.weaponMesh.add(buildWeaponMesh(bot.weapon, bot.weaponSkin));
      bot.grenades = 1;
      bot.walls = 1;
      bot.hasPulse = i === 0;
      bot.pulseCd = 24;
      const off = [[-4, -3], [4, 3], [0, 5]][i];
      bot.pos.set(-148 + off[0],
        Math.max(this.host.supportHeight(-148 + off[0], 30, 176 + off[1]), 0.15),
        176 + off[1]);
      bot.yaw = -Math.PI / 2;
      bot.group.position.copy(bot.pos);
      bot.group.rotation.y = bot.yaw;
      if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
    });

    this.zPhase = 'break';
    this.zTimer = 12;
    this.stats.zombieMatches = 1;
    const diff = zombieDifficultyById(this.zombieDifficulty);
    this.banner('🧟 NOITE DOS INFECTADOS',
      `${diff.icon} ${diff.name} · defenda o Porto Tempestade por ${ZOMBIE_FINAL_WAVE} ondas · Ranqueada não vale aqui`);
    this.toast(`Você tem ${this.zPoints} pontos — compre nas estações antes da Onda 1!`);
    this.host.sfx('zombie');
    this.emitSnapshot();
  }

  private spawnZombie(kind: ZombieKind): Bot {
    const stats = zombieStats(kind, Math.max(1, this.zWave), this.zombieDifficulty);
    const side: 'oeste' | 'leste' = this.rng() > 0.5 ? 'oeste' : 'leste';
    // bordas do cais (fora das barricadas), evitando a faixa dos contêineres
    const x = side === 'oeste' ? -173.5 + this.rng() * 2 : -124.5 + this.rng() * 2;
    const z = this.rng() > 0.35 ? 175 + this.rng() * 10.5 : 164.5 + this.rng() * 3.5;
    const y = Math.max(this.host.supportHeight(x, 30, z), 0.15);
    // reaproveita um infectado morto do pool (performance)
    let bot = this.bots.find((b) => b.zombie && !b.alive);
    if (!bot) {
      const fig = this.buildZombieFigure(kind);
      const chuteRig = buildRealParachute(0x365314, false);
      const chute = chuteRig.group;
      chute.visible = false;
      fig.group.add(chute);
      this.root.add(fig.group);
      bot = {
        name: ZOMBIES[kind].name, team: 'enemy',
        pos: new THREE.Vector3(x, y, z), yaw: side === 'oeste' ? Math.PI / 2 : -Math.PI / 2,
        hp: stats.hp, shield: 0, alive: true, state: 'ground',
        target: new THREE.Vector3(-148, 0, 176), weapon: null, skill: 1,
        ...fig, chute, chuteRig, chuteOpen: 0, nameSprite: null,
        jumpAt: 0, landTime: -30, think: 0, fireCd: 0, burst: 0, reaction: 0,
        strafeDir: 1, strafeTimer: 0, zonePoint: new THREE.Vector3(-148, 0, 176),
        combatBot: null, combatPlayer: false, healTimer: 0, vy: 0,
        grenades: 0, grenadeCd: 0, csCoins: 0, csKills: 0, csDeaths: 0,
        csShield: 0, walls: 0, wallCd: 0,
        csWaypoint: new THREE.Vector3(-148, 0, 176),
        weaponSkin: 'padrao', hasPulse: false, pulseCd: 999,
        netId: `b${this.netBotCounter++}`,
      };
      bot.nameSprite = this.makeNameSprite(bot);
      this.bots.push(bot);
      this.attachBotFigure(bot);
    } else if (bot.zombie !== kind) {
      // troca o visual do pool para o novo tipo
      const oldSprite = bot.nameSprite;
      bot.group.removeFromParent();
      const fig = this.buildZombieFigure(kind);
      bot.group = fig.group;
      bot.legL = fig.legL; bot.legR = fig.legR;
      bot.armL = fig.armL; bot.armR = fig.armR;
      bot.weaponMesh = fig.weaponMesh;
      bot.figure = undefined;
      bot.gender = fig.group.userData.gender;
      bot.outfitId = fig.group.userData.outfitId;
      bot.backpackId = fig.group.userData.backpackId;
      bot.chute.visible = false;
      bot.group.add(bot.chute);
      this.root.add(bot.group);
      bot.nameSprite = oldSprite && oldSprite.parent ? oldSprite : this.makeNameSprite(bot);
      if (bot.nameSprite && !bot.nameSprite.parent) bot.group.add(bot.nameSprite);
    }
    bot.zombie = kind;
    bot.name = ZOMBIES[kind].name;
    bot.team = 'enemy';
    bot.alive = true;
    bot.downed = false;
    bot.hp = stats.hp;
    bot.zombieMaxHp = stats.hp;
    bot.zombieSpeed = stats.speed;
    bot.zombieDamage = stats.damage;
    bot.zombieBarricadeDamage = stats.barricadeDamage;
    bot.zombiePoints = stats.points;
    bot.zombieSide = side;
    bot.shield = 0;
    bot.weapon = null;
    bot.state = 'ground';
    bot.pos.set(x, y, z);
    bot.yaw = side === 'oeste' ? Math.PI / 2 : -Math.PI / 2;
    bot.attackCd = 0.4 + this.rng() * 0.5;
    bot.spitCd = 1.5 + this.rng() * 2;
    bot.chargeCd = 5 + this.rng() * 3;
    bot.chargeState = 'none';
    bot.chargeTimer = 0;
    bot.combatBot = null;
    bot.combatPlayer = false;
    this.attachBotFigure(bot);
    bot.group.visible = true;
    bot.group.rotation.set(kind === 'corredor' ? 0.1 : 0, bot.yaw, 0);
    bot.group.scale.setScalar(ZOMBIES[kind].scale);
    bot.group.position.copy(bot.pos);
    if (bot.nameSprite) {
      bot.nameSprite.visible = true;
      bot.nameSprite.position.y = 2.55;
      this.drawNameSprite(bot, bot.nameSprite);
    }
    return bot;
  }

  private startZombieWave(): void {
    this.zWave += 1;
    const plan = zombieWavePlan(this.zWave, this.zombieDifficulty);
    this.zQueue = plan.total;
    this.zSpawnTimer = 0.4;
    this.zPhase = 'wave';
    const boss = plan.boss;
    this.banner(
      boss ? `👹 ONDA ${this.zWave} — CHEFÃO DO CAIS!` : `🧟 ONDA ${this.zWave}`,
      boss
        ? 'Ele investe e esmaga barricada — concentrem o fogo!'
        : `${plan.total} infectados a caminho das barricadas`);
    this.host.sfx(boss ? 'boss' : 'wave');
    if (boss) this.spawnZombie('chefao');
    this.emitSnapshot();
  }

  private zombieWaveCleared(): void {
    this.zWavesCleared = Math.max(this.zWavesCleared, this.zWave);
    this.stats.zombieWaves = this.zWavesCleared;
    const bonus = 150 + this.zWave * 40;
    this.addZombiePoints(bonus);
    for (const bot of this.bots) {
      if (bot.human) this.addHumanZombiePoints(bot.human, bonus);
    }
    // respiro: levanta quem caiu e cura um pouco o esquadrão
    if (this.playerDowned) this.revivePlayer(90, 'a onda acabou');
    for (const bot of this.bots) {
      if (bot.team !== 'ally') continue;
      if (bot.downed) this.reviveAlly(bot, 90);
      else if (bot.alive) bot.hp = Math.min(200, bot.hp + 35);
      if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
    }
    if (this.zWave >= ZOMBIE_FINAL_WAVE && !this.zEndless) {
      this.finishZombies(true, false);
      return;
    }
    this.zPhase = 'break';
    this.zTimer = 15;
    this.banner(`✅ Onda ${this.zWave} sobrevivida!`,
      `+${bonus} pontos · 15s para comprar, reparar e curar`);
    this.host.sfx('victory');
    this.emitSnapshot();
  }

  private revivePlayer(hp: number, why: string): void {
    this.playerDowned = false;
    this.playerDownTimer = 0;
    this.hp = hp;
    this.host.hero.group.rotation.x = 0;
    this.banner('🆘 Você foi resgatado!', `De volta à luta com ${hp} de vida (${why})`);
    this.host.sfx('revive');
    this.emitSnapshot();
  }

  private reviveAlly(bot: Bot, hp: number): void {
    bot.group.visible = true;
    bot.downed = false;
    bot.downTimer = 0;
    bot.reviveProgress = 0;
    bot.hp = hp;
    bot.alive = true;
    bot.group.rotation.x = 0;
    bot.group.position.y = bot.pos.y;
    if (bot.nameSprite) {
      bot.nameSprite.visible = true;
      this.drawNameSprite(bot, bot.nameSprite);
    }
  }

  private checkZombieDefeat(): void {
    if (this.gameMode !== 'zombies' || this.zPhase === 'ended' || this.endSent) return;
    const standingAllies = this.bots.some((b) => b.team === 'ally' && b.alive && !b.downed);
    if (this.playerDowned && !standingAllies) {
      this.finishZombies(false, false);
    }
  }

  private finishZombies(won: boolean, quit: boolean): void {
    if (this.endSent || this.zPhase === 'ended') return;
    this.stats.zombieKills = this.kills;
    this.stats.zombieWaves = this.zWavesCleared;
    this.stats.zombieWins = won ? 1 : 0;
    if (this.netRole === 'host') {
      this.stats.onlineMatches = 1;
      this.stats.onlineWins = won ? 1 : 0;
      this.netEnded = true;
    }
    this.zResult = {
      won, quit, endless: this.zEndless, difficulty: this.zombieDifficulty,
      waveReached: Math.max(this.zWave, this.zWavesCleared),
      wavesCleared: this.zWavesCleared,
      kills: this.kills, headshots: this.stats.headshots,
      revives: this.zRevives, downs: this.zDowns,
      pointsEarned: this.zPointsEarned,
      stats: { ...this.stats },
    };
    if (this.netRole === 'host') this.buildNetZombieResults(won, quit);
    this.zPhase = 'ended';
    this.phase = 'ended';
    this.firing = false;
    this.scoped = false;
    this.host.sfx(won ? 'victory' : 'defeat');
    if (won) {
      this.banner('🚁 EXTRAÇÃO!', 'Vocês sobreviveram às 10 ondas da Noite dos Infectados!');
    }
    this.zEndDelay = quit ? 0.01 : 1.5;
    this.emitSnapshot();
  }

  /** Após vencer as 10 ondas: continuar no modo infinito (mesma partida). */
  continueZombieInfinite(): boolean {
    if (this.netRole === 'guest') { this.pendingActions.push('continue-infinite'); return true; }
    if (this.gameMode !== 'zombies' || !this.zResult?.won || this.zEndless) return false;
    this.zEndless = true;
    this.zResult = null;
    this.netEndResults.clear();
    this.netEnded = false;
    this.zEndDelay = -1;
    this.endSent = false;
    this.phase = 'ground';
    this.zPhase = 'break';
    this.zTimer = 15;
    this.hp = Math.max(this.hp, 120);
    this.banner('♾️ MODO INFINITO', 'As ondas continuam cada vez piores. Boa sorte!');
    this.host.sfx('wave');
    this.emitSnapshot();
    return true;
  }

  private updateZombieMode(dt: number): void {
    if (this.zEndDelay > 0) {
      this.zEndDelay -= dt;
      if (this.zEndDelay <= 0 && this.zResult && !this.endSent) {
        this.endSent = true;
        this.host.onZombieEnd?.(this.zResult);
      }
    }
    if (this.zPhase === 'ended') return;

    // jogador derrubado: temporizador de sangramento
    if (this.playerDowned) {
      this.playerDownTimer -= dt;
      if (this.playerDownTimer <= 0) {
        const standing = this.bots.some((b) => b.team === 'ally' && b.alive && !b.downed);
        if (this.netRole === 'host' && standing) {
          this.playerDownTimer = 0; // espera o resgate dos amigos
        } else {
          this.finishZombies(false, false);
          return;
        }
      }
    }

    // resgate manual (segurar botão perto de aliado caído)
    this.updatePlayerRevive(dt);
    // reparo de barricada (segurar botão perto)
    this.updateRepair(dt);
    // ácido do cuspidor
    this.updateAcid(dt);

    if (this.zPhase === 'break') {
      this.zTimer -= dt;
      if (this.zTimer <= 0) this.startZombieWave();
      return;
    }
    // onda em andamento: nascimento com teto simultâneo
    const aliveZombies = this.bots.filter((b) => b.zombie && b.alive).length;
    const plan = zombieWavePlan(this.zWave, this.zombieDifficulty);
    if (this.zQueue > 0) {
      this.zSpawnTimer -= dt;
      if (this.zSpawnTimer <= 0 && aliveZombies < plan.maxAlive) {
        this.zSpawnTimer = plan.spawnInterval;
        this.zQueue -= 1;
        this.spawnZombie(rollZombieKind(this.zWave, this.rng));
      }
    } else if (aliveZombies === 0) {
      this.zombieWaveCleared();
    }
  }

  private nearestDownedAlly(): Bot | null {
    let best: Bot | null = null;
    let bestDist = 3.6;
    for (const bot of this.bots) {
      if (bot.team !== 'ally' || !bot.alive || !bot.downed) continue;
      const dist = bot.pos.distanceTo(this.playerPos);
      if (dist < bestDist) { bestDist = dist; best = bot; }
    }
    return best;
  }

  /** Segurar o botão de resgate perto de um aliado caído. */
  setReviving(on: boolean): void {
    this.reviveHeld = on;
    if (this.netRole === 'guest') return;
    if (!on) this.playerReviveProgress = 0;
  }

  private updatePlayerRevive(dt: number): void {
    if (!this.reviveHeld || this.playerDowned || this.hp <= 0) {
      this.playerReviveProgress = Math.max(0, this.playerReviveProgress - dt * 0.5);
      return;
    }
    const target = this.nearestDownedAlly();
    if (!target) {
      this.playerReviveProgress = 0;
      return;
    }
    this.firing = false;
    this.playerReviveProgress += dt / ZOMBIE_REVIVE_SECONDS;
    if (this.playerReviveProgress >= 1) {
      this.playerReviveProgress = 0;
      this.zRevives += 1;
      this.stats.zombieRevives = this.zRevives;
      this.addZombiePoints(150);
      this.reviveAlly(target, 90);
      this.feed(`🆘 ${this.nickname} resgatou ${target.name} (+150 pontos)`);
      this.host.sfx('revive');
      this.emitSnapshot();
    }
  }

  private nearestBarricade(maxDist = 4.2): (typeof this.barricades)[number] | null {
    let best: (typeof this.barricades)[number] | null = null;
    let bestDist = maxDist;
    for (const bar of this.barricades) {
      const dist = Math.hypot(this.playerPos.x - bar.x, this.playerPos.z - clamp(this.playerPos.z, bar.z - 10, bar.z + 10));
      if (dist < bestDist) { bestDist = dist; best = bar; }
    }
    return best;
  }

  /** Segurar o botão de reparo perto da barricada. */
  setRepairing(on: boolean): void {
    this.repairHeld = on;
    if (this.netRole === 'guest') return;
    if (!on) this.repairPointAcc = 0;
  }

  private updateRepair(dt: number): void {
    if (!this.repairHeld || this.playerDowned || this.hp <= 0) return;
    const bar = this.nearestBarricade();
    if (!bar || bar.hp >= bar.maxHp) return;
    this.firing = false;
    const before = bar.hp;
    bar.hp = Math.min(bar.maxHp, bar.hp + 110 * dt);
    const frac = bar.hp / bar.maxHp;
    bar.mesh.scale.y = 0.35 + 0.65 * frac;
    bar.mesh.rotation.z = (1 - frac) * 0.05;
    if (!bar.alive && bar.hp >= 200) {
      bar.alive = true;
      if (!this.arenaWalls.includes(bar.aabb)) this.arenaWalls.push(bar.aabb);
      this.toast(`🪵 Barricada ${bar.side} reconstruída!`);
      this.host.sfx('revive');
    }
    this.repairPointAcc += dt;
    if (this.repairPointAcc >= 1 && bar.hp > before) {
      this.repairPointAcc = 0;
      this.addZombiePoints(ZOMBIE_REPAIR_POINTS);
      this.toast(`🔨 Reparando barricada ${bar.side} · +${ZOMBIE_REPAIR_POINTS} pontos`);
    }
    this.emitSnapshot();
  }

  private nearestStation(): (typeof this.zStations)[number] | null {
    let best: (typeof this.zStations)[number] | null = null;
    let bestDist = 4.6;
    for (const st of this.zStations) {
      const dist = Math.hypot(this.playerPos.x - st.x, this.playerPos.z - st.z);
      if (dist < bestDist) { bestDist = dist; best = st; }
    }
    return best;
  }

  /** Compra nas estações com pontos da noite. Retorna true se comprou. */
  zombieBuy(id: ZombieShopItemId): boolean {
    if (this.netRole === 'guest') { this.pendingBuys.push(id); return true; }
    if (this.gameMode !== 'zombies' || this.zPhase === 'ended' || this.playerDowned) return false;
    const item = zombieShopItem(id);
    const station = this.nearestStation();
    if (!station || station.id !== item.station) {
      const where = this.zStations.find((st) => st.id === item.station);
      this.toast(`Vá até a ${where?.label ?? 'estação'} para comprar ${item.name}`);
      return false;
    }
    if (this.zPoints < item.price) {
      this.toast(`Sem pontos para ${item.name} (${item.price} pts · você tem ${this.zPoints})`);
      return false;
    }
    if (!this.applyZombiePurchase(id)) return false;
    this.zPoints -= item.price;
    this.host.sfx('buy');
    this.emitSnapshot();
    return true;
  }

  private applyZombiePurchase(id: ZombieShopItemId): boolean {
    const item = zombieShopItem(id);
    if (item.kind === 'mystery') {
      const rolled = rollMystery(this.rng);
      const rolledItem = zombieShopItem(rolled);
      const ok = this.applyZombiePurchase(rolled);
      this.banner('🎁 Caixa Surpresa!', ok
        ? `Veio ${rolledItem.icon} ${rolledItem.name}!`
        : `Veio ${rolledItem.icon} ${rolledItem.name} (já tinha — virou munição)`);
      if (!ok) this.applyZombiePurchase('ammo');
      return true;
    }
    if (item.kind === 'weapon') {
      const wid = id as WeaponId;
      this.slots = normalizeWeaponSlots(this.slots);
      const owned = this.slots.find((sl) => sl?.id === wid);
      if (owned) {
        owned.ammo = magazineCapacity(wid, owned.attachments);
        owned.reserve += WEAPONS[wid].magazine * 4;
        this.toast(`${item.name}: munição cheia!`);
        return true;
      }
      const fresh: WeaponSlot = {
        id: wid, ammo: WEAPONS[wid].magazine,
        reserve: WEAPONS[wid].magazine * 6, attachments: [],
      };
      this.slots = normalizeWeaponSlots(this.slots);
      const target = weaponPickupTarget(this.slots, wid, this.activeSlot);
      this.slots[target] = fresh;
      this.activeSlot = target;
      this.refreshPlayerWeapon();
      this.toast(`${item.icon} ${item.name} equipada!`);
      return true;
    }
    if (item.kind === 'attachment') {
      const slot = this.slots[this.activeSlot] ?? this.slots[0] ?? this.slots[1] ?? this.slots[SIDEARM_SLOT];
      if (!slot) { this.toast('Compre uma arma antes do acessório.'); return false; }
      if (slot.attachments.includes(id as AttachmentId)) {
        this.toast(`${item.name} já está na sua ${WEAPONS[slot.id].name}.`);
        return false;
      }
      slot.attachments.push(id as AttachmentId);
      if (id === 'mag') slot.ammo = magazineCapacity(slot.id, slot.attachments ?? []);
      this.toast(`${item.icon} ${item.name} instalada!`);
      return true;
    }
    if (id === 'ammo') {
      let any = false;
      for (const slot of this.slots) {
        if (slot) { slot.reserve += WEAPONS[slot.id].magazine * 4; any = true; }
      }
      if (!any) { this.toast('Sem arma para municiar.'); return false; }
      this.toast('🧰 Munição cheia!');
      return true;
    }
    if (id === 'medkit') {
      if (this.medkits >= 4) { this.toast('Máximo de 4 kits.'); return false; }
      this.medkits += 1;
    } else if (id === 'vest') {
      if (this.shield >= 100 && this.vestLevel >= 2) { this.toast('Colete já cheio.'); return false; }
      this.shield = 100;
      this.vestLevel = Math.max(this.vestLevel, 2); this.host.hero.setVest(this.vestLevel);
    } else if (id === 'grenade') {
      if (this.grenades >= 4) { this.toast('Máximo de 4 granadas.'); return false; }
      this.grenades += 1;
    } else if (id === 'wall') {
      if (this.wallItems >= WALL_MAX_CARRIED) { this.toast(`Máximo de ${WALL_MAX_CARRIED} paredes de gel.`); return false; }
      this.wallItems += 1;
    }
    this.toast(`${item.icon} ${item.name} comprado por ${item.price} pts`);
    return true;
  }

  private updateAcid(dt: number): void {
    for (let i = this.acidProjectiles.length - 1; i >= 0; i--) {
      const pr = this.acidProjectiles[i];
      pr.vel.y -= 18 * dt;
      pr.pos.addScaledVector(pr.vel, dt);
      pr.mesh.position.copy(pr.pos);
      const groundY = Math.max(getTerrainHeight(pr.pos.x, pr.pos.z), 0.15);
      let hit = pr.pos.y <= groundY + 0.15;
      if (!hit && !this.playerDowned && this.hp > 0
        && pr.pos.distanceTo(this.playerPos.clone().add(new THREE.Vector3(0, 1.1, 0))) < 1.1) {
        hit = true;
      }
      if (!hit) {
        for (const ally of this.bots) {
          if (ally.team !== 'ally' || !ally.alive || ally.downed) continue;
          if (pr.pos.distanceTo(ally.pos.clone().add(new THREE.Vector3(0, 1.1, 0))) < 1.1) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) continue;
      pr.mesh.removeFromParent();
      this.acidProjectiles.splice(i, 1);
      // respingo ácido: dano em área pequena nos sobreviventes e barricada
      const dmg = (pr.owner.zombieDamage ?? 9) * 2.2;
      this.explosionEffect(pr.pos, false);
      this.host.sfx('zombie');
      if (!this.playerDowned && this.hp > 0) {
        const dist = pr.pos.distanceTo(this.playerPos.clone().add(new THREE.Vector3(0, 1, 0)));
        if (dist < 3.4) this.damagePlayer(dmg * (1 - dist / 4.5), 'Cuspidor Ácido', pr.pos);
      }
      for (const ally of [...this.bots]) {
        if (ally.team !== 'ally' || !ally.alive || ally.downed) continue;
        const dist = pr.pos.distanceTo(ally.pos.clone().add(new THREE.Vector3(0, 1, 0)));
        if (dist < 3.4) this.damageBot(ally, dmg * (1 - dist / 4.5), false, false, 'Cuspidor Ácido');
      }
      for (const bar of this.barricades) {
        const dist = Math.hypot(bar.x - pr.pos.x, bar.z - pr.pos.z);
        if (dist < 3.4) this.damageBarricade(bar, dmg * 0.8);
      }
    }
  }

  private standingSurvivors(): Array<{ pos: THREE.Vector3; bot: Bot | null }> {
    const list: Array<{ pos: THREE.Vector3; bot: Bot | null }> = [];
    if (!this.playerDowned && this.hp > 0) list.push({ pos: this.playerPos, bot: null });
    for (const bot of this.bots) {
      if (bot.team === 'ally' && bot.alive && !bot.downed) list.push({ pos: bot.pos, bot });
    }
    return list;
  }

  private updateZombieActor(bot: Bot, dt: number, t: number): void {
    if (bot.zombie) this.updateZombie(bot, dt, t);
    else this.updateAllyCoop(bot, dt, t);
  }

  private moveActor(
    bot: Bot, dest: THREE.Vector3, speed: number, dt: number,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  ): number {
    const to = dest.clone().sub(bot.pos);
    to.y = 0;
    const dist = to.length();
    const vel = { x: bot.velX ?? 0, z: bot.velZ ?? 0 };
    if (dist < 0.6) {
      stepPlanarVelocity(vel, 0, 0, dt);
      bot.velX = vel.x; bot.velZ = vel.z;
      bot.animSpeed = Math.hypot(vel.x, vel.z);
      return Math.min(1, bot.animSpeed / 6);
    }
    to.normalize();
    const arriveK = Math.min(1, dist / 6);
    stepPlanarVelocity(vel, to.x * speed * (0.4 + arriveK * 0.6),
      to.z * speed * (0.4 + arriveK * 0.6), dt);
    bot.velX = vel.x; bot.velZ = vel.z;
    bot.animSpeed = Math.hypot(vel.x, vel.z);
    bot.pos.x = clamp(bot.pos.x + vel.x * dt, bounds.minX, bounds.maxX);
    bot.pos.z = clamp(bot.pos.z + vel.z * dt, bounds.minZ, bounds.maxZ);
    this.collideSolid(bot.pos);
    this.collideIce(bot.pos);
    const prevYaw = bot.yaw;
    bot.yaw = turnToward(bot.yaw, Math.atan2(to.x, to.z), dt, Math.min(1, bot.animSpeed / 9));
    bot.animTurnRate = dt > 0 ? angleDelta(bot.yaw, prevYaw) / dt : 0;
    return Math.min(1, bot.animSpeed / 6.5);
  }

  private syncActorVisual(bot: Bot, moving: number, t: number, armsForward = false): void {
    const support = Math.max(this.host.supportHeight(bot.pos.x, bot.pos.y, bot.pos.z), 0.15);
    if (bot.vy !== 0 || bot.pos.y > support + 0.03) {
      bot.vy -= 24 * (1 / 60);
      bot.pos.y += bot.vy * (1 / 60);
      if (bot.pos.y <= support) { bot.pos.y = support; bot.vy = 0; bot.knockUntil = 0; }
    } else {
      bot.pos.y = support > bot.pos.y ? support : lerp(bot.pos.y, support, 0.4);
      if (Math.abs(bot.pos.y - support) < 0.05) bot.pos.y = support;
    }
    bot.group.position.copy(bot.pos);
    bot.group.rotation.y = bot.yaw;
    if (!bot.downed) bot.group.rotation.x = bot.zombie === 'corredor' ? 0.1 : 0;
    bot.group.scale.setScalar(bot.zombie ? ZOMBIES[bot.zombie].scale : 1);
    this.poseBot(bot, t, moving, bot.weapon && !armsForward ? 0.72 : 0, false, {
      speedMps: bot.animSpeed ?? moving * 6,
    });
  }

  private updateAllyCoop(bot: Bot, dt: number, t: number): void {
    const bounds = { minX: -161, maxX: -135, minZ: 165, maxZ: 187 };
    bot.fireCd = Math.max(0, bot.fireCd - dt);
    bot.grenadeCd = Math.max(0, bot.grenadeCd - dt);
    if (bot.downed) {
      bot.downTimer = (bot.downTimer ?? ZOMBIE_DOWN_SECONDS) - dt;
      if ((bot.downTimer ?? 0) <= 0 && bot.alive) {
        bot.alive = false;
        bot.group.visible = false;
        this.feed(`💀 ${bot.name} não resistiu...`);
        this.checkZombieDefeat();
      }
      return;
    }
    // alvo de resgate: jogador caído primeiro, depois aliado caído
    let rescuePos: THREE.Vector3 | null = null;
    let rescueBot: Bot | null = null;
    if (this.playerDowned) {
      rescuePos = this.playerPos;
    } else {
      const downed = this.bots.find((b) => b.team === 'ally' && b.alive && b.downed);
      if (downed) { rescuePos = downed.pos; rescueBot = downed; }
    }
    if (rescuePos) {
      // só o aliado em pé mais perto resgata; os outros cobrem
      // (humano conectado resgata manualmente, não entra na fila da IA)
      const standing = this.bots.filter((b) => b.team === 'ally' && b.alive && !b.downed
        && !(b.human && b.human.connected));
      const nearest = standing.sort((a, b) =>
        a.pos.distanceTo(rescuePos!) - b.pos.distanceTo(rescuePos!))[0];
      if (nearest === bot) {
        const dist = bot.pos.distanceTo(rescuePos);
        if (dist > 2.6) {
          const moving = this.moveActor(bot, rescuePos, 8.2, dt, bounds);
          this.syncActorVisual(bot, moving, t);
          bot.reviveProgress = 0;
          return;
        }
        bot.yaw = Math.atan2(rescuePos.x - bot.pos.x, rescuePos.z - bot.pos.z);
        bot.reviveProgress = (bot.reviveProgress ?? 0) + dt / ZOMBIE_REVIVE_SECONDS;
        this.syncActorVisual(bot, 0, t);
        if (bot.reviveProgress >= 1) {
          bot.reviveProgress = 0;
          this.zRevives += 1;
          this.stats.zombieRevives = this.zRevives;
          if (rescueBot) {
            this.reviveAlly(rescueBot, 90);
            this.feed(`🆘 ${bot.name} resgatou ${rescueBot.name}`);
          } else {
            this.revivePlayer(90, `${bot.name} te levantou`);
          }
          this.host.sfx('revive');
        }
        return;
      }
    }
    // combate: infectado mais perto com linha de visão
    bot.think -= dt;
    if (bot.think <= 0) {
      bot.think = 0.3 + this.rng() * 0.25;
      bot.combatBot = null;
      let bestDist = 78;
      const chest = bot.pos.clone().add(new THREE.Vector3(0, 1.4, 0));
      for (const z of this.bots) {
        if (!z.zombie || !z.alive) continue;
        const dist = bot.pos.distanceTo(z.pos);
        if (dist >= bestDist) continue;
        if (this.segmentBlocked(chest, z.pos.clone().add(new THREE.Vector3(0, 1.2 * z.group.scale.x, 0)))) continue;
        bestDist = dist;
        bot.combatBot = z;
      }
      if (bot.combatBot && bot.reaction <= 0) bot.reaction = 0.35 + this.rng() * 0.4;
      if (!bot.combatBot) bot.reaction = 0;
    }
    // cura lenta fora de perigo / entre ondas
    const nearestZombieDist = Math.min(
      ...this.bots.filter((b) => b.zombie && b.alive).map((b) => b.pos.distanceTo(bot.pos)),
      999,
    );
    if (bot.hp < 150 && nearestZombieDist > 16) {
      bot.hp = Math.min(200, bot.hp + 10 * dt);
      if (bot.nameSprite && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) {
        this.drawNameSprite(bot, bot.nameSprite);
      }
    }
    let dest: THREE.Vector3;
    let speed = 5.7;
    if (bot.combatBot?.alive) {
      const z = bot.combatBot;
      const dist = bot.pos.distanceTo(z.pos);
      bot.yaw = Math.atan2(z.pos.x - bot.pos.x, z.pos.z - bot.pos.z);
      if (dist < 9 || bot.hp < 55) {
        // recua para o centro da defesa mantendo fogo
        dest = new THREE.Vector3(-148, 0, 176);
        speed = 6.2;
      } else if (dist > 30) {
        dest = z.pos;
      } else {
        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeTimer = 0.8 + this.rng();
          if (this.rng() > 0.45) bot.strafeDir *= -1;
        }
        const side = new THREE.Vector3(z.pos.z - bot.pos.z, 0, -(z.pos.x - bot.pos.x))
          .normalize().multiplyScalar(bot.strafeDir * 6);
        dest = bot.pos.clone().add(side);
        speed = 4.0;
      }
      this.botShoot(bot, dt);
    } else {
      const idx = this.bots.filter((b) => b.team === 'ally').indexOf(bot);
      const posts: Array<[number, number]> = [[-156, 171], [-140, 181], [-148, 176]];
      const post = posts[idx % posts.length];
      dest = new THREE.Vector3(post[0], 0, post[1]);
      if (bot.pos.distanceTo(dest) < 2.5) {
        // vigia a barricada mais próxima
        const gateX = idx === 1 ? -134 : -162;
        bot.yaw = Math.atan2(gateX - bot.pos.x, 0);
        this.syncActorVisual(bot, 0, t);
        return;
      }
    }
    const moving = this.moveActor(bot, dest, speed, dt, bounds);
    if (bot.combatBot?.alive) {
      bot.yaw = Math.atan2(bot.combatBot.pos.x - bot.pos.x, bot.combatBot.pos.z - bot.pos.z);
    }
    this.syncActorVisual(bot, moving, t);
  }

  private zombieAttack(bot: Bot, targetBot: Bot | null): void {
    const dmg = bot.zombieDamage ?? ZOMBIES[bot.zombie ?? 'comum'].damage;
    this.host.sfx('zombie');
    if (targetBot) {
      this.damageBot(targetBot, dmg, false, false, bot.name);
    } else {
      this.damagePlayer(dmg, bot.name, bot.pos);
    }
  }

  private updateZombie(bot: Bot, dt: number, t: number): void {
    const bounds = { minX: -184, maxX: -112, minZ: 160, maxZ: 192 };
    const def = ZOMBIES[bot.zombie ?? 'comum'];
    bot.attackCd = Math.max(0, (bot.attackCd ?? 0) - dt);
    bot.spitCd = Math.max(0, (bot.spitCd ?? 0) - dt);
    const speed = bot.zombieSpeed ?? def.speed;

    // chefão: investida telegrafada + pancada em área
    if (bot.zombie === 'chefao' && bot.chargeState && bot.chargeState !== 'none') {
      bot.chargeTimer = (bot.chargeTimer ?? 0) - dt;
      if (bot.chargeState === 'telegraph') {
        this.syncActorVisual(bot, 0, t, true);
        if (bot.chargeTimer <= 0) {
          bot.chargeState = 'dash';
          bot.chargeTimer = 0.75;
          this.host.sfx('boss');
        }
        return;
      }
      // dash
      const dir = bot.chargeDir ?? new THREE.Vector3(1, 0, 0);
      bot.pos.x = clamp(bot.pos.x + dir.x * 13.5 * dt, bounds.minX, bounds.maxX);
      bot.pos.z = clamp(bot.pos.z + dir.z * 13.5 * dt, bounds.minZ, bounds.maxZ);
      this.collideSolid(bot.pos);
      this.collideIce(bot.pos);
      bot.yaw = Math.atan2(dir.x, dir.z);
      this.syncActorVisual(bot, 1, t, true);
      const survivors = this.standingSurvivors();
      const close = survivors.find((sv) => sv.pos.distanceTo(bot.pos) < 3.4);
      const bar = this.barricades.find((b) => b.alive
        && Math.hypot(bot.pos.x - b.x, bot.pos.z - clamp(bot.pos.z, b.z - 10, b.z + 10)) < 3);
      if (close || bar || bot.chargeTimer <= 0) {
        bot.chargeState = 'none';
        bot.chargeCd = 6.5;
        this.explosionEffect(bot.pos.clone(), false);
        this.host.sfx('explosion');
        this.banner('👹 PANCADA DO CHEFÃO!', 'Saia de perto quando ele preparar a investida');
        for (const sv of survivors) {
          if (sv.pos.distanceTo(bot.pos) < 5.2) {
            if (sv.bot) this.damageBot(sv.bot, 38, false, false, bot.name);
            else this.damagePlayer(38, bot.name, bot.pos);
          }
        }
        if (bar) this.damageBarricade(bar, 160);
      }
      return;
    }
    if (bot.zombie === 'chefao') {
      bot.chargeCd = Math.max(0, (bot.chargeCd ?? 0) - dt);
      const survivors = this.standingSurvivors();
      const target = survivors.sort((a, b) => a.pos.distanceTo(bot.pos) - b.pos.distanceTo(bot.pos))[0];
      const inside = bot.pos.x > -162 && bot.pos.x < -134;
      if (bot.chargeCd <= 0 && target && inside) {
        const dist = target.pos.distanceTo(bot.pos);
        if (dist > 7 && dist < 24) {
          bot.chargeState = 'telegraph';
          bot.chargeTimer = 0.75;
          bot.chargeDir = target.pos.clone().sub(bot.pos).setY(0).normalize();
          bot.yaw = Math.atan2(bot.chargeDir.x, bot.chargeDir.z);
          this.toast('👹 O Chefão vai investir — saia da frente!');
          this.host.sfx('boss');
          this.syncActorVisual(bot, 0, t, true);
          return;
        }
      }
    }

    // barricada no caminho? ataca ela primeiro
    const bar = this.barricades.find((b) => b.side === bot.zombieSide);
    const outside = bar && (bar.side === 'oeste' ? bot.pos.x < bar.x - 0.8 : bot.pos.x > bar.x + 0.8);
    if (bar && bar.alive && outside) {
      const gatePoint = new THREE.Vector3(
        bar.x + (bar.side === 'oeste' ? -1.7 : 1.7), 0,
        clamp(bot.pos.z, bar.z - 9, bar.z + 9));
      const dist = Math.hypot(bot.pos.x - gatePoint.x, bot.pos.z - gatePoint.z);
      if (dist < 1.6) {
        bot.yaw = Math.atan2(bar.x - bot.pos.x, 0);
        this.syncActorVisual(bot, 0, t, true);
        if (bot.attackCd <= 0) {
          bot.attackCd = def.attackCooldown;
          this.damageBarricade(bar, bot.zombieBarricadeDamage ?? def.barricadeDamage);
          this.host.sfx('zombie');
        }
        return;
      }
      const moving = this.moveActor(bot, gatePoint, speed, dt, bounds);
      this.separateZombie(bot, dt);
      this.syncActorVisual(bot, moving, t, true);
      return;
    }

    // dentro da defesa: caça o sobrevivente em pé mais perto
    const survivors = this.standingSurvivors();
    if (survivors.length === 0) {
      this.syncActorVisual(bot, 0, t, true);
      return;
    }
    const target = survivors.sort((a, b) => a.pos.distanceTo(bot.pos) - b.pos.distanceTo(bot.pos))[0];
    const dist = bot.pos.distanceTo(target.pos);
    bot.yaw = Math.atan2(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);

    if (bot.zombie === 'cuspidor') {
      if (dist >= 11 && dist <= 21) {
        this.syncActorVisual(bot, 0, t, true);
        if (bot.spitCd <= 0) {
          bot.spitCd = def.attackCooldown + this.rng() * 0.8;
          const origin = bot.pos.clone().add(new THREE.Vector3(0, 1.7 * bot.group.scale.x, 0));
          const aim = target.pos.clone().add(new THREE.Vector3(
            (this.rng() - 0.5) * 2.4, 1, (this.rng() - 0.5) * 2.4));
          const flight = Math.max(0.7, dist / 17);
          const vel = aim.clone().sub(origin).divideScalar(flight);
          vel.y = 0.5 * 18 * flight + (aim.y - origin.y) / flight;
          const mesh = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 12, 10),
            new THREE.MeshStandardMaterial({
              color: 0xa3e635, emissive: 0x4d7c0f, emissiveIntensity: 0.9, roughness: 0.3,
            }),
          );
          mesh.position.copy(origin);
          this.root.add(mesh);
          this.acidProjectiles.push({ pos: origin.clone(), vel, mesh, owner: bot });
          this.host.sfx('zombie');
        }
        return;
      }
      if (dist < 9) {
        const away = bot.pos.clone().add(bot.pos.clone().sub(target.pos).setY(0).normalize().multiplyScalar(8));
        const moving = this.moveActor(bot, away, speed, dt, bounds);
        bot.yaw = Math.atan2(target.pos.x - bot.pos.x, target.pos.z - bot.pos.z);
        this.syncActorVisual(bot, moving, t, true);
        return;
      }
    }

    if (dist <= Math.min(def.attackRange, 2.6 * def.scale)) {
      this.syncActorVisual(bot, 0, t, true);
      if (bot.attackCd <= 0) {
        bot.attackCd = def.attackCooldown;
        this.zombieAttack(bot, target.bot);
      }
      return;
    }
    const moving = this.moveActor(bot, target.pos, speed, dt, bounds);
    this.separateZombie(bot, dt);
    this.syncActorVisual(bot, moving, t, true);
  }

  /** Empurra infectados para não empilharem no mesmo ponto. */
  private separateZombie(bot: Bot, dt: number): void {
    for (const other of this.bots) {
      if (other === bot || !other.zombie || !other.alive) continue;
      const dx = bot.pos.x - other.pos.x;
      const dz = bot.pos.z - other.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.01 && d2 < 1.44) {
        const d = Math.sqrt(d2);
        bot.pos.x += (dx / d) * (1.2 - d) * dt * 2.2;
        bot.pos.z += (dz / d) * (1.2 - d) * dt * 2.2;
      }
    }
  }

  /* ================= snapshot p/ HUD ================= */
  snapshot(): MatchSnapshot {
    this.slots = normalizeWeaponSlots(this.slots);
    if (this.netRole === 'guest' && this.mirrorState) return this.mirrorSnapshot();
    const groundY = Math.max(getTerrainHeight(this.playerPos.x, this.playerPos.z), 0);
    const near = this.nearestLoot();
    const z = this.zone;
    const zoneSecs = Math.max(0, Math.ceil(z.timer));
    const zoneClock = `${Math.floor(zoneSecs / 60)}:${String(zoneSecs % 60).padStart(2, '0')}`;
    const zoneDist = Math.max(0, Math.round(
      Math.hypot(this.playerPos.x - z.tx, this.playerPos.z - z.tz) - z.tradius));
    const zoneLabel = this.explore ? '🧭 Exploração livre · sem zona' : !z.active
      ? '🌀 Zona em breve'
      : z.shrinking
        ? `⚠️ Zona encolhendo! ${zoneClock}${zoneDist > 0 ? ` · ${zoneDist}m` : ''}`
        : `🌀 Fecha em ${zoneClock}${zoneDist > 0 ? ` · ${zoneDist}m até a zona` : ' · você está dentro'}`;
    return {
      phase: this.phase,
      prepLeft: Math.max(0, this.prepLeft),
      altitude: Math.max(0, Math.round(this.playerPos.y - groundY)),
      alive: this.gameMode === 'zombies'
        ? this.standingSurvivors().length
        : this.aliveCount(),
      total: this.explore ? 1 : this.gameMode === 'cs' ? 8 : this.gameMode === 'training' ? 1
        : this.gameMode === 'zombies' ? 4 : TOTAL_PLAYERS,
      kills: this.kills,
      hp: Math.max(0, Math.round(this.hp)),
      shield: Math.max(0, Math.round(this.shield)), helmetLevel: this.helmetLevel, vestLevel: this.vestLevel,
      medkits: this.medkits,
      coins: this.coinsCollected,
      slots: this.slots.map((s) => (s
        ? {
            id: s.id, icon: WEAPONS[s.id].icon, name: WEAPONS[s.id].name, ammo: s.ammo,
            reserve: s.reserve, auto: WEAPONS[s.id].auto, attachments: [...(s.attachments ?? [])],
            skin: this.weaponSkins[s.id] ?? 'padrao',
            skinName: weaponSkinById(this.weaponSkins[s.id]).name,
          }
        : null)),
      activeSlot: this.activeSlot,
      reloading: this.reloadLeft > 0,
      drawing: this.drawLeft > 0,
      sprinting: this.sprintingNow,
      autoSprint: this.autoSprint,
      aimSpread: this.currentAimSpread(),
      scoped: this.scoped,
      scopeZoom: scopeZoom(this.slots[this.activeSlot]?.attachments ?? []),
      scopeLabel: scopeLabel(this.slots[this.activeSlot]?.attachments ?? []),
      reticle: this.slots[this.activeSlot]
        ? reticleFor(this.slots[this.activeSlot]!.id, this.slots[this.activeSlot]!.attachments ?? [])
        : 'cross',
      wallRechargeLeft: this.wallItems >= WALL_MAX_CARRIED
        ? 0 : Math.max(0, Math.ceil(WALL_RECHARGE_SECONDS - this.wallRechargeT)),
      stance: this.stance,
      healing: this.healLeft > 0,
      swimming: this.swimming,
      underwater: this.underwater,
      oxygen: Math.round(this.oxygen),
      prompt: near ? this.lootLabel(near) : null,
      player: { x: this.playerPos.x, z: this.playerPos.z, yaw: this.yaw },
      zone: {
        x: z.x, z: z.z, radius: z.radius, tx: z.tx, tz: z.tz, tradius: z.tradius,
        timer: Math.max(0, z.timer), label: zoneLabel,
        outside: z.active && Math.hypot(this.playerPos.x - z.x, this.playerPos.z - z.z) > z.radius,
      },
      airdrop: this.airdrop?.spawned
        ? { x: this.airdrop.pos.x, z: this.airdrop.pos.z, landed: this.airdrop.landed }
        : null,
      // tiro inimigo até 150m: bolinha vermelha no minimapa por ~3,5s
      shots: this.prunedRecentShots(),
      allies: this.bots
        .filter((b) => b.alive && b.team === 'ally')
        .map((b) => ({
          x: b.pos.x, z: b.pos.z, name: b.name,
          hp: Math.max(0, Math.round(b.hp)), downed: Boolean(b.downed),
        })),
      grenades: this.grenades,
      walls: this.wallItems,
      context: this.contextAction(),
      launcherAim: this.launcherAimPad ? {
        name: this.launcherAimPad.name,
        fromLabel: this.launcherAimPad.fromLabel,
        toLabel: this.launcherAimPad.toLabel,
        angleDeg: Math.round(this.launcherAimInfo().angleDeg),
        distance: Math.round(this.launcherAimInfo().distance),
      } : null,
      driving: this.driving
        ? {
            name: this.driving.def.name, kind: this.driving.def.kind,
            speedKmh: Math.round(Math.abs(this.driving.speed) * 3.6),
            hp: Math.max(0, Math.round(this.driving.hp)), maxHp: this.driving.maxHp,
            skin: this.vehicleSkinId, skinName: vehicleSkinById(this.vehicleSkinId).name,
            altitude: Math.max(0, Math.round(this.driving.y
              - Math.max(getTerrainHeight(this.driving.x, this.driving.z), 0))),
            rotor: Math.round(this.driving.rotorSpeed * 100),
            airborne: (this.driving.def.kind === 'helicopter' || this.driving.def.kind === 'fighter')
              && !canExitHelicopter(this.driving, this.colliders()),
          }
        : null,
      ziplining: this.ziplineRide !== null,
      vehicles: this.gameMode === 'br' ? this.vehicles
        .map((v) => ({ x: v.x, z: v.z, kind: v.def.kind, destroyed: v.destroyed })) : [],
      gameMode: this.gameMode,
      brMap: { id: this.brMap.id, name: this.brMap.name, pois: POIS.map((p) => ({ name: p.name, x: p.x, z: p.z })) },
      cs: this.gameMode === 'cs' ? {
        round: this.csRound, scoreUs: this.csScoreUs, scoreThem: this.csScoreThem,
        phase: this.csPhase, timer: Math.max(0, this.csTimer),
        coins: this.csCoins, deaths: this.csDeaths,
        aliveUs: (this.hp > 0 ? 1 : 0) + this.bots.filter((b) => b.alive && b.team === 'ally').length,
        barrierActive: this.csBarrierActive,
        aliveThem: this.bots.filter((b) => b.alive && b.team === 'enemy').length,
        vest: this.csVest,
        ownedAttachments: this.slots.flatMap((sl) => sl?.attachments ?? []),
        mapId: this.csMap.id, mapName: this.csMap.name,
      } : null,
      training: this.gameMode === 'training' ? {
        score: this.training.score, hits: this.training.hits, shots: this.training.shots,
        headshots: this.training.headshots,
        accuracy: trainingAccuracy(Math.min(this.training.hits, this.training.shots), this.training.shots),
        challengeActive: this.training.challengeActive,
        challengeLeft: Math.max(0, this.training.challengeLeft),
        challengeDuration: this.training.challengeDuration,
        attachments: [...(this.slots[this.activeSlot]?.attachments ?? [])],
      } : null,
      ranked: this.ranked,
      clanTag: this.clanTag,
      ability: this.character.activeAbility ? {
        icon: this.character.activeAbility.icon,
        name: this.character.activeAbility.name,
        cooldownLeft: Math.ceil(this.abilityCd),
        cooldown: this.character.activeAbility.cooldown,
        activeLeft: Math.ceil(this.pulseLeft),
      } : null,
      revealed: this.revealedEnemies().map((b) => ({
        x: b.pos.x, z: b.pos.z, name: b.name, hp: Math.max(0, Math.round(b.hp)),
      })),
      online: this.netInfo,
      plane: this.planeInfo(),
      zombie: this.gameMode === 'zombies' ? this.zombieSnapshot() : null,
    };
  }

  private zombieSnapshot(): NonNullable<MatchSnapshot['zombie']> {
    const aliveZombies = this.bots.filter((b) => b.zombie && b.alive);
    const boss = aliveZombies.find((b) => b.zombie === 'chefao');
    const station = this.nearestStation();
    const bar = this.nearestBarricade();
    const downedAlly = this.nearestDownedAlly();
    return {
      phase: this.zPhase,
      wave: Math.max(1, this.zWave),
      timer: Math.max(0, this.zTimer),
      remaining: this.zQueue + aliveZombies.length,
      aliveZombies: aliveZombies.length,
      points: this.zPoints,
      pointsEarned: this.zPointsEarned,
      difficulty: this.zombieDifficulty,
      difficultyName: zombieDifficultyById(this.zombieDifficulty).name,
      endless: this.zEndless,
      playerDowned: this.playerDowned,
      downTimer: Math.max(0, this.playerDownTimer),
      reviveProgress: downedAlly
        ? Math.max(this.playerReviveProgress, downedAlly.reviveProgress ?? 0)
        : this.playerDowned
          ? Math.max(0, ...this.bots.filter((b) => b.team === 'ally').map((b) => b.reviveProgress ?? 0))
          : 0,
      reviveTarget: downedAlly?.name ?? null,
      nearStation: station?.id ?? null,
      nearBarricade: bar && bar.hp < bar.maxHp ? bar.side : null,
      barricades: this.barricades.map((b) => ({
        side: b.side, hp: Math.max(0, Math.round(b.hp)), maxHp: b.maxHp, alive: b.alive,
      })),
      stations: this.zStations.map((st) => ({ ...st })),
      zombies: aliveZombies.map((b) => ({
        x: b.pos.x, z: b.pos.z, kind: b.zombie!, boss: b.zombie === 'chefao',
      })),
      boss: boss ? {
        name: boss.name, hp: Math.max(0, Math.round(boss.hp)),
        maxHp: boss.zombieMaxHp ?? Math.round(boss.hp),
      } : null,
    };
  }

  /* ================= Parte 8: online com amigos =================
     Anfitrião autoritativo: convidados ocupam vagas de bots e enviam só
     entradas; o anfitrião simula movimento, tiros, dano, compras e fim.
     Convidado: espelho com interpolação + previsão local do próprio corpo. */

  private makeHumanState(setup: OnlineHumanSetup): HumanState {
    return {
      id: setup.id, name: setup.name,
      character: characterById(setup.character),
      jacket: setup.jacket, outfit: setup.outfit, backpack: setup.backpack, clanTag: setup.clanTag,
      weaponSkins: { ...setup.weaponSkins },
      connected: true,
      input: { ...EMPTY_REMOTE_INPUT, actions: [] },
      lastSeq: -1,
      slots: [null, null, null], activeSlot: SIDEARM_SLOT,
      medkits: 0, grenades: 0, wallItems: 0,
      stance: 'stand', scoped: false, pitch: 0.22,
      vy: 0, grounded: true, jumpQueued: false,
      fireCd: 0, reloadLeft: 0, healLeft: 0, grenadeCd: 0, wallCd: 0,
      abilityCd: 0, pulseLeft: 0,
      csVest: false, helmetLevel: 0, vestLevel: 0, csReady: false, csRoundsWon: 0,
      zPoints: ZOMBIE_START_POINTS, pointsEarned: 0,
      kills: 0, revives: 0, downs: 0,
      reviveProgress: 0, repairAcc: 0, wallRechargeT: 0, coinsCollected: 0, driving: null,
      prevFiring: false,
      stats: { ...EMPTY_STATS },
      events: [],
    };
  }

  private syncHumanWeapon(bot: Bot): void {
    const human = bot.human;
    if (!human) return;
    const slot = human.slots[human.activeSlot];
    bot.weapon = slot ? WEAPONS[slot.id] : null;
    bot.weaponMesh.clear();
    if (slot) {
      bot.weaponMesh.add(buildWeaponMesh(WEAPONS[slot.id], human.weaponSkins[slot.id] ?? 'padrao', slot.attachments ?? []));
    }
  }

  /** Anfitrião: coloca cada convidado numa vaga de bot do time certo. */
  private assignOnlineHumans(): void {
    const guests = this.netHumans.filter((h) => h.id !== 'host');
    for (const setup of guests) {
      const team = this.gameMode !== 'cs' ? 'ally' : setup.team;
      const bot = this.bots.find((b) => b.team === team && !b.human && !b.zombie);
      if (!bot) continue;
      bot.human = this.makeHumanState(setup);
      bot.netId = setup.id;
      bot.name = setup.clanTag ? `[${setup.clanTag}] ${setup.name}` : setup.name;
      bot.netCharacter = setup.character;
      bot.netOutfit = setup.outfit;
      bot.netBackpack = setup.backpack;
      bot.gender = characterById(setup.character).gender;
      bot.outfitId = setup.outfit;
      bot.backpackId = setup.backpack;
      if (bot.figure) {
        bot.figure.group.removeFromParent();
        bot.figure = undefined;
      }
      this.attachBotFigure(bot);
      bot.hasPulse = false;
      bot.skill = 1;
      if (this.gameMode === 'cs') {
        // a vaga era de um bot que já tinha comprado: zera a economia p/ o humano
        bot.csCoins = CS_START_COINS;
        bot.csKills = 0;
        bot.csDeaths = 0;
        bot.csShield = 0;
        bot.shield = bot.human.character.startShield;
        this.resetHumanForCsRound(bot, true);
      } else if (this.gameMode === 'zombies') {
        const human = bot.human;
        human.slots = [
          null, null,
          { id: 'pistola', ammo: WEAPONS.pistola.magazine, reserve: 120, attachments: [] },
        ];
        human.activeSlot = SIDEARM_SLOT;
        human.medkits = 1;
        human.grenades = 1;
        human.wallItems = 1;
        bot.hp = 200;
        bot.shield = human.character.startShield;
        bot.grenades = 1;
        bot.walls = 1;
        this.syncHumanWeapon(bot);
      } else if (this.gameMode === 'br') {
        // Convidado entra no esquadrão e cai com a Mini Uzi (20 + 100),
        // com 1 parede de gel (recarrega igual ao anfitrião).
        const human = bot.human;
        human.slots = [null, null, startingWeaponSlot()];
        human.activeSlot = SIDEARM_SLOT;
        human.medkits = 0;
        human.grenades = 0;
        human.wallItems = WALL_START;
        bot.hp = 200;
        bot.shield = human.character.startShield;
        bot.grenades = 0;
        bot.walls = WALL_START;
        this.syncHumanWeapon(bot);
      }
      if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
    }
    this.stats.onlineMatches = 1;
  }

  private resetHumanForCsRound(bot: Bot, first: boolean): void {
    const human = bot.human;
    if (!human) return;
    const died = !first && !bot.alive;
    if (first || died) {
      human.slots = [
        null, null,
        { id: 'pistola', ammo: WEAPONS.pistola.magazine, reserve: 999, attachments: [] },
      ];
      human.activeSlot = SIDEARM_SLOT;
      human.medkits = 0;
      human.grenades = 0;
      human.wallItems = 0;
      human.csVest = false;
    } else {
      for (const slot of human.slots) {
        if (slot) {
          slot.ammo = magazineCapacity(slot.id, slot.attachments ?? []);
          slot.reserve = 999;
        }
      }
    }
    human.stance = 'stand';
    human.scoped = false;
    human.csReady = false;
    human.reloadLeft = 0;
    human.healLeft = 0;
    human.input = { ...EMPTY_REMOTE_INPUT, actions: [] };
    bot.grenades = human.grenades;
    bot.walls = human.wallItems;
    this.syncHumanWeapon(bot);
  }

  humanBot(id: string): Bot | null {
    return this.bots.find((b) => b.human?.id === id) ?? null;
  }

  /** Convidado caiu/voltou: sem conexão, a IA assume o personagem (vira bot). */
  setHumanConnected(id: string, connected: boolean): void {
    const bot = this.humanBot(id);
    if (!bot?.human) return;
    bot.human.connected = connected;
    if (!connected) {
      if (bot.human.driving) this.exitHumanVehicle(bot);
      bot.human.input = { ...EMPTY_REMOTE_INPUT, actions: [] };
      bot.combatBot = null;
      bot.combatPlayer = false;
      bot.reaction = 0;
      this.feed(`📴 ${bot.name} caiu — o personagem virou bot até ele voltar`);
    } else {
      bot.human.lastSeq = -1; // seq do convidado recomeca do zero ao reconectar
      this.feed(`📶 ${bot.name} voltou para a partida!`);
    }
    this.emitSnapshot();
  }

  applyRemoteInput(id: string, input: RemoteInput): void {
    const bot = this.humanBot(id);
    if (!bot?.human || this.netRole !== 'host') return;
    const human = bot.human;
    if (input.seq <= human.lastSeq) return; // pacote velho/fora de ordem
    human.lastSeq = input.seq;
    human.input = input;
    human.pitch = input.pitch;
    for (const action of input.actions) this.humanAction(bot, action);
  }

  private humanAction(bot: Bot, action: string): void {
    const human = bot.human;
    if (!human || !bot.alive || bot.downed) return;
    // Dirigindo: só sair (interact) — sem atirar/curar/granada no volante.
    if (human.driving && action !== 'interact') return;
    switch (action) {
      case 'jump':
        human.jumpQueued = true;
        break;
      case 'crouch':
        if (!human.launcherAimPadId) human.stance = human.stance === 'crouch' ? 'stand' : 'crouch';
        break;
      case 'prone':
        if (!human.launcherAimPadId) human.stance = human.stance === 'prone' ? 'stand' : 'prone';
        break;
      case 'scope':
        if (!human.launcherAimPadId) human.scoped = !human.scoped;
        break;
      case 'reload': {
        const slot = human.slots[human.activeSlot];
        if (slot && human.reloadLeft <= 0
          && slot.ammo < magazineCapacity(slot.id, slot.attachments ?? [])
          && slot.reserve > 0) {
          human.reloadLeft = WEAPONS[slot.id].reloadTime * human.character.reloadMult;
          human.scoped = false;
          this.netEventTo(human, { type: 'sfx', name: 'reload' });
        }
        break;
      }
      case 'slot0':
      case 'slot1':
      case 'slot2':
      case 'slot3': {
        const idx = Number(action.slice(4));
        human.slots = normalizeWeaponSlots(human.slots);
        if ((idx === MELEE_SLOT || human.slots[idx]) && idx !== human.activeSlot) {
          human.activeSlot = idx;
          human.scoped = false;
          human.reloadLeft = 0;
          human.drawLeft = idx === MELEE_SLOT ? 0.12 : WEAPONS[human.slots[idx]!.id].drawTime;
          human.bloom = 0;
          this.syncHumanWeapon(bot);
        }
        break;
      }
      case 'punch': {
        if (this.gameMode === 'cs' && this.csPhase !== 'fight') break;
        if (human.fireCd > 0) break;
        human.fireCd = 0.45;
        this.netEventTo(human, { type: 'sfx', name: 'punch' });
        const yaw = human.input.yaw;
        const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
        for (const target of this.bots) {
          if (target === bot || !target.alive || target.team === bot.team) continue;
          const to = target.pos.clone().sub(bot.pos); to.y = 0;
          if (to.length() < 2.7 && to.normalize().dot(dir) > 0.45) {
            this.damageBot(target, 18, false, false, bot.name, bot);
            break;
          }
        }
        break;
      }
      case 'heal':
        if (human.healLeft > 0) break;
        if (human.medkits <= 0) {
          this.netEventTo(human, {
            type: 'toast',
            text: this.gameMode === 'zombies'
              ? 'Sem kit médico — compre na estação de itens 🩹'
              : this.gameMode === 'br'
                ? 'Sem kit médico — procure loot nas casas 🩹'
                : 'Sem kit médico — compre na loja do round 🩹',
          });
        } else if (bot.hp >= 200) {
          this.netEventTo(human, { type: 'toast', text: 'Vida cheia!' });
        } else {
          human.medkits -= 1;
          human.healLeft = 3;
          this.netEventTo(human, { type: 'sfx', name: 'pickup' });
        }
        break;
      case 'grenade': {
        if (this.gameMode === 'cs' && this.csPhase !== 'fight') break;
        if (human.grenadeCd > 0) break;
        if (human.grenades <= 0) {
          this.netEventTo(human, { type: 'toast', text: 'Sem granadas 💣' });
          break;
        }
        human.grenades -= 1;
        bot.grenades = human.grenades;
        human.grenadeCd = 0.7;
        human.stats.grenadesUsed += 1;
        const yaw = human.input.yaw;
        const origin = bot.pos.clone().add(new THREE.Vector3(
          -Math.sin(yaw) * 0.6, 1.75, -Math.cos(yaw) * 0.6));
        const vel = new THREE.Vector3(
          -Math.sin(yaw) * Math.cos(human.pitch),
          -Math.sin(human.pitch),
          -Math.cos(yaw) * Math.cos(human.pitch),
        ).multiplyScalar(25);
        vel.y += 8.5;
        this.spawnGrenade(origin, vel, bot);
        break;
      }
      case 'wall': {
        if (this.gameMode === 'cs' && this.csPhase !== 'fight') break;
        if (human.wallCd > 0) break;
        if (human.wallItems <= 0) {
          this.netEventTo(human, { type: 'toast', text: 'Sem parede de gel 🧊 — espera recarregar' });
          break;
        }
        human.wallItems -= 1;
        bot.walls = human.wallItems;
        human.wallCd = 0.6;
        human.stats.wallsPlaced += 1;
        this.placeWallAt(bot.pos, human.input.yaw + Math.PI);
        this.netEventTo(human, { type: 'toast', text: '🧊 Parede de gel colocada!' });
        this.netEventTo(human, { type: 'sfx', name: 'wall' });
        break;
      }
      case 'ability': {
        const ability = human.character.activeAbility;
        if (!ability || human.abilityCd > 0) break;
        if (this.gameMode === 'cs' && this.csPhase !== 'fight') break;
        human.abilityCd = ability.cooldown;
        human.pulseLeft = ability.duration;
        human.stats.abilityUses = (human.stats.abilityUses ?? 0) + 1;
        const found = this.bots.filter((b) => b.alive && b.team !== bot.team
          && b.pos.distanceTo(bot.pos) <= ability.radius).length;
        this.netEventTo(human, {
          type: 'toast',
          text: found > 0
            ? `📡 Pulso Sonda: ${found} rival${found === 1 ? '' : 'is'} no minimapa!`
            : '📡 Pulso Sonda: nenhum rival por perto.',
        });
        break;
      }
      case 'ready-prep': {
        if (this.gameMode === 'br' && this.phase === 'prep') {
          human.prepReady = true;
          if (this.playerReady && this.readyCount() >= TOTAL_PLAYERS) {
            this.prepLeft = Math.min(this.prepLeft, 3);
          }
        }
        break;
      }
      case 'jump-plane': {
        if (this.gameMode !== 'br' || this.phase !== 'plane' || bot.state !== 'plane') break;
        bot.state = 'falling';
        bot.pos.copy(this.planePos).add(new THREE.Vector3(0, -3, 0));
        bot.group.visible = true;
        this.netEventTo(human, { type: 'banner', title: 'Você pulou!', sub: 'Use o joystick para mirar o pouso' });
        break;
      }
      case 'pickup': {
        if (this.gameMode === 'br' && bot.state === 'ground') this.humanPickup(bot);
        break;
      }
      case 'interact': {
        if (this.gameMode === 'br' && bot.state === 'ground') this.humanInteract(bot);
        break;
      }
      case 'launcher-cancel': {
        if (this.gameMode === 'br' && bot.state === 'ground') {
          this.cancelHumanLauncher(bot);
        }
        break;
      }
      case 'ready': {
        if (this.gameMode !== 'cs' || this.csPhase !== 'buy') break;
        human.csReady = true;
        const humans = this.bots.filter((b) => b.human && b.human.connected);
        if (humans.length > 0 && humans.every((b) => b.human!.csReady)) {
          this.toast('✅ Todos os amigos prontos — começando o round!');
          this.csTimer = 0;
          this.beginCsFight();
        } else {
          this.toast(`✅ ${bot.name} está pronto`);
        }
        break;
      }
      case 'continue-infinite':
        if (this.gameMode === 'zombies' && this.zResult?.won && !this.zEndless) {
          this.continueZombieInfinite();
        }
        break;
      default:
        break;
    }
  }

  /** Parte 13: convidado pega loot no BR (anfitrião valida distância/item). */
  private humanPickup(bot: Bot): void {
    const human = bot.human!;
    let best: LootItem | null = null;
    let bestDist = 3.6;
    for (const item of this.loot) {
      if (item.taken) continue;
      const d = item.pos.distanceTo(bot.pos);
      if (d < bestDist && Math.abs(item.pos.y - bot.pos.y) < 2.6) {
        best = item; bestDist = d;
      }
    }
    if (!best) return;
    best.taken = true;
    best.group.visible = false;
    if (best.airdrop && this.airdrop) this.airdrop.group.visible = false;
    const toast = (text: string): void => this.netEventTo(human, { type: 'toast', text });
    const giveWeapon = (id: WeaponId): void => {
      const def = WEAPONS[id];
      human.slots = normalizeWeaponSlots(human.slots);
      const ownedIndex = human.slots.findIndex((sl) => sl?.id === id);
      if (ownedIndex >= 0) {
        const owned = human.slots[ownedIndex]!;
        owned.ammo = Math.max(owned.ammo, def.magazine);
        owned.reserve += def.magazine * 2;
        human.activeSlot = ownedIndex;
        human.scoped = false;
        this.syncHumanWeapon(bot);
        return;
      }
      const target = weaponPickupTarget(human.slots, id, human.activeSlot);
      const old = human.slots[target];
      if (old && old.id !== id) this.addLoot('weapon', bot.pos.x + 1, bot.pos.z + 0.5, old.id);
      human.slots[target] = { id, ammo: def.magazine, reserve: def.magazine * 2, attachments: [] };
      human.activeSlot = target;
      human.scoped = false;
      this.syncHumanWeapon(bot);
    };
    switch (best.kind) {
      case 'weapon':
        if (best.weapon) { giveWeapon(best.weapon); toast(`Pegou ${WEAPONS[best.weapon].name}!`); }
        break;
      case 'ammo': {
        let added = 0;
        for (const slot of human.slots) {
          if (slot) { slot.reserve += WEAPONS[slot.id].magazine; added += WEAPONS[slot.id].magazine; }
        }
        toast(added > 0 ? `+${added} de munição` : 'Munição guardada (pegue uma arma)');
        if (added === 0) human.coinsCollected += 5;
        break;
      }
      case 'medkit':
        human.medkits = Math.min(6, human.medkits + 1);
        toast(`Kit médico guardado (${human.medkits})`);
        break;
      case 'vest': case 'vest1': case 'vest2': case 'vest3': {
        const level = vestLevelOfKind(best.kind);
        if (level > human.vestLevel) {
          human.vestLevel = level;
          bot.vestLevel = level;
          bot.figure?.setVest(level);
          bot.shield = Math.max(bot.shield, vestShieldOfLevel(level));
          toast(`🦺 Colete Nível ${level} equipado!`);
        } else {
          bot.shield = Math.max(bot.shield, vestShieldOfLevel(level));
          human.coinsCollected += 15;
          toast(`Colete Nível ${level} virou escudo/moedas`);
        }
        break;
      }
      case 'helmet1': case 'helmet2': case 'helmet3': {
        const level = helmetLevelOfKind(best.kind);
        if (level > human.helmetLevel) {
          human.helmetLevel = level;
          bot.helmetLevel = level;
          bot.figure?.setHelmet(level);
          toast(`🪖 Capacete Nível ${level} equipado!`);
        } else {
          human.coinsCollected += 15;
          toast(`Capacete Nível ${level} guardado como moedas`);
        }
        break;
      }
      case 'coins':
        human.coinsCollected += best.amount;
        toast(`+${best.amount} moedas da partida`);
        break;
      case 'grenade':
        human.grenades = Math.min(6, human.grenades + 1);
        bot.grenades = human.grenades;
        toast(`💣 Granada guardada (${human.grenades})`);
        break;
      case 'wall':
        human.wallItems = Math.min(WALL_MAX_CARRIED, human.wallItems + 1);
        bot.walls = human.wallItems;
        toast(`🧊 Parede de gel guardada (${human.wallItems})`);
        break;
      case 'scope2': case 'scope4': case 'scope8': {
        const slot = human.slots[human.activeSlot] ?? human.slots.find((sl) => sl !== null);
        if (!slot) {
          human.coinsCollected += 20;
          toast('🔭 Luneta guardada como moedas (pegue uma arma primeiro)');
        } else {
          slot.attachments = slot.attachments.filter(
            (a) => !['scope', 'scope2', 'scope4', 'scope8'].includes(a));
          slot.attachments.push(best.kind);
          toast(`🔭 ${scopeLabel(slot.attachments)} instalada na ${WEAPONS[slot.id].name}!`);
        }
        break;
      }
      case 'crate':
        if (best.weapon) giveWeapon(best.weapon);
        human.medkits = Math.min(6, human.medkits + 1);
        human.grenades = Math.min(6, human.grenades + 1);
        bot.grenades = human.grenades;
        human.wallItems = Math.min(WALL_MAX_CARRIED, human.wallItems + 1);
        bot.walls = human.wallItems;
        bot.shield = Math.max(bot.shield, best.airdrop ? 100 : 50);
        if (best.airdrop && human.helmetLevel < 3) { human.helmetLevel = 3; bot.helmetLevel = 3; bot.figure?.setHelmet(3); }
        if (best.airdrop && human.vestLevel < 3) { human.vestLevel = 3; bot.vestLevel = 3; bot.figure?.setVest(3); }
        human.coinsCollected += best.amount;
        toast(best.airdrop ? 'Caixa especial: arma + colete + kit!' : 'Caixa aberta: arma, kit e moedas!');
        break;
    }
    this.netEventTo(human, { type: 'sfx', name: 'pickup' });
  }

  /** Parte 14: convidado entra no veículo (anfitrião valida e simula). */
  private enterHumanVehicle(bot: Bot, v: VehicleState): void {
    const human = bot.human!;
    if (v.destroyed || v.sunkInWater) return;
    if (v.occupied) {
      const seat = this.freeSeat(v);
      if (seat < 0) return;
      human.passengerVehicle = v; human.passengerSeat = seat;
      this.netEventTo(human, { type: 'toast', text: `🪑 Passageiro no lugar ${seat + 1} · Sair p/ descer` });
      return;
    }
    human.driving = v;
    v.occupied = true;
    v.seatIndex = 0;
    human.scoped = false;
    human.stats.vehicleUses += 1;
    this.netEventTo(human, {
      type: 'toast',
      text: (v.def.kind === 'helicopter' || v.def.kind === 'fighter')
        ? '🚁 Rotor ligando: segure SUBIR p/ decolar · joystick frente/lados · arraste p/ girar · DESCER p/ pousar'
        : v.def.kind === 'boat'
          ? `🚤 ${v.def.name}: joystick acelera/vira · botão Sair para descer`
          : `🚗 ${v.def.name}: joystick acelera, freia e vira · botão Sair para descer`,
    });
    this.netEventTo(human, { type: 'sfx', name: 'engine' });
  }

  /** Parte 14: convidado sai do veículo em ponto seguro ao lado. */
  private exitHumanVehicle(bot: Bot): void {
    const human = bot.human!;
    if (human.passengerVehicle) {
      const pv = human.passengerVehicle;
      human.passengerVehicle = null;
      const exit = findSafeVehicleExitPoint(pv, this.colliders());
      bot.pos.set(exit.x, Math.max(this.host.supportHeight(exit.x, exit.y + 1, exit.z), 0.15), exit.z);
      bot.group.position.copy(bot.pos);
      bot.weaponMesh.visible = true;
      return;
    }
    const v = human.driving;
    if (!v) return;
    this.releaseSeatedBots(v);
    v.occupied = false;
    human.driving = null;
    bot.group.rotation.x = 0;
    bot.group.scale.set(1, 1, 1);
    // v33: convidado no ar pula de paraquedas igual ao anfitrião
    if ((v.def.kind === 'helicopter' || v.def.kind === 'fighter') && !canExitHelicopter(v, this.colliders())) {
      const sideX = Math.cos(v.yaw); const sideZ = -Math.sin(v.yaw);
      bot.pos.set(v.x + sideX * 3.4, v.y + 0.4, v.z + sideZ * 3.4);
      bot.state = 'falling';
      bot.chuteOpen = 0;
      bot.chute.visible = false;
      human.grounded = false;
      bot.group.position.copy(bot.pos);
      this.netEventTo(human, {
        type: 'banner', title: '🪂 Você pulou do helicóptero!',
        sub: 'O paraquedas abre sozinho · joystick mira o pouso',
      });
      return;
    }
    const exit = findSafeVehicleExitPoint(v, this.colliders());
    bot.pos.set(exit.x, Math.max(
      this.host.supportHeight(exit.x, exit.y + 1, exit.z), 0.15), exit.z);
    human.vy = 0;
    human.grounded = true;
    bot.group.position.copy(bot.pos);
  }

  /** v46: convidado sobe no lançador e aponta; não voa ao encostar. */
  private mountHumanLauncher(bot: Bot, pad: LaunchPadDef): void {
    const human = bot.human!;
    human.launcherAimPadId = pad.id;
    human.launchVel = null;
    human.stance = 'stand';
    human.scoped = false;
    human.vy = 0;
    human.grounded = true;
    bot.pos.set(pad.x, pad.y + 1.18, pad.z);
    bot.yaw = Math.atan2(pad.targetX - pad.x, pad.targetZ - pad.z);
    bot.group.position.copy(bot.pos);
    bot.group.rotation.y = bot.yaw;
    this.netEventTo(human, {
      type: 'banner', title: '🚀 Em cima do lançador',
      sub: 'Arraste para apontar · toque em LANÇAR ou Cancelar',
    });
    this.netEventTo(human, { type: 'sfx', name: 'click' });
  }

  private cancelHumanLauncher(bot: Bot): void {
    const human = bot.human!;
    const pad = LAUNCH_PADS.find((l) => l.id === human.launcherAimPadId);
    if (!pad) return;
    human.launcherAimPadId = null;
    const yaw = human.input.yaw;
    const x = pad.x + Math.cos(yaw) * 3.4;
    const z = pad.z - Math.sin(yaw) * 3.4;
    bot.pos.set(x, Math.max(this.host.supportHeight(x, pad.y + 2, z), 0.15), z);
    human.vy = 0;
    human.grounded = true;
    bot.group.position.copy(bot.pos);
    this.netEventTo(human, { type: 'toast', text: '🚀 Você desceu do lançador' });
  }

  private launchHumanLauncher(bot: Bot): void {
    const human = bot.human!;
    const pad = LAUNCH_PADS.find((l) => l.id === human.launcherAimPadId);
    if (!pad) return;
    const yaw = human.input.yaw;
    const angleDeg = clamp(42 - human.pitch * 38, 20, 62);
    const angle = angleDeg * Math.PI / 180;
    const speed = 47;
    human.launcherAimPadId = null;
    human.launchVel = {
      x: -Math.sin(yaw) * Math.cos(angle) * speed,
      y: Math.sin(angle) * speed,
      z: -Math.cos(yaw) * Math.cos(angle) * speed,
    };
    human.vy = human.launchVel.y;
    human.grounded = false;
    human.stats.launcherUses += 1;
    this.netEventTo(human, {
      type: 'banner', title: '🚀 Lançado!',
      sub: 'Controle o voo com o joystick · pouso sem dano',
    });
    this.netEventTo(human, { type: 'sfx', name: 'launch' });
  }

  /** Parte 14: convidado dirige veículo/lancha no BR; CS/zumbis não têm veículos. */
  private humanInteract(bot: Bot): void {
    const human = bot.human!;
    if (human.driving || human.passengerVehicle) { this.exitHumanVehicle(bot); return; }
    if (human.launcherAimPadId) { this.launchHumanLauncher(bot); return; }
    if (human.launchVel) return;
    const nearVeh = findNearbyVehicle(bot.pos.x, bot.pos.y, bot.pos.z, 4.4,
      this.vehicles.filter((v) => this.vehicleEnterable(v)));
    if (nearVeh) { this.enterHumanVehicle(bot, nearVeh.vehicle); return; }
    const pad = findNearbyLaunchPad(bot.pos.x, bot.pos.y, bot.pos.z, 4.6);
    if (pad) { this.mountHumanLauncher(bot, pad.pad); return; }
    const zip = findNearbyZipline(bot.pos.x, bot.pos.y, bot.pos.z, 5.2);
    if (zip) {
      const dest = zip.direction === 'forward' ? zip.zip.end : zip.zip.start;
      bot.pos.set(dest.x, Math.max(this.host.supportHeight(dest.x, dest.y + 2, dest.z), 0.15), dest.z);
      human.stats.ziplineUses += 1;
      this.netEventTo(human, { type: 'toast', text: '🛝 Tirolesa usada!' });
    }
  }

  applyRemoteBuy(id: string, itemId: string): void {
    const bot = this.humanBot(id);
    if (!bot?.human || this.netRole !== 'host') return;
    if (this.gameMode === 'cs') this.csBuyFor(bot, itemId as CsShopItemId);
    else if (this.gameMode === 'zombies') this.zombieBuyFor(bot, itemId as ZombieShopItemId);
  }

  private csBuyFor(bot: Bot, id: CsShopItemId): void {
    const human = bot.human!;
    if (this.csPhase !== 'buy') return;
    const item = csShopItem(id);
    const toast = (text: string): void => this.netEventTo(human, { type: 'toast', text });
    if (bot.csCoins < item.price) {
      toast(`Sem moedas do round para ${item.name} (${item.price} 🪙)`);
      return;
    }
    if (item.kind === 'weapon') {
      const wid = id as WeaponId;
      human.slots = normalizeWeaponSlots(human.slots);
      const owned = human.slots.find((sl) => sl?.id === wid);
      if (owned) {
        owned.ammo = magazineCapacity(wid, owned.attachments);
        owned.reserve = 999;
        toast(`${item.name} recarregada!`);
        return;
      }
      const fresh: WeaponSlot = {
        id: wid, ammo: WEAPONS[wid].magazine, reserve: 999, attachments: [],
      };
      human.slots = normalizeWeaponSlots(human.slots);
      const target = weaponPickupTarget(human.slots, wid, human.activeSlot);
      human.slots[target] = fresh;
      human.activeSlot = target;
      this.syncHumanWeapon(bot);
    } else if (item.kind === 'attachment') {
      const slot = human.slots[human.activeSlot] ?? human.slots[0] ?? human.slots[1] ?? human.slots[SIDEARM_SLOT];
      if (!slot) { toast('Compre uma arma antes do acessório.'); return; }
      if (slot.attachments.includes(id as AttachmentId)) {
        toast(`${item.name} já está na sua ${WEAPONS[slot.id].name}.`);
        return;
      }
      slot.attachments.push(id as AttachmentId);
      if (id === 'mag') slot.ammo = magazineCapacity(slot.id, slot.attachments ?? []);
      bot.csCoins -= item.price;
      toast(`${item.icon} ${item.name} instalada na ${WEAPONS[slot.id].name}!`);
      this.netEventTo(human, { type: 'sfx', name: 'pickup' });
      return;
    } else if (id === 'vest') {
      if (human.csVest && bot.shield >= 100) { toast('Colete já equipado.'); return; }
      human.csVest = true;
      bot.shield = 100;
      bot.csShield = 100;
      human.vestLevel = 2; bot.vestLevel = 2; bot.figure?.setVest(2);
    } else if (id === 'medkit') {
      if (human.medkits >= 3) { toast('Máximo de 3 kits.'); return; }
      human.medkits += 1;
    } else if (id === 'grenade') {
      if (human.grenades >= 3) { toast('Máximo de 3 granadas.'); return; }
      human.grenades += 1;
      bot.grenades = human.grenades;
    } else if (id === 'wall') {
      if (human.wallItems >= WALL_MAX_CARRIED) { toast(`Máximo de ${WALL_MAX_CARRIED} paredes de gel.`); return; }
      human.wallItems += 1;
      bot.walls = human.wallItems;
    }
    bot.csCoins -= item.price;
    toast(`${item.icon} ${item.name} comprado por ${item.price} 🪙`);
    this.netEventTo(human, { type: 'sfx', name: 'pickup' });
  }

  private addHumanZombiePoints(human: HumanState, amount: number): void {
    const pts = Math.max(0, Math.round(amount));
    human.zPoints += pts;
    human.pointsEarned += pts;
  }

  private zombieBuyFor(bot: Bot, id: ZombieShopItemId): void {
    const human = bot.human!;
    if (this.zPhase === 'ended' || bot.downed) return;
    const item = zombieShopItem(id);
    const toast = (text: string): void => this.netEventTo(human, { type: 'toast', text });
    const station = this.zStations.find((st) =>
      Math.hypot(bot.pos.x - st.x, bot.pos.z - st.z) < 4.6);
    if (!station || station.id !== item.station) {
      const where = this.zStations.find((st) => st.id === item.station);
      toast(`Vá até a ${where?.label ?? 'estação'} para comprar ${item.name}`);
      return;
    }
    if (human.zPoints < item.price) {
      toast(`Sem pontos para ${item.name} (${item.price} pts · você tem ${human.zPoints})`);
      return;
    }
    if (!this.applyZombiePurchaseFor(bot, id)) return;
    human.zPoints -= item.price;
    this.netEventTo(human, { type: 'sfx', name: 'buy' });
  }

  private applyZombiePurchaseFor(bot: Bot, id: ZombieShopItemId): boolean {
    const human = bot.human!;
    const item = zombieShopItem(id);
    const toast = (text: string): void => this.netEventTo(human, { type: 'toast', text });
    if (item.kind === 'mystery') {
      const rolled = rollMystery(this.rng);
      const rolledItem = zombieShopItem(rolled);
      const ok = this.applyZombiePurchaseFor(bot, rolled);
      this.netEventTo(human, {
        type: 'banner', title: '🎁 Caixa Surpresa!',
        sub: ok ? `Veio ${rolledItem.icon} ${rolledItem.name}!`
          : `Veio ${rolledItem.icon} ${rolledItem.name} (já tinha — virou munição)`,
      });
      if (!ok) this.applyZombiePurchaseFor(bot, 'ammo');
      return true;
    }
    if (item.kind === 'weapon') {
      const wid = id as WeaponId;
      human.slots = normalizeWeaponSlots(human.slots);
      const owned = human.slots.find((sl) => sl?.id === wid);
      if (owned) {
        owned.ammo = magazineCapacity(wid, owned.attachments);
        owned.reserve += WEAPONS[wid].magazine * 4;
        toast(`${item.name}: munição cheia!`);
        return true;
      }
      const fresh: WeaponSlot = {
        id: wid, ammo: WEAPONS[wid].magazine,
        reserve: WEAPONS[wid].magazine * 6, attachments: [],
      };
      human.slots = normalizeWeaponSlots(human.slots);
      const target = weaponPickupTarget(human.slots, wid, human.activeSlot);
      human.slots[target] = fresh;
      human.activeSlot = target;
      this.syncHumanWeapon(bot);
      toast(`${item.icon} ${item.name} equipada!`);
      return true;
    }
    if (item.kind === 'attachment') {
      const slot = human.slots[human.activeSlot] ?? human.slots[0] ?? human.slots[1] ?? human.slots[SIDEARM_SLOT];
      if (!slot) { toast('Compre uma arma antes do acessório.'); return false; }
      if (slot.attachments.includes(id as AttachmentId)) {
        toast(`${item.name} já está na sua ${WEAPONS[slot.id].name}.`);
        return false;
      }
      slot.attachments.push(id as AttachmentId);
      if (id === 'mag') slot.ammo = magazineCapacity(slot.id, slot.attachments ?? []);
      toast(`${item.icon} ${item.name} instalada!`);
      return true;
    }
    if (id === 'ammo') {
      let any = false;
      for (const slot of human.slots) {
        if (slot) { slot.reserve += WEAPONS[slot.id].magazine * 4; any = true; }
      }
      if (!any) { toast('Sem arma para municiar.'); return false; }
      toast('🧰 Munição cheia!');
      return true;
    }
    if (id === 'medkit') {
      if (human.medkits >= 4) { toast('Máximo de 4 kits.'); return false; }
      human.medkits += 1;
    } else if (id === 'vest') {
      if (bot.shield >= 100 && human.vestLevel >= 2) { toast('Colete já cheio.'); return false; }
      bot.shield = 100;
      human.vestLevel = Math.max(human.vestLevel, 2);
      bot.vestLevel = human.vestLevel; bot.figure?.setVest(bot.vestLevel);
    } else if (id === 'grenade') {
      if (human.grenades >= 4) { toast('Máximo de 4 granadas.'); return false; }
      human.grenades += 1;
      bot.grenades = human.grenades;
    } else if (id === 'wall') {
      if (human.wallItems >= WALL_MAX_CARRIED) { toast(`Máximo de ${WALL_MAX_CARRIED} paredes de gel.`); return false; }
      human.wallItems += 1;
      bot.walls = human.wallItems;
    }
    toast(`${item.icon} ${item.name} comprado por ${item.price} pts`);
    return true;
  }

  /** Anfitrião simula um humano remoto com as mesmas regras do jogador. */
  private updateHumanBot(bot: Bot, dt: number, t: number): void {
    const human = bot.human!;
    const input = human.input;
    human.fireCd = Math.max(0, human.fireCd - dt);
    human.drawLeft = Math.max(0, (human.drawLeft ?? 0) - dt);
    human.bloom = bloomRecovered(human.bloom ?? 0, dt);
    human.grenadeCd = Math.max(0, human.grenadeCd - dt);
    human.wallCd = Math.max(0, human.wallCd - dt);
    human.abilityCd = Math.max(0, human.abilityCd - dt);
    human.pulseLeft = Math.max(0, human.pulseLeft - dt);
    // Parte 13: parede de gel do convidado recarrega igual à do anfitrião
    if (this.gameMode === 'br' && bot.state === 'ground' && human.wallItems < WALL_MAX_CARRIED) {
      human.wallRechargeT += dt;
      if (human.wallRechargeT >= WALL_RECHARGE_SECONDS) {
        human.wallRechargeT = 0;
        human.wallItems += 1;
        bot.walls = human.wallItems;
        this.netEventTo(human, { type: 'toast', text: `🧊 Parede de gel recarregou (${human.wallItems})` });
      }
    }
    if (human.reloadLeft > 0) {
      human.reloadLeft -= dt;
      if (human.reloadLeft <= 0) {
        const slot = human.slots[human.activeSlot];
        if (slot) {
          const take = Math.min(
            magazineCapacity(slot.id, slot.attachments ?? []) - slot.ammo, slot.reserve);
          slot.ammo += take;
          slot.reserve -= take;
        }
      }
    }
    if (human.healLeft > 0) {
      human.healLeft -= dt;
      bot.hp = Math.min(200, bot.hp + (75 * human.character.healMult / 3) * dt);
      if (bot.nameSprite) this.drawNameSprite(bot, bot.nameSprite);
    }
    if (bot.downed) {
      bot.downTimer = (bot.downTimer ?? ZOMBIE_DOWN_SECONDS) - dt;
      if ((bot.downTimer ?? 0) <= 0 && bot.alive) {
        bot.alive = false;
        bot.group.visible = false;
        this.feed(`💀 ${bot.name} não resistiu...`);
        this.checkZombieDefeat();
      }
      return;
    }

    // v59: convidado passageiro sentado no lugar dele
    if (human.passengerVehicle) {
      const pv = human.passengerVehicle;
      if (pv.destroyed || pv.sunkInWater) { this.exitHumanVehicle(bot); return; }
      const w = vehicleSeatWorld(pv, human.passengerSeat ?? 1);
      bot.pos.set(w.x, w.y + 1.02, w.z);
      bot.yaw = pv.yaw;
      bot.group.position.set(w.x, w.y, w.z);
      bot.group.rotation.set(0.06, pv.yaw, 0);
      bot.weaponMesh.visible = false;
      this.poseBot(bot, t, 0, 0, false, {
        seated: true, seatedLean: vehicleSeatFit(pv.def.kind).lean, speedMps: 0,
      });
      human.prevFiring = input.firing;
      return;
    }
    // Parte 14: dirigindo — anfitrião simula o veículo com a entrada do convidado
    if (human.driving) {
      const v = human.driving;
      if (v.def.kind === 'fighter') {
        let dyaw = (input.yaw - Math.PI) - v.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const turn = clamp(-dyaw * 1.7 + input.moveX * 0.85, -1.35, 1.35);
        stepFighterJet(v, input.moveY, turn, input.heliVert ?? 0, input.sprint, dt, this.colliders());
        if (input.firing) this.fireFighterCannon(v, bot);
      } else if (v.def.kind === 'helicopter') {
        let dyaw = (input.yaw - Math.PI) - v.yaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const turn = clamp(-dyaw * 2.4, -1.5, 1.5);
        const heliIn = this.heliCameraInputs(v, input.yaw, input.moveX, input.moveY);
        stepHelicopter(v, heliIn.forward, turn, Math.max(0, input.heliVert ?? 0),
          Math.max(0, -(input.heliVert ?? 0)), input.sprint, dt, this.colliders(), heliIn.strafe);
      } else {
        stepGroundVehicle(v, input.moveY, input.moveX, false, input.sprint, dt, this.colliders(), this.iceWalls.map((w) => w.aabb));
      }
      this.host.vehicleVisuals?.()?.updateVisual(v);
      if (v.destroyed) {
        v.destroyed = false;
        v.hp = Math.max(1, v.hp);
        this.damageVehicle(v, 9999, false);
        return;
      }
      if (v.sunkInWater) {
        this.exitHumanVehicle(bot);
        this.netEventTo(human, { type: 'toast', text: '🌊 O veículo afundou! Você saiu nadando.' });
        return;
      }
      this.applyVehicleRunOver(v, bot.team, false, bot.name, bot);
      bot.pos.set(v.x, v.y + 0.55, v.z);
      bot.yaw = v.yaw;
      const seatW = vehicleSeatWorld(v, 0);
      bot.group.position.set(seatW.x, seatW.y, seatW.z);
      bot.weaponMesh.visible = false;
      this.boardAllyBots(v, t);
      this.poseSeatedBots(v, t);
      bot.group.rotation.y = bot.yaw;
      bot.group.rotation.x = 0.1;
      bot.group.scale.set(1, 0.9, 1);
      bot.group.scale.set(1, 1, 1);
      this.poseBot(bot, t, 0, 0, false, {
        seated: true, seatedDriver: true,
        seatedLean: vehicleSeatFit(v.def.kind).lean, speedMps: 0,
      });
      human.prevFiring = input.firing;
      return;
    }
    bot.group.scale.set(1, 1, 1);
    // v46: convidado em cima do lançador apontando (pinado, sem andar/atirar)
    if (human.launcherAimPadId) {
      const pad = LAUNCH_PADS.find((l) => l.id === human.launcherAimPadId);
      if (!pad) human.launcherAimPadId = null;
      else {
        bot.pos.set(pad.x, pad.y + 1.18, pad.z);
        bot.yaw = input.yaw + Math.PI;
        this.host.launchPadVisuals?.()?.setPadAim(pad.id,
          -Math.sin(input.yaw), -Math.cos(input.yaw),
          Math.max(20, Math.min(62, 42 - input.pitch * 38)));
        human.stance = 'stand';
        human.scoped = false;
        human.grounded = true;
        bot.group.position.copy(bot.pos);
        bot.group.rotation.y = bot.yaw;
        bot.group.rotation.x = 0;
        this.poseBot(bot, t, 0, 0.48, false, {
          stance: 'stand', speedMps: 0, pitch: human.pitch,
        });
        human.prevFiring = false;
        return;
      }
    }
    // v46: voo do lançador do convidado, com controle no ar e pouso seguro
    if (human.launchVel) {
      const vel = human.launchVel;
      const sinL = Math.sin(input.yaw);
      const cosL = Math.cos(input.yaw);
      vel.x += (-sinL * input.moveY + cosL * input.moveX) * 15 * dt;
      vel.z += (-cosL * input.moveY - sinL * input.moveX) * 15 * dt;
      const hSpeed = Math.hypot(vel.x, vel.z);
      if (hSpeed > 44) { vel.x *= 44 / hSpeed; vel.z *= 44 / hSpeed; }
      vel.y -= 22 * dt;
      human.vy = vel.y;
      bot.pos.x = clamp(bot.pos.x + vel.x * dt, -630, 630);
      bot.pos.y += vel.y * dt;
      bot.pos.z = clamp(bot.pos.z + vel.z * dt, -630, 630);
      const supportL = Math.max(
        this.host.supportHeight(bot.pos.x, bot.pos.y, bot.pos.z), 0.15);
      if (vel.y < -3 && bot.pos.y - supportL > 32) {
        human.launchVel = null;
        bot.state = 'chute';
        bot.chuteOpen = 0;
        bot.chute.visible = true;
        this.netEventTo(human, {
          type: 'banner', title: '🪂 Paraquedas aberto!',
          sub: 'Controle o pouso com o joystick',
        });
      } else if (bot.pos.y <= supportL) {
        bot.pos.y = supportL;
        human.launchVel = null;
        human.vy = 0;
        human.grounded = true;
        bot.landTime = this.time;
        this.netEventTo(human, { type: 'toast', text: 'Pouso perfeito, sem dano! 🛬' });
      }
      if (hSpeed > 2) bot.yaw = Math.atan2(vel.x, vel.z);
      bot.group.position.copy(bot.pos);
      bot.group.rotation.y = bot.yaw;
      bot.group.rotation.x = vel.y > 2 ? -0.25 : 0.55;
      this.poseBot(bot, t, 0, 0, false, {
        stance: 'stand', speedMps: hSpeed, pitch: human.pitch,
      });
      human.prevFiring = false;
      return;
    }
    if (input.sprint && human.stance !== 'stand') human.stance = 'stand';
    const autoRun = Boolean(input.autoSprint) && !input.firing
      && human.stance === 'stand' && input.moveY > -0.25;
    const effInputX = autoRun ? input.moveX * 0.55 : input.moveX;
    const effInputY = autoRun ? 1 : input.moveY;
    const moveInput = normalizeMoveInput(effInputX, effInputY);
    const speed = groundMoveSpeed(moveInput, {
      stance: human.stance, sprintHeld: input.sprint || autoRun, scoped: human.scoped,
      scopeZoom: scopeZoom(human.slots[human.activeSlot]?.attachments ?? []),
      firing: input.firing, reloading: human.reloadLeft > 0,
      healing: human.healLeft > 0, speedMult: human.character.speedMult,
    });
    const sin = Math.sin(input.yaw);
    const cos = Math.cos(input.yaw);
    const wishX = (-sin * effInputY + cos * effInputX) * speed;
    const wishZ = (-cos * effInputY - sin * effInputX) * speed;
    const vel = { x: human.velX ?? 0, z: human.velZ ?? 0 };
    stepPlanarVelocity(vel, wishX, wishZ, dt, human.stance, human.grounded);
    human.velX = vel.x; human.velZ = vel.z;
    const vx = vel.x;
    const vz = vel.z;
    const speedMps = Math.hypot(vx, vz);
    const moving = Math.min(1, speedMps / 6.9);
    bot.animSpeed = speedMps;
    if (speedMps > 0.03) {
      const b = this.gameMode === 'zombies'
        ? { minX: -161, maxX: -135, minZ: 165, maxZ: 187 }
        : this.gameMode === 'br' ? this.brMap.bounds : this.csMap.bounds;
      this.moveSolid(bot.pos, vx * dt, vz * dt, b);
    }
    const support = Math.max(
      this.host.supportHeight(bot.pos.x, bot.pos.y, bot.pos.z), 0.15);
    if (human.jumpQueued && human.grounded) {
      if (human.stance === 'prone') human.stance = 'crouch';
      else {
        human.vy = human.stance === 'crouch' ? 7.6 : 8.8;
        human.stance = 'stand';
        human.grounded = false;
      }
    }
    human.jumpQueued = false;
    if (!human.grounded || bot.pos.y > support + 0.03) {
      const fallBefore = human.vy;
      human.vy -= 24 * dt;
      bot.pos.y += human.vy * dt;
      if (bot.pos.y <= support) {
        bot.pos.y = support;
        human.landImpact = Math.max(0, -Math.min(fallBefore, human.vy));
        human.landAt = this.time;
        bot.landImpact = human.landImpact;
        human.vy = 0;
        human.grounded = true;
      }
    } else {
      bot.pos.y = support > bot.pos.y ? support : damp(bot.pos.y, support, 22, dt);
      if (Math.abs(bot.pos.y - support) < 0.012) bot.pos.y = support;
      human.grounded = true;
    }
    const aimFacing = input.yaw + Math.PI;
    let targetFacing = aimFacing;
    if (speedMps > 0.35 && !human.scoped && !input.firing) {
      targetFacing = Math.atan2(vx, vz);
    }
    const prevYaw = bot.yaw;
    bot.yaw = turnToward(bot.yaw, targetFacing, dt, moving, human.stance);
    bot.animTurnRate = dt > 0 ? angleDelta(bot.yaw, prevYaw) / dt : 0;
    human.stanceBlend = stepStanceBlend(
      human.stanceBlend ?? { crouch: 0, prone: 0 }, human.stance, dt);
    bot.stanceBlend = human.stanceBlend;
    bot.group.position.copy(bot.pos);
    bot.group.rotation.y = bot.yaw;
    bot.group.rotation.x = damp(
      bot.group.rotation.x, human.stanceBlend.prone * 1.38, 8, dt);
    bot.group.scale.set(1, 1, 1);
    this.poseBot(bot, t, moving,
      input.firing || human.scoped ? 1 : bot.weapon ? 0.5 : 0, false, {
        stance: human.stance,
        speedMps,
        strafe: input.moveX,
        pitch: human.pitch,
      });

    // tiro (anfitrião calcula; convidado nunca informa dano)
    if (input.firing) this.humanFire(bot, !human.prevFiring);
    human.prevFiring = input.firing;

    if (this.gameMode === 'zombies') {
      this.humanZombieActions(bot, dt);
    }
  }

  private humanZombieActions(bot: Bot, dt: number): void {
    const human = bot.human!;
    const input = human.input;
    // resgate: aliado caído ou o anfitrião caído
    if (input.revive) {
      let targetBot: Bot | null = null;
      let targetPos: THREE.Vector3 | null = null;
      let bestDist = 3.6;
      for (const other of this.bots) {
        if (other === bot || other.team !== 'ally' || !other.alive || !other.downed) continue;
        const dist = other.pos.distanceTo(bot.pos);
        if (dist < bestDist) { bestDist = dist; targetBot = other; targetPos = other.pos; }
      }
      if (this.playerDowned && this.playerPos.distanceTo(bot.pos) < bestDist) {
        targetBot = null;
        targetPos = this.playerPos;
      }
      if (targetPos) {
        human.reviveProgress += dt / ZOMBIE_REVIVE_SECONDS;
        if (targetBot) targetBot.reviveProgress = human.reviveProgress;
        if (human.reviveProgress >= 1) {
          human.reviveProgress = 0;
          human.revives += 1;
          human.stats.zombieRevives = human.revives;
          this.addHumanZombiePoints(human, 150);
          if (targetBot) {
            this.reviveAlly(targetBot, 90);
            this.feed(`🆘 ${bot.name} resgatou ${targetBot.name} (+150 pontos)`);
          } else {
            this.revivePlayer(90, `${bot.name} te levantou`);
            this.feed(`🆘 ${bot.name} resgatou ${this.nickname} (+150 pontos)`);
          }
          this.netEventTo(human, { type: 'sfx', name: 'revive' });
        }
      } else {
        human.reviveProgress = 0;
      }
    } else {
      human.reviveProgress = Math.max(0, human.reviveProgress - dt * 0.5);
    }
    // reparo de barricada
    if (input.repair) {
      let best: (typeof this.barricades)[number] | null = null;
      let bestDist = 4.2;
      for (const bar of this.barricades) {
        const dist = Math.hypot(
          bot.pos.x - bar.x, bot.pos.z - clamp(bot.pos.z, bar.z - 10, bar.z + 10));
        if (dist < bestDist) { bestDist = dist; best = bar; }
      }
      if (best && best.hp < best.maxHp) {
        const before = best.hp;
        best.hp = Math.min(best.maxHp, best.hp + 110 * dt);
        const frac = best.hp / best.maxHp;
        best.mesh.scale.y = 0.35 + 0.65 * frac;
        best.mesh.rotation.z = (1 - frac) * 0.05;
        if (!best.alive && best.hp >= 200) {
          best.alive = true;
          if (!this.arenaWalls.includes(best.aabb)) this.arenaWalls.push(best.aabb);
          this.toast(`🪵 Barricada ${best.side} reconstruída!`);
          this.netBroadcastEvent({
            type: 'toast', text: `🪵 Barricada ${best.side} reconstruída!`,
          });
        }
        human.repairAcc += dt;
        if (human.repairAcc >= 1 && best.hp > before) {
          human.repairAcc = 0;
          this.addHumanZombiePoints(human, ZOMBIE_REPAIR_POINTS);
          this.netEventTo(human, {
            type: 'toast',
            text: `🔨 Reparando barricada ${best.side} · +${ZOMBIE_REPAIR_POINTS} pontos`,
          });
        }
      }
    } else {
      human.repairAcc = 0;
    }
  }

  private humanFire(bot: Bot, firstPress: boolean): void {
    const human = bot.human!;
    if (!bot.alive || bot.downed || human.fireCd > 0
      || human.reloadLeft > 0 || human.healLeft > 0 || (human.drawLeft ?? 0) > 0) return;
    if (this.gameMode === 'cs' && this.csPhase !== 'fight') return;
    const slot = human.slots[human.activeSlot];
    const yaw = human.input.yaw;
    const headH = human.stance === 'prone' ? 0.55 : human.stance === 'crouch' ? 1.2 : 1.62;
    const origin = bot.pos.clone().add(new THREE.Vector3(0, headH, 0));
    let dir = new THREE.Vector3(
      -Math.sin(yaw) * Math.cos(human.pitch),
      -Math.sin(human.pitch),
      -Math.cos(yaw) * Math.cos(human.pitch),
    ).normalize();
    // v42: converge pro centro da tela do convidado (câmera atrás do
    // ombro direito dele), sem sair paralelo ao lado da mira.
    {
      const camDist = human.scoped ? 2.55 : 5.9;
      const shoulderK = human.scoped ? 0.42 : 0.78;
      const camApprox = origin.clone().add(new THREE.Vector3(
        Math.sin(yaw) * Math.cos(human.pitch) * camDist + Math.cos(yaw) * shoulderK,
        Math.sin(human.pitch) * camDist,
        Math.cos(yaw) * Math.cos(human.pitch) * camDist - Math.sin(yaw) * shoulderK));
      const converge = camApprox.addScaledVector(dir, 45);
      dir = converge.sub(origin).normalize();
    }

    if (!slot) {
      // soco
      human.fireCd = 0.45;
      for (const other of this.bots) {
        if (other === bot || !other.alive || other.team === bot.team) continue;
        const chest = other.pos.clone().add(new THREE.Vector3(0, 1.1, 0));
        if (origin.distanceTo(chest) < 2.6
          && angleBetween(dir as Vec3Like, chest.clone().sub(origin) as Vec3Like) < 0.7) {
          this.damageBot(other, 14, false, false, bot.name, bot);
          break;
        }
      }
      if (bot.team === 'enemy' && this.hp > 0
        && origin.distanceTo(this.playerPos.clone().add(new THREE.Vector3(0, 1.1, 0))) < 2.6) {
        this.damagePlayer(14, bot.name, bot.pos, bot);
      }
      return;
    }
    const def = WEAPONS[slot.id];
    if (!def.auto && !firstPress) return;
    if (slot.ammo <= 0) {
      human.fireCd = 0.3;
      this.humanAction(bot, 'reload');
      return;
    }
    slot.ammo -= 1;
    human.fireCd += def.fireInterval;
    bot.kickAt = this.time;
    bot.kickStrength = Math.max(0.45, Math.min(1.7, def.recoil / 0.011));
    this.flashWeapon(bot.weaponMesh, bot.kickStrength);
    this.spawnShell(bot.weaponMesh, bot.yaw);
    this.recentShots.push({ x: bot.pos.x, z: bot.pos.z, t: this.time, enemy: bot.team === 'enemy' });
    {
      const d = bot.pos.distanceTo(this.playerPos);
      if (d < 190) {
        const toBot = bot.pos.clone().sub(this.playerPos);
        const pan = d > 0.1
          ? (toBot.x * Math.cos(this.yaw) - toBot.z * Math.sin(this.yaw)) / d : 0;
        const base = (slot.attachments ?? []).includes('silencer') ? `${def.id}:sil` : def.id;
        this.host.sfx('shot', d < 3 ? base : `${base}@${Math.round(d)}#${pan.toFixed(2)}`);
      }
    }

    // mira que gruda do convidado (ajuste dele, limitado pelo anfitrião)
    const assist = clamp(human.input.aimAssist, 0, 100);
    if (assist > 0) {
      const cone = Math.max(aimAssistCone(assist), 0.001);
      let bestAngle = cone * 1.7;
      let aimPoint: THREE.Vector3 | null = null;
      const consider = (chest: THREE.Vector3, head: THREE.Vector3): void => {
        const to = chest.clone().sub(origin);
        const dist = to.length();
        if (dist > 240) return;
        const angle = angleBetween(dir as Vec3Like, to as Vec3Like);
        if (angle > bestAngle) return;
        if (this.segmentBlocked(origin, chest)) return;
        const headAngle = angleBetween(
          dir as Vec3Like, head.clone().sub(origin) as Vec3Like);
        bestAngle = angle;
        aimPoint = headAngle < angle * 0.75 ? head : chest;
      };
      for (const other of this.bots) {
        if (other === bot || !other.alive || other.team === bot.team
          || other.state === 'plane') continue;
        const bs = other.group.scale.x;
        const hh = this.botHitHeights(other);
        consider(
          other.pos.clone().add(new THREE.Vector3(0, hh.chest * bs, 0)),
          other.pos.clone().add(new THREE.Vector3(0, hh.head * bs, 0)));
      }
      if (bot.team === 'enemy' && this.hp > 0) {
        const ph = this.stance === 'prone' ? { chest: 0.34, head: 0.52 }
          : this.stance === 'crouch' ? { chest: 0.82, head: 1.18 }
          : { chest: 1.18, head: 1.68 };
        consider(
          this.playerPos.clone().add(new THREE.Vector3(0, ph.chest, 0)),
          this.playerPos.clone().add(new THREE.Vector3(0, ph.head, 0)));
      }
      if (aimPoint) {
        const assisted = applyAimAssist(
          dir as Vec3Like,
          (aimPoint as THREE.Vector3).clone().sub(origin) as Vec3Like,
          assist,
        );
        dir = new THREE.Vector3(assisted.dir.x, assisted.dir.y, assisted.dir.z);
      }
    }

    const spread = shotSpread(def, {
      scoped: human.scoped,
      scopeZoom: scopeZoom(slot.attachments ?? []),
      speedMps: Math.hypot(human.velX ?? 0, human.velZ ?? 0),
      stance: human.stance,
      airborne: !human.grounded,
      bloom: human.bloom ?? 0,
      attachmentSpreadMult: spreadMult(slot.attachments ?? [], human.scoped),
    });
    for (let pellet = 0; pellet < def.pellets; pellet++) {
      const pelletDir = dir.clone();
      if (spread > 0) {
        const up = Math.abs(pelletDir.y) > 0.9
          ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        const right = new THREE.Vector3().crossVectors(pelletDir, up).normalize();
        const trueUp = new THREE.Vector3().crossVectors(right, pelletDir).normalize();
        const ang = this.rng() * Math.PI * 2;
        const rad = Math.sqrt(this.rng()) * spread;
        pelletDir.addScaledVector(right, Math.cos(ang) * rad)
          .addScaledVector(trueUp, Math.sin(ang) * rad)
          .normalize();
      }
      this.humanFireRay(bot, origin, pelletDir, def);
    }
    human.bloom = bloomAfterShot(human.bloom ?? 0, def);
    if (slot.ammo === 0) this.humanAction(bot, 'reload');
  }

  private humanFireRay(
    bot: Bot, origin: THREE.Vector3, dir: THREE.Vector3, def: WeaponDef,
  ): void {
    const human = bot.human!;
    let bestDist = def.range;
    let hitBot: Bot | null = null;
    let hitPlayer = false;
    let headshot = false;
    for (const other of this.bots) {
      if (other === bot || !other.alive || other.team === bot.team
        || other.state === 'plane') continue;
      const bs = other.group.scale.x;
      const hh = this.botHitHeights(other);
      const headC = other.pos.clone().add(new THREE.Vector3(0, hh.head * bs, 0));
      const bodyC = other.pos.clone().add(new THREE.Vector3(0, hh.chest * bs, 0));
      const tHead = this.raySphere(origin, dir, headC, 0.3 * bs);
      const tBody = this.raySphere(origin, dir, bodyC, 0.52 * bs);
      const t = Math.min(tHead, tBody);
      if (t < bestDist) {
        bestDist = t;
        hitBot = other;
        hitPlayer = false;
        headshot = tHead <= tBody;
      }
    }
    if (bot.team === 'enemy' && this.hp > 0 && this.phase === 'ground') {
      const ph = this.stance === 'prone' ? { chest: 0.34, head: 0.52 }
        : this.stance === 'crouch' ? { chest: 0.82, head: 1.18 }
        : { chest: 1.18, head: 1.68 };
      const headC = this.playerPos.clone().add(new THREE.Vector3(0, ph.head, 0));
      const bodyC = this.playerPos.clone().add(new THREE.Vector3(0, ph.chest, 0));
      const tHead = this.raySphere(origin, dir, headC, 0.3);
      const tBody = this.raySphere(origin, dir, bodyC, 0.52);
      const t = Math.min(tHead, tBody);
      if (t < bestDist) {
        bestDist = t;
        hitBot = null;
        hitPlayer = true;
        headshot = tHead <= tBody;
      }
    }
    let hitWall: (typeof this.iceWalls)[number] | null = null;
    let iceDist = Infinity;
    for (const wall of this.iceWalls) {
      const t = this.rayAabb(origin, dir, wall.aabb);
      if (t > 0.3 && t < iceDist) { iceDist = t; hitWall = wall; }
    }
    const wallDist = Math.min(this.wallHitDistance(origin, dir, bestDist), iceDist);
    let terrainDist = Infinity;
    const steps = 40;
    for (let i = 1; i <= steps; i++) {
      const t = (bestDist * i) / steps;
      const p = origin.clone().addScaledVector(dir, t);
      if (p.y < getTerrainHeight(p.x, p.z)) { terrainDist = t; break; }
    }
    const endDist = Math.min(bestDist, wallDist, terrainDist);
    const end = origin.clone().addScaledVector(dir, endDist);
    this.tracer(this.botMuzzleWorld(bot), end, bot.team === 'ally' ? 0x4ade80 : 0xff8a5c);
    if (endDist < def.range) {
      this.spawnImpact(end, dir,
        (hitBot || hitPlayer) && bestDist <= wallDist && bestDist <= terrainDist ? 'flesh'
        : hitWall && iceDist <= terrainDist ? 'ice'
        : terrainDist <= wallDist ? 'ground' : 'wall');
    }

    if (hitWall && iceDist < bestDist && iceDist <= terrainDist) {
      this.damageIceWall(hitWall, damageAtDistance(def, iceDist));
      return;
    }
    if (bestDist > wallDist || bestDist > terrainDist) return;
    const dmg = damageAtDistance(def, bestDist) * (headshot ? def.headshotMult : 1);
    let killed = false;
    if (hitBot) {
      if (headshot && !hitBot.zombie) human.stats.headshots += 1;
      killed = this.damageBot(hitBot, dmg, false, headshot, bot.name, bot);
    } else if (hitPlayer) {
      if (headshot) human.stats.headshots += 1;
      const before = this.hp;
      this.damagePlayer(dmg, bot.name, bot.pos, bot, headshot);
      killed = before > 0 && this.hp <= 0;
    } else {
      return;
    }
    this.netEventTo(human, {
      type: 'hit', damage: Math.round(dmg), headshot, killed,
      wx: end.x, wy: end.y, wz: end.z,
    });
    this.netEventTo(human, { type: 'sfx', name: 'hit', headshot });
  }

  /* ----- snapshots de rede (anfitrião → convidado) ----- */

  takeNetTracers(): NetSnapshot['tracers'] {
    const out = this.netTracerQueue;
    this.netTracerQueue = [];
    return out;
  }

  private netEntityFor(
    id: string, name: string, team: 'ally' | 'enemy',
    pos: THREE.Vector3, yaw: number, pitch: number,
    hp: number, shield: number, alive: boolean, downed: boolean,
    weapon: string | null, weaponSkin: string,
    human: boolean, character: string, jacket: number,
    zombieKind: string | null, scale: number, stance: Stance,
    guestTeam: 'ally' | 'enemy',
    state: NetEntity['state'] = 'ground',
  ): NetEntity {
    const r1 = (v: number): number => Math.round(v * 10) / 10;
    return {
      id, name,
      team: zombieKind ? 'zombie' : team === guestTeam ? 'ally' : 'enemy',
      human, character, jacket,
      x: r1(pos.x), y: r1(pos.y), z: r1(pos.z),
      yaw: Math.round(yaw * 100) / 100, pitch: Math.round(pitch * 100) / 100,
      hp: Math.max(0, Math.round(hp)),
      maxHp: zombieKind ? Math.round(hp) : 200,
      shield: Math.max(0, Math.round(shield)),
      alive, downed, weapon, weaponSkin, zombieKind, scale, stance, state,
    };
  }

  netSnapshotFor(guestId: string, tracers: NetSnapshot['tracers'] = []): NetSnapshot | null {
    const guestBot = this.humanBot(guestId);
    if (!guestBot?.human) return null;
    const human = guestBot.human;
    const guestTeam = guestBot.team;
    const entities: NetEntity[] = [];
    // anfitrião
    const hostSlot = this.slots[this.activeSlot];
    entities.push(this.netEntityFor(
      'host', this.nickname, 'ally', this.playerPos, this.facing, this.pitch,
      this.hp, this.shield, this.hp > 0 || this.playerDowned, this.playerDowned,
      hostSlot?.id ?? null,
      hostSlot ? (this.weaponSkins[hostSlot.id] ?? 'padrao') : 'padrao',
      true, this.character.id, 0, null, 1, this.stance, guestTeam,
      this.phase === 'prep' || this.phase === 'plane' ? 'plane'
        : this.phase === 'falling' ? 'falling'
          : this.phase === 'chute' ? 'chute' : 'ground'));
    entities[0].helmet = this.helmetLevel;
    entities[0].vest = this.vestLevel;
    entities[0].outfit = this.mainOutfitEquipped ? 'principal' : 'base';
    for (const bot of this.bots) {
      if (bot.zombie && !bot.alive) continue; // pool de infectados mortos
      if (bot.training) continue;
      const slot = bot.human ? bot.human.slots[bot.human.activeSlot] : null;
      const entity = this.netEntityFor(
        bot.netId ?? bot.name, bot.name, bot.team, bot.pos, bot.yaw,
        bot.human ? bot.human.pitch : 0,
        bot.hp, bot.shield, bot.alive, Boolean(bot.downed),
        bot.weapon?.id ?? null,
        slot ? (bot.human!.weaponSkins[slot.id] ?? 'padrao') : bot.weaponSkin,
        Boolean(bot.human), bot.netCharacter ?? 'nina',
        bot.human?.jacket ?? 0,
        bot.zombie ?? null, bot.group.scale.x,
        bot.human?.stance ?? 'stand', guestTeam, bot.state);
      entity.outfit = bot.human?.outfit ?? bot.outfitId ?? 'principal';
      entity.backpack = bot.human?.backpack ?? bot.backpackId ?? 'padrao';
      entity.helmet = bot.human?.helmetLevel ?? bot.helmetLevel ?? 0;
      entity.vest = bot.human?.vestLevel ?? bot.vestLevel ?? 0;
      if (bot.zombie) entity.maxHp = Math.round(bot.zombieMaxHp ?? bot.hp);
      entities.push(entity);
    }
    const events = human.events;
    human.events = [];
    return {
      t: this.time,
      entities,
      self: this.netPersonalFor(guestBot),
      cs: this.gameMode === 'cs' ? this.netCsStateFor(guestBot) : null,
      zombie: this.gameMode === 'zombies' ? this.netZombieStateFor(guestBot) : null,
      iceWalls: this.iceWalls.map((w) => ({
        id: w.id, x: w.pos.x, y: w.pos.y, z: w.pos.z, yaw: w.yaw,
        hp: Math.round(w.hp),
      })),
      projectiles: [
        ...this.projectiles.map((pr) => ({
          x: pr.pos.x, y: pr.pos.y, z: pr.pos.z, acid: false,
        })),
        ...this.acidProjectiles.map((pr) => ({
          x: pr.pos.x, y: pr.pos.y, z: pr.pos.z, acid: true,
        })),
      ],
      tracers,
      events,
      hostPaused: this.paused,
      ended: this.netEnded,
      br: this.gameMode === 'br' ? {
        phase: this.phase,
        plane: {
          x: Math.round(this.planePos.x), y: Math.round(this.planePos.y),
          z: Math.round(this.planePos.z),
          yaw: Math.atan2(this.planeDir.x, this.planeDir.z),
        },
        zone: {
          x: Math.round(this.zone.x), z: Math.round(this.zone.z),
          radius: Math.round(this.zone.radius),
          tx: Math.round(this.zone.tx), tz: Math.round(this.zone.tz),
          tradius: Math.round(this.zone.tradius),
          timer: Math.max(0, Math.round(this.zone.timer)),
          active: this.zone.active, shrinking: this.zone.shrinking,
        },
        alive: this.aliveCount(),
        prepLeft: Math.max(0, Math.round(this.prepLeft * 10) / 10),
        ready: this.readyCount(),
        onboard: this.planeInfo()?.onboard ?? 0,
        jumped: this.planeInfo()?.jumped ?? 0,
        route: Math.round(clamp(this.planeT, 0, 1) * 1000) / 1000,
        lootTaken: this.loot.flatMap((l, i) => (l.taken ? [i] : [])),
        // Só veículos alterados trafegam (ocupado/destruído/danificado/
        // saiu do spawn): o resto o convidado já tem igual no aparelho.
        // Sem isso o snapshot passava do limite e era descartado.
        vehicles: this.vehicles.filter((v) => v.occupied || v.destroyed
          || v.hp < v.maxHp || v.rotorSpeed > 0.01
          || Math.hypot(v.x - v.def.x, v.z - v.def.z) > 0.5).map((v) => ({
          id: v.def.id, x: Math.round(v.x * 10) / 10, y: Math.round(v.y * 10) / 10,
          z: Math.round(v.z * 10) / 10, yaw: Math.round(v.yaw * 100) / 100,
          hp: Math.max(0, Math.round(v.hp)), destroyed: v.destroyed,
          occupied: v.occupied, speed: Math.round(v.speed * 10) / 10,
          pitch: Math.round(v.pitch * 100) / 100, roll: Math.round(v.roll * 100) / 100,
          rotorAngle: Math.round(v.rotorAngle * 100) / 100,
          rotorSpeed: Math.round(v.rotorSpeed * 100) / 100,
        })),
        airdrop: this.airdrop?.spawned ? {
          x: Math.round(this.airdrop.pos.x), y: Math.round(this.airdrop.pos.y),
          z: Math.round(this.airdrop.pos.z), landed: this.airdrop.landed,
        } : null,
      } : null,
    };
  }

  private humanPrompt(bot: Bot): string | null {
    let best: LootItem | null = null;
    let bestDist = 3.6;
    for (const item of this.loot) {
      if (item.taken) continue;
      const d = item.pos.distanceTo(bot.pos);
      if (d < bestDist && Math.abs(item.pos.y - bot.pos.y) < 2.6) {
        best = item; bestDist = d;
      }
    }
    if (bot.human?.driving) {
      return (bot.human.driving.def.kind === 'helicopter' || bot.human.driving.def.kind === 'fighter')
        && !canExitHelicopter(bot.human.driving, this.colliders())
        ? '🪂 Pular de paraquedas'
        : `🚪 Sair do ${bot.human.driving.def.name}`;
    }
    if (best) return this.lootLabel(best);
    const nearVeh = findNearbyVehicle(bot.pos.x, bot.pos.y, bot.pos.z, 4.4,
      this.vehicles.filter((v) => !v.occupied));
    if (nearVeh) {
      const icon = nearVeh.vehicle.def.kind === 'fighter' ? '✈️' : nearVeh.vehicle.def.kind === 'helicopter' ? '🚁'
        : nearVeh.vehicle.def.kind === 'boat' ? '🚤' : nearVeh.vehicle.def.kind === 'moto' ? '🏍️' : '🚗';
      const verb = (nearVeh.vehicle.def.kind === 'helicopter' || nearVeh.vehicle.def.kind === 'fighter') ? 'Pilotar' : 'Entrar';
      return `${icon} ${verb}: ${nearVeh.vehicle.def.name}`;
    }
    if (bot.human?.launcherAimPadId) return '🚀 LANÇAR';
    if (findNearbyLaunchPad(bot.pos.x, bot.pos.y, bot.pos.z, 4.6)) {
      return '🚀 Subir no lançador e apontar';
    }
    if (findNearbyZipline(bot.pos.x, bot.pos.y, bot.pos.z, 5.2)) return '🛝 Usar tirolesa';
    return null;
  }

  private netPersonalFor(bot: Bot): Record<string, unknown> {
    const human = bot.human!;
    human.slots = normalizeWeaponSlots(human.slots);
    const ability = human.character.activeAbility;
    const revealed = human.pulseLeft > 0 && ability
      ? this.bots
          .filter((b) => b.alive && b.team !== bot.team
            && b.pos.distanceTo(bot.pos) <= ability.radius)
          .map((b) => ({
            x: b.pos.x, z: b.pos.z, name: b.name,
            hp: Math.max(0, Math.round(b.hp)),
          }))
      : [];
    return {
      hp: Math.max(0, Math.round(bot.hp)),
      shield: Math.max(0, Math.round(bot.shield)),
      helmetLevel: human.helmetLevel,
      vestLevel: human.vestLevel,
      medkits: human.medkits,
      grenades: human.grenades,
      walls: human.wallItems,
      launcherAim: Boolean(human.launcherAimPadId),
      launcherPadId: human.launcherAimPadId ?? null,
      slots: human.slots.map((s) => (s
        ? { id: s.id, ammo: s.ammo, reserve: s.reserve, attachments: [...s.attachments] }
        : null)),
      activeSlot: human.activeSlot,
      reloading: human.reloadLeft > 0,
      healing: human.healLeft > 0,
      kills: human.kills,
      abilityCd: Math.ceil(human.abilityCd),
      abilityActive: Math.ceil(human.pulseLeft),
      revealed,
      downed: Boolean(bot.downed),
      downTimer: Math.max(0, bot.downTimer ?? 0),
      coins: human.coinsCollected,
      wallRechargeLeft: human.wallItems >= WALL_MAX_CARRIED
        ? 0 : Math.max(0, Math.ceil(WALL_RECHARGE_SECONDS - human.wallRechargeT)),
      prompt: this.gameMode === 'br' && bot.state === 'ground' ? this.humanPrompt(bot) : null,
      driving: (human.driving ?? human.passengerVehicle) ? {
        name: (human.driving ?? human.passengerVehicle)!.def.name,
        kind: (human.driving ?? human.passengerVehicle)!.def.kind,
        seat: human.driving ? 0 : (human.passengerSeat ?? 1),
        passenger: !human.driving,
        speedKmh: Math.round(Math.abs((human.driving ?? human.passengerVehicle)!.speed) * 3.6),
        hp: Math.max(0, Math.round((human.driving ?? human.passengerVehicle)!.hp)),
        maxHp: (human.driving ?? human.passengerVehicle)!.maxHp,
        altitude: 0, rotor: 0, airborne: false,
      } : null,
      state: bot.state,
    };
  }

  private netCsStateFor(bot: Bot): MatchSnapshot['cs'] {
    const human = bot.human!;
    const ally = bot.team === 'ally';
    return {
      round: this.csRound,
      scoreUs: ally ? this.csScoreUs : this.csScoreThem,
      scoreThem: ally ? this.csScoreThem : this.csScoreUs,
      phase: this.csPhase,
      timer: Math.max(0, this.csTimer),
      coins: bot.csCoins,
      deaths: bot.csDeaths,
      aliveUs: ally ? this.csAlive('us') : this.csAlive('them'),
      barrierActive: this.csBarrierActive,
      aliveThem: ally ? this.csAlive('them') : this.csAlive('us'),
      vest: human.csVest,
      ownedAttachments: human.slots.flatMap((sl) => sl?.attachments ?? []),
      mapId: this.csMap.id, mapName: this.csMap.name,
    };
  }

  private netZombieStateFor(bot: Bot): MatchSnapshot['zombie'] {
    const human = bot.human!;
    const base = this.zombieSnapshot();
    const station = this.zStations.find((st) =>
      Math.hypot(bot.pos.x - st.x, bot.pos.z - st.z) < 4.6);
    let nearBarricade: string | null = null;
    let bestDist = 4.2;
    for (const bar of this.barricades) {
      const dist = Math.hypot(
        bot.pos.x - bar.x, bot.pos.z - clamp(bot.pos.z, bar.z - 10, bar.z + 10));
      if (dist < bestDist && bar.hp < bar.maxHp) {
        bestDist = dist;
        nearBarricade = bar.side;
      }
    }
    let reviveTarget: string | null = null;
    let reviveDist = 3.6;
    for (const other of this.bots) {
      if (other === bot || other.team !== 'ally' || !other.alive || !other.downed) continue;
      const dist = other.pos.distanceTo(bot.pos);
      if (dist < reviveDist) { reviveDist = dist; reviveTarget = other.name; }
    }
    if (this.playerDowned && this.playerPos.distanceTo(bot.pos) < reviveDist) {
      reviveTarget = this.nickname;
    }
    return {
      ...base,
      points: human.zPoints,
      pointsEarned: human.pointsEarned,
      playerDowned: Boolean(bot.downed),
      downTimer: Math.max(0, bot.downTimer ?? 0),
      reviveProgress: human.reviveProgress,
      reviveTarget,
      nearStation: station?.id ?? null,
      nearBarricade,
    };
  }

  private buildNetCsResults(quit: boolean, mvpName: string, mvpKills: number): void {
    for (const bot of this.bots) {
      if (!bot.human) continue;
      const human = bot.human;
      const ally = bot.team === 'ally';
      const won = !quit && (ally
        ? this.csScoreUs > this.csScoreThem
        : this.csScoreThem > this.csScoreUs);
      const stats: MatchStats = {
        ...human.stats,
        csMatches: 1,
        csWins: won ? 1 : 0,
        csRoundsWon: human.csRoundsWon,
        onlineMatches: 1,
        onlineWins: won ? 1 : 0,
      };
      const result: CsResult = {
        won, quit,
        scoreUs: ally ? this.csScoreUs : this.csScoreThem,
        scoreThem: ally ? this.csScoreThem : this.csScoreUs,
        kills: human.kills,
        deaths: bot.csDeaths,
        mvpName, mvpKills,
        stats,
      };
      this.netEndResults.set(human.id, result);
    }
  }

  private buildNetZombieResults(won: boolean, quit: boolean): void {
    for (const bot of this.bots) {
      if (!bot.human) continue;
      const human = bot.human;
      const stats: MatchStats = {
        ...human.stats,
        zombieMatches: 1,
        zombieWins: won ? 1 : 0,
        zombieWaves: this.zWavesCleared,
        zombieKills: human.kills,
        zombieRevives: human.revives,
        onlineMatches: 1,
        onlineWins: won ? 1 : 0,
      };
      const result: ZombieResult = {
        won, quit, endless: this.zEndless, difficulty: this.zombieDifficulty,
        waveReached: Math.max(this.zWave, this.zWavesCleared),
        wavesCleared: this.zWavesCleared,
        kills: human.kills,
        headshots: human.stats.headshots,
        revives: human.revives,
        downs: human.downs,
        pointsEarned: human.pointsEarned,
        stats,
      };
      this.netEndResults.set(human.id, result);
    }
  }

  /* ----- convidado: espelho da partida do anfitrião ----- */

  private setupMirror(): void {
    for (const bot of this.bots) bot.group.removeFromParent();
    this.bots = [];
    this.hp = 200;
    this.shield = this.character.startShield;
    if (this.gameMode === 'br') {
      // Convidado começa no avião e cai com a Mini Uzi (20 + 100 = 120),
      // 1 parede de gel.
      this.phase = 'prep';
      this.mirrorBrPhase = 'prep';
      this.slots = [null, null, startingWeaponSlot()];
      this.activeSlot = SIDEARM_SLOT;
      this.medkits = 0;
      this.grenades = 0;
      this.wallItems = WALL_START;
      this.seatCabinPassengers();
    } else if (this.gameMode === 'cs') {
      this.phase = 'ground';
      this.slots = [
        null, null,
        { id: 'pistola', ammo: WEAPONS.pistola.magazine, reserve: 999, attachments: [] },
      ];
      this.activeSlot = SIDEARM_SLOT;
      this.playerPos.copy(this.csSpawnPos('us', 1));
      this.facing = csFacingYaw(this.csMap, 'us');
      this.yaw = this.facing - Math.PI;
    } else {
      this.phase = 'ground';
      this.slots = [
        null, null,
        { id: 'pistola', ammo: WEAPONS.pistola.magazine, reserve: 120, attachments: [] },
      ];
      this.activeSlot = SIDEARM_SLOT;
      this.medkits = 1;
      this.grenades = 1;
      this.wallItems = 1;
      this.playerPos.set(-148, Math.max(this.host.supportHeight(-148, 30, 176), 0.15), 176);
      this.facing = -Math.PI / 2;
      this.yaw = Math.PI / 2;
    }
    this.pitch = 0.22;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.refreshPlayerWeapon();
  }

  private netSeq = 0;
  /** Convidado: entrada atual + ações/compras pendentes para enviar ao anfitrião. */
  drainNetInput(aimAssist: number): {
    input: RemoteInput; buys: string[];
  } {
    this.netSeq += 1;
    const input: RemoteInput = {
      seq: this.netSeq,
      moveX: this.moveX, moveY: this.moveY,
      yaw: this.yaw, pitch: this.pitch,
      firing: this.firing, sprint: this.sprint, autoSprint: this.autoSprint, scoped: this.scoped,
      revive: this.reviveHeld, repair: this.repairHeld, heliVert: this.heliVert,
      aimAssist,
      actions: this.pendingActions.splice(0, this.pendingActions.length),
    };
    const buys = this.pendingBuys.splice(0, this.pendingBuys.length);
    return { input, buys };
  }

  /** Convidado aplica o snapshot do anfitrião; devolve eventos para a tela. */
  applyNetSnapshot(snap: NetSnapshot): Array<Record<string, unknown>> {
    this.mirrorState = snap;
    const seen = new Set<string>();
    for (const entity of snap.entities) {
      if (entity.id === this.netSelfId) {
        // reconciliação: previsão local + correção suave para o anfitrião
        const target = new THREE.Vector3(entity.x, entity.y, entity.z);
        const err = target.distanceTo(this.playerPos);
        if (err > 3.5) this.playerPos.copy(target);
        else this.playerPos.lerp(target, 0.35);
        // v46: anfitrião confirma lançador; snapshot velho não desfaz
        // a montagem otimista recém-feita pelo convidado.
        const selfState = snap.self as Record<string, unknown>;
        if (selfState.launcherAim === true
          && typeof selfState.launcherPadId === 'string'
          && !this.launcherAimPad) {
          const pad = LAUNCH_PADS.find((l) => l.id === selfState.launcherPadId);
          if (pad) {
            this.launcherAimPad = pad;
            this.launcherAimSince = this.time;
            this.playerPos.set(pad.x, pad.y + 1.18, pad.z);
          }
        } else if (selfState.launcherAim === false && this.launcherAimPad
          && this.time - this.launcherAimSince > 1.2) {
          this.clearLauncherAimVisuals();
          this.launcherAimPad = null;
        }
        continue;
      }
      seen.add(entity.id);
      const bot = this.ensureMirrorBot(entity);
      bot.name = entity.name;
      bot.team = entity.team === 'ally' ? 'ally' : 'enemy';
      bot.hp = entity.hp;
      bot.shield = entity.shield;
      if ((bot.helmetLevel ?? 0) !== (entity.helmet ?? 0)) {
        bot.helmetLevel = entity.helmet ?? 0;
        bot.figure?.setHelmet(bot.helmetLevel);
      }
      if ((bot.vestLevel ?? 0) !== (entity.vest ?? 0)) {
        bot.vestLevel = entity.vest ?? 0;
        bot.figure?.setVest(bot.vestLevel);
      }
      if (entity.backpack && bot.backpackId !== entity.backpack) {
        bot.backpackId = entity.backpack;
        bot.figure?.setBackpack(backpackById(entity.backpack));
      }
      bot.alive = entity.alive;
      bot.downed = entity.downed;
      bot.netTarget = { x: entity.x, y: entity.y, z: entity.z, yaw: entity.yaw };
      bot.netStance = entity.stance ?? 'stand';
      if (!bot.netTarget || bot.pos.lengthSq() === 0) {
        bot.pos.set(entity.x, entity.y, entity.z);
      }
      const weaponKey = `${entity.weapon ?? ''}:${entity.weaponSkin}`;
      if (bot.netWeaponKey !== weaponKey) {
        bot.netWeaponKey = weaponKey;
        bot.weapon = entity.weapon ? WEAPONS[entity.weapon as WeaponId] : null;
        bot.weaponMesh.clear();
        if (bot.weapon) {
          bot.weaponMesh.add(buildWeaponMesh(bot.weapon, entity.weaponSkin));
        }
      }
      bot.state = entity.state ?? 'ground';
      bot.group.visible = entity.state !== 'plane' || this.mirrorBrPhase === 'prep';
      if (entity.state === 'chute' && bot.chuteRig) {
        bot.chuteOpen = chuteOpenStep(bot.chuteOpen ?? 0, 0.1);
        bot.chuteRig.update(this.time, bot.chuteOpen, 0);
      }
      bot.chute.visible = entity.state === 'chute';
      if (bot.nameSprite) {
        bot.nameSprite.visible = entity.alive && entity.state === 'ground';
        this.drawNameSprite(bot, bot.nameSprite);
      }
    }
    // entidades que sumiram (infectados mortos etc.)
    for (let i = this.bots.length - 1; i >= 0; i--) {
      const bot = this.bots[i];
      if (bot.netId && !seen.has(bot.netId)) {
        bot.group.removeFromParent();
        this.bots.splice(i, 1);
      }
    }
    // estado pessoal
    const self = snap.self;
    this.hp = Number(self.hp ?? this.hp);
    this.shield = Number(self.shield ?? this.shield);
    this.helmetLevel = Number(self.helmetLevel ?? this.helmetLevel);
    this.host.hero.setHelmet(this.helmetLevel);
    this.vestLevel = Number(self.vestLevel ?? this.vestLevel);
    this.host.hero.setVest(this.vestLevel);
    this.medkits = Number(self.medkits ?? this.medkits);
    this.grenades = Number(self.grenades ?? this.grenades);
    this.wallItems = Number(self.walls ?? this.wallItems);
    this.kills = Number(self.kills ?? this.kills);
    this.playerDowned = Boolean(self.downed);
    this.playerDownTimer = Number(self.downTimer ?? 0);
    const slotsRaw = Array.isArray(self.slots) ? self.slots : [];
    const parsedSlots: Array<WeaponSlot | null> = [0, 1, 2].map((i) => {
      const raw = slotsRaw[i] as Record<string, unknown> | null;
      if (!raw || typeof raw.id !== 'string' || !(raw.id in WEAPONS)) return null;
      return {
        id: raw.id as WeaponId,
        ammo: Number(raw.ammo ?? 0),
        reserve: Number(raw.reserve ?? 0),
        attachments: Array.isArray(raw.attachments)
          ? (raw.attachments as AttachmentId[]) : [],
      };
    });
    const newSlots = normalizeWeaponSlots(parsedSlots);
    const slotKey = JSON.stringify(newSlots.map((s) => (s ? `${s.id}:${s.attachments.join(',')}` : null)))
      + String(self.activeSlot);
    const prevKey = JSON.stringify(this.slots.map((s) => (s ? `${s.id}:${s.attachments.join(',')}` : null)))
      + String(this.activeSlot);
    this.slots = newSlots;
    this.activeSlot = Math.max(0, Math.min(MELEE_SLOT, Number(self.activeSlot ?? SIDEARM_SLOT)));
    if (this.activeSlot !== MELEE_SLOT && !this.slots[this.activeSlot]) {
      const first = this.slots.findIndex((sl) => sl !== null);
      this.activeSlot = first >= 0 ? first : MELEE_SLOT;
    }
    if (slotKey !== prevKey) this.refreshPlayerWeapon();
    // paredes de gelo espelhadas
    const wallSeen = new Set<number>();
    for (const wall of snap.iceWalls) {
      wallSeen.add(wall.id);
      let group = this.mirrorWalls.get(wall.id);
      if (!group) {
        group = new THREE.Group();
        const ice = new THREE.Mesh(
          new THREE.BoxGeometry(3.4, 2.25, 0.35),
          new THREE.MeshStandardMaterial({
            color: 0x7dd3fc, roughness: 0.15, metalness: 0.1,
            transparent: true, opacity: 0.82,
            emissive: 0x0369a1, emissiveIntensity: 0.35,
          }),
        );
        ice.position.y = 1.12;
        ice.castShadow = true;
        group.add(ice);
        group.position.set(wall.x, wall.y, wall.z);
        group.rotation.y = wall.yaw;
        this.root.add(group);
        this.mirrorWalls.set(wall.id, group);
      }
    }
    for (const [id, group] of [...this.mirrorWalls]) {
      if (!wallSeen.has(id)) {
        group.removeFromParent();
        this.mirrorWalls.delete(id);
      }
    }
    // projéteis espelhados (granadas/ácido)
    while (this.mirrorProjectiles.length < snap.projectiles.length) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.5 }),
      );
      this.root.add(mesh);
      this.mirrorProjectiles.push(mesh);
    }
    this.mirrorProjectiles.forEach((mesh, i) => {
      const pr = snap.projectiles[i];
      mesh.visible = Boolean(pr);
      if (pr) {
        mesh.position.set(pr.x, pr.y, pr.z);
        mesh.scale.setScalar(pr.acid ? 1.5 : 1);
        (mesh.material as THREE.MeshStandardMaterial).color.set(
          pr.acid ? 0xa3e635 : 0x365314);
      }
    });
    // traçadores
    for (const tr of snap.tracers) {
      this.tracer(
        new THREE.Vector3(tr.fx, tr.fy, tr.fz),
        new THREE.Vector3(tr.tx, tr.ty, tr.tz),
        tr.color);
    }
    // Parte 13: estado do BR (zona/avião/loot/veículos/caixa especial)
    if (snap.br) {
      const selfState = typeof self.state === 'string' ? self.state : null;
      if (selfState === 'plane' || selfState === 'falling'
        || selfState === 'chute' || selfState === 'ground') {
        // não volta para o avião depois de pular localmente
        if (!(this.mirrorBrPhase !== 'plane' && selfState === 'plane')
          && !(this.mirrorBrPhase === 'chute' && selfState === 'falling')) {
          this.mirrorBrPhase = selfState;
          this.phase = selfState;
        }
      }
      this.planePos.set(snap.br.plane.x, snap.br.plane.y, snap.br.plane.z);
      this.plane.position.copy(this.planePos);
      this.plane.rotation.y = snap.br.plane.yaw;
      this.prepLeft = snap.br.prepLeft ?? this.prepLeft;
      if (snap.br.phase === 'prep') {
        this.mirrorBrPhase = 'prep';
        this.phase = 'prep';
        this.cabin.group.visible = true;
        this.cabin.group.position.set(this.planePos.x, this.planePos.y - 1.6, this.planePos.z);
        this.cabin.group.rotation.y = snap.br.plane.yaw;
        this.plane.visible = false;
        this.seatMirrorCabin();
      } else {
        if (this.mirrorBrPhase === 'prep' && snap.br.phase === 'plane') {
          this.host.sfx('plane-engine', true);
          this.banner('✈️ O avião decolou!', 'Arraste para olhar ao redor · toque em PULAR');
        }
        this.cabin.group.visible = false;
        this.plane.visible = snap.br.phase !== 'ground' && snap.br.phase !== 'ended';
        if (snap.br.phase === 'plane') {
          this.mirrorBrPhase = 'plane';
          this.phase = 'plane';
          for (const b of this.bots) if (b.state === 'plane') b.group.visible = false;
        }
      }
      const z = snap.br.zone;
      this.zone.x = z.x; this.zone.z = z.z; this.zone.radius = z.radius;
      this.zone.tx = z.tx; this.zone.tz = z.tz; this.zone.tradius = z.tradius;
      this.zone.timer = z.timer; this.zone.active = z.active;
      this.zone.shrinking = z.shrinking;
      this.zoneWall.visible = z.active;
      this.zoneRing.visible = z.active;
      this.zoneWall.position.set(z.x, 75, z.z);
      this.zoneWall.scale.set(Math.max(1, z.radius), 1, Math.max(1, z.radius));
      this.zoneRing.position.set(z.tx, Math.max(1.2, getTerrainHeight(z.tx, z.tz) + 1), z.tz);
      this.zoneRing.scale.set(Math.max(1, z.tradius), Math.max(1, z.tradius), 1);
      for (const idx of snap.br.lootTaken) {
        const item = this.loot[idx];
        if (item && !item.taken) { item.taken = true; item.group.visible = false; }
      }
      for (const vs of snap.br.vehicles) {
        const v = this.vehicles.find((veh) => veh.def.id === vs.id);
        if (!v) continue;
        v.x = vs.x; v.y = vs.y; v.z = vs.z; v.yaw = vs.yaw;
        v.hp = vs.hp; v.destroyed = vs.destroyed;
        v.occupied = Boolean(vs.occupied); v.speed = Number(vs.speed ?? 0);
        v.pitch = Number(vs.pitch ?? 0); v.roll = Number(vs.roll ?? 0);
        v.rotorAngle = Number(vs.rotorAngle ?? v.rotorAngle);
        v.rotorSpeed = Number(vs.rotorSpeed ?? 0);
        this.host.vehicleVisuals?.()?.updateVisual(v);
        if (vs.destroyed) this.host.vehicleVisuals?.()?.setDestroyed(vs.id, true);
      }
      if (snap.br.airdrop && this.airdrop) {
        this.airdrop.spawned = true;
        this.airdrop.landed = snap.br.airdrop.landed;
        this.airdrop.pos.set(snap.br.airdrop.x, snap.br.airdrop.y, snap.br.airdrop.z);
        this.airdrop.group.position.copy(this.airdrop.pos);
        this.airdrop.group.visible = true;
        this.airdrop.chute.visible = !snap.br.airdrop.landed;
      }
      this.updateLootVisuals(0, this.time);
    }
    // barricadas
    if (snap.zombie) {
      for (const barState of snap.zombie.barricades) {
        const bar = this.barricades.find((b) => b.side === barState.side);
        if (!bar) continue;
        bar.hp = barState.hp;
        bar.alive = barState.alive;
        const frac = barState.maxHp > 0 ? barState.hp / barState.maxHp : 0;
        bar.mesh.scale.y = barState.alive ? 0.35 + 0.65 * frac : 0.22;
        if (barState.alive && !this.arenaWalls.includes(bar.aabb)) {
          this.arenaWalls.push(bar.aabb);
        }
        if (!barState.alive) {
          this.arenaWalls = this.arenaWalls.filter((w) => w !== bar.aabb);
        }
      }
    }
    if (snap.ended) this.mirrorEnded = true;
    this.emitSnapshot();
    return snap.events ?? [];
  }

  private seatMirrorCabin(): void {
    const seats = this.cabin.seats;
    this.bots.forEach((bot, i) => {
      const seat = seats[i];
      if (seat) bot.pos.copy(this.cabinLocal(seat.x, 0.28, seat.z));
      else {
        const k = i - seats.length;
        bot.pos.copy(this.cabinLocal(k % 2 === 0 ? -0.55 : 0.55, 0, -4 - Math.floor(k / 2) * 1.35));
      }
      bot.yaw = this.plane.rotation.y;
      bot.group.position.copy(bot.pos);
      bot.group.rotation.set(0, bot.yaw, 0);
      bot.group.visible = true;
    });
    this.playerPos.copy(this.cabinLocal(0, 0, 6.2));
    this.facing = this.plane.rotation.y;
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.host.hero.group.visible = true;
    this.playerWeapon.visible = false;
  }

  private ensureMirrorBot(entity: NetEntity): Bot {
    let bot = this.bots.find((b) => b.netId === entity.id);
    const kindChanged = bot && (bot.zombie ?? null) !== entity.zombieKind;
    if (bot && kindChanged) {
      bot.group.removeFromParent();
      this.bots = this.bots.filter((b) => b !== bot);
      bot = undefined;
    }
    if (bot) return bot;
    const isZombie = Boolean(entity.zombieKind);
    const fig = isZombie
      ? this.buildZombieFigure(entity.zombieKind as ZombieKind)
      : this.buildBotFigure(entity.team === 'ally' ? 1 : 0);
    const chuteRig = buildRealParachute(0x94a3b8, false);
    const chute = chuteRig.group;
    chute.visible = false;
    fig.group.add(chute);
    fig.group.position.set(entity.x, entity.y, entity.z);
    this.root.add(fig.group);
    bot = {
      name: entity.name,
      team: entity.team === 'ally' ? 'ally' : 'enemy',
      pos: new THREE.Vector3(entity.x, entity.y, entity.z),
      yaw: entity.yaw, hp: entity.hp, shield: entity.shield,
      alive: entity.alive, state: 'ground',
      target: new THREE.Vector3(entity.x, 0, entity.z),
      weapon: null, skill: 1,
      ...fig, chute, nameSprite: null,
      jumpAt: 0, landTime: -30, think: 0, fireCd: 0, burst: 0, reaction: 0,
      strafeDir: 1, strafeTimer: 0,
      zonePoint: new THREE.Vector3(entity.x, 0, entity.z),
      combatBot: null, combatPlayer: false,
      healTimer: 0, vy: 0, grenades: 0, grenadeCd: 0,
      csCoins: 0, csKills: 0, csDeaths: 0, csShield: 0, walls: 0, wallCd: 0,
      csWaypoint: new THREE.Vector3(entity.x, 0, entity.z),
      weaponSkin: entity.weaponSkin, hasPulse: false, pulseCd: 999,
      netId: entity.id, netCharacter: entity.character,
      netOutfit: entity.outfit, netBackpack: entity.backpack,
      gender: characterById(entity.character).gender,
      outfitId: entity.outfit ?? 'principal', backpackId: entity.backpack ?? 'padrao',
      zombie: (entity.zombieKind as ZombieKind | null) ?? undefined,
      zombieMaxHp: entity.maxHp,
      downed: entity.downed,
    };
    bot.nameSprite = this.makeNameSprite(bot);
    this.bots.push(bot);
    this.attachBotFigure(bot);
    return bot;
  }

  /** Convidado: interpolação das entidades + previsão/câmera locais. */
  private mirrorUpdate(dt: number, t: number): void {
    this.recoil = recoilRecovered(this.recoil, dt);
    // magnetismo local do convidado (mesma sensação do anfitrião)
    if (this.phase === 'ground') this.applyAimMagnetism(dt);
    this.bloom = bloomRecovered(this.bloom, dt);
    this.drawLeft = Math.max(0, this.drawLeft - dt);
    this.guestFireCd -= dt;
    if (this.firing) {
      let shots = 0;
      while (this.guestFireCd <= 0 && shots < 2) {
        const before = this.guestFireCd;
        this.predictedGuestShot();
        shots += 1;
        if (this.guestFireCd === before) { this.guestFireCd = 0; break; }
      }
      if (this.guestFireCd < -0.05) this.guestFireCd = 0;
    } else if (this.guestFireCd < 0) this.guestFireCd = 0;
    const lerpK = Math.min(1, dt * 12);
    for (const bot of this.bots) {
      if (bot.netTarget) {
        const prevX = bot.pos.x;
        const prevZ = bot.pos.z;
        bot.pos.x = lerp(bot.pos.x, bot.netTarget.x, lerpK);
        bot.pos.y = lerp(bot.pos.y, bot.netTarget.y, lerpK);
        bot.pos.z = lerp(bot.pos.z, bot.netTarget.z, lerpK);
        let dy = bot.netTarget.yaw - bot.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        bot.yaw += dy * lerpK;
        const speed = dt > 0
          ? Math.hypot(bot.pos.x - prevX, bot.pos.z - prevZ) / dt : 0;
        const moving = clamp(speed / 6, 0, 1);
        bot.group.position.copy(bot.pos);
        bot.group.rotation.y = bot.yaw;
        bot.stanceBlend = stepStanceBlend(
          bot.stanceBlend ?? { crouch: 0, prone: 0 }, bot.netStance ?? 'stand', dt);
        bot.group.rotation.x = (!bot.alive || bot.downed)
          ? -Math.PI / 2
          : bot.zombie === 'corredor' ? 0.1 : bot.stanceBlend.prone * 1.38;
        if (!bot.alive || bot.downed) {
          bot.group.position.y = bot.pos.y + 0.35 * bot.group.scale.x;
        }
        bot.animSpeed = damp(bot.animSpeed ?? 0, speed, 10, dt);
        bot.group.scale.setScalar(bot.zombie ? ZOMBIES[bot.zombie].scale : 1);
        this.poseBot(bot, t, Math.min(1, (bot.animSpeed ?? 0) / 8),
          bot.weapon && !bot.zombie ? 0.62 : 0, false, {
            speedMps: bot.animSpeed ?? 0,
            stance: bot.netStance ?? 'stand',
          });
      }
    }
    if (this.lantern) {
      this.lantern.position.copy(this.playerPos).add(new THREE.Vector3(0, 3.2, 0));
    }
    const hero = this.host.hero;
    // Parte 13: convidado no avião / caindo / de paraquedas
    if (this.gameMode === 'br' && this.mirrorBrPhase === 'prep') {
      this.cabin.update(t, Math.max(0, this.prepLeft));
      this.updateCabinCamera(t);
      return;
    }
    if (this.gameMode === 'br' && this.mirrorBrPhase === 'plane') {
      this.playerPos.copy(this.planePos);
      hero.group.visible = false;
      this.playerWeapon.visible = true;
      this.jumpPlane.update(t, dt);
      this.syncPlaneMesh();
      this.updatePlaneCamera(dt);
      this.playerGroup.position.copy(this.playerPos);
      return;
    }
    if (this.gameMode === 'br'
      && (this.mirrorBrPhase === 'falling' || this.mirrorBrPhase === 'chute')) {
      hero.group.visible = true;
      const sinF = Math.sin(this.yaw); const cosF = Math.cos(this.yaw);
      const wishX = -sinF * this.moveY + cosF * this.moveX;
      const wishZ = -cosF * this.moveY - sinF * this.moveX;
      const steer = this.mirrorBrPhase === 'chute' ? 13 : 26;
      this.fallVel.x = lerp(this.fallVel.x, wishX * steer, dt * 1.6);
      this.fallVel.z = lerp(this.fallVel.z, wishZ * steer, dt * 1.6);
      this.fallVel.y = this.mirrorBrPhase === 'chute' ? -7.2 : Math.max(-34, this.fallVel.y - 30 * dt);
      this.playerPos.addScaledVector(this.fallVel, dt);
      const bb = this.brMap.bounds;
      this.playerPos.x = clamp(this.playerPos.x, bb.minX, bb.maxX);
      this.playerPos.z = clamp(this.playerPos.z, bb.minZ, bb.maxZ);
      const supportF = Math.max(this.host.supportHeight(this.playerPos.x, this.playerPos.y, this.playerPos.z), 0.15);
      if (this.playerPos.y <= supportF) {
        this.playerPos.y = supportF;
        this.mirrorBrPhase = 'ground';
        this.phase = 'ground';
        this.grounded = true;
      }
      this.playerChute.visible = this.mirrorBrPhase === 'chute';
      if (this.mirrorBrPhase === 'chute') {
        this.chuteOpen = chuteOpenStep(this.chuteOpen, dt);
        this.playerChuteRig.update(t, this.chuteOpen, this.moveX);
      }
      hero.group.rotation.x = this.mirrorBrPhase === 'falling' ? 1.25 : 0;
      this.facing = this.yaw + Math.PI;
      this.playerGroup.position.copy(this.playerPos);
      this.playerGroup.rotation.y = this.facing;
      const camDistF = this.mirrorBrPhase === 'chute' ? 10.5 : 8.5;
      const camPosF = new THREE.Vector3(
        this.playerPos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * camDistF,
        this.playerPos.y + 3.0 + Math.sin(this.pitch) * camDistF,
        this.playerPos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * camDistF);
      this.host.camera.position.lerp(camPosF, Math.min(1, dt * 10));
      this.host.camera.lookAt(this.playerPos.x, this.playerPos.y + 1.2, this.playerPos.z);
      return;
    }
    if (this.gameMode === 'br') {
      hero.group.visible = this.hp > 0;
      this.playerChute.visible = false;
    }
    // morto no CS/BR / caído no zumbi: câmera de espectador
    if ((this.gameMode === 'cs' && this.hp <= 0)
      || (this.gameMode === 'br' && this.hp <= 0 && this.mirrorBrPhase === 'ground')
      || (this.gameMode === 'zombies' && this.playerDowned)) {
      hero.group.rotation.x = -Math.PI / 2;
      const ally = this.bots.find((b) => b.alive && b.team === 'ally' && !b.downed);
      const center = (this.gameMode === 'zombies'
        ? this.playerPos
        : ally ? ally.pos : this.playerPos).clone().add(new THREE.Vector3(0, 1.2, 0));
      const a = t * 0.4;
      this.host.camera.position.set(
        center.x + Math.sin(a) * 7.5, center.y + 3.4, center.z + Math.cos(a) * 7.5);
      this.host.camera.lookAt(center);
      this.playerGroup.position.copy(this.playerPos);
      this.playerGroup.rotation.y = this.facing;
      return;
    }
    const mirrorDriving = Boolean(
      (this.mirrorState?.self as Record<string, unknown> | undefined)?.driving);
    if (mirrorDriving) {
      // Parte 14: convidado dirigindo — sem previsão a pé; câmera atrás do veículo
      const mirrorKind = (this.mirrorState?.self as Record<string, unknown> | undefined)
        ?.driving as { kind?: string; seat?: number } | undefined;
      // v51: no caça do convidado o joystick p/ lado gira a câmera
      // junto (mesma correção do piloto local, sem curva que para).
      if (mirrorKind?.kind === 'fighter') this.yaw -= this.moveX * 0.62 * dt;
      hero.group.rotation.x = 0.06;
      hero.group.position.set(0, 0, 0);
      hero.group.scale.set(1, 1, 1);
      hero.update(t, 0, 0, false, {
        seated: true, seatedDriver: (mirrorKind?.seat ?? 0) === 0,
        seatedLean: vehicleSeatFit((mirrorKind?.kind ?? 'pickup') as VehicleState['def']['kind']).lean,
        speedMps: 0,
      });
      // v59: corpo no assento e virado p/ frente do veículo (antes
      // girava dentro do carro com a câmera e sentava no centro)
      const guestKind = (mirrorKind?.kind ?? 'pickup') as VehicleState['def']['kind'];
      const guestSeat = vehicleSeats(guestKind)[Math.min(mirrorKind?.seat ?? 0, vehicleSeatCount(guestKind) - 1)];
      const guestYaw = this.facing;
      const gCos = Math.cos(guestYaw); const gSin = Math.sin(guestYaw);
      this.playerGroup.position.set(
        this.playerPos.x + guestSeat.x * gCos + guestSeat.z * gSin,
        this.playerPos.y + guestSeat.y - 0.55 - vehicleSeatFit(guestKind).originDrop,
        this.playerPos.z - guestSeat.x * gSin + guestSeat.z * gCos,
      );
      this.playerGroup.rotation.y = this.facing;
      this.playerWeapon.visible = false;
      const camDistV = mirrorKind?.kind === 'fighter' ? 21
        : mirrorKind?.kind === 'helicopter' ? 15.5
        : mirrorKind?.kind === 'boat' ? 11.5 : mirrorKind?.kind === 'moto' ? 8 : 9.5;
      const camPosV = new THREE.Vector3(
        this.playerPos.x + Math.sin(this.yaw) * camDistV,
        this.playerPos.y + (camDistV > 10 ? 5.6 : 3.8),
        this.playerPos.z + Math.cos(this.yaw) * camDistV);
      const clearV = this.clearCameraPos(
        this.playerPos.clone().add(new THREE.Vector3(0, 1.3, 0)), camPosV);
      if (this.host.camera.position.distanceTo(clearV) > 3.2) {
        this.host.camera.position.copy(clearV);
      } else {
        this.host.camera.position.lerp(clearV, Math.min(1, dt * 10));
      }
      this.host.camera.lookAt(this.playerPos.x, this.playerPos.y + 0.6, this.playerPos.z);
      return;
    }
    if (this.launchVel) { this.updateLaunched(dt, t); return; }
    if (this.launcherAimPad) {
      const pad = this.launcherAimPad;
      this.playerPos.set(pad.x, pad.y + 1.18, pad.z);
      this.facing = this.yaw + Math.PI;
      this.grounded = true;
      this.refreshLauncherAimVisuals();
      hero.group.rotation.x = 0;
      hero.group.position.set(0, 0, 0);
      hero.group.scale.set(1, 1, 1);
      hero.update(t, 0, 0.48, false, {
        stance: 'stand', speedMps: 0, pitch: this.pitch,
      });
      this.playerGroup.position.copy(this.playerPos);
      this.playerGroup.rotation.y = this.facing;
      this.updatePlayerWeaponTransform(0, 0, t);
      this.playerWeapon.visible = true;
      this.followCamera(8.5, 3.4, dt);
      return;
    }
    // previsão local com a mesma inércia do anfitrião
    this.stanceBlend = stepStanceBlend(this.stanceBlend, this.stance, dt);
    const effMove = this.effectiveMove();
    const inputMag = Math.min(1, Math.hypot(effMove.x, effMove.y));
    const moveInput = {
      x: effMove.x, y: effMove.y, magnitude: inputMag,
      forwardK: inputMag > 0.01 ? effMove.y / inputMag : 0,
    };
    const moveOpts = {
      stance: this.stance, sprintHeld: this.sprint, scoped: this.scoped,
      scopeZoom: scopeZoom(this.slots[this.activeSlot]?.attachments ?? []),
      firing: this.firing, reloading: this.reloadLeft > 0,
      speedMult: this.character.speedMult,
    };
    this.sprintingNow = isSprinting(moveInput, moveOpts);
    const speed = groundMoveSpeed(moveInput, moveOpts);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const wishX = (-sin * effMove.y + cos * effMove.x) * speed;
    const wishZ = (-cos * effMove.y - sin * effMove.x) * speed;
    stepPlanarVelocity(this.playerVel, wishX, wishZ, dt, this.stance, this.grounded);
    const vx = this.playerVel.x;
    const vz = this.playerVel.z;
    const speedMps = Math.hypot(vx, vz);
    const moving = Math.min(1, speedMps / 6.9);
    if (speedMps > 0.03) {
      const b = this.gameMode === 'zombies'
        ? { minX: -161, maxX: -135, minZ: 165, maxZ: 187 }
        : this.gameMode === 'br' ? this.brMap.bounds : this.csMap.bounds;
      this.moveSolid(this.playerPos, vx * dt, vz * dt, b);
    }
    const support = Math.max(
      this.host.supportHeight(this.playerPos.x, this.playerPos.y, this.playerPos.z), 0.15);
    this.coyoteLeft = this.grounded ? 0.12 : Math.max(0, this.coyoteLeft - dt);
    this.jumpBufferLeft = this.jumpQueued ? 0.14 : Math.max(0, this.jumpBufferLeft - dt);
    if (this.jumpBufferLeft > 0 && (this.grounded || this.coyoteLeft > 0)) {
      if (this.stance === 'prone') this.stance = 'crouch';
      else {
        this.vy = this.stance === 'crouch' ? 7.6 : 8.8;
        this.stance = 'stand';
        this.grounded = false;
        this.coyoteLeft = 0;
        hero.playAction('jump');
      }
      this.jumpBufferLeft = 0;
    }
    this.jumpQueued = false;
    if (!this.grounded || this.playerPos.y > support + 0.03) {
      const fallBefore = this.vy;
      this.vy -= 24 * dt;
      this.playerPos.y += this.vy * dt;
      if (this.playerPos.y <= support) {
        this.playerPos.y = support;
        this.landImpact = Math.max(0, -Math.min(fallBefore, this.vy));
        this.landedAt = this.time;
        this.vy = 0;
        this.grounded = true;
      }
    } else {
      this.playerPos.y = damp(this.playerPos.y, support, 22, dt);
      if (Math.abs(this.playerPos.y - support) < 0.012) this.playerPos.y = support;
      this.grounded = true;
    }
    const aimFacing = this.yaw + Math.PI;
    let targetFacing = aimFacing;
    if (speedMps > 0.35 && !this.scoped && !this.firing) {
      targetFacing = Math.atan2(vx, vz);
    }
    const prevFacing = this.facing;
    this.facing = turnToward(this.facing, targetFacing, dt, moving, this.stance);
    this.facingTurnRate = damp(this.facingTurnRate,
      dt > 0 ? angleDelta(this.facing, prevFacing) / dt : 0, 10, dt);
    this.cameraBobPhase += dt * gaitFrequency(speedMps, this.stance) * Math.min(1, moving * 1.7);
    hero.group.position.y = damp(hero.group.position.y, this.stanceBlend.prone * 0.18, 9, dt);
    hero.group.position.z = damp(hero.group.position.z, -this.stanceBlend.prone * 0.72, 9, dt);
    hero.group.rotation.x = damp(
      hero.group.rotation.x, this.stanceBlend.prone * 1.32, 8, dt);
    hero.group.scale.set(1, 1, 1);
    hero.update(t, moving,
      this.scoped || this.firing || this.punchLeft > 0 ? 1 : 0.48, false, {
        stance: this.stance,
        crouchBlend: this.stanceBlend.crouch,
        proneBlend: this.stanceBlend.prone,
        speedMps,
        strafe: this.moveX,
        turnRate: this.facingTurnRate,
        pitch: this.pitch,
        airborne: !this.grounded,
        verticalVelocity: this.vy,
        landing: landingAbsorb(this.time - this.landedAt, this.landImpact),
        reload: this.reloadLeft > 0 && this.slots[this.activeSlot]
          ? 1 - this.reloadLeft / Math.max(0.1, WEAPONS[this.slots[this.activeSlot]!.id].reloadTime) : -1,
        recoil: this.recoil,
        kick: recoilKick(this.time - this.kickAt, this.kickStrength),
        draw: this.drawLeft > 0 ? 1 - this.drawLeft / Math.max(0.08, this.drawTotal) : -1,
        ads: this.adsBlend > 0.5,
        firing: this.firing,
        velocityForward: speedMps > 0.1
          ? (vx * Math.sin(this.facing) + vz * Math.cos(this.facing)) / speedMps : 0,
        velocityStrafe: speedMps > 0.1
          ? (vx * Math.cos(this.facing) - vz * Math.sin(this.facing)) / speedMps : 0,
        weaponReach: this.slots[this.activeSlot] ? WEAPON_MODEL_SPECS[this.slots[this.activeSlot]!.id].foregrip.z - WEAPON_MODEL_SPECS[this.slots[this.activeSlot]!.id].grip.z : 0.28,
      });
    this.playerGroup.position.copy(this.playerPos);
    this.playerGroup.rotation.y = this.facing;
    this.updatePlayerWeaponTransform(speedMps, this.facingTurnRate, t);
    this.playerWeapon.visible = true;
    const camDist = 5.9 + (2.55 - 5.9) * this.adsBlend;
    const headH = 1.7 - this.stanceBlend.crouch * 0.45 - this.stanceBlend.prone * 0.95;
    const bobOff = cameraBobOffset(
      this.cameraBobPhase, speedMps, this.adsBlend > 0.5, this.stance);
    const bob = bobOff.y * moving
      - landingAbsorb(this.time - this.landedAt, this.landImpact) * 0.09;
    const shoulder = new THREE.Vector3(cos, 0, -sin)
      .multiplyScalar(0.78 + (0.42 - 0.78) * this.adsBlend);
    const camPos = new THREE.Vector3(
      this.playerPos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * camDist,
      this.playerPos.y + headH + bob + Math.sin(this.pitch) * camDist,
      this.playerPos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * camDist,
    ).add(shoulder);
    const floorY = Math.max(getTerrainHeight(camPos.x, camPos.z), 0) + 0.45;
    camPos.y = Math.max(camPos.y, floorY);
    const clearCam = this.clearCameraPos(this.playerPos.clone().add(new THREE.Vector3(0, headH, 0)), camPos);
    this.host.camera.position.copy(clearCam); // v42: sem perseguição/atraso
    const lookTarget = this.playerPos.clone()
      .add(new THREE.Vector3(0, headH + bob * 0.55 + this.recoil * camDist, 0))
      .add(shoulder);
    this.host.camera.lookAt(lookTarget);
    this.host.camera.rotateZ(bobOff.roll * moving
      + this.recoilRoll * recoilKick(this.time - this.kickAt, this.kickStrength));
    this.updateCameraFov(dt);
  }

  private mirrorSnapshot(): MatchSnapshot {
    this.slots = normalizeWeaponSlots(this.slots);
    const snap = this.mirrorState!;
    const self = snap.self;
    const ability = this.character.activeAbility;
    const br = snap.br;
    return {
      phase: this.mirrorEnded ? 'ended'
        : this.gameMode === 'br' ? this.mirrorBrPhase : 'ground',
      prepLeft: br ? Math.max(0, br.prepLeft ?? 0) : 0,
      altitude: this.gameMode === 'br'
        ? Math.max(0, Math.round(this.playerPos.y
          - Math.max(getTerrainHeight(this.playerPos.x, this.playerPos.z), 0))) : 0,
      alive: this.gameMode === 'zombies'
        ? snap.entities.filter((e) => e.team === 'ally' && e.alive && !e.downed).length
        : br ? br.alive : snap.entities.filter((e) => e.alive).length,
      total: this.gameMode === 'cs' ? 8 : this.gameMode === 'br' ? TOTAL_PLAYERS : 4,
      kills: this.kills,
      hp: Math.max(0, Math.round(this.hp)),
      shield: Math.max(0, Math.round(this.shield)), helmetLevel: this.helmetLevel, vestLevel: this.vestLevel,
      medkits: this.medkits,
      coins: Number(self.coins ?? 0),
      slots: this.slots.map((s) => (s
        ? {
            id: s.id, icon: WEAPONS[s.id].icon, name: WEAPONS[s.id].name, ammo: s.ammo,
            reserve: s.reserve, auto: WEAPONS[s.id].auto, attachments: [...(s.attachments ?? [])],
            skin: this.weaponSkins[s.id] ?? 'padrao',
            skinName: weaponSkinById(this.weaponSkins[s.id]).name,
          }
        : null)),
      activeSlot: this.activeSlot,
      reloading: Boolean(self.reloading),
      drawing: this.drawLeft > 0,
      sprinting: this.sprintingNow,
      autoSprint: this.autoSprint,
      aimSpread: this.currentAimSpread(),
      scoped: this.scoped,
      scopeZoom: scopeZoom(this.slots[this.activeSlot]?.attachments ?? []),
      scopeLabel: scopeLabel(this.slots[this.activeSlot]?.attachments ?? []),
      reticle: this.slots[this.activeSlot]
        ? reticleFor(this.slots[this.activeSlot]!.id, this.slots[this.activeSlot]!.attachments ?? [])
        : 'cross',
      wallRechargeLeft: Number(self.wallRechargeLeft ?? 0),
      stance: this.stance,
      healing: Boolean(self.healing),
      swimming: this.swimming,
      underwater: this.underwater,
      oxygen: Math.round(this.oxygen),
      prompt: typeof self.prompt === 'string'
        && !self.prompt.startsWith('🚀') && !self.prompt.startsWith('🛝')
        && !self.prompt.startsWith('🚗') && !self.prompt.startsWith('🚤')
        && !self.prompt.startsWith('🏍️') && !self.prompt.startsWith('🚪')
        && !self.prompt.startsWith('🚁') && !self.prompt.startsWith('🪂')
        ? self.prompt : null,
      player: { x: this.playerPos.x, z: this.playerPos.z, yaw: this.yaw },
      zone: br ? {
        x: br.zone.x, z: br.zone.z, radius: br.zone.radius,
        tx: br.zone.tx, tz: br.zone.tz, tradius: br.zone.tradius,
        timer: br.zone.timer,
        label: !br.zone.active ? '🌀 Zona em breve'
          : br.zone.shrinking ? '⚠️ Zona encolhendo!' : '🌀 Zona segura',
        outside: br.zone.active
          && Math.hypot(this.playerPos.x - br.zone.x, this.playerPos.z - br.zone.z) > br.zone.radius,
      } : {
        x: 0, z: 70, radius: 999, tx: 0, tz: 70, tradius: 999,
        timer: 0, label: 'Online', outside: false,
      },
      airdrop: br?.airdrop
        ? { x: br.airdrop.x, z: br.airdrop.z, landed: br.airdrop.landed } : null,
      shots: [],
      allies: snap.entities
        .filter((e) => e.team === 'ally' && e.id !== this.netSelfId && e.alive)
        .map((e) => ({ x: e.x, z: e.z, name: e.name, hp: e.hp, downed: e.downed })),
      grenades: this.grenades,
      walls: this.wallItems,
      context: this.launcherAimPad
        ? { kind: 'launcherLaunch' as const,
            label: `🚀 LANÇAR · ${Math.round(this.launcherAimInfo().distance)}m` }
        : typeof self.prompt === 'string'
        && (self.prompt.startsWith('🚀') || self.prompt.startsWith('🛝')
          || self.prompt.startsWith('🚗') || self.prompt.startsWith('🚤')
          || self.prompt.startsWith('🏍️') || self.prompt.startsWith('🚪')
          || self.prompt.startsWith('🚁') || self.prompt.startsWith('🪂'))
        ? { kind: self.prompt.startsWith('🚀') ? 'launcher' as const
            : self.prompt.startsWith('🛝') ? 'zipline' as const
            : self.prompt.startsWith('🚪') || self.prompt.startsWith('🪂') ? 'exit' as const : 'vehicle' as const,
            label: self.prompt }
        : null,
      launcherAim: this.launcherAimPad ? {
        name: this.launcherAimPad.name,
        fromLabel: this.launcherAimPad.fromLabel,
        toLabel: this.launcherAimPad.toLabel,
        angleDeg: Math.round(this.launcherAimInfo().angleDeg),
        distance: Math.round(this.launcherAimInfo().distance),
      } : null,
      driving: (self.driving && typeof self.driving === 'object')
        ? { ...(self.driving as Record<string, unknown>),
            skin: this.vehicleSkinId,
            skinName: vehicleSkinById(this.vehicleSkinId).name } as MatchSnapshot['driving']
        : null,
      ziplining: false,
      vehicles: br ? this.vehicles
        .map((v) => ({ x: v.x, z: v.z, kind: v.def.kind, destroyed: v.destroyed })) : [],
      gameMode: this.gameMode,
      brMap: { id: this.brMap.id, name: this.brMap.name, pois: POIS.map((p) => ({ name: p.name, x: p.x, z: p.z })) },
      cs: snap.cs,
      training: null,
      ranked: false,
      clanTag: this.clanTag,
      ability: ability ? {
        icon: ability.icon, name: ability.name,
        cooldownLeft: Number(self.abilityCd ?? 0),
        cooldown: ability.cooldown,
        activeLeft: Number(self.abilityActive ?? 0),
      } : null,
      revealed: Array.isArray(self.revealed)
        ? (self.revealed as MatchSnapshot['revealed']) : [],
      online: this.netInfo
        ? { ...this.netInfo, hostPaused: snap.hostPaused }
        : null,
      plane: br ? {
        onboard: br.onboard ?? 0, jumped: br.jumped ?? 0,
        ready: br.ready ?? 0, playerReady: this.playerReady,
        route: br.route ?? 0, altitude: Math.round(this.planePos.y),
        speedKmh: Math.round(58 * 3.6),
        x: this.planePos.x, z: this.planePos.z,
        dirX: Math.sin(this.plane.rotation.y), dirZ: Math.cos(this.plane.rotation.y),
        jumpers: snap.entities
          .filter((e) => e.alive && (e.state === 'falling' || e.state === 'chute'))
          .map((e) => ({ x: e.x, z: e.z, state: e.state as string })),
      } : null,
      zombie: snap.zombie,
    };
  }

  /** Converte evento de rede (acerto com coordenadas do mundo) p/ a tela. */
  projectNetEvent(e: Record<string, unknown>): MatchEvent | null {
    if (e.type === 'hit') {
      const proj = new THREE.Vector3(
        Number(e.wx ?? 0), Number(e.wy ?? 0), Number(e.wz ?? 0),
      ).project(this.host.camera);
      return {
        type: 'hit',
        damage: Number(e.damage ?? 0),
        headshot: Boolean(e.headshot),
        killed: Boolean(e.killed),
        x: clamp((proj.x * 0.5 + 0.5) * 100, 5, 95),
        y: clamp((-proj.y * 0.5 + 0.5) * 100, 5, 95),
      };
    }
    if (e.type === 'hurt') return { type: 'hurt', fromAngle: Number(e.fromAngle ?? 0) };
    if (e.type === 'feed') return { type: 'feed', text: String(e.text ?? '') };
    if (e.type === 'banner') {
      return { type: 'banner', title: String(e.title ?? ''), sub: String(e.sub ?? '') };
    }
    if (e.type === 'toast') return { type: 'toast', text: String(e.text ?? '') };
    return null;
  }

  private emitSnapshot(): void {
    if (!this.disposed) this.host.onSnapshot(this.snapshot());
  }
}
