// Testes da Parte 7: Noite dos Infectados (zumbi cooperativo offline).
// Lógica pura (dificuldades/tipos/ondas/loja/recompensas), perfil/migração
// e simulação do motor (ondas, chefão, compras, barricada, resgate, fim).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ZOMBIES, ZOMBIE_DIFFICULTIES, ZOMBIE_FINAL_WAVE, ZOMBIE_MAX_ALIVE,
  ZOMBIE_SHOP, isBossWave, rollMystery, rollZombieKind, zombieRewards,
  zombieStats, zombieWavePlan,
} from '../src/zombieLogic.ts';
import { GAME_MODES } from '../src/modesLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  applyZombieResult, joinPresetClan, loadOrCreateProfile, saveProfile,
} from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

function makeMatch({ seed = 42, difficulty = 'normal', character } = {}) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 100, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  let snapshot = null;
  let zombieEnd = null;
  const sfx = [];
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0, character ?? 'vex'),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => (x >= -190 && x <= -105 && z >= 155 && z <= 197)
      ? 4.2
      : Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {},
    onEnd: () => {},
    onCsEnd: () => {},
    onTrainingEnd: () => {},
    onZombieEnd: (r) => { zombieEnd = r; },
    onQuit: () => {},
    sfx: (name) => sfx.push(name),
  }, {
    nickname: 'ErickTeste', mode: 'squad', seed, gameMode: 'zombies',
    character, zombieDifficulty: difficulty, rankedPoints: 5000, clanTag: 'TST',
  });
  return { match, getSnapshot: () => snapshot, getEnd: () => zombieEnd, sfx };
}

function run(match, seconds, dt = 1 / 30) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) match.update(dt, match.time);
}

const allies = (m) => m.bots.filter((b) => b.team === 'ally');
const zombies = (m) => m.bots.filter((b) => b.zombie && b.alive);

/* ---------- lógica pura ---------- */

test('modo no lobby + dificuldades escalam vida/velocidade/dano/quantidade/recompensa', () => {
  const mode = GAME_MODES.find((m) => m.id === 'zombies');
  assert.ok(mode && mode.name === 'Noite dos Infectados', 'modo aparece na seleção');
  assert.deepEqual(ZOMBIE_DIFFICULTIES.map((d) => d.id), ['facil', 'normal', 'pesadelo']);
  const facil = zombieStats('comum', 3, 'facil');
  const normal = zombieStats('comum', 3, 'normal');
  const pesadelo = zombieStats('comum', 3, 'pesadelo');
  assert.ok(facil.hp < normal.hp && normal.hp < pesadelo.hp, 'vida escala');
  assert.ok(facil.speed < normal.speed && normal.speed < pesadelo.speed, 'velocidade escala');
  assert.ok(facil.damage < normal.damage && normal.damage < pesadelo.damage, 'dano escala');
  assert.ok(zombieWavePlan(4, 'facil').total < zombieWavePlan(4, 'pesadelo').total, 'quantidade escala');
  const base = {
    won: true, quit: false, endless: false, waveReached: 10, wavesCleared: 10,
    kills: 80, headshots: 10, revives: 2, downs: 1, pointsEarned: 9000, stats: null,
  };
  assert.ok(zombieRewards({ ...base, difficulty: 'pesadelo' }).coins
    > zombieRewards({ ...base, difficulty: 'facil' }).coins, 'recompensa escala');
  // ondas crescem
  assert.ok(zombieWavePlan(8, 'normal').total > zombieWavePlan(1, 'normal').total);
  assert.ok(zombieStats('comum', 9, 'normal').hp > zombieStats('comum', 1, 'normal').hp);
});

test('tipos de infectado distintos + chefão nas ondas 5 e 10 + teto simultâneo', () => {
  assert.ok(ZOMBIES.corredor.speed > ZOMBIES.comum.speed, 'corredor é rápido');
  assert.ok(ZOMBIES.corredor.hp < ZOMBIES.comum.hp, 'corredor tem pouca vida');
  assert.ok(ZOMBIES.tanque.hp > ZOMBIES.comum.hp * 3, 'tanque aguenta muito');
  assert.ok(ZOMBIES.tanque.speed < ZOMBIES.comum.speed, 'tanque é lento');
  assert.ok(ZOMBIES.tanque.damage > ZOMBIES.comum.damage, 'tanque bate forte');
  assert.ok(ZOMBIES.cuspidor.attackRange > 10, 'cuspidor ataca à distância');
  assert.ok(ZOMBIES.chefao.hp > ZOMBIES.tanque.hp * 3, 'chefão é o mais resistente');
  assert.ok(ZOMBIES.chefao.points > ZOMBIES.tanque.points * 3, 'chefão paga mais pontos');
  assert.equal(isBossWave(5), true);
  assert.equal(isBossWave(10), true);
  assert.equal(isBossWave(4), false);
  assert.equal(zombieWavePlan(5, 'normal').boss, true);
  assert.equal(zombieWavePlan(10, 'normal').boss, true);
  for (let w = 1; w <= 30; w++) {
    assert.ok(zombieWavePlan(w, 'pesadelo').maxAlive <= ZOMBIE_MAX_ALIVE,
      `onda ${w} respeita o teto de ${ZOMBIE_MAX_ALIVE} simultâneos`);
  }
  // sorteio de tipos muda com a onda e nunca sorteia chefão
  let seed = 7;
  const rng = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const kinds1 = new Set(Array.from({ length: 60 }, () => rollZombieKind(1, rng)));
  const kinds9 = new Set(Array.from({ length: 200 }, () => rollZombieKind(9, rng)));
  assert.ok(!kinds1.has('chefao') && !kinds9.has('chefao'));
  assert.ok(kinds9.has('tanque') && kinds9.has('cuspidor'), 'ondas altas têm tanque e cuspidor');
});

test('loja da noite: estações, preços e caixa surpresa válida', () => {
  const ids = ZOMBIE_SHOP.map((i) => i.id);
  for (const id of ['pistola', 'smg', 'escopeta', 'rifle', 'sniper', 'ammo',
    'medkit', 'vest', 'grenade', 'wall', 'scope', 'silencer', 'mag', 'mystery']) {
    assert.ok(ids.includes(id), `loja tem ${id}`);
  }
  assert.ok(ZOMBIE_SHOP.every((i) => i.price > 0 && ['armas', 'itens', 'surpresa'].includes(i.station)));
  let seed = 99;
  const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 100; i++) {
    const rolled = rollMystery(rng);
    assert.ok(ids.includes(rolled) && rolled !== 'mystery', 'caixa sorteia item real');
  }
  const win = zombieRewards({
    won: true, quit: false, endless: false, difficulty: 'normal', waveReached: 10,
    wavesCleared: 10, kills: 90, headshots: 12, revives: 3, downs: 1, pointsEarned: 9000, stats: null,
  });
  const loss = zombieRewards({
    won: false, quit: false, endless: false, difficulty: 'normal', waveReached: 4,
    wavesCleared: 3, kills: 30, headshots: 4, revives: 1, downs: 2, pointsEarned: 3000, stats: null,
  });
  const quit = zombieRewards({
    won: false, quit: true, endless: false, difficulty: 'normal', waveReached: 4,
    wavesCleared: 3, kills: 30, headshots: 4, revives: 1, downs: 0, pointsEarned: 3000, stats: null,
  });
  assert.ok(win.coins > loss.coins && loss.coins > quit.coins, 'vitória > derrota > saída');
});

/* ---------- perfil / migração / recompensas ---------- */

test('perfil: migração da Parte 6 sem perda + dificuldade e recordes salvos', () => {
  localStorage.store = {};
  const p = loadOrCreateProfile('ErickP7');
  p.coins = 7777;
  p.gameMode = 'zombies';
  p.zombieDifficulty = 'pesadelo';
  saveProfile(p);
  // simula perfil antigo (Parte 6): sem campos zumbi
  const raw = JSON.parse(localStorage.store.ilha_bermuda_profile_v2);
  delete raw.zombieDifficulty;
  delete raw.zombieMatches;
  delete raw.zombieBestWave;
  raw.gameMode = 'zombies';
  localStorage.store.ilha_bermuda_profile_v2 = JSON.stringify(raw);
  const migrated = loadOrCreateProfile('ErickP7');
  assert.equal(migrated.coins, 7777, 'moedas preservadas');
  assert.equal(migrated.gameMode, 'zombies', 'modo zumbi salvo é aceito');
  assert.equal(migrated.zombieDifficulty, 'normal', 'dificuldade padrão');
  assert.deepEqual(migrated.zombieBestWave, { facil: 0, normal: 0, pesadelo: 0 });
  migrated.zombieDifficulty = 'facil';
  saveProfile(migrated);
  assert.equal(loadOrCreateProfile('ErickP7').zombieDifficulty, 'facil', 'dificuldade salva');
});

test('resultado zumbi: moedas/XP/recorde + passe, eventos e clã progridem', () => {
  localStorage.store = {};
  const p = loadOrCreateProfile('ErickP7b');
  p.clan = joinPresetClan('tempestade');
  const coinsBefore = p.coins;
  const stats = {
    damageDealt: 5000, vehicleUses: 0, ziplineUses: 0, launcherUses: 0,
    grenadesUsed: 2, wallsPlaced: 1, csMatches: 0, csWins: 0, csRoundsWon: 0,
    trainingChallenges: 0, headshots: 8, rankedMatches: 0, abilityUses: 1,
    zombieMatches: 1, zombieWins: 1, zombieWaves: 10, zombieKills: 85, zombieRevives: 2,
  };
  const result = {
    won: true, quit: false, endless: false, difficulty: 'normal', waveReached: 10,
    wavesCleared: 10, kills: 85, headshots: 8, revives: 2, downs: 1,
    pointsEarned: 9500, stats,
  };
  const r = applyZombieResult(p, result, zombieRewards(result));
  assert.ok(r.coins > 0 && p.coins === coinsBefore + r.coins, 'moedas aplicadas');
  assert.equal(r.newRecord, true, 'novo recorde de onda');
  assert.equal(p.zombieBestWave.normal, 10);
  assert.equal(p.zombieMatches, 1);
  assert.equal(p.zombieWins, 1);
  assert.equal(p.zombieKills, 85);
  assert.equal(p.zombieRevives, 2);
  assert.ok((p.pass.missionProgress['d-zombie-waves'] ?? 0) >= 5, 'missão diária de ondas');
  assert.ok((p.pass.missionProgress['w-zombie-win'] ?? 0) >= 1, 'missão semanal de extração');
  assert.ok((p.events.progress['noite-infectados'] ?? 0) >= 10, 'evento Semana da Noite');
  assert.ok((p.clan.progress['c-zombies'] ?? 0) >= 10, 'missão de clã zumbi');
  // recorde não regride
  const r2 = applyZombieResult(p, { ...result, won: false, waveReached: 3, wavesCleared: 2 },
    zombieRewards({ ...result, won: false, waveReached: 3, wavesCleared: 2 }));
  assert.equal(r2.newRecord, false);
  assert.equal(p.zombieBestWave.normal, 10, 'recorde mantido');
});

/* ---------- motor ---------- */

test('motor: entra no Porto à noite com 3 aliados, barricadas, estações e 500 pontos', () => {
  const { match, getSnapshot } = makeMatch({ difficulty: 'pesadelo' });
  const s = getSnapshot();
  assert.equal(s.gameMode, 'zombies');
  assert.equal(s.total, 4, '4 sobreviventes');
  assert.equal(s.alive, 4, 'todos em pé');
  assert.equal(allies(match).length, 3, '3 aliados bots');
  assert.ok(allies(match).every((b) => b.weapon), 'aliados armados');
  assert.equal(s.zombie.difficulty, 'pesadelo', 'dificuldade selecionada');
  assert.equal(s.zombie.points, 500, 'pontos iniciais');
  assert.equal(s.zombie.phase, 'break', 'pausa inicial para comprar');
  assert.equal(s.zombie.barricades.length, 2, 'duas barricadas');
  assert.ok(s.zombie.barricades.every((b) => b.alive && b.hp === b.maxHp));
  assert.equal(s.zombie.stations.length, 3, 'três estações');
  assert.equal(match.ranked, false, 'Ranqueada não vale no modo zumbi');
  assert.ok(s.slots[0]?.name.includes('P9') || s.slots[1], 'começa armado');
});

test('motor: onda 1 nasce com teto simultâneo, termina e abre pausa da onda 2', () => {
  const { match, getSnapshot, sfx } = makeMatch({ seed: 11 });
  run(match, 13); // pausa inicial de 12s + nascimento
  let s = getSnapshot();
  assert.equal(s.zombie.phase, 'wave', 'onda 1 em andamento');
  assert.equal(s.zombie.wave, 1);
  assert.ok(s.zombie.remaining > 0, 'contador de restantes');
  assert.ok(zombies(match).length > 0, 'infectados nasceram');
  assert.ok(sfx.includes('wave'), 'som de onda');
  // simula a onda inteira: aliados atiram, infectados atacam barricada
  let maxAlive = 0;
  for (let i = 0; i < 30 * 20; i++) {
    match.update(1 / 30, match.time);
    maxAlive = Math.max(maxAlive, zombies(match).length);
    if (getSnapshot().zombie.phase === 'break') break;
  }
  assert.ok(maxAlive <= ZOMBIE_MAX_ALIVE, `teto simultâneo respeitado (${maxAlive})`);
  // força o fim da onda (mata o resto como o esquadrão faria)
  match.zQueue = 0;
  for (const z of zombies(match)) match.damageBot(z, 99999, true, false);
  run(match, 1);
  s = getSnapshot();
  assert.equal(s.zombie.phase, 'break', 'pausa entre ondas');
  assert.ok(s.zombie.points > 500, 'pontos por abates + bônus de onda');
  assert.ok(match.kills > 0, 'abates contados');
});

test('motor: acerto e abate dão pontos; compra de arma/munição/kit nas estações', () => {
  const { match, getSnapshot } = makeMatch({ seed: 5 });
  // longe da estação não compra
  assert.equal(match.zombieBuy('rifle'), false, 'longe da estação de armas');
  // estação de armas
  match.playerPos.set(-156, 4.2, 183);
  match.zPoints = 3000;
  const before = 3000;
  assert.equal(match.zombieBuy('rifle'), true, 'comprou o rifle');
  assert.ok(match.slots.some((sl) => sl?.id === 'rifle'), 'rifle equipado');
  assert.ok(getSnapshot().zombie.points < before, 'pontos debitados');
  // acessório na arma principal
  assert.equal(match.zombieBuy('scope'), true, 'comprou mira telescópica');
  assert.ok(match.slots[0].attachments.includes('scope'));
  // estação de itens: munição + kit + granada + parede + colete
  match.playerPos.set(-140, 4.2, 179);
  match.zPoints = 3000;
  match.medkits = 0;
  const reserveBefore = match.slots[0].reserve;
  assert.equal(match.zombieBuy('ammo'), true, 'comprou munição');
  assert.ok(match.slots[0].reserve > reserveBefore, 'reserva aumentou');
  assert.equal(match.zombieBuy('medkit'), true, 'comprou kit');
  assert.equal(match.medkits, 1);
  assert.equal(match.zombieBuy('grenade'), true);
  assert.equal(match.zombieBuy('wall'), true);
  match.shield = 0;
  assert.equal(match.zombieBuy('vest'), true);
  assert.equal(match.shield, 100, 'colete cheio');
  // sem pontos não compra
  match.zPoints = 10;
  assert.equal(match.zombieBuy('medkit'), false, 'sem pontos');
  // caixa surpresa
  match.playerPos.set(-148, 4.2, 185);
  match.zPoints = 5000;
  assert.equal(match.zombieBuy('mystery'), true, 'caixa surpresa comprou algo');
  assert.equal(getSnapshot().zombie.points, 5000 - 950, 'cobrou uma vez só');
});

test('motor: barricada toma dano do infectado, cai e é reparada segurando o botão', () => {
  const { match, getSnapshot } = makeMatch({ seed: 3 });
  run(match, 13); // onda 1
  // teleporta um infectado para a barricada oeste e deixa ele bater
  const z = zombies(match)[0];
  assert.ok(z, 'há infectado');
  z.zombieSide = 'oeste';
  z.pos.set(-163.8, 4.2, 176);
  const hpBefore = getSnapshot().zombie.barricades[0].hp;
  run(match, 6);
  const hpAfter = getSnapshot().zombie.barricades[0].hp;
  assert.ok(hpAfter < hpBefore, `barricada tomou dano (${hpBefore}→${hpAfter})`);
  // derruba a barricada e repara
  const bar = match.barricades[0];
  match.damageBarricade(bar, 99999);
  assert.equal(bar.alive, false, 'barricada caiu');
  match.playerPos.set(-160.5, 4.2, 176);
  const pointsBefore = getSnapshot().zombie.points;
  match.setRepairing(true);
  run(match, 4);
  match.setRepairing(false);
  assert.ok(bar.hp >= 200 && bar.alive, 'barricada reconstruída bloqueia de novo');
  assert.ok(getSnapshot().zombie.points > pointsBefore, 'reparo dá pontos');
});

test('motor: chefão na onda 5 com barra de vida, investida e recompensa maior', () => {
  const { match, getSnapshot, sfx } = makeMatch({ seed: 8 });
  match.zWave = 4;
  match.zPhase = 'break';
  match.zTimer = 0.01;
  run(match, 1);
  const s = getSnapshot();
  assert.equal(s.zombie.wave, 5, 'onda 5');
  assert.ok(s.zombie.boss, 'barra do chefão no HUD');
  assert.ok(s.zombie.boss.maxHp > 2000, 'chefão com muita vida');
  assert.ok(sfx.includes('boss'), 'rugido do chefão');
  const boss = zombies(match).find((b) => b.zombie === 'chefao');
  assert.ok(boss, 'chefão em campo');
  // investida: dentro da defesa, longe do jogador
  boss.pos.set(-158, 4.2, 176);
  match.playerPos.set(-142, 4.2, 176);
  for (const ally of allies(match)) ally.pos.set(-140, 4.2, 186);
  boss.chargeCd = 0;
  run(match, 0.2);
  assert.equal(boss.chargeState, 'telegraph', 'chefão prepara a investida');
  const pointsBefore = getSnapshot().zombie.points;
  match.damageBot(boss, 999999, true, true);
  assert.ok(getSnapshot().zombie.points >= pointsBefore + 1000, 'recompensa grande do chefão');
  assert.equal(getSnapshot().zombie.boss, null, 'barra some ao morrer');
});

test('motor: jogador derrubado é resgatado por aliado; jogador resgata aliado', () => {
  const { match, getSnapshot } = makeMatch({ seed: 21 });
  run(match, 13);
  match.shield = 0;
  match.damagePlayer(9999, 'Infectado');
  let s = getSnapshot();
  assert.equal(s.zombie.playerDowned, true, 'jogador caiu em vez de morrer');
  assert.ok(s.zombie.downTimer > 0, 'temporizador de sangramento');
  // aliado vem e levanta (zumbis longe para não interromper)
  for (const z of zombies(match)) z.pos.set(-184, 4.2, 160);
  match.zQueue = 50; // onda não acaba no meio
  run(match, 20);
  s = getSnapshot();
  assert.equal(s.zombie.playerDowned, false, 'aliado resgatou o jogador');
  assert.ok(match.hp > 0, 'jogador de volta com vida');
  // agora derruba um aliado e resgata segurando o botão
  const ally = allies(match)[0];
  ally.shield = 0;
  match.damageBot(ally, 9999, false, false, 'Infectado');
  assert.equal(ally.downed, true, 'aliado caiu');
  match.playerPos.set(ally.pos.x + 1, 4.2, ally.pos.z);
  match.setReviving(true);
  run(match, 5);
  match.setReviving(false);
  assert.equal(ally.downed, false, 'jogador resgatou o aliado');
  assert.ok(ally.hp > 0);
});

test('motor: derrota quando todos caem', () => {
  const { match, getEnd } = makeMatch({ seed: 31 });
  run(match, 13);
  for (const ally of allies(match)) {
    ally.shield = 0;
    match.damageBot(ally, 9999, false, false, 'Infectado');
  }
  match.shield = 0;
  match.damagePlayer(9999, 'Infectado');
  run(match, 3);
  const end = getEnd();
  assert.ok(end, 'partida terminou');
  assert.equal(end.won, false, 'derrota');
  assert.equal(end.quit, false);
});

test('motor: vitória nas 10 ondas, extração e continuar no infinito', () => {
  const { match, getEnd, getSnapshot } = makeMatch({ seed: 17 });
  // acelera: já na onda 10, limpa tudo
  match.zWave = ZOMBIE_FINAL_WAVE;
  match.zPhase = 'wave';
  match.zQueue = 0;
  run(match, 3);
  const end = getEnd();
  assert.ok(end, 'fim de partida chamado');
  assert.equal(end.won, true, 'vitória/extração');
  assert.equal(end.wavesCleared, 10);
  assert.equal(end.stats.zombieWins, 1);
  // continuar infinito retoma a mesma partida
  assert.equal(match.continueZombieInfinite(), true, 'aceita continuar');
  const s = getSnapshot();
  assert.equal(s.zombie.endless, true);
  assert.equal(s.zombie.phase, 'break', 'pausa antes da onda 11');
  run(match, 16);
  assert.equal(getSnapshot().zombie.wave, 11, 'onda 11 do infinito');
  assert.ok(zombies(match).length > 0, 'horda infinita nasceu');
});

test('motor: Pulso Sonda da Iara revela infectados; skins/passiva não quebram', () => {
  const { match, getSnapshot } = makeMatch({ seed: 13, character: 'iara' });
  run(match, 14);
  assert.ok(zombies(match).length > 0);
  match.useAbility();
  const s = getSnapshot();
  assert.ok(s.revealed.length > 0, 'infectados revelados no minimapa');
});

test('motor: simulação longa de várias ondas sem travar e com teto de infectados', () => {
  const { match, getSnapshot } = makeMatch({ seed: 77, difficulty: 'facil' });
  match.hp = 100000; // jogador de teste não cai; foco é performance/estabilidade
  let maxAlive = 0;
  let wavesSeen = 0;
  for (let i = 0; i < 30 * 240; i++) {
    match.update(1 / 30, match.time);
    const alive = zombies(match).length;
    maxAlive = Math.max(maxAlive, alive);
    wavesSeen = Math.max(wavesSeen, getSnapshot().zombie.wave);
    // ajuda o esquadrão a limpar para avançar ondas na simulação
    if (i % 90 === 0) {
      for (const z of zombies(match)) match.damageBot(z, 400, true, false);
      match.hp = 100000;
    }
    if (getSnapshot().zombie.phase === 'ended') break;
  }
  assert.ok(maxAlive <= ZOMBIE_MAX_ALIVE, `teto respeitado (${maxAlive} simultâneos)`);
  assert.ok(wavesSeen >= 3, `avançou várias ondas (chegou à ${wavesSeen})`);
  assert.ok(match.bots.length <= 3 + ZOMBIE_MAX_ALIVE + 4,
    `pool reaproveita infectados (${match.bots.length} entidades)`);
});
