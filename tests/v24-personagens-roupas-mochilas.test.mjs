// v24 (realidade v34): humanos novos (feminina/masculino) em todos,
// roupa padrão sem skin, capacete loot nv1/2/3 e só 3 mochilas
// realistas. FPS mantido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { parseHumanTemplate, createHumanFigure } from '../src/characters.ts';
import { BACKPACKS, OUTFITS, backpackById, outfitById, skinPackCatalog } from '../src/cosmetics.ts';
import { loadOrCreateProfile, saveProfile } from '../src/store.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
async function template(gender) {
  const buf = readFileSync(new URL(
    `../public/models/${gender === 'f' ? 'aurora' : 'atlas'}.glb`, import.meta.url));
  return parseHumanTemplate(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

test('nenhum personagem quadrado/chibi/procedural visível no código', () => {
  const hero = read('src/hero.ts');
  const match = read('src/match.ts');
  assert.doesNotMatch(hero, /buildProceduralFigure|createKayKitFigure\(/);
  assert.match(hero, /createHumanFigure/);
  assert.match(match, /createHumanFigure/);
  assert.match(match, /bot-humano/);
  // bot/zumbi/online/treino passam pela mesma figura humana
  assert.match(match, /attachBotFigure/);
  assert.match(match, /zombieKind: bot\.zombie/);
  assert.doesNotMatch(match, /buildZombieFigure[\s\S]{0,400}BoxGeometry/);
});

test('feminina e masculino: roupa padrão + capacete/mochila, draw calls baixos', async () => {
  for (const gender of ['f', 'm']) {
    const tpl = await template(gender);
    assert.deepEqual(OUTFITS.map((o) => o.id), ['padrao'], 'sem skin de personagem');
    for (const outfit of OUTFITS) {
      const fig = createHumanFigure(tpl, gender, {
        outfit: outfit.id === 'padrao' ? null : outfit,
        backpack: backpackById('mochila-nv3'), helmetLevel: 3,
      });
      fig.pose(0.4, 1, 1);
      fig.pose(0.6, 0, 0, true); // nado sem quebrar
      const meshes = fig.meshCount();
      assert.ok(meshes <= 17, `${gender}/${outfit.id}: ${meshes} meshes (FPS)`);
      const bonesWithGarment = new Set();
      fig.group.traverse((o) => {
        if (o.userData.garment) bonesWithGarment.add(o.parent?.name);
      });
      for (const bone of ['chest', 'hips', 'thighL', 'thighR', 'footL', 'footR', 'head']) {
        assert.ok(bonesWithGarment.has(bone), `${gender}/${outfit.id}: roupa/capacete em ${bone}`);
      }
      const box = new THREE.Box3().setFromObject(fig.group);
      assert.ok(box.max.y > 1.7 && box.max.y < 2.25, `${gender}/${outfit.id} altura ${box.max.y.toFixed(2)}`);
    }
    // bot LOD ainda mais leve
    const bot = createHumanFigure(tpl, gender, {
      outfit: outfitById('padrao'), backpack: backpackById('mochila-nv2'), helmetLevel: 2, lod: true,
    });
    assert.ok(bot.meshCount() <= 16, `bot ${gender}: ${bot.meshCount()} meshes`);
    const zombie = createHumanFigure(tpl, gender, {
      outfit: outfitById('padrao'), zombieKind: 'chefao', lod: true,
    });
    zombie.pose(0.5, 1);
    assert.ok(zombie.meshCount() <= 16, 'zumbi humano leve');
  }
});

test('mochilas realistas nível 1/2/3 equipam, persistem e migram do save antigo', async () => {
  assert.deepEqual(BACKPACKS.map((b) => [b.id, b.level]),
    [['padrao', 1], ['mochila-nv2', 2], ['mochila-nv3', 3]],
    'só 3 mochilas realistas, sem fantasia/capa');
  assert.ok(BACKPACKS.every((b) => b.style === 'realista'));
  assert.deepEqual([...new Set(BACKPACKS.map((b) => b.level))].sort(), [1, 2, 3]);
  const tpl = await template('f');
  for (const bp of BACKPACKS) {
    const fig = createHumanFigure(tpl, 'f', { backpack: bp, helmetLevel: bp.level });
    assert.ok(fig.meshCount() <= 17, `${bp.id} leve`);
    fig.setBackpack(backpackById('mochila-nv3'));
    fig.setOutfit(outfitById('padrao')); // roupa padrão + mochila, sem capa
    fig.setHelmet(3);
    assert.ok(fig.meshCount() <= 17, 'troca de mochila/capacete sem explodir meshes');
    let cape = null;
    fig.group.traverse((o) => { if (o.name === 'cape') cape = o; });
    assert.equal(cape, null, 'nenhuma capa');
  }
  // perfil: equipar, salvar, recarregar (persistência + migração)
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
  const p = loadOrCreateProfile('ErickTeste');
  assert.equal(p.backpack, 'padrao');
  p.unlockedBackpacks.push('mochila-nv3');
  p.backpack = 'mochila-nv3';
  saveProfile(p);
  const again = loadOrCreateProfile('ErickTeste');
  assert.equal(again.backpack, 'mochila-nv3', 'mochila persiste');
  assert.ok(again.unlockedBackpacks.includes('mochila-nv3'));
  // save antigo com mochila fantasia migra p/ realista do mesmo nível
  again.unlockedBackpacks.push('galaxia-nv3', 'militar-nv2');
  again.backpack = 'galaxia-nv3';
  saveProfile(again);
  const migrated = loadOrCreateProfile('ErickTeste');
  assert.equal(migrated.backpack, 'mochila-nv3', 'galaxia-nv3 antiga vira mochila-nv3');
  assert.ok(migrated.unlockedBackpacks.includes('mochila-nv2'), 'militar-nv2 vira mochila-nv2');
  assert.ok(!migrated.unlockedBackpacks.includes('galaxia-nv3'), 'fantasia fora do save');
  // gerenciador baixar/apagar só conhece as 3 mochilas
  const catalog = skinPackCatalog();
  assert.equal(catalog.length, BACKPACKS.length);
  assert.ok(catalog.every((i) => i.kind === 'backpack'), 'gerenciador sem skin');
  const main = read('src/main.ts');
  assert.match(main, /MOCHILAS REALISTAS/);
  assert.match(main, /MOCHILAS NÍVEL 1 \/ 2 \/ 3/);
  assert.match(main, /openBackpackManager/);
  assert.match(main, /data-profile-backpack/);
  assert.match(main, /setBackpackById/);
  assert.doesNotMatch(main, /openSkinsManager|skins-manager-btn/);
  // online leva roupa padrão + mochila realista do amigo
  assert.match(read('src/onlineLogic.ts'), /backpack/);
  assert.match(read('src/match.ts'), /entity\.backpack/);
});
