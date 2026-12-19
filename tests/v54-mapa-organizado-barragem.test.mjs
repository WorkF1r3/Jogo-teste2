// v54: mapa reorganizado por regiões (serra montanhosa, planície plana,
// costa baixa porto/praia, planalto alto, cidadezinha no canto, parque
// com piso próprio sem asfalto dentro, barragem com ponte de crista e
// vertedouro) + auditoria v53 incorporada. Sem regredir o aprovado:
// base aérea, parque, pontes e marcador continuam.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DAM_LAYOUT, MAP_REGIONS, ROAD_NODES, ROAD_SEGMENTS,
  getBaseTerrainHeight, getBridgeDeckHeightAt, getRoadSurfaceHeight,
  getTerrainHeight, getZoneInfo, configureTerrainSeed,
} from '../src/map/terrain.ts';
import {
  BERMUDA_POIS, buildWorldColliders, generateWorldBlueprint,
  sampleSupportHeight,
} from '../src/map/worldData.ts';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('regiões com relevo próprio: serra alta, planície plana, costa baixa', () => {
  const kinds = new Set(MAP_REGIONS.map((r) => r.kind));
  for (const k of ['montanhosa', 'alta', 'plana', 'baixa']) assert.ok(kinds.has(k), k);
  // serra norte de verdade (antes morro de 14m)
  assert.ok(getBaseTerrainHeight(-238, -136) > 17, 'observatório alto');
  assert.ok(getBaseTerrainHeight(-16, -112) > 16, 'peak alto');
  assert.ok(getBaseTerrainHeight(238, -132) > 16, 'mill alto');
  assert.equal(getZoneInfo(-16, -150).name, 'SERRA NORTE');
  // planalto leste alto, planície central/sudeste plana e reta
  assert.ok(getBaseTerrainHeight(274, -24) > 9.0, 'fábrica no planalto');
  for (const [x, z] of [[48, 6], [205, 86], [356, 86], [408, 346], [-492, -118]]) {
    const h = getBaseTerrainHeight(x, z);
    assert.ok(h > 4.8 && h < 6.4, `plano ${x},${z} h=${h}`);
  }
  // costa baixa: porto e praia abaixo da planície
  assert.ok(getBaseTerrainHeight(-116, 186) < 4.8, 'porto baixo');
  assert.ok(getBaseTerrainHeight(48, 404) < 4.2, 'praia baixa');
  assert.equal(getZoneInfo(48, 404).name, 'PRAIA AZUL');
  assert.equal(getZoneInfo(356, 86).name, 'CIDADEZINHA DO CABO');
});

test('asfalto organizado: avenidas ligam tudo, sem diagonal aleatória', () => {
  configureTerrainSeed(777); // seed não inventa estrada nova
  assert.equal(ROAD_SEGMENTS.length, 65);
  const ids = new Set(ROAD_NODES.map((n) => n.id));
  for (const seg of ROAD_SEGMENTS) {
    assert.ok(ids.has(seg.from) && ids.has(seg.to), `${seg.from}-${seg.to}`);
  }
  // grafo conectado a partir da vila central (tudo alcançável de carro)
  const adj = new Map();
  for (const seg of ROAD_SEGMENTS) {
    if (!adj.has(seg.from)) adj.set(seg.from, []);
    if (!adj.has(seg.to)) adj.set(seg.to, []);
    adj.get(seg.from).push(seg.to);
    adj.get(seg.to).push(seg.from);
  }
  const seen = new Set(['bimaCross']);
  const queue = ['bimaCross'];
  while (queue.length) {
    const cur = queue.pop();
    for (const nxt of adj.get(cur) ?? []) {
      if (!seen.has(nxt)) { seen.add(nxt); queue.push(nxt); }
    }
  }
  for (const id of ['observatory', 'mill', 'airportApron', 'parkGate',
    'parkBridgeSouth', 'porto', 'damSouth', 'capeTownEast', 'sentosaSouth']) {
    assert.ok(seen.has(id), `${id} alcançável`);
  }
  // nenhuma estrada de asfalto termina na água (ponte é ponte)
  for (const seg of ROAD_SEGMENTS) {
    if (seg.isBridge) continue;
    const len = Math.hypot(seg.x2 - seg.x1, seg.z2 - seg.z1);
    for (let d = 0; d <= len; d += 5) {
      const x = seg.x1 + (seg.x2 - seg.x1) * (d / len);
      const z = seg.z1 + (seg.z2 - seg.z1) * (d / len);
      assert.ok(getTerrainHeight(x, z) > 1.0, `${seg.from}-${seg.to} seco em ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  }
});

test('parque: asfalto para no portão, piso do parque organizado dentro', () => {
  // nenhum trecho de rua cruza o interior do parque (só o portal norte)
  for (const seg of ROAD_SEGMENTS) {
    for (let t = 0; t <= 1; t += 0.02) {
      const x = seg.x1 + (seg.x2 - seg.x1) * t;
      const z = seg.z1 + (seg.z2 - seg.z1) * t;
      const dist = Math.hypot(x - 408, z - 346);
      assert.ok(dist > 80 || z < 286, `rua fora do miolo do parque ${seg.from}-${seg.to}`);
    }
  }
  const park = read('src/map/builders/parkBuilder.ts');
  assert.match(park, /pathBetween\(-96, 0/); // eixo entrada -> praça
  assert.match(park, /portal norte -> praça/);
  assert.match(park, /ParquePracaLadrilho/);
  assert.match(park, /tapete vermelho da entrada/);
  // chão do parque plano e firme
  assert.ok(Math.abs(getBaseTerrainHeight(408, 346) - 5.2) < 0.05);
  assert.ok(Math.abs(getBaseTerrainHeight(390, 346) - 5.2) < 0.05);
});

test('barragem: crista-ponte firme, vertedouro, cruzamento com ponte oceânica', () => {
  const bp = generateWorldBlueprint();
  const col = buildWorldColliders();
  assert.ok(bp.structures.length >= 78);
  for (const z of [0, 30, 62, 72, 82, 120, 150]) {
    assert.equal(getBridgeDeckHeightAt(DAM_LAYOUT.x, z), DAM_LAYOUT.deckY);
    const support = sampleSupportHeight(DAM_LAYOUT.x, DAM_LAYOUT.deckY, z, col);
    assert.ok(Math.abs(support.y - DAM_LAYOUT.deckY) < 0.05, `crista firme z=${z}`);
  }
  // rampas das cabeceiras sem degrau
  let prev = getBridgeDeckHeightAt(DAM_LAYOUT.x, -18);
  for (let z = -15; z <= 168; z += 3) {
    const y = getBridgeDeckHeightAt(DAM_LAYOUT.x, z);
    assert.ok(y !== null && Math.abs(y - prev) < 0.85, `sem degrau z=${z}`);
    prev = y;
  }
  // ponte oceânica sobe até a crista no cruzamento
  assert.ok(getBridgeDeckHeightAt(-170, 72) > 7.4);
  assert.equal(getBridgeDeckHeightAt(-158, 72), DAM_LAYOUT.deckY);
  assert.equal(getZoneInfo(-158, 96).name, 'BARRAGEM DA LAGOA');
  const dam = read('src/map/builders/damBuilder.ts');
  assert.match(dam, /VertedouroBarragem/);
  assert.match(dam, /LaminaVertedouro/);
  assert.match(dam, /PraiaAzul/);
  // parapeto com vão no cruzamento + parede sólida
  assert.ok(col.walls.some((w) => w.tag === 'barragem-parapeto'));
  assert.ok(col.walls.some((w) => w.tag === 'barragem-parede'));
  assert.ok(col.slabs.some((s) => s.floorLabel === 'Crista da Barragem'));
});

test('cidadezinha do canto, porto e praia são locais de verdade', () => {
  const names = BERMUDA_POIS.map((p) => p.name);
  for (const n of ['Cidadezinha do Cabo', 'Porto de Bermuda',
    'Barragem da Lagoa', 'Praia Azul', 'Parque Estrela do Sul',
    'Base Aérea Águia do Sul']) {
    assert.ok(names.includes(n), n);
  }
  const bp = generateWorldBlueprint();
  const cabo = bp.structures.filter((s) => s.id.startsWith('cabo-'));
  assert.equal(cabo.length, 6, '6 casinhas na cidadezinha');
  for (const s of cabo) {
    assert.ok(Math.abs(getTerrainHeight(s.x, s.z) - s.baseY) < 0.01, s.id);
  }
  const vehIds = new Set(bp.vehicles.map((v) => v.id));
  for (const id of ['veh-cabo-pickup', 'veh-porto-truck', 'veh-barragem-jeep', 'boat-praia']) {
    assert.ok(vehIds.has(id), id);
  }
});

test('minimapa/mapa grande mostram barragem e nomes novos', () => {
  const main = read('src/main.ts');
  assert.match(main, /drawDamTop/);
  assert.match(main, /CIDADEZINHA/);
  assert.match(main, /BARRAGEM/);
  // vermelho continua só tiro: base do mapa sem vermelho de estrutura
  assert.doesNotMatch(main, /drawDamTop[\s\S]{0,900}#(f00|ff0000|dc2626)/i);
});

test('gráfico: motor atual melhorado (IBL, sombra estável, anisotropia)', () => {
  const scene = read('src/scene.ts');
  assert.match(scene, /PMREMGenerator/);
  assert.match(scene, /environmentIntensity/);
  assert.match(scene, /updateSun/);
  assert.match(scene, /texel/);
  assert.match(scene, /ACESFilmicToneMapping/);
  assert.match(scene, /PCFSoftShadowMap/);
});

test('identidade v54 instala por cima preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.ok(Number(manifest.match(/android:versionCode="(\d+)"/)[1]) >= 59, 'vc59 ou maior');
  assert.match(manifest, /63\.0-personagem-movimento-combate/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('package.json'), /"version": "63\.0\.0/);
});
