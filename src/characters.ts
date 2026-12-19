// Personagens humanos adultos (v24): TODOS os personagens do jogo —
// herói, bots, online, treino e zumbis — usam os modelos humanos
// novos (feminina Aurora / masculino Atlas, CC0, ver
// CREDITOS-ASSETS.md). Nenhum personagem quadrado/chibi/procedural
// visível. v34: SEM skins — roupa padrão atual, capacete nível
// 1/2/3 encaixado na cabeça e mochila realista nível 1/2/3 são
// peças arredondadas presas nos ossos e fundidas por osso (vertex
// colors) para segurar draw calls/FPS com 50 jogadores.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  DEFAULT_WARDROBE, wardrobeHex,
  type BackpackDef, type OutfitDef, type WardrobeState,
} from './cosmetics.ts';
import type { KayKitAction } from './kaykit.ts';
import {
  bodyLean, clamp01, damp, drawWeights, gaitCurves, gaitFrequency,
  reloadWeights, smooth01, strideAmplitude,
  type PoseOptions,
} from './movement.ts';
export type { PoseOptions } from './movement.ts';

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
  /** roupa principal equipada; false = só a base apropriada (nunca pelado) */
  outfitEquipped?: boolean;
  wardrobe?: WardrobeState;
  backpack?: BackpackDef | null;
  lod?: boolean;
  zombieKind?: string | null;
  tint?: number;
  helmetLevel?: number; // 0 sem capacete, 1/2/3 loot equipado
  vestLevel?: number; // 0 sem colete, 1/2/3 loot equipado (v39)
}
export interface HumanFigure {
  group: THREE.Group;
  gender: Gender;
  bones: Map<string, THREE.Object3D>;
  pose(t: number, moving: number, aiming?: number, swimming?: boolean, opts?: PoseOptions): void;
  playAction(action: KayKitAction): boolean;
  setOutfit(outfit: OutfitDef | null): void;
  setOutfitEquipped(equipped: boolean): void;
  setWardrobe(wardrobe: WardrobeState): void;
  setBackpack(backpack: BackpackDef | null): void;
  setHelmet(level: number): void;
  setVest(level: number): void;
  meshCount(): number;
  /** posição local da mão (espaço do grupo) após a pose */
  handAnchor(side: 'L' | 'R'): THREE.Vector3 | null;
}

/* ---------- peças arredondadas fundidas por osso ---------- */
interface Piece {
  bone: string; geo: THREE.BufferGeometry; color: number;
  /** sombreamento por vértice (dobra/tecido): fator sobre a cor */
  shadeFn?: (x: number, y: number, z: number) => number;
}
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
  xform(new THREE.CylinderGeometry(rt, rb, h, 24), x, y, z, rx, 0, rz, 1, 1, sz);
const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0): THREE.BufferGeometry =>
  xform(new THREE.BoxGeometry(w, h, d), x, y, z, rx, 0, rz);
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

/* ---------- tecido arredondado seguindo o corpo (v38) ----------
 * A camisa era cilindro reto de raio único: sem ombro, sem peito,
 * sem cintura — daí a falta de arredondamento/naturalidade. Agora a
 * roupa é um tubo de tecido com perfil por anéis (raio X/Z e centro
 * por altura), seguindo ombros, peito, cintura e quadril, com
 * ondulação radial de dobra e sombreamento por vértice. */
interface ClothRing {
  y: number; rx: number; rz: number; cz?: number; cx?: number;
  wr?: number; // força da dobra neste anel (0..1)
  yOff?: (theta: number) => number; // borda curva (decote/barra)
}
function clothTube(rings: ClothRing[], seg = 28, wrinkle = 0.014): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  rings.forEach((ring, i) => {
    for (let j = 0; j <= seg; j++) {
      const th = (j / seg) * Math.PI * 2;
      const fold = 1 + wrinkle * (ring.wr ?? 0.5)
        * Math.sin(th * 7 + ring.y * 22) * Math.sin(th * 3 - ring.y * 9);
      pos.push(
        (ring.cx ?? 0) + Math.cos(th) * ring.rx * fold,
        ring.y + (ring.yOff ? ring.yOff(th) : 0),
        (ring.cz ?? 0) + Math.sin(th) * ring.rz * fold,
      );
      if (i > 0 && j < seg) {
        const a = (i - 1) * (seg + 1) + j;
        const b = i * (seg + 1) + j;
        idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
/** Borda de tecido (gola/barra/punho) seguindo uma elipse. */
function clothRim(rx: number, rz: number, y: number, tube = 0.009, cz = 0,
  yOff?: (theta: number) => number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let j = 0; j < 24; j++) {
    const th = (j / 24) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(th) * rx,
      y + (yOff ? yOff(th) : 0), cz + Math.sin(th) * rz));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 48, tube, 6, true);
}
/** Costura pespontada: pontinhos ao longo de um caminho. */
function stitchLine(
  add: (bone: string, geo: THREE.BufferGeometry, color: number) => void,
  bone: string, from: THREE.Vector3, to: THREE.Vector3, color: number, n = 7,
): void {
  for (let i = 0; i < n; i++) {
    const k = (i + 0.5) / n;
    const p = from.clone().lerp(to, k);
    const d = to.clone().sub(from);
    const len = Math.max(0.008, d.length() / n * 0.55);
    const geo = new THREE.CapsuleGeometry(0.0022, len, 2, 5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), d.normalize());
    geo.applyMatrix4(new THREE.Matrix4().compose(p, q, new THREE.Vector3(1, 1, 1)));
    add(bone, geo, color);
  }
}
/** Sombreamento de tecido: dobra vertical + trama fina. */
const fabricShade = (base = 0.97) => (x: number, y: number, z: number): number => {
  const th = Math.atan2(z, x);
  return base + Math.sin(th * 7 + y * 22) * 0.045
    + Math.sin(y * 160 + th * 24) * 0.012;
};
const denimShade = (x: number, y: number, z: number): number => {
  const th = Math.atan2(z, x);
  return 0.95 + Math.sin(th * 6 - y * 16) * 0.05
    + Math.sin((x + y) * 220) * 0.018 + Math.sin((z - y) * 200) * 0.014;
};

/** Corpo-base + roupa principal (v38, referência do Erick):
 *  feminina alta/magra, cabelo preso, top branco curto arredondado,
 *  shorts bege ou CALÇA longa com cinto preto e tênis detalhado;
 *  masculino no mesmo formato, camiseta arredondada com gola e
 *  mangas. A base SEMPRE veste top/regata e shorts apropriados —
 *  desequipar a roupa principal nunca deixa pelado. Sem bolhas:
 *  tecido rente ao modelo, seguindo ombro/peito/cintura/quadril. */
function outfitPieces(
  gender: Gender, _outfit: OutfitDef | null, lod: boolean, equipped = true,
  wardrobe: WardrobeState = DEFAULT_WARDROBE,
): Piece[] {
  void _outfit;
  const pieces: Piece[] = [];
  const add = (bone: string, geo: THREE.BufferGeometry, color: number,
    shadeFn?: Piece['shadeFn']): void => {
    pieces.push({ bone, geo, color, shadeFn });
  };
  const f = gender === 'f';
  const seg = lod ? 18 : 30;
  const detail = !lod;
  const pants = wardrobeHex('shorts', wardrobe.shorts);
  const pantsDark = shade(pants, 0.78);
  const pantsLight = shade(pants, 1.16);
  const shirt = wardrobeHex('shirt', wardrobe.shirt);
  const shirtDark = shade(shirt, 0.82);
  const shoe = wardrobeHex('shoes', wardrobe.shoes);
  const hairColor = wardrobeHex('hair', wardrobe.hair);
  const baseTop = f ? 0x2b2f36 : 0x3a4149;
  const baseShorts = 0x23272e;
  const longPants = equipped && wardrobe.bottom === 'calca';

  /* ----- tronco: perfil arredondado ombro→peito→cintura ----- */
  const torsoRings = (grow: number): ClothRing[] => f
    ? [
      { y: -0.175, rx: 0.142 + grow, rz: 0.112 + grow, cz: 0.012, wr: 0.25 },
      { y: -0.1, rx: 0.156 + grow, rz: 0.126 + grow, cz: 0.018, wr: 0.55 },
      { y: -0.02, rx: 0.164 + grow, rz: 0.134 + grow, cz: 0.022, wr: 0.4 },
      { y: 0.06, rx: 0.162 + grow, rz: 0.13 + grow, cz: 0.018, wr: 0.3 },
      { y: 0.125, rx: 0.144 + grow, rz: 0.108 + grow, cz: 0.01, wr: 0.2 },
      { y: 0.165, rx: 0.12 + grow, rz: 0.092 + grow, cz: 0.004, wr: 0.05,
        yOff: (th) => -0.052 * Math.max(0, Math.sin(th)) ** 1.5
          + 0.012 * Math.max(0, -Math.sin(th)) },
    ]
    : [
      { y: -0.19, rx: 0.174 + grow, rz: 0.128 + grow, cz: -0.004, wr: 0.8 },
      { y: -0.1, rx: 0.186 + grow, rz: 0.135 + grow, cz: -0.006, wr: 0.75 },
      { y: 0.0, rx: 0.192 + grow, rz: 0.139 + grow, cz: -0.008, wr: 0.5 },
      { y: 0.08, rx: 0.188 + grow, rz: 0.133 + grow, cz: -0.008, wr: 0.35 },
      { y: 0.145, rx: 0.168 + grow, rz: 0.118 + grow, cz: -0.006, wr: 0.15 },
      { y: 0.185, rx: 0.128 + grow, rz: 0.096 + grow, cz: -0.004, wr: 0.05,
        yOff: (th) => -0.03 * Math.max(0, Math.sin(th)) ** 1.5
          + 0.01 * Math.max(0, -Math.sin(th)) },
    ];
  // base apropriada (sempre presente, rente ao corpo)
  add('chest:camisa', clothTube(torsoRings(-0.007), seg), baseTop, fabricShade(0.94));
  if (!f) {
    add('spine:camisa', clothTube([
      { y: -0.17, rx: 0.172, rz: 0.12, cz: -0.004, wr: 0.8 },
      { y: -0.05, rx: 0.178, rz: 0.124, cz: -0.012, wr: 0.7 },
      { y: 0.08, rx: 0.186, rz: 0.129, cz: -0.006, wr: 0.5 },
      { y: 0.17, rx: 0.19, rz: 0.131, cz: -0.006, wr: 0.3 },
    ], seg), baseTop, fabricShade(0.94));
  }

  /* ----- quadril + pernas (bermuda ou calça) ----- */
  const hipRings = (grow: number): ClothRing[] => [
    { y: 0.135, rx: (f ? 0.166 : 0.178) + grow, rz: (f ? 0.124 : 0.13) + grow, cz: -0.002, wr: 0.15 },
    { y: 0.06, rx: (f ? 0.176 : 0.188) + grow, rz: (f ? 0.13 : 0.136) + grow, cz: -0.002, wr: 0.45 },
    { y: -0.02, rx: (f ? 0.183 : 0.195) + grow, rz: (f ? 0.136 : 0.142) + grow, cz: -0.002, wr: 0.55 },
    { y: -0.1, rx: (f ? 0.175 : 0.187) + grow, rz: (f ? 0.13 : 0.136) + grow, cz: -0.002, wr: 0.5 },
    { y: -0.165, rx: (f ? 0.156 : 0.168) + grow, rz: (f ? 0.116 : 0.122) + grow, wr: 0.3 },
    { y: -0.235, rx: (f ? 0.132 : 0.144) + grow, rz: (f ? 0.1 : 0.106) + grow, cz: 0.002, wr: 0.25 },
  ];
  const thighRings = (grow: number, hemY: number): ClothRing[] => [
    { y: 0.03, rx: (f ? 0.104 : 0.112) + grow, rz: (f ? 0.115 : 0.123) + grow, cz: 0.004, wr: 0.5 },
    { y: -0.1, rx: (f ? 0.1 : 0.108) + grow, rz: (f ? 0.111 : 0.119) + grow, cz: 0.004, wr: 0.65 },
    { y: -0.2, rx: (f ? 0.093 : 0.101) + grow, rz: (f ? 0.104 : 0.112) + grow, cz: 0.002, wr: 0.6 },
    { y: hemY, rx: (f ? 0.086 : 0.094) + grow, rz: (f ? 0.096 : 0.104) + grow, wr: 0.35 },
  ];
  add('hips:calca', clothTube(hipRings(-0.008), seg), baseShorts, denimShade);
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    add(`thigh${L}:perna`, clothTube(thighRings(-0.009, -0.2), seg), baseShorts, denimShade);
  }

  /* ----- tênis detalhado: sola, biqueira, língua, cadarço ----- */
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const bone = `foot${L}:tenis`;
    const cx = -0.02 * s;
    add(bone, ell(0.09, cx, -0.082, 0.072, 0.6, 0.25, 1.38), WHITE); // sola arredondada
    add(bone, ell(0.09, cx, -0.07, 0.072, 0.585, 0.2, 1.34), shade(shoe, 0.75)); // entressola
    add(bone, ell(0.088, cx, -0.048, 0.058, 0.57, 0.5, 1.24), shoe, fabricShade(0.96));
    add(bone, ell(0.082, cx, -0.052, 0.145, 0.56, 0.42, 0.62), shade(shoe, 1.12)); // biqueira
    add(bone, ell(0.08, cx, -0.04, -0.028, 0.55, 0.62, 0.55), shade(shoe, 0.85)); // calcanhar
    add(bone, box(0.062, 0.016, 0.11, cx, -0.008, 0.045, -0.5), shade(shoe, 0.9)); // língua
    add(bone, torus(0.042, 0.01, cx, 0.002, -0.008, Math.PI / 2, 0.82, 1.05), shade(shoe, 0.8));
    if (detail) {
      for (let i = 0; i < 4; i++) { // cadarço cruzado + ilhós
        const z = 0.018 + i * 0.028;
        const y = -0.012 - i * 0.009;
        add(bone, box(0.07, 0.007, 0.011, cx, y, z, -0.28, 0.5), WHITE);
        add(bone, box(0.07, 0.007, 0.011, cx, y + 0.004, z, -0.28, -0.5), shade(WHITE, 0.92));
        for (const e of [-1, 1] as const) {
          add(bone, cyl(0.005, 0.005, 0.006, cx + 0.037 * e, y - 0.004, z, 0, Math.PI / 2), 0x9ca3af);
        }
      }
      add(bone, box(0.006, 0.02, 0.13, cx + 0.052 * s, -0.052, 0.07), WHITE); // faixa lateral
    }
  }

  // olhos (íris plana na frente) + cabelo grátis: cor e estilo
  for (const s of [-1, 1] as const) {
    pieces.push({
      bone: 'head',
      geo: cyl(0.006, 0.006, 0.006, 0.042 * s, 0.102, 0.098, Math.PI / 2),
      color: wardrobeHex('eyes', wardrobe.eyes),
    });
  }
  const hairStyle = wardrobe.hairStyle;
  if (hairStyle === 'preso') {
    pieces.push({ bone: 'head:cabelo', geo: ell(0.052, 0, 0.19, -0.105, 1, 0.92, 1), color: hairColor });
    pieces.push({ bone: 'head:cabelo', geo: cap(0.02, f ? 0.09 : 0.05, 0, 0.09, -0.125, 0.25), color: hairColor });
  } else if (hairStyle === 'solto') {
    pieces.push({ bone: 'head:cabelo', geo: box(0.19, f ? 0.42 : 0.3, 0.045, 0, -0.02, -0.115, 0.06), color: hairColor });
    for (const s of [-1, 1] as const) {
      pieces.push({ bone: 'head:cabelo', geo: box(0.035, 0.3, 0.03, 0.1 * s, 0.02, -0.02), color: hairColor });
    }
  } else if (hairStyle === 'espetado') {
    for (let i = -2; i <= 2; i++) {
      pieces.push({ bone: 'head:cabelo', geo: cone(0.028, 0.11, i * 0.045, 0.24, -0.01, -0.15, i * 0.16), color: hairColor });
    }
  } else { // curto: calota fina rente à cabeça
    pieces.push({
      bone: 'head:cabelo',
      geo: xform(new THREE.SphereGeometry(0.104, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.45),
        0, 0.13, -0.014, 0, 0, 0, 0.92, 0.9, 1.0),
      color: hairColor,
    });
  }
  if (!equipped) return pieces;

  /* ----- roupa principal: camisa/top arredondado com detalhes ----- */
  add('chest:camisa', clothTube(torsoRings(0.004), seg), shirt, fabricShade());
  if (f) {
    // decote com viés seguindo a curva + barra canelada sob o busto
    const scoop = (th: number): number => -0.052 * Math.max(0, Math.sin(th)) ** 1.5
      + 0.012 * Math.max(0, -Math.sin(th));
    add('chest:camisa', clothRim(0.124, 0.096, 0.165, 0.0085, 0.004, scoop), shirtDark);
    add('chest:camisa', clothTube([
      { y: -0.185, rx: 0.145, rz: 0.114, cz: 0.012, wr: 0.1 },
      { y: -0.145, rx: 0.149, rz: 0.117, cz: 0.013, wr: 0.1 },
    ], seg, 0.004), shirtDark, fabricShade(0.9));
    // alças largas sobre os ombros (segmentos seguindo a curva)
    for (const s of [-1, 1] as const) {
      for (let i = 0; i < 5; i++) {
        const k = i / 4;
        const z = 0.075 - k * 0.15;
        const y = 0.132 + Math.sin(k * Math.PI) * 0.038;
        add('chest:camisa', box(0.038, 0.014, 0.045, 0.098 * s, y, z,
          (k - 0.5) * 1.5, 0.06 * s), 0x2b2f36);
      }
      if (detail) {
        stitchLine(add, 'chest:camisa',
          new THREE.Vector3(0.088 * s, 0.13, 0.082),
          new THREE.Vector3(0.088 * s, -0.1, 0.1), shirtDark, 6);
      }
    }
  } else {
    add('spine:camisa', clothTube([
      { y: -0.185, rx: 0.18, rz: 0.126, cz: -0.004, wr: 0.85 },
      { y: -0.08, rx: 0.186, rz: 0.13, cz: -0.004, wr: 0.8 },
      { y: 0.05, rx: 0.193, rz: 0.134, cz: -0.006, wr: 0.6 },
      { y: 0.175, rx: 0.197, rz: 0.136, cz: -0.006, wr: 0.35 },
    ], seg), shirt, fabricShade());
    // barra da camiseta sobre o cós, levemente aberta
    add('hips:camisa', clothTube([
      { y: 0.13, rx: 0.186, rz: 0.132, cz: -0.004, wr: 0.5 },
      { y: 0.07, rx: 0.192, rz: 0.137, cz: -0.003, wr: 0.75 },
      { y: 0.035, rx: 0.194, rz: 0.139, cz: -0.002, wr: 0.6,
        yOff: (th) => -0.012 * Math.max(0, Math.sin(th)) },
    ], seg), shirt, fabricShade());
    add('hips:camisa', clothRim(0.194, 0.139, 0.035, 0.007, -0.002,
      (th) => -0.012 * Math.max(0, Math.sin(th))), shirtDark);
    // gola careca canelada (dois anéis) seguindo o decote
    const collar = (th: number): number => -0.03 * Math.max(0, Math.sin(th)) ** 1.5
      + 0.01 * Math.max(0, -Math.sin(th));
    add('chest:camisa', clothRim(0.132, 0.1, 0.185, 0.01, -0.004, collar), shirtDark);
    add('chest:camisa', clothRim(0.136, 0.104, 0.172, 0.006, -0.004, collar), shirtDark);
    // mangas curtas arredondadas com ombro e punho
    for (const s of [-1, 1] as const) {
      const L = s < 0 ? 'L' : 'R';
      const bone = `upperArm${L}:manga`;
      add(bone, ell(0.062, 0, -0.012, 0, 1, 0.62, 1), shirt, fabricShade());
      add(bone, clothTube([
        { y: 0.015, rx: 0.062, rz: 0.062, wr: 0.3 },
        { y: -0.05, rx: 0.06, rz: 0.06, wr: 0.55 },
        { y: -0.11, rx: 0.055, rz: 0.055, wr: 0.5 },
        { y: -0.14, rx: 0.053, rz: 0.053, wr: 0.2 },
      ], seg), shirt, fabricShade());
      add(bone, clothRim(0.053, 0.053, -0.14, 0.006), shirtDark);
      if (detail) { // costura do ombro
        stitchLine(add, bone, new THREE.Vector3(0.05 * s, 0.045, 0.055),
          new THREE.Vector3(0.05 * s, 0.045, -0.055), shirtDark, 5);
      }
    }
    if (detail) { // dobras de tecido na barriga (linhas suaves)
      for (const [y, r] of [[-0.12, 0.187], [-0.04, 0.193]] as const) {
        add('spine:camisa', xform(
          new THREE.TorusGeometry(r, 0.004, 5, 24, Math.PI * 0.85),
          0, y, 0, Math.PI / 2, 0, Math.PI * 0.08, 1, 1, 0.66), shirtDark);
      }
    }
  }

  /* ----- bermuda ou calça longa com bolsos/cinto/botão/zíper ----- */
  add('hips:calca', clothTube(hipRings(0.004), seg), pants, denimShade);
  const waistRx = (f ? 0.172 : 0.184);
  const waistRz = (f ? 0.13 : 0.136);
  add('hips:calca', clothTube([ // cós
    { y: 0.145, rx: waistRx, rz: waistRz, wr: 0.08 },
    { y: 0.095, rx: waistRx + 0.004, rz: waistRz + 0.004, wr: 0.12 },
  ], seg, 0.004), pantsDark, denimShade);
  add('hips:calca', clothTube([ // cinto preto
    { y: 0.132, rx: waistRx + 0.007, rz: waistRz + 0.007, wr: 0.02 },
    { y: 0.1, rx: waistRx + 0.008, rz: waistRz + 0.008, wr: 0.02 },
  ], seg, 0.002), DARK);
  add('hips:calca', box(0.058, 0.036, 0.014, 0, 0.116, waistRz + 0.006), 0xb6bec9); // fivela
  add('hips:calca', box(0.036, 0.02, 0.016, 0, 0.116, waistRz + 0.007), DARK);
  for (const a of [0.5, 1.25, Math.PI, -1.25, -0.5]) { // passantes do cinto
    add('hips:calca', xform(new THREE.BoxGeometry(0.02, 0.062, 0.012),
      Math.sin(a) * (waistRx + 0.006), 0.116, Math.cos(a) * (waistRz + 0.006),
      0, a, 0), pantsDark);
  }
  // botão + braguilha com zíper e pesponto
  add('hips:calca', cyl(0.011, 0.011, 0.008, 0, 0.082, waistRz + 0.002, Math.PI / 2), 0xb6bec9);
  add('hips:calca', box(0.026, 0.13, 0.01, 0, 0.005, waistRz - 0.002, 0.06), pantsDark);
  add('hips:calca', box(0.007, 0.11, 0.012, 0, 0.005, waistRz + 0.002, 0.06), 0x6b7280);
  if (detail) {
    stitchLine(add, 'hips:calca', new THREE.Vector3(-0.02, 0.07, waistRz + 0.006),
      new THREE.Vector3(-0.02, -0.055, waistRz - 0.002), pantsLight, 6);
    stitchLine(add, 'hips:calca', new THREE.Vector3(0.02, 0.07, waistRz + 0.006),
      new THREE.Vector3(0.02, -0.055, waistRz - 0.002), pantsLight, 6);
  }
  for (const s of [-1, 1] as const) {
    // bolso frontal diagonal com abertura e fundo levemente marcado
    add('hips:calca', box(0.085, 0.014, 0.012, 0.118 * s, 0.045, waistRz - 0.018, 0, -0.62 * s), pantsDark);
    add('hips:calca', ell(0.055, 0.112 * s, -0.005, waistRz - 0.045, 1, 1.25, 0.42), pants, denimShade); // fundo do bolso
    // bolso traseiro com pesponto
    add('hips:calca', box(0.095, 0.105, 0.012, 0.088 * s, 0.0, -(waistRz - 0.002), -0.05), pantsDark);
    if (detail) {
      stitchLine(add, 'hips:calca',
        new THREE.Vector3(0.045 * s, 0.045, -(waistRz + 0.006)),
        new THREE.Vector3(0.13 * s, 0.045, -(waistRz - 0.014)), pantsLight, 5);
      stitchLine(add, 'hips:calca',
        new THREE.Vector3(0.045 * s, -0.045, -(waistRz + 0.004)),
        new THREE.Vector3(0.13 * s, -0.045, -(waistRz - 0.016)), pantsLight, 5);
    }
  }
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    const hemY = longPants ? -0.42 : (f ? -0.27 : -0.3);
    add(`thigh${L}:perna`, clothTube(thighRings(0.003, longPants ? -0.44 : hemY), seg),
      pants, denimShade);
    if (!longPants) { // barra da bermuda com dobra e pesponto
      const hrx = (f ? 0.089 : 0.097);
      const hrz = (f ? 0.099 : 0.107);
      add(`thigh${L}:perna`, clothTube([
        { y: hemY + 0.035, rx: hrx, rz: hrz, wr: 0.2 },
        { y: hemY, rx: hrx + 0.002, rz: hrz + 0.002, wr: 0.15 },
      ], seg, 0.005), pantsDark, denimShade);
      add(`thigh${L}:perna`, clothRim(hrx + 0.002, hrz + 0.002, hemY + 0.012, 0.004), pantsLight);
    } else {
      // canela da calça: joelho, panturrilha, tornozelo e bainha
      add(`shin${L}:canela`, clothTube([
        { y: 0.04, rx: f ? 0.074 : 0.08, rz: f ? 0.07 : 0.076, wr: 0.55 },
        { y: -0.08, rx: f ? 0.068 : 0.074, rz: f ? 0.066 : 0.072, cz: -0.012, wr: 0.7 },
        { y: -0.2, rx: f ? 0.06 : 0.066, rz: f ? 0.058 : 0.064, cz: -0.012, wr: 0.55 },
        { y: -0.33, rx: f ? 0.054 : 0.059, rz: f ? 0.052 : 0.057, wr: 0.4 },
        { y: -0.425, rx: f ? 0.056 : 0.061, rz: f ? 0.054 : 0.059, wr: 0.2 },
      ], seg), pants, denimShade);
      add(`shin${L}:canela`, clothTube([
        { y: -0.395, rx: (f ? 0.057 : 0.062), rz: (f ? 0.055 : 0.06), wr: 0.15 },
        { y: -0.43, rx: (f ? 0.058 : 0.063), rz: (f ? 0.056 : 0.061), wr: 0.1 },
      ], seg, 0.004), pantsDark, denimShade);
      add(`shin${L}:canela`, clothRim(f ? 0.058 : 0.063, f ? 0.056 : 0.061, -0.418, 0.004), pantsLight);
    }
    if (detail) {
      // costura lateral + vinco frontal (calça)
      const outer = (f ? 0.1 : 0.108) * s;
      stitchLine(add, `thigh${L}:perna`,
        new THREE.Vector3(outer, 0.0, 0),
        new THREE.Vector3(outer * 0.86, longPants ? -0.4 : hemY + 0.03, 0), pantsLight, 8);
      if (longPants) {
        stitchLine(add, `shin${L}:canela`,
          new THREE.Vector3((f ? 0.076 : 0.082) * s, 0.02, 0),
          new THREE.Vector3((f ? 0.06 : 0.065) * s, -0.4, 0), pantsLight, 8);
        add(`shin${L}:canela`, box(0.006, 0.42, 0.006, 0, -0.19, f ? 0.062 : 0.068), pantsLight);
        add(`thigh${L}:perna`, box(0.006, 0.4, 0.006, 0, -0.2, f ? 0.088 : 0.096), pantsLight);
      }
    }
  }
  return pieces;
}


/** Chapéu grátis do guarda-roupa (v39): boné, bucket, aba ou gorro
 *  arredondados seguindo o crânio e o cabelo — copa em calota com
 *  painéis/costuras, aba curva, faixa e botão. Some sob o capacete. */
function hatPieces(wardrobe: WardrobeState, lod: boolean): Piece[] {
  const style = wardrobe.hat;
  if (!style || style === 'nenhum') return [];
  const color = wardrobeHex('hatColor', wardrobe.hatColor);
  const dark = shade(color, 0.72);
  const light = shade(color, 1.16);
  const seg = lod ? 18 : 30;
  const pieces: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, c: number, shadeFn?: Piece['shadeFn']): void => {
    pieces.push({ bone: 'head:chapeu', geo, color: c, shadeFn });
  };
  const dome = (r: number, y: number, phi: number): THREE.BufferGeometry =>
    xform(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, phi),
      0, y, -0.008, 0, 0, 0, 0.94, 0.92, 1.04);
  if (style === 'bone') {
    add(dome(0.117, 0.128, Math.PI * 0.52), color, fabricShade(0.97));
    // aba curva para a frente (calota achatada inclinada)
    add(xform(new THREE.SphereGeometry(0.115, 20, 8, -Math.PI * 0.42, Math.PI * 0.84, Math.PI * 0.34, Math.PI * 0.2),
      0, 0.122, 0.028, 0.32, 0, 0, 0.92, 0.55, 1.45), dark, fabricShade(0.94));
    add(ell(0.016, 0, 0.24, -0.008, 1, 0.55, 1), dark); // botão
    for (let i = 0; i < 6; i++) { // costuras dos painéis da copa
      const a = (i / 6) * Math.PI * 2;
      add(xform(new THREE.TorusGeometry(0.112, 0.0028, 5, 18, Math.PI * 0.48),
        0, 0.128, -0.008, 0, a, 0, 0.94, 0.92, 1.04), dark);
    }
    add(clothTube([ // faixa traseira ajustável
      { y: 0.128, rx: 0.108, rz: 0.118, cz: -0.008, wr: 0.05 },
      { y: 0.1, rx: 0.11, rz: 0.12, cz: -0.008, wr: 0.05 },
    ], seg, 0.003), dark);
    add(box(0.05, 0.02, 0.01, 0, 0.112, -0.128), 0x9ca3af); // fivela
  } else if (style === 'bucket') {
    add(clothTube([ // copa levemente cônica arredondada
      { y: 0.235, rx: 0.088, rz: 0.096, cz: -0.008, wr: 0.1 },
      { y: 0.19, rx: 0.104, rz: 0.114, cz: -0.008, wr: 0.2 },
      { y: 0.145, rx: 0.112, rz: 0.122, cz: -0.008, wr: 0.25 },
    ], seg), color, fabricShade());
    add(ell(0.09, 0, 0.232, -0.008, 0.98, 0.28, 1.07), light, fabricShade());
    add(clothTube([ // faixa
      { y: 0.168, rx: 0.111, rz: 0.121, cz: -0.008, wr: 0.05 },
      { y: 0.142, rx: 0.114, rz: 0.124, cz: -0.008, wr: 0.05 },
    ], seg, 0.003), dark);
    add(clothTube([ // aba caída em volta toda
      { y: 0.142, rx: 0.114, rz: 0.124, cz: -0.008, wr: 0.3 },
      { y: 0.108, rx: 0.152, rz: 0.162, cz: -0.008, wr: 0.5 },
      { y: 0.088, rx: 0.166, rz: 0.176, cz: -0.008, wr: 0.6 },
    ], seg), color, fabricShade(0.95));
    add(clothRim(0.166, 0.176, 0.088, 0.005, -0.008), dark);
  } else if (style === 'aba') {
    add(clothTube([ // copa alta arredondada com vinco
      { y: 0.252, rx: 0.082, rz: 0.09, cz: -0.01, wr: 0.08 },
      { y: 0.21, rx: 0.1, rz: 0.109, cz: -0.01, wr: 0.18 },
      { y: 0.152, rx: 0.109, rz: 0.118, cz: -0.01, wr: 0.22 },
    ], seg), color, fabricShade());
    add(ell(0.084, 0, 0.25, -0.01, 0.98, 0.3, 1.07), light, fabricShade());
    add(box(0.012, 0.012, 0.13, 0, 0.268, -0.01), dark); // vinco do topo
    add(clothTube([ // faixa com laço lateral
      { y: 0.182, rx: 0.106, rz: 0.116, cz: -0.01, wr: 0.04 },
      { y: 0.15, rx: 0.111, rz: 0.121, cz: -0.01, wr: 0.04 },
    ], seg, 0.003), dark);
    add(ell(0.026, -0.112, 0.166, -0.01, 0.45, 0.8, 1.15), dark);
    add(clothTube([ // aba larga levemente ondulada
      { y: 0.15, rx: 0.111, rz: 0.121, cz: -0.01, wr: 0.25 },
      { y: 0.132, rx: 0.17, rz: 0.18, cz: -0.01, wr: 0.7 },
      { y: 0.122, rx: 0.205, rz: 0.215, cz: -0.01, wr: 0.9,
        yOff: (th) => Math.sin(th * 3) * 0.008 },
    ], seg), color, fabricShade(0.96));
    add(clothRim(0.205, 0.215, 0.122, 0.005, -0.01,
      (th) => Math.sin(th * 3) * 0.008), dark);
  } else { // gorro de lã canelado
    add(dome(0.118, 0.122, Math.PI * 0.56), color, fabricShade(0.96));
    add(clothTube([ // barra dobrada canelada
      { y: 0.148, rx: 0.112, rz: 0.122, cz: -0.008, wr: 0.9 },
      { y: 0.104, rx: 0.115, rz: 0.125, cz: -0.008, wr: 0.9 },
    ], seg, 0.03), dark, fabricShade(0.92));
    add(ell(0.034, 0, 0.248, -0.01, 1, 0.9, 1), light); // pompom
  }
  return pieces;
}

/** Colete de verdade rente ao torso (v39): corpo curvo seguindo
 *  peito/cintura/ombros, placas dianteira/traseira segmentadas,
 *  alças de ombro, faixa lateral, bolsos e fitas. Nv1 leve,
 *  nv2 com abdômen e bolsos, nv3 pesado com gola e ombreiras. */
function vestPieces(level: number, gender: Gender, lod: boolean): Piece[] {
  if (level < 1) return [];
  const lv = Math.min(3, Math.floor(level));
  const f = gender === 'f';
  const seg = lod ? 18 : 30;
  const base = lv === 1 ? 0x5b6b4a : lv === 2 ? 0x44513a : 0x2e3438;
  const dark = shade(base, 0.68);
  const light = shade(base, 1.32);
  const pieces: Piece[] = [];
  const add = (bone: string, geo: THREE.BufferGeometry, c: number,
    shadeFn?: Piece['shadeFn']): void => {
    pieces.push({ bone, geo, color: c, shadeFn });
  };
  // corpo do colete: tubo curvo um pouco maior que a camisa
  const chestRings: ClothRing[] = f
    ? [
      { y: -0.19, rx: 0.168, rz: 0.138, cz: 0.012, wr: 0.2 },
      { y: -0.1, rx: 0.182, rz: 0.152, cz: 0.018, wr: 0.3 },
      { y: -0.02, rx: 0.19, rz: 0.16, cz: 0.022, wr: 0.25 },
      { y: 0.06, rx: 0.188, rz: 0.156, cz: 0.018, wr: 0.2 },
      { y: 0.125, rx: 0.17, rz: 0.134, cz: 0.01, wr: 0.12 },
      { y: 0.16, rx: 0.146, rz: 0.116, cz: 0.004, wr: 0.05,
        yOff: (th) => -0.045 * Math.max(0, Math.sin(th)) ** 1.5 },
    ]
    : [
      { y: -0.2, rx: 0.2, rz: 0.154, cz: -0.004, wr: 0.35 },
      { y: -0.1, rx: 0.212, rz: 0.161, cz: -0.006, wr: 0.3 },
      { y: 0.0, rx: 0.218, rz: 0.165, cz: -0.008, wr: 0.22 },
      { y: 0.08, rx: 0.214, rz: 0.159, cz: -0.008, wr: 0.18 },
      { y: 0.145, rx: 0.194, rz: 0.144, cz: -0.006, wr: 0.1 },
      { y: 0.18, rx: 0.154, rz: 0.122, cz: -0.004, wr: 0.05,
        yOff: (th) => -0.026 * Math.max(0, Math.sin(th)) ** 1.5 },
    ];
  add('chest:colete', clothTube(chestRings, seg, 0.006), base, fabricShade(0.95));
  if (lv >= 2) { // faixa do abdômen até a cintura
    add('spine:colete', clothTube([
      { y: -0.19, rx: f ? 0.176 : 0.206, rz: f ? 0.146 : 0.152, cz: -0.004, wr: 0.3 },
      { y: -0.06, rx: f ? 0.184 : 0.214, rz: f ? 0.152 : 0.158, cz: -0.006, wr: 0.35 },
      { y: 0.08, rx: f ? 0.192 : 0.22, rz: f ? 0.158 : 0.164, cz: -0.006, wr: 0.25 },
      { y: 0.18, rx: f ? 0.194 : 0.222, rz: f ? 0.16 : 0.166, cz: -0.006, wr: 0.15 },
    ], seg, 0.006), base, fabricShade(0.94));
  }
  // placas curvas segmentadas frente/costas seguindo a elipse do torso
  const plateRows = lv === 1 ? [0.02] : lv === 2 ? [0.05, -0.09] : [0.07, -0.05, -0.16];
  for (const front of [1, -1] as const) {
    for (const y of plateRows) {
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.42;
        const rx = (f ? 0.19 : 0.218) + 0.006;
        const rz = (f ? 0.162 : 0.167) + 0.006;
        add('chest:colete',
          xform(new THREE.BoxGeometry(0.068, 0.09, 0.018),
            Math.sin(a) * rx, y, front * Math.cos(a) * rz + (f ? 0.016 : -0.006),
            front > 0 ? -0.04 : 0.04, front > 0 ? a : Math.PI - a, 0),
          i % 2 === 0 ? light : base, fabricShade(0.97));
      }
    }
    // fitas horizontais sobre as placas
    for (const y of plateRows) {
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.42;
        const rx = (f ? 0.196 : 0.224);
        const rz = (f ? 0.168 : 0.173);
        add('chest:colete',
          xform(new THREE.BoxGeometry(0.07, 0.018, 0.012),
            Math.sin(a) * rx, y + 0.028, front * Math.cos(a) * rz + (f ? 0.016 : -0.006),
            0, front > 0 ? a : Math.PI - a, 0), dark);
      }
    }
  }
  // alças de ombro acolchoadas seguindo a curva do ombro
  for (const s of [-1, 1] as const) {
    for (let i = 0; i < 5; i++) {
      const k = i / 4;
      const z = 0.1 - k * 0.2;
      const y = (f ? 0.138 : 0.168) + Math.sin(k * Math.PI) * 0.045;
      add('chest:colete', box(0.07, 0.026, 0.055, (f ? 0.105 : 0.122) * s, y, z,
        (k - 0.5) * 1.35, 0.05 * s), dark, fabricShade(0.94));
    }
    add('chest:colete', box(0.05, 0.04, 0.018, (f ? 0.105 : 0.122) * s,
      f ? 0.1 : 0.13, 0.118, -0.25), 0x9ca3af); // fivela da alça
    // faixa lateral de ajuste com fivela
    add('chest:colete', box(0.016, 0.07, 0.16, (f ? 0.19 : 0.22) * s, -0.12, 0), dark);
    add('chest:colete', box(0.02, 0.045, 0.06, (f ? 0.198 : 0.228) * s, -0.12, 0.03), 0x9ca3af);
    if (lv >= 3) { // ombreira arredondada
      add('chest:colete', ell(0.068, (f ? 0.158 : 0.176) * s, f ? 0.145 : 0.175, 0,
        1, 0.55, 1.25), base, fabricShade(0.96));
    }
  }
  if (lv >= 2) { // bolsos dianteiros com tampa e fecho
    for (const s of [-1, 1] as const) {
      const x = (f ? 0.082 : 0.095) * s;
      const z = f ? 0.162 : 0.166;
      add('spine:colete', box(0.11, 0.13, 0.045, x, -0.1, z, -0.05, 0.18 * s), light, fabricShade());
      add('spine:colete', box(0.115, 0.04, 0.05, x, -0.028, z + 0.002, -0.12, 0.18 * s), dark);
      add('spine:colete', box(0.03, 0.035, 0.014, x, -0.062, z + 0.028), 0x9ca3af);
    }
    add('spine:colete', box(0.035, 0.24, 0.016, 0, -0.08, f ? 0.158 : 0.162), dark); // zíper central
  }
  if (lv >= 3) { // gola protetora + aba inferior
    add('chest:colete', clothTube([
      { y: 0.155, rx: f ? 0.128 : 0.142, rz: f ? 0.104 : 0.114, cz: -0.002, wr: 0.06 },
      { y: 0.205, rx: f ? 0.118 : 0.132, rz: f ? 0.096 : 0.106, cz: -0.002, wr: 0.06,
        yOff: (th) => -0.035 * Math.max(0, Math.sin(th)) ** 1.5 },
    ], seg, 0.004), dark, fabricShade(0.93));
    add('hips:colete', box(0.15, 0.13, 0.03, 0, 0.02, f ? 0.145 : 0.152, 0.18), base, fabricShade());
  }
  return pieces;
}

/**
 * Capacete de verdade encaixado na cabeça (feminina/masculino):
 * casco arredondado seguindo o crânio, aba, proteção lateral/traseira
 * conforme o nível e fita no queixo. Nv1 leve, nv2 militar, nv3 pesado
 * com viseira e proteção de bochecha. Sem fantasia.
 */
function helmetPieces(level: number, lod = false): Piece[] {
  if (level < 1) return []; // sem loot = cabeça limpa, cabelo natural
  const lv = Math.min(3, Math.floor(level));
  const shell = lv === 1 ? 0x6b7c5e : lv === 2 ? 0x4b5d3a : 0x2f353b;
  const trim = lv === 3 ? 0x111827 : 0x39442e;
  const seg = lod ? 18 : 30;
  const pieces: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, color: number,
    shadeFn?: Piece['shadeFn']): void => {
    pieces.push({ bone: 'head:capacete', geo, color, shadeFn });
  };
  const r = lv === 3 ? 0.136 : lv === 2 ? 0.132 : 0.128;
  // casco em calota seguindo o crânio (mais longo atrás, testa baixa)
  add(xform(new THREE.SphereGeometry(r, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.54),
    0, 0.124, -0.01, 0.05, 0, 0, 0.93, 0.95, 1.06), shell, fabricShade(0.98));
  // saia do casco rente à cabeça, descendo atrás e nas laterais
  add(clothTube([
    { y: 0.15, rx: r * 0.94, rz: r * 1.05, cz: -0.01, wr: 0.04 },
    { y: 0.105, rx: r * 0.96, rz: r * 1.08, cz: -0.012, wr: 0.04,
      yOff: (th) => -0.028 * Math.max(0, -Math.sin(th)) - 0.012 * Math.abs(Math.cos(th)) },
  ], seg, 0.003), shell, fabricShade(0.96));
  add(clothRim(r * 0.96, r * 1.08, 0.105, 0.009, -0.012,
    (th) => -0.028 * Math.max(0, -Math.sin(th)) - 0.012 * Math.abs(Math.cos(th))), trim);
  // aba frontal curva curta
  add(xform(new THREE.SphereGeometry(r * 0.98, 20, 8, -Math.PI * 0.4, Math.PI * 0.8, Math.PI * 0.36, Math.PI * 0.16),
    0, 0.118, 0.012, 0.3, 0, 0, 0.94, 0.5, 1.35), shell, fabricShade(0.95));
  // nervura central + respiros laterais
  add(box(0.028, 0.016, 0.17, 0, 0.124 + r * 0.93, -0.012, 0.05), trim);
  for (const s of [-1, 1] as const) {
    for (let i = 0; i < 3; i++) {
      add(box(0.01, 0.008, 0.032, (r * 0.9) * s, 0.19 - i * 0.022, 0.045 - i * 0.045, 0, 0.2 * s), trim);
    }
    // trilho lateral + proteção de orelha arredondada
    add(box(0.016, 0.026, 0.13, (r * 0.97) * s, 0.132, -0.01), trim);
    if (lv >= 2) {
      add(ell(0.052, (r * 0.94) * s, 0.062, -0.008, 0.32, 1.05, 1.15), shell, fabricShade(0.96));
    }
    if (lv >= 3) { // proteção de bochecha curva
      add(ell(0.05, (r * 0.88) * s, -0.005, 0.042, 0.3, 1.0, 0.95), trim, fabricShade(0.95));
    }
    // fita do queixo com fivela
    add(cap(0.008, 0.1, 0.092 * s, 0.012, 0.028, 0.14, 0.12 * s), DARK);
    add(box(0.02, 0.026, 0.012, 0.1 * s, 0.062, 0.032), 0x9ca3af);
  }
  add(box(0.072, 0.016, 0.034, 0, -0.042, 0.072, 0.15), DARK); // queixeira
  if (lv >= 2) { // proteção de nuca curva + suporte frontal
    add(clothTube([
      { y: 0.1, rx: r * 0.9, rz: r * 1.02, cz: -0.016, wr: 0.03 },
      { y: 0.035, rx: r * 0.86, rz: r * 0.98, cz: -0.02, wr: 0.03,
        yOff: (th) => 0.075 * Math.max(0, Math.sin(th)) },
    ], seg, 0.003), shell, fabricShade(0.94));
    add(box(0.05, 0.035, 0.03, 0, 0.185, r * 1.02, -0.15), trim);
  }
  if (lv >= 3) {
    // viseira RETA e fina levantada (não bolha no rosto) + dobradiças
    add(box(0.16, 0.04, 0.01, 0, 0.19, 0.118, -0.3), 0x0b1220);
    add(box(0.18, 0.016, 0.026, 0, 0.218, 0.102, -0.3), trim);
    for (const s of [-1, 1] as const) {
      add(cyl(0.014, 0.014, 0.02, 0.098 * s, 0.158, 0.1, 0, Math.PI / 2), trim);
    }
  }
  return pieces;
}

/** Mochila realista nível 1/2/3: pequena/média/grande, corpo com
 *  tampa, bolso frontal e laterais, zíper, fechos/fivelas, alças
 *  acolchoadas no peito e alça de mão. Sem fantasia. */
function backpackPieces(backpack: BackpackDef | null): Piece[] {
  if (!backpack) return []; // modelo limpo no lobby/sem mochila equipada
  const bp = backpack;
  const lv = bp.level;
  const w = lv === 3 ? 0.2 : lv === 2 ? 0.175 : 0.15;
  const h = lv === 3 ? 0.3 : lv === 2 ? 0.25 : 0.2;
  const d = lv === 3 ? 0.14 : lv === 2 ? 0.12 : 0.1;
  const z = -0.17 - d;
  const pieces: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone: 'chest', geo, color });
  };
  const dark = shade(bp.color, 0.72);
  const light = shade(bp.color, 1.18);
  add(box(w * 2, h * 2, d * 2, 0, -0.03, z), bp.color);
  add(box(w * 1.86, 0.09, d * 1.9, 0, h - 0.055, z), light);
  add(box(w * 1.35, h * 0.95, 0.035, 0, -h * 0.42, z - d - 0.018), dark);
  add(box(w * 1.5, 0.018, 0.012, 0, h * 0.18, z - d - 0.012), bp.accent);
  add(box(w * 1.9, 0.055, d * 1.92, 0, -h - 0.005, z), dark);
  add(torus(0.045, 0.011, 0, h + 0.035, z, 0), bp.accent);
  for (const side of [-1, 1] as const) {
    add(box(0.055, h * 0.9, d * 1.25, (w + 0.028) * side, -h * 0.42, z), dark);
    add(box(0.028, h * 1.45, 0.014, w * 0.55 * side, -0.02, z - d - 0.012), bp.accent);
    add(box(0.045, 0.035, 0.016, w * 0.55 * side, h * 0.32, z - d - 0.02), 0x9ca3af);
    add(cap(0.026, 0.22, 0.135 * side, 0.055, 0.085, 0.55, 0.26 * side), dark);
    add(box(0.04, 0.03, 0.014, 0.145 * side, -0.075, 0.125), 0x9ca3af);
  }
  if (lv >= 2) add(box(w * 1.05, 0.1, 0.03, 0, h * 0.42, z - d - 0.015), light);
  if (lv >= 3) {
    add(box(0.03, h * 1.5, 0.014, 0, -0.02, z - d - 0.014), bp.accent);
    add(box(0.05, 0.04, 0.018, 0, -h * 0.55, z - d - 0.022), 0x9ca3af);
  }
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
      const pos = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        const f = piece.shadeFn
          ? Math.max(0.5, Math.min(1.3, piece.shadeFn(pos.getX(i), pos.getY(i), pos.getZ(i))))
          : 1;
        colors[i * 3] = color.r * f; colors[i * 3 + 1] = color.g * f; colors[i * 3 + 2] = color.b * f;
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
  const basePos = new Map<string, THREE.Vector3>();
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      // v37 CAUSA da arma na mão esquerda: o rig .glb encara +Z, mas
      // nomeia o lado +X de "R" e o -X de "L". Encarando +Z, a
      // direita anatômica é -X e a esquerda é +X — os nomes vinham
      // espelhados, então handAnchor('R') era a mão ESQUERDA do
      // personagem. Aqui os nomes são corrigidos para o lado real.
      const anatomical = obj.name.endsWith('L')
        ? `${obj.name.slice(0, -1)}R`
        : obj.name.endsWith('R') ? `${obj.name.slice(0, -1)}L` : obj.name;
      bones.set(anatomical, obj);
      baseY.set(anatomical, obj.position.y);
      basePos.set(anatomical, obj.position.clone());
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
  let outfitEquipped = opts.outfitEquipped ?? true;
  let wardrobe: WardrobeState = opts.wardrobe ?? DEFAULT_WARDROBE;
  let backpack = opts.backpack ?? null;
  let helmetLevel = opts.helmetLevel ?? 0;
  let vestLevel = opts.vestLevel ?? 0;
  const lod = Boolean(opts.lod);
  let garmentMeshes: THREE.Mesh[] = [];
  let action: { name: KayKitAction; start: number; until: number } | null = null;
  let elapsed = 0;
  let lastT = 0;
  // v35: estado contínuo da animação (sem salto entre poses/velocidades)
  let gaitPhase = Math.random() * Math.PI * 2;
  let swimPhase = Math.random() * Math.PI * 2;
  let smoothMoving = 0;
  let smoothAim = 0;
  let smoothCrouch = 0;
  let smoothProne = 0;
  let smoothSwim = 0;
  let smoothAir = 0;
  let smoothCarry = 0;
  let smoothPitch = 0;
  let hairSwayX = 0;
  let hairSwayZ = 0;
  let hairVelX = 0;
  let hairVelZ = 0;
  // v63: estado contínuo extra — direção do corpo, arranque/freada e
  // tranco do tiro com mola própria (nada de pose pulando por frame).
  let smoothStrafe = 0;
  let smoothForward = 1;
  let prevSpeed = 0;
  let accelLean = 0;
  let kickSpring = 0;
  let kickVel = 0;
  // scratch do IK: antes cada pose alocava dezenas de Vector3/
  // Quaternion por personagem — com 50 bots isso vira GC e travada.
  const ikTarget = new THREE.Vector3();
  const ikJointPos = new THREE.Vector3();
  const ikHandPos = new THREE.Vector3();
  const ikToHand = new THREE.Vector3();
  const ikToTarget = new THREE.Vector3();
  const ikQ = new THREE.Quaternion();
  const ikPartial = new THREE.Quaternion();
  const ikWorldQ = new THREE.Quaternion();
  const ikParentQ = new THREE.Quaternion();
  const gripTarget = new THREE.Vector3();
  const supportTarget = new THREE.Vector3();

  const rebuildGarments = (): void => {
    root.traverse((obj) => {
      const mesh = obj as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh && !opts.zombieKind) {
        (mesh.material as THREE.MeshStandardMaterial).color
          .setHex(wardrobeHex('skin', wardrobe.skin));
      }
    });
    for (const mesh of garmentMeshes) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
    }
    const pieces = [
      ...outfitPieces(gender, outfit, lod, outfitEquipped, wardrobe),
      ...backpackPieces(backpack),
      ...(helmetLevel > 0 ? [] : hatPieces(wardrobe, lod)),
      ...helmetPieces(helmetLevel, lod),
      ...vestPieces(opts.zombieKind ? 0 : vestLevel, gender, lod),
    ];
    if (opts.zombieKind) {
      const eyeColor = opts.zombieKind === 'chefao' ? 0xff2222 : 0xd9f99d;
      pieces.push(
        { bone: 'head', geo: ell(0.02, -0.045, 0.11, 0.1, 1, 1, 0.5), color: eyeColor },
        { bone: 'head', geo: ell(0.02, 0.045, 0.11, 0.1, 1, 1, 0.5), color: eyeColor },
      );
      if (opts.zombieKind === 'cuspidor') {
        pieces.push({ bone: 'spine', geo: box(0.3, 0.36, 0.16, 0, -0.05, 0.13), color: 0x84cc16 });
      }
      if (opts.zombieKind === 'chefao') {
        for (let i = -1; i <= 1; i++) {
          pieces.push({ bone: 'chest', geo: cone(0.045, 0.3, i * 0.16, 0.18, -0.18, -0.5), color: 0xd6d3d1 });
        }
        pieces.push({ bone: 'head', geo: torus(0.11, 0.025, 0, 0.28, 0), color: 0xfacc15 });
      }
      if (opts.zombieKind === 'tanque' || opts.zombieKind === 'chefao') {
        pieces.push({ bone: 'chest', geo: box(0.42, 0.44, 0.3, 0, 0.0, 0), color: 0x334155 });
      }
    }
    garmentMeshes = buildGarmentMeshes(bones, pieces, 'roupa-mochila');
  };
  rebuildGarments();

  const set = (name: string, x = 0, y = 0, z = 0): void => {
    const b = bones.get(name);
    if (b) b.rotation.set(x, y, z);
  };
  const isZombie = Boolean(opts.zombieKind);
  const pose = (
    t: number, moving: number, aiming = 0, swimming = false, opts: PoseOptions = {},
  ): void => {
    const dt = Math.max(0, Math.min(0.05, t - lastT || 0.016));
    elapsed += dt;
    lastT = t;
    for (const [name, b] of bones) {
      b.rotation.set(0, 0, 0);
      const base = basePos.get(name);
      if (base) b.position.copy(base);
    }
    const hips = bones.get('hips');
    const stance = opts.stance ?? 'stand';
    const speedMps = Math.max(0, opts.speedMps ?? moving * 7);
    const targetMoving = clamp01(Math.max(moving, speedMps / 10.5));
    smoothMoving = damp(smoothMoving, targetMoving, targetMoving > smoothMoving ? 11 : 8, dt);
    smoothAim = damp(smoothAim, clamp01(aiming), aiming > smoothAim ? 16 : 10, dt);
    smoothCrouch = damp(smoothCrouch,
      clamp01(opts.crouchBlend ?? (stance === 'crouch' ? 1 : 0)), 10, dt);
    smoothProne = damp(smoothProne,
      clamp01(opts.proneBlend ?? (stance === 'prone' ? 1 : 0)), 8, dt);
    smoothSwim = damp(smoothSwim, swimming ? 1 : 0, 7, dt);
    smoothAir = damp(smoothAir, opts.airborne ? 1 : 0, opts.airborne ? 12 : 16, dt);
    const run = smoothMoving;
    const aim = smoothAim;
    const crouch = smooth01(smoothCrouch) * (1 - smooth01(smoothProne));
    const prone = smooth01(smoothProne);
    const swim = smooth01(smoothSwim);
    const air = smooth01(smoothAir);
    const landing = clamp01(opts.landing ?? 0);
    const pitch = Math.max(-1.15, Math.min(1.15, opts.pitch ?? 0));
    const strafe = Math.max(-1, Math.min(1, opts.strafe ?? 0));
    smoothStrafe = damp(smoothStrafe, opts.velocityStrafe ?? strafe, 9, dt);
    smoothForward = damp(smoothForward, opts.velocityForward ?? 1, 7, dt);
    const accel = dt > 0 ? Math.max(-14, Math.min(14, (speedMps - prevSpeed) / dt)) : 0;
    prevSpeed = speedMps;
    accelLean = damp(accelLean, Math.max(-0.16, Math.min(0.2, accel * 0.018)), 7, dt);
    // tranco do tiro: mola amortecida no ombro (sobe rápido, volta suave)
    const kickTarget = clamp01(opts.kick ?? 0);
    kickVel += ((kickTarget - kickSpring) * 260 - kickVel * 22) * dt;
    kickSpring = Math.max(-0.25, Math.min(1.25, kickSpring + kickVel * dt));
    const kick = Math.max(0, kickSpring);
    const lean = bodyLean(opts.turnRate ?? 0, smoothStrafe, run);
    // A passada avança pela velocidade real (v63: cadência/amplitude
    // fecham com o ciclo — sem patinar). Andando para trás a fase
    // inverte; virando parado, os pés fazem o shuffle da virada.
    const turnShuffle = Math.min(1, Math.abs(opts.turnRate ?? 0) / 3.2) * (1 - run);
    const phaseDir = smoothForward < -0.25 ? -1 : 1;
    gaitPhase += dt * (
      gaitFrequency(speedMps, stance) * clamp01(speedMps / 0.45) * phaseDir
      + turnShuffle * 5.2 * Math.sign(opts.turnRate ?? 1));
    const phase = gaitPhase;
    const strideAmp = strideAmplitude(speedMps, stance)
      * Math.max(run, turnShuffle * 0.55);
    const stride = Math.sin(phase) * strideAmp;
    const counterStride = Math.sin(phase + Math.PI) * strideAmp;
    const legL = gaitCurves(phase, strideAmp);
    const legR = gaitCurves(phase + Math.PI, strideAmp);
    if (isZombie) {
      set('thighL', stride * 0.8); set('thighR', counterStride * 0.8);
      set('shinL', Math.max(0, -Math.cos(phase)) * 0.7 * run + 0.08);
      set('shinR', Math.max(0, Math.cos(phase)) * 0.7 * run + 0.08);
      set('upperArmL', -1.45 + Math.sin(elapsed * 3) * 0.12, 0, 0.18);
      set('upperArmR', -1.35 + Math.cos(elapsed * 2.6) * 0.12, 0, -0.18);
      set('forearmL', -0.18); set('forearmR', -0.28);
      set('spine', 0.18); set('head', 0.12, Math.sin(elapsed * 0.9) * 0.16);
      return;
    }
    if (swim > 0.01) {
      // v60 nado realista: Crawl na superfície, braçada com recuperação de cotovelo,
      // rolamento do tronco sincronizado, cabeça vira p/ respirar no
      // lado da braçada, pernada alternada na superfície e ondulação
      // de golfinho (pernas juntas) mergulhado. Parado = deslize com
      // braços à frente, sem remar no vazio.
      const swimSpeed = Math.max(0, opts.swimSpeed ?? speedMps);
      const effort = clamp01(swimSpeed / 4.2);
      swimPhase += dt * (1.1 + effort * 3.4);
      const sp = swimPhase;
      const under = opts.underwater ? 1 : 0;
      const strokeL = Math.sin(sp);
      const strokeR = Math.sin(sp + Math.PI);
      const glide = 1 - effort;
      set('upperArmL', (-2.5 + strokeL * (0.55 + effort * 0.75)) * swim, 0,
        (0.24 + Math.cos(sp) * 0.22 * effort) * swim);
      set('upperArmR', (-2.5 + strokeR * (0.55 + effort * 0.75)) * swim, 0,
        (-0.24 - Math.cos(sp + Math.PI) * 0.22 * effort) * swim);
      // cotovelo dobra na recuperação (mão fora da água) e estica na puxada
      set('forearmL', (-0.25 - Math.max(0, Math.cos(sp)) * (0.55 + effort * 0.5)
        - glide * 0.1) * swim, 0, 0.1 * swim);
      set('forearmR', (-0.25 - Math.max(0, Math.cos(sp + Math.PI)) * (0.55 + effort * 0.5)
        - glide * 0.1) * swim, 0, -0.1 * swim);
      set('handL', -0.3 * swim); set('handR', -0.3 * swim);
      const flutter = Math.sin(sp * 2.2);
      const dolphin = Math.sin(sp * 1.6);
      const legL = under ? dolphin * 0.42 : flutter * (0.18 + effort * 0.34);
      const legR = under ? dolphin * 0.42 : -flutter * (0.18 + effort * 0.34);
      set('thighL', legL * swim);
      set('thighR', legR * swim);
      set('shinL', (0.22 + Math.max(0, under ? Math.cos(sp * 1.6) : Math.cos(sp * 2.2))
        * (0.3 + effort * 0.3)) * swim);
      set('shinR', (0.22 + Math.max(0, under ? Math.cos(sp * 1.6) : -Math.cos(sp * 2.2))
        * (0.3 + effort * 0.3)) * swim);
      set('footL', 0.62 * swim); set('footR', 0.62 * swim);
      const roll = Math.sin(sp) * (0.1 + effort * 0.2);
      set('spine', (-0.06 + Math.sin(sp * 2) * 0.03 * effort) * swim,
        Math.sin(sp) * 0.08 * swim, roll * swim);
      set('chest', -0.04 * swim, Math.sin(sp + 0.5) * 0.07 * swim, roll * 0.8 * swim);
      // respiração: cabeça vira p/ o lado quando o braço daquele lado recupera
      const breatheSide = under ? 0 : Math.max(0, Math.sin(sp)) * effort;
      set('neck', (-0.3 - under * 0.1 + breatheSide * 0.12) * swim,
        breatheSide * 0.55 * swim);
      set('head', (-0.32 - under * 0.08 + breatheSide * 0.1) * swim,
        breatheSide * 0.45 * swim);
      if (hips) {
        hips.position.y += Math.sin(sp * 2) * 0.022 * effort * swim;
        hips.rotation.z = roll * 0.55 * swim;
      }
      if (swim > 0.98) return;
    }
    const groundPose = (1 - swim) * (1 - air);
    // Pernas: joelho dobra na fase de balanço, pé acompanha o solo.
    // Agachado flexiona quadril/joelho sem escalar/deformar o corpo.
    // Deitado rasteja alternando braço e perna opostos.
    const crouchHip = -0.92 * crouch;
    const crouchKnee = 1.3 * crouch;
    const proneCrawl = prone * run;
    const vy = opts.verticalVelocity ?? 0;
    const rising = clamp01(vy / 6);
    const falling = clamp01(-vy / 11);
    // lateral: perna do lado do passo abre, a outra fecha sem cruzar
    const sideStep = smoothStrafe * run * groundPose;
    set('thighL',
      (legL.thigh * (1 - crouch * 0.35) + crouchHip
        + prone * (-0.18 + Math.sin(phase) * 0.34 * run)
        + landing * -0.52) * groundPose
      + air * (-0.78 * rising - 0.18 * falling - 0.12),
      0, (-0.16 * sideStep - 0.05 * crouch) * groundPose);
    set('thighR',
      (legR.thigh * (1 - crouch * 0.35) + crouchHip
        + prone * (0.12 + Math.sin(phase + Math.PI) * 0.34 * run)
        + landing * -0.42) * groundPose
      + air * (0.34 * rising + 0.46 * falling + 0.08),
      0, (-0.16 * sideStep + 0.05 * crouch) * groundPose);
    set('shinL',
      (legL.knee * run + 0.04 + crouchKnee
        + prone * (0.42 + Math.max(0, Math.cos(phase)) * 0.5 * run)
        + landing * 0.9) * groundPose + air * (1.05 * rising + 0.55 * falling + 0.35));
    set('shinR',
      (legR.knee * run + 0.04 + crouchKnee
        + prone * (0.42 + Math.max(0, -Math.cos(phase)) * 0.5 * run)
        + landing * 0.8) * groundPose + air * (0.5 * rising + 0.95 * falling + 0.3));
    set('footL',
      (legL.ankle * run - crouch * 0.4 - prone * 0.52 - landing * 0.28) * groundPose
      + air * (0.3 * rising + 0.48 * falling));
    set('footR',
      (legR.ankle * run - crouch * 0.4 - prone * 0.52 - landing * 0.24) * groundPose
      + air * (0.42 * rising + 0.34 * falling));
    if (hips) {
      // quadril desce no apoio duplo e sobe na passagem: dois tempos
      // por ciclo, sincronizado com o contato dos pés (sem flutuar)
      const bob = (-Math.abs(Math.cos(phase)) * (0.018 + speedMps * 0.004)
        + Math.abs(Math.sin(phase)) * 0.012) * run;
      const idleShift = Math.sin(elapsed * 0.42) * 0.018 * (1 - run) * (1 - aim);
      hips.position.y += (bob - crouch * 0.34 - prone * 0.05 - landing * 0.19
        + Math.sin(elapsed * 1.8) * 0.006 * (1 - run)) * groundPose;
      // balanço lateral do quadril acompanhando o apoio
      hips.position.x += (Math.sin(phase) * 0.032 * run + idleShift
        + smoothStrafe * 0.02 * run) * groundPose;
      hips.position.z += (crouch * -0.1 + prone * 0.05
        + accelLean * 0.12 * run) * groundPose;
      hips.rotation.z = (Math.sin(phase) * 0.08 * run + lean.roll * 0.45
        + idleShift * 0.7) * groundPose;
      hips.rotation.y = Math.sin(phase) * 0.12 * run * groundPose;
    }
    // Tronco/cabeça: corrida, arranque/freada, virada, postura, mira
    // (ombro contraroda o quadril: spine yaw oposto ao hips)
    // e tranco do tiro no ombro. Mirando, o peito gira p/ a arma e a
    // cabeça compensa olhando pela mira (pose de atirador, não robô).
    const adsK = opts.ads ? aim : aim * 0.55;
    set('spine',
      (lean.pitch * run + accelLean + crouch * 0.3 + prone * -0.14
        + landing * 0.3 + pitch * 0.14 * aim - kick * 0.045) * groundPose
      + air * (0.16 * rising + 0.05 * falling),
      Math.sin(phase) * -0.1 * run * groundPose,
      lean.roll * groundPose);
    set('chest',
      (0.05 * aim + crouch * 0.18 + prone * -0.24 + landing * 0.18
        + pitch * 0.26 * aim - kick * 0.07) * groundPose + air * 0.08,
      (-0.2 * adsK + Math.sin(phase + 0.4) * 0.065 * run * (1 - aim * 0.7)
        + Math.sin(elapsed * 0.7) * 0.035 * (1 - run) * (1 - aim)) * groundPose,
      (lean.roll * 0.72 - kick * 0.03) * groundPose);
    set('neck',
      (-crouch * 0.26 + prone * -0.42 - landing * 0.1 + pitch * 0.22 * aim
        - kick * 0.03) * groundPose,
      (0.1 * adsK + Math.sin(elapsed * 0.45) * 0.08 * (1 - run) * (1 - aim)) * groundPose);
    set('head',
      (-0.05 * aim - crouch * 0.14 + prone * -0.38 + pitch * 0.32 * aim
        - kick * 0.05) * groundPose,
      (0.12 * adsK + Math.sin(elapsed * 0.45) * 0.12 * (1 - run) * (1 - aim)) * groundPose,
      -kick * 0.02 * groundPose);
    // respiração idle + coque balançando com atraso (mola leve):
    // nada duro/robô, cabelo preso acompanha corrida e virada.
    const chestBone = bones.get('chest');
    if (chestBone) {
      const breathK = 1 + Math.sin(elapsed * 1.65) * 0.016 * (1 - run * 0.6);
      chestBone.scale.set(breathK, 1, breathK);
    }
    const hairTargetX = Math.sin(phase * 2) * 0.09 * run + landing * 0.22
      + Math.sin(elapsed * 1.65) * 0.012 * (1 - run);
    const hairTargetZ = Math.sin(phase) * 0.07 * run
      - Math.max(-0.5, Math.min(0.5, (opts.turnRate ?? 0) * 0.06));
    hairVelX += ((hairTargetX - hairSwayX) * 42 - hairVelX * 7.5) * dt;
    hairVelZ += ((hairTargetZ - hairSwayZ) * 42 - hairVelZ * 7.5) * dt;
    hairSwayX += hairVelX * dt;
    hairSwayZ += hairVelZ * dt;
    for (const mesh of garmentMeshes) {
      if (mesh.name === 'cabelo') mesh.rotation.set(hairSwayX, 0, hairSwayZ);
    }
    // v37: arma na mão DIREITA de verdade (gatilho/coronha no ombro
    // direito, x<0 encarando +Z) e esquerda no apoio, via IK de dois
    // ossos — ângulo fixo deixava a esquerda longe do apoio e a arma
    // parecia na mão errada. Sem arma (lobby/idle) os braços ficam
    // relaxados e balançam ao andar, como gente de verdade.
    const reload = opts.reload ?? -1;
    const rw = reload >= 0 ? reloadWeights(reload) : null;
    const reloadK = rw ? rw.tilt : 0;
    const dw = (opts.draw ?? -1) >= 0 ? drawWeights(opts.draw ?? 1) : null;
    const recoil = clamp01(opts.recoil ?? 0);
    const holding = opts.holdingWeapon ?? true;
    // carregando: arma no ombro mirando, baixa correndo, sobe no saque
    const carryTarget = holding
      ? Math.max(aim, (0.78 - run * 0.2) * (dw ? 0.35 + dw.raise * 0.65 : 1)) : 0;
    smoothCarry = damp(smoothCarry, carryTarget, dw ? 14 : 9, dt);
    smoothPitch = damp(smoothPitch, pitch, 14, dt);
    const carry = smooth01(smoothCarry);
    const reach = Math.max(0, Math.min(0.45, opts.weaponReach ?? 0.28));
    const armPitch = smoothPitch * (0.35 + aim * 0.55);
    const swingL = counterStride * 0.62;
    const swingR = stride * 0.62;
    const crawlL = Math.sin(phase + Math.PI) * 0.55 * proneCrawl;
    const crawlR = Math.sin(phase) * 0.55 * proneCrawl;
    const breathe = Math.sin(elapsed * 1.65) * (1 - run) * (1 - aim);
    // pose-base dos braços (cotovelos para baixo/fora); o IK refina.
    // Recarregando, o braço esquerdo desce de verdade (não só gira).
    set('upperArmL',
      ((swingL * (1 - carry) + (-1.05 + armPitch) * carry
        + prone * -0.5 + crawlL + (rw ? rw.handDrop * 0.55 : 0)) * groundPose)
      + air * (-0.95 * rising - 0.55 * falling),
      0,
      ((-0.38 * (1 - carry) - 0.62 * carry - prone * 0.12
        + (rw ? rw.handDrop * 0.42 : 0)) * groundPose) - air * 0.55);
    set('upperArmR',
      ((swingR * (1 - carry) + (-0.42 + armPitch) * carry
        + prone * -0.45 + crawlR + recoil * 0.08 + kick * 0.1) * groundPose)
      + air * (-0.82 * rising - 0.45 * falling),
      0,
      ((0.38 * (1 - carry) + 0.34 * carry + prone * 0.12) * groundPose)
      + air * 0.55);
    set('forearmL',
      ((-0.22 - Math.max(0, counterStride) * 0.45 * run) * (1 - carry)
        + (-0.55 + smoothPitch * 0.1) * carry
        - prone * 0.45 + (rw ? rw.magOut * 0.5 - rw.charge * 0.7 : 0)) * groundPose
      + air * -0.35,
      0,
      (0.1 * (1 - carry) - 0.08 * carry + (rw ? rw.handDrop * 0.3 : 0)) * groundPose);
    set('forearmR',
      ((-0.22 - Math.max(0, stride) * 0.45 * run) * (1 - carry)
        + (-1.35 + smoothPitch * 0.08) * carry
        - prone * 0.4 + recoil * 0.12 + kick * 0.14) * groundPose + air * -0.28,
      0,
      (-0.1 * (1 - carry) + 0.3 * carry) * groundPose);
    set('handL', (-0.14 * carry - (rw ? rw.magIn * 0.35 : 0)) * groundPose,
      0, -0.08 * carry * groundPose);
    set('handR', (-0.18 * carry + recoil * 0.16 + kick * 0.1) * groundPose,
      0, 0.05 * carry * groundPose);
    if (holding && carry > 0.03 && swim < 0.5) {
      // alvos das mãos no espaço do grupo (frente = +Z, direita = -X).
      // Punho acompanha passada/respiração sem tremer; saque nasce
      // baixo e atrás; tranco empurra o punho p/ o ombro.
      const bobY = Math.sin(phase * 2) * 0.012 * run * (1 - aim * 0.6);
      const drawDrop = dw ? (1 - dw.raise) : 0;
      const gripY = (1.24 + aim * 0.13 - crouch * 0.34 - prone * 0.62
        + bobY + breathe * 0.006 - drawDrop * 0.34 + kick * 0.035) * groundPose
        + air * 1.18;
      gripTarget.set(
        -0.2 + smoothStrafe * 0.015 - drawDrop * 0.05,
        gripY - smoothPitch * 0.1 * aim,
        (0.2 + aim * 0.05 + prone * 0.16 - drawDrop * 0.16 - kick * 0.045)
          * groundPose + air * 0.24,
      );
      const supportReach = Math.max(0.13, Math.min(reach, 0.3));
      // mão esquerda na recarga: apoio -> carregador -> embaixo ->
      // encaixa -> ferrolho (caminho, não teleporte de volta)
      const handPath = rw
        ? {
          x: 0.085 + rw.handDrop * 0.02,
          y: -0.015 - rw.magOut * 0.17 - rw.handDrop * 0.1 + rw.magIn * 0.05,
          z: supportReach * (1 - rw.handDrop * 0.78) + rw.charge * 0.05,
        }
        : { x: 0.085, y: -0.015, z: supportReach };
      supportTarget.copy(gripTarget).add(
        ikToTarget.set(handPath.x, handPath.y - drawDrop * 0.1, handPath.z));
      const ik = (upperName: string, foreName: string, handName: string,
        targetLocal: THREE.Vector3, strength: number): void => {
        const upper = bones.get(upperName);
        const fore = bones.get(foreName);
        const hand = bones.get(handName);
        if (!upper || !fore || !hand || strength <= 0.01) return;
        group.updateMatrixWorld(true);
        ikTarget.copy(targetLocal);
        group.localToWorld(ikTarget);
        for (let iter = 0; iter < 3; iter++) {
          for (const joint of [fore, upper]) {
            joint.updateWorldMatrix(true, true);
            joint.getWorldPosition(ikJointPos);
            hand.getWorldPosition(ikHandPos);
            ikToHand.copy(ikHandPos).sub(ikJointPos);
            ikToTarget.copy(ikTarget).sub(ikJointPos);
            if (ikToHand.lengthSq() < 1e-8 || ikToTarget.lengthSq() < 1e-8) continue;
            ikQ.setFromUnitVectors(ikToHand.normalize(), ikToTarget.normalize());
            ikPartial.identity().slerp(ikQ, strength);
            joint.getWorldQuaternion(ikWorldQ);
            if (joint.parent) joint.parent.getWorldQuaternion(ikParentQ);
            else ikParentQ.identity();
            joint.quaternion.copy(
              ikParentQ.invert().multiply(ikPartial).multiply(ikWorldQ));
          }
        }
      };
      ik('upperArmR', 'forearmR', 'handR', gripTarget, carry);
      ik('upperArmL', 'forearmL', 'handL', supportTarget, carry);
    }
    if (opts.seated) {
      // v60: encosto reclinado de verdade (esportivo reclina mais):
      // tronco p/ trás baixa o topo da cabeça sem encolher o boneco,
      // pescoço/cabeça compensam p/ olhar p/ frente. Cotovelos
      // fechados p/ não atravessar o vidro lateral; motorista com
      // as mãos na altura do volante, passageiro com mãos no colo.
      const lean = Math.max(0, Math.min(0.42, opts.seatedLean ?? 0.1));
      if (hips) hips.position.z -= lean * 0.16;
      const stretch = Math.max(0, lean - 0.16); // esportivo: perna esticada
      set('thighL', -1.42 - stretch * 0.45); set('thighR', -1.42 - stretch * 0.45);
      set('shinL', 1.34 - stretch * 0.8); set('shinR', 1.34 - stretch * 0.8);
      set('footL', stretch * 0.5); set('footR', stretch * 0.5);
      if (opts.seatedDriver) {
        set('upperArmL', -1.0 + lean * 1.15, 0, -0.3); set('upperArmR', -1.0 + lean * 1.15, 0, 0.3);
        set('forearmL', -0.65 + lean * 0.3, 0, -0.2); set('forearmR', -0.65 + lean * 0.3, 0, 0.2);
      } else {
        set('upperArmL', -0.58 + lean * 1.15, 0, -0.22); set('upperArmR', -0.58 + lean * 1.15, 0, 0.22);
        set('forearmL', -0.86 + lean * 0.3, 0, -0.16); set('forearmR', -0.86 + lean * 0.3, 0, 0.16);
      }
      set('spine', -lean);
      set('chest', -lean * 0.72);
      set('neck', lean * 0.62);
      set('head', lean * 0.5 + Math.sin(elapsed * 0.5) * 0.04,
        Math.sin(elapsed * 0.37) * 0.1);
      return;
    }
    if (action && elapsed < action.until) {
      const k = Math.sin(Math.min(1,
        (elapsed - action.start) / Math.max(0.01, action.until - action.start)) * Math.PI);
      if (action.name === 'punch') { set('upperArmR', -1.55 * k, 0, 0.1); set('forearmR', -0.15 * k); set('chest', 0, -0.3 * k); }
      // 'shoot'/'reload' NÃO sobrescrevem a pose: tranco e recarga
      // já vêm contínuos pelo kick/reloadWeights com IK nas mãos —
      // sobrescrever aqui soltava a arma da mão a cada tiro.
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
    setOutfitEquipped(equipped: boolean): void {
      outfitEquipped = equipped; rebuildGarments();
    },
    setWardrobe(next: WardrobeState): void { wardrobe = next; rebuildGarments(); },
    setBackpack(next: BackpackDef | null): void { backpack = next; rebuildGarments(); },
    setHelmet(level: number): void { helmetLevel = level; rebuildGarments(); },
    setVest(level: number): void { vestLevel = level; rebuildGarments(); },
    handAnchor(side: 'L' | 'R'): THREE.Vector3 | null {
      const hand = bones.get(side === 'R' ? 'handR' : 'handL');
      if (!hand) return null;
      group.updateMatrixWorld(true);
      const p = new THREE.Vector3();
      hand.getWorldPosition(p);
      return group.worldToLocal(p);
    },
    meshCount(): number {
      let n = 0;
      group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
      return n;
    },
  };
}
