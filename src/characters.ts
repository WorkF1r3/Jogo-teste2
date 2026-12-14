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
  bodyLean, clamp01, damp, gaitFrequency, smooth01, strideAmplitude,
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
  meshCount(): number;
  /** posição local da mão (espaço do grupo) após a pose */
  handAnchor(side: 'L' | 'R'): THREE.Vector3 | null;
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

/** Corpo-base + roupa principal (v37, referência do Erick):
 *  feminina alta/magra, cabelo preso, top branco curto, shorts bege
 *  curto com cinto preto e tênis preto; masculino no mesmo formato,
 *  camiseta branca e shorts bege. A base SEMPRE veste top/regata e
 *  shorts apropriados — desequipar a roupa principal nunca deixa
 *  pelado. Sem elipsoides/bolhas: tecido rente ao modelo. */
function outfitPieces(
  gender: Gender, _outfit: OutfitDef | null, _lod: boolean, equipped = true,
  wardrobe: WardrobeState = DEFAULT_WARDROBE,
): Piece[] {
  void _outfit; void _lod;
  const pieces: Piece[] = [];
  const add = (bone: string, geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone, geo, color });
  };
  const f = gender === 'f';
  const shorts = wardrobeHex('shorts', wardrobe.shorts);
  const shirt = wardrobeHex('shirt', wardrobe.shirt);
  const shoe = wardrobeHex('shoes', wardrobe.shoes);
  const hairColor = wardrobeHex('hair', wardrobe.hair);
  const baseTop = f ? 0x2b2f36 : 0x3a4149;
  const baseShorts = 0x23272e;
  // ---- base apropriada (sempre presente, rente ao corpo) ----
  add('chest', cyl(f ? 0.15 : 0.182, f ? 0.132 : 0.162, f ? 0.25 : 0.34,
    0, f ? 0.03 : -0.01, 0, 0, 0, 0.66), baseTop);
  if (!f) add('spine', cyl(0.172, 0.164, 0.23, 0, 0.02, 0, 0, 0, 0.68), baseTop);
  add('hips', cyl(f ? 0.172 : 0.184, f ? 0.18 : 0.192, 0.19, 0, -0.04, 0, 0, 0, 0.7), baseShorts);
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    add(`thigh${L}`, cyl(0.1, 0.094, 0.15, 0, -0.09, 0, 0, 0, 0.84), baseShorts);
    // tênis preto de sola branca (base e roupa principal)
    add(`foot${L}`, box(0.104, 0.082, 0.26, -0.035 * s, -0.04, 0.095), shoe);
    add(`foot${L}`, box(0.098, 0.05, 0.08, -0.035 * s, -0.055, 0.215, 0.18), shoe);
    add(`foot${L}`, box(0.11, 0.028, 0.29, -0.035 * s, -0.09, 0.1), WHITE);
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
    // coque/rabo atrás, como na referência (não é bolha no rosto)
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
  // ---- roupa principal equipável (por cima da base) ----
  add('chest', cyl(f ? 0.164 : 0.194, f ? 0.144 : 0.174, f ? 0.25 : 0.37,
    0, f ? 0.025 : -0.005, 0, 0, 0, 0.7), shirt);
  if (!f) add('spine', cyl(0.184, 0.176, 0.24, 0, 0.02, 0, 0, 0, 0.72), shirt);
  if (f) {
    // alças escuras do top sobre os ombros, barriga de fora abaixo
    for (const s of [-1, 1] as const) {
      add('chest', box(0.034, 0.17, 0.014, 0.102 * s, 0.2, 0.052, -0.16, 0.08 * s), 0x2b2f36);
      add('chest', box(0.034, 0.15, 0.014, 0.102 * s, 0.2, -0.055, 0.16, -0.08 * s), 0x2b2f36);
    }
    add('chest', cyl(0.16, 0.156, 0.035, 0, -0.115, 0, 0, 0, 0.68), 0x9aa3ad);
  } else {
    add('neck', torus(0.072, 0.012, 0, 0.045, 0, Math.PI / 2, 1, 0.88), 0xe2e8f0);
  }
  add('hips', cyl(f ? 0.184 : 0.196, f ? 0.194 : 0.206, 0.2, 0, -0.04, 0, 0, 0, 0.73), shorts);
  add('hips', cyl(0.19, 0.19, 0.045, 0, 0.078, 0, 0, 0, 0.73), DARK);
  add('hips', box(0.055, 0.035, 0.014, 0, 0.078, 0.14), 0x9ca3af);
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    if (!f) add(`upperArm${L}`, cyl(0.072, 0.066, 0.14, 0, -0.06, 0), shirt);
    add(`thigh${L}`, cyl(0.098, 0.093, 0.16, 0, -0.095, 0, 0, 0, 0.87), shorts);
  }
  return pieces;
}

/**
 * Capacete de verdade encaixado na cabeça (feminina/masculino):
 * casco arredondado seguindo o crânio, aba, proteção lateral/traseira
 * conforme o nível e fita no queixo. Nv1 leve, nv2 militar, nv3 pesado
 * com viseira e proteção de bochecha. Sem fantasia.
 */
function helmetPieces(level: number): Piece[] {
  if (level < 1) return []; // sem loot = cabeça limpa, cabelo natural
  const lv = Math.min(3, Math.floor(level));
  const shell = lv === 1 ? 0x6b7c5e : lv === 2 ? 0x4b5d3a : 0x2f353b;
  const trim = lv === 3 ? 0x111827 : 0x39442e;
  const pieces: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone: 'head', geo, color });
  };
  const r = lv === 3 ? 0.138 : lv === 2 ? 0.134 : 0.13;
  add(xform(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.46),
    0, 0.128, -0.004, 0, 0, 0, 0.92, 0.96, 1.04), shell);
  add(cyl(r * 0.94, r * 0.98, 0.055, 0, 0.132, -0.004, 0, 0, 1.1), shell);
  add(torus(r * 0.96, 0.011, 0, 0.106, -0.004, Math.PI / 2, 0.94, 1.08), trim);
  add(box(0.15, 0.014, 0.055, 0, 0.118, 0.145, 0.1), shell);
  for (const s of [-1, 1] as const) {
    add(cap(0.009, 0.11, 0.098 * s, 0.015, 0.025, 0.12, 0.1 * s), DARK);
    if (lv >= 2) add(box(0.018, 0.085, 0.11, 0.122 * s, 0.075, -0.01), shell);
    if (lv >= 3) add(box(0.016, 0.07, 0.075, 0.112 * s, 0.005, 0.045), trim);
  }
  add(box(0.07, 0.018, 0.03, 0, -0.045, 0.075), DARK);
  if (lv >= 2) {
    add(box(0.16, 0.09, 0.018, 0, 0.055, -0.132), shell);
    add(box(0.045, 0.02, 0.07, 0, 0.252, 0.01), trim);
  }
  if (lv >= 3) {
    // viseira RETA e fina levantada (não bolha no rosto)
    add(box(0.17, 0.055, 0.012, 0, 0.165, 0.128, -0.22), 0x0b1220);
    add(box(0.19, 0.018, 0.03, 0, 0.198, 0.112, -0.22), trim);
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
      ...helmetPieces(helmetLevel),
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
    const lean = bodyLean(opts.turnRate ?? 0, strafe, run);
    // A passada avança pela velocidade real: andar, correr, agachar e
    // rastejar têm cadência/amplitude próprias e não patinam.
    gaitPhase += dt * gaitFrequency(speedMps, stance) * Math.min(1, run * 1.6);
    const phase = gaitPhase;
    const strideAmp = strideAmplitude(speedMps, stance) * run;
    const stride = Math.sin(phase) * strideAmp;
    const counterStride = Math.sin(phase + Math.PI) * strideAmp;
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
      // Crawl na superfície; mergulhado, braçada mais longa e pernada
      // ondulante. Cabeça vira para respirar, tronco rola com a braçada.
      const swimSpeed = Math.max(0.25, opts.swimSpeed ?? speedMps);
      swimPhase += dt * (2.5 + swimSpeed * 0.72);
      const sp = swimPhase;
      const under = opts.underwater ? 1 : 0;
      const strokeL = Math.sin(sp);
      const strokeR = Math.sin(sp + Math.PI);
      set('upperArmL', (-2.35 + strokeL * (0.95 + under * 0.2)) * swim, 0, (0.32 + Math.cos(sp) * 0.16) * swim);
      set('upperArmR', (-2.35 + strokeR * (0.95 + under * 0.2)) * swim, 0, (-0.32 - Math.cos(sp + Math.PI) * 0.16) * swim);
      set('forearmL', (-0.42 + Math.cos(sp) * 0.48) * swim, 0, 0.08 * swim);
      set('forearmR', (-0.42 + Math.cos(sp + Math.PI) * 0.48) * swim, 0, -0.08 * swim);
      set('handL', -0.25 * swim); set('handR', -0.25 * swim);
      const kick = under ? Math.sin(sp * 1.7) : Math.sin(sp * 2.4);
      set('thighL', kick * (under ? 0.34 : 0.42) * swim);
      set('thighR', -kick * (under ? 0.34 : 0.42) * swim);
      set('shinL', (0.28 + Math.max(0, Math.cos(sp * 2.4)) * 0.42) * swim);
      set('shinR', (0.28 + Math.max(0, -Math.cos(sp * 2.4)) * 0.42) * swim);
      set('footL', 0.55 * swim); set('footR', 0.55 * swim);
      set('spine', (-0.08 + Math.sin(sp) * 0.05) * swim, Math.sin(sp) * 0.16 * swim, Math.sin(sp) * 0.2 * swim);
      set('chest', -0.05 * swim, Math.sin(sp + 0.5) * 0.12 * swim, Math.sin(sp) * 0.16 * swim);
      set('neck', (-0.28 - under * 0.12) * swim, (under ? 0 : Math.sin(sp) * 0.38) * swim);
      set('head', (-0.3 - under * 0.1) * swim, (under ? 0 : Math.sin(sp) * 0.3) * swim);
      if (hips) hips.position.y += Math.sin(sp * 2) * 0.018 * swim;
      if (swim > 0.98) return;
    }
    const groundPose = (1 - swim) * (1 - air);
    // Pernas: joelho dobra na fase de balanço, pé acompanha o solo.
    // Agachado flexiona quadril/joelho sem escalar/deformar o corpo.
    // Deitado rasteja alternando braço e perna opostos.
    const crouchHip = -0.92 * crouch;
    const crouchKnee = 1.28 * crouch;
    const proneCrawl = prone * run;
    set('thighL',
      (stride + crouchHip + prone * (-0.18 + Math.sin(phase) * 0.34 * run)
        + landing * -0.48) * groundPose
      + air * ((opts.verticalVelocity ?? 0) > 0 ? -0.72 : -0.22));
    set('thighR',
      (counterStride + crouchHip + prone * (0.12 + Math.sin(phase + Math.PI) * 0.34 * run)
        + landing * -0.38) * groundPose
      + air * ((opts.verticalVelocity ?? 0) > 0 ? 0.28 : 0.42));
    set('shinL',
      (Math.max(0, -Math.cos(phase)) * (0.55 + strideAmp) * run + 0.04
        + crouchKnee + prone * (0.42 + Math.max(0, Math.cos(phase)) * 0.5 * run)
        + landing * 0.82) * groundPose + air * 1.0);
    set('shinR',
      (Math.max(0, Math.cos(phase)) * (0.55 + strideAmp) * run + 0.04
        + crouchKnee + prone * (0.42 + Math.max(0, -Math.cos(phase)) * 0.5 * run)
        + landing * 0.72) * groundPose + air * 0.48);
    set('footL', (-stride * 0.42 - crouch * 0.34 - prone * 0.5 - landing * 0.25) * groundPose + air * 0.35);
    set('footR', (-counterStride * 0.42 - crouch * 0.34 - prone * 0.5 - landing * 0.2) * groundPose + air * 0.2);
    if (hips) {
      const bob = Math.abs(Math.sin(phase)) * (0.018 + speedMps * 0.004) * run;
      hips.position.y += (bob - crouch * 0.34 - prone * 0.12 - landing * 0.17
        + Math.sin(elapsed * 1.8) * 0.006 * (1 - run)) * groundPose;
      hips.position.x += Math.sin(phase) * 0.018 * run * groundPose;
      hips.position.z += (crouch * -0.08 + prone * 0.05) * groundPose;
      hips.rotation.z = (Math.sin(phase) * 0.045 * run + lean.roll * 0.45) * groundPose;
      hips.rotation.y = Math.sin(phase) * 0.07 * run * groundPose;
    }
    // Tronco/cabeça acompanham corrida, virada, postura e mira vertical.
    set('spine',
      (lean.pitch * run + crouch * 0.34 + prone * -0.18 + landing * 0.28
        + pitch * 0.16 * aim) * groundPose + air * 0.12,
      Math.sin(phase) * 0.07 * run * groundPose,
      lean.roll * groundPose);
    set('chest',
      (0.04 * aim + crouch * 0.16 + prone * -0.24 + landing * 0.16
        + pitch * 0.28 * aim) * groundPose + air * 0.08,
      (-0.13 * aim + Math.sin(phase + 0.4) * 0.06 * run
        + Math.sin(elapsed * 0.7) * 0.035 * (1 - run) * (1 - aim)) * groundPose,
      lean.roll * 0.72 * groundPose);
    set('neck',
      (-crouch * 0.22 + prone * -0.42 - landing * 0.1 + pitch * 0.22 * aim) * groundPose,
      Math.sin(elapsed * 0.45) * 0.08 * (1 - run) * (1 - aim) * groundPose);
    set('head',
      (-0.04 * aim - crouch * 0.12 + prone * -0.38 + pitch * 0.34 * aim) * groundPose,
      Math.sin(elapsed * 0.45) * 0.12 * (1 - run) * (1 - aim) * groundPose);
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
    const reloadK = reload >= 0 ? Math.sin(clamp01(reload) * Math.PI) : 0;
    const recoil = clamp01(opts.recoil ?? 0);
    const holding = opts.holdingWeapon ?? true;
    const carryTarget = holding
      ? Math.max(aim, 0.74 - run * 0.18) : 0;
    smoothCarry = damp(smoothCarry, carryTarget, 9, dt);
    smoothPitch = damp(smoothPitch, pitch, 14, dt);
    const carry = smooth01(smoothCarry);
    const reach = Math.max(0, Math.min(0.45, opts.weaponReach ?? 0.28));
    const armPitch = smoothPitch * (0.35 + aim * 0.55);
    const swingL = counterStride * 0.62;
    const swingR = stride * 0.62;
    const crawlL = Math.sin(phase + Math.PI) * 0.55 * proneCrawl;
    const crawlR = Math.sin(phase) * 0.55 * proneCrawl;
    const breathe = Math.sin(elapsed * 1.65) * (1 - run) * (1 - aim);
    // pose-base dos braços (cotovelos para baixo/fora); o IK refina
    set('upperArmL',
      ((swingL * (1 - carry) + (-1.05 + armPitch) * carry
        + prone * -0.5 + crawlL - reloadK * 0.15) * groundPose)
      + air * -0.85,
      0,
      ((-0.38 * (1 - carry) - 0.62 * carry - prone * 0.12 + reloadK * 0.5)
        * groundPose) - air * 0.55);
    set('upperArmR',
      ((swingR * (1 - carry) + (-0.42 + armPitch) * carry
        + prone * -0.45 + crawlR + recoil * 0.08) * groundPose)
      + air * -0.72,
      0,
      ((0.38 * (1 - carry) + 0.34 * carry + prone * 0.12) * groundPose)
      + air * 0.55);
    set('forearmL',
      ((-0.22 - Math.max(0, counterStride) * 0.45 * run) * (1 - carry)
        + (-0.55 + smoothPitch * 0.1) * carry
        - prone * 0.45 - reloadK * 0.8) * groundPose + air * -0.35,
      0,
      (0.1 * (1 - carry) - 0.08 * carry + reloadK * 0.3) * groundPose);
    set('forearmR',
      ((-0.22 - Math.max(0, stride) * 0.45 * run) * (1 - carry)
        + (-1.35 + smoothPitch * 0.08) * carry
        - prone * 0.4 + recoil * 0.12) * groundPose + air * -0.28,
      0,
      (-0.1 * (1 - carry) + 0.3 * carry) * groundPose);
    set('handL', (-0.14 * carry - reloadK * 0.3) * groundPose, 0, -0.08 * carry * groundPose);
    set('handR', (-0.18 * carry + recoil * 0.16) * groundPose, 0, 0.05 * carry * groundPose);
    if (holding && carry > 0.03 && swim < 0.5) {
      // alvos das mãos no espaço do grupo (frente = +Z, direita = -X)
      const bobY = Math.sin(phase * 2) * 0.012 * run;
      const gripY = (1.24 + aim * 0.13 - crouch * 0.3 - prone * 0.62
        + bobY + breathe * 0.006) * groundPose + air * 1.18;
      const grip = new THREE.Vector3(
        -0.2 + strafe * 0.015,
        gripY - smoothPitch * 0.1 * aim,
        (0.2 + aim * 0.05 + prone * 0.16) * groundPose + air * 0.24,
      );
      const supportReach = Math.max(0.13, Math.min(reach, 0.3));
      const support = grip.clone().add(new THREE.Vector3(
        0.085, -0.015 - reloadK * 0.16,
        supportReach * (1 - reloadK * 0.72),
      ));
      const ik = (upperName: string, foreName: string, handName: string,
        targetLocal: THREE.Vector3, strength: number): void => {
        const upper = bones.get(upperName);
        const fore = bones.get(foreName);
        const hand = bones.get(handName);
        if (!upper || !fore || !hand || strength <= 0.01) return;
        group.updateMatrixWorld(true);
        const target = group.localToWorld(targetLocal.clone());
        const jointPos = new THREE.Vector3();
        const handPos = new THREE.Vector3();
        for (let iter = 0; iter < 4; iter++) {
          for (const joint of [fore, upper]) {
            group.updateMatrixWorld(true);
            joint.getWorldPosition(jointPos);
            hand.getWorldPosition(handPos);
            const toHand = handPos.clone().sub(jointPos);
            const toTarget = target.clone().sub(jointPos);
            if (toHand.lengthSq() < 1e-8 || toTarget.lengthSq() < 1e-8) continue;
            const q = new THREE.Quaternion().setFromUnitVectors(
              toHand.normalize(), toTarget.normalize());
            const partial = new THREE.Quaternion().slerp(q, strength);
            const worldQ = new THREE.Quaternion();
            joint.getWorldQuaternion(worldQ);
            const parentQ = new THREE.Quaternion();
            joint.parent?.getWorldQuaternion(parentQ);
            joint.quaternion.copy(
              parentQ.invert().multiply(partial).multiply(worldQ));
          }
        }
      };
      ik('upperArmR', 'forearmR', 'handR', grip, carry);
      ik('upperArmL', 'forearmL', 'handL', support, carry);
    }
    if (opts.seated) {
      set('thighL', -1.42); set('thighR', -1.42);
      set('shinL', 1.38); set('shinR', 1.38);
      set('footL', -0.12); set('footR', -0.12);
      set('upperArmL', -0.72, 0, -0.18); set('upperArmR', -0.72, 0, 0.18);
      set('forearmL', -0.72, 0, -0.12); set('forearmR', -0.72, 0, 0.12);
      set('spine', 0.06); set('head', Math.sin(elapsed * 0.5) * 0.08, Math.sin(elapsed * 0.37) * 0.14);
      return;
    }
    if (action && elapsed < action.until) {
      const k = Math.sin(Math.min(1,
        (elapsed - action.start) / Math.max(0.01, action.until - action.start)) * Math.PI);
      if (action.name === 'punch') { set('upperArmR', -1.55 * k, 0, 0.1); set('forearmR', -0.15 * k); set('chest', 0, -0.3 * k); }
      if (action.name === 'shoot') set('chest', -0.09 * k, -0.14);
      if (action.name === 'reload') { set('upperArmL', -0.7, 0, -0.3); set('forearmL', -1.15 * k, 0, -0.3); set('head', 0.28 * k); }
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
