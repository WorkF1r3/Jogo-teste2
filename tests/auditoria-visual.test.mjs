// Auditoria 2026-12-14 ("ta tudo ruim lobby, perfil mapa todo bugado")
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=(p)=>readFileSync(new URL(`../${p}`,import.meta.url),'utf8');

test('mapa: Vila do Farol em terra firme, nao submersa', async () => {
  const { generateWorldBlueprint } = await import('../src/map/worldData.ts');
  const { getTerrainHeight, WATER_LEVEL } = await import('../src/map/terrain.ts');
  for (const map of ['bermuda','vale','terra','aurora']) {
    const bp = generateWorldBlueprint(undefined, map);
    const submerged = bp.structures.filter(s =>
      getTerrainHeight(s.x,s.z) < WATER_LEVEL-0.3 &&
      !/oil-rig|porto-bermuda/.test(s.id||''));
    assert.deepEqual(submerged.map(s=>s.id), [], `${map} sem casa submersa`);
  }
  assert.ok(getTerrainHeight(158,232) > 4, 'Farol acima da agua');
});

test('lobby/perfil cabem em celular landscape baixo', () => {
  const css = read('src/style.css');
  assert.match(css, /@media \(max-height: 540px\)/);
  assert.match(css, /\.right-col \.event-card:nth-child\(3\) \{ display: none; \}/);
  assert.match(css, /\.profile-hero-char \{ width: 64px/);
});

test('grafico: ceu degradê, sombra suave com bias, cor sRGB', () => {
  const scene = read('src/scene.ts');
  assert.match(scene, /makeSkyDome/);
  assert.match(scene, /PCFSoftShadowMap/);
  assert.match(scene, /shadow\.normalBias/);
  assert.match(scene, /SRGBColorSpace/);
});
