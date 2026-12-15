// Testes da Parte 4: Contra Squad 4x4 (compra, rounds, placar, vitória e
// derrota), Treino de Mira (alvos, desafio, recorde, calibração) e acessórios.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ATTACHMENTS, CS_SHOP, csBotLoadout, csCoinsAfterRound, csRewards,
  magazineCapacity, recoilMult, scopedFov, trainingChallengeReward,
  trainingHitPoints,
} from '../src/modesLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  applyCsResult, applyTrainingResult, loadOrCreateProfile,
} from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

function makeMatch({ gameMode = 'cs', seed = 42, aimAssist = 70 } = {}) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const events = [];
  let csEnd = null;
  let trainingEnd = null;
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
    onEnd: () => {},
    onCsEnd: (r) => { csEnd = r; },
    onTrainingEnd: (r) => { trainingEnd = r; },
    onQuit: () => {},
    sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'squad', seed, gameMode });
  return {
    match, settings, events,
    getCsEnd: () => csEnd, getTrainingEnd: () => trainingEnd,
    getSnapshot: () => snapshot,
  };
}

function run(match, seconds, dt = 1 / 30) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) match.update(dt, match.time);
}

function killTeam(match, team) {
  for (const bot of match.bots.filter((b) => b.team === team && b.alive)) {
    match.damageBot(bot, 9999, team === 'enemy', false, team === 'ally' ? 'RivalTeste' : undefined);
  }
}

test('lógica: acessórios, economia do CS e pontuação do treino', () => {
  assert.equal(magazineCapacity('rifle', []), 30);
  assert.equal(magazineCapacity('rifle', ['mag']), 45, 'carregador estendido +50%');
  assert.ok(scopedFov('rifle', ['scope']) < scopedFov('rifle', []), 'mira telescópica dá mais zoom');
  assert.equal(recoilMult(['silencer']), 0.5);
  assert.equal(Object.keys(ATTACHMENTS).length, 6);
  assert.ok(CS_SHOP.length >= 12);
  assert.equal(csCoinsAfterRound(800, true), 2200);
  assert.equal(csCoinsAfterRound(7900, true), 8000, 'teto de moedas');
  const poor = csBotLoadout(800, () => 0.9);
  assert.equal(poor.weapon, 'pistola', 'bot pobre compra pistola');
  const rich = csBotLoadout(6000, () => 0.9);
  assert.ok(['sniper', 'rifle'].includes(rich.weapon), 'bot rico compra arma forte');
  assert.ok(trainingHitPoints(20, true, 50) > trainingHitPoints(20, false, 10),
    'headshot longe vale mais');
  const rec = trainingChallengeReward(800, 500);
  assert.equal(rec.newRecord, true);
  assert.ok(rec.coins > 100);
  const farm = trainingChallengeReward(800, 900);
  assert.equal(farm.newRecord, false);
  assert.ok(farm.coins <= 25, 'sem recorde paga pouco (anti-farm)');
  assert.equal(trainingChallengeReward(50, 0).coins, 0, 'desafio fraco não paga');
  assert.ok(csRewards({ won: true, quit: false, scoreUs: 4, scoreThem: 2, kills: 6, deaths: 2, mvpName: 'x', mvpKills: 6 }).coins > 800);
});

test('Contra Squad: compra, round por eliminação, placar, respawn e equipamento mantido', () => {
  const { match, getSnapshot } = makeMatch();
  assert.equal(match.phase, 'ground', 'sem avião no CS');
  assert.equal(match.bots.length, 7);
  assert.equal(match.bots.filter((b) => b.team === 'ally').length, 3);
  assert.equal(match.bots.filter((b) => b.team === 'enemy').length, 4);
  let snap = getSnapshot();
  assert.equal(snap.gameMode, 'cs');
  assert.equal(snap.cs.phase, 'buy');
  assert.equal(snap.cs.coins, 800);
  assert.equal(match.slots[2].id, 'pistola', 'pistola no último slot');

  assert.equal(match.csBuy('smg'), false, 'sem moedas para SMG no round 1');
  assert.equal(match.csBuy('vest'), true, 'comprou colete');
  assert.equal(match.shield, 100);
  assert.equal(getSnapshot().cs.coins, 200);

  match.csReady();
  assert.equal(getSnapshot().cs.phase, 'fight');
  killTeam(match, 'enemy');
  snap = getSnapshot();
  assert.equal(snap.cs.phase, 'roundEnd');
  assert.equal(snap.cs.scoreUs, 1);
  assert.equal(snap.cs.coins, 200 + 4 * 300 + 1400, 'abates + vitória do round pagam moedas');

  run(match, 4); // fim do round -> compra do round 2
  snap = getSnapshot();
  assert.equal(snap.cs.round, 2);
  assert.equal(snap.cs.phase, 'buy');
  assert.equal(snap.cs.aliveThem, 4, 'rivais renascem');
  assert.ok(match.bots.every((b) => b.alive && b.weapon), 'bots compraram armas');
  assert.equal(match.shield, 100, 'sobreviveu: manteve o colete');

  // compra rifle + acessórios
  assert.equal(match.csBuy('rifle'), true);
  assert.equal(match.csBuy('scope4'), true);
  assert.equal(match.csBuy('mag'), true);
  assert.equal(match.slots[0].id, 'rifle');
  assert.deepEqual(match.slots[0].attachments.sort(), ['mag', 'scope4']);
  assert.equal(match.slots[0].ammo, 45, 'carregador estendido aplicado');
  assert.equal(match.slots[2].id, 'pistola', 'pistola continua no último slot');
});

test('Contra Squad: vitória 4 rounds, MVP, recompensas e missões salvas', () => {
  const { match, getCsEnd } = makeMatch({ seed: 7 });
  for (let round = 0; round < 4; round++) {
    match.csReady();
    killTeam(match, 'enemy');
    run(match, 6);
  }
  const end = getCsEnd();
  assert.ok(end, 'partida terminou');
  assert.equal(end.won, true);
  assert.equal(end.scoreUs, 4);
  assert.equal(end.kills, 16);
  assert.equal(end.mvpName, 'ErickTeste');
  assert.equal(end.stats.csMatches, 1);
  assert.equal(end.stats.csRoundsWon, 4);

  const profile = loadOrCreateProfile('ErickTeste');
  const coinsBefore = profile.coins;
  applyCsResult(profile, end, csRewards(end));
  assert.equal(profile.csMatches, 1);
  assert.equal(profile.csWins, 1);
  assert.equal(profile.csKills, 16);
  assert.ok(profile.coins > coinsBefore, 'recompensa em moedas');
  assert.ok((profile.pass.missionProgress['d-cs-play'] ?? 0) >= 1, 'missão CS progrediu');
  assert.ok((profile.pass.missionProgress['d-cs-rounds'] ?? 0) >= 4);
  assert.ok((profile.pass.missionProgress['w-cs-win'] ?? 0) >= 1);
});

test('Contra Squad: morte perde equipamento, derrota 0x4 e empate por tempo', () => {
  const { match, getSnapshot, getCsEnd } = makeMatch({ seed: 11 });
  match.csBuy('vest');
  match.csReady();
  match.damagePlayer(9999, match.bots.find((b) => b.team === 'enemy').name);
  assert.equal(match.hp, 0);
  killTeam(match, 'ally');
  assert.equal(getSnapshot().cs.scoreThem, 1, 'round do rival');
  run(match, 4);
  assert.equal(match.hp, 200, 'volta no round seguinte');
  assert.equal(match.shield, 0, 'morreu: perdeu o colete');
  assert.equal(match.slots[2].id, 'pistola', 'morreu: volta de pistola no último slot');

  for (let round = 0; round < 3; round++) {
    match.csReady();
    match.damagePlayer(9999, 'RivalTeste');
    killTeam(match, 'ally');
    run(match, 6);
  }
  const end = getCsEnd();
  assert.ok(end);
  assert.equal(end.won, false);
  assert.equal(end.scoreThem, 4);
  assert.equal(end.deaths, 4);

  // empate: tempo acaba com todos vivos e mesma vida
  const draw = makeMatch({ seed: 13 });
  for (const bot of draw.match.bots) { bot.weapon = null; bot.grenades = 0; bot.walls = 0; }
  draw.match.csReady();
  run(draw.match, 106, 0.1);
  const snap = draw.getSnapshot();
  assert.equal(snap.cs.scoreUs, 0);
  assert.equal(snap.cs.scoreThem, 0);
  assert.equal(snap.cs.round, 2, 'empate vai para o próximo round');
  assert.equal(snap.cs.phase, 'buy');
});

function aimAt(match, targetPos, height = 1.15, yawOffset = 0) {
  const head = match.playerPos.clone().add(new THREE.Vector3(0, 1.62, 0));
  const to = targetPos.clone().add(new THREE.Vector3(0, height, 0)).sub(head);
  const dist = to.length();
  match.yaw = Math.atan2(-to.x, -to.z) + yawOffset;
  match.pitch = Math.asin(THREE.MathUtils.clamp(-to.y / dist, -1, 1));
  match.host.camera.position.copy(head);
  match['fireCd'] = 0;
}

test('Treino: bancada, acessórios, alvo parado/móvel, headshot e desafio com recorde', () => {
  const { match, getSnapshot, getTrainingEnd } = makeMatch({ gameMode: 'training', seed: 5 });
  assert.equal(match.bots.length, 8, '8 alvos/bonecos');
  assert.ok(match.bots.some((b) => b.training === 'moving'));
  assert.ok(match.bots.some((b) => b.training === 'dummy'));
  assert.equal(match.slots[0].id, 'rifle');

  match.trainingGiveWeapon('sniper');
  assert.equal(match.slots[0].id, 'sniper');
  match.trainingToggleAttachment('mag');
  assert.equal(match.slots[0].ammo, 8, 'sniper com carregador estendido: 5 -> 8');
  match.trainingToggleAttachment('scope');
  assert.deepEqual(getSnapshot().training.attachments.sort(), ['mag', 'scope']);

  // acerta alvo parado (peito) e depois headshot
  const target = match.bots.find((b) => b.training === 'static');
  match.trainingGiveWeapon('rifle');
  aimAt(match, target.pos, 1.15);
  match.setFiring(true); match.setFiring(false);
  let snap = getSnapshot();
  assert.ok(snap.training.hits >= 1, 'acertou o alvo');
  assert.ok(snap.training.score > 0);
  assert.equal(snap.training.shots, 1);
  const scoreBefore = snap.training.score;
  aimAt(match, target.pos, 1.73);
  match.setFiring(true); match.setFiring(false);
  snap = getSnapshot();
  assert.ok(snap.training.headshots >= 1, 'headshot registrado');
  assert.ok(snap.training.score >= scoreBefore + 50, 'headshot dá bônus');

  // alvo móvel se desloca com o tempo
  const moving = match.bots.find((b) => b.training === 'moving');
  let minX = Infinity; let maxX = -Infinity;
  for (let i = 0; i < 40; i++) {
    run(match, 0.25);
    minX = Math.min(minX, moving.pos.x);
    maxX = Math.max(maxX, moving.pos.x);
  }
  assert.ok(maxX - minX > 4, `alvo móvel anda lateralmente (${(maxX - minX).toFixed(1)}m)`);

  // desafio de 30s: pontua, termina e salva recorde/recompensa
  match.startTrainingChallenge(30);
  assert.equal(getSnapshot().training.challengeActive, true);
  assert.equal(getSnapshot().training.score, 0, 'desafio zera a pontuação');
  const t2 = match.bots.find((b) => b.training === 'static' && b.alive);
  for (let i = 0; i < 6; i++) {
    aimAt(match, t2.pos, 1.86);
    match.setFiring(true); match.setFiring(false);
    run(match, 0.2);
    if (!t2.alive) run(match, 1.6); // espera renascer
  }
  run(match, 32, 0.1);
  const end = getTrainingEnd();
  assert.ok(end, 'desafio terminou');
  assert.equal(end.duration, 30);
  assert.ok(end.score > 150, `pontuou no desafio (${end.score})`);
  assert.equal(end.newRecord, true);
  assert.ok(end.rewards.coins > 0);

  const profile = loadOrCreateProfile('ErickTeste');
  applyTrainingResult(profile, end);
  assert.equal(profile.trainingBest30, end.score, 'recorde salvo no perfil');
  assert.ok((profile.pass.missionProgress['d-training'] ?? 0) >= 1, 'missão do treino progrediu');
});

test('Treino: calibração — mira 0% erra, 100% gruda e acerta', () => {
  const { match, settings, getSnapshot } = makeMatch({ gameMode: 'training', seed: 9, aimAssist: 0 });
  const target = match.bots.find((b) => b.training === 'static');
  // isola o alvo à frente; outros longe
  for (const bot of match.bots) {
    if (bot !== target) { bot.basePos.set(match.playerPos.x + 300, 5, match.playerPos.z + 300); bot.pos.copy(bot.basePos); }
  }
  target.basePos.set(match.playerPos.x, target.pos.y, match.playerPos.z + 18);
  target.pos.copy(target.basePos);
  match.trainingGiveWeapon('sniper');

  settings.aimAssist = 0;
  aimAt(match, target.pos, 1.15, 0.045); // mira ao lado do alvo
  match.setFiring(true); match.setFiring(false);
  assert.equal(getSnapshot().training.hits, 0, 'sem assistência, tiro ao lado erra');

  settings.aimAssist = 100;
  aimAt(match, target.pos, 1.15, 0.045);
  match.setFiring(true); match.setFiring(false);
  assert.ok(getSnapshot().training.hits >= 1, 'com mira que gruda, acerta');
});

test('regressão: Battle Royale continua com avião e 50 jogadores', () => {
  const { match, getSnapshot } = makeMatch({ gameMode: 'br', seed: 3 });
  assert.equal(match.phase, 'prep');
  assert.equal(match.aliveCount(), 50);
  assert.equal(getSnapshot().gameMode, 'br');
  assert.equal(getSnapshot().cs, null);
  assert.equal(getSnapshot().training, null);
});
