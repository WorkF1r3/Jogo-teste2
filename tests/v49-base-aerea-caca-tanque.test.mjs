// v49: Base Aérea Águia do Sul GRANDE na nova ponta oeste — pista de
// 260 m, hangares enormes com aviões decorativos dentro, aviões de vários
// tipos/tamanhos, tanque decorativo e caça furtivo original pilotável
// que decola, voa pelo mapa, atira e pousa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AIRPORT_CENTER, AIRPORT_LAYOUT, AIRPORT_NAME, getRoadSurfaceHeight,
  getTerrainHeight, getZoneInfo,
} from '../src/map/terrain.ts';
import {
  POIS, VEHICLES, buildWorldColliders, canExitHelicopter,
  createVehicleStates, sampleSupportHeight, stepFighterJet,
} from '../src/map/worldData.ts';
import { BERMUDA_WHOLE_MAP_BOUNDS } from '../src/minimapLogic.ts';
import { resolveBrMap } from '../src/modesLogic.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('v49 aeroporto é GRANDE: pista 260m, 3 hangares enormes, cerca ampla', () => {
  assert.ok(AIRPORT_LAYOUT.runway.length >= 250);
  assert.ok(AIRPORT_LAYOUT.runway.width >= 30);
  assert.equal(AIRPORT_LAYOUT.hangars.length, 3);
  for (const h of AIRPORT_LAYOUT.hangars) {
    assert.ok(h.w >= 54 && h.d >= 42 && h.h >= 16, `hangar ${h.w}x${h.d}x${h.h}`);
  }
  const f = AIRPORT_LAYOUT.fence;
  assert.ok(f.maxX - f.minX >= 160 && f.maxZ - f.minZ >= 270);
  assert.equal(AIRPORT_NAME, 'Base Aérea Águia do Sul');
  assert.match(getZoneInfo(AIRPORT_CENTER.x, AIRPORT_CENTER.z).name, /BASE AÉREA/);
  assert.ok(BERMUDA_WHOLE_MAP_BOUNDS.minX <= AIRPORT_CENTER.x + f.minX);
  const br = resolveBrMap('bermuda');
  assert.ok(br.bounds.minX <= AIRPORT_CENTER.x + f.minX && br.zoneRadius >= 560);
  assert.ok(POIS.some((p) => p.id === 'base-aerea' && /Base Aérea/.test(p.name)));
});

test('v49 terreno plano na pista/hangares e estrada de acesso em terra', () => {
  for (const [x, z] of [[-528, -248], [-528, -118], [-528, 12], [-434, -194], [-434, -118], [-434, -42], [-396, -118]]) {
    assert.ok(Math.abs(getTerrainHeight(x, z) - AIRPORT_CENTER.groundY) < 0.25, `${x},${z}`);
  }
  for (const [x, z] of [[-356, -92], [-388, -118], [-420, -118]]) {
    const surf = getRoadSurfaceHeight(x, z);
    assert.ok(surf !== null && surf > 4, `acesso ${x},${z} surf=${surf}`);
  }
});

test('v49 hangares entram (boca aberta), cerca tem portão, sólidos existem', () => {
  const cols = buildWorldColliders();
  const tags = new Set([...cols.walls, ...cols.cylinders].map((c) => c.tag));
  for (const tag of ['base-aerea-cerca', 'base-aerea-hangar', 'base-aerea-aviao-hangar',
    'base-aerea-caca-hangar', 'base-aerea-tanque', 'base-aerea-torre', 'base-aerea-quartel']) {
    assert.ok(tags.has(tag), tag);
  }
  // boca oeste do hangar central livre: nenhum muro baixo cruzando a entrada
  const mouthX = AIRPORT_CENTER.x + 58 - 31;
  const blocking = cols.walls.filter((w) => w.minY < AIRPORT_CENTER.groundY + 2
    && mouthX > w.minX && mouthX < w.maxX
    && AIRPORT_CENTER.z > w.minZ && AIRPORT_CENTER.z < w.maxZ
    && w.tag?.startsWith('base-aerea-hangar'));
  assert.equal(blocking.length, 0);
  // portão leste livre no eixo da estrada
  const gateX = AIRPORT_CENTER.x + AIRPORT_LAYOUT.fence.maxX;
  const gateBlocking = cols.walls.filter((w) => w.tag === 'base-aerea-cerca'
    && gateX > w.minX && gateX < w.maxX
    && AIRPORT_CENTER.z > w.minZ && AIRPORT_CENTER.z < w.maxZ);
  assert.equal(gateBlocking.length, 0);
  const sup = sampleSupportHeight(-528, AIRPORT_CENTER.groundY + 2, -118, cols, 1.4);
  assert.ok(Math.abs(sup.y - (AIRPORT_CENTER.groundY + 0.16)) < 0.05);
});

test('v49 aviões decorativos vários tipos/tamanhos + tanque na base', () => {
  const src = read('src/map/builders/airportBuilder.ts');
  for (const token of ['buildCargoPlane', 'buildPropPlane', 'buildFighterJetMesh',
    'buildTank', 'TanqueDecorativoBase', 'AviaoCargueiroDecorativo',
    'AviaoHeliceDecorativo', 'hangarPlanes', 'detail.visible']) {
    assert.ok(src.includes(token), token);
  }
  assert.ok((src.match(/buildTank\(\)/g) ?? []).length >= 2);
  assert.ok((src.match(/buildCargoPlane\(/g) ?? []).length >= 2);
  assert.ok((src.match(/buildPropPlane\(/g) ?? []).length >= 3);
  const main = read('src/main.ts');
  assert.ok(main.includes('drawAirportTop'));
  assert.ok(read('src/match.ts').includes("addLoot('vest3', -456"));
});

test('v49 caça pilotável na pista decola, voa, curva e pousa', () => {
  const def = VEHICLES.find((v) => v.kind === 'fighter');
  assert.ok(def && /Caça/.test(def.name));
  assert.ok(VEHICLES.some((v) => v.id === 'heli-base-aerea'));
  const cols = buildWorldColliders();
  const jet = createVehicleStates([def])[0];
  jet.occupied = true;
  const startY = jet.y;
  // acelera na pista segurando SUBIR: decola e ganha altitude
  for (let i = 0; i < 60 * 14; i++) stepFighterJet(jet, 1, 0, 1, false, 1 / 60, cols);
  assert.ok(jet.speed > 40, `velocidade ${jet.speed}`);
  assert.ok(jet.y > startY + 35, `altitude ${jet.y - startY}`);
  assert.equal(canExitHelicopter(jet, cols), false, 'no ar = paraquedas');
  // curva inclinando
  const yaw0 = jet.yaw;
  for (let i = 0; i < 60 * 3; i++) stepFighterJet(jet, 1, 1, 0, false, 1 / 60, cols);
  assert.ok(Math.abs(jet.yaw - yaw0) > 0.8, 'virou no ar');
  assert.ok(Math.abs(jet.roll) > 0.35, `bank ${jet.roll}`);
  // desce reduzindo até pousar sem destruir
  jet.x = -528; jet.z = 0; jet.yaw = Math.PI;
  for (let i = 0; i < 60 * 30 && !canExitHelicopter(jet, cols); i++) {
    stepFighterJet(jet, -0.4, 0, -1, false, 1 / 60, cols);
  }
  assert.equal(jet.destroyed, false);
  assert.ok(canExitHelicopter(jet, cols), `pousou y=${jet.y} speed=${jet.speed}`);
});

test('v49 canhão do caça ligado ao botão de atirar', () => {
  const match = read('src/match.ts');
  assert.ok(match.includes('fireFighterCannon'));
  assert.ok(match.includes("this.driving.def.kind !== 'fighter'"));
  assert.ok(match.includes('damageBot(hitBot, 26'));
  assert.ok(read('src/main.ts').includes('canhão no botão de atirar'));
});

test('v49 identidade: mesmo pacote, vc54, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /versionCode="56"/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /51\.0\.0-asfalto-controles-marcador-rota/);
});
