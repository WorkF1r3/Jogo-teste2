// v48: estradas niveladas, rotatórias, faixas de pedestre, pontezinha
// de relevo e velocidades controladas. Prints reais do Erick (Peak/
// Mercado): placas de asfalto levantadas cortando o personagem no meio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ROAD_SEGMENTS, getBaseTerrainHeight, getBridgeDeckHeightAt,
  getRoadRoundabouts, getRoadSurfaceHeight, getTerrainHeight,
} from '../src/map/terrain.ts';
import {
  SPRINT_SPEED, SWIM_SPRINT_SPEED, WALK_SPEED, createVehicleStates,
  generateWorldBlueprint, getVehicleSpecs, sampleSupportHeight,
  stepGroundVehicle,
} from '../src/map/worldData.ts';
import { groundMoveSpeed, normalizeMoveInput } from '../src/movement.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('v48 rotatórias em todos os cruzamentos de 3+ ruas, incl. Peak/Bima', () => {
  const roundabouts = getRoadRoundabouts();
  assert.ok(roundabouts.length >= 24, `${roundabouts.length} rotatórias`);
  for (const id of ['peak', 'bimaCross', 'bimaNorth', 'capeTownSouth', 'bridgeNorth']) {
    const r = roundabouts.find((x) => x.id === id);
    assert.ok(r, `rotatória ${id}`);
    assert.ok(r.degree >= 3 && r.outerRadius >= 8.4 && r.islandRadius >= 3.1);
    assert.ok(r.outerRadius - r.islandRadius >= 5.2, `${id}: pista larga p/ carro contornar`);
  }
  // Nenhuma ilha de rotatória embaixo de rampa de ponte (laje sobre pista).
  for (const r of roundabouts) {
    for (let a = 0; a < Math.PI * 2; a += 0.2) {
      for (let rad = r.islandRadius + 0.4; rad < r.outerRadius; rad += 0.5) {
        const x = r.x + Math.cos(a) * rad;
        const z = r.z + Math.sin(a) * rad;
        const deck = getBridgeDeckHeightAt(x, z);
        if (deck !== null) {
          assert.ok(Math.abs(deck - getRoadSurfaceHeight(x, z)) <= 0.05,
            `${r.id}: tabuleiro de ponte sobre a rotatória`);
        }
      }
    }
  }
});

test('v48 asfalto visual = terreno nivelado: sem laje flutuante nem degrau', () => {
  let maxDiff = 0;
  let maxStep = 0;
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    let prev = null;
    for (let d = 0; d <= len; d += 1) {
      const x = seg.x1 + ((seg.x2 - seg.x1) * d) / len;
      const z = seg.z1 + ((seg.z2 - seg.z1) * d) / len;
      const surf = getRoadSurfaceHeight(x, z);
      assert.ok(surf !== null && surf > 1.5, `${seg.from}->${seg.to} sem apoio em terra`);
      maxDiff = Math.max(maxDiff, Math.abs(surf - getTerrainHeight(x, z)));
      if (prev !== null) maxStep = Math.max(maxStep, Math.abs(surf - prev));
      prev = surf;
    }
  }
  assert.ok(maxDiff <= 0.1, `asfalto a no máx. ${maxDiff.toFixed(3)}m do terreno nivelado`);
  assert.ok(maxStep <= 0.24, `maior variação ${maxStep.toFixed(3)}m em 1m (rampa, não degrau)`);
});

test('v48 apoio físico = asfalto visual nas rotatórias e transição grama suave', () => {
  const bp = generateWorldBlueprint();
  let maxSupportDiff = 0;
  let maxRoundJump = 0;
  for (const r of getRoadRoundabouts()) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 24) {
      let prev = null;
      for (let rad = r.islandRadius + 0.4; rad <= r.outerRadius; rad += 0.5) {
        const x = r.x + Math.cos(a) * rad;
        const z = r.z + Math.sin(a) * rad;
        const surf = getRoadSurfaceHeight(x, z);
        const sup = sampleSupportHeight(x, surf + 0.2, z, bp.colliders, 1.45);
        maxSupportDiff = Math.max(maxSupportDiff, Math.abs(sup.y - surf));
        if (prev !== null) maxRoundJump = Math.max(maxRoundJump, Math.abs(surf - prev));
        prev = surf;
      }
    }
    // ilha central: pé sobe no meio-fio/grama, sem afundar
    const island = sampleSupportHeight(r.x + r.islandRadius * 0.6, r.elevation + 0.1, r.z, bp.colliders, 1.45);
    assert.ok(Math.abs(island.y - (r.elevation + 0.3)) < 0.02, `${r.id}: apoio na ilha`);
    assert.ok(bp.colliders.cylinders.some((c) => c.tag === `rotatoria-${r.id}`), `${r.id}: colisão da ilha`);
  }
  assert.ok(maxSupportDiff <= 0.12, `apoio difere do visual no máx. ${maxSupportDiff.toFixed(3)}m`);
  assert.ok(maxRoundJump <= 0.02, `sem degrau dentro da rotatória (${maxRoundJump.toFixed(4)}m/0,5m)`);

  // Atravessando a borda grama->asfalto: nenhuma parede de laje.
  let maxTrans = 0;
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    const dx = (seg.x2 - seg.x1) / len;
    const dz = (seg.z2 - seg.z1) / len;
    for (let d = 14; d < len - 14; d += 12) {
      let prev = null;
      for (let off = -seg.halfWidth - 6; off <= seg.halfWidth + 6; off += 0.5) {
        const x = seg.x1 + dx * d - dz * off;
        const z = seg.z1 + dz * d + dx * off;
        const y = getRoadSurfaceHeight(x, z) ?? getTerrainHeight(x, z);
        if (prev !== null) maxTrans = Math.max(maxTrans, Math.abs(y - prev));
        prev = y;
      }
    }
  }
  assert.ok(maxTrans <= 0.2, `borda grama/asfalto suave (${maxTrans.toFixed(3)}m/0,5m)`);
});

test('v48 carro contorna a rotatória sem bater na ilha nem afundar', () => {
  const bp = generateWorldBlueprint();
  for (const kind of ['pickup', 'moto', 'sports']) {
    const [v] = createVehicleStates([
      { id: 'teste', kind, name: 'Teste', x: 54, z: -48, rotY: 0, color: 0, seats: 2 },
    ]);
    v.occupied = true;
    let minIsland = Infinity;
    for (let i = 0; i < 30 * 14 && v.z <= 4; i++) {
      const target = v.z < -24 ? { x: 54.5, z: -24 } : { x: 54, z: 8 };
      const desired = Math.atan2(target.x - v.x, target.z - v.z);
      let diff = desired - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, -diff * 1.8));
      stepGroundVehicle(v, 0.75, steer, false, false, 1 / 30, bp.colliders);
      minIsland = Math.min(minIsland, Math.hypot(v.x - 48, v.z + 24));
    }
    assert.ok(v.z > 4, `${kind} saiu da rotatória (z=${v.z.toFixed(1)})`);
    assert.ok(minIsland > 5.6, `${kind} contornou a ilha (dist. mín. ${minIsland.toFixed(1)}m)`);
    assert.equal(v.sunkInWater, false);
    assert.ok(Math.abs(v.y - 5.64) < 0.15, `${kind} no nível do asfalto (y=${v.y.toFixed(2)})`);
  }
});

test('v48 visual: zebra, retenção, placas, ilha e pontezinha de relevo', () => {
  const builder = read('src/map/builders/terrainBuilder.ts');
  assert.match(builder, /addCrosswalk/, 'faixa de pedestre nas bocas');
  assert.match(builder, /linhas de retenção/, 'linha de retenção dos dois lados');
  assert.match(builder, /addYieldSign/, 'placa de preferência');
  assert.match(builder, /ilha central: meio-fio de concreto \+ grama \+ flores/);
  assert.match(builder, /faixa circular tracejada da pista da rotatória/);
  assert.match(builder, /placa central azul de rotatória/);
  assert.match(builder, /Pontezinha\/muro de relevo/, 'contenção onde a pista passa alta');
  assert.match(builder, /pilar da pontezinha de relevo/);
  assert.match(builder, /getBaseTerrainHeight\(ex, ez\)/, 'relevo medido no terreno cru');
  const main = read('src/main.ts');
  assert.match(main, /rotatórias no mapa grande/);
  assert.match(main, /rotatórias no minimapa local/);
  // Existe trecho real em que a contenção é necessária (não é só código morto).
  let relief = 0;
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    for (let d = 10; d < len - 10; d += 9) {
      const x = seg.x1 + ((seg.x2 - seg.x1) * d) / len;
      const z = seg.z1 + ((seg.z2 - seg.z1) * d) / len;
      if (getRoadSurfaceHeight(x, z) - getBaseTerrainHeight(x, z) >= 0.55) relief++;
    }
  }
  assert.ok(relief > 0, 'há trechos de relevo com contenção');
});

test('v48 personagem: rápido porém controlado, sem ficar lento', () => {
  assert.equal(WALK_SPEED, 4.7);
  assert.equal(SPRINT_SPEED, 6.9); // 25 km/h (antes 10,5 m/s = 38 km/h)
  assert.ok(SWIM_SPRINT_SPEED <= 6.5);
  const full = normalizeMoveInput(0, 1);
  assert.ok(Math.abs(groundMoveSpeed(full, { stance: 'stand' }) - 6.9) < 1e-9);
  assert.ok(groundMoveSpeed(full, { stance: 'crouch' }) >= 2.7);
  assert.ok(groundMoveSpeed(full, { stance: 'prone' }) >= 1.6);
  assert.ok(groundMoveSpeed(full, { stance: 'stand', firing: true }) <= 4.5);
});

test('v48 veículos: velocidade/aceleração/freio/curva controlados', () => {
  const expected = {
    sports: 23, moto: 22, pickup: 18, jeep: 17.5,
    tuktuk: 15, truck: 15, boat: 17, helicopter: 24,
  };
  for (const [kind, top] of Object.entries(expected)) {
    const spec = getVehicleSpecs(kind);
    assert.equal(spec.topSpeed, top, `${kind} topo ${Math.round(top * 3.6)} km/h`);
    assert.ok(spec.accel <= 11 && spec.brake >= 12, `${kind} acelera/freia controlado`);
    assert.ok(spec.turnRate <= 1.9, `${kind} curva sem girar de repente`);
  }
  const world = read('src/map/worldData.ts');
  assert.match(world, /highSpeedCalm/, 'direção mansa em velocidade');
  assert.match(world, /1\.12/, 'boost moderado');

  // Freio de verdade: esportivo no topo para em poucos metros.
  const bp = generateWorldBlueprint();
  const [v] = createVehicleStates([
    { id: 'teste', kind: 'sports', name: 'Teste', x: 54, z: -80, rotY: 0, color: 0, seats: 2 },
  ]);
  v.occupied = true;
  for (let i = 0; i < 150; i++) stepGroundVehicle(v, 1, 0, false, false, 1 / 30, bp.colliders);
  assert.ok(v.speed > 22 && v.speed <= 23, `topo controlado (${v.speed.toFixed(1)} m/s)`);
  const z0 = v.z;
  for (let i = 0; i < 150 && v.speed > 0.1; i++) {
    stepGroundVehicle(v, -1, 0, false, false, 1 / 30, bp.colliders);
  }
  assert.ok(v.z - z0 < 13, `freou em ${(v.z - z0).toFixed(1)}m`);
});

test('identidade v48: versionCode 53, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="53"/);
  assert.match(manifest, /48\.0-estradas-rotatorias-velocidade/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /screenOrientation="sensorLandscape"/);
  assert.match(read('package.json'), /48\.0\.0-estradas-rotatorias-velocidade/);
  assert.match(read('src/main.ts'), /v48\.0 · Estradas, Rotatórias e Velocidade Controlada/);
});
