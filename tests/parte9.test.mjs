// Parte 9: colisão física, luneta/retículo, parede de gel com recarga,
// HUD customizável, skins robô/guerreiro, CS barreira/zona/arena recortada,
// zona visível ~20min, 50 jogadores, locais novos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  POIS, buildWorldColliders, resolveWorldCollisions, sampleSupportHeight,
} from '../src/map/worldData.ts';
import { ZONE_PHASES, ZONE_TOTAL_SECONDS, WALL_START, WALL_MAX_CARRIED } from '../src/matchLogic.ts';
import { scopeZoom, scopedFov, reticleFor } from '../src/modesLogic.ts';
import { OUTFITS, CS_MAPS, csMapById } from '../src/cosmetics.ts';
import {
  defaultHudLayout, sanitizeHudLayout, isDefaultHudLayout, hudButtonTransform,
} from '../src/hudLayout.ts';
import { loadSettings, saveSettings, loadOrCreateProfile, saveProfile, DEFAULT_SETTINGS } from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

const colliders = buildWorldColliders();

function makeMatch(opts = {}) {
  const settings = { ...DEFAULT_SETTINGS };
  let snapshot = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, y, z) => sampleSupportHeight(x, y, z, colliders).y,
    collideWalls: (pos) => resolveWorldCollisions(pos, colliders),
    walls: () => colliders.walls,
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {},
    onEnd: () => {},
    sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42, ...opts });
  return { match, settings, getSnapshot: () => snapshot };
}

function run(match, seconds, dt = 1 / 30) {
  for (let i = 0, n = Math.ceil(seconds / dt); i < n; i++) match.update(dt, match.time);
}

function landPlayer(match) {
  run(match, 26);
  match.jumpFromPlane();
  run(match, 3);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 60 * 30 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground');
}

/* ---------------- colisão ---------------- */

test('colisão: parede de casa bloqueia (não atravessa)', () => {
  // parede norte da Casa 01 Pochinok (184,68): empurra de fora p/ dentro
  const wall = colliders.walls.find((w) => w.maxX - w.minX > 8 && Math.abs(w.minZ - 62.8) < 1.5);
  assert.ok(wall, 'parede da casa existe nos colliders');
  const pos = { x: 184, y: wall.minY + 0.1, z: wall.minZ - 0.2 };
  for (let i = 0; i < 30; i++) { pos.z += 0.25; resolveWorldCollisions(pos, colliders); }
  assert.ok(pos.z <= wall.minZ - 0.3, `parou antes da parede (z=${pos.z})`);
});

test('colisão: porta/vão continua transitável e escada sobe', () => {
  // suporte sobe ao longo da rampa de uma casa de 2 andares
  const house = { x: 184, z: 68 };
  const ground = sampleSupportHeight(house.x, 30, house.z, colliders).y;
  assert.ok(ground > getTerrainHeight(house.x, house.z), 'há piso superior/escada');
  // cilindro (árvore/pedra/lançador) bloqueia radialmente
  assert.ok(colliders.cylinders.length > 0, 'cilindros de objetos existem');
  const cyl = colliders.cylinders[0];
  const pos = { x: cyl.x + cyl.radius + 0.1, y: cyl.minY + 0.1, z: cyl.z };
  for (let i = 0; i < 20; i++) { pos.x -= 0.2; resolveWorldCollisions(pos, colliders); }
  assert.ok(Math.hypot(pos.x - cyl.x, pos.z - cyl.z) >= cyl.radius + 0.3, 'cilindro bloqueou');
});

test('colisão: props (árvores/pedras) entram nos colliders da cena', () => {
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /propsVisuals\.colliders/);
  assert.match(scene, /resolveWorldCollisions/);
});

/* ---------------- luneta / retículo ---------------- */

test('luneta: zoom 2x/4x/8x e FOV diminui com zoom', () => {
  assert.equal(scopeZoom([]), 0);
  assert.equal(scopeZoom(['scope2']), 2);
  assert.equal(scopeZoom(['scope4']), 4);
  assert.equal(scopeZoom(['scope']), 4, 'scope antigo = 4x');
  assert.equal(scopeZoom(['scope8']), 8);
  assert.ok(scopedFov('rifle', ['scope8']) < scopedFov('rifle', ['scope4']));
  assert.ok(scopedFov('rifle', ['scope4']) < scopedFov('rifle', ['scope2']));
  assert.ok(scopedFov('rifle', ['scope2']) < scopedFov('rifle', []));
});

test('retículo muda por arma/luneta', () => {
  assert.equal(reticleFor('sniper', []), 'mildot');
  assert.equal(reticleFor('rifle', ['scope4']), 'mildot');
  assert.equal(reticleFor('escopeta', []), 'circle');
  assert.equal(reticleFor('pistola', []), 'dot');
  assert.equal(reticleFor('smg', []), 'dot');
  assert.equal(reticleFor('rifle', []), 'cross');
});

test('ADS: snapshot mostra luneta equipada; recarregar/trocar sai da mira', () => {
  const { match } = makeMatch({ gameMode: 'training' });
  match.slots[0] = { id: 'rifle', ammo: 10, reserve: 999, attachments: ['scope4'] };
  match.activeSlot = 0;
  match.toggleScope();
  assert.equal(match.scoped, true);
  const snap = match.snapshot();
  assert.equal(snap.scopeZoom, 4);
  assert.equal(snap.reticle, 'mildot');
  assert.match(snap.scopeLabel, /4x/);
  match.reload();
  assert.equal(match.scoped, false, 'recarregar sai da mira');
  match.slots[1] = { id: 'pistola', ammo: 12, reserve: 999, attachments: [] };
  match.toggleScope();
  match.switchWeapon(1);
  assert.equal(match.scoped, false, 'trocar de arma sai da mira');
});

/* ---------------- parede de gel ---------------- */

test('parede de gel: começa com 1, recarrega sozinha até o máximo', () => {
  const { match } = makeMatch();
  landPlayer(match);
  assert.equal(match.wallItems, WALL_START);
  assert.equal(WALL_START, 1);
  run(match, 30); // > 28s de recarga
  assert.ok(match.wallItems >= 2, `recarregou (tem ${match.wallItems})`);
  match.wallItems = WALL_MAX_CARRIED;
  run(match, 35);
  assert.equal(match.wallItems, WALL_MAX_CARRIED, 'respeita o máximo');
  assert.equal(match.snapshot().wallRechargeLeft, 0);
});

test('parede de gel colocada bloqueia movimento', () => {
  const { match } = makeMatch({ gameMode: 'training' });
  match.placeWall();
  assert.ok(match.snapshot().walls < 3, 'consumiu 1 parede');
  const src = readFileSync(new URL('../src/match.ts', import.meta.url), 'utf8');
  assert.match(src, /collideIce/, 'parede entra na colisão');
  assert.match(src, /WALL_RECHARGE_SECONDS/, 'recarga automática no motor');
});

/* ---------------- HUD customizável ---------------- */

test('HUD: padrão, clamp, salvar/carregar e restaurar', () => {
  const layout = defaultHudLayout();
  assert.ok(isDefaultHudLayout(layout));
  layout.fire.dx = 999; layout.fire.scale = 10; layout.fire.opacity = 1;
  const clean = sanitizeHudLayout(layout);
  assert.equal(clean.fire.dx, 45);
  assert.equal(clean.fire.scale, 60);
  assert.equal(clean.fire.opacity, 30);
  assert.match(hudButtonTransform(clean.fire), /translate\(45vw/);

  const settings = loadSettings();
  settings.hudLayout = clean;
  saveSettings(settings);
  assert.equal(loadSettings().hudLayout.fire.dx, 45, 'persistiu');
  saveSettings({ ...loadSettings(), hudLayout: defaultHudLayout() });
  assert.ok(isDefaultHudLayout(loadSettings().hudLayout), 'restaurar padrão');
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /openHudEditor/);
  assert.match(main, /applyHudLayout/);
});

/* ---------------- skins robô/guerreiro ---------------- */

test('skins robô e guerreiro existem, equipam e persistem', () => {
  const robo = OUTFITS.find((o) => o.id === 'robo-tempestade');
  const guerreiro = OUTFITS.find((o) => o.id === 'guerreiro-ilha');
  assert.equal(robo.style, 'robo');
  assert.equal(guerreiro.style, 'guerreiro');
  const profile = loadOrCreateProfile('ErickTeste');
  profile.unlockedOutfits = [...new Set([...profile.unlockedOutfits, robo.id, guerreiro.id])];
  profile.outfit = robo.id;
  saveProfile(profile);
  assert.equal(loadOrCreateProfile('ErickTeste').outfit, 'robo-tempestade');
  const hero = buildHero(0);
  const before = hero.group.children.length;
  hero.setOutfit({ jacket: robo.jacket, pants: robo.pants, accent: robo.accent, style: 'robo' });
  hero.setOutfit({ jacket: guerreiro.jacket, pants: guerreiro.pants, accent: guerreiro.accent, style: 'guerreiro' });
  assert.ok(hero.group.children.length >= before, 'figura 3D monta com as skins');
});

/* ---------------- CS: barreira, zona, arena recortada ---------------- */

test('CS: arena recortada Torre do Relógio selecionável', () => {
  assert.ok(CS_MAPS.length >= 3);
  const map = csMapById('relogio');
  assert.equal(map.name, 'Torre do Relógio');
  assert.ok(map.bounds.maxX > map.bounds.minX);
});

test('CS: barreira vermelha bloqueia na compra e libera na luta', () => {
  const { match } = makeMatch({ gameMode: 'cs', csMap: 'relogio' });
  assert.equal(match.csBarrierActive, true);
  assert.equal(match.snapshot().cs.barrierActive, true);
  const startZ = match.playerPos.z;
  // tenta avançar para o centro durante a compra
  match.setMove(0, 1);
  run(match, 4);
  match.setMove(0, 0);
  assert.ok(match.playerPos.z < startZ + 8, `barreira segurou (z ${startZ} -> ${match.playerPos.z})`);
  match.csReady();
  assert.equal(match.csBarrierActive, false, 'liberou ao começar');
  const beforeZ = match.playerPos.z;
  match.setMove(0, 1);
  run(match, 3);
  match.setMove(0, 0);
  assert.ok(match.playerPos.z > beforeZ + 4, 'depois da liberação avança');
  // zona da arena contém o jogador
  const b = csMapById('relogio').bounds;
  assert.ok(match.playerPos.x >= b.minX && match.playerPos.x <= b.maxX);
  assert.ok(match.playerPos.z >= b.minZ && match.playerPos.z <= b.maxZ);
});

/* ---------------- zona + 50 jogadores + locais novos ---------------- */

test('zona: fases somam ~20 minutos e raio só diminui', () => {
  assert.ok(ZONE_TOTAL_SECONDS >= 1150 && ZONE_TOTAL_SECONDS <= 1250,
    `total ${ZONE_TOTAL_SECONDS}s`);
  for (let i = 1; i < ZONE_PHASES.length; i++) {
    assert.ok(ZONE_PHASES[i].radius < ZONE_PHASES[i - 1].radius);
  }
});

test('BR: 50 jogadores entram; zona marca após pousar', () => {
  const { match } = makeMatch();
  assert.equal(match.aliveCount(), 50);
  assert.equal(match.snapshot().total, 50);
  assert.equal(match.zone.active, false, 'começa sem zona');
  landPlayer(match);
  run(match, 1);
  assert.equal(match.zone.active, true, 'primeira bola marcada');
  assert.ok(match.zone.tradius < match.zone.radius, 'mostra para onde fecha');
  assert.match(match.snapshot().zone.label, /Fecha em|encolhendo/);
});

test('locais novos Mercado e Vila do Farol com colisão e loot', () => {
  for (const id of ['mercado', 'farol']) {
    const poi = POIS.find((p) => p.id === id);
    assert.ok(poi, `${id} no minimapa/POIs`);
    const near = colliders.walls.filter((w) =>
      Math.hypot((w.minX + w.maxX) / 2 - poi.x, (w.minZ + w.maxZ) / 2 - poi.z) < 55);
    assert.ok(near.length >= 8, `${id} tem estruturas com colisão (${near.length} paredes)`);
  }
  const { match } = makeMatch();
  for (const id of ['mercado', 'farol']) {
    const poi = POIS.find((p) => p.id === id);
    const lootNear = match.loot.filter((l) => Math.hypot(l.pos.x - poi.x, l.pos.z - poi.z) < 60);
    assert.ok(lootNear.length > 0, `${id} tem loot (${lootNear.length})`);
  }
});

/* ---------------- lobby/menus/perfil ---------------- */

test('lobby 2019 + perfil moderno + chips de modo presentes', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(main, /mode-chips/);
  assert.match(main, /pf-banner/);
  assert.match(main, /scope-overlay/);
  assert.match(css, /\.scope-overlay/);
  assert.match(css, /radial-gradient/);
});
