import * as THREE from 'three';
import type { LaunchPadDef } from '../types';
import { LAUNCH_PADS } from '../worldData';
import { mergeStaticGroupMeshes } from './meshOptimizer';

export interface LaunchPadVisuals {
  group: THREE.Group;
  updatePads: (elapsed: number) => void;
  /** v58: gira a plataforma p/ o lado apontado e inclina o berço. */
  setPadAim: (id: string, dirX: number, dirZ: number, angleDeg: number) => void;
}

/**
 * Builds iconic battle royale Tactical Launch Pads ("Lançadores"):
 * Heavy concrete anchor pad, rotating steel swivel ring, yellow/black catapult barrel cradle,
 * twin hydraulic struts, glowing amber chevron energy strips, and a subtle pulsing readiness beacon.
 */
export function buildLaunchPads(launchPads: LaunchPadDef[] = LAUNCH_PADS): LaunchPadVisuals {
  const group = new THREE.Group();
  group.name = 'BermudaLaunchPads';

  const darkSteel = new THREE.MeshStandardMaterial({
    color: 0x2a323b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const hazardYellow = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.36,
    metalness: 0.32,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x7b8085,
    roughness: 0.88,
    metalness: 0.05,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffd147,
    emissive: 0xff9d00,
    emissiveIntensity: 0.85,
    roughness: 0.2,
    metalness: 0.1,
  });

  const rings: THREE.Mesh[] = [];
  const swivels = new Map<string, {
    swivel: THREE.Group; cradle: THREE.Group;
    yaw: number; targetYaw: number; angle: number; targetAngle: number;
  }>();

  for (const pad of launchPads) {
    const lp = new THREE.Group();
    lp.name = pad.id;
    lp.position.set(pad.x, pad.y, pad.z);

    // v58: base fixa; conjunto superior gira acompanhando a mira.
    const aimYaw = Math.atan2(pad.targetX - pad.x, pad.targetZ - pad.z);
    const swivel = new THREE.Group();
    swivel.rotation.y = aimYaw;
    lp.add(swivel);

    // 1. Anchored octagonal concrete base plinth (sinks -0.5m into ground so it never floats)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.25, 0.7, 8), concreteMat);
    base.position.y = -0.15;
    base.receiveShadow = true;
    lp.add(base);

    // 2. Steel Turntable Ring
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.68, 0.24, 16), darkSteel);
    ring.position.y = 0.32;
    ring.castShadow = true;
    swivel.add(ring);

    // 3. Glowing Perimeter Ready Ring
    const glowRing = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.065, 8, 24), glowMat);
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = 0.44;
    swivel.add(glowRing);
    glowRing.userData.keepSeparate = true;
    rings.push(glowRing);

    // 4. Twin Vertical Side Trunnion Brackets
    for (const sx of [-0.92, 0.92]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.35, 1.15), darkSteel);
      bracket.position.set(sx, 1.02, -0.15);
      bracket.castShadow = true;
      swivel.add(bracket);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.3, 12), hazardYellow);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx, 1.55, -0.15);
      swivel.add(cap);
    }

    // 5. Angled Catapult Cradle / Launch Cannon Assembly (42 deg upward toward +Z target!)
    const cradle = new THREE.Group();
    cradle.position.set(0, 1.48, -0.15);
    cradle.rotation.x = -0.72; // Aimed skyward toward +Z

    // Main concave U-channel deck
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.18, 3.2), hazardYellow);
    deck.position.set(0, -0.18, 0.65);
    deck.castShadow = true;
    cradle.add(deck);

    // Left & right armored side rails
    for (const sx of [-0.78, 0.78]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 3.35), darkSteel);
      sideWall.position.set(sx, 0.12, 0.68);
      sideWall.castShadow = true;
      cradle.add(sideWall);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 2.8), glowMat);
      stripe.position.set(sx, 0.25, 0.72);
      cradle.add(stripe);
    }

    // Rear backrest plate & energy booster coils
    const backPlate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.85, 0.22), darkSteel);
    backPlate.position.set(0, 0.22, -0.92);
    cradle.add(backPlate);

    // Forward glowing launch chevron bars
    for (const cz of [0.1, 0.85, 1.6]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.08, 0.18), glowMat);
      bar.position.set(0, -0.05, cz);
      cradle.add(bar);
    }

    swivel.add(cradle);

    // 6. Twin Rear Hydraulic Cylinders
    for (const sx of [-0.52, 0.52]) {
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.6, 8), hazardYellow);
      piston.position.set(sx, 1.0, 0.68);
      piston.rotation.x = 0.42;
      swivel.add(piston);
    }

    swivels.set(pad.id, {
      swivel, cradle, yaw: aimYaw, targetYaw: aimYaw,
      angle: 42, targetAngle: 42,
    });
    mergeStaticGroupMeshes(lp, (o) => Boolean(o.userData?.keepSeparate));
    group.add(lp);
  }

  return {
    group,
    setPadAim: (id, dirX, dirZ, angleDeg) => {
      const st = swivels.get(id);
      if (!st) return;
      st.targetYaw = Math.atan2(dirX, dirZ);
      st.targetAngle = Math.max(20, Math.min(62, angleDeg));
    },
    updatePads: (elapsed: number) => {
      const pulse = 0.68 + Math.sin(elapsed * 3.4) * 0.28;
      glowMat.emissiveIntensity = pulse;
      for (let i = 0; i < rings.length; i++) {
        rings[i].rotation.z = elapsed * 0.6;
      }
      // giro suave p/ o lado apontado (curto caminho angular)
      for (const st of swivels.values()) {
        let d = st.targetYaw - st.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        st.yaw += d * 0.22;
        st.angle += (st.targetAngle - st.angle) * 0.22;
        st.swivel.rotation.y = st.yaw;
        st.cradle.rotation.x = -st.angle * Math.PI / 180;
      }
    },
  };
}
