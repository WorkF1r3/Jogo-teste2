// v49: Base Aérea Águia do Sul — aeroporto militar GRANDE original na nova
// ponta oeste: pista de 260 m, três hangares enormes com aviões decorativos
// dentro, aviões de vários tipos/tamanhos no pátio e na pista, tanque de
// guerra decorativo, torre, quartéis, tanques de combustível e cerca.
// Geometria fundida por material/célula + detalhe com LOD (celular fraco).
import * as THREE from 'three';
import { AIRPORT_CENTER, AIRPORT_LAYOUT, AIRPORT_NAME } from '../terrain.ts';
import { mergeStaticGroupMeshes } from './meshOptimizer.ts';

export interface AirportVisuals {
  group: THREE.Group;
  update: (elapsed: number, cameraPos?: { x: number; z: number }) => void;
  meshCount: () => number;
}

const M = (color: number, roughness = 0.65, metalness = 0.25): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const GLOW = (color: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({
  color, emissive: color, emissiveIntensity: 1.15, roughness: 0.3, metalness: 0,
});

type Parent = THREE.Object3D;
function box(p: Parent, w: number, h: number, d: number, mat: THREE.Material,
  x: number, y: number, z: number, rotY = 0, rotZ = 0, rotX = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rotX, rotY, rotZ);
  m.castShadow = h > 1.2; m.receiveShadow = true; p.add(m); return m;
}
function cyl(p: Parent, rt: number, rb: number, h: number, mat: THREE.Material,
  x: number, y: number, z: number, seg = 12, rotX = 0, rotZ = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rotX, 0, rotZ);
  m.castShadow = h > 1.2; m.receiveShadow = true; p.add(m); return m;
}
function cone(p: Parent, r: number, h: number, mat: THREE.Material,
  x: number, y: number, z: number, seg = 12, rotX = 0, rotZ = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rotX, 0, rotZ);
  m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
}
function beam(p: Parent, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): void {
  const dir = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 6), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  p.add(m);
}

/** Caça furtivo ORIGINAL (inspirado no formato geral, sem copiar modelo):
 *  fuselagem facetada, asas trapezoidais, caudas inclinadas, canopy dourado.
 *  Usado pilotável na pista e decorativo dentro do hangar. Frente = +Z. */
export function buildFighterJetMesh(bodyColor = 0x59636e): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CacaFurtivoOriginal';
  const body = M(bodyColor, 0.38, 0.55);
  const dark = M(0x23282e, 0.5, 0.5);
  const canopy = new THREE.MeshStandardMaterial({
    color: 0xd9a441, roughness: 0.08, metalness: 0.85,
    emissive: 0x5c3a05, emissiveIntensity: 0.35,
  });
  // fuselagem central facetada (caixas inclinadas) + nariz pontudo
  box(g, 2.5, 1.15, 9.5, body, 0, 1.35, -0.6);
  box(g, 1.7, 0.85, 4.6, body, 0, 1.25, 4.6, 0, 0, 0.06);
  cone(g, 0.62, 4.4, body, 0, 1.18, 8.6, 8, Math.PI / 2);
  box(g, 3.1, 0.9, 3.6, body, 0, 1.3, -5.4);
  // canopy em bolha alongada
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), canopy);
  can.scale.set(0.72, 0.52, 1.85); can.position.set(0, 2.02, 3.4); can.castShadow = true; g.add(can);
  box(g, 0.9, 0.5, 1.6, dark, 0, 1.78, 1.5);
  // asas trapezoidais enflechadas + pontas
  for (const s of [-1, 1]) {
    box(g, 6.4, 0.22, 3.4, body, s * 4.1, 1.18, -1.7, s * 0.5, s * -0.045);
    box(g, 2.6, 0.18, 1.7, body, s * 6.9, 1.32, -3.4, s * 0.55, s * -0.05);
    // entradas de ar laterais + míssil decorativo sob a asa
    box(g, 1.15, 0.95, 3.2, dark, s * 1.75, 1.05, 0.4, s * 0.1);
    cyl(g, 0.17, 0.17, 3.1, M(0xd8dde2, 0.4, 0.5), s * 4.4, 0.78, -0.9, 8, Math.PI / 2);
    cone(g, 0.17, 0.7, M(0xd8dde2, 0.4, 0.5), s * 4.4, 0.78, 1.0, 8, Math.PI / 2);
    // caudas verticais inclinadas + estabilizadores
    box(g, 0.2, 2.5, 2.5, body, s * 1.55, 2.55, -5.6, 0, s * -0.42, -0.18);
    box(g, 3.1, 0.18, 1.7, body, s * 2.6, 1.35, -6.2, s * 0.42, s * -0.08);
    // saídas dos motores com brilho
    cyl(g, 0.52, 0.62, 0.8, dark, s * 0.78, 1.3, -7.35, 10, Math.PI / 2);
    cyl(g, 0.4, 0.4, 0.16, GLOW(0x38bdf8), s * 0.78, 1.3, -7.78, 10, Math.PI / 2);
    // trem de pouso principal
    cyl(g, 0.09, 0.09, 0.95, dark, s * 1.35, 0.48, -1.4, 6);
    cyl(g, 0.42, 0.42, 0.3, dark, s * 1.35, 0.42, -1.4, 12, 0, Math.PI / 2);
  }
  cyl(g, 0.08, 0.08, 0.9, dark, 0, 0.45, 5.6, 6);
  cyl(g, 0.34, 0.34, 0.24, dark, 0, 0.34, 5.6, 12, 0, Math.PI / 2);
  // faixa e número decorativos originais
  box(g, 2.54, 0.24, 0.7, M(0xfacc15, 0.45, 0.3), 0, 1.62, -3.2);
  return g;
}

/** Avião cargueiro grande decorativo (hangar/pátio). Frente = +Z. */
function buildCargoPlane(scale = 1, color = 0x5d6b58): THREE.Group {
  const g = new THREE.Group(); g.name = 'AviaoCargueiroDecorativo';
  const body = M(color, 0.5, 0.4); const dark = M(0x23282e, 0.55, 0.4);
  const glass = M(0x183c52, 0.12, 0.6);
  cyl(g, 2.5, 2.5, 24, body, 0, 3.6, 0, 14, Math.PI / 2);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.5, 14, 10), body);
  nose.scale.set(1, 1, 1.25); nose.position.set(0, 3.6, 12); nose.castShadow = true; g.add(nose);
  box(g, 3.4, 1.1, 0.3, glass, 0, 4.9, 13.6, 0, 0, -0.35);
  box(g, 4.4, 2.2, 5.5, body, 0, 5.2, -11.5, 0, 0, 0.32); // cauda levantada
  box(g, 0.45, 6.4, 4.6, body, 0, 8.2, -13.4, 0, 0, -0.22);
  box(g, 11, 0.4, 3.2, body, 0, 7.6, -13.8);
  box(g, 30, 0.55, 4.6, body, 0, 6.15, 1.2); // asa alta enorme
  for (const s of [-1, 1]) for (const off of [5.2, 10.6]) {
    cyl(g, 1.05, 1.15, 4.4, dark, s * off, 5.15, 2.4, 12, Math.PI / 2);
    cyl(g, 0.82, 0.82, 0.25, M(0x11151a, 0.4, 0.6), s * off, 5.15, 4.65, 12, Math.PI / 2);
  }
  for (const s of [-1, 1]) {
    box(g, 1.1, 1.7, 6.5, body, s * 2.65, 1.55, -0.5);
    for (const dz of [-2.2, 0, 2.2]) cyl(g, 0.55, 0.55, 0.4, dark, s * 2.65, 0.55, dz - 0.5, 12, 0, Math.PI / 2);
  }
  cyl(g, 0.5, 0.5, 0.35, dark, 0, 0.5, 9.5, 12, 0, Math.PI / 2);
  box(g, 5.04, 0.7, 1.1, M(0xfacc15, 0.5, 0.3), 0, 4.5, -6);
  g.scale.setScalar(scale);
  return g;
}

/** Avião a hélice / treinador decorativo. Frente = +Z. */
function buildPropPlane(scale = 1, color = 0xb8c0c8, accent = 0xb91c1c): THREE.Group {
  const g = new THREE.Group(); g.name = 'AviaoHeliceDecorativo';
  const body = M(color, 0.42, 0.45); const dark = M(0x23282e, 0.55, 0.4);
  const glass = M(0x2b5d7d, 0.1, 0.6);
  cyl(g, 1.05, 0.72, 10.5, body, 0, 1.85, 0, 12, Math.PI / 2);
  cone(g, 0.55, 1.5, M(accent, 0.4, 0.4), 0, 1.85, 5.9, 10, Math.PI / 2);
  // hélice de 3 pás
  for (let i = 0; i < 3; i++) {
    const blade = box(g, 0.34, 3.7, 0.12, dark, 0, 1.85, 5.55);
    blade.rotation.z = (i / 3) * Math.PI * 2;
  }
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), glass);
  can.scale.set(0.78, 0.62, 1.7); can.position.set(0, 2.65, 1.1); g.add(can);
  box(g, 13.5, 0.28, 2.2, body, 0, 1.55, 0.7);
  box(g, 13.5, 0.3, 0.55, M(accent, 0.45, 0.35), 0, 1.58, -0.28);
  box(g, 0.28, 2.6, 1.9, M(accent, 0.45, 0.35), 0, 3.0, -4.9, 0, 0, -0.16);
  box(g, 4.6, 0.24, 1.5, body, 0, 2.15, -5.0);
  for (const s of [-1, 1]) {
    cyl(g, 0.08, 0.08, 1.1, dark, s * 1.25, 0.62, 1.7, 6, 0, s * 0.25);
    cyl(g, 0.46, 0.46, 0.3, dark, s * 1.42, 0.46, 1.7, 12, 0, Math.PI / 2);
  }
  cyl(g, 0.3, 0.3, 0.22, dark, 0, 0.3, -4.7, 10, 0, Math.PI / 2);
  g.scale.setScalar(scale);
  return g;
}

/** Tanque de guerra decorativo da base (esteiras, torre e canhão). */
function buildTank(): THREE.Group {
  const g = new THREE.Group(); g.name = 'TanqueDecorativoBase';
  const armor = M(0x4c5a3d, 0.62, 0.35); const dark = M(0x22271f, 0.8, 0.2);
  box(g, 3.5, 1.05, 7.4, armor, 0, 1.05, 0);
  box(g, 3.1, 0.75, 2.2, armor, 0, 1.25, 3.9, 0, 0, 0.42); // glacis inclinado
  for (const s of [-1, 1]) {
    box(g, 0.95, 1.25, 7.9, dark, s * 1.95, 0.72, 0); // esteira
    for (let i = 0; i < 6; i++) {
      cyl(g, 0.52, 0.52, 0.24, M(0x39422f, 0.7, 0.3), s * 2.46, 0.62, -3.1 + i * 1.24, 12, 0, Math.PI / 2);
    }
    box(g, 1.05, 0.28, 7.6, armor, s * 1.95, 1.48, 0); // saias laterais
  }
  const turret = cyl(g, 1.55, 1.95, 1.05, armor, 0, 2.05, -0.35, 10);
  turret.scale.z = 1.35;
  box(g, 2.2, 0.55, 2.6, armor, 0, 2.35, -0.5);
  cyl(g, 0.34, 0.34, 0.32, dark, -0.72, 2.72, -0.75, 10);
  box(g, 0.9, 0.42, 0.9, dark, 0.72, 2.68, 0.25);
  // canhão longo com freio de boca + metralhadora do teto
  cyl(g, 0.17, 0.21, 6.4, dark, 0, 2.32, 3.5, 10, Math.PI / 2 - 0.045);
  cyl(g, 0.3, 0.3, 0.85, dark, 0, 2.46, 6.35, 10, Math.PI / 2 - 0.045);
  cyl(g, 0.07, 0.07, 1.7, dark, 0.72, 3.05, 0.75, 6, Math.PI / 2 - 0.12);
  box(g, 2.7, 0.5, 1.1, dark, 0, 1.65, -3.85); // grade do motor
  return g;
}

function signTexture(lines: string[], bg = '#1c2b1e', fg = '#facc15'): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = fg; ctx.lineWidth = 10; ctx.strokeRect(14, 14, 996, 228);
  ctx.fillStyle = fg; ctx.textAlign = 'center';
  ctx.font = '900 82px sans-serif';
  ctx.fillText(lines[0], 512, lines.length > 1 ? 112 : 158);
  if (lines[1]) { ctx.font = '700 52px sans-serif'; ctx.fillStyle = '#e7e5e4'; ctx.fillText(lines[1], 512, 196); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildMilitaryAirport(): AirportVisuals {
  const group = new THREE.Group();
  group.name = 'BaseAereaAguiaDoSul';
  group.position.set(AIRPORT_CENTER.x, AIRPORT_CENTER.groundY, AIRPORT_CENTER.z);
  const statik = new THREE.Group(); statik.name = 'BaseAereaEstatica';
  const detail = new THREE.Group(); detail.name = 'BaseAereaDetalheLOD';
  group.add(statik, detail);
  const L = AIRPORT_LAYOUT;

  const concrete = M(0x9aa0a3, 0.92, 0.02);
  const asphalt = M(0x2e3338, 0.9, 0.03);
  const apronMat = M(0x7d858a, 0.9, 0.03);
  const white = M(0xf8fafc, 0.7, 0.02);
  const yellow = M(0xfacc15, 0.65, 0.05);
  const steel = M(0x5b6b7c, 0.38, 0.7);
  const dark = M(0x23282e, 0.6, 0.4);
  const olive = M(0x55624a, 0.72, 0.25);
  const hangarWall = M(0x8b95a1, 0.58, 0.45);
  const hangarRoof = M(0x66727e, 0.48, 0.55);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x9fd4f2, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.55,
  });

  // ---- pista GRANDE 260 m + taxiway + pátio de concreto ----
  box(statik, L.runway.width, 0.14, L.runway.length, asphalt, L.runway.x, 0.07, L.runway.z);
  box(statik, 15, 0.12, L.runway.length - 18, asphalt, -8, 0.06, 0); // taxiway
  box(statik, L.apron.width, 0.12, L.apron.length, apronMat, L.apron.x, 0.06, L.apron.z);
  for (const z of [-86, 0, 86]) box(statik, 26, 0.12, 13, asphalt, -16, 0.06, z); // ligações
  // marcações da pista: eixo tracejado, bordas, cabeceiras e números simples
  for (let z = -118; z <= 118; z += 14) box(detail, 0.85, 0.05, 7.5, white, L.runway.x, 0.17, z);
  for (const s of [-1, 1]) box(detail, 0.55, 0.05, L.runway.length - 4, white, L.runway.x + s * 15.6, 0.17, 0);
  for (const end of [-1, 1]) {
    for (let i = -3; i <= 3; i++) box(detail, 1.7, 0.05, 13, white, L.runway.x + i * 4.1, 0.17, end * 119);
    box(detail, 15, 0.05, 1.1, yellow, L.runway.x, 0.17, end * 108);
  }
  for (let z = -112; z <= 112; z += 16) box(detail, 0.55, 0.05, 7, yellow, -8, 0.15, z);
  // luzes de borda da pista (brilho barato, LOD)
  for (let z = -126; z <= 126; z += 18) {
    for (const s of [-1, 1]) {
      cyl(detail, 0.22, 0.3, 0.55, dark, L.runway.x + s * 18.4, 0.28, z, 8);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), GLOW(z % 36 === 0 ? 0xfacc15 : 0x7dd3fc));
      lamp.position.set(L.runway.x + s * 18.4, 0.72, z); detail.add(lamp);
    }
  }
  // heliponto no pátio
  cyl(statik, 9, 9, 0.14, concrete, 22, 0.08, -104, 28);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.32, 6, 36), yellow);
  ring.rotation.x = Math.PI / 2; ring.position.set(22, 0.2, -104); statik.add(ring);
  box(detail, 0.8, 0.06, 6.4, white, 19.8, 0.2, -104);
  box(detail, 0.8, 0.06, 6.4, white, 24.2, 0.2, -104);
  box(detail, 4.4, 0.06, 0.8, white, 22, 0.2, -104);

  // ---- três hangares ENORMES abertos, com avião decorativo dentro ----
  const hangarPlanes: THREE.Group[] = [];
  L.hangars.forEach((h, idx) => {
    const hg = new THREE.Group(); hg.position.set(h.x, 0, h.z); statik.add(hg);
    const hw = h.w / 2; const hd = h.d / 2;
    // piso interno + paredes laterais/fundo (frente aberta p/ entrar e loot)
    box(hg, h.w, 0.16, h.d, concrete, 0, 0.08, 0);
    box(hg, 0.7, h.h * 0.62, h.d, hangarWall, hw, h.h * 0.31, 0);
    box(hg, h.w, h.h * 0.62, 0.7, hangarWall, 0, h.h * 0.31, -hd);
    box(hg, h.w, h.h * 0.62, 0.7, hangarWall, 0, h.h * 0.31, hd);
    // pilares da boca + viga superior
    for (const s of [-1, 1]) box(hg, 1.4, h.h * 0.72, 1.4, steel, -hw, h.h * 0.36, s * (hd - 0.7));
    box(hg, 1.2, 2.2, h.d, steel, -hw, h.h * 0.72, 0);
    // telhado em arco segmentado (placas seguindo a curva)
    const segs = 9;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI; const a1 = ((i + 1) / segs) * Math.PI;
      const am = (a0 + a1) / 2;
      const rx = Math.cos(am) * hw; const ry = h.h * 0.58 + Math.sin(am) * h.h * 0.42;
      const chord = Math.hypot(Math.cos(a1) - Math.cos(a0), (Math.sin(a1) - Math.sin(a0)) * 0.72) * hw + 0.5;
      box(hg, chord, 0.42, h.d + 1.6, hangarRoof, rx, ry, 0, 0, am - Math.PI / 2);
    }
    // nervuras e janelas altas nas laterais
    for (let i = -2; i <= 2; i++) box(hg, 0.5, h.h * 0.6, 0.5, steel, hw + 0.45, h.h * 0.3, i * hd * 0.38);
    for (let i = -1; i <= 1; i++) box(hg, 0.18, 2.2, 6.5, glass, hw + 0.42, h.h * 0.48, i * 12);
    // porta corrediça aberta encostada + placa do hangar
    box(hg, 0.45, h.h * 0.58, hd * 0.92, olive, -hw - 0.8, h.h * 0.29, hd * 0.52);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 4.2),
      new THREE.MeshBasicMaterial({ map: signTexture([`HANGAR ${idx + 1}`, 'BASE AÉREA ÁGUIA DO SUL']) }),
    );
    sign.position.set(-hw - 0.75, h.h * 0.82, 0); sign.rotation.y = -Math.PI / 2; detail.add(sign);
    sign.position.x += h.x; sign.position.z += h.z;
    // avião decorativo DENTRO de cada hangar (tipos/tamanhos diferentes)
    let plane: THREE.Group;
    if (idx === 0) plane = buildCargoPlane(0.92, 0x5d6b58);
    else if (idx === 1) plane = buildFighterJetMesh(0x4b5563);
    else plane = buildPropPlane(1.45, 0xc7ced6, 0x1d4ed8);
    plane.position.set(h.x + (idx === 0 ? 2 : 0), 0.16, h.z);
    plane.rotation.y = -Math.PI / 2; // nariz p/ a boca do hangar (oeste)
    if (idx === 1) plane.scale.setScalar(1.35);
    statik.add(plane); hangarPlanes.push(plane);
    // caixas, barris e escada de manutenção dentro
    for (let i = 0; i < 5; i++) {
      box(detail, 2.2, 1.6, 2.2, M(0x8a6d3b, 0.85, 0.05), h.x + hw - 4 - (i % 2) * 2.6, 0.95, h.z - hd + 5 + i * 3.4, i * 0.35);
      cyl(detail, 0.75, 0.75, 1.9, olive, h.x + hw - 3, 1.1, h.z + hd - 4 - i * 2.1, 10);
    }
  });

  // ---- aviões decorativos no pátio/pista (vários tipos e tamanhos) ----
  const apronCargo = buildCargoPlane(1.08, 0x6b7280);
  apronCargo.position.set(8, 0.14, -88); apronCargo.rotation.y = Math.PI / 2; statik.add(apronCargo);
  const apronProp = buildPropPlane(1.25, 0xe8e2d4, 0x16a34a);
  apronProp.position.set(18, 0.14, 58); apronProp.rotation.y = -Math.PI / 2 + 0.25; statik.add(apronProp);
  const apronTrainer = buildPropPlane(0.95, 0xfacc15, 0x1e293b);
  apronTrainer.position.set(24, 0.14, 84); apronTrainer.rotation.y = -Math.PI / 2 - 0.2; statik.add(apronTrainer);
  const parkedFighter = buildFighterJetMesh(0x6b7280);
  parkedFighter.position.set(2, 0.14, 104); parkedFighter.rotation.y = Math.PI / 2; statik.add(parkedFighter);

  // ---- tanque de guerra decorativo guardando o portão ----
  const tank = buildTank();
  tank.position.set(82, 0.12, 24); tank.rotation.y = Math.PI / 2 + 0.35; statik.add(tank);
  const tank2 = buildTank();
  tank2.position.set(76, 0.12, -24); tank2.rotation.y = Math.PI / 2 - 0.3; statik.add(tank2);

  // ---- torre de controle alta com cabine de vidro e radar girando ----
  const tower = new THREE.Group(); tower.position.set(L.tower.x, 0, L.tower.z); statik.add(tower);
  box(tower, 9, 2.2, 9, concrete, 0, 1.1, 0);
  cyl(tower, 2.6, 3.6, 24, M(0xd6d3cd, 0.75, 0.1), 0, 14, 0, 12);
  cyl(tower, 5.6, 4.4, 4.6, glass, 0, 28.2, 0, 10);
  cyl(tower, 6.3, 6.3, 0.8, dark, 0, 30.8, 0, 10);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    box(tower, 0.35, 4.4, 0.35, steel, Math.cos(a) * 5.35, 28.2, Math.sin(a) * 5.35);
  }
  box(tower, 4.6, 5.5, 0.5, dark, 0, 3.8, 4.6);
  const radar = new THREE.Group(); radar.position.set(L.tower.x, 32.6, L.tower.z); detail.add(radar);
  cyl(radar, 0.35, 0.5, 2.2, steel, 0, -0.8, 0, 8);
  box(radar, 7.5, 1.5, 0.45, M(0xe2e8f0, 0.45, 0.4), 0, 0.75, 0, 0, 0, 0.16);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), GLOW(0xef4444));
  beacon.position.set(L.tower.x, 34.6, L.tower.z); detail.add(beacon);

  // ---- quartéis/barracas militares + prédio de comando ----
  for (const [bi, b] of L.barracks.entries()) {
    const bg = new THREE.Group(); bg.position.set(b.x, 0, b.z); statik.add(bg);
    box(bg, 30, 6.5, 15, M(0xcfc4a8, 0.85, 0.05), 0, 3.25, 0);
    box(bg, 32, 0.7, 17, olive, 0, 6.85, 0);
    box(bg, 30, 2.4, 15, olive, 0, 8.1, 0, 0, 0, 0); // platibanda
    for (let i = -3; i <= 3; i++) {
      box(bg, 2.6, 2.1, 0.22, glass, i * 4.1, 4.1, -7.62);
      box(bg, 2.6, 2.1, 0.22, glass, i * 4.1, 4.1, 7.62);
    }
    box(bg, 3.2, 4.4, 0.35, dark, 0, 2.2, bi === 2 ? -7.65 : 7.65);
    box(detail, 34, 0.14, 19, concrete, b.x, 0.07, b.z);
  }
  // tanques de combustível + tubulação
  for (let i = 0; i < 3; i++) {
    cyl(statik, 5.2, 5.2, 7.5, M(0xb9c0c7, 0.45, 0.55), L.fuel.x, 3.75, L.fuel.z + i * 13, 18);
    cyl(statik, 5.35, 5.35, 0.5, olive, L.fuel.x, 7.7, L.fuel.z + i * 13, 18);
    box(detail, 10.6, 0.35, 0.35, steel, L.fuel.x, 1.1, L.fuel.z + i * 13);
  }
  // caixas/contêineres militares no pátio
  const crateColors = [0x55624a, 0x6b7280, 0x8a6d3b, 0x475569];
  for (let i = 0; i < 14; i++) {
    const cx = 34 + (i % 4) * 7.5; const cz = -58 + Math.floor(i / 4) * 34 + (i % 2) * 4;
    box(detail, 6.2, 2.7, 2.7, M(crateColors[i % 4], 0.7, 0.3), cx, 1.5 + (i % 5 === 0 ? 2.7 : 0), cz, (i % 3) * 0.12);
  }
  // biruta (manga de vento)
  cyl(detail, 0.14, 0.2, 9, steel, -18, 4.5, -126, 8);
  cone(detail, 0.85, 3.6, M(0xf97316, 0.7, 0.02), -15.9, 8.6, -126, 10, 0, Math.PI / 2);

  // ---- cerca militar perimetral com portão leste + torres de guarda ----
  const F = L.fence;
  const fenceMat = M(0x3f4a3a, 0.55, 0.5);
  const post = (x: number, z: number): void => { cyl(detail, 0.14, 0.14, 3.4, fenceMat, x, 1.7, z, 6); };
  for (let x = F.minX; x <= F.maxX; x += 8) { post(x, F.minZ); post(x, F.maxZ); }
  for (let z = F.minZ; z <= F.maxZ; z += 8) {
    post(F.minX, z);
    if (Math.abs(z) > 9) post(F.maxX, z); // vão do portão
  }
  const rail = (x1: number, z1: number, x2: number, z2: number, y: number): void =>
    beam(detail, new THREE.Vector3(x1, y, z1), new THREE.Vector3(x2, y, z2), 0.07, fenceMat);
  for (const y of [1.1, 2.2, 3.25]) {
    rail(F.minX, F.minZ, F.maxX, F.minZ, y);
    rail(F.minX, F.maxZ, F.maxX, F.maxZ, y);
    rail(F.minX, F.minZ, F.minX, F.maxZ, y);
    rail(F.maxX, F.minZ, F.maxX, -9, y);
    rail(F.maxX, 9, F.maxX, F.maxZ, y);
  }
  // portão aberto + guarita + placa da base
  for (const s of [-1, 1]) {
    box(statik, 1.2, 5.2, 1.2, concrete, F.maxX, 2.6, s * 9.5);
    box(detail, 7.5, 3.1, 0.22, fenceMat, F.maxX + 3.2, 1.65, s * 13.2, s * 0.7);
  }
  box(statik, 5.5, 4.2, 5.5, M(0xcfc4a8, 0.85, 0.05), F.maxX - 6, 2.1, 15);
  box(statik, 6.4, 0.5, 6.4, olive, F.maxX - 6, 4.45, 15);
  box(detail, 4.4, 1.7, 0.2, glass, F.maxX - 6, 3.1, 12.2);
  const gateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 6.5),
    new THREE.MeshBasicMaterial({ map: signTexture([AIRPORT_NAME.toUpperCase(), 'AEROPORTO MILITAR · ACESSO RESTRITO']) }),
  );
  gateSign.position.set(F.maxX + 1.2, 7.6, 0); gateSign.rotation.y = Math.PI / 2; detail.add(gateSign);
  box(detail, 0.5, 5.4, 0.5, steel, F.maxX + 0.6, 2.7, -11);
  box(detail, 0.5, 5.4, 0.5, steel, F.maxX + 0.6, 2.7, 11);
  // torres de guarda nos cantos
  for (const [tx, tz] of [[F.minX + 6, F.minZ + 6], [F.minX + 6, F.maxZ - 6], [F.maxX - 6, F.minZ + 6], [F.maxX - 6, F.maxZ - 6]] as const) {
    for (const [ox, oz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]] as const) {
      beam(statik, new THREE.Vector3(tx + ox, 0, tz + oz), new THREE.Vector3(tx + ox * 0.62, 9, tz + oz * 0.62), 0.22, steel);
    }
    box(statik, 5.6, 0.5, 5.6, dark, tx, 9.2, tz);
    box(statik, 4.6, 2.5, 4.6, olive, tx, 10.7, tz);
    box(detail, 4.7, 1.15, 4.7, glass, tx, 11.35, tz);
    cone(statik, 4.3, 1.9, dark, tx, 13.1, tz, 4, 0, 0);
  }
  // postes de luz do pátio
  for (const [lx, lz] of [[-16, -104], [-16, 104], [34, -104], [34, 104], [44, 0]] as const) {
    cyl(detail, 0.18, 0.26, 11, steel, lx, 5.5, lz, 8);
    box(detail, 3.4, 0.4, 0.7, dark, lx, 11.1, lz);
    for (const s of [-1.2, 0, 1.2]) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), GLOW(0xfff2c4));
      lamp.position.set(lx + s, 10.8, lz); detail.add(lamp);
    }
  }

  mergeStaticGroupMeshes(statik, undefined, 90);
  mergeStaticGroupMeshes(detail, (o) => o === radar || o === beacon, 90);

  let meshes = 0;
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes++; });
  return {
    group,
    meshCount: () => meshes,
    update: (elapsed, cameraPos) => {
      radar.rotation.y = elapsed * 0.9;
      (beacon.material as THREE.MeshStandardMaterial).emissiveIntensity =
        (Math.sin(elapsed * 4.2) > 0.35 ? 2.2 : 0.15);
      if (cameraPos) {
        const d = Math.hypot(cameraPos.x - AIRPORT_CENTER.x, cameraPos.z - AIRPORT_CENTER.z);
        detail.visible = d < 430; // LOD: detalhe some de longe (celular fraco)
        group.visible = d < 1050;
      }
    },
  };
}
