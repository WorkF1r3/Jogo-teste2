// v46: lançador sobe/aponta/lança, corrida automática por toque e
// seletor de armas no formato do print (partida + editor), com a
// silhueta/nome/munição mudando ao pegar ou trocar de arma.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { LAUNCH_PADS } from '../src/map/worldData.ts';
import { REMOTE_ACTIONS, sanitizeInput } from '../src/onlineLogic.ts';
import { DEFAULT_SETTINGS } from '../src/store.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

const HOST = {
  id: 'host', name: 'Erick', character: 'vex', jacket: 0, outfit: 'padrao',
  backpack: 'padrao', clanTag: '', team: 'ally', weaponSkins: {},
};
const G1 = {
  id: 'gamigoum1', name: 'AmigoUm', character: 'nina', jacket: 1,
  outfit: 'padrao', backpack: 'padrao', clanTag: '', team: 'ally', weaponSkins: {},
};

function makeMatch({ online = false, role = 'host', selfId = 'host', seed = 46 } = {}) {
  const settings = { ...DEFAULT_SETTINGS, aimAssist: 70 };
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0, 'vex'),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: () => {},
    onEvent: () => {},
    onEnd: () => {},
    sfx: () => {},
  }, {
    nickname: role === 'host' ? 'Erick' : 'AmigoUm', mode: online ? 'squad' : 'solo',
    seed, gameMode: 'br', character: 'vex',
    ...(online ? { online: { role, selfId, humans: [HOST, G1] } } : {}),
  });
  return match;
}

function run(match, seconds, dt = 1 / 30) {
  for (let i = 0; i < Math.round(seconds / dt); i++) match.update(dt, match.time);
}

function land(match) {
  run(match, 26);
  match.jumpFromPlane();
  run(match, 3);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 60 * 30 && match.phase !== 'ground'; i++) {
    match.update(1 / 30, match.time);
  }
  assert.equal(match.phase, 'ground');
  for (const bot of match.bots) {
    if (bot.human) continue;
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

test('v46 lançador: sobe, trajetória muda com a câmera, cancelar desce e lançar voa', () => {
  const match = makeMatch({ seed: 461 });
  land(match);
  const pad = LAUNCH_PADS[0];
  teleport(match, pad.x, pad.z);
  assert.equal(match.contextAction()?.kind, 'launcher');
  match.interact();
  assert.equal(match.isLauncherAiming, true, 'subiu e está apontando');
  assert.equal(match.stats.launcherUses, 0, 'não lançou ao subir');
  assert.ok(Math.abs(match.playerPos.x - pad.x) < 0.01);
  assert.ok(Math.abs(match.playerPos.y - (pad.y + 1.18)) < 0.01, 'em cima da plataforma');
  assert.equal(match.contextAction()?.kind, 'launcherLaunch');
  assert.match(match.contextAction().label, /LANÇAR/);
  const snap = match.snapshot();
  assert.ok(snap.launcherAim, 'snapshot traz estado de mira p/ HUD');
  assert.ok(snap.launcherAim.distance > 40, `pouso previsto a ${snap.launcherAim.distance}m`);
  assert.ok(match['launcherAimLine'], 'linha de trajetória visível');
  assert.ok(match['launcherAimMarker'], 'anel do pouso visível');

  match.yaw = -Math.PI / 2; // leste
  match.pitch = -0.35; // olhando p/ cima: ângulo maior
  const eastHigh = match.launcherAimInfo();
  assert.ok(eastHigh.landing.x > pad.x + 40, 'trajetória aponta p/ leste');
  assert.ok(eastHigh.velocity.x > 20 && eastHigh.velocity.y > 20);
  match.yaw = 0; // norte (-Z)
  match.pitch = 0.45; // olhando p/ baixo: ângulo menor
  const northLow = match.launcherAimInfo();
  assert.ok(northLow.landing.z < pad.z - 25, 'girar a câmera muda o pouso');
  assert.ok(northLow.angleDeg < eastHigh.angleDeg, 'pitch muda o ângulo');

  match.queueJump();
  assert.equal(match.isLauncherAiming, true, 'pular não lança sem querer');
  assert.equal(match.stats.launcherUses, 0);
  match.cancelLauncherAim();
  assert.equal(match.isLauncherAiming, false);
  assert.equal(match['launcherAimLine'], null, 'trajetória some ao cancelar');
  assert.ok(Math.hypot(match.playerPos.x - pad.x, match.playerPos.z - pad.z) > 2.5,
    'desceu ao lado do lançador');
  assert.equal(match.stats.launcherUses, 0);

  teleport(match, pad.x, pad.z);
  match.interact();
  match.yaw = -Math.PI / 2;
  match.pitch = -0.08;
  const hp = match.hp;
  match.interact();
  assert.equal(match.stats.launcherUses, 1, 'só conta ao apertar LANÇAR');
  run(match, 1.2);
  assert.ok(match.playerPos.x > pad.x + 25, 'voou na direção escolhida');
  assert.ok(match.playerPos.y > pad.y + 8, 'ganhou altura');
  for (let i = 0; i < 30 * 25 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  run(match, 2);
  assert.equal(match.hp, hp, 'pouso seguro, sem dano de queda');
});

test('v46 corrida automática: toque liga, toque/puxar/atirar/agachar desliga', () => {
  const match = makeMatch({ seed: 462 });
  land(match);
  teleport(match, 40, 80);
  match.yaw = 0; // frente = -Z
  match.setMove(0, 0);
  const z0 = match.playerPos.z;
  match.toggleAutoSprint();
  assert.equal(match.isAutoSprinting, true);
  assert.equal(match.snapshot().autoSprint, true, 'HUD recebe estado ligado');
  run(match, 2);
  assert.ok(match.playerPos.z < z0 - 8, `correu sozinho (${(z0 - match.playerPos.z).toFixed(1)}m)`);
  match.toggleAutoSprint();
  assert.equal(match.isAutoSprinting, false, 'toque de novo desliga');

  match.toggleAutoSprint();
  match.setMove(0, -1);
  assert.equal(match.isAutoSprinting, false, 'puxar joystick p/ trás para');
  match.setMove(0, 0);

  match.toggleAutoSprint();
  match.setFiring(true);
  assert.equal(match.isAutoSprinting, false, 'atirar cancela');
  match.setFiring(false);

  match.toggleAutoSprint();
  match.toggleCrouch();
  assert.equal(match.isAutoSprinting, false, 'agachar cancela');
  assert.equal(match.snapshot().stance, 'crouch');
  match.toggleAutoSprint();
  assert.equal(match.isAutoSprinting, true, 'toque correndo levanta e liga');
  assert.equal(match.snapshot().stance, 'stand');
  match.toggleAutoSprint();
});

test('v46 pegar arma: slot, ativa, nome e munição mudam; toque troca', () => {
  const match = makeMatch({ seed: 463 });
  land(match);
  teleport(match, 40, 80);
  assert.equal(match.snapshot().slots[0].id, 'mini-uzi');
  assert.equal(match.snapshot().slots[0].name, 'Mini Uzi');
  assert.equal(match.snapshot().activeSlot, 0);

  const putWeaponAtPlayer = (id) => {
    for (const item of match.loot) item.taken = true;
    const item = match.loot[0];
    item.taken = false;
    item.kind = 'weapon';
    item.weapon = id;
    item.airdrop = false;
    item.pos.copy(match.playerPos);
    item.group.visible = true;
  };

  putWeaponAtPlayer('xm8');
  match.pickup();
  let snap = match.snapshot();
  assert.equal(snap.slots[0].id, 'mini-uzi', 'Mini Uzi continua no slot 1');
  assert.equal(snap.slots[1].id, 'xm8', 'XM8 pegou o slot livre');
  assert.equal(snap.slots[1].name, 'XM8');
  assert.equal(snap.slots[1].ammo, 30);
  assert.equal(snap.slots[1].reserve, 60);
  assert.equal(snap.activeSlot, 1, 'arma pega vira a ativa (silhueta de cima muda)');

  match.switchWeapon(0);
  snap = match.snapshot();
  assert.equal(snap.activeSlot, 0, 'toque no slot troca p/ Mini Uzi');
  assert.equal(snap.slots[snap.activeSlot].name, 'Mini Uzi');

  putWeaponAtPlayer('pistola');
  match.pickup();
  snap = match.snapshot();
  assert.equal(snap.slots[0].id, 'pistola', 'slots cheios: substitui a ativa');
  assert.equal(snap.slots[0].name, 'Pistola P9');
  assert.equal(snap.slots[0].ammo, 12);
  assert.equal(snap.slots[0].reserve, 24);
  assert.equal(snap.slots[1].id, 'xm8', 'outro slot não muda');
  assert.equal(snap.activeSlot, 0);

  match.switchWeapon(2);
  assert.equal(match.snapshot().activeSlot, 2, 'slot ∞/corpo a corpo selecionável');
  match.switchWeapon(1);
  assert.equal(match.snapshot().slots[match.snapshot().activeSlot].id, 'xm8');
});

test('v46 online: protocolo, convidado pega arma, lançador e corrida automática', () => {
  assert.ok(REMOTE_ACTIONS.includes('launcher-cancel'));
  assert.equal(sanitizeInput({ autoSprint: true }).autoSprint, true);
  assert.equal(sanitizeInput({ autoSprint: 'sim' }).autoSprint, false);

  const host = makeMatch({ online: true, seed: 464 });
  land(host);
  run(host, 25);
  const g1 = host.humanBot(G1.id);
  assert.equal(g1.state, 'ground');

  // pegar arma: host valida, snapshot leva id/nome via slots e ativa
  for (const item of host.loot) item.taken = true;
  const loot = host.loot[0];
  loot.taken = false;
  loot.kind = 'weapon';
  loot.weapon = 'xm8';
  loot.airdrop = false;
  g1.pos.set(40, Math.max(getTerrainHeight(40, 80), 0.15), 80);
  loot.pos.copy(g1.pos);
  let seq = 1;
  const send = (over = {}) => host.applyRemoteInput(G1.id, {
    seq: seq++, moveX: 0, moveY: 0, yaw: 0, pitch: 0.22, firing: false,
    sprint: false, scoped: false, revive: false, repair: false,
    aimAssist: 70, actions: [], ...over,
  });
  send({ actions: ['pickup'] });
  assert.equal(g1.human.slots[1]?.id, 'xm8');
  assert.equal(g1.human.activeSlot, 1);
  const guest = makeMatch({ online: true, role: 'guest', selfId: G1.id, seed: 464 });
  guest.applyNetSnapshot(host.netSnapshotFor(G1.id, []));
  const guestSnap = guest.snapshot();
  assert.equal(guestSnap.slots[1].id, 'xm8', 'espelho do convidado vê a XM8 no slot');
  assert.equal(guestSnap.slots[1].name, 'XM8');
  assert.equal(guestSnap.activeSlot, 1, 'silhueta ativa do convidado muda');

  // lançador do convidado: sobe/aponta, depois lança
  const pad = LAUNCH_PADS[0];
  g1.pos.set(pad.x, pad.y, pad.z);
  send({ actions: ['interact'] });
  assert.equal(g1.human.launcherAimPadId, pad.id, 'convidado em cima apontando');
  assert.ok(Math.abs(g1.pos.y - (pad.y + 1.18)) < 0.01);
  assert.equal(g1.human.launchVel, null, 'não voou ao encostar');
  let net = host.netSnapshotFor(G1.id, []);
  assert.equal(net.self.launcherAim, true);
  assert.equal(net.self.launcherPadId, pad.id);
  send({ yaw: -Math.PI / 2, pitch: -0.08, actions: ['interact'] });
  assert.equal(g1.human.launcherAimPadId, null);
  assert.ok(g1.human.launchVel?.x > 20, 'host lança p/ leste na mira do convidado');
  run(host, 8);
  assert.ok(g1.pos.x > pad.x + 35, 'convidado voou na direção escolhida');

  // corrida automática do convidado no host
  for (let i = 0; i < 30 * 25 && g1.human.launchVel; i++) host.update(1 / 30, host.time);
  g1.state = 'ground';
  g1.pos.set(40, Math.max(getTerrainHeight(40, 80), 0.15), 80);
  const gz = g1.pos.z;
  send({ autoSprint: true, moveY: 0, yaw: 0 });
  run(host, 2);
  assert.ok(g1.pos.z < gz - 6, `convidado correu sozinho (${(gz - g1.pos.z).toFixed(1)}m)`);
});

test('v46 seletor no formato do print: partida, editor e toque p/ trocar', () => {
  const main = read('src/main.ts');
  const css = read('src/style.css');
  // partida: munição grande dividida, nome/AUTO, silhueta ativa, barra, 3 slots
  assert.match(main, /data-testid="ammo-mag"/);
  assert.match(main, /data-testid="ammo-reserve"/);
  assert.match(main, /data-testid="ammo-bar-fill"/);
  assert.match(main, /weaponSilhouette\(melee \? 'melee' : active\?\.id \?\? null\)/);
  assert.match(main, /weaponSilhouette\(slot\.id\)/);
  assert.match(main, /class="slot-reserve">\$\{slot\.reserve\}/);
  assert.match(main, /class="slot-reserve">∞/);
  assert.doesNotMatch(main, /weaponSilhouette\('melee'\)\}<span class="slot-reserve">∞/,
    'slot corpo a corpo é só ∞, como no print');
  for (const i of [0, 1, 2]) {
    assert.match(main, new RegExp(`bindPress\\('slot-${i}', \\(\\) => match\\.switchWeapon\\(${i}\\)\\)`));
  }
  assert.match(main, /aria-label.*Toque para trocar/);
  // editor: mesmo seletor (20/100, rifle, 80, pistola 50, ∞), arrastável inteiro
  assert.match(main, /data-testid="hud-weapons-deco"/);
  assert.match(main, /<i>20<\/i><small>\/100<\/small>/);
  assert.match(main, /weaponSilhouette\('rifle'\)/);
  assert.match(main, /weaponSilhouette\('pistola'\)/);
  assert.match(main, /<b>80<\/b>/);
  assert.match(main, /<b>50<\/b>/);
  assert.match(main, /weapons-stage-btn/);
  assert.doesNotMatch(main, /weapons-deco"><b>20\/100<\/b><span>🔫/);
  // visual: translúcido azul-acinzentado, cantos cortados, silhueta inclinada,
  // reserva embaixo à esquerda, barra fina; silhueta ativa NUNCA some em tela baixa
  assert.match(css, /\.weapon-stack \{ right: 0; top: 6\.2vh; width: min\(31vw, 400px\)/);
  assert.match(css, /clip-path: polygon\(0 0, 100% 0, 100% calc\(100% - 7px\)/);
  assert.match(css, /\.weapon-slot\.stacked \.weapon-silhouette \{[^}]*rotate\(-17deg\)/);
  assert.match(css, /\.weapon-slot\.stacked \.slot-reserve \{ position: absolute; left: 7px; bottom: 9px;/);
  assert.match(css, /\.weapon-selector-bar \{ position: absolute; left: 8px; right: 8px; bottom: 4px;/);
  assert.match(css, /\.hud-stage-btn\.weapons-stage-btn \{ width: 29%; height: 24%;/);
  assert.doesNotMatch(css, /\.weapon-stack \.ammo-weapon \{ display: none; \}/);
  assert.match(css, /\.weapon-stack \.ammo-weapon \{ display: flex; min-width: 62px; \}/);
  // HUD lançador/corrida
  assert.match(main, /launcher-aim-chip/);
  assert.match(main, /launcher-cancel-btn/);
  assert.match(main, /match\.toggleAutoSprint\(\)/);
  assert.match(main, /aria-pressed/);
});

test('identidade v46: versionCode 51, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /versionCode="51"/);
  assert.match(manifest, /46\.0-lancador-corrida-seletor-armas/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /screenOrientation="sensorLandscape"/);
  assert.match(read('package.json'), /46\.0\.0-lancador-corrida-seletor-armas/);
  assert.match(read('src/main.ts'), /v46\.0 · Lançador, Corrida Auto e Seletor de Armas/);
});
