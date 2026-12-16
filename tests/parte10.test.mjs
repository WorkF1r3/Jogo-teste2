// Parte 10 (v34): o Vale da Brasa saiu — só existe a Ilha Bermuda.
// Qualquer id antigo (vale/terra/aurora/aleatorio/lixo) cai na Bermuda,
// no blueprint, na seleção e no save.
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

test('Ilha Bermuda: blueprint único com locais, estruturas, veículos, tirolesas e lançadores', () => {
  for (const legacyId of ['bermuda', 'vale', 'terra', 'aurora', 'aleatorio', 'lixo']) {
    const bp = generateWorldBlueprint(2026, legacyId);
    assert.equal(bp.mapId, 'bermuda', `id ${legacyId} gera a Bermuda`);
    assert.equal(ACTIVE_MAP_ID, 'bermuda');
    assert.equal(POIS, BERMUDA_POIS);
  }
  const bp = generateWorldBlueprint(2026, 'vale');
  assert.ok(bp.pois.length >= 10, `locais nomeados: ${bp.pois.length}`);
  assert.ok(bp.pois.some((p) => p.name === 'Peak'));
  assert.ok(bp.pois.some((p) => p.name === 'Vila do Farol'));
  assert.ok(!bp.pois.some((p) => p.name === 'Forja Central'), 'local do Vale não existe');
  assert.ok(!bp.pois.some((p) => p.name === 'Vila das Cinzas'), 'local do Vale não existe');
  assert.ok(bp.structures.length >= 40, `estruturas: ${bp.structures.length}`);
  assert.ok(bp.vehicles.length >= 10, `veículos: ${bp.vehicles.length}`);
  assert.ok(bp.ziplines.length >= 5);
  assert.ok(bp.launchPads.length >= 5);
  // tudo dentro dos limites da Bermuda; terra firme, exceto a plataforma offshore
  const b = brMapById('vale').bounds;
  assert.deepEqual(b, brMapById('bermuda').bounds, 'vale resolve para os limites da Bermuda');
  for (const poi of bp.pois) {
    assert.ok(poi.x >= b.minX && poi.x <= b.maxX && poi.z >= b.minZ && poi.z <= b.maxZ, poi.name);
    if (poi.name === 'Plataforma de Petróleo' || poi.name === 'Barragem da Lagoa') { // sobre água, com deck/crista firme
      assert.ok(getTerrainHeight(poi.x, poi.z) < 0, 'plataforma fica sobre o mar');
    } else {
      assert.ok(getTerrainHeight(poi.x, poi.z) > 1, `${poi.name} em terra firme`);
    }
  }
  for (const st of bp.structures) assert.ok(!st.id.startsWith('vale-'), st.id);
  // colisão física: parede de estrutura da Bermuda bloqueia
  const wall = bp.colliders.walls.find((w) => w.maxY - w.minY > 2);
  assert.ok(wall, 'há paredes com colisor');
  const pos = { x: (wall.minX + wall.maxX) / 2, y: wall.minY + 0.1, z: (wall.minZ + wall.maxZ) / 2 };
  resolveWorldCollisions(pos, bp.colliders);
  const inside = pos.x > wall.minX && pos.x < wall.maxX && pos.z > wall.minZ && pos.z < wall.maxZ;
  assert.equal(inside, false, 'jogador empurrado para fora da parede');
});

test('sem seleção de mapa: BR_MAPS só Bermuda e save antigo migra para Bermuda', () => {
  assert.deepEqual(BR_MAPS.map((m) => m.id), ['bermuda']);
  assert.equal(BR_MAPS[0].name, 'Ilha Bermuda');
  for (const legacyId of ['bermuda', 'vale', 'terra', 'aurora', 'aleatorio', 'lixo', undefined]) {
    assert.equal(resolveBrMap(legacyId, () => 0.99).id, 'bermuda', `resolve ${legacyId}`);
    assert.equal(brMapById(legacyId).name, 'Ilha Bermuda', `brMapById ${legacyId}`);
  }
  const p = loadOrCreateProfile('ErickMapa');
  assert.equal(p.brMap, 'bermuda', 'perfil antigo migra para Bermuda');
  assert.equal(p.csMap, 'aleatorio', 'CS gira nas arenas internas da Bermuda');
  for (const legacyId of ['vale', 'terra', 'aurora', 'aleatorio']) {
    p.brMap = legacyId;
    saveProfile(p);
    assert.equal(loadOrCreateProfile('ErickMapa').brMap, 'bermuda',
      `save com ${legacyId} volta para Bermuda`);
  }
});

test('partida com id antigo vale: 50 jogadores na Bermuda, zona, loot e snapshot', () => {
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
  assert.equal(match.brMap.id, 'bermuda', 'id antigo vale não cria outro mapa');
  assert.equal(match.bots.length, 49, '49 bots + jogador = 50');
  assert.equal(match.zone.radius, brMapById('bermuda').zoneRadius);
  assert.equal(match.zone.x, brMapById('bermuda').center.x);
  assert.ok(match.loot.length > 100, `loot espalhado: ${match.loot.length}`);
  assert.ok(match.vehicles.length >= 10);
  assert.equal(match.wallItems, 1, 'parede de gel começa com 1');
  assert.equal(match.slots[2].id, 'mini-uzi', 'cai com a Mini Uzi inicial');
  assert.equal(match.slots[2].ammo + match.slots[2].reserve, 120);
  const snap = match.snapshot();
  assert.equal(snap.brMap.id, 'bermuda');
  assert.ok(snap.brMap.pois.some((p) => p.name === 'Peak'));
  assert.ok(!snap.brMap.pois.some((p) => p.name === 'Forja Central'));
  assert.equal(snapshot.brMap.name, 'Ilha Bermuda');
  // pousa e a zona marca a primeira bola dentro da Bermuda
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

test('lobby e início sem seleção de mapa: sempre Bermuda (código-fonte)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /BATTLE ROYALE — MAPA/, 'sem tela de seleção de mapa');
  assert.doesNotMatch(main, /data-brmap/, 'sem botões de mapa');
  assert.doesNotMatch(main, /Vale da Brasa|Terra Nova|Ilha Aurora/);
  assert.match(main, /scene\.buildMap\(/, 'início reconstrói a cena da Bermuda');
  assert.match(main, /brMap: brMap\.id/);
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /generateWorldBlueprint\(undefined, 'bermuda'\)/,
    'cena sempre gera a Bermuda');
});
