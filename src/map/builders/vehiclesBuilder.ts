import * as THREE from 'three';
import { getTerrainHeight, getTerrainNormal } from '../terrain';
import { buildFighterJetMesh } from './airportBuilder.ts';
import type { ProceduralTextures } from '../textures';
import type { VehicleDef, VehicleKind } from '../types';
import type { VehicleState } from '../worldData';
import { VEHICLES } from '../worldData';
import { mergeStaticGroupMeshes } from './meshOptimizer';

export interface SeatPose {
  x: number;
  y: number;
  z: number;
  yawOffset?: number;
}

export interface VehicleRig {
  id: string;
  kind: VehicleKind;
  group: THREE.Group;
  wreckPivot: THREE.Group;
  seats: [SeatPose, SeatPose];
  wheels: THREE.Object3D[];
  glassPanes: THREE.Mesh[];
  frontForkPivot?: THREE.Group;
  mainRotor?: THREE.Group;
  tailRotor?: THREE.Group;
  shadowPlane: THREE.Mesh;
  scorchDecal: THREE.Mesh;
}

export interface VehiclesVisuals {
  root: THREE.Group;
  rigs: Map<string, VehicleRig>;
  updateVisual: (state: VehicleState) => void;
  setDestroyed: (id: string, destroyed: boolean) => void;
  shatterAllGlass: (id: string) => THREE.Vector3[];
}

// Pre-allocated scratch math objects (zero GC per frame)
const _up = new THREE.Vector3(0, 1, 0);
const _normal = new THREE.Vector3(0, 1, 0);
const _qTilt = new THREE.Quaternion();
const _qYaw = new THREE.Quaternion();
const _qLocal = new THREE.Quaternion();
const _eulerLocal = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Helper: Creates a smoothly beveled 3D body shell from a 2D side silhouette (Z = length, Y = height),
 * extruded symmetrically across X with curved chamfers so vehicles look sculpted and rounded.
 */
function createRoundedProfileMesh(
  points: Array<[number, number]>,
  width: number,
  mat: THREE.Material,
  bevelThickness = 0.14,
  bevelSize = 0.11,
  bevelSegments = 4,
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const [z, y] = points[i];
    const [pz, py] = points[i - 1];
    const [nz, ny] = points[(i + 1) % points.length];
    const inZ = pz + (z - pz) * 0.82;
    const inY = py + (y - py) * 0.82;
    const outZ = z + (nz - z) * 0.18;
    const outY = y + (ny - y) * 0.18;
    shape.lineTo(inZ, inY);
    shape.quadraticCurveTo(z, y, outZ, outY);
  }
  shape.closePath();

  const innerDepth = Math.max(0.12, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerDepth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 12,
  });
  geo.translate(0, 0, -innerDepth * 0.5);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Smooth aerodynamic LatheGeometry helper oriented along Z (nose -> tail) */
function createHorizontalLatheMesh(
  radiiAlongZ: Array<[number, number]>,
  mat: THREE.Material,
  segments = 24,
): THREE.Mesh {
  const pts = radiiAlongZ.map(([radius, z]) => new THREE.Vector2(Math.max(0.001, radius), z));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function addRoundedBar(
  parent: THREE.Group,
  width: number,
  radius: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
) {
  const geo = new THREE.CapsuleGeometry(radius, Math.max(0.05, width - radius * 2), 6, 12);
  geo.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
}

function addWheelArch(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  mat: THREE.Material,
) {
  const archGeo = new THREE.TorusGeometry(radius, 0.085, 8, 16, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  const arch = new THREE.Mesh(archGeo, mat);
  arch.position.set(x, y, z);
  parent.add(arch);
}

function addBucketSeat(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  seatMat: THREE.Material,
  withSteeringWheel = false,
  trimMat?: THREE.Material,
  dashGlowMat?: THREE.Material,
) {
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.48), seatMat);
  cushion.position.set(x, y, z);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.54, 0.12), seatMat);
  backrest.position.set(x, y + 0.28, z - 0.21);
  backrest.rotation.x = -0.16;
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.1), seatMat);
  headrest.position.set(x, y + 0.61, z - 0.26);
  parent.add(cushion, backrest, headrest);

  if (withSteeringWheel && trimMat) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.36, 8), trimMat);
    col.position.set(x, y + 0.36, z + 0.34);
    col.rotation.x = 0.72;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 8, 16), trimMat);
    wheel.position.set(x, y + 0.46, z + 0.24);
    wheel.rotation.x = -0.58;
    parent.add(col, wheel);

    if (dashGlowMat) {
      const cluster = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.06), dashGlowMat);
      cluster.position.set(x, y + 0.46, z + 0.46);
      parent.add(cluster);
    }
  }
}


/** v60: detalhes realistas originais dos carros (sem copiar modelo):
 *  costura de porta, maçaneta, friso lateral, saia, grade com
 *  filetes, farol DRL, placa, escape, painel/console/vents e
 *  costura dos bancos. Tudo mesh estática com material compartilhado
 *  -> entra no merge e não adiciona draw call por detalhe. */
function addCarRealismDetails(
  g: THREE.Group,
  o: {
    halfW: number; frontZ: number; rearZ: number; doorZ: number;
    doorTopY: number; sillY: number; dashY: number; dashZ: number;
    seatXs: number[]; seatY: number; seatZ: number;
    trim: THREE.Material; chrome: THREE.Material; head: THREE.Material;
    tail: THREE.Material; dashGlow: THREE.Material; seatMat: THREE.Material;
  },
): void {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number,
    mat: THREE.Material, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
  };
  for (const sx of [-1, 1]) {
    const x = sx * (o.halfW + 0.012);
    // costura da porta (frente/trás/baixo) + maçaneta + friso + saia
    box(0.018, o.doorTopY - o.sillY, 0.022, x, (o.doorTopY + o.sillY) / 2, o.doorZ + 0.52, o.trim);
    box(0.018, o.doorTopY - o.sillY, 0.022, x, (o.doorTopY + o.sillY) / 2, o.doorZ - 0.52, o.trim);
    box(0.018, 0.022, 1.06, x, o.sillY + 0.04, o.doorZ, o.trim);
    box(0.03, 0.045, 0.2, x, o.doorTopY - 0.14, o.doorZ - 0.34, o.chrome);
    box(0.02, 0.05, Math.abs(o.frontZ - o.rearZ) * 0.62, x, o.sillY + 0.22,
      (o.frontZ + o.rearZ) / 2, o.chrome);
    box(0.06, 0.14, Math.abs(o.frontZ - o.rearZ) * 0.52, sx * (o.halfW - 0.02),
      o.sillY - 0.02, (o.frontZ + o.rearZ) / 2, o.trim);
    // DRL + seta + refletor traseiro + escape
    box(0.34, 0.035, 0.03, sx * o.halfW * 0.62, o.dashY - 0.18, o.frontZ + 0.02, o.head);
    box(0.16, 0.03, 0.03, sx * o.halfW * 0.88, o.dashY - 0.24, o.frontZ + 0.01, o.dashGlow);
    box(0.3, 0.04, 0.03, sx * o.halfW * 0.6, o.dashY - 0.2, o.rearZ - 0.02, o.tail);
    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.16, 10), o.chrome);
    exh.rotation.x = Math.PI / 2;
    exh.position.set(sx * o.halfW * 0.55, o.sillY - 0.04, o.rearZ - 0.05);
    g.add(exh);
    // forro de porta + apoio de braço
    box(0.04, 0.34, 0.95, sx * (o.halfW - 0.1), o.doorTopY - 0.2, o.doorZ, o.seatMat);
    box(0.09, 0.05, 0.5, sx * (o.halfW - 0.14), o.doorTopY - 0.34, o.doorZ, o.trim);
  }
  // grade com filetes + placa dianteira/traseira
  for (let i = 0; i < 3; i++) {
    box(o.halfW * 1.1, 0.028, 0.025, 0, o.sillY + 0.3 + i * 0.09, o.frontZ + 0.03, o.chrome);
  }
  box(0.44, 0.13, 0.02, 0, o.sillY + 0.12, o.frontZ + 0.04, o.chrome);
  box(0.44, 0.13, 0.02, 0, o.sillY + 0.16, o.rearZ - 0.04, o.chrome);
  // painel: topo, tela, vents, console central, câmbio
  box(o.halfW * 1.72, 0.09, 0.42, 0, o.dashY, o.dashZ, o.trim);
  box(0.42, 0.24, 0.035, 0.12, o.dashY + 0.16, o.dashZ - 0.08, o.dashGlow, -0.18);
  for (const vx of [-0.62, -0.34, 0.42, 0.68]) {
    box(0.16, 0.045, 0.03, vx * o.halfW, o.dashY + 0.02, o.dashZ - 0.2, o.chrome);
  }
  box(0.3, 0.22, 0.85, 0, o.seatY + 0.08, o.seatZ + 0.28, o.trim);
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.2, 8), o.chrome);
  lever.position.set(0, o.seatY + 0.28, o.seatZ + 0.42); lever.rotation.x = -0.25; g.add(lever);
  // costura dos bancos (listras no encosto)
  for (const sx of o.seatXs) {
    for (let i = 0; i < 3; i++) {
      box(0.3, 0.025, 0.02, sx, o.seatY + 0.22 + i * 0.15, o.seatZ - 0.145, o.chrome, -0.16);
    }
  }
}

/**
 * Adds an individually shatterable vehicle glass pane + hidden jagged broken-corner shard frame.
 * Kept separate from static mesh merging so individual windows break when shot!
 */
function addShatterableVehicleGlass(
  parent: THREE.Group,
  glassPanes: THREE.Mesh[],
  opts: {
    geometry: THREE.BufferGeometry;
    x: number;
    y: number;
    z: number;
    rx?: number;
    ry?: number;
    rz?: number;
    width: number;
    height: number;
    glassMat: THREE.Material;
    brokenGlassMat: THREE.Material;
  },
): THREE.Mesh {
  const pane = new THREE.Mesh(opts.geometry, opts.glassMat);
  pane.position.set(opts.x, opts.y, opts.z);
  pane.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
  pane.castShadow = false;
  pane.receiveShadow = false;

  const jaggedGroup = new THREE.Group();
  jaggedGroup.userData = { isShardGroup: true };
  jaggedGroup.position.copy(pane.position);
  jaggedGroup.rotation.copy(pane.rotation);
  jaggedGroup.visible = false;

  const hw = Math.max(0.12, opts.width * 0.48);
  const hh = Math.max(0.1, opts.height * 0.48);
  const corners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [sx, sy] of corners) {
    const tri = new THREE.Shape();
    tri.moveTo(sx * hw, sy * hh);
    tri.lineTo(sx * (hw - Math.min(0.28, hw * 0.52)), sy * hh);
    tri.lineTo(sx * (hw - Math.min(0.11, hw * 0.24)), sy * (hh - Math.min(0.16, hh * 0.45)));
    tri.lineTo(sx * hw, sy * (hh - Math.min(0.32, hh * 0.6)));
    tri.closePath();
    const shard = new THREE.Mesh(new THREE.ShapeGeometry(tri), opts.brokenGlassMat);
    shard.userData = { isShardChild: true };
    jaggedGroup.add(shard);
  }
  parent.add(jaggedGroup);

  pane.userData = {
    isShatterableGlass: true,
    isVehicleGlass: true,
    shattered: false,
    jaggedGroup,
    paneWidth: opts.width,
    paneHeight: opts.height,
  };
  parent.add(pane);
  glassPanes.push(pane);
  return pane;
}

type WheelFn = (parent: THREE.Group, x: number, y: number, z: number, scale?: number) => THREE.Group;

/**
 * Builds all drivable 2-seater cars, motorcycles, and the Oil Rig tactical helicopter.
 * Static body shells/interiors are merged per vehicle while wheels, breakable car glass,
 * motorcycle fork, and helicopter main/tail rotors remain independent animated transforms.
 */
export function buildVehicles(
  textures: ProceduralTextures,
  vehicles: VehicleDef[] = VEHICLES,
): VehiclesVisuals {
  const root = new THREE.Group();
  root.name = 'DrivableVehicles';

  const rigs = new Map<string, VehicleRig>();

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.88, metalness: 0.06 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.22, metalness: 0.88 });
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x3b424a, roughness: 0.35, metalness: 0.8 });
  const brakeDiscMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.45 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x183c52,
    roughness: 0.05,
    metalness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    transparent: true,
    opacity: 0.4,
    envMapIntensity: 1.4,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const brokenGlassMat = new THREE.MeshStandardMaterial({
    map: textures.crackedGlassAlbedo,
    color: 0xd8f3fc,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdfe5ec, roughness: 0.16, metalness: 0.94 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.65, metalness: 0.32 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.82, metalness: 0.1 });
  const tarpMat = new THREE.MeshStandardMaterial({ color: 0x5d6748, roughness: 0.88, metalness: 0.05 });
  const dashGlowMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff6dd,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.56,
    roughness: 0.15,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xd42222,
    emissive: 0x8f1010,
    emissiveIntensity: 0.48,
    roughness: 0.2,
  });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.42, metalness: 0.65 });
  const rotorTipMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0x6b4e04,
    emissiveIntensity: 0.28,
    roughness: 0.4,
  });
  const heliAccentMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.42, metalness: 0.35 });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const scorchMat = new THREE.MeshBasicMaterial({
    map: textures.explosionScorchDecal,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x9e774c,
    map: textures.woodPlankAlbedo,
    roughness: 0.84,
  });

  // Charred/burned materials used when vehicles explode
  const charredMat = new THREE.MeshStandardMaterial({
    map: textures.charredMetalAlbedo,
    bumpMap: textures.charredMetalBump,
    bumpScale: 0.045,
    color: 0x524844,
    emissive: 0x451404,
    emissiveIntensity: 0.38,
    roughness: 0.94,
    metalness: 0.18,
  });
  const tireCharredMat = new THREE.MeshStandardMaterial({
    map: textures.charredMetalAlbedo,
    color: 0x262120,
    emissive: 0x2b0b02,
    emissiveIntensity: 0.22,
    roughness: 0.96,
    metalness: 0.08,
  });

  // Sculpted tire + alloy rim + inner disc brake rotor & caliper
  const tireTorusGeo = new THREE.TorusGeometry(0.28, 0.135, 10, 20);
  tireTorusGeo.rotateY(Math.PI / 2);
  const treadCylGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.22, 18);
  treadCylGeo.rotateZ(Math.PI / 2);
  const rimRingGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.27, 14);
  rimRingGeo.rotateZ(Math.PI / 2);
  const discGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.05, 14);
  discGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.29, 0.38, 0.055);

  const addWheel: WheelFn = (parent, x, y, z, scale = 1) => {
    const w = new THREE.Group();
    const sidewall = new THREE.Mesh(tireTorusGeo, tireMat);
    sidewall.castShadow = true;
    const tread = new THREE.Mesh(treadCylGeo, tireMat);
    const rim = new THREE.Mesh(rimRingGeo, rimMat);
    const disc = new THREE.Mesh(discGeo, brakeDiscMat);
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.08), caliperMat);
    caliper.position.set(x < 0 ? -0.04 : 0.04, 0.11, -0.09);
    const hub = new THREE.Mesh(hubGeo, hubMat);
    w.add(sidewall, tread, rim, disc, caliper, hub);
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (s / 5) * Math.PI;
      w.add(sp);
    }
    mergeStaticGroupMeshes(w, undefined, 0, { keepUv: true }); // roda inteira em poucos draw calls (gira como grupo)
    w.scale.setScalar(scale);
    w.position.set(x, y, z);
    parent.add(w);
    return w;
  };

  const bodyMatCache = new Map<string, THREE.MeshPhysicalMaterial>();

  for (const v of vehicles) {
    const car = new THREE.Group();
    car.name = v.id;
    car.rotation.order = 'YXZ';

    const wreckPivot = new THREE.Group();
    if (v.kind === 'jeep') wreckPivot.scale.setScalar(1.16); // v59 exército grandão
    car.add(wreckPivot);

    const staticGroup = new THREE.Group();
    wreckPivot.add(staticGroup);

    const isGlossy =
      v.kind === 'sports' || v.kind === 'pickup' || v.kind === 'tuktuk' || v.kind === 'moto';
    const matKey = `${v.color}|${isGlossy ? 1 : 0}`;
    let bodyMat = bodyMatCache.get(matKey);
    if (!bodyMat) {
      bodyMat = new THREE.MeshPhysicalMaterial({
        color: v.color,
        bumpMap: textures.vehiclePaintBump,
        bumpScale: 0.012,
        roughness: isGlossy ? 0.15 : 0.32,
        metalness: isGlossy ? 0.68 : 0.45,
        clearcoat: 1,
        clearcoatRoughness: isGlossy ? 0.07 : 0.16,
        envMapIntensity: 1.35, // v60: pintura metálica metalizada
      });
      bodyMatCache.set(matKey, bodyMat);
    }

    const wheels: THREE.Object3D[] = [];
    const glassPanes: THREE.Mesh[] = [];
    let frontForkPivot: THREE.Group | undefined;
    let mainRotor: THREE.Group | undefined;
    let tailRotor: THREE.Group | undefined;
    let seats: [SeatPose, SeatPose] = [
      { x: -0.4, y: 0.56, z: -0.05 },
      { x: 0.4, y: 0.56, z: -0.05 },
    ];

    if (v.kind === 'sports') {
      seats = buildRoundedSportsCar(
        staticGroup,
        wreckPivot,
        wheels,
        glassPanes,
        bodyMat,
        trimMat,
        seatMat,
        glassMat,
        brokenGlassMat,
        headlightMat,
        taillightMat,
        chromeMat,
        dashGlowMat,
        addWheel,
      );
    } else if (v.kind === 'pickup') {
      seats = buildRoundedPickup(
        staticGroup,
        wreckPivot,
        wheels,
        glassPanes,
        bodyMat,
        trimMat,
        seatMat,
        glassMat,
        brokenGlassMat,
        headlightMat,
        taillightMat,
        chromeMat,
        crateMat,
        dashGlowMat,
        addWheel,
      );
    } else if (v.kind === 'jeep') {
      seats = buildRoundedJeep(
        staticGroup,
        wreckPivot,
        wheels,
        glassPanes,
        bodyMat,
        trimMat,
        seatMat,
        glassMat,
        brokenGlassMat,
        headlightMat,
        taillightMat,
        chromeMat,
        tarpMat,
        dashGlowMat,
        addWheel,
      );
    } else if (v.kind === 'tuktuk') {
      seats = buildRoundedTukTuk(
        staticGroup,
        wreckPivot,
        wheels,
        glassPanes,
        bodyMat,
        trimMat,
        seatMat,
        glassMat,
        brokenGlassMat,
        headlightMat,
        taillightMat,
        chromeMat,
        dashGlowMat,
        addWheel,
      );
    } else if (v.kind === 'moto') {
      const motoRes = buildRoundedMoto(
        staticGroup,
        wreckPivot,
        wheels,
        bodyMat,
        trimMat,
        seatMat,
        headlightMat,
        taillightMat,
        chromeMat,
        addWheel,
      );
      seats = motoRes.seats;
      frontForkPivot = motoRes.frontForkPivot;
    } else if (v.kind === 'helicopter') {
      const heliRes = buildTacticalHelicopter(
        staticGroup,
        wreckPivot,
        glassPanes,
        bodyMat,
        trimMat,
        seatMat,
        glassMat,
        brokenGlassMat,
        chromeMat,
        rotorMat,
        rotorTipMat,
        heliAccentMat,
        headlightMat,
        taillightMat,
        dashGlowMat,
      );
      seats = heliRes.seats;
      mainRotor = heliRes.mainRotor;
      tailRotor = heliRes.tailRotor;

    } else if (v.kind === 'fighter') {
      const jet = buildFighterJetMesh(v.color);
      jet.scale.setScalar(1.12);
      staticGroup.add(jet);
      seats = [{ x: 0, y: 1.55, z: 3.2 }, { x: 0, y: 1.55, z: 3.2 }] as typeof seats;
    } else if (v.kind === 'boat') {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 5.6), bodyMat);
      hull.position.y = 0.45; staticGroup.add(hull);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.6, 4), bodyMat);
      bow.rotation.set(Math.PI/2, Math.PI/4, 0); bow.position.set(0, 0.45, 3.4); bow.scale.y=1; staticGroup.add(bow);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.15, 4.6), trimMat);
      deck.position.y = 0.85; staticGroup.add(deck);
      const console_ = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.5), trimMat);
      console_.position.set(0, 1.25, 0.7); staticGroup.add(console_);
      const shield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 0.08), glassMat);
      shield.position.set(0, 1.75, 0.95); shield.rotation.x = -0.3; staticGroup.add(shield);
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.45), trimMat);
      motor.position.set(0, 0.85, -3.0); staticGroup.add(motor);
      for (const sz of [-0.6, -1.7]) {
        const bench = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.35, 0.6), seatMat);
        bench.position.set(0, 1.0, sz); staticGroup.add(bench);
      }
      seats = [{ x: -0.45, y: 1.05, z: -0.55 }, { x: 0.45, y: 1.05, z: -1.65 }] as typeof seats;
    } else {
      seats = buildRoundedCargoTruck(
        staticGroup,
        wreckPivot,
        wheels,
        glassPanes,
        bodyMat,
        trimMat,
        seatMat,
        glassMat,
        brokenGlassMat,
        headlightMat,
        taillightMat,
        chromeMat,
        tarpMat,
        dashGlowMat,
        addWheel,
      );
    }

    const shW =
      v.kind === 'fighter' ? 15 : v.kind === 'helicopter'
        ? 5.8
        : v.kind === 'truck'
          ? 3.6
          : v.kind === 'moto'
            ? 1.35
            : v.kind === 'tuktuk'
              ? 2.2
              : 2.9;
    const shL =
      v.kind === 'fighter' ? 18 : v.kind === 'helicopter'
        ? 8.8
        : v.kind === 'truck'
          ? 7.3
          : v.kind === 'moto'
            ? 2.6
            : v.kind === 'tuktuk'
              ? 3.5
              : 5.3;
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(shW, shL), shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.04;
    car.add(shadowPlane);

    const scorchDecal = new THREE.Mesh(new THREE.PlaneGeometry(shW * 1.6, shL * 1.4), scorchMat);
    scorchDecal.rotation.x = -Math.PI / 2;
    scorchDecal.position.y = 0.055;
    scorchDecal.visible = false;
    car.add(scorchDecal);

    // Merge static body & interior meshes into minimal draw-call buckets;
    // keep shatterable glass panes, broken shard frames, wheels, and rotors separate!
    mergeStaticGroupMeshes(
      staticGroup,
      (obj) => Boolean(obj.userData?.isShatterableGlass || obj.userData?.isShardGroup),
      0,
      { keepUv: true }, // v61: queimado troca p/ material com map+bump
    );

    // Tag all meshes in the vehicle with userData.vehicleId so weapon raycasts hit vehicles
    car.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh && mesh !== shadowPlane && mesh !== scorchDecal && !mesh.userData?.isShardChild) {
        mesh.userData.vehicleId = v.id;
      }
    });

    const gy = v.overrideY ?? getTerrainHeight(v.x, v.z);
    car.position.set(v.x, gy, v.z);
    car.rotation.y = v.rotY;

    if (v.overrideY === undefined) {
      const n = getTerrainNormal(v.x, v.z);
      _up.set(0, 1, 0);
      _normal.set(n.x, n.y, n.z);
      _qTilt.setFromUnitVectors(_up, _normal);
      _qYaw.setFromAxisAngle(_up, v.rotY);
      car.quaternion.copy(_qTilt).multiply(_qYaw);
    }

    root.add(car);
    rigs.set(v.id, {
      id: v.id,
      kind: v.kind,
      group: car,
      wreckPivot,
      seats,
      wheels,
      glassPanes,
      frontForkPivot,
      mainRotor,
      tailRotor,
      shadowPlane,
      scorchDecal,
    });
  }

  const updateVisual = (state: VehicleState) => {
    const rig = rigs.get(state.def.id);
    if (!rig) return;

    rig.group.position.set(state.x, state.y, state.z);

    if (state.def.kind === 'helicopter' || state.def.kind === 'fighter') {
      rig.group.rotation.order = 'YXZ';
      rig.group.rotation.set(state.pitch, state.yaw, state.roll);
      if (rig.mainRotor) {
        rig.mainRotor.rotation.y = state.rotorAngle;
      }
      if (rig.tailRotor) {
        rig.tailRotor.rotation.x = state.rotorAngle * 2.4;
      }
      const terrainY = getTerrainHeight(state.x, state.z);
      const aboveGround = Math.max(0, state.y - terrainY);
      rig.shadowPlane.visible = aboveGround < 3.5 || state.def.overrideY !== undefined;
    } else {
      const terrainY = getTerrainHeight(state.x, state.z);
      if (Math.abs(state.y - terrainY) < 0.75) {
        const n = getTerrainNormal(state.x, state.z);
        _up.set(0, 1, 0);
        _normal.set(n.x, n.y, n.z);
        _qTilt.setFromUnitVectors(_up, _normal);
      } else {
        _qTilt.identity();
      }
      _qYaw.setFromAxisAngle(_up, state.yaw);
      _eulerLocal.set(state.pitch, 0, state.roll, 'YXZ');
      _qLocal.setFromEuler(_eulerLocal);
      rig.group.quaternion.copy(_qTilt).multiply(_qYaw).multiply(_qLocal);

      if (rig.frontForkPivot) {
        rig.frontForkPivot.rotation.y = state.steerAngle * 0.72;
      }
      for (let i = 0; i < rig.wheels.length; i++) {
        rig.wheels[i].rotation.x = state.wheelSpin;
      }
    }
  };

  const shatterAllGlass = (id: string): THREE.Vector3[] => {
    const rig = rigs.get(id);
    if (!rig) return [];
    const positions: THREE.Vector3[] = [];
    for (const pane of rig.glassPanes) {
      if (!pane.userData.shattered) {
        pane.userData.shattered = true;
        pane.visible = false;
        const jagged = pane.userData.jaggedGroup as THREE.Group | undefined;
        if (jagged) jagged.visible = true;
        const wp = new THREE.Vector3();
        pane.getWorldPosition(wp);
        positions.push(wp);
      }
    }
    return positions;
  };

  const setDestroyed = (id: string, destroyed: boolean) => {
    const rig = rigs.get(id);
    if (!rig) return;

    rig.scorchDecal.visible = destroyed;

    if (destroyed) {
      // Slump chassis slightly onto popped tires / bent landing skids
      rig.wreckPivot.position.y = rig.kind === 'helicopter' || rig.kind === 'fighter' ? -0.14 : -0.12;
      rig.wreckPivot.rotation.set(0.035, 0, -0.075);
      if (rig.mainRotor) {
        rig.mainRotor.rotation.z = 0.14;
      }
      shatterAllGlass(id);
    } else {
      rig.wreckPivot.position.set(0, 0, 0);
      rig.wreckPivot.rotation.set(0, 0, 0);
      if (rig.mainRotor) {
        rig.mainRotor.rotation.z = 0;
      }
      for (const pane of rig.glassPanes) {
        pane.userData.shattered = false;
        pane.visible = true;
        const jagged = pane.userData.jaggedGroup as THREE.Group | undefined;
        if (jagged) jagged.visible = false;
      }
    }

    const wheelSet = new Set<THREE.Object3D>();
    for (const w of rig.wheels) {
      w.traverse((obj) => wheelSet.add(obj));
    }

    rig.wreckPivot.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.userData?.isShatterableGlass || mesh.userData?.isShardChild) return;
      if (destroyed) {
        if (!mesh.userData.originalMaterial) {
          mesh.userData.originalMaterial = mesh.material;
        }
        mesh.material = wheelSet.has(mesh) ? tireCharredMat : charredMat;
      } else if (mesh.userData.originalMaterial) {
        mesh.material = mesh.userData.originalMaterial;
      }
    });
  };

  return { root, rigs, updateVisual, setDestroyed, shatterAllGlass };
}

/** Backwards-compatible wrapper for callers expecting only the THREE.Group. */
export function buildParkedVehicles(
  textures: ProceduralTextures,
  vehicles: VehicleDef[] = VEHICLES,
): THREE.Group {
  return buildVehicles(textures, vehicles).root;
}

// ============================================================================
// 1. SLEEK AERODYNAMIC SPORTS COUPE (2 Seats + Breakable Windows)
// ============================================================================
function buildRoundedSportsCar(
  staticGroup: THREE.Group,
  dynamicRoot: THREE.Group,
  wheels: THREE.Object3D[],
  glassPanes: THREE.Mesh[],
  body: THREE.Material,
  trim: THREE.Material,
  seatMat: THREE.Material,
  glass: THREE.Material,
  brokenGlass: THREE.Material,
  head: THREE.Material,
  tail: THREE.Material,
  chrome: THREE.Material,
  dashGlowMat: THREE.Material,
  addWheel: WheelFn,
): [SeatPose, SeatPose] {
  const lowerBody = createRoundedProfileMesh(
    [
      [-2.15, 0.34],
      [2.12, 0.32],
      [2.26, 0.56],
      [1.82, 0.82],
      [0.85, 0.94],
      [-0.95, 0.96],
      [-1.98, 0.9],
      [-2.24, 0.66],
    ],
    2.02,
    body,
    0.16,
    0.12,
    5,
  );
  staticGroup.add(lowerBody);

  // Twin visible racing bucket seats, steering wheel & glowing gauge cluster
  addBucketSeat(staticGroup, -0.36, 0.38, -0.16, seatMat, true, trim, dashGlowMat);
  addBucketSeat(staticGroup, 0.36, 0.38, -0.16, seatMat, false);

  // Front aerodynamic intake grille + splitter
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.22, 0.08), trim);
  grille.position.set(0, 0.5, 2.26);
  staticGroup.add(grille);

  // Sleek greenhouse roof panel + A/B/C pillars
  const cabinRoof = createRoundedProfileMesh(
    [
      [-0.98, 1.5],
      [0.46, 1.5],
      [0.26, 1.64],
      [-0.66, 1.64],
    ],
    1.54,
    body,
    0.1,
    0.08,
    4,
  );
  staticGroup.add(cabinRoof);

  for (const sx of [-0.72, 0.72]) {
    const aPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.72, 6), trim);
    aPillar.position.set(sx, 1.24, 0.68);
    aPillar.rotation.x = -0.82;
    const cPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.76, 6), trim);
    cPillar.position.set(sx, 1.24, -1.04);
    cPillar.rotation.x = 0.88;
    staticGroup.add(aPillar, cPillar);
  }

  // Individually shatterable front windshield, rear window & side door glass
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.46, 0.72, 0.04),
    x: 0,
    y: 1.25,
    z: 0.68,
    rx: -0.82,
    width: 1.42,
    height: 0.66,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.42, 0.76, 0.04),
    x: 0,
    y: 1.25,
    z: -1.04,
    rx: 0.88,
    width: 1.38,
    height: 0.7,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });
  for (const sx of [-0.78, 0.78]) {
    addShatterableVehicleGlass(staticGroup, glassPanes, {
      geometry: new THREE.BoxGeometry(1.2, 0.52, 0.04),
      x: sx,
      y: 1.25,
      z: -0.18,
      ry: Math.PI / 2,
      width: 1.16,
      height: 0.44,
      glassMat: glass,
      brokenGlassMat: brokenGlass,
    });
  }

  for (const sx of [-0.94, 0.94]) {
    addWheelArch(staticGroup, sx, 0.4, 1.36, 0.44, trim);
    addWheelArch(staticGroup, sx, 0.4, -1.32, 0.44, trim);
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), trim);
    stalk.position.set(sx * 0.95, 0.96, 0.52);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), body);
    mirror.scale.set(1.2, 0.72, 1.35);
    mirror.position.set(sx * 1.07, 0.99, 0.52);
    staticGroup.add(stalk, mirror);
  }

  addRoundedBar(staticGroup, 1.98, 0.09, 0, 0.34, 2.24, trim);
  addRoundedBar(staticGroup, 1.92, 0.1, 0, 0.36, -2.2, trim);

  const wing = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 1.72, 6, 10), trim);
  wing.rotation.z = Math.PI / 2;
  wing.scale.set(1, 1, 2.2);
  wing.position.set(0, 1.18, -2.02);
  wing.castShadow = true;
  staticGroup.add(wing);

  for (const sx of [-0.66, 0.66]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.22), trim);
    strut.position.set(sx, 1.02, -1.98);
    staticGroup.add(strut);

    const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.22, 10), chrome);
    exh.rotation.x = Math.PI / 2;
    exh.position.set(sx * 0.72, 0.34, -2.26);
    staticGroup.add(exh);

    const hl = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.28, 6, 10), head);
    hl.rotation.z = Math.PI / 2;
    hl.rotation.y = sx > 0 ? -0.22 : 0.22;
    hl.position.set(sx * 1.05, 0.68, 2.18);
    staticGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.34, 6, 10), tail);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(sx * 1.02, 0.72, -2.2);
    staticGroup.add(tl);
  }

  wheels.push(
    addWheel(dynamicRoot, -0.96, 0.38, 1.36, 0.94),
    addWheel(dynamicRoot, 0.96, 0.38, 1.36, 0.94),
    addWheel(dynamicRoot, -0.96, 0.38, -1.32, 0.94),
    addWheel(dynamicRoot, 0.96, 0.38, -1.32, 0.94),
  );

  addCarRealismDetails(staticGroup, {
    halfW: 1.0, frontZ: 2.24, rearZ: -2.22, doorZ: -0.1, doorTopY: 0.98,
    sillY: 0.36, dashY: 0.92, dashZ: 0.52, seatXs: [-0.36, 0.36],
    seatY: 0.38, seatZ: -0.16, trim, chrome, head, tail, dashGlow: dashGlowMat, seatMat,
  });
  return [
    { x: -0.36, y: 0.38, z: -0.16 },
    { x: 0.36, y: 0.38, z: -0.16 },
  ];
}

// ============================================================================
// 2. ROUNDED TROPICAL PICKUP TRUCK (2 Seats + Breakable Cab Windows)
// ============================================================================
function buildRoundedPickup(
  staticGroup: THREE.Group,
  dynamicRoot: THREE.Group,
  wheels: THREE.Object3D[],
  glassPanes: THREE.Mesh[],
  body: THREE.Material,
  trim: THREE.Material,
  seatMat: THREE.Material,
  glass: THREE.Material,
  brokenGlass: THREE.Material,
  head: THREE.Material,
  tail: THREE.Material,
  chrome: THREE.Material,
  crateMat: THREE.Material,
  dashGlowMat: THREE.Material,
  addWheel: WheelFn,
): [SeatPose, SeatPose] {
  const hull = createRoundedProfileMesh(
    [
      [-2.32, 0.44],
      [2.28, 0.44],
      [2.38, 0.82],
      [2.12, 1.12],
      [1.15, 1.18],
      [-2.28, 1.16],
      [-2.36, 0.75],
    ],
    2.04,
    body,
    0.15,
    0.11,
    4,
  );
  staticGroup.add(hull);

  addBucketSeat(staticGroup, -0.44, 0.72, 0.25, seatMat, true, trim, dashGlowMat);
  addBucketSeat(staticGroup, 0.44, 0.72, 0.25, seatMat, false);

  // Slatted front chrome/dark grille
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.34, 0.08), trim);
  grille.position.set(0, 0.86, 2.38);
  staticGroup.add(grille);

  const cabRoof = createRoundedProfileMesh(
    [
      [-0.45, 1.76],
      [0.86, 1.76],
      [0.78, 1.94],
      [-0.36, 1.94],
    ],
    1.84,
    body,
    0.09,
    0.07,
    3,
  );
  staticGroup.add(cabRoof);

  for (const sx of [-0.84, 0.84]) {
    const ap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.72, 6), body);
    ap.position.set(sx, 1.48, 0.98);
    ap.rotation.x = -0.42;
    const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.68, 6), body);
    bp.position.set(sx, 1.48, -0.35);
    staticGroup.add(ap, bp);
  }

  // Individual shatterable windshield, rear cab glass, and side door windows
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.62, 0.68, 0.04),
    x: 0,
    y: 1.5,
    z: 0.98,
    rx: -0.42,
    width: 1.62,
    height: 0.68,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.56, 0.54, 0.04),
    x: 0,
    y: 1.5,
    z: -0.36,
    width: 1.56,
    height: 0.54,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });
  for (const sx of [-0.86, 0.86]) {
    addShatterableVehicleGlass(staticGroup, glassPanes, {
      geometry: new THREE.BoxGeometry(1.02, 0.52, 0.04),
      x: sx,
      y: 1.5,
      z: 0.25,
      ry: Math.PI / 2,
      width: 1.02,
      height: 0.52,
      glassMat: glass,
      brokenGlassMat: brokenGlass,
    });
  }

  // v59 pickup estilo Saveiro: caçamba aberta com 2 assentos atrás
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 1.62), trim);
  bedFloor.position.set(0, 0.8, -1.42);
  staticGroup.add(bedFloor);
  addBucketSeat(staticGroup, -0.45, 0.92, -1.55, seatMat, false);
  addBucketSeat(staticGroup, 0.45, 0.92, -1.55, seatMat, false);

  const barArch = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.055, 8, 16, Math.PI), chrome);
  barArch.position.set(0, 1.18, -0.62);
  staticGroup.add(barArch);

  addRoundedBar(staticGroup, 2.12, 0.13, 0, 0.54, 2.42, chrome);
  addRoundedBar(staticGroup, 2.12, 0.12, 0, 0.54, -2.4, chrome);
  addRoundedBar(staticGroup, 1.24, 0.14, 0, 0.92, 2.34, chrome);

  for (const sx of [-0.98, 0.98]) {
    addWheelArch(staticGroup, sx, 0.44, 1.48, 0.48, trim);
    addWheelArch(staticGroup, sx, 0.44, -1.46, 0.48, trim);
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.04), trim);
    stalk.position.set(sx * 0.96, 1.35, 0.85);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), trim);
    mirror.scale.set(1.1, 0.9, 1.3);
    mirror.position.set(sx * 1.07, 1.38, 0.85);
    staticGroup.add(stalk, mirror);
  }

  for (const sx of [-0.74, 0.74]) {
    const hl = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.22, 6, 10), head);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(sx, 0.92, 2.38);
    staticGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 6, 10), tail);
    tl.position.set(sx * 1.06, 0.94, -2.36);
    staticGroup.add(tl);
  }

  wheels.push(
    addWheel(dynamicRoot, -1.02, 0.43, 1.48, 1.06),
    addWheel(dynamicRoot, 1.02, 0.43, 1.48, 1.06),
    addWheel(dynamicRoot, -1.02, 0.43, -1.46, 1.06),
    addWheel(dynamicRoot, 1.02, 0.43, -1.46, 1.06),
  );

  addCarRealismDetails(staticGroup, {
    halfW: 1.02, frontZ: 2.36, rearZ: -2.34, doorZ: 0.25, doorTopY: 1.18,
    sillY: 0.48, dashY: 1.14, dashZ: 0.86, seatXs: [-0.44, 0.44],
    seatY: 0.72, seatZ: 0.25, trim, chrome, head, tail, dashGlow: dashGlowMat, seatMat,
  });
  return [
    { x: -0.44, y: 0.72, z: 0.25 },
    { x: 0.44, y: 0.72, z: 0.25 },
  ];
}

// ============================================================================
// 3. SCULPTED OFF-ROAD MILITARY JEEP (2 Open-Cabin Seats + Breakable Windshield)
// ============================================================================
function buildRoundedJeep(
  staticGroup: THREE.Group,
  dynamicRoot: THREE.Group,
  wheels: THREE.Object3D[],
  glassPanes: THREE.Mesh[],
  body: THREE.Material,
  trim: THREE.Material,
  seatMat: THREE.Material,
  glass: THREE.Material,
  brokenGlass: THREE.Material,
  head: THREE.Material,
  tail: THREE.Material,
  chrome: THREE.Material,
  tarpMat: THREE.Material,
  dashGlowMat: THREE.Material,
  addWheel: WheelFn,
): [SeatPose, SeatPose] {
  const bodyMesh = createRoundedProfileMesh(
    [
      [-1.98, 0.46],
      [1.96, 0.46],
      [2.08, 0.94],
      [1.88, 1.32],
      [0.52, 1.36],
      [0.45, 1.15],
      [-1.92, 1.16],
      [-2.04, 0.78],
    ],
    1.98,
    body,
    0.14,
    0.1,
    4,
  );
  staticGroup.add(bodyMesh);

  addBucketSeat(staticGroup, -0.44, 0.78, -0.25, seatMat, true, trim, dashGlowMat);
  addBucketSeat(staticGroup, 0.44, 0.78, -0.25, seatMat, false);

  // Classic 7-slot off-road grille
  for (let g = -3; g <= 3; g++) {
    const slot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.06), trim);
    slot.position.set(g * 0.14, 1.03, 2.08);
    staticGroup.add(slot);
  }

  const wsFrame = createRoundedProfileMesh(
    [
      [0.24, 1.24],
      [0.56, 1.24],
      [0.34, 1.92],
      [0.14, 1.92],
    ],
    1.84,
    body,
    0.06,
    0.05,
    3,
  );
  staticGroup.add(wsFrame);

  // Shatterable Jeep front windshield
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.56, 0.56, 0.05),
    x: 0,
    y: 1.58,
    z: 0.36,
    rx: -0.26,
    width: 1.56,
    height: 0.56,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });

  // v59: banco traseiro do exército (4 lugares) + vidro lateral/
  // traseiro quebrável (todos os carros com vidro)
  addBucketSeat(staticGroup, -0.44, 0.78, -1.4, seatMat, false);
  addBucketSeat(staticGroup, 0.44, 0.78, -1.4, seatMat, false);
  for (const sx of [-0.9, 0.9]) {
    addShatterableVehicleGlass(staticGroup, glassPanes, {
      geometry: new THREE.BoxGeometry(0.05, 0.52, 1.9),
      x: sx, y: 1.58, z: -0.72, width: 1.9, height: 0.52,
      glassMat: glass, brokenGlassMat: brokenGlass,
    });
  }
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.56, 0.52, 0.05),
    x: 0, y: 1.58, z: -1.7, width: 1.56, height: 0.52,
    glassMat: glass, brokenGlassMat: brokenGlass,
  });

  const canopy = createRoundedProfileMesh(
    [
      [-1.85, 1.88],
      [0.34, 1.88],
      [0.24, 2.06],
      [-1.72, 2.06],
    ],
    1.84,
    tarpMat,
    0.12,
    0.08,
    4,
  );
  staticGroup.add(canopy);

  for (const sx of [-0.82, 0.82]) {
    const rearPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 10), trim);
    rearPost.position.set(sx, 1.5, -1.68);
    staticGroup.add(rearPost);
    const midPost = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 10), trim);
    midPost.position.set(sx, 1.5, -0.55);
    staticGroup.add(midPost);
  }

  addRoundedBar(staticGroup, 2.08, 0.12, 0, 0.62, 2.12, trim);
  addRoundedBar(staticGroup, 1.4, 0.07, 0, 1.08, 2.18, trim);
  addRoundedBar(staticGroup, 1.18, 0.16, 0, 1.02, 2.04, chrome);

  for (const sx of [-0.98, 0.98]) {
    addWheelArch(staticGroup, sx, 0.46, 1.3, 0.5, trim);
    addWheelArch(staticGroup, sx, 0.46, -1.3, 0.5, trim);
  }

  for (const sx of [-0.74, 0.74]) {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.035, 8, 16), chrome);
    bezel.position.set(sx, 1.04, 2.08);
    staticGroup.add(bezel);
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), head);
    hl.scale.set(1, 1, 0.45);
    hl.position.set(sx, 1.04, 2.08);
    staticGroup.add(hl);

    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.14, 6, 8), tail);
    tl.position.set(sx * 1.06, 0.96, -2.04);
    staticGroup.add(tl);
  }

  const spare = new THREE.Group();
  addWheel(spare, 0, 0, 0, 0.92);
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 1.05, -2.14);
  staticGroup.add(spare);

  wheels.push(
    addWheel(dynamicRoot, -1.02, 0.44, 1.3, 1.1),
    addWheel(dynamicRoot, 1.02, 0.44, 1.3, 1.1),
    addWheel(dynamicRoot, -1.02, 0.44, -1.3, 1.1),
    addWheel(dynamicRoot, 1.02, 0.44, -1.3, 1.1),
  );

  addCarRealismDetails(staticGroup, {
    halfW: 0.99, frontZ: 2.06, rearZ: -2.02, doorZ: -0.25, doorTopY: 1.18,
    sillY: 0.5, dashY: 1.18, dashZ: 0.34, seatXs: [-0.44, 0.44],
    seatY: 0.78, seatZ: -0.25, trim, chrome, head, tail, dashGlow: dashGlowMat, seatMat,
  });
  return [
    { x: -0.44, y: 0.78, z: -0.25 },
    { x: 0.44, y: 0.78, z: -0.25 },
  ];
}

// ============================================================================
// 4. CURVY TUK-TUK (2 Seats: Front Driver + Rear Passenger + Breakable Windshield)
// ============================================================================
function buildRoundedTukTuk(
  staticGroup: THREE.Group,
  dynamicRoot: THREE.Group,
  wheels: THREE.Object3D[],
  glassPanes: THREE.Mesh[],
  body: THREE.Material,
  trim: THREE.Material,
  seatMat: THREE.Material,
  glass: THREE.Material,
  brokenGlass: THREE.Material,
  head: THREE.Material,
  tail: THREE.Material,
  chrome: THREE.Material,
  dashGlowMat: THREE.Material,
  addWheel: WheelFn,
): [SeatPose, SeatPose] {
  const hull = createRoundedProfileMesh(
    [
      [-1.32, 0.36],
      [1.18, 0.36],
      [1.42, 0.72],
      [1.26, 1.38],
      [0.88, 1.62],
      [0.72, 1.02],
      [-1.24, 1.02],
      [-1.38, 0.68],
    ],
    1.48,
    body,
    0.16,
    0.11,
    4,
  );
  staticGroup.add(hull);

  addBucketSeat(staticGroup, 0, 0.66, 0.16, seatMat, true, trim, dashGlowMat);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.14, 0.46), seatMat);
  bench.position.set(0, 0.72, -0.68);
  const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.48, 0.12), seatMat);
  benchBack.position.set(0, 0.98, -0.92);
  staticGroup.add(bench, benchBack);

  const roof = createRoundedProfileMesh(
    [
      [-1.34, 1.76],
      [1.04, 1.76],
      [0.78, 2.0],
      [-1.12, 2.0],
    ],
    1.52,
    trim,
    0.15,
    0.09,
    4,
  );
  staticGroup.add(roof);

  // Shatterable curved front windshield
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.CylinderGeometry(0.68, 0.72, 0.52, 14, 1, true, -0.75, 1.5),
    x: 0,
    y: 1.48,
    z: 0.62,
    width: 1.18,
    height: 0.5,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });

  // v59: vidro lateral/traseiro do tuktuk
  for (const sx of [-0.74, 0.74]) {
    addShatterableVehicleGlass(staticGroup, glassPanes, {
      geometry: new THREE.BoxGeometry(0.04, 0.5, 1.5),
      x: sx, y: 1.48, z: -0.35, width: 1.5, height: 0.5,
      glassMat: glass, brokenGlassMat: brokenGlass,
    });
  }
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.3, 0.5, 0.04),
    x: 0, y: 1.48, z: -1.14, width: 1.3, height: 0.5,
    glassMat: glass, brokenGlassMat: brokenGlass,
  });
  for (const sx of [-0.66, 0.66]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.88, 8), chrome);
    post.position.set(sx, 1.38, -1.16);
    staticGroup.add(post);
  }

  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), head);
  hl.scale.set(1, 1, 0.55);
  hl.position.set(0, 0.86, 1.42);
  staticGroup.add(hl);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.03, 8, 14), chrome);
  bezel.position.set(0, 0.86, 1.42);
  staticGroup.add(bezel);

  addRoundedBar(staticGroup, 0.88, 0.06, 0, 0.74, -1.38, tail);
  addRoundedBar(staticGroup, 1.52, 0.08, 0, 0.42, -1.36, chrome);

  wheels.push(
    addWheel(dynamicRoot, 0, 0.34, 1.06, 0.84),
    addWheel(dynamicRoot, -0.76, 0.34, -0.92, 0.84),
    addWheel(dynamicRoot, 0.76, 0.34, -0.92, 0.84),
  );

  addCarRealismDetails(staticGroup, {
    halfW: 0.74, frontZ: 1.4, rearZ: -1.36, doorZ: -0.3, doorTopY: 1.04,
    sillY: 0.4, dashY: 1.06, dashZ: 0.66, seatXs: [0],
    seatY: 0.66, seatZ: 0.16, trim, chrome, head, tail, dashGlow: dashGlowMat, seatMat,
  });
  return [
    { x: 0, y: 0.66, z: 0.16 },
    { x: 0.18, y: 0.72, z: -0.68 },
  ];
}

// ============================================================================
// 5. HEAVY CARGO TRUCK (2 Cab Seats + Breakable Cab Windows)
// ============================================================================
function buildRoundedCargoTruck(
  staticGroup: THREE.Group,
  dynamicRoot: THREE.Group,
  wheels: THREE.Object3D[],
  glassPanes: THREE.Mesh[],
  body: THREE.Material,
  trim: THREE.Material,
  seatMat: THREE.Material,
  glass: THREE.Material,
  brokenGlass: THREE.Material,
  head: THREE.Material,
  tail: THREE.Material,
  chrome: THREE.Material,
  tarpMat: THREE.Material,
  dashGlowMat: THREE.Material,
  addWheel: WheelFn,
): [SeatPose, SeatPose] {
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.38, 6.0), trim);
  frame.position.set(0, 0.74, 0);
  frame.castShadow = true;
  staticGroup.add(frame);

  addBucketSeat(staticGroup, -0.56, 1.36, 1.82, seatMat, true, trim, dashGlowMat);
  addBucketSeat(staticGroup, 0.56, 1.36, 1.82, seatMat, false);

  const cabLower = createRoundedProfileMesh(
    [
      [0.98, 0.88],
      [2.88, 0.88],
      [3.04, 1.38],
      [2.94, 1.72],
      [0.98, 1.72],
    ],
    2.38,
    body,
    0.14,
    0.1,
    4,
  );
  staticGroup.add(cabLower);

  const cabRoof = createRoundedProfileMesh(
    [
      [1.06, 2.34],
      [2.82, 2.34],
      [2.48, 2.68],
      [1.12, 2.68],
    ],
    2.32,
    body,
    0.12,
    0.09,
    4,
  );
  staticGroup.add(cabRoof);

  for (const sx of [-1.06, 1.06]) {
    const fPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.76, 6), body);
    fPost.position.set(sx, 2.02, 2.8);
    fPost.rotation.x = -0.18;
    const rPost = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.76, 6), body);
    rPost.position.set(sx, 2.02, 1.15);
    staticGroup.add(fPost, rPost);
  }

  // Shatterable truck windshield + side cab windows
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(2.04, 0.64, 0.05),
    x: 0,
    y: 2.04,
    z: 2.82,
    rx: -0.18,
    width: 2.04,
    height: 0.64,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });
  for (const sx of [-1.08, 1.08]) {
    addShatterableVehicleGlass(staticGroup, glassPanes, {
      geometry: new THREE.BoxGeometry(1.42, 0.56, 0.04),
      x: sx,
      y: 2.03,
      z: 1.98,
      ry: Math.PI / 2,
      width: 1.42,
      height: 0.56,
      glassMat: glass,
      brokenGlassMat: brokenGlass,
    });
  }

  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.BoxGeometry(1.9, 0.56, 0.04),
    x: 0, y: 2.03, z: 1.12, width: 1.9, height: 0.56,
    glassMat: glass, brokenGlassMat: brokenGlass,
  });
  const bed = createRoundedProfileMesh(
    [
      [-3.05, 0.92],
      [0.82, 0.92],
      [0.82, 1.65],
      [-3.05, 1.65],
    ],
    2.44,
    trim,
    0.08,
    0.06,
    3,
  );
  staticGroup.add(bed);

  const tarpShape = new THREE.Shape();
  tarpShape.moveTo(-1.22, 0);
  tarpShape.lineTo(-1.22, 0.72);
  tarpShape.quadraticCurveTo(-1.18, 1.48, 0, 1.54);
  tarpShape.quadraticCurveTo(1.18, 1.48, 1.22, 0.72);
  tarpShape.lineTo(1.22, 0);
  tarpShape.closePath();
  const tarpGeo = new THREE.ExtrudeGeometry(tarpShape, {
    depth: 3.74,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 12,
  });
  tarpGeo.translate(0, 1.52, -2.98);
  const tarpMesh = new THREE.Mesh(tarpGeo, tarpMat);
  tarpMesh.castShadow = true;
  tarpMesh.receiveShadow = true;
  staticGroup.add(tarpMesh);

  for (const sx of [-1.18, 1.18]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.2, 12), chrome);
    tank.rotation.x = Math.PI / 2;
    tank.position.set(sx, 0.72, 0.45);
    staticGroup.add(tank);
  }
  addRoundedBar(staticGroup, 2.46, 0.15, 0, 0.88, 3.08, trim);
  addRoundedBar(staticGroup, 1.56, 0.22, 0, 1.28, 3.0, chrome);

  for (const sx of [-0.92, 0.92]) {
    const hl = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 6, 8), head);
    hl.rotation.z = Math.PI / 2;
    hl.position.set(sx, 1.18, 3.04);
    staticGroup.add(hl);
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.2, 6, 8), tail);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(sx, 0.94, -3.12);
    staticGroup.add(tl);
  }

  wheels.push(
    addWheel(dynamicRoot, -1.24, 0.52, 2.02, 1.3),
    addWheel(dynamicRoot, 1.24, 0.52, 2.02, 1.3),
    addWheel(dynamicRoot, -1.24, 0.52, -0.75, 1.3),
    addWheel(dynamicRoot, 1.24, 0.52, -0.75, 1.3),
    addWheel(dynamicRoot, -1.24, 0.52, -2.18, 1.3),
    addWheel(dynamicRoot, 1.24, 0.52, -2.18, 1.3),
  );

  addCarRealismDetails(staticGroup, {
    halfW: 1.19, frontZ: 3.02, rearZ: -3.1, doorZ: 1.95, doorTopY: 1.74,
    sillY: 0.92, dashY: 1.72, dashZ: 2.5, seatXs: [-0.56, 0.56],
    seatY: 1.36, seatZ: 1.82, trim, chrome, head, tail, dashGlow: dashGlowMat, seatMat,
  });
  return [
    { x: -0.56, y: 1.36, z: 1.82 },
    { x: 0.56, y: 1.36, z: 1.82 },
  ];
}

// ============================================================================
// 6. SPORT/SCRAMBLER MOTORCYCLE (2 Tandem Seats + Steerable Front Fork)
// ============================================================================
function buildRoundedMoto(
  staticGroup: THREE.Group,
  dynamicRoot: THREE.Group,
  wheels: THREE.Object3D[],
  body: THREE.Material,
  trim: THREE.Material,
  seatMat: THREE.Material,
  head: THREE.Material,
  tail: THREE.Material,
  chrome: THREE.Material,
  addWheel: WheelFn,
): { seats: [SeatPose, SeatPose]; frontForkPivot: THREE.Group } {
  const tankAndTail = createRoundedProfileMesh(
    [
      [-1.08, 0.86],
      [-0.45, 0.82],
      [-0.1, 0.72],
      [0.36, 0.98],
      [0.64, 0.92],
      [0.48, 0.54],
      [-0.55, 0.54],
      [-0.96, 0.72],
    ],
    0.44,
    body,
    0.09,
    0.07,
    4,
  );
  staticGroup.add(tankAndTail);

  const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.38, 10), trim);
  engine.rotation.z = Math.PI / 2;
  engine.position.set(0, 0.45, 0.1);
  engine.castShadow = true;
  staticGroup.add(engine);

  for (const sx of [-0.22, 0.22]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.065, 0.88, 10), chrome);
    pipe.rotation.x = Math.PI / 2 - 0.14;
    pipe.position.set(sx, 0.42, -0.45);
    staticGroup.add(pipe);
  }

  const swingarm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.78), trim);
  swingarm.position.set(0, 0.36, -0.48);
  staticGroup.add(swingarm);

  const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.14, 5, 8), tail);
  tl.rotation.z = Math.PI / 2;
  tl.position.set(0, 0.86, -1.1);
  staticGroup.add(tl);

  const frontSaddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.3, 6, 10), seatMat);
  frontSaddle.rotation.x = Math.PI / 2;
  frontSaddle.scale.set(1.25, 1, 0.6);
  frontSaddle.position.set(0, 0.76, -0.14);

  const rearSaddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.32, 6, 10), seatMat);
  rearSaddle.rotation.x = Math.PI / 2;
  rearSaddle.scale.set(1.15, 1, 0.65);
  rearSaddle.position.set(0, 0.84, -0.58);
  staticGroup.add(frontSaddle, rearSaddle);

  const grabRail = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.024, 6, 12, Math.PI), chrome);
  grabRail.rotation.x = Math.PI / 2;
  grabRail.rotation.z = Math.PI;
  grabRail.position.set(0, 0.86, -0.84);
  staticGroup.add(grabRail);

  const frontForkPivot = new THREE.Group();
  frontForkPivot.position.set(0, 0.74, 0.56);
  dynamicRoot.add(frontForkPivot);

  const forkTilt = new THREE.Group();
  forkTilt.rotation.x = -0.34;
  frontForkPivot.add(forkTilt);

  for (const sx of [-0.14, 0.14]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.84, 8), chrome);
    tube.position.set(sx, -0.16, 0);
    tube.castShadow = true;
    forkTilt.add(tube);
  }

  addRoundedBar(forkTilt, 0.74, 0.024, 0, 0.32, 0.0, trim);
  for (const sx of [-0.34, 0.34]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.14, 8), seatMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx, 0.32, 0);
    const mirror = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), trim);
    mirror.scale.set(1.2, 0.7, 0.5);
    mirror.position.set(sx * 0.9, 0.44, 0.04);
    forkTilt.add(grip, mirror);
  }

  const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), body);
  cowl.scale.set(1.05, 1.0, 1.3);
  cowl.position.set(0, 0.18, 0.14);
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), head);
  hl.scale.set(1, 0.9, 0.4);
  hl.position.set(0, 0.18, 0.25);
  forkTilt.add(cowl, hl);

  const fender = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.06, 6, 12, Math.PI * 0.65), body);
  fender.rotation.y = Math.PI / 2;
  fender.rotation.x = 0.4;
  fender.position.set(0, -0.42, 0.16);
  forkTilt.add(fender);

  const frontWheel = addWheel(frontForkPivot, 0, -0.41, 0.18, 0.82);
  const rearWheel = addWheel(dynamicRoot, 0, 0.34, -0.78, 0.86);
  wheels.push(frontWheel, rearWheel);

  return {
    seats: [
      { x: 0, y: 0.76, z: -0.14 },
      { x: 0, y: 0.84, z: -0.58 },
    ],
    frontForkPivot,
  };
}

// ============================================================================
// 7. REALISTIC AERODYNAMIC TACTICAL HELICOPTER (Rounded Lathe Teardrop Hull,
//    Wrap-Around Bubble Canopy, Twin Turbine Cowlings, Fenestron Shrouded Tail)
// ============================================================================
function buildTacticalHelicopter(
  staticGroup: THREE.Group,
  dynamicRoot: THREE.Group,
  glassPanes: THREE.Mesh[],
  body: THREE.Material,
  trim: THREE.Material,
  seatMat: THREE.Material,
  glass: THREE.Material,
  brokenGlass: THREE.Material,
  chrome: THREE.Material,
  rotorMat: THREE.Material,
  rotorTipMat: THREE.Material,
  accentMat: THREE.Material,
  headMat: THREE.Material,
  tailMat: THREE.Material,
  dashGlowMat: THREE.Material,
): { seats: [SeatPose, SeatPose]; mainRotor: THREE.Group; tailRotor: THREE.Group } {
  // 1. Sculpted Teardrop Fuselage Belly & Spine (LatheGeometry stretched smoothly!)
  const fuselageLathe = createHorizontalLatheMesh(
    [
      [0.01, -2.3],
      [0.34, -2.05],
      [0.68, -1.4],
      [0.88, -0.5],
      [0.92, 0.55],
      [0.82, 1.55],
      [0.56, 2.25],
      [0.24, 2.68],
      [0.01, 2.82],
    ],
    body,
    28,
  );
  // Flatten lower hull belly and widen across X so cabin sits sleek & organic
  fuselageLathe.position.set(0, 1.12, 0.05);
  fuselageLathe.scale.set(1.06, 0.68, 1.0);
  staticGroup.add(fuselageLathe);

  // Smoothly rounded Cabin Belly Floor & Rear Bulkhead fairing
  const cabinRoofPod = createHorizontalLatheMesh(
    [
      [0.01, -2.1],
      [0.42, -1.8],
      [0.72, -0.9],
      [0.76, 0.15],
      [0.58, 0.82],
      [0.22, 1.08],
      [0.01, 1.16],
    ],
    body,
    24,
  );
  cabinRoofPod.position.set(0, 1.94, -0.2);
  cabinRoofPod.scale.set(1.04, 0.72, 1.0);
  staticGroup.add(cabinRoofPod);

  // Sculpted High-Visibility Rescue Accent Bands curving along fuselage flanks
  for (const sx of [-0.96, 0.96]) {
    const stripe = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 2.2, 6, 10), accentMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.scale.set(0.35, 1, 1.6);
    stripe.position.set(sx, 0.96, 0.05);
    staticGroup.add(stripe);
  }

  // 2. Detailed Cockpit Interior (Dual Bucket Seats, Cyclic Sticks, Avionics Console)
  addBucketSeat(staticGroup, -0.44, 0.88, 0.98, seatMat, false);
  addBucketSeat(staticGroup, 0.44, 0.88, 0.98, seatMat, false);

  const dashHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.98, 14, 1, false, 0, Math.PI), trim);
  dashHousing.rotation.z = Math.PI / 2;
  dashHousing.position.set(0, 1.08, 1.72);
  const mfdPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.06), dashGlowMat);
  mfdPanel.position.set(0, 1.24, 1.68);
  mfdPanel.rotation.x = -0.35;
  const cyclicL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.48, 8), chrome);
  cyclicL.position.set(-0.44, 1.06, 1.32);
  cyclicL.rotation.x = -0.22;
  staticGroup.add(dashHousing, mfdPanel, cyclicL);

  // 3. Panoramic Rounded Bubble Canopy (Separately Shatterable Curved Windshields & Side Glass!)
  addShatterableVehicleGlass(staticGroup, glassPanes, {
    geometry: new THREE.SphereGeometry(0.96, 22, 14, -Math.PI * 0.42, Math.PI * 0.84, 0.18, Math.PI * 0.46),
    x: 0,
    y: 1.48,
    z: 1.28,
    rx: 0.25,
    width: 1.56,
    height: 0.92,
    glassMat: glass,
    brokenGlassMat: brokenGlass,
  });

  // Left & Right cockpit door observation glass panes (shatterable)
  for (const sx of [-0.88, 0.88]) {
    addShatterableVehicleGlass(staticGroup, glassPanes, {
      geometry: new THREE.BoxGeometry(1.18, 0.68, 0.04),
      x: sx,
      y: 1.52,
      z: 0.82,
      ry: Math.PI / 2,
      rz: sx < 0 ? 0.12 : -0.12,
      width: 1.18,
      height: 0.68,
      glassMat: glass,
      brokenGlassMat: brokenGlass,
    });
  }

  // Slender Curved Cockpit Mullion Ribs
  const centerBow = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.036, 8, 18, Math.PI * 0.56), trim);
  centerBow.rotation.y = Math.PI / 2;
  centerBow.rotation.z = 0.28;
  centerBow.position.set(0, 1.46, 1.28);
  staticGroup.add(centerBow);

  for (const sx of [-0.74, 0.74]) {
    const sideArch = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.046, 1.18, 8), trim);
    sideArch.position.set(sx, 1.58, 1.34);
    sideArch.rotation.x = -0.66;
    sideArch.rotation.z = sx > 0 ? 0.14 : -0.14;
    staticGroup.add(sideArch);
  }

  // 4. Twin Sculpted Turbine Engine Nacelles (Rounded Intakes + Chrome Exhaust Nozzles)
  for (const sx of [-0.46, 0.46]) {
    const pod = createHorizontalLatheMesh(
      [
        [0.17, -0.78],
        [0.27, -0.45],
        [0.3, 0.05],
        [0.28, 0.52],
        [0.21, 0.76],
      ],
      trim,
      16,
    );
    pod.position.set(sx, 2.24, -0.78);
    const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 16), chrome);
    intakeRing.position.set(sx, 2.24, -0.02);
    const intakeCore = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), seatMat);
    intakeCore.rotation.x = Math.PI / 2;
    intakeCore.position.set(sx, 2.24, -0.04);
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.42, 14), chrome);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(sx, 2.24, -1.66);
    exhaust.rotation.y = sx > 0 ? 0.12 : -0.12;
    staticGroup.add(pod, intakeRing, intakeCore, exhaust);
  }

  // 5. Smoothly Tapered Circular Tail Boom + Airfoil Stabilizers + Swept Fin w/ Fenestron Duct
  const tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.44, 3.85, 16), body);
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 1.56, -3.55);
  tailBoom.castShadow = true;
  staticGroup.add(tailBoom);

  const boomCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.68, 16), body);
  boomCollar.rotation.x = Math.PI / 2;
  boomCollar.position.set(0, 1.56, -1.88);
  staticGroup.add(boomCollar);

  // Airfoil Horizontal Stabilizers + Endplate Winglets
  const horizStab = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 2.15, 6, 12), accentMat);
  horizStab.rotation.z = Math.PI / 2;
  horizStab.scale.set(0.45, 1, 3.4);
  horizStab.position.set(0, 1.56, -4.35);
  horizStab.castShadow = true;
  staticGroup.add(horizStab);

  for (const sx of [-1.14, 1.14]) {
    const endplate = createRoundedProfileMesh(
      [
        [-4.64, 1.38],
        [-4.12, 1.38],
        [-4.22, 1.84],
        [-4.56, 1.84],
      ],
      0.08,
      body,
      0.02,
      0.02,
      2,
    );
    endplate.position.x = sx;
    staticGroup.add(endplate);
  }

  // Swept Vertical Tail Fin + Shrouded Fenestron Tail-Rotor Duct
  const tailFin = createRoundedProfileMesh(
    [
      [-5.25, 1.42],
      [-4.65, 1.42],
      [-5.28, 2.94],
      [-5.75, 2.86],
    ],
    0.18,
    body,
    0.05,
    0.04,
    4,
  );
  staticGroup.add(tailFin);

  const fenestronDuct = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.085, 12, 24), accentMat);
  fenestronDuct.rotation.y = Math.PI / 2;
  fenestronDuct.position.set(0, 2.24, -5.36);
  staticGroup.add(fenestronDuct);

  // Rear tail bumper skid
  const tailSkid = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.65, 8), chrome);
  tailSkid.position.set(0, 1.2, -5.05);
  tailSkid.rotation.x = 0.55;
  staticGroup.add(tailSkid);

  // 6. Tubular Landing Skids with Curved Upturned Toes & Boarding Steps
  for (const sx of [-1.06, 1.06]) {
    const skid = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 3.6, 8, 12), chrome);
    skid.rotation.x = Math.PI / 2;
    skid.position.set(sx, 0.09, 0.15);
    skid.castShadow = true;
    staticGroup.add(skid);

    const toeCurve = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 8, 12, Math.PI * 0.42), chrome);
    toeCurve.rotation.y = Math.PI / 2;
    toeCurve.rotation.x = -Math.PI * 0.5;
    toeCurve.position.set(sx, 0.41, 1.94);
    staticGroup.add(toeCurve);

    const stepBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 1.1), trim);
    stepBar.position.set(sx * 1.03, 0.34, 0.72);
    staticGroup.add(stepBar);

    for (const sz of [-0.95, 1.1]) {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.74, 8), trim);
      strut.position.set(sx * 0.84, 0.42, sz);
      strut.rotation.z = sx > 0 ? 0.52 : -0.52;
      staticGroup.add(strut);
    }
  }

  // Nose FLIR Thermal Camera Gimbal Turret + Searchlight + Tail Beacon Strobe
  const flirTurret = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), trim);
  flirTurret.position.set(0, 0.62, 2.38);
  const flirLens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 12), dashGlowMat);
  flirLens.rotation.x = Math.PI / 2;
  flirLens.position.set(0, 0.6, 2.55);
  const searchLight = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), headMat);
  searchLight.position.set(0.32, 0.72, 2.28);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), tailMat);
  strobe.position.set(0, 2.96, -5.54);
  staticGroup.add(flirTurret, flirLens, searchLight, strobe);

  // 7. Articulated 4-Blade Main Rotor Assembly (Swashplate + Domed Hub + Tapered Airfoil Blades)
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.48, 12), trim);
  mast.position.set(0, 2.46, -0.35);
  const swashplate = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 14), chrome);
  swashplate.position.set(0, 2.52, -0.35);
  staticGroup.add(mast, swashplate);

  const mainRotor = new THREE.Group();
  mainRotor.position.set(0, 2.72, -0.35);
  const rotorHubCap = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), trim);
  rotorHubCap.scale.set(1, 0.55, 1);
  mainRotor.add(rotorHubCap);

  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i / 4) * Math.PI * 2;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.45, 8), chrome);
    grip.rotation.x = Math.PI / 2;
    grip.position.set(0, 0, 0.32);

    const blade = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 3.3, 6, 10), rotorMat);
    blade.rotation.x = Math.PI / 2;
    blade.scale.set(2.2, 1, 0.3);
    blade.position.set(0, 0, 2.15);
    blade.castShadow = true;

    const tip = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.3, 6, 8), rotorTipMat);
    tip.rotation.x = Math.PI / 2;
    tip.scale.set(2.25, 1, 0.34);
    tip.position.set(0, 0, 3.85);
    arm.add(grip, blade, tip);
    mainRotor.add(arm);
  }
  dynamicRoot.add(mainRotor);

  // 8. Shrouded 4-Blade Fenestron Tail Rotor Assembly
  const tailRotor = new THREE.Group();
  tailRotor.position.set(0, 2.24, -5.36);
  const tHub = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), chrome);
  tHub.scale.set(1.2, 0.85, 0.85);
  tailRotor.add(tHub);
  for (let i = 0; i < 4; i++) {
    const tArm = new THREE.Group();
    tArm.rotation.x = (i / 4) * Math.PI * 2;
    const tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.1), rotorMat);
    tBlade.position.y = 0.25;
    const tTip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.11), rotorTipMat);
    tTip.position.y = 0.44;
    tArm.add(tBlade, tTip);
    tailRotor.add(tArm);
  }
  dynamicRoot.add(tailRotor);

  return {
    seats: [
      { x: -0.44, y: 0.88, z: 0.98 },
      { x: 0.44, y: 0.88, z: 0.98 },
    ],
    mainRotor,
    tailRotor,
  };
}
