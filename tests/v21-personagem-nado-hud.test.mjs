// v21: veredito do Erick no Ace 2 Pro — FPS bom, mas personagem anão,
// água bugada (não nadava), sensibilidade meia-boca e HUD ruim.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  lookSensitivityForMode, sensitivityModeFor, isDeepWater, swimStep,
  SWIM_SURFACE_Y, OXYGEN_MAX,
} from '../src/matchLogic.ts';
import { KAYKIT_SCALE, HERO_HEIGHT_M } from '../src/kaykit.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { loadSettings, saveSettings, DEFAULT_SETTINGS } from '../src/store.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('personagem adulto: escala alongada anti-anão + armadura futurista', () => {
  assert.ok(KAYKIT_SCALE.y > KAYKIT_SCALE.x, 'alongado na vertical (perna/tronco)');
  assert.ok(KAYKIT_SCALE.y >= 1.2, `escala Y ${KAYKIT_SCALE.y} bem acima dos 0,92 antigos`);
  assert.ok(HERO_HEIGHT_M >= 1.85 && HERO_HEIGHT_M <= 2.05, 'altura humana adulta');
  const kaykit = read('src/kaykit.ts');
  assert.match(kaykit, /colete frontal/);
  assert.match(kaykit, /visor sci-fi/);
  assert.match(kaykit, /ombreira/);
  assert.doesNotMatch(kaykit, /setScalar\(0\.92\)/, 'escala anã antiga não volta');
});

test('sensibilidade separada por mira: proporcional e luneta mais fina', () => {
  const s = {
    sensitivity: 100, sensitivityAds: 100, sensitivityScope2: 100,
    sensitivityScope4: 100, sensitivityScope8: 100,
  };
  const free = lookSensitivityForMode(s, 'free');
  assert.ok(lookSensitivityForMode(s, 'ads') < free, 'ADS mais fino que livre');
  assert.ok(lookSensitivityForMode(s, 'scope2') < lookSensitivityForMode(s, 'ads'));
  assert.ok(lookSensitivityForMode(s, 'scope4') < lookSensitivityForMode(s, 'scope2'));
  assert.ok(lookSensitivityForMode(s, 'scope8') < lookSensitivityForMode(s, 'scope4'));
  // mesmo arrastar, slider proporcional em cada modo (sem aceleração)
  for (const mode of ['free', 'ads', 'scope2', 'scope4', 'scope8']) {
    const key = mode === 'free' ? 'sensitivity'
      : mode === 'ads' ? 'sensitivityAds'
      : `sensitivityScope${mode.slice(-1)}`;
    const low = lookSensitivityForMode({ ...s, [key]: 50 }, mode);
    const high = lookSensitivityForMode({ ...s, [key]: 200 }, mode);
    assert.ok(Math.abs(high / low - 4) < 1e-9, `${mode}: 200% gira 4x o 50%`);
  }
  assert.equal(sensitivityModeFor(false, 8), 'free');
  assert.equal(sensitivityModeFor(true, 0), 'ads');
  assert.equal(sensitivityModeFor(true, 2), 'scope2');
  assert.equal(sensitivityModeFor(true, 4), 'scope4');
  assert.equal(sensitivityModeFor(true, 8), 'scope8');
  // slider de um modo não mexe no outro
  assert.equal(
    lookSensitivityForMode({ ...s, sensitivityScope8: 300 }, 'free'), free);
});

test('sensibilidades separadas persistem e migram do valor antigo', () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  saveSettings({ ...DEFAULT_SETTINGS, sensitivity: 180 });
  let loaded = loadSettings();
  assert.equal(loaded.sensitivityAds, 100, 'padrão salvo continua');
  // config antiga sem os campos novos herda a sensibilidade geral
  store.ilha_bermuda_settings_v2 = JSON.stringify({ sensitivity: 160 });
  loaded = loadSettings();
  assert.equal(loaded.sensitivityAds, 160);
  assert.equal(loaded.sensitivityScope8, 160);
  saveSettings({ ...DEFAULT_SETTINGS, sensitivityAds: 70, sensitivityScope4: 240 });
  loaded = loadSettings();
  assert.equal(loaded.sensitivityAds, 70);
  assert.equal(loaded.sensitivityScope4, 240);
});

test('nado: flutua na superfície, mergulha, sobe, oxigênio e fundo', () => {
  assert.equal(isDeepWater(-3, 0), true);
  assert.equal(isDeepWater(-0.4, 0), false, 'margem rasa não é nado');
  // flutuar: entra fundo e volta pra superfície com cabeça fora
  let y = -2.2; let vy = 0; let ox = OXYGEN_MAX;
  for (let i = 0; i < 240; i++) {
    const st = swimStep(y, vy, ox, -6, 0, 1 / 60);
    y = st.y; vy = st.vy; ox = st.oxygen;
  }
  assert.ok(Math.abs(y - SWIM_SURFACE_Y) < 0.08, `flutua em ${y}`);
  assert.equal(ox, OXYGEN_MAX, 'cabeça fora não gasta oxigênio');
  // mergulhar desce e gasta oxigênio
  for (let i = 0; i < 120; i++) {
    const st = swimStep(y, vy, ox, -6, -1, 1 / 60);
    y = st.y; vy = st.vy; ox = st.oxygen;
    assert.equal(st.underwater, y + 1.35 < 0);
  }
  assert.ok(y < SWIM_SURFACE_Y - 2.5, `mergulhou até ${y}`);
  assert.ok(ox < OXYGEN_MAX - 4, `oxigênio caiu p/ ${ox}`);
  // subir volta à superfície
  for (let i = 0; i < 240; i++) {
    const st = swimStep(y, vy, ox, -6, 1, 1 / 60);
    y = st.y; vy = st.vy; ox = st.oxygen;
  }
  assert.ok(Math.abs(y - SWIM_SURFACE_Y) < 0.1, `voltou p/ ${y}`);
  // não atravessa o fundo do mar
  let fy = -3.4; let fvy = 0;
  for (let i = 0; i < 300; i++) {
    const st = swimStep(fy, fvy, 100, -4, -1, 1 / 60);
    fy = st.y; fvy = st.vy;
  }
  assert.ok(fy >= -4 + 0.35 - 1e-9, `parou no fundo ${fy}`);
});

test('partida: entrar em água funda nada de verdade (não anda sobre ela)', () => {
  const settings = { ...DEFAULT_SETTINGS, aimAssist: 0 };
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => getTerrainHeight(x, z),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: () => {},
    onEvent: () => {},
    onEnd: () => {},
    sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42 });
  match.phase = 'ground';
  // acha um ponto de água funda no mapa
  let spot = null;
  for (let x = -500; x <= 500 && !spot; x += 10) {
    for (let z = -500; z <= 500; z += 10) {
      if (getTerrainHeight(x, z) < -3) { spot = { x, z }; break; }
    }
  }
  assert.ok(spot, 'mapa tem água funda');
  match.playerPos.set(spot.x, 0.1, spot.z);
  match.setMove(0, 1);
  for (let i = 0; i < 180; i++) match.update(1 / 60, i / 60);
  assert.equal(match.isSwimming, true, 'entrou nadando');
  assert.ok(match.playerPos.y < -0.7,
    `corpo na água (y=${match.playerPos.y.toFixed(2)}), não sobre ela`);
  const snap = match.snapshot();
  assert.equal(snap.swimming, true);
  assert.ok(snap.oxygen > 0);
  // mergulhar pelo controle do HUD
  match.setSwimVert(-1);
  for (let i = 0; i < 120; i++) match.update(1 / 60, 3 + i / 60);
  assert.ok(match.playerPos.y < SWIM_SURFACE_Y - 1.5,
    `mergulhou (y=${match.playerPos.y.toFixed(2)})`);
  assert.equal(match.snapshot().underwater, true);
  // subir de volta
  match.setSwimVert(1);
  for (let i = 0; i < 240; i++) match.update(1 / 60, 5 + i / 60);
  assert.ok(Math.abs(match.playerPos.y - SWIM_SURFACE_Y) < 0.25,
    `voltou à superfície (y=${match.playerPos.y.toFixed(2)})`);
  match.setSwimVert(0);
});

test('HUD 2019: atirar no canto, arco de botões, armas acima, nado no HUD', () => {
  const css = read('src/style.css');
  const main = read('src/main.ts');
  assert.match(css, /HUD estilo FF2019/);
  assert.match(css, /\[data-testid="fire-btn"\] \{ right: 16px; bottom: 16px; \}/);
  assert.match(css, /\[data-testid="jump-btn"\]/);
  assert.match(css, /\[data-testid="scope-btn"\]/);
  assert.match(css, /\.weapon-stack \{ right: 10px; top: 52px;/);
  assert.match(main, /data-testid="swim-up-btn"/);
  assert.match(main, /data-testid="swim-down-btn"/);
  assert.match(main, /data-testid="oxygen-fill"/);
  assert.match(main, /Sensibilidade luneta 8x/);
  assert.match(main, /data-cal="sensitivityScope4"/, 'calibração no treino');
  assert.doesNotMatch(main, /20 vivos/, 'contador inicial é 50');
});
