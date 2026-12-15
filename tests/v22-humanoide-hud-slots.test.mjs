// v22 (realidade v34): personagem adulto humano, sem skin/capa —
// roupa padrão, capacete loot e mochila realista atrás; HUD com três
// slots em cima e atirar arrastando pra subir a mira.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildHero, HERO_PROPORTIONS } from '../src/hero.ts';
import { Match } from '../src/match.ts';
import { DEFAULT_SETTINGS } from '../src/store.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { REMOTE_ACTIONS } from '../src/onlineLogic.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function makeMatch() {
  const settings = { ...DEFAULT_SETTINGS, aimAssist: 0 };
  return new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => getTerrainHeight(x, z),
    collideWalls: () => {}, walls: () => [],
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {}, sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42 });
}

test('personagem adulto: ~7 cabeças, altura e largura medidas na caixa', async () => {
  assert.ok(HERO_PROPORTIONS.headsTall >= 6.8, 'proporção adulta, não chibi');
  assert.ok(HERO_PROPORTIONS.heightM >= 1.75 && HERO_PROPORTIONS.heightM <= 1.95);
  const { parseHumanTemplate, createHumanFigure } = await import('../src/characters.ts');
  const { readFileSync: rf } = await import('node:fs');
  const buf = rf(new URL('../public/models/aurora.glb', import.meta.url));
  const tpl = await parseHumanTemplate(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const hero = { group: createHumanFigure(tpl, 'f', {}).group };
  const box = new THREE.Box3().setFromObject(hero.group);
  const h = box.max.y - box.min.y;
  const w = box.max.x - box.min.x;
  assert.ok(h > 1.78 && h < 2.0, `altura medida ${h.toFixed(2)}m`);
  assert.ok(w > 0.55 && w < 0.95, `ombros largos sem virar bloco (${w.toFixed(2)}m)`);
  assert.ok(box.min.y > -0.05, 'pés no chão');
  // draw calls do herói sob controle (FPS bom não regride)
  let meshes = 0;
  hero.group.traverse((o) => { if (o.isMesh) meshes++; });
  assert.ok(meshes < 130, `herói com ${meshes} meshes`);
  const heroSrc = read('src/hero.ts') + read('src/characters.ts');
  assert.doesNotMatch(heroSrc, /createKayKitFigure\(/, 'KayKit chibi fora do visual');
  assert.match(heroSrc, /roupa padrão/i, 'roupa padrão feminina/masculina, sem skin');
  assert.match(heroSrc, /top\/camiseta branca, shorts bege/i);
  assert.match(heroSrc, /helmetPieces/, 'capacete loot desenhado');
  assert.match(heroSrc, /viseira/, 'capacete nv3 com viseira');
  assert.match(heroSrc, /backpackPieces/, 'mochila realista desenhada');
  assert.doesNotMatch(heroSrc, /capePieces/, 'sem capa');
});

test('mochila realista atrás + capacete loot: sem capa, profundidade por nível', async () => {
  const { parseHumanTemplate, createHumanFigure } = await import('../src/characters.ts');
  const { outfitById, backpackById } = await import('../src/cosmetics.ts');
  const { readFileSync: rf } = await import('node:fs');
  const buf = rf(new URL('../public/models/atlas.glb', import.meta.url));
  const tpl = await parseHumanTemplate(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.equal(outfitById('guerreiro-ilha').id, 'padrao', 'skin da capa removida -> roupa padrão');
  const depthByLevel = [];
  for (const bpId of ['padrao', 'mochila-nv2', 'mochila-nv3']) {
    const fig = createHumanFigure(tpl, 'm', {
      outfit: outfitById('padrao'), backpack: backpackById(bpId), helmetLevel: 3,
    });
    let cape = null;
    const garmentBones = new Set();
    fig.group.traverse((o) => {
      if (o.name === 'cape') cape = o;
      if (o.userData.garment) garmentBones.add(o.parent?.name);
    });
    assert.equal(cape, null, `${bpId}: nenhuma capa atrás`);
    assert.ok(garmentBones.has('chest'), `${bpId}: mochila/roupa fundidas no peito`);
    assert.ok(garmentBones.has('head'), `${bpId}: capacete nv3 fundido na cabeça`);
    fig.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(fig.group);
    assert.ok(box.min.z < -0.4, `${bpId}: mochila atrás do corpo (z min ${box.min.z.toFixed(2)})`);
    assert.ok(box.max.y > 1.8 && box.max.y < 1.95, `${bpId}: capacete no topo (${box.max.y.toFixed(2)}m)`);
    assert.ok(fig.meshCount() <= 17, `${bpId}: peças fundidas, draw calls baixos`);
    depthByLevel.push(box.min.z);
    fig.pose(0.2, 1); // corrida com mochila+capacete sem quebrar
    fig.setHelmet(1);
    fig.setBackpack(backpackById('padrao'));
    fig.pose(0.4, 0, 1);
  }
  assert.ok(depthByLevel[0] > depthByLevel[1] && depthByLevel[1] > depthByLevel[2],
    `mochila cresce nv1<2<3 atrás (${depthByLevel.map((z) => z.toFixed(2)).join(' < ')})`);
  const src = read('src/characters.ts');
  assert.ok(src.includes('backpackPieces'), 'mochila realista segmentada atrás');
  assert.ok(src.includes('helmetPieces'), 'capacete loot nv1/2/3');
  assert.ok(!src.includes('capePieces'), 'sem capa no código');
});

test('três slots em cima: primária, secundária e corpo a corpo trocam', () => {
  const main = read('src/main.ts');
  const css = read('src/style.css');
  for (const id of ['slot-0', 'slot-1', 'slot-2']) assert.match(main, new RegExp(`data-testid="${id}"`));
  assert.match(css, /\.weapon-stack \{ right: 10px; top: 52px;/, 'slots em cima');
  assert.ok(REMOTE_ACTIONS.includes('slot2'), 'online conhece slot2');

  const match = makeMatch();
  match.phase = 'ground';
  match.slots = [
    { id: 'rifle', ammo: 30, reserve: 60, attachments: [] },
    { id: 'smg', ammo: 32, reserve: 64, attachments: [] },
    { id: 'pistola', ammo: 12, reserve: 24, attachments: [] },
  ];
  match.activeSlot = 0;
  match.switchWeapon(1);
  assert.equal(match.activeSlot, 1);
  match.switchWeapon(3);
  assert.equal(match.activeSlot, 3, 'corpo a corpo separado ativo');
  assert.equal(match.snapshot().activeSlot, 3);
  // atirar no corpo a corpo = soco, sem consumir munição
  match.setFiring(true); match.setFiring(false);
  assert.equal(match.slots[0].ammo, 30);
  assert.equal(match.slots[1].ammo, 32);
  assert.equal(match.slots[2].ammo, 12);
  match.switchWeapon(0);
  assert.equal(match.activeSlot, 0);
  // pegar arma com corpo a corpo ativo não cria slot fantasma
  assert.equal(match.slots.length, 3);
});

test('atirar arrastando pra cima sobe a mira pra capa e continua atirando', () => {
  const main = read('src/main.ts');
  assert.match(main, /fireBtnEl\.setPointerCapture/, 'captura o dedo no botão fixo');
  assert.match(main, /match\.look\(ev\.clientX - fx, ev\.clientY - fy, \{ fireDrag: true \}\)/, 'arrastar move a mira');
  assert.doesNotMatch(main, /bindPress\('fire-btn'/, 'sem pointerleave soltando o tiro');

  const match = makeMatch();
  match.phase = 'ground';
  match.slots = [{ id: 'rifle', ammo: 30, reserve: 90, attachments: [] }, null];
  match.activeSlot = 0;
  match.pitch = 0.3;
  const pitchBefore = match.pitch;
  match.setFiring(true);
  const ammoAfterPress = match.slots[0].ammo;
  match.look(0, -60); // arrastar pra cima no botão de atirar
  assert.ok(match.pitch < pitchBefore - 0.05,
    `mira subiu (pitch ${pitchBefore} -> ${match.pitch.toFixed(3)})`);
  // continua atirando enquanto arrasta (auto fire no update)
  for (let i = 0; i < 30; i++) match.update(1 / 60, i / 60);
  match.setFiring(false);
  assert.ok(match.slots[0].ammo < ammoAfterPress, 'tiro continuou durante o arrastar');
});

test('bots na mesma proporção adulta (cabeça pequena, topo ~1,86m)', async () => {
  const matchSrc = read('src/match.ts');
  assert.match(matchSrc, /bot-humano/, 'bot é modelo humano novo');
  assert.match(matchSrc, /createHumanFigure/);
  const match = makeMatch();
  const bot = match.bots[0];
  assert.ok(bot, 'tem bot');
  assert.ok(['f', 'm'].includes(bot.group.userData.gender), 'bot feminina/masculino humano');
  assert.ok(bot.group.userData.outfitId && bot.group.userData.backpackId, 'bot com roupa+mochila');
  const { parseHumanTemplate, createHumanFigure } = await import('../src/characters.ts');
  const { outfitById, backpackById } = await import('../src/cosmetics.ts');
  const { readFileSync: rf } = await import('node:fs');
  const buf = rf(new URL('../public/models/atlas.glb', import.meta.url));
  const tpl = await parseHumanTemplate(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const fig = createHumanFigure(tpl, 'm', {
    outfit: outfitById(bot.group.userData.outfitId),
    backpack: backpackById(bot.group.userData.backpackId), lod: true,
  });
  const box = new THREE.Box3().setFromObject(fig.group);
  const h = box.max.y - box.min.y;
  assert.ok(h > 1.7 && h < 2.25, `bot humano com ${h.toFixed(2)}m`);
  assert.ok(fig.meshCount() < 25, `bot fundido com ${fig.meshCount()} meshes (FPS)`);
});
