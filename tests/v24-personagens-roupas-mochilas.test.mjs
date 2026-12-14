// v24: Erick — tirar todos os personagens quadrados, botar os
// humanos novos (feminina/masculino) em todos, roupas completas,
// skins e mochilas/bolsas personalizadas. FPS mantido.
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

test('feminina e masculino: roupa completa em cada skin, draw calls baixos', async () => {
  for (const gender of ['f', 'm']) {
    const tpl = await template(gender);
    for (const outfit of OUTFITS) {
      const fig = createHumanFigure(tpl, gender, {
        outfit: outfit.id === 'padrao' ? null : outfit,
        backpack: backpackById('padrao'),
      });
      fig.pose(0.4, 1, 1);
      fig.pose(0.6, 0, 0, true); // nado sem quebrar
      const meshes = fig.meshCount();
      assert.ok(meshes <= 17, `${gender}/${outfit.id}: ${meshes} meshes (FPS)`);
      const bonesWithGarment = new Set();
      fig.group.traverse((o) => {
        if (o.userData.garment) bonesWithGarment.add(o.parent?.name);
      });
      for (const bone of ['chest', 'hips', 'thighL', 'thighR', 'footL', 'footR']) {
        assert.ok(bonesWithGarment.has(bone), `${gender}/${outfit.id}: roupa em ${bone}`);
      }
      const box = new THREE.Box3().setFromObject(fig.group);
      assert.ok(box.max.y > 1.7 && box.max.y < 2.25, `${gender}/${outfit.id} altura ${box.max.y.toFixed(2)}`);
    }
    // bot LOD ainda mais leve
    const bot = createHumanFigure(tpl, gender, {
      outfit: outfitById('ninja-nevoa'), backpack: backpackById('militar-nv2'), lod: true,
    });
    assert.ok(bot.meshCount() <= 16, `bot ${gender}: ${bot.meshCount()} meshes`);
    const zombie = createHumanFigure(tpl, gender, {
      outfit: outfitById('ninja-nevoa'), zombieKind: 'chefao', lod: true,
    });
    zombie.pose(0.5, 1);
    assert.ok(zombie.meshCount() <= 16, 'zumbi humano leve');
  }
});

test('mochilas personalizadas nível 1/2/3 equipam e persistem', async () => {
  assert.ok(BACKPACKS.length >= 8, 'vários estilos de mochila');
  assert.deepEqual([...new Set(BACKPACKS.map((b) => b.level))].sort(), [1, 2, 3]);
  const tpl = await template('f');
  for (const bp of BACKPACKS) {
    const fig = createHumanFigure(tpl, 'f', { backpack: bp });
    assert.ok(fig.meshCount() <= 17, `${bp.id} leve`);
    fig.setBackpack(backpackById('ouro-nv3'));
    fig.setOutfit(outfitById('guerreiro-ilha')); // capa + mochila juntos
    assert.ok(fig.meshCount() <= 17, 'troca de mochila/roupa sem explodir meshes');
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
  p.unlockedBackpacks.push('galaxia-nv3');
  p.backpack = 'galaxia-nv3';
  saveProfile(p);
  const again = loadOrCreateProfile('ErickTeste');
  assert.equal(again.backpack, 'galaxia-nv3', 'mochila persiste');
  assert.ok(again.unlockedBackpacks.includes('galaxia-nv3'));
  // gerenciador baixar/apagar conhece mochilas
  const catalog = skinPackCatalog().filter((i) => i.kind === 'backpack');
  assert.equal(catalog.length, BACKPACKS.length);
  const main = read('src/main.ts');
  assert.match(main, /MOCHILAS PERSONALIZADAS/);
  assert.match(main, /data-profile-backpack/);
  assert.match(main, /setBackpackById/);
  // online leva roupa + mochila do amigo
  assert.match(read('src/onlineLogic.ts'), /backpack/);
  assert.match(read('src/match.ts'), /entity\.backpack/);
});
