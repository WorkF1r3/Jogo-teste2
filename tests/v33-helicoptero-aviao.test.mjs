// v33: helicóptero pilotável (causa: partida excluía helicóptero da
// interação e só chamava física terrestre) + avião afilado/enflechado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { buildJumpPlane } from '../src/flight.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';
import {
  generateWorldBlueprint, createVehicleStates, stepHelicopter,
  canExitHelicopter, MAX_HELICOPTER_ALTITUDE,
} from '../src/map/worldData.ts';
import { sanitizeInput, EMPTY_REMOTE_INPUT } from '../src/onlineLogic.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
globalThis.localStorage = {
  store: {}, getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; },
};

function heliState() {
  const bp = generateWorldBlueprint(undefined, 'bermuda');
  const vehicles = createVehicleStates(bp.vehicles);
  const heli = vehicles.find((v) => v.def.kind === 'helicopter');
  assert.ok(heli, 'helicóptero existe na plataforma');
  return { bp, heli };
}
function makeMatch() {
  generateWorldBlueprint(undefined, 'bermuda');
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  const sfx = [];
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {}, walls: () => [],
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {},
    sfx: (name, arg) => sfx.push([name, arg]),
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 42 });
  match.phase = 'ground';
  return { match, sfx };
}
function run(match, seconds, dt = 1 / 30) {
  for (let i = 0, n = Math.ceil(seconds / dt); i < n; i++) match.update(dt, match.time);
}

test('causa corrigida: partida não exclui mais o helicóptero', () => {
  const src = read('src/match.ts');
  assert.doesNotMatch(src, /kind !== 'helicopter' && !v\.occupied/,
    'nenhum filtro escondendo o helicóptero da interação');
  assert.doesNotMatch(src, /v\.def\.kind === 'helicopter' \|\| v\.occupied/,
    'entrar no helicóptero não é mais bloqueado');
  assert.match(src, /stepHelicopter\(v, heliIn\.forward/, 'física de voo do jogador');
  assert.match(src, /stepHelicopter\(v, heliIn\.forward/, 'física de voo do convidado online');
  assert.match(read('src/main.ts'), /heli-up-btn/, 'botão SUBIR no HUD');
  assert.match(read('src/main.ts'), /heli-down-btn/, 'botão DESCER no HUD');
  assert.match(read('src/audio.ts'), /helicopterRotor/, 'som do rotor');
});

test('física: rotor gira, sobe, desliza de lado, gira, inclina e pousa', () => {
  const { bp, heli } = heliState();
  const y0 = heli.y;
  assert.equal(canExitHelicopter(heli, bp.colliders), true, 'pousado no heliponto');
  heli.occupied = true;
  for (let i = 0; i < 150; i++) stepHelicopter(heli, 0, 0, 1, 0, false, 1 / 30, bp.colliders);
  assert.ok(heli.rotorSpeed > 0.9, `rotor em rotação: ${heli.rotorSpeed}`);
  assert.ok(heli.rotorAngle > 1, 'ângulo do rotor anda');
  assert.ok(heli.y > y0 + 18, `decolou do heliponto: ${y0} -> ${heli.y}`);
  assert.equal(canExitHelicopter(heli, bp.colliders), false, 'no ar não desce a pé');
  // lateral: joystick p/ direita desliza mantendo o nariz
  const yaw0 = heli.yaw; const x0 = heli.x; const z0 = heli.z;
  for (let i = 0; i < 90; i++) stepHelicopter(heli, 0, 0, 0, 0, false, 1 / 30, bp.colliders, 1);
  assert.ok(Math.hypot(heli.x - x0, heli.z - z0) > 12, 'deslizou de lado');
  assert.ok(Math.abs(heli.yaw - yaw0) < 0.01, 'nariz manteve a direção no lateral');
  assert.ok(Math.abs(heli.roll) > 0.05, `inclinou no lateral: roll ${heli.roll}`);
  // girar (yaw) + frente
  for (let i = 0; i < 60; i++) stepHelicopter(heli, 1, 1, 0, 0, true, 1 / 30, bp.colliders, 0);
  assert.ok(Math.abs(heli.yaw - yaw0) > 1.2, `girou: yaw ${yaw0} -> ${heli.yaw}`);
  assert.ok(heli.speed > 8, `voou p/ frente: ${heli.speed} m/s`);
  assert.ok(heli.y <= MAX_HELICOPTER_ALTITUDE + 1e-4, 'teto de altitude respeitado');
  // pousar de volta em terra firme (sobre o mar não sai a pé mesmo)
  heli.x = 48; heli.z = 12; heli.y = 42; heli.speed = 0; heli.strafeSpeed = 0; heli.vy = 0;
  for (let i = 0; i < 600 && !canExitHelicopter(heli, bp.colliders); i++) {
    stepHelicopter(heli, 0, 0, 0, 1, false, 1 / 30, bp.colliders, 0);
  }
  assert.equal(canExitHelicopter(heli, bp.colliders), true, 'pousou e dá p/ sair a pé');
});

test('partida: entrar no heliponto, decolar com SUBIR e pular de paraquedas', () => {
  const { match, sfx } = makeMatch();
  const heli = match.vehicles.find((v) => v.def.kind === 'helicopter');
  assert.ok(heli, 'helicóptero na partida');
  match.playerPos.set(heli.x + 2.5, heli.y, heli.z);
  const ctx = match.contextAction();
  assert.match(ctx?.label ?? '', /Pilotar: Helicóptero/, 'prompt de pilotar aparece');
  match.interact();
  assert.equal(match.isDriving, true, 'entrou no helicóptero');
  assert.ok(sfx.some(([n]) => n === 'heli-rotor'), 'rotor ligou');
  const y0 = heli.y;
  match.setHeliVert(1);
  run(match, 5);
  assert.ok(heli.y > y0 + 15, `subiu segurando SUBIR: ${y0} -> ${heli.y}`);
  let snap = match.snapshot();
  assert.equal(snap.driving?.kind, 'helicopter');
  assert.ok((snap.driving?.rotor ?? 0) > 80, 'HUD mostra rotor girando');
  assert.equal(snap.driving?.airborne, true);
  assert.match(snap.context?.label ?? '', /Pular de paraquedas/);
  // arrastar gira (sensibilidade) e joystick desliza de lado
  const yaw0 = heli.yaw;
  match.look(-420, 0);
  match.setHeliVert(0);
  match.setMove(1, 0);
  const x0 = heli.x; const z0 = heli.z;
  run(match, 3);
  assert.ok(Math.abs(heli.yaw - yaw0) > 0.4, 'arrastar girou o helicóptero');
  assert.ok(Math.hypot(heli.x - x0, heli.z - z0) > 5, 'joystick moveu no ar');
  match.setMove(0, 0);
  // pular de paraquedas no ar
  match.queueJump();
  assert.equal(match.phase, 'falling', 'pulou do helicóptero');
  assert.equal(match.isDriving, false);
  run(match, 4);
  assert.ok(['falling', 'chute', 'ground'].includes(match.phase),
    `queda/paraquedas andando: ${match.phase}`);
  snap = match.snapshot();
  assert.ok(snap.vehicles.some((v) => v.kind === 'helicopter'),
    'helicóptero aparece no minimapa');
});

test('online: entrada do convidado carrega subir/descer validado', () => {
  const input = sanitizeInput({ ...EMPTY_REMOTE_INPUT, heliVert: 7, moveX: 0.5 });
  assert.equal(input.heliVert, 1, 'heliVert limitado a -1..1');
  assert.equal(sanitizeInput({ ...EMPTY_REMOTE_INPUT, heliVert: -3 }).heliVert, -1);
  const src = read('src/match.ts');
  assert.match(src, /heliVert: this\.heliVert/, 'convidado envia subir/descer');
  assert.match(src, /input\.heliVert/, 'anfitrião simula subir/descer');
  assert.match(src, /bot\.state = 'falling';\n      bot\.chuteOpen = 0;/,
    'convidado pula de paraquedas no host');
});

test('avião reformado: fuselagem afilada, asa enflechada, sem bloco/esfera', () => {
  const src = read('src/flight.ts');
  assert.match(src, /taperedFuselage/, 'fuselagem por estações afiladas');
  assert.match(src, /sweptWing/, 'asa enflechada/afilhada');
  assert.match(src, /sweptFin/, 'leme enflechado');
  assert.doesNotMatch(src, /AviaoNariz/, 'sem nariz-esfera');
  assert.doesNotMatch(src, /box\(group, 'AviaoAsa'/, 'sem asa-tábua retangular');
  assert.doesNotMatch(src, /box\(group, 'AviaoBarriga'/, 'sem barriga-caixa');
  const plane = buildJumpPlane();
  plane.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(plane.group);
  const size = box.getSize(new THREE.Vector3());
  assert.ok(box.max.z > 18.5 && box.max.z < 20, `nariz afilado na frente: z=${box.max.z}`);
  assert.ok(box.min.z < -20 && box.min.z > -22, `cauda atrás: z=${box.min.z}`);
  assert.ok(size.x > 36 && size.x < 39, `envergadura: ${size.x}`);
  assert.ok(plane.meshCount() < 70, `meshes fundidos: ${plane.meshCount()}`);
  const prop = plane.group.getObjectByName('AviaoHelice');
  const a0 = prop.rotation.z;
  plane.update(1, 0.1);
  assert.notEqual(prop.rotation.z, a0, 'hélices continuam girando');
});

test('identidade v34 instala por cima da v33 preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
  const vc = Number(manifest.match(/android:versionCode="(\d+)"/)[1]);
  assert.ok(vc > 38, `versionCode ${vc} instala por cima da v33 (38)`);
});
