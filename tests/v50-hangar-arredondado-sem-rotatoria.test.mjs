// v50: hangares em arco contínuo arredondado, aviões detalhados e
// rotatórias removidas (cruzamento de asfalto contínuo, curvas suaves).
// Pedido do Erick: rotatória não parecia asfalto; hangar parecia monte
// de telhado espaçado; caça estilo F-22 e aviões bugados/pouco redondos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  getBridgeDeckHeightAt, getRoadJunctions, getRoadRoundabouts, getRoadSurfaceHeight,
} from '../src/map/terrain.ts';
import { generateWorldBlueprint, sampleSupportHeight } from '../src/map/worldData.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('v50 nenhuma rotatória: cruzamentos contínuos nivelados, centro livre', () => {
  assert.equal(getRoadRoundabouts().length, 0);
  const junctions = getRoadJunctions().filter((j) => j.degree >= 3);
  assert.ok(junctions.length >= 20, `${junctions.length} cruzamentos`);
  const bp = generateWorldBlueprint();
  assert.ok(!bp.colliders.cylinders.some((c) => c.tag?.startsWith('rotatoria')),
    'sem colisão de ilha/placa de rotatória');
  let maxJump = 0;
  for (const j of junctions) {
    // atravessa o centro em 4 direções: apoio = asfalto, sem degrau
    for (const [dx, dz] of [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]]) {
      let prev = null;
      for (let d = -j.radius; d <= j.radius; d += 0.5) {
        const x = j.x + dx * d; const z = j.z + dz * d;
        const roadSurf = getRoadSurfaceHeight(x, z) ?? -Infinity;
        const surf = Math.max(roadSurf, getBridgeDeckHeightAt(x, z) ?? -Infinity);
        assert.ok(Number.isFinite(surf), `${j.id} sem asfalto no centro`);
        const sup = sampleSupportHeight(x, surf + 0.2, z, bp.colliders, 1.45);
        assert.ok(Math.abs(sup.y - surf) <= 0.12, `${j.id}: apoio ${sup.y} vs asfalto ${surf}`);
        if (prev !== null) maxJump = Math.max(maxJump, Math.abs(roadSurf - prev));
        prev = roadSurf;
      }
    }
  }
  assert.ok(maxJump <= 0.05, `curva suave, maior salto ${maxJump.toFixed(3)}m/0,5m`);
  const builder = read('src/map/builders/terrainBuilder.ts');
  assert.match(builder, /Cruzamentos de asfalto contínuo \(v50 sem rotatória; v51 formato/);
  assert.match(builder, /addCrosswalk/, 'faixa de pedestre mantida');
  assert.doesNotMatch(builder, /ilha central: meio-fio/);
  assert.doesNotMatch(builder, /placa central azul/);
  assert.doesNotMatch(read('src/main.ts'), /ilha central/);
});

test('v50 hangar: casca em arco contínua, nervuras, claraboia, porta, luz', () => {
  const src = read('src/map/builders/airportBuilder.ts');
  for (const token of [
    'casca em arco CONTÍNUA', 'CylinderGeometry(hw, hw, h.d + 1.8, 36, 1, true',
    'shellInnerMat', 'absarc', 'nervuras estruturais acompanhando o arco',
    'TorusGeometry(hw - 0.55', 'claraboias translúcidas', 'porta corrediça aberta',
    'luz interna: fileiras de luminárias', 'corrugação vertical',
    'calha e descidas de água', 'andaime',
  ]) assert.ok(src.includes(token), token);
  // nada das 9 placas espaçadas do telhado antigo
  assert.doesNotMatch(src, /telhado em arco segmentado/);
  assert.doesNotMatch(src, /const segs = 9/);
});

test('v50 aviões detalhados: fuselagem torneada, asa extrudada, trem com roda', () => {
  const src = read('src/map/builders/airportBuilder.ts');
  for (const token of [
    'function latheBody', 'function flatWing', 'function verticalFin', 'function wheel',
    'LatheGeometry', 'ExtrudeGeometry', 'TorusGeometry(r * 0.72',
    'canopy em bolha com moldura', 'bocal do motor: anel, pétalas',
    'trem principal com amortecedor', 'nacelle torneada', 'fan + spinner',
    'bogies laterais', 'carenagem da roda', 'navLight',
  ]) assert.ok(src.includes(token), token);
  assert.ok((src.match(/latheBody\(/g) ?? []).length >= 4, 'caça/cargueiro/hélice/nacelle torneados');
  assert.ok((src.match(/flatWing\(/g) ?? []).length >= 6, 'asas extrudadas');
  assert.ok((src.match(/wheel\(/g) ?? []).length >= 6, 'rodas de verdade');
});

test('v50 identidade: vc58, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="68"/);
  assert.match(manifest, /63\.0-personagem-movimento-combate/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /63\.0\.0-personagem-movimento-combate/);
});
