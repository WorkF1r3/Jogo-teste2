// Tipos do MAPA reaproveitado do projeto antigo (única parte reutilizada, junto dos builders do mapa).
// Todo o resto do app (telas, lobby, perfil, configurações, Android) foi feito do zero.
export type SurfaceType = 'grass' | 'sand' | 'road' | 'rock' | 'water' | 'wood' | 'concrete' | 'metal';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  tag?: string;
}

export interface CylinderCollider {
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  tag?: string;
  /** v61: vegetação escondida pela densidade não colide (sem parede invisível). */
  disabled?: boolean;
}

export interface WalkableSlab {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
  thickness: number;
  surface: SurfaceType;
  floorLabel?: string;
}

export interface StairRamp {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Direction along which elevation rises */
  axis: 'x+' | 'x-' | 'z+' | 'z-';
  startY: number;
  endY: number;
  surface: SurfaceType;
}

export interface ZiplineDef {
  id: string;
  name: string;
  fromLabel: string;
  toLabel: string;
  start: Vec3;
  end: Vec3;
  sag: number;
  speed: number;
}

export interface LaunchPadDef {
  id: string;
  name: string;
  fromLabel: string;
  toLabel: string;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  arcHeight: number;
  flightTime: number;
}

export type VehicleKind = 'jeep' | 'pickup' | 'sports' | 'tuktuk' | 'truck' | 'moto' | 'helicopter' | 'fighter' | 'boat';

export interface VehicleDef {
  id: string;
  kind: VehicleKind;
  name: string;
  x: number;
  z: number;
  rotY: number;
  color: number;
  seats?: number;
  overrideY?: number;
}

export type StructureKind =
  | 'house-l'
  | 'house-villa'
  | 'house-coastal'
  | 'house-garden'
  | 'building-clocktower'
  | 'building-factory'
  | 'building-apartments'
  | 'building-observatory'
  | 'building-oilrig'
  | 'building-harbor';

export interface StructureDef {
  id: string;
  name: string;
  kind: StructureKind;
  x: number;
  z: number;
  rotY: number;
  accentColor: number;
  trimColor: number;
  roofColor: number;
  baseY: number;
  width: number;
  depth: number;
  stories: number;
  hasFence?: boolean;
  overrideBaseY?: number;
}

export interface RoadNode {
  id: string;
  x: number;
  z: number;
  padRadius?: number;
}

export interface RoadPoint { x: number; z: number }

export interface RoadSegment {
  from?: string;
  to?: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  halfWidth: number;
  isDirt?: boolean;
  /** Trecho sobre ponte: o asfalto é desenhado pelo bridgeBuilder. */
  isBridge?: boolean;
  /**
   * v55: linha de centro REAL da rua (spline amostrada, ponta a ponta).
   * Visual, apoio, minimapa e rota leem estes pontos — a rua faz curva
   * de verdade em vez de ser um segmento reto entre dois nós.
   */
  points?: RoadPoint[];
  /** Comprimento seguindo a curva (m). */
  curveLength?: number;
}

export interface SmallBridgeDef {
  id: string;
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  deckY: number;
  style?: 'coastal' | 'offshore' | 'park' | 'dam';
}

export interface POIDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  z: number;
  spawnYaw: number;
  spawnYOverride?: number;
  category:
    | 'peak'
    | 'urban'
    | 'industrial'
    | 'bridge'
    | 'island'
    | 'village'
    | 'observatory'
    | 'oilrig'
    | 'harbor';
}

