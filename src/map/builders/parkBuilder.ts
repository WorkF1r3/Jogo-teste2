// v31: Parque Estrela do Sul mais bonito e realista — materiais com textura
// procedural (metal pintado, lona, madeira, concreto, vidro, água), treliças,
// cabines de vidro, fonte animada, árvores/canteiros e luzes emissivas.
// Performance: geometria fundida por tipo de superfície (mergePainted com
// baldes metal/acetinado/fosco/vidro/brilho); só giram os brinquedos e a
// fonte. Detalhe some de longe (LOD), draw calls controlados.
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
  red: 0xb91c1c, orange: 0xea580c, yellow: 0xeab308, green: 0x16a34a,
  teal: 0x0d9488, blue: 0x1d4ed8, purple: 0x7e22ce, pink: 0xdb2777,
  cream: 0xf5ecd7, white: 0xf1f5f9, steel: 0x5b6b7c, dark: 0x1e293b,
  wood: 0x7c4a21, plaza: 0xdcc9a3, path: 0xbfa77e, grass: 0x3f7d3a,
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

/** Textura procedural (DataTexture, sem arquivo): ruído fino, ladrilho da
 *  praça, tábuas de madeira e grama. Multiplica a cor do vértice, então o
 *  mesmo material serve para todas as cores fundidas. */
function proceduralTexture(kind: 'noise' | 'tiles' | 'planks' | 'grass'): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  let seed = 1234567;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let v = 235 + rand() * 20; // ruído fino padrão
      if (kind === 'tiles') {
        const tx = Math.floor(x / 32); const ty = Math.floor(y / 32);
        const grout = x % 32 < 2 || y % 32 < 2;
        v = grout ? 150 : ((tx + ty) % 2 ? 225 : 245) + rand() * 12;
      } else if (kind === 'planks') {
        const row = Math.floor(y / 21);
        v = y % 21 < 2 ? 130 : 195 + ((row * 37) % 40) + rand() * 22;
        if ((x + row * 53) % 64 < 2) v = 140;
      } else if (kind === 'grass') {
        v = 170 + rand() * 85;
        if ((x * 7 + y * 13) % 29 === 0) v = 245;
      }
      data[i] = data[i + 1] = data[i + 2] = Math.min(255, v);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'tiles' ? 14 : 6, kind === 'tiles' ? 14 : 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
const TEX_NOISE = proceduralTexture('noise');
const TEX_TILES = proceduralTexture('tiles');
const TEX_PLANKS = proceduralTexture('planks');
const TEX_GRASS = proceduralTexture('grass');

/** Vidro de cabine/janela: entra no balde transparente do mergePainted. */
function glass(color = 0x9fd4f2): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55,
  });
  m.userData.surface = 'glass';
  return m;
}
function surfaceOf(mat: THREE.MeshStandardMaterial): string {
  if (mat.userData.surface) return mat.userData.surface as string;
  if ((mat.emissiveIntensity ?? 0) > 0.5 && mat.emissive?.getHex() !== 0) return 'glow';
  if (mat.metalness >= 0.35) return 'metal';
  if (mat.roughness >= 0.75) return 'matte';
  return 'satin';
}
const SURFACE_MATERIALS: Record<string, () => THREE.Material> = {
  // metal pintado: brilho e reflexo moderados com ruído fino
  metal: () => new THREE.MeshStandardMaterial({
    vertexColors: true, map: TEX_NOISE, roughness: 0.34, metalness: 0.62,
    envMapIntensity: 0.9,
  }),
  // lona/plástico acetinado das barracas e brinquedos
  satin: () => new THREE.MeshStandardMaterial({
    vertexColors: true, map: TEX_NOISE, roughness: 0.52, metalness: 0.12,
  }),
  // concreto/madeira/terra foscos
  matte: () => new THREE.MeshStandardMaterial({
    vertexColors: true, map: TEX_PLANKS, roughness: 0.88, metalness: 0.02,
  }),
  glass: () => new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.08, metalness: 0.15,
    transparent: true, opacity: 0.55, depthWrite: false, envMapIntensity: 1.2,
  }),
  glow: () => new THREE.MeshBasicMaterial({ vertexColors: true }),
};

/** Funde meshes pintando a cor de cada material nos vértices, separando por
 *  tipo de superfície (metal/acetinado/fosco/vidro/brilho): cada grupo vira
 *  no máximo 5 meshes com textura procedural, sem perder cor nem material. */
function mergePainted(root: THREE.Group, keepSeparate?: (o: THREE.Object3D) => boolean, simple = false): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, THREE.BufferGeometry[]>();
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
    // variação leve por material: metal reflete, fosco absorve (realismo barato)
    const shade = mat.metalness >= 0.35 ? 1.06 : mat.roughness >= 0.8 ? 0.94 : 1.0;
    for (let i = 0; i < count; i++) {
      colors[i * 3] = Math.min(1, c.r * shade);
      colors[i * 3 + 1] = Math.min(1, c.g * shade);
      colors[i * 3 + 2] = Math.min(1, c.b * shade);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    for (const name of Object.keys(geo.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) geo.deleteAttribute(name);
    }
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(invRoot, mesh.matrixWorld));
    let surface = surfaceOf(mat);
    if (simple && surface !== 'glass') surface = surface === 'glow' && root.name !== 'cabine' ? 'glow' : 'satin';
    if (!buckets.has(surface)) buckets.set(surface, []);
    buckets.get(surface)!.push(geo);
    toRemove.push(mesh);
  });
  for (const mesh of toRemove) { mesh.parent?.remove(mesh); mesh.geometry.dispose(); }
  for (const [surface, geos] of buckets) {
    if (!geos.length) continue;
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, SURFACE_MATERIALS[surface]());
    mesh.name = `ParqueSuperficie-${surface}`;
    mesh.castShadow = surface !== 'glass' && surface !== 'glow';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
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

  /* ---------- chão, praça e caminhos (texturas procedurais) ---------- */
  const groundMat = (color: number, map: THREE.Texture, rough = 0.92) =>
    new THREE.MeshStandardMaterial({ color, map, roughness: rough, metalness: 0.02 });
  const grassDisc = disc(statik, PARK_CENTER.radius, groundMat(0x4a8a42, TEX_GRASS, 0.98), 0, 0.03, 0, 56);
  grassDisc.name = 'ParqueGrama';
  const plazaDisc = disc(statik, 30, groundMat(PALETTE.plaza, TEX_TILES, 0.82), PARK_LAYOUT.plaza.x, 0.07, 0, 44);
  plazaDisc.name = 'ParquePracaLadrilho';
  // anéis de pedra da praça + borda da fonte
  for (const [r, tube, color] of [[29.4, 0.32, 0x9a8a6d], [21, 0.18, 0xb3a07c], [13.6, 0.55, 0xcbbfa5]] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 7, 56), std(color, 0.85, 0.02));
    ring.rotation.x = Math.PI / 2;
    ring.position.set(PARK_LAYOUT.plaza.x, 0.14, 0);
    ring.receiveShadow = true;
    statik.add(ring);
  }
  // água da fonte: disco translúcido brilhante que ondula no update
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2e9fd8, roughness: 0.08, metalness: 0.25, transparent: true,
    opacity: 0.82, envMapIntensity: 1.4,
  });
  const fountainWater = disc(statik, 12.9, waterMat, PARK_LAYOUT.plaza.x, 0.34, 0, 40);
  fountainWater.name = 'ParqueFonteAgua';
  cyl(statik, 13.4, 13.9, 0.75, std(0xcbbfa5, 0.85, 0.02), PARK_LAYOUT.plaza.x, 0.3, 0, 40);
  cyl(statik, 1.1, 1.6, 2.8, cream, PARK_LAYOUT.plaza.x, 1.6, 0, 14);
  cyl(statik, 2.9, 1.3, 0.75, std(0x9db8b0, 0.6, 0.15), PARK_LAYOUT.plaza.x, 3.2, 0, 16);
  cyl(statik, 0.55, 0.85, 1.5, cream, PARK_LAYOUT.plaza.x, 4.2, 0, 12);
  // jatos da fonte: cones translúcidos animados + espuma (1 grupo, LOD)
  const fountainJets = new THREE.Group();
  fountainJets.name = 'ParqueFonteJatos';
  fountainJets.position.set(PARK_LAYOUT.plaza.x, 0, 0);
  detail.add(fountainJets);
  const jetMat = glass(0xcfeeff);
  jetMat.opacity = 0.5;
  const centerJet = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4.6, 12, 1, true), jetMat);
  centerJet.position.y = 6.4;
  fountainJets.add(centerJet);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const jet = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3.0, 8, 1, true), jetMat);
    jet.position.set(Math.cos(a) * 5.2, 2.2, Math.sin(a) * 5.2);
    jet.rotation.z = Math.cos(a) * 0.55;
    jet.rotation.x = -Math.sin(a) * 0.55;
    fountainJets.add(jet);
    const foam = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.22, 6, 16),
      std(0xf4fbff, 0.5, 0));
    foam.rotation.x = Math.PI / 2;
    foam.position.set(Math.cos(a) * 7.6, 0.42, Math.sin(a) * 7.6);
    fountainJets.add(foam);
  }
  // v54: piso do parque refeito organizado — o asfalto da rua para no
  // portão (fora da cerca) e dentro só existe caminho do parque: eixo
  // entrada -> praça, ramais alinhados a cada brinquedo e caminho do
  // portal norte (Ponte do Parque) descendo até a praça em L.
  const pathMat = std(PALETTE.path, 0.92, 0); // concreto fosco (balde matte)
  const pathEdge = std(0x9a8a6d, 0.9, 0);
  const pathBetween = (x1: number, z1: number, x2: number, z2: number, w = 6): void => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const rot = -Math.atan2(z2 - z1, x2 - x1);
    box(statik, len, 0.1, w, pathMat, (x1 + x2) / 2, 0.06, (z1 + z2) / 2, rot);
    const px = -(z2 - z1) / len; const pz = (x2 - x1) / len;
    for (const side of [-1, 1]) {
      box(detail, len, 0.16, 0.45, pathEdge,
        (x1 + x2) / 2 + px * side * (w / 2 + 0.2), 0.1,
        (z1 + z2) / 2 + pz * side * (w / 2 + 0.2), rot);
    }
  };
  // eixo principal e ramais (praça = PARK_LAYOUT.plaza)
  pathBetween(-96, 0, PARK_LAYOUT.plaza.x + 26, 0, 7.5);
  pathBetween(PARK_LAYOUT.plaza.x + 14, -10, PARK_LAYOUT.ferris.x - 16, PARK_LAYOUT.ferris.z, 6);
  pathBetween(PARK_LAYOUT.plaza.x - 12, 14, PARK_LAYOUT.carousel.x + 8, PARK_LAYOUT.carousel.z - 8, 6);
  pathBetween(PARK_LAYOUT.plaza.x + 16, 12, PARK_LAYOUT.bumper.x - 18, PARK_LAYOUT.bumper.z, 6);
  pathBetween(PARK_LAYOUT.plaza.x, 24, 4, PARK_LAYOUT.stallsZ - 12, 6);
  pathBetween(-30, -18, PARK_LAYOUT.coaster.x - 34, PARK_LAYOUT.coaster.z + 14, 5.5);
  pathBetween(-44, -14, PARK_LAYOUT.pirateShip.x + 8, PARK_LAYOUT.pirateShip.z + 6, 5.5);
  pathBetween(30, 6, PARK_LAYOUT.dropTower.x - 8, PARK_LAYOUT.dropTower.z, 5.5);
  // portal norte -> praça (L alinhado, sem diagonal cortando a grama)
  pathBetween(-52, -82, -52, -26, 6.5);
  pathBetween(-52, -26, PARK_LAYOUT.plaza.x - 24, -26, 6);
  pathBetween(PARK_LAYOUT.plaza.x - 24, -26, PARK_LAYOUT.plaza.x - 24, -8, 6);
  // calçada das barracas alinhada à fileira
  pathBetween(-34, PARK_LAYOUT.stallsZ - 11, 42, PARK_LAYOUT.stallsZ - 11, 5);
  // anéis coloridos da praça
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    box(detail, 3.4, 0.12, 1.6, std(RIDE_COLORS[i % 8], 0.7, 0),
      PARK_LAYOUT.plaza.x + Math.cos(a) * 24, 0.09, Math.sin(a) * 24, -a);
  }

  /* ---------- pisos decorados dos brinquedos e da entrada ---------- */
  // tapete vermelho da entrada com bordas douradas
  box(statik, 34, 0.14, 8.6, std(0x8f1d2c, 0.9, 0), -80, 0.1, 0);
  box(statik, 34, 0.16, 0.5, std(0xd4af37, 0.45, 0.6), -80, 0.11, -4.5);
  box(statik, 34, 0.16, 0.5, std(0xd4af37, 0.45, 0.6), -80, 0.11, 4.5);
  // mosaico colorido em volta da fonte (setores alternados)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    box(detail, 4.6, 0.1, 2.5, std(i % 2 ? 0xe8dcc0 : RIDE_COLORS[i % 8], 0.8, 0.02),
      PARK_LAYOUT.plaza.x + Math.cos(a) * 17.5, 0.1, Math.sin(a) * 17.5, -a);
  }
  // pedras de borda dos caminhos principais
  for (let i = 0; i < 22; i++) {
    for (const side of [-1, 1]) {
      box(detail, 2.6, 0.34, 0.55, std(i % 2 ? 0xb8a888 : 0x9a8a6d, 0.9, 0),
        -92 + i * 4.4, 0.18, side * 3.9);
    }
  }
  // piso de tábuas da plataforma da roda-gigante e da estação (textura própria)
  const deckMat = groundMat(0xa97c50, TEX_PLANKS, 0.8);
  const ferrisDeck = box(statik, 12.4, 0.22, 16.4, deckMat, PARK_LAYOUT.ferris.x - 8, 1.16, PARK_LAYOUT.ferris.z);
  ferrisDeck.name = 'ParquePisoMadeira';
  const stationDeck = box(statik, 16.4, 0.22, 7.4, deckMat,
    PARK_LAYOUT.coaster.x - 34, 2.68, PARK_LAYOUT.coaster.z + 6.5);
  stationDeck.name = 'ParquePisoMadeira2';
  // piso xadrez do carrossel e grade luminosa do bate-bate
  const carouselFloor = cyl(statik, PARK_LAYOUT.carousel.radius + 0.4, PARK_LAYOUT.carousel.radius + 0.4,
    0.18, groundMat(0xe6d7b8, TEX_TILES, 0.75), PARK_LAYOUT.carousel.x, 0.62, PARK_LAYOUT.carousel.z, 36);
  carouselFloor.name = 'ParquePisoCarrossel';
  for (let i = 0; i < 7; i++) {
    box(detail, 30, 0.06, 0.28, glow(i % 2 ? PALETTE.teal : PALETTE.pink, 0.7),
      PARK_LAYOUT.bumper.x, 0.7, PARK_LAYOUT.bumper.z - 9 + i * 3);
  }
  for (let i = 0; i < 9; i++) {
    box(detail, 0.28, 0.06, 20, glow(i % 2 ? PALETTE.blue : PALETTE.yellow, 0.6),
      PARK_LAYOUT.bumper.x - 14 + i * 3.5, 0.71, PARK_LAYOUT.bumper.z);
  }

  /* ---------- cerca do parque (com entrada a oeste) ---------- */
  const fenceMat = std(0xf1f5f9, 0.5, 0.3);
  const fenceTop = std(PALETTE.red, 0.5, 0.2);
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const da = Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI)));
    if (da < 0.1) continue; // vão da entrada oeste
    const x = Math.cos(a) * PARK_CENTER.radius;
    const z = Math.sin(a) * PARK_CENTER.radius;
    if (z < 0 && Math.abs(x + 52) < 8) continue; // v45: entrada norte da Ponte do Parque
    box(statik, 0.22, 1.5, 0.22, fenceMat, x, 0.75, z);
    const a2 = ((i + 1) / 72) * Math.PI * 2;
    const mx = Math.cos((a + a2) / 2) * PARK_CENTER.radius;
    const mz = Math.sin((a + a2) / 2) * PARK_CENTER.radius;
    const segLen = 2 * PARK_CENTER.radius * Math.sin(Math.PI / 72) + 0.2;
    box(statik, segLen, 0.16, 0.12, fenceTop, mx, 1.42, mz, -(a + a2) / 2 + Math.PI / 2);
    box(statik, segLen, 0.12, 0.1, fenceMat, mx, 0.7, mz, -(a + a2) / 2 + Math.PI / 2);
  }

  /* v45: portal norte (Ponte do Parque) */
  for (const side of [-1, 1]) {
    cyl(statik, 0.5, 0.65, 7.5, std(PALETTE.teal, 0.45, 0.3), -52 + side * 6.5, 3.75, -80.6, 12, true);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.9, 9, 7), glow(PALETTE.yellow, 0.9));
    ball.position.set(-52 + side * 6.5, 8.1, -80.6);
    detail.add(ball);
  }
  box(statik, 14, 0.7, 0.3, std(PALETTE.yellow, 0.5, 0.2), -52, 7.6, -80.6);

  /* ---------- entrada: arco, placa e bilheteria ---------- */
  const gate = PARK_LAYOUT.gate;
  for (const side of [-1, 1]) {
    cyl(statik, 0.55, 0.7, 9, std(side < 0 ? PALETTE.purple : PALETTE.teal, 0.45, 0.3),
      gate.x, 4.5, side * 7.5, 12, true);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.05, 9, 7),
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
  // fileira de lâmpadas contornando a placa e cordão entre as torres da entrada
  for (let i = 0; i < 18; i++) {
    const bz = -7.6 + i * (15.2 / 17);
    for (const by of [9.62, 7.58]) {
      const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0),
        glow(i % 2 ? 0xffe9a8 : PALETTE.pink, 1.35));
      bulb.position.set(gate.x - 0.68, by, bz);
      detail.add(bulb);
    }
  }
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0),
      glow(RIDE_COLORS[i % 8], 1.3));
    bulb.position.set(gate.x + 1.2, 9.3 - Math.sin(t * Math.PI) * 1.5, -7.5 + t * 15);
    detail.add(bulb);
    if (i < 14) {
      const t2 = (i + 1) / 14;
      beam(detail, bulb.position.clone(),
        new THREE.Vector3(gate.x + 1.2, 9.3 - Math.sin(t2 * Math.PI) * 1.5, -7.5 + t2 * 15),
        0.025, darkSteel);
    }
  }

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
    beam(ferrisBase, new THREE.Vector3(sx, 15, -4.6), new THREE.Vector3(sx, 15, 4.6), 0.18, steel);
    // treliça em X entre as pernas
    beam(ferrisBase, new THREE.Vector3(sx, 1.5, -10.2), new THREE.Vector3(sx, 14, -5), 0.11, steel);
    beam(ferrisBase, new THREE.Vector3(sx, 1.5, 10.2), new THREE.Vector3(sx, 14, 5), 0.11, steel);
    beam(ferrisBase, new THREE.Vector3(sx, 8, -7.4), new THREE.Vector3(sx, 15, 4.6), 0.1, steel);
    beam(ferrisBase, new THREE.Vector3(sx, 8, 7.4), new THREE.Vector3(sx, 15, -4.6), 0.1, steel);
    for (const sz of [-11, 11]) box(ferrisBase, 2.4, 1.0, 2.4, std(0xb8b0a0, 0.9, 0), sx, 0.5, sz);
  }
  beam(ferrisBase, new THREE.Vector3(-3.4, 8, -7.4), new THREE.Vector3(3.4, 8, -7.4), 0.16, steel);
  beam(ferrisBase, new THREE.Vector3(-3.4, 8, 7.4), new THREE.Vector3(3.4, 8, 7.4), 0.16, steel);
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
    // fileiras de lâmpadas acesas nos dois aros + aro interno (bem decorada)
    for (let bIdx = 0; bIdx < 4; bIdx++) {
      const ba = a + (bIdx / 4) * (Math.PI * 2 / 12);
      for (const sx of [-2.6, 2.6]) {
        const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0),
          glow(RIDE_COLORS[(i + bIdx) % 8], 1.35));
        bulb.position.set(sx, Math.cos(ba) * (F.radius + 0.42), Math.sin(ba) * (F.radius + 0.42));
        wheel.add(bulb);
      }
      const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0),
        glow(RIDE_COLORS[(i + bIdx + 4) % 8], 1.2));
      inner.position.set(0, Math.cos(ba) * F.radius * 0.62, Math.sin(ba) * F.radius * 0.62);
      wheel.add(inner);
    }
    // treliça entre raios vizinhos
    const aNext = ((i + 1) / 12) * Math.PI * 2;
    for (const sx of [-2.6, 2.6]) {
      beam(wheel, new THREE.Vector3(sx, Math.cos(a) * F.radius * 0.62, Math.sin(a) * F.radius * 0.62),
        new THREE.Vector3(sx, Math.cos(aNext) * F.radius, Math.sin(aNext) * F.radius), 0.08, steel);
      beam(wheel, new THREE.Vector3(sx, Math.cos(a) * F.radius, Math.sin(a) * F.radius),
        new THREE.Vector3(sx, Math.cos(aNext) * F.radius * 0.62, Math.sin(aNext) * F.radius * 0.62), 0.08, steel);
    }
    // cabine pendurada (contra-gira no update para ficar em pé)
    const cabin = new THREE.Group();
    cabin.position.set(0, y, z);
    const color = RIDE_COLORS[i % 8];
    box(cabin, 3.9, 0.32, 3.5, std(color, 0.38, 0.45), 0, -0.18, 0); // teto metal pintado
    const roofLamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), glow(0xffe9a8, 1.3));
    roofLamp.position.set(0, 0.12, 0);
    cabin.add(roofLamp);
    box(cabin, 3.2, 1.5, 2.8, glass(), 0, -1.15, 0); // vidro de verdade
    // molduras das janelas + montantes
    for (const mx of [-1.62, 1.62]) box(cabin, 0.14, 1.6, 2.9, std(color, 0.4, 0.4), mx, -1.15, 0);
    for (const mz of [-1.42, 1.42]) box(cabin, 3.3, 1.6, 0.14, std(color, 0.4, 0.4), 0, -1.15, mz);
    box(cabin, 0.12, 1.5, 0.12, darkSteel, 0, -1.15, -1.42);
    box(cabin, 0.12, 1.5, 0.12, darkSteel, 0, -1.15, 1.42);
    box(cabin, 2.7, 0.5, 0.7, std(0x5b3a29, 0.8, 0.02), 0, -1.95, -0.8); // banco
    box(cabin, 3.5, 1.1, 3.1, std(color, 0.42, 0.4), 0, -2.45, 0, 0, true); // corpo
    box(cabin, 3.62, 0.22, 3.22, std(0xf8fafc, 0.5, 0.2), 0, -1.92, 0); // faixa branca
    box(cabin, 0.3, 0.9, 0.3, darkSteel, 0, 0.25, 0); // gancho
    cabin.name = 'cabine';
    mergePainted(cabin, undefined, true);
    wheel.add(cabin);
    cabins.push(cabin);
  }
  const hub = new THREE.Mesh(new THREE.SphereGeometry(1.5, 9, 7), glow(0xffd166, 1.25));
  hub.name = 'RodaGiganteCentro';
  wheel.add(hub);
  mergePainted(wheel, (o) => cabins.includes(o as THREE.Group));
  mergePainted(ferrisBase, (o) => o === wheel, true);

  /* ---------- carrossel (gira, cavalos sobem e descem) ---------- */
  const C = PARK_LAYOUT.carousel;
  const carouselBase = new THREE.Group();
  carouselBase.position.set(C.x, 0, C.z);
  group.add(carouselBase);
  cyl(statik, C.radius + 1.6, C.radius + 2.0, 0.55, std(PALETTE.purple, 0.6, 0.1), C.x, 0.28, C.z, 28);
  cyl(carouselBase, 1.5, 1.9, 7.6, std(PALETTE.red, 0.45, 0.3), 0, 3.8, 0, 14, true);
  // tambor central com espelhos e molduras douradas
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const mirror = box(carouselBase, 1.15, 3.6, 0.12, glass(0xcfe8f5),
      Math.cos(a) * 1.78, 3.9, Math.sin(a) * 1.78, -a + Math.PI / 2);
    void mirror;
    box(carouselBase, 1.35, 0.28, 0.16, std(0xd4af37, 0.3, 0.85),
      Math.cos(a) * 1.78, 5.85, Math.sin(a) * 1.78, -a + Math.PI / 2);
    box(carouselBase, 1.35, 0.28, 0.16, std(0xd4af37, 0.3, 0.85),
      Math.cos(a) * 1.78, 1.95, Math.sin(a) * 1.78, -a + Math.PI / 2);
    const drumLamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0),
      glow(RIDE_COLORS[i % 8], 1.3));
    drumLamp.position.set(Math.cos(a + 0.39) * 1.95, 6.3, Math.sin(a + 0.39) * 1.95);
    carouselBase.add(drumLamp);
  }
  const carousel = new THREE.Group();
  carousel.name = 'Carrossel';
  carouselBase.add(carousel);
  cyl(carousel, C.radius, C.radius, 0.4, std(0x8b5a2b, 0.8, 0.02), 0, 0.75, 0, 28);
  // toldo de lona listrado (setores alternados rosa/creme)
  for (let i = 0; i < 16; i++) {
    const seg = new THREE.Mesh(
      new THREE.ConeGeometry(C.radius + 2.2, 4.6, 3, 1, true, (i / 16) * Math.PI * 2, Math.PI * 2 / 16),
      std(i % 2 ? PALETTE.cream : PALETTE.pink, 0.72, 0.02));
    seg.position.y = 9.4;
    seg.castShadow = true;
    carousel.add(seg);
    // festão da borda do toldo
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    const scallop = new THREE.Mesh(new THREE.SphereGeometry(0.85, 9, 7),
      std(i % 2 ? PALETTE.pink : PALETTE.cream, 0.72, 0.02));
    scallop.scale.y = 0.55;
    scallop.position.set(Math.cos(a) * (C.radius + 2.0), 7.05, Math.sin(a) * (C.radius + 2.0));
    carousel.add(scallop);
  }
  // fileiras de lâmpadas acesas: borda do toldo e anel interno
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0),
      glow(i % 2 ? 0xffe9a8 : RIDE_COLORS[i % 8], 1.35));
    bulb.position.set(Math.cos(a) * (C.radius + 2.25), 6.72, Math.sin(a) * (C.radius + 2.25));
    carousel.add(bulb);
    if (i % 2 === 0) {
      const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), glow(0xfff3c4, 1.2));
      inner.position.set(Math.cos(a) * (C.radius - 0.6), 6.9, Math.sin(a) * (C.radius - 0.6));
      carousel.add(inner);
    }
  }
  const canopyTrim = new THREE.Mesh(new THREE.TorusGeometry(C.radius + 2.2, 0.32, 8, 36),
    glow(PALETTE.yellow, 0.8));
  canopyTrim.rotation.x = Math.PI / 2;
  canopyTrim.position.y = 7.15;
  carousel.add(canopyTrim);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.9, 9, 7), glow(PALETTE.yellow, 1.0));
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
    // cavalo bem modelado: corpo arredondado, pescoço, cabeça com focinho,
    // orelhas, olhos, crina em mechas, sela com manta, rédea, pernas com
    // articulação e cascos, rabo curvado
    const coatColors = [0xf5f0e6, 0x8a5a3b, 0x3f3a36, 0xc9a06c, 0xe8e2d4, 0x6b4a2f, 0xa9744f, 0xd9c8a9];
    const bodyMat = std(coatColors[i % 8], 0.62, 0.02);
    const maneMat = std(RIDE_COLORS[i % 8], 0.8, 0.02);
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 9, 7), bodyMat);
    body.scale.set(0.78, 0.82, 1.55);
    body.castShadow = true;
    horse.add(body);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 7), bodyMat);
    chest.position.set(0, 0.02, 0.72); chest.scale.set(0.85, 0.95, 0.9);
    horse.add(chest);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.52, 9, 7), bodyMat);
    rump.position.set(0, 0.08, -0.72); rump.scale.set(0.88, 0.95, 0.9);
    horse.add(rump);
    // pescoço inclinado e cabeça alongada
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 1.15, 10), bodyMat);
    neck.position.set(0, 0.62, 0.95);
    neck.rotation.x = 0.72;
    neck.castShadow = true;
    horse.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 9, 7), bodyMat);
    head.scale.set(0.72, 0.85, 1.5);
    head.position.set(0, 1.12, 1.42);
    head.rotation.x = 0.5;
    horse.add(head);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 7), bodyMat);
    muzzle.scale.set(0.8, 0.75, 1.25);
    muzzle.position.set(0, 0.92, 1.86);
    horse.add(muzzle);
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.34, 7), bodyMat);
      ear.position.set(sx * 0.16, 1.52, 1.18);
      ear.rotation.z = sx * -0.25;
      horse.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 6), std(0x14100c, 0.35, 0.1));
      eye.position.set(sx * 0.24, 1.22, 1.52);
      horse.add(eye);
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), std(0x2a1d16, 0.6, 0));
      nostril.position.set(sx * 0.1, 0.88, 2.08);
      horse.add(nostril);
    }
    // crina em mechas ao longo do pescoço + topete
    for (let mIdx = 0; mIdx < 6; mIdx++) {
      const t = mIdx / 5;
      const tuft = box(horse, 0.16, 0.52 - t * 0.14, 0.3, maneMat,
        0, 1.38 - t * 0.78, 1.12 - t * 0.62);
      tuft.rotation.x = 0.72;
    }
    // manta colorida, sela de couro, barrigueira e estribos
    box(horse, 0.86, 0.14, 0.95, std(RIDE_COLORS[(i + 3) % 8], 0.75, 0.02), 0, 0.44, -0.05);
    box(horse, 0.62, 0.2, 0.72, std(0x5b3a29, 0.7, 0.02), 0, 0.58, -0.05);
    box(horse, 0.5, 0.26, 0.16, std(0x4a2f20, 0.7, 0.02), 0, 0.66, 0.3); // cepilho
    box(horse, 0.52, 0.3, 0.14, std(0x4a2f20, 0.7, 0.02), 0, 0.68, -0.42); // patilha
    const girth = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.07, 7, 18), std(0x4a2f20, 0.7, 0.02));
    girth.position.set(0, 0, 0.05);
    girth.scale.set(0.9, 1, 1);
    horse.add(girth);
    for (const sx of [-1, 1]) {
      box(horse, 0.07, 0.55, 0.16, std(0x4a2f20, 0.7, 0.02), sx * 0.5, 0.12, -0.05);
      box(horse, 0.2, 0.07, 0.3, std(0xd4af37, 0.3, 0.85), sx * 0.52, -0.18, -0.05);
    }
    // rédea/cabeçada
    const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 16), std(0x4a2f20, 0.65, 0.02));
    bridle.position.set(0, 1.05, 1.62);
    bridle.rotation.x = 0.5;
    horse.add(bridle);
    // pernas em galope: coxa, canela e casco
    const legPose: Array<[number, number, number, number]> = [
      [-0.26, 0.68, 0.85, 0.5], [0.26, 0.68, 0.55, 0.95],
      [-0.26, -0.7, -0.8, -0.45], [0.26, -0.7, -0.5, -0.9],
    ];
    for (const [lx, lz, upperRot, lowerRot] of legPose) {
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.72, 8), bodyMat);
      upper.position.set(lx, -0.55, lz + Math.sin(upperRot) * 0.3);
      upper.rotation.x = upperRot;
      horse.add(upper);
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.07, 0.66, 8), bodyMat);
      lower.position.set(lx, -1.08, lz + Math.sin(upperRot) * 0.62 + Math.sin(lowerRot) * 0.24);
      lower.rotation.x = lowerRot;
      horse.add(lower);
      box(horse, 0.17, 0.14, 0.24, std(0x2f2a26, 0.55, 0.1),
        lx, -1.38, lz + Math.sin(upperRot) * 0.62 + Math.sin(lowerRot) * 0.52);
    }
    // rabo curvado em segmentos
    for (let tIdx = 0; tIdx < 4; tIdx++) {
      const seg = box(horse, 0.2 - tIdx * 0.03, 0.42, 0.24, maneMat,
        0, 0.28 - tIdx * 0.34, -1.18 - Math.sin(tIdx * 0.7) * 0.22);
      seg.rotation.x = 0.45 + tIdx * 0.18;
    }
    mergePainted(horse, undefined, true);
    carousel.add(horse);
    horses.push(horse);
  }
  mergePainted(carousel, (o) => horses.includes(o as THREE.Group), true);
  mergePainted(carouselBase, (o) => o === carousel, true);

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
  // dormentes do trilho (travessas) ao longo da curva
  for (let i = 0; i < 56; i++) {
    const p = trackCurve.getPointAt(i / 56);
    const ahead = trackCurve.getPointAt((i / 56 + 0.01) % 1);
    const tie = box(coasterBase, 1.7, 0.14, 0.42, std(0x5b4632, 0.85, 0.02), p.x, p.y - 0.42, p.z);
    tie.rotation.y = Math.atan2(ahead.x - p.x, ahead.z - p.z) + Math.PI / 2;
  }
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
    box(cart, 1.5, 0.4, 0.7, glass(), 0, 0.95, 0.95);
    box(cart, 1.3, 0.5, 0.35, std(0x334155, 0.7, 0.05), 0, 1.05, -0.15); // banco
    for (const [wx, wz] of [[-0.75, 0.85], [0.75, 0.85], [-0.75, -0.85], [0.75, -0.85]] as const) {
      const wheelMesh = cyl(cart, 0.3, 0.3, 0.18, darkSteel, wx, -0.05, wz, 10);
      wheelMesh.rotation.z = Math.PI / 2;
    }
    mergePainted(cart, undefined, true);
    coasterBase.add(cart);
    carts.push(cart);
  }
  mergePainted(coasterBase, (o) => carts.includes(o as THREE.Group), true);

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
  box(statik, 34, 0.9, 0.4, glow(PALETTE.teal, 0.75), B.x, 6.0, B.z + 11.8);
  for (let i = 0; i < 20; i++) {
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0),
      glow(RIDE_COLORS[i % 8], 1.3));
    bulb.position.set(B.x - 16 + i * (32 / 19), 6.95, B.z - 11.9);
    detail.add(bulb);
  }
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
    for (const hx of [-0.55, 0.55]) {
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), glow(0xfff3c4, 1.1));
      head.position.set(hx, 0.85, 1.28);
      car.add(head);
    }
    const steering = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 14), darkSteel);
    steering.position.set(0, 1.35, 0.25);
    steering.rotation.x = 0.9;
    car.add(steering);
    const pole = cyl(car, 0.06, 0.06, 3.4, steel, 0, 2.6, -1.15, 6);
    pole.rotation.x = 0.35;
    statik.add(car);
  });

  /* ---------- torre de queda (gôndola sobe e desce) ---------- */
  const D = PARK_LAYOUT.dropTower;
  cyl(statik, 5.2, 6.0, 0.8, std(0xd6c9a8, 0.85, 0), D.x, 0.4, D.z, 20);
  cyl(statik, 1.5, 2.1, 34, std(PALETTE.orange, 0.45, 0.45), D.x, 17, D.z, 12, true);
  cyl(statik, 2.6, 1.6, 2.2, std(PALETTE.purple, 0.5, 0.3), D.x, 35, D.z, 12);
  const dropBall = new THREE.Mesh(new THREE.SphereGeometry(1.5, 9, 7), glow(PALETTE.pink, 1.0));
  dropBall.position.set(D.x, 37.4, D.z);
  detail.add(dropBall);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    beam(statik, new THREE.Vector3(D.x + Math.cos(a) * 5.4, 0, D.z + Math.sin(a) * 5.4),
      new THREE.Vector3(D.x, 12, D.z), 0.18, steel);
  }
  for (let i = 0; i < 12; i++) {
    const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0),
      glow(RIDE_COLORS[i % 8], 1.3));
    const a = i * 0.9;
    bulb.position.set(D.x + Math.cos(a) * 2.0, 4 + i * 2.6, D.z + Math.sin(a) * 2.0);
    detail.add(bulb);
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
  mergePainted(gondola, undefined, true);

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
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      box(ship, 11.6, 0.16, 0.1, std(i % 2 ? 0x9a5a30 : 0x6e3a1e, 0.8, 0.02),
        0, -0.55 + i * 0.34, side * 1.74);
    }
    for (let i = 0; i < 9; i++) {
      const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0),
        glow(RIDE_COLORS[i % 8], 1.25));
      bulb.position.set(-5 + i * 1.25, 1.62, side * 1.98);
      ship.add(bulb);
    }
  }
  for (const sx of [-6.5, 6.5]) {
    beam(shipPivot, new THREE.Vector3(sx, 0, 0), new THREE.Vector3(sx * 0.82, -7.6, 0), 0.16, darkSteel);
  }
  mergePainted(shipPivot, undefined, true);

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
    box(stall, 7.8, 0.16, 0.7, wood, 0, 1.78, -2.25); // prateleira
    box(stall, 7.8, 0.16, 0.7, wood, 0, 2.72, -2.25);
    for (let prize = 0; prize < 4; prize++) {
      const px = -2.7 + prize * 1.8;
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 7),
        std(RIDE_COLORS[(i + prize) % 8], 0.8, 0.02));
      p.position.set(px, 2.25, -2.2);
      stall.add(p);
      for (const ex of [-0.3, 0.3]) {
        const ear = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0),
          std(RIDE_COLORS[(i + prize) % 8], 0.8, 0.02));
        ear.position.set(px + ex, 2.72, -2.2);
        stall.add(ear);
      }
      const jar = cyl(stall, 0.3, 0.3, 0.65, glass(0xd8f3ff), px + 0.7, 3.12, -2.25, 10);
      void jar;
    }
    // cordão de lâmpadas na frente da barraca
    for (let bIdx = 0; bIdx <= 10; bIdx++) {
      const t = bIdx / 10;
      const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0),
        glow(bIdx % 2 ? 0xffe9a8 : color, 1.3));
      bulb.position.set(-4.4 + t * 8.8, 3.55 - Math.sin(t * Math.PI) * 0.55, -3.55);
      stall.add(bulb);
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
    cyl(detail, 0.14, 0.22, 5.2, darkSteel, lx, 2.6, lz, 7);
    cyl(detail, 0.42, 0.55, 0.5, darkSteel, lx, 0.25, lz, 9);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.55, 10), darkSteel);
    cap.position.set(lx, 6.05, lz);
    detail.add(cap);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.46, 9, 7), glass(0xfff2cf));
    globe.position.set(lx, 5.5, lz);
    detail.add(globe);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 9, 7),
      glow(i % 3 ? 0xffe9a8 : RIDE_COLORS[i % 8], 1.3));
    bulb.position.set(lx, 5.5, lz);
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
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.62, 9, 7),
      std(RIDE_COLORS[i % 8], 0.35, 0.05));
    balloon.scale.y = 1.18;
    balloon.position.set(-78 + Math.cos(a) * 0.85, 3.4 + (i % 3) * 0.45, 14 + Math.sin(a) * 0.85);
    detail.add(balloon);
    beam(detail, new THREE.Vector3(-78, 1.6, 14), balloon.position.clone(), 0.02, darkSteel);
  }

  /* ---------- árvores, cercas-vivas e canteiros de flores ---------- */
  const treeSpots: Array<[number, number, number]> = [
    [-84, 26, 1.1], [-84, -26, 0.95], [-52, 34, 1.2], [-52, -36, 1.0],
    [-16, 40, 1.15], [22, 44, 0.95], [58, 40, 1.1], [84, 18, 1.0],
    [84, -30, 1.15], [44, -72, 1.0], [-8, -78, 1.2], [-58, -64, 0.95],
    [70, 66, 1.05], [-30, 72, 1.0],
  ];
  treeSpots.forEach(([tx, tz, scale], i) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    tree.scale.setScalar(scale);
    cyl(tree, 0.32, 0.52, 3.6, std(0x5b4632, 0.9, 0.02), 0, 1.8, 0, 8, true);
    for (let bIdx = 0; bIdx < 3; bIdx++) {
      const a = (bIdx / 3) * Math.PI * 2 + i;
      beam(tree, new THREE.Vector3(0, 3.2, 0),
        new THREE.Vector3(Math.cos(a) * 1.7, 4.9, Math.sin(a) * 1.7), 0.14,
        std(0x5b4632, 0.9, 0.02));
    }
    const greens = [0x2f6b2f, 0x3a7d33, 0x4c9440, 0x35703a];
    const blobs: Array<[number, number, number, number]> = [
      [0, 6.1, 0, 2.6], [-1.6, 5.2, 0.6, 1.8], [1.6, 5.3, -0.5, 1.9],
      [0.4, 5.0, 1.6, 1.7], [-0.5, 7.3, -0.4, 1.8],
    ];
    blobs.forEach(([bx, by, bz, r], bIdx) => {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 9, 7),
        std(greens[(i + bIdx) % 4], 0.95, 0));
      blob.position.set(bx, by, bz);
      blob.scale.y = 0.86;
      blob.castShadow = true;
      tree.add(blob);
    });
    // anel de flores no pé da árvore
    for (let fIdx = 0; fIdx < 8; fIdx++) {
      const a = (fIdx / 8) * Math.PI * 2;
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6),
        std(RIDE_COLORS[(i + fIdx) % 8], 0.7, 0.02));
      flower.position.set(Math.cos(a) * 1.5, 0.35, Math.sin(a) * 1.5);
      tree.add(flower);
    }
    cyl(tree, 1.7, 1.9, 0.4, std(0x6e5136, 0.95, 0), 0, 0.2, 0, 14);
    detail.add(tree);
  });
  // cercas-vivas aparadas ao longo da praça e canteiros coloridos
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    const hx = PARK_LAYOUT.plaza.x + Math.cos(a) * 34;
    const hz = Math.sin(a) * 34;
    const hedge = new THREE.Mesh(new THREE.SphereGeometry(2.6, 9, 7), std(0x2f6b2f, 0.95, 0));
    hedge.scale.set(1.5, 0.5, 0.7);
    hedge.position.set(hx, 0.85, hz);
    hedge.rotation.y = -a;
    hedge.castShadow = true;
    detail.add(hedge);
    for (let fIdx = 0; fIdx < 6; fIdx++) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6),
        std(RIDE_COLORS[(i + fIdx) % 8], 0.65, 0.02));
      flower.position.set(hx + Math.cos(a + Math.PI / 2) * (fIdx - 2.5) * 1.1,
        1.55, hz + Math.sin(a + Math.PI / 2) * (fIdx - 2.5) * 1.1);
      detail.add(flower);
    }
  }

  mergePainted(statik, (o) => ['ParqueGrama', 'ParquePracaLadrilho', 'ParqueFonteAgua', 'ParquePisoMadeira', 'ParquePisoMadeira2', 'ParquePisoCarrossel'].includes(o.name));
  mergePainted(fountainJets, undefined, true);
  mergePainted(detail, (o) => o.name === 'ParquePlaca' || o.name === 'ParqueFonteJatos');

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
    // fonte: jatos pulsam e a água ondula (barato, sem partículas)
    const pulse = 1 + Math.sin(elapsed * 3.2) * 0.09;
    fountainJets.scale.set(1, pulse, 1);
    fountainJets.rotation.y = elapsed * 0.12;
    fountainWater.position.y = 0.34 + Math.sin(elapsed * 2.1) * 0.035;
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
