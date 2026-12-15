// v35: movimentação/animação realistas — acelera/freia/vira, arma nas
// duas mãos, agachar/deitar sem deformar, nado, pulo/pouso e FPS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  stepPlanarVelocity, stepStanceBlend, turnToward, gaitFrequency,
  strideAmplitude, landingAbsorb, bodyLean,
} from '../src/movement.ts';
import { parseHumanTemplate, createHumanFigure } from '../src/characters.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { generateWorldBlueprint } from '../src/map/worldData.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
globalThis.localStorage = {
  store: {}, getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; },
};

async function figure(gender) {
  const file = gender === 'f' ? 'public/models/aurora.glb' : 'public/models/atlas.glb';
  const data = readFileSync(new URL(`../${file}`, import.meta.url));
  const template = await parseHumanTemplate(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  return createHumanFigure(template, gender, { helmetLevel: 2 });
}
const bone = (fig, name) => fig.bones.get(name).rotation;

test('acelera, freia e muda de direção com inércia (sem teleporte)', () => {
  const vel = { x: 0, z: 0 };
  stepPlanarVelocity(vel, 0, -10.5, 1 / 60);
  assert.ok(vel.z < 0 && vel.z > -1, `primeiro frame gradual: ${vel.z}`);
  for (let i = 0; i < 90; i++) stepPlanarVelocity(vel, 0, -10.5, 1 / 60);
  assert.ok(Math.abs(vel.z + 10.5) < 0.05, 'chega na velocidade de corrida');
  const beforeBrake = Math.abs(vel.z);
  stepPlanarVelocity(vel, 0, 0, 1 / 60);
  assert.ok(Math.abs(vel.z) < beforeBrake && Math.abs(vel.z) > 8, 'freia gradual');
  for (let i = 0; i < 90; i++) stepPlanarVelocity(vel, 0, 0, 1 / 60);
  assert.equal(vel.z, 0, 'para de verdade');
  // no ar preserva impulso e corrige pouco
  const air = { x: 0, z: -10 };
  stepPlanarVelocity(air, 8, 0, 1 / 60, 'stand', false);
  assert.ok(air.z < -9.5 && air.x > 0 && air.x < 0.2, 'controle aéreo leve');
  // deitado acelera mais devagar que em pé
  const prone = { x: 0, z: 0 };
  const stand = { x: 0, z: 0 };
  stepPlanarVelocity(prone, 0, -1.9, 0.1, 'prone');
  stepPlanarVelocity(stand, 0, -1.9, 0.1, 'stand');
  assert.ok(Math.abs(prone.z) < Math.abs(stand.z));
});

test('virar tem limite angular e postura mistura sem salto', () => {
  const turned = turnToward(0, Math.PI, 1 / 60, 1, 'stand');
  assert.ok(turned > 0 && turned < 0.2, `virada gradual: ${turned}`);
  const proneTurn = turnToward(0, Math.PI, 1 / 60, 0, 'prone');
  assert.ok(proneTurn < turned, 'deitado vira mais devagar');
  const blend = { crouch: 0, prone: 0 };
  stepStanceBlend(blend, 'crouch', 1 / 60);
  assert.ok(blend.crouch > 0 && blend.crouch < 0.3, 'agacha misturando');
  for (let i = 0; i < 60; i++) stepStanceBlend(blend, 'prone', 1 / 60);
  assert.ok(blend.prone > 0.95 && blend.crouch < 0.05, 'deita e sai do agachamento');
  assert.ok(gaitFrequency(10) > gaitFrequency(3), 'corrida com cadência maior');
  assert.ok(strideAmplitude(10) > strideAmplitude(3), 'passada maior correndo');
  assert.ok(landingAbsorb(0.12, 12) > 0.5 && landingAbsorb(1, 12) === 0);
  assert.ok(Math.abs(bodyLean(4, 1, 1).roll) <= 0.22);
});

test('feminina/masculino: correr, arma duas mãos, agachar, deitar e nadar sem deformar', async () => {
  for (const gender of ['f', 'm']) {
    const fig = await figure(gender);
    assert.ok(fig.meshCount() <= 18, `draw calls ${gender}: ${fig.meshCount()}`);
    let t = 0;
    const pose = (moving, aiming, swimming, opts) => {
      t += 1 / 60;
      fig.pose(t, moving, aiming, swimming, opts);
    };
    let maxThigh = 0;
    let minArmL = 0;
    let minArmR = 0;
    for (let i = 0; i < 90; i++) {
      pose(1, 0.5, false, { speedMps: 10.5, pitch: 0.2 });
      maxThigh = Math.max(maxThigh, Math.abs(bone(fig, 'thighL').x));
      minArmL = Math.min(minArmL, bone(fig, 'upperArmL').x);
      minArmR = Math.min(minArmR, bone(fig, 'upperArmR').x);
    }
    assert.ok(maxThigh > 0.35, `${gender} perna correndo`);
    assert.ok(minArmL < -0.55, `${gender} mão esquerda na arma`);
    assert.ok(minArmR < -0.1, `${gender} mão direita no gatilho`);
    assert.ok(bone(fig, 'upperArmL').z < -0.3, `${gender} mão esquerda cruza p/ apoio`);
    assert.ok(bone(fig, 'forearmR').x < -0.4);
    for (let i = 0; i < 45; i++) pose(0.3, 1, false, {
      stance: 'crouch', crouchBlend: 1, speedMps: 3.2, pitch: -0.35,
    });
    assert.ok(fig.bones.get('hips').position.y < 0.82, `${gender} quadril abaixa agachado`);
    assert.ok(bone(fig, 'shinL').x > 0.8, `${gender} joelho dobra agachado`);
    assert.equal(fig.group.scale.y, 1, 'sem escalar/deformar');
    for (let i = 0; i < 45; i++) pose(0.45, 1, false, {
      stance: 'prone', proneBlend: 1, speedMps: 1.8, pitch: 0.1,
    });
    assert.ok(bone(fig, 'head').x < -0.2, `${gender} cabeça erguida deitado`);
    assert.ok(bone(fig, 'upperArmL').x < -0.7, `${gender} cotovelo apoiado/mira deitado`);
    let maxSwimThigh = 0;
    for (let i = 0; i < 45; i++) {
      pose(0.8, 0, true, { speedMps: 5.5, swimSpeed: 5.5, underwater: false });
      maxSwimThigh = Math.max(maxSwimThigh, Math.abs(bone(fig, 'thighL').x));
    }
    assert.ok(bone(fig, 'upperArmL').x < -1.2, `${gender} braçada de nado`);
    assert.ok(maxSwimThigh > 0.03, `${gender} pernada de nado`);
    for (let i = 0; i < 20; i++) pose(0, 0, false, {
      airborne: true, verticalVelocity: 5, speedMps: 7,
    });
    assert.ok(bone(fig, 'shinL').x > 0.5, `${gender} perna recolhida no pulo`);
    for (let i = 0; i < 20; i++) pose(0.2, 0.5, false, {
      speedMps: 2, landing: 0.9,
    });
    assert.ok(bone(fig, 'shinL').x > 0.45, `${gender} absorve pouso com joelho`);
  }
});

function makeMatch() {
  generateWorldBlueprint(undefined, 'bermuda');
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  return new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {}, walls: () => [],
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {}, sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42 });
}

test('partida: jogador acelera/freia, agacha sem escala, pula e pousa', () => {
  const match = makeMatch();
  match.phase = 'ground';
  match.playerPos.set(0, 1, 120);
  match.setMove(0, 1);
  match.setSprint(true);
  match.update(1 / 60, match.time);
  const firstSpeed = Math.hypot(match.playerVel.x, match.playerVel.z);
  assert.ok(firstSpeed > 0 && firstSpeed < 2, `arranque gradual: ${firstSpeed}`);
  for (let i = 0; i < 120; i++) match.update(1 / 60, match.time);
  const runSpeed = Math.hypot(match.playerVel.x, match.playerVel.z);
  assert.ok(runSpeed > 6.5 && runSpeed < 7.2, `correndo controlado v48: ${runSpeed}`);
  match.setMove(0, 0);
  match.setSprint(false);
  match.update(1 / 60, match.time);
  const brakeSpeed = Math.hypot(match.playerVel.x, match.playerVel.z);
  assert.ok(brakeSpeed < runSpeed && brakeSpeed > 5, 'freio com inércia');
  match.toggleCrouch();
  for (let i = 0; i < 45; i++) match.update(1 / 60, match.time);
  assert.ok(match.stanceBlend.crouch > 0.9, 'postura agachada misturada');
  assert.equal(match.host.hero.group.scale.y, 1, 'herói não deforma');
  match.queueJump();
  match.update(1 / 60, match.time);
  assert.equal(match.stance, 'stand', 'pulo agachado levanta');
  assert.ok(match.vy > 5 || !match.grounded, 'saiu do chão');
  for (let i = 0; i < 180 && !match.grounded; i++) match.update(1 / 60, match.time);
  assert.ok(match.grounded, 'pousou');
  assert.ok(match.landImpact > 0, 'impacto registrado p/ absorção');
  const src = read('src/match.ts');
  assert.match(src, /stepPlanarVelocity/);
  assert.match(src, /updatePlayerWeaponTransform/);
  assert.doesNotMatch(src, /scale\.y.*crouch \? 0\.76/);
});

test('bots/online usam mesma mobilidade e arma acompanha postura', () => {
  const src = read('src/match.ts');
  assert.match(src, /bot\.animSpeed/);
  assert.match(src, /human\.velX/);
  assert.match(src, /bot\.netStance/);
  assert.match(src, /seated: true/);
  assert.match(src, /weaponMesh\.position\.set/);
  const chars = read('src/characters.ts');
  assert.match(chars, /gaitPhase \+=/);
  assert.match(chars, /Crawl na superfície/);
  assert.match(chars, /arma na mão DIREITA de verdade/);
});

test('identidade atual instala por cima preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
});
