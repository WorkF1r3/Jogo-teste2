import {
  BRIDGE_CONFIG,
  DEFAULT_MAP_SEED,
  HARBOR_CENTER,
  OIL_RIG_CENTER,
  PARK_CENTER,
  PARK_LAYOUT,
  RENAN_BRIDGES,
  RENAN_ISLAND_CENTER,
  WATER_LEVEL,
  WORLD_HALF_SIZE,
  configureTerrainSeed,
  setTerrainMapId,
  getBridgeDeckHeightAt,
  getSurfaceType,
  getTerrainHeight,
} from './terrain.ts';
import type {
  AABB,
  CylinderCollider,
  LaunchPadDef,
  POIDef,
  StairRamp,
  StructureDef,
  SurfaceType,
  Vec3,
  VehicleDef,
  VehicleKind,
  WalkableSlab,
  ZiplineDef,
} from './types';

export const PLAYER_RADIUS = 0.44;
export const PLAYER_HEIGHT = 1.75;
export const GRAVITY = 24;
export const JUMP_SPEED = 10.4;
export const WALK_SPEED = 7.0; // sensação BR: antes 10.6 (rápido demais)
export const SPRINT_SPEED = 10.5; // antes 18.8
export const SWIM_SPEED = 7.4;
export const SWIM_SPRINT_SPEED = 10.8;
export const ZIPLINE_PYLON_HEIGHT = 4.8;
export const MAX_HELICOPTER_ALTITUDE = 110;
export const VEHICLE_SEATS = 2;
export const PLAYER_MAX_HP = 200;
export const FALL_DAMAGE_SAFE_HEIGHT = 4.5;

/**
 * Calculates battle royale-style HP loss from falling off buildings, roofs, or cliffs.
 * Normal jumps (~1.76m) and drops <= 4.5m deal 0 damage.
 * Heights above 4.5m scale linearly up to 200 HP.
 */
export function computeFallDamage(fallHeight: number): number {
  if (!Number.isFinite(fallHeight) || fallHeight <= FALL_DAMAGE_SAFE_HEIGHT) {
    return 0;
  }
  const excess = fallHeight - FALL_DAMAGE_SAFE_HEIGHT;
  return Math.min(PLAYER_MAX_HP, Math.max(1, Math.round(excess * 11.5)));
}

export interface DynamicVehicleCollider {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hw: number;
  hl: number;
  h: number;
}

export interface WorldColliders {
  walls: AABB[];
  cylinders: CylinderCollider[];
  slabs: WalkableSlab[];
  ramps: StairRamp[];
  dynamicVehicles: DynamicVehicleCollider[];
}

export interface PlayerPhysicsState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  grounded: boolean;
  isSwimming: boolean;
  isUnderwater: boolean;
  waterDepth: number;
  coyoteTimer: number;
  surface: SurfaceType;
  floorLabel: string;
  hp?: number;
  maxHp?: number;
  fallPeakY?: number;
  lastFallDamage?: number;
  lastFallHeight?: number;
}

export interface WorldBlueprint {
  seed: number;
  mapId: 'bermuda' | 'vale' | 'terra' | 'aurora';
  pois: POIDef[];
  structures: StructureDef[];
  vehicles: VehicleDef[];
  ziplines: ZiplineDef[];
  launchPads: LaunchPadDef[];
  colliders: WorldColliders;
}

function seededRand(seed: number): () => number {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ============================================================================
// 10 NAMED POIs — WIDE BERMUDA WITH FLAT POCHINOK VILLAGE, OBSERVATORY & OIL RIG
// ============================================================================
export const BERMUDA_POIS: POIDef[] = [
  {
    id: 'bimasakti',
    name: 'Vila Bimasakti',
    subtitle: 'Cruzamento Central · Casas e Prédio',
    x: 48,
    z: 18,
    spawnYaw: Math.PI, // Facing North (-Z) along main highway toward Peak
    category: 'urban',
  },
  {
    id: 'pochinok',
    name: 'Vilarejo Pochinok',
    subtitle: 'Vila Plana · 14 Casas Agrupadas',
    x: 205,
    z: 112,
    spawnYaw: Math.PI, // Facing North straight into the 14-house dense village!
    category: 'village',
  },
  {
    id: 'garden',
    name: 'Casa Jardim',
    subtitle: 'Sul de Pochinok · Casa nova com jardim',
    x: 205,
    z: 152,
    spawnYaw: 0,
    category: 'village',
  },
  {
    id: 'renan',
    name: 'Renan Village',
    subtitle: 'Ilha Central · Pontes até a Plataforma',
    x: -64,
    z: 72,
    spawnYaw: -Math.PI * 0.5, // Facing West across Renan Island & Offshore Bridge to the Oil Rig!
    category: 'village',
  },
  {
    id: 'oilrig',
    name: 'Plataforma de Petróleo',
    subtitle: 'Mar Oeste · Torre, Heliponto e Ponte',
    x: -275,
    z: 72,
    spawnYaw: -Math.PI * 0.5, // Facing West onto the Offshore Oil Rig main deck!
    spawnYOverride: OIL_RIG_CENTER.deckY + 0.12,
    category: 'oilrig',
  },
  {
    id: 'observatory',
    name: 'Observatório',
    subtitle: 'Colina Noroeste · Radares e Antenas',
    x: -238,
    z: -124,
    spawnYaw: Math.PI, // Facing North squarely at the battle royale Observatory radar tower!
    category: 'observatory',
  },
  {
    id: 'peak',
    name: 'Peak',
    subtitle: 'Colina Central · Casarões e Lançadores',
    x: -16,
    z: -102,
    spawnYaw: Math.PI,
    category: 'peak',
  },
  {
    id: 'clocktower',
    name: 'Clock Tower',
    subtitle: 'Oeste · Torre do Relógio e Casas',
    x: -206,
    z: -24,
    spawnYaw: -Math.PI * 0.5,
    category: 'urban',
  },
  {
    id: 'mill',
    name: 'Mill',
    subtitle: 'Nordeste · Galpão e Vilarejo',
    x: 238,
    z: -120,
    spawnYaw: Math.PI,
    category: 'industrial',
  },
  {
    id: 'factory',
    name: 'Factory',
    subtitle: 'Setor Industrial Leste · Terraço',
    x: 262,
    z: -24,
    spawnYaw: Math.PI * 0.5,
    category: 'industrial',
  },
  {
    id: 'sentosa',
    name: 'Ilha Sentosa',
    subtitle: 'Ponte Sul e Minicidade Costeira',
    x: 48,
    z: 324,
    spawnYaw: 0,
    category: 'island',
  },
  {
    id: 'mercado',
    name: 'Mercado da Ilha',
    subtitle: 'Centro-Norte · Galpões, bancas e sobrados',
    x: 118,
    z: -168,
    spawnYaw: Math.PI,
    category: 'urban',
  },
  {
    id: 'parque',
    name: 'Parque Estrela do Sul',
    subtitle: 'Ponta Leste · Roda-Gigante, Carrossel e Montanha-Russa',
    x: PARK_CENTER.x - 18,
    z: PARK_CENTER.z,
    spawnYaw: -Math.PI * 0.5,
    category: 'urban',
  },
  {
    id: 'farol',
    name: 'Vila do Farol',
    subtitle: 'Sudeste · Casas costeiras e praça',
    x: 158,
    z: 232,
    spawnYaw: 0,
    category: 'village',
  },
];

export const DEFAULT_SPAWN = BERMUDA_POIS[0];

/* Parte 10: Vale da Brasa — mapa original compacto industrial/vulcânico.
   Feel de mapa menor e luta rápida; nomes/arte próprios, sem copiar Garena. */
export const VALE_POIS: POIDef[] = [
  { id: 'forja', name: 'Forja Central', subtitle: 'Centro · Galpões e chaminés', x: 48, z: -24, spawnYaw: Math.PI, category: 'urban' },
  { id: 'torre-brasa', name: 'Torre da Brasa', subtitle: 'Colina central · Mirante de pedra negra', x: -16, z: -112, spawnYaw: Math.PI, category: 'peak' },
  { id: 'vila-cinzas', name: 'Vila das Cinzas', subtitle: 'Planície leste · Casas de basalto', x: 205, z: 86, spawnYaw: Math.PI, category: 'village' },
  { id: 'fundicao', name: 'Fundição Leste', subtitle: 'Setor industrial · Fornos e terraços', x: 262, z: -24, spawnYaw: Math.PI * 0.5, category: 'industrial' },
  { id: 'porto-cinzas', name: 'Porto de Cinzas', subtitle: 'Oeste · Torre e armazéns', x: -206, z: -24, spawnYaw: -Math.PI * 0.5, category: 'urban' },
  { id: 'cratera', name: 'Cratera do Mercado', subtitle: 'Centro-norte · Bancas sobre cinza', x: 118, z: -168, spawnYaw: Math.PI, category: 'urban' },
  { id: 'campo-sul', name: 'Campo de Escória', subtitle: 'Sul · Casas e depósitos', x: 48, z: 120, spawnYaw: 0, category: 'village' },
  { id: 'mina', name: 'Mina Cinzenta', subtitle: 'Noroeste · Túneis e galpão', x: -150, z: -120, spawnYaw: Math.PI, category: 'industrial' },
  { id: 'estacao', name: 'Estação Carvão', subtitle: 'Leste-central · Plataformas e casas', x: 150, z: 30, spawnYaw: Math.PI, category: 'village' },
  { id: 'alto-forno', name: 'Alto-Forno', subtitle: 'Norte · Torre de observação da brasa', x: -60, z: -170, spawnYaw: Math.PI, category: 'observatory' },
  { id: 'usina-lava', name: 'Usina da Lava', subtitle: 'Oeste-central · Turbinas e galpão quente', x: -80, z: -2, spawnYaw: 0, category: 'industrial' },
];

/* Parte 12: Terra Nova — cidade moderna vertical original (feel de mapa
   urbano novo; nomes/arte próprios, sem copiar Garena). */
export const TERRA_POIS: POIDef[] = [
  { id: 'centro-aurora', name: 'Centro Aurora', subtitle: 'Centro · Torres e praça central', x: 48, z: -24, spawnYaw: Math.PI, category: 'urban' },
  { id: 'torre-horizonte', name: 'Torre Horizonte', subtitle: 'Colina central · Mirante de vidro', x: -16, z: -112, spawnYaw: Math.PI, category: 'peak' },
  { id: 'bairro-vidro', name: 'Bairro do Vidro', subtitle: 'Leste · Prédios e casas modernas', x: 205, z: 86, spawnYaw: Math.PI, category: 'village' },
  { id: 'shopping-cristal', name: 'Shopping Cristal', subtitle: 'Leste · Galeria e terraços', x: 262, z: -24, spawnYaw: Math.PI * 0.5, category: 'industrial' },
  { id: 'porto-novo', name: 'Porto Novo', subtitle: 'Oeste · Torre e armazéns claros', x: -206, z: -24, spawnYaw: -Math.PI * 0.5, category: 'urban' },
  { id: 'parque-neon', name: 'Parque Neon', subtitle: 'Centro-norte · Praça, quiosques e sobrados', x: 118, z: -168, spawnYaw: Math.PI, category: 'urban' },
  { id: 'jardim-sul', name: 'Jardim do Sul', subtitle: 'Sul · Casas com jardim e praça', x: 48, z: 120, spawnYaw: 0, category: 'village' },
  { id: 'campus', name: 'Campus Aurora', subtitle: 'Noroeste · Blocos de estudo e galpão', x: -150, z: -120, spawnYaw: Math.PI, category: 'industrial' },
  { id: 'estacao-central', name: 'Estação Central', subtitle: 'Leste-central · Plataformas e prédio', x: 150, z: 30, spawnYaw: Math.PI, category: 'village' },
  { id: 'observatorio-novo', name: 'Mirante do Amanhecer', subtitle: 'Norte · Antenas e vista da cidade', x: -60, z: -170, spawnYaw: Math.PI, category: 'observatory' },
  { id: 'vila-clara', name: 'Vila Clara', subtitle: 'Sudeste · Casas claras e mercado', x: 205, z: 152, spawnYaw: 0, category: 'village' },
  { id: 'estadio-aurora', name: 'Estádio Aurora', subtitle: 'Oeste-central · Arena, arquibancada e vestiários', x: -80, z: -2, spawnYaw: 0, category: 'urban' },
];

/* Auditoria 2026-12-14: Ilha Aurora, mapa novo do zero (layout proprio
   sul/costeiro, nomes/arte originais, sem copiar ninguem). */
export const AURORA_POIS: POIDef[] = [
  { id: 'porto-aurora', name: 'Porto Aurora', subtitle: 'Sul · Cais, armazens e praca', x: 48, z: 338, spawnYaw: 0, category: 'urban' },
  { id: 'farol-aurora', name: 'Farol Aurora', subtitle: 'Ilha do estreito · Casas do faroleiro', x: 158, z: 238, spawnYaw: Math.PI, category: 'village' },
  { id: 'vila-sol', name: 'Vila do Sol', subtitle: 'Leste · Vila densa de casas claras', x: 205, z: 96, spawnYaw: Math.PI, category: 'village' },
  { id: 'cabo-leste', name: 'Cabo Leste', subtitle: 'Extremo leste · Mirante e deposito', x: 356, z: 72, spawnYaw: -Math.PI * 0.5, category: 'urban' },
  { id: 'centro-aurora2', name: 'Praca Central', subtitle: 'Centro · Predios e mercado', x: 48, z: 10, spawnYaw: Math.PI, category: 'urban' },
  { id: 'torre-vento', name: 'Torre do Vento', subtitle: 'Colina · Torre e casas da encosta', x: -16, z: -108, spawnYaw: Math.PI, category: 'peak' },
  { id: 'docas-oeste', name: 'Docas do Oeste', subtitle: 'Oeste · Torre e armazens', x: -206, z: -24, spawnYaw: -Math.PI * 0.5, category: 'industrial' },
  { id: 'fabrica-sol', name: 'Fabrica do Sol', subtitle: 'Leste industrial · Galpoes', x: 268, z: -24, spawnYaw: Math.PI * 0.5, category: 'industrial' },
  { id: 'mercado-norte', name: 'Mercado Norte', subtitle: 'Norte · Bancas e sobrados', x: 118, z: -168, spawnYaw: Math.PI, category: 'urban' },
  { id: 'ilha-meio', name: 'Ilha do Meio', subtitle: 'Lagoa · Vila cercada de agua', x: -64, z: 72, spawnYaw: Math.PI, category: 'village' },
  { id: 'observatorio-aurora', name: 'Observatorio Aurora', subtitle: 'Noroeste · Antenas e vista', x: -150, z: -130, spawnYaw: Math.PI, category: 'observatory' },
  { id: 'praia-sul', name: 'Praia Sul', subtitle: 'Sentosa leste · Casas de praia', x: 188, z: 346, spawnYaw: 0, category: 'village' },
];

export let POIS: POIDef[] = BERMUDA_POIS;
export let ACTIVE_MAP_ID: 'bermuda' | 'vale' | 'terra' | 'aurora' = 'bermuda';

const STUCCO_PALETTES = [
  { wall: 0xebd9bc, trim: 0x7c5338, roof: 0xa8432b },
  { wall: 0xe9cc82, trim: 0x6b4c35, roof: 0xa94228 },
  { wall: 0x8cc4be, trim: 0xe8e0d0, roof: 0x9b3e28 },
  { wall: 0xdeb78d, trim: 0x6c5240, roof: 0xa6462b },
  { wall: 0xd0dac6, trim: 0x5c6b57, roof: 0x98412b },
  { wall: 0xebbda2, trim: 0x734939, roof: 0x9d3d26 },
  { wall: 0xa1c7d2, trim: 0xeae4d6, roof: 0xb0482b },
];

const VEHICLE_COLORS: Record<VehicleKind, number[]> = {
  jeep: [0x4c5e3a, 0x5d6442, 0x3f4d36, 0x736345],
  pickup: [0x225ea0, 0x2c6e8f, 0x9c402c, 0x3b6e56],
  sports: [0xc92525, 0x1e7e91, 0xd68c1c, 0xd43737],
  tuktuk: [0xdba523, 0x2f8f7b, 0xcf562b],
  truck: [0xb8762c, 0x4b5c49, 0x5c6a78],
  moto: [0xd93829, 0x1c7ed6, 0xebb305, 0x2b2f36],
  helicopter: [0x3b4d3b],
  boat: [0x1e7e91, 0xc92525, 0xe8ecef],
};

function makeStructure(
  id: string,
  name: string,
  kind: StructureDef['kind'],
  x: number,
  z: number,
  rotY: number,
  accentColor: number,
  trimColor: number,
  roofColor: number,
  hasFence = false,
  overrideBaseY?: number,
): StructureDef {
  const baseY = overrideBaseY ?? getTerrainHeight(x, z);
  const dims: Record<StructureDef['kind'], { w: number; d: number; s: number }> = {
    'house-l': { w: 12, d: 10, s: 2 },
    'house-villa': { w: 11, d: 9, s: 2 },
    'house-coastal': { w: 10, d: 9, s: 2 },
    'house-garden': { w: 12, d: 10, s: 2 },
    'building-clocktower': { w: 16, d: 16, s: 3 },
    'building-factory': { w: 22, d: 16, s: 3 },
    'building-apartments': { w: 15, d: 12, s: 3 },
    'building-observatory': { w: 20, d: 20, s: 3 },
    'building-oilrig': { w: 38, d: 34, s: 3 },
    'building-harbor': { w: 56, d: 48, s: 3 },
  };
  const { w, d, s } = dims[kind];
  return {
    id,
    name,
    kind,
    x,
    z,
    rotY,
    accentColor,
    trimColor,
    roofColor,
    baseY,
    width: w,
    depth: d,
    stories: s,
    hasFence,
    overrideBaseY,
  };
}

function makeZipline(
  id: string,
  name: string,
  fromLabel: string,
  toLabel: string,
  sx: number,
  sz: number,
  ex: number,
  ez: number,
  sag: number,
  speed = 30,
): ZiplineDef {
  const sy = getTerrainHeight(sx, sz) + ZIPLINE_PYLON_HEIGHT;
  const ey = getTerrainHeight(ex, ez) + ZIPLINE_PYLON_HEIGHT;
  return {
    id,
    name,
    fromLabel,
    toLabel,
    start: { x: sx, y: sy, z: sz },
    end: { x: ex, y: ey, z: ez },
    sag,
    speed,
  };
}

function makeLaunchPad(
  id: string,
  name: string,
  fromLabel: string,
  toLabel: string,
  x: number,
  z: number,
  targetX: number,
  targetZ: number,
  arcHeight = 32,
  overrideStartY?: number,
  overrideTargetY?: number,
): LaunchPadDef {
  const y = overrideStartY ?? getTerrainHeight(x, z);
  const targetY = overrideTargetY ?? getTerrainHeight(targetX, targetZ);
  const dist = Math.hypot(targetX - x, targetZ - z);
  const flightTime = Math.max(2.3, Math.min(4.8, dist / 36));
  return {
    id,
    name,
    fromLabel,
    toLabel,
    x,
    y,
    z,
    targetX,
    targetY,
    targetZ,
    arcHeight,
    flightTime,
  };
}

export let STRUCTURES: StructureDef[] = [];
export let VEHICLES: VehicleDef[] = [];
export let ZIPLINES: ZiplineDef[] = [];
export let LAUNCH_PADS: LaunchPadDef[] = [];

export function generateWorldBlueprint(seed = DEFAULT_MAP_SEED, mapId: 'bermuda' | 'vale' | 'terra' | 'aurora' = 'bermuda'): WorldBlueprint {
  configureTerrainSeed(seed);
  setTerrainMapId(mapId);
  ACTIVE_MAP_ID = mapId;
  POIS = mapId === 'vale' ? VALE_POIS : mapId === 'terra' ? TERRA_POIS : mapId === 'aurora' ? AURORA_POIS : BERMUDA_POIS;
  if (mapId === 'vale') return generateValeBlueprint(seed);
  if (mapId === 'terra') return generateTerraBlueprint(seed);
  if (mapId === 'aurora') return generateAuroraBlueprint(seed);
  const rand = seededRand(seed);

  const pickPalette = (idxOffset: number) => {
    const idx = (Math.floor(rand() * STUCCO_PALETTES.length) + idxOffset) % STUCCO_PALETTES.length;
    return STUCCO_PALETTES[idx];
  };

  const p0 = pickPalette(0);
  const p1 = pickPalette(1);
  const p2 = pickPalette(2);
  const p3 = pickPalette(3);
  const p4 = pickPalette(4);
  const p5 = pickPalette(5);
  const p6 = pickPalette(6);

  const structures: StructureDef[] = [
    // === 1. OBSERVATÓRIO (battle royale-Style Radar Dish, Tall Spire & Antennas Complex!) ===
    makeStructure('obs-complex', 'Observatório (Radares e Antenas)', 'building-observatory', -238, -166, 0, 0xe4e8ec, 0x3b586b, 0x354b5c),
    makeStructure('obs-house-w', 'Base Oeste · Observatório', 'house-villa', -274, -142, Math.PI * 0.5, p2.wall, p2.trim, p2.roof, true),
    makeStructure('obs-house-nw', 'Estação Norte · Observatório', 'house-coastal', -270, -168, 0, p6.wall, p6.trim, p6.roof),
    makeStructure('obs-house-ne', 'Alojamento Leste · Observatório', 'house-l', -202, -168, -Math.PI * 0.5, p4.wall, p4.trim, p4.roof, true),

    // === 2. MILL (NE Scenic Hill — Warehouse + 3 Houses) ===
    makeStructure('mill-main', 'Galpão de Mill', 'building-factory', 238, -164, 0, 0x998e82, 0x5c4234, 0x6b3e2e),
    makeStructure('mill-house-e', 'Sobrado Leste · Mill', 'house-villa', 274, -144, -Math.PI * 0.5, p3.wall, p3.trim, p3.roof, true),
    makeStructure('mill-house-ne', 'Casa Norte · Mill', 'house-coastal', 270, -168, 0, p0.wall, p0.trim, p0.roof),
    makeStructure('mill-house-nw', 'Casa Oeste · Mill', 'house-l', 198, -166, Math.PI * 0.5, p1.wall, p1.trim, p1.roof, true),

    // === 3. PEAK (Central Hill — Grand Mansion + 4 Villas) ===
    makeStructure('peak-mansion', 'Casarão Principal de Peak', 'house-l', -16, -144, 0, p0.wall, p0.trim, p0.roof, true),
    makeStructure('peak-villa-w', 'Mansão Oeste de Peak', 'house-villa', -44, -144, 0, p1.wall, p1.trim, p1.roof, true),
    makeStructure('peak-villa-e', 'Sobrado Leste de Peak', 'house-villa', 14, -144, 0, p2.wall, p2.trim, p2.roof, true),
    makeStructure('peak-house-s', 'Casa Mirante · Peak', 'house-coastal', -10, -82, Math.PI, p5.wall, p5.trim, p5.roof),
    makeStructure('peak-house-se', 'Sobrado Encosta · Peak', 'house-villa', 16, -74, Math.PI, p4.wall, p4.trim, p4.roof),

    // === 4. CLOCK TOWER (West Minicity — Iconic 3-Story Tower + 5 Houses) ===
    makeStructure('clock-tower', 'Torre do Relógio (Clock Tower)', 'building-clocktower', -236, -14, Math.PI * 0.5, 0xd9cbb8, 0x594a42, 0x6a3529),
    makeStructure('clock-house-n', 'Casa Norte · Clock Tower', 'house-l', -198, -56, 0, p3.wall, p3.trim, p3.roof, true),
    makeStructure('clock-house-ne', 'Sobrado Leste · Clock Tower', 'house-villa', -174, -48, 0, p4.wall, p4.trim, p4.roof, true),
    makeStructure('clock-house-s', 'Casa Sul · Clock Tower', 'house-l', -206, 4, Math.PI, p1.wall, p1.trim, p1.roof, true),
    makeStructure('clock-house-se', 'Residência Praça · Clock Tower', 'house-villa', -176, -2, Math.PI, p2.wall, p2.trim, p2.roof, true),
    makeStructure('clock-house-sw', 'Casa Costeira · Clock Tower', 'house-coastal', -236, 14, Math.PI, p5.wall, p5.trim, p5.roof),

    // === 5. VILA BIMASAKTI (Central Flat Crossroads — 3-Story Apartments + 5 Houses) ===
    makeStructure('bima-house-w1', 'Casa L Bimasakti', 'house-l', 24, 14, Math.PI * 0.5, 0xe6c87a, 0x6b4c35, 0xa94228, true),
    makeStructure('bima-house-w2', 'Sobrado Oeste Bimasakti', 'house-villa', 24, -4, Math.PI * 0.5, p3.wall, p3.trim, p3.roof, true),
    makeStructure('bima-house-e1', 'Sobrado Turquesa Bimasakti', 'house-villa', 72, 14, -Math.PI * 0.5, 0x8cc2bc, 0xe8e0d0, 0x9b3e28, true),
    makeStructure('bima-house-e2', 'Casa da Avenida Central', 'house-coastal', 72, -4, -Math.PI * 0.5, p5.wall, p5.trim, p5.roof, true),
    makeStructure('bima-house-nw', 'Casa Esquina Norte Bimasakti', 'house-l', 24, -50, 0, p6.wall, p6.trim, p6.roof),
    makeStructure('bima-apts', 'Prédio Residencial Bimasakti', 'building-apartments', 74, -54, Math.PI, 0xd8cfc0, 0x566873, 0x4b5560),

    // === 6. FACTORY (East Industrial Sector — Warehouse + Apartments + 2 Houses) ===
    makeStructure('factory-main', 'Galpão Industrial (Factory)', 'building-factory', 292, -32, -Math.PI * 0.5, 0x8d99a3, 0x3b4856, 0x4d5b68),
    makeStructure('factory-apts', 'Escritórios · Factory', 'building-apartments', 282, -62, 0, 0xcfd4d8, 0x485866, 0x3c4752),
    makeStructure('factory-house-s', 'Casa Técnica · Factory', 'house-villa', 258, 4, Math.PI, p0.wall, p0.trim, p0.roof, true),
    makeStructure('factory-house-sw', 'Alojamento Sul · Factory', 'house-coastal', 232, -2, Math.PI, p2.wall, p2.trim, p2.roof),

    // === 7. VILAREJO POCHINOK (14 DENSELY CLUSTERED HOUSES ON A BROAD FLAT PLAIN!) ===
    // NW Village Block (4 houses)
    makeStructure('poch-01', 'Casa 01 · Pochinok', 'house-l', 184, 68, 0, 0xebd9bc, 0x7c5338, 0xa8432b, true),
    makeStructure('poch-02', 'Casa 02 · Pochinok', 'house-villa', 164, 68, 0, 0xe9cc82, 0x6b4c35, 0xa94228, true),
    makeStructure('poch-03', 'Casa 03 · Pochinok', 'house-coastal', 184, 48, 0, 0x8cc4be, 0xe8e0d0, 0x9b3e28, true),
    makeStructure('poch-04', 'Casa 04 · Pochinok', 'house-villa', 164, 48, 0, 0xdeb78d, 0x6c5240, 0xa6462b),
    // NE Village Block (4 houses)
    makeStructure('poch-05', 'Casa 05 · Pochinok', 'house-l', 226, 68, 0, 0xd0dac6, 0x5c6b57, 0x98412b, true),
    makeStructure('poch-06', 'Casa 06 · Pochinok', 'house-villa', 246, 68, 0, 0xebbda2, 0x734939, 0x9d3d26, true),
    makeStructure('poch-07', 'Casa 07 · Pochinok', 'house-coastal', 226, 48, 0, 0xa1c7d2, 0xeae4d6, 0xb0482b, true),
    makeStructure('poch-08', 'Casa 08 · Pochinok', 'house-l', 246, 48, 0, 0xebd9bc, 0x7c5338, 0xa8432b),
    // SW Village Block (3 houses)
    makeStructure('poch-09', 'Casa 09 · Pochinok', 'house-l', 184, 106, Math.PI, 0xe9cc82, 0x6b4c35, 0xa94228, true),
    makeStructure('poch-10', 'Casa 10 · Pochinok', 'house-coastal', 164, 106, Math.PI, 0x8cc4be, 0xe8e0d0, 0x9b3e28, true),
    makeStructure('poch-11', 'Casa 11 · Pochinok', 'house-villa', 184, 126, Math.PI, 0xdeb78d, 0x6c5240, 0xa6462b, true),
    // SE Village Block (3 houses)
    makeStructure('poch-12', 'Casa 12 · Pochinok', 'house-villa', 226, 106, Math.PI, 0xd0dac6, 0x5c6b57, 0x98412b, true),
    makeStructure('poch-13', 'Casa 13 · Pochinok', 'house-l', 246, 106, Math.PI, 0xebbda2, 0x734939, 0x9d3d26, true),
    makeStructure('poch-14', 'Casa 14 · Pochinok', 'house-coastal', 226, 126, Math.PI, 0xa1c7d2, 0xeae4d6, 0xb0482b, true),

    // === 7b. CASA JARDIM (casa nova e detalhada ao sul de Pochinok, com jardim, caminho de pedras e mesa externa) ===
    makeStructure('poch-garden', 'Casa Jardim · Pochinok', 'house-garden', 205, 152, Math.PI, 0xe8d9a0, 0x6b4c35, 0xa94228, true),

    // === 8. RENAN VILLAGE (Small Central Island with Bridges to the Offshore Oil Rig!) ===
    makeStructure('renan-house-nw', 'Casa Noroeste · Renan Village', 'house-coastal', RENAN_ISLAND_CENTER.x - 18, RENAN_ISLAND_CENTER.z - 18, 0, 0x94c9c2, 0xf2ebdd, 0xb34c2e, true),
    makeStructure('renan-house-ne', 'Sobrado Nordeste · Renan Village', 'house-villa', RENAN_ISLAND_CENTER.x + 18, RENAN_ISLAND_CENTER.z - 18, 0, 0xebd19c, 0x6c4f3d, 0xa44028, true),
    makeStructure('renan-house-sw', 'Casa da Lagoa · Renan Village', 'house-l', RENAN_ISLAND_CENTER.x - 18, RENAN_ISLAND_CENTER.z + 18, Math.PI, p6.wall, p6.trim, p6.roof, true),
    makeStructure('renan-house-se', 'Sobrado Sul · Renan Village', 'house-coastal', RENAN_ISLAND_CENTER.x + 18, RENAN_ISLAND_CENTER.z + 18, Math.PI, p5.wall, p5.trim, p5.roof),

    // === 9. PLATAFORMA DE PETRÓLEO (Massive Offshore Oil Rig at end of Central Island Bridge Chain!) ===
    makeStructure(
      'offshore-oil-rig',
      'Plataforma de Petróleo',
      'building-oilrig',
      OIL_RIG_CENTER.x,
      OIL_RIG_CENTER.z,
      0,
      0xd99b26,
      0x2c3b47,
      0xb83824,
      false,
      OIL_RIG_CENTER.deckY,
    ),

    // === 10. SCENIC ROADSIDE OUTPOSTS & PORTO DE BERMUDA (HARBOR + GIANT CARGO SHIP) ===
    makeStructure('north-outpost', 'Posto Norte', 'house-coastal', 48, -212, 0, p4.wall, p4.trim, p4.roof, true),
    makeStructure('sw-outpost', 'Casa da Baía Sudoeste', 'house-villa', -58, 178, Math.PI, p1.wall, p1.trim, p1.roof, true),
    makeStructure(
      'porto-bermuda',
      'Porto & Navio Cargueiro',
      'building-harbor',
      HARBOR_CENTER.x,
      HARBOR_CENTER.z,
      0,
      0x2b4c6f,
      0xd97706,
      0x991b1b,
      false,
      HARBOR_CENTER.dockY,
    ),

    // === 11. ILHA SENTOSA (Wide South Island across the Red Steel Truss Bridge) ===
    makeStructure('sentosa-apts', 'Prédio Costeiro Sentosa', 'building-apartments', 86, 324, 0, 0xdfd7ca, 0x456b7a, 0x46525c),
    makeStructure('sentosa-house-nw', 'Casa da Ponte Sentosa', 'house-villa', 16, 324, 0, p2.wall, p2.trim, p2.roof, true),
    makeStructure('sentosa-house-w', 'Casa da Praia Oeste · Sentosa', 'house-coastal', -26, 326, 0, 0x94c9c2, 0xf2ebdd, 0xb34c2e, true),
    makeStructure('sentosa-house-e', 'Sobrado Leste · Sentosa', 'house-l', 120, 324, 0, 0xebd19c, 0x6c4f3d, 0xa44028, true),
    makeStructure('sentosa-house-sw', 'Casa Sul Oeste · Sentosa', 'house-villa', 16, 360, Math.PI, p3.wall, p3.trim, p3.roof),
    makeStructure('sentosa-house-se', 'Casa Sul Leste · Sentosa', 'house-coastal', 80, 360, Math.PI, p0.wall, p0.trim, p0.roof),
    makeStructure('sentosa-house-farw', 'Bangalô Oeste · Sentosa', 'house-coastal', -62, 326, 0, p5.wall, p5.trim, p5.roof),

    // === 12. MERCADO DA ILHA (local novo: galpão + sobrados + casas com cerca) ===
    makeStructure('mercado-galpao', 'Galpão do Mercado', 'building-factory', 118, -196, 0, 0xb08968, 0x5c4234, 0x7f4f24),
    makeStructure('mercado-apts', 'Sobrados do Mercado', 'building-apartments', 152, -172, -Math.PI * 0.5, 0xe8dcc8, 0x6b5844, 0x8a5a3b),
    makeStructure('mercado-casa-w', 'Casa da Banca Oeste', 'house-l', 84, -168, Math.PI * 0.5, p0.wall, p0.trim, p0.roof, true),
    makeStructure('mercado-casa-e', 'Casa da Banca Leste', 'house-villa', 152, -140, -Math.PI * 0.5, p2.wall, p2.trim, p2.roof, true),
    makeStructure('mercado-casa-s', 'Casa da Praça do Mercado', 'house-coastal', 102, -138, Math.PI, p4.wall, p4.trim, p4.roof, true),
    makeStructure('mercado-casa-sw', 'Armazém do Mercado', 'house-l', 78, -196, 0, p6.wall, p6.trim, p6.roof),

    // === 13. VILA DO FAROL (local novo costeiro: casas agrupadas + praça) ===
    makeStructure('farol-casa-nw', 'Casa do Faroleiro', 'house-l', 132, 210, 0, 0xf2e8cf, 0x38618c, 0xb23a2e, true),
    makeStructure('farol-casa-ne', 'Sobrado da Maré', 'house-villa', 184, 210, 0, p2.wall, p2.trim, p2.roof, true),
    makeStructure('farol-casa-w', 'Casa da Rede', 'house-coastal', 126, 238, Math.PI * 0.5, p5.wall, p5.trim, p5.roof, true),
    makeStructure('farol-casa-e', 'Casa do Porto Pequeno', 'house-l', 190, 238, -Math.PI * 0.5, p1.wall, p1.trim, p1.roof, true),
    makeStructure('farol-casa-s', 'Bangalô da Praia', 'house-coastal', 158, 262, Math.PI, p3.wall, p3.trim, p3.roof),
    // Parte 14: refinamento — posto de resgate e armazém da praça (colisão/loot)
    makeStructure('farol-resgate', 'Posto de Resgate do Farol', 'house-villa', 158, 282, Math.PI, 0xf8fafc, 0xb91c1c, 0x7f1d1d, true),
    makeStructure('mercado-armazem-n', 'Armazém Norte do Mercado', 'house-l', 118, -224, 0, p1.wall, p1.trim, p1.roof),
  ];

  const pickCarColor = (kind: VehicleKind) => {
    const arr = VEHICLE_COLORS[kind];
    return arr[Math.floor(rand() * arr.length)];
  };
  const vehYawJitter = () => (rand() - 0.5) * 0.2;

  const vehicles: VehicleDef[] = [
    // Vila Bimasakti (2-seater cars + Moto right near spawn!)
    { id: 'veh-bima-pickup', kind: 'pickup', name: 'Caminhonete Azul', x: 42.5, z: 6, rotY: 0.08 + vehYawJitter(), color: pickCarColor('pickup'), seats: 2 },
    { id: 'veh-bima-sports', kind: 'sports', name: 'Esportivo Central', x: 53.5, z: -8, rotY: Math.PI - 0.1 + vehYawJitter(), color: pickCarColor('sports'), seats: 2 },
    { id: 'veh-bima-jeep', kind: 'jeep', name: 'Jipe Bimasakti', x: 54, z: 32, rotY: -0.22 + vehYawJitter(), color: pickCarColor('jeep'), seats: 2 },
    { id: 'veh-bima-moto', kind: 'moto', name: 'Moto Esportiva', x: 53.5, z: 18, rotY: Math.PI + 0.12, color: pickCarColor('moto'), seats: 2 },
    // Vilarejo Pochinok (dense village vehicles!)
    { id: 'veh-poch-tuktuk', kind: 'tuktuk', name: 'Tuk-Tuk Pochinok', x: 199, z: 96, rotY: 0.25 + vehYawJitter(), color: pickCarColor('tuktuk'), seats: 2 },
    { id: 'veh-poch-sports', kind: 'sports', name: 'Esportivo Pochinok', x: 211, z: 78, rotY: Math.PI + 0.12, color: 0xc92525, seats: 2 },
    { id: 'veh-poch-pickup', kind: 'pickup', name: 'Picape do Vilarejo', x: 211, z: 126, rotY: -0.15 + vehYawJitter(), color: pickCarColor('pickup'), seats: 2 },
    { id: 'veh-poch-jeep', kind: 'jeep', name: 'Jipe da Praça', x: 146, z: 82, rotY: Math.PI * 0.5 + vehYawJitter(), color: pickCarColor('jeep'), seats: 2 },
    { id: 'veh-poch-moto', kind: 'moto', name: 'Moto Pochinok', x: 198, z: 112, rotY: Math.PI - 0.14, color: pickCarColor('moto'), seats: 2 },
    // Peak
    { id: 'veh-peak-jeep', kind: 'jeep', name: 'Jipe de Peak', x: -24, z: -108, rotY: 0.35 + vehYawJitter(), color: pickCarColor('jeep'), seats: 2 },
    { id: 'veh-peak-sports', kind: 'sports', name: 'Cupê da Colina', x: -6, z: -120, rotY: -Math.PI * 0.5 + vehYawJitter(), color: pickCarColor('sports'), seats: 2 },
    { id: 'veh-peak-moto', kind: 'moto', name: 'Moto da Colina', x: -18, z: -98, rotY: Math.PI * 0.72, color: pickCarColor('moto'), seats: 2 },
    // Observatório
    { id: 'veh-obs-jeep', kind: 'jeep', name: 'Jipe do Observatório', x: -230, z: -132, rotY: -0.35 + vehYawJitter(), color: pickCarColor('jeep'), seats: 2 },
    { id: 'veh-obs-pickup', kind: 'pickup', name: 'Picape Científica', x: -246, z: -138, rotY: 0.22 + vehYawJitter(), color: pickCarColor('pickup'), seats: 2 },
    // Mill
    { id: 'veh-mill-truck', kind: 'truck', name: 'Caminhão de Mill', x: 246, z: -138, rotY: Math.PI * 0.15, color: pickCarColor('truck'), seats: 2 },
    { id: 'veh-mill-pickup', kind: 'pickup', name: 'Caminhonete Mill', x: 230, z: -128, rotY: -0.3 + vehYawJitter(), color: pickCarColor('pickup'), seats: 2 },
    // Clock Tower
    { id: 'veh-clock-sports', kind: 'sports', name: 'Esportivo Vermelho', x: -212, z: -18, rotY: -Math.PI * 0.46, color: 0xc92525, seats: 2 },
    { id: 'veh-clock-pickup', kind: 'pickup', name: 'Caminhonete Oeste', x: -196, z: -30, rotY: Math.PI * 0.52, color: pickCarColor('pickup'), seats: 2 },
    { id: 'veh-clock-moto', kind: 'moto', name: 'Moto Clock Tower', x: -202, z: -36, rotY: -0.25, color: pickCarColor('moto'), seats: 2 },
    // Factory
    { id: 'veh-factory-truck', kind: 'truck', name: 'Caminhão Industrial', x: 268, z: -14, rotY: Math.PI * 0.45, color: pickCarColor('truck'), seats: 2 },
    { id: 'veh-factory-jeep', kind: 'jeep', name: 'Jipe da Factory', x: 268, z: -36, rotY: -0.35, color: pickCarColor('jeep'), seats: 2 },
    // Renan Village Central Island
    { id: 'veh-renan-tuktuk', kind: 'tuktuk', name: 'Tuk-Tuk Renan Village', x: -90, z: 66, rotY: Math.PI * 0.4, color: 0xdba523, seats: 2 },
    { id: 'veh-renan-jeep', kind: 'jeep', name: 'Jipe da Ilha Central', x: -78, z: 80, rotY: -0.45, color: pickCarColor('jeep'), seats: 2 },
    { id: 'veh-renan-moto', kind: 'moto', name: 'Moto Ilha Central', x: -66, z: 76, rotY: -Math.PI * 0.5, color: pickCarColor('moto'), seats: 2 },
    // Parked ON the Offshore Oil Rig Bridge!
    {
      id: 'veh-oilbridge-pickup',
      kind: 'pickup',
      name: 'Picape na Ponte Oceânica',
      x: -196,
      z: 70.5,
      rotY: -Math.PI * 0.5 + 0.08,
      color: 0xd68c1c,
      seats: 2,
      overrideY: getBridgeDeckHeightAt(-196, 70.5) ?? OIL_RIG_CENTER.deckY,
    },
    // Tactical Helicopter parked on the Offshore Oil Rig Helipad ("Plataforma de Petróleo")!
    {
      id: 'heli-oilrig',
      kind: 'helicopter',
      name: 'Helicóptero Tático',
      x: OIL_RIG_CENTER.x - 10.5,
      z: OIL_RIG_CENTER.z - 8.65,
      rotY: Math.PI * 0.48,
      color: 0x3b4d3b,
      seats: 2,
      overrideY: OIL_RIG_CENTER.deckY + 8.4,
    },
    // Parked ON the Southern Steel Truss Bridge!
    {
      id: 'veh-bridge-sports',
      kind: 'sports',
      name: 'Esportivo na Ponte Sul',
      x: BRIDGE_CONFIG.centerX - 2.6,
      z: 226,
      rotY: 0.14,
      color: 0xd62e24,
      seats: 2,
      overrideY: getBridgeDeckHeightAt(BRIDGE_CONFIG.centerX - 2.6, 226) ?? BRIDGE_CONFIG.deckY,
    },
    {
      id: 'veh-bridge-pickup',
      kind: 'pickup',
      name: 'Caminhonete na Ponte Sul',
      x: BRIDGE_CONFIG.centerX + 2.5,
      z: 262,
      rotY: Math.PI - 0.18,
      color: 0x2565a8,
      seats: 2,
      overrideY: getBridgeDeckHeightAt(BRIDGE_CONFIG.centerX + 2.5, 262) ?? BRIDGE_CONFIG.deckY,
    },
    // Ilha Sentosa
    { id: 'veh-sentosa-tuktuk', kind: 'tuktuk', name: 'Tuk-Tuk Sentosa', x: 38, z: 338, rotY: Math.PI * 0.4, color: 0xdba523, seats: 2 },
    { id: 'veh-sentosa-sports', kind: 'sports', name: 'Cupê Costeiro', x: 58, z: 350, rotY: -Math.PI * 0.52, color: 0x1e8394, seats: 2 },
    { id: 'veh-sentosa-moto', kind: 'moto', name: 'Moto Sentosa', x: 54, z: 322, rotY: 0.15, color: pickCarColor('moto'), seats: 2 },
    // Barcos dirigíveis na água (Sentosa sul + canal oeste)
    { id: 'boat-sentosa', kind: 'boat', name: 'Lancha do Canal Sul', x: -168, z: 200, rotY: 0.2, color: 0x1e7e91, seats: 2, overrideY: WATER_LEVEL + 0.15 },
    { id: 'boat-oeste', kind: 'boat', name: 'Lancha da Plataforma', x: -300, z: 72, rotY: -0.6, color: 0xc92525, seats: 2, overrideY: WATER_LEVEL + 0.15 },
    // Parte 14: resgate no Farol + picape no Mercado
    { id: 'veh-farol-pickup', kind: 'pickup', name: 'Picape de Resgate', x: 146, z: 272, rotY: 0.3, color: 0xb91c1c, seats: 2 },
    { id: 'veh-mercado-moto', kind: 'moto', name: 'Moto do Mercado', x: 128, z: -158, rotY: -0.4, color: pickCarColor('moto'), seats: 2 },
    // v30: veículos na entrada do parque (ponta leste)
    { id: 'veh-parque-sports', kind: 'sports', name: 'Esportivo do Parque', x: 292, z: 338, rotY: Math.PI * 0.5, color: 0xec4899, seats: 2 },
    { id: 'veh-parque-moto', kind: 'moto', name: 'Moto do Parque', x: 292, z: 354, rotY: -Math.PI * 0.5, color: pickCarColor('moto'), seats: 2 },
    { id: 'boat-parque', kind: 'boat', name: 'Lancha do Parque', x: 408, z: 462, rotY: 0.3, color: 0xfacc15, seats: 2, overrideY: WATER_LEVEL + 0.15 },
  ];

  // 9 Long-Range Functional Ziplines (verified clear of all buildings, roofs, fences & roads!)
  const ziplines: ZiplineDef[] = [
    makeZipline('zip-obs-clock', 'Tirolesa Observatório → Clock Tower', 'Observatório', 'Clock Tower', -236, -104, -218, -38, 2.2, 32),
    makeZipline('zip-obs-peak', 'Tirolesa Observatório → Peak', 'Observatório', 'Peak', -200, -114, -62, -124, 2.2, 32),
    makeZipline('zip-mill-factory', 'Tirolesa Mill → Factory', 'Mill', 'Factory', 236, -104, 246, -42, 2.2, 32),
    makeZipline('zip-peak-bima', 'Tirolesa Peak → Vila Bimasakti', 'Peak', 'Vila Bimasakti', 34, -92, 57.5, 8, 2.0, 30),
    makeZipline('zip-peak-clock', 'Tirolesa Peak → Clock Tower', 'Peak', 'Clock Tower', -54, -96, -172, -32, 2.4, 32),
    makeZipline('zip-bima-renan', 'Tirolesa Bimasakti → Renan Village', 'Vila Bimasakti', 'Renan Village', 16, 48, -53, 61, 1.8, 29),
    makeZipline('zip-renan-bridge', 'Tirolesa Renan Village → Ponte Sul', 'Renan Village', 'Ponte Sul', -56, 92, 26, 166, 1.3, 30),
    makeZipline('zip-factory-poch', 'Tirolesa Factory → Pochinok', 'Factory', 'Vilarejo Pochinok', 260, 18, 224, 34, 1.6, 28),
    makeZipline('zip-sentosa-poch', 'Tirolesa do Mar (Sentosa ↔ Pochinok)', 'Ilha Sentosa', 'Vilarejo Pochinok', 102, 304, 192, 160, 4.0, 36),
    makeZipline('zip-sentosa-parque', 'Tirolesa Sentosa → Parque Estrela do Sul', 'Ilha Sentosa', 'Parque Estrela do Sul', 210, 332, 318, 332, 2.0, 32),
  ];

  // 8 Functional battle royale Launch Pads ("Lançadores") across the giant map!
  const launchPads: LaunchPadDef[] = [
    makeLaunchPad('lp-bima-peak', 'Lançador Bimasakti → Peak', 'Vila Bimasakti', 'Peak', 36, -6, -14, -96, 30),
    makeLaunchPad('lp-peak-obs', 'Lançador Peak → Observatório', 'Peak', 'Observatório', -36, -128, -214, -126, 34),
    makeLaunchPad('lp-obs-clock', 'Lançador Observatório → Clock Tower', 'Observatório', 'Clock Tower', -224, -122, -196, -18, 28),
    makeLaunchPad('lp-clock-renan', 'Lançador Clock Tower → Renan Village', 'Clock Tower', 'Renan Village', -192, -6, -84, 62, 30),
    makeLaunchPad('lp-renan-oilrig', 'Lançador Renan → Plataforma', 'Renan Village', 'Plataforma de Petróleo', -116, 60, -273, 72, 36, undefined, OIL_RIG_CENTER.deckY + 0.15),
    makeLaunchPad('lp-oilrig-renan', 'Lançador Plataforma → Renan Village', 'Plataforma de Petróleo', 'Renan Village', -277, 82.5, -96, 72, 36, OIL_RIG_CENTER.deckY + 0.15),
    makeLaunchPad('lp-poch-sentosa', 'Lançador Pochinok → Ilha Sentosa', 'Vilarejo Pochinok', 'Ilha Sentosa', 206, 162, 66, 326, 42),
    makeLaunchPad('lp-sentosa-poch', 'Lançador Sentosa → Pochinok', 'Ilha Sentosa', 'Vilarejo Pochinok', 66, 314, 198, 134, 42),
    makeLaunchPad('lp-parque-sentosa', 'Lançador Parque → Ilha Sentosa', 'Parque Estrela do Sul', 'Ilha Sentosa', 330, 322, 196, 330, 36),
  ];

  STRUCTURES = structures;
  VEHICLES = vehicles;
  ZIPLINES = ziplines;
  LAUNCH_PADS = launchPads;

  const colliders = buildWorldColliders(structures, vehicles, launchPads, ziplines);
  return {
    seed,
    mapId: 'bermuda',
    pois: POIS,
    structures,
    vehicles,
    ziplines,
    launchPads,
    colliders,
  };
}

function generateValeBlueprint(seed: number): WorldBlueprint {
  const rand = seededRand(seed ^ 0x9a1e);
  // Paleta basalto/cinza/ferrugem/brasa (original)
  const P = [
    { wall: 0x4a4038, trim: 0x2b2118, roof: 0x8a3324 },
    { wall: 0x5c4a3a, trim: 0x33241a, roof: 0x6e2a1e },
    { wall: 0x3f4448, trim: 0xd97706, roof: 0x374151 },
    { wall: 0x6b5a49, trim: 0x3a2c20, roof: 0x9a3b26 },
    { wall: 0x54423a, trim: 0xf59e0b, roof: 0x4a2c20 },
    { wall: 0x65584c, trim: 0x292524, roof: 0x7c2d12 },
  ];
  const pal = (i: number) => P[i % P.length];
  const S = (id: string, name: string, kind: StructureDef['kind'], x: number, z: number, rot: number, i: number, fence = false) =>
    makeStructure(`vale-${id}`, name, kind, x, z, rot, pal(i).wall, pal(i).trim, pal(i).roof, fence);
  const structures: StructureDef[] = [
    // Forja Central
    S('forja-main', 'Galpão da Forja', 'building-factory', 48, -52, 0, 2),
    S('forja-apts', 'Prédio dos Ferreiros', 'building-apartments', 78, -20, -Math.PI * 0.5, 0),
    S('forja-w', 'Casa da Chaminé', 'house-l', 20, -6, Math.PI * 0.5, 3, true),
    S('forja-e', 'Sobrado da Brasa', 'house-villa', 78, 8, -Math.PI * 0.5, 4, true),
    S('forja-s', 'Depósito de Carvão', 'house-coastal', 34, 22, Math.PI, 5, true),
    S('forja-nw', 'Casa do Ferreiro', 'house-villa', 16, -44, 0, 1),
    // Torre da Brasa (colina)
    S('torre-main', 'Torre da Brasa', 'building-clocktower', -16, -140, 0, 2),
    S('torre-w', 'Casa do Vigia', 'house-villa', -46, -128, 0, 0, true),
    S('torre-e', 'Sobrado da Encosta', 'house-l', 16, -128, 0, 3, true),
    S('torre-s', 'Casa Mirante da Brasa', 'house-coastal', -10, -84, Math.PI, 4),
    // Vila das Cinzas (densa)
    S('cinzas-01', 'Casa Basalto 01', 'house-l', 184, 64, 0, 0, true),
    S('cinzas-02', 'Casa Basalto 02', 'house-villa', 164, 64, 0, 1, true),
    S('cinzas-03', 'Casa Basalto 03', 'house-coastal', 226, 64, 0, 2, true),
    S('cinzas-04', 'Casa Basalto 04', 'house-l', 246, 64, 0, 3),
    S('cinzas-05', 'Casa Basalto 05', 'house-villa', 184, 108, Math.PI, 4, true),
    S('cinzas-06', 'Casa Basalto 06', 'house-l', 226, 108, Math.PI, 5, true),
    S('cinzas-07', 'Casa Basalto 07', 'house-coastal', 205, 130, Math.PI, 0, true),
    // Fundição Leste
    S('fund-main', 'Fundição Leste', 'building-factory', 290, -30, -Math.PI * 0.5, 2),
    S('fund-apts', 'Escritórios da Fundição', 'building-apartments', 282, -64, 0, 3),
    S('fund-s', 'Casa Técnica da Fundição', 'house-villa', 256, 6, Math.PI, 1, true),
    S('fund-sw', 'Alojamento da Escória', 'house-coastal', 232, 0, Math.PI, 4),
    // Porto de Cinzas
    S('porto-torre', 'Torre do Porto de Cinzas', 'building-clocktower', -236, -14, Math.PI * 0.5, 5),
    S('porto-n', 'Armazém Norte', 'house-l', -198, -56, 0, 0, true),
    S('porto-s', 'Armazém Sul', 'house-l', -206, 8, Math.PI, 1, true),
    S('porto-e', 'Sobrado do Cais Seco', 'house-villa', -174, -6, Math.PI, 2, true),
    // Cratera do Mercado
    S('cratera-galpao', 'Galpão da Cratera', 'building-factory', 118, -196, 0, 4),
    S('cratera-apts', 'Sobrados da Cinza', 'building-apartments', 152, -172, -Math.PI * 0.5, 0),
    S('cratera-w', 'Casa da Banca Queimada', 'house-l', 84, -168, Math.PI * 0.5, 3, true),
    S('cratera-s', 'Casa da Praça Cinzenta', 'house-coastal', 102, -138, Math.PI, 5, true),
    // Campo de Escória
    S('campo-01', 'Casa da Escória', 'house-l', 24, 104, Math.PI * 0.5, 1, true),
    S('campo-02', 'Sobrado do Campo', 'house-villa', 74, 104, -Math.PI * 0.5, 2, true),
    S('campo-03', 'Casa do Depósito', 'house-coastal', 48, 148, Math.PI, 0, true),
    S('campo-04', 'Bangalô da Cinza', 'house-villa', 16, 140, Math.PI, 4),
    // Mina Cinzenta
    S('mina-main', 'Galpão da Mina', 'building-factory', -150, -148, 0, 3),
    S('mina-w', 'Casa do Mineiro', 'house-villa', -184, -116, Math.PI * 0.5, 0, true),
    S('mina-e', 'Sobrado do Poço', 'house-l', -116, -116, -Math.PI * 0.5, 5, true),
    S('mina-s', 'Depósito de Minério', 'house-coastal', -150, -92, Math.PI, 2),
    // Estação Carvão
    S('estacao-apts', 'Prédio da Estação', 'building-apartments', 150, 2, 0, 2),
    S('estacao-w', 'Casa da Plataforma', 'house-l', 122, 36, Math.PI * 0.5, 4, true),
    S('estacao-e', 'Sobrado do Carvão', 'house-villa', 180, 36, -Math.PI * 0.5, 1, true),
    S('estacao-s', 'Casa do Sinal', 'house-coastal', 150, 62, Math.PI, 3),
    // Alto-Forno
    S('alto-main', 'Alto-Forno', 'building-observatory', -60, -196, 0, 2),
    S('alto-w', 'Casa do Operador', 'house-villa', -94, -168, Math.PI * 0.5, 0, true),
    S('alto-e', 'Sobrado da Chaminé Alta', 'house-l', -26, -168, -Math.PI * 0.5, 4, true),
    S('alto-s', 'Depósito do Alto-Forno', 'house-coastal', -60, -142, Math.PI, 5),
    // Usina da Lava — sudoeste, loot quente e luta de perto
    S('usina-main', 'Galpão da Usina da Lava', 'building-factory', -80, -30, 0, 2),
    S('usina-apts', 'Torre das Turbinas', 'building-apartments', -48, 2, -Math.PI * 0.5, 4),
    S('usina-w', 'Casa do Operador da Usina', 'house-villa', -114, -2, Math.PI * 0.5, 0, true),
    S('usina-s', 'Depósito de Enxofre', 'house-coastal', -80, 18, Math.PI, 5, true),
    S('usina-e', 'Sobrado do Canal de Lava', 'house-l', -46, 18, Math.PI, 3, true),
  ];
  const vc = (kind: VehicleKind) => VEHICLE_COLORS[kind][Math.floor(rand() * VEHICLE_COLORS[kind].length)];
  const vehicles: VehicleDef[] = [
    { id: 'vale-veh-forja-pickup', kind: 'pickup', name: 'Picape da Forja', x: 42, z: -14, rotY: 0.1, color: vc('pickup'), seats: 2 },
    { id: 'vale-veh-forja-moto', kind: 'moto', name: 'Moto da Brasa', x: 56, z: -18, rotY: Math.PI, color: vc('moto'), seats: 2 },
    { id: 'vale-veh-torre-jeep', kind: 'jeep', name: 'Jipe da Torre', x: -24, z: -104, rotY: 0.3, color: vc('jeep'), seats: 2 },
    { id: 'vale-veh-cinzas-tuktuk', kind: 'tuktuk', name: 'Tuk-Tuk das Cinzas', x: 199, z: 86, rotY: 0.2, color: vc('tuktuk'), seats: 2 },
    { id: 'vale-veh-cinzas-sports', kind: 'sports', name: 'Esportivo Cinzento', x: 213, z: 78, rotY: Math.PI, color: 0x374151, seats: 2 },
    { id: 'vale-veh-fund-truck', kind: 'truck', name: 'Caminhão da Fundição', x: 264, z: -12, rotY: Math.PI * 0.45, color: vc('truck'), seats: 2 },
    { id: 'vale-veh-porto-sports', kind: 'sports', name: 'Cupê do Porto Seco', x: -212, z: -18, rotY: -Math.PI * 0.46, color: 0x9a3412, seats: 2 },
    { id: 'vale-veh-cratera-pickup', kind: 'pickup', name: 'Picape da Cratera', x: 118, z: -156, rotY: 0.2, color: vc('pickup'), seats: 2 },
    { id: 'vale-veh-campo-jeep', kind: 'jeep', name: 'Jipe da Escória', x: 56, z: 124, rotY: -0.3, color: vc('jeep'), seats: 2 },
    { id: 'vale-veh-mina-truck', kind: 'truck', name: 'Caminhão da Mina', x: -138, z: -124, rotY: 0.4, color: vc('truck'), seats: 2 },
    { id: 'vale-veh-estacao-moto', kind: 'moto', name: 'Moto da Estação', x: 156, z: 38, rotY: -0.2, color: vc('moto'), seats: 2 },
    { id: 'vale-veh-alto-jeep', kind: 'jeep', name: 'Jipe do Alto-Forno', x: -52, z: -176, rotY: 0.5, color: vc('jeep'), seats: 2 },
    { id: 'vale-veh-usina-truck', kind: 'truck', name: 'Caminhão da Usina', x: -68, z: -10, rotY: 0.2, color: 0x7c2d12, seats: 2 },
    { id: 'vale-veh-usina-moto', kind: 'moto', name: 'Moto da Lava', x: -92, z: -6, rotY: Math.PI, color: vc('moto'), seats: 2 },
  ];
  const ziplines: ZiplineDef[] = [
    makeZipline('vale-zip-torre-forja', 'Tirolesa Torre → Forja', 'Torre da Brasa', 'Forja Central', 20, -96, 44, -34, 2.0, 30),
    makeZipline('vale-zip-alto-mina', 'Tirolesa Alto-Forno → Mina', 'Alto-Forno', 'Mina Cinzenta', -84, -170, -132, -132, 2.0, 30),
    makeZipline('vale-zip-cratera-fund', 'Tirolesa Cratera → Fundição', 'Cratera do Mercado', 'Fundição Leste', 160, -150, 240, -48, 2.2, 32),
    makeZipline('vale-zip-porto-torre', 'Tirolesa Porto → Torre', 'Porto de Cinzas', 'Torre da Brasa', -172, -32, -54, -104, 2.2, 32),
    makeZipline('vale-zip-estacao-cinzas', 'Tirolesa Estação → Vila das Cinzas', 'Estação Carvão', 'Vila das Cinzas', 172, 52, 200, 72, 1.6, 28),
    makeZipline('vale-zip-campo-forja', 'Tirolesa Campo → Forja', 'Campo de Escória', 'Forja Central', 48, 96, 48, 8, 1.8, 29),
    makeZipline('vale-zip-usina-campo', 'Tirolesa Usina → Campo', 'Usina da Lava', 'Campo de Escória', -52, -2, 24, 112, 1.8, 30),
  ];
  const launchPads: LaunchPadDef[] = [
    makeLaunchPad('vale-lp-forja-torre', 'Lançador Forja → Torre', 'Forja Central', 'Torre da Brasa', 36, -30, -14, -100, 30),
    makeLaunchPad('vale-lp-torre-alto', 'Lançador Torre → Alto-Forno', 'Torre da Brasa', 'Alto-Forno', -34, -126, -58, -164, 32),
    makeLaunchPad('vale-lp-mina-porto', 'Lançador Mina → Porto', 'Mina Cinzenta', 'Porto de Cinzas', -166, -104, -198, -36, 30),
    makeLaunchPad('vale-lp-fund-cinzas', 'Lançador Fundição → Vila das Cinzas', 'Fundição Leste', 'Vila das Cinzas', 248, -2, 214, 70, 32),
    makeLaunchPad('vale-lp-cinzas-estacao', 'Lançador Vila das Cinzas → Estação', 'Vila das Cinzas', 'Estação Carvão', 190, 96, 158, 44, 28),
    makeLaunchPad('vale-lp-campo-cinzas', 'Lançador Campo → Vila das Cinzas', 'Campo de Escória', 'Vila das Cinzas', 70, 132, 190, 104, 34),
    makeLaunchPad('vale-lp-usina-porto', 'Lançador Usina → Porto de Cinzas', 'Usina da Lava', 'Porto de Cinzas', -100, -18, -196, 2, 32),
  ];
  STRUCTURES = structures;
  VEHICLES = vehicles;
  ZIPLINES = ziplines;
  LAUNCH_PADS = launchPads;
  const colliders = buildWorldColliders(structures, vehicles, launchPads, ziplines);
  return { seed, mapId: 'vale', pois: VALE_POIS, structures, vehicles, ziplines, launchPads, colliders };
}


function generateAuroraBlueprint(seed: number): WorldBlueprint {
  const rand = seededRand(seed ^ 0xa440);
  const P = [
    { wall: 0xfdf6e3, trim: 0x0e7490, roof: 0xc2410c },
    { wall: 0xbae6fd, trim: 0x1e3a8a, roof: 0x9a3412 },
    { wall: 0xfde68a, trim: 0x92400e, roof: 0x7c2d12 },
    { wall: 0xbbf7d0, trim: 0x166534, roof: 0xa16207 },
    { wall: 0xfbcfe8, trim: 0x9d174d, roof: 0x831843 },
    { wall: 0xe0e7ff, trim: 0x3730a3, roof: 0x312e81 },
  ];
  const pal = (i: number) => P[i % P.length];
  const S = (id: string, name: string, kind: StructureDef['kind'], x: number, z: number, rot: number, i: number, fence = false) =>
    makeStructure(`aurora-${id}`, name, kind, x, z, rot, pal(i).wall, pal(i).trim, pal(i).roof, fence);
  const structures: StructureDef[] = [
    S('porto-galpao','Galpao do Porto Aurora','building-factory',48,314,0,1),
    S('porto-apts','Predio do Cais','building-apartments',82,340,-Math.PI*0.5,0),
    S('porto-w','Casa do Marinheiro','house-coastal',16,344,Math.PI*0.5,2,true),
    S('porto-e','Sobrado da Marina','house-villa',84,368,Math.PI,3,true),
    S('porto-s','Casa da Praia do Porto','house-l',40,372,Math.PI,4,true),
    S('farol-torre','Farol Aurora','building-clocktower',158,224,0,0),
    S('farol-nw','Casa do Faroleiro','house-l',128,214,0,1,true),
    S('farol-ne','Sobrado da Mare','house-villa',190,214,0,2,true),
    S('farol-w','Casa da Rede','house-coastal',124,248,Math.PI*0.5,3,true),
    S('farol-e','Casa do Porto Pequeno','house-l',194,248,-Math.PI*0.5,4,true),
    S('farol-s','Bangalo Aurora','house-coastal',158,270,Math.PI,5),
    S('sol-01','Casa Clara 01','house-l',178,70,0,0,true),
    S('sol-02','Casa Clara 02','house-villa',206,66,0,1,true),
    S('sol-03','Casa Clara 03','house-coastal',234,70,0,2,true),
    S('sol-04','Casa Clara 04','house-l',178,118,Math.PI,3,true),
    S('sol-05','Casa Clara 05','house-villa',234,118,Math.PI,4,true),
    S('sol-06','Mercado da Vila do Sol','house-l',206,140,Math.PI,5,true),
    S('cabo-torre','Mirante do Cabo','building-clocktower',356,52,0,2),
    S('cabo-w','Casa do Cabo','house-villa',326,84,Math.PI*0.5,0,true),
    S('cabo-s','Deposito do Cabo','house-coastal',356,98,Math.PI,1),
    S('praca-apts','Predio da Praca','building-apartments',72,-16,-Math.PI*0.5,5),
    S('praca-w','Casa da Praca','house-l',20,2,Math.PI*0.5,0,true),
    S('praca-e','Sobrado Central','house-villa',76,22,-Math.PI*0.5,1,true),
    S('praca-s','Mercado Central','house-coastal',44,36,Math.PI,2,true),
    S('vento-torre','Torre do Vento','building-clocktower',-16,-132,0,3),
    S('vento-w','Casa do Vigia do Vento','house-villa',-48,-116,0,4,true),
    S('vento-e','Sobrado da Encosta','house-l',18,-116,0,5,true),
    S('docas-torre','Torre das Docas','building-clocktower',-228,-14,Math.PI*0.5,1),
    S('docas-n','Armazem das Docas Norte','house-l',-192,-54,0,2,true),
    S('docas-s','Armazem das Docas Sul','house-l',-200,12,Math.PI,3,true),
    S('fab-main','Fabrica do Sol','building-factory',286,-30,-Math.PI*0.5,4),
    S('fab-apts','Escritorios da Fabrica','building-apartments',278,-68,0,5),
    S('fab-s','Casa Tecnica','house-villa',250,8,Math.PI,0,true),
    S('mercado-galpao','Galpao do Mercado Norte','building-factory',118,-194,0,1),
    S('mercado-apts','Sobrados do Mercado','building-apartments',152,-170,-Math.PI*0.5,2),
    S('mercado-w','Casa da Banca','house-l',84,-166,Math.PI*0.5,3,true),
    S('meio-01','Casa da Ilha do Meio','house-l',-80,58,0,4,true),
    S('meio-02','Sobrado da Lagoa','house-villa',-48,58,0,5,true),
    S('meio-03','Casa do Barqueiro','house-coastal',-64,92,Math.PI,0,true),
    S('obs-main','Observatorio Aurora','building-observatory',-150,-152,0,1),
    S('obs-w','Casa do Astronomo','house-villa',-184,-120,Math.PI*0.5,2,true),
    S('obs-e','Sobrado das Antenas','house-l',-116,-120,-Math.PI*0.5,3,true),
    S('praia-01','Casa de Praia 01','house-coastal',164,330,0,4,true),
    S('praia-02','Casa de Praia 02','house-l',212,330,0,5,true),
    S('praia-03','Bangalo da Praia Sul','house-coastal',188,366,Math.PI,0,true),
  ];
  const vc = (kind: VehicleKind) => VEHICLE_COLORS[kind][Math.floor(rand() * VEHICLE_COLORS[kind].length)];
  const vehicles: VehicleDef[] = [
    { id:'aurora-veh-porto',kind:'pickup',name:'Picape do Porto',x:58,z:332,rotY:0.2,color:vc('pickup'),seats:2 },
    { id:'aurora-veh-farol',kind:'moto',name:'Moto do Farol',x:146,z:256,rotY:0.4,color:vc('moto'),seats:2 },
    { id:'aurora-veh-sol',kind:'tuktuk',name:'Tuk-Tuk da Vila do Sol',x:206,z:94,rotY:0.1,color:vc('tuktuk'),seats:2 },
    { id:'aurora-veh-cabo',kind:'sports',name:'Esportivo do Cabo',x:344,z:76,rotY:Math.PI,color:0x0e7490,seats:2 },
    { id:'aurora-veh-praca',kind:'jeep',name:'Jipe da Praca',x:52,z:14,rotY:-0.2,color:vc('jeep'),seats:2 },
    { id:'aurora-veh-vento',kind:'jeep',name:'Jipe do Vento',x:-26,z:-104,rotY:0.3,color:vc('jeep'),seats:2 },
    { id:'aurora-veh-docas',kind:'truck',name:'Caminhao das Docas',x:-206,z:-8,rotY:0.5,color:vc('truck'),seats:2 },
    { id:'aurora-veh-fab',kind:'truck',name:'Caminhao da Fabrica',x:262,z:-10,rotY:0.4,color:vc('truck'),seats:2 },
    { id:'aurora-veh-mercado',kind:'pickup',name:'Picape do Mercado',x:122,z:-154,rotY:0.2,color:vc('pickup'),seats:2 },
    { id:'aurora-veh-praia',kind:'sports',name:'Cupe da Praia Sul',x:196,z:348,rotY:Math.PI,color:0xf59e0b,seats:2 },
    { id:'aurora-boat-farol',kind:'boat',name:'Lancha do Farol',x:104,z:238,rotY:0.3,color:0x0e7490,seats:2,overrideY:WATER_LEVEL+0.15 },
  ];
  const ziplines: ZiplineDef[] = [
    makeZipline('aurora-zip-vento-praca','Tirolesa Vento -> Praca','Torre do Vento','Praca Central',8,-96,42,-8,2,30),
    makeZipline('aurora-zip-mercado-sol','Tirolesa Mercado -> Vila do Sol','Mercado Norte','Vila do Sol',150,-140,196,62,2.2,32),
    makeZipline('aurora-zip-farol-porto','Tirolesa Farol -> Porto','Farol Aurora','Porto Aurora',140,262,66,318,2,32),
    makeZipline('aurora-zip-docas-meio','Tirolesa Docas -> Ilha do Meio','Docas do Oeste','Ilha do Meio',-176,-2,-88,58,2,30),
  ];
  const launchPads: LaunchPadDef[] = [
    makeLaunchPad('aurora-lp-praca-sol','Lancador Praca -> Vila do Sol','Praca Central','Vila do Sol',64,28,192,84,32),
    makeLaunchPad('aurora-lp-sol-cabo','Lancador Vila do Sol -> Cabo','Vila do Sol','Cabo Leste',238,92,340,76,30),
    makeLaunchPad('aurora-lp-porto-farol','Lancador Porto -> Farol','Porto Aurora','Farol Aurora',76,322,150,252,34),
    makeLaunchPad('aurora-lp-obs-vento','Lancador Observatorio -> Vento','Observatorio Aurora','Torre do Vento',-128,-132,-34,-108,30),
  ];
  STRUCTURES = structures; VEHICLES = vehicles; ZIPLINES = ziplines; LAUNCH_PADS = launchPads;
  const colliders = buildWorldColliders(structures, vehicles, launchPads, ziplines);
  return { seed, mapId: 'aurora', pois: AURORA_POIS, structures, vehicles, ziplines, launchPads, colliders };
}


function generateTerraBlueprint(seed: number): WorldBlueprint {
  const rand = seededRand(seed ^ 0x7e44);
  // Paleta cidade moderna: vidro azul, concreto claro, verde-azulado, laranja
  const P = [
    { wall: 0xdbeafe, trim: 0x0e7490, roof: 0x164e63 },
    { wall: 0xf1f5f9, trim: 0x334155, roof: 0x475569 },
    { wall: 0xa5f3fc, trim: 0xf97316, roof: 0x155e75 },
    { wall: 0xfde68a, trim: 0x92400e, roof: 0xb45309 },
    { wall: 0xbbf7d0, trim: 0x166534, roof: 0x14532d },
    { wall: 0xfbcfe8, trim: 0x9d174d, roof: 0x831843 },
    { wall: 0xe0e7ff, trim: 0x3730a3, roof: 0x312e81 },
  ];
  const pal = (i: number) => P[i % P.length];
  const S = (id: string, name: string, kind: StructureDef['kind'], x: number, z: number, rot: number, i: number, fence = false) =>
    makeStructure(`terra-${id}`, name, kind, x, z, rot, pal(i).wall, pal(i).trim, pal(i).roof, fence);
  const structures: StructureDef[] = [
    // Centro Aurora (vertical)
    S('centro-torre-a', 'Torre Aurora A', 'building-apartments', 74, -54, Math.PI, 0),
    S('centro-torre-b', 'Torre Aurora B', 'building-apartments', 78, -20, -Math.PI * 0.5, 2),
    S('centro-galeria', 'Galeria Central', 'building-factory', 48, -52, 0, 1),
    S('centro-w', 'Casa Urbana Oeste', 'house-l', 20, -6, Math.PI * 0.5, 3, true),
    S('centro-e', 'Sobrado da Praça', 'house-villa', 78, 8, -Math.PI * 0.5, 4, true),
    S('centro-s', 'Café da Praça', 'house-coastal', 34, 22, Math.PI, 5, true),
    S('centro-nw', 'Residência Aurora', 'house-villa', 16, -44, 0, 6),
    // Torre Horizonte
    S('horizonte-main', 'Torre Horizonte', 'building-clocktower', -16, -140, 0, 0),
    S('horizonte-w', 'Casa do Mirante', 'house-villa', -46, -128, 0, 1, true),
    S('horizonte-e', 'Sobrado da Encosta Clara', 'house-l', 16, -128, 0, 2, true),
    S('horizonte-s', 'Casa Vista da Cidade', 'house-coastal', -10, -84, Math.PI, 3),
    // Bairro do Vidro (denso)
    S('vidro-01', 'Casa Vidro 01', 'house-l', 184, 64, 0, 0, true),
    S('vidro-02', 'Casa Vidro 02', 'house-villa', 164, 64, 0, 1, true),
    S('vidro-03', 'Casa Vidro 03', 'house-coastal', 226, 64, 0, 2, true),
    S('vidro-04', 'Prédio Vidro Leste', 'building-apartments', 250, 64, 0, 6),
    S('vidro-05', 'Casa Vidro 05', 'house-villa', 184, 108, Math.PI, 4, true),
    S('vidro-06', 'Casa Vidro 06', 'house-l', 226, 108, Math.PI, 5, true),
    S('vidro-07', 'Casa Vidro 07', 'house-coastal', 205, 130, Math.PI, 3, true),
    // Shopping Cristal
    S('shopping-main', 'Shopping Cristal', 'building-factory', 290, -30, -Math.PI * 0.5, 2),
    S('shopping-apts', 'Torres do Shopping', 'building-apartments', 282, -64, 0, 0),
    S('shopping-s', 'Loja do Sul', 'house-villa', 256, 6, Math.PI, 3, true),
    S('shopping-sw', 'Quiosque Cristal', 'house-coastal', 232, 0, Math.PI, 4),
    // Porto Novo
    S('porto-torre', 'Torre do Porto Novo', 'building-clocktower', -236, -14, Math.PI * 0.5, 1),
    S('porto-n', 'Armazém Claro Norte', 'house-l', -198, -56, 0, 0, true),
    S('porto-s', 'Armazém Claro Sul', 'house-l', -206, 8, Math.PI, 2, true),
    S('porto-e', 'Sobrado do Cais Novo', 'house-villa', -174, -6, Math.PI, 5, true),
    // Parque Neon
    S('parque-pavilhao', 'Pavilhão Neon', 'building-factory', 118, -196, 0, 6),
    S('parque-apts', 'Sobrados do Parque', 'building-apartments', 152, -172, -Math.PI * 0.5, 0),
    S('parque-w', 'Quiosque Oeste', 'house-l', 84, -168, Math.PI * 0.5, 3, true),
    S('parque-s', 'Casa da Praça Neon', 'house-coastal', 102, -138, Math.PI, 5, true),
    // Jardim do Sul
    S('jardim-01', 'Casa Jardim Sul', 'house-garden', 24, 104, Math.PI * 0.5, 4, true),
    S('jardim-02', 'Sobrado do Jardim', 'house-villa', 74, 104, -Math.PI * 0.5, 0, true),
    S('jardim-03', 'Casa da Fonte', 'house-coastal', 48, 148, Math.PI, 2, true),
    S('jardim-04', 'Bangalô Claro', 'house-villa', 16, 140, Math.PI, 3),
    // Campus Aurora
    S('campus-main', 'Bloco Central do Campus', 'building-factory', -150, -148, 0, 1),
    S('campus-w', 'Alojamento do Campus', 'house-villa', -184, -116, Math.PI * 0.5, 4, true),
    S('campus-e', 'Biblioteca Aurora', 'house-l', -116, -116, -Math.PI * 0.5, 6, true),
    S('campus-s', 'Cantina do Campus', 'house-coastal', -150, -92, Math.PI, 3),
    // Estação Central
    S('estacao-apts', 'Prédio da Estação Central', 'building-apartments', 150, 2, 0, 0),
    S('estacao-w', 'Casa da Plataforma Nova', 'house-l', 122, 36, Math.PI * 0.5, 2, true),
    S('estacao-e', 'Sobrado do Relógio Novo', 'house-villa', 180, 36, -Math.PI * 0.5, 3, true),
    S('estacao-s', 'Casa do Sinal Novo', 'house-coastal', 150, 62, Math.PI, 4),
    // Mirante do Amanhecer
    S('mirante-main', 'Mirante do Amanhecer', 'building-observatory', -60, -196, 0, 2),
    S('mirante-w', 'Casa do Operador Novo', 'house-villa', -94, -168, Math.PI * 0.5, 0, true),
    S('mirante-e', 'Sobrado da Antena', 'house-l', -26, -168, -Math.PI * 0.5, 6, true),
    S('mirante-s', 'Depósito do Mirante', 'house-coastal', -60, -142, Math.PI, 1),
    // Vila Clara
    S('clara-01', 'Casa Clara 01', 'house-l', 184, 168, Math.PI, 0, true),
    S('clara-02', 'Casa Clara 02', 'house-villa', 226, 168, Math.PI, 3, true),
    S('clara-mercado', 'Mercado Vila Clara', 'house-coastal', 205, 190, Math.PI, 4, true),
    // Estádio Aurora — sudoeste, arena urbana de loot alto
    S('estadio-main', 'Arena do Estádio Aurora', 'building-factory', -80, -30, 0, 2),
    S('estadio-torre', 'Torre do Placar', 'building-clocktower', -46, -4, -Math.PI * 0.5, 0),
    S('estadio-w', 'Vestiário Oeste', 'house-villa', -114, -2, Math.PI * 0.5, 4, true),
    S('estadio-s', 'Bilheteria do Sul', 'house-coastal', -80, 18, Math.PI, 3, true),
    S('estadio-e', 'Loja do Torcedor', 'house-l', -46, 18, Math.PI, 5, true),
  ];
  const vc = (kind: VehicleKind) => VEHICLE_COLORS[kind][Math.floor(rand() * VEHICLE_COLORS[kind].length)];
  const vehicles: VehicleDef[] = [
    { id: 'terra-veh-centro-pickup', kind: 'pickup', name: 'Picape Aurora', x: 42, z: -14, rotY: 0.1, color: vc('pickup'), seats: 2 },
    { id: 'terra-veh-centro-sports', kind: 'sports', name: 'Esportivo Neon', x: 56, z: -18, rotY: Math.PI, color: 0x06b6d4, seats: 2 },
    { id: 'terra-veh-horizonte-jeep', kind: 'jeep', name: 'Jipe Horizonte', x: -24, z: -104, rotY: 0.3, color: vc('jeep'), seats: 2 },
    { id: 'terra-veh-vidro-tuktuk', kind: 'tuktuk', name: 'Tuk-Tuk do Vidro', x: 199, z: 86, rotY: 0.2, color: vc('tuktuk'), seats: 2 },
    { id: 'terra-veh-vidro-sports', kind: 'sports', name: 'Cupê Cristal', x: 213, z: 78, rotY: Math.PI, color: 0xe2e8f0, seats: 2 },
    { id: 'terra-veh-shopping-truck', kind: 'truck', name: 'Caminhão do Shopping', x: 264, z: -12, rotY: Math.PI * 0.45, color: vc('truck'), seats: 2 },
    { id: 'terra-veh-porto-sports', kind: 'sports', name: 'Esportivo Porto Novo', x: -212, z: -18, rotY: -Math.PI * 0.46, color: 0x0284c7, seats: 2 },
    { id: 'terra-veh-parque-pickup', kind: 'pickup', name: 'Picape do Parque', x: 118, z: -156, rotY: 0.2, color: vc('pickup'), seats: 2 },
    { id: 'terra-veh-jardim-jeep', kind: 'jeep', name: 'Jipe do Jardim', x: 56, z: 124, rotY: -0.3, color: vc('jeep'), seats: 2 },
    { id: 'terra-veh-campus-moto', kind: 'moto', name: 'Moto do Campus', x: -138, z: -124, rotY: 0.4, color: vc('moto'), seats: 2 },
    { id: 'terra-veh-estacao-moto', kind: 'moto', name: 'Moto da Estação Central', x: 156, z: 38, rotY: -0.2, color: vc('moto'), seats: 2 },
    { id: 'terra-veh-mirante-jeep', kind: 'jeep', name: 'Jipe do Mirante', x: -52, z: -176, rotY: 0.5, color: vc('jeep'), seats: 2 },
    { id: 'terra-veh-clara-tuktuk', kind: 'tuktuk', name: 'Tuk-Tuk Vila Clara', x: 199, z: 152, rotY: 0.25, color: vc('tuktuk'), seats: 2 },
    { id: 'terra-veh-centro-moto', kind: 'moto', name: 'Moto Aurora', x: 53, z: 18, rotY: Math.PI, color: vc('moto'), seats: 2 },
    { id: 'terra-veh-estadio-sports', kind: 'sports', name: 'Esportivo do Estádio', x: -68, z: -10, rotY: 0.2, color: 0x06b6d4, seats: 2 },
    { id: 'terra-veh-estadio-moto', kind: 'moto', name: 'Moto da Torcida', x: -92, z: -6, rotY: Math.PI, color: vc('moto'), seats: 2 },
  ];
  const ziplines: ZiplineDef[] = [
    makeZipline('terra-zip-horizonte-centro', 'Tirolesa Horizonte → Centro', 'Torre Horizonte', 'Centro Aurora', 20, -96, 44, -34, 2.0, 30),
    makeZipline('terra-zip-mirante-campus', 'Tirolesa Mirante → Campus', 'Mirante do Amanhecer', 'Campus Aurora', -84, -170, -132, -132, 2.0, 30),
    makeZipline('terra-zip-parque-shopping', 'Tirolesa Parque → Shopping', 'Parque Neon', 'Shopping Cristal', 160, -150, 240, -48, 2.2, 32),
    makeZipline('terra-zip-porto-horizonte', 'Tirolesa Porto Novo → Horizonte', 'Porto Novo', 'Torre Horizonte', -172, -32, -54, -104, 2.2, 32),
    makeZipline('terra-zip-estacao-vidro', 'Tirolesa Estação → Bairro do Vidro', 'Estação Central', 'Bairro do Vidro', 172, 52, 200, 72, 1.6, 28),
    makeZipline('terra-zip-jardim-centro', 'Tirolesa Jardim → Centro', 'Jardim do Sul', 'Centro Aurora', 48, 96, 48, 8, 1.8, 29),
    makeZipline('terra-zip-vidro-clara', 'Tirolesa Vidro → Vila Clara', 'Bairro do Vidro', 'Vila Clara', 205, 120, 205, 146, 1.4, 26),
    makeZipline('terra-zip-estadio-jardim', 'Tirolesa Estádio → Jardim', 'Estádio Aurora', 'Jardim do Sul', -52, -2, 24, 112, 1.8, 30),
  ];
  const launchPads: LaunchPadDef[] = [
    makeLaunchPad('terra-lp-centro-horizonte', 'Lançador Centro → Horizonte', 'Centro Aurora', 'Torre Horizonte', 36, -30, -14, -100, 30),
    makeLaunchPad('terra-lp-horizonte-mirante', 'Lançador Horizonte → Mirante', 'Torre Horizonte', 'Mirante do Amanhecer', -34, -126, -58, -164, 32),
    makeLaunchPad('terra-lp-campus-porto', 'Lançador Campus → Porto Novo', 'Campus Aurora', 'Porto Novo', -166, -104, -198, -36, 30),
    makeLaunchPad('terra-lp-shopping-vidro', 'Lançador Shopping → Bairro do Vidro', 'Shopping Cristal', 'Bairro do Vidro', 248, -2, 214, 70, 32),
    makeLaunchPad('terra-lp-vidro-estacao', 'Lançador Vidro → Estação Central', 'Bairro do Vidro', 'Estação Central', 190, 96, 158, 44, 28),
    makeLaunchPad('terra-lp-jardim-vidro', 'Lançador Jardim → Bairro do Vidro', 'Jardim do Sul', 'Bairro do Vidro', 70, 132, 190, 104, 34),
    makeLaunchPad('terra-lp-clara-jardim', 'Lançador Vila Clara → Jardim', 'Vila Clara', 'Jardim do Sul', 190, 176, 70, 132, 32),
    makeLaunchPad('terra-lp-estadio-porto', 'Lançador Estádio → Porto Novo', 'Estádio Aurora', 'Porto Novo', -100, -18, -196, 2, 32),
  ];
  STRUCTURES = structures;
  VEHICLES = vehicles;
  ZIPLINES = ziplines;
  LAUNCH_PADS = launchPads;
  const colliders = buildWorldColliders(structures, vehicles, launchPads, ziplines);
  return { seed, mapId: 'terra', pois: TERRA_POIS, structures, vehicles, ziplines, launchPads, colliders };
}


export function sampleZiplinePoint(zip: ZiplineDef, t: number, reverse = false): Vec3 {
  const u = Math.max(0, Math.min(1, reverse ? 1 - t : t));
  const x = zip.start.x + (zip.end.x - zip.start.x) * u;
  const z = zip.start.z + (zip.end.z - zip.start.z) * u;
  const linearY = zip.start.y + (zip.end.y - zip.start.y) * u;
  const catenaryDip = 4 * u * (1 - u) * zip.sag;
  return { x, y: linearY - catenaryDip, z };
}

export function sampleLaunchPadPoint(pad: LaunchPadDef, t: number): Vec3 {
  const u = Math.max(0, Math.min(1, t));
  const x = pad.x + (pad.targetX - pad.x) * u;
  const z = pad.z + (pad.targetZ - pad.z) * u;
  const linearY = pad.y + (pad.targetY - pad.y) * u;
  const parabola = 4 * u * (1 - u) * pad.arcHeight;
  return { x, y: linearY + parabola + 0.5, z };
}

export function getZiplineLength(zip: ZiplineDef): number {
  return Math.hypot(
    zip.end.x - zip.start.x,
    zip.end.y - zip.start.y,
    zip.end.z - zip.start.z,
  );
}

export function findNearbyZipline(
  px: number,
  py: number,
  pz: number,
  maxDist = 4.6,
  ziplines: ZiplineDef[] = ZIPLINES,
): { zip: ZiplineDef; direction: 'forward' | 'reverse'; dist: number } | null {
  let best: { zip: ZiplineDef; direction: 'forward' | 'reverse'; dist: number } | null = null;
  for (let i = 0; i < ziplines.length; i++) {
    const zip = ziplines[i];
    const startGroundY = zip.start.y - ZIPLINE_PYLON_HEIGHT;
    const endGroundY = zip.end.y - ZIPLINE_PYLON_HEIGHT;

    const dStart = Math.hypot(px - zip.start.x, (py - startGroundY) * 0.7, pz - zip.start.z);
    if (dStart < maxDist && (!best || dStart < best.dist)) {
      best = { zip, direction: 'forward', dist: dStart };
    }

    const dEnd = Math.hypot(px - zip.end.x, (py - endGroundY) * 0.7, pz - zip.end.z);
    if (dEnd < maxDist && (!best || dEnd < best.dist)) {
      best = { zip, direction: 'reverse', dist: dEnd };
    }
  }
  return best;
}

export function findNearbyLaunchPad(
  px: number,
  py: number,
  pz: number,
  maxDist = 4.2,
  launchPads: LaunchPadDef[] = LAUNCH_PADS,
): { pad: LaunchPadDef; dist: number } | null {
  let best: { pad: LaunchPadDef; dist: number } | null = null;
  for (let i = 0; i < launchPads.length; i++) {
    const pad = launchPads[i];
    const d = Math.hypot(px - pad.x, (py - pad.y) * 0.65, pz - pad.z);
    if (d < maxDist && (!best || d < best.dist)) {
      best = { pad, dist: d };
    }
  }
  return best;
}

// ============================================================================
// ARCHITECTURAL LOCAL-TO-WORLD TRANSFORM FOR CARDINAL COLLIDERS
// ============================================================================
function localBoxToWorldAABB(
  cx: number,
  cy: number,
  cz: number,
  rotY: number,
  lx1: number,
  ly1: number,
  lz1: number,
  lx2: number,
  ly2: number,
  lz2: number,
  tag?: string,
): AABB {
  const cos = Math.round(Math.cos(rotY));
  const sin = Math.round(Math.sin(rotY));
  const wx1 = cx + lx1 * cos + lz1 * sin;
  const wz1 = cz - lx1 * sin + lz1 * cos;
  const wx2 = cx + lx2 * cos + lz2 * sin;
  const wz2 = cz - lx2 * sin + lz2 * cos;
  return {
    minX: Math.min(wx1, wx2),
    maxX: Math.max(wx1, wx2),
    minY: cy + Math.min(ly1, ly2),
    maxY: cy + Math.max(ly1, ly2),
    minZ: Math.min(wz1, wz2),
    maxZ: Math.max(wz1, wz2),
    tag,
  };
}

function localSlabToWorld(
  cx: number,
  cy: number,
  cz: number,
  rotY: number,
  lx1: number,
  lz1: number,
  lx2: number,
  lz2: number,
  topLocalY: number,
  thickness: number,
  surface: SurfaceType,
  floorLabel?: string,
): WalkableSlab {
  const cos = Math.round(Math.cos(rotY));
  const sin = Math.round(Math.sin(rotY));
  const wx1 = cx + lx1 * cos + lz1 * sin;
  const wz1 = cz - lx1 * sin + lz1 * cos;
  const wx2 = cx + lx2 * cos + lz2 * sin;
  const wz2 = cz - lx2 * sin + lz2 * cos;
  return {
    minX: Math.min(wx1, wx2),
    maxX: Math.max(wx1, wx2),
    minZ: Math.min(wz1, wz2),
    maxZ: Math.max(wz1, wz2),
    topY: cy + topLocalY,
    thickness,
    surface,
    floorLabel,
  };
}

function rotateAxis(axis: StairRamp['axis'], rotY: number): StairRamp['axis'] {
  const cos = Math.round(Math.cos(rotY));
  const sin = Math.round(Math.sin(rotY));
  let dx = 0;
  let dz = 0;
  if (axis === 'x+') dx = 1;
  else if (axis === 'x-') dx = -1;
  else if (axis === 'z+') dz = 1;
  else dz = -1;

  const wdx = dx * cos + dz * sin;
  const wdz = -dx * sin + dz * cos;
  if (wdx > 0.5) return 'x+';
  if (wdx < -0.5) return 'x-';
  if (wdz > 0.5) return 'z+';
  return 'z-';
}

function localRampToWorld(
  cx: number,
  cy: number,
  cz: number,
  rotY: number,
  lx1: number,
  lz1: number,
  lx2: number,
  lz2: number,
  axis: StairRamp['axis'],
  startLocalY: number,
  endLocalY: number,
  surface: SurfaceType,
): StairRamp {
  const cos = Math.round(Math.cos(rotY));
  const sin = Math.round(Math.sin(rotY));
  const wx1 = cx + lx1 * cos + lz1 * sin;
  const wz1 = cz - lx1 * sin + lz1 * cos;
  const wx2 = cx + lx2 * cos + lz2 * sin;
  const wz2 = cz - lx2 * sin + lz2 * cos;
  return {
    minX: Math.min(wx1, wx2),
    maxX: Math.max(wx1, wx2),
    minZ: Math.min(wz1, wz2),
    maxZ: Math.max(wz1, wz2),
    axis: rotateAxis(axis, rotY),
    startY: cy + startLocalY,
    endY: cy + endLocalY,
    surface,
  };
}

export interface StructureColliderHelper {
  addWall: (lx1: number, ly1: number, lz1: number, lx2: number, ly2: number, lz2: number) => void;
  addSlab: (lx1: number, lz1: number, lx2: number, lz2: number, topY: number, thickness: number, surface: SurfaceType, floorLabel?: string) => void;
  addRamp: (lx1: number, lz1: number, lx2: number, lz2: number, axis: StairRamp['axis'], startY: number, endY: number, surface: SurfaceType) => void;
}

export function buildWorldColliders(
  structures: StructureDef[] = STRUCTURES,
  vehicles: VehicleDef[] = VEHICLES,
  launchPads: LaunchPadDef[] = LAUNCH_PADS,
  ziplines: ZiplineDef[] = ZIPLINES,
): WorldColliders {
  const walls: AABB[] = [];
  const cylinders: CylinderCollider[] = [];
  const slabs: WalkableSlab[] = [];
  const ramps: StairRamp[] = [];

  for (const s of structures) {
    const h: StructureColliderHelper = {
      addWall: (lx1, ly1, lz1, lx2, ly2, lz2) => {
        walls.push(localBoxToWorldAABB(s.x, s.baseY, s.z, s.rotY, lx1, ly1, lz1, lx2, ly2, lz2, s.id));
      },
      addSlab: (lx1, lz1, lx2, lz2, topY, thickness, surface, floorLabel) => {
        slabs.push(localSlabToWorld(s.x, s.baseY, s.z, s.rotY, lx1, lz1, lx2, lz2, topY, thickness, surface, floorLabel));
      },
      addRamp: (lx1, lz1, lx2, lz2, axis, startY, endY, surface) => {
        ramps.push(localRampToWorld(s.x, s.baseY, s.z, s.rotY, lx1, lz1, lx2, lz2, axis, startY, endY, surface));
      },
    };

    if (s.kind === 'house-l' || s.kind === 'house-villa' || s.kind === 'house-coastal' || s.kind === 'house-garden') {
      addTwoStoryHouseColliders(s, h);
    } else if (s.kind === 'building-clocktower') {
      addClockTowerColliders(h);
    } else if (s.kind === 'building-factory') {
      addFactoryColliders(h);
    } else if (s.kind === 'building-apartments') {
      addApartmentsColliders(h);
    } else if (s.kind === 'building-observatory') {
      addObservatoryColliders(h);
    } else if (s.kind === 'building-oilrig') {
      addOilRigColliders(h);
    } else if (s.kind === 'building-harbor') {
      addHarborAndShipColliders(h);
    }

    if (s.hasFence) {
      addResidentialFenceColliders(s, h);
    }
  }

  // Main Bridge side guardrails
  const bridgeHalfW = BRIDGE_CONFIG.width * 0.5;
  const railThickness = 0.65;
  walls.push({
    minX: BRIDGE_CONFIG.centerX - bridgeHalfW - 0.15,
    maxX: BRIDGE_CONFIG.centerX - bridgeHalfW + railThickness,
    minY: BRIDGE_CONFIG.deckY - 2,
    maxY: BRIDGE_CONFIG.deckY + 3.5,
    minZ: BRIDGE_CONFIG.startZ - 6,
    maxZ: BRIDGE_CONFIG.endZ + 6,
    tag: 'bridge-rail-west',
  });
  walls.push({
    minX: BRIDGE_CONFIG.centerX + bridgeHalfW - railThickness,
    maxX: BRIDGE_CONFIG.centerX + bridgeHalfW + 0.15,
    minY: BRIDGE_CONFIG.deckY - 2,
    maxY: BRIDGE_CONFIG.deckY + 3.5,
    minZ: BRIDGE_CONFIG.startZ - 6,
    maxZ: BRIDGE_CONFIG.endZ + 6,
    tag: 'bridge-rail-east',
  });

  // Renan Village & Offshore Oil Rig Bridge side guardrails
  for (const rb of RENAN_BRIDGES) {
    const dx = rb.x2 - rb.x1;
    const dz = rb.z2 - rb.z1;
    const len = Math.hypot(dx, dz);
    const dirX = dx / len;
    const dirZ = dz / len;
    const perpX = -dirZ;
    const perpZ = dirX;
    const segs = Math.max(8, Math.ceil(len / 9));
    const hw = rb.width * 0.5;
    for (let i = 0; i < segs; i++) {
      const t = (i + 0.5) / segs;
      const cx = rb.x1 + dx * t;
      const cz = rb.z1 + dz * t;
      const stepHalf = (len / segs) * 0.55;
      for (const side of [-1, 1]) {
        const rx = cx + perpX * (hw - 0.1) * side;
        const rz = cz + perpZ * (hw - 0.1) * side;
        walls.push({
          minX: rx - Math.max(0.32, Math.abs(dirX) * stepHalf),
          maxX: rx + Math.max(0.32, Math.abs(dirX) * stepHalf),
          minY: rb.deckY - 1.5,
          maxY: rb.deckY + 2.2,
          minZ: rz - Math.max(0.32, Math.abs(dirZ) * stepHalf),
          maxZ: rz + Math.max(0.32, Math.abs(dirZ) * stepHalf),
          tag: `${rb.id}-rail`,
        });
      }
    }
  }

  // Dynamic Vehicle Colliders (initialized at spawn positions, updated live as vehicles drive or fly)
  const dynamicVehicles: DynamicVehicleCollider[] = vehicles.map((v) => {
    const gy = v.overrideY ?? getTerrainHeight(v.x, v.z);
    const d = getVehicleColliderDims(v.kind);
    return {
      id: v.id,
      x: v.x,
      y: gy,
      z: v.z,
      yaw: v.rotY,
      hw: d.hw,
      hl: d.hl,
      h: d.h,
    };
  });

  // Solid Launch Pad Turntables & Catapult Cradles (prevents walking through launchers!)
  for (const pad of launchPads) {
    cylinders.push({
      x: pad.x,
      z: pad.z,
      radius: 1.55,
      minY: pad.y - 0.6,
      maxY: pad.y + 3.2,
      tag: pad.id,
    });
  }

  // Solid Zipline Pylon Steel Legs, Rear Counterweights & Walkable Boarding Decks
  for (const zip of ziplines) {
    const ends: Array<[Vec3, Vec3, string]> = [
      [zip.start, zip.end, `${zip.id}-start`],
      [zip.end, zip.start, `${zip.id}-end`],
    ];
    for (const [pos, target, tag] of ends) {
      const groundY = pos.y - ZIPLINE_PYLON_HEIGHT;
      const yaw = Math.atan2(target.x - pos.x, target.z - pos.z);
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);

      // Walkable boarding platform deck & front ramp zone
      slabs.push({
        minX: pos.x - 1.15,
        maxX: pos.x + 1.15,
        minZ: pos.z - 1.15,
        maxZ: pos.z + 1.15,
        topY: groundY + 0.28,
        thickness: 0.45,
        surface: 'metal',
        floorLabel: 'Plataforma da Tirolesa',
      });

      // Twin steel A-frame tower legs (local ±0.76, -0.32)
      for (const lx of [-0.76, 0.76]) {
        const lz = -0.32;
        cylinders.push({
          x: pos.x + lx * cos + lz * sin,
          z: pos.z - lx * sin + lz * cos,
          radius: 0.36,
          minY: groundY - 0.6,
          maxY: groundY + ZIPLINE_PYLON_HEIGHT + 0.8,
          tag: `${tag}-leg`,
        });
      }

      // Rear concrete counterweight block & tension struts (local 0, -1.35)
      const rearZ = -1.35;
      cylinders.push({
        x: pos.x + rearZ * sin,
        z: pos.z + rearZ * cos,
        radius: 0.72,
        minY: groundY - 0.6,
        maxY: groundY + 1.8,
        tag: `${tag}-rear`,
      });
    }
  }

  // v30: colisores do parque (só Bermuda)
  if (ACTIVE_MAP_ID === 'bermuda') addParkColliders(walls, cylinders, slabs, ramps);

  return { walls, cylinders, slabs, ramps, dynamicVehicles };
}

/** Colisores do Parque Estrela do Sul: cerca com entrada, brinquedos sólidos,
 *  plataformas/ramps acessíveis. Mesmas constantes do builder visual. */
function addParkColliders(walls: AABB[], cylinders: CylinderCollider[], slabs: WalkableSlab[], ramps: StairRamp[]): void {
  const cx = PARK_CENTER.x;
  const cz = PARK_CENTER.z;
  const gy = PARK_CENTER.groundY;
  const L = PARK_LAYOUT;
  const wall = (lx1: number, lz1: number, lx2: number, lz2: number, h: number, tag: string) => {
    walls.push({
      minX: cx + Math.min(lx1, lx2), maxX: cx + Math.max(lx1, lx2),
      minY: gy - 0.6, maxY: gy + h,
      minZ: cz + Math.min(lz1, lz2), maxZ: cz + Math.max(lz1, lz2), tag,
    });
  };
  const cyl = (lx: number, lz: number, radius: number, h: number, tag: string) => {
    cylinders.push({ x: cx + lx, z: cz + lz, radius, minY: gy - 0.6, maxY: gy + h, tag });
  };
  const slab = (lx1: number, lz1: number, lx2: number, lz2: number, top: number, label: string) => {
    slabs.push({
      minX: cx + Math.min(lx1, lx2), maxX: cx + Math.max(lx1, lx2),
      minZ: cz + Math.min(lz1, lz2), maxZ: cz + Math.max(lz1, lz2),
      topY: gy + top, thickness: 0.6, surface: 'concrete', floorLabel: label,
    });
  };
  // cerca circular com vão na entrada oeste
  for (let i = 0; i < 192; i++) {
    const a = ((i + 0.5) / 192) * Math.PI * 2;
    const da = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
    if (da < 0.075) continue;
    const x = Math.cos(a) * PARK_CENTER.radius;
    const z = Math.sin(a) * PARK_CENTER.radius;
    cyl(x, z, 1.35, 1.55, 'parque-cerca');
  }
  // entrada: pilares + bilheterias
  cyl(L.gate.x, -7.5, 0.85, 9, 'parque-portal');
  cyl(L.gate.x, 7.5, 0.85, 9, 'parque-portal');
  wall(L.gate.x + 1.2, -13.3, L.gate.x + 5.8, -9.7, 3.4, 'parque-bilheteria');
  wall(L.gate.x + 1.2, 9.7, L.gate.x + 5.8, 13.3, 3.4, 'parque-bilheteria');
  // fonte da praça
  cyl(L.plaza.x, 0, 12.6, 0.95, 'parque-fonte');
  // roda-gigante: pernas, plataforma e rampa de embarque
  for (const sx of [-3.4, 3.4]) {
    cyl(L.ferris.x + sx, L.ferris.z - 11, 0.65, 7, 'parque-roda-gigante');
    cyl(L.ferris.x + sx, L.ferris.z + 11, 0.65, 7, 'parque-roda-gigante');
  }
  slab(L.ferris.x - 14, L.ferris.z - 8, L.ferris.x - 2, L.ferris.z + 8, 1.1, 'Embarque da Roda-Gigante');
  ramps.push({
    minX: cx + L.ferris.x - 23, maxX: cx + L.ferris.x - 14,
    minZ: cz + L.ferris.z - 2.5, maxZ: cz + L.ferris.z + 2.5,
    axis: 'x+', startY: gy, endY: gy + 1.1, surface: 'concrete',
  });
  // carrossel: eixo central sólido, plataforma baixa acessível
  cyl(L.carousel.x, L.carousel.z, 2.3, 8, 'parque-carrossel');
  slab(L.carousel.x - 12, L.carousel.z - 12, L.carousel.x + 12, L.carousel.z + 12, 0.55, 'Carrossel');
  // montanha-russa: estação, rampa e pilares do trilho
  wall(L.coaster.x - 42, L.coaster.z + 3, L.coaster.x - 26, L.coaster.z + 10, 2.6, 'parque-montanha-russa');
  slab(L.coaster.x - 42, L.coaster.z + 3, L.coaster.x - 26, L.coaster.z + 10, 2.6, 'Estação da Montanha-Russa');
  ramps.push({
    minX: cx + L.coaster.x - 51.5, maxX: cx + L.coaster.x - 41.5,
    minZ: cz + L.coaster.z + 4.3, maxZ: cz + L.coaster.z + 8.7,
    axis: 'x+', startY: gy, endY: gy + 2.6, surface: 'concrete',
  });
  for (const [px, pz] of [[-26, -13], [-8, -17], [10, -15], [26, -8], [36, 2], [28, 12], [10, 16], [-8, 15], [-24, 10]] as const) {
    cyl(L.coaster.x + px, L.coaster.z + pz, 0.55, 6, 'parque-montanha-russa');
  }
  // bate-bate: muretas com vão oeste + carrinhos sólidos
  wall(L.bumper.x - 16, L.bumper.z - 11.3, L.bumper.x + 16, L.bumper.z - 10.7, 1.5, 'parque-bate-bate');
  wall(L.bumper.x - 16, L.bumper.z + 10.7, L.bumper.x + 16, L.bumper.z + 11.3, 1.5, 'parque-bate-bate');
  wall(L.bumper.x + 15.7, L.bumper.z - 11, L.bumper.x + 16.3, L.bumper.z + 11, 1.5, 'parque-bate-bate');
  wall(L.bumper.x - 16.3, L.bumper.z - 11, L.bumper.x - 15.7, L.bumper.z - 3, 1.5, 'parque-bate-bate');
  wall(L.bumper.x - 16.3, L.bumper.z + 3, L.bumper.x - 15.7, L.bumper.z + 11, 1.5, 'parque-bate-bate');
  slab(L.bumper.x - 16, L.bumper.z - 11, L.bumper.x + 16, L.bumper.z + 11, 0.67, 'Pista do Bate-Bate');
  for (const [px, pz] of [[-9, -5], [-2, 4], [6, -4], [11, 5], [-11, 6], [3, -7]] as const) {
    cyl(L.bumper.x + px, L.bumper.z + pz, 1.45, 1.6, 'parque-bate-bate-carro');
  }
  // torre de queda e barco viking
  cyl(L.dropTower.x, L.dropTower.z, 2.5, 34, 'parque-torre-de-queda');
  slab(L.dropTower.x - 6, L.dropTower.z - 6, L.dropTower.x + 6, L.dropTower.z + 6, 0.8, 'Torre de Queda');
  for (const sx of [-6.5, 6.5]) {
    cyl(L.pirateShip.x + sx, L.pirateShip.z - 4.5, 0.6, 8, 'parque-barco-viking');
    cyl(L.pirateShip.x + sx, L.pirateShip.z + 4.5, 0.6, 8, 'parque-barco-viking');
  }
  slab(L.pirateShip.x - 7.5, L.pirateShip.z - 4.5, L.pirateShip.x + 7.5, L.pirateShip.z + 4.5, 0.8, 'Barco Viking');
  // barracas
  for (let i = 0; i < 5; i++) {
    const sx = -26 + i * 15;
    wall(sx - 4.5, L.stallsZ - 2.5, sx + 4.5, L.stallsZ + 2.5, 3.6, 'parque-barraca');
  }
}

function addResidentialFenceColliders(s: StructureDef, h: StructureColliderHelper) {
  const padX = s.width * 0.5 + 1.55;
  const padBack = s.depth * 0.5 + 1.45;
  const padFront = s.depth * 0.5 + 2.8;
  const wallH = 1.18;
  const thick = 0.28;
  const gateHalf = 2.05;

  h.addWall(-padX, -1.5, -padBack, padX, wallH, -padBack + thick);
  h.addWall(-padX, -1.5, -padBack, -padX + thick, wallH, padFront);
  h.addWall(padX - thick, -1.5, -padBack, padX, wallH, padFront);
  h.addWall(-padX, -1.5, padFront - thick, -gateHalf, wallH, padFront);
  h.addWall(gateHalf, -1.5, padFront - thick, padX, wallH, padFront);
}

function addTwoStoryHouseColliders(s: StructureDef, h: StructureColliderHelper) {
  const hw = s.width * 0.5;
  const hd = s.depth * 0.5;
  const t = 0.34;
  const f1Y = 3.85;
  const wallH = 3.6;

  h.addSlab(-hw - 0.25, -hd - 0.25, hw + 0.25, hd + 1.4, 0.28, 0.5, 'concrete', 'Térreo');
  h.addRamp(-1.8, hd + 1.3, 1.8, hd + 2.2, 'z-', 0.0, 0.28, 'concrete');

  h.addWall(-hw, -1.8, hd - t, -1.2, f1Y, hd);
  h.addWall(1.2, -1.8, hd - t, hw, f1Y, hd);
  h.addWall(-hw, -1.8, -hd, -3.2, f1Y, -hd + t);
  h.addWall(-1.2, -1.8, -hd, hw, f1Y, -hd + t);
  h.addWall(-hw, -1.8, -hd, -hw + t, f1Y, hd);
  h.addWall(hw - t, -1.8, -hd, hw, f1Y, hd);

  h.addWall(-hw + 0.9, 0.28, -0.8, -hw + 2.4, 1.15, 0.8);
  h.addWall(-hw + 0.85, 0.28, -hd + 0.75, -hw + 1.95, 1.25, -hd + 1.85);

  // Colisão dos móveis principais (sofá, jantar, cozinha, estante, cama, guarda-roupa)
  h.addWall(-hw + 0.55, 0.28, hd - 1.85, -hw + 3.4, 1.35, hd - 0.65);
  h.addWall(-hw + 0.8, 0.28, hd - 3.8, -hw + 3.1, 0.9, hd - 3.25);
  h.addWall(-2.05, 0.28, -0.75, 0.15, 1.1, 0.75);
  h.addWall(0.35, 0.28, -hd + 0.4, 3.65, 2.35, -hd + 1.35);
  h.addWall(-hw + 0.4, 0.28, 1.55, -hw + 1.0, 2.3, 3.15);
  h.addWall(-hw + 0.55, f1Y, -hd + 0.4, -hw + 2.75, f1Y + 1.0, -hd + 2.95);
  h.addWall(-hw + 0.45, f1Y, 0.75, -hw + 1.35, f1Y + 2.5, 2.95);
  h.addWall(-1.65, f1Y, hd - 1.55, 0.45, f1Y + 1.1, hd - 0.65);

  const stairX1 = hw - 2.35;
  const stairX2 = hw - 0.35;
  const stairZStart = 2.0;
  const stairZEnd = -2.7;
  // Note: Stair handrails are strictly pass-through visual geometry (zero rail collider!)
  h.addRamp(stairX1, stairZEnd, stairX2, stairZStart, 'z-', 0.28, f1Y, 'wood');

  h.addSlab(-hw, -hd, stairX1 + 0.05, hd, f1Y, 0.35, 'wood', '1º Andar');
  h.addSlab(stairX1, -hd, hw, stairZEnd + 0.1, f1Y, 0.35, 'wood', '1º Andar');
  h.addSlab(-hw, hd - 0.1, hw - 1.2, hd + 2.1, f1Y, 0.3, 'concrete', 'Varanda · 1º Andar');

  h.addWall(-hw, f1Y, hd - t, -1.2, f1Y + wallH, hd);
  h.addWall(1.2, f1Y, hd - t, hw, f1Y + wallH, hd);
  h.addWall(-hw, f1Y, -hd, hw, f1Y + wallH, -hd + t);
  h.addWall(-hw, f1Y, -hd, -hw + t, f1Y + wallH, hd);
  h.addWall(hw - t, f1Y, -hd, hw, f1Y + wallH, hd);

  const railH = 1.08;
  h.addWall(-hw, f1Y, hd + 1.9, hw - 1.2, f1Y + railH, hd + 2.15);
  h.addWall(-hw, f1Y, hd, -hw + 0.25, f1Y + railH, hd + 2.15);
  h.addWall(hw - 1.45, f1Y, hd, hw - 1.2, f1Y + railH, hd + 2.15);

  // Solid walkable pitched roof slabs (stepped tiers <= 0.70m so player lands & walks smoothly across the entire roof without falling through!)
  const roofBaseY = f1Y + wallH; // 7.45m
  h.addSlab(-hw - 0.85, -hd - 0.85, hw + 0.85, hd + 0.85, roofBaseY + 0.35, 0.45, 'concrete', 'Telhado da Casa');
  h.addSlab(-hw * 0.72, -hd - 0.7, hw * 0.72, hd + 0.7, roofBaseY + 1.05, 0.45, 'concrete', 'Telhado da Casa');
  h.addSlab(-hw * 0.44, -hd - 0.55, hw * 0.44, hd + 0.55, roofBaseY + 1.75, 0.45, 'concrete', 'Telhado da Casa');
  h.addSlab(-hw * 0.18, -hd - 0.4, hw * 0.18, hd + 0.4, roofBaseY + 2.35, 0.45, 'concrete', 'Telhado da Casa');
}

function addClockTowerColliders(h: StructureColliderHelper) {
  const hw = 8;
  const hd = 8;
  const t = 0.45;
  const f1 = 4.2;
  const f2 = 8.2;
  const roof = 12.2;

  h.addSlab(-hw - 0.3, -hd - 0.3, hw + 0.3, hd + 0.3, 0.3, 0.6, 'concrete', 'Térreo · Clock Tower');
  h.addRamp(-2.2, hd + 0.2, 2.2, hd + 1.4, 'z-', 0, 0.3, 'concrete');
  h.addRamp(-2.2, -hd - 1.4, 2.2, -hd - 0.2, 'z+', 0, 0.3, 'concrete');

  h.addWall(-hw, -2.0, hd - t, -2.2, f1, hd);
  h.addWall(2.2, -2.0, hd - t, hw, f1, hd);
  h.addWall(-hw, -2.0, -hd, -2.2, f1, -hd + t);
  h.addWall(2.2, -2.0, -hd, hw, f1, -hd + t);
  h.addWall(-hw, -2.0, -hd, -hw + t, f1, hd);
  h.addWall(hw - t, -2.0, -hd, hw, f1, hd);

  h.addRamp(5.0, -3.6, 7.4, 4.0, 'z-', 0.3, f1, 'concrete');

  h.addSlab(-hw, -hd, 5.1, hd, f1, 0.4, 'concrete', '1º Andar · Clock Tower');
  h.addSlab(5.0, -hd, hw, -3.5, f1, 0.4, 'concrete', '1º Andar · Clock Tower');
  h.addSlab(-5.5, hd - 0.1, 5.5, hd + 2.2, f1, 0.35, 'concrete', 'Varanda · Clock Tower');
  h.addWall(-5.5, f1, hd + 1.95, 5.5, f1 + 1.1, hd + 2.25);

  h.addWall(-hw, f1, hd - t, -1.5, f2, hd);
  h.addWall(1.5, f1, hd - t, hw, f2, hd);
  h.addWall(-hw, f1, -hd, hw, f2, -hd + t);
  h.addWall(-hw, f1, -hd, -hw + t, f2, hd);
  h.addWall(hw - t, f1, -hd, hw, f2, hd);

  h.addRamp(-7.4, -3.6, -5.0, 3.8, 'z+', f1, f2, 'concrete');

  h.addSlab(-5.1, -hd, hw, hd, f2, 0.4, 'concrete', '2º Andar · Clock Tower');
  h.addSlab(-hw, 3.7, -5.0, hd, f2, 0.4, 'concrete', '2º Andar · Clock Tower');

  h.addWall(-hw, f2, hd - t, hw, roof, hd);
  h.addWall(-hw, f2, -hd, hw, roof, -hd + t);
  h.addWall(-hw, f2, -hd, -hw + t, roof, hd);
  h.addWall(hw - t, f2, -hd, hw, roof, hd);

  h.addRamp(5.0, -3.6, 7.4, 3.8, 'z-', f2, roof, 'metal');

  h.addSlab(-hw, -hd, 5.1, hd, roof, 0.4, 'concrete', 'Mirante · Clock Tower');
  h.addSlab(5.0, -hd, hw, -3.5, roof, 0.4, 'concrete', 'Mirante · Clock Tower');
  h.addSlab(5.0, 3.7, hw, hd, roof, 0.4, 'concrete', 'Mirante · Clock Tower');

  h.addWall(-3.45, roof, -3.45, 3.45, roof + 7.5, 3.45);

  h.addWall(-hw, roof, hd - 0.35, hw, roof + 1.15, hd);
  h.addWall(-hw, roof, -hd, hw, roof + 1.15, -hd + 0.35);
  h.addWall(-hw, roof, -hd, -hw + 0.35, roof + 1.15, hd);
  h.addWall(hw - 0.35, roof, -hd, hw, roof + 1.15, hd);
}

function addFactoryColliders(h: StructureColliderHelper) {
  const hw = 11;
  const hd = 8;
  const t = 0.4;
  const f1 = 4.4;
  const roof = 8.8;

  h.addSlab(-hw - 0.4, -hd - 0.4, hw + 0.4, hd + 0.4, 0.3, 0.6, 'concrete', 'Térreo · Factory');
  h.addRamp(-3.0, hd + 0.3, 3.0, hd + 1.5, 'z-', 0, 0.3, 'concrete');
  h.addRamp(-3.0, -hd - 1.5, 3.0, -hd - 0.3, 'z+', 0, 0.3, 'concrete');

  h.addWall(-hw, -2.0, hd - t, -3.0, roof, hd);
  h.addWall(3.0, -2.0, hd - t, hw, roof, hd);
  h.addWall(-hw, -2.0, -hd, -3.0, roof, -hd + t);
  h.addWall(3.0, -2.0, -hd, hw, roof, -hd + t);
  h.addWall(-hw, -2.0, -hd, -hw + t, roof, hd);
  h.addWall(hw - t, -2.0, -hd, hw, roof, hd);

  h.addRamp(-hw + 0.5, -4.5, -hw + 3.0, 4.0, 'z-', 0.3, f1, 'metal');

  h.addSlab(-hw, -hd, hw, -4.4, f1, 0.35, 'metal', 'Mezanino · Factory');
  h.addSlab(hw - 3.6, -4.5, hw, hd, f1, 0.35, 'metal', 'Mezanino · Factory');

  h.addRamp(hw - 3.2, -4.4, hw - 0.6, 4.2, 'z+', f1, roof, 'metal');

  h.addSlab(-hw, -hd, hw - 3.1, hd, roof, 0.45, 'concrete', 'Terraço · Factory');
  h.addSlab(hw - 3.2, -hd, hw, -4.3, roof, 0.45, 'concrete', 'Terraço · Factory');
  h.addSlab(hw - 3.2, 4.1, hw, hd, roof, 0.45, 'concrete', 'Terraço · Factory');

  h.addWall(-2.0, roof, 2.2, 1.5, roof + 1.55, 4.8);
  h.addWall(3.0, roof, -5.5, 5.2, roof + 1.35, -3.5);
  h.addWall(-7.6, roof, -5.6, -3.4, roof + 7.2, -4.0);
  h.addWall(-9.2, roof, 2.5, -5.8, roof + 5.0, 5.9);

  h.addWall(-hw, roof, hd - 0.35, hw, roof + 1.1, hd);
  h.addWall(-hw, roof, -hd, hw, roof + 1.1, -hd + 0.35);
  h.addWall(-hw, roof, -hd, -hw + 0.35, roof + 1.1, hd);
  h.addWall(hw - 0.35, roof, -hd, hw, roof + 1.1, hd);
}

function addApartmentsColliders(h: StructureColliderHelper) {
  const hw = 7.5;
  const hd = 6.0;
  const t = 0.35;
  const f1 = 3.8;
  const f2 = 7.4;
  const roof = 11.0;

  h.addSlab(-hw - 0.2, -hd - 0.2, hw + 0.2, hd + 1.2, 0.28, 0.5, 'concrete', 'Térreo · Prédio');
  h.addRamp(-1.8, hd + 1.1, 1.8, hd + 2.0, 'z-', 0, 0.28, 'concrete');

  h.addWall(-hw, -2.0, hd - t, -1.5, f1, hd);
  h.addWall(1.5, -2.0, hd - t, hw, f1, hd);
  h.addWall(-hw, -2.0, -hd, hw, f1, -hd + t);
  h.addWall(-hw, -2.0, -hd, -hw + t, f1, hd);
  h.addWall(hw - t, -2.0, -hd, hw, f1, hd);

  h.addRamp(hw - 2.6, -3.2, hw - 0.45, 2.8, 'z-', 0.28, f1, 'concrete');

  h.addSlab(-hw, -hd, hw - 2.5, hd, f1, 0.35, 'concrete', '1º Andar · Prédio');
  h.addSlab(hw - 2.6, -hd, hw, -3.1, f1, 0.35, 'concrete', '1º Andar · Prédio');
  h.addSlab(-hw, hd - 0.1, 3.0, hd + 1.9, f1, 0.3, 'concrete', 'Varanda 1º Andar');
  h.addWall(-hw, f1, hd + 1.65, 3.0, f1 + 1.05, hd + 1.95);

  h.addWall(-hw, f1, hd - t, -1.5, f2, hd);
  h.addWall(1.5, f1, hd - t, hw, f2, hd);
  h.addWall(-hw, f1, -hd, hw, f2, -hd + t);
  h.addWall(-hw, f1, -hd, -hw + t, f2, hd);
  h.addWall(hw - t, f1, -hd, hw, f2, hd);

  h.addRamp(-hw + 0.45, -3.0, -hw + 2.6, 3.0, 'z+', f1, f2, 'concrete');

  h.addSlab(-hw + 2.5, -hd, hw, hd, f2, 0.35, 'concrete', '2º Andar · Prédio');
  h.addSlab(-hw, 2.9, -hw + 2.6, hd, f2, 0.35, 'concrete', '2º Andar · Prédio');
  h.addSlab(-3.0, hd - 0.1, hw, hd + 1.9, f2, 0.3, 'concrete', 'Varanda 2º Andar');
  h.addWall(-3.0, f2, hd + 1.65, hw, f2 + 1.05, hd + 1.95);

  h.addWall(-hw, f2, hd - t, -1.5, roof, hd);
  h.addWall(1.5, f2, hd - t, hw, roof, hd);
  h.addWall(-hw, f2, -hd, hw, roof, -hd + t);
  h.addWall(-hw, f2, -hd, -hw + t, roof, hd);
  h.addWall(hw - t, f2, -hd, hw, roof, hd);

  h.addRamp(hw - 2.6, -3.2, hw - 0.45, 2.8, 'z-', f2, roof, 'concrete');

  h.addSlab(-hw, -hd, hw - 2.5, hd, roof, 0.4, 'concrete', 'Terraço · Prédio');
  h.addSlab(hw - 2.6, -hd, hw, -3.1, roof, 0.4, 'concrete', 'Terraço · Prédio');
  h.addSlab(hw - 2.6, 2.7, hw, hd, roof, 0.4, 'concrete', 'Terraço · Prédio');

  h.addWall(-5.85, roof, -4.45, -3.75, roof + 1.5, -2.35);

  h.addWall(-hw, roof, hd - 0.32, hw, roof + 1.05, hd);
  h.addWall(-hw, roof, -hd, hw, roof + 1.05, -hd + 0.32);
  h.addWall(-hw, roof, -hd, -hw + 0.32, roof + 1.05, hd);
  h.addWall(hw - 0.32, roof, -hd, hw, roof + 1.05, hd);
}

/** battle royale-Style Observatory Radar Complex (Radar Base + Skyward Dish Pedestal + Antenna Towers) */
function addObservatoryColliders(h: StructureColliderHelper) {
  const hw = 10.0;
  const hd = 10.0;
  const t = 0.45;
  const f1 = 4.4;
  const roof = 8.6;

  h.addSlab(-hw - 0.5, -hd - 0.5, hw + 0.5, hd + 0.5, 0.3, 0.6, 'concrete', 'Térreo · Observatório');
  h.addRamp(-2.6, hd + 0.2, 2.6, hd + 1.8, 'z-', 0, 0.3, 'concrete');

  h.addWall(-hw, -2.0, hd - t, -2.6, f1, hd);
  h.addWall(2.6, -2.0, hd - t, hw, f1, hd);
  h.addWall(-hw, -2.0, -hd, -2.4, f1, -hd + t);
  h.addWall(2.4, -2.0, -hd, hw, f1, -hd + t);
  h.addWall(-hw, -2.0, -hd, -hw + t, f1, hd);
  h.addWall(hw - t, -2.0, -hd, hw, f1, hd);

  h.addRamp(6.4, -4.2, 9.2, 4.2, 'z-', 0.3, f1, 'metal');

  h.addSlab(-hw, -hd, 6.5, hd, f1, 0.4, 'concrete', 'Sala de Radar · Observatório');
  h.addSlab(6.4, -hd, hw, -4.1, f1, 0.4, 'concrete', 'Sala de Radar · Observatório');

  h.addWall(-hw, f1, hd - t, hw, roof, hd);
  h.addWall(-hw, f1, -hd, hw, roof, -hd + t);
  h.addWall(-hw, f1, -hd, -hw + t, roof, hd);
  h.addWall(hw - t, f1, -hd, hw, roof, hd);

  h.addRamp(-9.2, -4.2, -6.4, 4.2, 'z+', f1, roof, 'metal');

  h.addSlab(-6.5, -hd, hw, hd, roof, 0.45, 'concrete', 'Plataforma de Radares · Observatório');
  h.addSlab(-hw, 4.1, -6.4, hd, roof, 0.45, 'concrete', 'Plataforma de Radares · Observatório');
  h.addSlab(-hw, -hd, -6.4, -4.1, roof, 0.45, 'concrete', 'Plataforma de Radares · Observatório');

  // Solid Central Parabolic Radar Pedestal & Antenna Base Colliders
  h.addWall(-3.4, roof, -3.4, 3.4, roof + 8.5, 3.4);
  h.addWall(5.6, roof, -8.6, 8.6, roof + 16.0, -5.6);

  h.addWall(-hw, roof, hd - 0.35, hw, roof + 1.15, hd);
  h.addWall(-hw, roof, -hd, hw, roof + 1.15, -hd + 0.35);
  h.addWall(-hw, roof, -hd, -hw + 0.35, roof + 1.15, hd);
  h.addWall(hw - 0.35, roof, -hd, hw, roof + 1.15, hd);
}

/** Massive Walkable Offshore Oil Rig ("Plataforma de Petróleo") Colliders */
function addOilRigColliders(h: StructureColliderHelper) {
  const hw = 19.0;
  const hd = 17.0;
  const f1 = 4.4;
  const heliY = 8.4;

  // Main industrial steel grating deck (local y = 0 => world y = OIL_RIG_CENTER.deckY = 6.4!)
  // East entrance (+X) connects directly to Offshore Steel Bridge!
  h.addSlab(-hw, -hd, hw + 2.0, hd, 0.0, 0.9, 'metal', 'Convés Principal · Plataforma');

  // Perimeter deck safety railings (leaving wide 8m East bridge entrance at z in [-4, 4]!)
  h.addWall(-hw, 0, -hd, hw, 1.2, -hd + 0.4);
  h.addWall(-hw, 0, hd - 0.4, hw, 1.2, hd);
  h.addWall(-hw, 0, -hd, -hw + 0.4, 1.2, hd);
  h.addWall(hw - 0.4, 0, -hd, hw, 1.2, -4.0);
  h.addWall(hw - 0.4, 0, 4.0, hw, 1.2, hd);

  // Control Room Building (SW deck quadrant: x in [-16, -2], z in [4, 14])
  h.addWall(-16, 0, 4, -10.5, f1, 4.4);
  h.addWall(-7.5, 0, 4, -2, f1, 4.4);
  h.addWall(-16, 0, 13.6, -2, f1, 14);
  h.addWall(-16, 0, 4, -15.6, f1, 14);
  h.addWall(-2.4, 0, 4, -2, f1, 14);

  // Oil Storage Silo Tanks (NW quadrant)
  h.addWall(-15.5, 0, -13.5, -9.5, 5.5, -7.5);
  h.addWall(-7.5, 0, -13.5, -2.5, 5.5, -8.5);

  // Drilling Derrick Tower corner steel columns (NE/Center: x in [2, 12], z in [-12, -2])
  for (const dx of [2.5, 11.5]) {
    for (const dz of [-11.5, -2.5]) {
      h.addWall(dx - 0.65, 0, dz - 0.65, dx + 0.65, 22, dz + 0.65);
    }
  }

  // Exterior Steel Staircase from Main Deck -> Upper Control Roof Deck (f1 = 4.4)
  h.addRamp(-1.8, 5.0, 0.8, 12.6, 'z+', 0.0, f1, 'metal');
  h.addSlab(-16.2, 3.8, 1.0, 14.2, f1, 0.4, 'metal', 'Deck de Controle · Plataforma');

  // Staircase from Control Deck -> Elevated Helipad Deck (x in [-16, -4], z in [-4, 4] or above Control!)
  h.addRamp(-15.4, -2.0, -12.8, 4.0, 'z-', f1, heliY, 'metal');
  h.addSlab(-17.5, -15.5, -3.5, -1.8, heliY, 0.5, 'metal', 'Heliponto · Plataforma');
  // Helipad perimeter low safety edge
  h.addWall(-17.5, heliY, -15.5, -3.5, heliY + 0.9, -15.1);
  h.addWall(-17.5, heliY, -15.5, -17.1, heliY + 0.9, -1.8);
  h.addWall(-3.9, heliY, -15.5, -3.5, heliY + 0.9, -1.8);

  // Underwater solid jacket leg colliders (if diving under the Oil Rig!)
  for (const lx of [-15, 15]) {
    for (const lz of [-13, 13]) {
      h.addWall(lx - 1.5, -14, lz - 1.5, lx + 1.5, 0, lz + 1.5);
    }
  }
}

/**
 * Porto de Bermuda & Giant Enterable Cargo Ship ("Porto & Navio Cargueiro") Colliders:
 * - Concrete Harbor Quay Dock (lx in [-27, 27], lz in [-23, 1.5], topY = 0.0 -> world Y = 4.2m)
 * - Landward Access Ramp (North side of dock lz in [-26.8, -22.5])
 * - 2 Open Walk-In Shipping Containers on the Harbor Dock (with open doorway ends/sides & interior cover)
 * - Concrete barriers & stacked cargo crates on the dock to hide behind
 * - 2 Boarding Gangways connecting the Dock (lz = 1.2) to the Giant Cargo Ship Main Deck (lz = 4.2, topY = 0.8)
 * - 1 Giant Enterable Cargo Ship (54m x 18m, lx in [-26.5, 26.5], lz in [4.0, 22.0]):
 *   - Walkable Main Cargo Deck (topY = 0.8)
 *   - 2 Open Walk-In Shipping Containers on the Ship Deck (with open ends & side breaches + interior crates)
 *   - Enterable 2-Story Ship Bridge Cabin at Stern (lx in [14, 24.5], lz in [6.5, 19.5]) with stairs up to Captain's Bridge!
 */
function addHarborAndShipColliders(h: StructureColliderHelper) {
  // 1. Concrete Harbor Quay Dock Slab & North Landward Access Ramp
  h.addSlab(-27.0, -23.0, 27.0, 1.5, 0.0, 1.4, 'concrete', 'Cais do Porto');
  h.addRamp(-9.0, -26.8, 9.0, -22.6, 'z+', -0.65, 0.0, 'concrete');

  // 2. Open Walk-In Shipping Container 1 on Dock West (Blue Container: lx in [-22, -10], lz in [-17, -12.4], height 3.4m)
  // Open on East end (lx = -10) AND has a 3m side breach doorway on South wall (lx in [-16.5, -13.5])
  h.addSlab(-22.0, -17.0, -10.0, -12.4, 0.08, 0.25, 'metal', 'Dentro do Contêiner Azul');
  h.addSlab(-22.0, -17.0, -10.0, -12.4, 3.4, 0.28, 'metal', 'Teto do Contêiner · Porto');
  // North wall
  h.addWall(-22.0, 0.0, -17.0, -10.0, 3.4, -16.65);
  // South wall with side doorway gap [-16.5, -13.5]
  h.addWall(-22.0, 0.0, -12.75, -16.5, 3.4, -12.4);
  h.addWall(-13.5, 0.0, -12.75, -10.0, 3.4, -12.4);
  // West back wall (East end at lx = -10 is wide open!)
  h.addWall(-22.0, 0.0, -17.0, -21.65, 3.4, -12.4);
  // Interior wooden cover crate inside Blue Container to hide behind
  h.addWall(-19.8, 0.08, -15.6, -18.0, 1.25, -13.8);

  // 3. Open Walk-In Shipping Container 2 on Dock East (Red Container: lx in [5, 17], lz in [-17, -12.4], height 3.4m)
  // Both West (lx = 5) and East (lx = 17) doors are wide open for run-through cover!
  h.addSlab(5.0, -17.0, 17.0, -12.4, 0.08, 0.25, 'metal', 'Dentro do Contêiner Vermelho');
  h.addSlab(5.0, -17.0, 17.0, -12.4, 3.4, 0.28, 'metal', 'Teto do Contêiner · Porto');
  h.addWall(5.0, 0.0, -17.0, 17.0, 3.4, -16.65);
  h.addWall(5.0, 0.0, -12.75, 17.0, 3.4, -12.4);
  // Interior cover crate inside Red Container
  h.addWall(10.2, 0.08, -16.1, 12.0, 1.25, -14.5);

  // 4. Harbor Dock Tactical Cover (Concrete Barriers, Cargo Pallets, Crane Legs)
  // Central concrete barriers & supply crates to crouch/hide behind
  h.addWall(-4.2, 0.0, -14.2, 1.2, 1.35, -12.0);
  h.addWall(-23.5, 0.0, -6.5, -19.5, 1.45, -3.8);
  h.addWall(19.5, 0.0, -9.5, 24.0, 2.2, -5.8);
  // Harbor Gantry Crane 4 steel support legs (player can run between legs!)
  for (const cx of [-7.5, -1.5]) {
    for (const cz of [-8.5, -2.0]) {
      h.addWall(cx - 0.55, 0.0, cz - 0.55, cx + 0.55, 11.5, cz + 0.55);
    }
  }

  // 5. Twin Boarding Gangways ("Passarelas do Navio") from Dock (lz = 1.1, y = 0.0) to Cargo Ship Deck (lz = 4.3, y = 0.8)
  h.addRamp(-13.2, 1.1, -8.4, 4.3, 'z+', 0.0, 0.8, 'metal');
  h.addRamp(7.4, 1.1, 12.2, 4.3, 'z+', 0.0, 0.8, 'metal');

  // 6. GIANT ENTERABLE CARGO SHIP ("Navio Cargueiro" — 53m long x 18m wide, moored at lz in [4.0, 22.0])
  const shipDeckY = 0.8;
  h.addSlab(-26.5, 4.0, 26.5, 22.0, shipDeckY, 1.6, 'metal', 'Convés do Navio Cargueiro');
  // Lower hull solid block below main deck (prevents swimming/boats clipping through ship hull)
  h.addWall(-26.5, -5.5, 4.2, 26.5, shipDeckY - 0.2, 21.8);

  // Ship perimeter steel bulwark walls (with open gaps at the 2 boarding gangways!)
  // North dockside bulwark (lz in [4.0, 4.38]) with gaps at [-13.3, -8.3] and [7.3, 12.3]
  h.addWall(-26.5, shipDeckY, 4.0, -13.3, shipDeckY + 1.25, 4.38);
  h.addWall(-8.3, shipDeckY, 4.0, 7.3, shipDeckY + 1.25, 4.38);
  h.addWall(12.3, shipDeckY, 4.0, 26.5, shipDeckY + 1.25, 4.38);
  // South seaside bulwark
  h.addWall(-26.5, shipDeckY, 21.62, 26.5, shipDeckY + 1.3, 22.0);
  // West bow & East stern bulwarks
  h.addWall(-26.5, shipDeckY, 4.0, -26.0, shipDeckY + 1.6, 22.0);
  h.addWall(26.0, shipDeckY, 4.0, 26.5, shipDeckY + 1.6, 22.0);

  // 7. Open Walk-In Container 3 on Cargo Ship Deck (Green Container: lx in [-17.5, -5.5], lz in [10.0, 14.6])
  // Open on East end (lx = -5.5) AND has a 3.4m open side doorway on North wall (lx in [-13.2, -9.8])
  h.addSlab(-17.5, 10.0, -5.5, 14.6, shipDeckY + 0.08, 0.25, 'metal', 'Dentro do Contêiner · Navio');
  h.addSlab(-17.5, 10.0, -5.5, 14.6, shipDeckY + 3.4, 0.28, 'metal', 'Teto do Contêiner · Navio');
  // North wall with doorway gap [-13.2, -9.8]
  h.addWall(-17.5, shipDeckY, 10.0, -13.2, shipDeckY + 3.4, 10.35);
  h.addWall(-9.8, shipDeckY, 10.0, -5.5, shipDeckY + 3.4, 10.35);
  // South wall & West back wall
  h.addWall(-17.5, shipDeckY, 14.25, -5.5, shipDeckY + 3.4, 14.6);
  h.addWall(-17.5, shipDeckY, 10.0, -17.15, shipDeckY + 3.4, 14.6);
  // Interior cover crate inside Ship Green Container
  h.addWall(-15.5, shipDeckY + 0.08, 11.4, -13.8, shipDeckY + 1.28, 13.2);

  // 8. Open Walk-In Container 4 on Cargo Ship Deck (Orange Container: lx in [-1.5, 10.5], lz in [13.5, 18.1])
  // Open on West end (lx = -1.5) AND has a 3.4m open side doorway on North wall (lx in [2.8, 6.2])
  h.addSlab(-1.5, 13.5, 10.5, 18.1, shipDeckY + 0.08, 0.25, 'metal', 'Dentro do Contêiner · Navio');
  h.addSlab(-1.5, 13.5, 10.5, 18.1, shipDeckY + 3.4, 0.28, 'metal', 'Teto do Contêiner · Navio');
  h.addWall(-1.5, shipDeckY, 13.5, 2.8, shipDeckY + 3.4, 13.85);
  h.addWall(6.2, shipDeckY, 13.5, 10.5, shipDeckY + 3.4, 13.85);
  h.addWall(-1.5, shipDeckY, 17.75, 10.5, shipDeckY + 3.4, 18.1);
  h.addWall(10.15, shipDeckY, 13.5, 10.5, shipDeckY + 3.4, 18.1);
  // Interior cover crate inside Ship Orange Container
  h.addWall(7.2, shipDeckY + 0.08, 15.0, 9.0, shipDeckY + 1.28, 16.8);

  // 9. Ship Deck Tactical Cover Crates & Hiding Spots (Bow & Midship)
  h.addWall(-23.2, shipDeckY, 11.0, -20.2, shipDeckY + 1.4, 14.8);
  h.addWall(-1.0, shipDeckY, 6.8, 3.8, shipDeckY + 1.35, 9.2);

  // 10. Enterable 2-Story Ship Bridge Superstructure ("Cabine de Comando do Navio": lx in [14.0, 24.5], lz in [6.5, 19.5])
  const bridgeFloor1Y = shipDeckY + 3.8; // 4.6m local Y
  // Lower Bridge Cabin floor & walls (wide open West doorway at lx = 14.0, lz in [11.2, 15.6] & North doorway at lz = 6.5, lx in [18.0, 21.0])
  h.addSlab(14.0, 6.5, 24.5, 19.5, shipDeckY + 0.06, 0.25, 'metal', 'Cabine Interna · Navio');
  // West front wall with 4.4m doorway [11.2, 15.6]
  h.addWall(14.0, shipDeckY, 6.5, 14.4, bridgeFloor1Y, 11.2);
  h.addWall(14.0, shipDeckY, 15.6, 14.4, bridgeFloor1Y, 19.5);
  // North wall with 3.0m doorway [18.0, 21.0]
  h.addWall(14.0, shipDeckY, 6.5, 18.0, bridgeFloor1Y, 6.9);
  h.addWall(21.0, shipDeckY, 6.5, 24.5, bridgeFloor1Y, 6.9);
  // South & East walls of Ship Cabin
  h.addWall(14.0, shipDeckY, 19.1, 24.5, bridgeFloor1Y, 19.5);
  h.addWall(24.1, shipDeckY, 6.5, 24.5, bridgeFloor1Y, 19.5);
  // Interior navigation table cover inside Ship Cabin
  h.addWall(18.5, shipDeckY + 0.06, 12.0, 20.8, shipDeckY + 1.2, 14.8);

  // Exterior Steel Staircase climbing from Ship Main Deck (lx in [11.4, 13.8], lz in [6.6, 10.8]) up to Captain's Upper Bridge Deck
  h.addRamp(11.4, 6.6, 13.8, 10.8, 'z-', shipDeckY, bridgeFloor1Y, 'metal');
  h.addSlab(11.4, 5.2, 24.5, 19.5, bridgeFloor1Y, 0.38, 'metal', 'Ponte de Comando · Navio');
  // Upper Bridge safety railings (leaving stair arrival gap at West-North corner)
  h.addWall(14.0, bridgeFloor1Y, 19.15, 24.5, bridgeFloor1Y + 1.1, 19.5);
  h.addWall(24.15, bridgeFloor1Y, 5.2, 24.5, bridgeFloor1Y + 1.1, 19.5);
  h.addWall(14.0, bridgeFloor1Y, 5.2, 24.5, bridgeFloor1Y + 1.1, 5.55);
}

// ============================================================================
// SUB-STEPPED ZERO-TUNNEL COLLISION, SUPPORT & SWIMMING / DIVING SOLVER
// ============================================================================

/**
 * Empurra um personagem para fora de TUDO que é sólido: paredes/móveis/
 * cercas (AABB), troncos/pedras/barris/postes/lançadores/pernas de
 * tirolesa (cilindros) e veículos estacionados (caixa girada).
 * Antes, a partida só resolvia paredes — dava para atravessar árvore,
 * pedra, barril e carro parado. Portas/vãos continuam livres porque
 * simplesmente não têm colisor.
 */
export function resolveWorldCollisions(
  pos: { x: number; y: number; z: number },
  colliders: WorldColliders,
  radius = PLAYER_RADIUS,
): void {
  const feetY = pos.y + 0.28;
  const headY = pos.y + PLAYER_HEIGHT - 0.12;
  for (let pass = 0; pass < 3; pass++) {
    for (const w of colliders.walls) {
      if (headY <= w.minY || feetY >= w.maxY) continue;
      const cx = Math.max(w.minX, Math.min(pos.x, w.maxX));
      const cz = Math.max(w.minZ, Math.min(pos.z, w.maxZ));
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq >= radius * radius) continue;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        pos.x += (dx / d) * (radius - d);
        pos.z += (dz / d) * (radius - d);
      } else {
        const pen = [
          [pos.x - w.minX, 'l'], [w.maxX - pos.x, 'r'],
          [pos.z - w.minZ, 'b'], [w.maxZ - pos.z, 'f'],
        ] as Array<[number, string]>;
        pen.sort((a, b) => a[0] - b[0]);
        if (pen[0][1] === 'l') pos.x = w.minX - radius;
        else if (pen[0][1] === 'r') pos.x = w.maxX + radius;
        else if (pen[0][1] === 'b') pos.z = w.minZ - radius;
        else pos.z = w.maxZ + radius;
      }
    }
    for (const c of colliders.cylinders) {
      if (headY <= c.minY || feetY >= c.maxY) continue;
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minDist = radius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq >= minDist * minDist) continue;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        pos.x += (dx / d) * (minDist - d);
        pos.z += (dz / d) * (minDist - d);
      } else {
        pos.x += minDist;
      }
    }
    for (const dv of colliders.dynamicVehicles) {
      if (headY <= dv.y - 0.5 || feetY >= dv.y + dv.h) continue;
      const cos = Math.cos(dv.yaw);
      const sin = Math.sin(dv.yaw);
      const relX = pos.x - dv.x;
      const relZ = pos.z - dv.z;
      const lx = relX * cos - relZ * sin;
      const lz = relX * sin + relZ * cos;
      const cx = Math.max(-dv.hw, Math.min(lx, dv.hw));
      const cz = Math.max(-dv.hl, Math.min(lz, dv.hl));
      const dx = lx - cx;
      const dz = lz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq >= radius * radius) continue;
      let pushLx = 0;
      let pushLz = 0;
      if (dSq > 1e-8) {
        const d = Math.sqrt(dSq);
        pushLx = (dx / d) * (radius - d);
        pushLz = (dz / d) * (radius - d);
      } else {
        const pen: Array<[number, number, number]> = [
          [lx + dv.hw, -(lx + dv.hw + radius), 0],
          [dv.hw - lx, dv.hw - lx + radius, 0],
          [lz + dv.hl, 0, -(lz + dv.hl + radius)],
          [dv.hl - lz, 0, dv.hl - lz + radius],
        ];
        pen.sort((a, b) => a[0] - b[0]);
        pushLx = pen[0][1];
        pushLz = pen[0][2];
      }
      pos.x += pushLx * cos + pushLz * sin;
      pos.z += -pushLx * sin + pushLz * cos;
    }
  }
}

export function sampleSupportHeight(
  x: number,
  currentY: number,
  z: number,
  colliders: WorldColliders,
  maxStepUp = 1.05,
): { y: number; surface: SurfaceType; floorLabel: string; onStructure: boolean } {
  let bestY = getTerrainHeight(x, z);
  let bestSurface: SurfaceType = getSurfaceType(x, z);
  let bestLabel = bestY <= WATER_LEVEL + 0.05 ? 'Fundo do Mar' : 'Solo';
  let onStructure = false;

  const bridgeY = getBridgeDeckHeightAt(x, z);
  if (bridgeY !== null && bridgeY <= currentY + maxStepUp && bridgeY > bestY) {
    bestY = bridgeY;
    bestSurface = 'road';
    bestLabel =
      z > BRIDGE_CONFIG.startZ - 20
        ? 'Ponte Sul'
        : x < -120
          ? 'Ponte Oceânica'
          : 'Ponte · Ilha Central';
    onStructure = true;
  }

  for (let i = 0; i < colliders.slabs.length; i++) {
    const slab = colliders.slabs[i];
    if (
      x >= slab.minX - PLAYER_RADIUS * 0.45 &&
      x <= slab.maxX + PLAYER_RADIUS * 0.45 &&
      z >= slab.minZ - PLAYER_RADIUS * 0.45 &&
      z <= slab.maxZ + PLAYER_RADIUS * 0.45
    ) {
      if (slab.topY <= currentY + maxStepUp && slab.topY > bestY) {
        bestY = slab.topY;
        bestSurface = slab.surface;
        bestLabel = slab.floorLabel ?? 'Estrutura';
        onStructure = true;
      }
    }
  }

  for (let i = 0; i < colliders.ramps.length; i++) {
    const r = colliders.ramps[i];
    if (
      x >= r.minX - 0.15 &&
      x <= r.maxX + 0.15 &&
      z >= r.minZ - 0.15 &&
      z <= r.maxZ + 0.15
    ) {
      let t = 0;
      if (r.axis === 'x+') t = (x - r.minX) / Math.max(0.01, r.maxX - r.minX);
      else if (r.axis === 'x-') t = (r.maxX - x) / Math.max(0.01, r.maxX - r.minX);
      else if (r.axis === 'z+') t = (z - r.minZ) / Math.max(0.01, r.maxZ - r.minZ);
      else t = (r.maxZ - z) / Math.max(0.01, r.maxZ - r.minZ);
      t = Math.max(0, Math.min(1, t));
      const rampY = r.startY + (r.endY - r.startY) * t;
      if (rampY <= currentY + maxStepUp + 0.35 && rampY > bestY) {
        bestY = rampY;
        bestSurface = r.surface;
        bestLabel = 'Escada';
        onStructure = true;
      }
    }
  }

  return { y: bestY, surface: bestSurface, floorLabel: bestLabel, onStructure };
}

export function resolvePlayerStep(
  state: PlayerPhysicsState,
  moveX: number,
  moveZ: number,
  jumpTriggered: boolean,
  dt: number,
  colliders: WorldColliders,
  swimVertInput = 0, // +1 = swim up (Space), -1 = dive underwater (C / Ctrl / looking down)
): void {
  const clampedDt = Math.min(dt, 0.05);
  const totalDisp = Math.hypot(moveX * clampedDt, moveZ * clampedDt);
  const subSteps = Math.max(1, Math.ceil(totalDisp / 0.24));
  const subDt = clampedDt / subSteps;
  const limit = WORLD_HALF_SIZE - 18;

  let nx = state.x;
  let nz = state.z;
  const feetCheckY = state.y + 0.28;
  const headCheckY = state.y + PLAYER_HEIGHT - 0.12;

  for (let s = 0; s < subSteps; s++) {
    nx = Math.max(-limit, Math.min(limit, nx + moveX * subDt));
    nz = Math.max(-limit, Math.min(limit, nz + moveZ * subDt));

    for (let pass = 0; pass < 3; pass++) {
      // 1. Solid AABB walls, fences, buildings, vehicles & Oil Rig jacket legs
      for (let i = 0; i < colliders.walls.length; i++) {
        const w = colliders.walls[i];
        if (headCheckY <= w.minY || feetCheckY >= w.maxY) continue;

        const closestX = Math.max(w.minX, Math.min(nx, w.maxX));
        const closestZ = Math.max(w.minZ, Math.min(nz, w.maxZ));
        const dx = nx - closestX;
        const dz = nz - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const overlap = PLAYER_RADIUS - dist;
            nx += (dx / dist) * overlap;
            nz += (dz / dist) * overlap;
          } else {
            const penLeft = nx - w.minX;
            const penRight = w.maxX - nx;
            const penBack = nz - w.minZ;
            const penFront = w.maxZ - nz;
            const minPen = Math.min(penLeft, penRight, penBack, penFront);
            if (minPen === penLeft) nx = w.minX - PLAYER_RADIUS;
            else if (minPen === penRight) nx = w.maxX + PLAYER_RADIUS;
            else if (minPen === penBack) nz = w.minZ - PLAYER_RADIUS;
            else nz = w.maxZ + PLAYER_RADIUS;
          }
        }
      }

      // 2. Solid Cylindrical Colliders (Tree Trunks, Palm Trunks, Large Coastal Boulders!)
      for (let i = 0; i < colliders.cylinders.length; i++) {
        const c = colliders.cylinders[i];
        if (headCheckY <= c.minY || feetCheckY >= c.maxY) continue;
        const dx = nx - c.x;
        const dz = nz - c.z;
        const minDist = PLAYER_RADIUS + c.radius;
        const distSq = dx * dx + dz * dz;
        if (distSq < minDist * minDist) {
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const push = minDist - dist;
            nx += (dx / dist) * push;
            nz += (dz / dist) * push;
          } else {
            nx += minDist;
          }
        }
      }

      // 3. Solid Dynamic Vehicles (2-seater cars, motorcycles, and helicopter)
      for (let i = 0; i < colliders.dynamicVehicles.length; i++) {
        const dv = colliders.dynamicVehicles[i];
        if (headCheckY <= dv.y - 0.5 || feetCheckY >= dv.y + dv.h) continue;
        const cos = Math.cos(dv.yaw);
        const sin = Math.sin(dv.yaw);
        // Transform player pos into vehicle local frame (Right=+X, Forward=+Z)
        const relX = nx - dv.x;
        const relZ = nz - dv.z;
        const lx = relX * cos - relZ * sin;
        const lz = relX * sin + relZ * cos;
        const cx = Math.max(-dv.hw, Math.min(lx, dv.hw));
        const cz = Math.max(-dv.hl, Math.min(lz, dv.hl));
        const dx = lx - cx;
        const dz = lz - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
          let pushLx = 0;
          let pushLz = 0;
          if (distSq > 1e-8) {
            const dist = Math.sqrt(distSq);
            const overlap = PLAYER_RADIUS - dist;
            pushLx = (dx / dist) * overlap;
            pushLz = (dz / dist) * overlap;
          } else {
            const pL = lx + dv.hw;
            const pR = dv.hw - lx;
            const pB = lz + dv.hl;
            const pF = dv.hl - lz;
            const m = Math.min(pL, pR, pB, pF);
            if (m === pL) pushLx = -(pL + PLAYER_RADIUS);
            else if (m === pR) pushLx = pR + PLAYER_RADIUS;
            else if (m === pB) pushLz = -(pB + PLAYER_RADIUS);
            else pushLz = pF + PLAYER_RADIUS;
          }
          // Transform local push back to world space
          nx += pushLx * cos + pushLz * sin;
          nz += -pushLx * sin + pushLz * cos;
        }
      }
    }
  }

  const support = sampleSupportHeight(nx, state.y, nz, colliders, state.grounded ? 1.05 : 0.45);
  const terrainAtPos = getTerrainHeight(nx, nz);
  const inDeepWater = !support.onStructure && terrainAtPos < WATER_LEVEL - 0.95 && state.y < WATER_LEVEL + 0.35;

  // === SWIMMING & DIVING PHYSICS ("Ao entrar na água, o personagem deve mergulhar") ===
  if (inDeepWater) {
    state.isSwimming = true;
    state.grounded = false;
    state.coyoteTimer = 0;

    // Target vertical velocity: smooth underwater diving when pressing C/Ctrl or looking down + moving!
    const surfaceFloatY = WATER_LEVEL - 1.18;
    let targetVy = 0;
    if (swimVertInput < -0.05) {
      // Actively diving deeper underwater!
      targetVy = swimVertInput * 4.8;
    } else if (swimVertInput > 0.05) {
      // Swimming upward toward the ocean surface
      targetVy = swimVertInput * 4.6;
    } else if (state.y > surfaceFloatY) {
      // Natural gentle plunge/submersion upon entering deep water
      targetVy = -2.8;
    } else {
      // Gentle underwater neutral buoyancy hover when submerged
      targetVy = 0;
    }

    state.vy += (targetVy - state.vy) * (1 - Math.exp(-7 * clampedDt));
    let ny = state.y + state.vy * clampedDt;

    // Never sink below seabed or float above water surface while swimming
    const seabedMinY = terrainAtPos + 0.35;
    if (ny < seabedMinY) {
      ny = seabedMinY;
      state.vy = Math.max(0, state.vy);
    }
    if (ny > surfaceFloatY) {
      ny = surfaceFloatY;
      if (state.vy > 0) state.vy = 0;
    }

    state.x = nx;
    state.y = ny;
    state.z = nz;
    state.vx = moveX;
    state.vz = moveZ;
    state.surface = 'water';
    state.waterDepth = Math.max(0, WATER_LEVEL - (ny + 1.35));
    state.isUnderwater = ny + 1.42 < WATER_LEVEL;
    state.floorLabel = state.isUnderwater ? 'Mergulhando' : 'Nadando';
    state.fallPeakY = ny;
    state.lastFallDamage = 0;
    state.lastFallHeight = 0;
    return;
  }

  // Exiting water onto shallow beach/shoreline
  state.isSwimming = false;
  state.isUnderwater = false;
  state.waterDepth = 0;
  state.lastFallDamage = 0;
  state.lastFallHeight = 0;
  if (typeof state.maxHp !== 'number') state.maxHp = PLAYER_MAX_HP;
  if (typeof state.hp !== 'number') state.hp = state.maxHp;
  if (typeof state.fallPeakY !== 'number') state.fallPeakY = state.y;

  if (state.grounded) {
    state.coyoteTimer = 0.11;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - clampedDt);
  }

  if (jumpTriggered && state.coyoteTimer > 0) {
    state.vy = JUMP_SPEED;
    state.grounded = false;
    state.coyoteTimer = 0;
  }

  state.vy -= GRAVITY * clampedDt;
  let ny = state.y + state.vy * clampedDt;

  if (state.vy > 0) {
    for (let i = 0; i < colliders.slabs.length; i++) {
      const slab = colliders.slabs[i];
      if (nx >= slab.minX && nx <= slab.maxX && nz >= slab.minZ && nz <= slab.maxZ) {
        const slabBottom = slab.topY - slab.thickness;
        if (state.y + PLAYER_HEIGHT <= slabBottom + 0.25 && ny + PLAYER_HEIGHT > slabBottom) {
          ny = slabBottom - PLAYER_HEIGHT;
          state.vy = 0;
        }
      }
    }
  }

  const wasGrounded = state.grounded;
  if (!wasGrounded) {
    state.fallPeakY = Math.max(state.fallPeakY ?? state.y, state.y, ny);
  }

  if (ny <= support.y) {
    ny = support.y;
    if (!wasGrounded) {
      const peakY = Math.max(state.fallPeakY ?? ny, state.y);
      const dropHeight = Math.max(0, peakY - ny);
      const dmg = computeFallDamage(dropHeight);
      if (dmg > 0) {
        state.lastFallDamage = dmg;
        state.lastFallHeight = Number(dropHeight.toFixed(1));
        state.hp = Math.max(0, (state.hp ?? PLAYER_MAX_HP) - dmg);
      }
    }
    state.fallPeakY = ny;
    state.vy = 0;
    state.grounded = true;
    state.surface = support.surface;
    state.floorLabel = support.floorLabel;
  } else if (state.grounded && ny - support.y <= 0.35 && state.vy <= 0) {
    ny = support.y;
    state.fallPeakY = ny;
    state.vy = 0;
    state.grounded = true;
    state.surface = support.surface;
    state.floorLabel = support.floorLabel;
  } else {
    if (wasGrounded) {
      state.fallPeakY = Math.max(state.y, ny);
    }
    state.grounded = false;
  }

  state.x = nx;
  state.y = ny;
  state.z = nz;
  state.vx = moveX;
  state.vz = moveZ;
}

// ============================================================================
// DRIVABLE 2-SEATER CARS, MOTORCYCLES & HELICOPTER PHYSICS
// ============================================================================
export interface VehicleState {
  def: VehicleDef;
  seats: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
  rotorAngle: number;
  rotorSpeed: number;
  /** v33: velocidade lateral do helicóptero (joystick esquerda/direita). */
  strafeSpeed?: number;
  occupied: boolean;
  seatIndex: 0 | 1;
  atAltitudeCeiling: boolean;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  sunkInWater: boolean;
  lastCollisionDamage: number;
  damageFlashTimer: number;
}

export function getVehicleMaxHp(kind: VehicleKind): number {
  switch (kind) {
    case 'moto':
      return 220;
    case 'tuktuk':
      return 260;
    case 'sports':
      return 320;
    case 'jeep':
    case 'pickup':
      return 400;
    case 'helicopter':
      return 480;
    case 'boat':
      return 340;
    case 'truck':
      return 520;
  }
}

export function applyVehicleWeaponDamage(
  v: VehicleState,
  damage: number,
): { destroyedNow: boolean; damageApplied: number } {
  if (v.destroyed) {
    return { destroyedNow: false, damageApplied: 0 };
  }
  const dmg = Math.max(1, Math.round(damage));
  v.hp = Math.max(0, v.hp - dmg);
  v.damageFlashTimer = 0.25;
  if (v.hp <= 0) {
    v.destroyed = true;
    v.speed = 0;
    v.vx = 0;
    v.vz = 0;
    return { destroyedNow: true, damageApplied: dmg };
  }
  return { destroyedNow: false, damageApplied: dmg };
}

export function getVehicleColliderDims(kind: VehicleKind): { hw: number; hl: number; h: number } {
  switch (kind) {
    case 'jeep':
      return { hw: 1.12, hl: 2.2, h: 1.85 };
    case 'pickup':
      return { hw: 1.12, hl: 2.5, h: 1.78 };
    case 'sports':
      return { hw: 1.08, hl: 2.32, h: 1.32 };
    case 'tuktuk':
      return { hw: 0.88, hl: 1.55, h: 1.88 };
    case 'truck':
      return { hw: 1.4, hl: 3.2, h: 2.65 };
    case 'moto':
      return { hw: 0.55, hl: 1.25, h: 1.25 };
    case 'boat':
      return { hw: 1.15, hl: 2.9, h: 1.5 };
    case 'helicopter':
      return { hw: 1.55, hl: 3.2, h: 3.0 };
  }
}

export function getVehicleSpecs(kind: VehicleKind): {
  topSpeed: number;
  reverseSpeed: number;
  accel: number;
  brake: number;
  turnRate: number;
  radius: number;
  maxLean: number;
} {
  switch (kind) {
    case 'sports':
      return { topSpeed: 34, reverseSpeed: 12, accel: 22, brake: 34, turnRate: 2.25, radius: 1.65, maxLean: 0.04 };
    case 'moto':
      return { topSpeed: 32, reverseSpeed: 8, accel: 26, brake: 32, turnRate: 2.85, radius: 0.9, maxLean: 0.42 };
    case 'pickup':
      return { topSpeed: 26, reverseSpeed: 11, accel: 17, brake: 28, turnRate: 1.95, radius: 1.75, maxLean: 0.05 };
    case 'jeep':
      return { topSpeed: 25, reverseSpeed: 11, accel: 18, brake: 28, turnRate: 2.05, radius: 1.65, maxLean: 0.06 };
    case 'tuktuk':
      return { topSpeed: 21, reverseSpeed: 9, accel: 16, brake: 25, turnRate: 2.5, radius: 1.3, maxLean: 0.12 };
    case 'truck':
      return { topSpeed: 21, reverseSpeed: 8, accel: 12, brake: 22, turnRate: 1.55, radius: 2.2, maxLean: 0.03 };
    case 'boat':
      return { topSpeed: 24, reverseSpeed: 7, accel: 13, brake: 16, turnRate: 1.7, radius: 1.8, maxLean: 0.1 };
    case 'helicopter':
      return { topSpeed: 34, reverseSpeed: 18, accel: 20, brake: 18, turnRate: 1.9, radius: 2.35, maxLean: 0.28 };
  }
}

export function createVehicleStates(defs: VehicleDef[]): VehicleState[] {
  return defs.map((def) => {
    const maxHp = getVehicleMaxHp(def.kind);
    return {
      def,
      seats: def.seats ?? VEHICLE_SEATS,
      x: def.x,
      y: def.overrideY ?? getTerrainHeight(def.x, def.z),
      z: def.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: def.rotY,
      pitch: 0,
      roll: 0,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      rotorAngle: 0,
      rotorSpeed: 0,
      occupied: false,
      seatIndex: 0,
      atAltitudeCeiling: false,
      hp: maxHp,
      maxHp,
      destroyed: false,
      sunkInWater: false,
      lastCollisionDamage: 0,
      damageFlashTimer: 0,
    };
  });
}

export function syncDynamicVehicleColliders(
  colliders: WorldColliders,
  vehicles: VehicleState[],
  ignoreId?: string | null,
): void {
  colliders.dynamicVehicles.length = 0;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (ignoreId && v.def.id === ignoreId) continue;
    const d = getVehicleColliderDims(v.def.kind);
    colliders.dynamicVehicles.push({
      id: v.def.id,
      x: v.x,
      y: v.y,
      z: v.z,
      yaw: v.yaw,
      hw: d.hw,
      hl: d.hl,
      h: d.h,
    });
  }
}

export function findNearbyVehicle(
  px: number,
  py: number,
  pz: number,
  maxDist: number,
  vehicles: VehicleState[],
): { vehicle: VehicleState; dist: number } | null {
  let best: { vehicle: VehicleState; dist: number } | null = null;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.destroyed || v.sunkInWater) continue;
    const radiusBoost = v.def.kind === 'helicopter' ? 1.4 : v.def.kind === 'truck' ? 0.9 : 0;
    const d = Math.hypot(px - v.x, (py - v.y) * 0.6, pz - v.z);
    if (d < maxDist + radiusBoost && (!best || d < best.dist)) {
      best = { vehicle: v, dist: d };
    }
  }
  return best;
}

export function findSafeVehicleExitPoint(
  v: VehicleState,
  colliders: WorldColliders,
): { x: number; y: number; z: number } {
  const dims = getVehicleColliderDims(v.def.kind);
  const sideDist = dims.hw + (v.def.kind === 'helicopter' ? 1.5 : 1.05);
  const cos = Math.cos(v.yaw);
  const sin = Math.sin(v.yaw);
  const candidates = [
    { x: v.x - cos * sideDist, z: v.z + sin * sideDist }, // Left
    { x: v.x + cos * sideDist, z: v.z - sin * sideDist }, // Right
    { x: v.x - sin * (dims.hl + 1.1), z: v.z - cos * (dims.hl + 1.1) }, // Rear
    { x: v.x + sin * (dims.hl + 1.1), z: v.z + cos * (dims.hl + 1.1) }, // Front
  ];
  for (const cand of candidates) {
    const sup = sampleSupportHeight(cand.x, v.y + 1.5, cand.z, colliders, 1.4);
    let blocked = false;
    for (let i = 0; i < colliders.walls.length; i++) {
      const w = colliders.walls[i];
      if (sup.y + 1.6 <= w.minY || sup.y + 0.3 >= w.maxY) continue;
      if (cand.x > w.minX - 0.45 && cand.x < w.maxX + 0.45 && cand.z > w.minZ - 0.45 && cand.z < w.maxZ + 0.45) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      return { x: cand.x, y: sup.y + 0.04, z: cand.z };
    }
  }
  const sup = sampleSupportHeight(candidates[0].x, v.y + 1.5, candidates[0].z, colliders, 1.4);
  return { x: candidates[0].x, y: sup.y + 0.04, z: candidates[0].z };
}

export function stepGroundVehicle(
  v: VehicleState,
  throttleInput: number,
  steerInput: number,
  handbrake: boolean,
  boost: boolean,
  dt: number,
  colliders: WorldColliders,
): void {
  const clampedDt = Math.min(dt, 0.05);
  v.lastCollisionDamage = 0;
  if (v.damageFlashTimer > 0) {
    v.damageFlashTimer = Math.max(0, v.damageFlashTimer - clampedDt);
  }

  // Destroyed or sunk vehicles cannot drive and settle onto the terrain/seabed
  if (v.destroyed || v.sunkInWater) {
    v.speed *= Math.exp(-5.0 * clampedDt);
    if (Math.abs(v.speed) < 0.05) v.speed = 0;
    v.vx = Math.sin(v.yaw) * v.speed;
    v.vz = Math.cos(v.yaw) * v.speed;
    const sup = sampleSupportHeight(v.x, v.y + 1.2, v.z, colliders, 1.35);
    const targetY = v.sunkInWater ? Math.min(sup.y, WATER_LEVEL - 1.35) : sup.y;
    v.y += (targetY - v.y) * (1 - Math.exp(-4.5 * clampedDt));
    return;
  }

  const specs = getVehicleSpecs(v.def.kind);
  const canDrive = v.occupied && v.seatIndex === 0;
  const throttle = canDrive ? throttleInput : 0;
  const steer = canDrive ? steerInput : 0;
  const brake = canDrive ? handbrake : !v.occupied;

  const maxFwd = specs.topSpeed * (boost && throttle > 0 ? 1.18 : 1.0);
  if (brake) {
    const decel = specs.brake * 1.4 * clampedDt;
    if (Math.abs(v.speed) <= decel) v.speed = 0;
    else v.speed -= Math.sign(v.speed) * decel;
  } else if (throttle > 0.05) {
    if (v.speed < 0) v.speed += specs.brake * clampedDt;
    else v.speed = Math.min(maxFwd, v.speed + specs.accel * throttle * clampedDt);
  } else if (throttle < -0.05) {
    if (v.speed > 0.4) v.speed -= specs.brake * clampedDt;
    else v.speed = Math.max(-specs.reverseSpeed, v.speed + specs.accel * 0.7 * throttle * clampedDt);
  } else {
    // Natural rolling resistance
    v.speed *= Math.exp(-1.9 * clampedDt);
    if (Math.abs(v.speed) < 0.06) v.speed = 0;
  }

  // Smooth steering proportional to speed (positive steerInput = right turn -> yaw decreases)
  const targetSteer = -steer * 0.55;
  v.steerAngle += (targetSteer - v.steerAngle) * (1 - Math.exp(-12 * clampedDt));
  const speedFactor = Math.min(1, Math.abs(v.speed) / 5.5);
  const dirSign = v.speed >= -0.1 ? 1 : -1;
  v.yaw += -steer * specs.turnRate * speedFactor * dirSign * clampedDt;

  // Dynamic motorcycle lean / car body roll
  const targetRoll = -steer * specs.maxLean * speedFactor;
  v.roll += (targetRoll - v.roll) * (1 - Math.exp(-10 * clampedDt));

  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  v.vx = fwdX * v.speed;
  v.vz = fwdZ * v.speed;

  const limit = WORLD_HALF_SIZE - 22;
  let nx = Math.max(-limit, Math.min(limit, v.x + v.vx * clampedDt));
  let nz = Math.max(-limit, Math.min(limit, v.z + v.vz * clampedDt));

  // Solid collision against building walls, bridge guardrails, and tree trunks (with crash damage!)
  const feetY = v.y + 0.35;
  const topY = v.y + getVehicleColliderDims(v.def.kind).h;
  const speedBeforeImpact = Math.abs(v.speed);
  let hitObstacle = false;

  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.walls.length; i++) {
      const w = colliders.walls[i];
      if (topY <= w.minY || feetY >= w.maxY) continue;
      const cx = Math.max(w.minX, Math.min(nx, w.maxX));
      const cz = Math.max(w.minZ, Math.min(nz, w.maxZ));
      const dx = nx - cx;
      const dz = nz - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq < specs.radius * specs.radius) {
        if (dSq > 1e-6) {
          const d = Math.sqrt(dSq);
          const push = specs.radius - d;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
        } else {
          nx = v.x;
          nz = v.z;
        }
        v.speed *= 0.45;
        hitObstacle = true;
      }
    }

    for (let i = 0; i < colliders.cylinders.length; i++) {
      const c = colliders.cylinders[i];
      if (topY <= c.minY || feetY >= c.maxY) continue;
      const dx = nx - c.x;
      const dz = nz - c.z;
      const minDist = specs.radius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        nx += (dx / d) * push;
        nz += (dz / d) * push;
        v.speed *= 0.48;
        hitObstacle = true;
      }
    }
  }

  // Apply crash damage if the vehicle collided at speed (>= 6.0 m/s)
  if (hitObstacle && speedBeforeImpact >= 6.0) {
    const crashDmg = Math.max(6, Math.round((speedBeforeImpact - 5.0) * 4.8));
    v.lastCollisionDamage = crashDmg;
    v.hp = Math.max(0, v.hp - crashDmg);
    v.damageFlashTimer = 0.35;
    if (v.hp <= 0) {
      v.destroyed = true;
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
    }
  }

  const finalSupport = sampleSupportHeight(nx, v.y + 1.4, nz, colliders, 1.45);
  if (v.def.kind === 'boat') {
    // Barco flutua, não afunda e não sobe na areia/terra firme
    if (!finalSupport.onStructure && finalSupport.y > WATER_LEVEL - 0.35) {
      v.speed *= 0.3;
    } else {
      v.x = nx; v.z = nz;
    }
    v.y += ((WATER_LEVEL + 0.15) - v.y) * (1 - Math.exp(-6 * clampedDt));
    v.pitch = Math.sin(performance.now() * 0.0012) * 0.02;
    return;
  }
  v.x = nx;
  v.z = nz;

  // Cars and motorcycles sink in water when driven off land/bridges into deep water!
  if (!finalSupport.onStructure && finalSupport.y < WATER_LEVEL - 0.5) {
    // Water drag slows vehicle rapidly and pulls it down below WATER_LEVEL toward the seabed
    v.speed *= Math.exp(-3.8 * clampedDt);
    const sinkTargetY = Math.min(finalSupport.y, WATER_LEVEL - 1.35);
    v.y += (sinkTargetY - v.y) * (1 - Math.exp(-4.2 * clampedDt));
    if (v.y < WATER_LEVEL - 0.45 || finalSupport.y < WATER_LEVEL - 0.85) {
      v.sunkInWater = true;
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
    }
  } else {
    // Smooth vertical suspension follow over terrain hills and bridge/harbor ramps
    v.y += (finalSupport.y - v.y) * (1 - Math.exp(-18 * clampedDt));
  }
  v.wheelSpin += (v.speed / 0.42) * clampedDt;
}

export function canExitHelicopter(v: VehicleState, colliders: WorldColliders): boolean {
  if (v.def.kind !== 'helicopter') return true;
  const sup = sampleSupportHeight(v.x, v.y + 1.0, v.z, colliders, 1.2);
  const aboveSupport = v.y - sup.y;
  const overDryOrDeck = sup.onStructure || sup.y > WATER_LEVEL + 0.08;
  return overDryOrDeck && aboveSupport <= 1.65
    && Math.hypot(v.speed, v.strafeSpeed ?? 0) < 6.5 && Math.abs(v.vy) < 4.5;
}

export function stepHelicopter(
  v: VehicleState,
  forwardInput: number,
  turnInput: number,
  ascendInput: number,
  descendInput: number,
  boost: boolean,
  dt: number,
  colliders: WorldColliders,
  strafeInput = 0,
): void {
  const clampedDt = Math.min(dt, 0.05);
  v.lastCollisionDamage = 0;
  if (v.damageFlashTimer > 0) {
    v.damageFlashTimer = Math.max(0, v.damageFlashTimer - clampedDt);
  }

  if (v.destroyed || v.sunkInWater) {
    v.rotorSpeed *= Math.exp(-3.0 * clampedDt);
    v.speed *= Math.exp(-3.5 * clampedDt);
    v.strafeSpeed = (v.strafeSpeed ?? 0) * Math.exp(-3.5 * clampedDt);
    v.vx = Math.sin(v.yaw) * v.speed + Math.cos(v.yaw) * v.strafeSpeed;
    v.vz = Math.cos(v.yaw) * v.speed - Math.sin(v.yaw) * v.strafeSpeed;
    v.vy -= 14.0 * clampedDt;
    const sup = sampleSupportHeight(v.x, v.y + 1.0, v.z, colliders, 1.2);
    const minY = v.sunkInWater ? Math.min(sup.y, WATER_LEVEL - 1.2) : Math.max(WATER_LEVEL + 0.2, sup.y);
    v.y = Math.max(minY, v.y + v.vy * clampedDt);
    if (v.y <= minY + 0.05) v.vy = 0;
    return;
  }

  const canPilot = v.occupied && v.seatIndex === 0;
  const targetRotorSpeed = v.occupied ? 1.0 : 0.0;
  v.rotorSpeed += (targetRotorSpeed - v.rotorSpeed) * (1 - Math.exp(-(v.occupied ? 2.6 : 0.9) * clampedDt));
  v.rotorAngle = (v.rotorAngle + v.rotorSpeed * 26 * clampedDt) % (Math.PI * 200);

  const support = sampleSupportHeight(v.x, v.y + 1.0, v.z, colliders, 1.2);
  const minFloorY = Math.max(WATER_LEVEL + 0.65, support.y);
  const groundedOnPad = v.y <= minFloorY + 0.15;

  const fwd = canPilot ? Math.max(-1, Math.min(1, forwardInput)) : 0;
  const strafe = canPilot ? Math.max(-1, Math.min(1, strafeInput)) : 0;
  const turn = canPilot ? Math.max(-1.6, Math.min(1.6, turnInput)) : 0;
  const up = canPilot ? ascendInput : 0;
  const down = canPilot ? descendInput : 0;

  // Lift & vertical altitude control with hard MAX_HELICOPTER_ALTITUDE ceiling
  const liftReady = v.rotorSpeed > 0.45;
  let targetVy = 0;
  if (v.occupied && liftReady) {
    if (up > 0 && !down) {
      targetVy = boost ? 16.5 : 12.5;
    } else if (down > 0 && !up) {
      // flare de pouso: perto do chão desce suave p/ não quebrar à toa
      const aboveFloor = v.y - minFloorY;
      targetVy = aboveFloor < 9 ? -Math.max(2.2, aboveFloor * 0.55) : -13.5;
    } else if (!groundedOnPad) {
      targetVy = 0; // Stable auto-hover when no vertical key pressed
    }
  } else if (!v.occupied && !groundedOnPad) {
    targetVy = -7.5; // Gentle auto-settle if exited just above ground
  }

  v.vy += (targetVy - v.vy) * (1 - Math.exp(-6.5 * clampedDt));
  let ny = v.y + v.vy * clampedDt;

  if (ny >= MAX_HELICOPTER_ALTITUDE) {
    ny = MAX_HELICOPTER_ALTITUDE;
    if (v.vy > 0) v.vy = 0;
    v.atAltitudeCeiling = true;
  } else {
    v.atAltitudeCeiling = ny >= MAX_HELICOPTER_ALTITUDE - 0.6;
  }

  const preLandVy = v.vy;
  if (ny <= minFloorY) {
    ny = minFloorY;
    if (v.vy < 0) v.vy = 0;
  }

  // Horizontal air thrust (only once lifted off or when rotor spun up!)
  const airFactor = groundedOnPad && ny <= minFloorY + 0.12 ? 0.12 : 1.0;
  if (canPilot && liftReady) {
    v.yaw += -turn * 1.85 * clampedDt;
  }
  const maxFlightSpeed = boost ? 38 : 28;
  const targetSpeed = liftReady ? fwd * maxFlightSpeed * airFactor : 0;
  v.speed += (targetSpeed - v.speed) * (1 - Math.exp(-3.4 * clampedDt));
  // v33: deslocamento lateral de verdade (não só girar): joystick p/ lado
  // desliza o helicóptero p/ esquerda/direita mantendo o nariz.
  const targetStrafe = liftReady ? strafe * (boost ? 24 : 19) * airFactor : 0;
  v.strafeSpeed = (v.strafeSpeed ?? 0)
    + (targetStrafe - (v.strafeSpeed ?? 0)) * (1 - Math.exp(-3.4 * clampedDt));
  if (!v.occupied) {
    v.speed *= Math.exp(-3.0 * clampedDt);
    v.strafeSpeed *= Math.exp(-3.0 * clampedDt);
  }

  const speedBeforeImpact = Math.hypot(v.speed, v.strafeSpeed);
  const fwdX = Math.sin(v.yaw);
  const fwdZ = Math.cos(v.yaw);
  const rightX = Math.cos(v.yaw);
  const rightZ = -Math.sin(v.yaw);
  v.vx = fwdX * v.speed + rightX * v.strafeSpeed;
  v.vz = fwdZ * v.speed + rightZ * v.strafeSpeed;

  const limit = WORLD_HALF_SIZE - 26;
  let nx = Math.max(-limit, Math.min(limit, v.x + v.vx * clampedDt));
  let nz = Math.max(-limit, Math.min(limit, v.z + v.vz * clampedDt));

  // Collision against tall structures (Oil Rig derrick, Clock Tower, Observatory dish, etc.)
  const heliBottom = ny + 0.3;
  const heliTop = ny + 3.0;
  const heliRadius = 2.45;
  let hitObstacle = false;
  for (let i = 0; i < colliders.walls.length; i++) {
    const w = colliders.walls[i];
    if (heliTop <= w.minY || heliBottom >= w.maxY) continue;
    const cx = Math.max(w.minX, Math.min(nx, w.maxX));
    const cz = Math.max(w.minZ, Math.min(nz, w.maxZ));
    const dx = nx - cx;
    const dz = nz - cz;
    const dSq = dx * dx + dz * dz;
    if (dSq < heliRadius * heliRadius && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const push = heliRadius - d;
      nx += (dx / d) * push;
      nz += (dz / d) * push;
      v.speed *= 0.55;
      v.strafeSpeed = (v.strafeSpeed ?? 0) * 0.55;
      hitObstacle = true;
    }
  }
  for (let i = 0; i < colliders.cylinders.length; i++) {
    const c = colliders.cylinders[i];
    if (heliTop <= c.minY || heliBottom >= c.maxY) continue;
    const dx = nx - c.x;
    const dz = nz - c.z;
    const minDist = heliRadius + c.radius;
    const dSq = dx * dx + dz * dz;
    if (dSq < minDist * minDist && dSq > 1e-6) {
      const d = Math.sqrt(dSq);
      const push = minDist - d;
      nx += (dx / d) * push;
      nz += (dz / d) * push;
      v.speed *= 0.55;
      v.strafeSpeed = (v.strafeSpeed ?? 0) * 0.55;
      hitObstacle = true;
    }
  }

  if ((hitObstacle && speedBeforeImpact >= 8.5) || (preLandVy < -10.5 && ny <= minFloorY + 0.05)) {
    const crashDmg = Math.max(12, Math.round((Math.max(speedBeforeImpact, Math.abs(preLandVy)) - 7.5) * 6.5));
    v.lastCollisionDamage = crashDmg;
    v.hp = Math.max(0, v.hp - crashDmg);
    v.damageFlashTimer = 0.35;
    if (v.hp <= 0) {
      v.destroyed = true;
      v.speed = 0;
      v.vx = 0;
      v.vz = 0;
    }
  }

  // Realistic pitch & bank angles
  const targetPitch = (v.speed / maxFlightSpeed) * 0.24;
  const targetRoll = (-turn * 0.2 - ((v.strafeSpeed ?? 0) / 24) * 0.22)
    * (v.occupied && !groundedOnPad ? 1 : 0);
  v.pitch += (targetPitch - v.pitch) * (1 - Math.exp(-7 * clampedDt));
  v.roll += (targetRoll - v.roll) * (1 - Math.exp(-7 * clampedDt));

  v.x = nx;
  v.y = ny;
  v.z = nz;
}

export function sampleCameraFloorY(
  x: number,
  z: number,
  anchorY: number,
  colliders: WorldColliders,
): number {
  let floorY = getTerrainHeight(x, z);

  const bridgeY = getBridgeDeckHeightAt(x, z);
  if (bridgeY !== null && anchorY >= bridgeY - 0.15 && bridgeY > floorY) {
    floorY = bridgeY;
  }

  for (let i = 0; i < colliders.slabs.length; i++) {
    const slab = colliders.slabs[i];
    if (
      anchorY >= slab.topY - 0.15 &&
      x >= slab.minX - 0.4 &&
      x <= slab.maxX + 0.4 &&
      z >= slab.minZ - 0.4 &&
      z <= slab.maxZ + 0.4 &&
      slab.topY > floorY
    ) {
      floorY = slab.topY;
    }
  }

  return floorY + 0.58;
}

export function sampleCameraFloorYWithMargin(
  x: number,
  z: number,
  anchorY: number,
  colliders: WorldColliders,
): number {
  let minY = sampleCameraFloorY(x, z, anchorY, colliders);
  const r = 0.42;
  const t1 = getTerrainHeight(x + r, z) + 0.52;
  const t2 = getTerrainHeight(x - r, z) + 0.52;
  const t3 = getTerrainHeight(x, z + r) + 0.52;
  const t4 = getTerrainHeight(x, z - r) + 0.52;
  if (t1 > minY) minY = t1;
  if (t2 > minY) minY = t2;
  if (t3 > minY) minY = t3;
  if (t4 > minY) minY = t4;
  return minY;
}

export function resolveCameraGroundCollision(
  anchorX: number,
  anchorY: number,
  anchorZ: number,
  desired: { x: number; y: number; z: number },
  minArmDist: number,
  colliders: WorldColliders,
): void {
  const dx = desired.x - anchorX;
  const dy = desired.y - anchorY;
  const dz = desired.z - anchorZ;
  const rayLen = Math.hypot(dx, dy, dz);
  if (rayLen < 0.05) {
    const minY = sampleCameraFloorYWithMargin(desired.x, desired.z, anchorY, colliders);
    if (desired.y < minY) desired.y = minY;
    return;
  }

  const minT = Math.min(1, minArmDist / rayLen);
  let bestT = 1;
  const steps = 14;

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (t > bestT) break;
    const rx = anchorX + dx * t;
    const ry = anchorY + dy * t;
    const rz = anchorZ + dz * t;
    const floorY = sampleCameraFloorY(rx, rz, anchorY, colliders);
    if (ry < floorY) {
      if (floorY > anchorY - 0.15) {
        const prevT = Math.max(minT, (i - 1) / steps);
        if (prevT < bestT) bestT = prevT;
        break;
      } else if (dy < -0.001 && anchorY > floorY) {
        const tHit = Math.max(minT, Math.min(1, (anchorY - floorY) / -dy));
        if (tHit < bestT) bestT = tHit;
      }
    }
  }

  desired.x = anchorX + dx * bestT;
  desired.y = anchorY + dy * bestT;
  desired.z = anchorZ + dz * bestT;

  const finalMinY = sampleCameraFloorYWithMargin(desired.x, desired.z, anchorY, colliders);
  if (desired.y < finalMinY) {
    desired.y = finalMinY;
  }
}

generateWorldBlueprint(DEFAULT_MAP_SEED);

export { HARBOR_CENTER, OIL_RIG_CENTER, RENAN_BRIDGES };

