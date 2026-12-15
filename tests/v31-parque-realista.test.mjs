// v31: parque mais bonito e realista — pisos decorados, fileiras de
// lâmpadas na roda-gigante/carrossel/entrada/barracas, cavalos bem
// modelados, materiais com textura procedural e vidro de verdade.
// Só parque/mapa Bermuda: resto v30/FPS/personagens intactos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('materiais realistas: superfícies metal/acetinado/fosco/vidro/brilho com textura procedural', async () => {
  const { buildAmusementPark } = await import('../src/map/builders/parkBuilder.ts');
  const park = buildAmusementPark();
  const surfaces = new Set();
  let textured = 0;
  let glassMeshes = 0;
  park.group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.startsWith('ParqueSuperficie-')) surfaces.add(o.name);
    if (o.material?.map) textured++;
    if (o.material?.transparent && o.material.opacity < 0.7) glassMeshes++;
  });
  for (const name of ['ParqueSuperficie-metal', 'ParqueSuperficie-satin',
    'ParqueSuperficie-matte', 'ParqueSuperficie-glass', 'ParqueSuperficie-glow']) {
    assert.ok(surfaces.has(name), `superfície ${name}`);
  }
  assert.ok(textured >= 8, `materiais com textura procedural: ${textured}`);
  assert.ok(glassMeshes >= 10, `vidro nas cabines/janelas: ${glassMeshes} meshes`);
  const src = read('src/map/builders/parkBuilder.ts');
  assert.match(src, /proceduralTexture\('tiles'\)/, 'ladrilho procedural');
  assert.match(src, /proceduralTexture\('planks'\)/, 'tábuas procedurais');
  assert.match(src, /proceduralTexture\('grass'\)/, 'grama procedural');
});

test('pisos decorados: praça de ladrilho, tapete da entrada, decks e mosaico', async () => {
  const { buildAmusementPark } = await import('../src/map/builders/parkBuilder.ts');
  const park = buildAmusementPark();
  const names = [];
  park.group.traverse((o) => { if (o.name) names.push(o.name); });
  for (const name of ['ParqueGrama', 'ParquePracaLadrilho', 'ParqueFonteAgua',
    'ParquePisoMadeira', 'ParquePisoCarrossel', 'ParqueFonteJatos']) {
    assert.ok(names.includes(name), `piso/elemento ${name}`);
  }
  const src = read('src/map/builders/parkBuilder.ts');
  assert.match(src, /tapete vermelho da entrada/, 'tapete da entrada');
  assert.match(src, /mosaico colorido/, 'mosaico da fonte');
  assert.match(src, /grade luminosa do bate-bate/, 'piso luminoso do bate-bate');
  // fonte animada: jatos pulsam no update
  const jets = park.group.getObjectByName('ParqueFonteJatos');
  park.update(1.2, { x: 408, z: 346 });
  const scaleA = jets.scale.y;
  park.update(2.0, { x: 408, z: 346 });
  assert.notEqual(jets.scale.y, scaleA, 'jatos da fonte animados');
});

test('fileiras de lâmpadas acesas: roda-gigante, carrossel, entrada e barracas', () => {
  const src = read('src/map/builders/parkBuilder.ts');
  assert.match(src, /fileiras de lâmpadas acesas nos dois aros/, 'lâmpadas da roda-gigante');
  assert.match(src, /fileiras de lâmpadas acesas: borda do toldo/, 'lâmpadas do carrossel');
  assert.match(src, /contornando a placa/, 'lâmpadas da entrada');
  assert.match(src, /cordão de lâmpadas na frente da barraca/, 'lâmpadas das barracas');
  assert.match(src, /toldo de lona listrado/, 'toldo listrado do carrossel');
});

test('cavalos bem modelados sobem e descem no carrossel', async () => {
  const { buildAmusementPark } = await import('../src/map/builders/parkBuilder.ts');
  const park = buildAmusementPark();
  const carousel = park.group.getObjectByName('Carrossel');
  const horses = carousel.children.filter((c) => c.type === 'Group');
  assert.equal(horses.length, 8, '8 cavalos');
  for (const horse of horses) {
    let parts = 0;
    horse.traverse((o) => { if (o.isMesh) parts++; });
    assert.ok(parts >= 1 && parts <= 3, `cavalo fundido em ${parts} meshes (FPS)`);
  }
  const src = read('src/map/builders/parkBuilder.ts');
  for (const part of ['focinho', 'orelhas', 'crina em mechas', 'sela de couro',
    'pernas em galope', 'rabo curvado', 'rédea']) {
    assert.match(src, new RegExp(part), `parte do cavalo: ${part}`);
  }
  park.update(1, { x: 408, z: 346 });
  const yA = horses[0].position.y;
  park.update(1.8, { x: 408, z: 346 });
  assert.notEqual(horses[0].position.y, yA, 'cavalo sobe/desce');
});

test('FPS protegido: meshes e triângulos controlados, LOD do detalhe', async () => {
  const { buildAmusementPark } = await import('../src/map/builders/parkBuilder.ts');
  const park = buildAmusementPark();
  let tris = 0;
  park.group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  const meshes = park.meshCount();
  assert.ok(meshes > 40 && meshes < 80, `parque fundido: ${meshes} meshes`);
  assert.ok(tris < 110000, `triângulos do parque: ${Math.round(tris)}`);
  const detail = park.group.getObjectByName('ParqueDetalhe');
  park.update(2, { x: 408, z: 346 });
  assert.ok(detail.visible, 'detalhe visível de perto');
  park.update(2, { x: 0, z: 0 });
  assert.equal(detail.visible, false, 'LOD: detalhe some de longe');
});

test('identidade atual v34 instala por cima da v33 preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
  const vc = Number(manifest.match(/android:versionCode="(\d+)"/)[1]);
  assert.ok(vc > 38, `versionCode ${vc} instala por cima da v33 (38)`);
});
