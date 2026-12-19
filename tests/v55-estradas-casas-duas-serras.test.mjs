// v55: volta ao jogo antigo; estradas curvas, casas rente ao chão,
// Vila Duas Serras entre montanhas, sem GitHub nesta versão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROAD_SEGMENTS, ROAD_NODES, getRoadCenterline, roadPointAt, getRoadSurfaceHeight,
  getTerrainHeight, getRoadJunctions, PARK_CENTER,
} from '../src/map/terrain.ts';
import { STRUCTURES, POIS, generateWorldBlueprint, sampleSupportHeight } from '../src/map/worldData.ts';
import { planMarkerRoute } from '../src/minimapLogic.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');

test('v55 identidade vc60 instala por cima, landscape', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(m, /android:versionCode="68"/);
  assert.match(m, /android:versionName="63\.0-personagem-movimento-combate"/);
  assert.match(m, /android:screenOrientation="sensorLandscape"/);
  assert.ok(read('src/main.ts').includes('v63.0 · Personagem, Movimento e Combate'));
});

test('v55 toda rua tem linha de centro e diagonal faz curva suave', () => {
  let curved = 0;
  for (const seg of ROAD_SEGMENTS) {
    const pts = getRoadCenterline(seg);
    assert.ok(pts.length >= 2 && seg.curveLength > 0, `${seg.from}->${seg.to}`);
    assert.ok(Math.abs(pts[0].x - seg.x1) < 0.01 && Math.abs(pts.at(-1).x - seg.x2) < 0.01);
    const dx = seg.x2 - seg.x1; const dz = seg.z2 - seg.z1;
    const len = Math.hypot(dx, dz) || 1;
    let dev = 0;
    for (const p of pts) dev = Math.max(dev, Math.abs((p.x - seg.x1) * dz - (p.z - seg.z1) * dx) / len);
    if (dev > 1.5) curved++;
    // tangente não dá tranco entre amostras vizinhas
    let prev = null;
    for (let d = 0; d <= seg.curveLength; d += 4) {
      const c = roadPointAt(seg, d);
      if (prev) assert.ok(c.dirX * prev.dirX + c.dirZ * prev.dirZ > 0.82,
        `${seg.from}->${seg.to} curva seca em ${d}m`);
      prev = c;
    }
  }
  assert.ok(curved >= 6, `só ${curved} trechos curvos`);
});

test('v55 asfalto contínuo centro e bordas, apoio igual ao visual', () => {
  const bp = generateWorldBlueprint();
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    for (let d = 6; d < seg.curveLength - 6; d += 18) {
      const c = roadPointAt(seg, d);
      for (const off of [-seg.halfWidth + 0.4, 0, seg.halfWidth - 0.4]) {
        const x = c.x - c.dirZ * off; const z = c.z + c.dirX * off;
        const surf = getRoadSurfaceHeight(x, z);
        assert.ok(surf !== null, `${seg.from}->${seg.to} canto sem asfalto`);
        const sup = sampleSupportHeight(x, surf + 0.3, z, bp.colliders, 1.45);
        assert.ok(sup.y >= surf - 0.16, // pé nunca debaixo do asfalto
          `${seg.from}->${seg.to} apoio ${sup.y} vs asfalto ${surf}`);
      }
    }
  }
  for (const j of getRoadJunctions().filter((x) => x.degree >= 3)) {
    assert.ok(getRoadSurfaceHeight(j.x, j.z) !== null, `${j.id} cruzamento sem asfalto`);
  }
  const builder = read('src/map/builders/terrainBuilder.ts');
  assert.doesNotMatch(builder, /paintYellowMat|arco amarelo/, 'sem rotatória');
});

test('v55 casas: piso térreo rente ao chão, sem degrau, escada normal', () => {
  const bp = generateWorldBlueprint();
  const houses = STRUCTURES.filter((s) => s.kind.startsWith('house-'));
  assert.ok(houses.length >= 70, `${houses.length} casas`);
  for (const s of houses) {
    let terrainMax = -Infinity;
    for (let lx = -s.width / 2 + 0.4; lx <= s.width / 2 - 0.4; lx += 0.6) {
      for (let lz = -s.depth / 2 + 0.4; lz <= s.depth / 2 - 0.4; lz += 0.6) {
        const c = Math.cos(s.rotY); const sn = Math.sin(s.rotY);
        terrainMax = Math.max(terrainMax,
          getTerrainHeight(s.x + lx * c + lz * sn, s.z - lx * sn + lz * c) - s.baseY);
      }
    }
    assert.ok(terrainMax <= 0.12, `${s.id} terra ${terrainMax.toFixed(2)}m sobre o piso`);
    const ground = sampleSupportHeight(s.x, s.baseY + 0.02, s.z, bp.colliders);
    assert.ok(ground.y >= s.baseY && ground.y <= s.baseY + 0.25,
      `${s.id} térreo ${ground.y - s.baseY}`);
  }
  const src = read('src/map/builders/structuresBuilder.ts');
  assert.ok(src.includes('piso térreo RENTE ao chão'), 'piso só cor, sem degrau');
});

test('v55 Vila Duas Serras: rua cheia de casas entre duas montanhas', () => {
  const poi = POIS.find((p) => p.id === 'bimasakti');
  assert.equal(poi.name, 'Vila Duas Serras');
  const west = STRUCTURES.filter((s) => s.kind.startsWith('house-') && s.x < 42 && s.z > -60 && s.z < 65);
  const east = STRUCTURES.filter((s) => s.kind.startsWith('house-') && s.x > 54 && s.x < 95 && s.z > -60 && s.z < 65);
  assert.ok(west.length >= 5 && east.length >= 5, `oeste ${west.length} leste ${east.length}`);
  assert.ok(getTerrainHeight(-24, -2) > 11, 'montanha oeste');
  assert.ok(getTerrainHeight(120, -2) > 10, 'montanha leste');
  assert.ok(Math.abs(getTerrainHeight(48, -4) - 5.6) < 0.3, 'rua no vale plano');
  assert.ok(getRoadSurfaceHeight(48, 40) !== null, 'asfalto na rua das casas');
});

test('v55 mapa, rota e postes seguem a curva; parque congelado', () => {
  const main = read('src/main.ts');
  assert.ok(main.includes('strokeRoadCurve'), 'minimapa/mapa grande na curva');
  assert.ok(read('src/map/builders/propsBuilder.ts').includes('roadPointAt(seg, len * t)'),
    'postes na curva');
  const route = planMarkerRoute({ x: 48, z: -4 }, { x: 274, z: -24 }, ROAD_NODES, ROAD_SEGMENTS, getTerrainHeight);
  assert.ok(route && route.points.length >= 3 && route.routeM > 200 && route.mostlyRoad, 'rota pelo asfalto');
  assert.ok(PARK_CENTER.x > 400, 'parque no lugar aprovado');
});
