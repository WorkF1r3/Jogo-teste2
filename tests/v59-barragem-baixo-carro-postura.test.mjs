// v59: barragem parte de baixo sólida, carro bate com a caixa inteira,
// câmera não corta em árvore/carro, agachado/deitado/nado corrigidos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  generateWorldBlueprint, resolveWorldCollisions, moveWithWorldCollision,
  stanceCollider, cameraClearFraction, vehicleObbPushFromAabb,
  vehicleObbPushFromCylinder, vehicleObbPushFromObb, createVehicleStates,
  stepGroundVehicle, sampleSupportHeight, vehicleDriverSeat, getVehicleColliderDims,
} from '../src/map/worldData.ts';
import { swimStep, SWIM_SURFACE_Y, OXYGEN_MAX } from '../src/matchLogic.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const bp = generateWorldBlueprint();
const col = bp.colliders;

test('v59 identidade vc64 instala por cima, landscape', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /android:versionCode="68"/);
  assert.match(m, /63\.0-personagem-movimento-combate/);
  assert.match(m, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(m, /sensorLandscape/);
  assert.ok(read('src/main.ts').includes('v63.0 · Personagem, Movimento e Combate'));
});

test('v59 barragem baixo: talude/contraforte/bacia/vertedouro sólidos', () => {
  const inside = (x, y, z) => col.walls.some((w) =>
    x >= w.minX && x <= w.maxX && y >= w.minY && y <= w.maxY && z >= w.minZ && z <= w.maxZ)
    || col.cylinders.some((c) => Math.hypot(x - c.x, z - c.z) <= c.radius
      && y >= c.minY && y <= c.maxY);
  // parede nas pontas (antes parava 4m antes)
  assert.ok(inside(-158, 2, 2), 'parede ponta norte');
  assert.ok(inside(-158, 2, 148), 'parede ponta sul');
  // talude oeste embaixo (nadando/mergulhando)
  assert.ok(inside(-166, 0, 75), 'talude y0');
  assert.ok(inside(-167.5, 3, 75), 'talude y3');
  assert.ok(inside(-164.5, 6.5, 75), 'talude y6,5');
  // contraforte (z=12+18k)
  assert.ok(inside(-167.5, 1, 48), 'contraforte');
  // bacia de dissipação submersa
  assert.ok(inside(-171, -0.7, 75), 'bacia');
  assert.ok(Math.abs(sampleSupportHeight(-171, 2, 75, col, 3).y - -0.1) < 0.01,
    'apoio no topo da bacia');
  // lâmina do vertedouro
  assert.ok(inside(-167.5, 3, 92), 'vertedouro');
  // torre pende sobre a lagoa (sem coluna invisível) + pilar do pórtico
  assert.ok(!inside(-151.9, 0, 98), 'sem base invisível da torre');
  assert.ok(inside(-153.15, 10, 62), 'pilar do pórtico');
  // nadando de oeste p/ leste embaixo: não atravessa p/ dentro da parede
  const p = { x: -185, y: SWIM_SURFACE_Y, z: 75 };
  moveWithWorldCollision(p, 40, 0, col, 0.42, 1.7);
  assert.ok(p.x < -175.5, `parou na bacia/talude x=${p.x.toFixed(1)}`);
  const d = { x: -185, y: -3.2, z: 75 };
  moveWithWorldCollision(d, 40, 0, col, 0.42, 1.7);
  assert.ok(d.x < -162.8, `mergulhado não entra na parede x=${d.x.toFixed(1)}`);
});

test('v59 carro bate com frente/canto (OBB), não só círculo', () => {
  // pickup hl=2,5: frente a 2,4 do centro encosta na parede
  const wall = { minX: 2.45, maxX: 3.45, minZ: -3, maxZ: 3 };
  const push = vehicleObbPushFromAabb(0, 0, Math.PI / 2, 1.12, 2.5, wall);
  assert.ok(push && push.x < -0.04, `frente empurra p/ trás ${JSON.stringify(push)}`);
  assert.equal(vehicleObbPushFromAabb(0, 0, Math.PI / 2, 1.12, 2.5,
    { minX: 2.7, maxX: 3.7, minZ: -3, maxZ: 3 }), null, 'longe não bate');
  // canto do caminhão em tronco
  const pc = vehicleObbPushFromCylinder(0, 0, 0, 1.4, 3.2, { x: 1.55, z: 3.25, radius: 0.35 });
  assert.ok(pc && Math.hypot(pc.x, pc.z) > 0.05, 'canto bate no tronco');
  // carro x carro parado
  const po = vehicleObbPushFromObb(0, 4.6, 0, 1.12, 2.5,
    { x: 0, z: 0, yaw: 0, hw: 1.12, hl: 2.5 });
  assert.ok(po && po.z > 0.3, `carro parado empurra ${JSON.stringify(po)}`);
});

test('v59 dirigindo rápido contra parede: para fora, sem atravessar', () => {
  const def = bp.vehicles.find((v) => v.kind === 'pickup') ?? bp.vehicles[0];
  const [v] = createVehicleStates([{ ...def, kind: 'pickup', x: 0, z: 0, rotY: Math.PI / 2 }]);
  v.occupied = true; v.seatIndex = 0; v.y = 5; v.speed = 19;
  const cols = {
    walls: [{ minX: 10, maxX: 11, minY: 0, maxY: 12, minZ: -8, maxZ: 8, tag: 'teste' }],
    cylinders: [], slabs: [], ramps: [], dynamicVehicles: [],
  };
  for (let i = 0; i < 240; i++) stepGroundVehicle(v, 1, 0, false, false, 1 / 60, cols);
  assert.ok(v.x + 2.5 <= 10.05, `frente fora da parede x=${v.x.toFixed(2)}`);
  assert.ok(v.lastCollisionDamage >= 0 && v.speed < 19, 'bateu e perdeu velocidade');
});

test('v59 câmera encurta em árvore e carro parado', () => {
  const cols = {
    walls: [], slabs: [], ramps: [],
    cylinders: [{ x: 0, z: -4, radius: 0.5, minY: 0, maxY: 6, tag: 'tronco' }],
    dynamicVehicles: [{ id: 'x', x: 6, y: 0, z: 0, yaw: 0, hw: 1.1, hl: 2.5, h: 1.8 }],
  };
  const fTree = cameraClearFraction({ x: 0, y: 1.6, z: 0 }, { x: 0, y: 2.4, z: -9 }, cols);
  assert.ok(fTree < 0.55, `árvore encurta câmera ${fTree.toFixed(2)}`);
  const fCar = cameraClearFraction({ x: 0, y: 1.2, z: 0 }, { x: 12, y: 1.9, z: 0 }, cols);
  assert.ok(fCar < 0.55, `carro encurta câmera ${fCar.toFixed(2)}`);
});

test('v59 postura: deitado/agachado colidem na altura certa', () => {
  assert.deepEqual(stanceCollider('prone'), { radius: 0.5, height: 0.62 });
  assert.deepEqual(stanceCollider('crouch'), { radius: 0.44, height: 1.24 });
  // vão baixo: laje/parede de y0,8..3 — deitado passa, em pé não
  const cols = {
    walls: [{ minX: 2, maxX: 3, minY: 0.8, maxY: 3, minZ: -3, maxZ: 3, tag: 'vao' }],
    cylinders: [], slabs: [], ramps: [], dynamicVehicles: [],
  };
  const prone = { x: 0, y: 0, z: 0 };
  moveWithWorldCollision(prone, 6, 0, cols,
    stanceCollider('prone').radius, stanceCollider('prone').height);
  assert.ok(prone.x > 3.4, `deitado passa no vão x=${prone.x.toFixed(2)}`);
  const stand = { x: 0, y: 0, z: 0 };
  moveWithWorldCollision(stand, 6, 0, cols,
    stanceCollider('stand').radius, stanceCollider('stand').height);
  assert.ok(stand.x < 1.7, `em pé bate no vão x=${stand.x.toFixed(2)}`);
  const match = read('src/match.ts');
  assert.match(match, /canRaiseTo\(1\.7\)/, 'só levanta com espaço');
  assert.match(match, /deitado levanta p\/ agachado/, 'prone -> crouch');
});

test('v59 nado: superfície respira, mergulho gasta oxigênio, volta', () => {
  let y = SWIM_SURFACE_Y; let vy = 0; let ox = OXYGEN_MAX;
  for (let i = 0; i < 180; i++) {
    const st = swimStep(y, vy, ox, -7, 0, 1 / 60);
    y = st.y; vy = st.vy; ox = st.oxygen;
    assert.equal(st.underwater, false, 'superfície cabeça fora');
  }
  assert.equal(ox, OXYGEN_MAX);
  for (let i = 0; i < 240; i++) {
    const st = swimStep(y, vy, ox, -7, -1, 1 / 60);
    y = st.y; vy = st.vy; ox = st.oxygen;
  }
  assert.ok(y < SWIM_SURFACE_Y - 2.2 && ox < OXYGEN_MAX - 5,
    `mergulhou y=${y.toFixed(2)} ox=${ox.toFixed(0)}`);
  for (let i = 0; i < 300; i++) {
    const st = swimStep(y, vy, ox, -7, 1, 1 / 60);
    y = st.y; vy = st.vy; ox = st.oxygen;
  }
  assert.ok(Math.abs(y - SWIM_SURFACE_Y) < 0.12 && ox > 90,
    `voltou e respirou y=${y.toFixed(2)} ox=${ox.toFixed(0)}`);
  const match = read('src/match.ts');
  assert.match(match, /swimBlend/, 'transição suave de nado');
  assert.match(match, /underBlend/, 'transição superfície/submerso');
});

import { getTerrainHeight } from '../src/map/terrain.ts';
import { groundMoveSpeed } from '../src/movement.ts';

test('v59 auditoria: porto desenterrado, pilar da ponte e bacia funda sólidos', () => {
  for (const [x, z] of [[-164, 171.3], [-137, 171.3], [-148, 170], [-148, 180], [-170, 165], [-126, 185]]) {
    assert.ok(getTerrainHeight(x, z) <= 4.3,
      `terreno do cais (${x},${z})=${getTerrainHeight(x, z).toFixed(2)} <= 4.3`);
  }
  assert.ok(col.cylinders.some((c) => c.tag === 'ponte-oceanica-pilar' && c.minY <= -9),
    'pilares da Ponte Oceânica sólidos na água');
  assert.ok(col.walls.some((w) => w.tag === 'barragem-bacia' && w.minY <= -8),
    'bacia sólida até o fundo (não sobe por dentro)');
  assert.ok(!col.cylinders.some((c) => c.tag === 'barragem-torre-base'),
    'sem coluna invisível da torre na lagoa');
});

test('v59 motorista no assento: cabeça abaixo do teto', () => {
  for (const kind of ['sports', 'pickup', 'jeep', 'tuktuk', 'truck']) {
    const seat = vehicleDriverSeat(kind);
    const dims = getVehicleColliderDims(kind);
    assert.ok(seat.y + 0.77 < dims.h + 0.35,
      `${kind}: cabeça ${(seat.y + 0.77).toFixed(2)} x teto ${dims.h}`);
  }
  assert.ok(vehicleDriverSeat('truck').z > 1.5, 'caminhão senta na cabine, não na carga');
});

test('v59 deitado/agachado: trás e lado mais lentos que frente', () => {
  const opts = { stance: 'prone', sprintHeld: false, scoped: false, firing: false, reloading: false };
  const fwd = groundMoveSpeed({ x: 0, y: 1, magnitude: 1, forwardK: 1 }, opts);
  const back = groundMoveSpeed({ x: 0, y: -1, magnitude: 1, forwardK: -1 }, opts);
  const side = groundMoveSpeed({ x: 1, y: 0, magnitude: 1, forwardK: 0 }, opts);
  assert.ok(back < fwd && side < fwd, `frente ${fwd} trás ${back} lado ${side}`);
});

test('v59 z-fighting: faixa/asfalto não piscam (offset+ordem+near)', () => {
  const opt = read('src/map/builders/meshOptimizer.ts');
  assert.match(opt, /polygonOffsetFactor/, 'merge separa por polygonOffset');
  assert.match(opt, /mergedMesh\.renderOrder = bucket\.renderOrder/, 'merge preserva renderOrder');
  const scene = read('src/scene.ts');
  assert.match(scene, /PerspectiveCamera\(58, 1, 0\.3,/, 'near 0,3 p/ precisão de profundidade');
  const dam = read('src/map/builders/damBuilder.ts');
  assert.match(dam, /paintWhite\.polygonOffsetFactor = -8/, 'faixa branca da barragem com offset');
  assert.match(dam, /deckY \+ 0\.1, z\)/, 'faixa acima do asfalto da crista');
  const terr = read('src/map/builders/terrainBuilder.ts');
  assert.match(terr, /surfaceY\(x, z\) \+ 0\.065/, 'linha de borda do cruzamento levantada');
});

import { vehicleSeats, vehicleSeatCount, getVehicleColliderDims as dims59 } from '../src/map/worldData.ts';
test('v59 assentos: exército 4, esportivo/moto 2, pickup Saveiro 2+caçamba', () => {
  assert.equal(vehicleSeatCount('jeep'), 4);
  assert.equal(vehicleSeatCount('sports'), 2);
  assert.equal(vehicleSeatCount('moto'), 2);
  assert.equal(vehicleSeatCount('pickup'), 4);
  const pk = vehicleSeats('pickup');
  assert.ok(pk[2].z < -1.2 && pk[3].z < -1.2, '2 sentados na caçamba atrás');
  assert.ok(dims59('jeep').hl > dims59('sports').hl, 'exército grandão');
  const match = read('src/match.ts');
  assert.match(match, /boardAllyBots/, 'bots aliados sentam');
  assert.match(match, /passengerVehicle/, 'passageiro jogador/online');
  const builder = read('src/map/builders/vehiclesBuilder.ts');
  assert.match(builder, /banco traseiro do exército/, 'banco traseiro visual');
  assert.match(builder, /caçamba aberta com 2 assentos/, 'caçamba Saveiro visual');
  assert.match(builder, /vidro lateral\/traseiro do tuktuk/, 'todos com vidro');
});
