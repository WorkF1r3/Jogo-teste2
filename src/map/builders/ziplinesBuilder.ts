import * as THREE from 'three';
import type { ProceduralTextures } from '../textures';
import type { ZiplineDef } from '../types';
import { ZIPLINES, ZIPLINE_PYLON_HEIGHT, sampleZiplinePoint } from '../worldData';
import { mergeStaticGroupMeshes } from './meshOptimizer';

export interface ZiplineVisuals {
  group: THREE.Group;
  trolleys: Map<string, THREE.Group>;
  updateBeacons: (elapsed: number) => void;
}

/**
 * Builds detailed, high-craft battle royale-inspired Ziplines ("Tirolesas") with draw-call batching:
 * - Stepped concrete footings + rear tension anchor blocks + bolted steel baseplates
 * - Non-slip steel grate decks with front boarding ramp, safety curbs & side guardrails
 * - Cross-braced A-frame steel towers with dual-sheave pulley heads & cable bumper stops
 * - Pulsing amber signal beacons, boarding deck rings & aviation cable marker collars
 * - Detailed twin-wheel tactical trolley handles (`trolleys` kept independent for smooth ride animation)
 */
export function buildZiplines(
  ziplines: ZiplineDef[] = ZIPLINES,
  textures?: ProceduralTextures,
): ZiplineVisuals {
  const group = new THREE.Group();
  group.name = 'BermudaZiplines';

  const staticGroup = new THREE.Group();
  staticGroup.name = 'BermudaZiplinesStatic';

  const yellowSteelMat = new THREE.MeshStandardMaterial({
    color: 0xeba923,
    roughness: 0.36,
    metalness: 0.56,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x22282f,
    roughness: 0.44,
    metalness: 0.78,
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x76828e,
    roughness: 0.3,
    metalness: 0.85,
  });
  const hazardOrangeMat = new THREE.MeshStandardMaterial({
    color: 0xe65124,
    roughness: 0.42,
    metalness: 0.35,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9b9990,
    map: textures?.concreteAlbedo ?? null,
    bumpMap: textures?.stuccoBump ?? null,
    bumpScale: 0.08,
    roughness: 0.9,
    metalness: 0.04,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: 0x1d232a,
    roughness: 0.28,
    metalness: 0.88,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffcf52,
    emissive: 0xffa014,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.15,
  });
  const gripMat = new THREE.MeshStandardMaterial({
    color: 0x181b1f,
    roughness: 0.82,
    metalness: 0.08,
  });

  const trolleys = new Map<string, THREE.Group>();

  // Shared geometries across all pylons for fast construction before static merge
  const footingGeo = new THREE.BoxGeometry(2.85, 1.35, 2.85);
  const plinthGeo = new THREE.BoxGeometry(2.45, 0.24, 2.45);
  const deckGeo = new THREE.BoxGeometry(2.18, 0.14, 2.18);
  const rampGeo = new THREE.BoxGeometry(1.72, 0.12, 0.62);
  const trimSideGeo = new THREE.BoxGeometry(0.12, 0.18, 2.22);
  const rearBlockGeo = new THREE.BoxGeometry(1.25, 0.62, 0.85);
  const basePlateGeo = new THREE.BoxGeometry(0.46, 0.08, 0.46);
  const legGeo = new THREE.CylinderGeometry(0.105, 0.145, ZIPLINE_PYLON_HEIGHT + 0.38, 10);
  const collarGeo = new THREE.CylinderGeometry(0.16, 0.17, 0.14, 10);
  const braceGeo = new THREE.CylinderGeometry(0.06, 0.08, ZIPLINE_PYLON_HEIGHT + 0.08, 8);
  const rungGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.08, 8);
  const railPostGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.92, 8);
  const railBarGeo = new THREE.CylinderGeometry(0.042, 0.042, 1.92, 8);
  const headBodyGeo = new THREE.BoxGeometry(1.18, 0.44, 0.94);
  const headHoodGeo = new THREE.BoxGeometry(1.28, 0.12, 1.08);
  const cheekPlateGeo = new THREE.BoxGeometry(0.08, 0.56, 0.68);
  const sheaveRimGeo = new THREE.TorusGeometry(0.24, 0.058, 10, 18);
  const sheaveHubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.14, 12);
  const bumperGeo = new THREE.CylinderGeometry(0.13, 0.15, 0.22, 10);
  const mastGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.38, 8);
  const beaconDomeGeo = new THREE.SphereGeometry(0.17, 12, 10);
  const beaconCageGeo = new THREE.TorusGeometry(0.22, 0.025, 6, 14);
  const deckRingOuterGeo = new THREE.RingGeometry(0.68, 0.84, 24);
  const deckRingInnerGeo = new THREE.RingGeometry(0.38, 0.44, 24);
  const markerSphereGeo = new THREE.SphereGeometry(0.17, 10, 8);
  const clampGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.28, 8);

  const buildPylon = (
    pos: { x: number; y: number; z: number },
    lookTarget: { x: number; y: number; z: number },
  ) => {
    const pylon = new THREE.Group();
    const groundY = pos.y - ZIPLINE_PYLON_HEIGHT;
    pylon.position.set(pos.x, groundY, pos.z);
    const yaw = Math.atan2(lookTarget.x - pos.x, lookTarget.z - pos.z);
    pylon.rotation.y = yaw;

    // 1. Stepped concrete foundation & rear counterweight block
    const footing = new THREE.Mesh(footingGeo, concreteMat);
    footing.position.set(0, -0.58, 0);
    footing.receiveShadow = true;
    pylon.add(footing);

    const plinth = new THREE.Mesh(plinthGeo, concreteMat);
    plinth.position.set(0, 0.04, 0);
    plinth.receiveShadow = true;
    pylon.add(plinth);

    const rearBlock = new THREE.Mesh(rearBlockGeo, concreteMat);
    rearBlock.position.set(0, -0.04, -1.52);
    rearBlock.receiveShadow = true;
    pylon.add(rearBlock);

    // 2. Non-slip steel grate deck + front boarding ramp + yellow safety curbs
    const deck = new THREE.Mesh(deckGeo, darkIronMat);
    deck.position.set(0, 0.21, 0);
    deck.receiveShadow = true;
    pylon.add(deck);

    const frontRamp = new THREE.Mesh(rampGeo, brushedSteelMat);
    frontRamp.position.set(0, 0.11, 1.24);
    frontRamp.rotation.x = 0.28;
    frontRamp.receiveShadow = true;
    pylon.add(frontRamp);

    for (const sx of [-1.05, 1.05]) {
      const curb = new THREE.Mesh(trimSideGeo, yellowSteelMat);
      curb.position.set(sx, 0.24, 0);
      curb.castShadow = true;
      pylon.add(curb);

      // Side safety guardrail (posts + top rail)
      for (const rz of [-0.85, 0.0, 0.85]) {
        const post = new THREE.Mesh(railPostGeo, yellowSteelMat);
        post.position.set(sx, 0.72, rz);
        post.castShadow = true;
        pylon.add(post);
      }
      const topRail = new THREE.Mesh(railBarGeo, darkIronMat);
      topRail.rotation.x = Math.PI / 2;
      topRail.position.set(sx, 1.18, 0);
      topRail.castShadow = true;
      pylon.add(topRail);
    }

    // Glowing boarding zone rings on deck
    const ringOuter = new THREE.Mesh(deckRingOuterGeo, beaconMat);
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.set(0, 0.29, 0.16);
    pylon.add(ringOuter);

    const ringInner = new THREE.Mesh(deckRingInnerGeo, yellowSteelMat);
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.set(0, 0.29, 0.16);
    pylon.add(ringInner);

    // 3. Heavy A-Frame steel tower legs + bolted baseplates + horizontal rungs + rear tension braces
    for (const sx of [-0.76, 0.76]) {
      const basePlate = new THREE.Mesh(basePlateGeo, darkIronMat);
      basePlate.position.set(sx * 1.06, 0.3, -0.35);
      pylon.add(basePlate);

      const collar = new THREE.Mesh(collarGeo, hazardOrangeMat);
      collar.position.set(sx * 1.02, 0.42, -0.32);
      pylon.add(collar);

      const leg = new THREE.Mesh(legGeo, yellowSteelMat);
      leg.position.set(sx * 0.74, ZIPLINE_PYLON_HEIGHT * 0.54, -0.25);
      leg.rotation.z = sx > 0 ? 0.155 : -0.155;
      leg.castShadow = true;
      pylon.add(leg);

      // Rear tension guy-strut anchored to counterweight block
      const brace = new THREE.Mesh(braceGeo, darkIronMat);
      brace.position.set(sx * 0.56, ZIPLINE_PYLON_HEIGHT * 0.48, -0.96);
      brace.rotation.x = 0.44;
      brace.castShadow = true;
      pylon.add(brace);
    }

    // Horizontal steel tower cross-rungs between A-frame legs
    for (const hFrac of [0.38, 0.62, 0.84]) {
      const rung = new THREE.Mesh(rungGeo, darkIronMat);
      rung.rotation.z = Math.PI / 2;
      rung.scale.y = 1.18 - hFrac * 0.38;
      rung.position.set(0, ZIPLINE_PYLON_HEIGHT * hFrac, -0.24);
      rung.castShadow = true;
      pylon.add(rung);
    }

    // 4. Cantilevered Mechanical Pulley Head & Dual Tandem Sheaves
    const headBody = new THREE.Mesh(headBodyGeo, darkIronMat);
    headBody.position.set(0, ZIPLINE_PYLON_HEIGHT + 0.1, -0.05);
    headBody.castShadow = true;
    pylon.add(headBody);

    const headHood = new THREE.Mesh(headHoodGeo, yellowSteelMat);
    headHood.position.set(0, ZIPLINE_PYLON_HEIGHT + 0.35, -0.02);
    headHood.castShadow = true;
    pylon.add(headHood);

    for (const cx of [-0.22, 0.22]) {
      const cheek = new THREE.Mesh(cheekPlateGeo, brushedSteelMat);
      cheek.position.set(cx, ZIPLINE_PYLON_HEIGHT - 0.04, 0.32);
      cheek.castShadow = true;
      pylon.add(cheek);
    }

    // Dual tandem grooved pulley wheels
    for (const wz of [0.18, 0.48]) {
      const rim = new THREE.Mesh(sheaveRimGeo, yellowSteelMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(0, ZIPLINE_PYLON_HEIGHT + 0.04, wz);
      pylon.add(rim);

      const hub = new THREE.Mesh(sheaveHubGeo, brushedSteelMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(0, ZIPLINE_PYLON_HEIGHT + 0.04, wz);
      pylon.add(hub);
    }

    // Front orange rubber cable bumper stop
    const bumper = new THREE.Mesh(bumperGeo, hazardOrangeMat);
    bumper.rotation.x = Math.PI / 2;
    bumper.position.set(0, ZIPLINE_PYLON_HEIGHT - 0.02, 0.72);
    pylon.add(bumper);

    // 5. Tactical Amber Signal Mast & Protective Cage
    const mast = new THREE.Mesh(mastGeo, darkIronMat);
    mast.position.set(0, ZIPLINE_PYLON_HEIGHT + 0.52, -0.18);
    pylon.add(mast);

    const beacon = new THREE.Mesh(beaconDomeGeo, beaconMat);
    beacon.position.set(0, ZIPLINE_PYLON_HEIGHT + 0.75, -0.18);
    pylon.add(beacon);

    const cage = new THREE.Mesh(beaconCageGeo, yellowSteelMat);
    cage.rotation.x = Math.PI / 2;
    cage.position.set(0, ZIPLINE_PYLON_HEIGHT + 0.73, -0.18);
    pylon.add(cage);

    return pylon;
  };

  for (const zip of ziplines) {
    // Start & End station pylons
    staticGroup.add(buildPylon(zip.start, zip.end));
    staticGroup.add(buildPylon(zip.end, zip.start));

    // Smooth high-resolution catenary braided steel cable
    const curvePts: THREE.Vector3[] = [];
    const samples = 44;
    for (let i = 0; i <= samples; i++) {
      const p = sampleZiplinePoint(zip, i / samples, false);
      curvePts.push(new THREE.Vector3(p.x, p.y, p.z));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const tubeGeo = new THREE.TubeGeometry(curve, 48, 0.062, 8, false);
    const cableMesh = new THREE.Mesh(tubeGeo, cableMat);
    cableMesh.castShadow = true;
    staticGroup.add(cableMesh);

    // Cable end anchor clamps & aviation safety marker spheres near ends
    for (const tEnd of [0.02, 0.98]) {
      const pt = sampleZiplinePoint(zip, tEnd, false);
      const ptNext = sampleZiplinePoint(zip, Math.min(1, tEnd + 0.02), false);
      const clamp = new THREE.Mesh(clampGeo, brushedSteelMat);
      clamp.position.set(pt.x, pt.y, pt.z);
      clamp.lookAt(ptNext.x, ptNext.y, ptNext.z);
      clamp.rotateX(Math.PI / 2);
      staticGroup.add(clamp);
    }

    for (const tMarker of [0.14, 0.86]) {
      const mPt = sampleZiplinePoint(zip, tMarker, false);
      const marker = new THREE.Mesh(markerSphereGeo, hazardOrangeMat);
      marker.position.set(mPt.x, mPt.y, mPt.z);
      staticGroup.add(marker);
    }

    // Animated sliding trolley handle (kept independent of static merge)
    const trolley = createTrolleyMesh(yellowSteelMat, darkIronMat, hazardOrangeMat, brushedSteelMat, gripMat);
    const restPos = sampleZiplinePoint(zip, 0.02, false);
    const lookNext = sampleZiplinePoint(zip, 0.04, false);
    trolley.position.set(restPos.x, restPos.y, restPos.z);
    trolley.lookAt(lookNext.x, lookNext.y, lookNext.z);
    group.add(trolley);
    trolleys.set(zip.id, trolley);
  }

  // Merge all static zipline pylons, railings, sheaves, beacons, cables & clamps into ~7 draw calls!
  mergeStaticGroupMeshes(staticGroup);
  group.add(staticGroup);

  return {
    group,
    trolleys,
    updateBeacons: (elapsed: number) => {
      beaconMat.emissiveIntensity = 0.72 + Math.sin(elapsed * 3.4) * 0.36;
    },
  };
}

function createTrolleyMesh(
  yellowMat: THREE.Material,
  darkMat: THREE.Material,
  orangeMat: THREE.Material,
  steelMat: THREE.Material,
  gripMat: THREE.Material,
): THREE.Group {
  const raw = new THREE.Group();

  // Side anodized carriage plates riding the steel cable
  for (const sx of [-0.095, 0.095]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.56), orangeMat);
    plate.position.set(sx, 0.02, 0);
    raw.add(plate);
  }
  const topBridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.52), darkMat);
  topBridge.position.set(0, 0.14, 0);
  raw.add(topBridge);

  // Twin internal pulley rollers aligned to cable
  for (const rz of [-0.15, 0.15]) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.13, 12), steelMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, 0.05, rz);
    raw.add(roller);
  }

  // Suspension carabiner block & angled V-yoke down to handlebar
  const carabiner = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.14), yellowMat);
  carabiner.position.set(0, -0.16, 0);
  raw.add(carabiner);

  for (const sx of [-0.15, 0.15]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.38, 8), darkMat);
    arm.position.set(sx * 0.78, -0.35, 0);
    arm.rotation.z = sx > 0 ? 0.42 : -0.42;
    raw.add(arm);
  }

  // Contoured dual-grip handlebar
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.78, 10), steelMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, -0.52, 0);
  raw.add(bar);

  for (const gx of [-0.27, 0.27]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.22, 10), gripMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(gx, -0.52, 0);
    raw.add(grip);
  }

  // Merge internal trolley parts by material so each trolley renders in minimal draw calls while staying movable
  mergeStaticGroupMeshes(raw);
  return raw;
}

export function positionTrolleyAlongZipline(
  trolley: THREE.Group,
  zip: ZiplineDef,
  t: number,
  reverse: boolean,
): void {
  const p = sampleZiplinePoint(zip, t, reverse);
  const pNext = sampleZiplinePoint(zip, Math.min(1, t + 0.02), reverse);
  trolley.position.set(p.x, p.y, p.z);
  trolley.lookAt(pNext.x, pNext.y, pNext.z);
}
