import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BRIDGE_CONFIG,
  OIL_RIG_CENTER,
  PARK_CENTER,
  AIRPORT_CENTER,
  AIRPORT_LAYOUT,
  getTerrainMapId,
  RENAN_BRIDGES,
  ROAD_NODES,
  ROAD_SEGMENTS,
  WATER_LEVEL,
  distToSegmentSq,
  getRoadInfo,
  getRoadJunctions,
  roadPointAt,
  getTerrainHeight,
  getTerrainNormal,
} from '../terrain.ts';
import type { ProceduralTextures } from '../textures';
import type {
  CylinderCollider,
  LaunchPadDef,
  StructureDef,
  VehicleDef,
  ZiplineDef,
} from '../types';
import { LAUNCH_PADS, STRUCTURES, VEHICLES, ZIPLINES } from '../worldData.ts';
import { mergeStaticGroupMeshes } from './meshOptimizer.ts';

export interface PropsVisuals {
  group: THREE.Group;
  colliders: CylinderCollider[];
  updateFoliage: (elapsed: number) => void;
  setDensity: (fraction: number) => void;
}

/**
 * Helper to build a single curved, drooping botanical frond/bough quad-strip
 * with clean UVs (u in [0..1] across width, v in [0..1] base-to-tip).
 */
function createCurvedFrondGeometry(
  length: number,
  width: number,
  archUp: number,
  droopEnd: number,
  segments = 4,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = t * length;
    const y = Math.sin(t * Math.PI) * archUp - t * t * droopEnd;
    // Slight V-fold along center rib for authentic 3D volume
    const halfW = width * 0.5 * (0.45 + 0.55 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.85));
    const vDrop = halfW * 0.16;

    positions.push(-halfW, y - vDrop, z);
    positions.push(0, y, z);
    positions.push(halfW, y - vDrop, z);

    uvs.push(0, t, 0.5, t, 1, t);

    if (i < segments) {
      const row = i * 3;
      const next = (i + 1) * 3;
      indices.push(row, row + 1, next, row + 1, next + 1, next);
      indices.push(row + 1, row + 2, next + 1, row + 2, next + 2, next + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an upright, slightly curved 5-blade crossed grass tuft ("mato realista para cima")
 * so wild tropical grass stands tall above the terrain from every viewing angle!
 * 5 blades em vez de 3, mais alto e com a ponta afilada — menos cara de
 * "cartão cruzado" e mais volume de mato de verdade.
 */
function createTallGrassTuftGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const planes = 5;
  for (let p = 0; p < planes; p++) {
    const ang = (p / planes) * Math.PI + (p * 0.31);
    const w = 1.15;
    const h = 1.3;
    const segsY = 3;
    const geo = new THREE.PlaneGeometry(w, h, 1, segsY);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const vy = pos.getY(i) + h * 0.5; // shift base to y = 0
      const frac = vy / h;
      // Afila a ponta: a lâmina estreita conforme sobe.
      const taper = frac < 0.55 ? 1 : 1 - (frac - 0.55) * 1.5;
      pos.setX(i, pos.getX(i) * Math.max(0.25, taper));
      // Gently bend upper grass tips outward for organic wild-meadow feel
      const bendZ = frac * frac * 0.26 * (p % 2 === 0 ? 1 : -1);
      const bendX = frac * frac * 0.12 * (p % 3 === 0 ? 1 : -1);
      pos.setY(i, vy);
      pos.setZ(i, pos.getZ(i) + bendZ);
      pos.setX(i, pos.getX(i) + bendX * frac);
    }
    geo.rotateY(ang);
    geo.computeVertexNormals();
    parts.push(geo);
  }
  const merged = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  return merged;
}

/**
 * Builds high-fidelity realistic vegetation & environmental props across the wide 1120m Bermuda:
 * - Multi-branched tropical hardwood trees with furrowed bark + layered alpha-cutout leaf canopies
 * - Arched coastal coconut palms with 10 feathered fronds + hanging coconuts
 * - 4,000 tall upright 3D wind-swaying wild grass tufts ("mato realista para cima")
 * - 220 low leafy undergrowth bushes filling the gaps between grass and trees
 * - Crossed botanical 3D fern shrubs (no low-poly spheres/cones)
 * - Solid cylinder colliders for all tree trunks, palm trunks, boulders & barrels (zero walk-through!)
 */
export function buildEnvironmentProps(
  textures: ProceduralTextures,
  structures: StructureDef[] = STRUCTURES,
  vehicles: VehicleDef[] = VEHICLES,
  ziplines: ZiplineDef[] = ZIPLINES,
  mapSeed = 2026,
  launchPads: LaunchPadDef[] = LAUNCH_PADS,
): PropsVisuals {
  const root = new THREE.Group();
  root.name = 'BermudaProps';
  const colliders: CylinderCollider[] = [];
  const foliageTimeUniform = { value: 0 };

  // ---- v61: vegetação por célula espacial (frustum culling de verdade) ----
  // Antes era UM InstancedMesh por categoria p/ a ilha inteira: a bounding
  // sphere cobria o mapa todo (raio ~410-515m) e a GPU desenhava as ~8.043
  // instâncias / ~405 mil tris todo frame, inclusive no shadow map, olhando
  // p/ qualquer direção. Agora cada categoria é partida em células de
  // 150m: célula fora da câmera (e fora da sombra) não desenha nada.
  // Visual no Ultra/Alto idêntico: mesmas instâncias, matrizes e cores.
  interface VegItem {
    x: number;
    z: number;
    matrix: THREE.Matrix4;
    color?: THREE.Color;
    collider?: CylinderCollider;
  }
  interface VegPart {
    geo: THREE.BufferGeometry;
    mat: THREE.Material;
    castShadow?: boolean;
    receiveShadow?: boolean;
    colored?: boolean;
  }
  interface VegCellEntry {
    meshes: THREE.InstancedMesh[];
    items: VegItem[]; // ordem embaralhada: os primeiros N espalham na célula
    floor: number;
  }
  const VEG_CELL_M = 150;
  const vegCells: VegCellEntry[] = [];
  const vegHash = (x: number, z: number): number => {
    let h = Math.imul(Math.round(x * 10) ^ 0x9e3779b9, 2654435761);
    h = Math.imul(h ^ Math.round(z * 10), 1597334677);
    return (h >>> 0) / 4294967296;
  };
  const addVegetationCells = (
    category: string,
    parts: VegPart[],
    items: VegItem[],
    floor: number,
  ): void => {
    const byCell = new Map<string, VegItem[]>();
    for (const item of items) {
      const key = `${Math.floor(item.x / VEG_CELL_M)},${Math.floor(item.z / VEG_CELL_M)}`;
      const list = byCell.get(key);
      if (list) list.push(item); else byCell.set(key, [item]);
    }
    for (const [key, cellItems] of byCell) {
      // embaralha determinístico: cortar por densidade espalha na célula
      // em vez de apagar um canto inteiro dela
      cellItems.sort((a, b) => vegHash(a.x, a.z) - vegHash(b.x, b.z));
      const meshes: THREE.InstancedMesh[] = [];
      for (const part of parts) {
        const mesh = new THREE.InstancedMesh(part.geo, part.mat, cellItems.length);
        mesh.name = `veg:${category}:${key}`;
        mesh.userData.vegCategory = category;
        mesh.userData.vegCell = key;
        mesh.userData.vegMax = cellItems.length;
        mesh.castShadow = Boolean(part.castShadow);
        mesh.receiveShadow = Boolean(part.receiveShadow);
        cellItems.forEach((item, idx) => {
          mesh.setMatrixAt(idx, item.matrix);
          if (part.colored && item.color) mesh.setColorAt(idx, item.color);
        });
        mesh.computeBoundingSphere();
        root.add(mesh);
        meshes.push(mesh);
      }
      vegCells.push({ meshes, items: cellItems, floor });
    }
  };

  let seed = (mapSeed * 7919 + 42197) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const attachWindSway = (mat: THREE.MeshStandardMaterial, strength: number, minH: number) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = foliageTimeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWindTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec4 instW = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          #else
            vec4 instW = vec4(0.0);
          #endif
          float swayFactor = max(0.0, transformed.y - ${minH.toFixed(2)});
          float windWave = sin(uWindTime * 1.9 + instW.x * 0.08 + instW.z * 0.07) * ${strength.toFixed(4)};
          float gust = cos(uWindTime * 3.1 + instW.x * 0.19 - instW.z * 0.14) * ${(strength * 0.38).toFixed(4)};
          transformed.x += (windWave + gust) * swayFactor;
          transformed.z += (windWave * 0.65 - gust * 0.5) * swayFactor;`,
        );
    };
  };

  const isClearSpot = (x: number, z: number, minPad: number, allowRoadShoulder = false): boolean => {
    const h = getTerrainHeight(x, z);
    if (h < WATER_LEVEL + 0.9) return false;
    const road = getRoadInfo(x, z);
    if (allowRoadShoulder ? road.onRoad || road.edgeBlend > 0.45 : road.edgeBlend > 0.08) {
      return false;
    }
    if (
      Math.abs(x - BRIDGE_CONFIG.centerX) < BRIDGE_CONFIG.width * 0.95 &&
      z > BRIDGE_CONFIG.startZ - 24 &&
      z < BRIDGE_CONFIG.endZ + 24
    ) {
      return false;
    }
    if (Math.hypot(x - OIL_RIG_CENTER.x, z - OIL_RIG_CENTER.z) < 42) {
      return false;
    }
    // v30: dentro do parque não nasce árvore/pedra no meio dos brinquedos
    if (Math.hypot(x - PARK_CENTER.x, z - PARK_CENTER.z) < PARK_CENTER.radius + 8) {
      return false;
    }
    // v49: nada nasce dentro da base aérea (pista/hangares/pátio livres)
    if (x > AIRPORT_CENTER.x + AIRPORT_LAYOUT.fence.minX - 6
      && x < AIRPORT_CENTER.x + AIRPORT_LAYOUT.fence.maxX + 6
      && z > AIRPORT_CENTER.z + AIRPORT_LAYOUT.fence.minZ - 6
      && z < AIRPORT_CENTER.z + AIRPORT_LAYOUT.fence.maxZ + 6) {
      return false;
    }
    for (const node of ROAD_NODES) {
      const padR = (node.padRadius ?? 6.2) + (allowRoadShoulder ? 1.5 : 5.2);
      if (Math.hypot(x - node.x, z - node.z) < padR) return false;
    }
    // v50: nada nasce dentro do cruzamento/faixa de pedestre
    for (const junction of getRoadJunctions()) {
      if (junction.degree >= 3 && Math.hypot(x - junction.x, z - junction.z) < junction.radius + 4.5) return false;
    }
    for (const b of RENAN_BRIDGES) {
      const dSq = distToSegmentSq(x, z, b.x1, b.z1, b.x2, b.z2);
      if (dSq < (b.width + 6) * (b.width + 6)) return false;
    }
    for (const s of structures) {
      const fencePad = s.hasFence ? 3.2 : 1.0;
      if (Math.hypot(x - s.x, z - s.z) < Math.max(s.width, s.depth) * 0.72 + minPad + fencePad) {
        return false;
      }
    }
    for (const v of vehicles) {
      if (Math.hypot(x - v.x, z - v.z) < 5.5) return false;
    }
    for (const zip of ziplines) {
      if (Math.hypot(x - zip.start.x, z - zip.start.z) < 6.5) return false;
      if (Math.hypot(x - zip.end.x, z - zip.end.z) < 6.5) return false;
    }
    for (const lp of launchPads) {
      if (Math.hypot(x - lp.x, z - lp.z) < 6.5) return false;
    }
    return true;
  };

  interface Spot {
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    tint: number;
  }

  const hardwoodSpots: Spot[] = [];
  const palmSpots: Spot[] = [];
  const fernSpots: Spot[] = [];
  const bushSpots: Spot[] = [];
  const rockSpots: Spot[] = [];
  const grassSpots: Spot[] = [];

  // Sample trees, palms, ferns & boulders across the wide 1120m island
  for (let i = 0; i < 3600; i++) {
    const x = -365 + rand() * 750;
    const z = -238 + rand() * 645;
    const h = getTerrainHeight(x, z);
    if (h < WATER_LEVEL + 0.9) continue;
    if (!isClearSpot(x, z, 2.4)) continue;
    const n = getTerrainNormal(x, z);

    if (h < 4.5 || z > 290) {
      if (palmSpots.length < 210 && n.y > 0.84) {
        palmSpots.push({
          x,
          y: h - 0.16,
          z,
          scale: 0.88 + rand() * 0.42,
          rotY: rand() * Math.PI * 2,
          tint: 0.86 + rand() * 0.28,
        });
      }
    } else if (n.y > 0.86) {
      if (hardwoodSpots.length < 290 && rand() < 0.58) {
        hardwoodSpots.push({
          x,
          y: h - 0.18,
          z,
          scale: 0.85 + rand() * 0.48,
          rotY: rand() * Math.PI * 2,
          tint: 0.82 + rand() * 0.34,
        });
      } else if (fernSpots.length < 240) {
        fernSpots.push({
          x,
          y: h - 0.06,
          z,
          scale: 0.78 + rand() * 0.65,
          rotY: rand() * Math.PI * 2,
          tint: 0.8 + rand() * 0.34,
        });
      }
    } else if (rockSpots.length < 155) {
      rockSpots.push({
        x,
        y: h - 0.32,
        z,
        scale: 0.9 + rand() * 1.4,
        rotY: rand() * Math.PI * 2,
        tint: 0.84 + rand() * 0.26,
      });
    }
  }

  // Dedicated Praia de Bermuda sandy beach cove palm framing (keeps road/structure clearance)
  const beachPalmCoords: Array<[number, number, number]> = [
    [98, 175, 0.95],
    [108, 175, 1.08],
    [122, 175, 1.02],
    [136, 177, 1.12],
    [156, 180, 1.05],
    [172, 184, 0.96],
    [186, 188, 1.08],
    [164, 177, 1.16],
  ];
  for (let b = 0; b < beachPalmCoords.length; b++) {
    const [bx, bz, bScale] = beachPalmCoords[b];
    const bh = getTerrainHeight(bx, bz);
    if (bh > WATER_LEVEL + 0.5 && isClearSpot(bx, bz, 1.6)) {
      palmSpots.push({
        x: bx,
        y: bh - 0.16,
        z: bz,
        scale: bScale,
        rotY: b * 1.15 + 0.4,
        tint: 0.96,
      });
    }
  }

  // Extra coastal rocks near beaches
  for (let i = 0; i < 420 && rockSpots.length < 175; i++) {
    const x = -360 + rand() * 740;
    const z = -235 + rand() * 640;
    const h = getTerrainHeight(x, z);
    if (h > -0.2 && h < 2.2 && isClearSpot(x, z, 1.5)) {
      rockSpots.push({
        x,
        y: h - 0.25,
        z,
        scale: 0.95 + rand() * 1.35,
        rotY: rand() * Math.PI * 2,
        tint: 0.84 + rand() * 0.26,
      });
    }
  }

  // Sample low leafy bushes (arbustos) to fill the gaps between grass and trees.
  for (let i = 0; i < 2600 && bushSpots.length < 220; i++) {
    const x = -350 + rand() * 720;
    const z = -230 + rand() * 625;
    const h = getTerrainHeight(x, z);
    if (h < WATER_LEVEL + 0.9) continue;
    if (!isClearSpot(x, z, 1.1)) continue;
    const n = getTerrainNormal(x, z);
    if (n.y < 0.86) continue;
    bushSpots.push({
      x,
      y: h - 0.05,
      z,
      scale: 0.7 + rand() * 0.7,
      rotY: rand() * Math.PI * 2,
      tint: 0.82 + rand() * 0.32,
    });
  }

  // Sample 4,000 lush upright 3D tall grass tufts across all meadows!
  for (let i = 0; i < 19000 && grassSpots.length < 6500; i++) {
    const x = -350 + rand() * 880; // inclui expansão do parque
    const z = -230 + rand() * 625;
    const h = getTerrainHeight(x, z);
    if (h < 2.15) continue;
    if (!isClearSpot(x, z, 0.35, true)) continue;
    const n = getTerrainNormal(x, z);
    if (n.y < 0.84) continue;
    grassSpots.push({
      x,
      y: h - 0.06,
      z,
      scale: 0.68 + rand() * 0.68,
      rotY: rand() * Math.PI * 2,
      tint: 0.78 + rand() * 0.42,
    });
  }

  const dummy = new THREE.Object3D();

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.barkAlbedo,
    bumpMap: textures.barkBump,
    bumpScale: 0.16,
    roughness: 0.92,
    metalness: 0.02,
  });

  // --- 1. REALISTIC MULTI-BRANCH TROPICAL HARDWOOD TREES (Alpha-Cutout Leaf Canopy!) ---
  if (hardwoodSpots.length > 0) {
    const woodParts: THREE.BufferGeometry[] = [];
    // Flared root buttress + furrowed tapered trunk
    const rootBase = new THREE.CylinderGeometry(0.42, 0.72, 1.15, 7);
    rootBase.translate(0, 0.56, 0);
    woodParts.push(rootBase);

    const trunkMain = new THREE.CylinderGeometry(0.24, 0.44, 4.3, 8);
    trunkMain.translate(0, 3.0, 0);
    woodParts.push(trunkMain);

    // 4 Organic spreading primary boughs
    const branchSpecs = [
      { ang: 0.2, tilt: 0.55, y: 4.1, len: 2.35, rTop: 0.08, rBot: 0.18 },
      { ang: 1.85, tilt: 0.62, y: 4.45, len: 2.55, rTop: 0.08, rBot: 0.17 },
      { ang: 3.45, tilt: 0.52, y: 4.25, len: 2.25, rTop: 0.07, rBot: 0.16 },
      { ang: 4.95, tilt: 0.58, y: 4.7, len: 2.1, rTop: 0.07, rBot: 0.15 },
    ];
    for (const br of branchSpecs) {
      const bGeo = new THREE.CylinderGeometry(br.rTop, br.rBot, br.len, 6);
      bGeo.translate(0, br.len * 0.5, 0);
      bGeo.rotateZ(br.tilt);
      bGeo.rotateY(br.ang);
      bGeo.translate(0, br.y, 0);
      woodParts.push(bGeo);
    }
    const hardwoodTrunkGeo = mergeGeometries(woodParts);
    woodParts.forEach((p) => p.dispose());

    // Lush layered alpha-cutout botanical leaf-bough canopy cards clustered around branch tips
    const leafParts: THREE.BufferGeometry[] = [];
    const clusterCenters: Array<[number, number, number, number]> = [
      [0, 6.75, 0, 3.5],
      [1.6, 5.65, 0.4, 3.0],
      [-1.55, 5.85, 0.65, 2.95],
      [0.35, 5.55, -1.6, 2.9],
      [-0.75, 5.4, -1.3, 2.75],
      [0.85, 6.3, 1.35, 2.8],
      [-1.1, 6.45, -0.5, 2.7],
    ];
    for (let c = 0; c < clusterCenters.length; c++) {
      const [cx, cy, cz, sz] = clusterCenters[c];
      for (let k = 0; k < 3; k++) {
        const card = new THREE.PlaneGeometry(sz, sz * 0.92);
        card.rotateX((k - 1) * 0.48 + (c % 2 === 0 ? 0.25 : -0.22));
        card.rotateY((k / 3) * Math.PI + c * 0.7);
        card.translate(cx, cy, cz);
        leafParts.push(card);
      }
    }
    const hardwoodCanopyGeo = mergeGeometries(leafParts);
    leafParts.forEach((p) => p.dispose());

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.leafClusterAlbedo,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.76,
      metalness: 0.02,
    });
    attachWindSway(leafMat, 0.055, 3.8);

    const hardwoodItems: VegItem[] = hardwoodSpots.map((s, idx) => {
      const sy = s.scale * (0.92 + (idx % 4) * 0.06);
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scale, sy, s.scale);
      dummy.updateMatrix();
      // Solid trunk cylinder collider -> player can NEVER walk through trees!
      const collider: CylinderCollider = {
        x: s.x,
        z: s.z,
        radius: 0.46 * s.scale,
        minY: s.y - 0.5,
        maxY: s.y + 4.4 * sy,
        tag: `tree-hw-${idx}`,
      };
      colliders.push(collider);
      return {
        x: s.x, z: s.z, matrix: dummy.matrix.clone(), collider,
        // Rich natural tropical foliage palette (sunlit lime-olive to deep forest green)
        color: new THREE.Color().setRGB(0.86 * s.tint, 0.96 * s.tint, 0.76 * s.tint),
      };
    });
    // piso 0,5: árvore some junto com o colisor, mas nunca some tudo
    addVegetationCells('hardwood', [
      { geo: hardwoodTrunkGeo, mat: barkMat, castShadow: true, receiveShadow: true },
      { geo: hardwoodCanopyGeo, mat: leafMat, castShadow: true, receiveShadow: true, colored: true },
    ], hardwoodItems, 0.5);
  }

  // --- 2. REALISTIC COASTAL COCONUT PALM TREES (10 Curved Feathered Fronds + Coconuts!) ---
  if (palmSpots.length > 0) {
    const pParts: THREE.BufferGeometry[] = [];
    const segs = [
      { rTop: 0.28, rBot: 0.4, h: 2.4, x: 0.0, y: 1.2, rotZ: -0.04 },
      { rTop: 0.22, rBot: 0.28, h: 2.5, x: 0.14, y: 3.55, rotZ: -0.09 },
      { rTop: 0.16, rBot: 0.22, h: 2.5, x: 0.44, y: 5.9, rotZ: -0.14 },
    ];
    for (const sg of segs) {
      const g = new THREE.CylinderGeometry(sg.rTop, sg.rBot, sg.h, 8);
      g.rotateZ(sg.rotZ);
      g.translate(sg.x, sg.y, 0);
      pParts.push(g);
    }
    // Hanging cluster of 4 coconuts right beneath the palm crown!
    const crownX = 0.62;
    const crownY = 7.05;
    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2;
      const nut = new THREE.SphereGeometry(0.18, 7, 6);
      nut.scale(0.95, 1.15, 0.95);
      nut.translate(crownX + Math.cos(a) * 0.26, crownY - 0.34, Math.sin(a) * 0.26);
      pParts.push(nut);
    }
    const palmTrunkGeo = mergeGeometries(pParts);
    pParts.forEach((p) => p.dispose());

    // 10 Arched, feathered multi-segment curved palm fronds (upper + lower whorl!)
    const frondParts: THREE.BufferGeometry[] = [];
    const totalFronds = 10;
    for (let f = 0; f < totalFronds; f++) {
      const isUpper = f >= 6;
      const ang = (f / (isUpper ? 4 : 6)) * Math.PI * 2 + (isUpper ? 0.45 : 0);
      const frond = createCurvedFrondGeometry(
        isUpper ? 2.65 : 3.45,
        isUpper ? 0.95 : 1.18,
        isUpper ? 1.1 : 0.72,
        isUpper ? 0.55 : 1.35,
        4,
      );
      frond.rotateY(ang);
      frond.translate(crownX, crownY + (isUpper ? 0.14 : -0.04), 0);
      frondParts.push(frond);
    }
    const palmCanopyGeo = mergeGeometries(frondParts);
    frondParts.forEach((p) => p.dispose());

    const palmLeafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.palmFrondAlbedo,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.02,
    });
    attachWindSway(palmLeafMat, 0.065, 5.2);

    const palmItems: VegItem[] = palmSpots.map((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      const collider: CylinderCollider = {
        x: s.x,
        z: s.z,
        radius: 0.36 * s.scale,
        minY: s.y - 0.5,
        maxY: s.y + 6.5 * s.scale,
        tag: `tree-palm-${idx}`,
      };
      colliders.push(collider);
      return {
        x: s.x, z: s.z, matrix: dummy.matrix.clone(), collider,
        color: new THREE.Color().setRGB(0.88 * s.tint, 0.98 * s.tint, 0.8 * s.tint),
      };
    });
    addVegetationCells('palm', [
      { geo: palmTrunkGeo, mat: barkMat, castShadow: true },
      { geo: palmCanopyGeo, mat: palmLeafMat, castShadow: true, receiveShadow: true, colored: true },
    ], palmItems, 0.5);
  }

  // --- 3. LUSH UPRIGHT 3D WILD GRASS ("MATO REALISTA PARA CIMA" — 3,400+ INSTANCES!) ---
  if (grassSpots.length > 0) {
    const grassGeo = createTallGrassTuftGeometry();
    const grassMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.grassTuftAlbedo,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.0,
    });
    attachWindSway(grassMat, 0.14, 0.08);

    const grassItems: VegItem[] = grassSpots.map((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      const heightScale = s.scale * (0.85 + (idx % 5) * 0.12);
      dummy.scale.set(s.scale * 1.15, heightScale, s.scale * 1.15);
      dummy.updateMatrix();
      // Sunlit tropical grass variation (olive, meadow emerald, warm straw tips)
      const warmShift = (idx % 7) * 0.025;
      return {
        x: s.x, z: s.z, matrix: dummy.matrix.clone(),
        color: new THREE.Color().setRGB(
          (0.86 + warmShift) * s.tint, (0.96 + warmShift * 0.4) * s.tint, 0.72 * s.tint),
      };
    });
    addVegetationCells('grass', [
      { geo: grassGeo, mat: grassMat, receiveShadow: true, colored: true },
    ], grassItems, 0);
  }

  // --- 4. REALISTIC 3D TROPICAL FERNS & UNDERGROWTH SHRUBS (NO DODECAHEDRONS!) ---
  if (fernSpots.length > 0) {
    const fernParts: THREE.BufferGeometry[] = [];
    const blades = 6;
    for (let b = 0; b < blades; b++) {
      const ang = (b / blades) * Math.PI * 2 + (b % 2) * 0.25;
      const blade = createCurvedFrondGeometry(1.35, 0.92, 0.65, 0.42, 3);
      blade.rotateY(ang);
      blade.translate(0, 0.08, 0);
      fernParts.push(blade);
    }
    const fernGeo = mergeGeometries(fernParts);
    fernParts.forEach((p) => p.dispose());

    const fernMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.leafClusterAlbedo,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.02,
    });
    attachWindSway(fernMat, 0.09, 0.12);

    const fernItems: VegItem[] = fernSpots.map((s) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scale, s.scale * 0.92, s.scale);
      dummy.updateMatrix();
      return {
        x: s.x, z: s.z, matrix: dummy.matrix.clone(),
        color: new THREE.Color().setRGB(0.8 * s.tint, 0.94 * s.tint, 0.72 * s.tint),
      };
    });
    addVegetationCells('fern', [
      { geo: fernGeo, mat: fernMat, receiveShadow: true, colored: true },
    ], fernItems, 0);
  }

  // --- 4b. LEAFY UNDERGROWTH BUSHES (arbustos baixos e densos) ---
  if (bushSpots.length > 0) {
    const bushParts: THREE.BufferGeometry[] = [];
    const bushBlades = 5;
    for (let b = 0; b < bushBlades; b++) {
      const ang = (b / bushBlades) * Math.PI * 2 + (b % 2) * 0.3;
      const blade = createCurvedFrondGeometry(0.95, 0.85, 0.6, 0.38, 2);
      blade.rotateY(ang);
      blade.translate(0, 0.05, 0);
      bushParts.push(blade);
    }
    const bushGeo = mergeGeometries(bushParts);
    bushParts.forEach((p) => p.dispose());

    const bushMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.leafClusterAlbedo,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.85,
      metalness: 0.02,
    });
    attachWindSway(bushMat, 0.06, 0.1);

    const bushItems: VegItem[] = bushSpots.map((s) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(s.scale, s.scale * 0.85, s.scale);
      dummy.updateMatrix();
      return {
        x: s.x, z: s.z, matrix: dummy.matrix.clone(),
        color: new THREE.Color().setRGB(0.78 * s.tint, 0.92 * s.tint, 0.7 * s.tint),
      };
    });
    addVegetationCells('bush', [
      { geo: bushGeo, mat: bushMat, receiveShadow: true, colored: true },
    ], bushItems, 0);
  }

  // --- 5. SOLID COASTAL & HILLSIDE BOULDERS (WITH CYLINDER COLLIDERS!) ---
  if (rockSpots.length > 0) {
    const rockGeo = new THREE.DodecahedronGeometry(1.12, 1);
    const rPos = rockGeo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < rPos.count; k++) {
      const vx = rPos.getX(k);
      const vy = rPos.getY(k);
      const vz = rPos.getZ(k);
      const jag = 0.88 + Math.sin(vx * 3.1 + vz * 2.7) * 0.14 + Math.cos(vy * 4.0) * 0.08;
      rPos.setXYZ(k, vx * jag, vy * jag, vz * jag);
    }
    rockGeo.computeVertexNormals();

    const rockMat = new THREE.MeshStandardMaterial({
      color: 0x7a766d,
      map: textures.concreteAlbedo,
      bumpMap: textures.concreteBump,
      bumpScale: 0.2,
      roughness: 0.94,
      metalness: 0.04,
    });
    const rockItems: VegItem[] = rockSpots.map((s, idx) => {
      dummy.position.set(s.x, s.y + s.scale * 0.42, s.z);
      dummy.rotation.set(idx * 0.4, s.rotY, idx * 0.25);
      dummy.scale.set(s.scale * 1.22, s.scale * 0.74, s.scale);
      dummy.updateMatrix();
      const collider: CylinderCollider = {
        x: s.x,
        z: s.z,
        radius: 0.95 * s.scale,
        minY: s.y - 0.5,
        maxY: s.y + 1.35 * s.scale,
        tag: `rock-${idx}`,
      };
      colliders.push(collider);
      return {
        x: s.x, z: s.z, matrix: dummy.matrix.clone(), collider,
        color: new THREE.Color().setRGB(0.54 * s.tint, 0.52 * s.tint, 0.48 * s.tint),
      };
    });
    addVegetationCells('rock', [
      { geo: rockGeo, mat: rockMat, castShadow: true, receiveShadow: true, colored: true },
    ], rockItems, 0.5);
  }

  // --- 6. ROADSIDE STREET-LAMP POLES ALONG MAIN PAVED AVENUES ---
  const poleSpots: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  for (let i = 0; i < Math.min(18, ROAD_SEGMENTS.length); i++) {
    const seg = ROAD_SEGMENTS[i];
    const len = seg.curveLength ?? Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    if (len < 30) continue;
    const count = Math.min(4, Math.floor(len / 34));
    for (let k = 1; k <= count; k++) {
      const t = k / (count + 1);
      const side = k % 2 === 0 ? 1 : -1;
      // v55: poste acompanha a curva real, não a corda reta antiga.
      const c = roadPointAt(seg, len * t);
      const perpX = -c.dirZ;
      const perpZ = c.dirX;
      const px = c.x + perpX * (seg.halfWidth + 1.45) * side;
      const pz = c.z + perpZ * (seg.halfWidth + 1.45) * side;
      const h = getTerrainHeight(px, pz);
      if (h > WATER_LEVEL + 1.6 && isClearSpot(px, pz, 0.3, true)) {
        const yaw = Math.atan2(-perpX * side, -perpZ * side);
        poleSpots.push({ x: px, y: h, z: pz, rotY: yaw });
      }
    }
  }

  if (poleSpots.length > 0) {
    const poleSteel = new THREE.MeshStandardMaterial({ color: 0x3b434b, roughness: 0.48, metalness: 0.7 });
    const lampBulb = new THREE.MeshStandardMaterial({
      color: 0xfff5dc,
      emissive: 0xffd27a,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    });
    const postGeo = new THREE.CylinderGeometry(0.08, 0.13, 5.4, 7);
    postGeo.translate(0, 2.7, 0);
    const armGeo = new THREE.CylinderGeometry(0.05, 0.06, 1.4, 6);
    armGeo.rotateX(Math.PI / 2);
    armGeo.translate(0, 5.25, 0.65);
    const poleMerged = mergeGeometries([postGeo, armGeo]);
    postGeo.dispose();
    armGeo.dispose();

    const headGeo = new THREE.BoxGeometry(0.28, 0.12, 0.48);
    headGeo.translate(0, 5.18, 1.25);

    const poleItems: VegItem[] = poleSpots.map((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      const collider: CylinderCollider = {
        x: p.x,
        z: p.z,
        radius: 0.18,
        minY: p.y - 0.5,
        maxY: p.y + 5.2,
        tag: `lamp-${idx}`,
      };
      colliders.push(collider);
      return { x: p.x, z: p.z, matrix: dummy.matrix.clone(), collider };
    });
    // poste é referência de rua: piso alto, quase nunca some
    addVegetationCells('lamp', [
      { geo: poleMerged, mat: poleSteel, castShadow: true },
      { geo: headGeo, mat: lampBulb },
    ], poleItems, 0.75);
  }

  // --- 7. TACTICAL RED BARRELS ACROSS LANDMARKS (WITH COLLIDERS!) ---
  const barrelSpots = [
    { x: 36, z: 12 },
    { x: 60, z: -12 },
    { x: -214, z: -12 },
    { x: -244, z: -146 },
    { x: 254, z: -124 },
    { x: 274, z: -14 },
    { x: 196, z: 76 },
    { x: 214, z: 96 },
    { x: -74, z: 64 },
    { x: 56, z: 334 },
  ];
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0xb83024, roughness: 0.45, metalness: 0.55 });
  const barrelBandMat = new THREE.MeshStandardMaterial({ color: 0x22262a, roughness: 0.6, metalness: 0.6 });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  for (let i = 0; i < barrelSpots.length; i++) {
    const bs = barrelSpots[i];
    const gy = getTerrainHeight(bs.x, bs.z);
    if (gy < WATER_LEVEL + 0.5) continue;
    const barrelGroup = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.12, 12), barrelMat);
    cyl.position.y = 0.56;
    cyl.castShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.14, 12), barrelBandMat);
    band.position.y = 0.56;
    const sh = new THREE.Mesh(new THREE.CircleGeometry(0.65, 12), shadowMat);
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.03;
    barrelGroup.add(cyl, band, sh);
    barrelGroup.position.set(bs.x, gy, bs.z);
    root.add(barrelGroup);

    colliders.push({
      x: bs.x,
      z: bs.z,
      radius: 0.42,
      minY: gy - 0.2,
      maxY: gy + 1.15,
      tag: `barrel-${i}`,
    });
  }

  // --- 8. PRAIA DE BERMUDA RESORT COVE (Guarda-sóis, Espreguiçadeiras, Pranchas e Píer!) ---
  const beachGroup = new THREE.Group();
  beachGroup.name = 'PraiaDeBermuda';

  const woodPierMat = new THREE.MeshStandardMaterial({
    color: 0x8b5e3c,
    map: textures.barkAlbedo,
    roughness: 0.88,
    metalness: 0.04,
  });
  const woodLightMat = new THREE.MeshStandardMaterial({
    color: 0xd9b382,
    roughness: 0.78,
    metalness: 0.02,
  });
  const creamFabricMat = new THREE.MeshStandardMaterial({
    color: 0xf8f3e6,
    roughness: 0.85,
  });

  // Wooden ocean pier extending from sandy cove into turquoise water
  const pierX = 144;
  const pierStartZ = 183;
  const pierEndZ = 205;
  const pierY = 1.65;
  const pierLen = pierEndZ - pierStartZ;
  const pierCenterZ = (pierStartZ + pierEndZ) * 0.5;

  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.22, pierLen), woodPierMat);
  pierDeck.position.set(pierX, pierY, pierCenterZ);
  pierDeck.castShadow = true;
  pierDeck.receiveShadow = true;
  beachGroup.add(pierDeck);

  // Pier side stringers & support pilings down into seabed
  for (let pz = pierStartZ + 1.5; pz <= pierEndZ - 0.5; pz += 4.2) {
    for (const side of [-1.65, 1.65]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 6.2, 8), woodPierMat);
      piling.position.set(pierX + side, pierY - 2.35, pz);
      piling.castShadow = true;
      beachGroup.add(piling);

      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.75, 8), woodLightMat);
      bollard.position.set(pierX + side, pierY + 0.48, pz);
      bollard.castShadow = true;
      beachGroup.add(bollard);
    }
  }
  // Pier entry ramp to beach sand
  const rampGeo = new THREE.BoxGeometry(3.6, 0.2, 3.6);
  const rampMesh = new THREE.Mesh(rampGeo, woodPierMat);
  rampMesh.position.set(pierX, pierY - 0.38, pierStartZ - 1.5);
  rampMesh.rotation.x = 0.24;
  rampMesh.receiveShadow = true;
  beachGroup.add(rampMesh);

  // T-head platform at end of pier + lifebuoy ring
  const pierHead = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.22, 3.2), woodPierMat);
  pierHead.position.set(pierX, pierY, pierEndZ + 1.4);
  pierHead.castShadow = true;
  pierHead.receiveShadow = true;
  beachGroup.add(pierHead);

  const buoyMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
  const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 8, 16), buoyMat);
  buoy.position.set(pierX + 2.85, pierY + 0.45, pierEndZ + 1.4);
  buoy.rotation.y = Math.PI / 2;
  beachGroup.add(buoy);

  // Colorful Striped Beach Umbrellas + Wooden Loungers
  const umbrellaSpecs: Array<{ x: number; z: number; color: number; tilt: number }> = [
    { x: 112, z: 179, color: 0xe11d48, tilt: 0.08 },
    { x: 124, z: 180, color: 0xf59e0b, tilt: -0.06 },
    { x: 134, z: 182, color: 0x0ea5e9, tilt: 0.05 },
    { x: 155, z: 185, color: 0x10b981, tilt: -0.07 },
    { x: 166, z: 188, color: 0xf97316, tilt: 0.07 },
    { x: 177, z: 190, color: 0x2563eb, tilt: -0.05 },
  ];

  for (let u = 0; u < umbrellaSpecs.length; u++) {
    const spec = umbrellaSpecs[u];
    const sy = getTerrainHeight(spec.x, spec.z);
    if (sy < WATER_LEVEL + 0.15) continue;

    const spotGroup = new THREE.Group();
    spotGroup.position.set(spec.x, sy, spec.z);

    // Pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 2.75, 8), woodLightMat);
    pole.position.y = 1.37;
    pole.rotation.z = spec.tilt;
    pole.castShadow = true;
    spotGroup.add(pole);

    // Canopy (alternating striped color + warm cream segments)
    const canopyGroup = new THREE.Group();
    canopyGroup.position.set(-Math.sin(spec.tilt) * 2.6, 2.68, 0);
    canopyGroup.rotation.z = spec.tilt;
    const stripeMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const segCount = 8;
    for (let k = 0; k < segCount; k++) {
      const a0 = (k / segCount) * Math.PI * 2;
      const segGeo = new THREE.ConeGeometry(1.78, 0.56, 3, 1, false, a0, (Math.PI * 2) / segCount);
      const seg = new THREE.Mesh(segGeo, k % 2 === 0 ? stripeMat : creamFabricMat);
      seg.castShadow = true;
      canopyGroup.add(seg);
    }
    spotGroup.add(canopyGroup);

    // Pair of wooden beach loungers facing the sea (+Z)
    for (const lx of [-0.95, 0.95]) {
      const lounger = new THREE.Group();
      lounger.position.set(lx, 0.24, 0.85);
      lounger.rotation.y = (u % 2 === 0 ? 1 : -1) * 0.08;

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 1.75), woodLightMat);
      base.castShadow = true;
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.07, 1.25), creamFabricMat);
      cushion.position.set(0, 0.08, 0.22);
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.08, 0.68), stripeMat);
      backrest.position.set(0, 0.24, -0.58);
      backrest.rotation.x = 0.58;
      lounger.add(base, cushion, backrest);
      spotGroup.add(lounger);
    }

    // Contact shadow on sand
    const uSh = new THREE.Mesh(new THREE.CircleGeometry(1.65, 14), shadowMat);
    uSh.rotation.x = -Math.PI / 2;
    uSh.position.y = 0.03;
    spotGroup.add(uSh);

    beachGroup.add(spotGroup);

    colliders.push({
      x: spec.x,
      z: spec.z,
      radius: 0.28,
      minY: sy - 0.2,
      maxY: sy + 2.6,
      tag: `beach-umbrella-${u}`,
    });
  }

  // Upright Colorful Surfboards planted along the sand shoreline
  const surfboardSpecs: Array<{ x: number; z: number; color: number; rotY: number }> = [
    { x: 138.5, z: 184.5, color: 0xfacc15, rotY: 0.35 },
    { x: 139.8, z: 185.0, color: 0x06b6d4, rotY: 0.15 },
    { x: 149.2, z: 186.2, color: 0xf43f5e, rotY: -0.28 },
    { x: 150.5, z: 186.8, color: 0x38bdf8, rotY: -0.1 },
  ];
  for (let sb = 0; sb < surfboardSpecs.length; sb++) {
    const s = surfboardSpecs[sb];
    const sy = getTerrainHeight(s.x, s.z);
    if (sy < WATER_LEVEL + 0.05) continue;
    const boardGeo = new THREE.BoxGeometry(0.56, 2.05, 0.09);
    const boardMat = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.32, metalness: 0.12 });
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(s.x, sy + 0.88, s.z);
    board.rotation.set(-0.14, s.rotY, (sb % 2 === 0 ? 1 : -1) * 0.1);
    board.castShadow = true;
    beachGroup.add(board);
  }

  root.add(beachGroup);
  mergeStaticGroupMeshes(root, undefined, 150); // instanciados sao ignorados pelo merge

  return {
    group: root,
    colliders,
    updateFoliage: (elapsed: number) => {
      foliageTimeUniform.value = elapsed;
    },
    setDensity: (fraction: number) => {
      // v61: densidade vale p/ TODAS as categorias (antes só grama e
      // samambaia: no Mínimo ainda desenhavam 2.512 instâncias/230 mil
      // tris). Categoria com colisor tem piso e o colisor acompanha a
      // instância: árvore escondida não vira parede invisível.
      const f = Math.min(1, Math.max(0.1, fraction));
      for (const cell of vegCells) {
        const eff = Math.max(f, cell.floor);
        const max = cell.items.length;
        const visible = eff >= 1 ? max : Math.max(cell.floor > 0 ? 1 : 0, Math.round(max * eff));
        for (const mesh of cell.meshes) mesh.count = visible;
        cell.items.forEach((item, idx) => {
          if (item.collider) item.collider.disabled = idx >= visible;
        });
      }
    },
  };
}
