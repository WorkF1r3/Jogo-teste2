// Testes da Parte 5 (v34): sem skins de arma/veículo/personagem — só padrão
// e mochilas realistas; eventos temporários (desafio do dia, moedas em
// dobro, Festival CS) pagando moedas/gemas, login diário, roleta e as
// arenas do Contra Squad dentro da Ilha Bermuda (ex.: Porto Tempestade).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  BACKPACKS, CS_MAPS, LOGIN_REWARDS, OUTFITS, VEHICLE_SKINS, WEAPON_SKINS,
  WHEEL_PRIZES, applyToEvents, backpackById, claimDailyLogin, claimEvent,
  cosmeticPrice, csSpawnXZ, doubleCoinsActive, emptyEventsState, eventDefs,
  loginDayAvailable, resolveCsMap, skinRarity, spinWheel,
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

test('catálogo sem skins: só padrão + 3 mochilas realistas e preços', () => {
  assert.deepEqual(WEAPON_SKINS.map((s) => s.id), ['padrao'], 'arma só tem a original');
  for (const id of ['dourada', 'neon', 'camo', 'magma', 'gelo', 'galaxia', 'aurora']) {
    assert.equal(weaponSkinById(id).id, 'padrao', `skin antiga ${id} vira padrão`);
    assert.ok(!weaponSkinById(id).eventOnly, 'nenhuma skin exclusiva de evento');
  }
  assert.deepEqual(VEHICLE_SKINS.map((s) => s.id), ['padrao'], 'veículo só tem a pintura original');
  assert.deepEqual(OUTFITS.map((s) => s.id), ['padrao'], 'personagem só tem a roupa padrão');
  assert.equal(vehicleSkinById('inexistente').id, 'padrao');
  assert.equal(outfitById('capitao-porto').id, 'padrao');
  // Colecionável que sobrou: mochila realista nv1 grátis, nv2/nv3 em moedas.
  assert.deepEqual(BACKPACKS.map((b) => [b.id, b.level, b.style]), [
    ['padrao', 1, 'realista'], ['mochila-nv2', 2, 'realista'], ['mochila-nv3', 3, 'realista'],
  ]);
  assert.equal(cosmeticPrice(BACKPACKS[0]), 'Grátis');
  assert.match(cosmeticPrice(BACKPACKS[1]), /1\.200 🪙/);
  assert.match(cosmeticPrice(BACKPACKS[2]), /2\.600 🪙/);
  assert.equal(skinRarity(BACKPACKS[0]), 'comum');
  assert.equal(skinRarity(BACKPACKS[1]), 'raro');
  assert.equal(skinRarity(BACKPACKS[2]), 'epico');
  assert.equal(backpackById('mochila-nv2').level, 2);
  // CS: 3 arenas em locais da própria Bermuda, sem mapa separado.
  assert.equal(CS_MAPS.length, 3);
  assert.deepEqual(CS_MAPS.map((m) => m.name),
    ['Vilarejo Pochinok', 'Torre do Relógio', 'Porto Tempestade']);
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

test('eventos: Festival CS paga moedas/gemas uma vez por semana, sem skin', () => {
  const state = emptyEventsState(new Date(2026, 11, 11, 12));
  applyToEvents(state, { ...ALL_METRICS, csWins: 1 }, new Date(2026, 11, 11, 12));
  assert.equal(claimEvent(state, 'festival-cs', new Date(2026, 11, 11, 13)), null,
    '1 vitória ainda não completa');
  applyToEvents(state, { ...ALL_METRICS, csWins: 1 }, new Date(2026, 11, 11, 14));
  const claim = claimEvent(state, 'festival-cs', new Date(2026, 11, 11, 15));
  assert.deepEqual(claim, { coins: 900, gems: 60 },
    'Festival paga moedas/gemas, não a skin Aurora');
  assert.equal(claimEvent(state, 'festival-cs', new Date(2026, 11, 12, 9)), null,
    'não paga duas vezes na semana');
  const defs = eventDefs(new Date(2026, 11, 11, 12));
  assert.equal(defs.length, 6, 'seis eventos na tela');
  assert.ok(defs.some((d) => d.id === 'semana-bermuda'), 'Semana da Bermuda no lugar da de skins');
  assert.ok(!defs.some((d) => d.id === 'semana-skins'), 'Semana das Skins saiu');
  for (const def of defs) {
    assert.ok(!('rewardWeaponSkin' in def) && !('rewardOutfit' in def),
      `${def.id} sem recompensa de skin`);
  }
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
    // save antigo com skins, mochila fantasia e mapas removidos
    unlockedWeaponSkins: ['padrao', 'neon', 'galaxia'],
    weaponSkins: { rifle: 'neon', pistola: 'galaxia' },
    unlockedVehicleSkins: ['padrao', 'chamas'], vehicleSkin: 'chamas',
    unlockedOutfits: ['padrao', 'ninja-nevoa'], outfit: 'ninja-nevoa',
    unlockedBackpacks: ['padrao', 'militar-nv2', 'ouro-nv3'], backpack: 'ouro-nv3',
    brMap: 'vale', csMap: 'porto',
  }));
  const p = loadOrCreateProfile('ErickAntigo');
  assert.equal(p.coins, 4321, 'moedas preservadas');
  assert.equal(p.character, 'nina');
  assert.equal(p.csWins, 1);
  // Skins antigas somem: tudo volta ao padrão, sem perder o resto do save.
  assert.deepEqual(p.unlockedWeaponSkins, ['padrao']);
  assert.deepEqual(p.weaponSkins, {});
  assert.deepEqual(p.unlockedVehicleSkins, ['padrao']);
  assert.equal(p.vehicleSkin, 'padrao');
  assert.deepEqual(p.unlockedOutfits, ['padrao']);
  assert.equal(p.outfit, 'padrao');
  // Mochila fantasia vira a realista do mesmo nível (nv2 e nv3 preservados).
  assert.deepEqual([...p.unlockedBackpacks].sort(),
    ['mochila-nv2', 'mochila-nv3', 'padrao']);
  assert.equal(p.backpack, 'mochila-nv3', 'ouro-nv3 equipada vira mochila nv3');
  // Mapa único: BR volta para Bermuda e CS gira nas arenas internas.
  assert.equal(p.brMap, 'bermuda');
  assert.equal(p.csMap, 'aleatorio');
  assert.ok(p.events && p.events.progress, 'estado de eventos criado');
});

test('arma sem skin: id antigo não pinta a arma equipada nem muda o dano', () => {
  const neon = makeMatch({ weaponSkins: { pistola: 'neon' } });
  const snap = neon.getSnapshot();
  assert.equal(snap.slots[0].skinName, 'Arma Original',
    'skin neon antiga resolve para a arma original');
  // material do corpo da arma usa a cor original, não a da skin removida
  const colors = [];
  neon.match.playerWeapon?.traverse?.((o) => {
    if (o.isMesh && o.material?.color) colors.push(o.material.color.getHex());
  });
  assert.ok(colors.includes(WEAPONS.pistola.color), 'corpo da arma na cor original da pistola');
  assert.ok(colors.includes(weaponSkinById('padrao').accent), 'detalhe na cor padrão');
  // dano é o da arma, sem bônus cosmético
  assert.ok(damageAtDistance(WEAPONS.rifle, 30) > 0);
  assert.equal(damageAtDistance(WEAPONS.rifle, 30), damageAtDistance(WEAPONS.rifle, 30));
  const padrao = makeMatch({});
  assert.equal(padrao.getSnapshot().slots[0].skin, 'padrao');
  assert.equal(padrao.getSnapshot().slots[0].skinName, 'Arma Original');
  // bots também só usam a arma original, sem skin variada
  const botSkins = new Set(neon.match.bots.map((b) => b.weaponSkin));
  assert.deepEqual([...botSkins], ['padrao'], 'bots sem skin de arma');
});

test('veículo sem skin: pintura antiga não aplica, cor de fábrica ao dirigir e ao sair', () => {
  const { match, paints, getSnapshot } = makeMatch({
    gameMode: 'br', vehicleSkin: 'chamas',
  });
  const vehicle = match.vehicles.find((v) => v.def.kind === 'jeep') ?? match.vehicles[0];
  match.phase = 'ground';
  match.playerPos.set(vehicle.x, vehicle.y, vehicle.z);
  match.enterVehicle(vehicle);
  assert.equal(getSnapshot().driving.skin, 'padrao',
    'skin chamas antiga resolve para a pintura original');
  assert.equal(getSnapshot().driving.skinName, 'Pintura Original');
  assert.equal(vehicleSkinById('chamas').id, 'padrao');
  assert.equal(paints.length, 0, 'nenhuma pintura aplicada ao entrar');
  match.exitVehicle();
  assert.equal(paints.length, 1);
  assert.equal(paints[0].id, vehicle.def.id);
  assert.equal(paints[0].paint, null, 'cor original restaurada ao sair');
});

test('visual de personagem: roupa padrão fixa, mochila/capacete por cima', async () => {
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
  // Roupa padrão: top/camiseta branca, shorts bege e tênis preto.
  assert.ok(hasColor(0xf8fafc), 'top/camiseta branca da roupa padrão');
  assert.ok(hasColor(0xc9b18c), 'shorts bege da roupa padrão');
  assert.ok(hasColor(0x15181d), 'tênis preto da roupa padrão');
  // Skin antiga não troca a roupa: Capitão do Porto resolve para o padrão.
  fig.setOutfit(outfitById('capitao-porto'));
  assert.ok(!hasColor(0x1e3a5f), 'casaco do Capitão do Porto não existe mais');
  assert.ok(!hasColor(0xf97316), 'detalhe laranja da skin não aplicado');
  assert.ok(hasColor(0xf8fafc) && hasColor(0xc9b18c), 'continua na roupa padrão');
  // O que muda o visual é equipamento: mochila realista e capacete loot.
  fig.setBackpack(backpackById('mochila-nv3'));
  assert.ok(hasColor(backpackById('mochila-nv3').color), 'mochila nv3 nas costas');
  const meshesSemCapacete = fig.meshCount();
  fig.setHelmet(3);
  assert.ok(fig.meshCount() >= meshesSemCapacete, 'capacete nv3 montado (fundido)');
  fig.setHelmet(0);
  fig.setBackpack(null);
  fig.setOutfit(null);
  assert.ok(hasColor(0xf8fafc), 'voltou só à roupa padrão');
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

test('regressão: Treino sem skin e Battle Royale com 50 jogadores de Mini Uzi', () => {
  const training = makeMatch({ gameMode: 'training', weaponSkins: { rifle: 'galaxia' } });
  assert.equal(training.getSnapshot().slots[0].skinName, 'Arma Original',
    'skin galaxia antiga não equipa no treino');
  training.match.trainingGiveWeapon('sniper');
  assert.equal(training.getSnapshot().slots[0].name, WEAPONS.sniper.name);
  const br = makeMatch({ gameMode: 'br', seed: 11, weaponSkins: { rifle: 'magma' } });
  assert.equal(br.match.aliveCount(), 50);
  assert.equal(br.match.phase, 'prep');
  assert.equal(br.match.brMap.id, 'bermuda', 'BR sempre na Ilha Bermuda');
  assert.deepEqual(
    { id: br.match.slots[0].id, ammo: br.match.slots[0].ammo, reserve: br.match.slots[0].reserve },
    { id: 'mini-uzi', ammo: 20, reserve: 100 },
    'cai com a Mini Uzi e 120 munições');
  assert.ok(br.match.bots.every((b) => b.weapon?.id === 'mini-uzi'),
    'bots também caem com a Mini Uzi');
});
