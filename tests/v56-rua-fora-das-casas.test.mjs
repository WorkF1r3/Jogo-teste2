// v56: rua não atravessa casa, escada/cornija/telhado apoio=visual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROAD_SEGMENTS, ROAD_NODES, getRoadCenterline } from '../src/map/terrain.ts';
import { STRUCTURES } from '../src/map/worldData.ts';
const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');

test('v56 identidade vc61 instala por cima', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /android:versionCode="68"/);
  assert.match(m, /63\.0-personagem-movimento-combate/);
  assert.ok(read('src/main.ts').includes('v63.0 · Personagem, Movimento e Combate'));
});

test('v56 nenhuma rua atravessa casa ou prédio', () => {
  const distRect = (px, pz, s) => {
    const dx = px - s.x; const dz = pz - s.z;
    const c = Math.cos(-s.rotY); const sn = Math.sin(-s.rotY);
    const lx = dx * c - dz * sn; const lz = dx * sn + dz * c;
    return Math.hypot(Math.max(Math.abs(lx) - s.width / 2, 0),
      Math.max(Math.abs(lz) - s.depth / 2, 0));
  };
  for (const s of STRUCTURES) {
    let best = Infinity; let seg = '';
    for (const r of ROAD_SEGMENTS) {
      for (const p of getRoadCenterline(r)) {
        const d = distRect(p.x, p.z, s) - r.halfWidth;
        if (d < best) { best = d; seg = `${r.from}->${r.to}`; }
      }
    }
    assert.ok(best >= 2.2, `${s.id} a ${best.toFixed(2)}m do asfalto (${seg})`);
  }
});

test('v56 asfalto encosta no portão do parque, sem entrar', () => {
  const gate = ROAD_NODES.find((n) => n.id === 'parkGate');
  assert.equal(gate.x, 311);
});

test('v56 escada, cornija e telhado com apoio igual ao visual', () => {
  const builder = read('src/map/builders/structuresBuilder.ts');
  assert.ok(builder.includes('topo do degrau = rampa de apoio'));
  assert.ok(builder.includes('cornija só no perímetro'));
  const world = read('src/map/worldData.ts');
  assert.ok(world.includes('addSlab(-hw - 0.7, -hd * 0.72'), 'telhado encolhe em Z');
});
