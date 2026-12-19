import * as THREE from 'three';
import type { ProceduralTextures } from '../textures';
import type { StructureDef } from '../types';
import { STRUCTURES } from '../worldData';
import { mergeStaticGroupMeshes } from './meshOptimizer';

export interface StructuresVisuals {
  group: THREE.Group;
  glassPanes: THREE.Mesh[];
}

interface SharedMaterials {
  concrete: THREE.MeshStandardMaterial;
  stoneBase: THREE.MeshStandardMaterial;
  interiorTile: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  shutterWood: THREE.MeshStandardMaterial;
  darkSteel: THREE.MeshStandardMaterial;
  hazardYellow: THREE.MeshStandardMaterial;
  safetyRed: THREE.MeshStandardMaterial;
  radarWhite: THREE.MeshStandardMaterial;
  corrugated: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  windowFrame: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  brokenGlass: THREE.MeshStandardMaterial;
  clockFace: THREE.MeshStandardMaterial;
  goldAccent: THREE.MeshStandardMaterial;
  helipad: THREE.MeshStandardMaterial;
  flareGlow: THREE.MeshStandardMaterial;
  beaconRed: THREE.MeshStandardMaterial;
}

/**
 * Builds all walkable 2-story upgraded battle royale Houses, 3-story Buildings
 * (Clock Tower, Factory, Residential Apartments), the iconic battle royale-style Observatory
 * (skyward parabolic radar dish + tall red/white lattice antenna tower), and the
 * massive Offshore Oil Rig ("Plataforma de Petróleo" with helipad, derrick & silos).
 *
 * Includes:
 * - Shatterable translucent glass panes in every window (plus hidden corner shards revealed on hit)
 * - Realistic pass-through stair handrails (purely visual, zero snagging colliders)
 */
export function buildAllStructures(
  textures: ProceduralTextures,
  structures: StructureDef[] = STRUCTURES,
): StructuresVisuals {
  const root = new THREE.Group();
  root.name = 'BermudaStructures';
  const glassPanes: THREE.Mesh[] = [];

  const mats: SharedMaterials = {
    concrete: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.concreteAlbedo,
      bumpMap: textures.concreteBump,
      bumpScale: 0.035,
      roughness: 0.88,
      metalness: 0.04,
      // v61: laje/varanda/heliponto de concreto coplanar com topo de
      // parede piscava na divisa (varredura do mapa inteiro).
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
    stoneBase: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.stoneWallAlbedo,
      bumpMap: textures.stoneWallBump,
      bumpScale: 0.06,
      roughness: 0.9,
      metalness: 0.03,
    }),
    interiorTile: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.interiorTileAlbedo,
      roughness: 0.72,
      metalness: 0.04,
      // v61: topo da laje coplanar com topo da parede do térreo
      // piscava na divisa piso/parede em toda casa de 2 andares.
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }),
    wood: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.woodPlankAlbedo,
      roughness: 0.78,
      metalness: 0.04,
    }),
    shutterWood: new THREE.MeshStandardMaterial({
      color: 0x9b816b,
      map: textures.shutterWoodAlbedo,
      roughness: 0.74,
      metalness: 0.05,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x2d3740,
      roughness: 0.44,
      metalness: 0.74,
    }),
    hazardYellow: new THREE.MeshStandardMaterial({
      color: 0xe2a825,
      roughness: 0.48,
      metalness: 0.24,
    }),
    safetyRed: new THREE.MeshStandardMaterial({
      color: 0xc23526,
      roughness: 0.52,
      metalness: 0.22,
    }),
    radarWhite: new THREE.MeshStandardMaterial({
      color: 0xeef2f5,
      roughness: 0.38,
      metalness: 0.28,
    }),
    corrugated: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.corrugatedMetalAlbedo,
      bumpMap: textures.corrugatedMetalBump,
      bumpScale: 0.05,
      roughness: 0.55,
      metalness: 0.45,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.terracottaRoofAlbedo,
      bumpMap: textures.terracottaRoofBump,
      bumpScale: 0.06,
      roughness: 0.74,
      metalness: 0.04,
    }),
    windowFrame: new THREE.MeshStandardMaterial({
      color: 0x473426,
      roughness: 0.68,
      metalness: 0.1,
    }),
    windowGlass: new THREE.MeshStandardMaterial({
      color: 0x8ad0e8,
      emissive: 0x103040,
      emissiveIntensity: 0.18,
      roughness: 0.08,
      metalness: 0.65,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
    }),
    brokenGlass: new THREE.MeshStandardMaterial({
      color: 0xc4edf8,
      roughness: 0.1,
      metalness: 0.55,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    }),
    clockFace: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.clockFaceAlbedo,
      roughness: 0.4,
      metalness: 0.1,
    }),
    goldAccent: new THREE.MeshStandardMaterial({
      color: 0xc59a3d,
      roughness: 0.32,
      metalness: 0.78,
    }),
    helipad: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.helipadAlbedo,
      roughness: 0.72,
      metalness: 0.12,
    }),
    flareGlow: new THREE.MeshStandardMaterial({
      color: 0xffc857,
      emissive: 0xff6b1a,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
    beaconRed: new THREE.MeshStandardMaterial({
      color: 0xff5252,
      emissive: 0xff1e1e,
      emissiveIntensity: 1.3,
      roughness: 0.25,
    }),
  };

  // Cache stucco & trim materials by color hex so identical structures share GPU materials
  const stuccoMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const trimMatCache = new Map<number, THREE.MeshStandardMaterial>();

  for (const s of structures) {
    let stuccoMat = stuccoMatCache.get(s.accentColor);
    if (!stuccoMat) {
      stuccoMat = new THREE.MeshStandardMaterial({
        color: s.accentColor,
        map: textures.stuccoAlbedo,
        bumpMap: textures.stuccoBump,
        bumpScale: 0.15,
        roughness: 0.85,
        metalness: 0.03,
      });
      stuccoMatCache.set(s.accentColor, stuccoMat);
    }

    let trimMat = trimMatCache.get(s.trimColor);
    if (!trimMat) {
      trimMat = new THREE.MeshStandardMaterial({
        color: s.trimColor,
        roughness: 0.68,
        metalness: 0.12,
      });
      trimMatCache.set(s.trimColor, trimMat);
    }

    let meshGroup: THREE.Group;
    if (s.kind === 'house-garden') {
      meshGroup = buildGardenHouse(s, stuccoMat, trimMat, mats, glassPanes);
    } else if (s.kind === 'house-l' || s.kind === 'house-villa' || s.kind === 'house-coastal') {
      meshGroup = buildTwoStoryHouse(s, stuccoMat, trimMat, mats, glassPanes);
    } else if (s.kind === 'building-clocktower') {
      meshGroup = buildClockTower(s, stuccoMat, trimMat, mats, glassPanes);
    } else if (s.kind === 'building-factory') {
      meshGroup = buildFactory(s, stuccoMat, trimMat, mats, glassPanes);
    } else if (s.kind === 'building-observatory') {
      meshGroup = buildObservatory(s, stuccoMat, trimMat, mats, glassPanes);
    } else if (s.kind === 'building-oilrig') {
      meshGroup = buildOilRig(s, stuccoMat, trimMat, mats, glassPanes);
    } else if (s.kind === 'building-harbor') {
      meshGroup = buildHarborAndCargoShip(s, stuccoMat, trimMat, mats, glassPanes);
    } else {
      meshGroup = buildApartments(s, stuccoMat, trimMat, mats, glassPanes);
    }

    if (s.hasFence) {
      addResidentialLotFence(meshGroup, s, trimMat, mats);
    }

    // Merge all static architectural parts per structure into ~6-12 batched draw calls!
    // Keeps shatterable glass panes & hidden jagged shard groups untouched for live hitscan shattering.
    mergeStaticGroupMeshes(meshGroup); // vidro fundido junto: 714 panes transparentes viravam 714 draw calls

    meshGroup.name = s.id;
    meshGroup.position.set(s.x, s.baseY, s.z);
    meshGroup.rotation.y = s.rotY;
    root.add(meshGroup);
  }

  // merge global por celula espacial: mantem culling e corta draw calls
  mergeStaticGroupMeshes(root, undefined, 150);
  return { group: root, glassPanes };
}

// ============================================================================
// GEOMETRY, SHATTERABLE GLASS & PASS-THROUGH STAIR HANDRAIL HELPERS
// ============================================================================
function addBox(
  parent: THREE.Group,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
  mat: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  const d = Math.abs(z2 - z1);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addBeamBetween(
  parent: THREE.Group,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  thickness: number,
  mat: THREE.Material,
  castShadow = true,
): THREE.Mesh {
  const len = p1.distanceTo(p2);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, len), mat);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.lookAt(p2);
  mesh.castShadow = castShadow;
  parent.add(mesh);
  return mesh;
}

/**
 * v57: janela aberta estilo FF — sem vidro visual. Antes o vidro era
 * fundido na geometria estática (não quebrava de verdade) e o colisor
 * era sólido: tiro batia em "vidro" invisível ao sistema. Agora o vão
 * visual e o colisor coincidem (tiro/pulo passam), e some o overdraw
 * de centenas de panes transparentes.
 */
function addShatterableGlassPane(
  _parent: THREE.Group,
  _cx: number,
  _cy: number,
  _cz: number,
  _width: number,
  _height: number,
  _axis: 'z' | 'x',
  _mats: SharedMaterials,
  _glassPanes: THREE.Mesh[],
) {
  // intencionalmente vazio: vão aberto
}

/** Wall segment along X (facing +/-Z) with architectural window, shutters & shatterable glass */
function addWindowedWallZ(
  parent: THREE.Group,
  x1: number,
  x2: number,
  yBottom: number,
  yTop: number,
  zCenter: number,
  thickness: number,
  wallMat: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
  withShutters = false,
  outwardSign = 1,
) {
  const z1 = zCenter - thickness * 0.5;
  const z2 = zCenter + thickness * 0.5;
  const span = x2 - x1;
  if (span < 2.15) {
    addBox(parent, x1, yBottom, z1, x2, yTop, z2, wallMat);
    return;
  }
  const winW = Math.min(1.65, span * 0.42);
  const mid = (x1 + x2) * 0.5;
  const wx1 = mid - winW * 0.5;
  const wx2 = mid + winW * 0.5;
  const wy1 = yBottom + 1.02;
  const wy2 = yTop - 0.68;

  addBox(parent, x1, yBottom, z1, wx1, yTop, z2, wallMat);
  addBox(parent, wx2, yBottom, z1, x2, yTop, z2, wallMat);
  addBox(parent, wx1, yBottom, z1, wx2, wy1, z2, wallMat);
  addBox(parent, wx1, wy2, z1, wx2, yTop, z2, wallMat);

  // Molded sill, lintel header, casing & crisp window cross-mullions
  addBox(parent, wx1 - 0.1, wy1 - 0.08, z1 - 0.1, wx2 + 0.1, wy1 + 0.06, z2 + 0.1, mats.concrete);
  addBox(parent, wx1 - 0.09, wy2 - 0.03, z1 - 0.08, wx2 + 0.09, wy2 + 0.11, z2 + 0.08, mats.windowFrame);
  addBox(parent, wx1 - 0.04, wy1, z1 - 0.04, wx1 + 0.08, wy2, z2 + 0.04, mats.windowFrame);
  addBox(parent, wx2 - 0.08, wy1, z1 - 0.04, wx2 + 0.04, wy2, z2 + 0.04, mats.windowFrame);
  const wyMid = (wy1 + wy2) * 0.5;
  addBox(parent, mid - 0.025, wy1 + 0.04, zCenter - 0.035, mid + 0.025, wy2 - 0.02, zCenter + 0.035, mats.windowFrame, false);
  addBox(parent, wx1 + 0.06, wyMid - 0.025, zCenter - 0.035, wx2 - 0.06, wyMid + 0.025, zCenter + 0.035, mats.windowFrame, false);

  // Exterior louvered wooden shutters flanking residential windows
  if (withShutters && span > winW + 1.05) {
    const shZ = zCenter + outwardSign * (thickness * 0.5 + 0.05);
    addBox(parent, wx1 - 0.46, wy1 + 0.04, shZ - 0.04, wx1 - 0.04, wy2 - 0.02, shZ + 0.04, mats.shutterWood, false);
    addBox(parent, wx2 + 0.04, wy1 + 0.04, shZ - 0.04, wx2 + 0.46, wy2 - 0.02, shZ + 0.04, mats.shutterWood, false);
  }

  // Shatterable reflective glass pane inside window!
  addShatterableGlassPane(parent, mid, wyMid, zCenter, winW, wy2 - wy1, 'z', mats, glassPanes);
}

/** Wall segment along Z (facing +/-X) with architectural window, shutters & shatterable glass */
function addWindowedWallX(
  parent: THREE.Group,
  z1: number,
  z2: number,
  yBottom: number,
  yTop: number,
  xCenter: number,
  thickness: number,
  wallMat: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
  withShutters = false,
  outwardSign = 1,
) {
  const x1 = xCenter - thickness * 0.5;
  const x2 = xCenter + thickness * 0.5;
  const span = z2 - z1;
  if (span < 2.35) {
    addBox(parent, x1, yBottom, z1, x2, yTop, z2, wallMat);
    return;
  }
  const winW = Math.min(1.8, span * 0.36);
  const mid = (z1 + z2) * 0.5;
  const wz1 = mid - winW * 0.5;
  const wz2 = mid + winW * 0.5;
  const wy1 = yBottom + 1.02;
  const wy2 = yTop - 0.68;

  addBox(parent, x1, yBottom, z1, x2, yTop, wz1, wallMat);
  addBox(parent, x1, yBottom, wz2, x2, yTop, z2, wallMat);
  addBox(parent, x1, yBottom, wz1, x2, wy1, wz2, wallMat);
  addBox(parent, x1, wy2, wz1, x2, yTop, wz2, wallMat);

  addBox(parent, x1 - 0.1, wy1 - 0.08, wz1 - 0.1, x2 + 0.1, wy1 + 0.06, wz2 + 0.1, mats.concrete);
  addBox(parent, x1 - 0.08, wy2 - 0.03, wz1 - 0.09, x2 + 0.08, wy2 + 0.11, wz2 + 0.09, mats.windowFrame);
  addBox(parent, x1 - 0.04, wy1, wz1 - 0.04, x2 + 0.04, wy2, wz1 + 0.08, mats.windowFrame);
  addBox(parent, x1 - 0.04, wy1, wz2 - 0.08, x2 + 0.04, wy2, wz2 + 0.04, mats.windowFrame);
  const wyMid = (wy1 + wy2) * 0.5;
  addBox(parent, xCenter - 0.035, wy1 + 0.04, mid - 0.025, xCenter + 0.035, wy2 - 0.02, mid + 0.025, mats.windowFrame, false);
  addBox(parent, xCenter - 0.035, wyMid - 0.025, wz1 + 0.06, xCenter + 0.035, wyMid + 0.025, wz2 - 0.06, mats.windowFrame, false);

  if (withShutters && span > winW + 1.05) {
    const shX = xCenter + outwardSign * (thickness * 0.5 + 0.05);
    addBox(parent, shX - 0.04, wy1 + 0.04, wz1 - 0.46, shX + 0.04, wy2 - 0.02, wz1 - 0.04, mats.shutterWood, false);
    addBox(parent, shX - 0.04, wy1 + 0.04, wz2 + 0.04, shX + 0.04, wy2 - 0.02, wz2 + 0.46, mats.shutterWood, false);
  }

  addShatterableGlassPane(parent, xCenter, wyMid, mid, winW, wy2 - wy1, 'x', mats, glassPanes);
}

/**
 * Builds detailed visible stair treads, inclined side stringers, and **pass-through
 * double-bar handrails with vertical balusters** (purely visual — zero colliders so
 * players can freely walk or jump across handrails without snagging!).
 */
function addStaircaseVisual(
  parent: THREE.Group,
  x1: number,
  x2: number,
  zStart: number,
  zEnd: number,
  yStart: number,
  yEnd: number,
  stepMat: THREE.Material,
  railMat: THREE.Material,
  steps = 13,
  bothRails = false,
) {
  const dz = (zEnd - zStart) / steps;
  const dy = (yEnd - yStart) / steps;
  const width = Math.abs(x2 - x1);
  const cx = (x1 + x2) * 0.5;

  for (let i = 0; i < steps; i++) {
    const sy = yStart + (i + 0.5) * dy;
    const sz = zStart + (i + 0.5) * dz;
    const tread = new THREE.Mesh(
      new THREE.BoxGeometry(width, Math.max(0.14, Math.abs(dy) + 0.04), Math.abs(dz) + 0.08),
      stepMat,
    );
    // v56: topo do degrau = rampa de apoio (antes pé afundava 0,16 m)
    tread.position.set(cx, sy - Math.max(0.14, Math.abs(dy) + 0.04) / 2, sz);
    tread.castShadow = true;
    tread.receiveShadow = true;
    parent.add(tread);
  }

  // Inclined side stringer beams under treads
  for (const sx of [x1 + 0.06, x2 - 0.06]) {
    addBeamBetween(
      parent,
      new THREE.Vector3(sx, yStart + 0.05, zStart),
      new THREE.Vector3(sx, yEnd - 0.08, zEnd),
      0.13,
      railMat,
      false,
    );
  }

  // Pass-through Double-Bar Handrails + Vertical Balusters (ZERO collision in worldData!)
  const railXs = bothRails ? [x1 + 0.07, x2 - 0.07] : [cx > 0 ? x1 + 0.07 : x2 - 0.07];
  for (const railX of railXs) {
    // Top ergonomic handrail bar (+0.96m above treads)
    addBeamBetween(
      parent,
      new THREE.Vector3(railX, yStart + 0.96, zStart),
      new THREE.Vector3(railX, yEnd + 0.96, zEnd),
      0.075,
      railMat,
      false,
    );
    // Secondary mid-bar (+0.52m above treads)
    addBeamBetween(
      parent,
      new THREE.Vector3(railX, yStart + 0.52, zStart),
      new THREE.Vector3(railX, yEnd + 0.52, zEnd),
      0.045,
      railMat,
      false,
    );

    // 7 evenly spaced vertical baluster posts + newel caps
    const postCount = 6;
    for (let k = 0; k <= postCount; k++) {
      const frac = k / postCount;
      const py = yStart + (yEnd - yStart) * frac;
      const pz = zStart + (zEnd - zStart) * frac;
      const isEnd = k === 0 || k === postCount;
      const thick = isEnd ? 0.085 : 0.045;
      const post = new THREE.Mesh(new THREE.BoxGeometry(thick, 0.98, thick), railMat);
      post.position.set(railX, py + 0.49, pz);
      parent.add(post);
    }
  }
}

function addResidentialLotFence(
  parent: THREE.Group,
  s: StructureDef,
  trimMat: THREE.Material,
  mats: SharedMaterials,
) {
  const padX = s.width * 0.5 + 1.55;
  const padBack = s.depth * 0.5 + 1.45;
  const padFront = s.depth * 0.5 + 2.8;
  const wallH = 1.02;
  const thick = 0.22;
  const gateHalf = 2.05;

  addBox(parent, -padX, -0.5, -padBack, padX, wallH, -padBack + thick, mats.stoneBase, false);
  addBox(parent, -padX - 0.04, wallH, -padBack - 0.04, padX + 0.04, wallH + 0.12, -padBack + thick + 0.04, trimMat, false);
  addBox(parent, -padX, -0.5, -padBack, -padX + thick, wallH, padFront, mats.stoneBase, false);
  addBox(parent, padX - thick, -0.5, -padBack, padX, wallH, padFront, mats.stoneBase, false);
  addBox(parent, -padX, -0.5, padFront - thick, -gateHalf, wallH, padFront, mats.stoneBase, false);
  addBox(parent, gateHalf, -0.5, padFront - thick, padX, wallH, padFront, mats.stoneBase, false);

  const pillars: Array<[number, number]> = [
    [-padX + 0.12, -padBack + 0.12],
    [padX - 0.12, -padBack + 0.12],
    [-padX + 0.12, padFront - 0.12],
    [padX - 0.12, padFront - 0.12],
    [-gateHalf, padFront - 0.12],
    [gateHalf, padFront - 0.12],
  ];
  for (const [px, pz] of pillars) {
    addBox(parent, px - 0.23, -0.5, pz - 0.23, px + 0.23, wallH + 0.36, pz + 0.23, trimMat, false);
    addBox(parent, px - 0.27, wallH + 0.36, pz - 0.27, px + 0.27, wallH + 0.44, pz + 0.27, mats.concrete, false);
  }
}

// ============================================================================
// 1. UPGRADED TWO-STORY BATTLE ROYALE HOUSE (Shutters, Glass, Chimney, Porch, Quoin Trim)
// ============================================================================
function buildTwoStoryHouse(
  s: StructureDef,
  stucco: THREE.Material,
  trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  const hw = s.width * 0.5;
  const hd = s.depth * 0.5;
  const t = 0.32;
  const f1Y = 3.85;
  const wallH = 3.6;
  const roofBaseY = f1Y + wallH;

  // v55: piso térreo RENTE ao chão (pedido do Erick): só a cor do piso,
  // sem altura/degrau — pé nunca fica debaixo do chão. Fundação é saia
  // enterrada até 0,02; varanda e entrada no mesmo nível da rua.
  addBox(g, -hw - 0.28, -1.8, -hd - 0.28, hw + 0.28, 0.02, hd + 1.42, mats.stoneBase, false);
  addBox(g, -1.85, -0.3, hd + 1.4, 1.85, 0.02, hd + 2.42, mats.concrete, false);
  addBox(g, -hw + t, -0.01, -hd + t, hw - t, 0.02, hd - t, mats.interiorTile, false);

  // Architectural Corner Stone Pilasters (Quoins) running full 2-story height!
  for (const cx of [-hw - 0.06, hw - 0.32]) {
    for (const cz of [-hd - 0.06, hd - 0.32]) {
      addBox(g, cx, 0.02, cz, cx + 0.38, roofBaseY + 0.04, cz + 0.38, trim, false);
    }
  }

  // --- GROUND FLOOR (TÉRREO) WALLS ---
  addWindowedWallZ(g, -hw, -1.2, 0.02, f1Y, hd - t * 0.5, t, stucco, mats, glassPanes, true, 1);
  addWindowedWallZ(g, 1.2, hw, 0.02, f1Y, hd - t * 0.5, t, stucco, mats, glassPanes, true, 1);
  // Front Entrance Frame + Recessed Rain Awning + Propped-Open Door with Brass Handle
  addBox(g, -1.2, 2.65, hd - t, 1.2, f1Y, hd, stucco);
  addBox(g, -1.28, 0.02, hd - t - 0.05, -1.12, 2.72, hd + 0.06, mats.windowFrame);
  addBox(g, 1.12, 0.02, hd - t - 0.05, 1.28, 2.72, hd + 0.06, mats.windowFrame);
  addBox(g, -1.34, 2.64, hd - t - 0.08, 1.34, 2.8, hd + 0.1, mats.windowFrame);
  addBox(g, -1.48, 2.86, hd, 1.48, 2.98, hd + 0.52, mats.terracotta, false);
  // Open wooden door swung inward on left hinge + brass doorknob
  const openDoorGroup = new THREE.Group();
  openDoorGroup.position.set(-1.12, 1.44, hd - t - 0.06);
  openDoorGroup.rotation.y = 0.18;
  const openDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.32, 1.04), mats.shutterWood);
  openDoor.position.set(0, 0, -0.52);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), mats.goldAccent);
  knob.position.set(0.06, -0.06, -0.92);
  openDoorGroup.add(openDoor, knob);
  g.add(openDoorGroup);

  // Detalhes de fachada: persianas de madeira ao lado da porta, floreiras com
  // flores na janela do térreo e lampião aceso sobre a entrada.
  const shutterMat = mats.shutterWood;
  for (const sx of [-1.85, 1.85]) {
    addBox(g, sx - 0.28, 0.85, hd + 0.02, sx + 0.28, 2.15, hd + 0.1, shutterMat, false);
  }
  const flowerGreen = new THREE.MeshStandardMaterial({ color: 0x3f7a34, roughness: 0.9 });
  const flowerRed = new THREE.MeshStandardMaterial({ color: 0xd43d2a, roughness: 0.6 });
  const flowerYellow = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.6 });
  for (const fx of [-2.6, 2.6]) {
    addBox(g, fx - 0.55, 0.95, hd + 0.02, fx + 0.55, 1.18, hd + 0.3, shutterMat, false);
    for (let fi = 0; fi < 3; fi++) {
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 6),
        fi % 2 === 0 ? flowerRed : flowerYellow,
      );
      bloom.position.set(fx - 0.32 + fi * 0.32, 1.28, hd + 0.16);
      g.add(bloom);
    }
    const leaves = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.2), flowerGreen);
    leaves.position.set(fx, 1.22, hd + 0.16);
    g.add(leaves);
  }
  const porchLamp = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.3, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x2b2b2b,
      emissive: 0xffc861,
      emissiveIntensity: 1.6,
      roughness: 0.4,
    }),
  );
  porchLamp.position.set(0, 3.12, hd + 0.12);
  g.add(porchLamp);

  // Back wall (-Z) with rear tactical exit doorway
  addBox(g, -hw, 0.02, -hd, -3.2, f1Y, -hd + t, stucco);
  addWindowedWallZ(g, -1.2, hw, 0.02, f1Y, -hd + t * 0.5, t, stucco, mats, glassPanes, true, -1);
  addBox(g, -3.2, 2.65, -hd, -1.2, f1Y, -hd + t, stucco);
  addBox(g, -3.24, 0.02, -hd - 0.04, -3.12, 2.7, -hd + t + 0.04, mats.windowFrame);
  addBox(g, -1.28, 0.02, -hd - 0.04, -1.16, 2.7, -hd + t + 0.04, mats.windowFrame);

  // Side walls (-X and +X) with shutters & shatterable glass
  addWindowedWallX(g, -hd, hd, 0.02, f1Y, -hw + t * 0.5, t, stucco, mats, glassPanes, true, -1);
  addWindowedWallX(g, -hd, hd, 0.02, f1Y, hw - t * 0.5, t, stucco, mats, glassPanes, true, 1);

  // Interior Details: Wooden cover table, tactical shelf & warm overhead ceiling beams
  addBox(g, -hw + 1.0, 0.02, -0.8, -hw + 2.4, 1.12, 0.8, mats.wood);
  addBox(g, -hw + 0.9, 0.02, -hd + 0.8, -hw + 1.9, 1.22, -hd + 1.8, mats.wood);
  for (const bz of [-hd + 1.8, 0, hd - 1.8]) {
    addBox(g, -hw + t, f1Y - 0.44, bz - 0.1, hw - 2.4, f1Y - 0.28, bz + 0.1, mats.shutterWood, false);
  }


  // --- MÓVEIS (sala, cozinha, quarto) — materiais compartilhados, merge estático ---
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x365f7a, roughness: 0.95 });
  const fabricMat = new THREE.MeshStandardMaterial({ color: 0xb8a88f, roughness: 0.95 });
  const rugMat = new THREE.MeshStandardMaterial({ color: 0x7a2e2e, roughness: 1 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe8ecef, roughness: 0.35, metalness: 0.15 });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0a1420, emissive: 0x1d4ed8, emissiveIntensity: 0.55, roughness: 0.2 });
  // Sala: sofá + mesa de centro + tapete + rack/TV (longe da porta e da escada)
  addBox(g, -hw+0.7, 0.02, hd-1.75, -hw+3.2, 0.85, hd-0.75, sofaMat);
  addBox(g, -hw+0.7, 0.85, hd-1.0, -hw+3.2, 1.35, hd-0.7, sofaMat);
  addBox(g, -hw+0.55, 0.02, hd-1.8, -hw+0.85, 1.1, hd-0.7, sofaMat);
  addBox(g, -hw+3.05, 0.02, hd-1.8, -hw+3.35, 1.1, hd-0.7, sofaMat);
  addBox(g, -hw+0.8, 0.31, hd-3.1, -hw+3.1, 0.36, hd-1.85, rugMat, false);
  addBox(g, -hw+1.15, 0.36, hd-2.85, -hw+2.75, 0.72, hd-2.15, mats.wood);
  addBox(g, -hw+0.85, 0.02, hd-3.75, -hw+3.05, 0.85, hd-3.3, mats.shutterWood);
  addBox(g, -hw+1.05, 0.95, hd-3.62, -hw+2.85, 1.95, hd-3.5, screenMat, false);
  // Sala de jantar: mesa + 4 cadeiras
  addBox(g, -2.0, 0.95, -0.7, 0.1, 1.08, 0.7, mats.wood);
  for (const [lx,lz] of [[-1.85,-0.55],[-0.05,-0.55],[-1.85,0.55],[-0.05,0.55]] as const)
    addBox(g, lx, 0.02, lz, lx+0.12, 0.95, lz+0.12, mats.shutterWood);
  for (const cx of [-1.6,-0.5]) for (const cz of [-1.25,0.95]) {
    addBox(g, cx, 0.72, cz, cx+0.5, 0.82, cz+0.45, mats.shutterWood);
    addBox(g, cx, 0.82, cz+(cz<0?0:0.38), cx+0.5, 1.45, cz+(cz<0?0.08:0.45), mats.shutterWood);
  }
  // Cozinha: bancada + geladeira (parede dos fundos, sem bloquear saída traseira)
  addBox(g, 0.4, 0.02, -hd+0.45, 2.7, 1.25, -hd+1.25, whiteMat);
  addBox(g, 0.4, 1.25, -hd+0.4, 2.7, 1.36, -hd+1.3, mats.darkSteel);
  addBox(g, 2.85, 0.02, -hd+0.45, 3.6, 2.35, -hd+1.3, whiteMat);
  addBox(g, 2.85, 1.65, -hd+1.28, 3.6, 1.72, -hd+1.34, mats.darkSteel, false);
  // Estante com livros (parede oeste)
  addBox(g, -hw+0.45, 0.02, 1.6, -hw+0.95, 2.3, 3.1, mats.shutterWood);
  for (let bi=0; bi<6; bi++)
    addBox(g, -hw+0.95, 0.65+ (bi%3)*0.55, 1.75+Math.floor(bi/3)*0.7, -hw+1.08, 1.05+(bi%3)*0.55, 2.25+Math.floor(bi/3)*0.7,
      bi%2? mats.safetyRed : mats.hazardYellow, false);
  // Quarto (1º andar): cama, criado-mudo, guarda-roupa, escrivaninha
  addBox(g, -hw+0.6, f1Y, -hd+0.6, -hw+2.7, f1Y+0.55, -hd+2.9, mats.wood);
  addBox(g, -hw+0.7, f1Y+0.55, -hd+0.7, -hw+2.6, f1Y+0.85, -hd+2.8, fabricMat);
  addBox(g, -hw+0.8, f1Y+0.85, -hd+0.8, -hw+1.7, f1Y+1.02, -hd+1.35, whiteMat, false);
  addBox(g, -hw+0.6, f1Y, -hd+0.45, -hw+2.7, f1Y+1.25, -hd+0.62, mats.shutterWood);
  addBox(g, -hw+2.9, f1Y, -hd+0.6, -hw+3.6, f1Y+0.8, -hd+1.3, mats.wood);
  addBox(g, -hw+0.5, f1Y, 0.8, -hw+1.3, f1Y+2.5, 2.9, mats.shutterWood);
  addBox(g, -1.6, f1Y+0.95, hd-1.5, 0.4, f1Y+1.08, hd-0.7, mats.wood);
  addBox(g, -0.85, f1Y+0.68, hd-2.15, -0.35, f1Y+0.78, hd-1.7, mats.shutterWood);
  addBox(g, -hw+3.0, f1Y+0.01, -hd+1.0, -hw+4.6, f1Y+0.06, -hd+2.8, rugMat, false);

  // --- INTERIOR STAIRCASE TO 1º ANDAR (with Pass-Through Double Handrail!) ---
  const stairX1 = hw - 2.35;
  const stairX2 = hw - 0.35;
  addStaircaseVisual(g, stairX1, stairX2, 2.0, -2.7, 0.02, f1Y, mats.wood, mats.shutterWood, 13, false);

  // --- 1º ANDAR FLOOR SLABS, CORNICE BELT & UPGRADED VERANDA ---
  addBox(g, -hw, f1Y - 0.32, -hd, stairX1 + 0.05, f1Y, hd, mats.interiorTile);
  addBox(g, stairX1, f1Y - 0.32, -hd, hw, f1Y, -2.6, mats.interiorTile);
  // v56: cornija só no perímetro — laje cheia fechava o vão da escada
  addBox(g, -hw - 0.16, f1Y - 0.36, hd - 0.02, hw + 0.16, f1Y - 0.02, hd + 0.16, trim, false);
  addBox(g, -hw - 0.16, f1Y - 0.36, -hd - 0.16, hw + 0.16, f1Y - 0.02, -hd + 0.02, trim, false);
  addBox(g, -hw - 0.16, f1Y - 0.36, -hd, -hw + 0.02, f1Y - 0.02, hd, trim, false);
  addBox(g, hw - 0.02, f1Y - 0.36, -hd, hw + 0.16, f1Y - 0.02, hd, trim, false);

  // Iconic Front Veranda (Varanda) with Stone Column Bases, Timber Posts & Open Balustrade
  addBox(g, -hw, f1Y - 0.28, hd - 0.05, hw - 1.2, f1Y, hd + 2.12, mats.concrete);
  for (const px of [-hw + 0.28, -1.65, 1.65, hw - 1.48]) {
    // Stone column plinth + tapered timber porch column + capital
    addBox(g, px - 0.22, 0.02, hd + 1.66, px + 0.22, 1.12, hd + 2.1, mats.stoneBase, false);
    addBox(g, px - 0.13, 1.12, hd + 1.75, px + 0.13, f1Y - 0.26, hd + 2.01, trim);
    addBox(g, px - 0.2, f1Y - 0.42, hd + 1.68, px + 0.2, f1Y - 0.26, hd + 2.08, mats.concrete, false);
  }
  // Veranda lower knee wall + decorative top rail + spaced vertical balusters
  addBox(g, -hw, f1Y, hd + 1.92, hw - 1.2, f1Y + 0.56, hd + 2.12, stucco);
  addBox(g, -hw - 0.04, f1Y + 0.96, hd + 1.88, hw - 1.16, f1Y + 1.08, hd + 2.16, trim);
  const railSpanStart = -hw + 0.4;
  const railSpanEnd = hw - 1.6;
  for (let bx = railSpanStart; bx <= railSpanEnd; bx += 0.65) {
    addBox(g, bx - 0.04, f1Y + 0.56, hd + 1.97, bx + 0.04, f1Y + 0.96, hd + 2.05, trim, false);
  }
  addBox(g, -hw, f1Y, hd, -hw + 0.22, f1Y + 1.02, hd + 2.12, stucco);
  addBox(g, hw - 1.42, f1Y, hd, hw - 1.2, f1Y + 1.02, hd + 2.12, stucco);

  // Exterior Side AC Condenser Unit & Galvanized Rain Downspout Pipe
  addBox(g, -hw - 0.46, f1Y + 0.45, -1.6, -hw, f1Y + 1.06, -0.75, mats.concrete, false);
  addBox(g, -hw - 0.49, f1Y + 0.55, -1.45, -hw - 0.44, f1Y + 0.96, -0.9, mats.darkSteel, false);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, roofBaseY, 6), mats.darkSteel);
  pipe.position.set(hw + 0.09, roofBaseY * 0.5 + 0.14, -hd - 0.05);
  g.add(pipe);

  // --- 1º ANDAR PERIMETER WALLS ---
  addWindowedWallZ(g, -hw, -1.2, f1Y, roofBaseY, hd - t * 0.5, t, stucco, mats, glassPanes, true, 1);
  addWindowedWallZ(g, 1.2, hw, f1Y, roofBaseY, hd - t * 0.5, t, stucco, mats, glassPanes, true, 1);
  addBox(g, -1.2, f1Y + 2.38, hd - t, 1.2, roofBaseY, hd, stucco);
  addBox(g, -1.24, f1Y, hd - t - 0.04, -1.12, f1Y + 2.42, hd + 0.04, mats.windowFrame);
  addBox(g, 1.12, f1Y, hd - t - 0.04, 1.24, f1Y + 2.42, hd + 0.04, mats.windowFrame);
  addBox(g, -1.28, f1Y + 2.38, hd - t - 0.06, 1.28, f1Y + 2.5, hd + 0.06, mats.windowFrame);

  addWindowedWallZ(g, -hw, hw, f1Y, roofBaseY, -hd + t * 0.5, t, stucco, mats, glassPanes, true, -1);
  addWindowedWallX(g, -hd, hd, f1Y, roofBaseY, -hw + t * 0.5, t, stucco, mats, glassPanes, true, -1);
  addWindowedWallX(g, -hd, hd, f1Y, roofBaseY, hw - t * 0.5, t, stucco, mats, glassPanes, true, 1);

  // --- UPGRADED PITCHED TERRACOTTA ROOF + EAVES + FASCIA + BRICK CHIMNEY ---
  const roofPeakH = 2.75;
  const overhang = 0.95;
  const slopeHalfSpan = hd + overhang;
  const slopeLen = Math.hypot(slopeHalfSpan, roofPeakH);
  const slopeAngle = Math.atan2(roofPeakH, slopeHalfSpan);

  const leftSlope = new THREE.Mesh(
    new THREE.BoxGeometry(s.width + overhang * 2, 0.24, slopeLen),
    mats.terracotta,
  );
  leftSlope.position.set(0, roofBaseY + roofPeakH * 0.5, -slopeHalfSpan * 0.5);
  leftSlope.rotation.x = -slopeAngle;
  leftSlope.castShadow = true;
  leftSlope.receiveShadow = true;
  g.add(leftSlope);

  const rightSlope = new THREE.Mesh(
    new THREE.BoxGeometry(s.width + overhang * 2, 0.24, slopeLen),
    mats.terracotta,
  );
  rightSlope.position.set(0, roofBaseY + roofPeakH * 0.5, slopeHalfSpan * 0.5);
  rightSlope.rotation.x = slopeAngle;
  rightSlope.castShadow = true;
  rightSlope.receiveShadow = true;
  g.add(rightSlope);

  // Exposed dark-wood roof eaves fascia, angled gable bargeboards & terracotta ridge cap
  addBox(g, -hw - overhang, roofBaseY + roofPeakH - 0.04, -0.24, hw + overhang, roofBaseY + roofPeakH + 0.22, 0.24, mats.terracotta, false);
  addBox(g, -hw - overhang, roofBaseY - 0.14, -hd - overhang, hw + overhang, roofBaseY + 0.06, -hd - overhang + 0.14, mats.shutterWood, false);
  addBox(g, -hw - overhang, roofBaseY - 0.14, hd + overhang - 0.14, hw + overhang, roofBaseY + 0.06, hd + overhang, mats.shutterWood, false);
  for (const gx of [-hw - overhang + 0.14, hw + overhang - 0.14]) {
    addBeamBetween(g, new THREE.Vector3(gx, roofBaseY, -slopeHalfSpan), new THREE.Vector3(gx, roofBaseY + roofPeakH + 0.1, 0), 0.14, mats.shutterWood, false);
    addBeamBetween(g, new THREE.Vector3(gx, roofBaseY, slopeHalfSpan), new THREE.Vector3(gx, roofBaseY + roofPeakH + 0.1, 0), 0.14, mats.shutterWood, false);
  }

  // Brick Chimney rising through back roof slope + terracotta chimney crown
  addBox(g, -hw + 1.6, roofBaseY + 0.8, -hd * 0.55, -hw + 2.55, roofBaseY + 3.45, -hd * 0.55 + 0.95, mats.stoneBase);
  addBox(g, -hw + 1.5, roofBaseY + 3.45, -hd * 0.55 - 0.08, -hw + 2.65, roofBaseY + 3.65, -hd * 0.55 + 1.03, trim);

  // Triangular gable end walls + attic louver vent
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-hd, 0);
  gableShape.lineTo(hd, 0);
  gableShape.lineTo(0, roofPeakH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: t, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);

  const westGable = new THREE.Mesh(gableGeo, stucco);
  westGable.position.set(-hw, roofBaseY, 0);
  westGable.castShadow = true;
  g.add(westGable);

  const eastGable = new THREE.Mesh(gableGeo, stucco);
  eastGable.position.set(hw - t, roofBaseY, 0);
  eastGable.castShadow = true;
  g.add(eastGable);

  // Gable attic wood louver vents
  addBox(g, -hw - 0.05, roofBaseY + 1.15, -0.45, -hw + 0.05, roofBaseY + 1.75, 0.45, mats.shutterWood, false);
  addBox(g, hw - 0.05, roofBaseY + 1.15, -0.45, hw + 0.05, roofBaseY + 1.75, 0.45, mats.shutterWood, false);

  return g;
}

// ============================================================================
// 1b. CASA JARDIM — casa nova e detalhada (2 andares + jardim frontal)
// Reaproveita a casa de 2 andares (mesma colisão do mapa) e adiciona jardim:
// caminho de pedras, canteiros com flores, mesa externa com bancos, sebes,
// postes com lampião e casinha de passarinho. Tudo visual, sem mudar colisão.
// ============================================================================
function buildGardenHouse(
  s: StructureDef,
  stucco: THREE.Material,
  trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = buildTwoStoryHouse(s, stucco, trim, mats, glassPanes);
  const hw = s.width * 0.5;
  const hd = s.depth * 0.5;

  const soilMat = new THREE.MeshStandardMaterial({ color: 0x4a2f1d, roughness: 0.95 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2f6b2a, roughness: 0.92 });
  const bloomRed = new THREE.MeshStandardMaterial({ color: 0xd43d2a, roughness: 0.55 });
  const bloomYellow = new THREE.MeshStandardMaterial({ color: 0xf2c230, roughness: 0.55 });
  const bloomWhite = new THREE.MeshStandardMaterial({ color: 0xf5f0e6, roughness: 0.55 });
  const lampGlow = new THREE.MeshStandardMaterial({
    color: 0x2b2b2b,
    emissive: 0xffc861,
    emissiveIntensity: 1.6,
    roughness: 0.4,
  });
  const blooms = [bloomRed, bloomYellow, bloomWhite];

  // Caminho de pedras da varanda até o portão
  for (let i = 0; i < 4; i++) {
    const z0 = hd + 2.6 + i * 1.25;
    addBox(g, -1.0, 0.3, z0, 1.0, 0.38, z0 + 1.1, mats.stoneBase, false);
  }

  // Canteiros com flores dos dois lados do caminho
  for (const side of [-1, 1] as const) {
    const cx = side * 3.4;
    addBox(g, cx - 1.3, 0.3, hd + 2.9, cx + 1.3, 0.62, hd + 4.3, soilMat, false);
    for (let i = 0; i < 5; i++) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), blooms[i % 3]);
      flower.position.set(cx - 1.0 + i * 0.5, 0.72, hd + 3.6);
      g.add(flower);
    }
    const leaves = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 1.1), hedgeMat);
    leaves.position.set(cx, 0.66, hd + 3.6);
    g.add(leaves);
  }

  // Sebes baixas marcando o jardim (não bloqueiam a passagem central)
  for (const side of [-1, 1] as const) {
    addBox(g, side * (hw + 1.3) - 0.3, 0.3, hd + 1.2, side * (hw + 1.3) + 0.3, 0.85, hd + 5.6, hedgeMat, false);
  }

  // Mesa externa de madeira com dois bancos (lado oeste)
  const tx = -(hw + 2.4);
  addBox(g, tx - 0.95, 0.95, -1.6, tx + 0.95, 1.03, -0.4, mats.wood, false);
  for (const [lx, lz] of [[-0.8, -1.45], [0.8, -1.45], [-0.8, -0.55], [0.8, -0.55]] as const) {
    addBox(g, tx + lx - 0.07, 0.3, lz - 0.07, tx + lx + 0.07, 0.95, lz + 0.07, mats.shutterWood, false);
  }
  for (const bz of [-2.15, 0.15] as const) {
    addBox(g, tx - 0.95, 0.55, bz - 0.25, tx + 0.95, 0.63, bz + 0.25, mats.shutterWood, false);
  }

  // Postes com lampião dos dois lados do caminho
  for (const side of [-1, 1] as const) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.9, 8), mats.darkSteel);
    post.position.set(side * 1.5, 1.25, hd + 5.2);
    g.add(post);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.24), lampGlow);
    lamp.position.set(side * 1.5, 2.32, hd + 5.2);
    g.add(lamp);
  }

  // Casinha de passarinho num poste no canto do jardim
  const birdPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8), mats.shutterWood);
  birdPost.position.set(hw + 2.2, 1.4, hd + 4.6);
  const birdHouse = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.5), mats.shutterWood);
  birdHouse.position.set(hw + 2.2, 2.7, hd + 4.6);
  const birdRoof = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.35, 4), trim);
  birdRoof.position.set(hw + 2.2, 3.1, hd + 4.6);
  birdRoof.rotation.y = Math.PI / 4;
  g.add(birdPost, birdHouse, birdRoof);

  return g;
}

// ============================================================================
// 2. CLOCK TOWER (3-STORY + BELFRY CLOCK SPIRE + SHATTERABLE GLASS + HANDRAILS)
// ============================================================================
function buildClockTower(
  _s: StructureDef,
  stucco: THREE.Material,
  trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  const hw = 8;
  const hd = 8;
  const t = 0.45;
  const f1 = 4.2;
  const f2 = 8.2;
  const roof = 12.2;

  addBox(g, -hw - 0.35, -2.0, -hd - 0.35, hw + 0.35, 0.3, hd + 0.35, mats.stoneBase, false);

  for (const cx of [-hw, hw - 0.9]) {
    for (const cz of [-hd, hd - 0.9]) {
      addBox(g, cx - 0.12, 0.3, cz - 0.12, cx + 1.02, roof + 1.25, cz + 1.02, trim);
    }
  }

  addWindowedWallZ(g, -hw, -2.2, 0.3, f1, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 2.2, hw, 0.3, f1, hd - t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -2.2, 3.25, hd - t, 2.2, f1, hd, trim);

  addWindowedWallZ(g, -hw, -2.2, 0.3, f1, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 2.2, hw, 0.3, f1, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -2.2, 3.25, -hd, 2.2, f1, -hd + t, trim);

  addWindowedWallX(g, -hd, hd, 0.3, f1, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, 0.3, f1, hw - t * 0.5, t, stucco, mats, glassPanes);

  addStaircaseVisual(g, 5.0, 7.4, 4.0, -3.6, 0.3, f1, mats.concrete, mats.darkSteel, 14);

  addBox(g, -hw, f1 - 0.36, -hd, 5.1, f1, hd, mats.concrete);
  addBox(g, 5.0, f1 - 0.36, -hd, hw, f1, -3.5, mats.concrete);
  addBox(g, -5.5, f1 - 0.32, hd - 0.05, 5.5, f1, hd + 2.2, mats.concrete);
  addBox(g, -5.5, f1, hd + 1.95, 5.5, f1 + 1.08, hd + 2.22, trim);
  for (const bx of [-5.1, -2.4, 2.4, 5.1]) {
    addBox(g, bx - 0.22, 0.3, hd + 1.75, bx + 0.22, f1 - 0.3, hd + 2.15, trim);
  }

  addWindowedWallZ(g, -hw, -1.5, f1, f2, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 1.5, hw, f1, f2, hd - t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -1.5, f1 + 2.6, hd - t, 1.5, f2, hd, stucco);
  addWindowedWallZ(g, -hw, hw, f1, f2, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f1, f2, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f1, f2, hw - t * 0.5, t, stucco, mats, glassPanes);

  addStaircaseVisual(g, -7.4, -5.0, -3.6, 3.8, f1, f2, mats.concrete, mats.darkSteel, 14);

  addBox(g, -5.1, f2 - 0.36, -hd, hw, f2, hd, mats.concrete);
  addBox(g, -hw, f2 - 0.36, 3.7, -5.0, f2, hd, mats.concrete);
  addWindowedWallZ(g, -hw, hw, f2, roof, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, -hw, hw, f2, roof, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f2, roof, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f2, roof, hw - t * 0.5, t, stucco, mats, glassPanes);

  addStaircaseVisual(g, 5.0, 7.4, 3.8, -3.6, f2, roof, mats.darkSteel, mats.goldAccent, 14);

  addBox(g, -hw, roof - 0.4, -hd, 5.1, roof, hd, mats.concrete);
  addBox(g, 5.0, roof - 0.4, -hd, hw, roof, -3.5, mats.concrete);
  addBox(g, 5.0, roof - 0.4, 3.7, hw, roof, hd, mats.concrete);

  addBox(g, -hw, roof, hd - 0.35, hw, roof + 1.12, hd, trim);
  addBox(g, -hw, roof, -hd, hw, roof + 1.12, -hd + 0.35, trim);
  addBox(g, -hw, roof, -hd, -hw + 0.35, roof + 1.12, hd, trim);
  addBox(g, hw - 0.35, roof, -hd, hw, roof + 1.12, hd, trim);

  const belfryBase = roof;
  const belfryTop = roof + 7.2;
  addBox(g, -3.4, belfryBase, -3.4, 3.4, belfryTop, 3.4, stucco);
  addBox(g, -3.75, belfryTop - 0.45, -3.75, 3.75, belfryTop + 0.2, 3.75, trim);

  const dialGeo = new THREE.CylinderGeometry(2.05, 2.05, 0.16, 24);
  dialGeo.rotateX(Math.PI / 2);
  const dialY = belfryBase + 4.0;
  for (const ds of [
    { x: 0, z: 3.46, ry: 0 },
    { x: 0, z: -3.46, ry: Math.PI },
    { x: 3.46, z: 0, ry: Math.PI / 2 },
    { x: -3.46, z: 0, ry: -Math.PI / 2 },
  ]) {
    const dial = new THREE.Mesh(dialGeo, mats.clockFace);
    dial.position.set(ds.x, dialY, ds.z);
    dial.rotation.y = ds.ry;
    g.add(dial);
  }

  const spire = new THREE.Mesh(new THREE.ConeGeometry(5.2, 5.4, 4), mats.terracotta);
  spire.position.set(0, belfryTop + 2.85, 0);
  spire.rotation.y = Math.PI / 4;
  spire.castShadow = true;
  g.add(spire);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, 2.2, 8), mats.goldAccent);
  finial.position.set(0, belfryTop + 6.4, 0);
  g.add(finial);

  return g;
}

// ============================================================================
// 3. FACTORY (INDUSTRIAL WAREHOUSE + CATWALKS + WALKABLE ROOFTOP)
// ============================================================================
function buildFactory(
  _s: StructureDef,
  _stucco: THREE.Material,
  trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  const hw = 11;
  const hd = 8;
  const t = 0.4;
  const f1 = 4.4;
  const roof = 8.8;

  addBox(g, -hw - 0.5, -2.0, -hd - 0.5, hw + 0.5, 0.3, hd + 0.5, mats.concrete, false);

  addBox(g, -hw, 0.3, hd - t, -3.0, 2.2, hd, mats.concrete);
  addWindowedWallZ(g, -hw, -3.0, 2.2, roof, hd - t * 0.5, t, mats.corrugated, mats, glassPanes);
  addBox(g, 3.0, 0.3, hd - t, hw, 2.2, hd, mats.concrete);
  addWindowedWallZ(g, 3.0, hw, 2.2, roof, hd - t * 0.5, t, mats.corrugated, mats, glassPanes);
  addBox(g, -3.0, 5.4, hd - t, 3.0, roof, hd, mats.darkSteel);

  addBox(g, -hw, 0.3, -hd, -3.0, 2.2, -hd + t, mats.concrete);
  addBox(g, -hw, 2.2, -hd, -3.0, roof, -hd + t, mats.corrugated);
  addBox(g, 3.0, 0.3, -hd, hw, 2.2, -hd + t, mats.concrete);
  addBox(g, 3.0, 2.2, -hd, hw, roof, -hd + t, mats.corrugated);
  addBox(g, -3.0, 5.4, -hd, 3.0, roof, -hd + t, mats.darkSteel);

  addBox(g, -hw, 0.3, -hd, -hw + t, 2.2, hd, mats.concrete);
  addBox(g, -hw, 2.2, -hd, -hw + t, roof, hd, mats.corrugated);
  addBox(g, hw - t, 0.3, -hd, hw, 2.2, hd, mats.concrete);
  addBox(g, hw - t, 2.2, -hd, hw, roof, hd, mats.corrugated);

  for (let z = -hd; z <= hd; z += 4) {
    addBox(g, -hw - 0.2, 0.3, z - 0.2, -hw + 0.1, roof + 1.0, z + 0.2, trim);
    addBox(g, hw - 0.1, 0.3, z - 0.2, hw + 0.2, roof + 1.0, z + 0.2, trim);
  }

  addStaircaseVisual(g, -hw + 0.5, -hw + 3.0, 4.0, -4.5, 0.3, f1, mats.darkSteel, mats.hazardYellow, 14);

  addBox(g, -hw, f1 - 0.28, -hd, hw, f1, -4.4, mats.darkSteel);
  addBox(g, hw - 3.6, f1 - 0.28, -4.5, hw, f1, hd, mats.darkSteel);
  addBox(g, -hw + 3.0, f1 + 0.9, -4.5, hw - 3.6, f1 + 1.02, -4.4, mats.hazardYellow);

  addStaircaseVisual(g, hw - 3.2, hw - 0.6, -4.4, 4.2, f1, roof, mats.darkSteel, mats.hazardYellow, 14);

  addBox(g, -hw, roof - 0.42, -hd, hw - 3.1, roof, hd, mats.concrete);
  addBox(g, hw - 3.2, roof - 0.42, -hd, hw, roof, -4.3, mats.concrete);
  addBox(g, hw - 3.2, roof - 0.42, 4.1, hw, roof, hd, mats.concrete);

  addBox(g, -hw, roof, hd - 0.35, hw, roof + 1.08, hd, trim);
  addBox(g, -hw, roof, -hd, hw, roof + 1.08, -hd + 0.35, trim);
  addBox(g, -hw, roof, -hd, -hw + 0.35, roof + 1.08, hd, trim);
  addBox(g, hw - 0.35, roof, -hd, hw, roof + 1.08, hd, trim);

  for (const sx of [-6.8, -4.2]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 7.2, 12), mats.darkSteel);
    stack.position.set(sx, roof + 3.6, -4.8);
    stack.castShadow = true;
    g.add(stack);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.6, 12), mats.safetyRed);
    band.position.set(sx, roof + 5.8, -4.8);
    g.add(band);
  }

  addBox(g, -2.0, roof, 2.2, 1.5, roof + 1.5, 4.8, mats.corrugated);
  addBox(g, 3.0, roof, -5.5, 5.2, roof + 1.3, -3.5, mats.wood);

  const silo = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 3.4, 14), mats.corrugated);
  silo.position.set(-7.5, roof + 3.2, 4.2);
  silo.castShadow = true;
  g.add(silo);
  for (const lx of [-8.4, -6.6]) {
    for (const lz of [3.3, 5.1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.8, 6), mats.darkSteel);
      leg.position.set(lx, roof + 0.9, lz);
      g.add(leg);
    }
  }

  return g;
}

// ============================================================================
// 4. 3-STORY RESIDENTIAL APARTMENTS
// ============================================================================
function buildApartments(
  _s: StructureDef,
  stucco: THREE.Material,
  trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  const hw = 7.5;
  const hd = 6.0;
  const t = 0.35;
  const f1 = 3.8;
  const f2 = 7.4;
  const roof = 11.0;

  // v55: térreo rente ao chão, só cor de piso, sem degrau.
  addBox(g, -hw - 0.3, -2.0, -hd - 0.3, hw + 0.3, 0.02, hd + 1.2, mats.interiorTile, false);

  addWindowedWallZ(g, -hw, -1.5, 0.02, f1, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 1.5, hw, 0.02, f1, hd - t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -1.5, 2.75, hd - t, 1.5, f1, hd, trim);
  addWindowedWallZ(g, -hw, hw, 0.02, f1, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, 0.02, f1, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, 0.02, f1, hw - t * 0.5, t, stucco, mats, glassPanes);

  addStaircaseVisual(g, hw - 2.6, hw - 0.45, 2.8, -3.2, 0.02, f1, mats.concrete, mats.darkSteel, 12);

  addBox(g, -hw, f1 - 0.32, -hd, hw - 2.5, f1, hd, mats.concrete);
  addBox(g, hw - 2.6, f1 - 0.32, -hd, hw, f1, -3.1, mats.concrete);
  addBox(g, -hw - 0.14, f1 - 0.34, hd - 0.02, hw + 0.14, f1 - 0.02, hd + 0.14, trim, false);
  addBox(g, -hw - 0.14, f1 - 0.34, -hd - 0.14, hw + 0.14, f1 - 0.02, -hd + 0.02, trim, false);
  addBox(g, -hw - 0.14, f1 - 0.34, -hd, -hw + 0.02, f1 - 0.02, hd, trim, false);
  addBox(g, hw - 0.02, f1 - 0.34, -hd, hw + 0.14, f1 - 0.02, hd, trim, false);
  addBox(g, -hw, f1 - 0.28, hd - 0.05, 3.0, f1, hd + 1.9, mats.concrete);
  addBox(g, -hw, f1, hd + 1.65, 3.0, f1 + 1.02, hd + 1.92, trim);

  addBox(g, -hw - 0.48, f1 + 0.4, -2.8, -hw, f1 + 1.05, -1.9, mats.concrete);
  addBox(g, -hw - 0.48, f2 + 0.4, 1.5, -hw, f2 + 1.05, 2.4, mats.concrete);
  addBox(g, hw, f1 + 0.4, -1.2, hw + 0.48, f1 + 1.05, -0.3, mats.concrete);

  addWindowedWallZ(g, -hw, -1.5, f1, f2, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 1.5, hw, f1, f2, hd - t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -1.5, f1 + 2.4, hd - t, 1.5, f2, hd, stucco);
  addWindowedWallZ(g, -hw, hw, f1, f2, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f1, f2, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f1, f2, hw - t * 0.5, t, stucco, mats, glassPanes);

  addStaircaseVisual(g, -hw + 0.45, -hw + 2.6, -3.0, 3.0, f1, f2, mats.concrete, mats.darkSteel, 12);

  addBox(g, -hw + 2.5, f2 - 0.32, -hd, hw, f2, hd, mats.concrete);
  addBox(g, -hw, f2 - 0.32, 2.9, -hw + 2.6, f2, hd, mats.concrete);
  addBox(g, -hw - 0.14, f2 - 0.34, hd - 0.02, hw + 0.14, f2 - 0.02, hd + 0.14, trim, false);
  addBox(g, -hw - 0.14, f2 - 0.34, -hd - 0.14, hw + 0.14, f2 - 0.02, -hd + 0.02, trim, false);
  addBox(g, -hw - 0.14, f2 - 0.34, -hd, -hw + 0.02, f2 - 0.02, hd, trim, false);
  addBox(g, hw - 0.02, f2 - 0.34, -hd, hw + 0.14, f2 - 0.02, hd, trim, false);
  addBox(g, -3.0, f2 - 0.28, hd - 0.05, hw, f2, hd + 1.9, mats.concrete);
  addBox(g, -3.0, f2, hd + 1.65, hw, f2 + 1.02, hd + 1.92, trim);

  addWindowedWallZ(g, -hw, -1.5, f2, roof, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 1.5, hw, f2, roof, hd - t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -1.5, f2 + 2.4, hd - t, 1.5, roof, hd, stucco);
  addWindowedWallZ(g, -hw, hw, f2, roof, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f2, roof, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f2, roof, hw - t * 0.5, t, stucco, mats, glassPanes);

  addStaircaseVisual(g, hw - 2.6, hw - 0.45, 2.8, -3.2, f2, roof, mats.concrete, mats.darkSteel, 12);

  addBox(g, -hw, roof - 0.36, -hd, hw - 2.5, roof, hd, mats.concrete);
  addBox(g, hw - 2.6, roof - 0.36, -hd, hw, roof, -3.1, mats.concrete);
  addBox(g, hw - 2.6, roof - 0.36, 2.7, hw, roof, hd, mats.concrete);

  addBox(g, -hw, roof, hd - 0.32, hw, roof + 1.02, hd, trim);
  addBox(g, -hw, roof, -hd, hw, roof + 1.02, -hd + 0.32, trim);
  addBox(g, -hw, roof, -hd, -hw + 0.32, roof + 1.02, hd, trim);
  addBox(g, hw - 0.32, roof, -hd, hw, roof + 1.02, hd, trim);

  addBox(g, hw - 3.0, roof, -3.8, hw - 0.2, roof + 2.6, -3.1, stucco);
  addBox(g, hw - 3.1, roof + 2.6, -3.9, hw - 0.1, roof + 2.85, 2.6, trim);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.8, 6), mats.darkSteel);
  mast.position.set(-5.2, roof + 2.4, -3.8);
  g.add(mast);

  const tankMat = new THREE.MeshStandardMaterial({ color: 0x2675a6, roughness: 0.42, metalness: 0.15 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 1.45, 12), tankMat);
  tank.position.set(-4.8, roof + 0.72, -3.4);
  tank.castShadow = true;
  g.add(tank);

  return g;
}

// ============================================================================
// 5. BATTLE ROYALE-STYLE OBSERVATORY ("OBSERVATÓRIO" — SKYWARD PARABOLA & ANTENNA TOWER!)
// ============================================================================
function buildObservatory(
  _s: StructureDef,
  stucco: THREE.Material,
  trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  const hw = 10.0;
  const hd = 10.0;
  const t = 0.45;
  const f1 = 4.4;
  const roof = 8.6;

  // Heavy Concrete Scientific Complex Base
  addBox(g, -hw - 0.55, -2.4, -hd - 0.55, hw + 0.55, 0.3, hd + 0.55, mats.stoneBase, false);
  addBox(g, -2.8, -0.3, hd + 0.3, 2.8, 0.18, hd + 1.85, mats.concrete, false);

  // Exterior Concrete Rib Buttresses along sides for authentic battle royale Observatory look
  for (const bx of [-hw - 0.2, -3.6, 3.6, hw - 0.4]) {
    addBox(g, bx, 0.3, hd - 0.1, bx + 0.6, roof + 1.25, hd + 0.35, trim);
    addBox(g, bx, 0.3, -hd - 0.35, bx + 0.6, roof + 1.25, -hd + 0.1, trim);
  }

  // Ground Level Radar Hall (wide +Z and -Z doors + shatterable observation windows!)
  addWindowedWallZ(g, -hw, -2.6, 0.3, f1, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 2.6, hw, 0.3, f1, hd - t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -2.6, 3.3, hd - t, 2.6, f1, hd, trim);
  addWindowedWallZ(g, -hw, -2.4, 0.3, f1, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 2.4, hw, 0.3, f1, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addBox(g, -2.4, 3.3, -hd, 2.4, f1, -hd + t, trim);
  addWindowedWallX(g, -hd, hd, 0.3, f1, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, 0.3, f1, hw - t * 0.5, t, stucco, mats, glassPanes);

  // Interior Steel Stair 1: Ground -> Radar Control Floor (with pass-through double handrails!)
  addStaircaseVisual(g, 6.4, 9.2, 4.2, -4.2, 0.3, f1, mats.darkSteel, mats.hazardYellow, 14, false);

  // Floor 1 Slabs (Radar Control Room)
  addBox(g, -hw, f1 - 0.38, -hd, 6.5, f1, hd, mats.concrete);
  addBox(g, 6.4, f1 - 0.38, -hd, hw, f1, -4.1, mats.concrete);
  addBox(g, -hw - 0.25, f1 - 0.42, -hd - 0.25, hw + 0.25, f1 + 0.02, hd + 0.25, trim, false);

  // Floor 1 Observation Windows (all shatterable!)
  addWindowedWallZ(g, -hw, 0, f1, roof, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 0, hw, f1, roof, hd - t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, -hw, 0, f1, roof, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallZ(g, 0, hw, f1, roof, -hd + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f1, roof, -hw + t * 0.5, t, stucco, mats, glassPanes);
  addWindowedWallX(g, -hd, hd, f1, roof, hw - t * 0.5, t, stucco, mats, glassPanes);

  // Interior Steel Stair 2: Floor 1 -> Rooftop Radar Deck
  addStaircaseVisual(g, -9.2, -6.4, -4.2, 4.2, f1, roof, mats.darkSteel, mats.hazardYellow, 14, false);

  // Rooftop Radar Deck & Safety Parapets
  addBox(g, -6.5, roof - 0.44, -hd, hw, roof, hd, mats.concrete);
  addBox(g, -hw, roof - 0.44, 4.1, -6.4, roof, hd, mats.concrete);
  addBox(g, -hw, roof - 0.44, -hd, -6.4, roof, -4.1, mats.concrete);
  addBox(g, -hw, roof, hd - 0.35, hw, roof + 1.12, hd, trim);
  addBox(g, -hw, roof, -hd, hw, roof + 1.12, -hd + 0.35, trim);
  addBox(g, -hw, roof, -hd, -hw + 0.35, roof + 1.12, hd, trim);
  addBox(g, hw - 0.35, roof, -hd, hw, roof + 1.12, hd, trim);

  // === ICONIC BATTLE ROYALE OBSERVATORY SUPERSTRUCTURE ("UM NEGÓCIO PARA CIMA" + ANTENAS!) ===
  // 1. Massive Central Cylindrical Swivel Turret + Twin Steel Gimbal Yoke Arms
  const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.45, 3.8, 16), mats.radarWhite);
  turretBase.position.set(0, roof + 1.9, 0);
  turretBase.castShadow = true;
  g.add(turretBase);

  const turretRing = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.35, 0.55, 16), trim);
  turretRing.position.set(0, roof + 3.8, 0);
  g.add(turretRing);

  // Slanted Giant Skyward Parabolic Radar Dish + Telescope Barrel pointing up into the sky!
  const skywardDishGroup = new THREE.Group();
  skywardDishGroup.position.set(0, roof + 5.6, 0);
  skywardDishGroup.rotation.set(-0.62, 0.42, 0); // Angled boldly skyward!

  // Twin gimbal support arms
  addBox(g, -2.55, roof + 3.8, -0.5, -1.95, roof + 6.4, 0.5, mats.darkSteel);
  addBox(g, 1.95, roof + 3.8, -0.5, 2.55, roof + 6.4, 0.5, mats.darkSteel);

  // Giant sculpted concave parabolic radar dish (LatheGeometry!)
  const dishPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(1.4, 0.22),
    new THREE.Vector2(3.0, 0.85),
    new THREE.Vector2(4.6, 1.85),
    new THREE.Vector2(5.6, 2.7),
    new THREE.Vector2(5.45, 2.85),
    new THREE.Vector2(4.4, 2.02),
    new THREE.Vector2(2.8, 1.02),
    new THREE.Vector2(1.2, 0.38),
    new THREE.Vector2(0.0, 0.2),
  ];
  const dishGeo = new THREE.LatheGeometry(dishPts, 24);
  const dishMesh = new THREE.Mesh(dishGeo, mats.radarWhite);
  dishMesh.castShadow = true;
  skywardDishGroup.add(dishMesh);

  // Dark steel dish backing hub & hazard accent rim
  const hubBack = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.35, 1.4, 14), mats.darkSteel);
  hubBack.position.y = -0.6;
  skywardDishGroup.add(hubBack);

  const rimRing = new THREE.Mesh(new THREE.TorusGeometry(5.52, 0.18, 8, 28), mats.safetyRed);
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = 2.78;
  skywardDishGroup.add(rimRing);

  // Central skyward telemetry horn & tripod struts reaching 7m above the dish!
  const hornShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.36, 7.6, 10), mats.darkSteel);
  hornShaft.position.y = 3.9;
  skywardDishGroup.add(hornShaft);
  const hornCap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.3, 10), mats.hazardYellow);
  hornCap.position.y = 7.7;
  skywardDishGroup.add(hornCap);
  const dishBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 10), mats.beaconRed);
  dishBeacon.position.y = 8.45;
  skywardDishGroup.add(dishBeacon);

  for (let k = 0; k < 3; k++) {
    const ang = (k / 3) * Math.PI * 2;
    addBeamBetween(
      skywardDishGroup,
      new THREE.Vector3(Math.cos(ang) * 4.7, 2.0, Math.sin(ang) * 4.7),
      new THREE.Vector3(0, 6.8, 0),
      0.13,
      mats.darkSteel,
      false,
    );
  }
  g.add(skywardDishGroup);

  // 2. TALL RED-AND-WHITE LATTICE RADIO ANTENNA TOWER (NE Roof Corner: x:[5.6..8.6], z:[-8.6..-5.6])
  const antX = 7.1;
  const antZ = -7.1;
  const antH = 19.5;
  const antBaseR = 1.35;
  const antTopR = 0.25;
  const bays = 6;
  const bayH = antH / bays;

  for (let b = 0; b < bays; b++) {
    const y0 = roof + b * bayH;
    const y1 = roof + (b + 1) * bayH;
    const r0 = THREE.MathUtils.lerp(antBaseR, antTopR, b / bays);
    const r1 = THREE.MathUtils.lerp(antBaseR, antTopR, (b + 1) / bays);
    const segMat = b % 2 === 0 ? mats.safetyRed : mats.radarWhite;

    for (let c = 0; c < 4; c++) {
      const a0 = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const a1 = ((c + 1) / 4) * Math.PI * 2 + Math.PI / 4;
      const p00 = new THREE.Vector3(antX + Math.cos(a0) * r0, y0, antZ + Math.sin(a0) * r0);
      const p01 = new THREE.Vector3(antX + Math.cos(a0) * r1, y1, antZ + Math.sin(a0) * r1);
      const p10 = new THREE.Vector3(antX + Math.cos(a1) * r0, y0, antZ + Math.sin(a1) * r0);
      const p11 = new THREE.Vector3(antX + Math.cos(a1) * r1, y1, antZ + Math.sin(a1) * r1);

      addBeamBetween(g, p00, p01, 0.16, segMat, false);
      addBeamBetween(g, p01, p11, 0.11, segMat, false);
      addBeamBetween(g, p00, p11, 0.08, mats.darkSteel, false);
    }
  }
  // Top spire needle + red aircraft warning beacon + microwave dish drums on antenna tower
  const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 4.6, 8), mats.radarWhite);
  needle.position.set(antX, roof + antH + 2.3, antZ);
  g.add(needle);
  const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), mats.beaconRed);
  topBeacon.position.set(antX, roof + antH + 4.7, antZ);
  g.add(topBeacon);

  for (const [dy, ry] of [
    [9.5, 0.4],
    [13.5, -1.8],
  ]) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.45, 12), mats.radarWhite);
    drum.rotation.z = Math.PI / 2;
    drum.rotation.y = ry;
    drum.position.set(antX + Math.cos(ry) * 1.15, roof + dy, antZ + Math.sin(ry) * 1.15);
    g.add(drum);
  }

  // 3. Secondary Communications Antenna & Mini Dish on West Roof Corner
  const secMast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 10.5, 8), mats.darkSteel);
  secMast.position.set(-7.6, roof + 5.25, -7.6);
  g.add(secMast);
  for (const cy of [roof + 6.5, roof + 8.5, roof + 10.0]) {
    addBox(g, -9.2, cy - 0.05, -7.65, -6.0, cy + 0.05, -7.55, mats.radarWhite, false);
    addBox(g, -7.65, cy - 0.05, -9.2, -7.55, cy + 0.05, -6.0, mats.radarWhite, false);
  }

  return g;
}

// ============================================================================
// 6. MASSIVE OFFSHORE OIL RIG ("PLATAFORMA DE PETRÓLEO")
// Matches addOilRigColliders 1:1 (Local y = 0 => World y = 6.4m above sea!)
// ============================================================================
function buildOilRig(
  _s: StructureDef,
  _stucco: THREE.Material,
  _trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();
  const hw = 19.0;
  const hd = 17.0;
  const f1 = 4.4;
  const heliY = 8.4;

  // 1. FOUR COLOSSAL OFFSHORE STEEL JACKET LEGS PLUNGING -14m INTO THE SEABED!
  const legXs = [-15, 15];
  const legZs = [-13, 13];
  for (const lx of legXs) {
    for (const lz of legZs) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.65, 14.4, 14), mats.darkSteel);
      leg.position.set(lx, -7.2, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      g.add(leg);

      // High-visibility yellow hazard splash-zone collar around sea surface
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.62, 1.62, 2.2, 14), mats.hazardYellow);
      collar.position.set(lx, -5.8, lz);
      g.add(collar);
    }
  }
  // Subsea & under-deck heavy steel X-bracing between jacket legs
  addBeamBetween(g, new THREE.Vector3(-15, -1.2, -13), new THREE.Vector3(15, -10.5, -13), 0.55, mats.darkSteel, false);
  addBeamBetween(g, new THREE.Vector3(15, -1.2, -13), new THREE.Vector3(-15, -10.5, -13), 0.55, mats.darkSteel, false);
  addBeamBetween(g, new THREE.Vector3(-15, -1.2, 13), new THREE.Vector3(15, -10.5, 13), 0.55, mats.darkSteel, false);
  addBeamBetween(g, new THREE.Vector3(15, -1.2, 13), new THREE.Vector3(-15, -10.5, 13), 0.55, mats.darkSteel, false);
  addBeamBetween(g, new THREE.Vector3(-15, -1.2, -13), new THREE.Vector3(-15, -10.5, 13), 0.55, mats.darkSteel, false);
  addBeamBetween(g, new THREE.Vector3(15, -1.2, -13), new THREE.Vector3(15, -10.5, 13), 0.55, mats.darkSteel, false);

  // 2. MAIN STEEL GRATING DECK (local y = 0, connects directly to bridge-oil-rig on +X!)
  addBox(g, -hw, -0.85, -hd, hw + 2.0, 0.0, hd, mats.darkSteel);
  addBox(g, -hw - 0.2, -1.5, -hd - 0.2, hw + 2.0, -0.85, hd + 0.2, mats.hazardYellow, false);
  // Deck surface industrial plate panels
  addBox(g, -hw + 0.4, -0.02, -hd + 0.4, hw + 1.8, 0.02, hd - 0.4, mats.corrugated, false);

  // Perimeter yellow industrial safety railings (leaving open 8m East bridge gate at z in [-4, 4]!)
  const addDeckRail = (x1: number, z1: number, x2: number, z2: number) => {
    addBox(g, x1, 0, z1, x2, 0.24, z2, mats.hazardYellow, false);
    addBox(g, x1, 1.05, z1, x2, 1.18, z2, mats.hazardYellow, false);
    addBox(g, x1, 0.58, z1, x2, 0.68, z2, mats.darkSteel, false);
  };
  addDeckRail(-hw, -hd, hw, -hd + 0.35);
  addDeckRail(-hw, hd - 0.35, hw, hd);
  addDeckRail(-hw, -hd, -hw + 0.35, hd);
  addDeckRail(hw - 0.35, -hd, hw, -4.0);
  addDeckRail(hw - 0.35, 4.0, hw, hd);

  // 3. SW CONTROL ROOM BUILDING (x in [-16, -2], z in [4, 14], h = 4.4)
  addWindowedWallZ(g, -16, -10.5, 0, f1, 4.2, 0.4, mats.hazardYellow, mats, glassPanes);
  addWindowedWallZ(g, -7.5, -2, 0, f1, 4.2, 0.4, mats.hazardYellow, mats, glassPanes);
  addBox(g, -10.5, 2.75, 4.0, -7.5, f1, 4.4, mats.darkSteel);
  addWindowedWallZ(g, -16, -2, 0, f1, 13.8, 0.4, mats.hazardYellow, mats, glassPanes);
  addWindowedWallX(g, 4, 14, 0, f1, -15.8, 0.4, mats.hazardYellow, mats, glassPanes);
  addWindowedWallX(g, 4, 14, 0, f1, -2.2, 0.4, mats.hazardYellow, mats, glassPanes);

  // Control Room Roof Deck (f1 = 4.4) + Exterior Steel Staircase 1 with Pass-Through Handrails
  addBox(g, -16.2, f1 - 0.38, 3.8, 1.0, f1, 14.2, mats.darkSteel);
  addStaircaseVisual(g, -1.8, 0.8, 5.0, 12.6, 0.0, f1, mats.darkSteel, mats.hazardYellow, 14, true);

  // 4. NW TWIN RED-AND-WHITE OIL STORAGE SILOS + PIPELINES
  const silos: Array<{ x: number; z: number; r: number }> = [
    { x: -12.5, z: -10.5, r: 2.7 },
    { x: -5.0, z: -11.0, r: 2.2 },
  ];
  for (const sl of silos) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(sl.r, sl.r, 5.2, 16), mats.radarWhite);
    body.position.set(sl.x, 2.6, sl.z);
    body.castShadow = true;
    g.add(body);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(sl.r + 0.06, sl.r + 0.06, 0.9, 16), mats.safetyRed);
    band.position.set(sl.x, 3.8, sl.z);
    g.add(band);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(sl.r, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.darkSteel);
    cap.position.set(sl.x, 5.2, sl.z);
    g.add(cap);
  }
  // Connecting oil manifold pipes
  addBeamBetween(g, new THREE.Vector3(-12.5, 4.4, -10.5), new THREE.Vector3(-5.0, 4.4, -11.0), 0.36, mats.hazardYellow, false);
  addBeamBetween(g, new THREE.Vector3(-5.0, 4.4, -11.0), new THREE.Vector3(7.0, 4.4, -7.0), 0.36, mats.safetyRed, false);

  // 5. ELEVATED OFFSHORE HELIPAD (heliY = 8.4, x in [-17.5, -3.5], z in [-15.5, -1.8])
  addStaircaseVisual(g, -15.4, -12.8, 4.0, -2.0, f1, heliY, mats.darkSteel, mats.hazardYellow, 14, true);
  // Helipad structural slab + crisp "H" painted deck surface + 4 steel support columns
  addBox(g, -17.5, heliY - 0.55, -15.5, -3.5, heliY - 0.02, -1.8, mats.darkSteel);
  const heliPadTop = new THREE.Mesh(new THREE.PlaneGeometry(13.6, 13.3), mats.helipad);
  heliPadTop.rotation.x = -Math.PI / 2;
  heliPadTop.position.set(-10.5, heliY + 0.02, -8.65);
  heliPadTop.receiveShadow = true;
  g.add(heliPadTop);
  for (const hx of [-16.6, -4.4]) {
    for (const hz of [-14.6, -2.6]) {
      addBox(g, hx - 0.4, 0, hz - 0.4, hx + 0.4, heliY - 0.55, hz + 0.4, mats.darkSteel);
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), mats.flareGlow);
      light.position.set(hx, heliY + 0.25, hz);
      g.add(light);
    }
  }
  // Helipad low safety rim
  addBox(g, -17.5, heliY, -15.5, -3.5, heliY + 0.85, -15.15, mats.hazardYellow, false);
  addBox(g, -17.5, heliY, -15.5, -17.15, heliY + 0.85, -1.8, mats.hazardYellow, false);
  addBox(g, -3.85, heliY, -15.5, -3.5, heliY + 0.85, -1.8, mats.hazardYellow, false);

  // 6. TOWERING 22m LATTICE DRILLING DERRICK (NE/Center: x in [2.5, 11.5], z in [-11.5, -2.5])
  const dCx = 7.0;
  const dCz = -7.0;
  const dBays = 5;
  const dTotalH = 22.0;
  const dBayH = dTotalH / dBays;
  for (let b = 0; b < dBays; b++) {
    const y0 = b * dBayH;
    const y1 = (b + 1) * dBayH;
    const r0 = THREE.MathUtils.lerp(4.4, 1.35, b / dBays);
    const r1 = THREE.MathUtils.lerp(4.4, 1.35, (b + 1) / dBays);
    const mat = b % 2 === 0 ? mats.safetyRed : mats.radarWhite;
    const corners0 = [
      new THREE.Vector3(dCx - r0, y0, dCz - r0),
      new THREE.Vector3(dCx + r0, y0, dCz - r0),
      new THREE.Vector3(dCx + r0, y0, dCz + r0),
      new THREE.Vector3(dCx - r0, y0, dCz + r0),
    ];
    const corners1 = [
      new THREE.Vector3(dCx - r1, y1, dCz - r1),
      new THREE.Vector3(dCx + r1, y1, dCz - r1),
      new THREE.Vector3(dCx + r1, y1, dCz + r1),
      new THREE.Vector3(dCx - r1, y1, dCz + r1),
    ];
    for (let c = 0; c < 4; c++) {
      const next = (c + 1) % 4;
      addBeamBetween(g, corners0[c], corners1[c], 0.34, mat, true);
      addBeamBetween(g, corners1[c], corners1[next], 0.2, mats.darkSteel, false);
      addBeamBetween(g, corners0[c], corners1[next], 0.16, mats.darkSteel, false);
    }
  }
  // Crown block + vertical drill string shaft + derrick beacon
  addBox(g, dCx - 1.7, dTotalH, dCz - 1.7, dCx + 1.7, dTotalH + 1.4, dCz + 1.7, mats.hazardYellow);
  const drillPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, dTotalH + 10, 10), mats.darkSteel);
  drillPipe.position.set(dCx, dTotalH * 0.5 - 5, dCz);
  g.add(drillPipe);
  const rigBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), mats.beaconRed);
  rigBeacon.position.set(dCx, dTotalH + 1.9, dCz);
  g.add(rigBeacon);

  // 7. OFFSHORE CRANE BOOM & GLOWING FLARE STACK
  // Crane cab at SE deck corner
  addBox(g, 11.5, 0, 8.5, 14.8, 3.6, 11.8, mats.hazardYellow);
  addBeamBetween(g, new THREE.Vector3(13.1, 3.2, 10.1), new THREE.Vector3(22.0, 14.5, 16.0), 0.42, mats.hazardYellow, false);
  // Angled offshore gas flare stack on NW outer corner with glowing flame orb!
  addBeamBetween(g, new THREE.Vector3(-17.5, 0.2, -15.5), new THREE.Vector3(-25.5, 15.5, -21.5), 0.32, mats.darkSteel, false);
  const flareTip = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.6, 10), mats.flareGlow);
  flareTip.position.set(-25.8, 16.5, -21.8);
  g.add(flareTip);

  return g;
}

// ============================================================================
// 7. PORTO DE BERMUDA & GIANT ENTERABLE CARGO SHIP ("PORTO & NAVIO CARGUEIRO")
// ============================================================================
function buildHarborAndCargoShip(
  _s: StructureDef,
  _stucco: THREE.Material,
  _trim: THREE.Material,
  mats: SharedMaterials,
  glassPanes: THREE.Mesh[],
): THREE.Group {
  const g = new THREE.Group();

  const containerBlue = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    map: mats.corrugated.map,
    bumpMap: mats.corrugated.bumpMap,
    bumpScale: 0.14,
    roughness: 0.52,
    metalness: 0.42,
  });
  const containerRed = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    map: mats.corrugated.map,
    bumpMap: mats.corrugated.bumpMap,
    bumpScale: 0.14,
    roughness: 0.52,
    metalness: 0.42,
  });
  const containerGreen = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    map: mats.corrugated.map,
    bumpMap: mats.corrugated.bumpMap,
    bumpScale: 0.14,
    roughness: 0.52,
    metalness: 0.42,
  });
  const containerOrange = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    map: mats.corrugated.map,
    bumpMap: mats.corrugated.bumpMap,
    bumpScale: 0.14,
    roughness: 0.52,
    metalness: 0.42,
  });
  const hullNavy = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.46,
    metalness: 0.68,
  });
  const hullRed = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    roughness: 0.58,
    metalness: 0.48,
  });
  const shipDeckMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    map: mats.corrugated.map,
    roughness: 0.62,
    metalness: 0.52,
  });

  // 1. CONCRETE HARBOR QUAY DOCK (lx in [-27, 27], lz in [-23, 1.5], topY = 0.0)
  addBox(g, -27.0, -5.8, -23.0, 27.0, 0.0, 1.5, mats.concrete);
  addBox(g, -27.2, -0.35, 1.0, 27.2, 0.08, 1.55, mats.hazardYellow, false);
  // North landward access ramp
  addBox(g, -9.0, -0.8, -26.8, 9.0, 0.0, -22.6, mats.concrete, false);
  // Heavy rubber dock fenders & mooring bollards along the quay edge (lz = 1.5)
  for (let bx = -22; bx <= 22; bx += 8) {
    addBox(g, bx - 0.9, -1.6, 1.45, bx + 0.9, -0.1, 1.85, mats.darkSteel, false);
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.75, 10), mats.hazardYellow);
    bollard.position.set(bx, 0.38, 0.85);
    g.add(bollard);
  }

  // Helper to build an Open Walk-In Shipping Container matching colliders 1:1
  const buildOpenContainer = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    baseY: number,
    mat: THREE.Material,
    opts: {
      openWest?: boolean;
      openEast?: boolean;
      northDoorGap?: [number, number];
      southDoorGap?: [number, number];
      crateBox?: [number, number, number, number];
    },
  ) => {
    const h = 3.4;
    const t = 0.32;
    // Floor & Roof
    addBox(g, x1, baseY, z1, x2, baseY + 0.1, z2, mats.darkSteel);
    addBox(g, x1 - 0.08, baseY + h - 0.24, z1 - 0.08, x2 + 0.08, baseY + h, z2 + 0.08, mat);

    // North wall (z1)
    if (opts.northDoorGap) {
      const [g1, g2] = opts.northDoorGap;
      addBox(g, x1, baseY, z1, g1, baseY + h, z1 + t, mat);
      addBox(g, g2, baseY, z1, x2, baseY + h, z1 + t, mat);
      addBox(g, g1, baseY + h - 0.45, z1, g2, baseY + h, z1 + t, mats.darkSteel);
    } else {
      addBox(g, x1, baseY, z1, x2, baseY + h, z1 + t, mat);
    }

    // South wall (z2)
    if (opts.southDoorGap) {
      const [g1, g2] = opts.southDoorGap;
      addBox(g, x1, baseY, z2 - t, g1, baseY + h, z2, mat);
      addBox(g, g2, baseY, z2 - t, x2, baseY + h, z2, mat);
      addBox(g, g1, baseY + h - 0.45, z2 - t, g2, baseY + h, z2, mats.darkSteel);
    } else {
      addBox(g, x1, baseY, z2 - t, x2, baseY + h, z2, mat);
    }

    // West end (x1) — if open, add swung-open doors on hinges!
    if (!opts.openWest) {
      addBox(g, x1, baseY, z1, x1 + t, baseY + h, z2, mat);
    } else {
      addBox(g, x1 - 1.1, baseY + 0.05, z1 - 0.18, x1, baseY + h - 0.15, z1 + 0.08, mat, false);
      addBox(g, x1 - 1.1, baseY + 0.05, z2 - 0.08, x1, baseY + h - 0.15, z2 + 0.18, mat, false);
    }

    // East end (x2) — if open, add swung-open doors on hinges!
    if (!opts.openEast) {
      addBox(g, x2 - t, baseY, z1, x2, baseY + h, z2, mat);
    } else {
      addBox(g, x2, baseY + 0.05, z1 - 0.18, x2 + 1.1, baseY + h - 0.15, z1 + 0.08, mat, false);
      addBox(g, x2, baseY + 0.05, z2 - 0.08, x2 + 1.1, baseY + h - 0.15, z2 + 0.18, mat, false);
    }

    // Corner steel frame posts
    for (const cx of [x1, x2 - 0.18]) {
      for (const cz of [z1, z2 - 0.18]) {
        addBox(g, cx, baseY, cz, cx + 0.18, baseY + h, cz + 0.18, mats.darkSteel, false);
      }
    }

    // Interior wooden tactical cover crate
    if (opts.crateBox) {
      const [cx1, cz1, cx2, cz2] = opts.crateBox;
      addBox(g, cx1, baseY + 0.1, cz1, cx2, baseY + 1.25, cz2, mats.wood);
    }
  };

  // 2. OPEN WALK-IN CONTAINERS ON THE HARBOR DOCK
  buildOpenContainer(-22.0, -17.0, -10.0, -12.4, 0.0, containerBlue, {
    openEast: true,
    southDoorGap: [-16.5, -13.5],
    crateBox: [-19.8, -15.6, -18.0, -13.8],
  });
  buildOpenContainer(5.0, -17.0, 17.0, -12.4, 0.0, containerRed, {
    openWest: true,
    openEast: true,
    crateBox: [10.2, -16.1, 12.0, -14.5],
  });

  // 3. HARBOR DOCK TACTICAL COVER (Concrete Barriers, Cargo Crate Stacks & Harbor Gantry Crane)
  addBox(g, -4.2, 0.0, -14.2, 1.2, 1.35, -12.0, mats.wood);
  addBox(g, -23.5, 0.0, -6.5, -19.5, 1.45, -3.8, mats.concrete);
  addBox(g, 19.5, 0.0, -9.5, 24.0, 2.2, -5.8, containerOrange);
  // Harbor Gantry Crane straddling the dock
  for (const cx of [-7.5, -1.5]) {
    for (const cz of [-8.5, -2.0]) {
      addBox(g, cx - 0.5, 0.0, cz - 0.5, cx + 0.5, 11.5, cz + 0.5, mats.hazardYellow);
    }
  }
  addBox(g, -8.2, 11.2, -9.2, -0.8, 12.4, -1.2, mats.hazardYellow);
  addBox(g, -6.2, 12.0, -9.0, -2.8, 13.4, 14.5, mats.darkSteel);

  // 4. TWIN BOARDING GANGWAYS ("PASSARELAS DE EMBARQUE") FROM DOCK TO CARGO SHIP
  const shipDeckY = 0.8;
  for (const [gx1, gx2] of [
    [-13.2, -8.4],
    [7.4, 12.2],
  ]) {
    addStaircaseVisual(g, gx1, gx2, 1.1, 4.3, 0.0, shipDeckY, mats.darkSteel, mats.hazardYellow, 6, true);
  }

  // 5. GIANT ENTERABLE CARGO SHIP ("NAVIO CARGUEIRO" — 53m x 18m moored at lz in [4.0, 22.0])
  // Lower red anti-fouling hull + upper dark navy steel hull + main cargo deck
  addBox(g, -25.8, -5.2, 4.2, 25.8, -1.6, 21.8, hullRed);
  addBox(g, -26.5, -1.6, 4.0, 26.5, shipDeckY, 22.0, hullNavy);
  addBox(g, -26.4, shipDeckY - 0.15, 4.1, 26.4, shipDeckY + 0.02, 21.9, shipDeckMat);

  // Ship perimeter steel bulwark walls (leaving open boarding gates at [-13.3, -8.3] and [7.3, 12.3])
  addBox(g, -26.5, shipDeckY, 4.0, -13.3, shipDeckY + 1.25, 4.38, hullNavy);
  addBox(g, -8.3, shipDeckY, 4.0, 7.3, shipDeckY + 1.25, 4.38, hullNavy);
  addBox(g, 12.3, shipDeckY, 4.0, 26.5, shipDeckY + 1.25, 4.38, hullNavy);
  addBox(g, -26.5, shipDeckY, 21.62, 26.5, shipDeckY + 1.3, 22.0, hullNavy);
  addBox(g, -26.5, shipDeckY, 4.0, -26.0, shipDeckY + 1.6, 22.0, mats.safetyRed);
  addBox(g, 26.0, shipDeckY, 4.0, 26.5, shipDeckY + 1.6, 22.0, hullNavy);

  // 6. OPEN WALK-IN CONTAINERS ON THE CARGO SHIP DECK
  buildOpenContainer(-17.5, 10.0, -5.5, 14.6, shipDeckY, containerGreen, {
    openEast: true,
    northDoorGap: [-13.2, -9.8],
    crateBox: [-15.5, 11.4, -13.8, 13.2],
  });
  buildOpenContainer(-1.5, 13.5, 10.5, 18.1, shipDeckY, containerOrange, {
    openWest: true,
    northDoorGap: [2.8, 6.2],
    crateBox: [7.2, 15.0, 9.0, 16.8],
  });

  // Ship Deck tactical cover crates
  addBox(g, -23.2, shipDeckY, 11.0, -20.2, shipDeckY + 1.4, 14.8, mats.wood);
  addBox(g, -1.0, shipDeckY, 6.8, 3.8, shipDeckY + 1.35, 9.2, mats.wood);

  // 7. ENTERABLE 2-STORY SHIP BRIDGE SUPERSTRUCTURE ("CABINE DE COMANDO DO NAVIO")
  const bridgeFloor1Y = shipDeckY + 3.8;
  // Cabin floor & walls with wide West doorway [11.2, 15.6] and North doorway [18.0, 21.0]
  addBox(g, 14.0, shipDeckY, 6.5, 24.5, shipDeckY + 0.08, 19.5, mats.interiorTile);
  addWindowedWallX(g, 6.5, 11.2, shipDeckY, bridgeFloor1Y, 14.2, 0.4, mats.radarWhite, mats, glassPanes);
  addWindowedWallX(g, 15.6, 19.5, shipDeckY, bridgeFloor1Y, 14.2, 0.4, mats.radarWhite, mats, glassPanes);
  addBox(g, 14.0, bridgeFloor1Y - 0.7, 11.2, 14.4, bridgeFloor1Y, 15.6, mats.radarWhite);

  addWindowedWallZ(g, 14.0, 18.0, shipDeckY, bridgeFloor1Y, 6.7, 0.4, mats.radarWhite, mats, glassPanes);
  addWindowedWallZ(g, 21.0, 24.5, shipDeckY, bridgeFloor1Y, 6.7, 0.4, mats.radarWhite, mats, glassPanes);
  addBox(g, 18.0, bridgeFloor1Y - 0.7, 6.5, 21.0, bridgeFloor1Y, 6.9, mats.radarWhite);

  addWindowedWallZ(g, 14.0, 24.5, shipDeckY, bridgeFloor1Y, 19.3, 0.4, mats.radarWhite, mats, glassPanes);
  addWindowedWallX(g, 6.5, 19.5, shipDeckY, bridgeFloor1Y, 24.3, 0.4, mats.radarWhite, mats, glassPanes);

  // Interior navigation console table inside Ship Cabin
  addBox(g, 18.5, shipDeckY + 0.08, 12.0, 20.8, shipDeckY + 1.2, 14.8, mats.darkSteel);

  // Exterior Steel Staircase climbing to Captain's Upper Bridge Deck
  addStaircaseVisual(g, 11.4, 13.8, 10.8, 6.6, shipDeckY, bridgeFloor1Y, mats.darkSteel, mats.hazardYellow, 12, true);
  addBox(g, 11.4, bridgeFloor1Y - 0.35, 5.2, 24.5, bridgeFloor1Y, 19.5, mats.darkSteel);
  // Upper Bridge safety railings & smokestack funnel + radar mast
  addBox(g, 14.0, bridgeFloor1Y, 19.15, 24.5, bridgeFloor1Y + 1.05, 19.5, mats.hazardYellow);
  addBox(g, 24.15, bridgeFloor1Y, 5.2, 24.5, bridgeFloor1Y + 1.05, 19.5, mats.hazardYellow);
  addBox(g, 14.0, bridgeFloor1Y, 5.2, 24.5, bridgeFloor1Y + 1.05, 5.55, mats.hazardYellow);

  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 4.2, 12), mats.safetyRed);
  funnel.position.set(21.5, bridgeFloor1Y + 2.1, 12.8);
  funnel.castShadow = true;
  g.add(funnel);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 6.2, 8), mats.darkSteel);
  mast.position.set(17.5, bridgeFloor1Y + 3.1, 12.8);
  g.add(mast);

  return g;
}

