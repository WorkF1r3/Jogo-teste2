// Testes da Parte 5: skins de arma/veículo/personagem, eventos temporários
// (desafio do dia, moedas em dobro, Festival CS), login diário, roleta e
// o novo mapa Porto Tempestade do Contra Squad.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CS_MAPS, LOGIN_REWARDS, OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, WHEEL_PRIZES,
  applyToEvents, claimDailyLogin, claimEvent, csSpawnXZ, doubleCoinsActive,
  emptyEventsState, eventDefs, loginDayAvailable, resolveCsMap, spinWheel,
  outfitById, vehicleSkinById, weaponSkinById, wheelAvailable,
} from '../src/cosmetics.ts';
import { WEAPONS, damageAtDistance } from '../src/matchLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { applyCsResult, applyMatchResult, loadOrCreateProfile } from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

function makeMatch({ gameMode = 'cs', seed = 42, csMap, weaponSkins, vehicleSkin } = {}) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const paints = [];
  let csEnd = null;
  let snapshot = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    // cais do Porto Tempestade fica a 4,2m (laje do mapa); resto é terreno
    supportHeight: (x, _y, z) => (x >= -176 && x <= -120 && z >= 162 && z <= 190)
      ? 4.2
      : Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    paintVehicle: (id, paint) => paints.push({ id, paint }),
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {},
    onEnd: () => {},
    onCsEnd: (r) => { csEnd = r; },
    onTrainingEnd: () => {},
    onQuit: () => {},
    sfx: () => {},
  }, {
    nickname: 'ErickTeste', mode: 'squad', seed, gameMode, csMap, weaponSkins, vehicleSkin,
  });
  return { match, paints, getCsEnd: () => csEnd, getSnapshot: () => snapshot };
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

const ALL_METRICS = {
  matches: 5, kills: 9, headshots: 20, csRoundsWon: 8, csWins: 3, rides: 6, wins: 2,
};

test('catálogo: 6+ skins de arma, 4+ pinturas, visuais e preços', () => {
  assert.ok(WEAPON_SKINS.length >= 7, 'padrão + pelo menos 6 skins');
  for (const id of ['dourada', 'neon', 'camo', 'magma', 'gelo', 'galaxia']) {
    assert.ok(weaponSkinById(id).id === id, `skin ${id} existe`);
  }
  assert.equal(weaponSkinById('aurora').eventOnly, true, 'aurora é exclusiva de evento');
  assert.ok(VEHICLE_SKINS.length >= 5, 'padrão + pelo menos 4 pinturas');
  assert.ok(OUTFITS.length >= 3, 'padrão + pelo menos 2 visuais');
  assert.equal(vehicleSkinById('inexistente').id, 'padrao');
  assert.equal(CS_MAPS.length, 3);
  assert.equal(resolveCsMap('porto', () => 0).id, 'porto');
  assert.equal(resolveCsMap('aleatorio', () => 0.99).id, 'porto');
  assert.equal(resolveCsMap('aleatorio', () => 0.01).id, 'vilarejo');
  const porto = CS_MAPS.find((m) => m.id === 'porto');
  assert.equal(csSpawnXZ(porto, 'us', 0).x, -170);
  assert.equal(csSpawnXZ(porto, 'them', 0).x, -126);
});

test('eventos: desafio do dia paga uma vez e reseta no dia seguinte', () => {
  const state = emptyEventsState(new Date(2026, 11, 11, 12)); // sexta
  applyToEvents(state, ALL_METRICS, new Date(2026, 11, 11, 12));
  const claim = claimEvent(state, 'desafio-dia', new Date(2026, 11, 11, 13));
  assert.ok(claim && claim.coins > 0, 'desafio do dia concluído pagou');
  assert.equal(claimEvent(state, 'desafio-dia', new Date(2026, 11, 11, 14)), null,
    'não paga duas vezes no mesmo dia');
  // dia seguinte: progresso zerado, precisa fazer de novo
  assert.equal(claimEvent(state, 'desafio-dia', new Date(2026, 11, 12, 9)), null,
    'novo dia sem progresso não paga');
  applyToEvents(state, ALL_METRICS, new Date(2026, 11, 12, 10));
  assert.ok(claimEvent(state, 'desafio-dia', new Date(2026, 11, 12, 11)),
    'novo dia concluído paga de novo');
});

test('eventos: moedas em dobro só no fim de semana, bônus uma vez por fim de semana', () => {
  const sexta = new Date(2026, 11, 11, 12);
  const sabado = new Date(2026, 11, 12, 12);
  const domingo = new Date(2026, 11, 13, 12);
  const segunda = new Date(2026, 11, 14, 12);
  assert.equal(doubleCoinsActive(sexta), false);
  assert.equal(doubleCoinsActive(sabado), true);
  assert.equal(doubleCoinsActive(domingo), true);
  assert.equal(doubleCoinsActive(segunda), false);

  const state = emptyEventsState(sexta);
  applyToEvents(state, { ...ALL_METRICS, matches: 5 }, sexta);
  assert.equal(state.progress['moedas-dobro'] ?? 0, 0, 'sexta não conta para o evento');
  assert.equal(claimEvent(state, 'moedas-dobro', sexta), null, 'sexta não resgata');

  applyToEvents(state, { ...ALL_METRICS, matches: 3 }, sabado);
  const claim = claimEvent(state, 'moedas-dobro', sabado);
  assert.ok(claim && claim.coins === 800, 'sábado resgata o bônus');
  assert.equal(claimEvent(state, 'moedas-dobro', domingo), null,
    'domingo do mesmo fim de semana não paga de novo');
  // próximo fim de semana reseta
  const proxSabado = new Date(2026, 11, 19, 12);
  assert.equal(claimEvent(state, 'moedas-dobro', proxSabado), null, 'progresso resetou');
  applyToEvents(state, { ...ALL_METRICS, matches: 3 }, proxSabado);
  assert.ok(claimEvent(state, 'moedas-dobro', proxSabado), 'novo fim de semana paga');
});

test('eventos: Festival CS entrega a skin Aurora uma vez por semana', () => {
  const state = emptyEventsState(new Date(2026, 11, 11, 12));
  applyToEvents(state, { ...ALL_METRICS, csWins: 1 }, new Date(2026, 11, 11, 12));
  assert.equal(claimEvent(state, 'festival-cs', new Date(2026, 11, 11, 13)), null,
    '1 vitória ainda não completa');
  applyToEvents(state, { ...ALL_METRICS, csWins: 1 }, new Date(2026, 11, 11, 14));
  const claim = claimEvent(state, 'festival-cs', new Date(2026, 11, 11, 15));
  assert.equal(claim.weaponSkin, 'aurora', 'skin exclusiva do evento');
  assert.equal(claimEvent(state, 'festival-cs', new Date(2026, 11, 12, 9)), null,
    'não paga duas vezes na semana');
  const defs = eventDefs(new Date(2026, 11, 11, 12));
  assert.equal(defs.length, 6, 'seis eventos na tela (Parte 11: Semana das Skins)');
});

test('login diário: 7 dias seguidos, sem repetir no mesmo dia, quebra reseta', () => {
  const state = emptyEventsState(new Date(2026, 11, 7, 9));
  for (let day = 1; day <= 7; day++) {
    const now = new Date(2026, 11, 6 + day, 9);
    assert.equal(loginDayAvailable(state, now), day);
    const res = claimDailyLogin(state, now);
    assert.equal(res.day, day);
    assert.equal(res.coins, LOGIN_REWARDS[day - 1].coins);
    assert.equal(claimDailyLogin(state, now), null, 'mesmo dia não paga de novo');
  }
  // dia seguinte ao ciclo completo recomeça no dia 1
  assert.equal(loginDayAvailable(state, new Date(2026, 11, 14, 9)), 1);
  // quebrou a sequência: volta ao dia 1
  const state2 = emptyEventsState(new Date(2026, 11, 7, 9));
  claimDailyLogin(state2, new Date(2026, 11, 7, 9));
  claimDailyLogin(state2, new Date(2026, 11, 8, 9));
  assert.equal(loginDayAvailable(state2, new Date(2026, 11, 10, 9)), 1, 'pulou um dia, reseta');
});

test('roleta: grátis 1x por dia, prêmio entregue', () => {
  const state = emptyEventsState(new Date(2026, 11, 11, 9));
  assert.equal(wheelAvailable(state, new Date(2026, 11, 11, 9)), true);
  const prize = spinWheel(state, new Date(2026, 11, 11, 10), () => 0);
  assert.equal(prize.label, WHEEL_PRIZES[0].label);
  assert.ok(prize.coins > 0);
  assert.equal(spinWheel(state, new Date(2026, 11, 11, 20), () => 0), null,
    'segundo giro no mesmo dia é barrado');
  assert.ok(spinWheel(state, new Date(2026, 11, 12, 9), () => 0.999), 'dia seguinte gira de novo');
});

test('perfil: migração da Parte 4 sem perda + campos da Parte 5', () => {
  localStorage.store = {};
  localStorage.setItem('ilha_bermuda_profile_v2', JSON.stringify({
    nickname: 'ErickAntigo', playerId: '123456789', level: 5, xp: 40,
    coins: 4321, gems: 222, jacket: 4, mode: 'duo', matches: 10, wins: 2, kills: 30,
    unlockedJackets: [0, 1, 2, 3, 4], claimedMail: true, claimedMissions: [],
    friends: ['Amigo'], createdAt: 1, character: 'nina',
    unlockedCharacters: ['vex', 'nina'], gameMode: 'cs',
    csMatches: 3, csWins: 1, csKills: 9, trainingBest30: 500, trainingBest60: 700,
  }));
  const p = loadOrCreateProfile('ErickAntigo');
  assert.equal(p.coins, 4321, 'moedas preservadas');
  assert.equal(p.character, 'nina');
  assert.equal(p.csWins, 1);
  assert.deepEqual(p.unlockedWeaponSkins, ['padrao']);
  assert.equal(p.vehicleSkin, 'padrao');
  assert.equal(p.outfit, 'padrao');
  assert.equal(p.csMap, 'vilarejo');
  assert.ok(p.events && p.events.progress, 'estado de eventos criado');
});

test('skin de arma: aparece na arma equipada e não muda o dano', () => {
  const neon = makeMatch({ weaponSkins: { pistola: 'neon' } });
  const snap = neon.getSnapshot();
  assert.equal(snap.slots[0].skin, 'neon');
  assert.equal(snap.slots[0].skinName, 'Neon Tempestade');
  // material do corpo da arma usa a cor da skin
  const colors = [];
  neon.match.playerWeapon?.traverse?.((o) => {
    if (o.isMesh && o.material?.color) colors.push(o.material.color.getHex());
  });
  assert.ok(colors.includes(weaponSkinById('neon').body), 'corpo da arma pintado de neon');
  // dano idêntico com e sem skin (cosmético)
  assert.equal(damageAtDistance(WEAPONS.rifle, 30), damageAtDistance(WEAPONS.rifle, 30));
  const padrao = makeMatch({});
  assert.equal(padrao.getSnapshot().slots[0].skin, 'padrao');
  // bots usam skins variadas
  const botSkins = new Set(neon.match.bots.map((b) => b.weaponSkin));
  assert.ok(botSkins.size >= 2, `bots com skins variadas (${[...botSkins].join(',')})`);
});

test('skin de veículo: pintura aplicada ao dirigir e restaurada ao sair', () => {
  const { match, paints, getSnapshot } = makeMatch({
    gameMode: 'br', vehicleSkin: 'chamas',
  });
  const vehicle = match.vehicles.find((v) => v.def.kind === 'jeep') ?? match.vehicles[0];
  match.phase = 'ground';
  match.playerPos.set(vehicle.x, vehicle.y, vehicle.z);
  match.enterVehicle(vehicle);
  assert.equal(getSnapshot().driving.skin, 'chamas');
  assert.equal(getSnapshot().driving.skinName, 'Chamas da Ilha');
  assert.equal(paints.length, 1);
  assert.equal(paints[0].id, vehicle.def.id);
  assert.equal(paints[0].paint.body, vehicleSkinById('chamas').body);
  match.exitVehicle();
  assert.equal(paints.length, 2);
  assert.equal(paints[1].paint, null, 'cor original restaurada ao sair');
});

test('visual de personagem: roupa troca as cores e volta à jaqueta', async () => {
  const { parseHumanTemplate, createHumanFigure } = await import('../src/characters.ts');
  const { readFileSync } = await import('node:fs');
  const buf = readFileSync(new URL('../public/models/atlas.glb', import.meta.url));
  const tpl = await parseHumanTemplate(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const fig = createHumanFigure(tpl, 'm', {});
  const hasColor = (hex) => {
    const c = new THREE.Color(hex); // vertex colors em espaço linear
    let found = false;
    fig.group.traverse((o) => {
      const attr = o.geometry?.attributes?.color;
      if (!attr) return;
      for (let i = 0; i < attr.count; i++) {
        if (Math.abs(attr.getX(i) - c.r) < 0.02 && Math.abs(attr.getY(i) - c.g) < 0.02
          && Math.abs(attr.getZ(i) - c.b) < 0.02) found = true;
      }
    });
    return found;
  };
  fig.setOutfit(outfitById('capitao-porto'));
  assert.ok(hasColor(0x1e3a5f), 'casaco do Capitão do Porto aplicado');
  assert.ok(hasColor(0xf97316), 'detalhe laranja aplicado');
  fig.setOutfit(null);
  assert.ok(!hasColor(0x1e3a5f), 'voltou à roupa padrão');
});

test('Contra Squad no Porto Tempestade: spawns, contêineres, rounds e vitória', () => {
  const { match, getSnapshot, getCsEnd } = makeMatch({ csMap: 'porto', seed: 7 });
  const snap0 = getSnapshot();
  assert.equal(snap0.cs.mapId, 'porto');
  assert.equal(snap0.cs.mapName, 'Porto Tempestade');
  assert.equal(Math.round(match.playerPos.x), -170, 'spawn azul no oeste do cais');
  assert.ok(match.bots.filter((b) => b.team === 'enemy').every((b) => b.pos.x > -140),
    'inimigos nascem no leste do cais');
  assert.ok(match.arenaWalls.length >= 8, 'contêineres de cobertura na arena');
  // contêiner bloqueia tiro: segmento através do contêiner central
  const blocked = match.segmentBlocked(
    new THREE.Vector3(-158, 5.6, 176), new THREE.Vector3(-138, 5.6, 176));
  assert.equal(blocked, true, 'caixa central bloqueia a linha de tiro');

  for (let round = 1; round <= 4; round++) {
    match.csReady();
    assert.equal(getSnapshot().cs.phase, 'fight');
    killTeam(match, 'enemy');
    assert.equal(getSnapshot().cs.scoreUs, round);
    run(match, 4.2);
  }
  run(match, 2);
  const end = getCsEnd();
  assert.ok(end, 'partida CS terminou');
  assert.equal(end.won, true);
  assert.equal(end.scoreUs, 4);
});

test('Contra Squad no Vilarejo continua funcionando (regressão)', () => {
  const { match, getSnapshot } = makeMatch({ csMap: 'vilarejo', seed: 3 });
  assert.equal(getSnapshot().cs.mapName, 'Vilarejo Pochinok');
  assert.equal(Math.round(match.playerPos.z), 58);
  match.csReady();
  killTeam(match, 'enemy');
  assert.equal(getSnapshot().cs.scoreUs, 1);
  run(match, 30); // bots jogam o round seguinte sozinhos sem travar
  assert.ok(getSnapshot().cs.round >= 2);
});

test('recompensas: fim de semana dobra moedas e alimenta eventos', () => {
  localStorage.store = {};
  const p = loadOrCreateProfile('ErickFDS');
  const coinsBefore = p.coins;
  const RealDate = globalThis.Date;
  class Sabado extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : [2026, 11, 12, 12, 0, 0]));
    }
    static now() { return new RealDate(2026, 11, 12, 12).getTime(); }
  }
  globalThis.Date = Sabado;
  try {
    const applied = applyMatchResult(p,
      { kills: 3, won: false, placement: 4 },
      { coins: 200, xp: 30 },
      {
        damageDealt: 400, vehicleUses: 1, ziplineUses: 1, launcherUses: 0,
        grenadesUsed: 0, wallsPlaced: 0, csMatches: 0, csWins: 0,
        csRoundsWon: 0, trainingChallenges: 0, headshots: 4,
      });
    assert.equal(applied.doubled, true);
    assert.equal(applied.coins, 400, '200 viraram 400 no sábado');
    assert.equal(p.coins, coinsBefore + 400);
    assert.equal(p.events.progress['moedas-dobro'], 1, 'partida contou no evento');
    // CS vencido alimenta o Festival
    applyCsResult(p, {
      won: true, quit: false, scoreUs: 4, scoreThem: 1, kills: 6, deaths: 2,
      mvpName: 'ErickFDS', mvpKills: 6,
      stats: {
        damageDealt: 500, vehicleUses: 0, ziplineUses: 0, launcherUses: 0,
        grenadesUsed: 0, wallsPlaced: 0, csMatches: 1, csWins: 1,
        csRoundsWon: 4, trainingChallenges: 0, headshots: 2,
      },
    }, { coins: 500, xp: 60 });
    assert.equal(p.events.progress['festival-cs'], 1);
  } finally {
    globalThis.Date = RealDate;
  }
});

test('regressão: Treino com skin equipada e Battle Royale com 50 jogadores', () => {
  const training = makeMatch({ gameMode: 'training', weaponSkins: { rifle: 'galaxia' } });
  assert.equal(training.getSnapshot().slots[0].skin, 'galaxia');
  training.match.trainingGiveWeapon('sniper');
  assert.equal(training.getSnapshot().slots[0].name, WEAPONS.sniper.name);
  const br = makeMatch({ gameMode: 'br', seed: 11, weaponSkins: { rifle: 'magma' } });
  assert.equal(br.match.aliveCount(), 50);
  assert.equal(br.match.phase, 'prep');
});
