// Parte 10: mapa novo Vale da Brasa + seleção de mapa no Battle Royale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  POIS, VALE_POIS, ACTIVE_MAP_ID, generateWorldBlueprint,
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

test('Vale da Brasa: blueprint compacto com locais, estruturas, veículos, tirolesas e lançadores', () => {
  const bp = generateWorldBlueprint(2026, 'vale');
  assert.equal(bp.mapId, 'vale');
  assert.equal(ACTIVE_MAP_ID, 'vale');
  assert.equal(POIS, VALE_POIS);
  assert.ok(bp.pois.length >= 10, `locais nomeados: ${bp.pois.length}`);
  assert.ok(bp.pois.some((p) => p.name === 'Forja Central'));
  assert.ok(bp.pois.some((p) => p.name === 'Vila das Cinzas'));
  assert.ok(bp.structures.length >= 40, `estruturas: ${bp.structures.length}`);
  assert.ok(bp.vehicles.length >= 10, `veículos: ${bp.vehicles.length}`);
  assert.ok(bp.ziplines.length >= 5);
  assert.ok(bp.launchPads.length >= 5);
  // compacto: tudo dentro dos limites do Vale
  const b = brMapById('vale').bounds;
  for (const poi of bp.pois) {
    assert.ok(poi.x >= b.minX && poi.x <= b.maxX && poi.z >= b.minZ && poi.z <= b.maxZ, poi.name);
    assert.ok(getTerrainHeight(poi.x, poi.z) > 1, `${poi.name} em terra firme`);
  }
  for (const st of bp.structures) assert.ok(st.id.startsWith('vale-'), st.id);
  // colisão física: parede de estrutura do Vale bloqueia
  const wall = bp.colliders.walls.find((w) => w.maxY - w.minY > 2);
  assert.ok(wall, 'há paredes com colisor');
  const pos = { x: (wall.minX + wall.maxX) / 2, y: wall.minY + 0.1, z: (wall.minZ + wall.maxZ) / 2 };
  resolveWorldCollisions(pos, bp.colliders);
  const inside = pos.x > wall.minX && pos.x < wall.maxX && pos.z > wall.minZ && pos.z < wall.maxZ;
  assert.equal(inside, false, 'jogador empurrado para fora da parede');
  generateWorldBlueprint(2026, 'bermuda');
  assert.equal(ACTIVE_MAP_ID, 'bermuda');
  assert.notEqual(POIS, VALE_POIS);
});

test('seleção de mapa: definições, aleatório e preferência salva no perfil', () => {
  assert.deepEqual(BR_MAPS.map((m) => m.id), ['bermuda', 'vale', 'terra', 'aurora']);
  assert.equal(resolveBrMap('vale').name, 'Vale da Brasa');
  assert.equal(resolveBrMap('lixo').id, 'bermuda');
  assert.equal(resolveBrMap('aleatorio', () => 0).id, 'bermuda');
  assert.equal(resolveBrMap('aleatorio', () => 0.4).id, 'vale');
  const p = loadOrCreateProfile('ErickMapa');
  assert.equal(p.brMap, 'bermuda', 'perfil antigo migra para Bermuda');
  p.brMap = 'vale';
  saveProfile(p);
  assert.equal(loadOrCreateProfile('ErickMapa').brMap, 'vale', 'preferência persiste');
  p.brMap = 'aleatorio';
  saveProfile(p);
  assert.equal(loadOrCreateProfile('ErickMapa').brMap, 'aleatorio');
});

test('partida no Vale: 50 jogadores, zona do mapa, loot e snapshot com locais do Vale', () => {
  const bp = generateWorldBlueprint(2026, 'vale');
  const settings = { ...DEFAULT_SETTINGS };
  let snapshot = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, y, z) => sampleSupportHeight(x, y, z, bp.colliders).y,
    collideWalls: (pos) => resolveWorldCollisions(pos, bp.colliders),
    walls: () => bp.colliders.walls,
    colliders: () => bp.colliders,
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {},
    onEnd: () => {},
    sfx: () => {},
  }, { nickname: 'ErickVale', mode: 'solo', seed: 77, brMap: 'vale' });
  assert.equal(match.brMap.id, 'vale');
  assert.equal(match.bots.length, 49, '49 bots + jogador = 50');
  assert.equal(match.zone.radius, brMapById('vale').zoneRadius);
  assert.equal(match.zone.x, brMapById('vale').center.x);
  assert.ok(match.loot.length > 100, `loot espalhado: ${match.loot.length}`);
  assert.ok(match.vehicles.length >= 10);
  assert.equal(match.wallItems, 1, 'parede de gel começa com 1 também no Vale');
  const snap = match.snapshot();
  assert.equal(snap.brMap.id, 'vale');
  assert.ok(snap.brMap.pois.some((p) => p.name === 'Forja Central'));
  assert.equal(snapshot.brMap.name, 'Vale da Brasa');
  // pousa e a zona marca a primeira bola dentro do Vale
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

test('lobby e início usam a seleção de mapa (código-fonte)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /BATTLE ROYALE — MAPA/);
  assert.match(main, /data-brmap/);
  assert.match(main, /scene\.buildMap\(/, 'início reconstrói a cena no mapa escolhido');
  assert.match(main, /brMap: brMap\.id/);
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /generateWorldBlueprint\(undefined, mapId\)/);
});
