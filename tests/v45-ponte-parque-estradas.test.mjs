// v45: Ponte do Parque (saída alternativa) + estradas niveladas.
// Erick: estrada direção parque ia direto pra água e afundava carro;
// fazer ponte direto pro parque e melhorar as estradas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('nenhuma estrada termina na água: apoio efetivo sempre em terra/ponte', async () => {
  const { ROAD_SEGMENTS, getTerrainHeight, getBridgeDeckHeightAt, getRoadSurfaceHeight } =
    await import('../src/map/terrain.ts');
  for (const seg of ROAD_SEGMENTS) {
    const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    let min = Infinity;
    for (let d = 0; d <= len; d += 3) {
      const t = d / len;
      const x = seg.x1 + (seg.x2 - seg.x1) * t;
      const z = seg.z1 + (seg.z2 - seg.z1) * t;
      const h = getBridgeDeckHeightAt(x, z) ?? getRoadSurfaceHeight(x, z) ?? getTerrainHeight(x, z);
      min = Math.min(min, h);
    }
    assert.ok(min > 1.5, `${seg.from}->${seg.to} apoio mínimo ${min.toFixed(2)}m (não afunda)`);
  }
});

test('Ponte do Parque: tabuleiro contínuo com rampas suaves nas cabeceiras', async () => {
  const { RENAN_BRIDGES, getBridgeDeckHeightAt, getTerrainHeight, getZoneInfo } =
    await import('../src/map/terrain.ts');
  const bridge = RENAN_BRIDGES.find((b) => b.id === 'bridge-park');
  assert.ok(bridge, 'ponte do parque existe');
  assert.equal(bridge.style, 'park');
  assert.ok(bridge.width >= 10, 'larga p/ carro e moto');
  let prev = null;
  let maxSlope = 0;
  for (let z = 104; z <= 292; z += 4) {
    const h = getBridgeDeckHeightAt(356, z) ?? getTerrainHeight(356, z);
    assert.ok(h > 4.5, `apoio em z=${z}: ${h.toFixed(2)}m acima da água`);
    if (prev !== null) maxSlope = Math.max(maxSlope, Math.abs(h - prev) / 4);
    prev = h;
  }
  assert.ok(maxSlope < 0.16, `rampa suave, inclinação máx ${(maxSlope * 100).toFixed(0)}%`);
  assert.equal(getZoneInfo(356, 196).name, 'PONTE DO PARQUE');
});

test('carro atravessa a Ponte do Parque sem afundar; moto volta', async () => {
  const { generateWorldBlueprint, createVehicleStates, stepGroundVehicle } =
    await import('../src/map/worldData.ts');
  const bp = generateWorldBlueprint();
  const drive = (kind, x, z, yaw, seconds) => {
    const [v] = createVehicleStates([{ id: 'teste', kind, name: 'Teste', x, z, rotY: yaw, color: 0, seats: 2 }]);
    v.occupied = true;
    // v48: contorna a ilha da rotatória de Cabo Leste e entra na faixa da ponte.
    const southbound = Math.cos(yaw) > 0;
    for (let i = 0; i < seconds * 30; i++) {
      const target = southbound
        ? (v.z < 112 ? { x: 362, z: 124 } : v.z < 150 ? { x: 356, z: 145 } : { x: 356, z: 330 })
        : (v.z > 122 ? { x: 356, z: 80 } : { x: 350, z: 80 });
      const desired = Math.atan2(target.x - v.x, target.z - v.z);
      let diff = desired - v.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const steer = Math.max(-1, Math.min(1, -diff * 3));
      stepGroundVehicle(v, 1, steer, false, false, 1 / 30, bp.colliders);
    }
    return v;
  };
  const car = drive('pickup', 362, 100, 0, 22); // faixa ao lado da ilha da rotatória
  assert.ok(car.z > 300, `carro chegou ao parque (z=${car.z.toFixed(0)})`);
  assert.equal(car.sunkInWater, false, 'carro não afundou');
  assert.ok(car.y > 4, `carro em terra firme (y=${car.y.toFixed(1)})`);
  const moto = drive('moto', 356, 292, Math.PI, 12); // faixa de volta ao lado da ilha
  assert.ok(moto.z < 96, `moto voltou ao continente (z=${moto.z.toFixed(0)})`);
  assert.equal(moto.sunkInWater, false, 'moto não afundou');
});

test('grades da ponte e vão norte da cerca do parque', async () => {
  const { generateWorldBlueprint, sampleSupportHeight } = await import('../src/map/worldData.ts');
  const bp = generateWorldBlueprint();
  const rails = bp.colliders.walls.filter((w) => w.tag === 'bridge-park-rail');
  assert.ok(rails.length >= 20, `grades laterais com colisão (${rails.length})`);
  // entrada norte livre: nenhum cilindro da cerca bloqueando x=356
  const blocking = bp.colliders.cylinders.filter(
    (c) => c.tag === 'parque-cerca' && Math.abs(c.x - 356) < 6 && c.z > 255 && c.z < 278,
  );
  assert.deepEqual(blocking, [], 'vão norte da cerca livre');
  const sup = sampleSupportHeight(356, 9, 196, bp.colliders, 1.45);
  assert.equal(sup.floorLabel, 'Ponte do Parque');
  assert.ok(sup.onStructure && sup.y > 7, 'apoio no tabuleiro');
});

test('estradas niveladas: superfície suave e minimapa destaca a ponte', async () => {
  const { getRoadSurfaceHeight, ROAD_SEGMENTS } = await import('../src/map/terrain.ts');
  // trecho de serra: variação entre amostras vizinhas menor que o terreno cru
  let maxStep = 0;
  let prev = null;
  for (let d = 0; d <= 120; d += 4) {
    const t = d / 120;
    const x = 48 + (48 - 48) * t;
    const z = -96 + (-24 + 96) * t;
    const h = getRoadSurfaceHeight(x, z);
    assert.ok(h !== null && h > 4, 'superfície de estrada existe');
    if (prev !== null) maxStep = Math.max(maxStep, Math.abs(h - prev));
    prev = h;
  }
  assert.ok(maxStep < 1.1, `sem degrau brusco na pista (${maxStep.toFixed(2)}m/4m)`);
  assert.ok(ROAD_SEGMENTS.some((s) => s.isBridge), 'trecho de ponte na rede');
  const main = read('src/main.ts');
  assert.match(main, /Ponte do Parque com bordas amarelas/);
  const builder = read('src/map/builders/bridgeBuilder.ts');
  assert.match(builder, /isPark/);
  assert.match(builder, /Placas amarelas nas cabeceiras/);
});

test('identidade v45: versionCode 50, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /versionCode="68"/);
  assert.match(manifest, /63\.0-personagem-movimento-combate/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /screenOrientation="sensorLandscape"/);
  assert.match(read('package.json'), /63\.0\.0-personagem-movimento-combate/);
});

test('v45 pisos: nenhuma casa com porta enterrada e apoio do terreo firme', async () => {
  const { generateWorldBlueprint, sampleSupportHeight } = await import('../src/map/worldData.ts');
  const { getTerrainHeight } = await import('../src/map/terrain.ts');
  const bp = generateWorldBlueprint();
  const houses = bp.structures.filter((s) => s.kind.startsWith('house-'));
  assert.ok(houses.length >= 55);
  for (const s of houses) {
    const cos = Math.round(Math.cos(s.rotY)); const sin = Math.round(Math.sin(s.rotY));
    const doorX = s.x + (s.depth / 2 + 2.6) * sin;
    const doorZ = s.z + (s.depth / 2 + 2.6) * cos;
    assert.ok(Math.abs(getTerrainHeight(doorX, doorZ) - s.baseY) <= 0.5, `${s.id} porta enterrada/flutuante`);
    const ground = sampleSupportHeight(s.x, s.baseY + 0.02, s.z, bp.colliders);
    assert.ok(Math.abs(ground.y - (s.baseY + 0.02)) <= 0.2, `${s.id} terreo rente ao chao`);
    // pe afundado no piso recupera para o topo da laje
    const sunk = sampleSupportHeight(s.x, s.baseY - 0.5, s.z, bp.colliders);
    assert.ok(sunk.y >= s.baseY + 0.02, `${s.id} nao recupera piso afundado`);
  }
});

test('v45 pisos: escada sobe ate o 1o andar sem afundar e snap-up no movimento', async () => {
  const { generateWorldBlueprint, sampleSupportHeight } = await import('../src/map/worldData.ts');
  const bp = generateWorldBlueprint();
  const s = bp.structures.find((h) => h.id === 'poch-01');
  let y = s.baseY + 0.02;
  for (let lz = 2.0; lz >= -2.7; lz -= 0.15) {
    const sup = sampleSupportHeight(s.x + 4.65, y, s.z + lz, bp.colliders).y;
    if (sup > y) y = sup;
    assert.ok(y >= sup - 0.001, 'pe abaixo do degrau');
  }
  assert.ok(Math.abs(y - (s.baseY + 3.85)) < 0.05);
  const first = sampleSupportHeight(s.x - 2, s.baseY + 3.85, s.z, bp.colliders);
  assert.ok(first.y >= s.baseY + 3.7);
  const match = read('src/match.ts');
  assert.match(match, /support > this\.playerPos\.y/);
  assert.match(match, /support > bot\.pos\.y \? support/);
});
