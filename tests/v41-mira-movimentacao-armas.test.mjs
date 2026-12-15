// v41: mira e movimentação no comportamento BR mobile (implementação
// original), barrinha de armas no formato do print.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  WEAPONS, bloomAfterShot, bloomRecovered, lookSensitivityForMode,
  recoilAfterShot, recoilRecovered, shotSpread,
} from '../src/matchLogic.ts';
import {
  groundMoveSpeed, isSprinting, normalizeMoveInput,
} from '../src/movement.ts';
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
function run(match, seconds, dt = 1 / 60) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) match.update(dt, match.time);
}

test('joystick analógico: zona morta, diagonal limitada e inclinação suave', () => {
  assert.equal(normalizeMoveInput(0.03, 0.03).magnitude, 0, 'toque mínimo não anda sozinho');
  const diagonal = normalizeMoveInput(1, 1);
  assert.ok(Math.abs(diagonal.magnitude - 1) < 1e-9, 'diagonal não anda 41% mais rápido');
  assert.ok(Math.abs(diagonal.x - diagonal.y) < 1e-9);
  const half = normalizeMoveInput(0, 0.5);
  const full = normalizeMoveInput(0, 1);
  assert.ok(half.magnitude > 0.3 && half.magnitude < 0.55, 'inclinar metade anda devagar');
  assert.equal(full.magnitude, 1);
  assert.equal(normalizeMoveInput(Number.NaN, 1).magnitude, 1, 'valor quebrado não trava');
});

test('movimento: empurrar tudo pra frente corre; lateral/trás/postura seguram', () => {
  const full = normalizeMoveInput(0, 1);
  const side = normalizeMoveInput(1, 0);
  const back = normalizeMoveInput(0, -1);
  assert.equal(isSprinting(full, { stance: 'stand' }), true, 'joystick no talo = correr');
  assert.ok(groundMoveSpeed(full, { stance: 'stand' }) > 6.5 && groundMoveSpeed(full, { stance: 'stand' }) < 7.2, 'corrida v48 rápida porém controlada');
  assert.ok(groundMoveSpeed(side, { stance: 'stand' }) < groundMoveSpeed(full, { stance: 'stand' }));
  assert.ok(groundMoveSpeed(back, { stance: 'stand' }) < groundMoveSpeed(side, { stance: 'stand' }));
  assert.ok(groundMoveSpeed(full, { stance: 'crouch' }) < 4);
  assert.ok(groundMoveSpeed(full, { stance: 'prone' }) < 2.2);
  assert.ok(groundMoveSpeed(full, { stance: 'stand', scoped: true, scopeZoom: 4 }) <= 3.2);
  assert.ok(groundMoveSpeed(full, { stance: 'stand', firing: true }) <= 6);
  assert.equal(isSprinting(full, { stance: 'stand', firing: true }), false,
    'atirando não corre no talo');
});

test('sensibilidade por modo: livre > ADS > 2x > 4x > 8x, sem ficar pesada', () => {
  const free = lookSensitivityForMode({ sensitivity: 100 }, 'free');
  const ads = lookSensitivityForMode({ sensitivityAds: 100 }, 'ads');
  const s2 = lookSensitivityForMode({ sensitivityScope2: 100 }, 'scope2');
  const s4 = lookSensitivityForMode({ sensitivityScope4: 100 }, 'scope4');
  const s8 = lookSensitivityForMode({ sensitivityScope8: 100 }, 'scope8');
  assert.ok(free > ads && ads > s2 && s2 > s4 && s4 > s8);
  assert.ok(Math.abs(ads / free - 0.85) < 1e-9);
  assert.ok(Math.abs(s8 / free - 0.32) < 1e-9);
});

test('dispersão dinâmica: parado/agachado/mirando fecha; correr/pular/rajada abre', () => {
  const def = WEAPONS.rifle;
  const still = shotSpread(def, { speedMps: 0 });
  const running = shotSpread(def, { speedMps: 10 });
  const jumping = shotSpread(def, { speedMps: 6, airborne: true });
  const crouched = shotSpread(def, { speedMps: 0, stance: 'crouch' });
  const scoped = shotSpread(def, { speedMps: 0, scoped: true, scopeZoom: 4 });
  const burst = shotSpread(def, { speedMps: 0, bloom: 1 });
  assert.ok(running > still * 1.4);
  assert.ok(jumping > running);
  assert.ok(crouched < still);
  assert.ok(scoped < still * 0.25);
  assert.ok(burst > still * 1.45, "v42: rajada abre menos");
});

test('recuo por arma com teto e recuperação; bloom sobe e desce', () => {
  assert.ok(WEAPONS.sniper.recoil > WEAPONS.mp5.recoil);
  assert.ok(WEAPONS.pistola.drawTime < WEAPONS.sniper.drawTime, 'pistola saca mais rápido');
  let recoil = 0;
  for (let i = 0; i < 30; i++) recoil = recoilAfterShot(recoil, WEAPONS.rifle);
  assert.ok(recoil <= 0.042 + 1e-9, 'rajada longa não joga a mira pro céu');
  assert.ok(recoilRecovered(recoil, 0.25) < recoil * 0.25, 'recupera rápido ao soltar');
  const bloom = bloomAfterShot(0, WEAPONS.rifle);
  assert.ok(bloom > 0 && bloomRecovered(bloom, 0.5) < bloom * 0.2);
});

test('troca rápida: saque curto segura o tiro e depois dispara segurando', () => {
  const { match } = makeMatch();
  match.slots = [
    { id: 'rifle', ammo: 30, reserve: 90, attachments: [] },
    { id: 'smg', ammo: 32, reserve: 64, attachments: [] },
    { id: 'pistola', ammo: 12, reserve: 48, attachments: [] },
  ];
  match.activeSlot = 0;
  match.switchWeapon(2);
  let snap = match.snapshot();
  assert.equal(snap.activeSlot, 2);
  assert.equal(snap.drawing, true, 'saque em andamento aparece no HUD');
  assert.equal(snap.slots[2].id, 'pistola');
  assert.equal(snap.slots[2].auto, false, 'barrinha sabe mostrar SEMI');
  match.setFiring(true);
  run(match, 0.05);
  assert.equal(match.slots[2].ammo, 12, 'não atira no meio do saque');
  run(match, 0.25);
  assert.ok(match.slots[2].ammo < 12, 'segurando o botão, atira ao terminar o saque');
  match.setFiring(false);
  match.switchWeapon(3);
  snap = match.snapshot();
  assert.equal(snap.activeSlot, 3, 'corpo a corpo separado dos 3 slots de arma');
  assert.ok(snap.aimSpread >= 0);
});

test('partida: joystick no talo corre e snapshot avisa sprint/mira dinâmica', () => {
  const { match } = makeMatch();
  match.playerPos.set(0, Math.max(getTerrainHeight(0, 0), 0.15), 0);
  match.playerVel = { x: 0, z: 0 };
  match.grounded = true;
  match.setMove(0, 1);
  run(match, 1.2);
  const snap = match.snapshot();
  assert.equal(snap.sprinting, true);
  const speed = Math.hypot(match.playerVel.x, match.playerVel.z);
  assert.ok(speed > 6.5 && speed < 7.2, `correndo controlado v48 (${speed.toFixed(1)} m/s)`);
  assert.ok(snap.aimSpread > 0, 'mira dinâmica tem dispersão pra desenhar');
  match.setMove(0, 0);
  run(match, 0.6);
  assert.ok(Math.hypot(match.playerVel.x, match.playerVel.z) < 1.5,
    'soltou o joystick, para sem deslizar longe');
});

test('barrinha formato print: AUTO, silhueta, reserva e último slot pistola/Mini Uzi', () => {
  const main = read('src/main.ts');
  const css = read('src/style.css');
  assert.match(main, /data-testid="fire-mode"/);
  assert.match(main, /active\.auto \? 'AUTO' : 'SEMI'/);
  assert.match(main, /weaponSilhouette\(slot\.id\)/);
  assert.match(main, /slot-reserve">\$\{slot\.reserve\}/);
  assert.match(main, /slot-reserve">\$\{slot\.reserve\}/);
  assert.match(main, /aimSpread \* 850/, 'crosshair abre com a dispersão real');
  assert.match(css, /\.weapon-slot\.stacked \.slot-reserve/);
  assert.match(css, /touch-action: none/);
});

test('identidade v41: versionCode 46, landscape, mesmo package', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
});
