// KayKit CC0 + meta 120 FPS: modelo presente/licença, animações no .glb,
// qualidade automática mirando 60/90/120, economia, migração de config.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import {
  AUTO_QUALITY_STEPS, estimateRefreshHz, frameIntervalMs,
  nextAutoQualityStep, qualityStepFor, sanitizeFrameRate,
} from '../src/perfLogic.ts';
import { materialSignature } from '../src/map/builders/meshOptimizer.ts';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../src/store.ts';
import * as THREE from 'three';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); },
  removeItem(k) { delete this.store[k]; },
};

function glbAnimations(path) {
  const buf = readFileSync(new URL(path, import.meta.url));
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'assinatura GLB');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  return json.animations.map((a) => a.name);
}

test('modelos KayKit chibi removidos do pacote na v22 (peso morto)', () => {
  for (const name of ['rogue-hooded', 'knight', 'barbarian']) {
    assert.throws(() => statSync(new URL(`../public/models/${name}.glb`, import.meta.url)));
  }
  const credits = readFileSync(new URL('../CREDITOS-ASSETS.md', import.meta.url), 'utf8');
  assert.match(credits, /KayKit/);
  assert.match(credits, /CC0|Creative Commons Zero/);
  assert.match(credits, /removid/);
});

test('herói humanoide procedural adulto (KayKit chibi saiu do visual)', () => {
  const hero = readFileSync(new URL('../src/hero.ts', import.meta.url), 'utf8') + readFileSync(new URL('../src/characters.ts', import.meta.url), 'utf8');
  assert.match(hero, /HERO_PROPORTIONS/);
  assert.match(hero, /aurora\.glb/);
  assert.doesNotMatch(hero, /createKayKitFigure\(/);
  assert.match(hero, /playAction/);
  const match = readFileSync(new URL('../src/match.ts', import.meta.url), 'utf8');
  // v63: shoot virou kick contínuo (sem playAction reiniciando)
  for (const action of ['punch', 'reload', 'jump', 'death', 'cheer', 'throw']) {
    assert.match(match, new RegExp(`playAction\\('${action}'\\)`), `animação ${action}`);
  }
});

test('qualidade automática mira 60/90/120 e economia limita degrau', () => {
  assert.equal(nextAutoQualityStep(3, 20, 120), 1, '20 FPS meta 120: desce 2');
  assert.equal(nextAutoQualityStep(3, 100, 120), 2, '100<110: desce 1');
  assert.equal(nextAutoQualityStep(3, 120, 120), 3, 'na meta mantém');
  assert.equal(nextAutoQualityStep(3, 140, 120), 4, 'folga sobe p/ Ultra');
  assert.equal(nextAutoQualityStep(4, 120, 120, true), 2, 'economia: teto Médio');
  assert.equal(qualityStepFor('ultra', 4, true).id, 'medio', 'economia limita Ultra');
  assert.equal(qualityStepFor('auto', 4, false).id, 'ultra');
  assert.ok(AUTO_QUALITY_STEPS[4].pixelRatio <= 2.0, 'Ultra sem DPR absurdo');
  assert.equal(sanitizeFrameRate(90), 90);
  assert.equal(sanitizeFrameRate(999), 120);
  assert.ok(Math.abs(frameIntervalMs(120) - 8.333) < 0.01);
  assert.equal(estimateRefreshHz(Array(60).fill(8.33)), 120);
  assert.equal(estimateRefreshHz(Array(60).fill(16.7)), 60);
  assert.equal(estimateRefreshHz([16.7]), 0);
});

test('config antiga presa no Alto migra p/ Automático 120 com FPS visível', () => {
  localStorage.store['ilha_bermuda_settings_v2'] = JSON.stringify({
    quality: 'alto', volume: 80, music: 60, sensitivity: 100, showFps: false,
  });
  const migrated = loadSettings();
  assert.equal(migrated.quality, 'auto');
  assert.equal(migrated.frameRate, 120);
  assert.equal(migrated.showFps, true);
  saveSettings({ ...DEFAULT_SETTINGS, frameRate: 90, batterySaver: true });
  const loaded = loadSettings();
  assert.equal(loaded.frameRate, 90);
  assert.equal(loaded.batterySaver, true);
  assert.equal(DEFAULT_SETTINGS.quality, 'auto');
  assert.equal(DEFAULT_SETTINGS.frameRate, 120);
});

test('merge por assinatura de material (draw calls)', () => {
  const a = new THREE.MeshStandardMaterial({ color: 0xff0000, roughness: 0.5 });
  const b = new THREE.MeshStandardMaterial({ color: 0xff0000, roughness: 0.5 });
  const c = new THREE.MeshStandardMaterial({ color: 0x00ff00, roughness: 0.5 });
  assert.equal(materialSignature(a), materialSignature(b), 'materiais iguais fundem');
  assert.notEqual(materialSignature(a), materialSignature(c));
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  assert.match(main, /Taxa de quadros/);
  assert.match(main, /Economia de bateria/);
  const scene = readFileSync(new URL('../src/scene.ts', import.meta.url), 'utf8');
  assert.match(scene, /FramePacer/); // v61 pacing por deadline
  assert.match(scene, /estimateRefreshHz/);
  const java = readFileSync(new URL(
    '../android/src/com/erick/ilhbermuda/parte1/MainActivity.java', import.meta.url), 'utf8');
  assert.match(java, /preferredRefreshRate = 120f/);
  assert.match(java, /model\/gltf-binary/);
});
