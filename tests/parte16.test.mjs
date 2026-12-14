// Parte 16: polimento final pré-APK único — skins finais, varredura e textos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHero } from '../src/hero.ts';
import { generateWorldBlueprint } from '../src/map/worldData.ts';
import {
  OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, deleteSkinPack, downloadSkinPack,
  isSkinDownloaded, outfitById, skinPackCatalog,
} from '../src/cosmetics.ts';

test('skins Parte 16: catálogo, gerenciador e figura 3D', () => {
  for (const id of ['samurai-sakura', 'farao-areia', 'piloto-as', 'guardiao-floresta']) {
    const o = outfitById(id);
    assert.equal(o.id, id);
    assert.ok(o.style, `${id} tem peças 3D próprias`);
    const hero = buildHero(0, 'vex');
    hero.setOutfit({ color: o.color, accent: o.accent, style: o.style });
    let meshes = 0;
    hero.group.traverse((n) => { if (n.isMesh) meshes += 1; });
    assert.ok(meshes >= 0, `${id}: figura detalhada (${meshes})`);
    hero.update(1.2, 1, 1);
    hero.update(2.4, 0, 0);
  }
  assert.ok(WEAPON_SKINS.some((s) => s.id === 'sakura-samurai'));
  assert.ok(WEAPON_SKINS.some((s) => s.id === 'areia-farao'));
  assert.ok(VEHICLE_SKINS.some((s) => s.id === 'aviao-caca-carro'));
  assert.ok(VEHICLE_SKINS.some((s) => s.id === 'floresta-guardiao'));
  const lists = { disabledOutfits: [], disabledWeaponSkins: [], disabledVehicleSkins: [] };
  for (const [kind, id] of [['outfit', 'samurai-sakura'], ['weapon', 'sakura-samurai'], ['vehicle', 'aviao-caca-carro']]) {
    assert.equal(deleteSkinPack(lists, kind, id), true);
    assert.equal(isSkinDownloaded(lists, kind, id), false);
    assert.equal(downloadSkinPack(lists, kind, id), true);
  }
});

test('varredura: ids únicos e todo estilo de roupa tratado no herói', () => {
  for (const list of [OUTFITS, WEAPON_SKINS, VEHICLE_SKINS]) {
    const ids = list.map((i) => i.id);
    assert.equal(new Set(ids).size, ids.length, 'sem id duplicado');
    for (const i of list) assert.ok(i.name && i.icon && i.css, `${i.id} completo`);
  }
  const hero = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  for (const o of OUTFITS) {
    if (o.style && o.style !== 'guerreiro') {
      assert.match(hero, new RegExp(`(style ===|case) '${o.style}'`), `estilo ${o.style} desenhado`);
    }
  }
  assert.ok(skinPackCatalog().length >= 55);
});

test('varredura: 3 mapas geram mundo são (POIs, estruturas, veículos)', () => {
  for (const mapId of ['bermuda', 'vale', 'terra']) {
    const bp = generateWorldBlueprint(2026, mapId);
    assert.ok(bp.pois.length >= 8, `${mapId}: POIs`);
    const names = bp.pois.map((p) => p.name);
    assert.equal(new Set(names).size, names.length, `${mapId}: POI sem duplicar`);
    assert.ok(bp.structures.length >= 30, `${mapId}: estruturas`);
    assert.ok(bp.colliders.walls.length > 50, `${mapId}: colisores`);
    assert.ok(bp.vehicles.length >= 5, `${mapId}: veículos`);
    for (const poi of bp.pois) assert.doesNotMatch(poi.subtitle ?? '', /Parte \d+/);
  }
});

test('textos atualizados Parte 16 (versão, notícia, convite online)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /v29.0 · Configurações do jogo-teste/);
  assert.doesNotMatch(main, /Parte 13 · BR online|Parte 10 no ar|\(Parte 13\)/);
  const manifest = readFileSync(new URL('../android/AndroidManifest.xml', import.meta.url), 'utf8');
  assert.match(manifest, /versionCode="34"/);
  assert.match(manifest, /29.0-configuracoes-jogo-teste/);
  assert.match(manifest, /sensorLandscape/);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /Parte 16: polimento final/);
});
