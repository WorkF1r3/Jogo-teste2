// Parte 12: mapa novo Terra Nova + seleção com 3 mapas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  POIS, TERRA_POIS, ACTIVE_MAP_ID, generateWorldBlueprint,
  resolveWorldCollisions, sampleSupportHeight,
} from '../src/map/worldData.ts';
import { BR_MAPS, brMapById, resolveBrMap } from '../src/modesLogic.ts';
import { loadOrCreateProfile, saveProfile, DEFAULT_SETTINGS } from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

test('Terra Nova: blueprint cidade moderna com locais, estruturas, veículos, tirolesas e lançadores', () => {
  const bp = generateWorldBlueprint(2026, 'terra');
  assert.equal(bp.mapId, 'terra');
  assert.equal(ACTIVE_MAP_ID, 'terra');
  assert.equal(POIS, TERRA_POIS);
  assert.ok(bp.pois.length >= 10, `locais nomeados: ${bp.pois.length}`);
  assert.ok(bp.pois.some((p) => p.name === 'Centro Aurora'));
  assert.ok(bp.pois.some((p) => p.name === 'Shopping Cristal'));
  assert.ok(bp.structures.length >= 44, `estruturas: ${bp.structures.length}`);
  assert.ok(bp.vehicles.length >= 12, `veículos: ${bp.vehicles.length}`);
  assert.ok(bp.ziplines.length >= 6);
  assert.ok(bp.launchPads.length >= 6);
  const b = brMapById('terra').bounds;
  for (const poi of bp.pois) {
    assert.ok(poi.x >= b.minX && poi.x <= b.maxX && poi.z >= b.minZ && poi.z <= b.maxZ, poi.name);
    assert.ok(getTerrainHeight(poi.x, poi.z) > 1, `${poi.name} em terra firme`);
  }
  for (const st of bp.structures) assert.ok(st.id.startsWith('terra-'), st.id);
  const wall = bp.colliders.walls.find((w) => w.maxY - w.minY > 2);
  assert.ok(wall, 'há paredes com colisor');
  const pos = { x: (wall.minX + wall.maxX) / 2, y: wall.minY + 0.1, z: (wall.minZ + wall.maxZ) / 2 };
  resolveWorldCollisions(pos, bp.colliders);
  const inside = pos.x > wall.minX && pos.x < wall.maxX && pos.z > wall.minZ && pos.z < wall.maxZ;
  assert.equal(inside, false, 'jogador empurrado para fora da parede');
  generateWorldBlueprint(2026, 'bermuda');
  assert.equal(ACTIVE_MAP_ID, 'bermuda');
});

test('seleção de mapa: 3 mapas, aleatório cobre todos e preferência persiste', () => {
  assert.deepEqual(BR_MAPS.map((m) => m.id), ['bermuda', 'vale', 'terra', 'aurora']);
  assert.equal(resolveBrMap('terra').name, 'Terra Nova');
  assert.equal(resolveBrMap('aleatorio', () => 0).id, 'bermuda');
  assert.equal(resolveBrMap('aleatorio', () => 0.4).id, 'vale');
  assert.equal(resolveBrMap('aleatorio', () => 0.99).id, 'aurora');
  const p = loadOrCreateProfile('ErickTerra');
  p.brMap = 'terra';
  saveProfile(p);
  assert.equal(loadOrCreateProfile('ErickTerra').brMap, 'terra', 'preferência persiste');
});

test('partida na Terra Nova: 50 jogadores, zona do mapa, loot e snapshot', () => {
  const bp = generateWorldBlueprint(2026, 'terra');
  const settings = { ...DEFAULT_SETTINGS };
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, y, z) => sampleSupportHeight(x, y, z, bp.colliders).y,
    collideWalls: (pos) => resolveWorldCollisions(pos, bp.colliders),
    walls: () => bp.colliders.walls,
    colliders: () => bp.colliders,
    onSnapshot: () => {},
    onEvent: () => {},
    onEnd: () => {},
    sfx: () => {},
  }, { nickname: 'ErickTerra', mode: 'solo', seed: 88, brMap: 'terra' });
  assert.equal(match.brMap.id, 'terra');
  assert.equal(match.bots.length, 49, '49 bots + jogador = 50');
  assert.equal(match.zone.radius, brMapById('terra').zoneRadius);
  assert.ok(match.loot.length > 100, `loot espalhado: ${match.loot.length}`);
  assert.ok(match.vehicles.length >= 12);
  assert.equal(match.wallItems, 1, 'parede de gel começa com 1 também na Terra Nova');
  const snap = match.snapshot();
  assert.equal(snap.brMap.id, 'terra');
  assert.ok(snap.brMap.pois.some((p) => p.name === 'Centro Aurora'));
  for (let i = 0; i < 30 * 26; i++) match.update(1 / 30, match.time);
  match.jumpFromPlane();
  for (let i = 0; i < 30 * 3; i++) match.update(1 / 30, match.time);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 30 * 40 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground');
  match.update(1 / 30, match.time);
  assert.equal(match.zone.active, true, 'zona ativou ao pousar');
  assert.ok(match.zone.tradius < match.zone.radius, 'primeira bola menor que a zona inicial');
  generateWorldBlueprint(2026, 'bermuda');
});

test('lobby/minimapa/tema conhecem a Terra Nova (código-fonte)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /Terra Nova/);
  assert.match(main, /s\.brMap\.id === 'terra'/);
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /mapId === 'terra'/);
  const hero = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  assert.match(hero, /joelheira/);
});
