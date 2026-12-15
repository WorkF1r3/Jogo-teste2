// Parte 15 (realidade v34): sem skins, só Ilha Bermuda (Peak/Clock Tower),
// HUD/gráfico e bug de texto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  generateWorldBlueprint, resolveWorldCollisions,
} from '../src/map/worldData.ts';
import {
  BACKPACKS, OUTFITS, VEHICLE_SKINS, WEAPON_SKINS, backpackById, deleteSkinPack,
  downloadSkinPack, isSkinDownloaded, outfitById, skinPackCatalog, vehicleSkinById,
  weaponSkinById,
} from '../src/cosmetics.ts';
import { BR_MAPS, resolveBrMap } from '../src/modesLogic.ts';

test('sem skins v34: catálogo, gerenciador só mochilas e figura 3D', () => {
  for (const id of ['viking-gelo', 'medico-campo', 'gladiador-arena', 'ciborgue-2099']) {
    assert.equal(outfitById(id).id, 'padrao', `${id} removida -> roupa padrão`);
    const hero = buildHero(0, 'vex');
    hero.setOutfitById(id); // id antigo não veste skin nenhuma
    hero.setBackpackById('mochila-nv2');
    hero.setHelmet(2);
    hero.update(1.2, 1, 1); // corrida + mira duas mãos sem quebrar
    hero.update(2.4, 0, 0); // idle/respiração
  }
  assert.deepEqual(OUTFITS.map((o) => o.id), ['padrao']);
  assert.deepEqual(WEAPON_SKINS.map((o) => o.id), ['padrao']);
  assert.deepEqual(VEHICLE_SKINS.map((o) => o.id), ['padrao']);
  for (const id of ['veneno-verde', 'ouro-negro']) {
    assert.equal(weaponSkinById(id).id, 'padrao', `${id} removida`);
  }
  for (const id of ['viatura-neon', 'lava-viva-carro']) {
    assert.equal(vehicleSkinById(id).id, 'padrao', `${id} removida`);
  }
  // gerenciador baixar/apagar: só as 3 mochilas realistas
  assert.deepEqual(skinPackCatalog().map((i) => [i.kind, i.id]),
    BACKPACKS.map((b) => ['backpack', b.id]), 'gerenciador só mochilas nv1/2/3');
  const lists = {
    disabledOutfits: [], disabledWeaponSkins: [], disabledVehicleSkins: [], disabledBackpacks: [],
  };
  for (const id of ['mochila-nv2', 'mochila-nv3']) {
    assert.equal(isSkinDownloaded(lists, 'backpack', id), true);
    assert.equal(deleteSkinPack(lists, 'backpack', id), true, `apagar ${id}`);
    assert.equal(isSkinDownloaded(lists, 'backpack', id), false);
    assert.equal(downloadSkinPack(lists, 'backpack', id), true, `baixar ${id} de novo`);
    assert.equal(backpackById(id).style, 'realista', `${id} realista, sem fantasia`);
  }
  assert.equal(deleteSkinPack(lists, 'backpack', 'padrao'), false, 'nv1 padrão nunca apaga');
});

test('só Ilha Bermuda v34: Peak e Clock Tower com colisão/veículos (sem Usina/Estádio)', () => {
  assert.deepEqual(BR_MAPS.map((m) => m.id), ['bermuda'], 'só Ilha Bermuda');
  const bermuda = generateWorldBlueprint(2026, 'bermuda');
  assert.ok(!bermuda.pois.some((p) => p.name === 'Usina da Lava'), 'Usina da Lava não existe mais');
  assert.ok(!bermuda.pois.some((p) => p.name === 'Estádio Aurora'), 'Estádio Aurora não existe mais');
  for (const pedido of ['vale', 'terra', 'aurora']) {
    assert.equal(resolveBrMap(pedido).id, 'bermuda', `${pedido} resolve Bermuda`);
    assert.deepEqual(generateWorldBlueprint(2026, pedido).pois.map((p) => p.name),
      bermuda.pois.map((p) => p.name), `${pedido} gera a Ilha Bermuda`);
  }
  for (const [mapId, poiName, prefix] of [
    ['bermuda', 'Peak', 'peak-'],
    ['bermuda', 'Clock Tower', 'clock-'],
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
    assert.ok(wall, 'parede alta no local da Bermuda');
    const pos = { x: (wall.minX + wall.maxX) / 2, y: wall.minY + 0.1, z: (wall.minZ + wall.maxZ) / 2 };
    resolveWorldCollisions(pos, bp.colliders);
    assert.equal(pos.x > wall.minX && pos.x < wall.maxX && pos.z > wall.minZ && pos.z < wall.maxZ,
      false, 'jogador empurrado para fora da parede do local da Bermuda');
    assert.ok(bp.vehicles.some((v) => Math.hypot(v.x - poi.x, v.z - poi.z) < 30),
      `${poiName} tem veículo perto`);
    assert.ok(bp.ziplines.some((z) => z.fromLabel === poiName || z.toLabel === poiName), 'tirolesa liga o local da Bermuda');
    assert.ok(bp.launchPads.some((l) => l.fromLabel === poiName || l.toLabel === poiName), 'lançador liga o local da Bermuda');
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
  assert.match(main, /Arma principal 1: AR ou SMG/);
  assert.match(main, /Arma principal 2: AR ou SMG/);
  assert.match(main, /Último slot: pistola ou Mini Uzi/);
  assert.match(main, /punch-btn/);
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  assert.match(css, /Parte 15: HUD\/lobby\/perfil/);
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /toneMappingExposure = 1\.12/);
  assert.match(main, /VIVOS/);
  assert.match(main, /ABATES/);
  const hero = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  // v34: sem skin/capa — roupa padrão, capacete loot e mochila realista
  assert.match(hero, /roupa padrão/i);
  assert.match(hero, /outfitPieces/);
  assert.match(hero, /helmetPieces/);
  assert.match(hero, /backpackPieces/);
  assert.doesNotMatch(hero, /capePieces|style === '(viking|medico|gladiador|ciborgue)'/);
});
