// v39: chapéu realista no guarda-roupa, capacete arredondado
// seguindo o crânio e colete loot nv1/2/3 rente ao torso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHumanTemplate, createHumanFigure } from '../src/characters.ts';
import {
  DEFAULT_WARDROBE, HAT_STYLES, decodeWardrobe, encodeWardrobe,
  sanitizeWardrobe,
} from '../src/cosmetics.ts';
import {
  rollLootKind, vestDamageReduction, vestLevelOfKind, vestShieldOfLevel,
} from '../src/matchLogic.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
async function figure(gender, opts = {}) {
  const file = gender === 'f' ? 'public/models/aurora.glb' : 'public/models/atlas.glb';
  const data = readFileSync(new URL(`../${file}`, import.meta.url));
  const tpl = await parseHumanTemplate(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  return createHumanFigure(tpl, gender, opts);
}
function garment(fig, name) {
  const out = [];
  fig.group.traverse((o) => {
    if (o.isMesh && o.userData.garment && o.name === name) out.push(o);
  });
  return out;
}
function bounds(meshes) {
  const min = [1e9, 1e9, 1e9]; const max = [-1e9, -1e9, -1e9];
  for (const m of meshes) {
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox;
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], b.min.getComponent(i));
      max[i] = Math.max(max[i], b.max.getComponent(i));
    }
  }
  return { min, max, size: max.map((v, i) => v - min[i]) };
}

test('chapéu grátis: estilos, cor, salva, online e save antigo', () => {
  assert.deepEqual(HAT_STYLES.map((h) => h.id),
    ['nenhum', 'bone', 'bucket', 'aba', 'gorro']);
  assert.equal(DEFAULT_WARDROBE.hat, 'nenhum');
  assert.equal(sanitizeWardrobe({ hat: 'bone', hatColor: 'azul' }).hat, 'bone');
  assert.equal(sanitizeWardrobe({ hat: 'coroa' }).hat, 'nenhum');
  assert.equal(sanitizeWardrobe({}).hat, 'nenhum'); // save antigo
  const code = encodeWardrobe(true,
    { ...DEFAULT_WARDROBE, hat: 'aba', hatColor: 'bege' });
  assert.equal(decodeWardrobe(code).wardrobe.hat, 'aba');
  assert.equal(decodeWardrobe(code).wardrobe.hatColor, 'bege');
  assert.equal(decodeWardrobe('principal:branco:bege:preto').wardrobe.hat, 'nenhum');
  const main = read('src/main.ts');
  assert.match(main, /data-wardrobe-hat/);
  assert.match(main, /Chapéu equipado/);
});

test('chapéu arredondado encaixa na cabeça; capacete cobre o chapéu', async () => {
  for (const g of ['f', 'm']) {
    for (const hat of ['bone', 'bucket', 'aba', 'gorro']) {
      const fig = await figure(g, {
        wardrobe: { ...DEFAULT_WARDROBE, hat, hatColor: 'verde' },
      });
      const chapeu = garment(fig, 'chapeu');
      assert.equal(chapeu.length, 1, `${g} ${hat} peça fundida`);
      const b = bounds(chapeu);
      assert.ok(b.max[1] > 0.2, `${g} ${hat} copa acima da testa (${b.max[1].toFixed(2)})`);
      assert.ok(b.min[1] > 0.05, `${g} ${hat} não tapa os olhos (${b.min[1].toFixed(2)})`);
      assert.ok(b.size[0] > 0.2, `${g} ${hat} largura da copa/aba`);
      assert.ok(chapeu[0].geometry.attributes.position.count > 900,
        `${g} ${hat} detalhes fundidos`);
    }
    const sem = await figure(g, { wardrobe: { ...DEFAULT_WARDROBE } });
    assert.equal(garment(sem, 'chapeu').length, 0, `${g} sem chapéu = limpo`);
    const comCapacete = await figure(g, {
      wardrobe: { ...DEFAULT_WARDROBE, hat: 'bone' }, helmetLevel: 2,
    });
    assert.equal(garment(comCapacete, 'chapeu').length, 0,
      `${g} capacete substitui o chapéu`);
    assert.equal(garment(comCapacete, 'capacete').length, 1);
  }
  const src = read('src/characters.ts');
  for (const detalhe of ['aba curva', 'faixa traseira', 'aba caída',
    'vinco do topo', 'barra dobrada canelada', 'pompom']) {
    assert.ok(src.includes(detalhe), `chapéu: ${detalhe}`);
  }
});

test('capacete nv1/2/3 segue o crânio, sem bolha', async () => {
  for (const g of ['f', 'm']) {
    let prevTris = 0;
    for (const lv of [1, 2, 3]) {
      const fig = await figure(g, { helmetLevel: lv });
      const cap = garment(fig, 'capacete');
      assert.equal(cap.length, 1, `${g} capacete nv${lv}`);
      const b = bounds(cap);
      // rente à cabeça: largura ~26cm, topo logo acima do crânio,
      // frente sem avançar sobre o rosto (sem bolha/visor redondo)
      assert.ok(b.size[0] > 0.22 && b.size[0] < 0.3,
        `${g} nv${lv} largura ${b.size[0].toFixed(2)}`);
      assert.ok(b.max[1] > 0.23 && b.max[1] < 0.3,
        `${g} nv${lv} topo ${b.max[1].toFixed(2)}`);
      assert.ok(b.max[2] < 0.19, `${g} nv${lv} frente ${b.max[2].toFixed(2)} sem bolha`);
      const tris = cap[0].geometry.attributes.position.count / 3;
      assert.ok(tris > prevTris, `${g} nv${lv} mais detalhe que o anterior`);
      prevTris = tris;
    }
    const sem = await figure(g, {});
    assert.equal(garment(sem, 'capacete').length, 0, `${g} sem loot = limpo`);
  }
  const src = read('src/characters.ts');
  for (const detalhe of ['saia do casco', 'nervura central', 'trilho lateral',
    'proteção de nuca', 'viseira RETA', 'fita do queixo']) {
    assert.ok(src.includes(detalhe), `capacete: ${detalhe}`);
  }
});

test('colete loot nv1/2/3: lógica, dano e loot', () => {
  assert.equal(vestLevelOfKind('vest1'), 1);
  assert.equal(vestLevelOfKind('vest2'), 2);
  assert.equal(vestLevelOfKind('vest3'), 3);
  assert.equal(vestLevelOfKind('vest'), 1); // legado
  assert.deepEqual([1, 2, 3].map(vestShieldOfLevel), [50, 75, 100]);
  assert.deepEqual([1, 2, 3].map(vestDamageReduction), [0.1, 0.18, 0.28]);
  const kinds = new Set();
  for (let i = 0; i < 2000; i++) kinds.add(rollLootKind(() => i / 2000));
  for (const k of ['vest1', 'vest2', 'vest3']) assert.ok(kinds.has(k), `loot ${k}`);
  const match = read('src/match.ts');
  assert.match(match, /vestDamageReduction\(bot\.vestLevel/);
  assert.match(match, /vestDamageReduction\(this\.vestLevel\)/);
  assert.match(match, /setVest\(level\)/);
  assert.match(match, /entity\.vest/);
});

test('colete rente ao torso: placas, alças, bolsos, sem atravessar', async () => {
  for (const g of ['f', 'm']) {
    let prevTris = 0;
    for (const lv of [1, 2, 3]) {
      const fig = await figure(g, { vestLevel: lv });
      const colete = garment(fig, 'colete');
      assert.ok(colete.length >= 1, `${g} colete nv${lv}`);
      const chest = colete[0];
      const b = bounds([chest]);
      // segue o torso: mais largo que a camisa, sem virar caixa
      assert.ok(b.size[0] > 0.36 && b.size[0] < 0.5,
        `${g} nv${lv} largura ${b.size[0].toFixed(2)}`);
      assert.ok(b.max[2] > 0.15, `${g} nv${lv} placa frontal cobre o peito`);
      assert.ok(b.min[2] < -0.14, `${g} nv${lv} placa traseira cobre as costas`);
      let tris = 0;
      for (const m of colete) tris += m.geometry.attributes.position.count / 3;
      assert.ok(tris > prevTris, `${g} nv${lv} mais detalhe que o anterior`);
      prevTris = tris;
      // pose andando/mirando não quebra nem some com o colete
      fig.pose(1.2, 1, 1);
      fig.pose(1.5, 0.4, 0, false, { stance: 'crouch' });
      assert.ok(garment(fig, 'colete').length >= 1);
    }
    const sem = await figure(g, {});
    assert.equal(garment(sem, 'colete').length, 0, `${g} sem loot = sem colete`);
    const lod = await figure(g, {
      lod: true, vestLevel: 3, helmetLevel: 3,
      wardrobe: { ...DEFAULT_WARDROBE, bottom: 'calca' },
    });
    assert.ok(lod.meshCount() <= 26, `${g} meshes LOD ${lod.meshCount()}`);
  }
  const src = read('src/characters.ts');
  for (const detalhe of ['placas curvas segmentadas', 'alças de ombro acolchoadas',
    'faixa lateral de ajuste', 'bolsos dianteiros', 'gola protetora', 'ombreira']) {
    assert.ok(src.includes(detalhe), `colete: ${detalhe}`);
  }
});

test('versão v39 e identidade de instalação', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /versionCode="52"/);
  assert.match(manifest, /47.0-duas-principais-pistola-mini-uzi/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('src/main.ts'), /v47\.0/);
});
