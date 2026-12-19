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

/** v54: Barragem da Lagoa — parede de concreto segurando a lagoa (leste)
 *  contra a baía (oeste), com vertedouro descendo para a água de baixo e
 *  ponte de crista norte-sul ligando Clock Tower ao Porto. */
export const DAM_CENTER = { x: -158, z: 75, deckY: 8.2 } as const;
export const DAM_LAYOUT = {
  x: -158, zNorth: 0, zSouth: 150, deckY: 8.2, width: 11,
  spillwayZ: [34, 58, 92, 116],
} as const;

/** v54: leitura do mapa por regiões — cada canto com uma função e um
 *  relevo próprio, no espírito Bermuda (original): serra alta ao norte,
 *  planície reta no centro/sudeste, costa baixa com porto/praia ao sul,
 *  aeroporto plano a oeste, parque plano a leste, cidadezinha no canto. */
export const MAP_REGIONS = [
  { id: 'serra-norte', name: 'Serra Norte', kind: 'montanhosa', x: 0, z: -150, radius: 300 },
  { id: 'planalto-leste', name: 'Planalto da Fábrica', kind: 'alta', x: 274, z: -24, radius: 90 },
  { id: 'planicie-central', name: 'Planície Central', kind: 'plana', x: 130, z: 60, radius: 180 },
  { id: 'costa-baixa', name: 'Costa Baixa · Porto e Praia', kind: 'baixa', x: -40, z: 300, radius: 240 },
  { id: 'base-aerea', name: 'Base Aérea Águia do Sul', kind: 'plana', x: -492, z: -118, radius: 170 },
  { id: 'parque', name: 'Parque Estrela do Sul', kind: 'plana', x: 408, z: 346, radius: 110 },
  { id: 'cidadezinha-cabo', name: 'Cidadezinha do Cabo', kind: 'plana', x: 356, z: 86, radius: 70 },
  { id: 'barragem', name: 'Barragem da Lagoa', kind: 'baixa', x: -158, z: 75, radius: 90 },
] as const;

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
    deckY: 5.6,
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
    deckY: 5.6,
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
    // v54: ponte de crista da barragem (norte-sul sobre a baía)
    id: 'bridge-dam',
    name: 'Ponte da Barragem · Lagoa ↔ Baía',
    x1: DAM_LAYOUT.x,
    z1: DAM_LAYOUT.zNorth,
    x2: DAM_LAYOUT.x,
    z2: DAM_LAYOUT.zSouth,
    width: DAM_LAYOUT.width,
    deckY: DAM_LAYOUT.deckY,
    style: 'dam',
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
  // v54: rede organizada por avenidas — nada de diagonal atravessando o
  // mapa sem sentido. Serra norte (montanha), avenida central reta,
  // anel oeste pela barragem/porto, grade da cidadezinha e do vilarejo,
  // retângulo costeiro de Sentosa/praia, acessos únicos de parque/base.
  // Serra Norte (área montanhosa/alta)
  { id: 'observatory', x: -238, z: -136, padRadius: 7.4 },
  { id: 'hangarNorte', x: -124, z: -186, padRadius: 7.0 },
  { id: 'northPass', x: 48, z: -192, padRadius: 6.4 },
  { id: 'mercado', x: 118, z: -168, padRadius: 6.8 },
  { id: 'mill', x: 238, z: -132, padRadius: 7.4 },
  { id: 'peak', x: -16, z: -112, padRadius: 7.6 },
  { id: 'bimaNorth', x: 48, z: -96, padRadius: 6.8 },
  { id: 'hangarSwitch', x: -102, z: -108, padRadius: 6.4 },
  // Avenida Central reta (oeste -> leste, z=-24)
  { id: 'nwCoast', x: -304, z: -64, padRadius: 6.2 },
  { id: 'clockPlaza', x: -206, z: -24, padRadius: 7.6 },
  { id: 'midWest', x: -84, z: -24, padRadius: 6.6 },
  { id: 'bimaCross', x: 48, z: -24, padRadius: 7.8 },
  { id: 'midEast', x: 160, z: -24, padRadius: 6.6 },
  { id: 'factoryPlaza', x: 262, z: -24, padRadius: 7.6 },
  { id: 'capeTownNorth', x: 356, z: -24, padRadius: 6.6 },
  // Lagoa, ilha central e barragem (costa baixa oeste)
  { id: 'renanNorthBank', x: -84, z: 12, padRadius: 6.4 },
  { id: 'renanNorth', x: -84, z: 36, padRadius: 5.4 },
  { id: 'renanWest', x: -122, z: 72, padRadius: 5.8 },
  { id: 'renanCenter', x: -84, z: 72, padRadius: 6.8 },
  { id: 'renanEast', x: -46, z: 72, padRadius: 5.6 },
  { id: 'renanSouth', x: -84, z: 98, padRadius: 5.2 },
  { id: 'renanEastBank', x: -8, z: 72, padRadius: 6.6 },
  { id: 'damNorth', x: -158, z: 0, padRadius: 7.0 },
  { id: 'damSouth', x: -158, z: 150, padRadius: 7.0 },
  { id: 'portoEast', x: -104, z: 150, padRadius: 6.6 },
  { id: 'porto', x: -94, z: 180, padRadius: 7.0 }, // v57: nó deslocado p/ curva suave (era grampo de 121°)
  { id: 'swShore', x: -58, z: 158, padRadius: 6.4 },
  // Centro-sul plano
  { id: 'bimaSouth', x: 48, z: 42, padRadius: 7.0 },
  { id: 'bimaLagoon', x: 48, z: 72, padRadius: 6.8 },
  { id: 'bridgeNorth', x: 48, z: 162, padRadius: 7.4 },
  // Vilarejo plano (grade ortogonal)
  { id: 'pochinokNorth', x: 205, z: 32, padRadius: 6.6 },
  { id: 'pochinokWest', x: 132, z: 86, padRadius: 6.6 },
  { id: 'pochinokCenter', x: 205, z: 86, padRadius: 7.4 },
  { id: 'pochinokEast', x: 282, z: 86, padRadius: 6.6 },
  { id: 'pochinokSouth', x: 205, z: 146, padRadius: 6.6 },
  // Cidadezinha do Cabo (canto leste, grade pequena)
  { id: 'capeTownWest', x: 330, z: 86, padRadius: 6.4 },
  { id: 'capeTownCenter', x: 356, z: 86, padRadius: 7.2 },
  { id: 'capeTownEast', x: 382, z: 86, padRadius: 6.4 },
  { id: 'capeTownSouth', x: 356, z: 116, padRadius: 6.8 },
  // Ponte Sul + Sentosa/praia (retângulo costeiro) + parque (só até o portão)
  { id: 'bridgeSouth', x: 48, z: 312, padRadius: 7.4 },
  { id: 'sentosaCenter', x: 48, z: 346, padRadius: 7.2 },
  { id: 'sentosaWest', x: -42, z: 346, padRadius: 6.2 },
  { id: 'sentosaEast', x: 138, z: 346, padRadius: 6.2 },
  { id: 'sentosaFarEast', x: 196, z: 346, padRadius: 6.4 },
  { id: 'sentosaSouthWest', x: -42, z: 392, padRadius: 6.2 },
  { id: 'sentosaSouth', x: 48, z: 392, padRadius: 6.2 },
  { id: 'sentosaSouthEast', x: 138, z: 392, padRadius: 6.2 },
  { id: 'parkRoadMid', x: 252, z: 346, padRadius: 6.2 },
  { id: 'parkGate', x: 311, z: 346, padRadius: 7.0 },
  { id: 'parkBridgeNorth', x: 356, z: 124, padRadius: 7.0 },
  { id: 'parkBridgeSouth', x: 356, z: 278, padRadius: 7.0 },
  // Base aérea (ponta oeste plana)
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
  // 1. Avenida da Serra (montanha): Observatório -> Hangar -> Passo ->
  //    Mercado -> Mill, com descidas nomeadas para a avenida central.
  roadEdge('observatory', 'hangarNorte', 4.2),
  roadEdge('hangarNorte', 'northPass', 4.2),
  roadEdge('northPass', 'mercado', 4.2),
  roadEdge('mercado', 'mill', 4.2),
  roadEdge('observatory', 'clockPlaza', 4.2),
  roadEdge('hangarNorte', 'hangarSwitch', 4.0),
  roadEdge('hangarSwitch', 'midWest', 4.0),
  roadEdge('northPass', 'bimaNorth', 4.4),
  roadEdge('peak', 'bimaNorth', 4.2),
  roadEdge('mercado', 'midEast', 4.0),
  roadEdge('mill', 'factoryPlaza', 4.2),
  // 2. Avenida Central reta, de Clock Tower à Cidadezinha do Cabo.
  roadEdge('nwCoast', 'clockPlaza', 4.2),
  roadEdge('clockPlaza', 'midWest', 4.6),
  roadEdge('midWest', 'bimaCross', 4.8),
  roadEdge('bimaCross', 'midEast', 4.8),
  roadEdge('midEast', 'factoryPlaza', 4.6),
  roadEdge('factoryPlaza', 'capeTownNorth', 4.4),
  // 3. Eixo norte-sul central: Passo -> Vila -> Ponte Sul.
  roadEdge('bimaNorth', 'bimaCross', 4.8),
  roadEdge('bimaCross', 'bimaSouth', 4.8),
  roadEdge('bimaSouth', 'bimaLagoon', 4.6),
  roadEdge('bimaLagoon', 'bridgeNorth', 4.8),
  // 4. Anel oeste baixo: Clock -> Barragem (crista) -> Porto -> Ponte Sul,
  //    com a lagoa/ilha central ligada por pontes curtas.
  roadEdge('clockPlaza', 'damNorth', 4.4),
  roadEdge('damNorth', 'damSouth', 5.0, true),
  roadEdge('damSouth', 'portoEast', 4.4),
  roadEdge('portoEast', 'porto', 4.4),
  roadEdge('porto', 'swShore', 4.4),
  roadEdge('swShore', 'bridgeNorth', 4.2),
  roadEdge('midWest', 'renanNorthBank', 4.2),
  roadEdge('bimaLagoon', 'renanEastBank', 4.2),
  roadEdge('renanEastBank', 'swShore', 4.0),
  roadEdge('renanNorthBank', 'renanNorth', 3.4, true),
  roadEdge('renanEast', 'renanEastBank', 3.4, true),
  roadEdge('renanWest', 'renanCenter', 3.6),
  roadEdge('renanCenter', 'renanEast', 3.6),
  roadEdge('renanNorth', 'renanCenter', 3.6),
  roadEdge('renanCenter', 'renanSouth', 3.4),
  // 5. Vilarejo plano em grade + avenida sul reta até a Ponte Sul.
  roadEdge('midEast', 'pochinokNorth', 4.2),
  roadEdge('bimaSouth', 'pochinokWest', 4.2),
  roadEdge('pochinokNorth', 'pochinokCenter', 4.2),
  roadEdge('pochinokCenter', 'pochinokSouth', 4.2),
  roadEdge('pochinokWest', 'pochinokCenter', 4.2),
  roadEdge('pochinokCenter', 'pochinokEast', 4.2),
  roadEdge('pochinokSouth', 'bridgeNorth', 4.2),
  // 6. Cidadezinha do Cabo (canto leste): rua principal + grade pequena.
  roadEdge('capeTownNorth', 'capeTownCenter', 4.2),
  roadEdge('pochinokEast', 'capeTownWest', 4.2),
  roadEdge('capeTownWest', 'capeTownCenter', 4.0),
  roadEdge('capeTownCenter', 'capeTownEast', 4.0),
  roadEdge('capeTownCenter', 'capeTownSouth', 4.0),
  // 7. Sentosa/praia: avenida costeira reta + retângulo da praia.
  //    O asfalto para no portão do parque — dentro é piso do parque.
  roadEdge('bridgeNorth', 'bridgeSouth', 5.2, true),
  roadEdge('bridgeSouth', 'sentosaCenter', 4.5),
  roadEdge('sentosaWest', 'sentosaCenter', 4.0),
  roadEdge('sentosaCenter', 'sentosaEast', 4.0),
  roadEdge('sentosaEast', 'sentosaFarEast', 4.0),
  roadEdge('sentosaFarEast', 'parkRoadMid', 4.4),
  roadEdge('parkRoadMid', 'parkGate', 4.4),
  roadEdge('sentosaWest', 'sentosaSouthWest', 3.8),
  roadEdge('sentosaSouthWest', 'sentosaSouth', 3.8),
  roadEdge('sentosaSouth', 'sentosaSouthEast', 3.8),
  roadEdge('sentosaSouthEast', 'sentosaEast', 3.8),
  roadEdge('sentosaCenter', 'sentosaSouth', 4.0),
  // 8. Ponte do Parque: saída alternativa da cidadezinha ao portal norte.
  roadEdge('capeTownSouth', 'parkBridgeNorth', 4.6),
  roadEdge('parkBridgeNorth', 'parkBridgeSouth', 4.8, true),
  // 9. Rodovia da base aérea (acesso único, ponta oeste).
  roadEdge('nwCoast', 'airportCauseway', 4.8),
  roadEdge('airportCauseway', 'airportGate', 5.0),
  roadEdge('airportGate', 'airportApron', 5.0),
];


// ============================================================================
// v55: LINHA DE CENTRO CURVA (spline) — correção do defeito da v54.
// A v54 ligava os nós com segmentos RETOS: no aparelho lia como mapa
// cortado, ângulo seco em cada nó e rua que "não faz curva". Agora cada
// trecho é uma Hermite cúbica cuja tangente nas pontas é a média da
// direção do trecho com a continuação mais alinhada no nó (fillet):
// os dois lados de uma curva compartilham a MESMA tangente no nó, então
// a rua vira suave, sem quina. Diagonais longas ganham ainda uma barriga
// lateral suave (sin) — curva de estrada de verdade, largura constante.
// Pontes ficam retas (tabuleiro é reto); as aproximações curvam até elas.
// Visual (terrainBuilder), apoio (campo de altura), minimapa/mapa grande
// e rota do marcador leem TODOS seg.points — uma geometria só.
// ============================================================================
interface Vec2 { x: number; z: number }
function segDir(seg: RoadSegment): Vec2 {
  const dx = seg.x2 - seg.x1; const dz = seg.z2 - seg.z1;
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
}
function norm2(v: Vec2): Vec2 {
  const len = Math.hypot(v.x, v.z) || 1;
  return { x: v.x / len, z: v.z / len };
}
/**
 * Tangente da rua ao CHEGAR/SAIR do nó: mistura a direção do trecho com
 * a continuação mais alinhada do outro lado.
 * v57: nó grau-2 é CURVA (não cruzamento) — fillet mesmo em quina de
 * 90°/120° (antes o corte dot>0,34 deixava a quina seca exata nas
 * grades de Sentosa/Cidadezinha/Porto). Em grau>=3 a rotação é limitada
 * a ~12° da corda: dobrar a boca p/ a continuação mais alinhada fechava
 * o ângulo entre bocas vizinhas e alimentava o blob do cruzamento.
 */
function nodeTangent(seg: RoadSegment, atStart: boolean): Vec2 {
  const d = segDir(seg);
  const nodeId = atStart ? seg.from : seg.to;
  if (!nodeId) return d;
  const degree = ROAD_SEGMENTS_ALL.reduce(
    (acc, s) => acc + (s.from === nodeId || s.to === nodeId ? 1 : 0), 0);
  const isBend = degree === 2 && !seg.isBridge;
  let best: Vec2 | null = null; let bestDot = isBend ? -0.75 : 0.34;
  for (const other of ROAD_SEGMENTS_ALL) {
    if (other === seg) continue;
    let out: Vec2 | null = null;
    if (atStart) {
      // quem chega neste nó: direção de viagem ao entrar no nó
      if (other.to === nodeId) out = segDir(other);
      else if (other.from === nodeId) { const od = segDir(other); out = { x: -od.x, z: -od.z }; }
    } else {
      // quem sai deste nó: direção de viagem ao sair do nó
      if (other.from === nodeId) out = segDir(other);
      else if (other.to === nodeId) { const od = segDir(other); out = { x: -od.x, z: -od.z }; }
    }
    if (!out) continue;
    const dot = out.x * d.x + out.z * d.z;
    if (dot > bestDot) { bestDot = dot; best = out; }
  }
  if (!best) return d;
  if (isBend) {
    // Bissetriz: os dois lados compartilham a mesma tangente no nó,
    // virada da tangente = 0 (a curva se distribui pelos dois trechos).
    return norm2({ x: d.x + best.x, z: d.z + best.z });
  }
  const blended = norm2({ x: d.x * 0.52 + best.x * 0.48, z: d.z * 0.52 + best.z * 0.48 });
  // Limita a rotação da boca a ~12° da corda em cruzamento de verdade.
  const cosA = Math.max(-1, Math.min(1, blended.x * d.x + blended.z * d.z));
  const maxCos = Math.cos(12 * Math.PI / 180);
  if (cosA >= maxCos) return blended;
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA)) || 1;
  const perp = { x: (blended.x - d.x * cosA) / sinA, z: (blended.z - d.z * cosA) / sinA };
  const maxSin = Math.sin(12 * Math.PI / 180);
  return norm2({ x: d.x * maxCos + perp.x * maxSin, z: d.z * maxCos + perp.z * maxSin });
}
const ROAD_SEGMENTS_ALL: RoadSegment[] = BASE_ROADS;
function buildRoadCenterlines(): void {
  BASE_ROADS.forEach((seg, index) => {
    const chord = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    if (seg.isBridge || chord < 14) {
      // ponte/tabuleiro e trecho curtinho: reto, mas COM pontos (nada de
      // trecho descartado na geração — era o buraco da Cidadezinha).
      const n = Math.max(2, Math.ceil(chord / 4));
      seg.points = Array.from({ length: n + 1 }, (_, i) => ({
        x: seg.x1 + (seg.x2 - seg.x1) * (i / n),
        z: seg.z1 + (seg.z2 - seg.z1) * (i / n),
      }));
      seg.curveLength = chord;
      return;
    }
    const d = segDir(seg);
    const perp = { x: -d.z, z: d.x };
    const axisAligned = Math.abs(seg.x2 - seg.x1) < 1.5 || Math.abs(seg.z2 - seg.z1) < 1.5;
    // Barriga lateral só em diagonal longa (serra/costa): avenida reta
    // de grade continua reta, diagonal vira curva de estrada.
    // v56: sem barriga por índice (inserir um trecho virava todas as
    // curvas seguintes p/ dentro das casas). A curva vem da tangente
    // compartilhada nos nós — determinística e estável.
    const bow = 0; void axisAligned; void index;
    const t0 = nodeTangent(seg, true);
    const t1 = nodeTangent(seg, false);
    // v57: teto de magnitude — tangente de 43 m em trecho longo fazia a
    // curva invadir casa/cortar a quina demais; curva fechada usa fillet
    // curto (16 m), trecho suave mantém a proporção com teto de 26 m.
    const dev = Math.max(
      Math.acos(Math.max(-1, Math.min(1, t0.x * d.x + t0.z * d.z))),
      Math.acos(Math.max(-1, Math.min(1, t1.x * d.x + t1.z * d.z))));
    const mag = dev > 55 * Math.PI / 180 ? Math.min(chord * 0.42, 20) : Math.min(chord * 0.34, 26);
    const m0 = { x: t0.x * mag, z: t0.z * mag };
    const m1 = { x: t1.x * mag, z: t1.z * mag };
    const n = Math.max(10, Math.min(72, Math.ceil(chord / 2.0))); // v57: curva mais densa
    const points: Vec2[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const t2 = t * t; const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      const bowOff = bow * Math.sin(Math.PI * t);
      points.push({
        x: h00 * seg.x1 + h10 * m0.x + h01 * seg.x2 + h11 * m1.x + perp.x * bowOff,
        z: h00 * seg.z1 + h10 * m0.z + h01 * seg.z2 + h11 * m1.z + perp.z * bowOff,
      });
    }
    points[0] = { x: seg.x1, z: seg.z1 };
    points[n] = { x: seg.x2, z: seg.z2 };
    seg.points = points;
    let len = 0;
    for (let i = 1; i < points.length; i++) {
      len += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    }
    seg.curveLength = len;
  });
}
buildRoadCenterlines();

/** Linha de centro curva do trecho (fallback reto p/ segmento externo). */
export function getRoadCenterline(seg: RoadSegment): Vec2[] {
  if (seg.points && seg.points.length >= 2) return seg.points;
  return [{ x: seg.x1, z: seg.z1 }, { x: seg.x2, z: seg.z2 }];
}
/** Ponto + tangente a uma distância (m) seguindo a curva. */
export function roadPointAt(seg: RoadSegment, distance: number):
  { x: number; z: number; dirX: number; dirZ: number } {
  const pts = getRoadCenterline(seg);
  let remaining = Math.max(0, distance);
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x; const dz = pts[i].z - pts[i - 1].z;
    const len = Math.hypot(dx, dz) || 1;
    if (remaining <= len || i === pts.length - 1) {
      const t = Math.min(1, remaining / len);
      return {
        x: pts[i - 1].x + dx * t, z: pts[i - 1].z + dz * t,
        dirX: dx / len, dirZ: dz / len,
      };
    }
    remaining -= len;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, z: last.z, dirX: 1, dirZ: 0 };
}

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
  { x: -238, z: -136, radius: 52, blend: 42, height: 19.0 },
  // 2. Mill (Gentle NE Scenic Hill — 13.8m)
  { x: 238, z: -132, radius: 52, blend: 42, height: 18.5 },
  // 3. Peak (Central Overlook Ridge — 13.4m)
  { x: -16, z: -112, radius: 54, blend: 42, height: 16.5 },
  // 4. Clock Tower (Broad Gentle West Plateau — 8.2m)
  { x: -222, z: -24, radius: 60, blend: 34, height: 9.5 },
  // 5. Vila Bimasakti (Flat Central Plains Crossroads — 5.6m)
  { x: 48, z: 6, radius: 58, blend: 24, height: 5.6 },
  // 6. Factory (Flat East Industrial Sector — 7.2m)
  { x: 274, z: -24, radius: 58, blend: 36, height: 10.5 },
  // 7. Vilarejo Pochinok (HUGE FLAT VILLAGE PLAIN for 14 clustered houses — 5.8m!)
  { x: 205, z: 86, radius: 92, blend: 38, height: 5.8 },
  // 8. Renan Village (Small Central Island in the Lagoon — 5.2m)
  { x: RENAN_ISLAND_CENTER.x, z: RENAN_ISLAND_CENTER.z, radius: 34, blend: 12, height: 4.4 },
  // 9. North Pass, Hangar Norte & SW Shore Outpost Pads
  { x: 48, z: -192, radius: 28, blend: 26, height: 14.0 },
  { x: -124, z: -186, radius: 44, blend: 30, height: 15.0 },
  { x: -58, z: 158, radius: 28, blend: 20, height: 4.2 },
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
  { x: 118, z: -176, radius: 60, blend: 24, height: 12.5 },
  { x: 118, z: -224, radius: 14, blend: 10, height: 12.5 },
  // v48: platôs suaves nos cruzamentos íngremes (rotatória sem penhasco)
  { x: 48, z: -96, radius: 19, blend: 19, height: 9.8 },
  { x: 356, z: -24, radius: 26, blend: 26, height: 6.0 },
  { x: 160, z: -24, radius: 24, blend: 24, height: 6.5 },
  { x: -304, z: -64, radius: 22, blend: 24, height: 8.0 },
  // 15. v49: platô enorme da base aérea + aterramento de acesso oeste.
  // Círculos sobrepostos fazem a ponta oeste alongada norte-sul da pista.
  { x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z, radius: 132, blend: 48, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
  { x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z - 92, radius: 96, blend: 42, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
  { x: AIRPORT_CENTER.x, z: AIRPORT_CENTER.z + 92, radius: 96, blend: 42, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
  { x: -356, z: -92, radius: 58, blend: 34, height: 6.4, bermudaOnly: true },
  { x: -404, z: -110, radius: 52, blend: 30, height: AIRPORT_CENTER.groundY, bermudaOnly: true },
  // 16. v54: costa baixa do porto, cabeceiras da barragem, cidadezinha
  //     do canto leste e praia sul de Sentosa (areia baixa e reta).
  { x: -104, z: 186, radius: 30, blend: 20, height: 4.0, bermudaOnly: true },
  { x: DAM_LAYOUT.x, z: DAM_LAYOUT.zNorth - 6, radius: 18, blend: 14, height: 8.0, bermudaOnly: true },
  { x: DAM_LAYOUT.x, z: DAM_LAYOUT.zSouth + 8, radius: 22, blend: 16, height: 5.2, bermudaOnly: true },
  // v59: pad do porto DEPOIS do da cabeceira sul — antes o terreno
  // ficava 1 m acima do cais e enterrava contêineres/caixas.
  { x: HARBOR_CENTER.x, z: HARBOR_CENTER.z, radius: 56, blend: 26, height: 3.6, bermudaOnly: true },
  { x: 356, z: 86, radius: 58, blend: 28, height: 5.8, bermudaOnly: true },
  { x: 48, z: 398, radius: 56, blend: 20, height: 3.4, bermudaOnly: true },
  // curvas de nível da serra (descida em zigue-zague, sem parede)
  { x: -102, z: -108, radius: 24, blend: 24, height: 11.0, bermudaOnly: true },
  { x: 258, z: -8, radius: 36, blend: 20, height: 9.4, bermudaOnly: true },
  { x: 16, z: 360, radius: 24, blend: 14, height: 5.2, bermudaOnly: true },
  { x: 80, z: 360, radius: 24, blend: 14, height: 5.2, bermudaOnly: true },
  // v55: lote plano das casas em encosta — terreno não fura o piso
  // rente ao chão nem enterra o pé (mill/clock/pochinok/posto/mercado).
  { x: 198, z: -180, radius: 11, blend: 12, height: 18.11, bermudaOnly: true },
  { x: -176, z: -2, radius: 10, blend: 10, height: 8.21, bermudaOnly: true },
  { x: 246, z: 48, radius: 10, blend: 10, height: 5.8, bermudaOnly: true },
  { x: 48, z: -212, radius: 10, blend: 10, height: 13.62, bermudaOnly: true },
  { x: 86, z: -186, radius: 13, blend: 10, height: 12.5, bermudaOnly: true },
  { x: -202, z: -168, radius: 10, blend: 10, height: 19.0, bermudaOnly: true },
  { x: 78, z: -58, radius: 12, blend: 10, height: 6.4, bermudaOnly: true },
  { x: 30, z: -42, radius: 10, blend: 8, height: 5.6, bermudaOnly: true },
  { x: 66, z: -42, radius: 10, blend: 8, height: 5.6, bermudaOnly: true },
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

  // v54: rede fixa e organizada — a seed não inventa diagonal nova.
  ROAD_SEGMENTS = [...BASE_ROADS];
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
  /** v55: subsegmentos da spline + arco acumulado de cada ponto. */
  pts: Vec2[];
  cum: number[];
  minX: number; maxX: number; minZ: number; maxZ: number;
}
interface RoadGridEntry { profile: RoadProfile; sub: number }
interface RoadProfileCache {
  profiles: RoadProfile[];
  junctions: RoadJunction[];
  nodeElevation: Map<string, number>;
  /** v55: índice espacial dos subsegmentos da curva (consulta rápida). */
  grid: Map<string, RoadGridEntry[]>;
}
const ROAD_GRID_CELL = 24;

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
  // v57: cabeceiras niveladas com o tabuleiro/rua (antes a média em anéis
  // deixava a rua 2-3 m abaixo do deck: Renan ilha 3,4/3,55 vs deck 5,6,
  // damSouth 5,2 vs crista 8,2 — apoio não subia, queda seca ao virar) e
  // retângulo de Sentosa sem mergulho (pad de praia puxava p/ 3,4-4,2).
  // A rua de aproximação vira rampa contínua até o nível certo.
  for (const [id, y] of Object.entries({
    renanEast: 5.6, renanNorth: 5.6, damSouth: DAM_LAYOUT.deckY,
    sentosaCenter: 5.2, sentosaSouthWest: 5.2, sentosaSouth: 5.2,
  })) nodeElevation.set(id, y);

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
      // v57: raio enxuto (antes até 10,6 m = blob de 20 m p/ rua de 8 m,
      // discos vizinhos se sobrepondo nas grades apertadas).
      radius: degree >= 3 ? Math.min(7.6, Math.max(6.6, maxHalf + 2.6)) : Math.max(5.6, maxHalf + 1.4),
      elevation: nodeElevation.get(node.id) ?? getBaseTerrainHeight(node.x, node.z),
      degree,
    });
  }

  const profiles: RoadProfile[] = [];
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    // v55: perfil ao longo da CURVA (arco), não da corda reta.
    const pts = getRoadCenterline(seg);
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    }
    const length = cum[cum.length - 1] || 1;
    const step = 3;
    const count = Math.max(2, Math.ceil(length / step) + 1);
    let heights: number[] = [];
    for (let i = 0; i < count; i++) {
      const d = Math.min(length, i * step);
      const c = roadPointAt(seg, d);
      const perpX = -c.dirZ; const perpZ = c.dirX;
      // Média transversal: a pista é plana de lado a lado, não uma laje
      // inclinada seguindo cada ondulação da grama.
      let sum = 0; let weight = 0;
      for (const off of [-0.62, -0.31, 0, 0.31, 0.62]) {
        const h = getBaseTerrainHeight(c.x + perpX * seg.halfWidth * off, c.z + perpZ * seg.halfWidth * off);
        if (h <= WATER_LEVEL + 0.5) continue;
        const w = off === 0 ? 2 : 1;
        sum += h * w; weight += w;
      }
      heights.push(weight > 0 ? sum / weight : getBaseTerrainHeight(c.x, c.z));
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
    const blendLen = seg.from === 'damSouth' ? length * 0.9 : Math.min(44, length * 0.5);
    heights = heights.map((h, i) => {
      const d = Math.min(length, i * step);
      let y = h;
      if (startY !== undefined) y += (startY - y) * (1 - smoothstep(0, blendLen, d));
      if (endY !== undefined) y += (endY - y) * (1 - smoothstep(0, blendLen, length - d));
      return y;
    });
    const pad = seg.halfWidth + 11;
    profiles.push({
      seg, length, step, heights, pts, cum,
      minX: Math.min(...pts.map((q) => q.x)) - pad,
      maxX: Math.max(...pts.map((q) => q.x)) + pad,
      minZ: Math.min(...pts.map((q) => q.z)) - pad,
      maxZ: Math.max(...pts.map((q) => q.z)) + pad,
    });
  }
  // Índice espacial: cada subsegmento da curva entra nas células que a
  // faixa da rua (pista + acostamento) alcança. Consulta = 1 célula.
  const grid = new Map<string, RoadGridEntry[]>();
  for (const profile of profiles) {
    const reach = profile.seg.halfWidth + 11;
    for (let sub = 0; sub < profile.pts.length - 1; sub++) {
      const a = profile.pts[sub]; const b = profile.pts[sub + 1];
      const gx0 = Math.floor((Math.min(a.x, b.x) - reach) / ROAD_GRID_CELL);
      const gx1 = Math.floor((Math.max(a.x, b.x) + reach) / ROAD_GRID_CELL);
      const gz0 = Math.floor((Math.min(a.z, b.z) - reach) / ROAD_GRID_CELL);
      const gz1 = Math.floor((Math.max(a.z, b.z) + reach) / ROAD_GRID_CELL);
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          const key = `${gx},${gz}`;
          const list = grid.get(key);
          if (list) list.push({ profile, sub });
          else grid.set(key, [{ profile, sub }]);
        }
      }
    }
  }
  roadProfileCache = { profiles, junctions, nodeElevation, grid };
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
const gradeScratch = new Map<RoadProfile, { lateral: number; arc: number }>();
export function getRoadGradeInfo(x: number, z: number): { height: number; weight: number; onRoad: boolean } | null {
  const cache = buildRoadProfiles();
  let weighted = 0; let weightSum = 0; let maxWeight = 0; let onRoad = false;
  // v55: distância até a CURVA (subsegmento mais perto de cada rua),
  // via índice espacial — sem varrer a rede inteira por consulta.
  const entries = cache.grid.get(
    `${Math.floor(x / ROAD_GRID_CELL)},${Math.floor(z / ROAD_GRID_CELL)}`) ?? [];
  // v57: scratch reutilizado (consulta roda p/ jogador/bots/veículos/
  // câmera todo frame; Map+objetos novos por chamada pesavam no GC).
  // Sem reentrância: nada dentro daqui chama getRoadGradeInfo de novo.
  const bestByProfile = gradeScratch;
  bestByProfile.clear();
  for (const { profile, sub } of entries) {
    const a = profile.pts[sub]; const b = profile.pts[sub + 1];
    const dx = b.x - a.x; const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    let t = lenSq > 0 ? ((x - a.x) * dx + (z - a.z) * dz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const lateral = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
    const prev = bestByProfile.get(profile);
    if (!prev) {
      bestByProfile.set(profile, {
        lateral,
        arc: profile.cum[sub] + t * (profile.cum[sub + 1] - profile.cum[sub]),
      });
    } else if (lateral < prev.lateral) {
      prev.lateral = lateral;
      prev.arc = profile.cum[sub] + t * (profile.cum[sub + 1] - profile.cum[sub]);
    }
  }
  for (const [profile, best] of bestByProfile) {
    const seg = profile.seg;
    const shoulder = seg.halfWidth + 10;
    if (best.lateral > shoulder) continue;
    let height = profileHeightAt(profile, best.arc);
    if (height <= WATER_LEVEL + 0.5) continue;
    let w = best.lateral <= seg.halfWidth
      ? 1 : 1 - smoothstep(seg.halfWidth, shoulder, best.lateral);
    // v57: corredor da rampa sul da crista — campo segue o deck
    // (platô da rua leste segurava alto e o apoio caía no fim).
    if (seg.from === 'damSouth' && z > 150 + seg.halfWidth && Math.abs(x - DAM_LAYOUT.x) <= 5.5) {
      const deck = getBridgeDeckHeightAt(x, z);
      if (deck !== null) { height = deck; w = 1; }
    }
    if (w <= 0) continue;
    weighted += height * w * w; weightSum += w * w;
    maxWeight = Math.max(maxWeight, w);
    if (best.lateral <= seg.halfWidth) onRoad = true;
  }
  for (const junction of cache.junctions) {
    const dist = Math.hypot(x - junction.x, z - junction.z);
    const shoulder = junction.radius + 10; // v57: influência menor (era +14)
    if (dist > shoulder) continue;
    let w = dist <= junction.radius
      ? 1 : 1 - smoothstep(junction.radius, shoulder, dist);
    // v57: ao sul do damSouth quem manda é a rampa da crista.
    let junctionHeight = junction.elevation;
    if (junction.id === 'damSouth' && z > junction.z + 4.4 && Math.abs(x - DAM_LAYOUT.x) <= 5.5) {
      const deck = getBridgeDeckHeightAt(x, z);
      if (deck !== null) { junctionHeight = deck; w = 1; }
    }
    if (w <= 0) continue;
    // Peso reforçado: no cruzamento manda a altura única do nó, então
    // todas as bocas de rua chegam niveladas ao asfalto contínuo.
    const strong = w * 1.45;
    weighted += junctionHeight * strong * strong;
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
 * v55: +0,12 (era +0,04) — a malha do terreno (célula de 5-7 m)
 * interpolava por cima da pista nas bordas e "cortava" o asfalto.
 */
export function getRoadSurfaceHeight(x: number, z: number): number | null {
  const grade = getRoadGradeInfo(x, z);
  if (!grade || grade.weight < 0.08) return null;
  return grade.height + 0.07;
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
    17.5 * hillVarA * Math.exp(-((x + 16) * (x + 16) + (z + 112) * (z + 112)) / (80 * 80));
  const observatoryHill =
    19.0 * hillVarB * Math.exp(-((x + 238) * (x + 238) + (z + 136) * (z + 136)) / (82 * 82));
  const millHill =
    18.0 * hillVarC * Math.exp(-((x - 238) * (x - 238) + (z + 132) * (z + 132)) / (82 * 82));
  const clockTerrace =
    2.8 * hillVarA * Math.exp(-((x + 222) * (x + 222) + (z + 24) * (z + 24)) / (85 * 85));
  const factoryTerrace =
    1.9 * hillVarB * Math.exp(-((x - 274) * (x - 274) + (z + 24) * (z + 24)) / (82 * 82));

  // v55: duas serras flanqueando a rua principal da Vila Duas Serras
  // (original, espírito Bimasakti): rua cheia de casas no vale entre elas.
  // Passo rebaixado onde a avenida central cruza (z=-24): sem corte fundo
  // nem parede de terra encostada no asfalto; cauda curta p/ não levantar
  // a margem da lagoa/Renan ao sul.
  const serraPasso = 0.3 + 0.7 * smoothstep(10, 30, Math.abs(z + 24));
  const serraOeste = 14.5 * serraPasso * Math.exp(-(((x + 24) / 20) ** 2 + ((z + 2) / 46) ** 2));
  const serraLeste = 14.5 * serraPasso * Math.exp(-(((x - 120) / 20) ** 2 + ((z + 2) / 46) ** 2));
  const ridgeDz = (z + 152) / 58;
  const ridgeXMask = 1 - smoothstep(250, 330, Math.abs(x - 4));
  const northRidge = 7.5 * Math.exp(-ridgeDz * ridgeDz) * ridgeXMask;

  let h =
    -7.0 +
    landMask *
      (baseElevation +
        7.0 +
        peakHill +
        observatoryHill +
        millHill +
        clockTerrace +
        factoryTerrace +
        serraOeste +
        serraLeste +
        northRidge);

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
  const grade = getRoadGradeInfo(x, z);
  if (!grade || grade.weight <= 0) return base;
  // v55: aterro sob TODA a fita, inclusive borda sobre lagoa/praia.
  // Antes base <= água+0,8 desligava o nivelamento e a beira do asfalto
  // flutuava metros acima do terreno (canto cortado/sem apoio visual).
  const graded = grade.height - 0.02;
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

/**
 * v53: altura + superfície + estrada numa amostragem só. O apoio físico
 * chamava getTerrainHeight + getSurfaceType + getRoadInfo +
 * getRoadSurfaceHeight no mesmo ponto — o campo de estrada era calculado
 * 4 vezes por passo de cada personagem/bot. Aqui base e estrada são
 * calculados uma vez, com resultado idêntico ao das funções separadas.
 */
export function getTerrainSample(x: number, z: number): {
  height: number;
  surface: SurfaceType;
  roadWeight: number;
  roadSurfaceY: number | null;
} {
  const base = getBaseTerrainHeight(x, z);
  // A estrada vale mesmo com a base perto da água (apoio na pista baixa);
  // só o nivelamento do terreno é que desliga abaixo de WATER_LEVEL+0,8.
  const grade = getRoadGradeInfo(x, z);
  let height = base;
  if (grade && grade.weight > 0) {
    const graded = grade.height - 0.02;
    const w = smoothstep(0, 1, grade.weight);
    height = base * (1 - w) + graded * w;
  }
  let surface: SurfaceType;
  if (height <= WATER_LEVEL + 0.05) surface = 'water';
  else if (grade?.onRoad && height > 1.5) surface = 'road';
  else if (height < 1.9) surface = 'sand';
  else {
    const n = getTerrainNormal(x, z);
    surface = n.y < 0.86 || height > 14.8 ? 'rock' : 'grass';
  }
  return {
    height,
    surface,
    roadWeight: grade?.weight ?? 0,
    roadSurfaceY: grade && grade.weight >= 0.08 ? grade.height + 0.07 : null,
  };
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
    // v57: coastal ganha rampa de verdade (era 2,2 m de deck plano e
    // degrau de 2,1 m no lado ilha); offshore 12->20 m (grade 34%->~20%).
    const rampExtra = b.style === 'offshore' ? 20 : b.style === 'park' ? 20 : b.style === 'dam' ? 18 : 18;
    const rampExtraEnd = b.style === 'park' ? 20 : b.style === 'dam' ? 34 : b.style === 'offshore' ? 6 : 0.5;
    if (proj >= -rampExtra && proj <= len + rampExtraEnd && perp <= b.width * 0.5) {
      if (b.style === 'dam') {
        // Crista reta da barragem: rampas nas cabeceiras, tabuleiro plano
        // segurando a lagoa; a Ponte Oceânica cruza por cima no meio.
        if (proj < 0) {
          const t = (proj + rampExtra) / rampExtra;
          const baseH = getTerrainHeight(b.x1 - dirX * rampExtra, b.z1 - dirZ * rampExtra);
          return baseH + (b.deckY - baseH) * smoothstep(0, 1, t);
        }
        if (proj > len) {
          // Platô na largura da rua leste (cruzamento no topo), depois
          // rampa de 18 m — sem penhasco na borda sul do asfalto.
          if (proj <= len + 4.4) return b.deckY;
          const t = (len + rampExtraEnd - proj) / (rampExtraEnd - 4.4);
          const baseH = getTerrainHeight(b.x2 + dirX * rampExtraEnd, b.z2 + dirZ * rampExtraEnd);
          return baseH + (b.deckY - baseH) * smoothstep(0, 1, t);
        }
        return b.deckY;
      }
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
        // v57: interpola p/ a crista da barragem (8,2) entre |x+158|
        // 15->5,5 — antes a fórmula só chegava a 7,71 na borda da crista
        // e o apoio dava degrau de 0,49 m no cruzamento.
        const base = b.deckY + Math.sin(t * Math.PI) * 0.95;
        const damDist = Math.abs(x - DAM_LAYOUT.x);
        const k = 1 - smoothstep(5.5, 15, damDist);
        return base + (DAM_LAYOUT.deckY - base) * k;
      }
      // v57 coastal (Renan): rampa nas duas cabeceiras a partir da
      // superfície da rua de aproximação — sem degrau deck/rua.
      if (proj < 0) {
        const t = (proj + rampExtra) / rampExtra;
        const baseH = getTerrainHeight(b.x1 - dirX * rampExtra, b.z1 - dirZ * rampExtra);
        return baseH + (b.deckY - baseH) * smoothstep(0, 1, t);
      }
      if (proj > len) {
        const t = (len + rampExtraEnd - proj) / rampExtraEnd;
        const baseH = Math.max(
          getTerrainHeight(b.x2 + dirX * rampExtraEnd, b.z2 + dirZ * rampExtraEnd),
          b.deckY + 0.03);
        return baseH + (b.deckY - baseH) * smoothstep(0, 1, t);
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
  if (Math.abs(x - DAM_LAYOUT.x) <= 16 && z >= DAM_LAYOUT.zNorth - 16 && z <= DAM_LAYOUT.zSouth + 16) {
    return { name: 'BARRAGEM DA LAGOA', subtitle: 'Ponte de Crista · Vertedouro para a Baía' };
  }
  if (Math.hypot(x - 356, z - 86) < 62) {
    return { name: 'CIDADEZINHA DO CABO', subtitle: 'Canto Leste · Ruas em Grade e Praia Perto' };
  }
  if (z > 378 && x > -90 && x < 190) {
    return { name: 'PRAIA AZUL', subtitle: 'Costa Baixa Sul · Areia, Guarda-Sóis e Mar' };
  }
  if (z < -96 && x > -330 && x < 330) {
    return { name: 'SERRA NORTE', subtitle: 'Área Montanhosa · Observatório, Pico e Mill' };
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
