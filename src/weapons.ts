// Armas realistas 3D (v26): modelos originais modelados por código a
// partir da silhueta pública de armas reais (XM8, MP5, MP40 e demais),
// sem copiar asset de nenhum jogo. Origem no punho/gatilho, +Z = boca
// do cano, +Y = cima. Geometria fundida por material: poucas meshes
// por arma para proteger o FPS (draw calls) no celular.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { WeaponDef, WeaponId } from './matchLogic.ts';
import type { AttachmentId } from './modesLogic.ts';
import { weaponSkinById } from './cosmetics.ts';

export interface WeaponModelSpec {
  /** comprimento total aproximado em metros */
  lengthM: number;
  /** onde a mão direita segura (punho), espaço local da arma */
  grip: { x: number; y: number; z: number };
  /** onde a mão esquerda apoia (guarda-mão / carregador) */
  foregrip: { x: number; y: number; z: number };
  /** coronha encosta no ombro (z negativo) */
  stockZ: number;
  /** boca do cano (z positivo) */
  muzzleZ: number;
  /** altura do trilho/mira sobre o corpo */
  railY: number;
  /** peças lógicas modeladas (antes da fusão por material) */
  parts: number;
}

export const WEAPON_MODEL_SPECS: Record<WeaponId, WeaponModelSpec> = {
  'mini-uzi': { lengthM: 0.46, grip: { x: 0, y: -0.04, z: -0.02 }, foregrip: { x: 0, y: -0.03, z: 0.13 }, stockZ: -0.2, muzzleZ: 0.26, railY: 0.075, parts: 34 },
  pistola: { lengthM: 0.22, grip: { x: 0, y: -0.03, z: -0.02 }, foregrip: { x: 0, y: -0.05, z: 0.02 }, stockZ: -0.09, muzzleZ: 0.13, railY: 0.055, parts: 18 },
  xm8: { lengthM: 0.84, grip: { x: 0, y: -0.04, z: -0.08 }, foregrip: { x: 0, y: -0.03, z: 0.24 }, stockZ: -0.34, muzzleZ: 0.5, railY: 0.11, parts: 46 },
  rifle: { lengthM: 0.92, grip: { x: 0, y: -0.04, z: -0.1 }, foregrip: { x: 0, y: -0.03, z: 0.26 }, stockZ: -0.38, muzzleZ: 0.54, railY: 0.09, parts: 44 },
  mp5: { lengthM: 0.68, grip: { x: 0, y: -0.04, z: -0.06 }, foregrip: { x: 0, y: -0.02, z: 0.2 }, stockZ: -0.3, muzzleZ: 0.38, railY: 0.085, parts: 42 },
  mp40: { lengthM: 0.83, grip: { x: 0, y: -0.04, z: -0.12 }, foregrip: { x: 0, y: -0.08, z: 0.1 }, stockZ: -0.36, muzzleZ: 0.47, railY: 0.07, parts: 40 },
  smg: { lengthM: 0.62, grip: { x: 0, y: -0.04, z: -0.05 }, foregrip: { x: 0, y: -0.02, z: 0.18 }, stockZ: -0.27, muzzleZ: 0.35, railY: 0.08, parts: 38 },
  escopeta: { lengthM: 0.92, grip: { x: 0, y: -0.04, z: -0.12 }, foregrip: { x: 0, y: -0.05, z: 0.22 }, stockZ: -0.4, muzzleZ: 0.52, railY: 0.07, parts: 36 },
  sniper: { lengthM: 1.18, grip: { x: 0, y: -0.04, z: -0.14 }, foregrip: { x: 0, y: -0.04, z: 0.24 }, stockZ: -0.46, muzzleZ: 0.72, railY: 0.1, parts: 42 },
};

type MatKey = 'body' | 'accent' | 'dark' | 'steel' | 'rubber' | 'wood' | 'glass' | 'brass';

class Parts {
  private byMat = new Map<MatKey, THREE.BufferGeometry[]>();
  count = 0;
  private push(mat: MatKey, geo: THREE.BufferGeometry): void {
    const list = this.byMat.get(mat) ?? [];
    list.push(geo);
    this.byMat.set(mat, list);
    this.count += 1;
  }
  box(mat: MatKey, w: number, h: number, d: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): this {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
    geo.translate(x, y, z);
    this.push(mat, geo);
    return this;
  }
  cyl(mat: MatKey, r1: number, r2: number, len: number, x = 0, y = 0, z = 0, rx = Math.PI / 2, seg = 12): this {
    const geo = new THREE.CylinderGeometry(r1, r2, len, seg);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, 0)));
    geo.translate(x, y, z);
    this.push(mat, geo);
    return this;
  }
  sphere(mat: MatKey, r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): this {
    const geo = new THREE.SphereGeometry(r, 12, 9);
    geo.scale(sx, sy, sz);
    geo.translate(x, y, z);
    this.push(mat, geo);
    return this;
  }
  torus(mat: MatKey, r: number, tube: number, x = 0, y = 0, z = 0, rx = 0): this {
    const geo = new THREE.TorusGeometry(r, tube, 8, 18);
    geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, 0)));
    geo.translate(x, y, z);
    this.push(mat, geo);
    return this;
  }
  build(materials: Record<MatKey, THREE.Material>): THREE.Group {
    const g = new THREE.Group();
    for (const [key, geos] of this.byMat) {
      const merged = mergeGeometries(geos, false);
      geos.forEach((geo) => geo.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, materials[key]);
      mesh.castShadow = true;
      mesh.name = `arma-${key}`;
      g.add(mesh);
    }
    return g;
  }
}

/** Punho inclinado + guarda-mato + gatilho, comum às armas longas. */
function gripAndTrigger(p: Parts, z: number, gripMat: MatKey = 'rubber'): void {
  p.box(gripMat, 0.042, 0.13, 0.055, 0, -0.085, z, 0.32);
  p.box(gripMat, 0.046, 0.025, 0.07, 0, -0.145, z - 0.02, 0.32);
  p.torus('dark', 0.032, 0.006, 0, -0.055, z + 0.055);
  p.box('steel', 0.008, 0.045, 0.01, 0, -0.05, z + 0.045, 0.25);
}

/** Carregador curvo (segmentos) tipo XM8/MP5/rifle. */
function curvedMag(p: Parts, z: number, len = 0.19, curve = 0.35, mat: MatKey = 'dark'): void {
  const segs = 4;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    p.box(mat, 0.04, len / segs + 0.012, 0.062,
      0, -0.05 - t * len * 0.92, z + Math.sin(t * curve) * 0.055, curve * t);
  }
  p.box(mat, 0.046, 0.02, 0.075, 0, -0.05 - len * 0.95, z + Math.sin(curve) * 0.06, curve);
}

/** Trilho superior com ranhuras. */
function rail(p: Parts, y: number, z0: number, z1: number): void {
  p.box('dark', 0.035, 0.014, z1 - z0, 0, y, (z0 + z1) / 2);
  const n = Math.max(3, Math.floor((z1 - z0) / 0.045));
  for (let i = 0; i < n; i++) {
    p.box('steel', 0.042, 0.012, 0.012, 0, y + 0.012, z0 + (i + 0.5) * ((z1 - z0) / n));
  }
}

function frontPost(p: Parts, y: number, z: number, ring = false): void {
  p.box('dark', 0.012, 0.055, 0.014, 0, y, z);
  if (ring) p.torus('dark', 0.026, 0.006, 0, y + 0.035, z);
  else p.box('steel', 0.006, 0.03, 0.006, 0, y + 0.04, z);
}

function modelXm8(p: Parts): void {
  // XM8: corpo de polímero liso, alça de transporte com ótica, coronha dobrável
  p.box('body', 0.062, 0.105, 0.52, 0, 0.01, 0.1); // receptor polímero
  p.box('body', 0.056, 0.09, 0.3, 0, 0.005, 0.38); // guarda-mão
  for (let i = 0; i < 5; i++) { // respiros do guarda-mão
    p.cyl('dark', 0.009, 0.009, 0.07, 0, 0.01, 0.28 + i * 0.055, 0, 8);
  }
  p.box('body', 0.045, 0.055, 0.34, 0, 0.105, 0.02); // alça/ótica integrada
  p.cyl('dark', 0.026, 0.03, 0.09, 0, 0.11, 0.1);
  p.cyl('glass', 0.02, 0.02, 0.012, 0, 0.11, 0.148);
  p.box('accent', 0.066, 0.016, 0.4, 0, -0.038, 0.12); // faixa inferior
  p.cyl('steel', 0.013, 0.013, 0.16, 0, 0.035, 0.56); // cano
  p.cyl('dark', 0.02, 0.02, 0.045, 0, 0.035, 0.62); // quebra-chama
  p.box('body', 0.05, 0.1, 0.16, 0, 0.0, -0.2); // coronha dobrável
  p.box('rubber', 0.055, 0.13, 0.035, 0, -0.01, -0.3);
  p.box('dark', 0.02, 0.03, 0.05, 0.04, 0.03, -0.02); // seletor/alavanca
  gripAndTrigger(p, -0.08, 'body');
  curvedMag(p, 0.06, 0.2, 0.4, 'dark');
}

function modelMp5(p: Parts): void {
  // MP5: receptor tubular, tubo de armar, tambor de mira, coronha retrátil
  p.cyl('body', 0.032, 0.032, 0.42, 0, 0.03, 0.02);
  p.cyl('steel', 0.02, 0.02, 0.34, 0, 0.075, 0.08); // tubo superior
  p.box('dark', 0.05, 0.09, 0.24, 0, -0.03, -0.05); // caixa do gatilho
  p.box('body', 0.055, 0.075, 0.22, 0, 0.0, 0.24); // guarda-mão largo
  for (let i = 0; i < 4; i++) p.torus('dark', 0.042, 0.006, 0, 0.0, 0.16 + i * 0.055);
  p.cyl('steel', 0.011, 0.011, 0.12, 0, 0.03, 0.4); // cano
  p.cyl('dark', 0.017, 0.017, 0.035, 0, 0.03, 0.45);
  frontPost(p, 0.085, 0.34, true); // mira dianteira com anel
  p.cyl('dark', 0.028, 0.028, 0.035, 0, 0.085, -0.14); // tambor traseiro
  p.box('steel', 0.012, 0.012, 0.05, -0.045, 0.075, 0.2); // alavanca de armar
  p.sphere('rubber', 0.018, -0.055, 0.075, 0.22);
  for (const sx of [-0.028, 0.028]) p.cyl('steel', 0.007, 0.007, 0.2, sx, 0.02, -0.26);
  p.box('rubber', 0.06, 0.11, 0.03, 0, 0.0, -0.37); // coronha retrátil
  gripAndTrigger(p, -0.06);
  curvedMag(p, 0.08, 0.21, 0.45, 'dark');
}

function modelMp40(p: Parts): void {
  // MP40: tubo liso, carregador reto longo, coronha dobrável por baixo
  p.cyl('body', 0.03, 0.03, 0.5, 0, 0.03, 0.08);
  p.box('wood', 0.052, 0.085, 0.3, 0, -0.035, -0.08); // parte inferior baquelite
  p.cyl('steel', 0.012, 0.014, 0.18, 0, 0.03, 0.42); // cano
  p.cyl('dark', 0.024, 0.028, 0.05, 0, 0.03, 0.35); // porca do cano
  frontPost(p, 0.07, 0.44, true);
  p.box('dark', 0.014, 0.04, 0.02, 0, 0.075, -0.12); // mira traseira
  p.box('dark', 0.055, 0.07, 0.09, 0, -0.06, 0.1); // poço do carregador
  p.box('steel', 0.038, 0.3, 0.055, 0, -0.23, 0.1); // carregador reto longo
  for (let i = 0; i < 4; i++) p.box('dark', 0.042, 0.012, 0.06, 0, -0.14 - i * 0.07, 0.1);
  p.box('dark', 0.04, 0.018, 0.3, 0, -0.085, -0.22); // coronha dobrada sob o corpo
  p.box('rubber', 0.055, 0.09, 0.025, 0, -0.05, -0.38);
  p.cyl('steel', 0.008, 0.008, 0.04, -0.04, 0.045, -0.02, 0, 8); // ferrolho lateral
  gripAndTrigger(p, -0.12, 'wood');
}

function modelRifle(p: Parts): void {
  p.box('dark', 0.058, 0.1, 0.42, 0, 0.01, 0.02);
  p.box('body', 0.055, 0.075, 0.3, 0, 0.0, 0.34); // guarda-mão
  for (let i = 0; i < 6; i++) p.box('dark', 0.06, 0.02, 0.014, 0, -0.01, 0.24 + i * 0.045);
  rail(p, 0.075, -0.16, 0.3);
  p.cyl('steel', 0.012, 0.012, 0.18, 0, 0.03, 0.56);
  p.cyl('dark', 0.019, 0.019, 0.05, 0, 0.03, 0.64);
  frontPost(p, 0.075, 0.48);
  p.box('body', 0.045, 0.09, 0.2, 0, -0.01, -0.27, -0.08); // coronha ajustável
  p.box('rubber', 0.05, 0.12, 0.03, 0, -0.02, -0.38);
  p.box('accent', 0.062, 0.025, 0.34, 0, 0.045, 0.05);
  gripAndTrigger(p, -0.1);
  curvedMag(p, 0.08, 0.2, 0.38);
}

function modelSmg(p: Parts): void {
  p.box('dark', 0.055, 0.095, 0.36, 0, 0.01, 0.04);
  p.box('body', 0.052, 0.07, 0.2, 0, 0.0, 0.27);
  rail(p, 0.07, -0.1, 0.24);
  p.cyl('steel', 0.011, 0.011, 0.1, 0, 0.03, 0.4);
  p.cyl('dark', 0.02, 0.02, 0.07, 0, 0.03, 0.44); // supressor curto de fábrica
  frontPost(p, 0.07, 0.32, true);
  p.box('rubber', 0.045, 0.08, 0.16, 0, -0.01, -0.22);
  p.box('accent', 0.058, 0.022, 0.26, 0, 0.04, 0.06);
  gripAndTrigger(p, -0.05);
  curvedMag(p, 0.07, 0.18, 0.3);
}

function modelShotgun(p: Parts): void {
  p.cyl('dark', 0.021, 0.021, 0.62, 0, 0.045, 0.2); // cano
  p.cyl('steel', 0.016, 0.016, 0.55, 0, 0.005, 0.17); // tubo do carregador
  p.box('dark', 0.055, 0.1, 0.22, 0, 0.0, -0.1); // receptor
  p.box('wood', 0.06, 0.065, 0.2, 0, -0.01, 0.24); // bomba de madeira
  for (let i = 0; i < 5; i++) p.box('dark', 0.064, 0.07, 0.012, 0, -0.01, 0.17 + i * 0.04);
  p.box('wood', 0.05, 0.11, 0.26, 0, -0.03, -0.32, -0.12); // coronha madeira
  p.box('rubber', 0.055, 0.13, 0.03, 0, -0.045, -0.45, -0.12);
  p.sphere('brass', 0.012, 0, 0.075, 0.5); // mira de grão
  gripAndTrigger(p, -0.12, 'wood');
}

function modelSniper(p: Parts): void {
  p.box('body', 0.055, 0.09, 0.5, 0, 0.0, 0.08);
  p.cyl('steel', 0.014, 0.017, 0.5, 0, 0.035, 0.55); // cano longo
  p.cyl('dark', 0.024, 0.024, 0.07, 0, 0.035, 0.8); // freio de boca
  for (let i = 0; i < 3; i++) p.box('dark', 0.052, 0.012, 0.014, 0, 0.035, 0.78 + i * 0.025);
  rail(p, 0.065, -0.12, 0.22);
  p.box('body', 0.05, 0.12, 0.3, 0, -0.03, -0.32, -0.06); // coronha com apoio de bochecha
  p.box('accent', 0.054, 0.04, 0.18, 0, 0.035, -0.34);
  p.box('rubber', 0.055, 0.14, 0.03, 0, -0.04, -0.48);
  p.cyl('steel', 0.008, 0.008, 0.07, 0.045, 0.02, -0.08, 0, 8); // ferrolho
  p.sphere('dark', 0.018, 0.085, 0.02, -0.08);
  for (const sx of [-0.05, 0.05]) p.cyl('dark', 0.006, 0.006, 0.2, sx, -0.13, 0.34, 0, 8); // bipé
  gripAndTrigger(p, -0.14);
  p.box('dark', 0.04, 0.11, 0.06, 0, -0.1, 0.02, 0.15); // carregador curto
}

function modelMiniUzi(p: Parts): void {
  // Mini Uzi original por silhueta pública: receptor compacto, cano curto
  // com porca, carregador reto dentro do punho e coronha dobrável fina.
  p.box('dark', 0.052, 0.085, 0.3, 0, 0.015, 0.02); // receptor
  p.box('body', 0.056, 0.028, 0.27, 0, 0.068, 0.01); // tampa superior
  p.box('steel', 0.058, 0.012, 0.2, 0, -0.032, 0.04); // trilho inferior
  p.cyl('steel', 0.011, 0.011, 0.11, 0, 0.035, 0.21); // cano curto
  p.cyl('dark', 0.024, 0.024, 0.045, 0, 0.035, 0.175); // porca do cano
  for (let i = 0; i < 3; i++) p.torus('steel', 0.025, 0.004, 0, 0.035, 0.16 + i * 0.016);
  frontPost(p, 0.075, 0.145, true); // mira dianteira com anel
  p.box('dark', 0.014, 0.045, 0.02, 0, 0.085, -0.105); // mira traseira
  p.box('steel', 0.02, 0.018, 0.055, 0, 0.09, -0.01); // alavanca de armar superior
  p.box('dark', 0.006, 0.035, 0.09, 0.029, 0.025, 0.02); // janela de ejeção
  p.cyl('steel', 0.008, 0.008, 0.035, -0.04, 0.0, -0.05, 0, 8); // seletor lateral
  p.box('rubber', 0.045, 0.14, 0.06, 0, -0.09, -0.02, 0.1); // punho
  p.box('dark', 0.038, 0.22, 0.05, 0, -0.2, -0.005, 0.06); // carregador reto no punho
  for (let i = 0; i < 3; i++) p.box('steel', 0.042, 0.01, 0.054, 0, -0.15 - i * 0.055, 0.0 + i * 0.003);
  p.box('dark', 0.046, 0.018, 0.06, 0, -0.315, 0.005); // base do carregador
  p.torus('dark', 0.03, 0.006, 0, -0.055, 0.045); // guarda-mato
  p.box('steel', 0.008, 0.04, 0.01, 0, -0.05, 0.035, 0.25); // gatilho
  for (const sx of [-0.024, 0.024]) p.cyl('steel', 0.006, 0.006, 0.17, sx, 0.01, -0.19);
  p.box('rubber', 0.055, 0.1, 0.025, 0, -0.01, -0.285); // coronha dobrável
  p.box('accent', 0.054, 0.014, 0.16, 0, -0.018, 0.08); // faixa do corpo
}

function modelPistol(p: Parts): void {
  p.box('dark', 0.04, 0.045, 0.2, 0, 0.035, 0.03); // ferrolho
  for (let i = 0; i < 4; i++) p.box('steel', 0.044, 0.04, 0.008, 0, 0.035, -0.055 + i * 0.016);
  p.box('body', 0.038, 0.04, 0.17, 0, -0.005, 0.02); // armação
  p.cyl('steel', 0.011, 0.011, 0.03, 0, 0.035, 0.14);
  p.box('dark', 0.008, 0.025, 0.01, 0, 0.07, 0.11);
  p.box('dark', 0.03, 0.02, 0.015, 0, 0.068, -0.06);
  p.box('accent', 0.042, 0.018, 0.12, 0, 0.012, 0.03);
  gripAndTrigger(p, -0.03);
}

const BUILDERS: Record<WeaponId, (p: Parts) => void> = {
  'mini-uzi': modelMiniUzi, pistola: modelPistol, xm8: modelXm8, rifle: modelRifle,
  mp5: modelMp5, mp40: modelMp40, smg: modelSmg,
  escopeta: modelShotgun, sniper: modelSniper,
};

/** Luneta 2x/4x/8x encaixada no trilho, tamanho cresce com o zoom. */
function addScope(p: Parts, def: WeaponDef, zoom: number): void {
  const spec = WEAPON_MODEL_SPECS[def.id];
  const len = zoom >= 8 ? 0.24 : zoom >= 4 ? 0.19 : 0.15;
  const r = zoom >= 8 ? 0.03 : zoom >= 4 ? 0.026 : 0.022;
  const y = spec.railY + 0.045;
  const z = def.id === 'sniper' ? 0.02 : 0.0;
  for (const dz of [-len * 0.32, len * 0.32]) {
    p.box('dark', 0.03, 0.045, 0.025, 0, spec.railY + 0.018, z + dz);
    p.torus('dark', r + 0.004, 0.007, 0, y, z + dz);
  }
  p.cyl('dark', r, r, len, 0, y, z);
  p.cyl('dark', r * 1.25, r, 0.035, 0, y, z + len / 2); // objetiva
  p.cyl('glass', r * 0.92, r * 0.92, 0.008, 0, y, z + len / 2 + 0.018);
  p.cyl('dark', r * 1.1, r * 0.9, 0.03, 0, y, z - len / 2); // ocular
  p.cyl('dark', 0.014, 0.014, 0.03, 0, y + r + 0.012, z, 0, 10); // torre de ajuste
}

export function buildWeaponMesh(
  def: WeaponDef, skinId = 'padrao', attachments: AttachmentId[] = [],
): THREE.Group {
  const skin = weaponSkinById(skinId);
  const standard = skin.id === 'padrao';
  const materials: Record<MatKey, THREE.Material> = {
    body: new THREE.MeshStandardMaterial({
      color: standard ? def.color : skin.body,
      roughness: standard ? 0.52 : 0.38, metalness: standard ? 0.35 : 0.55,
      emissive: standard ? 0x000000 : skin.emissive,
      emissiveIntensity: standard ? 0 : skin.emissiveIntensity * 0.55,
    }),
    accent: new THREE.MeshStandardMaterial({
      color: skin.accent, roughness: 0.34, metalness: 0.45,
      emissive: standard ? 0x000000 : skin.emissive,
      emissiveIntensity: standard ? 0 : skin.emissiveIntensity * 0.8,
    }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a1d21, roughness: 0.42, metalness: 0.72 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.3, metalness: 0.88 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x23262a, roughness: 0.88, metalness: 0.05 }),
    wood: new THREE.MeshStandardMaterial({
      color: standard ? 0x7c4a21 : skin.body, roughness: 0.72, metalness: 0.05,
      emissive: standard ? 0x000000 : skin.emissive,
      emissiveIntensity: standard ? 0 : skin.emissiveIntensity * 0.35,
    }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x1d4ed8, roughness: 0.08, metalness: 0.2,
      emissive: 0x2563eb, emissiveIntensity: 0.65,
    }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.28, metalness: 0.9 }),
  };
  const p = new Parts();
  BUILDERS[def.id](p);
  const spec = WEAPON_MODEL_SPECS[def.id];
  const zoom = attachments.includes('scope8') ? 8
    : attachments.includes('scope4') || attachments.includes('scope') ? 4
    : attachments.includes('scope2') ? 2 : 0;
  if (zoom > 0) addScope(p, def, zoom);
  else if (def.id === 'sniper') addScope(p, def, 4); // sniper já vem com luneta
  if (attachments.includes('silencer')) {
    p.cyl('dark', 0.026, 0.026, 0.17, 0, def.id === 'pistola' ? 0.035 : 0.03, spec.muzzleZ + 0.07);
    p.cyl('steel', 0.027, 0.027, 0.015, 0, def.id === 'pistola' ? 0.035 : 0.03, spec.muzzleZ + 0.15);
  }
  if (attachments.includes('mag') && def.id !== 'escopeta') {
    p.box('dark', 0.042, 0.09, 0.06, 0, -0.3, def.id === 'mp40' ? 0.1 : 0.13, 0.3);
  }
  const g = p.build(materials);
  g.name = `arma-realista-${def.id}`;
  g.userData.weaponId = def.id;
  g.userData.parts = p.count;
  g.userData.spec = spec;
  // v63 clarão em camadas (antes: um cone amarelo chapado via
  // setTimeout): núcleo branco-quente, língua laranja, estrela
  // lateral achatada e fumaça que sobe e dissipa. Tudo aditivo/
  // transparente, animado por vida no match (sem timer por tiro).
  const silenced = attachments.includes('silencer');
  const flashScale = silenced ? 0.32
    : def.id === 'escopeta' || def.id === 'sniper' ? 1.35
    : def.id === 'pistola' || def.id === 'mini-uzi' ? 0.72 : 1;
  const flash = new THREE.Group();
  flash.name = 'muzzle-flash';
  flash.position.set(0, def.id === 'pistola' ? 0.035 : 0.03,
    spec.muzzleZ + (silenced ? 0.17 : 0.03));
  flash.userData.flashScale = flashScale;
  flash.userData.silenced = silenced;
  const core = new THREE.Mesh(
    new THREE.ConeGeometry(0.055, 0.3, 8),
    new THREE.MeshBasicMaterial({
      color: 0xfff3c4, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  core.name = 'flash-core';
  core.rotation.x = Math.PI / 2;
  core.position.z = 0.13;
  const tongue = new THREE.Mesh(
    new THREE.ConeGeometry(0.11, 0.46, 8),
    new THREE.MeshBasicMaterial({
      color: 0xff8a1e, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  tongue.name = 'flash-tongue';
  tongue.rotation.x = Math.PI / 2;
  tongue.position.z = 0.2;
  const star = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.16, 4),
    new THREE.MeshBasicMaterial({
      color: 0xffc233, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  );
  star.name = 'flash-star';
  star.rotation.x = Math.PI / 2;
  star.rotation.y = Math.PI / 4;
  star.scale.set(1, 1, 0.32);
  star.position.z = 0.05;
  const smoke = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshBasicMaterial({
      color: 0xcfd4d8, transparent: true, opacity: 0, depthWrite: false,
    }),
  );
  smoke.name = 'flash-smoke';
  smoke.position.z = 0.24;
  flash.add(tongue, star, core, smoke);
  flash.visible = false;
  g.add(flash);
  // janela de ejeção p/ a cápsula sair do lugar certo da arma
  g.userData.ejectPort = {
    x: 0.045, y: 0.045, z: spec.grip.z + 0.13,
  };
  return g;
}
