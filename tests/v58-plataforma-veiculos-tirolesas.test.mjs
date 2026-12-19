// v58: plataforma alcançável (ferro fora da passagem), objetos sólidos,
// velocidade por modelo, atropelamento com voo, lançador giratório e
// poucas tirolesas longe uma da outra, fora da estrada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ROAD_SEGMENTS, getRoadCenterline, getTerrainHeight,
} from '../src/map/terrain.ts';
import {
  generateWorldBlueprint, buildWorldColliders, sampleSupportHeight,
  resolveWorldCollisions, getVehicleSpecs, vehicleRunOverImpulse,
  getZiplineLength,
} from '../src/map/worldData.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
const bp = generateWorldBlueprint();
const col = bp.colliders;

test('v58 identidade vc64 instala por cima, landscape', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /android:versionCode="68"/);
  assert.match(m, /63\.0-personagem-movimento-combate/);
  assert.match(m, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(m, /sensorLandscape/);
  assert.ok(read('src/main.ts').includes('v63.0 · Personagem, Movimento e Combate'));
});

function walk(name, pts, y0) {
  let p = { x: pts[0][0], y: y0, z: pts[0][1] };
  let maxPush = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x1, z1] = pts[i - 1]; const [x2, z2] = pts[i];
    const steps = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.1);
    for (let s = 1; s <= steps; s++) {
      const tx = x1 + (x2 - x1) * s / steps;
      const tz = z1 + (z2 - z1) * s / steps;
      const sup = sampleSupportHeight(tx, p.y, tz, col, 1.05);
      p = { x: tx, y: sup.y, z: tz };
      const bx = p.x; const bz = p.z;
      resolveWorldCollisions(p, col, 0.42);
      maxPush = Math.max(maxPush, Math.hypot(p.x - bx, p.z - bz));
    }
  }
  assert.ok(maxPush < 0.05, `${name}: empurrão máx ${maxPush.toFixed(3)}m (ferro na passagem)`);
  return p;
}

test('v58 barragem -> plataforma -> heliponto sem ferro na passagem', () => {
  // norte-sul pela crista cruzando a Ponte Oceânica e leste-oeste até o convés
  walk('crista N-S', [[-158, 30], [-158, 114]], 8.2);
  const deck = walk('crista -> plataforma', [[-130, 72], [-158, 72], [-272, 72], [-284, 72]], 6.4);
  assert.ok(Math.abs(deck.y - 6.4) < 0.01, 'chegou no convés');
  // convés -> escada -> deck de controle -> escada -> heliponto
  const heli = walk('convés -> heliponto',
    [[-284, 72], [-292.8, 72], [-292.8, 77], [-292.8, 84.6], [-306.1, 84.6], [-306.1, 70]], 6.4);
  assert.ok(Math.abs(heli.y - 14.8) < 0.01, `heliponto alcançável y=${heli.y}`);
  // nenhum colisor de grade dentro do cruzamento
  for (const w of col.walls) {
    if (!/bridge-(dam|oil-rig)-rail/.test(w.tag ?? '')) continue;
    const overlaps = w.maxX > -164.2 && w.minX < -151.8 && w.maxZ > 62 && w.minZ < 82;
    assert.equal(overlaps, false, `${w.tag} dentro do cruzamento`);
  }
  const bridge = read('src/map/builders/bridgeBuilder.ts');
  assert.match(bridge, /worldXm > -164\.2 && worldXm < -151\.8/, 'visual sem ferro no cruzamento');
});

test('v58 objetos da região sólidos (não entra dentro)', () => {
  const inside = (x, y, z) => col.walls.some((w) =>
    x >= w.minX && x <= w.maxX && y >= w.minY && y <= w.maxY && z >= w.minZ && z <= w.maxZ)
    || col.cylinders.some((c) => Math.hypot(x - c.x, z - c.z) <= c.radius
      && y >= c.minY && y <= c.maxY);
  assert.ok(inside(-162.6, 8.8, 92), 'comporta da barragem');
  assert.ok(inside(-278.9, 7.5, 82.1), 'cabine do guindaste da plataforma');
  assert.ok(inside(-308.6, 10, 57.4), 'coluna do heliponto');
  assert.ok(inside(-285, 10, 65), 'tubo de perfuração');
  assert.ok(inside(-146, 4.6, 186.85), 'cabeço do cais');
  assert.ok(inside(-126.5, 10.5, 198.8), 'funil do navio');
  assert.ok(inside(-130.5, 10.5, 198.8), 'mastro do navio');
  // torre da barragem saiu do cruzamento z72
  assert.ok(!col.cylinders.some((c) => c.tag === 'barragem-torre' && Math.abs(c.z - 75) < 8));
});

test('v58 velocidade por modelo: esportivo rápido, rústico lento', () => {
  const kmh = (k) => getVehicleSpecs(k).topSpeed * 3.6;
  assert.ok(kmh('sports') >= 88, `esportivo ${kmh('sports')} km/h`);
  assert.ok(kmh('sports') > kmh('moto') && kmh('moto') > kmh('pickup'));
  assert.ok(kmh('pickup') > kmh('jeep'), 'pickup nova média > jipe rústico');
  assert.ok(kmh('jeep') > kmh('tuktuk') && kmh('tuktuk') >= kmh('truck'));
  assert.ok(getVehicleSpecs('sports').accel > getVehicleSpecs('pickup').accel);
  assert.ok(getVehicleSpecs('pickup').accel > getVehicleSpecs('jeep').accel);
  assert.ok(getVehicleSpecs('jeep').accel > getVehicleSpecs('truck').accel);
  assert.ok(getVehicleSpecs('sports').brake > getVehicleSpecs('truck').brake);
  assert.ok(getVehicleSpecs('tuktuk').turnRate > getVehicleSpecs('truck').turnRate);
  for (const k of ['sports', 'moto', 'pickup', 'jeep', 'tuktuk', 'truck']) {
    assert.ok(kmh(k) <= 92, `${k} controlável`);
  }
});

test('v58 atropelamento joga longe e p/ cima, dano por velocidade', () => {
  assert.equal(vehicleRunOverImpulse(2, 'sports').damage, 0);
  const slow = vehicleRunOverImpulse(6, 'pickup');
  const fast = vehicleRunOverImpulse(22, 'pickup');
  assert.ok(fast.damage > slow.damage && slow.damage > 0);
  assert.ok(fast.horizontal > slow.horizontal && fast.vertical > slow.vertical);
  assert.ok(fast.vertical > 6, `voa p/ cima vy=${fast.vertical.toFixed(1)}`);
  assert.ok(vehicleRunOverImpulse(18, 'truck').horizontal
    > vehicleRunOverImpulse(18, 'moto').horizontal, 'massa conta');
  assert.ok(fast.vehicleSlow < 1, 'veículo perde velocidade');
  const match = read('src/match.ts');
  assert.match(match, /bot\.vy = imp\.vertical/, 'bot voa');
  assert.match(match, /this\.vy = imp\.vertical/, 'jogador voa');
  assert.match(match, /bot\.human\.vy = imp\.vertical/, 'convidado online voa');
});

test('v58 lançador gira acompanhando a mira', () => {
  const builder = read('src/map/builders/launchpadsBuilder.ts');
  assert.match(builder, /setPadAim/);
  assert.match(builder, /st\.swivel\.rotation\.y = st\.yaw/);
  assert.match(builder, /st\.cradle\.rotation\.x = -st\.angle/);
  const match = read('src/match.ts');
  assert.match(match, /launchPadVisuals\?\.\(\)\?\.setPadAim/);
  assert.match(read('src/scene.ts'), /launchPadVisuals\?\.updatePads\(t\)/);
});

test('v58 tirolesas poucas, longe, fora da estrada, canto a canto', () => {
  assert.equal(bp.ziplines.length, 5);
  const roadEdge = (x, z) => {
    let best = 1e9;
    for (const s of ROAD_SEGMENTS) {
      const pts = getRoadCenterline(s);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i]; const b = pts[i + 1];
        const dx = b.x - a.x; const dz = b.z - a.z;
        const t = Math.max(0, Math.min(1,
          ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        best = Math.min(best,
          Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t)) - s.halfWidth);
      }
    }
    return best;
  };
  const ends = [];
  for (const z of bp.ziplines) {
    assert.ok(getZiplineLength(z) >= 85, `${z.id} longa ${getZiplineLength(z).toFixed(0)}m`);
    for (const p of [z.start, z.end]) {
      assert.ok(roadEdge(p.x, p.z) >= 6, `${z.id} ponta fora da estrada ${roadEdge(p.x, p.z).toFixed(1)}m`);
      assert.ok(getTerrainHeight(p.x, p.z) > 2, `${z.id} ponta em terra firme`);
      ends.push([z.id, p.x, p.z]);
    }
    // cabo com folga sobre apoio/estrutura no meio do caminho
    for (let i = 3; i < 40; i++) {
      const t = i / 40;
      const x = z.start.x + (z.end.x - z.start.x) * t;
      const zz = z.start.z + (z.end.z - z.start.z) * t;
      const y = z.start.y + (z.end.y - z.start.y) * t - 4 * t * (1 - t) * z.sag;
      const sup = sampleSupportHeight(x, y, zz, col, 1.05).y;
      assert.ok(y - sup > 1.6, `${z.id} folga ${(y - sup).toFixed(1)}m em t=${t.toFixed(2)}`);
    }
  }
  for (let i = 0; i < ends.length; i++) {
    for (let j = i + 1; j < ends.length; j++) {
      if (ends[i][0] === ends[j][0]) continue;
      const d = Math.hypot(ends[i][1] - ends[j][1], ends[i][2] - ends[j][2]);
      assert.ok(d >= 85, `pontas longe: ${ends[i][0]} x ${ends[j][0]} ${d.toFixed(0)}m`);
    }
  }
});
