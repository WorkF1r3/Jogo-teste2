// v34: limpeza geral (sem skins), capacete/mochila realistas, só Bermuda,
// paraquedas ram-air retangular, Mini Uzi inicial 120, gelo 50s e
// HUD/editor no formato do print (HUD 1/HUD 2, mapa grande com marca).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildParachute } from '../src/flight.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { generateWorldBlueprint, POIS } from '../src/map/worldData.ts';
import {
  WEAPONS, STARTING_WEAPON_ID, STARTING_AMMO_TOTAL, startingWeaponSlot,
  WALL_RECHARGE_SECONDS, WALL_MAX_CARRIED, WALL_START,
  helmetLevelOfKind, helmetHeadshotReduction, rollWeapon, makeRng,
} from '../src/matchLogic.ts';
import { BR_MAPS, resolveBrMap, brMapById } from '../src/modesLogic.ts';
import {
  WEAPON_SKINS, VEHICLE_SKINS, OUTFITS, BACKPACKS, skinPackCatalog,
} from '../src/store.ts';
import { sanitizeConfig, sanitizeWeaponSkins } from '../src/onlineLogic.ts';
import { loadOrCreateProfile, loadSettings, saveSettings } from '../src/store.ts';
import { HUD_BUTTONS, sanitizeHudLayout } from '../src/hudLayout.ts';
import { buildWeaponMesh, WEAPON_MODEL_SPECS } from '../src/weapons.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
globalThis.localStorage = {
  store: {}, getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; },
};

function makeMatch(opts = {}) {
  generateWorldBlueprint(undefined, 'bermuda');
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {}, walls: () => [],
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {},
    sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42, ...opts });
  return match;
}

test('sem skins: catálogos só padrão e mochilas realistas 1/2/3', () => {
  assert.deepEqual(WEAPON_SKINS.map((x) => x.id), ['padrao']);
  assert.deepEqual(VEHICLE_SKINS.map((x) => x.id), ['padrao']);
  assert.deepEqual(OUTFITS.map((x) => x.id), ['padrao']);
  assert.equal(BACKPACKS.length, 3);
  assert.deepEqual(BACKPACKS.map((b) => b.level), [1, 2, 3]);
  assert.ok(BACKPACKS.every((b) => b.style === 'realista'));
  assert.ok(skinPackCatalog().every((i) => i.kind === 'backpack'));
  const main = read('src/main.ts');
  assert.doesNotMatch(main, /SKINS DE ARMA|VISUAIS DE PERSONAGEM|Loja de skins|Download de skins/);
  assert.match(main, /MOCHILAS REALISTAS/);
  assert.match(main, /openBackpackManager/);
  assert.deepEqual(sanitizeWeaponSkins({ rifle: 'aurora' }), {});
});

test('save antigo: skin volta padrão, mochila fantasia vira realista do nível, progresso fica', () => {
  localStorage.store = {};
  localStorage.setItem('ilha_bermuda_profile_v2', JSON.stringify({
    nickname: 'ErickAntigo', playerId: 'ERICK-OLD', coins: 7777, gems: 33, level: 12,
    outfit: 'ninja-sombra', unlockedOutfits: ['padrao', 'ninja-sombra'],
    weaponSkins: { rifle: 'aurora' }, unlockedWeaponSkins: ['padrao', 'aurora'],
    vehicleSkin: 'chamas', unlockedVehicleSkins: ['padrao', 'chamas'],
    backpack: 'mochila-coroa', unlockedBackpacks: ['padrao', 'mochila-coroa', 'mochila-cristal'],
    brMap: 'vale',
  }));
  const p = loadOrCreateProfile('ErickAntigo');
  assert.equal(p.coins, 7777);
  assert.equal(p.gems, 33);
  assert.equal(p.outfit, 'padrao');
  assert.equal(p.vehicleSkin, 'padrao');
  assert.ok(Object.values(p.weaponSkins).every((v) => v === 'padrao'));
  assert.equal(p.brMap, 'bermuda');
  const bp = BACKPACKS.find((b) => b.id === p.backpack);
  assert.ok(bp && bp.style === 'realista', `mochila migrada: ${p.backpack}`);
  assert.ok(p.unlockedBackpacks.every((id) => BACKPACKS.some((b) => b.id === id)));
});

test('só Ilha Bermuda: seleção, blueprint e online', () => {
  assert.equal(BR_MAPS.length, 1);
  assert.equal(BR_MAPS[0].id, 'bermuda');
  for (const old of ['vale', 'terra', 'aurora', 'aleatorio', undefined]) {
    assert.equal(resolveBrMap(old).id, 'bermuda');
    assert.equal(brMapById(old).id, 'bermuda');
  }
  const bp = generateWorldBlueprint(7, 'vale');
  assert.equal(bp.mapId, 'bermuda');
  assert.ok(POIS.length > 5);
  assert.equal(sanitizeConfig({ mode: 'br', brMap: 'terra' }).brMap, 'bermuda');
  const main = read('src/main.ts');
  assert.doesNotMatch(main, /Vale da Brasa|Terra Nova|data-brmap|data-online-brmap/);
  assert.match(main, /MAPA ÚNICO: ILHA BERMUDA/);
});

test('paraquedas ram-air retangular: velame, células, cordas, slider, abre', () => {
  const rig = buildParachute(0xdc2626, true);
  assert.equal(rig.group.name, 'ParaquedasRamAirRetangular');
  const names = [];
  rig.group.traverse((o) => names.push(o.name));
  for (const n of ['ParaquedasVelameRetangular', 'ParaquedasCelulas', 'ParaquedasCordas', 'ParaquedasSlider']) {
    assert.ok(names.includes(n), `peça ${n}`);
  }
  rig.update(0, 1, 0);
  const box = new THREE.Box3().setFromObject(rig.group);
  const span = box.max.x - box.min.x;
  const chord = box.max.z - box.min.z;
  assert.ok(span > chord * 1.8, `retangular: envergadura ${span.toFixed(2)} x corda ${chord.toFixed(2)}`);
  let meshes = 0;
  rig.group.traverse((o) => { if (o.isMesh || o.isLineSegments) meshes += 1; });
  assert.ok(meshes <= 24, `draw calls do paraquedas: ${meshes}`);
});

test('capacete loot 1/2/3 reduz headshot e entra no loot', () => {
  assert.equal(helmetLevelOfKind('helmet1'), 1);
  assert.equal(helmetLevelOfKind('helmet3'), 3);
  assert.equal(helmetHeadshotReduction(1), 0.25);
  assert.equal(helmetHeadshotReduction(2), 0.4);
  assert.equal(helmetHeadshotReduction(3), 0.55);
  const match = makeMatch();
  assert.ok(match.loot.some((l) => l.kind.startsWith('helmet')), 'capacete no loot do mapa');
  const chars = read('src/characters.ts');
  assert.match(chars, /helmetPieces/);
  assert.match(chars, /backpackPieces/);
  assert.doesNotMatch(chars, /coroa|cristal|galaxia|magma/i);
});

test('Mini Uzi fraca inicial: 20 + 100 = 120, recarga consome reserva, loot continua', () => {
  assert.equal(STARTING_WEAPON_ID, 'mini-uzi');
  assert.equal(STARTING_AMMO_TOTAL, 120);
  assert.equal(WEAPONS['mini-uzi'].magazine, 20);
  assert.ok(WEAPONS['mini-uzi'].damage < WEAPONS.mp5.damage, 'fraca de verdade');
  const slot = startingWeaponSlot();
  assert.equal(slot.ammo + slot.reserve, 120);
  const match = makeMatch();
  assert.equal(match.slots[2].id, 'mini-uzi');
  assert.equal(match.slots[2].ammo, 20);
  assert.equal(match.slots[2].reserve, 100);
  assert.ok(match.bots.every((b) => b.weapon?.id === 'mini-uzi'), 'bots caem de Mini Uzi');
  assert.ok(match.loot.some((l) => l.kind === 'weapon'), 'loot de arma continua');
  const rng = makeRng(9);
  for (let i = 0; i < 200; i++) assert.notEqual(rollWeapon(rng), 'mini-uzi');
  // recarga consome a reserva (sem munição infinita)
  match.phase = 'ground';
  match.slots[2].ammo = 5;
  match.reload();
  for (let i = 0; i < 90; i++) match.update(1 / 30, match.time);
  assert.equal(match.slots[2].ammo, 20);
  assert.equal(match.slots[2].reserve, 85);
  // modelo e som próprios, poucas meshes
  const mesh = buildWeaponMesh(WEAPONS['mini-uzi']);
  let meshes = 0;
  mesh.traverse((o) => { if (o.isMesh) meshes += 1; });
  assert.ok(meshes <= 10, `meshes Mini Uzi: ${meshes}`);
  assert.ok(WEAPON_MODEL_SPECS['mini-uzi'].lengthM < WEAPON_MODEL_SPECS.mp5.lengthM);
  assert.match(read('src/audio.ts'), /'mini-uzi':/);
  assert.match(read('src/main.ts'), /Mini Uzi \(120 munições\)|120 munições/);
});

test('parede de gel: 1 a cada 50s, limite 4, HUD com contagem', () => {
  assert.equal(WALL_RECHARGE_SECONDS, 50);
  assert.equal(WALL_START, 1);
  assert.equal(WALL_MAX_CARRIED, 4);
  const match = makeMatch();
  match.phase = 'ground';
  assert.equal(match.wallItems, 1);
  match.wallItems = 0;
  match['wallRechargeT'] = 49;
  match.update(0.5, match.time);
  assert.equal(match.wallItems, 0, 'antes dos 50s não produz');
  match.update(1, match.time);
  assert.equal(match.wallItems, 1, 'aos 50s produz 1');
  const snap = match.snapshot();
  assert.ok(snap.wallRechargeLeft > 0 && snap.wallRechargeLeft <= 50);
  const main = read('src/main.ts');
  assert.match(main, /wall-count.*s\.walls\}\/4/);
  assert.match(main, /\+1 em \$\{s\.wallRechargeLeft\}s/);
});

test('HUD/editor do print: HUD 1/HUD 2, todos movimentáveis, transparência/tamanho salvos', () => {
  const ids = HUD_BUTTONS.map((b) => b.id);
  for (const id of ['fire', 'wall', 'grenade', 'minimap', 'team', 'mic', 'killfeed',
    'counter', 'joystick', 'weapons', 'jump', 'crouch', 'prone', 'sprint', 'scope', 'reload', 'heal']) {
    assert.ok(ids.includes(id), `botão movimentável: ${id}`);
  }
  const main = read('src/main.ts');
  assert.match(main, /HUD 1/);
  assert.match(main, /HUD 2/);
  assert.match(main, /Transparência/);
  assert.match(main, /Tamanho/);
  assert.match(main, /Salvar e aplicar/);
  assert.match(main, /Resetar/);
  assert.match(main, /VIVOS/);
  assert.match(main, /ABATES/);
  assert.match(main, /mic-btn/);
  assert.match(main, /kill-feed/);
  // presets persistem separados
  localStorage.store = {};
  const s = loadSettings();
  s.hudPreset = 2;
  s.hudLayouts[2] = sanitizeHudLayout({ fire: { dx: 5, dy: -3, scale: 40, opacity: 55 } });
  s.hudLayout = s.hudLayouts[2];
  saveSettings(s);
  const back = loadSettings();
  assert.equal(back.hudPreset, 2);
  assert.equal(back.hudLayouts[2].fire.scale, 40);
  assert.equal(back.hudLayouts[2].fire.opacity, 55);
  assert.equal(back.hudLayouts[1].fire.scale, 100);
});

test('mapa grande: abrir, marcar ponto, zoom, equipe/rota/zona', () => {
  const main = read('src/main.ts');
  assert.match(main, /big-map-canvas/);
  assert.match(main, /big-map-zoom-in/);
  assert.match(main, /big-map-zoom-out/);
  assert.match(main, /mapMarker/);
  assert.match(main, /drawBigMap/);
  assert.match(main, /Toque em qualquer canto para marcar e traçar a rota/);
  assert.match(main, /marker-chip/);
});

test('identidade v34 instala por cima da v33 preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
});
