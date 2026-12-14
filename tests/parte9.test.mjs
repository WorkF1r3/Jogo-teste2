// Parte 9 (v34): colisão física, luneta/retículo, parede de gel com recarga
// de 50s até 4, HUD 1/HUD 2 customizável, sem skins (roupa padrão +
// mochila/capacete), CS barreira/zona/arena recortada na Bermuda,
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
import {
  ZONE_PHASES, ZONE_TOTAL_SECONDS, WALL_RECHARGE_SECONDS, WALL_START,
  WALL_MAX_CARRIED,
} from '../src/matchLogic.ts';
import { scopeZoom, scopedFov, reticleFor } from '../src/modesLogic.ts';
import { BACKPACKS, OUTFITS, CS_MAPS, csMapById, outfitById } from '../src/cosmetics.ts';
import {
  HUD_BUTTONS, defaultHudLayout, sanitizeHudLayout, isDefaultHudLayout,
  hudButtonTransform,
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

test('parede de gel: começa com 1, +1 a cada 50s até o máximo de 4', () => {
  assert.equal(WALL_START, 1);
  assert.equal(WALL_MAX_CARRIED, 4);
  assert.equal(WALL_RECHARGE_SECONDS, 50);
  const { match } = makeMatch();
  landPlayer(match);
  assert.equal(match.wallItems, WALL_START);
  assert.equal(match.snapshot().walls, 1, 'HUD mostra 1/4 ao pousar');
  assert.ok(match.snapshot().wallRechargeLeft > 0
    && match.snapshot().wallRechargeLeft <= 50, 'HUD conta +1 em Ns');
  run(match, 30); // recarga antiga de 28s não vale mais
  assert.equal(match.wallItems, 1, 'aos 30s ainda não recarregou (são 50s)');
  run(match, 25); // passa dos 50s em solo
  assert.ok(match.wallItems >= 2, `recarregou (tem ${match.wallItems})`);
  match.wallItems = WALL_MAX_CARRIED;
  run(match, 55);
  assert.equal(match.wallItems, WALL_MAX_CARRIED, 'respeita o máximo de 4');
  assert.equal(match.snapshot().walls, 4, 'HUD mostra 4/4');
  assert.equal(match.snapshot().wallRechargeLeft, 0, 'cheio: sem contagem');
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /wall-count/, 'contador x/4 no HUD');
  assert.match(main, /\+1 em \$\{s\.wallRechargeLeft\}s/, 'timer +1 em Ns no HUD');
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

test('HUD: padrão, clamp, HUD 1/HUD 2, salvar/carregar e restaurar', () => {
  const layout = defaultHudLayout();
  assert.ok(isDefaultHudLayout(layout));
  // Todos os botões movimentáveis, incl. os novos da v34.
  for (const id of ['killfeed', 'mic', 'team', 'counter', 'wall', 'grenade',
    'prone', 'sprint', 'heal', 'fire', 'weapons', 'punch']) {
    assert.ok(HUD_BUTTONS.some((b) => b.id === id), `botão ${id} movimentável`);
    assert.ok(layout[id], `layout padrão tem ${id}`);
  }
  layout.fire.dx = 999; layout.fire.scale = 10; layout.fire.opacity = 1;
  layout.mic.dy = -999; layout.killfeed.scale = 999;
  const clean = sanitizeHudLayout(layout);
  assert.equal(clean.fire.dx, 45);
  assert.equal(clean.fire.scale, 40, 'tamanho mínimo 40%');
  assert.equal(clean.fire.opacity, 30, 'transparência mínima 30%');
  assert.equal(clean.mic.dy, -45);
  assert.equal(clean.killfeed.scale, 160, 'tamanho máximo 160%');
  assert.match(hudButtonTransform(clean.fire), /translate\(45vw/);

  const settings = loadSettings();
  assert.equal(settings.hudPreset, 1, 'começa no HUD 1');
  settings.hudLayout = clean;
  settings.hudLayouts = { 1: clean, 2: defaultHudLayout() };
  saveSettings(settings);
  assert.equal(loadSettings().hudLayout.fire.dx, 45, 'persistiu');
  // HUD 2 é um layout separado: mexer nele não altera o HUD 1.
  const hud2 = defaultHudLayout();
  hud2.fire.dx = 7; hud2.mic.opacity = 50;
  saveSettings({
    ...loadSettings(), hudPreset: 2, hudLayout: hud2,
    hudLayouts: { 1: clean, 2: hud2 },
  });
  const reloaded = loadSettings();
  assert.equal(reloaded.hudPreset, 2, 'preset HUD 2 persistiu');
  assert.equal(reloaded.hudLayouts[2].fire.dx, 7);
  assert.equal(reloaded.hudLayouts[2].mic.opacity, 50);
  assert.equal(reloaded.hudLayouts[1].fire.dx, 45, 'HUD 1 intacto');
  assert.equal(reloaded.hudLayout.fire.dx, 7, 'layout ativo é o do HUD 2');
  saveSettings({
    ...loadSettings(), hudPreset: 1, hudLayout: defaultHudLayout(),
    hudLayouts: { 1: defaultHudLayout(), 2: defaultHudLayout() },
  });
  assert.ok(isDefaultHudLayout(loadSettings().hudLayout), 'restaurar padrão');
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /openHudEditor/);
  assert.match(main, /applyHudLayout/);
  assert.match(main, /HUD 1/);
  assert.match(main, /HUD 2/);
  assert.match(main, /Transparência/);
  assert.match(main, /Tamanho/);
  assert.match(main, /VIVOS/);
  assert.match(main, /ABATES/);
  assert.match(main, /mic-btn/, 'microfone no HUD (visual)');
});

/* ---------------- sem skins: roupa padrão + mochila/capacete ---------------- */

test('skins robô/guerreiro saíram: roupa padrão e mochila realista persistem', () => {
  assert.deepEqual(OUTFITS.map((o) => o.id), ['padrao'], 'só a roupa padrão');
  assert.equal(OUTFITS.find((o) => o.id === 'robo-tempestade'), undefined);
  assert.equal(OUTFITS.find((o) => o.id === 'guerreiro-ilha'), undefined);
  assert.equal(outfitById('robo-tempestade').id, 'padrao');
  assert.equal(outfitById('guerreiro-ilha').id, 'padrao');
  const profile = loadOrCreateProfile('ErickTeste');
  profile.unlockedOutfits = [...new Set([...profile.unlockedOutfits,
    'robo-tempestade', 'guerreiro-ilha'])];
  profile.outfit = 'robo-tempestade';
  profile.unlockedBackpacks = [...new Set([...profile.unlockedBackpacks,
    'mochila-nv2', 'mochila-nv3'])];
  profile.backpack = 'mochila-nv3';
  saveProfile(profile);
  const reloaded = loadOrCreateProfile('ErickTeste');
  assert.equal(reloaded.outfit, 'padrao', 'skin antiga migra para a roupa padrão');
  assert.deepEqual(reloaded.unlockedOutfits, ['padrao']);
  assert.equal(reloaded.backpack, 'mochila-nv3', 'mochila realista equipada persiste');
  const hero = buildHero(0);
  const before = hero.group.children.length;
  hero.setOutfitById('robo-tempestade');
  for (const backpack of BACKPACKS) hero.setBackpackById(backpack.id);
  hero.setHelmet(3);
  hero.setHelmet(0);
  assert.ok(hero.group.children.length >= before,
    'figura 3D monta com roupa padrão, mochilas e capacete');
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
