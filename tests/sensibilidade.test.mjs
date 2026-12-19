// Regressão: "a sensibilidade não funciona" (relato do Erick, 2026-12-13).
// Causa raiz: .match-hud tinha pointer-events:none e o arrastar de câmera
// escutava no HUD — o toque na área livre caía no canvas e nunca chegava,
// então mudar o slider não mudava nada que desse para sentir.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  clampSensitivity, lookSensitivity,
  SENSITIVITY_MIN, SENSITIVITY_MAX, SENSITIVITY_DEFAULT,
} from '../src/matchLogic.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import { loadSettings, saveSettings, DEFAULT_SETTINGS } from '../src/store.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function makeMatch() {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 0, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {},
    walls: () => [],
    onSnapshot: () => {},
    onEvent: () => {},
    onEnd: () => {},
    sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42 });
  match.phase = 'ground';
  return { match, settings };
}

/** Gira a câmera com um arrastar de `px` e devolve quanto o yaw mudou. */
function dragYaw(match, settings, sensitivity, px = 200) {
  settings.sensitivity = sensitivity;
  match.yaw = 0;
  match.pitch = 0.3;
  match.look(px, 0);
  return Math.abs(match.yaw);
}

test('sensibilidade: faixa ampla e proporcional (10% bem lento, 300% bem rápido)', () => {
  assert.equal(SENSITIVITY_DEFAULT, 100, 'padrão de quem nunca mexeu continua 100%');
  assert.equal(DEFAULT_SETTINGS.sensitivity, 100);
  const low = lookSensitivity(10);
  const mid = lookSensitivity(100);
  const high = lookSensitivity(300);
  assert.ok(Math.abs(mid / low - 10) < 1e-9, '100% gira 10x o 10% pelo mesmo arrastar');
  assert.ok(Math.abs(high / low - 30) < 1e-9, '300% gira 30x o 10% pelo mesmo arrastar');
  assert.ok(Math.abs(high / mid - 3) < 1e-9);
  // fora da faixa / valor quebrado não trava nem inverte a câmera
  assert.equal(clampSensitivity(0), SENSITIVITY_MIN);
  assert.equal(clampSensitivity(9999), SENSITIVITY_MAX);
  assert.equal(clampSensitivity(Number.NaN), SENSITIVITY_DEFAULT);
});

test('sensibilidade: mirando (ADS) gira mais devagar, mas o ajuste continua valendo', () => {
  assert.ok(Math.abs(lookSensitivity(100, true) / lookSensitivity(100, false) - 0.55) < 1e-9);
  assert.ok(Math.abs(lookSensitivity(300, true) / lookSensitivity(10, true) - 30) < 1e-9,
    'no ADS, 300% continua 30x o 10%');
});

test('partida: mesmo arrastar gira proporcional à sensibilidade, sem reiniciar', () => {
  const { match, settings } = makeMatch();
  const low = dragYaw(match, settings, 10);
  const mid = dragYaw(match, settings, 100);
  const high = dragYaw(match, settings, 300);
  assert.ok(low > 0 && mid > low && high > mid, 'baixo < padrão < alto');
  assert.ok(Math.abs(mid / low - 10) < 1e-6, `100% deveria girar 10x o 10% (${mid} vs ${low})`);
  assert.ok(Math.abs(high / low - 30) < 1e-6, `300% deveria girar 30x o 10% (${high} vs ${low})`);
  // mudar no meio da partida (Configurações pela pausa) vale na hora
  const again = dragYaw(match, settings, 10);
  assert.ok(Math.abs(again - low) < 1e-9, 'voltar para 10% volta a girar devagar na mesma partida');
  // ADS na partida real
  match.toggleScope();
  assert.equal(match.isScoped, true);
  match.adsBlend = 1; // v63: ADS sobe em ~160ms; aqui mede o blend completo
  const scoped = dragYaw(match, settings, 100);
  assert.ok(Math.abs(scoped / mid - 0.85) < 1e-6, 'mira de ferro gira 85% do livre (v42: menos pesada)');
});

test('sensibilidade persiste ao fechar/abrir (localStorage)', () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  assert.equal(loadSettings().sensitivity, 100, 'sem nada salvo, padrão 100%');
  saveSettings({ ...DEFAULT_SETTINGS, sensitivity: 250, aimAssist: 35 });
  const loaded = loadSettings();
  assert.equal(loaded.sensitivity, 250, 'valor salvo volta ao abrir');
  assert.equal(loaded.aimAssist, 35, 'mira assistida continua separada da sensibilidade');
  saveSettings({ ...DEFAULT_SETTINGS, sensitivity: 9999 });
  assert.equal(loadSettings().sensitivity, 300, 'valor absurdo é limitado ao teto');
});

test('HUD da partida recebe o arrastar (causa raiz não volta)', () => {
  const css = read('src/style.css');
  const main = read('src/main.ts');
  assert.match(css, /\.match-hud \{[^}]*pointer-events: auto/,
    'HUD precisa receber o toque na área livre para girar a câmera');
  assert.match(css, /\.match-hud \{[^}]*touch-action: none/,
    'arrastar não pode virar rolagem do navegador no meio da mira');
  assert.doesNotMatch(css, /\.match-hud \{[^}]*pointer-events: none/);
  assert.match(main, /hud\.setPointerCapture\(e\.pointerId\)/,
    'dedo que gira a câmera fica capturado mesmo passando sobre botões');
  assert.match(main, /slider\('Sensibilidade geral \(câmera livre\)', 'sensitivity', 10, 300/,
    'slider das Configurações vai até 300%');
  assert.match(main, /data-cal="sensitivity"/, 'calibração do Treino de Mira continua ligada');
});
