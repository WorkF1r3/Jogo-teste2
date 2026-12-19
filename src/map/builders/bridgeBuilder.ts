import * as THREE from 'three';
import {
  BRIDGE_CONFIG,
  RENAN_BRIDGES,
  WATER_LEVEL,
  getBridgeDeckHeightAt,
} from '../terrain';
import type { ProceduralTextures } from '../textures';
import { mergeStaticGroupMeshes } from './meshOptimizer';

/**
 * Builds:
 * 1. Iconic 134m Red Steel Truss Bridge ("Ponte Sul") connecting Main Island to Ilha Sentosa
 * 2. Renan Village Central Island Coastal Bridges (East & North)
 * 3. Massive 148m Industrial Offshore Steel Bridge ("Ponte Oceânica") leading from Renan Island
 *    straight West out to the Offshore Oil Rig ("Plataforma de Petróleo")!
 */
export function buildBermudaBridge(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BermudaBridges';

  const { centerX, startZ, endZ, width, rampLength } = BRIDGE_CONFIG;
  const halfW = width * 0.5;
  const northStart = startZ - rampLength;
  const southEnd = endZ + rampLength;
  const totalLen = southEnd - northStart;

  const asphaltMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.asphaltRoadAlbedo,
    bumpMap: textures.asphaltBump,
    bumpScale: 0.13,
    roughness: 0.78,
    metalness: 0.05,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.concreteAlbedo,
    bumpMap: textures.concreteBump,
    bumpScale: 0.08,
    roughness: 0.88,
    metalness: 0.04,
  });

  const steelTrussMat = new THREE.MeshStandardMaterial({
    color: 0x943528,
    roughness: 0.4,
    metalness: 0.68,
  });

  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2d353c,
    roughness: 0.46,
    metalness: 0.72,
  });

  const hazardYellowMat = new THREE.MeshStandardMaterial({
    color: 0xdfa224,
    roughness: 0.52,
    metalness: 0.2,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x966e46,
    map: textures.woodPlankAlbedo,
    roughness: 0.82,
    metalness: 0.05,
  });

  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    emissive: 0xffd27a,
    emissiveIntensity: 0.6,
    roughness: 0.25,
  });

  const beamBetween = (p1: THREE.Vector3, p2: THREE.Vector3, thickness: number, mat: THREE.Material) => {
    const len = p1.distanceTo(p2);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(thickness, thickness, len), mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.lookAt(p2);
    mesh.castShadow = true;
    return mesh;
  };

  // ============================================================================
  // 1. MAIN STEEL TRUSS BRIDGE (Ponte Sul -> Sentosa)
  // ============================================================================
  const mainBridgeGroup = new THREE.Group();
  mainBridgeGroup.name = 'PonteSul';
  group.add(mainBridgeGroup);

  const segCount = 46;
  const segLen = totalLen / segCount;

  for (let i = 0; i < segCount; i++) {
    const z1 = northStart + i * segLen;
    const z2 = z1 + segLen;
    const zm = (z1 + z2) * 0.5;
    const y1 = getBridgeDeckHeightAt(centerX, z1) ?? BRIDGE_CONFIG.deckY;
    const y2 = getBridgeDeckHeightAt(centerX, z2) ?? BRIDGE_CONFIG.deckY;
    const ym = (y1 + y2) * 0.5;
    const pitch = Math.atan2(y2 - y1, segLen);
    const hypLen = Math.hypot(segLen, y2 - y1) + 0.06;

    const deckMesh = new THREE.Mesh(new THREE.BoxGeometry(width - 1.1, 0.38, hypLen), asphaltMat);
    deckMesh.position.set(centerX, ym - 0.19, zm);
    deckMesh.rotation.x = -pitch;
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    mainBridgeGroup.add(deckMesh);

    const slabMesh = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.65, hypLen), concreteMat);
    slabMesh.position.set(centerX, ym - 0.68, zm);
    slabMesh.rotation.x = -pitch;
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    mainBridgeGroup.add(slabMesh);

    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, hypLen), concreteMat);
      curb.position.set(centerX + side * (halfW - 0.2), ym + 0.15, zm);
      curb.rotation.x = -pitch;
      curb.castShadow = true;
      curb.receiveShadow = true;
      mainBridgeGroup.add(curb);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, hypLen), darkSteelMat);
      rail.position.set(centerX + side * (halfW - 0.15), ym + 1.05, zm);
      rail.rotation.x = -pitch;
      mainBridgeGroup.add(rail);
    }
  }

  // 7 Massive Concrete Bridge Piers rooted into the deep seabed
  const pierCount = 7;
  for (let p = 0; p < pierCount; p++) {
    const pz = startZ + (p / (pierCount - 1)) * (endZ - startZ);
    const deckH = getBridgeDeckHeightAt(centerX, pz) ?? BRIDGE_CONFIG.deckY;
    const pierBottom = WATER_LEVEL - 9.0;
    const pierH = deckH - 0.8 - pierBottom;

    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.18, pierH, 10), concreteMat);
      col.position.set(centerX + side * (halfW - 1.3), pierBottom + pierH * 0.5, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      mainBridgeGroup.add(col);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 2.8), concreteMat);
      collar.position.set(centerX + side * (halfW - 1.3), WATER_LEVEL + 0.25, pz);
      collar.receiveShadow = true;
      mainBridgeGroup.add(collar);
    }

    const capBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 1.2, 1.15, 2.2), concreteMat);
    capBeam.position.set(centerX, deckH - 1.15, pz);
    capBeam.castShadow = true;
    mainBridgeGroup.add(capBeam);
  }

  // Iconic Overhead Steel Truss Superstructure (12 bays across the wide 98m sea strait)
  const trussBays = 12;
  const trussSpan = endZ - startZ;
  const bayLen = trussSpan / trussBays;
  const trussHeight = 6.4;

  for (let i = 0; i <= trussBays; i++) {
    const z = startZ + i * bayLen;
    const yBase = getBridgeDeckHeightAt(centerX, z) ?? BRIDGE_CONFIG.deckY;
    const archFactor = i === 0 || i === trussBays ? 0.68 : 1.0;
    const topY = yBase + trussHeight * archFactor;

    for (const side of [-1, 1]) {
      const x = centerX + side * (halfW - 0.1);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.36, topY - yBase, 0.36), steelTrussMat);
      post.position.set(x, (yBase + topY) * 0.5, z);
      post.castShadow = true;
      mainBridgeGroup.add(post);

      const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.75, 0.65), darkSteelMat);
      gusset.position.set(x, yBase + 0.55, z);
      mainBridgeGroup.add(gusset);
    }

    const pWest = new THREE.Vector3(centerX - (halfW - 0.1), topY, z);
    const pEast = new THREE.Vector3(centerX + (halfW - 0.1), topY, z);
    mainBridgeGroup.add(beamBetween(pWest, pEast, 0.34, steelTrussMat));

    for (const side of [-1, 1]) {
      const xOuter = centerX + side * (halfW - 0.1);
      const xInner = centerX + side * (halfW - 1.9);
      mainBridgeGroup.add(
        beamBetween(
          new THREE.Vector3(xOuter, topY - 1.5, z),
          new THREE.Vector3(xInner, topY, z),
          0.2,
          darkSteelMat,
        ),
      );
    }

    if (i < trussBays) {
      const zNext = startZ + (i + 1) * bayLen;
      const yNext = getBridgeDeckHeightAt(centerX, zNext) ?? BRIDGE_CONFIG.deckY;
      const archNext = i + 1 === trussBays ? 0.68 : 1.0;
      const topNextY = yNext + trussHeight * archNext;

      for (const side of [-1, 1]) {
        const x = centerX + side * (halfW - 0.1);
        const aBot = new THREE.Vector3(x, yBase + 0.35, z);
        const aTop = new THREE.Vector3(x, topY, z);
        const bBot = new THREE.Vector3(x, yNext + 0.35, zNext);
        const bTop = new THREE.Vector3(x, topNextY, zNext);

        mainBridgeGroup.add(beamBetween(aTop, bTop, 0.34, steelTrussMat));
        mainBridgeGroup.add(
          beamBetween(
            new THREE.Vector3(x, yBase + 2.4, z),
            new THREE.Vector3(x, yNext + 2.4, zNext),
            0.16,
            darkSteelMat,
          ),
        );
        mainBridgeGroup.add(beamBetween(aBot, bTop, 0.22, steelTrussMat));
        mainBridgeGroup.add(beamBetween(aTop, bBot, 0.22, steelTrussMat));
      }

      const w1 = new THREE.Vector3(centerX - (halfW - 0.1), topY, z);
      const e1 = new THREE.Vector3(centerX + (halfW - 0.1), topY, z);
      const w2 = new THREE.Vector3(centerX - (halfW - 0.1), topNextY, zNext);
      const e2 = new THREE.Vector3(centerX + (halfW - 0.1), topNextY, zNext);
      mainBridgeGroup.add(beamBetween(w1, e2, 0.18, darkSteelMat));
      mainBridgeGroup.add(beamBetween(e1, w2, 0.18, darkSteelMat));
    }
  }

  for (const zGate of [startZ, endZ]) {
    const yGate = getBridgeDeckHeightAt(centerX, zGate) ?? BRIDGE_CONFIG.deckY;
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(width - 1.2, 0.55, 0.18), hazardYellowMat);
    signBoard.position.set(centerX, yGate + trussHeight * 0.68 - 0.25, zGate);
    mainBridgeGroup.add(signBoard);
  }

  // Concrete Jersey barriers & crates along main bridge deck
  const coverSpots = [
    { dx: -3.2, z: startZ + 14, rot: 0.15, crate: true },
    { dx: 3.1, z: startZ + 38, rot: -0.2, crate: false },
    { dx: -3.0, z: startZ + 62, rot: 0.1, crate: true },
    { dx: 3.3, z: endZ - 14, rot: -0.12, crate: false },
  ];
  for (const spot of coverSpots) {
    const y = getBridgeDeckHeightAt(centerX + spot.dx, spot.z) ?? BRIDGE_CONFIG.deckY;
    const jersey = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.95, 0.55), concreteMat);
    jersey.position.set(centerX + spot.dx, y + 0.47, spot.z);
    jersey.rotation.y = spot.rot;
    jersey.castShadow = true;
    jersey.receiveShadow = true;
    mainBridgeGroup.add(jersey);

    if (spot.crate) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 1.1), woodMat);
      crate.position.set(centerX + spot.dx * 0.72, y + 0.52, spot.z + 1.15);
      crate.rotation.y = 0.28;
      crate.castShadow = true;
      crate.receiveShadow = true;
      mainBridgeGroup.add(crate);
    }
  }
  mergeStaticGroupMeshes(mainBridgeGroup);

  // ============================================================================
  // 2. CENTRAL ISLAND (RENAN VILLAGE) BRIDGES + OFFSHORE OIL RIG STEEL BRIDGE!
  // ============================================================================
  for (const b of RENAN_BRIDGES) {
    if (b.style === 'dam') continue; // v54: a barragem tem builder próprio
    const bridgeGroup = new THREE.Group();
    bridgeGroup.name = b.id;

    const isOffshore = b.style === 'offshore';
    const isPark = b.style === 'park';
    const dx = b.x2 - b.x1;
    const dz = b.z2 - b.z1;
    const spanLen = Math.hypot(dx, dz);
    const dirX = dx / spanLen;
    const dirZ = dz / spanLen;
    const yaw = Math.atan2(dx, dz);
    // v57: visual acompanha a rampa de apoio (coastal -18/+6, offshore
    // -20 com mais segmentos p/ a transição da barragem). Parque intocado.
    const rampStart = isOffshore ? -20.0 : isPark ? -20.0 : -18.0;
    const rampEnd = spanLen + (isPark ? 20.0 : isOffshore ? 6.0 : 0.5);
    const totalCauseway = rampEnd - rampStart;
    const steps = isOffshore ? 72 : isPark ? 52 : 28;
    const sLen = totalCauseway / steps;
    const bHalfW = b.width * 0.5;

    bridgeGroup.position.set(b.x1, 0, b.z1);
    bridgeGroup.rotation.y = yaw;

    const sampleBridgeY = (localZ: number) => {
      const wx = b.x1 + dirX * localZ;
      const wz = b.z1 + dirZ * localZ;
      return getBridgeDeckHeightAt(wx, wz) ?? b.deckY;
    };

    for (let i = 0; i < steps; i++) {
      const localZ1 = rampStart + i * sLen;
      const localZ2 = localZ1 + sLen;
      const localZm = (localZ1 + localZ2) * 0.5;
      const y1 = sampleBridgeY(localZ1);
      const y2 = sampleBridgeY(localZ2);
      const ym = (y1 + y2) * 0.5;
      const pitch = Math.atan2(y2 - y1, sLen);
      const hyp = Math.hypot(sLen, y2 - y1) + 0.06;
      // v58: cruzamento com a crista da barragem — a crista é a pista;
      // sem deck duplicado nem ferro lateral atravessando a passagem.
      const worldXm = b.x1 + dirX * localZm;
      if (isOffshore && worldXm > -164.2 && worldXm < -151.8) continue;

      const roadDeck = new THREE.Mesh(new THREE.BoxGeometry(b.width - 0.7, 0.3, hyp), asphaltMat);
      roadDeck.position.set(0, ym - 0.15, localZm);
      roadDeck.rotation.x = -pitch;
      roadDeck.castShadow = true;
      roadDeck.receiveShadow = true;
      bridgeGroup.add(roadDeck);

      const underDeck = new THREE.Mesh(
        new THREE.BoxGeometry(b.width + 0.4, isOffshore ? 0.65 : 0.45, hyp),
        isOffshore ? darkSteelMat : concreteMat,
      );
      underDeck.position.set(0, ym - (isOffshore || isPark ? 0.62 : 0.48), localZm);
      underDeck.rotation.x = -pitch;
      underDeck.receiveShadow = true;
      bridgeGroup.add(underDeck);

      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 0.38, hyp),
          isOffshore || isPark ? hazardYellowMat : concreteMat,
        );
        curb.position.set(side * (bHalfW - 0.16), ym + 0.14, localZm);
        curb.rotation.x = -pitch;
        bridgeGroup.add(curb);

        const topRail = new THREE.Mesh(
          new THREE.BoxGeometry(0.15, 0.15, hyp),
          isOffshore || isPark ? hazardYellowMat : woodMat,
        );
        topRail.position.set(side * (bHalfW - 0.12), ym + 1.06, localZm);
        topRail.rotation.x = -pitch;
        bridgeGroup.add(topRail);

        const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, hyp), darkSteelMat);
        midRail.position.set(side * (bHalfW - 0.12), ym + 0.62, localZm);
        midRail.rotation.x = -pitch;
        bridgeGroup.add(midRail);
      }
    }

    // Seabed Piers & Overhead Industrial Gantries for the Offshore Oil Rig Bridge
    const pierStep = isOffshore ? 22 : isPark ? 18 : spanLen / 3.2;
    const pierCountLocal = isOffshore || isPark ? Math.max(5, Math.floor(spanLen / pierStep)) : 4;
    for (let k = 0; k < pierCountLocal; k++) {
      const frac = (k + 0.5) / pierCountLocal;
      const lz = frac * spanLen;
      // v58: nenhum pilar/poste/pórtico dentro do cruzamento da barragem
      const pierWorldX = b.x1 + dirX * lz;
      if (isOffshore && pierWorldX > -166 && pierWorldX < -150) continue;
      const py = sampleBridgeY(lz);
      const pierBottom = WATER_LEVEL - 9.0;
      const pierH = py - 0.65 - pierBottom;

      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(isOffshore || isPark ? 0.72 : 0.42, isOffshore || isPark ? 0.88 : 0.52, pierH, 10),
          isOffshore ? darkSteelMat : concreteMat,
        );
        col.position.set(side * (bHalfW - 0.7), pierBottom + pierH * 0.5, lz);
        col.castShadow = true;
        bridgeGroup.add(col);

        if (isOffshore || isPark) {
          const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.4, 8), hazardYellowMat);
          collar.position.set(side * (bHalfW - 0.7), WATER_LEVEL + 0.25, lz);
          bridgeGroup.add(collar);
        }

        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.15, 0.22), darkSteelMat);
        post.position.set(side * (bHalfW - 0.12), py + 0.58, lz);
        bridgeGroup.add(post);
      }

      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(b.width + 0.8, 0.65, 1.0),
        isOffshore ? darkSteelMat : concreteMat,
      );
      beam.position.set(0, py - 0.92, lz);
      bridgeGroup.add(beam);

      // Industrial Overhead Steel Gantries & Maritime Lamps along Offshore Oil Rig Bridge!
      if (isOffshore && k % 2 === 0) {
        const gantryH = 4.9;
        for (const side of [-1, 1]) {
          const gPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, gantryH, 0.28), darkSteelMat);
          gPost.position.set(side * (bHalfW - 0.1), py + gantryH * 0.5, lz);
          bridgeGroup.add(gPost);
        }
        const gTop = new THREE.Mesh(new THREE.BoxGeometry(b.width + 0.2, 0.34, 0.34), hazardYellowMat);
        gTop.position.set(0, py + gantryH, lz);
        bridgeGroup.add(gTop);

        const gLamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.35), lampGlowMat);
        gLamp.position.set(0, py + gantryH - 0.24, lz);
        bridgeGroup.add(gLamp);
      }
    }

    // Warm Entrance Lamp Posts
    for (const lz of isPark ? [-14, 18, 52, 86, 120, spanLen - 4, spanLen + 14] : [1.2, spanLen - 1.2]) {
      const py = sampleBridgeY(lz);
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 8), darkSteelMat);
        pole.position.set(side * (bHalfW + 0.12), py + 1.8, lz);
        bridgeGroup.add(pole);

        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), lampGlowMat);
        lamp.position.set(side * (bHalfW + 0.12), py + 3.65, lz);
        bridgeGroup.add(lamp);
      }
    }

    if (isPark) {
      // Placas amarelas nas cabeceiras da saída alternativa do parque
      for (const lz of [-16, spanLen + 16]) {
        const py = sampleBridgeY(lz);
        for (const side of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 3.4, 0.24), darkSteelMat);
          post.position.set(side * (bHalfW + 0.4), py + 1.7, lz);
          bridgeGroup.add(post);
        }
        const board = new THREE.Mesh(new THREE.BoxGeometry(b.width - 1.4, 0.85, 0.16), hazardYellowMat);
        board.position.set(0, py + 3.55, lz);
        bridgeGroup.add(board);
      }
    }
    mergeStaticGroupMeshes(bridgeGroup);
    group.add(bridgeGroup);
  }

  return group;
}
