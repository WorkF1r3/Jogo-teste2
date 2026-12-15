// v38: roupas arredondadas realistas (tecido seguindo o corpo),
// calça longa no guarda-roupa, detalhes e tênis com cadarço.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHumanTemplate, createHumanFigure } from '../src/characters.ts';
import {
  BOTTOM_STYLES, DEFAULT_WARDROBE, decodeWardrobe, encodeWardrobe,
  sanitizeWardrobe,
} from '../src/cosmetics.ts';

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

test('calça longa no guarda-roupa: salva, online e save antigo', () => {
  assert.deepEqual(BOTTOM_STYLES.map((b) => b.id), ['shorts', 'calca']);
  assert.equal(DEFAULT_WARDROBE.bottom, 'shorts');
  assert.equal(sanitizeWardrobe({ bottom: 'calca' }).bottom, 'calca');
  assert.equal(sanitizeWardrobe({ bottom: 'saia' }).bottom, 'shorts');
  assert.equal(sanitizeWardrobe({}).bottom, 'shorts'); // save antigo
  const code = encodeWardrobe(true, { ...DEFAULT_WARDROBE, bottom: 'calca' });
  assert.equal(decodeWardrobe(code).wardrobe.bottom, 'calca');
  // código online antigo (sem parte de baixo) continua válido
  assert.equal(decodeWardrobe('principal:branco:bege:preto').wardrobe.bottom, 'shorts');
  const main = read('src/main.ts');
  assert.match(main, /data-wardrobe-bottom/);
  assert.match(main, /Calça longa equipada/);
  assert.match(read('src/match.ts'), /bottom: Math\.abs\(colorIdx\) % 2/);
});

test('camisa/top arredondado: perfil ombro-peito-cintura, sem cilindro reto', async () => {
  const src = read('src/characters.ts');
  assert.match(src, /clothTube/);
  assert.match(src, /fabricShade/);
  assert.match(src, /clothRim/); // gola/decote/barra
  assert.match(src, /stitchLine/); // costuras
  for (const g of ['f', 'm']) {
    const fig = await figure(g, { wardrobe: { ...DEFAULT_WARDROBE } });
    const camisa = garment(fig, 'camisa');
    assert.ok(camisa.length >= 1, `${g} tem camisa`);
    // largura varia com a altura (perfil), não é tubo de raio único:
    // mede a meia-largura em faixas de y da peça do peito
    const chest = camisa[0];
    const pos = chest.geometry.attributes.position;
    const widthAt = (y0, y1) => {
      let w = 0;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        if (y >= y0 && y <= y1) w = Math.max(w, Math.abs(pos.getX(i)));
      }
      return w;
    };
    const peito = widthAt(-0.05, 0.03);
    const cintura = widthAt(-0.19, -0.13);
    const ombro = widthAt(0.13, 0.2);
    assert.ok(peito > cintura + 0.008, `${g} peito ${peito.toFixed(3)} > cintura ${cintura.toFixed(3)}`);
    assert.ok(peito > ombro + 0.02, `${g} peito ${peito.toFixed(3)} > ombro/gola ${ombro.toFixed(3)}`);
    // profundidade acompanha (frente do peito à frente da cintura)
    let front = 0;
    for (let i = 0; i < pos.count; i++) front = Math.max(front, pos.getZ(i));
    assert.ok(front > 0.12, `${g} frente do tecido ${front.toFixed(3)} cobre o peito`);
    // sombreamento de dobra: cores variam dentro da peça
    const col = chest.geometry.attributes.color;
    const shades = new Set();
    for (let i = 0; i < col.count; i += 7) shades.add(col.getX(i).toFixed(3));
    assert.ok(shades.size > 4, `${g} dobra sombreada por vértice (${shades.size} tons)`);
  }
  // masculino tem manga; feminina tem alça (sem manga)
  const m = await figure('m', { wardrobe: { ...DEFAULT_WARDROBE } });
  assert.equal(garment(m, 'manga').length, 2);
  const f = await figure('f', { wardrobe: { ...DEFAULT_WARDROBE } });
  assert.equal(garment(f, 'manga').length, 0);
});

test('calça longa cobre a canela; bermuda para na coxa', async () => {
  for (const g of ['f', 'm']) {
    const calca = await figure(g, {
      wardrobe: { ...DEFAULT_WARDROBE, bottom: 'calca' },
    });
    assert.equal(garment(calca, 'canela').length, 2, `${g} calça tem canela`);
    const shin = bounds(garment(calca, 'canela'));
    assert.ok(shin.min[1] < -0.4, `${g} bainha perto do tornozelo (${shin.min[1].toFixed(2)})`);
    const bermuda = await figure(g, {
      wardrobe: { ...DEFAULT_WARDROBE, bottom: 'shorts' },
    });
    assert.equal(garment(bermuda, 'canela').length, 0, `${g} bermuda sem canela`);
    const thigh = bounds(garment(bermuda, 'perna'));
    assert.ok(thigh.min[1] > -0.35, `${g} barra da bermuda na coxa (${thigh.min[1].toFixed(2)})`);
    // quadril com cinto/bolso: peça fundida com muitos triângulos de detalhe
    const hips = garment(calca, 'calca');
    assert.equal(hips.length, 1);
    assert.ok(hips[0].geometry.attributes.position.count > 3000,
      `${g} detalhes do quadril fundidos`);
  }
  const src = read('src/characters.ts');
  for (const detalhe of ['passantes do cinto', 'braguilha', 'bolso frontal',
    'bolso traseiro', 'vinco frontal', 'cadarço cruzado', 'biqueira']) {
    assert.ok(src.includes(detalhe), `detalhe: ${detalhe}`);
  }
});

test('cores grátis e base vestida continuam; FPS/draw calls sob controle', async () => {
  for (const g of ['f', 'm']) {
    const colorido = await figure(g, {
      wardrobe: { ...DEFAULT_WARDROBE, bottom: 'calca', shirt: 'verde', shorts: 'azul', shoes: 'vermelho' },
    });
    const camisa = garment(colorido, 'camisa')[0];
    const col = camisa.geometry.attributes.color;
    // verde dominante na camisa
    assert.ok(col.getY(0) > col.getX(0), `${g} camisa verde aplicada`);
    const base = await figure(g, {
      outfitEquipped: false,
      wardrobe: { ...DEFAULT_WARDROBE, bottom: 'calca' },
    });
    assert.ok(garment(base, 'camisa').length >= 1, `${g} base vestida (top/regata)`);
    assert.equal(garment(base, 'canela').length, 0, `${g} base é shorts apropriado`);
    assert.ok(garment(base, 'tenis').length === 2, `${g} tênis na base`);
    // draw calls: peças fundidas por osso, LOD não é mais pesado
    const lod = await figure(g, {
      lod: true, wardrobe: { ...DEFAULT_WARDROBE, bottom: 'calca' },
    });
    assert.ok(colorido.meshCount() <= 22, `${g} meshes ${colorido.meshCount()}`);
    assert.ok(lod.meshCount() <= colorido.meshCount(), `${g} LOD leve`);
    let tris = 0;
    lod.group.traverse((o) => {
      if (o.isMesh && o.userData.garment) {
        tris += o.geometry.attributes.position.count / 3;
      }
    });
    assert.ok(tris < 14000, `${g} triângulos de roupa LOD ${Math.round(tris)}`);
  }
});

test('versão v38 e identidade de instalação', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /versionCode="55"/);
  assert.match(manifest, /50.0-hangar-arredondado-sem-rotatoria/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('src/main.ts'), /v50\.0/);
});
