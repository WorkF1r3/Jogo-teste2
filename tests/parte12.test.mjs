// Parte 12 (v34): a Terra Nova saiu — só existe a Ilha Bermuda.
// Id antigo (terra/vale/aurora/aleatorio) sempre resolve para a Bermuda,
// no blueprint, na seleção, no save e na partida.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  BERMUDA_POIS, POIS, ACTIVE_MAP_ID, generateWorldBlueprint,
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

test('Ilha Bermuda: blueprint completo com locais, estruturas, veículos, tirolesas e lançadores', () => {
  const bp = generateWorldBlueprint(2026, 'terra');
  assert.equal(bp.mapId, 'bermuda', 'id antigo terra gera a Bermuda');
  assert.equal(ACTIVE_MAP_ID, 'bermuda');
  assert.equal(POIS, BERMUDA_POIS);
  assert.ok(bp.pois.length >= 10, `locais nomeados: ${bp.pois.length}`);
  assert.ok(bp.pois.some((p) => p.name === 'Clock Tower'));
  assert.ok(bp.pois.some((p) => p.name === 'Parque Estrela do Sul'));
  assert.ok(!bp.pois.some((p) => p.name === 'Centro Aurora'), 'local da Terra Nova não existe');
  assert.ok(!bp.pois.some((p) => p.name === 'Shopping Cristal'), 'local da Terra Nova não existe');
  assert.ok(bp.structures.length >= 44, `estruturas: ${bp.structures.length}`);
  assert.ok(bp.vehicles.length >= 12, `veículos: ${bp.vehicles.length}`);
  assert.ok(bp.ziplines.length === 5);
  assert.ok(bp.launchPads.length >= 6);
  const b = brMapById('terra').bounds;
  assert.deepEqual(b, brMapById('bermuda').bounds, 'terra resolve para os limites da Bermuda');
  for (const poi of bp.pois) {
    assert.ok(poi.x >= b.minX && poi.x <= b.maxX && poi.z >= b.minZ && poi.z <= b.maxZ, poi.name);
    if (poi.name === 'Plataforma de Petróleo' || poi.name === 'Barragem da Lagoa') { // sobre água, com deck/crista firme
      assert.ok(getTerrainHeight(poi.x, poi.z) < 0, 'plataforma fica sobre o mar');
    } else {
      assert.ok(getTerrainHeight(poi.x, poi.z) > 1, `${poi.name} em terra firme`);
    }
  }
  for (const st of bp.structures) assert.ok(!st.id.startsWith('terra-'), st.id);
  const wall = bp.colliders.walls.find((w) => w.maxY - w.minY > 2);
  assert.ok(wall, 'há paredes com colisor');
  const pos = { x: (wall.minX + wall.maxX) / 2, y: wall.minY + 0.1, z: (wall.minZ + wall.maxZ) / 2 };
  resolveWorldCollisions(pos, bp.colliders);
  const inside = pos.x > wall.minX && pos.x < wall.maxX && pos.z > wall.minZ && pos.z < wall.maxZ;
  assert.equal(inside, false, 'jogador empurrado para fora da parede');
  // gerar de novo com qualquer id antigo não troca o mapa ativo
  for (const legacyId of ['vale', 'aurora', 'aleatorio', 'lixo']) {
    assert.equal(generateWorldBlueprint(2026, legacyId).mapId, 'bermuda');
    assert.equal(ACTIVE_MAP_ID, 'bermuda');
    assert.equal(POIS, BERMUDA_POIS);
  }
});

test('sem seleção de mapa: só Bermuda, aleatório cai nela e save antigo migra', () => {
  assert.deepEqual(BR_MAPS.map((m) => m.id), ['bermuda']);
  for (const legacyId of ['terra', 'vale', 'aurora', 'lixo']) {
    assert.equal(resolveBrMap(legacyId).id, 'bermuda', `resolve ${legacyId}`);
    assert.equal(brMapById(legacyId).name, 'Ilha Bermuda');
  }
  // "aleatório" não sorteia mapa nenhum: sempre Bermuda, em qualquer RNG
  for (const rng of [() => 0, () => 0.4, () => 0.99]) {
    assert.equal(resolveBrMap('aleatorio', rng).id, 'bermuda');
  }
  const p = loadOrCreateProfile('ErickTerra');
  assert.equal(p.brMap, 'bermuda');
  assert.equal(p.csMap, 'aleatorio', 'CS gira nas arenas internas da Bermuda');
  p.brMap = 'terra';
  saveProfile(p);
  assert.equal(loadOrCreateProfile('ErickTerra').brMap, 'bermuda',
    'save antigo da Terra Nova volta para Bermuda');
});

test('partida com id antigo terra: 50 jogadores na Bermuda, zona, loot e snapshot', () => {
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
  assert.equal(match.brMap.id, 'bermuda', 'id antigo terra não cria outro mapa');
  assert.equal(match.bots.length, 49, '49 bots + jogador = 50');
  assert.equal(match.zone.radius, brMapById('bermuda').zoneRadius);
  assert.ok(match.loot.length > 100, `loot espalhado: ${match.loot.length}`);
  assert.ok(match.loot.some((l) => l.kind.startsWith('helmet')),
    'capacete nv1/2/3 no loot');
  assert.ok(match.vehicles.length >= 12);
  assert.equal(match.wallItems, 1, 'parede de gel começa com 1');
  assert.equal(match.slots[2].id, 'mini-uzi', 'cai com a Mini Uzi inicial');
  const snap = match.snapshot();
  assert.equal(snap.brMap.id, 'bermuda');
  assert.ok(snap.brMap.pois.some((p) => p.name === 'Clock Tower'));
  assert.ok(!snap.brMap.pois.some((p) => p.name === 'Centro Aurora'));
  for (let i = 0; i < 30 * 26; i++) match.update(1 / 30, match.time);
  match.jumpFromPlane();
  for (let i = 0; i < 30 * 3; i++) match.update(1 / 30, match.time);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 30 * 40 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground');
  match.update(1 / 30, match.time);
  assert.equal(match.zone.active, true, 'zona ativou ao pousar');
  assert.ok(match.zone.tradius < match.zone.radius, 'primeira bola menor que a zona inicial');
});

test('lobby/minimapa/personagem sem Terra Nova: Bermuda e roupa padrão (código-fonte)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /Terra Nova|Vale da Brasa|Ilha Aurora/);
  assert.doesNotMatch(main, /s\.brMap\.id === 'terra'/);
  assert.doesNotMatch(main, /data-brmap/, 'sem seleção de mapa na UI');
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(scene, /mapId === 'terra'/);
  assert.match(scene, /generateWorldBlueprint\(undefined, 'bermuda'\)/);
  const hero = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8')
    + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  assert.match(hero, /shorts bege/, 'roupa padrão: shorts bege');
  assert.match(hero, /top\/camiseta branca/, 'roupa padrão: top/camiseta branca');
});
