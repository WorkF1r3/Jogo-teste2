import type { RoadNode, RoadSegment, SmallBridgeDef, SurfaceType } from './types';

export const WATER_LEVEL = 0;
/** Massive expanded Bermuda world (1280m x 1280m, stretched generously East-West & North-South!) */
export const WORLD_HALF_SIZE = 640;
export const DEFAULT_MAP_SEED = 2026;

/** Epic 134m Red Steel Truss Bridge connecting South-East Mainland to Ilha Sentosa */
export const BRIDGE_CONFIG = {
  centerX: 48,
  startZ: 196,
  endZ: 294,
  width: 11.4,
  deckY: 8.4,
  rampLength: 18,
} as const;

/** Renan Village: small central island inside the scenic central-west lagoon leading out to the Offshore Oil Rig */
export const RENAN_ISLAND_CENTER = { x: -84, z: 72, radius: 42 } as const;

/** Offshore Oil Rig ("Plataforma de Petróleo") positioned in the Western Open Bay — far from the South Sentosa Bridge! */
export const OIL_RIG_CENTER = { x: -292, z: 72, deckY: 6.4 } as const;

/** Harbor & Giant Cargo Ship ("Porto de Bermuda") moored on the Southwest Harbor Quay */
export const HARBOR_CENTER = { x: -148, z: 186, dockY: 4.2 } as const;

/** v30: Parque Estrela do Sul — parque de diversões original na nova ponta
 *  leste da ilha (expansão de Sentosa). Só existe no mapa Bermuda. */
export const PARK_CENTER = { x: 408, z: 346, radius: 96, groundY: 5.2 } as const;
export const PARK_NAME = 'Parque Estrela do Sul';
/** Posições locais (relativas ao centro do parque) de cada brinquedo.
 *  O builder visual e os colisores usam as MESMAS constantes. */
export const PARK_LAYOUT = {
  gate: { x: -96, z: 0 },
  plaza: { x: -18, z: 0 },
  ferris: { x: 44, z: -40, radius: 22, axleY: 26 },
  carousel: { x: -40, z: 44, radius: 11 },
  coaster: { x: -2, z: -64 },
  bumper: { x: 50, z: 44 },
  dropTower: { x: 76, z: 4 },
  pirateShip: { x: -58, z: -38 },
  stallsZ: 70,
} as const;

/** v49: Base Aérea Águia do Sul — aeroporto militar GRANDE na nova ponta
 *  oeste da ilha (expansão do mapa). Pista de 260 m, três hangares enormes,
 *  torre, quartéis e cerca militar. Nome original, sem copiar base real. */
export const AIRPORT_CENTER = { x: -492, z: -118, groundY: 5.6 } as const;
export const AIRPORT_NAME = 'Base Aérea Águia do Sul';
export const AIRPORT_LAYOUT = {
  runway: { x: -36, z: 0, width: 34, length: 260 },
  apron: { x: 14, z: 0, width: 54, length: 238 },
  hangars: [
    { x: 58, z: -76, w: 56, d: 44, h: 17 },
    { x: 58, z: 0, w: 62, d: 48, h: 19 },
    { x: 58, z: 76, w: 56, d: 44, h: 17 },
  ],
  tower: { x: 30, z: -104 },
  barracks: [
    { x: 76, z: -116 }, { x: 76, z: 116 }, { x: 42, z: 116 },
  ],
  fuel: { x: 82, z: -38 },
  gate: { x: 96, z: 0 },
  fence: { minX: -72, maxX: 96, minZ: -140, maxZ: 140 },
} as const;

/** v34: mapa único — Ilha Bermuda (com a expansão do parque). */
export type TerrainMapId = 'bermuda';
export function setTerrainMapId(_id: TerrainMapId): void { void _id; }
export function getTerrainMapId(): TerrainMapId { return 'bermuda'; }

/**
 * Bridges across the Central Island ("Renan Village") leading all the way to the Offshore Oil Rig!
 * - East Causeway: Mainland (-8, 72) -> Renan Village (-44, 72)
 * - North Causeway: Mainland (-84, 14) -> Renan Village (-84, 34)
 * - Offshore Steel Bridge: Renan Village (-124, 72) -> Offshore Oil Rig (-272, 72)
 */
export const RENAN_BRIDGES: SmallBridgeDef[] = [
  {
    id: 'bridge-renan-east',
    name: 'Ponte Leste · Ilha Central',
    x1: -44,
    z1: 72,
    x2: -8,
    z2: 72,
    width: 6.6,
    deckY: 5.5,
    style: 'coastal',
  },
  {
    id: 'bridge-renan-north',
    name: 'Ponte Norte · Ilha Central',
    x1: -84,
    z1: 34,
    x2: -84,
    z2: 12,
    width: 6.4,
    deckY: 5.5,
    style: 'coastal',
  },
  {
    // v45: Ponte do Parque — saída alternativa direta do Cabo Leste
    // (continente) para a entrada norte do Parque Estrela do Sul, sobre o
    // estreito que antes afundava carro na estrada do Cabo Leste.
    id: 'bridge-park',
    name: 'Ponte do Parque · Saída Alternativa',
    x1: 356,
    z1: 140,
    x2: 356,
    z2: 252,
    width: 10.4,
    deckY: 6.8,
    style: 'park',
  },
  {
    id: 'bridge-oil-rig',
    name: 'Ponte Oceânica · Plataforma de Petróleo',
    x1: -124,
    z1: 72,
    x2: -272,
    z2: 72,
    width: 7.4,
    deckY: 6.4,
    style: 'offshore',
  },
];

// Active seed state
let activeSeed = DEFAULT_MAP_SEED;
let seedOffsetX = 0;
let seedOffsetZ = 0;
let hillVarA = 1.0;
let hillVarB = 1.0;
let hillVarC = 1.0;
let roadProfileCache: RoadProfileCache | null = null;

export function getMapSeed(): number {
  return activeSeed;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ============================================================================
// WIDE NODE-GRAPH ROAD NETWORK (Every intersection is an exact hub — zero seams!)
// ============================================================================
export const ROAD_NODES: RoadNode[] = [
  // Northern Gentle Ridge & Coastal Ring
  { id: 'observatory', x: -238, z: -136, padRadius: 7.4 },
  { id: 'northPass', x: 48, z: -192, padRadius: 6.4 },
  { id: 'mill', x: 238, z: -132, padRadius: 7.4 },
  // Central Peak Ridge
  { id: 'peak', x: -16, z: -112, padRadius: 7.6 },
  { id: 'bimaNorth', x: 48, z: -96, padRadius: 6.8 },
  // Wide East-West Spine (spans > 520m laterally!)
  { id: 'nwCoast', x: -304, z: -64, padRadius: 6.2 },
  { id: 'clockPlaza', x: -206, z: -24, padRadius: 7.6 },
  { id: 'midWest', x: -84, z: -24, padRadius: 6.6 },
  { id: 'bimaCross', x: 48, z: -24, padRadius: 7.8 },
  { id: 'midEast', x: 160, z: -24, padRadius: 6.6 },
  { id: 'factoryPlaza', x: 262, z: -24, padRadius: 7.6 },
  { id: 'farEastCoast', x: 326, z: 36, padRadius: 6.2 },
  // Central Lagoon Bank & Renan Village Island Crossroads
  { id: 'renanNorthBank', x: -84, z: 12, padRadius: 6.4 },
  { id: 'renanNorth', x: -84, z: 36, padRadius: 5.4 },
  { id: 'renanWest', x: -122, z: 72, padRadius: 5.8 },
  { id: 'renanCenter', x: -84, z: 72, padRadius: 6.8 },
  { id: 'renanEast', x: -46, z: 72, padRadius: 5.6 },
  { id: 'renanSouth', x: -84, z: 98, padRadius: 5.2 },
  { id: 'renanEastBank', x: -8, z: 72, padRadius: 6.6 },
  // Bimasakti Central-South Hub
  { id: 'bimaSouth', x: 48, z: 42, padRadius: 7.0 },
  { id: 'bimaLagoon', x: 48, z: 72, padRadius: 6.8 },
  { id: 'swShore', x: -58, z: 158, padRadius: 6.4 },
  // Pochinok Giant Flat Village Compound (14 Houses on broad flat SE plain!)
  { id: 'pochinokNorth', x: 205, z: 32, padRadius: 6.6 },
  { id: 'pochinokWest', x: 132, z: 86, padRadius: 6.6 },
  { id: 'pochinokCenter', x: 205, z: 86, padRadius: 7.4 },
  { id: 'pochinokEast', x: 282, z: 86, padRadius: 6.6 },
  { id: 'pochinokSouth', x: 205, z: 146, padRadius: 6.6 },
  // Main Bridge North & South Approaches + Expanded Sentosa Island
  { id: 'bridgeNorth', x: 48, z: 162, padRadius: 7.4 }, // v48: rotatória antes da rampa da Ponte Sul
  { id: 'bridgeSouth', x: 48, z: 312, padRadius: 7.4 },
  { id: 'sentosaCenter', x: 48, z: 346, padRadius: 7.2 },
  { id: 'sentosaWest', x: -42, z: 346, padRadius: 6.2 },
  { id: 'sentosaEast', x: 138, z: 346, padRadius: 6.2 },
  { id: 'sentosaFarEast', x: 196, z: 346, padRadius: 6.4 },
  { id: 'sentosaSouth', x: 48, z: 392, padRadius: 6.2 },
  // New Expanded Sectors: Hangar Norte & Cape Town (Cabo Leste)
  { id: 'hangarNorte', x: -124, z: -186, padRadius: 7.0 },
  { id: 'capeTownNorth', x: 356, z: -24, padRadius: 6.6 },
  { id: 'capeTownCenter', x: 356, z: 86, padRadius: 7.2 },
  { id: 'capeTownSouth', x: 356, z: 108, padRadius: 6.8 }, // v48: rotatória antes da rampa da Ponte do Parque
  // v30: estrada da expansão leste até a entrada do parque
  { id: 'parkRoadMid', x: 252, z: 346, padRadius: 6.2 },
  { id: 'parkGate', x: 300, z: 346, padRadius: 7.0 },
  { id: 'parkPlaza', x: 348, z: 346, padRadius: 7.4 },
  // v45: cabeceiras da Ponte do Parque (norte = continente, sul = parque)
  { id: 'parkBridgeNorth', x: 356, z: 124, padRadius: 7.0 },
  { id: 'parkBridgeSouth', x: 356, z: 278, padRadius: 7.0 },
  { id: 'parkNorth', x: 338, z: 314, padRadius: 6.6 },
  // v49: acesso à Base Aérea Águia do Sul (nova ponta oeste)
  { id: 'airportCauseway', x: -356, z: -92, padRadius: 7.0 },
  { id: 'airportGate', x: -388, z: -118, padRadius: 7.4 },
  { id: 'airportApron', x: -446, z: -118, padRadius: 7.0 },
];

const NODE_LOOKUP = new Map<string, RoadNode>(ROAD_NODES.map((n) => [n.id, n]));

function roadEdge(fromId: string, toId: string, halfWidth: number, isBridge = false): RoadSegment {
  const a = NODE_LOOKUP.get(fromId)!;
  const b = NODE_LOOKUP.get(toId)!;
  return { from: fromId, to: toId, x1: a.x, z1: a.z, x2: b.x, z2: b.z, halfWidth, isBridge };
}

const BASE_ROADS: RoadSegment[] = [
  // 1. Grand North-South Highway: North Pass -> Bimasakti -> Bridge North
  roadEdge('northPass', 'bimaNorth', 4.6),
  roadEdge('bimaNorth', 'bimaCross', 4.8),
  roadEdge('bimaCross', 'bimaSouth', 4.8),
  roadEdge('bimaSouth', 'bimaLagoon', 4.6),
  roadEdge('bimaLagoon', 'bridgeNorth', 4.8),

  // 2. Grand East-West Highway: Clock Tower -> MidWest -> Bimasakti -> MidEast -> Factory
  roadEdge('clockPlaza', 'midWest', 4.6),
  roadEdge('midWest', 'bimaCross', 4.8),
  roadEdge('bimaCross', 'midEast', 4.8),
  roadEdge('midEast', 'factoryPlaza', 4.6),

  // 3. Northern Scenic Highway: Observatory <-> Hangar Norte <-> NorthPass <-> Mill
  roadEdge('observatory', 'northPass', 4.2),
  roadEdge('observatory', 'hangarNorte', 4.2),
  roadEdge('hangarNorte', 'northPass', 4.2),
  roadEdge('northPass', 'mill', 4.2),
  roadEdge('observatory', 'peak', 4.2),
  roadEdge('peak', 'bimaNorth', 4.4),
  roadEdge('peak', 'mill', 4.2),
  roadEdge('peak', 'midWest', 4.0),

  // 4. Outer West & East Coastal Drives + Cape Town (Cabo Leste)
  roadEdge('observatory', 'nwCoast', 4.0),
  roadEdge('nwCoast', 'clockPlaza', 4.2),
  roadEdge('observatory', 'clockPlaza', 4.0),
  roadEdge('midWest', 'renanNorthBank', 4.2),
  roadEdge('renanEastBank', 'swShore', 4.0),
  roadEdge('swShore', 'bridgeNorth', 4.2),

  roadEdge('mill', 'factoryPlaza', 4.2),
  roadEdge('mill', 'capeTownNorth', 4.2),
  roadEdge('factoryPlaza', 'farEastCoast', 4.0),
  roadEdge('farEastCoast', 'capeTownNorth', 4.0),
  roadEdge('capeTownNorth', 'capeTownCenter', 4.2),
  roadEdge('farEastCoast', 'capeTownCenter', 4.0),
  roadEdge('farEastCoast', 'pochinokEast', 4.0),
  roadEdge('pochinokEast', 'capeTownCenter', 4.2),
  roadEdge('capeTownCenter', 'capeTownSouth', 4.0),
  roadEdge('capeTownSouth', 'pochinokEast', 4.2),

  // 5. Pochinok Giant Flat Village Streets (SE Plain)
  roadEdge('midEast', 'pochinokNorth', 4.2),
  roadEdge('bimaSouth', 'pochinokWest', 4.2),
  roadEdge('bimaLagoon', 'pochinokWest', 4.0),
  roadEdge('pochinokNorth', 'pochinokCenter', 4.2),
  roadEdge('pochinokCenter', 'pochinokSouth', 4.2),
  roadEdge('pochinokWest', 'pochinokCenter', 4.2),
  roadEdge('pochinokCenter', 'pochinokEast', 4.2),
  roadEdge('pochinokSouth', 'bridgeNorth', 4.2),

  // 6. Central Island (Renan Village) Roads & East Bank Connector
  roadEdge('bimaLagoon', 'renanEastBank', 4.2),
  roadEdge('renanWest', 'renanCenter', 3.6),
  roadEdge('renanCenter', 'renanEast', 3.6),
  roadEdge('renanNorth', 'renanCenter', 3.6),
  roadEdge('renanCenter', 'renanSouth', 3.4),

  // 7. Sentosa South Island Coastal Loop + Sentosa Leste Extension
  roadEdge('bridgeSouth', 'sentosaCenter', 4.5),
  roadEdge('sentosaWest', 'sentosaCenter', 4.0),
  roadEdge('sentosaCenter', 'sentosaEast', 4.0),
  roadEdge('sentosaEast', 'sentosaFarEast', 4.0),
  roadEdge('sentosaCenter', 'sentosaSouth', 4.0),
  roadEdge('sentosaWest', 'sentosaSouth', 3.6),
  roadEdge('sentosaEast', 'sentosaSouth', 3.6),
  roadEdge('sentosaFarEast', 'sentosaSouth', 3.6),
  // 8. v30: avenida leste de Sentosa até o Parque Estrela do Sul
  roadEdge('sentosaFarEast', 'parkRoadMid', 4.4),
  roadEdge('parkRoadMid', 'parkGate', 4.4),
  roadEdge('parkGate', 'parkPlaza', 4.2),
  // 9. v45: saída alternativa — Cabo Leste -> Ponte do Parque -> parque.
  // Nenhuma estrada termina na água: o trecho do estreito é ponte.
  roadEdge('capeTownSouth', 'parkBridgeNorth', 4.6),
  roadEdge('parkBridgeNorth', 'parkBridgeSouth', 4.8, true),
  roadEdge('parkBridgeSouth', 'parkNorth', 4.6),
  roadEdge('parkNorth', 'parkPlaza', 4.4),
  // 10. v49: rodovia oeste até a base aérea grande (aterramento/ponte baixa)
  roadEdge('nwCoast', 'airportCauseway', 4.8),
  roadEdge('observatory', 'airportCauseway', 4.4),
  roadEdge('airportCauseway', 'airportGate', 5.0),
  roadEdge('airportGate', 'airportApron', 5.0),
];

export let ROAD_SEGMENTS: RoadSegment[] = [...BASE_ROADS];

// ============================================================================
// FLAT ARCHITECTURAL PADS (Broad, flat plains so villages & cities feel authentic!)
// ============================================================================
export interface FlatPad {
  x: number;
  z: number;
  radius: number;
  blend: number;
  height: number;
  bermudaOnly?: boolean;
}

export const TERRAIN_PADS: FlatPad[] = [
  // 1. Observatório (Gentle NW Scenic Hill — 14.2m instead of spiky 21m!)
  { x: -238, z: -136, radius: 52, blend: 38, height: 14.2 },
  // 2. Mill (Gentle NE Scenic Hill — 13.8m)
  { x: 238, z: -132, radius: 52, blend: 38, height: 13.8 },
  // 3. Peak (Central Overlook Ridge — 13.4m)
  { x: -16, z: -112, radius: 54, blend: 38, height: 13.4 },
  // 4. Clock Tower (Broad Gentle West Plateau — 8.2m)
  { x: -222, z: -24, radius: 60, blend: 34, height: 8.2 },
  // 5. Vila Bimasakti (Flat Central Plains Crossroads — 5.6m)
  { x: 48, z: 6, radius: 68, blend: 34, height: 5.6 },
  // 6. Factory (Flat East Industrial Sector — 7.2m)
  { x: 274, z: -24, radius: 58, blend: 34, height: 7.2 },
  // 7. Vilarejo Pochinok (HUGE FLAT VILLAGE PLAIN for 14 clustered houses — 5.8m!)
  { x: 205, z: 86, radius: 92, blend: 38, height: 5.8 },
  // 8. Renan Village (Small Central Island in the Lagoon — 5.2m)
  { x: RENAN_ISLAND_CENTER.x, z: RENAN_ISLAND_CENTER.z, radius: 34, blend: 12, height: 5.2 },
  // 9. North Pass, Hangar Norte & SW Shore Outpost Pads
  { x: 48, z: -192, radius: 28, blend: 22, height: 9.2 },
  { x: -124, z: -186, radius: 44, blend: 26, height: 9.4 },
  { x: -58, z: 158, radius: 28, blend: 20, height: 5.6 },
  // 10. Cape Town / Cabo Leste Coastal District Pad
  { x: 356, z: 72, radius: 56, blend: 28, height: 5.8 },
  // 11. Main Bridge Abutments & Broad Sentosa South Island (+ Sentosa Leste)
  { x: 48, z: 178, radius: 26, blend: 18, height: 5.6 },
  { x: 48, z: 312, radius: 26, blend: 18, height: 5.6 },
  { x: 48, z: 348, radius: 88, blend: 28, height: 5.2 },
  { x: 188, z: 346, radius: 46, blend: 24, height: 5.2 },
  // 12. Vila do Farol: ilha propria no estreito (antes as casas ficavam no mar, h=-8)
  { x: 158, z: 238, radius: 62, blend: 30, height: 5.4 },
  // 13. v30: platô plano do Parque Estrela do Sul (nova ponta leste)
  { x: PARK_CENTER.x, z: PARK_CENTER.z, radius: 104, blend: 36, height: PARK_CENTER.groundY, bermudaOnly: true },
  { x: 262, z: 346, radius: 46, blend: 26, height: 5.2, bermudaOnly: true },
  // 14. v45: casas em encosta niveladas (porta/piso nao enterrados)
  { x: 16, z: -74, radius: 13, blend: 10, height: 9.9 },
  { x: 118, z: -176, radius: 44, blend: 16, height: 8.6 },
  { x: 118, z: -224, radius: 14, blend: 10, height: 8.6 },
  // v48: platôs suaves nos cruzamentos íngremes (rotatória sem penhasco)
  { x: 48, z: -96, radius: 19, blend: 19, height: 11.2 },
  { x: 356, z: -24, radius: 26, blend: 26, height: 6.0 },
  { x: 160, z: -24, radius: 24, blend: 24, height: 6.5 },
  { x: -304, z: -64, radius: 22, blend: 24, height: 9.2 },
  // 15. v49: platô enorme da base aérea + aterramento de acesso oeste.
  // Círculos sobrepostos fazem a ponta oeste alongada norte-sul da pista.
  { x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z, radius: 132, blend: 48, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
  { x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z - 92, radius: 96, blend: 42, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
  { x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z + 92, radius: 96, blend: 42, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
  { x: -356, z: -92, radius: 58, blend: 34, height: 6.4, bermudaOnly: true },
  { x: -404, z: -110, radius: 52, blend: 30, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
];

export function configureTerrainSeed(seed: number): void {
  activeSeed = Math.max(1, Math.floor(Math.abs(seed)) % 999999);
  const rand = seededRand(activeSeed);
  seedOffsetX = (rand() - 0.5) * 90;
  seedOffsetZ = (rand() - 0.5) * 90;
  hillVarA = 0.9 + rand() * 0.22;
  hillVarB = 0.9 + rand() * 0.22;
  hillVarC = 0.9 + rand() * 0.22;
  roadProfileCache = null;

  const extras: RoadSegment[] = [];
  if (rand() > 0.35) {
    extras.push(roadEdge('bimaNorth', 'midEast', 3.8));
  }
  if (rand() > 0.35) {
    extras.push(roadEdge('bimaSouth', 'pochinokNorth', 3.8));
  }
  if (rand() > 0.35) {
    extras.push(roadEdge('midWest', 'clockPlaza', 4.6));
  }
  // Deduplicate edges
  const seen = new Set<string>();
  ROAD_SEGMENTS = [...BASE_ROADS, ...extras].filter((seg) => {
    const k = `${seg.from}-${seg.to}`;
    const kRev = `${seg.to}-${seg.from}`;
    if (seen.has(k) || seen.has(kRev)) return false;
    seen.add(k);
    return true;
  });
}

configureTerrainSeed(DEFAULT_MAP_SEED);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 3; i++) {
    sum += (valueNoise2D(x * freq, z * freq) - 0.5) * 2 * amp;
    freq *= 2.05;
    amp *= 0.48;
  }
  return sum;
}

export function distToSegmentSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    return (px - x1) * (px - x1) + (pz - z1) * (pz - z1);
  }
  let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

export interface RoadJunction {
  id: string; x: number; z: number; radius: number; elevation: number; degree: number;
}
/** @deprecated v50: rotatórias removidas a pedido do Erick. */
export interface RoadRoundabout {
  id: string;
  x: number;
  z: number;
  outerRadius: number;
  islandRadius: number;
  elevation: number;
  degree: number;
}

interface RoadProfile {
  seg: RoadSegment;
  length: number;
  step: number;
  heights: number[];
  minX: number; maxX: number; minZ: number; maxZ: number;
}
interface RoadProfileCache {
  profiles: RoadProfile[];
  junctions: RoadJunction[];
  nodeElevation: Map<string, number>;
}

function roadNodeDegrees(): Map<string, number> {
  const degrees = new Map<string, number>();
  for (const seg of ROAD_SEGMENTS) {
    if (seg.from) degrees.set(seg.from, (degrees.get(seg.from) ?? 0) + 1);
    if (seg.to) degrees.set(seg.to, (degrees.get(seg.to) ?? 0) + 1);
  }
  return degrees;
}

function buildRoadProfiles(): RoadProfileCache {
  if (roadProfileCache) return roadProfileCache;
  const degrees = roadNodeDegrees();
  const nodeElevation = new Map<string, number>();
  for (const node of ROAD_NODES) {
    // Altura única do cruzamento: média do terreno cru ao redor do nó.
    // É esta altura que o cruzamento, as bocas das ruas, o asfalto visual
    // e o apoio físico compartilham — sem placa sobreposta em outro nível.
    let sum = 0; let weight = 0;
    for (let ring = 0; ring <= 2; ring++) {
      const radius = ring * 4.5;
      const samples = ring === 0 ? 1 : 12;
      for (let i = 0; i < samples; i++) {
        const a = (i / samples) * Math.PI * 2;
        const h = getBaseTerrainHeight(node.x + Math.cos(a) * radius, node.z + Math.sin(a) * radius);
        if (h <= WATER_LEVEL + 0.5) continue;
        const w = ring === 0 ? 3 : 1 / ring;
        sum += h * w; weight += w;
      }
    }
    nodeElevation.set(node.id, weight > 0 ? sum / weight : getBaseTerrainHeight(node.x, node.z));
  }

  // v50: cruzamentos de asfalto contínuo (sem ilha de rotatória).
  // O nó só guarda raio/altura única p/ nivelar as bocas das ruas.
  const junctions: RoadJunction[] = [];
  for (const node of ROAD_NODES) {
    const degree = degrees.get(node.id) ?? 0;
    if (degree < 2) continue;
    const maxHalf = Math.max(...ROAD_SEGMENTS
      .filter((seg) => seg.from === node.id || seg.to === node.id)
      .map((seg) => seg.halfWidth));
    junctions.push({
      id: node.id, x: node.x, z: node.z,
      radius: degree >= 3 ? Math.min(10.6, Math.max(8.6, maxHalf + 5.1)) : Math.max(6.4, maxHalf + 2.6),
      elevation: nodeElevation.get(node.id) ?? getBaseTerrainHeight(node.x, node.z),
      degree,
    });
  }

  const profiles: RoadProfile[] = [];
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    const dx = seg.x2 - seg.x1; const dz = seg.z2 - seg.z1;
    const length = Math.hypot(dx, dz) || 1;
    const dirX = dx / length; const dirZ = dz / length;
    const perpX = -dirZ; const perpZ = dirX;
    const step = 3;
    const count = Math.max(2, Math.ceil(length / step) + 1);
    let heights: number[] = [];
    for (let i = 0; i < count; i++) {
      const d = Math.min(length, i * step);
      const cx = seg.x1 + dirX * d; const cz = seg.z1 + dirZ * d;
      // Média transversal: a pista é plana de lado a lado, não uma laje
      // inclinada seguindo cada ondulação da grama.
      let sum = 0; let weight = 0;
      for (const off of [-0.62, -0.31, 0, 0.31, 0.62]) {
        const h = getBaseTerrainHeight(cx + perpX * seg.halfWidth * off, cz + perpZ * seg.halfWidth * off);
        if (h <= WATER_LEVEL + 0.5) continue;
        const w = off === 0 ? 2 : 1;
        sum += h * w; weight += w;
      }
      heights.push(weight > 0 ? sum / weight : getBaseTerrainHeight(cx, cz));
    }
    // Suavização longitudinal larga: curva/relevo vira rampa contínua,
    // sem degrau entre placas de asfalto vizinhas.
    for (let pass = 0; pass < 8; pass++) {
      const src = heights;
      heights = src.map((h, i) => {
        let sum = 0; let weight = 0;
        for (let k = -9; k <= 9; k++) {
          const j = Math.max(0, Math.min(src.length - 1, i + k));
          const w = 1 - Math.abs(k) / 10.5;
          sum += src[j] * w; weight += w;
        }
        return sum / weight;
      });
    }
    // Pontas presas à altura única do nó: todas as ruas chegam no mesmo
    // nível ao cruzamento.
    const startY = seg.from ? nodeElevation.get(seg.from) : undefined;
    const endY = seg.to ? nodeElevation.get(seg.to) : undefined;
    heights = heights.map((h, i) => {
      const d = Math.min(length, i * step);
      let y = h;
      if (startY !== undefined) y += (startY - y) * (1 - smoothstep(0, 44, d));
      if (endY !== undefined) y += (endY - y) * (1 - smoothstep(0, 44, length - d));
      return y;
    });
    const pad = seg.halfWidth + 8;
    profiles.push({
      seg, length, step, heights,
      minX: Math.min(seg.x1, seg.x2) - pad, maxX: Math.max(seg.x1, seg.x2) + pad,
      minZ: Math.min(seg.z1, seg.z2) - pad, maxZ: Math.max(seg.z1, seg.z2) + pad,
    });
  }
  roadProfileCache = { profiles, junctions, nodeElevation };
  return roadProfileCache;
}

export function getRoadJunctions(): RoadJunction[] {
  return buildRoadProfiles().junctions;
}
/** v50: sem rotatórias — lista vazia p/ colisão/minimapa antigos. */
export function getRoadRoundabouts(): RoadRoundabout[] { return []; }
export function getRoadNodeElevation(id: string): number | null {
  return buildRoadProfiles().nodeElevation.get(id) ?? null;
}

function profileHeightAt(profile: RoadProfile, distance: number): number {
  const pos = Math.max(0, Math.min(profile.length, distance)) / profile.step;
  const i = Math.min(profile.heights.length - 2, Math.floor(pos));
  const t = pos - i;
  const a = profile.heights[i]; const b = profile.heights[i + 1];
  // Catmull-Rom curto: sem quina entre amostras do perfil.
  const p0 = profile.heights[Math.max(0, i - 1)];
  const p3 = profile.heights[Math.min(profile.heights.length - 1, i + 2)];
  return 0.5 * ((2 * a) + (-p0 + b) * t + (2 * p0 - 5 * a + 4 * b - p3) * t * t
    + (-p0 + 3 * a - 3 * b + p3) * t * t * t);
}

/**
 * Campo único de altura da pista (v48). Antes cada trecho desenhava sua
 * própria placa com média local e o apoio escolhia só o trecho mais perto:
 * nos cruzamentos/curvas uma placa ficava sobre a outra e cortava o
 * personagem no meio. Agora visual, terreno nivelado e apoio leem o
 * mesmo campo contínuo, com cruzamento de altura única.
 */
export function getRoadGradeInfo(x: number, z: number): { height: number; weight: number; onRoad: boolean } | null {
  const cache = buildRoadProfiles();
  let weighted = 0; let weightSum = 0; let maxWeight = 0; let onRoad = false;
  for (const profile of cache.profiles) {
    if (x < profile.minX || x > profile.maxX || z < profile.minZ || z > profile.maxZ) continue;
    const seg = profile.seg;
    const dx = seg.x2 - seg.x1; const dz = seg.z2 - seg.z1;
    const lenSq = dx * dx + dz * dz;
    let t = lenSq > 0 ? ((x - seg.x1) * dx + (z - seg.z1) * dz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = seg.x1 + dx * t; const cz = seg.z1 + dz * t;
    const lateral = Math.hypot(x - cx, z - cz);
    const shoulder = seg.halfWidth + 10;
    if (lateral > shoulder) continue;
    const height = profileHeightAt(profile, t * profile.length);
    if (height <= WATER_LEVEL + 0.5) continue;
    const w = lateral <= seg.halfWidth ? 1 : 1 - smoothstep(seg.halfWidth, shoulder, lateral);
    if (w <= 0) continue;
    weighted += height * w * w; weightSum += w * w;
    maxWeight = Math.max(maxWeight, w);
    if (lateral <= seg.halfWidth) onRoad = true;
  }
  for (const junction of cache.junctions) {
    const dist = Math.hypot(x - junction.x, z - junction.z);
    const shoulder = junction.radius + 12;
    if (dist > shoulder) continue;
    const w = dist <= junction.radius
      ? 1 : 1 - smoothstep(junction.radius, shoulder, dist);
    if (w <= 0) continue;
    // Peso reforçado: no cruzamento manda a altura única do nó, então
    // todas as bocas de rua chegam niveladas ao asfalto contínuo.
    const strong = w * 2.4;
    weighted += junction.elevation * strong * strong;
    weightSum += strong * strong;
    maxWeight = Math.max(maxWeight, w);
    if (dist <= junction.radius) onRoad = true;
  }
  if (weightSum <= 0 || maxWeight <= 0) return null;
  return { height: weighted / weightSum, weight: maxWeight, onRoad };
}

export function getRoadInfo(x: number, z: number): { onRoad: boolean; isDirt: boolean; edgeBlend: number } {
  const grade = getRoadGradeInfo(x, z);
  if (!grade) return { onRoad: false, isDirt: false, edgeBlend: 0 };
  return { onRoad: grade.onRoad, isDirt: false, edgeBlend: grade.weight };
}

/**
 * Altura do asfalto visual = altura do apoio físico (pé/suspensão).
 * O +0,04 é a espessura visual da pista sobre o terreno nivelado.
 */
export function getRoadSurfaceHeight(x: number, z: number): number | null {
  const grade = getRoadGradeInfo(x, z);
  if (!grade || grade.weight < 0.08) return null;
  return grade.height + 0.04;
}

/**
 * Giant Wide Bermuda Island Heightfield (~760m wide East-West x ~680m North-South!):
 * - Broad, flatter, gently rolling plains (NOT overly mountainous!)
 * - Scenic Central-West Bay opening westward to deep sea, enclosing **Renan Village (Ilha Central)**
 *   with a bridge chain leading straight out to the **Offshore Oil Rig (Plataforma de Petróleo)**!
 * - Expansive flat **Vilarejo Pochinok** plain on SE side
 * - Separate Southern Sea Strait spanned by the 134m Red Steel Truss Bridge to **Ilha Sentosa**
 */
export function getBaseTerrainHeight(x: number, z: number): number {
  const warp = fbm((x + seedOffsetX) * 0.0065, (z + seedOffsetZ) * 0.0065) * 26.0;

  // 1. Massive WIDE Main Island (~840m East-West x ~510m North-South!)
  const mx = (x - 24) / 418;
  const mz = (z + 20) / 252;
  const mainDist = Math.sqrt(mx * mx + mz * mz) + warp * 0.0036;
  const mainMask = 1 - smoothstep(0.76, 1.03, mainDist);

  // 2. Carve Central Lagoon around Renan Village + Open Western Sea Channel for Offshore Oil Rig!
  const lagDx = (x - RENAN_ISLAND_CENTER.x) / 70;
  const lagDz = (z - RENAN_ISLAND_CENTER.z) / 56;
  const lagoonDist = Math.sqrt(lagDx * lagDx + lagDz * lagDz);
  const lagoonCarve = 1 - smoothstep(0.68, 1.04, lagoonDist);

  // Western Ocean Bay carving smoothly from Renan Village out past the Offshore Oil Rig (-292, 72)
  const bayXMask = 1 - smoothstep(-142, -96, x);
  const bayZDist = Math.abs(z - 72) / 76;
  const bayZMask = 1 - smoothstep(0.55, 1.05, bayZDist);
  const westSeaBayCarve = bayXMask * bayZMask;

  // 3. Raise Renan Village Small Central Island inside the Lagoon
  const renDx = (x - RENAN_ISLAND_CENTER.x) / RENAN_ISLAND_CENTER.radius;
  const renDz = (z - RENAN_ISLAND_CENTER.z) / (RENAN_ISLAND_CENTER.radius * 0.86);
  const renDist = Math.sqrt(renDx * renDx + renDz * renDz) + warp * 0.0035;
  const renanIslandMask = 1 - smoothstep(0.74, 1.02, renDist);

  // 4. Broad Sentosa South Island (East-West wide including Sentosa Leste!)
  // v30: na Bermuda a ilha cresce para leste até a ponta do parque (~x 520).
  const sx = (x - 158) / 348;
  const sz = (z - 346) / 88;
  const sentosaDist = Math.sqrt(sx * sx + sz * sz) + warp * 0.004;
  const sentosaMask = 1 - smoothstep(0.7, 1.04, sentosaDist);

  // 5. Southern Sea Strait (z ~ 196..294)
  const straitMask = smoothstep(184, 206, z) * (1 - smoothstep(284, 306, z));

  const waterCut = Math.max(lagoonCarve * 0.97, westSeaBayCarve * 0.99);
  const mainWithWaters = mainMask * (1 - waterCut) * (1 - straitMask * 0.99);
  const landMask = Math.max(mainWithWaters, renanIslandMask, sentosaMask);

  if (landMask <= 0.001) {
    // Deep realistic seabed (-7m to -9m) so diving underwater feels spacious!
    let seabed = -7.8 + fbm(x * 0.018, z * 0.018) * 1.1;
    // Pads insulares (Vila do Farol) precisam nascer mesmo no meio do estreito:
    // sem isto o pad era ignorado e as casas ficavam submersas (auditoria 2026-12-14).
    for (let i = 0; i < TERRAIN_PADS.length; i++) {
      const pad = TERRAIN_PADS[i];
      const dist = Math.hypot(x - pad.x, z - pad.z);
      if (dist < pad.radius + pad.blend) {
        const w = 1 - smoothstep(pad.radius, pad.radius + pad.blend, dist);
        seabed = seabed * (1 - w) + pad.height * w;
      }
    }
    return seabed;
  }

  // Gentle, mostly flat tropical plains (much less mountainous than before!)
  const plainNoise = fbm((x + seedOffsetX * 1.1) * 0.009 + 2.4, (z + seedOffsetZ * 1.1) * 0.009 - 1.9);
  const baseElevation = 5.4 + plainNoise * 1.35;

  // Only 3 broad, gentle scenic hills (Observatório, Peak, Mill) — smooth drives, no jagged spikes!
  const peakHill =
    8.4 * hillVarA * Math.exp(-((x + 16) * (x + 16) + (z + 112) * (z + 112)) / (92 * 92));
  const observatoryHill =
    9.2 * hillVarB * Math.exp(-((x + 238) * (x + 238) + (z + 136) * (z + 136)) / (95 * 95));
  const millHill =
    8.8 * hillVarC * Math.exp(-((x - 238) * (x - 238) + (z + 132) * (z + 132)) / (95 * 95));
  const clockTerrace =
    2.8 * hillVarA * Math.exp(-((x + 222) * (x + 222) + (z + 24) * (z + 24)) / (85 * 85));
  const factoryTerrace =
    1.9 * hillVarB * Math.exp(-((x - 274) * (x - 274) + (z + 24) * (z + 24)) / (82 * 82));

  let h =
    -7.0 +
    landMask *
      (baseElevation +
        7.0 +
        peakHill +
        observatoryHill +
        millHill +
        clockTerrace +
        factoryTerrace);

  // Blend in broad flat architectural pads so villages, streets, houses & yards sit 100% level
  for (let i = 0; i < TERRAIN_PADS.length; i++) {
    const pad = TERRAIN_PADS[i];
    const dist = Math.hypot(x - pad.x, z - pad.z);
    if (dist < pad.radius + pad.blend) {
      const w = 1 - smoothstep(pad.radius, pad.radius + pad.blend, dist);
      h = h * (1 - w) + pad.height * w;
    }
  }

  return h;
}


/**
 * Terreno com a faixa da estrada nivelada (corte/aterro suave): a grama
 * encontra o asfalto sem parede de laje nem placa flutuando. Fora da
 * faixa de transição o terreno é exatamente o original.
 */
export function getTerrainHeight(x: number, z: number): number {
  const base = getBaseTerrainHeight(x, z);
  if (base <= WATER_LEVEL + 0.8) return base;
  const grade = getRoadGradeInfo(x, z);
  if (!grade || grade.weight <= 0) return base;
  const graded = grade.height - 0.05;
  const w = smoothstep(0, 1, grade.weight);
  return base * (1 - w) + graded * w;
}

export function getTerrainNormal(x: number, z: number): { x: number; y: number; z: number } {
  const eps = 0.85;
  const hL = getTerrainHeight(x - eps, z);
  const hR = getTerrainHeight(x + eps, z);
  const hD = getTerrainHeight(x, z - eps);
  const hU = getTerrainHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function getSurfaceType(x: number, z: number): SurfaceType {
  const h = getTerrainHeight(x, z);
  if (h <= WATER_LEVEL + 0.05) return 'water';
  const road = getRoadInfo(x, z);
  if (road.onRoad && h > 1.5) {
    return road.isDirt ? 'sand' : 'road';
  }
  if (h < 1.9) return 'sand';
  const n = getTerrainNormal(x, z);
  if (n.y < 0.86 || h > 14.8) return 'rock';
  return 'grass';
}

/** Main Steel Truss Bridge, Renan Village Bridges & Offshore Oil Rig Steel Bridge Profiles */
export function getBridgeDeckHeightAt(x: number, z: number): number | null {
  const halfW = BRIDGE_CONFIG.width * 0.5;
  if (Math.abs(x - BRIDGE_CONFIG.centerX) <= halfW) {
    const { startZ, endZ, deckY, rampLength } = BRIDGE_CONFIG;
    const northRampStart = startZ - rampLength;
    const southRampEnd = endZ + rampLength;
    if (z >= northRampStart && z <= southRampEnd) {
      if (z >= startZ && z <= endZ) {
        const spanT = (z - startZ) / (endZ - startZ);
        return deckY + Math.sin(spanT * Math.PI) * 1.65;
      }
      if (z < startZ) {
        const t = (z - northRampStart) / rampLength;
        const baseH = getTerrainHeight(BRIDGE_CONFIG.centerX, northRampStart);
        return baseH + (deckY - baseH) * smoothstep(0, 1, t);
      }
      const t = (southRampEnd - z) / rampLength;
      const baseH = getTerrainHeight(BRIDGE_CONFIG.centerX, southRampEnd);
      return baseH + (deckY - baseH) * smoothstep(0, 1, t);
    }
  }

  for (let i = 0; i < RENAN_BRIDGES.length; i++) {
    const b = RENAN_BRIDGES[i];
    const dx = b.x2 - b.x1;
    const dz = b.z2 - b.z1;
    const len = Math.hypot(dx, dz);
    const dirX = dx / len;
    const dirZ = dz / len;
    const relX = x - b.x1;
    const relZ = z - b.z1;
    const proj = relX * dirX + relZ * dirZ;
    const perp = Math.abs(-relX * dirZ + relZ * dirX);
    const rampExtra = b.style === 'offshore' ? 12 : b.style === 'park' ? 20 : 2.2;
    const rampExtraEnd = b.style === 'park' ? 20 : 2.2;
    if (proj >= -rampExtra && proj <= len + rampExtraEnd && perp <= b.width * 0.5) {
      if (b.style === 'park') {
        // Rampas suaves nas duas cabeceiras (continente 5,8 m / parque 5,2 m)
        // até o tabuleiro arqueado — carro, moto e a pé atravessam sem degrau.
        if (proj < 0) {
          const t = (proj + rampExtra) / rampExtra;
          const baseH = getTerrainHeight(b.x1 - dirX * rampExtra, b.z1 - dirZ * rampExtra);
          return baseH + (b.deckY - baseH) * smoothstep(0, 1, t);
        }
        if (proj > len) {
          const t = (len + rampExtraEnd - proj) / rampExtraEnd;
          const baseH = getTerrainHeight(b.x2 + dirX * rampExtraEnd, b.z2 + dirZ * rampExtraEnd);
          return baseH + (b.deckY - baseH) * smoothstep(0, 1, t);
        }
        const t = proj / len;
        return b.deckY + Math.sin(t * Math.PI) * 0.9;
      }
      if (b.style === 'offshore') {
        if (proj < 0) {
          // Smooth ramp from Renan Island (y=5.2) up to offshore bridge deck (y=6.4)
          const t = (proj + rampExtra) / rampExtra;
          const baseH = getTerrainHeight(b.x1 - dirX * rampExtra, b.z1 - dirZ * rampExtra);
          return baseH + (b.deckY - baseH) * smoothstep(0, 1, t);
        }
        const t = Math.max(0, Math.min(1, proj / len));
        return b.deckY + Math.sin(t * Math.PI) * 0.95;
      }
      const t = Math.max(0, Math.min(1, proj / len));
      const arch = Math.sin(t * Math.PI) * 0.65;
      return b.deckY + arch;
    }
  }

  return null;
}

export function getZoneInfo(x: number, z: number): { name: string; subtitle: string } {
  if (Math.abs(x - 356) <= 14 && z >= 104 && z <= 286) {
    return { name: 'PONTE DO PARQUE', subtitle: 'Saída Alternativa · Cabo Leste ↔ Parque Estrela do Sul' };
  }
  if (x >= AIRPORT_CENTER.x + AIRPORT_LAYOUT.fence.minX - 12
    && x <= AIRPORT_CENTER.x + AIRPORT_LAYOUT.fence.maxX + 12
    && z >= AIRPORT_CENTER.z + AIRPORT_LAYOUT.fence.minZ - 12
    && z <= AIRPORT_CENTER.z + AIRPORT_LAYOUT.fence.maxZ + 12) {
    return { name: 'BASE AÉREA ÁGUIA DO SUL', subtitle: 'Aeroporto Militar · Pista, Hangares Enormes e Torre' };
  }
  if (Math.hypot(x - PARK_CENTER.x, z - PARK_CENTER.z) < PARK_CENTER.radius + 14) {
    return { name: 'PARQUE ESTRELA DO SUL', subtitle: 'Roda-Gigante, Carrossel, Montanha-Russa e Bate-Bate' };
  }
  if (Math.hypot(x - HARBOR_CENTER.x, z - HARBOR_CENTER.z) < 48) {
    return { name: 'PORTO DE BERMUDA', subtitle: 'Navio Cargueiro, Contêineres Abertos e Cais' };
  }
  if (Math.hypot(x - OIL_RIG_CENTER.x, z - OIL_RIG_CENTER.z) < 42) {
    return { name: 'PLATAFORMA DE PETRÓLEO', subtitle: 'Complexo Oceânico Oeste · Heliponto e Torre' };
  }
  if (x <= -122 && x >= -276 && Math.abs(z - 72) <= 14) {
    return { name: 'PONTE OCEÂNICA', subtitle: 'Travessia para a Plataforma de Petróleo' };
  }
  if (z >= BRIDGE_CONFIG.startZ - 14 && z <= BRIDGE_CONFIG.endZ + 14 && Math.abs(x - BRIDGE_CONFIG.centerX) <= 18) {
    return { name: 'PONTE SUL', subtitle: 'Travessia Metálica · Estreito de Sentosa' };
  }
  if (Math.hypot(x - RENAN_ISLAND_CENTER.x, z - RENAN_ISLAND_CENTER.z) < 52) {
    return { name: 'RENAN VILLAGE', subtitle: 'Ilha Central na Lagoa · Pontes para o Mar' };
  }
  if (z > 286) {
    return { name: 'ILHA SENTOSA', subtitle: 'Minicidade Costeira Sul' };
  }
  if (Math.hypot(x + 238, z + 136) < 72) {
    return { name: 'OBSERVATÓRIO', subtitle: 'Complexo de Radares, Antenas e Parábola' };
  }
  if (Math.hypot(x - 238, z + 132) < 72) {
    return { name: 'MILL', subtitle: 'Setor Nordeste · Galpão e Vilarejo' };
  }
  if (Math.hypot(x + 16, z + 112) < 72) {
    return { name: 'PEAK', subtitle: 'Colina Central · Casarões e Lançadores' };
  }
  if (Math.hypot(x + 222, z + 24) < 76) {
    return { name: 'CLOCK TOWER', subtitle: 'Minicidade Oeste · Torre do Relógio' };
  }
  if (Math.hypot(x - 274, z + 24) < 72) {
    return { name: 'FACTORY', subtitle: 'Complexo Industrial Leste' };
  }
  if (Math.hypot(x - 205, z - 86) < 105) {
    return { name: 'VILAREJO POCHINOK', subtitle: 'Vila Plana · 14 Casas e Ruas' };
  }
  if (Math.hypot(x - 48, z - 6) < 76) {
    return { name: 'VILA BIMASAKTI', subtitle: 'Cruzamento Central de Bermuda' };
  }
  const h = getTerrainHeight(x, z);
  if (h <= WATER_LEVEL + 0.15) {
    return { name: 'MAR DE BERMUDA', subtitle: 'Águas Tropicais · Mergulhe para Explorar' };
  }
  return { name: 'ILHA BERMUDA', subtitle: 'Planícies, Rodovias e Vilarejos' };
}
