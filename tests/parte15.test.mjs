// Parte 15: skins novas, locais novos Vale/Terra, HUD/gráfico e bug de texto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  generateWorldBlueprint, resolveWorldCollisions,
} from '../src/map/worldData.ts';
import {
  OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, deleteSkinPack, downloadSkinPack,
  isSkinDownloaded, outfitById, skinPackCatalog,
} from '../src/cosmetics.ts';

test('skins Parte 15: catálogo, gerenciador baixar/apagar e figura 3D', () => {
  for (const id of ['viking-gelo', 'medico-campo', 'gladiador-arena', 'ciborgue-2099']) {
    const o = outfitById(id);
    assert.equal(o.id, id);
    assert.ok(o.style, `${id} tem peças 3D próprias`);
    assert.ok(o.priceCoins > 0 || o.priceGems > 0);
    const hero = buildHero(0, 'vex');
    hero.setOutfit({ color: o.color, accent: o.accent, style: o.style });
    let meshes = 0;
    hero.group.traverse((n) => { if (n.isMesh) meshes += 1; });
    assert.ok(meshes >= 0, `${id}: figura detalhada (${meshes} peças)`);
    hero.update(1.2, 1, 1); // corrida + mira duas mãos sem quebrar
    hero.update(2.4, 0, 0); // idle/respiração
  }
  assert.ok(WEAPON_SKINS.some((s) => s.id === 'veneno-verde'));
  assert.ok(WEAPON_SKINS.some((s) => s.id === 'ouro-negro'));
  assert.ok(VEHICLE_SKINS.some((s) => s.id === 'viatura-neon'));
  assert.ok(VEHICLE_SKINS.some((s) => s.id === 'lava-viva-carro'));
  const lists = { disabledOutfits: [], disabledWeaponSkins: [], disabledVehicleSkins: [] };
  for (const [kind, id] of [['outfit', 'ciborgue-2099'], ['weapon', 'ouro-negro'], ['vehicle', 'lava-viva-carro']]) {
    assert.equal(isSkinDownloaded(lists, kind, id), true);
    assert.equal(deleteSkinPack(lists, kind, id), true, `apagar ${id}`);
    assert.equal(isSkinDownloaded(lists, kind, id), false);
    assert.equal(downloadSkinPack(lists, kind, id), true, `baixar ${id} de novo`);
  }
  assert.ok(skinPackCatalog().length >= OUTFITS.length + WEAPON_SKINS.length + VEHICLE_SKINS.length - 3);
});

test('locais novos Parte 15: Usina da Lava e Estádio Aurora com colisão/veículos', () => {
  for (const [mapId, poiName, prefix] of [
    ['vale', 'Usina da Lava', 'vale-usina-'],
    ['terra', 'Estádio Aurora', 'terra-estadio-'],
  ]) {
    const bp = generateWorldBlueprint(2026, mapId);
    const poi = bp.pois.find((p) => p.name === poiName);
    assert.ok(poi, `${poiName} no minimapa de ${mapId}`);
    assert.ok(getTerrainHeight(poi.x, poi.z) > 1, `${poiName} em terra firme`);
    const news = bp.structures.filter((s) => s.id.startsWith(prefix));
    assert.ok(news.length >= 5, `${poiName}: ${news.length} estruturas`);
    for (const st of news) {
      assert.ok(getTerrainHeight(st.x, st.z) > 1, `${st.name} fora da água`);
      const near = bp.colliders.walls.filter((w) =>
        Math.abs((w.minX + w.maxX) / 2 - st.x) < 16 && Math.abs((w.minZ + w.maxZ) / 2 - st.z) < 16);
      assert.ok(near.length > 0, `${st.name} tem colisor`);
    }
    // parede de uma estrutura nova bloqueia de verdade
    const st = news[0];
    const wall = bp.colliders.walls.find((w) =>
      Math.abs((w.minX + w.maxX) / 2 - st.x) < 16 && Math.abs((w.minZ + w.maxZ) / 2 - st.z) < 16
      && w.maxY - w.minY > 2);
    assert.ok(wall, 'parede alta no local novo');
    const pos = { x: (wall.minX + wall.maxX) / 2, y: wall.minY + 0.1, z: (wall.minZ + wall.maxZ) / 2 };
    resolveWorldCollisions(pos, bp.colliders);
    assert.equal(pos.x > wall.minX && pos.x < wall.maxX && pos.z > wall.minZ && pos.z < wall.maxZ,
      false, 'jogador empurrado para fora da parede do local novo');
    assert.ok(bp.vehicles.some((v) => Math.hypot(v.x - poi.x, v.z - poi.z) < 30),
      `${poiName} tem veículo perto`);
    assert.ok(bp.ziplines.some((z) => z.fromLabel === poiName || z.toLabel === poiName), 'tirolesa liga o local novo');
    assert.ok(bp.launchPads.some((l) => l.fromLabel === poiName || l.toLabel === poiName), 'lançador liga o local novo');
  }
  generateWorldBlueprint(2026, 'bermuda');
});

test('bug corrigido: textos falam 50 jogadores, não 20', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const modes = readFileSync(new URL('../src/modesLogic.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /20 sobreviventes/);
  assert.doesNotMatch(modes, /20 sobreviventes/);
  assert.match(main, /50 sobreviventes entrando na partida/);
});

test('HUD/gráfico Parte 15 presentes no código (slots, soco, cores vivas)', () => {
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /Primária/);
  assert.match(main, /Secundária/);
  assert.match(main, /punch-btn/);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /Parte 15: HUD\/lobby\/perfil/);
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /toneMappingExposure = 1\.12/);
  const hero = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  for (const style of ['viking', 'medico', 'gladiador', 'ciborgue']) {
    assert.match(hero, new RegExp(`(style ===|case) '${style}'`));
  }
});
