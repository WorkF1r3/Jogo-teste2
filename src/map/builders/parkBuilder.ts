// v30: Parque Estrela do Sul — parque de diversões original na nova ponta
// leste da Ilha Bermuda. Roda-gigante girando com cabines, carrossel com
// cavalos, montanha-russa com carrinho, bate-bate, torre de queda, barco
// viking, barracas, bilheteria, placa e luzes coloridas.
// Performance: tudo que é parado é fundido com cores por vértice (mergePainted);
// só giram roda/carrossel/carrinho/gôndola/barco. Detalhe some de longe (LOD).
import * as THREE from 'three';
import { PARK_CENTER, PARK_LAYOUT, PARK_NAME } from '../terrain.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface ParkVisuals {
  group: THREE.Group;
  /** Anima os brinquedos; cameraPos liga/desliga o detalhe (LOD). */
  update: (elapsed: number, cameraPos?: { x: number; z: number }) => void;
  meshCount: () => number;
}

const PALETTE = {
  red: 0xd92b2b, orange: 0xf97316, yellow: 0xfacc15, green: 0x22c55e,
  teal: 0x14b8a6, blue: 0x2563eb, purple: 0x9333ea, pink: 0xec4899,
  cream: 0xfff7e0, white: 0xf8fafc, steel: 0x64748b, dark: 0x1e293b,
  wood: 0x92400e, plaza: 0xe7d8b7, path: 0xcbb489, grass: 0x4c8a44,
};
const RIDE_COLORS = [PALETTE.red, PALETTE.orange, PALETTE.yellow, PALETTE.green,
  PALETTE.teal, PALETTE.blue, PALETTE.purple, PALETTE.pink];

function std(color: number, roughness = 0.55, metalness = 0.15): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function glow(color: number, intensity = 1.1): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: intensity, roughness: 0.3, metalness: 0,
  });
}

/** Funde meshes pintando a cor de cada material nos vértices: o parque
 *  inteiro vira ~2 meshes por grupo (normal + brilhante), sem perder cor. */
function mergePainted(root: THREE.Group, keepSeparate?: (o: THREE.Object3D) => boolean): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const normalGeos: THREE.BufferGeometry[] = [];
  const glowGeos: THREE.BufferGeometry[] = [];
  const toRemove: THREE.Mesh[] = [];
  const excluded = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (keepSeparate?.(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };
  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh || excluded(obj)) return;
    const mesh = obj as THREE.Mesh;
    if (Array.isArray(mesh.material) || !mesh.geometry?.attributes.position) return;
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const count = geo.attributes.position.count;
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    const colors = new Float32Array(count * 3);
    const c = mat.color ?? new THREE.Color(0xffffff);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    for (const name of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
    }
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld));
    const isGlow = (mat.emissiveIntensity ?? 0) > 0.5
      && mat.emissive && mat.emissive.getHex() !== 0;
    (isGlow ? glowGeos : normalGeos).push(geo);
    toRemove.push(mesh);
  });
  for (const mesh of toRemove) { mesh.parent?.remove(mesh); mesh.geometry.dispose(); }
  const addMerged = (geos: THREE.BufferGeometry[], material: THREE.Material) => {
    if (!geos.length) return;
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) return;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  };
  addMerged(normalGeos, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.58, metalness: 0.18,
  }));
  addMerged(glowGeos, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

export function buildAmusementPark(): ParkVisuals {
  const group = new THREE.Group();
  group.name = 'ParqueEstrelaDoSul';
  group.position.set(PARK_CENTER.x, PARK_CENTER.groundY, PARK_CENTER.z);

  const statik = new THREE.Group(); // fundido no fim
  statik.name = 'ParqueEstatico';
  const detail = new THREE.Group(); // LOD: some de longe
  detail.name = 'ParqueDetalhe';
  group.add(statik, detail);

  const steel = std(PALETTE.steel, 0.35, 0.8);
  const darkSteel = std(PALETTE.dark, 0.4, 0.7);
  const cream = std(PALETTE.cream, 0.7, 0.02);
  const white = std(PALETTE.white, 0.6, 0.02);
  const wood = std(PALETTE.wood, 0.8, 0.02);

  const box = (parent: THREE.Object3D, w: number, h: number, d: number,
    mat: THREE.Material, x: number, y: number, z: number, rotY = 0, shadow = false): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const cyl = (parent: THREE.Object3D, rTop: number, rBot: number, h: number,
    mat: THREE.Material, x: number, y: number, z: number, seg = 10, shadow = false): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  /** Viga entre dois pontos (suportes, trilhos, cordas de luz). */
  const beam = (parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3,
    r: number, mat: THREE.Material): THREE.Mesh => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
    m.position.copy(a).addScaledVector(dir, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    parent.add(m);
    return m;
  };
  const disc = (parent: THREE.Object3D, r: number, mat: THREE.Material,
    x: number, y: number, z: number, seg = 36): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, seg), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };

  /* ---------- chão, praça e caminhos ---------- */
  disc(statik, PARK_CENTER.radius, std(PALETTE.grass, 0.95, 0), 0, 0.03, 0, 48);
  disc(statik, 30, std(PALETTE.plaza, 0.9, 0), PARK_LAYOUT.plaza.x, 0.07, 0, 40);
  disc(statik, 13, std(0x38bdf8, 0.25, 0.1), PARK_LAYOUT.plaza.x, 0.1, 0, 32); // fonte
  cyl(statik, 1.1, 1.5, 2.6, cream, PARK_LAYOUT.plaza.x, 1.3, 0, 12);
  cyl(statik, 2.6, 1.2, 0.7, std(PALETTE.teal), PARK_LAYOUT.plaza.x, 2.9, 0, 14);
  // caminho principal entrada -> praça -> roda-gigante e ramais
  const pathMat = std(PALETTE.path, 0.92, 0);
  box(statik, 96, 0.1, 7, pathMat, -48, 0.06, 0);
  box(statik, 60, 0.1, 6, pathMat, 24, 0.06, -20, Math.atan2(40, 62));
  box(statik, 52, 0.1, 6, pathMat, -28, 0.06, 24, -Math.atan2(44, 24));
  box(statik, 56, 0.1, 6, pathMat, 18, 0.06, 26, Math.atan2(44, 68));
  box(statik, 70, 0.1, 6, pathMat, 6, 0.06, 66);
  // anéis coloridos da praça
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    box(detail, 3.4, 0.12, 1.6, std(RIDE_COLORS[i % 8], 0.7, 0),
      PARK_LAYOUT.plaza.x + Math.cos(a) * 24, 0.09, Math.sin(a) * 24, -a);
  }

  /* ---------- cerca do parque (com entrada a oeste) ---------- */
  const fenceMat = std(0xf1f5f9, 0.5, 0.3);
  const fenceTop = std(PALETTE.red, 0.5, 0.2);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const da = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
    if (da < 0.1) continue; // vão da entrada
    const x = Math.cos(a) * PARK_CENTER.radius;
    const z = Math.sin(a) * PARK_CENTER.radius;
    box(statik, 0.22, 1.5, 0.22, fenceMat, x, 0.75, z);
    const a2 = ((i + 1) / 72) * Math.PI * 2;
    const mx = Math.cos((a + a2) / 2) * PARK_CENTER.radius;
    const mz = Math.sin((a + a2) / 2) * PARK_CENTER.radius;
    const segLen = 2 * PARK_CENTER.radius * Math.sin(Math.PI / 72) + 0.2;
    box(statik, segLen, 0.16, 0.12, fenceTop, mx, 1.42, mz, -(a + a2) / 2 + Math.PI / 2);
    box(statik, segLen, 0.12, 0.1, fenceMat, mx, 0.7, mz, -(a + a2) / 2 + Math.PI / 2);
  }

  /* ---------- entrada: arco, placa e bilheteria ---------- */
  const gate = PARK_LAYOUT.gate;
  for (const side of [-1, 1]) {
    cyl(statik, 0.55, 0.7, 9, std(side < 0 ? PALETTE.purple : PALETTE.teal, 0.45, 0.3),
      gate.x, 4.5, side * 7.5, 12, true);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10),
      glow(side < 0 ? PALETTE.pink : PALETTE.yellow, 0.9));
    ball.position.set(gate.x, 9.6, side * 7.5);
    detail.add(ball);
    // bilheteria
    const booth = new THREE.Group();
    booth.position.set(gate.x + 3.5, 0, side * 11.5);
    box(booth, 4.6, 3.1, 3.6, cream, 0, 1.55, 0, 0, true);
    box(booth, 5.2, 0.35, 4.2, std(side < 0 ? PALETTE.red : PALETTE.blue), 0, 3.3, 0);
    box(booth, 3.2, 1.3, 0.15, std(0x0ea5e9, 0.15, 0.4), -2.32, 1.9, 0);
    box(booth, 0.15, 0.9, 3.0, std(PALETTE.yellow), -2.35, 0.95, 0);
    statik.add(booth);
  }
  box(statik, 1.1, 1.5, 16.4, std(PALETTE.purple, 0.45, 0.25), gate.x, 8.6, 0, 0, true);
  // placa com o nome (canvas, arte original)
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#581c87'; ctx.fillRect(0, 0, 1024, 128);
      ctx.font = '900 72px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fde68a';
      ctx.fillText('★ PARQUE ESTRELA DO SUL ★', 512, 68);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 1.95),
        new THREE.MeshBasicMaterial({ map: tex }));
      sign.name = 'ParquePlaca';
      sign.position.set(gate.x - 0.62, 8.6, 0);
      sign.rotation.y = -Math.PI / 2;
      detail.add(sign);
    }
  } catch { /* sem canvas (teste): o arco continua de pé */ }
  void PARK_NAME;

  /* ---------- roda-gigante (gira, cabines sempre em pé) ---------- */
  const F = PARK_LAYOUT.ferris;
  const ferrisBase = new THREE.Group();
  ferrisBase.position.set(F.x, 0, F.z);
  group.add(ferrisBase);
  // plataforma de embarque + rampa
  box(statik, 12, 1.1, 16, std(0xd6c9a8, 0.85, 0), F.x - 8, 0.55, F.z);
  const ramp = box(statik, 9, 0.35, 5, std(0xcbb489, 0.85, 0), F.x - 18.5, 0.5, F.z);
  ramp.rotation.z = Math.atan2(1.1, 9);
  for (const sx of [-3.4, 3.4]) {
    beam(ferrisBase, new THREE.Vector3(sx, 0, -11), new THREE.Vector3(sx, F.axleY, 0), 0.42, steel);
    beam(ferrisBase, new THREE.Vector3(sx, 0, 11), new THREE.Vector3(sx, F.axleY, 0), 0.42, steel);
    beam(ferrisBase, new THREE.Vector3(sx, 8, -7.4), new THREE.Vector3(sx, 8, 7.4), 0.2, steel);
  }
  const axle = cyl(ferrisBase, 0.7, 0.7, 8.6, darkSteel, 0, F.axleY, 0, 12);
  axle.rotation.z = Math.PI / 2;
  const wheel = new THREE.Group();
  wheel.name = 'RodaGigante';
  wheel.position.set(0, F.axleY, 0);
  ferrisBase.add(wheel);
  for (const sx of [-2.6, 2.6]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(F.radius, 0.32, 8, 56), std(PALETTE.red, 0.4, 0.5));
    rim.rotation.y = Math.PI / 2;
    rim.position.x = sx;
    rim.castShadow = true;
    wheel.add(rim);
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(F.radius * 0.62, 0.18, 6, 40), std(PALETTE.yellow, 0.4, 0.5));
    rim2.rotation.y = Math.PI / 2;
    rim2.position.x = sx;
    wheel.add(rim2);
  }
  const cabins: THREE.Group[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const y = Math.cos(a) * F.radius;
    const z = Math.sin(a) * F.radius;
    for (const sx of [-2.6, 2.6]) {
      beam(wheel, new THREE.Vector3(sx, 0, 0), new THREE.Vector3(sx, y, z), 0.14, steel);
    }
    beam(wheel, new THREE.Vector3(-2.6, y, z), new THREE.Vector3(2.6, y, z), 0.16, steel);
    // luzes do aro
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), glow(RIDE_COLORS[i % 8], 1.2));
    bulb.position.set(0, Math.cos(a + 0.26) * F.radius, Math.sin(a + 0.26) * F.radius);
    wheel.add(bulb);
    // cabine pendurada (contra-gira no update para ficar em pé)
    const cabin = new THREE.Group();
    cabin.position.set(0, y, z);
    const color = RIDE_COLORS[i % 8];
    box(cabin, 3.6, 0.35, 3.2, std(color, 0.45, 0.3), 0, -0.2, 0); // teto
    box(cabin, 3.2, 1.5, 2.8, std(0xbfe3ff, 0.12, 0.35), 0, -1.15, 0); // vidro
    box(cabin, 3.5, 1.1, 3.1, std(color, 0.5, 0.25), 0, -2.45, 0, 0, true); // corpo
    box(cabin, 0.3, 0.9, 0.3, darkSteel, 0, 0.25, 0); // gancho
    mergePainted(cabin);
    wheel.add(cabin);
    cabins.push(cabin);
  }
  mergePainted(wheel, (o) => cabins.includes(o as THREE.Group));
  mergePainted(ferrisBase, (o) => o === wheel);

  /* ---------- carrossel (gira, cavalos sobem e descem) ---------- */
  const C = PARK_LAYOUT.carousel;
  const carouselBase = new THREE.Group();
  carouselBase.position.set(C.x, 0, C.z);
  group.add(carouselBase);
  cyl(statik, C.radius + 1.6, C.radius + 2.0, 0.55, std(PALETTE.purple, 0.6, 0.1), C.x, 0.28, C.z, 28);
  cyl(carouselBase, 1.5, 1.9, 7.6, std(PALETTE.red, 0.45, 0.3), 0, 3.8, 0, 14, true);
  const carousel = new THREE.Group();
  carousel.name = 'Carrossel';
  carouselBase.add(carousel);
  cyl(carousel, C.radius, C.radius, 0.4, std(0x8b5a2b, 0.8, 0.02), 0, 0.75, 0, 28);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(C.radius + 2.2, 4.6, 24, 1, true),
    std(PALETTE.pink, 0.55, 0.08));
  canopy.position.y = 9.4;
  canopy.castShadow = true;
  carousel.add(canopy);
  const canopyTrim = new THREE.Mesh(new THREE.TorusGeometry(C.radius + 2.2, 0.32, 8, 36),
    glow(PALETTE.yellow, 0.8));
  canopyTrim.rotation.x = Math.PI / 2;
  canopyTrim.position.y = 7.15;
  carousel.add(canopyTrim);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), glow(PALETTE.yellow, 1.0));
  finial.position.y = 12.1;
  carousel.add(finial);
  const horses: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const hx = Math.cos(a) * (C.radius - 2.6);
    const hz = Math.sin(a) * (C.radius - 2.6);
    cyl(carousel, 0.09, 0.09, 6.2, std(0xd4af37, 0.3, 0.85), hx, 3.9, hz, 6);
    const horse = new THREE.Group();
    horse.position.set(hx, 2.2, hz);
    horse.rotation.y = -a + Math.PI / 2;
    const bodyMat = std(i % 2 ? 0xf5f0e6 : 0xb08968, 0.65, 0.02);
    box(horse, 0.62, 0.72, 1.7, bodyMat, 0, 0, 0, 0, true); // corpo
    const neck = box(horse, 0.42, 0.95, 0.5, bodyMat, 0, 0.55, 0.85);
    neck.rotation.x = -0.6;
    box(horse, 0.4, 0.42, 0.85, bodyMat, 0, 1.0, 1.25); // cabeça
    box(horse, 0.16, 0.5, 0.7, std(RIDE_COLORS[i % 8]), 0, 0.85, 0.62); // crina
    box(horse, 0.7, 0.22, 0.8, std(RIDE_COLORS[(i + 3) % 8]), 0, 0.46, -0.05); // sela
    for (const [lx, lz] of [[-0.22, 0.62], [0.22, 0.62], [-0.22, -0.62], [0.22, -0.62]] as const) {
      const leg = box(horse, 0.18, 0.95, 0.2, bodyMat, lx, -0.75, lz);
      leg.rotation.x = lz > 0 ? 0.35 : -0.35;
    }
    const tail = box(horse, 0.18, 0.85, 0.24, std(RIDE_COLORS[i % 8]), 0, -0.15, -0.95);
    tail.rotation.x = 0.5;
    mergePainted(horse);
    carousel.add(horse);
    horses.push(horse);
  }
  mergePainted(carousel, (o) => horses.includes(o as THREE.Group));
  mergePainted(carouselBase, (o) => o === carousel);

  /* ---------- montanha-russa (trilho + carrinho andando) ---------- */
  const RC = PARK_LAYOUT.coaster;
  const coasterBase = new THREE.Group();
  coasterBase.position.set(RC.x, 0, RC.z);
  group.add(coasterBase);
  const trackPts: THREE.Vector3[] = [];
  const trackShape: Array<[number, number, number]> = [
    [-34, 3, 0], [-26, 9, -13], [-8, 15, -17], [10, 8, -15], [26, 13, -8],
    [36, 6, 2], [28, 11, 12], [10, 5, 16], [-8, 10, 15], [-24, 4, 10],
  ];
  for (const [x, y, z] of trackShape) trackPts.push(new THREE.Vector3(x, y, z));
  const trackCurve = new THREE.CatmullRomCurve3(trackPts, true, 'catmullrom', 0.6);
  const track = new THREE.Mesh(new THREE.TubeGeometry(trackCurve, 140, 0.32, 6, true),
    std(PALETTE.blue, 0.35, 0.7));
  track.castShadow = true;
  coasterBase.add(track);
  const track2 = new THREE.Mesh(new THREE.TubeGeometry(trackCurve, 140, 0.16, 5, true),
    std(PALETTE.yellow, 0.4, 0.6));
  track2.position.y = -0.55;
  coasterBase.add(track2);
  for (let i = 0; i < 22; i++) {
    const p = trackCurve.getPointAt(i / 22);
    beam(coasterBase, new THREE.Vector3(p.x, 0, p.z), new THREE.Vector3(p.x, p.y - 0.4, p.z), 0.22, steel);
    beam(coasterBase, new THREE.Vector3(p.x - 1.6, 0, p.z), new THREE.Vector3(p.x, p.y - 0.4, p.z), 0.14, steel);
    beam(coasterBase, new THREE.Vector3(p.x + 1.6, 0, p.z), new THREE.Vector3(p.x, p.y - 0.4, p.z), 0.14, steel);
  }
  // estação com escada/rampa acessível
  box(statik, 16, 2.6, 7, std(0xd6c9a8, 0.85, 0), RC.x - 34, 1.3, RC.z + 6.5);
  box(statik, 17, 0.4, 8, std(PALETTE.red, 0.55, 0.15), RC.x - 34, 5.6, RC.z + 6.5, 0, true);
  for (const sx of [-7.5, 7.5]) cyl(statik, 0.28, 0.28, 3.0, steel, RC.x - 34 + sx, 4.1, RC.z + 9.6, 8);
  const coasterRamp = box(statik, 10, 0.35, 4.4, std(0xcbb489, 0.85, 0), RC.x - 46.5, 1.25, RC.z + 6.5);
  coasterRamp.rotation.z = Math.atan2(2.6, 10);
  const carts: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const cart = new THREE.Group();
    box(cart, 1.7, 0.7, 2.6, std(RIDE_COLORS[i * 2 % 8], 0.4, 0.4), 0, 0.45, 0, 0, true);
    box(cart, 1.5, 0.55, 0.9, std(PALETTE.dark, 0.6, 0.2), 0, 1.0, -0.6);
    box(cart, 1.5, 0.4, 0.7, std(0xbfe3ff, 0.15, 0.3), 0, 0.95, 0.95);
    mergePainted(cart);
    coasterBase.add(cart);
    carts.push(cart);
  }
  mergePainted(coasterBase, (o) => carts.includes(o as THREE.Group));

  /* ---------- bate-bate ---------- */
  const B = PARK_LAYOUT.bumper;
  box(statik, 32, 0.5, 22, std(0x334155, 0.35, 0.5), B.x, 0.25, B.z);
  box(statik, 32, 0.18, 22, std(PALETTE.teal, 0.5, 0.2), B.x, 0.58, B.z);
  // muretas (vão de entrada a oeste)
  box(statik, 32, 1.0, 0.6, std(PALETTE.yellow, 0.55, 0.15), B.x, 1.0, B.z - 11);
  box(statik, 32, 1.0, 0.6, std(PALETTE.yellow, 0.55, 0.15), B.x, 1.0, B.z + 11);
  box(statik, 0.6, 1.0, 22, std(PALETTE.yellow, 0.55, 0.15), B.x + 16, 1.0, B.z);
  box(statik, 0.6, 1.0, 8, std(PALETTE.yellow, 0.55, 0.15), B.x - 16, 1.0, B.z - 7);
  box(statik, 0.6, 1.0, 8, std(PALETTE.yellow, 0.55, 0.15), B.x - 16, 1.0, B.z + 7);
  for (const [px, pz] of [[-15, -10], [15, -10], [-15, 10], [15, 10], [0, -10], [0, 10]] as const) {
    cyl(statik, 0.3, 0.3, 6.4, steel, B.x + px, 3.2, B.z + pz, 8);
  }
  const bumperRoof = box(statik, 34, 0.45, 24, std(PALETTE.blue, 0.55, 0.15), B.x, 6.6, B.z, 0, true);
  bumperRoof.rotation.z = 0.03;
  box(statik, 34, 0.9, 0.4, glow(PALETTE.pink, 0.75), B.x, 6.0, B.z - 11.8);
  const bumperCars: Array<[number, number, number]> = [
    [-9, -5, 0.4], [-2, 4, 2.4], [6, -4, 1.2], [11, 5, -0.7], [-11, 6, 3.0], [3, -7, 5.2],
  ];
  bumperCars.forEach(([cx, cz, rot], i) => {
    const car = new THREE.Group();
    car.position.set(B.x + cx, 0.65, B.z + cz);
    car.rotation.y = rot;
    const body = cyl(car, 1.15, 1.3, 0.55, std(PALETTE.dark, 0.7, 0.1), 0, 0.3, 0, 14);
    body.scale.z = 1.35;
    box(car, 1.7, 0.55, 2.5, std(RIDE_COLORS[i % 8], 0.35, 0.35), 0, 0.75, 0, 0, true);
    box(car, 1.3, 0.7, 0.9, std(PALETTE.dark, 0.65, 0.1), 0, 1.25, -0.55);
    const pole = cyl(car, 0.06, 0.06, 3.4, steel, 0, 2.6, -1.15, 6);
    pole.rotation.x = 0.35;
    statik.add(car);
  });

  /* ---------- torre de queda (gôndola sobe e desce) ---------- */
  const D = PARK_LAYOUT.dropTower;
  cyl(statik, 5.2, 6.0, 0.8, std(0xd6c9a8, 0.85, 0), D.x, 0.4, D.z, 20);
  cyl(statik, 1.5, 2.1, 34, std(PALETTE.orange, 0.45, 0.45), D.x, 17, D.z, 12, true);
  cyl(statik, 2.6, 1.6, 2.2, std(PALETTE.purple, 0.5, 0.3), D.x, 35, D.z, 12);
  const dropBall = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10), glow(PALETTE.pink, 1.0));
  dropBall.position.set(D.x, 37.4, D.z);
  detail.add(dropBall);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    beam(statik, new THREE.Vector3(D.x + Math.cos(a) * 5.4, 0, D.z + Math.sin(a) * 5.4),
      new THREE.Vector3(D.x, 12, D.z), 0.18, steel);
  }
  const gondola = new THREE.Group();
  gondola.name = 'TorreDeQueda';
  gondola.position.set(D.x, 3, D.z);
  group.add(gondola);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.42, 8, 24), std(PALETTE.red, 0.45, 0.4));
  ring.rotation.x = Math.PI / 2;
  ring.castShadow = true;
  gondola.add(ring);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    box(gondola, 1.1, 1.5, 0.5, std(RIDE_COLORS[i % 8], 0.55, 0.15),
      Math.cos(a) * 3.6, -0.8, Math.sin(a) * 3.6, -a + Math.PI / 2);
  }
  mergePainted(gondola);

  /* ---------- barco viking (balança) ---------- */
  const P = PARK_LAYOUT.pirateShip;
  for (const sx of [-6.5, 6.5]) {
    beam(statik, new THREE.Vector3(P.x + sx, 0, P.z - 4.5), new THREE.Vector3(P.x + sx, 10.5, P.z), 0.34, steel);
    beam(statik, new THREE.Vector3(P.x + sx, 0, P.z + 4.5), new THREE.Vector3(P.x + sx, 10.5, P.z), 0.34, steel);
  }
  box(statik, 15, 0.8, 9, std(0xd6c9a8, 0.85, 0), P.x, 0.4, P.z);
  const shipPivot = new THREE.Group();
  shipPivot.name = 'BarcoViking';
  shipPivot.position.set(P.x, 10.5, P.z);
  group.add(shipPivot);
  const ship = new THREE.Group();
  ship.position.y = -7.6;
  shipPivot.add(ship);
  box(ship, 11.5, 1.6, 3.4, std(0x7c2d12, 0.7, 0.05), 0, 0, 0, 0, true);
  box(ship, 12.3, 0.7, 3.9, std(PALETTE.yellow, 0.55, 0.15), 0, 1.05, 0);
  for (const sx of [-5.9, 5.9]) {
    const prow = box(ship, 1.6, 2.6, 3.2, std(0x7c2d12, 0.7, 0.05), sx, 1.2, 0);
    prow.rotation.z = sx < 0 ? 0.5 : -0.5;
  }
  for (let i = 0; i < 4; i++) {
    box(ship, 1.6, 0.9, 2.8, std(RIDE_COLORS[i * 2 % 8], 0.6, 0.1), -3.6 + i * 2.4, 1.7, 0);
  }
  for (const sx of [-6.5, 6.5]) {
    beam(shipPivot, new THREE.Vector3(sx, 0, 0), new THREE.Vector3(sx * 0.82, -7.6, 0), 0.16, darkSteel);
  }
  mergePainted(shipPivot);

  /* ---------- barracas de jogos e comida ---------- */
  const stallNames = [PALETTE.red, PALETTE.teal, PALETTE.orange, PALETTE.purple, PALETTE.green];
  stallNames.forEach((color, i) => {
    const sx = -26 + i * 15;
    const sz = PARK_LAYOUT.stallsZ;
    const stall = new THREE.Group();
    stall.position.set(sx, 0, sz);
    box(stall, 9, 3.4, 5, cream, 0, 1.7, 0, 0, true);
    box(stall, 9.6, 0.3, 6.4, std(color, 0.6, 0.08), 0, 3.75, -0.4);
    for (let sIdx = 0; sIdx < 5; sIdx++) {
      box(stall, 1.7, 0.34, 6.4, std(sIdx % 2 ? PALETTE.white : color, 0.65, 0.05),
        -3.6 + sIdx * 1.8, 3.78, -0.4);
    }
    box(stall, 8.4, 1.05, 1.1, wood, 0, 1.05, -3.1); // balcão
    box(stall, 7.6, 1.7, 0.18, std(0x1e293b, 0.7, 0.1), 0, 2.35, -2.56); // fundo escuro
    for (let prize = 0; prize < 4; prize++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8),
        std(RIDE_COLORS[(i + prize) % 8], 0.75, 0.02));
      p.position.set(-2.7 + prize * 1.8, 2.15, -2.2);
      stall.add(p);
    }
    statik.add(stall);
  });

  /* ---------- postes, luzes coloridas, bancos e balões ---------- */
  const lampSpots: Array<[number, number]> = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    lampSpots.push([Math.cos(a) * 82, Math.sin(a) * 82]);
  }
  lampSpots.push([-70, 8], [-70, -8], [-40, 8], [-40, -8], [8, 8], [8, -8], [64, 22], [64, -18]);
  lampSpots.forEach(([lx, lz], i) => {
    cyl(detail, 0.14, 0.2, 5.2, darkSteel, lx, 2.6, lz, 7);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8),
      glow(RIDE_COLORS[i % 8], 1.15));
    bulb.position.set(lx, 5.45, lz);
    detail.add(bulb);
  });
  // cordões de luz da praça
  for (let sIdx = 0; sIdx < 6; sIdx++) {
    const a = (sIdx / 6) * Math.PI * 2;
    const x1 = PARK_LAYOUT.plaza.x + Math.cos(a) * 27;
    const z1 = Math.sin(a) * 27;
    for (let bIdx = 0; bIdx <= 8; bIdx++) {
      const t = bIdx / 8;
      const bx = x1 + (PARK_LAYOUT.plaza.x - x1) * t;
      const bz = z1 + (0 - z1) * t;
      const by = 6.4 - Math.sin(t * Math.PI) * 1.6 + t * 0.8;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6),
        glow(RIDE_COLORS[(sIdx + bIdx) % 8], 1.2));
      bulb.position.set(bx, by, bz);
      detail.add(bulb);
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const bx = PARK_LAYOUT.plaza.x + Math.cos(a) * 20;
    const bz = Math.sin(a) * 20;
    box(detail, 3.0, 0.22, 0.9, wood, bx, 0.75, bz, -a + Math.PI / 2);
    box(detail, 3.0, 0.8, 0.18, wood, bx + Math.cos(a) * 0.45, 1.25, bz + Math.sin(a) * 0.45, -a + Math.PI / 2);
    cyl(detail, 0.85, 1.0, 0.9, std(0xb45309, 0.8, 0.02),
      PARK_LAYOUT.plaza.x + Math.cos(a + 0.31) * 20, 0.45, Math.sin(a + 0.31) * 20, 10);
  }
  // vendedor de balões perto da entrada
  cyl(detail, 0.5, 0.7, 1.6, std(PALETTE.purple), -78, 0.8, 14, 10);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8),
      std(RIDE_COLORS[i % 8], 0.35, 0.05));
    balloon.scale.y = 1.18;
    balloon.position.set(-78 + Math.cos(a) * 0.85, 3.4 + (i % 3) * 0.45, 14 + Math.sin(a) * 0.85);
    detail.add(balloon);
    beam(detail, new THREE.Vector3(-78, 1.6, 14), balloon.position.clone(), 0.02, darkSteel);
  }

  mergePainted(statik);
  mergePainted(detail, (o) => o.name === 'ParquePlaca');

  const cartPos = new THREE.Vector3();
  const cartAhead = new THREE.Vector3();
  const update = (elapsed: number, cameraPos?: { x: number; z: number }): void => {
    // LOD: detalhe (luzes/bancos/balões) some de longe; brinquedos grandes ficam
    if (cameraPos) {
      const d = Math.hypot(cameraPos.x - PARK_CENTER.x, cameraPos.z - PARK_CENTER.z);
      detail.visible = d < 360;
    }
    const wheelAngle = elapsed * 0.14;
    wheel.rotation.x = wheelAngle;
    for (const cabin of cabins) cabin.rotation.x = -wheelAngle;
    carousel.rotation.y = elapsed * 0.5;
    horses.forEach((horse, i) => {
      horse.position.y = 2.2 + Math.sin(elapsed * 2.6 + i * Math.PI * 0.5) * 0.42;
    });
    carts.forEach((cart, i) => {
      const u = (elapsed * 0.022 + i * 0.035) % 1;
      trackCurve.getPointAt(u, cartPos);
      trackCurve.getPointAt((u + 0.012) % 1, cartAhead);
      cart.position.copy(cartPos).y += 0.55;
      cart.lookAt(coasterBase.localToWorld(cartAhead.clone()));
    });
    // torre: sobe devagar, pausa, despenca e volta
    const cycle = (elapsed % 9) / 9;
    const lift = cycle < 0.55
      ? 3 + (cycle / 0.55) * 26
      : cycle < 0.68
        ? 29
        : cycle < 0.8
          ? 29 - ((cycle - 0.68) / 0.12) * 24
          : 5 - ((cycle - 0.8) / 0.2) * 2;
    gondola.position.y = lift;
    shipPivot.rotation.z = Math.sin(elapsed * 0.85) * 0.42;
  };
  update(0);

  return {
    group,
    update,
    meshCount: () => {
      let n = 0;
      group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
      return n;
    },
  };
}
