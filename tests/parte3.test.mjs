// Testes da Parte 3: veículos/barco, tirolesa, lançador, granada,
// Parede Tempestade, personagens/habilidades e passe de missões.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { explosionDamage, GRENADE_RADIUS } from '../src/matchLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { LAUNCH_PADS, ZIPLINES } from '../src/map/worldData.ts';
import {
  CHARACTERS, MISSIONS, applyMatchToPass, emptyPassState, ensurePassPeriods,
  missionClaimId, passLevel,
} from '../src/progression.ts';
import { applyMatchResult, loadOrCreateProfile } from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

function makeMatch({ mode = 'solo', seed = 42, character = 'vex' } = {}) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const events = [];
  let end = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0, character),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: () => {},
    onEvent: (e) => events.push(e),
    onEnd: (r) => { end = r; },
    sfx: () => {},
  }, { nickname: 'ErickTeste', mode, seed, character });
  return { match, events, getEnd: () => end };
}

function run(match, seconds, dt = 1 / 30) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) match.update(dt, match.time);
}

function landPlayer(match) {
  run(match, 26);
  match.jumpFromPlane();
  run(match, 3);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 60 * 30 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground');
  // isola os bots longe e desarmados para testes determinísticos
  for (const bot of match.bots) {
    bot.weapon = null;
    bot.grenades = 0;
    bot.pos.set(match.playerPos.x + 420, 5, match.playerPos.z + 420);
    bot.state = 'ground';
    bot.landTime = match.time - 30;
    bot.zonePoint.copy(bot.pos);
  }
  match.hp = 200;
  match.zone.dps = 0;
}

function teleport(match, x, z) {
  match.playerPos.set(x, Math.max(getTerrainHeight(x, z), 0.15), z);
  match.setMove(0, 0);
}

test('lógica: dano de explosão e personagens', () => {
  assert.ok(explosionDamage(0) >= 90);
  assert.ok(explosionDamage(3) < explosionDamage(0));
  assert.equal(explosionDamage(GRENADE_RADIUS + 1), 0);
  assert.equal(CHARACTERS.length, 2); // v37: só Aurora/Atlas
  assert.deepEqual(CHARACTERS.map((c) => c.name), ['Aurora', 'Atlas']);
  assert.ok(CHARACTERS.every((c) => c.priceCoins === 0), 'os dois grátis');
  assert.ok(CHARACTERS.every((c) => c.speedMult === 1 && c.startShield === 0), 'sem vantagem antiga');
});

test('veículo terrestre: entrar, dirigir, sair e ícone no snapshot', () => {
  const { match } = makeMatch({ seed: 21 });
  landPlayer(match);
  const jeep = match.vehicles.find((v) => v.def.id === 'veh-bima-jeep');
  assert.ok(jeep, 'jipe existe no mapa');
  teleport(match, jeep.x + 2.2, jeep.z);
  const ctx = match.contextAction();
  assert.equal(ctx?.kind, 'vehicle', `contexto de veículo (${ctx?.label})`);
  match.interact();
  assert.equal(match.isDriving, true);
  assert.equal(match.stats.vehicleUses, 1);
  const startX = jeep.x;
  const startZ = jeep.z;
  match.setMove(0, 1); // acelerar
  run(match, 3.5);
  const moved = Math.hypot(jeep.x - startX, jeep.z - startZ);
  assert.ok(moved > 12, `jipe andou ${moved.toFixed(1)}m`);
  const snap = match.snapshot();
  assert.ok(snap.driving && snap.driving.speedKmh > 10, `velocidade no HUD (${snap.driving?.speedKmh} km/h)`);
  assert.ok(snap.vehicles.length >= 25, 'veículos no minimapa');
  match.setMove(0, 0);
  run(match, 1.5);
  match.interact(); // sair
  assert.equal(match.isDriving, false);
  assert.ok(match.playerPos.distanceTo(new THREE.Vector3(jeep.x, match.playerPos.y, jeep.z)) < 8,
    'saiu perto do veículo');
});

test('barco: entra, navega na água e não sobe na terra', () => {
  const { match } = makeMatch({ seed: 22 });
  landPlayer(match);
  const boat = match.vehicles.find((v) => v.def.kind === 'boat');
  assert.ok(boat);
  teleport(match, boat.x + 2.5, boat.z);
  match.playerPos.y = 0.2;
  assert.equal(match.contextAction()?.kind, 'vehicle');
  match.interact();
  assert.equal(match.isDriving, true);
  const startX = boat.x;
  const startZ = boat.z;
  match.setMove(0, 1);
  run(match, 4);
  const moved = Math.hypot(boat.x - startX, boat.z - startZ);
  assert.ok(moved > 10, `barco navegou ${moved.toFixed(1)}m`);
  assert.ok(Math.abs(boat.y - 0.15) < 0.35, `barco flutuando (y=${boat.y.toFixed(2)})`);
  assert.ok(getTerrainHeight(boat.x, boat.z) < 0.6, 'barco continua na água');
  match.interact();
  assert.equal(match.isDriving, false);
});

test('tirolesa: desliza até o outro lado e soltar no meio funciona', () => {
  const { match } = makeMatch({ seed: 23 });
  landPlayer(match);
  const zip = ZIPLINES[0];
  teleport(match, zip.start.x, zip.start.z);
  assert.equal(match.contextAction()?.kind, 'zipline');
  match.interact();
  assert.equal(match.isZiplining, true);
  assert.equal(match.stats.ziplineUses, 1);
  const start = match.playerPos.clone();
  run(match, 2);
  assert.ok(match.playerPos.distanceTo(start) > 25, 'deslizou pelo cabo');
  match.queueJump(); // solta no meio
  assert.equal(match.isZiplining, false);
  const hp = match.hp;
  run(match, 6);
  assert.equal(match.phase, 'ground');
  assert.equal(match.hp, hp, 'pouso da tirolesa sem dano');
  // usa de novo e vai até o fim
  teleport(match, zip.start.x, zip.start.z);
  match.interact();
  for (let i = 0; i < 30 * 20 && (match.isZiplining || match['launchVel']); i++) {
    match.update(1 / 30, match.time);
  }
  const endDist = Math.hypot(match.playerPos.x - zip.end.x, match.playerPos.z - zip.end.z);
  assert.ok(endDist < 45, `chegou perto do outro lado (${endDist.toFixed(0)}m)`);
});

test('lançador: sobe, aponta sem voar, depois lança na mira e pousa sem dano', () => {
  const { match } = makeMatch({ seed: 24 });
  landPlayer(match);
  const pad = LAUNCH_PADS[0];
  teleport(match, pad.x, pad.z);
  assert.equal(match.contextAction()?.kind, 'launcher');
  const hp = match.hp;
  match.interact(); // v46: sobe e aponta; NÃO lança instantâneo
  assert.equal(match.isLauncherAiming, true);
  assert.equal(match.stats.launcherUses, 0);
  assert.ok(Math.abs(match.playerPos.y - (pad.y + 1.18)) < 0.01, 'em cima do lançador');
  assert.equal(match.contextAction()?.kind, 'launcherLaunch');
  match.yaw = -Math.PI / 2; // mira para +X (leste)
  match.pitch = -0.08;
  const startX = match.playerPos.x;
  match.interact(); // agora sim: LANÇAR
  assert.equal(match.isLauncherAiming, false);
  assert.equal(match.stats.launcherUses, 1);
  run(match, 1.2);
  assert.ok(match.playerPos.x > startX + 25, `voou para leste (${(match.playerPos.x - startX).toFixed(0)}m)`);
  assert.ok(match.playerPos.y > pad.y + 8, 'ganhou altura');
  for (let i = 0; i < 30 * 25 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  run(match, 2);
  assert.equal(match.phase, 'ground');
  assert.equal(match.hp, hp, 'pouso do lançador sem dano de queda');
});

test('granada: arco, explosão com dano em área e dano em veículo', () => {
  const { match } = makeMatch({ seed: 25 });
  landPlayer(match);
  teleport(match, 40, 20);
  const target = match.bots.find((b) => b.team === 'enemy');
  target.pos.set(40, match.playerPos.y, -22); // onde a granada pousa
  target.zonePoint.copy(target.pos);
  target.hp = 200;
  target.shield = 0;
  match.grenades = 2;
  match.yaw = 0; // mira -Z
  match.pitch = -0.55; // mira para cima (pitch negativo = ceu)
  match.setGrenadeAim(true);
  assert.ok(match['arcLine'], 'arco de trajetória aparece ao segurar');
  match.throwGrenade();
  assert.equal(match.grenades, 1);
  assert.equal(match.stats.grenadesUsed, 1);
  run(match, 1); // granada em voo no arco
  target.shield = 0; match.explode(target.pos.clone().add(new THREE.Vector3(1, 1, 0)), 'player');
  assert.ok(target.hp < 200, `explosão machucou o rival (hp=${Math.round(target.hp)})`);
  // veículo perto da explosão também toma dano
  const jeep = match.vehicles.find((v) => v.def.kind === 'jeep');
  const hpBefore = jeep.hp;
  match.explode(new THREE.Vector3(jeep.x + 2, jeep.y + 1, jeep.z), 'player');
  assert.ok(jeep.hp < hpBefore, 'veículo tomou dano da explosão');
  match.damageVehicle(jeep, 9999, true);
  assert.equal(jeep.destroyed, true, 'veículo explode ao zerar a vida');
});

test('Parede Tempestade: bloqueia tiro, toma dano e é destruída', () => {
  const { match } = makeMatch({ seed: 26 });
  landPlayer(match);
  teleport(match, 40, 20);
  const target = match.bots.find((b) => b.team === 'enemy');
  target.pos.set(40, match.playerPos.y, 8);
  target.zonePoint.copy(target.pos);
  target.hp = 200;
  target.shield = 0;
  match.wallItems = 2;
  match.yaw = 0;
  match.pitch = 0.03;
  match.placeWall();
  assert.equal(match.wallItems, 1);
  assert.equal(match['iceWalls'].length, 1);
  const wall = match['iceWalls'][0];
  const wallHp = wall.hp;
  match.slots[0] = { id: 'rifle', ammo: 30, reserve: 60 };
  match.activeSlot = 0;
  match.host.camera.position.copy(match.playerPos.clone().add(new THREE.Vector3(0, 1.62, 0)));
  match.setFiring(true);
  match.setFiring(false);
  assert.equal(target.hp, 200, 'tiro não atravessou a parede');
  assert.ok(wall.hp < wallHp, `parede tomou o dano (${wallHp} -> ${Math.round(wall.hp)})`);
  // movimento também é bloqueado
  const pos = { x: wall.pos.x, y: wall.pos.y, z: wall.pos.z };
  match['collideIce'](pos);
  assert.ok(Math.abs(pos.z - wall.pos.z) > 0.3, 'parede empurra quem tenta atravessar');
  // explosão destrói
  match.explode(wall.pos.clone().add(new THREE.Vector3(0, 1, 0)), 'player');
  match.explode(wall.pos.clone().add(new THREE.Vector3(0, 1, 0)), 'player');
  assert.equal(match['iceWalls'].length, 0, 'parede destruída pela explosão');
});

test('personagens: Aurora/Atlas iguais, antigos migram', () => {
  const rafa = makeMatch({ seed: 27, character: 'rafa' });
  assert.equal(rafa.match.character.name, 'Atlas', 'Rafa antigo vira Atlas');
  assert.equal(rafa.match.shield, 0, 'sem escudo de personagem removido');
  const iara = makeMatch({ seed: 28, character: 'iara' });
  assert.equal(iara.match.character.name, 'Aurora', 'Iara antiga vira Aurora');
  const measure = (character) => {
    const { match } = makeMatch({ seed: 29, character });
    landPlayer(match);
    teleport(match, 40, 60);
    match.yaw = 0;
    match.setSprint(true);
    match.setMove(0, 1);
    const z0 = match.playerPos.z;
    run(match, 1.5);
    return Math.abs(match.playerPos.z - z0);
  };
  assert.ok(Math.abs(measure('vex') - measure('nina')) < 0.6, 'mesma velocidade');
});

test('passe: progresso de missões, níveis, resgate e virada de dia', () => {
  const pass = emptyPassState(new Date('2026-12-11T12:00:00Z'));
  applyMatchToPass(pass,
    { kills: 3, placement: 4, won: false, quit: false },
    { damageDealt: 420, vehicleUses: 1, ziplineUses: 1, launcherUses: 0, grenadesUsed: 1, wallsPlaced: 1 },
    new Date('2026-12-11T12:00:00Z'));
  assert.equal(pass.missionProgress['d-play'], 1);
  assert.equal(pass.missionProgress['d-kills'], 3);
  assert.equal(pass.missionProgress['d-top5'], 1);
  assert.equal(pass.missionProgress['d-vehicle'], 1);
  assert.equal(pass.missionProgress['d-zipline'], 1);
  assert.ok(pass.missionProgress['d-damage'] >= 300);
  assert.ok(pass.passXp > 0, 'XP do passe subiu');
  const mission = MISSIONS.find((m) => m.id === 'd-kills');
  assert.equal(missionClaimId(mission, pass), 'd-kills@2026-12-11');
  pass.claimedPassMissions.push(missionClaimId(mission, pass));
  // virada de dia zera diárias, mantém semanais e XP
  ensurePassPeriods(pass, new Date('2026-12-12T12:00:00Z'));
  assert.equal(pass.missionProgress['d-kills'], undefined);
  assert.equal(pass.missionProgress['w-kills'], 3);
  assert.equal(pass.claimedPassMissions.length, 0);
  assert.ok(pass.passXp > 0);
  assert.equal(passLevel(0), 0);
  assert.equal(passLevel(250), 2);
});

test('perfil antigo migra e resultado da partida alimenta o passe', () => {
  localStorage.store = {};
  localStorage.setItem('ilha_bermuda_profile_v2', JSON.stringify({
    nickname: 'Erick', playerId: '123456789', level: 3, xp: 10, coins: 900, gems: 40,
    jacket: 1, mode: 'duo', matches: 5, wins: 1, kills: 12,
    unlockedJackets: [0, 1, 2, 3], claimedMail: true, claimedMissions: [], friends: [],
    createdAt: 1,
  }));
  const profile = loadOrCreateProfile('Erick');
  assert.equal(profile.coins, 900, 'moedas preservadas');
  assert.equal(profile.character, 'nina');
  assert.deepEqual(profile.unlockedCharacters, ['nina', 'vex']);
  assert.ok(profile.pass && profile.pass.passXp === 0);
  applyMatchResult(profile,
    { kills: 2, won: false, placement: 3, quit: false },
    { coins: 300, xp: 45 },
    { damageDealt: 350, vehicleUses: 1, ziplineUses: 0, launcherUses: 1, grenadesUsed: 0, wallsPlaced: 1 });
  assert.equal(profile.matches, 6);
  assert.equal(profile.pass.missionProgress['d-vehicle'], 1);
  assert.ok(profile.pass.passXp > 0);
  const saved = JSON.parse(localStorage.getItem('ilha_bermuda_profile_v2'));
  assert.equal(saved.character, 'nina');
  assert.ok(saved.pass.passXp > 0, 'passe salvo no aparelho');
});

test('aliado reagrupa quando fica para trás e stats vão no resultado', () => {
  const { match, getEnd } = makeMatch({ seed: 30, mode: 'duo' });
  landPlayer(match);
  const ally = match.bots.find((b) => b.team === 'ally');
  ally.pos.set(match.playerPos.x + 220, 5, match.playerPos.z + 220);
  ally.zonePoint.copy(ally.pos);
  run(match, 1);
  assert.ok(ally.pos.distanceTo(match.playerPos) < 40,
    `aliado reagrupou (${ally.pos.distanceTo(match.playerPos).toFixed(0)}m)`);
  const jeep = match.vehicles.find((v) => v.def.id === 'veh-bima-jeep');
  teleport(match, jeep.x + 2.2, jeep.z);
  match.interact();
  match.quit();
  const end = getEnd();
  assert.equal(end.stats.vehicleUses, 1, 'stats da Parte 3 no resultado');
});
