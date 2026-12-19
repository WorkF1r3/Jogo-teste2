// v57: quina grau-2 com fillet, cruzamento sem blob, cabeceira de
// ponte sem degrau (varredura de apoio nos dois sentidos) e janela
// com vão de verdade no colisor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROAD_NODES, ROAD_SEGMENTS, RENAN_BRIDGES, BRIDGE_CONFIG,
  getRoadCenterline, getRoadJunctions,
} from '../src/map/terrain.ts';
import {
  STRUCTURES, buildWorldColliders, sampleSupportHeight,
} from '../src/map/worldData.ts';
const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');

test('v57 identidade vc62 instala por cima, landscape', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /android:versionCode="68"/);
  assert.match(m, /63\.0-personagem-movimento-combate/);
  assert.match(m, /sensorLandscape/);
  assert.ok(read('src/main.ts').includes('v63.0 · Personagem, Movimento e Combate'));
});

test('v57 quina grau-2 faz curva (sem ângulo seco de 90°)', () => {
  const deg = new Map();
  for (const s of ROAD_SEGMENTS) {
    deg.set(s.from, (deg.get(s.from) ?? 0) + 1);
    deg.set(s.to, (deg.get(s.to) ?? 0) + 1);
  }
  for (const n of ROAD_NODES) {
    if ((deg.get(n.id) ?? 0) !== 2) continue;
    const segs = ROAD_SEGMENTS.filter((s) => s.from === n.id || s.to === n.id);
    if (segs.some((s) => s.isBridge)) continue;
    const dirs = segs.map((s) => {
      const p = getRoadCenterline(s);
      const a = s.from === n.id ? p[0] : p[p.length - 1];
      const b = s.from === n.id ? p[1] : p[p.length - 2];
      const dx = b.x - a.x; const dz = b.z - a.z;
      const l = Math.hypot(dx, dz);
      return [dx / l, dz / l];
    });
    const dot = dirs[0][0] * dirs[1][0] + dirs[0][1] * dirs[1][1];
    const turn = Math.acos(Math.max(-1, Math.min(1, -dot))) * 180 / Math.PI;
    assert.ok(turn <= 40, `${n.id} virada ${turn.toFixed(1)}° (era até 122,9°)`);
  }
});

test('v57 cruzamento sem blob: raio enxuto', () => {
  for (const j of getRoadJunctions()) {
    assert.ok(j.radius <= 7.6, `${j.id} raio ${j.radius}`);
  }
  const builder = read('src/map/builders/terrainBuilder.ts');
  assert.ok(builder.includes('mouthLen = junction.radius + 1.5'));
  assert.ok(builder.includes('zebraRoom'), 'zebra exige folga dos dois lados');
});

test('v57 cabeceiras: apoio contínuo nos dois sentidos de cada ponte', () => {
  const col = buildWorldColliders();
  const trav = (name, x1, z1, x2, z2, ext) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const dx = (x2 - x1) / len; const dz = (z2 - z1) / len;
    for (const rev of [false, true]) {
      let y = null; let maxStep = 0; let at = 0;
      for (let d = -ext; d <= len + ext; d += 0.25) {
        const dd = rev ? len - d : d;
        const s = sampleSupportHeight(x1 + dx * dd, y ?? 30, z1 + dz * dd, col, 1.05);
        if (y !== null && Math.abs(s.y - y) > maxStep) { maxStep = Math.abs(s.y - y); at = dd; }
        y = s.y;
      }
      assert.ok(maxStep <= 0.25,
        `${name} ${rev ? 'volta' : 'ida'} salto ${maxStep.toFixed(3)}m em ${at.toFixed(1)}m`);
    }
  };
  trav('ponte-sul', BRIDGE_CONFIG.centerX, BRIDGE_CONFIG.startZ,
    BRIDGE_CONFIG.centerX, BRIDGE_CONFIG.endZ, 30);
  for (const b of RENAN_BRIDGES) trav(b.id, b.x1, b.z1, b.x2, b.z2, 26);
});

test('v57 janela tem vão no colisor (tiro/pulo), peitoril sólido', () => {
  const col = buildWorldColliders();
  const house = STRUCTURES.find((s) => s.id === 'peak-mansion');
  const hw = house.width / 2; const hd = house.depth / 2;
  // janela frontal esquerda: segmento [-hw,-1.2], centro do vão
  const span = -1.2 - (-hw);
  const winW = Math.min(1.65, span * 0.42);
  const midX = house.x + (-hw - 1.2) / 2;
  const wallZ = house.z + hd - 0.17;
  const insideWall = (x, y, z) => col.walls.some((w) =>
    x >= w.minX && x <= w.maxX && y >= w.minY && y <= w.maxY && z >= w.minZ && z <= w.maxZ);
  // centro do vão (y local 2,1): livre
  assert.equal(insideWall(midX, house.baseY + 2.1, wallZ), false, 'vão da janela livre');
  // peitoril (y local 0,5) e parede ao lado do vão: sólidos
  assert.equal(insideWall(midX, house.baseY + 0.5, wallZ), true, 'peitoril sólido');
  assert.equal(insideWall(house.x - hw + 0.4, house.baseY + 2.1, wallZ), true, 'parede sólida');
  assert.ok(winW > 1.2);
});
