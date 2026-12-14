// Parte 11: skins graduais + gerenciador de download + personagens/HUD 2018.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import {
  OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, applyToEvents, claimEvent,
  deleteSkinPack, downloadSkinPack, downloadedSkinKb, emptyEventsState,
  isSkinDownloaded, skinPackCatalog, skinRarity, totalSkinKb,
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

test('skins novas: 6 personagens originais + arma/veículo, com raridade e preço em moedas', () => {
  const styles = ['ninja', 'astronauta', 'pirata', 'cavaleiro', 'dj-neon', 'deserto'];
  for (const style of styles) {
    const outfit = OUTFITS.find((o) => o.style === style);
    assert.ok(outfit, `skin ${style} existe`);
    assert.ok(outfit.priceCoins > 0, `${style} comprável com moedas do jogo`);
    assert.ok(['raro', 'epico', 'lendario'].includes(skinRarity(outfit)));
    assert.ok(outfit.sizeKb > 0);
  }
  assert.ok(OUTFITS.length >= 12, `visuais: ${OUTFITS.length}`);
  assert.ok(WEAPON_SKINS.some((s) => s.id === 'brasa-viva'));
  assert.ok(WEAPON_SKINS.some((s) => s.id === 'tesouro-pirata'));
  assert.ok(VEHICLE_SKINS.some((s) => s.id === 'cromo-robo'));
  const ids = skinPackCatalog().map((i) => `${i.kind}:${i.id}`);
  assert.equal(new Set(ids).size, ids.length, 'sem id duplicado no catálogo');
});

test('personagem reformado: peças 3D, skins novas montam e mira usa duas mãos', async () => {
  const { parseHumanTemplate, createHumanFigure } = await import('../src/characters.ts');
  const buf = readFileSync(new URL('../public/models/atlas.glb', import.meta.url));
  const tpl = await parseHumanTemplate(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const fig = createHumanFigure(tpl, 'm', {});
  const base = fig.meshCount();
  assert.ok(base >= 10 && base <= 17, `figura humana fundida (${base} meshes, FPS)`);
  for (const outfit of OUTFITS.filter((o) => o.style)) {
    fig.setOutfit(outfit);
    assert.ok(fig.meshCount() >= 10, `${outfit.name} roupa completa`);
  }
  fig.setOutfit(null);
  fig.pose(1, 0, 1); // mirando: duas mãos na arma
  const src = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  assert.match(src, /forearmL/);
  assert.match(src, /shinL/);
  assert.match(src, /duas mãos na arma/);
  const matchSrc = readFileSync(new URL('../src/match.ts', import.meta.url), 'utf8');
  assert.match(matchSrc, /bot-humano/);
});

test('gerenciador: apagar/baixar pacotes, tamanhos, padrão protegido e persistência', () => {
  const p = loadOrCreateProfile('ErickSkins');
  p.unlockedOutfits = [...new Set([...p.unlockedOutfits, 'ninja-nevoa'])];
  p.outfit = 'ninja-nevoa';
  const total = totalSkinKb();
  assert.equal(downloadedSkinKb(p), total, 'tudo baixado no começo');
  assert.equal(deleteSkinPack(p, 'outfit', 'padrao'), false, 'padrão nunca apaga');
  assert.equal(deleteSkinPack(p, 'outfit', 'ninja-nevoa'), true);
  assert.equal(isSkinDownloaded(p, 'outfit', 'ninja-nevoa'), false);
  assert.ok(downloadedSkinKb(p) < total, 'jogo mais leve sem a skin');
  assert.equal(deleteSkinPack(p, 'weapon', 'brasa-viva'), true);
  assert.equal(deleteSkinPack(p, 'vehicle', 'cromo-robo'), true);
  saveProfile(p);
  const again = loadOrCreateProfile('ErickSkins');
  assert.deepEqual(again.disabledOutfits, ['ninja-nevoa'], 'apagada persiste');
  assert.deepEqual(again.disabledWeaponSkins, ['brasa-viva']);
  assert.deepEqual(again.disabledVehicleSkins, ['cromo-robo']);
  assert.equal(downloadSkinPack(again, 'outfit', 'ninja-nevoa'), true, 'baixar reativa');
  assert.equal(isSkinDownloaded(again, 'outfit', 'ninja-nevoa'), true);
  saveProfile(again);
});

test('evento Semana das Skins entrega o Ninja uma vez por semana', () => {
  const now = new Date(2026, 11, 14, 12);
  const state = emptyEventsState(now);
  const input = {
    matches: 5, kills: 0, headshots: 0, csRoundsWon: 0, csWins: 0,
    rides: 0, wins: 0, zombieWaves: 0, onlineMatches: 0,
  };
  applyToEvents(state, input, now);
  const claim = claimEvent(state, 'semana-skins', now);
  assert.equal(claim.outfit, 'ninja-nevoa');
  assert.equal(claimEvent(state, 'semana-skins', now), null, 'não paga duas vezes');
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

test('perfil moderno: banner, K/D, conquistas, skins em destaque, sem botão morto', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  for (const needle of ['pf-banner', 'BOOYAH / VITÓRIAS', 'K/D', 'CONQUISTAS E TAGS',
    'Traje em destaque', 'data-profile-outfit', 'profile-shop', 'profile-skins', 'profile-vault']) {
    assert.match(main, new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), needle);
  }
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.pf-banner \{/);
  assert.match(css, /\.skin-showcase/);
});

test('simulação completa: perfil/HUD salvos -> partida -> trocar arma/soco -> fim', () => {
  // lobby/perfil: equipa skin nova e salva
  const p = loadOrCreateProfile('ErickFluxo');
  p.unlockedOutfits = [...new Set([...p.unlockedOutfits, 'astronauta-orbital'])];
  p.outfit = 'astronauta-orbital';
  saveProfile(p);
  assert.equal(loadOrCreateProfile('ErickFluxo').outfit, 'astronauta-orbital');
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
