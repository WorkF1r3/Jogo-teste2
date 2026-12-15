// Parte 16 (realidade v34): polimento final — sem skins, só Bermuda,
// varredura e textos v34.0/versionCode 40.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHero } from '../src/hero.ts';
import { generateWorldBlueprint } from '../src/map/worldData.ts';
import {
  BACKPACKS, OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, backpackById, deleteSkinPack,
  downloadSkinPack, isSkinDownloaded, outfitById, skinPackCatalog, vehicleSkinById,
  weaponSkinById,
} from '../src/cosmetics.ts';
import { BR_MAPS, brMapById, resolveBrMap } from '../src/modesLogic.ts';

test('sem skins v34: catálogo, gerenciador só mochilas e figura 3D', () => {
  for (const id of ['samurai-sakura', 'farao-areia', 'piloto-as', 'guardiao-floresta']) {
    assert.equal(outfitById(id).id, 'padrao', `${id} removida -> roupa padrão`);
    const hero = buildHero(0, 'vex');
    hero.setOutfitById(id);
    hero.setBackpackById('mochila-nv3');
    hero.setHelmet(3);
    hero.update(1.2, 1, 1);
    hero.update(2.4, 0, 0);
  }
  for (const id of ['sakura-samurai', 'areia-farao']) {
    assert.equal(weaponSkinById(id).id, 'padrao', `${id} removida -> arma original`);
  }
  for (const id of ['aviao-caca-carro', 'floresta-guardiao']) {
    assert.equal(vehicleSkinById(id).id, 'padrao', `${id} removida -> pintura original`);
  }
  const lists = {
    disabledOutfits: [], disabledWeaponSkins: [], disabledVehicleSkins: [], disabledBackpacks: [],
  };
  for (const id of ['mochila-nv2', 'mochila-nv3']) {
    assert.equal(deleteSkinPack(lists, 'backpack', id), true, `apagar ${id}`);
    assert.equal(isSkinDownloaded(lists, 'backpack', id), false);
    assert.equal(downloadSkinPack(lists, 'backpack', id), true, `baixar ${id} de novo`);
    assert.equal(backpackById(id).style, 'realista');
  }
  assert.equal(deleteSkinPack(lists, 'backpack', 'padrao'), false, 'nv1 padrão nunca apaga');
});

test('varredura v34: ids únicos, sem skin e roupa padrão/capacete/mochila no herói', () => {
  for (const list of [OUTFITS, WEAPON_SKINS, VEHICLE_SKINS, BACKPACKS]) {
    const ids = list.map((i) => i.id);
    assert.equal(new Set(ids).size, ids.length, 'sem id duplicado');
    for (const i of list) assert.ok(i.name && i.icon && i.css, `${i.id} completo`);
  }
  assert.deepEqual(OUTFITS.map((i) => i.id), ['padrao'], 'personagem sem skin');
  assert.deepEqual(WEAPON_SKINS.map((i) => i.id), ['padrao'], 'arma sem skin');
  assert.deepEqual(VEHICLE_SKINS.map((i) => i.id), ['padrao'], 'veículo sem skin');
  assert.deepEqual(BACKPACKS.map((b) => [b.id, b.level, b.style]),
    [['padrao', 1, 'realista'], ['mochila-nv2', 2, 'realista'], ['mochila-nv3', 3, 'realista']],
    'só 3 mochilas realistas, sem fantasia/capa');
  const hero = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  assert.match(hero, /outfitPieces/, 'roupa padrão desenhada');
  assert.match(hero, /helmetPieces/, 'capacete loot nv1/2/3 desenhado');
  assert.match(hero, /backpackPieces/, 'mochila realista desenhada');
  assert.doesNotMatch(hero, /capePieces/, 'sem capa');
  const catalog = skinPackCatalog();
  assert.equal(catalog.length, 3, 'gerenciador só tem as 3 mochilas');
  assert.ok(catalog.every((i) => i.kind === 'backpack'), 'nenhuma skin no gerenciador');
});

test('varredura v34: só Ilha Bermuda gera mundo são (POIs, estruturas, veículos)', () => {
  assert.deepEqual(BR_MAPS.map((m) => m.id), ['bermuda'], 'BR_MAPS só Bermuda');
  const bermuda = generateWorldBlueprint(2026, 'bermuda');
  for (const pedido of ['bermuda', 'vale', 'terra', 'aurora', 'hack']) {
    assert.equal(brMapById(pedido).id, 'bermuda', `${pedido} -> Bermuda`);
    assert.equal(resolveBrMap(pedido, () => 0.5).id, 'bermuda', 'resolve sempre Bermuda');
    const bp = generateWorldBlueprint(2026, pedido);
    assert.deepEqual(bp.pois.map((p) => p.name), bermuda.pois.map((p) => p.name),
      `${pedido} gera os POIs da Bermuda`);
    assert.ok(bp.pois.length >= 8, 'Bermuda: POIs');
    const names = bp.pois.map((p) => p.name);
    assert.equal(new Set(names).size, names.length, 'POI sem duplicar');
    assert.ok(!names.includes('Usina da Lava') && !names.includes('Estádio Aurora'),
      'locais dos mapas removidos não existem');
    assert.ok(bp.structures.length >= 30, 'Bermuda: estruturas');
    assert.ok(bp.colliders.walls.length > 50, 'Bermuda: colisores');
    assert.ok(bp.vehicles.length >= 5, 'Bermuda: veículos');
    for (const poi of bp.pois) assert.doesNotMatch(poi.subtitle ?? '', /Parte \d+/);
  }
});

test('textos v34 (versão, notícia, convite online)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
  assert.doesNotMatch(main, /Parte 13 · BR online|Parte 10 no ar|\(Parte 13\)/);
  const manifest = readFileSync(new URL('../android/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /versionCode="56"/);
  assert.match(manifest, /51.0-asfalto-controles-marcador-rota/);
  assert.match(manifest, /sensorLandscape/);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /Parte 16: polimento final/);
});
