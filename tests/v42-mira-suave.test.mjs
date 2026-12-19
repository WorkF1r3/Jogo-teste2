// v42: mira suave — resposta imediata/linear, sem puxão por evento,
// teto de pitch pra subir capa, câmera sem perseguição.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  AIM_BASE_SENSITIVITY, AIM_PITCH_MAX, AIM_PITCH_MIN, WEAPONS,
  aimAssistCone, aimAssistSlowdown, applyAimAssist,
  lookSensitivityForMode, recoilAfterShot, shotSpread,
} from '../src/matchLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function makeMatch() {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    sensitivityAds: 100, sensitivityScope2: 100, sensitivityScope4: 100,
    sensitivityScope8: 100, aimAssist: 70, joystickSide: 'left',
    joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400);
  const match = new Match({
    scene: new THREE.Scene(), camera, hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {}, walls: () => [],
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {}, sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42 });
  match.phase = 'ground';
  match.playerPos.set(48, Math.max(getTerrainHeight(48, 20), 0.15), 20); // rua plana Duas Serras
  match.yaw = 0; match.pitch = 0.1;
  match.slots = [{ id: 'rifle', ammo: 30, reserve: 90, attachments: [] }, null];
  match.activeSlot = 0;
  return { match, settings, camera };
}

test('arrasto linear: 60Hz e 120Hz giram o mesmo total, sem aceleração', () => {
  const a = makeMatch().match;
  const b = makeMatch().match;
  for (let i = 0; i < 60; i++) a.look(5, 0); // 300px em 60 eventos
  for (let i = 0; i < 120; i++) b.look(2.5, 0); // 300px em 120 eventos
  assert.ok(Math.abs(a.yaw - b.yaw) < 1e-9, 'taxa da tela não muda o giro');
  assert.ok(Math.abs(Math.abs(a.yaw) - 300 * AIM_BASE_SENSITIVITY) < 1e-9);
  const deg100 = AIM_BASE_SENSITIVITY * 100 * 180 / Math.PI;
  assert.ok(deg100 > 20 && deg100 < 27, `100px = ${deg100.toFixed(1)}° previsível`);
});

test('subir capa: arrastar pra cima sobe a mira e teto não trava em 31°', () => {
  const { match } = makeMatch();
  match.pitch = 0.25;
  for (let i = 0; i < 20; i++) match.look(0, -10, { fireDrag: true });
  assert.ok(match.pitch < -0.6, `mira subiu de verdade (pitch ${match.pitch.toFixed(2)})`);
  for (let i = 0; i < 100; i++) match.look(0, -20, { fireDrag: true });
  assert.equal(match.pitch, AIM_PITCH_MIN);
  assert.ok(Math.abs(AIM_PITCH_MIN) * 180 / Math.PI >= 58, 'pelo menos 58° pra cima');
  for (let i = 0; i < 200; i++) match.look(0, 20);
  assert.equal(match.pitch, AIM_PITCH_MAX);
});

test('salto do toque não joga a mira: teto por evento', () => {
  const { match } = makeMatch();
  const yaw0 = match.yaw;
  match.look(5000, 0);
  assert.ok(Math.abs(match.yaw - yaw0) <= 140 * AIM_BASE_SENSITIVITY + 1e-9);
  match.look(Number.NaN, Number.POSITIVE_INFINITY);
  assert.ok(Number.isFinite(match.yaw) && Number.isFinite(match.pitch));
});

test('assistência sem puxão: arrastar perto de inimigo não gruda sozinho', () => {
  const { match } = makeMatch();
  // inimigo bem na frente (yaw 0 olha -Z)
  const bot = match.bots.find((x) => x.team === 'enemy');
  bot.alive = true; bot.state = 'ground';
  bot.pos.set(1.2, match.playerPos.y, -18);
  const yaw0 = match.yaw; const pitch0 = match.pitch;
  // sem atirar/mirar: nenhum freio nem puxão, giro exato do dedo
  match.look(40, -20);
  assert.ok(Math.abs((yaw0 - match.yaw) - 40 * AIM_BASE_SENSITIVITY) < 1e-9,
    'câmera livre responde 1:1 ao dedo mesmo com inimigo perto');
  assert.ok(Math.abs((pitch0 - match.pitch) - 20 * AIM_BASE_SENSITIVITY) < 1e-9);
});

test('freio da assistência é leve e snap do tiro não pula na borda do cone', () => {
  const cone = aimAssistCone(70);
  assert.ok(cone > 0.09 && cone < 0.12, `cone padrão ${(cone * 180 / Math.PI).toFixed(1)}°`);
  const slowCenter = aimAssistSlowdown(70, 0);
  assert.ok(slowCenter > 0.58 && slowCenter < 0.72, `freio no centro ${slowCenter.toFixed(2)} (não lama)`);
  assert.equal(aimAssistSlowdown(70, cone * 2), 1, 'longe do alvo não freia');
  const dir = { x: 0, y: 0, z: -1 };
  const edge = cone * 0.98;
  const toEdge = { x: Math.sin(edge), y: 0, z: -Math.cos(edge) };
  const assisted = applyAimAssist(dir, toEdge, 70);
  const moved = Math.acos(Math.max(-1, Math.min(1, -assisted.dir.z)));
  assert.ok(moved < edge * 0.5, 'na borda do cone desvia menos que no centro');
  const center = applyAimAssist(dir, { x: Math.sin(0.02), y: 0, z: -Math.cos(0.02) }, 70);
  assert.equal(center.stuck, true, 'perto do centro ainda gruda');
});

test('luneta fina mas não pesada; dispersão/recuo menores que a v41', () => {
  const free = lookSensitivityForMode({ sensitivity: 100 }, 'free');
  const ads = lookSensitivityForMode({ sensitivityAds: 100 }, 'ads');
  const s8 = lookSensitivityForMode({ sensitivityScope8: 100 }, 'scope8');
  assert.ok(Math.abs(ads / free - 0.85) < 1e-9);
  assert.ok(Math.abs(s8 / free - 0.32) < 1e-9);
  assert.ok(shotSpread(WEAPONS.rifle, { speedMps: 0 }) <= 0.0135, 'rifle parado firme');
  assert.ok(shotSpread(WEAPONS['mini-uzi'], { speedMps: 0 }) <= 0.031);
  let recoil = 0;
  for (let i = 0; i < 30; i++) recoil = recoilAfterShot(recoil, WEAPONS.rifle);
  assert.ok(recoil <= 0.042 + 1e-9, 'rajada não joga a mira pro céu');
});

test('tiro sai na direção imediata do dedo, sem esperar a câmera', () => {
  const { match, camera } = makeMatch();
  const bot = match.bots.find((x) => x.team === 'enemy');
  bot.alive = true; bot.state = 'ground'; bot.hp = 200; bot.shield = 0;
  bot.helmetLevel = 0; bot.vestLevel = 0;
  // câmera atrás do ombro direito, como no jogo; inimigo no centro
  // da tela a 18m: x = ombro (0,78), peito na altura da mira
  bot.pos.set(48.78, match.playerPos.y, 2);
  camera.position.set(48.78, match.playerPos.y + 1.7, 25.9);
  match.pitch = Math.asin((1.7 - 1.18) / 23.9); // mira no peito
  match.yaw = 0;
  const hp0 = bot.hp;
  match.setFiring(true);
  match.setFiring(false);
  assert.ok(bot.hp < hp0, `tiro no centro acertou (hp ${hp0} -> ${bot.hp})`);
});

test('código: câmera sem perseguição, coalescidos e fireDrag ligados', () => {
  const match = read('src/match.ts');
  const main = read('src/main.ts');
  assert.match(match, /camera\.position\.copy\(clearCam\)/);
  assert.doesNotMatch(match, /camera\.position\.lerp\(clearCam/);
  assert.match(main, /getCoalescedEvents/);
  assert.match(main, /fireDrag: true/);
  assert.match(match, /assistSlowCache/);
});

test('identidade v42: versionCode 49, landscape, mesmo package', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="68"/);
  assert.match(manifest, /android:versionName="63.0-personagem-movimento-combate"/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /63.0.0-personagem-movimento-combate/);
  assert.match(read('src/main.ts'), /v63\.0 · Personagem, Movimento e Combate/);
});

function placeEnemy(match, camera) {
  const bot = match.bots.find((x) => x.team === 'enemy');
  bot.alive = true; bot.state = 'ground'; bot.hp = 100000; bot.shield = 0;
  bot.pos.set(48.78, match.playerPos.y, 2);
  camera.position.set(48.78, match.playerPos.y + 1.7, 25.9);
  return bot;
}

test('magnetismo gruda no peito atirando, igual a 60Hz e 120Hz', () => {
  const runAt = (hz) => {
    const { match, camera } = makeMatch();
    const bot = placeEnemy(match, camera);
    match.yaw = 0.05; // mira ao lado do peito
    match.pitch = Math.asin((1.7 - 1.18) / 23.9) + 0.03;
    match.setFiring(true);
    for (let i = 0; i < hz / 2; i++) { bot.pos.set(48.78, match.playerPos.y, 2); match.update(1 / hz, match.time); }
    match.setFiring(false);
    return { yaw: match.yaw, pitch: match.pitch };
  };
  const a = runAt(60); const b = runAt(120);
  assert.ok(Math.abs(a.yaw) < 0.012, `grudou no peito (yaw ${a.yaw.toFixed(3)})`);
  assert.ok(Math.abs(a.yaw - b.yaw) < 0.01, 'mesma sensação a 60/120Hz');
  assert.ok(Math.abs(a.pitch - b.pitch) < 0.01);
});

test('arrastar pra cima transfere o grude pra cabeça sem puxar de volta', () => {
  const { match, camera } = makeMatch();
  placeEnemy(match, camera);
  match.yaw = 0;
  match.pitch = Math.asin((1.7 - 1.18) / 23.9); // grudado no peito
  match.setFiring(true);
  for (let i = 0; i < 20; i++) match.update(1 / 60, match.time);
  const chestPitch = match.pitch;
  // arrasta pra cima no botão de atirar, sem soltar
  for (let i = 0; i < 6; i++) match.look(0, -12, { fireDrag: true });
  assert.ok(match.pitch < chestPitch - 0.15, 'arrasto subiu a mira');
  const afterDrag = match.pitch;
  for (let i = 0; i < 30; i++) match.update(1 / 60, match.time);
  match.setFiring(false);
  const headPitch = Math.asin((1.7 - 1.68) / 23.9);
  assert.ok(match.pitch < chestPitch - 0.012,
    `ficou na capa, não voltou pro peito (pitch ${match.pitch.toFixed(3)} vs peito ${chestPitch.toFixed(3)})`);
  assert.ok(Math.abs(match.pitch - headPitch) < Math.abs(afterDrag - headPitch) + 0.02,
    'magnetismo assentou perto da cabeça');
});
