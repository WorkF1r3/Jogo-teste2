// v51: asfalto dos antigos cruzamentos/rotatórias melhorado, controles
// do avião/helicóptero sem inversão e marcador com rota/distância.
// Pedidos do Erick: "quando boto o avião pro lado ele vai pro outro";
// marcador igual BR mobile fica marcado, distância em metros e rota
// pelo asfalto ou p/ qualquer canto (minimapa/mapa grande/HUD).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  ROAD_NODES, ROAD_SEGMENTS, getBridgeDeckHeightAt, getRoadJunctions, getRoadSurfaceHeight,
  getTerrainHeight,
} from '../src/map/terrain.ts';
import {
  VEHICLES, buildWorldColliders, createVehicleStates, sampleSupportHeight,
  stepFighterJet, stepGroundVehicle, stepHelicopter,
} from '../src/map/worldData.ts';
import { markerArrowDeg, planMarkerRoute } from '../src/minimapLogic.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// Direita da tela com câmera atrás e frente +Z do veículo.
const screenRight = (yaw) => ({ x: -Math.cos(yaw), z: Math.sin(yaw) });
const dotRight = (yaw, dx, dz) => {
  const r = screenRight(yaw);
  return dx * r.x + dz * r.z;
};

test('v51 helicóptero: joystick p/ direita desliza p/ direita da tela', () => {
  const cols = buildWorldColliders();
  const def = VEHICLES.find((v) => v.kind === 'helicopter');
  for (const strafe of [1, -1]) {
    const heli = createVehicleStates([def])[0];
    heli.occupied = true; heli.rotorSpeed = 1;
    heli.x = 48; heli.z = 0; heli.y = 70; heli.yaw = 0; // frente +Z
    const x0 = heli.x; const z0 = heli.z;
    for (let i = 0; i < 90; i++) {
      stepHelicopter(heli, 0, 0, 0, 0, false, 1 / 30, cols, strafe);
    }
    const side = dotRight(0, heli.x - x0, heli.z - z0);
    assert.ok(side * strafe > 8,
      `strafe ${strafe}: deslocamento p/ direita da tela = ${side.toFixed(1)}m`);
    assert.ok(heli.roll * strafe > 0.05,
      `inclina p/ o lado do deslize: roll ${heli.roll}`);
    assert.ok(Math.abs(heli.yaw) < 0.01, 'nariz mantém no lateral');
  }
  // girar p/ direita: nariz aponta p/ direita da tela e inclina junto
  const heli = createVehicleStates([def])[0];
  heli.occupied = true; heli.rotorSpeed = 1;
  heli.x = 48; heli.z = 0; heli.y = 70; heli.yaw = 0;
  for (let i = 0; i < 18; i++) stepHelicopter(heli, 0, 1, 0, 0, false, 1 / 30, cols, 0);
  assert.ok(dotRight(0, Math.sin(heli.yaw), Math.cos(heli.yaw)) > 0.5,
    `nariz p/ direita: yaw ${heli.yaw}`);
  assert.ok(heli.roll > 0.05, `bank p/ direita: roll ${heli.roll}`);
});

test('v51 caça: virar p/ lado vai p/ esse lado, inclinando junto', () => {
  const cols = buildWorldColliders();
  const def = VEHICLES.find((v) => v.kind === 'fighter');
  for (const turn of [1, -1]) {
    const jet = createVehicleStates([def])[0];
    jet.occupied = true; jet.rotorSpeed = 1;
    jet.x = 48; jet.z = 0; jet.y = 90; jet.yaw = 0; jet.speed = 42;
    const x0 = jet.x; const z0 = jet.z;
    for (let i = 0; i < 90; i++) stepFighterJet(jet, 1, turn, 0, false, 1 / 60, cols);
    const side = dotRight(0, jet.x - x0, jet.z - z0);
    assert.ok(side * turn > 4,
      `turn ${turn}: deslocamento p/ direita da tela = ${side.toFixed(1)}m`);
    assert.ok(dotRight(0, Math.sin(jet.yaw), Math.cos(jet.yaw)) * turn > 0.4,
      `nariz p/ o lado comandado: yaw ${jet.yaw}`);
    assert.ok(jet.roll * turn > 0.3,
      `bank p/ o lado da curva: roll ${jet.roll}`);
  }
  const match = read('src/match.ts');
  assert.ok(match.includes('this.yaw -= this.moveX * 0.62 * dt'),
    'segurar joystick gira a câmera junto (curva não para no meio)');
  assert.ok(match.includes('heliCameraInputs'),
    'joystick do helicóptero relativo à câmera');
  assert.ok(match.includes("v.def.kind !== 'helicopter' && v.def.kind !== 'fighter'"),
    'câmera de voo não briga com o piloto');
});

test('v51 moto inclina p/ dentro da curva', () => {
  const cols = buildWorldColliders();
  const def = VEHICLES.find((v) => v.kind === 'moto');
  const moto = createVehicleStates([def])[0];
  moto.occupied = true; moto.x = 48; moto.z = 0; moto.yaw = 0; moto.speed = 12;
  for (let i = 0; i < 60; i++) stepGroundVehicle(moto, 1, 1, false, false, 1 / 60, cols);
  assert.ok(dotRight(0, Math.sin(moto.yaw), Math.cos(moto.yaw)) > 0.2,
    'moto virou p/ direita');
  assert.ok(moto.roll > 0.05, `inclinou p/ direita: roll ${moto.roll}`);
});

const ROUTE_NODES = [...ROAD_NODES, { id: 'oilRigDeck', x: -292, z: 72 }];
const ROUTE_SEGMENTS = [
  ...ROAD_SEGMENTS,
  { from: 'bridgeNorth', to: 'bridgeSouth', x1: 48, z1: 162, x2: 48, z2: 312, isBridge: true },
  { from: 'renanEast', to: 'renanEastBank', x1: -46, z1: 72, x2: -8, z2: 72, isBridge: true },
  { from: 'renanNorth', to: 'renanNorthBank', x1: -84, z1: 36, x2: -84, z2: 12, isBridge: true },
  { from: 'renanWest', to: 'oilRigDeck', x1: -122, z1: 72, x2: -292, z2: 72, isBridge: true },
];

test('v51 marcador: rota pelo asfalto e pela Ponte Sul, com distância', () => {
  const route = planMarkerRoute(
    { x: 48, z: 42 }, { x: 48, z: 346 },
    ROUTE_NODES, ROUTE_SEGMENTS, getTerrainHeight,
  );
  assert.ok(Math.round(route.straightM) === 304, `reta ${route.straightM}`);
  assert.ok(route.routeM >= route.straightM - 1 && route.routeM < 430,
    `rota ${Math.round(route.routeM)}m (sem volta absurda pelo parque)`);
  assert.equal(route.mostlyRoad, true, 'maior parte pelo asfalto/ponte');
  assert.ok(route.points.some((p, i) => i > 0
    && Math.abs(p.x - 48) < 6 && Math.abs(route.points[i - 1].x - 48) < 6
    && route.points[i - 1].z < 220 && p.z > 280),
    'trecho da rota atravessa a Ponte Sul');
  // qualquer canto fora da rua: trecho final pelo campo até o pin
  const corner = planMarkerRoute(
    { x: 48, z: -24 }, { x: 120, z: -170 },
    ROUTE_NODES, ROUTE_SEGMENTS, getTerrainHeight,
  );
  const last = corner.points[corner.points.length - 1];
  assert.deepEqual(last, { x: 120, z: -170 });
  assert.ok(corner.routeM >= corner.straightM);
  // canto pertinho: direto, sem desvio p/ rua
  const near = planMarkerRoute(
    { x: 0, z: 0 }, { x: 30, z: 40 },
    ROUTE_NODES, ROUTE_SEGMENTS, getTerrainHeight,
  );
  assert.equal(near.points.length, 2);
  assert.ok(Math.abs(near.routeM - 50) < 0.1);
});

test('v51 marcador no HUD/minimapa/mapa grande fica marcado', () => {
  const main = read('src/main.ts');
  for (const token of [
    'planMarkerRoute', 'drawMarkerRoute', 'markerArrowDeg',
    'MARKER_ROUTE_SEGMENTS', "from: 'bridgeNorth', to: 'bridgeSouth'",
    'rota ${Math.round(route.routeM)}m', 'marker-arrow',
    'pin grudado na borda do minimapa', 'toque na marca p/ remover',
    'fechar o mapa não apaga',
  ]) assert.ok(main.includes(token), token);
  // seta: câmera olhando +Z (yaw PI), alvo frente-direita da tela = +45°
  assert.ok(Math.abs(markerArrowDeg({ x: 0, z: 0 }, Math.PI, { x: -10, z: 10 }) - 45) < 0.1);
  assert.ok(Math.abs(markerArrowDeg({ x: 0, z: 0 }, Math.PI, { x: 10, z: 10 }) + 45) < 0.1);
  assert.ok(Math.abs(markerArrowDeg({ x: 0, z: 0 }, Math.PI, { x: 0, z: 10 })) < 0.1);
});

test('v51 cruzamento: formato das bocas, sem disco/anel de rotatória', () => {
  const builder = read('src/map/builders/terrainBuilder.ts');
  for (const token of [
    'CruzamentoAsfaltoContinuo', 'mouthLen', 'cornerR',
    'Linha de borda branca só nos cantos',
    'SEM trim nas pontas', 'radius + 6.6',
  ]) assert.ok(builder.includes(token), token);
  assert.doesNotMatch(builder, /paintYellowMat/, 'sem anel amarelo de rotatória');
  assert.doesNotMatch(builder, /arco amarelo/, 'sem arco de rotatória');
  const textures = read('src/map/textures.ts');
  assert.match(textures, /asphaltPadAlbedo = finalizeTexture\(roadPadCanvas, true, maxAniso, 1, 1\)/,
    'textura do cruzamento na mesma escala da rua');
  // apoio = asfalto atravessando o centro, sem degrau (campo único)
  const bpCols = buildWorldColliders();
  let maxJump = 0;
  for (const j of getRoadJunctions().filter((x) => x.degree >= 3)) {
    for (const [dx, dz] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]]) {
      let prev = null;
      for (let d = -j.radius; d <= j.radius; d += 0.5) {
        const x = j.x + dx * d; const z = j.z + dz * d;
        const roadSurf = getRoadSurfaceHeight(x, z) ?? -Infinity;
        const surf = Math.max(roadSurf, getBridgeDeckHeightAt(x, z) ?? -Infinity);
        assert.ok(Number.isFinite(surf), `${j.id} sem asfalto`);
        const sup = sampleSupportHeight(x, surf + 0.2, z, bpCols, 1.45);
        assert.ok(Math.abs(sup.y - surf) <= 0.12, `${j.id} apoio vs asfalto`);
        if (prev !== null) maxJump = Math.max(maxJump, Math.abs(roadSurf - prev));
        prev = roadSurf;
      }
    }
  }
  assert.ok(maxJump <= 0.05, `sem degrau: maior salto ${maxJump.toFixed(3)}m`);
});

test('v51 identidade: vc58, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="68"/);
  assert.match(manifest, /63\.0-personagem-movimento-combate/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /63\.0\.0-personagem-movimento-combate/);
});
