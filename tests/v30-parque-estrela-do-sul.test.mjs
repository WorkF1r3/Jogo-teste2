// v30: mapa Bermuda maior + Parque Estrela do Sul na ponta leste.
// Atualizado p/ v34: parque continua na Bermuda, que é o mapa único
// (sem Vale/Terra/Aurora nem seleção de mapa).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('ilha maior: parque em terra firme, costa nova e só Ilha Bermuda (v34)', async () => {
  const { generateWorldBlueprint, BERMUDA_POIS } = await import('../src/map/worldData.ts');
  const terrain = await import('../src/map/terrain.ts');
  const bp = generateWorldBlueprint(undefined, 'bermuda');
  const { PARK_CENTER, getTerrainHeight, getZoneInfo, WATER_LEVEL } = terrain;
  assert.ok(Math.abs(getTerrainHeight(PARK_CENTER.x, PARK_CENTER.z) - PARK_CENTER.groundY) < 0.6,
    'centro do parque plano na altura do platô');
  for (const [x, z] of [[330, 346], [408, 272], [408, 420], [478, 346], [262, 346]]) {
    assert.ok(getTerrainHeight(x, z) > 3.5, `terra firme em ${x},${z}: ${getTerrainHeight(x, z)}`);
  }
  assert.ok(getTerrainHeight(560, 346) < WATER_LEVEL, 'mar depois da ponta leste');
  assert.equal(getZoneInfo(PARK_CENTER.x, PARK_CENTER.z).name, 'PARQUE ESTRELA DO SUL');
  // locais antigos continuam em terra
  for (const poi of BERMUDA_POIS) {
    if (poi.id === 'oilrig' || poi.id === 'barragem') continue; // deck/crista sobre a água
    assert.ok(getTerrainHeight(poi.x, poi.z) > 0.4, `${poi.name} em terra`);
  }
  assert.ok(bp.structures.length >= 60, 'estruturas antigas mantidas');
  assert.equal(bp.mapId, 'bermuda');
  // v34: só Ilha Bermuda — sem Vale/Terra/Aurora nem seleção de mapa;
  // qualquer mapa antigo (save/chamada) cai na Bermuda, parque incluído
  const { BR_MAPS, resolveBrMap, brMapById } = await import('../src/modesLogic.ts');
  assert.equal(BR_MAPS.length, 1, 'catálogo com um mapa só');
  assert.equal(BR_MAPS[0].id, 'bermuda');
  for (const old of ['vale', 'terra', 'aurora', 'aleatorio', undefined]) {
    assert.equal(resolveBrMap(old).id, 'bermuda', `resolveBrMap(${old}) cai na Bermuda`);
    assert.equal(brMapById(old).id, 'bermuda', `brMapById(${old}) cai na Bermuda`);
    const bpOld = generateWorldBlueprint(undefined, old);
    assert.equal(bpOld.mapId, 'bermuda', `blueprint de ${old} é o da Bermuda`);
    assert.ok(getTerrainHeight(PARK_CENTER.x, PARK_CENTER.z) > 3.5,
      'parque continua em terra firme na Bermuda');
  }
  generateWorldBlueprint(undefined, 'bermuda');
});

test('parque ligado no jogo: local nomeado, loot, veículos, tirolesa, lançador, zona e minimapa', async () => {
  const { generateWorldBlueprint, BERMUDA_POIS } = await import('../src/map/worldData.ts');
  const { BR_MAPS } = await import('../src/modesLogic.ts');
  const bp = generateWorldBlueprint(undefined, 'bermuda');
  const poi = BERMUDA_POIS.find((p) => p.id === 'parque');
  assert.ok(poi && poi.name === 'Parque Estrela do Sul', 'local nomeado do parque');
  assert.ok(poi.category === 'urban', 'categoria com loot cheio (spawnLoot por POI)');
  assert.ok(bp.vehicles.some((v) => v.id === 'veh-parque-sports'), 'veículo na entrada');
  assert.ok(bp.vehicles.some((v) => v.id === 'boat-parque'), 'lancha do parque');
  assert.ok(bp.ziplines.some((z) => z.id === 'zip-sentosa-parque'), 'tirolesa até o parque');
  assert.ok(bp.launchPads.some((l) => l.id === 'lp-parque-sentosa'), 'lançador de volta');
  const bermuda = BR_MAPS.find((m) => m.id === 'bermuda');
  assert.ok(bermuda.bounds.maxX >= 540, 'limites incluem a ponta leste');
  assert.ok(Math.hypot(408 - bermuda.center.x, 346 - bermuda.center.z) < bermuda.zoneRadius,
    'parque dentro da zona inicial');
  const main = read('src/main.ts');
  assert.match(main, /🎡/, 'parque no minimapa local');
  assert.match(main, /BERMUDA_WHOLE_MAP_BOUNDS/, 'imagem da ilha em cache p/ minimapa local e mapa grande');
  const match = read('src/match.ts');
  // v34: zona fecha dentro dos bounds do mapa único (Bermuda), parque incluído
  assert.equal(BR_MAPS.length, 1, 'sem seleção de mapa: só Bermuda');
  assert.match(match, /const b = this\.brMap\.bounds;/, 'zona usa os bounds da Bermuda');
  assert.match(match, /clamp\(z\.x \+ Math\.cos\(a\) \* r, b\.minX \+ 60, b\.maxX - 60\)/);
  assert.match(match, /clamp\(z\.z \+ Math\.sin\(a\) \* r, b\.minZ \+ 60, b\.maxZ - 60\)/);
  assert.ok(bermuda.bounds.minX + 60 <= 408 && 408 <= bermuda.bounds.maxX - 60,
    'zona pode fechar no parque (x=408 dentro do clamp)');
  assert.ok(bermuda.bounds.minZ + 60 <= 346 && 346 <= bermuda.bounds.maxZ - 60,
    'zona pode fechar no parque (z=346 dentro do clamp)');
});

test('colisão do parque: cerca, entrada aberta, brinquedos sólidos e rampas', async () => {
  const { generateWorldBlueprint, buildWorldColliders, resolveWorldCollisions, sampleSupportHeight } =
    await import('../src/map/worldData.ts');
  const { PARK_CENTER } = await import('../src/map/terrain.ts');
  generateWorldBlueprint(undefined, 'bermuda');
  const cols = buildWorldColliders();
  const tags = new Set([
    ...cols.walls.map((w) => w.tag), ...cols.cylinders.map((c) => c.tag),
  ]);
  for (const tag of ['parque-cerca', 'parque-bilheteria', 'parque-roda-gigante', 'parque-carrossel',
    'parque-montanha-russa', 'parque-bate-bate', 'parque-torre-de-queda', 'parque-barco-viking',
    'parque-barraca', 'parque-fonte']) {
    assert.ok(tags.has(tag), `colisor ${tag}`);
  }
  const gy = PARK_CENTER.groundY;
  // entrada oeste aberta: atravessa o portão sem ser empurrado
  const gate = { x: PARK_CENTER.x - 96, y: gy, z: PARK_CENTER.z };
  resolveWorldCollisions(gate, cols);
  assert.ok(Math.abs(gate.x - (PARK_CENTER.x - 96)) < 0.01 && Math.abs(gate.z - PARK_CENTER.z) < 0.01,
    'portão livre');
  // cerca norte: andando para dentro, não atravessa
  const fence = { x: PARK_CENTER.x, y: gy, z: PARK_CENTER.z - PARK_CENTER.radius - 3 };
  for (let i = 0; i < 40; i++) { fence.z += 0.18; resolveWorldCollisions(fence, cols); }
  assert.ok(fence.z < PARK_CENTER.z - PARK_CENTER.radius + 1.2,
    `cerca sólida (parou em z=${fence.z.toFixed(1)})`);
  // torre de queda sólida
  const tower = { x: PARK_CENTER.x + 76, y: gy, z: PARK_CENTER.z + 4 };
  resolveWorldCollisions(tower, cols);
  assert.ok(Math.hypot(tower.x - (PARK_CENTER.x + 76), tower.z - (PARK_CENTER.z + 4)) > 2.4,
    'torre sólida');
  // rampa da roda-gigante sobe até a plataforma
  const rampMid = sampleSupportHeight(PARK_CENTER.x + 44 - 18.5, gy + 0.6, PARK_CENTER.z - 40, cols);
  assert.ok(rampMid.y > gy + 0.3 && rampMid.y < gy + 1.1, `rampa apoia no meio (${rampMid.y})`);
  const platform = sampleSupportHeight(PARK_CENTER.x + 44 - 8, gy + 1.2, PARK_CENTER.z - 40, cols);
  assert.ok(Math.abs(platform.y - (gy + 1.1)) < 0.05, 'plataforma de embarque');
  const station = sampleSupportHeight(PARK_CENTER.x - 36, gy + 2.7, PARK_CENTER.z - 64 + 6.5, cols);
  assert.ok(Math.abs(station.y - (gy + 2.6)) < 0.05, 'estação da montanha-russa acessível');
});

test('brinquedos animados e fundidos (FPS): roda, carrossel, carrinho, torre, barco, LOD', async () => {
  const { buildAmusementPark } = await import('../src/map/builders/parkBuilder.ts');
  const park = buildAmusementPark();
  const meshes = park.meshCount();
  assert.ok(meshes > 40 && meshes < 80, `parque fundido: ${meshes} meshes (draw calls sob controle)`);
  const names = [];
  park.group.traverse((o) => { if (o.name) names.push(o.name); });
  for (const name of ['ParqueEstrelaDoSul', 'RodaGigante', 'Carrossel', 'TorreDeQueda', 'BarcoViking']) {
    assert.ok(names.includes(name), `brinquedo ${name}`);
  }
  const wheel = park.group.getObjectByName('RodaGigante');
  const carousel = park.group.getObjectByName('Carrossel');
  const gondola = park.group.getObjectByName('TorreDeQueda');
  const ship = park.group.getObjectByName('BarcoViking');
  const detail = park.group.getObjectByName('ParqueDetalhe');
  park.update(2, { x: 408, z: 346 });
  const wheelA = wheel.rotation.x;
  const carouselA = carousel.rotation.y;
  const gondolaA = gondola.position.y;
  assert.ok(detail.visible, 'detalhe visível de perto');
  park.update(7, { x: 0, z: 0 });
  assert.notEqual(wheel.rotation.x, wheelA, 'roda-gigante gira');
  assert.notEqual(carousel.rotation.y, carouselA, 'carrossel gira');
  assert.notEqual(gondola.position.y, gondolaA, 'gôndola sobe/desce');
  assert.ok(Math.abs(ship.rotation.z) > 0.05, 'barco viking balança');
  assert.equal(detail.visible, false, 'LOD: detalhe some de longe (FPS)');
  // cabines contra-giram (ficam em pé)
  const cabin = wheel.children.find((c) => c.type === 'Group');
  assert.ok(cabin && Math.abs(cabin.rotation.x + wheel.rotation.x) < 1e-6, 'cabine em pé');
});

test('identidade v34 instala por cima da v33 preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="68"/);
  assert.match(manifest, /android:versionName="63.0-personagem-movimento-combate"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v63\.0 · Personagem, Movimento e Combate/);
  assert.match(read('package.json'), /63.0.0-personagem-movimento-combate/);
  const vc = Number(manifest.match(/android:versionCode="(\d+)"/)[1]);
  assert.ok(vc > 38, `versionCode ${vc} instala por cima da v33 (38)`);
  assert.match(read('src/scene.ts'), /buildAmusementPark/, 'parque na cena da Bermuda');
});
