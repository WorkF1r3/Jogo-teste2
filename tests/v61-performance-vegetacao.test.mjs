// v61: performance — vegetação por célula (frustum culling), geometria sem
// atributo inútil, catraca do automático que sobe de volta, pacing 90@120Hz,
// fraco nascendo com meta alcançável, LOD de bot pelo degrau real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import {
  AUTO_QUALITY_STEPS, AutoQualityController, FramePacer,
  effectiveFrameRateTarget, nextResolutionScale, qualityStepFor,
} from '../src/perfLogic.ts';
import {
  materialUsesUv, materialUsesVertexColors, mergeStaticGroupMeshes,
} from '../src/map/builders/meshOptimizer.ts';
import { generateWorldBlueprint } from '../src/map/worldData.ts';
import { buildEnvironmentProps } from '../src/map/builders/propsBuilder.ts';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');

test('v61 identidade vc66 instala por cima, landscape', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /android:versionCode="68"/);
  assert.match(m, /63\.0-personagem-movimento-combate/);
  assert.match(m, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(m, /sensorLandscape/);
  assert.ok(read('src/main.ts').includes('v63.0 · Personagem, Movimento e Combate'));
});

function stubTextures() {
  const cache = new Map();
  return new Proxy({}, {
    get: (_t, k) => {
      if (k === 'dispose') return () => {};
      if (!cache.has(k)) cache.set(k, new THREE.Texture());
      return cache.get(k);
    },
  });
}

generateWorldBlueprint(undefined, 'bermuda');
const props = buildEnvironmentProps(stubTextures());
const vegMeshes = [];
props.group.traverse((o) => { if (o.isInstancedMesh) vegMeshes.push(o); });
const trisOf = (m) => ((m.geometry.index
  ? m.geometry.index.count : m.geometry.attributes.position.count) / 3) * m.count;

test('v61 vegetação por célula: nenhuma instância perdida/duplicada', () => {
  assert.ok(vegMeshes.length > 100, `células: ${vegMeshes.length} meshes instanciados`);
  const byCat = {};
  for (const m of vegMeshes) {
    assert.ok(m.boundingSphere.radius < 160,
      `${m.name} raio ${m.boundingSphere.radius.toFixed(0)}m (antes 410-515m)`);
    byCat[m.userData.vegCategory] = (byCat[m.userData.vegCategory] ?? 0) + m.userData.vegMax;
  }
  // tronco+copa contam 2x (mesma planta, 2 partes)
  assert.equal(byCat.grass, 6500);
  assert.equal(byCat.hardwood, 290 * 2);
  assert.equal(byCat.palm, 218 * 2);
  assert.equal(byCat.fern, 240);
  assert.equal(byCat.bush, 220);
  assert.equal(byCat.rock, 63);
  const totalTris = vegMeshes.reduce((s, m) => s + trisOf(m), 0);
  assert.ok(Math.abs(totalTris - 404420) < 1, `tris totais ${totalTris} = v60 (visual igual)`);
  // posições da grama únicas (sem duplicar ao partir)
  const seen = new Set();
  const mat4 = new THREE.Matrix4();
  for (const m of vegMeshes.filter((x) => x.userData.vegCategory === 'grass')) {
    for (let i = 0; i < m.userData.vegMax; i++) {
      m.getMatrixAt(i, mat4);
      seen.add(`${mat4.elements[12].toFixed(2)},${mat4.elements[14].toFixed(2)}`);
    }
  }
  assert.equal(seen.size, 6500, '6500 tufos únicos');
});

test('v61 frustum: olhar p/ um lado não desenha a ilha inteira', () => {
  props.setDensity(1);
  props.group.updateMatrixWorld(true);
  const total = vegMeshes.reduce((s, m) => s + trisOf(m), 0);
  for (const [x, z, ang] of [[0, 0, 0], [0, 0, Math.PI], [-200, 100, 1], [200, -100, 2]]) {
    const cam = new THREE.PerspectiveCamera(58, 2.2, 0.3, 1850);
    cam.position.set(x, 8, z);
    cam.lookAt(x + Math.sin(ang) * 100, 4, z + Math.cos(ang) * 100);
    cam.updateMatrixWorld(true);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let drawn = 0;
    for (const m of vegMeshes) {
      const sphere = m.boundingSphere.clone().applyMatrix4(m.matrixWorld);
      if (frustum.intersectsSphere(sphere)) drawn += trisOf(m);
    }
    // pior ponto medido 71% do total; média dos pontos -57%
    assert.ok(drawn < total * 0.75, `desenhado ${drawn} de ${total} em ${x},${z}`);
    assert.ok(drawn > 0, 'alguma vegetação visível');
  }
});

test('v61 densidade em todas as categorias, colisor acompanha a árvore', () => {
  props.setDensity(1);
  assert.ok(vegMeshes.every((m) => m.count === m.userData.vegMax));
  assert.ok(props.colliders.every((c) => !c.disabled), 'Ultra: tudo colide');
  props.setDensity(0.18); // Mínimo
  const minTris = vegMeshes.reduce((s, m) => s + trisOf(m), 0);
  assert.ok(minTris < 150000, `Mínimo ${minTris} tris (antes 230.336)`);
  const grass = vegMeshes.filter((m) => m.userData.vegCategory === 'grass')
    .reduce((s, m) => s + m.count, 0);
  assert.ok(grass > 900 && grass < 1500, `grama no Mínimo: ${grass}`);
  const trees = vegMeshes.filter((m) => m.userData.vegCategory === 'hardwood');
  const visibleTrees = trees.reduce((s, m) => s + m.count, 0) / 2;
  assert.ok(visibleTrees >= 130 && visibleTrees <= 160,
    `árvores no Mínimo (piso 0,5): ${visibleTrees} de 290`);
  const disabledTrees = props.colliders
    .filter((c) => c.tag?.startsWith('tree-hw-') && c.disabled).length;
  assert.equal(disabledTrees, 290 - visibleTrees,
    'árvore escondida = colisor desligado (sem parede invisível)');
  props.setDensity(1);
  assert.ok(props.colliders.every((c) => !c.disabled), 'voltar p/ Ultra religa colisores');
});

function mergedAttrs(build) {
  const g = new THREE.Group();
  build(g);
  mergeStaticGroupMeshes(g);
  const meshes = [];
  g.traverse((o) => { if (o.isMesh) meshes.push(o); });
  return meshes;
}

test('v61 geometria: atributo só quando o material lê', () => {
  const plain = new THREE.MeshStandardMaterial({ color: 0xff0000 });
  assert.equal(materialUsesUv(plain), false);
  assert.equal(materialUsesVertexColors(plain), false);
  const [a] = mergedAttrs((g) => {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), plain));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), plain));
  });
  assert.deepEqual(Object.keys(a.geometry.attributes).sort(), ['normal', 'position'],
    'sem color branco nem uv zerado');

  const tex = new THREE.Texture();
  const mapped = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex });
  assert.equal(materialUsesUv(mapped), true);
  const [b] = mergedAttrs((g) => g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mapped)));
  assert.ok(b.geometry.attributes.uv, 'com mapa mantém uv');
  assert.equal(b.geometry.attributes.color, undefined, 'sem vertexColors não emite color');

  const vc = new THREE.MeshStandardMaterial({ vertexColors: true });
  const colored = new THREE.BoxGeometry(1, 1, 1);
  colored.setAttribute('color', new THREE.BufferAttribute(
    new Float32Array(colored.attributes.position.count * 3).fill(0.5), 3));
  const [c] = mergedAttrs((g) => {
    g.add(new THREE.Mesh(colored, vc));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), vc)); // sem color: ganha branco
  });
  assert.ok(c.geometry.attributes.color, 'vertexColors mantém color (merge misto ok)');
  assert.equal(c.geometry.attributes.uv, undefined);

  // keepUv: veículo queimado troca p/ material texturizado depois
  const g2 = new THREE.Group();
  g2.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), plain));
  mergeStaticGroupMeshes(g2, undefined, 0, { keepUv: true });
  let kept;
  g2.traverse((o) => { if (o.isMesh) kept = o; });
  assert.ok(kept.geometry.attributes.uv, 'keepUv preserva uv');
  assert.equal(kept.geometry.attributes.color, undefined);

  // merge duplo (estruturas fundem 2x) não re-adiciona atributo
  const g3 = new THREE.Group();
  g3.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), plain));
  mergeStaticGroupMeshes(g3);
  mergeStaticGroupMeshes(g3);
  let again;
  g3.traverse((o) => { if (o.isMesh) again = o; });
  assert.deepEqual(Object.keys(again.geometry.attributes).sort(), ['normal', 'position']);
});

test('v61 pacing: 90 em tela 120Hz rende ~90, 60 em 90Hz rende ~60', () => {
  const simulate = (target, hz, seconds = 4) => {
    const pacer = new FramePacer();
    let rendered = 0;
    const ticks = Math.floor(hz * seconds);
    for (let i = 0; i <= ticks; i++) {
      if (pacer.shouldRender((i * 1000) / hz, target)) rendered++;
    }
    return rendered / seconds;
  };
  assert.ok(Math.abs(simulate(90, 120) - 90) <= 2, `90@120 = ${simulate(90, 120)}`);
  assert.ok(Math.abs(simulate(60, 90) - 60) <= 2, `60@90 = ${simulate(60, 90)}`);
  assert.ok(Math.abs(simulate(120, 120) - 120) <= 2);
  assert.ok(Math.abs(simulate(60, 60) - 60) <= 2);
  assert.ok(Math.abs(simulate(30, 60) - 30) <= 2);
  assert.ok(Math.abs(simulate(120, 60) - 60) <= 2, 'tela 60 limita a 60');
});

test('v61 catraca: automático sobe de volta e alcança o Ultra', () => {
  // nasce no Alto mirando 120, sustentando a meta com folga -> Ultra
  const c = new AutoQualityController(3);
  for (let i = 0; i < 3; i++) c.update(120, 120, false, 4, 4);
  assert.equal(c.step, 4, 'Ultra alcançável no automático');
  // queda transitória desce, recuperação sobe de volta
  const d = new AutoQualityController(3);
  d.update(90, 120, false, 4, 7); // 75% da meta
  assert.equal(d.step, 2, 'caiu p/ Médio');
  for (let i = 0; i < 3; i++) d.update(120, 120, false, 4, 4);
  assert.equal(d.step, 3, 'voltou p/ Alto sozinho');
  // emergência continua descendo 2
  const e = new AutoQualityController(3);
  e.update(20, 120, false, 4, 20);
  assert.equal(e.step, 1, '20 FPS: desce 2');
  // sem folga de CPU não sonda (frame cheio mesmo na meta)
  const f = new AutoQualityController(3);
  for (let i = 0; i < 6; i++) f.update(120, 120, false, 4, 8.2);
  assert.equal(f.step, 3, 'CPU cheia: não sobe');
  // sonda que falha espera (backoff) em vez de oscilar
  const g = new AutoQualityController(2);
  for (let i = 0; i < 3; i++) g.update(120, 120, false, 4, 4);
  assert.equal(g.step, 3, 'sondou Alto');
  g.update(90, 120, false, 4, 7);
  assert.equal(g.step, 2, 'sonda falhou, voltou');
  for (let i = 0; i < 3; i++) g.update(120, 120, false, 4, 4);
  assert.equal(g.step, 2, 'cooldown: não oscila');
  for (let i = 0; i < 8; i++) g.update(120, 120, false, 4, 4);
  assert.ok(g.step >= 3, 'depois do cooldown sonda de novo');
  // teto do perfil/saver respeitado na subida
  const h = new AutoQualityController(2);
  for (let i = 0; i < 6; i++) h.update(30, 30, false, 2, 10);
  assert.equal(h.step, 2, 'fraco não passa do Médio');
});

test('v61 meta efetiva, resolução recupera na meta, LOD de bot por degrau', () => {
  assert.equal(effectiveFrameRateTarget(120, false, 60), 60, 'tela 60 não mira 120');
  assert.equal(effectiveFrameRateTarget(120, true, 120), 90, 'saver capa 90');
  assert.equal(effectiveFrameRateTarget(90, false, 120), 90);
  assert.equal(effectiveFrameRateTarget(30, false, 60), 30);
  assert.equal(nextResolutionScale(0.8, 120, 120), 0.85, 'sustentar a meta recupera escala');
  assert.deepEqual(AUTO_QUALITY_STEPS.map((s) => s.botLodDistance), [95, 120, 160, 190, 240]);
  assert.equal(qualityStepFor('auto', 0).botLodDistance, 95, 'auto Mínimo: bot 95m');
  assert.equal(qualityStepFor('auto', 4).botLodDistance, 240, 'auto Ultra: bot 240m');
  const match = read('src/match.ts');
  assert.match(match, /botLodDistance/, 'match usa LOD do degrau efetivo');
  assert.match(match, /tracerPool/, 'tracer em pool');
  const scene = read('src/scene.ts');
  assert.match(scene, /effectiveFrameRateTarget/);
  assert.match(scene, /workMsEma/, 'folga de tempo de frame medida');
});

test('v61 fraco nasce com meta alcançável (30), forte 120', async () => {
  globalThis.localStorage = {
    store: {},
    getItem(k) { return this.store[k] ?? null; },
    setItem(k, v) { this.store[k] = String(v); },
    removeItem(k) { delete this.store[k]; },
  };
  const { loadSettings } = await import('../src/store.ts');
  assert.equal(loadSettings('fraco').frameRate, 30);
  assert.equal(loadSettings('medio').frameRate, 60);
  assert.equal(loadSettings('forte').frameRate, 120);
  const main = read('src/main.ts');
  assert.match(main, /loadSettings\(deviceProfile\)/, 'main passa o perfil');
  assert.match(main, /suggestedFrameRate\(deviceProfile\)/, 'reset usa meta do perfil');
});
