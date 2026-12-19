// v23: Erick mandou referência — feminina adulta alta/magra, cabelo preso,
// top branco, shorts bege com cinto, tênis preto. Modelo CC0 realista
// rigado por código, sem copiar o asset da referência.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { HERO_PROPORTIONS, AURORA_MODEL } from '../src/hero.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function parseGlb(path) {
  const d = readFileSync(new URL(`../${path}`, import.meta.url));
  assert.equal(d.readUInt32LE(0), 0x46546c67, 'magic glTF');
  const ln = d.readUInt32LE(12);
  return { json: JSON.parse(d.subarray(20, 20 + ln).toString('utf8')), bytes: d.length };
}

test('modelo Aurora: adulta alta/magra, rigada, leve p/ FPS', () => {
  assert.equal(AURORA_MODEL, 'models/aurora.glb');
  const path = 'public/models/aurora.glb';
  assert.ok(existsSync(new URL(`../${path}`, import.meta.url)));
  assert.ok(statSync(new URL(`../${path}`, import.meta.url)).size < 2_200_000, 'APK sob controle');
  const { json } = parseGlb(path);
  const extras = json.asset.extras;
  assert.ok(extras.heightM >= 1.75 && extras.heightM <= 1.85, `altura ${extras.heightM}m`);
  assert.ok(extras.headsTall >= 6.8, 'proporção adulta, não chibi/anão');
  assert.ok(extras.triangles <= 26000, `triângulos ${extras.triangles} (FPS)`);
  assert.equal(extras.license, 'CC0 1.0');
  const pos = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
  assert.ok(pos.max[1] - pos.min[1] >= 1.75);
  assert.ok(pos.max[0] - pos.min[0] < 0.9, 'magra, sem bloco');
  const boneNames = json.nodes.map((n) => n.name);
  for (const b of ['hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'forearmL', 'handL',
    'upperArmR', 'forearmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR']) {
    assert.ok(boneNames.includes(b), `osso ${b}`);
  }
  assert.equal(json.skins[0].joints.length, 17);
  assert.ok(json.meshes[0].primitives[0].attributes.JOINTS_0 !== undefined);
  assert.ok(json.meshes[0].primitives[0].attributes.WEIGHTS_0 !== undefined);
  assert.ok(HERO_PROPORTIONS.heightM >= 1.75 && HERO_PROPORTIONS.legLengthM >= 1.0, 'pernas longas');
});

test('visual da referência + animações completas no código', () => {
  const hero = read('src/hero.ts') + read('src/characters.ts');
  assert.match(hero, /shorts bege/);
  assert.match(hero, /tênis preto/);
  assert.match(hero, /cinto preto/);
  assert.doesNotMatch(hero, /capePieces/, 'v34: sem capa/skin fantasia');
  assert.match(hero, /helmetPieces/, 'capacete encaixado');
  assert.match(hero, /backpackPieces/, 'mochila realista atrás');
  assert.match(hero, /swimming/, 'nado animado');
  assert.match(hero, /swimming/);
  for (const action of ['punch', 'throw', 'jump', 'cheer']) { // v63 shoot = kick contínuo
    assert.match(hero, new RegExp(`action\\.name === '${action}'`), `ação ${action}`);
  }
  assert.match(hero, /arma na mão DIREITA de verdade/);
  assert.doesNotMatch(hero, /createKayKitFigure\(/, 'chibi fora');
  const credits = read('CREDITOS-ASSETS.md');
  assert.match(credits, /Woman Base Mesh/);
  assert.match(credits, /CC0 1\.0/);
  assert.match(credits, /NÃO foram copiados/);
  const match = read('src/match.ts');
  assert.match(match, /this\.swimming\);/, 'partida passa nado p/ heroína');
  assert.match(match, /bot-humano/);
});

test('masculino Atlas no mesmo formato + seleção feminina/masculino', async () => {
  const { ATLAS_MODEL } = await import('../src/hero.ts');
  const { CHARACTERS } = await import('../src/progression.ts');
  assert.equal(ATLAS_MODEL, 'models/atlas.glb');
  const { json } = parseGlb('public/models/atlas.glb');
  assert.ok(json.asset.extras.heightM >= 1.75 && json.asset.extras.heightM <= 1.86);
  assert.ok(json.asset.extras.headsTall >= 6.5, 'adulto, não chibi');
  assert.ok(json.asset.extras.triangles <= 26000);
  assert.equal(json.asset.extras.license, 'CC0 1.0');
  assert.equal(json.skins[0].joints.length, 17);
  const byId = Object.fromEntries(CHARACTERS.map((c) => [c.id, c.gender]));
  assert.deepEqual(byId, { nina: 'f', vex: 'm' }); // v37: só Aurora/Atlas
  const hero = read('src/hero.ts') + read('src/characters.ts');
  assert.match(hero, /feminina\/masculino selecionável/);
  assert.match(hero, /loadHumanTemplate\(gender\)/);
  assert.match(hero, /HUMAN_MODELS/);
  assert.match(read('CREDITOS-ASSETS.md'), /Man Base Mesh/);
});
