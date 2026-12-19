// v54: Barragem da Lagoa + Praia Azul.
// A barragem segura a lagoa (leste, água calma encostada na parede) e o
// vertedouro desce para a baía (oeste, água embaixo com espuma). A crista
// é ponte norte-sul de verdade: asfalto, parapetos, torres de comporta,
// postes e faixa central — o apoio físico lê DAM_LAYOUT/getBridgeDeckHeightAt.
import * as THREE from 'three';
import { DAM_LAYOUT, getBridgeDeckHeightAt, getTerrainHeight } from '../terrain.ts';
import { mergeStaticGroupMeshes } from './meshOptimizer.ts';

export interface DamVisuals {
  group: THREE.Group;
  update: (elapsed: number, cameraPos?: { x: number; z: number }) => void;
  meshCount: () => number;
}

const M = (color: number, roughness = 0.8, metalness = 0.05): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const GLOW = (color: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({
  color, emissive: color, emissiveIntensity: 1.1, roughness: 0.3, metalness: 0,
});

type Parent = THREE.Object3D;
function box(p: Parent, w: number, h: number, d: number, mat: THREE.Material,
  x: number, y: number, z: number, rotY = 0, rotZ = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(0, rotY, rotZ);
  m.castShadow = h > 1.4;
  m.receiveShadow = true;
  p.add(m);
  return m;
}
function cyl(p: Parent, rt: number, rb: number, h: number, mat: THREE.Material,
  x: number, y: number, z: number, seg = 12): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = h > 1.4;
  m.receiveShadow = true;
  p.add(m);
  return m;
}

export function buildDamAndBeach(): DamVisuals {
  const group = new THREE.Group();
  group.name = 'BarragemDaLagoaEPraiaAzul';
  const statik = new THREE.Group();
  statik.name = 'BarragemEstatica';
  const detail = new THREE.Group();
  detail.name = 'BarragemDetalhe';
  group.add(statik, detail);

  const { x, zNorth, zSouth, deckY, width } = DAM_LAYOUT;
  const zMid = (zNorth + zSouth) / 2;
  const len = zSouth - zNorth;
  const concrete = M(0xb9bec2, 0.9, 0.02);
  const concreteDark = M(0x8d949b, 0.92, 0.02);
  const asphalt = M(0x2e3338, 0.9, 0.03);
  asphalt.polygonOffset = true; asphalt.polygonOffsetFactor = -2; asphalt.polygonOffsetUnits = -2;
  const paintWhite = M(0xf2f0e6, 0.7, 0);
  paintWhite.polygonOffset = true; paintWhite.polygonOffsetFactor = -8; paintWhite.polygonOffsetUnits = -8;
  const steel = M(0x46525e, 0.45, 0.7);
  const hazard = M(0xf5c518, 0.55, 0.15);
  const teal = M(0x0e7490, 0.5, 0.3);

  // Parede de gravidade: base larga embaixo d'água, topo na crista.
  // Face leste (lagoa) quase reta segurando a água; face oeste inclinada
  // com o vertedouro descendo para a baía.
  // v61: topo da parede 0,5 abaixo da crista — antes parede e asfalto
  // terminavam coplanares em deckY e a crista piscava concreto/asfalto.
  box(statik, 9.2, deckY + 7.5, len, concrete, x, (deckY - 8.5) / 2, zMid);
  // v59: talude descendo da crista p/ a baía (antes inclinado ao
  // contrário: ponta oeste alta cruzando o vertedouro).
  const westSlope = box(statik, 9.5, 0.8, len, concreteDark, x - 8.2, deckY - 4.3, zMid);
  westSlope.rotation.z = 0.62;
  // contrafortes na face da baía
  for (let z = zNorth + 12; z < zSouth; z += 18) {
    // v59: topo abaixo da crista (antes furava a pista no cruzamento)
    const buttress = box(statik, 6.4, deckY + 4.6, 2.4, concreteDark, x - 6.4, (deckY - 7.4) / 2, z);
    buttress.rotation.z = -0.18;
  }
  // faixa de nível da água na parede (lagoa alta x baía baixa)
  box(statik, 0.25, 0.5, len, teal, x + 4.72, 0.55, zMid);
  box(statik, 0.25, 0.5, len, M(0x155e75, 0.6, 0.1), x - 4.72, 0.35, zMid);

  // Crista-ponte: asfalto contínuo, faixa central, acostamentos amarelos.
  box(statik, width, 0.5, len + 4, asphalt, x, deckY - 0.25, zMid);
  // v57: rampas visuais nas cabeceiras seguindo o apoio (antes a rampa
  // sul de apoio z150-168 era invisível: penhasco visual na crista).
  for (const [zFrom, zTo] of [[zNorth - 18, zNorth], [zSouth, zSouth + 34]] as const) {
    const steps = 12;
    for (let i = 0; i < steps; i++) {
      const za = zFrom + (zTo - zFrom) * (i / steps);
      const zb = zFrom + (zTo - zFrom) * ((i + 1) / steps);
      const ya = getBridgeDeckHeightAt(x, za) ?? deckY;
      const yb = getBridgeDeckHeightAt(x, zb) ?? deckY;
      const segLen = Math.hypot(zb - za, yb - ya) + 0.05;
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(width - 0.7, 0.42, segLen), asphalt);
      ramp.position.set(x, (ya + yb) / 2 - 0.21, (za + zb) / 2);
      ramp.rotation.x = -Math.atan2(yb - ya, zb - za);
      ramp.receiveShadow = true;
      statik.add(ramp);
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, segLen), concrete);
        curb.position.set(x + side * (width / 2 - 0.35), (ya + yb) / 2 + 0.28, (za + zb) / 2);
        curb.rotation.x = ramp.rotation.x;
        statik.add(curb);
      }
    }
  }
  for (let z = zNorth + 4; z < zSouth; z += 8) {
    box(detail, 0.32, 0.06, 3.4, paintWhite, x, deckY + 0.1, z); // v59: faixa acima do asfalto, sem piscar
  }
  for (const side of [-1, 1]) {
    box(statik, 0.5, 0.1, len, hazard, x + side * (width / 2 - 0.8), deckY + 0.08, zMid);
    // parapeto com vão no cruzamento da Ponte Oceânica (z 62..82)
    for (const [z1, z2] of [[zNorth, 62], [82, zSouth]] as const) {
      box(statik, 0.7, 1.15, z2 - z1, concrete, x + side * (width / 2 - 0.35), deckY + 0.58, (z1 + z2) / 2);
      box(statik, 0.85, 0.22, z2 - z1, hazard, x + side * (width / 2 - 0.35), deckY + 1.24, (z1 + z2) / 2);
    }
  }
  // pórtico do cruzamento com a Ponte Oceânica
  for (const side of [-1, 1]) {
    cyl(statik, 0.32, 0.4, 6.2, steel, x + side * (width / 2 - 0.4), deckY + 3.1, 62, 10);
    cyl(statik, 0.32, 0.4, 6.2, steel, x + side * (width / 2 - 0.4), deckY + 3.1, 82, 10);
  }
  box(statik, width + 1, 0.6, 0.5, hazard, x, deckY + 6.1, 62);
  box(statik, width + 1, 0.6, 0.5, hazard, x, deckY + 6.1, 82);

  // Torres de comporta no lado da lagoa + rodas e pontes de serviço.
  for (const tz of [22, 98, 128]) { // v58: torre fora do cruzamento
    cyl(statik, 2.0, 2.4, 7.4, concrete, x + width / 2 + 1.6, deckY + 1.7, tz, 14);
    cyl(statik, 2.5, 2.5, 0.7, teal, x + width / 2 + 1.6, deckY + 5.7, tz, 14);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.16, 8, 20), hazard);
    wheel.position.set(x + width / 2 + 1.6, deckY + 4.4, tz - 2.15);
    wheel.castShadow = true;
    detail.add(wheel);
    box(detail, 3.4, 0.25, 1.6, steel, x + width / 2 - 0.4, deckY + 2.6, tz);
  }
  // postes da crista
  for (const z of [10, 30, 50, 90, 110, 130]) { // v58: sem poste no vão z62..82
    for (const side of [-1, 1]) {
      cyl(detail, 0.09, 0.13, 4.4, steel, x + side * (width / 2 - 0.5), deckY + 2.2, z, 7);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 9, 7), GLOW(0xffe9a8));
      lamp.position.set(x + side * (width / 2 - 0.5), deckY + 4.55, z);
      detail.add(lamp);
    }
  }

  // Vertedouro: lâminas de água descendo a face oeste até a espuma da
  // baía. Animadas no update (pulso de opacidade/escala), LOD de longe.
  const spillGroup = new THREE.Group();
  spillGroup.name = 'VertedouroBarragem';
  group.add(spillGroup);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0xbfe9ff, roughness: 0.08, metalness: 0.1,
    transparent: true, opacity: 0.72, depthWrite: false, envMapIntensity: 1.3,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    color: 0xf4fbff, roughness: 0.5, metalness: 0, transparent: true, opacity: 0.9,
  });
  const sheets: THREE.Mesh[] = [];
  const foams: THREE.Mesh[] = [];
  for (const sz of DAM_LAYOUT.spillwayZ) {
    // comporta aberta na crista
    box(statik, 1.2, 2.2, 7.5, steel, x - width / 2 + 0.4, deckY + 0.6, sz);
    box(statik, 0.5, 0.5, 7.5, hazard, x - width / 2 + 0.4, deckY + 1.85, sz);
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.35, 11.5, 6.4), waterMat);
    sheet.position.set(x - 8.6, deckY - 4.4, sz);
    sheet.rotation.z = -0.62;
    sheet.name = 'LaminaVertedouro';
    spillGroup.add(sheet);
    sheets.push(sheet);
    for (let i = 0; i < 3; i++) {
      const foam = new THREE.Mesh(new THREE.TorusGeometry(2.6 + i * 1.5, 0.32, 7, 22), foamMat);
      foam.rotation.x = Math.PI / 2;
      foam.position.set(x - 13.5 - i * 2.2, 0.32, sz);
      foam.scale.set(1, 1.5, 1);
      spillGroup.add(foam);
      foams.push(foam);
    }
  }
  // bacia de dissipação (concreto) sob o vertedouro
  box(statik, 10, 1.2, len * 0.82, concreteDark, x - 13, -0.7, zMid);
  // v59: saia da bacia até o fundo (antes caixa flutuante: mergulhando
  // por baixo subia por dentro dela)
  box(statik, 10, 7, len * 0.82, concreteDark, x - 13, -4.8, zMid);

  /* ---------- Praia Azul (costa baixa sul de Sentosa) ---------- */
  const beach = new THREE.Group();
  beach.name = 'PraiaAzul';
  group.add(beach);
  const umbrellaColors = [0xdb2777, 0x0d9488, 0xeab308, 0x1d4ed8, 0xea580c, 0x7e22ce];
  const spots: Array<[number, number]> = [
    [-30, 414], [-6, 420], [20, 412], [48, 422], [76, 414], [104, 420], [130, 412],
  ];
  spots.forEach(([bx, bz], i) => {
    const gy = Math.max(getTerrainHeight(bx, bz), 0.4);
    cyl(beach, 0.07, 0.09, 3.0, M(0xf1f5f9, 0.5, 0.3), bx, gy + 1.5, bz, 7);
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 1.1, 12, 1, true),
      M(umbrellaColors[i % umbrellaColors.length], 0.75, 0.02));
    shade.position.set(bx, gy + 3.15, bz);
    shade.castShadow = true;
    beach.add(shade);
    box(beach, 2.6, 0.09, 1.3, M(umbrellaColors[(i + 3) % umbrellaColors.length], 0.9, 0),
      bx + 1.8, gy + 0.08, bz + 0.8, i * 0.4);
  });
  // posto de salva-vidas
  const lgY = Math.max(getTerrainHeight(62, 404), 0.4);
  for (const [lx, lz] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]] as const) {
    cyl(beach, 0.14, 0.18, 3.6, M(0x7c4a21, 0.85, 0), 62 + lx, lgY + 1.8, 404 + lz, 7);
  }
  box(beach, 4.4, 2.4, 3.4, M(0xf8fafc, 0.7, 0.02), 62, lgY + 4.8, 404);
  box(beach, 5.0, 0.35, 4.0, M(0xb91c1c, 0.65, 0.05), 62, lgY + 6.2, 404);
  box(beach, 3.4, 1.1, 0.15, M(0x0ea5e9, 0.15, 0.4), 62, lgY + 5.1, 405.78);

  mergeStaticGroupMeshes(statik, undefined, 90);
  mergeStaticGroupMeshes(detail, undefined, 90);
  mergeStaticGroupMeshes(beach, undefined, 90);

  const update = (elapsed: number, cameraPos?: { x: number; z: number }): void => {
    if (cameraPos) {
      const d = Math.hypot(cameraPos.x - x, cameraPos.z - zMid);
      detail.visible = d < 420;
      spillGroup.visible = d < 520;
    }
    const pulse = 0.66 + Math.sin(elapsed * 2.7) * 0.1;
    waterMat.opacity = pulse;
    sheets.forEach((sheet, i) => {
      sheet.scale.y = 1 + Math.sin(elapsed * 3.1 + i * 1.7) * 0.035;
    });
    foams.forEach((foam, i) => {
      const s = 1 + Math.sin(elapsed * 1.9 + i * 0.9) * 0.08;
      foam.scale.set(s, 1.5 * s, 1);
    });
  };
  const meshCount = (): number => {
    let n = 0;
    group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n += 1; });
    return n;
  };
  return { group, update, meshCount };
}
