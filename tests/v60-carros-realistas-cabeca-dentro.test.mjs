// v60: cabeça dentro do carro (medido na bbox real dos modelos)
// + carros mais realistas sem draw call novo por detalhe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';
import { parseHumanTemplate, createHumanFigure } from '../src/characters.ts';
import {
  vehicleSeats, vehicleSeatFit, vehicleDriverSeat,
} from '../src/map/worldData.ts';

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

test('v60 cabeça dentro do teto e cotovelo dentro do vidro (bbox real)', async () => {
  for (const [gender, file] of [['f', 'aurora'], ['m', 'atlas']]) {
    const buf = readFileSync(join(root, `public/models/${file}.glb`));
    const tpl = await parseHumanTemplate(
      buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
    for (const kind of ['sports', 'pickup', 'jeep', 'tuktuk', 'truck', 'helicopter', 'fighter']) {
      const fit = vehicleSeatFit(kind);
      vehicleSeats(kind).forEach((seat, i) => {
        if (kind === 'pickup' && i >= 2) return; // caçamba aberta, sem teto
        const fig = createHumanFigure(tpl, gender, { helmetLevel: 3 });
        fig.pose(1, 0, 0, false, {
          seated: true, seatedLean: fit.lean, seatedDriver: i === 0,
          speedMps: 0, holdingWeapon: false,
        });
        fig.group.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(fig.group);
        const headTop = seat.y - fit.originDrop + box.max.y;
        assert.ok(headTop <= fit.roofY - 0.05,
          `${gender} ${kind} lugar ${i}: cabeça ${headTop.toFixed(2)} x teto ${fit.roofY}`);
        const halfW = Math.max(
          Math.abs(seat.x + box.min.x), Math.abs(seat.x + box.max.x));
        assert.ok(halfW <= fit.glassHalfWidth,
          `${gender} ${kind} lugar ${i}: largura ${halfW.toFixed(2)} x vidro ${fit.glassHalfWidth}`);
        assert.ok(seat.y - fit.originDrop + box.min.y >= -0.06,
          `${gender} ${kind} lugar ${i}: pé abaixo do chão`);
      });
    }
  }
  // esportivo continua baixo (não virou gigante) e motorista = assento 0
  assert.ok(vehicleSeatFit('sports').roofY <= 1.55, 'esportivo baixo');
  assert.deepEqual(vehicleDriverSeat('jeep'), vehicleSeats('jeep')[0]);
  assert.deepEqual(vehicleDriverSeat('sports'), vehicleSeats('sports')[0]);
});

test('v60 detalhes realistas fundidos, sem draw call por detalhe', () => {
  const b = read('src/map/builders/vehiclesBuilder.ts');
  assert.match(b, /addCarRealismDetails/, 'helper de detalhes');
  assert.equal((b.match(/addCarRealismDetails\(staticGroup/g) ?? []).length, 5,
    'esportivo/pickup/jeep/tuktuk/caminhão detalhados');
  for (const frag of ['costura da porta', 'grade com filetes', 'painel: topo',
    'costura dos bancos', 'forro de porta', 'DRL']) {
    assert.ok(b.includes(frag), frag);
  }
  assert.match(b, /mergeStaticGroupMeshes\(\s*staticGroup/, 'detalhe entra no merge');
  assert.match(b, /for \(let s = 0; s < 5; s\+\+\)/, 'roda de 5 raios');
  const match = read('src/match.ts');
  assert.match(match, /seatedDriver: true/, 'motorista mãos no volante');
  assert.match(match, /vehicleSeatFit\(v\.def\.kind\)\.lean/, 'reclinação por modelo');
  assert.ok(!match.includes('seat.y - 1.02'), 'sem drop fixo antigo');
});

test('v60 pintura metálica, Ultra pesado, movimento e nado', () => {
  const b = read('src/map/builders/vehiclesBuilder.ts');
  assert.match(b, /metalness: isGlossy \? 0\.68/, 'pintura metálica');
  assert.match(b, /envMapIntensity: 1\.35/, 'reflexo metalizado');
  const perf = read('src/perfLogic.ts');
  assert.match(perf, /id: 'ultra', pixelRatio: 2\.0.*shadowMapSize: 2560/, 'Ultra pesado');
  const scene = read('src/scene.ts');
  assert.match(scene, /ultra' \? 0\.92/, 'IBL forte no Ultra');
  const ch = read('src/characters.ts');
  for (const frag of ['Crawl na superfície', 'respiração: cabeça vira',
    'ondulação', 'ombro contraroda o quadril', 'balanço lateral do quadril']) {
    assert.ok(ch.includes(frag), frag);
  }
});
