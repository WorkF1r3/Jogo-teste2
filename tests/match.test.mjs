// Testes da Parte 2 (partida completa) rodando em Node, sem navegador:
// lógica pura + simulação real do motor da partida (Three.js sem renderer).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  STARTING_AMMO_TOTAL, STARTING_WEAPON_ID, WEAPONS, aimAssistCone,
  aimAssistSlowdown, applyAimAssist, helmetHeadshotReduction,
  helmetLevelOfKind, matchRewards, rollLootKind, rollWeapon,
  startingWeaponSlot,
} from '../src/matchLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { applyMatchResult } from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

function makeMatch({ mode = 'solo', seed = 42, aimAssist = 70 } = {}) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const events = [];
  let end = null;
  let snapshot = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: (s) => { snapshot = s; },
    onEvent: (e) => events.push(e),
    onEnd: (r) => { end = r; },
    sfx: () => {},
  }, { nickname: 'ErickTeste', mode, seed });
  return { match, settings, events, getEnd: () => end, getSnapshot: () => snapshot };
}

function run(match, seconds, dt = 1 / 30) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) match.update(dt, match.time);
}

function landPlayer(match) {
  run(match, 26); // pré-jogo cabine 25s -> avião
  assert.equal(match.phase, 'plane');
  match.jumpFromPlane();
  assert.equal(match.phase, 'falling');
  run(match, 3);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 60 * 30 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground', 'jogador deveria pousar no mapa');
}

test('lógica: mira que gruda, armas e recompensas', () => {
  assert.equal(aimAssistCone(0), 0);
  assert.ok(aimAssistCone(70) > 0.1 && aimAssistCone(100) > aimAssistCone(70));
  assert.equal(aimAssistSlowdown(0, 0.01), 1, '0% desliga a desaceleração');
  assert.ok(aimAssistSlowdown(70, 0.01) < 0.75, 'perto do alvo a câmera desacelera (gruda)');
  const shot = { x: 0, y: 0, z: -1 };
  const target = { x: 0.05, y: 0, z: -1 };
  const off = applyAimAssist(shot, target, 0);
  assert.equal(off.stuck, false);
  assert.ok(Math.abs(off.dir.x) < 1e-9, 'sem assistência o tiro não desvia');
  const on = applyAimAssist(shot, target, 100);
  assert.equal(on.stuck, true);
  assert.ok(on.dir.x > 0.04, 'com assistência o tiro é puxado para o alvo');
  assert.equal(Object.keys(WEAPONS).length, 9); // 8 de loot + Mini Uzi inicial (v34)
  // Mini Uzi inicial fraca: cai com ela, 20 no pente + 100 de reserva = 120.
  assert.equal(STARTING_WEAPON_ID, 'mini-uzi');
  assert.equal(WEAPONS['mini-uzi'].damage, 9);
  assert.equal(WEAPONS['mini-uzi'].magazine, 20);
  assert.equal(STARTING_AMMO_TOTAL, 120);
  assert.deepEqual(startingWeaponSlot(),
    { id: 'mini-uzi', ammo: 20, reserve: 100, attachments: [] });
  assert.ok(WEAPONS['mini-uzi'].damage < WEAPONS.pistola.damage,
    'inicial é a mais fraca: loot continua valendo');
  // Loot nunca devolve a Mini Uzi, em nenhum ponto da faixa do RNG.
  for (let i = 0; i < 100; i++) {
    assert.notEqual(rollWeapon(() => i / 100), 'mini-uzi');
    assert.notEqual(rollWeapon(() => i / 100, 0.08), 'mini-uzi');
  }
  // Capacete loot nv1/2/3: redução de headshot 25/40/55%.
  assert.equal(helmetLevelOfKind('helmet1'), 1);
  assert.equal(helmetLevelOfKind('helmet2'), 2);
  assert.equal(helmetLevelOfKind('helmet3'), 3);
  assert.equal(helmetLevelOfKind('vest'), 0);
  assert.equal(helmetHeadshotReduction(0), 0);
  assert.equal(helmetHeadshotReduction(1), 0.25);
  assert.equal(helmetHeadshotReduction(2), 0.4);
  assert.equal(helmetHeadshotReduction(3), 0.55);
  assert.equal(rollLootKind(() => 0.75), 'helmet1');
  assert.equal(rollLootKind(() => 0.80), 'helmet2');
  assert.equal(rollLootKind(() => 0.84), 'helmet3');
  const win = matchRewards({ placement: 1, totalPlayers: 20, kills: 5, coinsCollected: 100, won: true, quit: false });
  assert.equal(win.coins, 500 + 200 + 100);
  assert.equal(win.xp, 80 + 75);
});

test('fluxo: preparação -> avião -> pulo -> paraquedas -> pouso, 50 jogadores e loot', () => {
  const { match, getSnapshot } = makeMatch();
  assert.equal(match.phase, 'prep');
  assert.equal(match.aliveCount(), 50);
  // v34: jogador e bots caem com a Mini Uzi (20 + 100), loot por cima disso.
  assert.deepEqual(
    { id: match.slots[2].id, ammo: match.slots[2].ammo, reserve: match.slots[2].reserve },
    { id: 'mini-uzi', ammo: 20, reserve: 100 });
  assert.ok(match.bots.every((b) => b.weapon?.id === 'mini-uzi'),
    'bots também caem com a Mini Uzi');
  assert.ok(match.loot.some((l) => l.kind.startsWith('helmet')),
    'capacete nv1/2/3 no loot da ilha');
  assert.ok(match.loot.length > 120, `loot espalhado pelo mapa (${match.loot.length})`);
  assert.ok(match.loot.some((l) => l.kind === 'weapon'));
  assert.ok(match.loot.some((l) => l.kind === 'medkit'));
  landPlayer(match);
  const snap = getSnapshot();
  assert.equal(snap.phase, 'ground');
  assert.equal(snap.alive, 50);
  run(match, 25); // bots terminam de cair
  const landed = match.bots.filter((b) => b.state === 'ground').length;
  assert.ok(landed >= 35, `bots pousaram (${landed}/49)`);
  const armed = match.bots.filter((b) => b.weapon).length;
  assert.ok(armed >= 20, `bots pegaram armas (${armed})`);
});

test('loot: pegar arma, munição, kit, colete e moedas', () => {
  const { match } = makeMatch({ seed: 7 });
  landPlayer(match);
  const weaponLoot = match.loot.find((l) => l.kind === 'weapon' && !l.taken);
  match.playerPos.copy(weaponLoot.pos);
  match.pickup();
  assert.ok(match.slots[match.activeSlot], 'arma equipada após pegar');
  const medkit = match.loot.find((l) => l.kind === 'medkit' && !l.taken);
  match.playerPos.copy(medkit.pos);
  match.pickup();
  assert.equal(match.medkits, 1);
  match.hp = 100;
  match.heal();
  run(match, 3.2);
  assert.ok(match.hp > 165, `kit curou (hp=${Math.round(match.hp)})`);
  const vest = match.loot.find((l) => l.kind.startsWith('vest') && !l.taken);
  match.playerPos.copy(vest.pos);
  match.pickup();
  assert.ok(match.shield >= 50);
  assert.ok(match.vestLevel >= 1, 'colete nível equipado');
});

test('mira que gruda: erra com 0% e acerta com 100% no mesmo ângulo', () => {
  const { match, settings, events } = makeMatch({ seed: 99, aimAssist: 0 });
  landPlayer(match);
  // isola um rival à frente; os outros longe e desarmados
  const target = match.bots.find((b) => b.team === 'enemy');
  for (const bot of match.bots) {
    bot.weapon = null;
    bot.pos.set(match.playerPos.x + 400, 5, match.playerPos.z + 400);
    bot.state = 'ground';
    bot.landTime = match.time - 30;
    bot.zonePoint.copy(bot.pos);
  }
  const groundY = Math.max(getTerrainHeight(match.playerPos.x, match.playerPos.z), 0.15);
  match.playerPos.y = groundY;
  target.pos.set(match.playerPos.x, groundY, match.playerPos.z - 18);
  target.zonePoint.copy(target.pos);
  target.hp = 200;
  target.shield = 0;
  match.slots[0] = { id: 'sniper', ammo: 5, reserve: 10 };
  match.activeSlot = 0;
  // mira levemente ao lado do alvo (0,045 rad ≈ 0,8 m a 18 m)
  match.yaw = 0.045;
  match.pitch = 0.026;
  match.update(1 / 30, match.time);
  // câmera na cabeça para tiro determinístico
  const head = match.playerPos.clone().add(new THREE.Vector3(0, 1.62, 0));
  const hpBefore = target.hp;

  settings.aimAssist = 0;
  match['fireCd'] = 0;
  // reposiciona câmera depois do update (tryFire usa a câmera como origem)
  match.host.camera.position.copy(head);
  match.setFiring(true);
  match.setFiring(false);
  assert.equal(target.hp, hpBefore, 'sem assistência, tiro ao lado erra');

  settings.aimAssist = 100;
  match['fireCd'] = 0;
  target.pos.set(match.playerPos.x, groundY, match.playerPos.z - 18);
  match.host.camera.position.copy(head);
  match.setFiring(true);
  match.setFiring(false);
  assert.ok(target.hp < hpBefore, `com mira que gruda acerta (hp ${hpBefore} -> ${Math.round(target.hp)})`);
  assert.ok(events.some((e) => e.type === 'hit'), 'hitmarker/dano emitidos');
});

test('bots atiram no jogador e zona causa dano fora do círculo', () => {
  const { match } = makeMatch({ seed: 123 });
  landPlayer(match);
  // v49: seed pousa na base aérea (hangar bloqueia a linha); teste é do
  // tiro do bot, então põe os dois em campo aberto de Pochinok.
  match.playerPos.set(205, Math.max(getTerrainHeight(205, 86), 0.15), 86);
  const shooter = match.bots.find((b) => b.team === 'enemy');
  for (const bot of match.bots) {
    bot.pos.set(match.playerPos.x + 420, 5, match.playerPos.z + 420);
    bot.state = 'ground';
    bot.landTime = match.time - 30;
    bot.zonePoint.copy(bot.pos);
    bot.weapon = null;
  }
  shooter.pos.set(match.playerPos.x + 16, match.playerPos.y, match.playerPos.z - 10);
  shooter.zonePoint.copy(shooter.pos);
  match['botGainWeapon'](shooter);
  shooter.reaction = 0;
  shooter.skill = 1;
  match.shield = 0;
  const hpBefore = match.hp;
  run(match, 18);
  assert.ok(match.hp < hpBefore, `bot acertou o jogador (hp ${hpBefore} -> ${Math.round(match.hp)})`);

  // zona: força círculo longe com dano e confere a perda de vida
  match.hp = 200;
  match.shield = 0;
  match.zone.active = true;
  match.zone.shrinking = false;
  match.zone.timer = 999;
  match.zone.dps = 20;
  match.zone.radius = 10;
  match.zone.x = match.playerPos.x + 500;
  match.zone.z = match.playerPos.z + 500;
  run(match, 1.2);
  assert.ok(match.hp < 190, `dano da zona aplicado (hp=${Math.round(match.hp)})`);

  // airdrop ao começar a encolher na fase 2
  match.zone.phaseIndex = 1;
  match.zone.timer = 0.01;
  match.zone.shrinking = false;
  run(match, 0.2);
  assert.ok(match.snapshot().airdrop, 'caixa especial foi lançada');
  assert.equal(match.zone.shrinking, true);
});

test('vitória: eliminar todos os rivais encerra com campeão e recompensas salvam', () => {
  const { match, getEnd } = makeMatch({ seed: 5 });
  landPlayer(match);
  for (const bot of match.bots) {
    if (bot.team === 'enemy') match.damageBot(bot, 9999, true);
  }
  assert.equal(match.phase, 'ended');
  run(match, 2);
  const end = getEnd();
  assert.ok(end, 'onEnd chamado');
  assert.equal(end.won, true);
  assert.equal(end.placement, 1);
  assert.equal(end.kills, 49);
  const profile = {
    nickname: 'ErickTeste', playerId: '123', level: 1, xp: 90, coins: 100, gems: 0,
    jacket: 0, mode: 'solo', matches: 0, wins: 0, kills: 0,
    unlockedJackets: [0], claimedMail: false, claimedMissions: [], friends: [], createdAt: 0,
  };
  applyMatchResult(profile, end, matchRewards(end));
  assert.equal(profile.matches, 1);
  assert.equal(profile.wins, 1);
  assert.equal(profile.kills, 49);
  assert.ok(profile.coins > 1000);
  assert.ok(profile.level >= 2, 'XP subiu de nível');
});

test('derrota: morte mostra colocação e duo tem aliado', () => {
  const { match, getEnd } = makeMatch({ seed: 11, mode: 'duo' });
  landPlayer(match);
  assert.equal(match.bots.filter((b) => b.team === 'ally').length, 1);
  match.damagePlayer(9999, 'RivalTeste');
  assert.equal(match.phase, 'ended');
  run(match, 2);
  const end = getEnd();
  assert.equal(end.won, false);
  assert.equal(end.placement, 50);
});

test('pausa e sair da partida', () => {
  const { match, getEnd } = makeMatch({ seed: 3 });
  landPlayer(match);
  match.setPaused(true);
  const t = match.time;
  run(match, 2);
  assert.equal(match.time, t, 'pausado não avança o tempo');
  match.setPaused(false);
  match.quit();
  const end = getEnd();
  assert.equal(end.quit, true);
  assert.equal(end.placement, 50);
});
