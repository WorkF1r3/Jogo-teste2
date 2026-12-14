// Personagens humanos adultos (v24): TODOS os personagens do jogo —
// herói, bots, online, treino e zumbis — usam os modelos humanos
// novos (feminina Aurora / masculino Atlas, CC0, ver
// CREDITOS-ASSETS.md). Nenhum personagem quadrado/chibi/procedural
// visível. Roupa completa por skin + mochila personalizada são
// peças arredondadas presas nos ossos e fundidas por osso (vertex
// colors) para segurar draw calls/FPS com 50 jogadores.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BackpackDef, OutfitDef } from './cosmetics.ts';
import type { KayKitAction } from './kaykit.ts';

export type Gender = 'f' | 'm';
export const AURORA_MODEL = 'models/aurora.glb';
export const ATLAS_MODEL = 'models/atlas.glb';
export const HUMAN_MODELS: Record<Gender, string> = { f: AURORA_MODEL, m: ATLAS_MODEL };

export interface HumanTemplate { root: THREE.Group }
const templateCache = new Map<Gender, Promise<HumanTemplate>>();

export function loadHumanTemplate(gender: Gender): Promise<HumanTemplate> {
  let p = templateCache.get(gender);
  if (!p) {
    p = new GLTFLoader().loadAsync(HUMAN_MODELS[gender])
      .then((gltf) => ({ root: gltf.scene as THREE.Group }));
    templateCache.set(gender, p);
  }
  return p;
}
export async function loadHumanTemplates(): Promise<Map<Gender, HumanTemplate>> {
  const [f, m] = await Promise.all([loadHumanTemplate('f'), loadHumanTemplate('m')]);
  return new Map([['f', f], ['m', m]]);
}
/** Para testes: parseia o .glb de um buffer (Node, sem fetch). */
export async function parseHumanTemplate(data: ArrayBuffer): Promise<HumanTemplate> {
  // Node (testes): GLTFLoader procura `self` p/ textura embutida
  const g = globalThis as unknown as { self?: unknown };
  if (!g.self) g.self = globalThis;
  const gltf = await new GLTFLoader().parseAsync(data, '');
  return { root: gltf.scene as THREE.Group };
}

export interface HumanFigureOptions {
  outfit?: OutfitDef | null;
  backpack?: BackpackDef | null;
  lod?: boolean;
  zombieKind?: string | null;
  tint?: number;
}
export interface HumanFigure {
  group: THREE.Group;
  gender: Gender;
  bones: Map<string, THREE.Object3D>;
  pose(t: number, moving: number, aiming?: number, swimming?: boolean): void;
  playAction(action: KayKitAction): boolean;
  setOutfit(outfit: OutfitDef | null): void;
  setBackpack(backpack: BackpackDef | null): void;
  meshCount(): number;
}

/* ---------- peças arredondadas fundidas por osso ---------- */
interface Piece { bone: string; geo: THREE.BufferGeometry; color: number }
function xform(geo: THREE.BufferGeometry, x: number, y: number, z: number,
  rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  geo.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz)));
  return geo;
}
const ell = (r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.BufferGeometry =>
  xform(new THREE.SphereGeometry(r, 14, 10), x, y, z, 0, 0, 0, sx, sy, sz);
const cap = (r: number, len: number, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry =>
  xform(new THREE.CapsuleGeometry(r, len, 4, 10), x, y, z, rx, 0, rz);
const cyl = (rt: number, rb: number, h: number, x: number, y: number, z: number,
  rx = 0, rz = 0, sz = 1): THREE.BufferGeometry =>
  xform(new THREE.CylinderGeometry(rt, rb, h, 14), x, y, z, rx, 0, rz, 1, 1, sz);
const cone = (r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry =>
  xform(new THREE.ConeGeometry(r, h, 12), x, y, z, rx, 0, rz);
const torus = (r: number, tube: number, x: number, y: number, z: number,
  rx = Math.PI / 2, sx = 1, sz = 1): THREE.BufferGeometry =>
  xform(new THREE.TorusGeometry(r, tube, 8, 22), x, y, z, rx, 0, 0, sx, 1, sz);
function shade(color: number, f: number): number {
  return new THREE.Color(color).multiplyScalar(f).getHex();
}
const DARK = 0x15181d;
const WHITE = 0xf8fafc;

/** Peça de cabeça característica de cada skin (original, arredondada). */
function headPieces(style: string | undefined, main: number, accent: number): Piece[] {
  const p: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => { p.push({ bone: 'head', geo, color }); };
  const dome = (color: number, r = 0.125, y = 0.13): void =>
    add(xform(new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      0, y, -0.01, 0, 0, 0, 0.95, 1, 0.98), color);
  const visor = (color: number): void => add(ell(0.085, 0, 0.1, 0.085, 1.05, 0.32, 0.45), color);
  switch (style) {
    case 'robo': dome(0x64748b); visor(accent);
      add(cap(0.008, 0.16, 0.09, 0.3, -0.03, 0, -0.18), DARK);
      add(ell(0.024, 0.12, 0.4, -0.03), accent); break;
    case 'ninja': dome(0x111827, 0.13, 0.1); add(torus(0.115, 0.022, 0, 0.16, 0, Math.PI / 2, 0.95, 0.95), accent);
      add(cap(0.02, 0.2, 0.1, -0.02, -0.13, 0.35), accent); break;
    case 'astronauta': add(ell(0.145, 0, 0.1, 0.01, 0.95, 1.05, 0.98), 0xf59e0b);
      add(torus(0.13, 0.02, 0, 0.08, 0.02, 0.25), WHITE); break;
    case 'pirata': add(cyl(0.17, 0.19, 0.03, 0, 0.2, 0), 0x1f2937);
      add(cyl(0.1, 0.125, 0.13, 0, 0.27, 0), 0x1f2937);
      add(ell(0.045, -0.04, 0.1, 0.1, 1, 1, 0.35), DARK);
      add(ell(0.07, 0, -0.06, 0.07, 1.15, 1.25, 0.7), 0x292524); break;
    case 'cavaleiro': dome(0xcbd5e1, 0.13, 0.11); visor(DARK);
      add(ell(0.09, 0, 0.28, -0.04, 0.4, 1.5, 2.2), 0x2563eb); break;
    case 'dj-neon': visor(accent);
      for (const s of [-1, 1]) add(cyl(0.065, 0.065, 0.045, 0.12 * s, 0.09, 0, 0, Math.PI / 2), accent);
      add(torus(0.125, 0.016, 0, 0.12, 0, 0), DARK); break;
    case 'bombeiro': add(cyl(0.19, 0.2, 0.025, 0, 0.19, 0), 0xb91c1c); dome(0xb91c1c, 0.13, 0.16);
      add(ell(0.04, 0, 0.24, 0.11, 1, 1.2, 0.4), accent); break;
    case 'mergulhador': dome(0x0e3a4a, 0.125, 0.11); visor(accent);
      add(cap(0.014, 0.18, 0.12, 0.18, 0.03), accent); break;
    case 'cowboy': add(cyl(0.2, 0.21, 0.025, 0, 0.2, 0), 0x78350f);
      add(cyl(0.095, 0.115, 0.14, 0, 0.28, 0), 0x78350f);
      add(torus(0.1, 0.035, 0, -0.05, 0.02), accent); break;
    case 'espiao': visor(DARK); add(ell(0.02, 0.1, 0.07, 0.01), accent); break;
    case 'deserto': add(cyl(0.18, 0.19, 0.025, 0, 0.2, 0), 0xd6b25e);
      add(cyl(0.1, 0.115, 0.12, 0, 0.27, 0), 0xd6b25e); visor(DARK);
      add(torus(0.105, 0.038, 0, -0.05, 0.02), 0xb45309); break;
    case 'viking': dome(0x475569, 0.13, 0.15);
      for (const s of [-1, 1]) add(cone(0.035, 0.24, 0.16 * s, 0.24, 0, 0, -1.05 * s), 0xf5f0dc);
      add(ell(0.075, 0, -0.08, 0.06, 1.1, 1.5, 0.7), 0xb45309); break;
    case 'medico': add(ell(0.12, 0, 0.2, -0.01, 1, 0.55, 1), WHITE);
      add(ell(0.07, 0, 0.0, 0.09, 1.25, 0.75, 0.4), 0xbae6fd);
      add(ell(0.028, 0, 0.21, 0.1, 1.8, 0.55, 0.4), accent);
      add(ell(0.028, 0, 0.21, 0.1, 0.55, 1.8, 0.4), accent); break;
    case 'gladiador': dome(0xd97706, 0.13, 0.12); visor(DARK);
      add(ell(0.1, 0, 0.3, -0.02, 0.35, 1.4, 2.4), 0xdc2626); break;
    case 'ciborgue': add(ell(0.11, 0.055, 0.1, 0.01, 0.75, 1.15, 0.95), 0x1e293b);
      add(ell(0.026, 0.05, 0.11, 0.1, 1, 1, 0.5), accent);
      add(cap(0.012, 0.22, 0.13, -0.04, -0.06), DARK); break;
    case 'samurai': add(ell(0.13, 0, 0.2, 0, 1.25, 0.62, 1.25), 0x991b1b);
      for (const s of [-1, 1]) add(cap(0.016, 0.17, 0.1 * s, 0.3, 0.04, 0, -0.5 * s), 0xd97706);
      add(ell(0.04, 0, 0.26, 0.1, 1, 1, 0.45), 0xd97706); break;
    case 'farao': add(ell(0.15, 0, 0.16, -0.03, 1.15, 1.25, 1.05), 0x1d4ed8);
      for (let i = -2; i <= 2; i++) add(ell(0.12, i * 0.055, 0.16, -0.03, 0.28, 1.25, 1.05), 0xd97706);
      add(ell(0.03, 0, 0.3, 0.1, 1, 1.5, 0.6), accent); break;
    case 'piloto': dome(0x78350f, 0.13, 0.14);
      for (const s of [-1, 1]) add(ell(0.042, 0.055 * s, 0.18, 0.1, 1, 1, 0.45), accent);
      add(torus(0.11, 0.035, 0, -0.06, 0.02), WHITE); break;
    case 'guardiao': add(cone(0.16, 0.3, 0, 0.24, -0.03, -0.12), 0x3f6212);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        add(ell(0.035, Math.cos(a) * 0.12, 0.26, Math.sin(a) * 0.12, 1, 0.6, 1), 0x65a30d);
      } break;
    case 'capitao': add(cyl(0.15, 0.16, 0.03, 0, 0.2, 0.02), 0x1e3a5f);
      add(ell(0.12, 0, 0.24, 0, 1, 0.65, 1), 0x1e3a5f);
      add(ell(0.035, 0, 0.24, 0.11, 1, 1, 0.4), accent); break;
    case 'neon': visor(accent); add(torus(0.12, 0.018, 0, 0.18, 0), accent); break;
    case 'sol': add(cyl(0.19, 0.2, 0.025, 0, 0.2, 0), 0xf59e0b);
      add(ell(0.11, 0, 0.24, 0, 1, 0.7, 1), 0xfbbf24); visor(DARK); break;
    case 'guerreiro': add(cone(0.15, 0.28, 0, 0.24, -0.03, -0.1), 0x450a0a);
      add(torus(0.12, 0.02, 0, 0.17, 0), accent); break;
    default: break;
  }
  void main;
  return p;
}

/** Roupa completa da skin sobre o corpo humano (não só colete solto). */
function outfitPieces(gender: Gender, outfit: OutfitDef | null, lod: boolean): Piece[] {
  const pieces: Piece[] = [...headPieces(outfit?.style, outfit?.color ?? WHITE, outfit?.accent ?? DARK)];
  const add = (bone: string, geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone, geo, color });
  };
  const main = outfit?.color ?? WHITE;
  const accent = outfit?.accent ?? DARK;
  const pants = outfit ? shade(main, 0.5) : 0xc9b18c; // shorts bege padrão
  const darkMain = shade(main, 0.72);
  const f = gender === 'f';
  // tronco: top/camiseta + colete/jaqueta + faixa de destaque
  add('chest', ell(0.205, 0, -0.02, 0, f ? 0.94 : 1.06, 1.5, 0.7), main);
  add('chest', ell(0.17, 0, 0.05, 0.075, 1, 1.05, 0.5), darkMain);
  add('chest', torus(0.175, 0.018, 0, 0.14, 0, Math.PI / 2, 1, 0.68), accent);
  add('spine', ell(0.175, 0, 0.0, 0, f ? 0.9 : 1.02, 1.25, 0.66), outfit ? darkMain : 0xf1f5f9);
  add('neck', torus(0.085, 0.02, 0, 0.03, 0, Math.PI / 2, 1, 0.9), accent);
  // quadril/shorts ou calça + cinto preto com fivela
  add('hips', ell(0.2, 0, -0.05, 0, f ? 1.0 : 1.04, 1.05, 0.74), pants);
  add('hips', torus(0.17, 0.026, 0, 0.075, 0, Math.PI / 2, 1, 0.72), DARK);
  add('hips', ell(0.04, 0, 0.075, 0.125, 1, 0.75, 0.35), accent);
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    // ombreira + manga do braço + guarda do antebraço
    add('chest', ell(0.068, (f ? 0.19 : 0.23) * s, 0.13, 0, 1.1, 0.85, 1.1), darkMain);
    add(`upperArm${L}`, cap(0.068, 0.15, -0.055 * s, -0.1, 0, 0, 0.53 * s), main);
    if (!lod) add(`forearm${L}`, cap(0.055, 0.13, -0.045 * s, -0.1, 0.01, 0, 0.42 * s), darkMain);
    add(`forearm${L}`, torus(0.045, 0.012, -0.055 * s, -0.17, 0.01, Math.PI / 2 - 0.4), accent);
    // perna: shorts (feminina/padrão) ou calça da skin
    const shorts = !outfit || f;
    add(`thigh${L}`, cap(0.1, shorts ? 0.14 : 0.26, 0, shorts ? -0.14 : -0.22, 0), pants);
    if (!shorts) add(`shin${L}`, cap(0.066, 0.24, 0, -0.2, 0), pants);
    else if (!lod) add(`shin${L}`, ell(0.06, 0, -0.06, 0.045, 1, 1.15, 0.55), darkMain); // joelheira
    // tênis preto de sola branca (referência do Erick)
    add(`foot${L}`, ell(0.062, 0, -0.055, 0.055, 0.92, 0.72, 2.15), DARK);
    add(`foot${L}`, ell(0.06, 0, -0.1, 0.055, 1, 0.32, 2.3), WHITE);
    add(`foot${L}`, torus(0.058, 0.012, 0, -0.02, 0.02, Math.PI / 2, 1, 1.4), accent);
  }
  // detalhes por skin nas costas/peito (sem esconder o corpo)
  const style = outfit?.style;
  if (style === 'ninja' || style === 'samurai') {
    add('chest', cap(0.02, 0.55, 0.08, 0.05, -0.2, 0, 0.55), 0x1e293b); // katana
    add('chest', ell(0.045, 0.24, 0.32, -0.2, 1, 1.6, 0.6), accent);
  } else if (style === 'astronauta' || style === 'mergulhador' || style === 'bombeiro') {
    add('chest', cap(0.055, 0.26, -0.09, 0.02, -0.24), 0x94a3b8); // tanques
    add('chest', cap(0.055, 0.26, 0.09, 0.02, -0.24), 0x94a3b8);
  } else if (style === 'viking') {
    add('chest', cap(0.02, 0.5, -0.08, 0.02, -0.2, 0, -0.5), 0x78350f); // machado
    add('chest', ell(0.11, -0.24, 0.28, -0.2, 1.25, 1.25, 0.25), 0x64748b);
  } else if (style === 'guardiao') {
    add('chest', cap(0.016, 0.55, -0.1, 0.02, -0.2, 0, -0.55), 0x92400e); // arco
    add('chest', cap(0.05, 0.24, 0.13, 0.05, -0.2), 0x78350f); // aljava
  } else if (style === 'cavaleiro') {
    add('chest', ell(0.17, 0, 0.0, -0.21, 1.15, 1.5, 0.22), accent); // escudo
    add('chest', ell(0.06, 0, 0.0, -0.25, 0.7, 2.2, 0.2), 0x7f1d1d);
  } else if (style === 'robo' || style === 'ciborgue') {
    add('chest', ell(0.055, 0, 0.06, 0.16, 1, 1, 0.45), accent); // núcleo
  } else if (style === 'medico') {
    add('chest', ell(0.045, 0, 0.08, 0.155, 1.9, 0.6, 0.3), accent);
    add('chest', ell(0.045, 0, 0.08, 0.155, 0.6, 1.9, 0.3), accent);
  } else if (style === 'espiao') {
    add('chest', cap(0.032, 0.2, 0, -0.02, 0.15), accent); // gravata
  } else if (style === 'farao') {
    add('chest', torus(0.16, 0.035, 0, 0.16, 0.03, Math.PI / 2.4, 1, 0.8), 0x14b8a6);
    add('chest', cap(0.014, 0.5, -0.14, 0.0, -0.2, 0, 0.35), 0xd97706); // cajado
  }
  return pieces;
}

/** Mochila/bolsa personalizada nas costas, nível 1/2/3, sem brigar com capa. */
function backpackPieces(backpack: BackpackDef | null, hasCape: boolean): Piece[] {
  const bp = backpack ?? {
    color: 0x334155, accent: 0x22d3ee, style: 'padrao' as const, level: 1 as const,
  };
  const s = bp.level === 3 ? 1.22 : bp.level === 2 ? 1.08 : 0.94;
  const z = hasCape ? -0.3 : -0.24;
  const pieces: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone: 'chest', geo, color });
  };
  add(ell(0.17 * s, 0, -0.02, z, 1.05, 1.3, 0.62), bp.color); // corpo arredondado
  add(ell(0.13 * s, 0, 0.16 * s, z - 0.02, 1.1, 0.55, 0.65), shade(bp.color, 1.25)); // tampa
  add(ell(0.11 * s, 0, -0.1 * s, z - 0.09, 1.05, 1.05, 0.45), shade(bp.color, 0.78)); // bolso
  add(torus(0.15 * s, 0.016, 0, 0.08 * s, z - 0.07, Math.PI / 2, 1.05, 0.6), bp.accent);
  for (const side of [-1, 1] as const) {
    add(ell(0.055 * s, 0.17 * s * side, -0.12 * s, z, 0.75, 1.25, 0.9), shade(bp.color, 0.85));
    add(cap(0.018, 0.2, 0.13 * side, 0.08, 0.1, 0.5, 0.25 * side), shade(bp.color, 0.7)); // alça
  }
  add(torus(0.055 * s, 0.014, 0, 0.3 * s, z, 0), bp.accent); // argola
  if (bp.style === 'ouro') {
    for (let i = -1; i <= 1; i++) add(cone(0.035, 0.11, i * 0.07, 0.36 * s, z), 0xfacc15);
  } else if (bp.style === 'gelo') {
    add(cone(0.07, 0.22, 0, 0.34 * s, z), 0xbae6fd);
    add(ell(0.045, 0, -0.02, z - 0.16, 1, 1, 0.35), 0xe0f2fe);
  } else if (bp.style === 'magma') {
    for (const side of [-1, 1]) add(cone(0.05, 0.2, 0.13 * side, 0.3 * s, z, 0, -0.3 * side), 0xf97316);
    add(ell(0.06, 0, -0.04, z - 0.15, 1.3, 0.6, 0.3), 0xef4444);
  } else if (bp.style === 'sakura') {
    for (const [x, y] of [[-0.09, 0.12], [0.08, 0.02], [0, -0.16]] as const) {
      add(ell(0.04, x, y, z - 0.15, 1, 1, 0.35), 0xf9a8d4);
    }
    add(ell(0.045, 0.1, 0.28 * s, z, 1.5, 0.6, 0.6), 0xec4899); // laço
  } else if (bp.style === 'galaxia') {
    add(ell(0.075, 0, 0.05, z - 0.15, 1, 1, 0.45), 0xa78bfa);
    add(torus(0.11, 0.014, 0, 0.05, z - 0.16, Math.PI / 2.6), 0xfbcfe8);
    for (const [x, y] of [[-0.11, 0.18], [0.12, -0.12], [-0.06, -0.2]] as const) {
      add(ell(0.018, x, y, z - 0.15), WHITE);
    }
  } else if (bp.style === 'resgate') {
    add(ell(0.05, 0, 0.02, z - 0.16, 1.9, 0.6, 0.3), WHITE);
    add(ell(0.05, 0, 0.02, z - 0.16, 0.6, 1.9, 0.3), WHITE);
    add(cap(0.04, 0.2, 0.19 * s, 0.05, z), 0x94a3b8);
  } else if (bp.style === 'pirata') {
    add(torus(0.16 * s, 0.02, 0, 0.18 * s, z, Math.PI / 2, 1.05, 0.62), 0xfacc15);
    for (let i = -2; i <= 2; i++) {
      add(cyl(0.032, 0.032, 0.012, i * 0.055, 0.3 * s, z - 0.03, Math.PI / 2), 0xfacc15);
    }
    add(ell(0.045, 0, -0.02, z - 0.16, 1, 1.15, 0.35), WHITE); // caveira
  } else if (bp.style === 'militar') {
    add(cap(0.04, 0.14, 0.2 * s, -0.02, z), 0x64748b); // cantil
    add(torus(0.15 * s, 0.014, 0, -0.18 * s, z - 0.06, Math.PI / 2, 1.05, 0.6), 0xfacc15);
  } else if (bp.style === 'neon') {
    add(torus(0.16 * s, 0.016, 0, -0.14 * s, z - 0.07, Math.PI / 2, 1.05, 0.6), 0x22d3ee);
  }
  return pieces;
}

function capePieces(outfit: OutfitDef | null): Piece[] {
  if (!outfit || (outfit.style !== 'guerreiro' && outfit.style !== 'gladiador')) return [];
  const pieces: Piece[] = [];
  const segs: Array<[number, number, number, number]> = [
    [0.36, 0.3, 0.0, 0.1], [0.44, 0.3, -0.28, 0.2], [0.52, 0.34, -0.58, 0.32],
  ];
  for (const [w, h, y, tilt] of segs) {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + 0.03, h / 2); shape.lineTo(w / 2 - 0.03, h / 2);
    shape.lineTo(w / 2, -h / 2); shape.lineTo(-w / 2, -h / 2); shape.closePath();
    const geo = new THREE.ShapeGeometry(shape);
    pieces.push({
      bone: 'chest:cape',
      geo: xform(geo, 0, y, -0.42 - (0 - y) * 0.18, tilt),
      color: outfit.color,
    });
  }
  pieces.push({ bone: 'chest:cape', geo: ell(0.27, 0, -0.76, -0.56, 1, 0.14, 0.25), color: outfit.accent });
  return pieces;
}

const garmentMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide,
});
function buildGarmentMeshes(
  bones: Map<string, THREE.Object3D>, pieces: Piece[], name: string,
): THREE.Mesh[] {
  const byBone = new Map<string, Piece[]>();
  for (const piece of pieces) {
    const list = byBone.get(piece.bone) ?? [];
    list.push(piece);
    byBone.set(piece.bone, list);
  }
  const meshes: THREE.Mesh[] = [];
  for (const [boneKey, list] of byBone) {
    const [boneName, meshTag] = boneKey.split(':');
    const bone = bones.get(boneName);
    if (!bone) continue;
    const geos = list.map((piece) => {
      const geo = piece.geo.index ? piece.geo.toNonIndexed() : piece.geo;
      const count = geo.attributes.position.count;
      const color = new THREE.Color(piece.color);
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      for (const attr of Object.keys(geo.attributes)) {
        if (!['position', 'normal', 'color'].includes(attr)) geo.deleteAttribute(attr);
      }
      return geo;
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, garmentMaterial);
    mesh.name = meshTag ?? name;
    mesh.castShadow = true;
    mesh.userData.garment = true;
    bone.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

export function createHumanFigure(
  template: HumanTemplate, gender: Gender, opts: HumanFigureOptions = {},
): HumanFigure {
  const group = new THREE.Group();
  group.name = gender === 'f' ? 'humana-aurora' : 'humano-atlas';
  const root = SkeletonUtils.clone(template.root) as THREE.Group;
  group.add(root);
  const bones = new Map<string, THREE.Object3D>();
  const baseY = new Map<string, number>();
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      bones.set(obj.name, obj);
      baseY.set(obj.name, obj.position.y);
    }
    const mesh = obj as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) {
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.roughness = 0.58;
      mat.metalness = 0;
      if (opts.zombieKind) mat.color.setHex(0x9db380);
      else if (opts.tint) mat.color.setHex(opts.tint);
      mesh.material = mat;
    }
  });
  let outfit = opts.outfit ?? null;
  let backpack = opts.backpack ?? null;
  const lod = Boolean(opts.lod);
  let garmentMeshes: THREE.Mesh[] = [];
  let action: { name: KayKitAction; start: number; until: number } | null = null;
  let elapsed = 0;
  let lastT = 0;

  const rebuildGarments = (): void => {
    for (const mesh of garmentMeshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    const cape = capePieces(outfit);
    const pieces = [
      ...outfitPieces(gender, outfit, lod),
      ...backpackPieces(backpack, cape.length > 0),
      ...cape,
    ];
    if (opts.zombieKind) {
      const eyeColor = opts.zombieKind === 'chefao' ? 0xff2222 : 0xd9f99d;
      pieces.push(
        { bone: 'head', geo: ell(0.02, -0.045, 0.11, 0.1, 1, 1, 0.5), color: eyeColor },
        { bone: 'head', geo: ell(0.02, 0.045, 0.11, 0.1, 1, 1, 0.5), color: eyeColor },
      );
      if (opts.zombieKind === 'cuspidor') {
        pieces.push({ bone: 'spine', geo: ell(0.2, 0, -0.05, 0.14, 1, 1.15, 0.85), color: 0x84cc16 });
      }
      if (opts.zombieKind === 'chefao') {
        for (let i = -1; i <= 1; i++) {
          pieces.push({ bone: 'chest', geo: cone(0.045, 0.3, i * 0.16, 0.18, -0.18, -0.5), color: 0xd6d3d1 });
        }
        pieces.push({ bone: 'head', geo: torus(0.11, 0.025, 0, 0.28, 0), color: 0xfacc15 });
      }
      if (opts.zombieKind === 'tanque' || opts.zombieKind === 'chefao') {
        pieces.push({ bone: 'chest', geo: ell(0.24, 0, 0.02, 0, 1.25, 1.15, 0.8), color: 0x334155 });
      }
    }
    garmentMeshes = buildGarmentMeshes(bones, pieces, 'roupa-mochila');
  };
  rebuildGarments();

  const set = (name: string, x = 0, y = 0, z = 0): void => {
    const b = bones.get(name);
    if (b) b.rotation.set(x, y, z);
  };
  const pose = (t: number, moving: number, aiming = 0, swimming = false): void => {
    const dt = Math.max(0, Math.min(0.05, t - lastT || 0.016));
    elapsed += dt;
    lastT = t;
    for (const b of bones.values()) b.rotation.set(0, 0, 0);
    const hips = bones.get('hips');
    if (hips) hips.position.y = baseY.get('hips') ?? hips.position.y;
    const run = Math.max(0, Math.min(1, moving));
    const aim = Math.max(0, Math.min(1, aiming));
    const phase = t * (6.5 + run * 5);
    const stride = Math.sin(phase) * 0.78 * run;
    if (opts.zombieKind) {
      set('thighL', stride * 0.8); set('thighR', -stride * 0.8);
      set('shinL', Math.max(0, -Math.cos(phase)) * 0.7 * run + 0.08);
      set('shinR', Math.max(0, Math.cos(phase)) * 0.7 * run + 0.08);
      set('upperArmL', -1.45 + Math.sin(t * 3) * 0.12, 0, 0.18);
      set('upperArmR', -1.35 + Math.cos(t * 2.6) * 0.12, 0, -0.18);
      set('forearmL', -0.18); set('forearmR', -0.28);
      set('spine', 0.18); set('head', 0.12, Math.sin(t * 0.9) * 0.16);
      return;
    }
    if (swimming) {
      set('upperArmL', -2.5 + Math.sin(t * 3.4) * 0.9, 0, 0.25);
      set('upperArmR', -2.5 + Math.sin(t * 3.4 + Math.PI) * 0.9, 0, -0.25);
      set('forearmL', -0.5 + Math.cos(t * 3.4) * 0.4);
      set('forearmR', -0.5 + Math.cos(t * 3.4 + Math.PI) * 0.4);
      set('thighL', Math.sin(t * 7) * 0.45);
      set('thighR', -Math.sin(t * 7) * 0.45);
      set('shinL', 0.35 + Math.max(0, Math.cos(t * 7)) * 0.4);
      set('shinR', 0.35 + Math.max(0, -Math.cos(t * 7)) * 0.4);
      set('head', -0.35);
      return;
    }
    set('thighL', stride); set('thighR', -stride);
    set('shinL', Math.max(0, -Math.cos(phase)) * 1.05 * run + 0.03);
    set('shinR', Math.max(0, Math.cos(phase)) * 1.05 * run + 0.03);
    set('footL', -stride * 0.45); set('footR', stride * 0.45);
    if (hips) {
      hips.position.y += Math.abs(Math.sin(phase)) * 0.045 * run
        + Math.sin(t * 1.8) * 0.006 * (1 - run);
    }
    set('spine', 0.1 * run * (1 - aim) + 0.05 * aim, Math.sin(phase) * 0.08 * run);
    set('chest', 0.06 * aim, -0.14 * aim + Math.sin(t * 0.7) * 0.04 * (1 - run) * (1 - aim));
    set('head', -0.05 * aim, Math.sin(t * 0.45) * 0.12 * (1 - run) * (1 - aim));
    // duas mãos na arma: direita no gatilho, esquerda no guarda-mão
    const swingL = -stride * 0.8;
    const swingR = stride * 0.8;
    set('upperArmL', swingL * (1 - aim) - 1.18 * aim, 0, 0.34 * aim);
    set('upperArmR', swingR * (1 - aim) - 1.02 * aim, 0, -0.16 * aim);
    set('forearmL', (-0.25 - Math.max(0, stride) * 0.6 * run) * (1 - aim) - 0.5 * aim, 0, 0.3 * aim);
    set('forearmR', (-0.25 - Math.max(0, -stride) * 0.6 * run) * (1 - aim) - 0.62 * aim);
    if (action && elapsed < action.until) {
      const k = Math.sin(Math.min(1,
        (elapsed - action.start) / Math.max(0.01, action.until - action.start)) * Math.PI);
      if (action.name === 'punch') { set('upperArmR', -1.55 * k, 0, -0.1); set('forearmR', -0.15 * k); set('chest', 0, -0.3 * k); }
      if (action.name === 'shoot') set('chest', -0.09 * k, -0.14);
      if (action.name === 'reload') { set('upperArmL', -0.7, 0, 0.3); set('forearmL', -1.15 * k, 0, 0.3); set('head', 0.28 * k); }
      if (action.name === 'throw') { set('upperArmR', -2.7 * k, 0, -0.3); set('forearmR', -0.7 * (1 - k)); }
      if (action.name === 'jump') {
        set('thighL', -0.55 * k); set('thighR', 0.35 * k); set('shinL', 0.9 * k);
        set('upperArmL', -0.7 * k, 0, 0.5 * k); set('upperArmR', -0.7 * k, 0, -0.5 * k);
      }
      if (action.name === 'cheer') { set('upperArmL', 0, 0, 2.55 * k); set('upperArmR', 0, 0, -2.55 * k); }
      if (action.name === 'hit') set('spine', -0.22 * k);
      if (action.name === 'pickup') { set('spine', 0.65 * k); set('upperArmR', -0.9 * k); }
    }
  };

  return {
    group, gender, bones, pose,
    playAction(name: KayKitAction): boolean {
      if (name === 'death') return false;
      action = { name, start: elapsed, until: elapsed + (name === 'cheer' ? 1.6 : 0.55) };
      return true;
    },
    setOutfit(next: OutfitDef | null): void { outfit = next; rebuildGarments(); },
    setBackpack(next: BackpackDef | null): void { backpack = next; rebuildGarments(); },
    meshCount(): number {
      let n = 0;
      group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
      return n;
    },
  };
}
