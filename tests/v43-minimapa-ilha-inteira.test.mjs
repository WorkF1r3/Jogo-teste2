// v43: minimapa com imagem de cima pegando a Ilha Bermuda TODA.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BERMUDA_WHOLE_MAP_BOUNDS, MINIMAP_SHOT_RANGE_M,
  fitWholeMap, terrainTopColor, worldToMinimap,
} from '../src/minimapLogic.ts';
import { BR_MAPS } from '../src/modesLogic.ts';
import { BERMUDA_POIS } from '../src/map/worldData.ts';
import { getTerrainHeight, PARK_CENTER } from '../src/map/terrain.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('limites do minimapa são os oficiais da ilha inteira', () => {
  assert.deepEqual(BERMUDA_WHOLE_MAP_BOUNDS, BR_MAPS[0].bounds);
  assert.equal(BERMUDA_WHOLE_MAP_BOUNDS.maxX - BERMUDA_WHOLE_MAP_BOUNDS.minX, 1145);
  assert.equal(BERMUDA_WHOLE_MAP_BOUNDS.maxZ - BERMUDA_WHOLE_MAP_BOUNDS.minZ, 800);
});

test('encaixe pega o mapa todo sem cortar nem deformar', () => {
  const fit = fitWholeMap(BERMUDA_WHOLE_MAP_BOUNDS, 720, 591);
  assert.ok(fit.width <= 720 && fit.height <= 591);
  assert.ok(Math.abs(fit.width / fit.height - 1145 / 800) < 0.01, 'sem deformar');
  const corners = [
    [BERMUDA_WHOLE_MAP_BOUNDS.minX, BERMUDA_WHOLE_MAP_BOUNDS.minZ],
    [BERMUDA_WHOLE_MAP_BOUNDS.maxX, BERMUDA_WHOLE_MAP_BOUNDS.minZ],
    [BERMUDA_WHOLE_MAP_BOUNDS.minX, BERMUDA_WHOLE_MAP_BOUNDS.maxZ],
    [BERMUDA_WHOLE_MAP_BOUNDS.maxX, BERMUDA_WHOLE_MAP_BOUNDS.maxZ],
  ].map(([x, z]) => worldToMinimap(BERMUDA_WHOLE_MAP_BOUNDS, fit, x, z));
  for (const c of corners) {
    assert.ok(c.x >= 0 && c.x <= 720 && c.y >= 0 && c.y <= 591, 'canto dentro do canvas');
  }
  // parque, plataforma e todos os locais caem dentro da imagem
  for (const poi of BERMUDA_POIS) {
    const p = worldToMinimap(BERMUDA_WHOLE_MAP_BOUNDS, fit, poi.x, poi.z);
    assert.ok(p.x > 0 && p.x < 720 && p.y > 0 && p.y < 591, `${poi.name} no minimapa`);
  }
  const park = worldToMinimap(BERMUDA_WHOLE_MAP_BOUNDS, fit, PARK_CENTER.x, PARK_CENTER.z);
  assert.ok(park.x > 600 && park.y > 430, 'parque na ponta leste/sul da imagem');
});

test('cor de cima vem da altura real: mar, areia, grama e pedra', () => {
  assert.equal(terrainTopColor(-10), '#14557f');
  assert.equal(terrainTopColor(0.5), '#d9c08a');
  assert.equal(terrainTopColor(5), '#5d9c4a');
  assert.equal(terrainTopColor(25), '#8a8378');
  // pontos reais do mapa: mar a oeste, terra no Peak
  assert.ok(getTerrainHeight(-420, 72) < 0.15, 'oeste é mar');
  assert.ok(getTerrainHeight(-16, -102) > 1.1, 'Peak é terra');
});

test('código: imagem de cima em cache, zoom local no BR (v44)', () => {
  const main = read('src/main.ts');
  assert.match(main, /BERMUDA_WHOLE_MAP_BOUNDS/);
  assert.match(main, /minimapBaseImage/);
  assert.match(main, /terrainTopColor\(getTerrainHeight\(wx, wz\)\)/);
  assert.match(main, /ROAD_SEGMENTS/);
  assert.match(main, /telhados das construções/);
  assert.match(main, /localMinimapBounds\(s\.player\.x, s\.player\.z, W, H\)/);
  assert.match(main, /width="720" height="591"/);
  assert.match(main, /cone do ângulo de visão/);
  assert.match(main, /tiro inimigo \(até 150m\): bolinha vermelha/);
  assert.equal(MINIMAP_SHOT_RANGE_M, 150);
  assert.match(read('src/style.css'), /aspect-ratio: 1145 \/ 800/);
});

test('mapa grande continua abrindo, marcando e com zoom', () => {
  const main = read('src/main.ts');
  assert.match(main, /data-testid="big-map-canvas"/);
  assert.match(main, /big-map-zoom-in/);
  assert.match(main, /mapMarker = \{ x: Math\.round\(x\), z: Math\.round\(z\) \}/);
  assert.match(main, /Toque para abrir o mapa grande|abrir o mapa grande/);
});

test('identidade v43: versionCode 49, landscape, mesmo package', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
});
