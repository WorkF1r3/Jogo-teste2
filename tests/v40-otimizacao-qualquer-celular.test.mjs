// v40: estilo 2019 + otimização pra qualquer celular.
// Perfil fraco/médio/forte, meta 30/60/90/120, resolução dinâmica,
// teto de qualidade por aparelho e degraus com fog/partícula/animação.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AUTO_QUALITY_STEPS, detectDeviceProfile, maxStepForProfile,
  nextAutoQualityStep, nextResolutionScale, qualityStepFor,
  sanitizeFrameRate, startStepForProfile, suggestedFrameRate,
} from '../src/perfLogic.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('perfil do aparelho: fraco, médio e forte pelos sinais', () => {
  assert.equal(detectDeviceProfile({ cores: 4, memoryGb: 3, gpu: 'Mali-G52' }), 'fraco');
  assert.equal(detectDeviceProfile({ cores: 4, memoryGb: 2 }), 'fraco');
  assert.equal(detectDeviceProfile({ cores: 8, memoryGb: 6 }), 'medio');
  assert.equal(detectDeviceProfile({}), 'medio', 'sem sinais: médio seguro');
  // OnePlus Ace 2 Pro (Snapdragon 8 Gen 2 / Adreno 740, 24 GB)
  assert.equal(detectDeviceProfile({ cores: 8, memoryGb: 8, gpu: 'Adreno (TM) 740' }), 'forte');
  assert.equal(detectDeviceProfile({ cores: 8, memoryGb: 12, gpu: 'Mali-G715' }), 'forte');
});

test('fraco nasce leve com meta 30; forte nasce alto com meta 120', () => {
  assert.equal(startStepForProfile('fraco'), 1);
  assert.equal(startStepForProfile('medio'), 2);
  assert.equal(startStepForProfile('forte'), 3);
  assert.equal(suggestedFrameRate('fraco'), 30);
  assert.equal(suggestedFrameRate('medio'), 60);
  assert.equal(suggestedFrameRate('forte'), 120);
  assert.equal(sanitizeFrameRate(30), 30);
  assert.equal(sanitizeFrameRate(45), 120);
});

test('teto por perfil: fraco nunca sobe pra sombra/ultra no automático', () => {
  assert.equal(maxStepForProfile('fraco'), 2);
  assert.equal(maxStepForProfile('medio'), 3);
  assert.equal(maxStepForProfile('forte'), AUTO_QUALITY_STEPS.length - 1);
  assert.equal(maxStepForProfile('forte', true), 2, 'economia limita até o forte');
  // FPS sobrando no fraco: automático para no Médio (sem sombra)
  assert.equal(nextAutoQualityStep(2, 90, 30, false, maxStepForProfile('fraco')), 2);
  assert.equal(qualityStepFor('auto', 4, false, maxStepForProfile('fraco')).id, 'medio');
  assert.equal(qualityStepFor('auto', 4, false, maxStepForProfile('forte')).id, 'ultra');
  // manual continua livre (jogador manda)
  assert.equal(qualityStepFor('ultra', 0, false, maxStepForProfile('fraco')).id, 'ultra');
});

test('degraus cortam fog, partícula, densidade e animação ambiente no fraco', () => {
  const [minimo, baixo, medio, alto, ultra] = AUTO_QUALITY_STEPS;
  assert.ok(minimo.fogFar < baixo.fogFar && baixo.fogFar < medio.fogFar
    && medio.fogFar < alto.fogFar && alto.fogFar <= ultra.fogFar);
  assert.ok(minimo.particleScale <= 0.3 && ultra.particleScale >= 1);
  assert.ok(minimo.ambientAnimEvery >= 4 && ultra.ambientAnimEvery === 1);
  assert.ok(minimo.density < 0.25 && minimo.lodDistance < 110);
  assert.equal(minimo.shadows, false);
  assert.ok(baixo.pixelRatio < 0.8, 'baixo abaixo de 1x pra celular fraco');
});

test('resolução dinâmica fina desce e sobe sem passar dos limites', () => {
  assert.equal(nextResolutionScale(1, 20, 30), 0.9, 'FPS baixo: -10% resolução');
  assert.equal(nextResolutionScale(0.75, 10, 30), 0.7, 'piso 0.7');
  assert.equal(nextResolutionScale(0.7, 5, 30), 0.7);
  assert.equal(nextResolutionScale(0.9, 40, 30), 0.95, 'folga: recupera');
  assert.equal(nextResolutionScale(1, 200, 120), 1, 'teto 1');
  assert.equal(nextResolutionScale(1, 30, 30), 1, 'na meta mantém');
});

test('cena usa perfil, resolução dinâmica, fog e LOD por degrau', () => {
  const scene = read('src/scene.ts');
  assert.match(scene, /detectDeviceProfile\(readDeviceSignals\(\)\)/);
  assert.match(scene, /startStepForProfile\(this\.deviceProfile\)/);
  assert.match(scene, /AutoQualityController/); // v61 resolução no controlador
  assert.match(scene, /fogFar/);
  assert.match(scene, /ambientAnimEvery/);
  assert.match(scene, /antialias: this\.deviceProfile !== 'fraco'/);
  const main = read('src/main.ts');
  assert.match(main, /\['30', '30 FPS'\]/, 'configurações têm 30 FPS');
  assert.match(main, /roda em qualquer celular/);
  const store = read('src/store.ts');
  assert.match(store, /frameRate: 30 \| 60 \| 90 \| 120/);
});

test('identidade v40: versionCode 46, landscape, mesmo package', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /versionCode="68"/);
  assert.match(manifest, /63\.0-personagem-movimento-combate/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
});
