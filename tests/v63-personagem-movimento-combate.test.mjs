// v63: foco 100% personagem — movimentação suave/realista, atirar,
// agachar, segurar a arma, bala com efeito bonito (Erick: pior coisa
// do jogo). Sensação estilo FF, assets originais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  cameraBobOffset, drawWeights, gaitCurves, gaitFootSpeed,
  recoilKick, reloadWeights,
} from '../src/movement.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const match = read('src/match.ts');
const chars = read('src/characters.ts');
const weapons = read('src/weapons.ts');
const audio = read('src/audio.ts');

test('identidade v63 vc68 mesmo package landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /versionCode="68"/);
  assert.match(manifest, /63\.0-personagem-movimento-combate/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /63\.0\.0-personagem-movimento-combate/);
});

test('pé acompanha o corpo (sem patinar) andar/correr/agachar/rastejar', () => {
  for (const [speed, stance] of [[4.7, 'stand'], [6.9, 'stand'], [2.6, 'crouch'], [1.4, 'prone']]) {
    const foot = gaitFootSpeed(speed, stance);
    assert.ok(Math.abs(foot - speed) / speed < 0.38,
      `${stance} ${speed} m/s: pé a ${foot.toFixed(2)} m/s`);
  }
});

test('curvas da passada: joelho dobra no balanço, apoio firme', () => {
  const contact = gaitCurves(0, 0.7);
  const swing = gaitCurves(Math.PI, 0.7);
  assert.ok(swing.knee > contact.knee + 0.3, 'joelho dobra ao trazer a perna');
  assert.ok(swing.lift > 0.9 && contact.lift < 0.1, 'pé levanta só no balanço');
  assert.ok(contact.contact > 0.9, 'contato firme no apoio');
});

test('tranco do tiro: ataque rápido, volta em ~200ms', () => {
  assert.equal(recoilKick(-1), 0);
  assert.ok(recoilKick(0.03) > recoilKick(0.12));
  assert.ok(recoilKick(0.12) > recoilKick(0.25));
  assert.equal(recoilKick(0.5), 0);
});

test('recarga tem fases em ordem e saque assenta', () => {
  assert.ok(reloadWeights(0.25).magOut > reloadWeights(0.25).magIn);
  assert.ok(reloadWeights(0.6).magIn > reloadWeights(0.6).magOut);
  assert.ok(reloadWeights(0.87).charge > 0.3, 'tapa/ferrolho no fim');
  assert.ok(drawWeights(0).raise < 0.05 && drawWeights(1).raise > 0.95);
  assert.ok(drawWeights(0).tilt > drawWeights(1).tilt);
});

test('bob de câmera contido e quase zero mirando', () => {
  let maxHip = 0; let maxAds = 0;
  for (let i = 0; i < 64; i++) {
    const ph = (i / 64) * Math.PI * 2;
    maxHip = Math.max(maxHip, Math.abs(cameraBobOffset(ph, 6.9, false).y));
    maxAds = Math.max(maxAds, Math.abs(cameraBobOffset(ph, 6.9, true).y));
  }
  assert.ok(maxHip < 0.045, `bob ${maxHip}`);
  assert.ok(maxAds < maxHip * 0.3, 'mirando não enjoa');
});

test('cadência por acumulador + buffer semi + ADS suave', () => {
  assert.match(match, /this\.fireCd \+= def\.fireInterval/);
  assert.match(match, /human\.fireCd \+= def\.fireInterval/);
  assert.match(match, /bot\.fireCd \+= def\.fireInterval/);
  assert.match(match, /fireBufferUntil = this\.time \+ 0\.12/);
  assert.match(match, /adsBlend = damp\(this\.adsBlend, this\.scoped \? 1 : 0, 11, dt\)/);
  assert.match(match, /predictedGuestShot/);
});

test('clarão em camadas, impacto, cápsula, tracer aditivo em pools', () => {
  for (const name of ['flash-core', 'flash-tongue', 'flash-star', 'flash-smoke']) {
    assert.ok(weapons.includes(name), name);
  }
  assert.match(weapons, /ejectPort/);
  assert.match(match, /spawnImpact/);
  assert.match(match, /spawnShell/);
  assert.match(match, /InstancedMesh/);
  assert.match(match, /AdditiveBlending/);
  assert.match(match, /flashWeapon\(bot\.weaponMesh/);
  assert.doesNotMatch(match, /flash\.visible = true;\s*setTimeout/);
});

test('pose recebe kick/draw/ads/velocidade p/ jogador e bots', () => {
  assert.match(match, /kick: recoilKick\(this\.time - this\.kickAt/);
  assert.match(match, /velocityForward:/);
  assert.match(match, /bot\.kickAt = this\.time/);
  assert.match(chars, /gaitCurves/);
  assert.match(chars, /reloadWeights|drawWeights/);
});

test('som do tiro com direção e clique mecânico por arma', () => {
  assert.match(audio, /createStereoPanner/);
  assert.match(audio, /mechDelay/);
  assert.match(match, /#\$\{pan\.toFixed\(2\)\}/);
});

test('mira v42 preservada: subir capa e grude no peito', () => {
  assert.match(match, /headIntentUntil/);
  assert.match(match, /applyAimMagnetism/);
});
