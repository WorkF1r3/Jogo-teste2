// Parte 14 (realidade v34): convidado dirige veículo no BR online
// (host autoritativo), SEM skins (só mochilas realistas nv1/2/3),
// personagens/HUD refinados e mapa refinado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { ONLINE_VERSION, hostPeerId } from '../src/onlineLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import {
  generateWorldBlueprint, resolveWorldCollisions, sampleSupportHeight,
} from '../src/map/worldData.ts';
import {
  BACKPACKS, OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, backpackById, deleteSkinPack,
  downloadSkinPack, isSkinDownloaded, outfitById, skinPackCatalog, vehicleSkinById,
  weaponSkinById,
} from '../src/cosmetics.ts';
import { DEFAULT_SETTINGS } from '../src/store.ts';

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
  outfit: 'padrao', backpack: 'mochila-nv2', clanTag: '', team: 'ally', weaponSkins: {},
};

function makeBr({ role = 'host', selfId = 'host', seed = 777, brMap = 'bermuda' } = {}) {
  const bp = generateWorldBlueprint(2026, brMap);
  const settings = { ...DEFAULT_SETTINGS, aimAssist: 70 };
  let snapshot = null;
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
    onEnd: () => {},
    sfx: () => {},
  }, {
    nickname: role === 'host' ? 'Erick' : 'AmigoUm', mode: 'squad', seed,
    gameMode: 'br', brMap, character: 'vex', rankedPoints: null, clanTag: '',
    online: { role, selfId, humans: [HOST, G1] },
  });
  return { match, getSnapshot: () => snapshot, bp };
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
function landAll(match) {
  run(match, 26);
  match.jumpFromPlane();
  for (let i = 0; i < 30 * 60 && match.phase !== 'ground'; i++) {
    match.update(1 / 30, match.time);
    if (match.phase === 'falling') match.deployChute();
  }
  run(match, 25);
}

test('protocolo v14: todos no mesmo APK para dirigir online', () => {
  assert.equal(ONLINE_VERSION, 14);
  assert.equal(hostPeerId('ABC234'), 'ilha-bermuda-v14-abc234-host');
});

test('BR online: convidado entra, dirige, host simula e convidado sai', () => {
  const { match: host } = makeBr({ seed: 41 });
  landAll(host);
  const g1 = host.humanBot(G1.id);
  assert.equal(g1.state, 'ground');
  const veh = host.vehicles.find((v) => v.def.id === 'veh-bima-pickup');
  assert.ok(veh && !veh.occupied && !veh.destroyed);
  g1.pos.set(veh.x + 2, veh.y + 0.2, veh.z);
  // prompt mostra Entrar
  let snap = host.netSnapshotFor(G1.id, []);
  assert.match(String(snap.self.prompt), /Entrar:/);
  host.applyRemoteInput(G1.id, input({ seq: 10, actions: ['interact'] }));
  assert.equal(g1.human.driving, veh, 'convidado entrou no veículo');
  assert.equal(veh.occupied, true);
  // anfitrião não consegue roubar o veículo ocupado
  host.playerPos.set(veh.x + 1, veh.y + 0.2, veh.z);
  assert.match(host.contextAction()?.label ?? '', /passageiro/, 'v59: entra de passageiro, não rouba o volante');
  // acelera: host simula, veículo anda e convidado vai junto
  const x0 = veh.x; const z0 = veh.z;
  host.applyRemoteInput(G1.id, input({ seq: 11, moveY: 1, sprint: true }));
  run(host, 3);
  const moved = Math.hypot(veh.x - x0, veh.z - z0);
  assert.ok(moved > 5, `veículo andou ${moved.toFixed(1)}m com o convidado dirigindo`);
  assert.ok(Math.hypot(g1.pos.x - veh.x, g1.pos.z - veh.z) < 0.5, 'convidado sentado no veículo');
  snap = host.netSnapshotFor(G1.id, []);
  assert.ok(snap.self.driving, 'snapshot pessoal traz o veículo');
  assert.ok(snap.self.driving.speedKmh > 0, 'velocímetro no HUD do convidado');
  assert.match(String(snap.self.prompt), /Sair do/);
  const snapVeh = snap.br.vehicles.find((v) => v.id === veh.def.id);
  assert.equal(snapVeh.occupied, true, 'snapshot marca veículo ocupado');
  // atirar dirigindo não funciona (host bloqueia)
  g1.human.slots[0] = { id: 'rifle', ammo: 30, reserve: 60, attachments: [] };
  host.applyRemoteInput(G1.id, input({ seq: 12, firing: true, actions: ['punch'] }));
  run(host, 0.5);
  assert.equal(g1.human.slots[0].ammo, 30, 'sem tiro no volante');
  // sai do veículo
  host.applyRemoteInput(G1.id, input({ seq: 13, actions: ['interact'] }));
  assert.equal(g1.human.driving, null, 'convidado saiu');
  assert.equal(veh.occupied, false);
  assert.ok(Math.hypot(g1.pos.x - veh.x, g1.pos.z - veh.z) > 1, 'saiu ao lado do veículo');
  generateWorldBlueprint(2026, 'bermuda');
});

test('BR online: espelho do convidado mostra contexto e velocímetro', () => {
  const { match: host } = makeBr({ seed: 42 });
  landAll(host);
  const g1 = host.humanBot(G1.id);
  const veh = host.vehicles.find((v) => v.def.id === 'veh-bima-jeep');
  g1.pos.set(veh.x + 2, veh.y + 0.2, veh.z);
  host.applyRemoteInput(G1.id, input({ seq: 5, actions: ['interact'] }));
  host.applyRemoteInput(G1.id, input({ seq: 6, moveY: 1 }));
  run(host, 2);
  const { match: guest } = makeBr({ role: 'guest', selfId: G1.id, seed: 42 });
  guest.applyNetSnapshot(host.netSnapshotFor(G1.id, []));
  const hud = guest.snapshot();
  assert.ok(hud.driving, 'HUD do convidado em modo direção');
  assert.equal(hud.driving.name, veh.def.name);
  assert.ok(hud.context && hud.context.kind === 'exit', 'botão Sair no HUD');
  assert.match(hud.context.label, /Sair do/);
  generateWorldBlueprint(2026, 'bermuda');
});

test('BR online: convidado que cai sai do veículo (não trava ocupado)', () => {
  const { match: host } = makeBr({ seed: 43 });
  landAll(host);
  const g1 = host.humanBot(G1.id);
  const veh = host.vehicles.find((v) => v.def.kind === 'moto' && !v.occupied);
  g1.pos.set(veh.x + 1.5, veh.y + 0.2, veh.z);
  host.applyRemoteInput(G1.id, input({ seq: 3, actions: ['interact'] }));
  assert.equal(g1.human.driving, veh);
  host.setHumanConnected(G1.id, false);
  assert.equal(g1.human.driving, null);
  assert.equal(veh.occupied, false, 'veículo liberado para outro jogador');
  generateWorldBlueprint(2026, 'bermuda');
});

test('sem skins v34: catálogos só padrão, mochilas realistas e gerenciador', () => {
  // personagem/arma/veículo: só 'padrao', ids antigos caem no padrão
  for (const catalog of [OUTFITS, WEAPON_SKINS, VEHICLE_SKINS]) {
    assert.deepEqual(catalog.map((i) => i.id), ['padrao'], 'catálogo sem skin');
    assert.equal(catalog[0].priceCoins, 0, 'padrão é grátis');
  }
  for (const id of ['bombeiro-ilha', 'mergulhador-abyss', 'cowboy-sertao', 'espiao-sombra']) {
    assert.equal(outfitById(id).id, 'padrao', `${id} removida -> roupa padrão`);
  }
  for (const id of ['trovao-azul', 'rosa-choque']) {
    assert.equal(weaponSkinById(id).id, 'padrao', `${id} removida -> arma original`);
  }
  for (const id of ['taxi-ilha', 'resgate-vermelho']) {
    assert.equal(vehicleSkinById(id).id, 'padrao', `${id} removida -> pintura original`);
  }
  // mochilas: só 3 realistas nível 1/2/3, sem fantasia/capa
  assert.deepEqual(BACKPACKS.map((b) => [b.id, b.level]),
    [['padrao', 1], ['mochila-nv2', 2], ['mochila-nv3', 3]]);
  assert.ok(BACKPACKS.every((b) => b.style === 'realista'), 'mochila realista, sem fantasia');
  assert.equal(backpackById('galaxia-nv3').id, 'padrao', 'mochila fantasia antiga fora do catálogo');
  // gerenciador só conhece mochilas; apagar/baixar nv2/nv3, padrão nunca apaga
  const catalog = skinPackCatalog();
  assert.equal(catalog.length, BACKPACKS.length, 'gerenciador só tem mochilas');
  assert.ok(catalog.every((i) => i.kind === 'backpack'), 'sem skin no gerenciador');
  const lists = {
    disabledOutfits: [], disabledWeaponSkins: [], disabledVehicleSkins: [], disabledBackpacks: [],
  };
  assert.equal(isSkinDownloaded(lists, 'backpack', 'mochila-nv2'), true);
  assert.equal(deleteSkinPack(lists, 'backpack', 'mochila-nv2'), true, 'apagar mochila nv2');
  assert.equal(isSkinDownloaded(lists, 'backpack', 'mochila-nv2'), false);
  assert.equal(downloadSkinPack(lists, 'backpack', 'mochila-nv2'), true, 'baixar de novo');
  assert.equal(deleteSkinPack(lists, 'backpack', 'padrao'), false, 'nv1 padrão nunca apaga');
  // figura: roupa padrão sempre, mochila realista e capacete trocam sem quebrar
  for (const charId of ['nina', 'vex']) {
    const hero = buildHero(0, charId);
    hero.setOutfitById('bombeiro-ilha'); // id antigo: continua roupa padrão
    hero.setBackpackById('mochila-nv3');
    hero.setHelmet(3);
    hero.update(1.2, 1, 1); // corrida + mira duas mãos sem quebrar
    hero.update(2.4, 0, 0, true); // nado sem quebrar
    hero.setHelmet(0);
    hero.setBackpackById('padrao');
    hero.update(3.0, 0, 0);
  }
});

test('mapa refinado: posto de resgate e armazém com colisão e veículos novos', () => {
  const bp = generateWorldBlueprint(2026, 'bermuda');
  const ids = bp.structures.map((s) => s.id);
  assert.ok(ids.includes('farol-resgate'));
  assert.ok(ids.includes('mercado-armazem-n'));
  assert.ok(bp.vehicles.some((v) => v.id === 'veh-farol-pickup'));
  assert.ok(bp.vehicles.some((v) => v.id === 'veh-mercado-moto'));
  // parede do posto de resgate bloqueia (colisor existe na área)
  const st = bp.structures.find((s) => s.id === 'farol-resgate');
  const near = bp.colliders.walls.filter((w) =>
    Math.abs((w.minX + w.maxX) / 2 - st.x) < 14 && Math.abs((w.minZ + w.maxZ) / 2 - st.z) < 14);
  assert.ok(near.length > 0, 'colisores no posto de resgate');
});

test('interface Parte 14 presente (fonte)', () => {
  const match = readFileSync(new URL('../src/match.ts', import.meta.url), 'utf8');
  assert.match(match, /enterHumanVehicle/);
  assert.match(match, /convidado dirige veículo/);
  assert.doesNotMatch(match, /veículo: próxima parte/);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /Parte 14: HUD\/lobby/);
});
