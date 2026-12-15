// v44: telhados/estruturas do minimapa e do mapa grande amarelo/areia.
// Vermelho no mapa é só tiro inimigo/dano, nunca a base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STRUCTURE_TOP_PALETTE, structureTopColor, terrainTopColor,
} from '../src/minimapLogic.ts';
import { STRUCTURES } from '../src/map/worldData.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
// amarelo/areia: verde perto do vermelho (não é vermelho/laranja)
// e azul bem abaixo (não é cinza/azul)
const isYellowSand = (hex) => {
  const [r, g, b] = rgb(hex);
  return r >= g && g >= b && r - g <= 45 && g - b >= 40;
};

test('paleta de telhado é toda amarelo/areia, sem vermelho', () => {
  for (const c of STRUCTURE_TOP_PALETTE) assert.ok(isYellowSand(c), c);
  assert.ok(isYellowSand(structureTopColor(0xa8432b, 60, 60)), 'estrutura enorme areia clara');
});

test('toda estrutura do mapa vira amarelo/areia na vista de cima', () => {
  assert.ok(STRUCTURES.length > 50);
  for (const st of STRUCTURES) {
    const c = structureTopColor(st.roofColor, st.width, st.depth);
    assert.ok(isYellowSand(c), `${st.id} ${c}`);
  }
  // terreno base também sem vermelho (mar/areia/grama/pedra)
  for (const h of [-10, -3, 0, 0.5, 2, 5, 8, 14, 25]) {
    const [r, g, b] = rgb(terrainTopColor(h));
    assert.ok(!(r > g + 45 && r > b + 45), `terreno ${h} sem vermelho`);
  }
});

test('minimapa e mapa grande usam structureTopColor, sem roofColor cru', () => {
  const main = read('src/main.ts');
  const uses = main.match(/structureTopColor\(st\.roofColor, st\.width, st\.depth\)/g) ?? [];
  assert.equal(uses.length, 2, 'minimapa + mapa grande');
  assert.doesNotMatch(main, /st\.roofColor >>> 0/, 'cor real do telhado fora do mapa');
  assert.match(main, /vermelho só para tiro inimigo\/dano/);
  // vermelho continua só no aviso: bolinha de tiro inimigo
  assert.match(main, /tiro inimigo \(até 150m\): bolinha vermelha/);
});

test('identidade v44: versionCode 49, landscape, mesmo package', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /screenOrientation="sensorLandscape"/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
});

test('minimapa local ~200m acompanha o jogador; mapa todo só no grande', async () => {
  const { localMinimapBounds, MINIMAP_LOCAL_VIEW_M } = await import('../src/minimapLogic.ts');
  assert.equal(MINIMAP_LOCAL_VIEW_M, 200);
  const park = localMinimapBounds(408, 346, 720, 591);
  assert.equal(park.maxX - park.minX, 200);
  assert.ok(Math.abs((park.minX + park.maxX) / 2 - 408) < 0.001, 'centrado no jogador');
  assert.ok(park.maxZ - park.minZ < 200, 'altura proporcional ao canvas');
  const moved = localMinimapBounds(418, 346, 720, 591);
  assert.equal(moved.minX - park.minX, 10, 'acompanha andando');
  const main = read('src/main.ts');
  assert.match(main, /localMinimapBounds\(s\.player\.x, s\.player\.z, W, H\)/);
  assert.match(main, /recorta a região do jogador da imagem em cache da ilha inteira/);
  assert.match(main, /toque para abrir o mapa grande com a ilha inteira/);
});
