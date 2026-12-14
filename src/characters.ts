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
  helmetLevel?: number; // 0 sem capacete, 1/2/3 loot equipado
}
export interface HumanFigure {
  group: THREE.Group;
  gender: Gender;
  bones: Map<string, THREE.Object3D>;
  pose(t: number, moving: number, aiming?: number, swimming?: boolean): void;
  playAction(action: KayKitAction): boolean;
  setOutfit(outfit: OutfitDef | null): void;
  setBackpack(backpack: BackpackDef | null): void;
  setHelmet(level: number): void;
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

/** Roupa padrão atual (sem skin): top/camiseta branca, shorts bege,
 *  cinto preto com fivela e tênis preto de sola branca. */
function outfitPieces(gender: Gender, _outfit: OutfitDef | null, lod: boolean): Piece[] {
  void _outfit;
  const pieces: Piece[] = [];
  const add = (bone: string, geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone, geo, color });
  };
  const f = gender === 'f';
  const shorts = 0xc9b18c;
  add('chest', ell(0.205, 0, -0.02, 0, f ? 0.94 : 1.06, 1.5, 0.7), WHITE);
  add('spine', ell(0.175, 0, 0.0, 0, f ? 0.9 : 1.02, 1.25, 0.66), 0xf1f5f9);
  add('neck', torus(0.085, 0.018, 0, 0.03, 0, Math.PI / 2, 1, 0.9), 0xe2e8f0);
  add('hips', ell(0.2, 0, -0.05, 0, f ? 1.0 : 1.04, 1.05, 0.74), shorts);
  add('hips', torus(0.17, 0.026, 0, 0.075, 0, Math.PI / 2, 1, 0.72), DARK);
  add('hips', ell(0.04, 0, 0.075, 0.125, 1, 0.75, 0.35), 0x9ca3af);
  for (const s of [-1, 1] as const) {
    const L = s < 0 ? 'L' : 'R';
    add('chest', ell(0.068, (f ? 0.19 : 0.23) * s, 0.13, 0, 1.1, 0.85, 1.1), WHITE);
    add(`upperArm${L}`, cap(0.068, 0.12, -0.055 * s, -0.08, 0, 0, 0.53 * s), WHITE);
    add(`thigh${L}`, cap(0.1, 0.14, 0, -0.14, 0), shorts);
    if (!lod) add(`shin${L}`, ell(0.06, 0, -0.06, 0.045, 1, 1.15, 0.55), 0x374151);
    add(`foot${L}`, ell(0.062, 0, -0.055, 0.055, 0.92, 0.72, 2.15), DARK);
    add(`foot${L}`, ell(0.06, 0, -0.1, 0.055, 1, 0.32, 2.3), WHITE);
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
  if (level < 1) return [];
  const lv = Math.min(3, Math.floor(level));
  const shell = lv === 1 ? 0x6b7c5e : lv === 2 ? 0x4b5d3a : 0x2f353b;
  const trim = lv === 3 ? 0x111827 : 0x39442e;
  const pieces: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone: 'head', geo, color });
  };
  const r = lv === 3 ? 0.152 : lv === 2 ? 0.146 : 0.14;
  add(xform(new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    0, 0.115, 0.005, 0, 0, 0, 0.94, 1.02, 1.08), shell);
  add(torus(r * 0.97, 0.016, 0, 0.115, 0.005, Math.PI / 2, 0.94, 1.08), trim);
  add(ell(0.1, 0, 0.13, 0.145, 1.15, 0.22, 0.75), shell);
  for (const s of [-1, 1] as const) {
    add(cap(0.012, 0.13, 0.105 * s, 0.0, 0.03, 0.15, 0.12 * s), DARK);
    if (lv >= 2) add(ell(0.045, 0.125 * s, 0.07, -0.01, 0.45, 1.15, 1.25), shell);
    if (lv >= 3) add(ell(0.05, 0.11 * s, -0.01, 0.055, 0.5, 1.25, 1.0), trim);
  }
  add(ell(0.055, 0, -0.075, 0.075, 1.15, 0.45, 0.8), DARK);
  if (lv >= 2) {
    add(ell(0.12, 0, 0.045, -0.125, 1.05, 1.0, 0.45), shell);
    add(ell(0.035, 0, 0.24, 0.02, 1.6, 0.4, 2.6), trim);
  }
  if (lv >= 3) {
    add(ell(0.105, 0, 0.075, 0.115, 1.08, 0.62, 0.5), 0x0b1220);
    add(ell(0.13, 0, 0.17, -0.02, 1.0, 0.5, 1.1), trim);
  }
  return pieces;
}

/** Mochila realista nível 1/2/3: pequena/média/grande, corpo com
 *  tampa, bolso frontal e laterais, zíper, fechos/fivelas, alças
 *  acolchoadas no peito e alça de mão. Sem fantasia. */
function backpackPieces(backpack: BackpackDef | null): Piece[] {
  const bp = backpack ?? { color: 0x4b5563, accent: 0x1f2937, level: 1 as const };
  const lv = bp.level;
  const w = lv === 3 ? 0.21 : lv === 2 ? 0.185 : 0.16;
  const h = lv === 3 ? 0.31 : lv === 2 ? 0.26 : 0.21;
  const d = lv === 3 ? 0.125 : lv === 2 ? 0.105 : 0.085;
  const z = -0.16 - d;
  const pieces: Piece[] = [];
  const add = (geo: THREE.BufferGeometry, color: number): void => {
    pieces.push({ bone: 'chest', geo, color });
  };
  const dark = shade(bp.color, 0.72);
  const light = shade(bp.color, 1.18);
  add(ell(w, 0, -0.03, z, 1, h / w, d / w), bp.color); // corpo principal
  add(ell(w * 0.92, 0, h * 0.72, z - d * 0.1, 1, 0.42, 0.82), light); // tampa superior
  add(ell(w * 0.72, 0, -h * 0.38, z - d * 0.92, 1, 0.95, 0.42), dark); // bolso frontal
  add(torus(w * 0.72, 0.011, 0, h * 0.08, z - d * 1.18, Math.PI / 2, 1, 0.35), bp.accent); // zíper do bolso
  add(torus(w * 0.9, 0.012, 0, h * 0.48, z - d * 0.55, Math.PI / 2, 1, 0.62), bp.accent); // zíper principal
  add(ell(w * 0.95, 0, -h * 0.92, z, 1, 0.3, 0.8), dark); // fundo reforçado
  add(torus(0.055, 0.014, 0, h + 0.045, z, 0), bp.accent); // alça de mão
  for (const side of [-1, 1] as const) {
    add(ell(0.055, (w + 0.035) * side, -h * 0.42, z, 0.72, 1.35, 0.95), dark); // bolso lateral
    add(cap(0.026, h * 1.15, w * 0.55 * side, -0.02, z - d * 1.22), bp.accent); // fita de compressão
    add(ell(0.04, w * 0.55 * side, h * 0.32, z - d * 1.28, 1, 0.75, 0.4), 0x9ca3af); // fivela
    add(cap(0.032, 0.24, 0.14 * side, 0.06, 0.09, 0.55, 0.28 * side), dark); // alça acolchoada no ombro/peito
    add(ell(0.035, 0.15 * side, -0.08, 0.13, 1, 0.8, 0.45), 0x9ca3af); // regulador da alça
  }
  if (lv >= 2) add(ell(w * 0.5, 0, h * 0.18, z - d * 1.25, 1, 0.55, 0.3), light); // bolso superior
  if (lv >= 3) {
    add(cap(0.02, h * 0.9, 0, -0.02, z - d * 1.3), bp.accent); // fita central do mochilão
    add(ell(0.045, 0, -h * 0.55, z - d * 1.32, 1, 0.8, 0.4), 0x9ca3af); // fecho central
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
  let helmetLevel = opts.helmetLevel ?? 0;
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
    const pieces = [
      ...outfitPieces(gender, outfit, lod),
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
    setHelmet(level: number): void { helmetLevel = level; rebuildGarments(); },
    meshCount(): number {
      let n = 0;
      group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
      return n;
    },
  };
}
