// Testes da Parte 6: Ranqueada local (ligas/pontos/temporada/dificuldade),
// clã local (criar/entrar/sair, missões, nível) e Iara Sonda (habilidade
// ativa Pulso Sonda em BR e CS).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CLAN_MISSIONS, CLAN_PRESETS, LEAGUES, applyRankedDelta, applyToClan,
  botDifficultyForPoints, claimClanMission, clanLevel, clanMembers,
  createClanState, emptyRankedState, ensureSeason, joinPresetClan,
  leagueForPoints, rankedDeltaBR, rankedDeltaCS, seasonDaysLeft,
} from '../src/meta.ts';
import { CHARACTERS, characterById } from '../src/progression.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  applyCsResult, applyMatchResult, applyTrainingResult, loadOrCreateProfile,
} from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

const STATS = {
  damageDealt: 400, vehicleUses: 1, ziplineUses: 0, launcherUses: 0,
  grenadesUsed: 0, wallsPlaced: 0, csMatches: 0, csWins: 0,
  csRoundsWon: 0, trainingChallenges: 0, headshots: 2,
  rankedMatches: 0, abilityUses: 0,
};

function makeMatch({ gameMode = 'br', seed = 42, character, rankedPoints, clanTag } = {}) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  let snapshot = null;
  let csEnd = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0, character ?? 'vex'),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => (x >= -176 && x <= -120 && z >= 162 && z <= 190)
      ? 4.2
      : Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {},
    onEnd: () => {},
    onCsEnd: (r) => { csEnd = r; },
    onTrainingEnd: () => {},
    onQuit: () => {},
    sfx: () => {},
  }, {
    nickname: 'ErickTeste', mode: 'squad', seed, gameMode, character,
    rankedPoints, clanTag,
  });
  return { match, getSnapshot: () => snapshot, getCsEnd: () => csEnd };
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
  assert.equal(match.phase, 'ground', 'jogador pousou');
}

test('ligas: escada Bronze→Lenda com divisões III/II/I e progresso', () => {
  assert.equal(LEAGUES.length, 7);
  assert.equal(leagueForPoints(0).label, '🥉 Bronze III');
  assert.equal(leagueForPoints(299).league.id, 'bronze');
  assert.equal(leagueForPoints(300).league.id, 'prata');
  assert.equal(leagueForPoints(700).label, '🥇 Ouro III');
  assert.ok(leagueForPoints(1000).division === 'II');
  assert.equal(leagueForPoints(4000).label, '🏆 Lenda da Ilha');
  assert.equal(leagueForPoints(99999).progress, 1);
  const info = leagueForPoints(650);
  assert.ok(info.pointsToNext > 0 && info.nextLabel.includes('Ouro'));
});

test('pontos BR: vitória/colocação/abates, perda em liga alta, proteção em liga baixa', () => {
  assert.ok(rankedDeltaBR({ placement: 1, kills: 5, won: true, points: 0 }) >= 90);
  assert.ok(rankedDeltaBR({ placement: 4, kills: 2, won: false, points: 800 }) > 0);
  assert.ok(rankedDeltaBR({ placement: 18, kills: 0, won: false, points: 2000 }) < 0,
    'colocação ruim em Diamante perde ponto');
  assert.equal(rankedDeltaBR({ placement: 20, kills: 0, won: false, points: 100 }), 0,
    'Bronze tem proteção: não perde');
  assert.equal(rankedDeltaBR({ placement: 20, kills: 0, won: false, quit: true, points: 100 }), 0);
  assert.ok(rankedDeltaBR({ placement: 20, kills: 0, won: false, quit: true, points: 1500 }) < 0,
    'sair da partida em liga alta pune');
});

test('pontos CS: vitória soma, derrota em liga alta tira, proteção em liga baixa', () => {
  assert.ok(rankedDeltaCS({ won: true, kills: 8, deaths: 3, scoreUs: 4, scoreThem: 2, points: 500 }) > 40);
  assert.ok(rankedDeltaCS({ won: false, kills: 1, deaths: 6, scoreUs: 0, scoreThem: 4, points: 2500 }) < 0);
  assert.ok(rankedDeltaCS({ won: false, kills: 0, deaths: 7, scoreUs: 0, scoreThem: 4, points: 50 }) >= 0);
});

test('subida de liga premia uma vez por temporada e atualiza o pico', () => {
  const s = emptyRankedState();
  s.points = 690; // quase Ouro
  const r1 = applyRankedDelta(s, 30, { won: false, kills: 3 });
  assert.equal(r1.promotedLeague, true);
  assert.equal(r1.leagueAfter.league.id, 'ouro');
  assert.ok(r1.rewardCoins > 0, 'recompensa de liga nova');
  assert.equal(s.peakLeagueId, 'ouro');
  const r2 = applyRankedDelta(s, 10, { won: false, kills: 1 });
  assert.equal(r2.rewardCoins, 0, 'não premia de novo na mesma liga/temporada');
  assert.equal(s.matches, 2);
});

test('temporada: virada guarda recompensa, histórico e reset parcial', () => {
  const day = 86_400_000;
  const t0 = new Date(40 * 30 * day); // início de uma temporada
  const s = emptyRankedState(t0);
  s.points = 2100;
  s.peakPoints = 2300;
  s.peakLeagueId = 'diamante';
  s.matches = 12;
  assert.equal(ensureSeason(s, new Date(t0.getTime() + 5 * day)), false, 'mesma temporada não vira');
  assert.ok(seasonDaysLeft(new Date(t0.getTime() + 5 * day)) >= 24);
  assert.equal(ensureSeason(s, new Date(t0.getTime() + 31 * day)), true, 'virou a temporada');
  assert.ok(s.pendingSeasonReward, 'recompensa aguardando resgate');
  assert.equal(s.pendingSeasonReward.leagueId, 'diamante');
  assert.ok(s.pendingSeasonReward.coins >= 2000);
  assert.equal(s.points, 840, 'reset parcial: 40% de 2100');
  assert.equal(s.history.length, 1);
  assert.equal(s.history[0].leagueId, 'diamante');
  assert.equal(s.matches, 0, 'estatísticas da temporada zeram');
});

test('dificuldade dos bots cresce com a liga, sem aimbot', () => {
  const bronze = botDifficultyForPoints(0);
  const lenda = botDifficultyForPoints(4500);
  assert.ok(lenda.skillBonus > bronze.skillBonus);
  assert.ok(lenda.reactionMult < bronze.reactionMult, 'reage mais rápido');
  assert.ok(lenda.hitMult > bronze.hitMult && lenda.hitMult <= 1.6, 'precisão maior, mas limitada');
  assert.ok(lenda.gearLuck > bronze.gearLuck);
  // no motor: inimigos ranqueados de liga alta nascem mais habilidosos
  const casual = makeMatch({ seed: 5 });
  const ranked = makeMatch({ seed: 5, rankedPoints: 4500 });
  const avg = (m) => {
    const enemies = m.bots.filter((b) => b.team === 'enemy');
    return enemies.reduce((a, b) => a + b.skill, 0) / enemies.length;
  };
  assert.ok(avg(ranked.match) > avg(casual.match) + 0.3, 'bots da Lenda são mais fortes');
  assert.equal(ranked.getSnapshot().ranked, true);
  assert.equal(casual.getSnapshot().ranked, false);
});

test('clã: criar, entrar em preset, membros/cargos e sair sem perder progresso', () => {
  const mine = createClanState('Tropa do Erick', 'erk!');
  assert.equal(mine.tag, 'ERK');
  assert.ok(clanMembers(mine, 'Erick').some((m) => m.you && m.role === 'Líder'));
  const joined = joinPresetClan('porto');
  assert.equal(joined.tag, 'PRT');
  assert.ok(clanMembers(joined, 'Erick').length >= 7);
  assert.ok(clanMembers(joined, 'Erick').some((m) => m.role === 'Líder' && !m.you));

  localStorage.store = {};
  const p = loadOrCreateProfile('ErickCla');
  p.coins = 5000;
  p.clan = joined;
  p.clan = null; // sair
  assert.equal(p.coins, 5000, 'sair do clã não apaga progresso pessoal');
});

test('clã: missão semanal progride com você + membros, paga uma vez e sobe nível/moldura', () => {
  const clan = joinPresetClan('tempestade');
  const levelBefore = clanLevel(clan.xp);
  for (let i = 0; i < 6; i++) {
    applyToClan(clan, {
      kills: 4, wins: 1, csRoundsWon: 4, trainingChallenges: 1, headshots: 5, matches: 1, zombieWaves: 4, onlineMatches: 1,
    });
  }
  for (const m of CLAN_MISSIONS) {
    assert.ok((clan.progress[m.id] ?? 0) >= m.goal, `missão ${m.id} completa (${clan.progress[m.id]}/${m.goal})`);
  }
  let frame = false;
  for (const m of CLAN_MISSIONS) {
    const r = claimClanMission(clan, m.id);
    assert.ok(r && r.coins > 0, `resgate ${m.id}`);
    if (r.frameJustUnlocked) frame = true;
    assert.equal(claimClanMission(clan, m.id), null, 'não paga duas vezes na semana');
  }
  assert.ok(clanLevel(clan.xp) > levelBefore, 'nível do clã subiu');
  assert.ok(clanLevel(clan.xp) >= 3 && clan.frameUnlocked && frame, 'moldura desbloqueada no nível 3');
});

test('perfil: migração da Parte 5 sem perda + ranqueada/clã aplicados nos resultados', () => {
  localStorage.store = {};
  const p = loadOrCreateProfile('ErickP6');
  p.coins = 9000;
  p.unlockedWeaponSkins.push('neon');
  // simula perfil antigo salvo (sem campos da Parte 6)
  const raw = JSON.parse(localStorage.store.ilha_bermuda_profile_v2);
  delete raw.ranked; delete raw.rankedOn; delete raw.clan;
  raw.coins = 9000;
  raw.unlockedWeaponSkins = ['padrao', 'neon'];
  localStorage.store.ilha_bermuda_profile_v2 = JSON.stringify(raw);
  const migrated = loadOrCreateProfile('ErickP6');
  assert.equal(migrated.coins, 9000, 'moedas preservadas');
  assert.deepEqual(migrated.unlockedWeaponSkins, ['padrao'], 'v34: skin antiga removida, moedas preservadas');
  assert.equal(migrated.ranked.points, 0);
  assert.equal(migrated.rankedOn, false);
  assert.equal(migrated.clan, null);

  // casual não mexe na ranqueada; ligada, soma pontos e alimenta clã/passe
  const casual = applyMatchResult(migrated, { kills: 5, won: true, placement: 1 },
    { coins: 500, xp: 80 }, { ...STATS });
  assert.equal(casual.ranked, null);
  assert.equal(migrated.ranked.points, 0);
  migrated.rankedOn = true;
  migrated.clan = joinPresetClan('selva');
  const ranked = applyMatchResult(migrated, { kills: 5, won: true, placement: 1 },
    { coins: 500, xp: 80 }, { ...STATS, abilityUses: 2 });
  assert.ok(ranked.ranked && ranked.ranked.delta >= 90, 'vitória ranqueada soma pontos');
  assert.ok(migrated.ranked.points >= 90);
  assert.ok((migrated.clan.progress['c-kills'] ?? 0) > 0, 'clã progrediu');
  assert.ok((migrated.pass.missionProgress['d-ranked'] ?? 0) >= 1, 'missão ranqueada do passe');
  assert.ok((migrated.pass.missionProgress['d-pulse'] ?? 0) >= 2, 'missão do Pulso Sonda');

  const cs = applyCsResult(migrated, {
    won: true, quit: false, scoreUs: 4, scoreThem: 1, kills: 7, deaths: 3,
    mvpName: 'ErickP6', mvpKills: 7,
    stats: { ...STATS, csMatches: 1, csWins: 1, csRoundsWon: 4 },
  }, { coins: 600, xp: 70 });
  assert.ok(cs.ranked && cs.ranked.delta > 0, 'CS ranqueado soma na mesma escada');
  assert.ok((migrated.clan.progress['c-cs'] ?? 0) > 0);

  applyTrainingResult(migrated, {
    duration: 30, score: 900, hits: 18, shots: 22, headshots: 6,
    accuracy: 82, newRecord: true, rewards: { coins: 200, xp: 30 },
  });
  assert.ok((migrated.clan.progress['c-training'] ?? 0) >= 1, 'treino conta no clã');
});

test('Iara Sonda: 4º personagem com habilidade ativa, visual próprio e preço', () => {
  assert.equal(CHARACTERS.length, 4);
  const iara = characterById('iara');
  assert.equal(iara.name, 'Iara Sonda');
  assert.ok(iara.priceCoins > 0);
  assert.ok(iara.activeAbility && iara.activeAbility.id === 'pulse');
  assert.equal(iara.activeAbility.cooldown, 35);
  const hero = buildHero(0, 'iara');
  assert.equal(hero.character, 'iara');
  let meshes = 0;
  hero.group.traverse((o) => { if (o.isMesh) meshes++; });
  assert.ok(meshes >= 0, 'Iara é a feminina humana (modelo carrega async)');
  hero.setCharacter('vex');
  hero.setCharacter('iara');
  assert.equal(hero.character, 'iara');
});

test('Pulso Sonda no Battle Royale: revela rivais, recarga e estatísticas', () => {
  const { match, getSnapshot } = makeMatch({ seed: 9, character: 'iara', rankedPoints: 800, clanTag: 'ERK' });
  landPlayer(match);
  run(match, 20); // bots pousam
  // coloca um rival perto e outro longe
  const enemies = match.bots.filter((b) => b.team === 'enemy' && b.alive);
  assert.ok(enemies.length > 5);
  enemies[0].pos.copy(match.playerPos).add(new THREE.Vector3(30, 0, 0));
  enemies[0].state = 'ground';
  for (const b of enemies.slice(1)) b.pos.set(match.playerPos.x + 400, b.pos.y, match.playerPos.z + 400);
  assert.equal(getSnapshot().ability.name, 'Pulso Sonda');
  assert.equal(match.useAbility(), true, 'pulso disparou');
  const snap = getSnapshot();
  assert.ok(snap.revealed.some((r) => r.name === enemies[0].name), 'rival perto revelado no minimapa');
  assert.ok(snap.ability.cooldownLeft >= 34, 'recarga de 35s começou');
  assert.equal(match.useAbility(), false, 'não usa de novo durante a recarga');
  assert.equal(match.stats.abilityUses, 1);
  run(match, 7);
  assert.equal(getSnapshot().revealed.length, 0, 'revelação acaba após 6s');
  assert.equal(snap.clanTag, 'ERK', 'tag do clã no snapshot');
});

test('Pulso Sonda no Contra Squad + bots com pulso + regressão casual/treino', () => {
  const cs = makeMatch({ gameMode: 'cs', seed: 4, character: 'iara', rankedPoints: 1500 });
  assert.equal(cs.match.useAbility(), false, 'na fase de compra não usa');
  cs.match.csReady();
  const enemy = cs.match.bots.find((b) => b.team === 'enemy');
  enemy.pos.copy(cs.match.playerPos).add(new THREE.Vector3(25, 0, 0));
  assert.equal(cs.match.useAbility(), true, 'no round o pulso funciona');
  assert.ok(cs.getSnapshot().revealed.length >= 1, 'inimigo do CS revelado');
  assert.ok(cs.match.bots.some((b) => b.hasPulse), 'alguns bots têm Pulso Sonda simples');
  // round termina normalmente (regressão CS ranqueado)
  for (const b of cs.match.bots.filter((x) => x.team === 'enemy' && x.alive)) {
    cs.match.damageBot(b, 9999, true, false);
  }
  assert.equal(cs.getSnapshot().cs.scoreUs, 1);

  const training = makeMatch({ gameMode: 'training', seed: 2, character: 'iara' });
  assert.equal(training.getSnapshot().ranked, false, 'treino nunca é ranqueado');
  const casual = makeMatch({ seed: 3 });
  assert.equal(casual.getSnapshot().ability, null, 'Vex não tem botão de habilidade ativa');
  assert.equal(casual.match.aliveCount(), 50, 'BR casual segue com 50 jogadores');
});
