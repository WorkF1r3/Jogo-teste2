// Testes da Parte 8: online com amigos (sala por código, WebRTC ponto a ponto,
// anfitrião autoritativo). Protocolo puro + dois clientes simulados (anfitrião
// e espelho do convidado) jogando Contra Squad e Zumbi Cooperativo.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ONLINE_MAX_PLAYERS, ONLINE_VERSION, RateLimiter, hostPeerId, makeGuestToken,
  makeMatchId, makeRoomCode, normalizeRoomCode, parseGuestMessage,
  parseHostMessage, sanitizeInput, teamForGuestIndex,
} from '../src/onlineLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  applyOnlineResult, loadOrCreateProfile, saveProfile,
} from '../src/store.ts';
import { csRewards } from '../src/modesLogic.ts';
import { zombieRewards } from '../src/zombieLogic.ts';
import { EMPTY_STATS, MISSIONS } from '../src/progression.ts';
import { eventDefs } from '../src/cosmetics.ts';
import { CLAN_MISSIONS } from '../src/meta.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

const HOST = {
  id: 'host', name: 'Erick', character: 'vex', jacket: 0, outfit: 'padrao', backpack: 'padrao',
  clanTag: '', team: 'ally', weaponSkins: {},
};
const GUEST_ENEMY = {
  id: 'gconvidado1', name: 'AmigoUm', character: 'nina', jacket: 1,
  outfit: 'padrao', backpack: 'mochila-nv3', clanTag: 'TMP', team: 'enemy', weaponSkins: {},
};
const GUEST_ALLY = {
  id: 'gconvidado2', name: 'AmigaDois', character: 'iara', jacket: 2,
  outfit: 'padrao', backpack: 'padrao', clanTag: '', team: 'ally', weaponSkins: {},
};

function makeMatch({ gameMode = 'cs', role = 'host', selfId = 'host', humans, seed = 42 } = {}) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 100, joystickSide: 'left', joystickSize: 100, hudOpacity: 92,
    showFps: false,
  };
  let snapshot = null;
  let csEnd = null;
  let zombieEnd = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0, 'vex'),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => (x >= -190 && x <= -105 && z >= 155 && z <= 197)
      ? 4.2
      : Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {},
    onEnd: () => {},
    onCsEnd: (r) => { csEnd = r; },
    onTrainingEnd: () => {},
    onZombieEnd: (r) => { zombieEnd = r; },
    onQuit: () => {},
    sfx: () => {},
  }, {
    nickname: role === 'host' ? 'Erick' : 'AmigoUm', mode: 'squad', seed,
    gameMode, character: 'vex', csMap: 'vilarejo', zombieDifficulty: 'normal',
    rankedPoints: 5000, clanTag: '',
    online: { role, selfId, humans: humans ?? [HOST, GUEST_ENEMY, GUEST_ALLY] },
  });
  return { match, getSnapshot: () => snapshot, getCsEnd: () => csEnd, getZombieEnd: () => zombieEnd };
}

function run(match, seconds, dt = 1 / 30) {
  const steps = Math.ceil(seconds / dt);
  for (let i = 0; i < steps; i++) match.update(dt, match.time);
}

const input = (over = {}) => ({
  seq: 1, moveX: 0, moveY: 0, yaw: 0, pitch: 0.1, firing: false,
  sprint: false, scoped: false, revive: false, repair: false,
  aimAssist: 100, actions: [], ...over,
});

/* ---------- protocolo puro ---------- */

test('código de sala: 6 caracteres sem confusão, normaliza e deriva o anfitrião', () => {
  for (let i = 0; i < 200; i++) {
    const code = makeRoomCode();
    assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);
    assert.equal(normalizeRoomCode(code.toLowerCase()), code);
    assert.equal(normalizeRoomCode(` ${code.slice(0, 3)}-${code.slice(3)} `), code);
  }
  assert.equal(normalizeRoomCode('ABC12'), null);
  assert.equal(normalizeRoomCode('ABCO12'), null, 'O não entra no alfabeto');
  assert.equal(normalizeRoomCode(123456), null);
  assert.equal(hostPeerId('ABC234'), 'ilha-bermuda-v14-abc234-host');
  assert.match(makeGuestToken(), /^g[a-z0-9]{14}$/);
  assert.notEqual(makeMatchId('ABC234'), makeMatchId('ABC234'));
  assert.equal(ONLINE_MAX_PLAYERS, 4);
  assert.equal(teamForGuestIndex(0), 'them');
  assert.equal(teamForGuestIndex(1), 'us');
  assert.equal(teamForGuestIndex(2), 'them');
});

test('protocolo: mensagens válidas passam, inválidas são rejeitadas e limitadas', () => {
  const hello = parseGuestMessage(JSON.stringify({
    type: 'hello', version: ONLINE_VERSION, token: 'gabc123def456',
    name: '<script>Amigo</script>', character: 'hacker', jacket: 99,
    outfit: 'ninja-nevoa', backpack: 'ouro-nv3', clanTag: 'tmp!',
    weaponSkins: { rifle: 'neon', bomba: 'x' },
  }));
  assert.equal(hello.type, 'hello');
  assert.ok(!hello.name.includes('<'), 'nome sanitizado');
  assert.equal(hello.character, 'nina', 'personagem desconhecido vira Aurora');
  assert.equal(hello.jacket, 4, 'jaqueta limitada');
  assert.equal(hello.outfit, 'principal', 'skin antiga vira roupa principal');
  assert.equal(hello.backpack, 'padrao', 'mochila fantasia antiga não entra no online');
  assert.deepEqual(hello.weaponSkins, {}, 'skin de arma antiga é descartada');
  // Mochila realista válida passa; roupa continua sempre a padrão.
  const helloMochila = parseGuestMessage(JSON.stringify({
    type: 'hello', version: ONLINE_VERSION, token: 'gabc123def456',
    name: 'Amigo', character: 'nina', jacket: 1,
    outfit: 'astronauta-orbital', backpack: 'mochila-nv3', clanTag: '',
    weaponSkins: { pistola: 'padrao' },
  }));
  assert.equal(helloMochila.backpack, 'mochila-nv3');
  assert.equal(helloMochila.outfit, 'principal');
  assert.deepEqual(helloMochila.weaponSkins, {});

  assert.equal(parseGuestMessage('não é json'), null);
  assert.equal(parseGuestMessage(JSON.stringify({ type: 'hello', token: 'x' })), null);
  assert.equal(parseGuestMessage(JSON.stringify({ type: 'dano', hp: 0 })), null,
    'convidado não manda dano/vida');
  assert.equal(parseGuestMessage(JSON.stringify({ type: 'buy', id: 'aimbot' })), null);
  assert.equal(parseGuestMessage('x'.repeat(30_000)), null, 'mensagem gigante rejeitada');
  assert.equal(parseGuestMessage(JSON.stringify({ type: 'chat', text: '   ' })), null);

  const clamped = sanitizeInput({
    seq: -5, moveX: 99, moveY: -99, yaw: 999, pitch: 99, firing: 'sim',
    aimAssist: 500, actions: ['jump', 'voar', 'grenade'],
  });
  assert.equal(clamped.moveX, 1);
  assert.equal(clamped.moveY, -1);
  assert.ok(clamped.pitch <= 1.2);
  assert.equal(clamped.firing, false, 'só boolean de verdade');
  assert.equal(clamped.aimAssist, 100);
  assert.deepEqual(clamped.actions, ['jump', 'grenade'], 'ações fora da lista caem');

  const welcome = parseHostMessage(JSON.stringify({
    type: 'welcome', code: 'ABC234', selfId: 'gabc123def456',
    config: { mode: 'zombies', csMap: 'porto', zombieDifficulty: 'pesadelo', brMap: 'vale' },
    players: [{ id: 'host', name: 'Erick', host: true }],
    inMatch: false,
  }));
  assert.equal(welcome.config.mode, 'zombies');
  assert.equal(welcome.config.csMap, 'porto', 'arena interna da Bermuda continua válida');
  assert.equal(welcome.config.brMap, 'bermuda',
    'mapa antigo vale não entra no online: sempre Ilha Bermuda');
  assert.equal(welcome.players[0].team, 'us');
  assert.equal(parseHostMessage(JSON.stringify({ type: 'snap', snap: 'x' })), null);
  assert.equal(parseHostMessage(JSON.stringify({ type: 'end', matchId: '', result: {} })), null);
});

test('limite de frequência barra spam sem barrar o jogo normal', () => {
  const limiter = new RateLimiter(90);
  let allowed = 0;
  for (let i = 0; i < 200; i++) if (limiter.allow(1000)) allowed += 1;
  assert.equal(allowed, 90);
  assert.ok(limiter.allow(2500), 'depois de 1s libera de novo');
});

/* ---------- Contra Squad online (anfitrião autoritativo) ---------- */

test('CS online: convidados ocupam vagas, compram, andam, atiram e o round fecha', () => {
  const { match } = makeMatch({ gameMode: 'cs' });
  const enemy = match.humanBot(GUEST_ENEMY.id);
  const ally = match.humanBot(GUEST_ALLY.id);
  assert.ok(enemy && ally, 'humanos nas vagas de bot');
  assert.equal(enemy.team, 'enemy');
  assert.equal(ally.team, 'ally');
  assert.equal(match.bots.filter((b) => b.team === 'ally').length, 3);
  assert.equal(match.bots.filter((b) => b.team === 'enemy').length, 4);
  assert.equal(match.ranked, false, 'online não é Ranqueada local');

  // compra validada pelo anfitrião (800 moedas do round)
  const coinsBefore = enemy.csCoins;
  match.applyRemoteBuy(GUEST_ENEMY.id, 'vest');
  assert.ok(enemy.csCoins < coinsBefore, 'cobrou do convidado');
  assert.equal(enemy.shield, 100, 'colete do convidado equipado');
  match.applyRemoteBuy(GUEST_ENEMY.id, 'sniper');
  assert.equal(enemy.human.slots[2].id, 'pistola', 'sem moedas não compra');

  // pronto dos dois convidados começa o round
  match.applyRemoteInput(GUEST_ENEMY.id, input({ seq: 1, actions: ['ready'] }));
  match.applyRemoteInput(GUEST_ALLY.id, input({ seq: 1, actions: ['ready'] }));
  assert.equal(match.snapshot().cs.phase, 'fight', 'round começou com todos prontos');

  // movimento do convidado simulado pelo anfitrião
  const startX = enemy.pos.x;
  const startZ = enemy.pos.z;
  for (let i = 0; i < 30; i++) {
    match.applyRemoteInput(GUEST_ENEMY.id, input({ seq: 10 + i, moveY: 1, yaw: 0 }));
    match.update(1 / 30, match.time);
  }
  assert.ok(Math.hypot(enemy.pos.x - startX, enemy.pos.z - startZ) > 2,
    'convidado andou no mundo do anfitrião');

  // tiro do convidado rival no anfitrião: dano calculado pelo anfitrião
  enemy.pos.set(match.playerPos.x, match.playerPos.y, match.playerPos.z + 12);
  const yawToHost = Math.atan2(
    -(match.playerPos.x - enemy.pos.x), -(match.playerPos.z - enemy.pos.z));
  const hpBefore = match.hp + match.shield;
  for (let i = 0; i < 40 && match.hp + match.shield >= hpBefore; i++) {
    match.applyRemoteInput(GUEST_ENEMY.id, input({
      seq: 100 + i, yaw: yawToHost, pitch: 0.02, firing: true,
    }));
    match.update(1 / 30, match.time);
  }
  assert.ok(match.hp + match.shield < hpBefore, 'tiro do convidado machucou o anfitrião');
  assert.ok(enemy.human.stats.damageDealt > 0);

  // snapshot para o convidado: placar relativo + entidades + estado pessoal
  const snap = match.netSnapshotFor(GUEST_ENEMY.id, match.takeNetTracers());
  assert.ok(snap.entities.some((e) => e.id === 'host' && e.team === 'enemy'),
    'anfitrião é rival para o convidado do outro time');
  assert.ok(snap.entities.some((e) => e.id === GUEST_ALLY.id && e.team === 'enemy'));
  assert.equal(snap.self.hp, Math.round(enemy.hp));
  assert.equal(snap.cs.coins, enemy.csCoins);
  assert.ok(JSON.stringify(snap).length < 24_000, 'snapshot cabe no limite');

  // fim do round: elimina o time do anfitrião e o placar relativo inverte
  for (const bot of match.bots.filter((b) => b.team === 'ally')) {
    match.damageBot(bot, 9999, false, false, 'Teste');
  }
  match.damagePlayer(9999, 'Teste');
  run(match, 0.2);
  const snap2 = match.netSnapshotFor(GUEST_ENEMY.id);
  assert.equal(snap2.cs.scoreUs, 1, 'round do time do convidado');
  assert.equal(snap2.cs.scoreThem, 0);
  assert.equal(enemy.human.csRoundsWon, 1);
});

test('CS online: partida completa gera resultado individual por convidado', () => {
  const { match, getCsEnd } = makeMatch({ gameMode: 'cs', seed: 7 });
  match.applyRemoteInput(GUEST_ENEMY.id, input({ actions: ['ready'] }));
  match.applyRemoteInput(GUEST_ALLY.id, input({ actions: ['ready'] }));
  // anfitrião vence 4 rounds eliminando o time rival
  for (let round = 0; round < 4 && !getCsEnd(); round++) {
    run(match, 0.1);
    for (const bot of [...match.bots.filter((b) => b.team === 'enemy' && b.alive)]) {
      match.damageBot(bot, 9999, true, false);
    }
    run(match, 4.2); // roundEnd -> compra ou fim
    if (!getCsEnd()) {
      match.applyRemoteInput(GUEST_ENEMY.id, input({ seq: 50 + round, actions: ['ready'] }));
      match.applyRemoteInput(GUEST_ALLY.id, input({ seq: 50 + round, actions: ['ready'] }));
      run(match, 0.1);
    }
  }
  run(match, 2);
  const hostEnd = getCsEnd();
  assert.ok(hostEnd && hostEnd.won, 'anfitrião venceu');
  assert.equal(hostEnd.stats.onlineMatches, 1);
  const guestResult = match.netEndResults.get(GUEST_ENEMY.id);
  assert.ok(guestResult, 'resultado do convidado gerado');
  assert.equal(guestResult.won, false, 'convidado rival perdeu');
  assert.equal(guestResult.scoreThem, 4, 'placar relativo ao convidado');
  assert.equal(guestResult.stats.onlineMatches, 1);
  const allyResult = match.netEndResults.get(GUEST_ALLY.id);
  assert.equal(allyResult.won, true, 'convidado aliado venceu junto');
});

test('convidado que cai vira bot e volta sem travar a partida', () => {
  const { match } = makeMatch({ gameMode: 'cs' });
  const enemy = match.humanBot(GUEST_ENEMY.id);
  match.applyRemoteInput(GUEST_ENEMY.id, input({ actions: ['ready'] }));
  match.applyRemoteInput(GUEST_ALLY.id, input({ actions: ['ready'] }));
  match.setHumanConnected(GUEST_ENEMY.id, false);
  assert.equal(enemy.human.connected, false);
  run(match, 3); // IA assume o personagem
  assert.ok(match.snapshot().cs.phase === 'fight', 'partida continua');
  match.setHumanConnected(GUEST_ENEMY.id, true);
  assert.equal(enemy.human.connected, true);
  const before = enemy.pos.clone();
  for (let i = 0; i < 20; i++) {
    match.applyRemoteInput(GUEST_ENEMY.id, input({ seq: 200 + i, moveY: 1, yaw: Math.PI }));
    match.update(1 / 30, match.time);
  }
  assert.ok(enemy.pos.distanceTo(before) > 0.5, 'voltou a controlar o personagem');
});

/* ---------- espelho do convidado ---------- */

test('espelho do convidado: snapshot do anfitrião vira mundo + HUD local', () => {
  const host = makeMatch({ gameMode: 'cs' });
  const guest = makeMatch({
    gameMode: 'cs', role: 'guest', selfId: GUEST_ENEMY.id,
  });
  host.match.applyRemoteInput(GUEST_ENEMY.id, input({ actions: ['ready'] }));
  host.match.applyRemoteInput(GUEST_ALLY.id, input({ actions: ['ready'] }));
  run(host.match, 1);
  const snap = host.match.netSnapshotFor(GUEST_ENEMY.id, host.match.takeNetTracers());
  const events = guest.match.applyNetSnapshot(JSON.parse(JSON.stringify(snap)));
  assert.ok(Array.isArray(events));
  assert.ok(guest.match.bots.length >= 7, 'entidades espelhadas (anfitrião + bots)');
  assert.ok(guest.match.bots.some((b) => b.netId === 'host'));
  const hud = guest.match.snapshot();
  assert.equal(hud.gameMode, 'cs');
  assert.equal(hud.cs.phase, 'fight');
  assert.equal(hud.hp, snap.self.hp);
  // entrada do convidado sai pronta para enviar
  guest.match.setMove(0.5, 1);
  guest.match.queueJump();
  guest.match.csBuy('vest');
  const { input: sent, buys } = guest.match.drainNetInput(70);
  assert.ok(Math.abs(Math.hypot(sent.moveX, sent.moveY) - 1) < 1e-9, 'diagonal normalizada (v41)');
  assert.ok(sent.moveY > 0.85 && sent.moveY < 0.92);
  assert.deepEqual(sent.actions, ['jump']);
  assert.deepEqual(buys, ['vest']);
  assert.equal(sent.aimAssist, 70);
  // interpolação não quebra
  run(guest.match, 1);
});

/* ---------- Zumbi Cooperativo online ---------- */

test('zumbi online: humanos juntos compram, atiram, resgatam e a onda avança', () => {
  const humans = [HOST, { ...GUEST_ENEMY, team: 'ally' }, GUEST_ALLY];
  const { match } = makeMatch({ gameMode: 'zombies', humans });
  const guest = match.humanBot(GUEST_ENEMY.id);
  assert.equal(guest.team, 'ally', 'zumbi é todo mundo no mesmo time');
  assert.equal(match.bots.filter((b) => b.team === 'ally').length, 3);

  // compra na estação de armas (500 pontos iniciais): precisa estar perto
  const station = { x: -156, z: 183 };
  guest.pos.set(station.x, guest.pos.y, station.z);
  match.applyRemoteBuy(GUEST_ENEMY.id, 'scope');
  assert.ok(guest.human.slots[2].attachments.includes('scope'),
    'comprou acessório com pontos próprios');
  assert.equal(guest.human.zPoints, 0, 'cobrou os 500 pontos iniciais');
  // longe da estação não compra
  guest.pos.set(-143, guest.pos.y, 176);
  const pointsBefore = guest.human.zPoints;
  match.applyRemoteBuy(GUEST_ENEMY.id, 'rifle');
  assert.equal(guest.human.zPoints, pointsBefore, 'longe da estação não compra');

  // onda 1: convidado atira num infectado e ganha pontos pelo anfitrião
  run(match, 13); // pausa inicial -> onda 1
  assert.equal(match.snapshot().zombie.phase, 'wave');
  const zombie = match.bots.find((b) => b.zombie && b.alive);
  assert.ok(zombie, 'infectado nasceu');
  zombie.pos.set(guest.pos.x, guest.pos.y, guest.pos.z - 5.5);
  const yawToZombie = Math.atan2(
    -(zombie.pos.x - guest.pos.x), -(zombie.pos.z - guest.pos.z));
  const guestPoints = guest.human.zPoints;
  for (let i = 0; i < 60 && zombie.alive; i++) {
    zombie.pos.set(guest.pos.x, guest.pos.y, guest.pos.z - 5.5);
    match.applyRemoteInput(GUEST_ENEMY.id, input({
      seq: 300 + i, yaw: yawToZombie, pitch: 0.03, firing: true,
    }));
    match.update(1 / 30, match.time);
  }
  assert.ok(!zombie.alive || zombie.hp < zombie.zombieMaxHp,
    'tiro do convidado machucou o infectado');
  assert.ok(guest.human.zPoints > guestPoints, 'pontos do convidado subiram');

  // resgate: aliado humano caído é levantado por outro convidado
  const ally = match.humanBot(GUEST_ALLY.id);
  match.damageBot(ally, 9999, false, false, 'Infectado');
  assert.equal(ally.downed, true);
  guest.pos.set(ally.pos.x + 1.5, ally.pos.y, ally.pos.z);
  for (let i = 0; i < 150 && ally.downed; i++) {
    match.applyRemoteInput(GUEST_ENEMY.id, input({ seq: 500 + i, revive: true }));
    match.update(1 / 30, match.time);
  }
  assert.equal(ally.downed, false, 'convidado resgatou o aliado');
  assert.equal(guest.human.revives, 1);

  // snapshot do zumbi para o convidado tem pontos/barricadas próprios
  const snap = match.netSnapshotFor(GUEST_ENEMY.id);
  assert.equal(snap.zombie.points, guest.human.zPoints);
  assert.equal(snap.zombie.barricades.length, 2);
  assert.ok(snap.entities.some((e) => e.team === 'zombie') || snap.zombie.remaining >= 0);
});

test('zumbi online: derrota gera resultado individual e anfitrião caído espera resgate', () => {
  const humans = [HOST, { ...GUEST_ENEMY, team: 'ally' }];
  const { match, getZombieEnd } = makeMatch({ gameMode: 'zombies', humans, seed: 9 });
  // anfitrião cai, mas o amigo em pé segura a partida
  match.damagePlayer(9999, 'Infectado');
  assert.equal(match.snapshot().zombie.playerDowned, true);
  run(match, 2);
  assert.equal(getZombieEnd(), null, 'não encerrou com amigo em pé');
  // amigo resgata o anfitrião
  const guest = match.humanBot(GUEST_ENEMY.id);
  guest.pos.set(match.playerPos.x + 1.5, match.playerPos.y, match.playerPos.z);
  for (let i = 0; i < 150 && match.snapshot().zombie.playerDowned; i++) {
    match.applyRemoteInput(GUEST_ENEMY.id, input({ seq: 700 + i, revive: true }));
    match.update(1 / 30, match.time);
  }
  assert.equal(match.snapshot().zombie.playerDowned, false, 'amigo levantou o anfitrião');
  // todo mundo cai: derrota com resultado do convidado
  match.damageBot(guest, 9999, false, false, 'Infectado');
  for (const bot of match.bots.filter((b) => b.team === 'ally' && !b.human)) {
    match.damageBot(bot, 9999, false, false, 'Infectado');
  }
  match.damagePlayer(9999, 'Infectado');
  run(match, 2);
  assert.ok(getZombieEnd(), 'derrota registrada');
  const guestResult = match.netEndResults.get(GUEST_ENEMY.id);
  assert.ok(guestResult && guestResult.stats.onlineMatches === 1);
  assert.equal(guestResult.downs, 1);
});

/* ---------- recompensas e progressão ---------- */

test('recompensa online salva uma vez por partida, sem Ranqueada e com missões', () => {
  globalThis.localStorage.store = {};
  const profile = loadOrCreateProfile('ErickOnline');
  profile.rankedOn = true;
  const rankedBefore = profile.ranked.points;
  const coinsBefore = profile.coins;
  const result = {
    won: true, quit: false, scoreUs: 4, scoreThem: 2, kills: 6, deaths: 3,
    mvpName: 'ErickOnline', mvpKills: 6,
    stats: {
      ...EMPTY_STATS, csMatches: 1, csWins: 1, csRoundsWon: 4,
      onlineMatches: 1, onlineWins: 1, headshots: 2,
    },
  };
  const first = applyOnlineResult(profile, 'ABC234-teste1', 'cs', result, csRewards(result));
  assert.ok(first && first.coins > 0);
  assert.equal(profile.onlineMatches, 1);
  assert.equal(profile.onlineWins, 1);
  assert.equal(profile.ranked.points, rankedBefore, 'online não mexe na Ranqueada local');
  const coinsAfterFirst = profile.coins;
  assert.ok(coinsAfterFirst > coinsBefore);
  const second = applyOnlineResult(profile, 'ABC234-teste1', 'cs', result, csRewards(result));
  assert.equal(second, null, 'mesma partida não paga duas vezes');
  assert.equal(profile.coins, coinsAfterFirst);
  assert.equal(profile.onlineMatches, 1);
  // missões/eventos/clã online existem e progrediram
  assert.ok(MISSIONS.some((m) => m.id === 'd-online'));
  assert.ok((profile.pass.missionProgress['d-online'] ?? 0) >= 1);
  assert.ok(eventDefs().some((d) => d.id === 'semana-online'));
  assert.ok(CLAN_MISSIONS.some((m) => m.id === 'c-online'));
  // migração: perfil antigo sem campos online não perde nada
  const saved = JSON.parse(globalThis.localStorage.store.ilha_bermuda_profile_v2);
  delete saved.onlineMatches;
  delete saved.onlineWins;
  delete saved.onlineRewardIds;
  globalThis.localStorage.store.ilha_bermuda_profile_v2 = JSON.stringify(saved);
  const migrated = loadOrCreateProfile('ErickOnline');
  assert.equal(migrated.onlineMatches, 0);
  assert.deepEqual(migrated.onlineRewardIds, []);
  assert.equal(migrated.coins, coinsAfterFirst, 'moedas preservadas na migração');
  saveProfile(migrated);

  const zombieResult = {
    won: true, quit: false, endless: false, difficulty: 'normal',
    waveReached: 10, wavesCleared: 10, kills: 80, headshots: 12,
    revives: 2, downs: 1, pointsEarned: 4000,
    stats: {
      ...EMPTY_STATS, zombieMatches: 1, zombieWins: 1, zombieWaves: 10,
      zombieKills: 80, onlineMatches: 1, onlineWins: 1,
    },
  };
  const zr = applyOnlineResult(
    migrated, 'ABC234-teste2', 'zombies', zombieResult, zombieRewards(zombieResult));
  assert.ok(zr && zr.coins > 0);
  assert.equal(migrated.onlineMatches, 1);
  assert.equal(migrated.zombieWins, 1);
});
