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

/** Asa/superfície plana extrudada de um polígono [x,z] (frente = +Z). */
function flatWing(p: Parent, points: [number, number][], thickness: number,
  mat: THREE.Material, y: number): THREE.Mesh {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => { if (i === 0) shape.moveTo(x, z); else shape.lineTo(x, z); });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.09, bevelSegments: 1 });
  geo.rotateX(Math.PI / 2); // shape Y -> Z, extrusão -> -Y
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y + thickness / 2;
  m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
}
/** Deriva vertical extrudada de um polígono [z,y], espessura em X. */
function verticalFin(p: Parent, points: [number, number][], thickness: number,
  mat: THREE.Material, x: number, cantZ = 0): THREE.Mesh {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => { if (i === 0) shape.moveTo(z, y); else shape.lineTo(z, y); });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.05, bevelSegments: 1 });
  geo.rotateY(Math.PI / 2); // shape X -> -Z... compensa espelhando abaixo
  geo.scale(1, 1, -1);
  const m = new THREE.Mesh(geo, mat);
  m.position.x = x - thickness / 2;
  m.rotation.z = cantZ;
  m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
}
/** Fuselagem torneada (lathe) de perfil [raio,z], achatada em Y. */
function latheBody(p: Parent, profile: [number, number][], mat: THREE.Material,
  y: number, flattenY = 0.82, seg = 20): THREE.Mesh {
  const pts = profile.map(([r, z]) => new THREE.Vector2(Math.max(0.02, r), z));
  const geo = new THREE.LatheGeometry(pts, seg);
  geo.rotateX(Math.PI / 2); // eixo Y do lathe -> Z (frente +Z se perfil crescente)
  geo.scale(1, flattenY, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y; m.castShadow = true; m.receiveShadow = true; p.add(m); return m;
}
function wheel(p: Parent, x: number, y: number, z: number, r: number, w: number,
  tire: THREE.Material, hub: THREE.Material): void {
  const t = new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, r * 0.3, 9, 18), tire);
  t.rotation.y = Math.PI / 2; t.position.set(x, y, z); t.castShadow = true; p.add(t);
  cyl(p, r * 0.42, r * 0.42, w, hub, x, y, z, 12, 0, Math.PI / 2);
}
function navLight(p: Parent, x: number, y: number, z: number, color: number): void {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), GLOW(color));
  m.position.set(x, y, z); p.add(m);
}

/** Caça furtivo ORIGINAL v50 (inspirado no formato geral, sem copiar
 *  modelo): fuselagem torneada achatada, asas trapezoidais extrudadas,
 *  derivas inclinadas, canopy dourado com moldura, entradas de ar,
 *  bocais com pétalas, trem de pouso com rodas. Frente = +Z. */
export function buildFighterJetMesh(bodyColor = 0x59636e): THREE.Group {
  const g = new THREE.Group();
  g.name = 'CacaFurtivoOriginal';
  const body = M(bodyColor, 0.34, 0.6);
  const bodyLight = M(new THREE.Color(bodyColor).offsetHSL(0, 0, 0.09).getHex(), 0.36, 0.58);
  const dark = M(0x1e2329, 0.48, 0.55);
  const tire = M(0x14171b, 0.9, 0.05);
  const hub = M(0xb9c0c7, 0.35, 0.7);
  const canopy = new THREE.MeshStandardMaterial({
    color: 0xd9a441, roughness: 0.06, metalness: 0.9,
    emissive: 0x5c3a05, emissiveIntensity: 0.4,
  });
  // fuselagem torneada: nariz fino -> dorso largo -> cauda
  latheBody(g, [
    [0.03, -7.6], [0.95, -7.4], [1.32, -5.6], [1.42, -2.6], [1.34, 0.6],
    [1.16, 3.2], [0.88, 5.4], [0.48, 7.3], [0.12, 8.5], [0.02, 8.9],
  ], body, 1.5, 0.7, 22);
  // chines (linhas furtivas do nariz) + espinha dorsal
  flatWing(g, [[-1.55, 1.2], [0, 6.4], [1.55, 1.2], [1.1, -0.6], [-1.1, -0.6]], 0.34, bodyLight, 1.62);
  box(g, 0.72, 0.42, 6.8, bodyLight, 0, 2.28, -2.2, 0, 0, 0.03);
  cyl(g, 0.035, 0.035, 1.3, dark, 0, 1.45, 9.4, 6, Math.PI / 2); // tubo pitot
  // canopy em bolha com moldura e assento visível
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), canopy);
  can.scale.set(0.62, 0.42, 1.45); can.position.set(0, 2.14, 3.7); can.castShadow = true; g.add(can);
  box(g, 0.5, 0.62, 0.8, dark, 0, 2.0, 2.45, 0, 0, -0.25);
  for (const dz of [2.5, 3.7, 4.85]) {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.055, 6, 16, Math.PI), dark);
    frame.position.set(0, 2.16, dz); frame.scale.y = 0.78; g.add(frame);
  }
  // asas trapezoidais extrudadas + flaperons + pontas
  flatWing(g, [
    [-1.25, 0.9], [-7.5, -2.7], [-7.5, -4.3], [-1.45, -5.5],
    [1.45, -5.5], [7.5, -4.3], [7.5, -2.7], [1.25, 0.9],
  ], 0.2, body, 1.34);
  for (const s of [-1, 1]) {
    flatWing(g, [[s * 2.2, -5.35], [s * 7.3, -4.35], [s * 7.3, -5.05], [s * 2.2, -6.05]], 0.14, bodyLight, 1.3);
    // entrada de ar com boca escura e lábio
    box(g, 1.05, 0.92, 3.4, body, s * 1.72, 1.18, 0.55, s * 0.07);
    box(g, 0.92, 0.74, 0.18, M(0x0b0e12, 0.85, 0.2), s * 1.82, 1.2, 2.28, s * 0.07);
    // míssil sob a asa com aletas
    cyl(g, 0.16, 0.16, 3.2, M(0xd8dde2, 0.38, 0.5), s * 4.5, 0.92, -1.1, 10, Math.PI / 2);
    cone(g, 0.16, 0.75, M(0xd8dde2, 0.38, 0.5), s * 4.5, 0.92, 0.85, 10, Math.PI / 2);
    for (let f = 0; f < 4; f++) {
      const fin = box(g, 0.05, 0.52, 0.6, dark, s * 4.5, 0.92, -2.45);
      fin.rotation.z = (f / 4) * Math.PI * 2;
    }
    box(g, 0.16, 0.34, 1.1, dark, s * 4.5, 1.22, -1.2);
    // derivas verticais inclinadas extrudadas + lemes
    verticalFin(g, [[-3.9, 1.7], [-5.1, 4.35], [-6.15, 4.35], [-6.9, 1.7]], 0.2, body, s * 1.62, s * -0.36);
    verticalFin(g, [[-5.15, 3.55], [-5.55, 4.35], [-6.15, 4.35], [-6.35, 3.55]], 0.26, M(0xfacc15, 0.45, 0.3), s * 1.62, s * -0.36);
    // estabilizadores horizontais
    flatWing(g, [[s * 1.3, -4.9], [s * 4.5, -6.3], [s * 4.5, -7.4], [s * 1.3, -7.5]], 0.16, body, 1.5);
    // bocal do motor: anel, pétalas e brilho interno
    cyl(g, 0.58, 0.5, 0.95, dark, s * 0.8, 1.48, -7.55, 14, Math.PI / 2);
    for (let f = 0; f < 8; f++) {
      const a = (f / 8) * Math.PI * 2;
      box(g, 0.3, 0.08, 0.7, M(0x39414b, 0.4, 0.7),
        s * 0.8 + Math.cos(a) * 0.5, 1.48 + Math.sin(a) * 0.5, -7.95, 0, a, 0.14);
    }
    cyl(g, 0.38, 0.38, 0.14, GLOW(0x38bdf8), s * 0.8, 1.48, -7.98, 14, Math.PI / 2);
    // trem principal com amortecedor, porta e roda de verdade
    cyl(g, 0.1, 0.12, 1.0, hub, s * 1.5, 0.62, -1.5, 8, 0, s * 0.18);
    box(g, 0.08, 0.95, 1.5, bodyLight, s * 1.78, 0.78, -1.5);
    wheel(g, s * 1.62, 0.46, -1.5, 0.46, 0.3, tire, hub);
    navLight(g, s * 7.5, 1.42, -3.5, s < 0 ? 0x22c55e : 0xef4444);
  }
  cyl(g, 0.09, 0.11, 0.95, hub, 0, 0.55, 5.9, 8, 0.16);
  wheel(g, 0, 0.36, 6.05, 0.36, 0.22, tire, hub);
  box(g, 0.7, 0.08, 1.7, bodyLight, 0, 1.05, 5.7);
  // linhas de painel + faixa dorsal + cocares originais nas asas
  for (const dz of [-4.4, -1.2, 1.8]) box(g, 2.5, 0.05, 0.09, dark, 0, 2.34, dz);
  box(g, 0.5, 0.1, 3.4, M(0xfacc15, 0.45, 0.3), 0, 2.52, -3.4);
  for (const s of [-1, 1]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20), M(0x1d4ed8, 0.5, 0.3));
    disc.rotation.x = -Math.PI / 2; disc.position.set(s * 5.6, 1.47, -3.55); g.add(disc);
    const star = new THREE.Mesh(new THREE.CircleGeometry(0.3, 5), M(0xfacc15, 0.5, 0.3));
    star.rotation.x = -Math.PI / 2; star.position.set(s * 5.6, 1.49, -3.55); g.add(star);
  }
  return g;
}

/** Avião cargueiro grande decorativo v50. Frente = +Z. */
function buildCargoPlane(scale = 1, color = 0x5d6b58): THREE.Group {
  const g = new THREE.Group(); g.name = 'AviaoCargueiroDecorativo';
  const body = M(color, 0.44, 0.45); const dark = M(0x23282e, 0.55, 0.4);
  const tire = M(0x14171b, 0.9, 0.05); const hub = M(0xb9c0c7, 0.35, 0.7);
  const glass = M(0x183c52, 0.1, 0.65);
  latheBody(g, [
    [0.4, -14.5], [1.9, -13.6], [2.55, -10.5], [2.65, -4], [2.65, 6],
    [2.45, 10.5], [1.85, 13.2], [0.9, 14.8], [0.15, 15.4],
  ], body, 3.9, 0.96, 24);
  // cabine de vidro curva + janelinhas laterais
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(2.1, 18, 12), glass);
  cockpit.scale.set(0.92, 0.62, 1.05); cockpit.position.set(0, 5.15, 12.2); g.add(cockpit);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) box(g, 0.14, 0.55, 0.72, glass, s * 2.62, 4.75, 7.5 - i * 1.85);
    box(g, 0.16, 2.3, 1.25, dark, s * 2.6, 3.5, 9.6); // porta
    box(g, 0.14, 0.62, 17, M(0xfacc15, 0.5, 0.3), s * 2.64, 3.55, -0.5); // faixa
  }
  // asa alta trapezoidal extrudada + flaps
  flatWing(g, [[-16.5, -0.6], [-3, 3.4], [3, 3.4], [16.5, -0.6], [16.5, -2.5], [3, -2.2], [-3, -2.2], [-16.5, -2.5]], 0.42, body, 6.55);
  box(g, 5.6, 1.15, 6.4, body, 0, 6.9, 0.4); // carenagem central
  for (const s of [-1, 1]) for (const off of [5.4, 11]) {
    // nacelle torneada + anel de entrada + fan + spinner
    const nac = new THREE.Group(); nac.position.set(s * off, 5.35, 1.9); g.add(nac);
    latheBody(nac, [[0.55, -2.6], [1.02, -1.8], [1.12, 0.4], [1.02, 2.0], [0.9, 2.5]], dark, 0, 1, 18);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.16, 8, 20), hub);
    ring.position.z = 2.5; nac.add(ring);
    cyl(nac, 0.86, 0.86, 0.18, M(0x0b0e12, 0.7, 0.4), 0, 0, 2.42, 18, Math.PI / 2);
    for (let f = 0; f < 9; f++) {
      const blade = box(nac, 0.16, 1.5, 0.08, hub, 0, 0, 2.52);
      blade.rotation.z = (f / 9) * Math.PI * 2;
    }
    cone(nac, 0.34, 0.9, hub, 0, 0, 2.75, 12, Math.PI / 2);
    box(g, 0.5, 1.15, 2.6, body, s * off, 6.25, 0.9); // pilone
  }
  // cauda: deriva extrudada, estabilizador em T e rampa traseira
  verticalFin(g, [[-10.2, 5.6], [-12.4, 11.6], [-14.3, 11.6], [-14.8, 5.4]], 0.5, body, 0);
  box(g, 0.56, 2.2, 1.7, M(0xfacc15, 0.5, 0.3), 0, 10.2, -13.5);
  flatWing(g, [[-6.2, -14.9], [-0.8, -13.2], [0.8, -13.2], [6.2, -14.9], [6.2, -16.1], [-6.2, -16.1]], 0.34, body, 11.55);
  box(g, 4.3, 0.5, 5.6, dark, 0, 2.15, -12.6, 0, 0, 0.38); // rampa de carga
  // trem de pouso: bogies laterais com 3 rodas + nariz duplo
  for (const s of [-1, 1]) {
    box(g, 1.25, 1.9, 7.2, body, s * 2.85, 1.75, -0.5);
    for (const dz of [-2.9, -0.5, 1.9]) wheel(g, s * 3.15, 0.62, dz, 0.62, 0.42, tire, hub);
    navLight(g, s * 16.5, 6.6, -1.5, s < 0 ? 0x22c55e : 0xef4444);
  }
  cyl(g, 0.14, 0.16, 1.5, hub, 0, 1.25, 11.4, 8, 0.12);
  wheel(g, -0.34, 0.5, 11.55, 0.5, 0.3, tire, hub);
  wheel(g, 0.34, 0.5, 11.55, 0.5, 0.3, tire, hub);
  cyl(g, 0.05, 0.09, 1.6, dark, 0, 7.3, 7.8, 6, -0.35); // antena
  g.scale.setScalar(scale);
  return g;
}

/** Avião a hélice / treinador decorativo v50. Frente = +Z. */
function buildPropPlane(scale = 1, color = 0xb8c0c8, accent = 0xb91c1c): THREE.Group {
  const g = new THREE.Group(); g.name = 'AviaoHeliceDecorativo';
  const body = M(color, 0.38, 0.5); const dark = M(0x23282e, 0.55, 0.4);
  const tire = M(0x14171b, 0.9, 0.05); const hub = M(0xb9c0c7, 0.35, 0.7);
  const glass = M(0x2b5d7d, 0.08, 0.65);
  const accentMat = M(accent, 0.42, 0.4);
  latheBody(g, [
    [0.12, -5.6], [0.52, -4.6], [0.88, -2.4], [1.05, 0.4], [1.08, 2.8],
    [0.98, 4.6], [0.72, 5.7], [0.3, 6.25],
  ], body, 1.95, 0.92, 20);
  cyl(g, 0.98, 1.04, 1.15, accentMat, 0, 1.95, 5.15, 18, Math.PI / 2); // capô
  cone(g, 0.42, 1.25, accentMat, 0, 1.95, 6.55, 14, Math.PI / 2); // spinner
  for (let i = 0; i < 3; i++) {
    const blade = flatWing(g, [[-0.17, 0], [0.2, 0.35], [0.13, 2.05], [-0.13, 2.05]], 0.09, dark, 0);
    blade.position.set(0, 1.95, 6.05);
    blade.rotation.x = Math.PI / 2;
    blade.rotation.y = (i / 3) * Math.PI * 2;
    box(g, 0.3, 0.5, 0.1, M(0xfacc15, 0.5, 0.3),
      Math.sin((i / 3) * Math.PI * 2) * 1.85, 1.95 + Math.cos((i / 3) * Math.PI * 2) * 1.85, 6.08,
      0, (i / 3) * Math.PI * 2);
  }
  const can = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 11), glass);
  can.scale.set(0.74, 0.6, 1.85); can.position.set(0, 2.78, 0.9); can.castShadow = true; g.add(can);
  for (const dz of [-0.55, 0.9, 2.3]) {
    const frame = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.05, 6, 16, Math.PI), dark);
    frame.position.set(0, 2.72, dz); frame.scale.y = 0.85; g.add(frame);
  }
  flatWing(g, [[-7.1, 0.1], [-1.1, 1.65], [1.1, 1.65], [7.1, 0.1], [7.1, -1.05], [1.1, -0.75], [-1.1, -0.75], [-7.1, -1.05]], 0.2, body, 1.62);
  for (const s of [-1, 1]) {
    box(g, 4.6, 0.1, 0.5, accentMat, s * 4.4, 1.78, -0.72, s * -0.06);
    cyl(g, 0.09, 0.11, 1.25, hub, s * 1.45, 0.72, 1.55, 8, 0, s * 0.22);
    box(g, 0.55, 1.15, 1.7, accentMat, s * 1.62, 0.72, 1.55); // carenagem da roda
    wheel(g, s * 1.62, 0.48, 1.55, 0.48, 0.3, tire, hub);
    navLight(g, s * 7.1, 1.72, -0.4, s < 0 ? 0x22c55e : 0xef4444);
    box(g, 0.14, 0.4, 5.4, accentMat, s * 1.02, 2.05, -1.4); // faixa lateral
  }
  verticalFin(g, [[-3.9, 2.3], [-4.9, 4.35], [-5.75, 4.35], [-5.9, 2.2]], 0.24, accentMat, 0);
  flatWing(g, [[-2.7, -5.15], [-0.5, -4.35], [0.5, -4.35], [2.7, -5.15], [2.7, -6.0], [-2.7, -6.0]], 0.16, body, 2.42);
  cyl(g, 0.07, 0.09, 0.75, hub, 0, 0.62, -5.1, 6, -0.3);
  wheel(g, 0, 0.3, -5.25, 0.3, 0.2, tire, hub);
  cyl(g, 0.09, 0.09, 0.9, dark, 0.72, 1.35, 4.9, 8, Math.PI / 2 - 0.25); // escapamento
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
  const glass = new THREE.MeshStandardMaterial({
    color: 0x9fd4f2, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.55,
  });

  // ---- pista GRANDE 260 m + taxiway + pátio de concreto ----
  // v61 (pista piscando na divisa de duas cores): o pátio invadia
  // 12,5 m por baixo da taxiway com o topo EXATAMENTE na mesma altura
  // (0,12) em outra cor = z-fighting na faixa inteira. Pavimento sem
  // sobreposição coplanar: pista -53..-19, ligação -29..-15,5,
  // taxiway -15,5..-0,5, pátio -0,5..41 — encosta, não sobrepõe.
  box(statik, L.runway.width, 0.14, L.runway.length, asphalt, L.runway.x, 0.07, L.runway.z);
  box(statik, 15, 0.12, L.runway.length - 18, asphalt, -8, 0.06, 0); // taxiway
  box(statik, 41.5, 0.12, L.apron.length, apronMat, 20.25, 0.06, L.apron.z); // pátio sem invadir a taxiway
  for (const z of [-86, 0, 86]) box(statik, 13.5, 0.12, 13, asphalt, -22.25, 0.06, z); // ligações pista→taxiway
  box(detail, 0.4, 0.05, L.apron.length - 4, yellow, -0.5, 0.15, 0); // divisa taxiway/pátio limpa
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
  cyl(statik, 9, 9, 0.14, concrete, 22, 0.11, -104, 28); // topo 0,18: degrau claro sobre o pátio
  const ring = new THREE.Mesh(new THREE.TorusGeometry(7.6, 0.32, 6, 36), yellow);
  ring.rotation.x = Math.PI / 2; ring.position.set(22, 0.23, -104); statik.add(ring);
  box(detail, 0.8, 0.06, 6.4, white, 19.8, 0.23, -104);
  box(detail, 0.8, 0.06, 6.4, white, 24.2, 0.23, -104);
  box(detail, 4.4, 0.06, 0.8, white, 22, 0.23, -104);

  // ---- três hangares ENORMES em arco contínuo, avião decorativo dentro ----
  // v50: casca cilíndrica única (meio-cano achatado) em vez das 9 placas
  // espaçadas que pareciam monte de telhado solto; nervuras acompanham o
  // arco, claraboias, porta corrediça, luz interna e piso marcado.
  const hangarPlanes: THREE.Group[] = [];
  const shellMat = new THREE.MeshStandardMaterial({
    color: 0x7e8b99, roughness: 0.42, metalness: 0.62, side: THREE.DoubleSide,
  });
  const shellInnerMat = new THREE.MeshStandardMaterial({
    color: 0x59636e, roughness: 0.62, metalness: 0.4, side: THREE.DoubleSide,
  });
  L.hangars.forEach((h, idx) => {
    const hg = new THREE.Group(); hg.position.set(h.x, 0, h.z); statik.add(hg);
    const hw = h.w / 2; const hd = h.d / 2;
    const wallH = h.h * 0.34; // pé-direito reto antes do arco
    const archH = h.h - wallH;
    // piso interno de concreto com juntas e faixa guia amarela
    box(hg, h.w, 0.16, h.d, concrete, 0, 0.1, 0); // topo 0,18 = slab de apoio, acima do pátio
    for (let i = -2; i <= 2; i++) box(detail, h.w - 2, 0.04, 0.22, dark, h.x, 0.2, h.z + i * hd * 0.42);
    box(detail, h.w - 4, 0.045, 0.55, yellow, h.x, 0.21, h.z);
    box(detail, 0.55, 0.045, h.d - 4, yellow, h.x - hw + 3.2, 0.21, h.z);
    // paredes retas: fundo leste + laterais norte/sul (boca oeste aberta)
    box(hg, 0.7, wallH, h.d, hangarWall, hw, wallH / 2, 0);
    box(hg, h.w, wallH, 0.7, hangarWall, 0, wallH / 2, -hd);
    box(hg, h.w, wallH, 0.7, hangarWall, 0, wallH / 2, hd);
    // corrugação vertical das paredes + janelas altas com moldura
    for (let i = -5; i <= 5; i++) {
      box(detail, 0.32, wallH, 0.32, steel, h.x + hw + 0.42, wallH / 2, h.z + i * hd * 0.17);
      box(detail, 0.32, wallH, 0.32, steel, h.x + i * hw * 0.17, wallH / 2, h.z - hd - 0.42);
      box(detail, 0.32, wallH, 0.32, steel, h.x + i * hw * 0.17, wallH / 2, h.z + hd + 0.42);
    }
    for (let i = -1; i <= 1; i++) {
      box(detail, 0.2, 2.0, 6.2, glass, h.x + hw + 0.45, wallH * 0.68, h.z + i * 12);
      box(detail, 6.2, 2.0, 0.2, glass, h.x + i * 14, wallH * 0.68, h.z - hd - 0.45);
      box(detail, 6.2, 2.0, 0.2, glass, h.x + i * 14, wallH * 0.68, h.z + hd + 0.45);
    }
    // casca em arco CONTÍNUA: meio-cilindro achatado, fora e dentro
    const shellGeo = new THREE.CylinderGeometry(hw, hw, h.d + 1.8, 36, 1, true, Math.PI / 2, Math.PI);
    shellGeo.rotateX(Math.PI / 2);
    const shell = new THREE.Mesh(shellGeo, shellMat);
    shell.scale.y = archH / hw;
    shell.position.y = wallH;
    shell.castShadow = true; shell.receiveShadow = true;
    hg.add(shell);
    const innerGeo = new THREE.CylinderGeometry(hw - 0.45, hw - 0.45, h.d + 1.2, 36, 1, true, Math.PI / 2, Math.PI);
    innerGeo.rotateX(Math.PI / 2);
    const inner = new THREE.Mesh(innerGeo, shellInnerMat);
    inner.scale.y = archH / hw;
    inner.position.y = wallH;
    inner.receiveShadow = true;
    hg.add(inner);
    // fechamento semicircular das pontas (norte/sul) sobre as paredes
    for (const s of [-1, 1]) {
      const capShape = new THREE.Shape();
      capShape.absarc(0, 0, hw, 0, Math.PI, false);
      capShape.closePath();
      const cap = new THREE.Mesh(new THREE.ShapeGeometry(capShape, 28),
        new THREE.MeshStandardMaterial({ color: 0x8b95a1, roughness: 0.55, metalness: 0.45, side: THREE.DoubleSide }));
      cap.scale.y = archH / hw;
      cap.position.set(0, wallH, s * hd);
      cap.castShadow = true; cap.receiveShadow = true;
      hg.add(cap);
      // respiro circular + venezianas na ponta
      cyl(detail, 1.5, 1.5, 0.35, dark, h.x, wallH + archH * 0.62, h.z + s * (hd + 0.25), 18, Math.PI / 2);
      for (let v = -1; v <= 1; v++) {
        box(detail, 2.6, 0.28, 0.16, steel, h.x, wallH + archH * 0.62 + v * 0.75, h.z + s * (hd + 0.48));
      }
    }
    // nervuras estruturais acompanhando o arco + terças longitudinais
    for (let i = -3; i <= 3; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(hw - 0.55, 0.24, 7, 30, Math.PI), steel);
      rib.scale.y = archH / hw;
      rib.position.set(0, wallH, i * hd * 0.3);
      rib.castShadow = true;
      hg.add(rib);
    }
    for (const deg of [28, 55, 90, 125, 152]) {
      const a = (deg * Math.PI) / 180;
      const px = Math.cos(a) * (hw + 0.06);
      const py = wallH + Math.sin(a) * archH + 0.04;
      const seam = cyl(hg, 0.13, 0.13, h.d + 1.9, steel, px, py, 0, 6, Math.PI / 2);
      seam.castShadow = false;
    }
    // claraboias translúcidas ao longo do arco
    for (const deg of [62, 118]) {
      const a = (deg * Math.PI) / 180;
      const px = Math.cos(a) * (hw + 0.1);
      const py = wallH + Math.sin(a) * archH + 0.08;
      const sky = box(hg, 4.6, 0.16, h.d - 6,
        new THREE.MeshStandardMaterial({
          color: 0xbfe3f7, roughness: 0.15, metalness: 0.2,
          transparent: true, opacity: 0.6, emissive: 0x8fc7e8, emissiveIntensity: 0.35,
        }), px, py, 0, 0, a - Math.PI / 2);
      sky.castShadow = false;
    }
    // boca oeste: pilares, viga-trilho da porta e placa
    for (const s of [-1, 1]) {
      box(hg, 1.5, wallH + 1.2, 1.5, steel, -hw, (wallH + 1.2) / 2, s * (hd - 0.75));
      box(detail, 2.1, 0.8, 2.1, concrete, h.x - hw, 0.4, h.z + s * (hd - 0.75));
    }
    box(hg, 1.1, 1.5, h.d, steel, -hw, wallH + 0.75, 0);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 4.2),
      new THREE.MeshBasicMaterial({ map: signTexture([`HANGAR ${idx + 1}`, 'BASE AÉREA ÁGUIA DO SUL']) }),
    );
    sign.position.set(-hw - 0.62, wallH + 0.75, 0); sign.rotation.y = -Math.PI / 2; hg.add(sign);
    // porta corrediça aberta: painéis estacionados na ponta sul da boca
    for (let i = 0; i < 4; i++) {
      const pz = hd - 2.6 - i * 1.15;
      box(hg, 0.4, wallH + 0.4, 5.4, olive, -hw - 1.1 - i * 0.55, (wallH + 0.4) / 2, pz);
      for (let r = -2; r <= 2; r++) {
        box(detail, 0.16, wallH, 0.3, steel, h.x - hw - 1.35 - i * 0.55, wallH / 2, h.z + pz + r * 1.05);
      }
      box(detail, 0.18, 1.5, 4.6, glass, h.x - hw - 1.36 - i * 0.55, wallH * 0.72, h.z + pz);
    }
    // luz interna: fileiras de luminárias sob o arco + poças de luz no piso
    for (const deg of [58, 90, 122]) {
      const a = (deg * Math.PI) / 180;
      const px = Math.cos(a) * (hw - 1.6);
      const py = wallH + Math.sin(a) * (archH - 1.1);
      box(detail, 0.55, 0.3, h.d - 8, dark, h.x + px, py, h.z);
      box(detail, 0.4, 0.16, h.d - 8.4, GLOW(0xfff2c4), h.x + px, py - 0.22, h.z);
    }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(h.w - 12, h.d - 10),
      new THREE.MeshBasicMaterial({ color: 0xfff2c4, transparent: true, opacity: 0.1, depthWrite: false }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(h.x, 0.22, h.z); detail.add(pool);
    // calha e descidas de água nas pontas
    for (const s of [-1, 1]) {
      cyl(detail, 0.28, 0.28, h.d, steel, h.x + s * (hw + 0.5), wallH - 0.2, h.z, 8, Math.PI / 2);
      cyl(detail, 0.16, 0.16, wallH, steel, h.x + s * (hw + 0.5), wallH / 2, h.z - hd + 1, 6);
      cyl(detail, 0.16, 0.16, wallH, steel, h.x + s * (hw + 0.5), wallH / 2, h.z + hd - 1, 6);
    }
    // avião decorativo DENTRO de cada hangar (tipos/tamanhos diferentes)
    let plane: THREE.Group;
    if (idx === 0) plane = buildCargoPlane(0.92, 0x5d6b58);
    else if (idx === 1) plane = buildFighterJetMesh(0x4b5563);
    else plane = buildPropPlane(1.45, 0xc7ced6, 0x1d4ed8);
    plane.position.set(h.x + (idx === 0 ? 2 : 0), 0.16, h.z);
    plane.rotation.y = -Math.PI / 2; // nariz p/ a boca do hangar (oeste)
    if (idx === 1) plane.scale.setScalar(1.35);
    statik.add(plane); hangarPlanes.push(plane);
    // caixas, barris, cones, andaime e escada de manutenção dentro
    for (let i = 0; i < 5; i++) {
      box(detail, 2.2, 1.6, 2.2, M(0x8a6d3b, 0.85, 0.05), h.x + hw - 4 - (i % 2) * 2.6, 0.95, h.z - hd + 5 + i * 3.4, i * 0.35);
      cyl(detail, 0.75, 0.75, 1.9, olive, h.x + hw - 3, 1.1, h.z + hd - 4 - i * 2.1, 10);
    }
    for (let i = 0; i < 4; i++) {
      cone(detail, 0.55, 1.15, M(0xf97316, 0.7, 0.02), h.x - hw + 4.5, 0.72, h.z - hd + 6 + i * (h.d - 12) / 3, 12);
      box(detail, 1.15, 0.32, 1.15, M(0xf8fafc, 0.7, 0.02), h.x - hw + 4.5, 0.72, h.z - hd + 6 + i * (h.d - 12) / 3);
    }
    const scaffoldX = h.x + hw - 7; const scaffoldZ = h.z + hd - 8;
    for (const [ox, oz] of [[-2.4, -1.1], [2.4, -1.1], [-2.4, 1.1], [2.4, 1.1]] as const) {
      cyl(detail, 0.09, 0.09, 5.4, steel, scaffoldX + ox, 2.7, scaffoldZ + oz, 6);
    }
    box(detail, 5.6, 0.3, 2.9, M(0x8a6d3b, 0.85, 0.05), scaffoldX, 5.45, scaffoldZ);
    box(detail, 5.6, 0.3, 2.9, M(0x8a6d3b, 0.85, 0.05), scaffoldX, 2.9, scaffoldZ);
    for (let i = 0; i < 6; i++) {
      box(detail, 1.7, 0.14, 0.5, steel, scaffoldX - 3.4 + i * 0.55, 0.6 + i * 0.85, scaffoldZ);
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
