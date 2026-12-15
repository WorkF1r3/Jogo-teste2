// v47: duas armas principais (AR/SMG e categorias longas coerentes),
// último slot só pistola/Mini Uzi, corpo a corpo separado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  MELEE_SLOT, SIDEARM_SLOT, WEAPON_IDS, isPrimaryWeapon, isSidearmWeapon,
  normalizeWeaponSlots, weaponFitsSlot, weaponPickupTarget, weaponSlotCategory,
} from '../src/matchLogic.ts';
import { REMOTE_ACTIONS } from '../src/onlineLogic.ts';
import { DEFAULT_SETTINGS } from '../src/store.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
globalThis.localStorage = {
  store: {}, getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};
const HOST = {
  id: 'host', name: 'Erick', character: 'vex', jacket: 0, outfit: 'padrao',
  backpack: 'padrao', clanTag: '', team: 'ally', weaponSkins: {},
};
const G1 = {
  id: 'gamigoum1', name: 'AmigoUm', character: 'nina', jacket: 1,
  outfit: 'padrao', backpack: 'padrao', clanTag: '', team: 'ally', weaponSkins: {},
};

function makeMatch({ gameMode = 'br', online = false, role = 'host', selfId = 'host', seed = 47, explore = false } = {}) {
  const settings = { ...DEFAULT_SETTINGS, aimAssist: 70 };
  return new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0, 'vex'),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {}, walls: () => [],
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {},
    onCsEnd: () => {}, onTrainingEnd: () => {}, onQuit: () => {}, sfx: () => {},
  }, {
    nickname: role === 'host' ? 'Erick' : 'AmigoUm',
    mode: online || gameMode !== 'br' ? 'squad' : 'solo',
    seed, gameMode, character: 'vex', explore,
    ...(online ? { online: { role, selfId, humans: [HOST, G1] } } : {}),
  });
}
function run(match, seconds, dt = 1 / 30) {
  for (let i = 0; i < Math.round(seconds / dt); i++) match.update(dt, match.time);
}
function land(match) {
  run(match, 26);
  match.jumpFromPlane();
  run(match, 3);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 60 * 30 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground');
  for (const bot of match.bots) {
    if (bot.human) continue;
    bot.weapon = null; bot.grenades = 0;
    bot.pos.set(match.playerPos.x + 420, 5, match.playerPos.z + 420);
    bot.state = 'ground'; bot.landTime = match.time - 30; bot.zonePoint.copy(bot.pos);
  }
  match.hp = 200; match.zone.dps = 0;
  match.playerPos.set(40, Math.max(getTerrainHeight(40, 80), 0.15), 80);
}
function putWeaponAtPlayer(match, id) {
  for (const item of match.loot) item.taken = true;
  const item = match.loot[0];
  item.taken = false; item.kind = 'weapon'; item.weapon = id; item.airdrop = false;
  item.pos.copy(match.playerPos); item.group.visible = true;
  return item;
}
const slot = (id) => ({ id, ammo: 10, reserve: 20, attachments: [] });

test('v47 categorias: principais 1/2 e último slot só pistola/Mini Uzi', () => {
  assert.equal(SIDEARM_SLOT, 2);
  assert.equal(MELEE_SLOT, 3);
  for (const id of ['pistola', 'mini-uzi']) {
    assert.equal(weaponSlotCategory(id), 'sidearm');
    assert.equal(isSidearmWeapon(id), true);
    assert.equal(weaponFitsSlot(id, 0), false);
    assert.equal(weaponFitsSlot(id, 1), false);
    assert.equal(weaponFitsSlot(id, 2), true);
  }
  for (const id of WEAPON_IDS.filter((x) => !['pistola', 'mini-uzi'].includes(x))) {
    assert.equal(weaponSlotCategory(id), 'primary', id);
    assert.equal(isPrimaryWeapon(id), true, id);
    assert.equal(weaponFitsSlot(id, 0), true, id);
    assert.equal(weaponFitsSlot(id, 1), true, id);
    assert.equal(weaponFitsSlot(id, 2), false, id);
  }
  assert.equal(weaponPickupTarget([null, null, slot('mini-uzi')], 'xm8', 2), 0);
  assert.equal(weaponPickupTarget([slot('xm8'), null, slot('mini-uzi')], 'mp5', 0), 1);
  assert.equal(weaponPickupTarget([slot('xm8'), slot('mp5'), slot('mini-uzi')], 'rifle', 1), 1,
    'duas principais cheias: substitui a principal ativa');
  assert.equal(weaponPickupTarget([slot('xm8'), slot('mp5'), slot('mini-uzi')], 'rifle', 2), 0,
    'na secundária: substitui a principal 1');
  assert.equal(weaponPickupTarget([slot('xm8'), slot('mp5'), slot('mini-uzi')], 'rifle', 3), 0,
    'no corpo a corpo: substitui a principal 1');
  assert.equal(weaponPickupTarget([slot('xm8'), slot('mp5'), slot('mini-uzi')], 'pistola', 0), 2);
  assert.deepEqual(
    normalizeWeaponSlots([slot('mini-uzi'), slot('pistola')]).map((s) => s?.id ?? null),
    [null, null, 'mini-uzi'], 'lista antiga normaliza sem pistola nas principais');
  assert.deepEqual(
    normalizeWeaponSlots([slot('pistola'), slot('xm8'), slot('rifle')]).map((s) => s?.id ?? null),
    ['rifle', 'xm8', 'pistola'], 'armas fora do slot vão p/ categoria certa');
});

test('v47 spawn BR/explorar: Mini Uzi 120 no último slot, principais livres', () => {
  for (const opts of [{}, { explore: true }]) {
    const match = makeMatch({ seed: 471, ...opts });
    assert.equal(match.slots.length, 3);
    assert.equal(match.slots[0], null);
    assert.equal(match.slots[1], null);
    assert.equal(match.slots[2].id, 'mini-uzi');
    assert.equal(match.slots[2].ammo + match.slots[2].reserve, 120);
    assert.equal(match.activeSlot, 2);
    const snap = match.snapshot();
    assert.equal(snap.slots[2].name, 'Mini Uzi');
    assert.equal(snap.activeSlot, 2);
  }
});

test('v47 pickup: AR/SMG enchem principais, pistola troca só o último slot', () => {
  const match = makeMatch({ seed: 472 });
  land(match);
  putWeaponAtPlayer(match, 'xm8'); match.pickup();
  assert.deepEqual(match.slots.map((s) => s?.id ?? null), ['xm8', null, 'mini-uzi']);
  assert.equal(match.activeSlot, 0);
  putWeaponAtPlayer(match, 'mp5'); match.pickup();
  assert.deepEqual(match.slots.map((s) => s?.id ?? null), ['xm8', 'mp5', 'mini-uzi']);
  assert.equal(match.activeSlot, 1);
  // terceira principal substitui a ativa e a antiga cai como loot
  putWeaponAtPlayer(match, 'rifle'); match.pickup();
  assert.deepEqual(match.slots.map((s) => s?.id ?? null), ['xm8', 'rifle', 'mini-uzi']);
  assert.equal(match.activeSlot, 1);
  assert.ok(match.loot.some((l) => !l.taken && l.kind === 'weapon' && l.weapon === 'mp5'),
    'MP5 substituída caiu no chão');
  // pistola nunca entra nas principais: substitui a Mini Uzi no último slot
  putWeaponAtPlayer(match, 'pistola'); match.pickup();
  assert.deepEqual(match.slots.map((s) => s?.id ?? null), ['xm8', 'rifle', 'pistola']);
  assert.equal(match.activeSlot, 2);
  assert.ok(match.loot.some((l) => !l.taken && l.kind === 'weapon' && l.weapon === 'mini-uzi'));
  // Mini Uzi de volta substitui só a pistola
  putWeaponAtPlayer(match, 'mini-uzi'); match.pickup();
  assert.deepEqual(match.slots.map((s) => s?.id ?? null), ['xm8', 'rifle', 'mini-uzi']);
  // pegar a mesma arma não duplica nem perde reserva: vira munição
  const reserveBefore = match.slots[2].reserve;
  putWeaponAtPlayer(match, 'mini-uzi'); match.pickup();
  assert.deepEqual(match.slots.map((s) => s?.id ?? null), ['xm8', 'rifle', 'mini-uzi']);
  assert.ok(match.slots[2].reserve > reserveBefore);
  // troca entre 1/2/último e corpo a corpo separado
  match.switchWeapon(0); assert.equal(match.activeSlot, 0);
  match.switchWeapon(1); assert.equal(match.activeSlot, 1);
  match.switchWeapon(2); assert.equal(match.activeSlot, 2);
  match.switchWeapon(3); assert.equal(match.snapshot().activeSlot, 3);
  assert.equal(match.slots.length, 3, 'corpo a corpo não vira slot de arma');
});

test('v47 CS/zumbi/treino: pistola no último slot e compras por categoria', () => {
  const cs = makeMatch({ gameMode: 'cs', seed: 473 });
  assert.deepEqual(cs.slots.map((s) => s?.id ?? null), [null, null, 'pistola']);
  assert.equal(cs.activeSlot, 2);
  cs.csCoins = 20000;
  assert.equal(cs.csBuy('xm8'), true);
  assert.equal(cs.csBuy('mp5'), true);
  assert.deepEqual(cs.slots.map((s) => s?.id ?? null), ['xm8', 'mp5', 'pistola']);
  assert.equal(cs.csBuy('mini-uzi'), true);
  assert.deepEqual(cs.slots.map((s) => s?.id ?? null), ['xm8', 'mp5', 'mini-uzi'],
    'Mini Uzi comprada substitui pistola no último slot');
  cs.switchWeapon(1);
  assert.equal(cs.csBuy('rifle'), true);
  assert.deepEqual(cs.slots.map((s) => s?.id ?? null), ['xm8', 'rifle', 'mini-uzi'],
    'terceira principal comprada substitui a principal ativa');

  const zombie = makeMatch({ gameMode: 'zombies', seed: 474 });
  assert.deepEqual(zombie.slots.map((s) => s?.id ?? null), [null, null, 'pistola']);
  assert.equal(zombie.activeSlot, 2);
  zombie.playerPos.set(-156, 4.2, 183);
  zombie.zPoints = 10000;
  assert.equal(zombie.zombieBuy('rifle'), true);
  assert.deepEqual(zombie.slots.map((s) => s?.id ?? null), ['rifle', null, 'pistola']);

  const training = makeMatch({ gameMode: 'training', seed: 475 });
  assert.deepEqual(training.slots.map((s) => s?.id ?? null), ['rifle', null, 'pistola']);
  assert.equal(training.activeSlot, 0);
  training.trainingGiveWeapon('pistola');
  assert.equal(training.activeSlot, 2);
  training.trainingGiveWeapon('mini-uzi');
  assert.deepEqual(training.slots.map((s) => s?.id ?? null), ['rifle', null, 'mini-uzi']);
  training.trainingGiveWeapon('mp40');
  assert.deepEqual(training.slots.map((s) => s?.id ?? null), ['rifle', 'mp40', 'mini-uzi'],
    'principal da bancada ocupa principal livre quando secundária está ativa');
});

test('v47 online: convidado nasce, pega e troca com os mesmos slots', () => {
  assert.ok(REMOTE_ACTIONS.includes('slot0'));
  assert.ok(REMOTE_ACTIONS.includes('slot1'));
  assert.ok(REMOTE_ACTIONS.includes('slot2'));
  assert.ok(REMOTE_ACTIONS.includes('slot3'), 'corpo a corpo online separado');
  const host = makeMatch({ online: true, seed: 476 });
  assert.deepEqual(host.slots.map((s) => s?.id ?? null), [null, null, 'mini-uzi']);
  land(host); run(host, 25);
  const g1 = host.humanBot(G1.id);
  assert.equal(g1.state, 'ground');
  assert.deepEqual(g1.human.slots.map((s) => s?.id ?? null), [null, null, 'mini-uzi']);
  assert.equal(g1.human.activeSlot, 2);
  let seq = 1;
  const send = (actions) => host.applyRemoteInput(G1.id, {
    seq: seq++, moveX: 0, moveY: 0, yaw: 0, pitch: 0.22, firing: false,
    sprint: false, scoped: false, revive: false, repair: false, aimAssist: 70, actions,
  });
  const guestPickup = (id) => {
    for (const item of host.loot) item.taken = true;
    const item = host.loot[0];
    item.taken = false; item.kind = 'weapon'; item.weapon = id; item.airdrop = false;
    item.pos.copy(g1.pos); item.group.visible = true;
    send(['pickup']);
  };
  guestPickup('xm8');
  guestPickup('mp5');
  assert.deepEqual(g1.human.slots.map((s) => s?.id ?? null), ['xm8', 'mp5', 'mini-uzi']);
  guestPickup('pistola');
  assert.deepEqual(g1.human.slots.map((s) => s?.id ?? null), ['xm8', 'mp5', 'pistola']);
  send(['slot3']);
  assert.equal(g1.human.activeSlot, 3);
  const guest = makeMatch({ online: true, role: 'guest', selfId: G1.id, seed: 476 });
  guest.applyNetSnapshot(host.netSnapshotFor(G1.id, []));
  const snap = guest.snapshot();
  assert.deepEqual(snap.slots.map((s) => s?.id ?? null), ['xm8', 'mp5', 'pistola']);
  assert.equal(snap.activeSlot, 3, 'espelho vê corpo a corpo separado');
});

test('v47 HUD/editor/teclado: rótulos claros e soco separado', () => {
  const main = read('src/main.ts');
  assert.match(main, /Arma principal 1: AR ou SMG/);
  assert.match(main, /Arma principal 2: AR ou SMG/);
  assert.match(main, /Último slot: pistola ou Mini Uzi/);
  assert.match(main, /bindPress\('slot-0', \(\) => match\.switchWeapon\(0\)\)/);
  assert.match(main, /bindPress\('slot-1', \(\) => match\.switchWeapon\(1\)\)/);
  assert.match(main, /bindPress\('slot-2', \(\) => match\.switchWeapon\(2\)\)/);
  assert.match(main, /punch-btn/, 'soco continua botão separado');
  assert.match(main, /Digit4/, 'tecla 4 corpo a corpo');
  assert.doesNotMatch(main, /class="slot-reserve">∞/, 'último slot não é ∞/melee');
});

test('identidade v47: versionCode 52, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /versionCode="56"/);
  assert.match(manifest, /51\.0-asfalto-controles-marcador-rota/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /screenOrientation="sensorLandscape"/);
  assert.match(read('package.json'), /51\.0\.0-asfalto-controles-marcador-rota/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
});
