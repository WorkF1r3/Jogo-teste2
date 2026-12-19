// v61: voo do helicóptero/caça andando e travando (Erick) + pista da
// base piscando na divisa de duas cores + varredura de sobreposição
// coplanar no mapa inteiro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  VEHICLES, buildWorldColliders, createVehicleStates,
  stepFighterJet, stepHelicopter,
} from '../src/map/worldData.ts';
import { AIRPORT_CENTER, AIRPORT_LAYOUT } from '../src/map/terrain.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const cols = buildWorldColliders();
const heliDef = VEHICLES.find((v) => v.kind === 'helicopter');
const jetDef = VEHICLES.find((v) => v.kind === 'fighter');

function flyHeli(dts) {
  const heli = createVehicleStates([heliDef])[0];
  heli.occupied = true; heli.rotorSpeed = 1;
  heli.x = 48; heli.z = -200; heli.y = 70; heli.yaw = 0;
  for (const dt of dts) stepHelicopter(heli, 1, 0.3, 0, 0, false, dt, cols, 0.4);
  return heli;
}
function flyJet(dts) {
  const jet = createVehicleStates([jetDef])[0];
  jet.occupied = true; jet.rotorSpeed = 1;
  jet.x = AIRPORT_CENTER.x + AIRPORT_LAYOUT.runway.x;
  jet.z = AIRPORT_CENTER.z + 72; jet.y = AIRPORT_CENTER.groundY + 0.16;
  jet.yaw = Math.PI;
  for (const dt of dts) stepFighterJet(jet, 1, 0.2, 1, false, dt, cols);
  return jet;
}
const repeat = (dt, seconds) => Array.from({ length: Math.round(seconds / dt) }, () => dt);
const jitter = (seconds) => {
  const out = []; let t = 0; let i = 0;
  const pattern = [1 / 120, 1 / 60, 1 / 90, 1 / 30, 1 / 120, 1 / 45];
  while (t < seconds) { const dt = pattern[i++ % pattern.length]; out.push(dt); t += dt; }
  return out;
};

test('v62 identidade vc67 instala por cima, landscape', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /android:versionCode="68"/);
  assert.match(m, /63\.0-personagem-movimento-combate/);
  assert.match(m, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(m, /sensorLandscape/);
});

test('v61 helicóptero: mesmo voo em 30/60/120 FPS e dt tremendo', () => {
  const ref = flyHeli(repeat(1 / 60, 3));
  for (const [name, dts] of [['30fps', repeat(1 / 30, 3)], ['120fps', repeat(1 / 120, 3)], ['jitter', jitter(3)]]) {
    const h = flyHeli(dts);
    const drift = Math.hypot(h.x - ref.x, h.y - ref.y, h.z - ref.z);
    assert.ok(drift < 2.5, `${name}: deriva ${drift.toFixed(2)}m do voo a 60fps`);
    assert.ok(Math.abs(h.speed - ref.speed) < 2, `${name}: velocidade ${h.speed} vs ${ref.speed}`);
  }
  assert.ok(ref.z > -200 + 25, `voou p/ frente: z ${ref.z}`);
});

test('v61 caça: decola igual em dt variável, sem salto', () => {
  const ref = flyJet(repeat(1 / 60, 6));
  assert.ok(ref.y > AIRPORT_CENTER.groundY + 8, `decolou: y ${ref.y}`);
  for (const [name, dts] of [['30fps', repeat(1 / 30, 6)], ['120fps', repeat(1 / 120, 6)], ['jitter', jitter(6)]]) {
    const j = flyJet(dts);
    const drift = Math.hypot(j.x - ref.x, j.y - ref.y, j.z - ref.z);
    assert.ok(drift < 6, `${name}: deriva ${drift.toFixed(2)}m do voo a 60fps`);
    assert.ok(j.y > AIRPORT_CENTER.groundY + 8, `${name}: decolou y ${j.y}`);
  }
});

test('v61 helicóptero raspando em parede desliza, não trava nem quebra', () => {
  // parede alta sintética a leste; heli voa p/ frente encostado nela
  const wall = { minX: 60, maxX: 64, minY: 0, maxY: 90, minZ: -260, maxZ: -140, tag: 'teste' };
  const testCols = { walls: [wall], cylinders: [], slabs: [], ramps: [], dynamicVehicles: [] };
  const heli = createVehicleStates([heliDef])[0];
  heli.occupied = true; heli.rotorSpeed = 1;
  heli.x = 58; heli.z = -240; heli.y = 70; heli.yaw = 0; // frente +Z, parede à direita (-X é direita? frente+Z direita=-X)
  heli.speed = 20; heli.strafeSpeed = -14; // empurrando contra a parede (+X)
  const hp0 = heli.hp;
  for (let i = 0; i < 180; i++) stepHelicopter(heli, 1, 0, 0, 0, false, 1 / 60, testCols, -1);
  assert.ok(heli.z > -240 + 30, `deslizou p/ frente raspando: z ${heli.z}`);
  assert.ok(heli.x <= 60 - 2.3, `não entrou na parede: x ${heli.x}`);
  assert.ok(heli.hp >= hp0 - 50, `raspar não quebra frame a frame: hp ${heli.hp}`);
  assert.ok(heli.speed > 8, `não travou: velocidade ${heli.speed}`);
});

test('v61 caça raspando em hangar desliza sem perder tudo', () => {
  const wall = { minX: 60, maxX: 64, minY: 0, maxY: 90, minZ: -260, maxZ: -140, tag: 'teste' };
  const testCols = { walls: [wall], cylinders: [], slabs: [], ramps: [], dynamicVehicles: [] };
  const jet = createVehicleStates([jetDef])[0];
  jet.occupied = true; jet.rotorSpeed = 1;
  jet.x = 57.5; jet.z = -240; jet.y = 70; jet.yaw = 0.12; jet.speed = 40;
  for (let i = 0; i < 120; i++) stepFighterJet(jet, 1, 0, 0, false, 1 / 60, testCols);
  assert.ok(jet.z > -240 + 40, `seguiu voando raspando: z ${jet.z}`);
  assert.ok(jet.x <= 60 - 2.9, `não entrou na parede: x ${jet.x}`);
  assert.ok(jet.speed > 15, `não travou: velocidade ${jet.speed}`);
});

test('v61 câmera de voo com feed-forward, sem encaixe por atraso', () => {
  const src = read('src/match.ts');
  assert.match(src, /camPrevClear/, 'acompanha deslocamento do alvo');
  assert.doesNotMatch(src, /camera\.position\.distanceTo\(clear\) > 3\.2/,
    'encaixe antigo por atraso removido');
  assert.match(src, /lastRotorLevelSent/, 'som do rotor só quando muda');
});

test('v61 pavimento da base sem sobreposição coplanar', () => {
  const src = read('src/map/builders/airportBuilder.ts');
  // pátio começa onde a taxiway termina (-0,5), não invadi 12,5 m
  assert.match(src, /box\(statik, 41\.5, 0\.12, L\.apron\.length, apronMat, 20\.25/);
  assert.doesNotMatch(src, /box\(statik, L\.apron\.width, 0\.12/);
  // ligações só pista→taxiway, sem invadir taxiway/pátio no mesmo topo
  assert.match(src, /box\(statik, 13\.5, 0\.12, 13, asphalt, -22\.25/);
});

test('v61 crista da barragem e pisos sem divisa piscando', () => {
  const dam = read('src/map/builders/damBuilder.ts');
  assert.match(dam, /deckY \+ 7\.5/, 'parede abaixo do asfalto da crista');
  const st = read('src/map/builders/structuresBuilder.ts');
  assert.match(st, /interiorTile:[\s\S]{0,300}polygonOffset: true/,
    'laje do 1º andar com offset sobre topo de parede');
  assert.match(st, /concrete:[\s\S]{0,400}polygonOffset: true/,
    'concreto com offset sobre topo de parede');
});
