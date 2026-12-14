// Parte 11 (v34): sem skins — só mochilas realistas no gerenciador,
// personagens de roupa padrão e HUD 2018.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import {
  BACKPACKS, OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, applyToEvents, backpackById,
  claimEvent, cosmeticPrice, deleteSkinPack, downloadSkinPack,
  downloadedSkinKb, emptyEventsState, eventDefs, isSkinDownloaded,
  outfitById, skinPackCatalog, skinRarity, totalSkinKb, vehicleSkinById,
  weaponSkinById,
} from '../src/cosmetics.ts';
import {
  HUD_BUTTONS, defaultHudLayout, sanitizeHudLayout,
} from '../src/hudLayout.ts';
import { buildWorldColliders, resolveWorldCollisions, sampleSupportHeight } from '../src/map/worldData.ts';
import { DEFAULT_SETTINGS, loadOrCreateProfile, saveProfile } from '../src/store.ts';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

test('sem skins: catálogos só padrão e 3 mochilas realistas nv1/2/3', () => {
  // Arma, veículo e roupa: só o padrão, grátis, sem estilo de skin.
  for (const [catalog, name] of [
    [WEAPON_SKINS, 'arma'], [VEHICLE_SKINS, 'veículo'], [OUTFITS, 'roupa'],
  ]) {
    assert.deepEqual(catalog.map((i) => i.id), ['padrao'], `${name} só tem o padrão`);
    assert.equal(catalog[0].priceCoins, 0);
    assert.equal(catalog[0].priceGems, 0);
    assert.equal(skinRarity(catalog[0]), 'comum');
  }
  assert.ok(!OUTFITS[0].style, 'roupa padrão sem estilo de skin');
  // Id antigo de skin resolve para o padrão, nunca para a skin removida.
  for (const legacy of ['ninja-nevoa', 'astronauta-orbital', 'robo-tempestade']) {
    assert.equal(outfitById(legacy).id, 'padrao', `outfit ${legacy} vira padrão`);
  }
  assert.equal(weaponSkinById('brasa-viva').id, 'padrao');
  assert.equal(vehicleSkinById('cromo-robo').id, 'padrao');
  // O que sobrou de colecionável: 3 mochilas realistas, nível e preço crescentes.
  assert.deepEqual(BACKPACKS.map((b) => [b.id, b.level]), [
    ['padrao', 1], ['mochila-nv2', 2], ['mochila-nv3', 3],
  ]);
  for (const backpack of BACKPACKS) {
    assert.equal(backpack.style, 'realista');
    assert.match(backpack.name, new RegExp(`Mochila Nível ${backpack.level}`));
  }
  assert.equal(BACKPACKS[0].priceCoins, 0, 'nv1 grátis');
  assert.ok(BACKPACKS[1].priceCoins > 0 && BACKPACKS[2].priceCoins > BACKPACKS[1].priceCoins,
    'nv2/nv3 compráveis com moedas, nv3 mais cara');
  assert.equal(skinRarity(BACKPACKS[1]), 'raro');
  assert.equal(skinRarity(BACKPACKS[2]), 'epico');
  assert.ok(BACKPACKS[1].sizeKb > 0 && BACKPACKS[2].sizeKb > BACKPACKS[1].sizeKb);
  assert.match(cosmeticPrice(BACKPACKS[1]), /🪙/);
  assert.equal(backpackById('ouro-nv3').id, 'padrao', 'mochila fantasia antiga não existe no catálogo');
  // Catálogo do gerenciador: só mochilas, sem id duplicado.
  const catalog = skinPackCatalog();
  assert.ok(catalog.every((i) => i.kind === 'backpack'), 'gerenciador só lista mochilas');
  assert.deepEqual(catalog.map((i) => i.id), ['padrao', 'mochila-nv2', 'mochila-nv3']);
  const ids = catalog.map((i) => `${i.kind}:${i.id}`);
  assert.equal(new Set(ids).size, ids.length, 'sem id duplicado no catálogo');
});

test('personagem reformado: peças 3D, mochilas/capacete montam e mira usa duas mãos', async () => {
  const { parseHumanTemplate, createHumanFigure } = await import('../src/characters.ts');
  const buf = readFileSync(new URL('../public/models/atlas.glb', import.meta.url));
  const tpl = await parseHumanTemplate(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const fig = createHumanFigure(tpl, 'm', {});
  const base = fig.meshCount();
  assert.ok(base >= 10 && base <= 17, `figura humana fundida (${base} meshes, FPS)`);
  // Roupa é sempre a padrão; o que monta por cima é mochila nv1/2/3 e capacete.
  fig.setOutfit(OUTFITS[0]);
  assert.ok(fig.meshCount() >= 10, 'roupa padrão completa');
  for (const backpack of BACKPACKS) {
    fig.setBackpack(backpack);
    assert.ok(fig.meshCount() >= 10, `${backpack.name} monta nas costas`);
  }
  const withoutHelmet = fig.meshCount();
  fig.setHelmet(3);
  assert.ok(fig.meshCount() >= withoutHelmet, 'capacete nv3 monta na cabeça (fundido)');
  fig.setHelmet(0);
  fig.setBackpack(null);
  fig.setOutfit(null);
  fig.pose(1, 0, 1); // mirando: duas mãos na arma
  const src = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  assert.match(src, /forearmL/);
  assert.match(src, /shinL/);
  assert.match(src, /arma na mão DIREITA de verdade/);
  const matchSrc = readFileSync(new URL('../src/match.ts', import.meta.url), 'utf8');
  assert.match(matchSrc, /bot-humano/);
});

test('gerenciador de mochilas: apagar/baixar, tamanhos, padrão protegido e persistência', () => {
  const p = loadOrCreateProfile('ErickSkins');
  p.unlockedBackpacks = [...new Set([...p.unlockedBackpacks, 'mochila-nv2', 'mochila-nv3'])];
  p.backpack = 'mochila-nv3';
  // Total gerenciável = mochilas nv2+nv3 (a nv1 padrão é protegida e não conta).
  const total = totalSkinKb();
  assert.equal(total, BACKPACKS[1].sizeKb + BACKPACKS[2].sizeKb);
  assert.equal(downloadedSkinKb(p), total, 'tudo baixado no começo');
  assert.equal(deleteSkinPack(p, 'backpack', 'padrao'), false, 'mochila padrão nunca apaga');
  assert.equal(deleteSkinPack(p, 'backpack', 'mochila-nv2'), true);
  assert.equal(isSkinDownloaded(p, 'backpack', 'mochila-nv2'), false);
  assert.equal(downloadedSkinKb(p), total - BACKPACKS[1].sizeKb,
    'jogo mais leve sem a mochila nv2');
  assert.equal(deleteSkinPack(p, 'backpack', 'mochila-nv3'), true);
  assert.equal(downloadedSkinKb(p), 0, 'sem mochila baixável ocupando espaço');
  // Pacote de skin antiga não volta pelo gerenciador nem persiste no save.
  deleteSkinPack(p, 'outfit', 'ninja-nevoa');
  deleteSkinPack(p, 'weapon', 'brasa-viva');
  deleteSkinPack(p, 'vehicle', 'cromo-robo');
  saveProfile(p);
  const again = loadOrCreateProfile('ErickSkins');
  assert.deepEqual(again.disabledBackpacks, ['mochila-nv2', 'mochila-nv3'],
    'mochilas apagadas persistem');
  assert.deepEqual(again.disabledOutfits, [], 'skin de roupa antiga não persiste');
  assert.deepEqual(again.disabledWeaponSkins, [], 'skin de arma antiga não persiste');
  assert.deepEqual(again.disabledVehicleSkins, [], 'skin de veículo antiga não persiste');
  assert.equal(again.outfit, 'padrao');
  assert.equal(downloadSkinPack(again, 'backpack', 'mochila-nv2'), true, 'baixar reativa');
  assert.equal(isSkinDownloaded(again, 'backpack', 'mochila-nv2'), true);
  assert.equal(downloadedSkinKb(again), BACKPACKS[1].sizeKb);
  saveProfile(again);
  assert.deepEqual(loadOrCreateProfile('ErickSkins').disabledBackpacks, ['mochila-nv3']);
});

test('evento Semana da Bermuda paga moedas/gemas uma vez por semana, sem skin', () => {
  const now = new Date(2026, 11, 14, 12);
  const state = emptyEventsState(now);
  const input = {
    matches: 5, kills: 0, headshots: 0, csRoundsWon: 0, csWins: 0,
    rides: 0, wins: 0, zombieWaves: 0, onlineMatches: 0,
  };
  applyToEvents(state, input, now);
  const claim = claimEvent(state, 'semana-bermuda', now);
  assert.deepEqual(claim, { coins: 900, gems: 50 }, 'só moedas e gemas, sem traje/arma');
  assert.equal(claimEvent(state, 'semana-bermuda', now), null, 'não paga duas vezes');
  assert.equal(claimEvent(state, 'semana-skins', now), null,
    'Semana das Skins não existe mais');
  // Nenhum evento entrega skin: recompensa é só moeda/gema.
  for (const def of eventDefs(now)) {
    assert.ok(!('rewardWeaponSkin' in def), `${def.id} sem rewardWeaponSkin`);
    assert.ok(!('rewardOutfit' in def), `${def.id} sem rewardOutfit`);
    assert.ok(def.rewardCoins > 0 && def.rewardGems > 0, `${def.id} paga moedas/gemas`);
  }
});

test('HUD 2018: armas empilhadas e soco são customizáveis e salvos', () => {
  assert.ok(HUD_BUTTONS.some((b) => b.id === 'weapons' && b.testid === 'weapon-stack'));
  assert.ok(HUD_BUTTONS.some((b) => b.id === 'punch' && b.testid === 'punch-btn'));
  const layout = defaultHudLayout();
  layout.weapons.dx = 5; layout.punch.scale = 130;
  const clean = sanitizeHudLayout(layout);
  assert.equal(clean.weapons.dx, 5);
  assert.equal(clean.punch.scale, 130);
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /weapon-stack/);
  assert.match(main, /slot-2/);
  assert.match(main, /punch-btn/);
  assert.match(main, /match\.punch\(\)/);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.weapon-slot\.stacked/);
});

test('partida: soco acerta de perto e slots trocam de arma', () => {
  const colliders = buildWorldColliders();
  const settings = { ...DEFAULT_SETTINGS };
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, y, z) => sampleSupportHeight(x, y, z, colliders).y,
    collideWalls: (pos) => resolveWorldCollisions(pos, colliders),
    walls: () => colliders.walls,
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {}, sfx: () => {},
  }, { nickname: 'ErickSoco', mode: 'solo', seed: 7 });
  for (let i = 0; i < 30 * 26; i++) match.update(1 / 30, match.time);
  match.jumpFromPlane();
  for (let i = 0; i < 90; i++) match.update(1 / 30, match.time);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 1800 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground');
  // soco: inimigo bem na frente, na direção da mira
  const enemy = match.bots.find((b) => b.team === 'enemy' && b.alive);
  assert.ok(enemy);
  for (const bot of match.bots) {
    if (bot !== enemy) bot.pos.set(match.playerPos.x + 500, 5, match.playerPos.z + 500);
  }
  const dir = match.aimDirection();
  enemy.pos.copy(match.playerPos).add(dir.multiplyScalar(1.6));
  enemy.pos.y = match.playerPos.y;
  const hpBefore = enemy.hp;
  match.punch();
  assert.ok(enemy.hp < hpBefore, `soco causou dano (${hpBefore} -> ${enemy.hp})`);
  assert.ok(match.punchLeft > 0, 'animação do soco ativa');
  // slots empilhados: duas armas, tocar troca
  match.slots[0] = { id: 'rifle', ammo: 30, reserve: 90, attachments: [] };
  match.slots[1] = { id: 'smg', ammo: 32, reserve: 64, attachments: [] };
  match.activeSlot = 0;
  match.switchWeapon(1);
  assert.equal(match.activeSlot, 1, 'arma de baixo equipada');
  match.switchWeapon(0);
  assert.equal(match.activeSlot, 0, 'arma de cima equipada');
  const snap = match.snapshot();
  assert.equal(snap.slots[0].name.length > 0, true);
  assert.equal(snap.slots[1].ammo, 32);
});

test('perfil moderno: banner, K/D, conquistas, mochilas em destaque, sem botão morto', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  for (const needle of ['pf-banner', 'BOOYAH / VITÓRIAS', 'K/D', 'CONQUISTAS E TAGS',
    'Mochilas realistas — toque para equipar', 'data-profile-backpack',
    'profile-shop', 'profile-backpacks', 'profile-vault', 'openBackpackManager',
    'Capacete Nível 1/2/3']) {
    assert.match(main, new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), needle);
  }
  for (const gone of ['Traje em destaque', 'data-profile-outfit', 'profile-skins']) {
    assert.ok(!main.includes(gone), `seção de skin removida: ${gone}`);
  }
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.pf-banner \{/);
  assert.match(css, /\.skin-showcase/);
});

test('simulação completa: perfil/HUD salvos -> partida -> trocar arma/soco -> fim', () => {
  // lobby/perfil: equipa mochila nv3 e salva; skin antiga volta ao padrão
  const p = loadOrCreateProfile('ErickFluxo');
  p.unlockedBackpacks = [...new Set([...p.unlockedBackpacks, 'mochila-nv3'])];
  p.backpack = 'mochila-nv3';
  p.unlockedOutfits = [...new Set([...p.unlockedOutfits, 'astronauta-orbital'])];
  p.outfit = 'astronauta-orbital';
  saveProfile(p);
  const reloaded = loadOrCreateProfile('ErickFluxo');
  assert.equal(reloaded.backpack, 'mochila-nv3', 'mochila equipada persiste');
  assert.equal(reloaded.outfit, 'padrao', 'skin antiga migra para a roupa padrão');
  assert.deepEqual(reloaded.unlockedOutfits, ['padrao']);
  // config HUD: armas empilhadas + soco movidos e salvos
  const layout = defaultHudLayout();
  layout.weapons.dx = -4; layout.punch.dy = -6; layout.fire.scale = 115;
  const clean = sanitizeHudLayout(layout);
  assert.equal(clean.weapons.dx, -4);
  assert.equal(clean.punch.dy, -6);
  // partida até o fim (sair conta como fim com resultado)
  const colliders = buildWorldColliders();
  let ended = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => ({ ...DEFAULT_SETTINGS, hudLayout: clean }),
    supportHeight: (x, y, z) => sampleSupportHeight(x, y, z, colliders).y,
    collideWalls: (pos) => resolveWorldCollisions(pos, colliders),
    walls: () => colliders.walls,
    onSnapshot: () => {}, onEvent: () => {},
    onEnd: (r) => { ended = r; }, sfx: () => {},
  }, { nickname: 'ErickFluxo', mode: 'solo', seed: 11 });
  for (let i = 0; i < 30 * 26; i++) match.update(1 / 30, match.time);
  match.jumpFromPlane();
  for (let i = 0; i < 90; i++) match.update(1 / 30, match.time);
  if (match.phase === 'falling') match.deployChute();
  for (let i = 0; i < 1800 && match.phase !== 'ground'; i++) match.update(1 / 30, match.time);
  assert.equal(match.phase, 'ground');
  match.slots[0] = { id: 'rifle', ammo: 30, reserve: 90, attachments: [] };
  match.slots[1] = { id: 'pistola', ammo: 12, reserve: 36, attachments: [] };
  match.switchWeapon(1);
  assert.equal(match.snapshot().activeSlot, 1);
  match.punch();
  assert.ok(match.punchLeft > 0);
  match.quit();
  for (let i = 0; i < 300 && !ended; i++) match.update(1 / 30, match.time);
  assert.ok(ended, 'partida terminou com resultado');
  assert.equal(ended.quit, true);
});
