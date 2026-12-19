// Parte 13 (realidade v34): Battle Royale online só na Ilha Bermuda
// (sala privada, esquadrão + bots = 50, Mini Uzi inicial 20+100, gel
// recarregando em 50s), qualidade automática por FPS e otimização.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  ONLINE_MAX_MESSAGE_BYTES, ONLINE_VERSION, hostPeerId, parseGuestMessage,
  parseHostMessage, sanitizeConfig,
} from '../src/onlineLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  generateWorldBlueprint, resolveWorldCollisions, sampleSupportHeight,
} from '../src/map/worldData.ts';
import {
  AUTO_QUALITY_STEPS, AUTO_START_STEP, nextAutoQualityStep, qualityStepFor,
} from '../src/perfLogic.ts';
import { resultPlacement, WALL_MAX_CARRIED, WALL_RECHARGE_SECONDS } from '../src/matchLogic.ts';
import { BR_MAPS, brMapById, resolveBrMap } from '../src/modesLogic.ts';
import {
  applyOnlineResult, loadOrCreateProfile, loadSettings, saveProfile, saveSettings,
  DEFAULT_SETTINGS,
} from '../src/store.ts';
import { matchRewards } from '../src/matchLogic.ts';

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
const G1 = {
  id: 'gamigoum1', name: 'AmigoUm', character: 'nina', jacket: 1,
  outfit: 'padrao', backpack: 'padrao', clanTag: '', team: 'ally', weaponSkins: {},
};
const G2 = {
  id: 'gamigadois', name: 'AmigaDois', character: 'iara', jacket: 2,
  outfit: 'padrao', backpack: 'mochila-nv3', clanTag: 'TMP', team: 'ally', weaponSkins: {},
};

function makeBr({ role = 'host', selfId = 'host', seed = 777, brMap = 'bermuda' } = {}) {
  const bp = generateWorldBlueprint(2026, brMap);
  const settings = { ...DEFAULT_SETTINGS, aimAssist: 70 };
  let snapshot = null;
  let end = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0, 'vex'),
    getSettings: () => settings,
    supportHeight: (x, y, z) => sampleSupportHeight(x, y, z, bp.colliders).y,
    collideWalls: (pos) => resolveWorldCollisions(pos, bp.colliders),
    walls: () => bp.colliders.walls,
    colliders: () => bp.colliders,
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {},
    onEnd: (r) => { end = r; },
    sfx: () => {},
  }, {
    nickname: role === 'host' ? 'Erick' : 'AmigoUm', mode: 'squad', seed,
    gameMode: 'br', brMap, character: 'vex', rankedPoints: null, clanTag: '',
    online: { role, selfId, humans: [HOST, G1, G2] },
  });
  return { match, getSnapshot: () => snapshot, getEnd: () => end, bp };
}

function run(match, seconds, dt = 1 / 30) {
  for (let i = 0; i < Math.round(seconds / dt); i++) match.update(dt, match.time);
}

function input(over = {}) {
  return {
    seq: 1, moveX: 0, moveY: 0, yaw: 0, pitch: 0.22, firing: false,
    sprint: false, scoped: false, revive: false, repair: false,
    aimAssist: 70, actions: [], ...over,
  };
}

test('protocolo BR v34: só Ilha Bermuda, ações novas e fim de partida', () => {
  assert.equal(ONLINE_VERSION, 14);
  assert.equal(hostPeerId('ABC234'), 'ilha-bermuda-v14-abc234-host');
  // v34: sem Vale/Terra/Aurora — qualquer mapa pedido resolve Bermuda
  assert.deepEqual(BR_MAPS.map((m) => m.id), ['bermuda'], 'BR_MAPS só tem Bermuda');
  for (const pedido of ['terra', 'vale', 'aurora', 'hack', undefined]) {
    assert.equal(brMapById(pedido).id, 'bermuda', `brMapById(${pedido}) = Bermuda`);
    assert.equal(resolveBrMap(pedido, () => 0.99).id, 'bermuda', 'resolve sempre Bermuda');
    assert.equal(sanitizeConfig({ mode: 'br', brMap: pedido }).brMap, 'bermuda',
      'online brMap sempre bermuda');
  }
  assert.deepEqual(
    sanitizeConfig({ mode: 'br', brMap: 'terra', csMap: 'x', zombieDifficulty: 'x' }),
    { mode: 'br', csMap: 'vilarejo', zombieDifficulty: 'normal', brMap: 'bermuda' });
  assert.equal(sanitizeConfig(null).mode, 'cs');
  const msg = parseGuestMessage(JSON.stringify({
    type: 'input',
    input: input({ actions: ['jump-plane', 'pickup', 'interact', 'hack'] }),
  }));
  assert.deepEqual(msg.input.actions, ['jump-plane', 'pickup', 'interact']);
  const end = parseHostMessage(JSON.stringify({
    type: 'end', matchId: 'ABC-1', mode: 'br',
    result: { placement: 1, totalPlayers: 50, kills: 3, won: true, quit: false },
  }));
  assert.equal(end.mode, 'br');
  assert.equal(resultPlacement(9, 9), 10);
  assert.equal(resultPlacement(1, 0), 2);
});

test('BR online: esquadrão de humanos + bots = 50, avião, pulo e pouso', () => {
  const { match } = makeBr();
  assert.equal(match.bots.length, 49, '49 bots/vagas + anfitrião = 50');
  const humans = match.bots.filter((b) => b.human);
  assert.equal(humans.length, 2, 'dois convidados ocupam vagas do esquadrão');
  assert.ok(humans.every((b) => b.team === 'ally'), 'amigos no mesmo esquadrão');
  assert.ok(humans.every((b) => b.human.wallItems === 1), 'começam com 1 parede de gel');
  // v34: cai de Mini Uzi fraca — 20 no pente + 100 de reserva = 120
  for (const b of humans) {
    assert.equal(b.human.slots[2].id, 'mini-uzi', 'convidado cai de Mini Uzi');
    assert.equal(b.human.slots[2].ammo, 20, 'pente de 20');
    assert.equal(b.human.slots[2].reserve, 100, 'reserva de 100');
    assert.equal(b.human.slots[2].ammo + b.human.slots[2].reserve, 120, '120 no total');
    assert.equal(b.human.slots[0], null, 'principal 1 livre p/ AR/SMG');
    assert.equal(b.human.slots[1], null, 'principal 2 livre p/ AR/SMG');
  }
  assert.equal(match.slots[2].id, 'mini-uzi', 'anfitrião também cai de Mini Uzi');
  assert.equal(match.slots[2].ammo + match.slots[2].reserve, 120);
  assert.equal(match.aliveCount(), 50);
  run(match, 26); // pré-jogo cabine -> avião
  assert.equal(match.phase, 'plane');
  // convidado pula por conta própria
  match.applyRemoteInput(G1.id, input({ seq: 1, actions: ['jump-plane'] }));
  const g1 = match.humanBot(G1.id);
  assert.equal(g1.state, 'falling', 'convidado pulou do avião');
  // anfitrião pula: o outro aliado pula junto
  match.jumpFromPlane();
  run(match, 2);
  const g2 = match.humanBot(G2.id);
  assert.notEqual(g2.state, 'plane', 'aliado pulou junto com o anfitrião');
  // snapshot de rede cabe no limite e traz o estado do BR
  const snap = match.netSnapshotFor(G1.id, []);
  assert.ok(snap.br, 'snapshot traz estado do BR');
  assert.equal(snap.br.alive, 50);
  assert.equal(snap.entities.length, 50, '50 entidades no snapshot');
  const bytes = JSON.stringify({ type: 'snap', snap }).length;
  assert.ok(bytes < ONLINE_MAX_MESSAGE_BYTES, `snapshot ${bytes} bytes < limite`);
  // pouso de todo mundo
  for (let i = 0; i < 30 * 60 && match.phase !== 'ground'; i++) {
    match.update(1 / 30, match.time);
    if (match.phase === 'falling') match.deployChute();
  }
  assert.equal(match.phase, 'ground');
  run(match, 25);
  assert.equal(g1.state, 'ground', 'convidado pousou');
  generateWorldBlueprint(2026, 'bermuda');
});

test('BR online: convidado pega loot, gel recarrega e espelho vê zona/loot', () => {
  const { match: host } = makeBr({ seed: 31 });
  run(host, 26);
  host.jumpFromPlane();
  for (let i = 0; i < 30 * 60 && host.phase !== 'ground'; i++) {
    host.update(1 / 30, host.time);
    if (host.phase === 'falling') host.deployChute();
  }
  run(host, 25);
  const g1 = host.humanBot(G1.id);
  assert.equal(g1.state, 'ground');
  // teleporta o convidado para cima de uma arma do loot e pega
  const weaponLoot = host.loot.find((l) => !l.taken && l.kind === 'weapon');
  assert.ok(weaponLoot, 'há arma no loot');
  g1.pos.set(weaponLoot.pos.x, weaponLoot.pos.y, weaponLoot.pos.z);
  host.applyRemoteInput(G1.id, input({ seq: 10, actions: ['pickup'] }));
  const lootSlot = ['pistola', 'mini-uzi'].includes(weaponLoot.weapon) ? 2 : 0;
  assert.equal(g1.human.slots[lootSlot]?.id, weaponLoot.weapon, 'arma do loot vai p/ slot da categoria');
  if (lootSlot === 0) assert.equal(g1.human.slots[2].id, 'mini-uzi', 'Mini Uzi continua no último slot');
  assert.equal(weaponLoot.taken, true);
  // parede de gel recarrega sozinha para o convidado (v34: 50s, máx 4)
  assert.equal(WALL_RECHARGE_SECONDS, 50, 'recarga do gel é 50s');
  assert.equal(WALL_MAX_CARRIED, 4, 'máximo de 4 paredes de gel');
  g1.human.wallItems = 0;
  g1.human.wallRechargeT = 49.9;
  run(host, 0.5);
  assert.equal(g1.human.wallItems, 1, 'gel recarregou após 50s');
  g1.human.wallItems = WALL_MAX_CARRIED;
  g1.human.wallRechargeT = 49.9;
  run(host, 0.5);
  assert.equal(g1.human.wallItems, WALL_MAX_CARRIED, 'gel não passa do máximo de 4');
  // espelho do convidado aplica snapshot: zona, loot pego e HUD
  const { match: guest } = makeBr({ role: 'guest', selfId: G1.id, seed: 31 });
  assert.equal(guest.phase, 'prep', 'convidado começa no pré-jogo da cabine');
  const snap = host.netSnapshotFor(G1.id, []);
  guest.applyNetSnapshot(snap);
  const hud = guest.snapshot();
  assert.equal(hud.total, 50);
  assert.equal(hud.alive, snap.br.alive);
  assert.equal(hud.gameMode, 'br');
  assert.ok(hud.slots.some((s) => s !== null), 'HUD do convidado mostra a arma pega');
  const takenIdx = snap.br.lootTaken[0];
  assert.equal(guest.loot[takenIdx].taken, true, 'loot pego some no espelho');
  generateWorldBlueprint(2026, 'bermuda');
});

test('BR online: vitória do esquadrão gera resultado p/ convidados sem duplicar', () => {
  const { match, getEnd } = makeBr({ seed: 99, brMap: 'bermuda' });
  run(match, 26);
  match.jumpFromPlane();
  for (let i = 0; i < 30 * 60 && match.phase !== 'ground'; i++) {
    match.update(1 / 30, match.time);
    if (match.phase === 'falling') match.deployChute();
  }
  run(match, 20);
  // elimina todos os rivais: esquadrão campeão
  for (const bot of [...match.bots]) {
    if (bot.team === 'enemy' && bot.alive) {
      bot.state = 'ground';
      match.damageBot(bot, 9999, false, false, 'Zona');
    }
  }
  run(match, 2);
  const end = getEnd();
  assert.ok(end, 'anfitrião recebeu o fim');
  assert.equal(end.won, true);
  assert.equal(end.placement, 1);
  assert.equal(match.netEndResults.size, 2, 'resultado para os dois convidados');
  for (const r of match.netEndResults.values()) {
    assert.equal(r.won, true);
    assert.equal(r.totalPlayers, 50);
    assert.equal(r.stats.onlineMatches, 1);
  }
  // recompensa online uma vez só por partida
  const p = loadOrCreateProfile('ErickBrOnline');
  const guestResult = [...match.netEndResults.values()][0];
  const first = applyOnlineResult(p, 'sala-teste-13', 'br', guestResult, matchRewards(guestResult));
  assert.ok(first && first.coins > 0, 'recompensa aplicada');
  assert.equal(p.onlineMatches, 1);
  assert.equal(p.onlineWins, 1);
  const second = applyOnlineResult(p, 'sala-teste-13', 'br', guestResult, matchRewards(guestResult));
  assert.equal(second, null, 'não duplica recompensa');
  assert.equal(p.onlineMatches, 1);
  saveProfile(p);
});

test('qualidade automática: sobe/desce por FPS e persiste nas configurações', () => {
  assert.equal(nextAutoQualityStep(AUTO_START_STEP, 20), AUTO_START_STEP - 2, '20 FPS: emergência, desce 2');
  assert.equal(nextAutoQualityStep(AUTO_START_STEP, 75), AUTO_START_STEP + 1, 'FPS folgado sobe');
  assert.equal(nextAutoQualityStep(AUTO_START_STEP, 60), AUTO_START_STEP, 'na meta mantém');
  assert.equal(nextAutoQualityStep(0, 10), 0, 'não desce abaixo do mínimo');
  assert.equal(nextAutoQualityStep(AUTO_QUALITY_STEPS.length - 1, 90),
    AUTO_QUALITY_STEPS.length - 1, 'não passa do ultra');
  assert.equal(qualityStepFor('auto', 0).shadows, false);
  assert.equal(qualityStepFor('baixo', 4).id, 'baixo');
  assert.equal(qualityStepFor('ultra', 0).id, 'ultra');
  saveSettings({ ...DEFAULT_SETTINGS, quality: 'auto', showFps: true });
  const loaded = loadSettings();
  assert.equal(loaded.quality, 'auto', 'qualidade automática persiste');
  assert.equal(loaded.showFps, true, 'contador FPS persiste');
});

test('interface v34: BR online só Bermuda (sem seleção de mapa) e qualidade automática', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /data-online-mode="br"/);
  assert.doesNotMatch(main, /data-online-brmap/, 'sem seleção de mapa online na UI');
  assert.match(main, /brMap: 'bermuda'/, 'config online fixa Bermuda');
  assert.match(main, /Ilha Bermuda · esquadrão de amigos \+ bots até 50 jogadores/);
  assert.doesNotMatch(main, /Vale da Brasa|Terra Nova|Ilha Aurora|Usina da Lava|Estádio Aurora/);
  assert.match(main, /handleOnlineBrEnd/);
  assert.match(main, /Automático/);
  assert.doesNotMatch(main, /Battle Royale online fica para a próxima parte/);
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /AutoQualityController/); // v61 sem catraca
  const online = readFileSync(new URL('../src/online.ts', import.meta.url), 'utf8');
  assert.match(online, /mode !== 'cs'/);
});
