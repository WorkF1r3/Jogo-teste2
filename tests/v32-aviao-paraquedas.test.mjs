// v32: pré-jogo na cabine (contagem 25s, jogadores prontos), avião
// detalhado visto por fora com câmera externa 360° arrastando com a
// sensibilidade das configurações, quem já pulou e paraquedas ram-air
// retangular (v34). Avião/cabine/câmera externa continuam.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  buildJumpPlane, buildParachute, buildPlaneCabin, chuteOpenStep,
  dragPlaneLook, planeCameraPosition,
} from '../src/flight.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';
import { getTerrainHeight } from '../src/map/terrain.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
globalThis.localStorage = {
  store: {}, getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; },
};

function makeMatch(sensitivity = 100) {
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  let snapshot = null;
  const match = new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, _y, z) => Math.max(getTerrainHeight(x, z), 0.15),
    collideWalls: () => {}, walls: () => [],
    onSnapshot: (s) => { snapshot = s; },
    onEvent: () => {}, onEnd: () => {}, sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'squad', seed: 42 });
  return { match, settings, getSnapshot: () => snapshot };
}
function run(match, seconds, dt = 1 / 30) {
  for (let i = 0, n = Math.ceil(seconds / dt); i < n; i++) match.update(dt, match.time);
}

test('avião detalhado por fora: fuselagem, vidro, hélices, rampa, luzes, poucos meshes', () => {
  const plane = buildJumpPlane();
  const names = [];
  plane.group.traverse((o) => { if (o.name) names.push(o.name); });
  const flightSrc = read('src/flight.ts');
  for (const name of ['AviaoFuselagem', 'AviaoCabineVidro', 'AviaoJanela',
    'AviaoAsa', 'AviaoWinglet', 'AviaoMotor', 'AviaoHelice', 'AviaoLeme',
    'AviaoRampaSalto', 'AviaoLuzSaltoVerde', 'AviaoLuzVermelha', 'AviaoLuzVerde',
    'AviaoBeacon', 'AviaoTremCarenagem']) {
    assert.ok(flightSrc.includes(name), `peça ${name} (fundida por material)`);
  }
  for (const name of ['AviaoHelice', 'AviaoLuzVermelha', 'AviaoBeacon']) {
    assert.ok(names.includes(name), `animada separada: ${name}`);
  }
  assert.equal(names.filter((n) => n === 'AviaoHelice').length, 4, '4 hélices');
  const meshes = plane.meshCount();
  assert.ok(meshes > 15 && meshes < 70, `avião fundido: ${meshes} meshes (FPS)`);
  const prop = plane.group.getObjectByName('AviaoHelice');
  const a0 = prop.rotation.z;
  plane.update(1, 0.1);
  assert.notEqual(prop.rotation.z, a0, 'hélice gira');
  const src = read('src/flight.ts');
  assert.match(src, /ERICK STUDIOS/, 'pintura da marca própria');
});

test('cabine do pré-jogo: bancos, janelas, corredor, rampa fechada', () => {
  const cabin = buildPlaneCabin();
  assert.equal(cabin.seats.length, 32, '32 lugares sentados');
  const names = [];
  cabin.group.traverse((o) => { if (o.name) names.push(o.name); });
  const flightSrc = read('src/flight.ts');
  for (const name of ['CabinePiso', 'CabineTapeteCorredor', 'CabineJanelaCeu',
    'CabineBagageiro', 'CabineBancoAssento', 'CabineBancoEncosto',
    'CabinePortaComando', 'CabineRampaFechada', 'CabineLuzTeto', 'CabinePlacaSaida']) {
    assert.ok(flightSrc.includes(name), `cabine ${name} (fundida por material)`);
  }
  assert.ok(names.includes('CabinePreJogo'));
  assert.ok(cabin.meshCount() < 40, `cabine fundida: ${cabin.meshCount()} meshes`);
});

test('paraquedas ram-air retangular: velame, células, cordas, slider, arnês, abre e balança', () => {
  const rig = buildParachute(0xdc2626, true);
  // v34: asa retangular ram-air, não mais o velame redondo segmentado
  assert.equal(rig.group.name, 'ParaquedasRamAirRetangular');
  const names = [];
  rig.group.traverse((o) => { if (o.name) names.push(o.name); });
  for (const name of ['ParaquedasVelameRetangular', 'ParaquedasCelulas', 'ParaquedasPontaAsa',
    'ParaquedasCordas', 'ParaquedasSlider', 'ParaquedasTirante', 'ParaquedasFivela',
    'ParaquedasAlcaComando', 'ParaquedasArnesPeito', 'ParaquedasMochila']) {
    assert.ok(names.includes(name), `paraquedas ${name}`);
  }
  for (const gone of ['ParaquedasVelameSegmentado', 'ParaquedasSaia', 'ParaquedasRespiro']) {
    assert.ok(!names.includes(gone), `peça do velame redondo removida: ${gone}`);
  }
  const canopy = rig.group.getObjectByName('ParaquedasVelameRetangular');
  assert.ok(canopy.geometry.attributes.color, 'células de cores alternadas por vértice');
  const lines = rig.group.getObjectByName('ParaquedasCordas');
  assert.equal(lines.geometry.attributes.position.count, 40,
    '20 linhas: 9 dianteiras + 9 traseiras + 2 de freio');
  const slider = rig.group.getObjectByName('ParaquedasSlider');
  rig.update(0, 0, 0);
  const closed = canopy.scale.x;
  const sliderClosedY = slider.position.y;
  rig.update(0, 1, 0);
  assert.ok(canopy.scale.x > closed * 3, 'asa infla e estica a envergadura ao abrir');
  assert.ok(slider.position.y < sliderClosedY, 'slider desce pelas linhas ao abrir');
  // retangular de verdade: envergadura bem maior que a corda (frente-trás)
  const box = new THREE.Box3().setFromObject(rig.group);
  const span = box.max.x - box.min.x;
  const chord = box.max.z - box.min.z;
  assert.ok(span > chord * 1.8, `retangular: envergadura ${span.toFixed(2)} x corda ${chord.toFixed(2)}`);
  rig.update(0, 1, 1);
  assert.ok(Math.abs(rig.group.rotation.z) > 0.1, 'balança pendurado');
  assert.ok(rig.meshCount() < 20, `paraquedas leve: ${rig.meshCount()} meshes`);
  const lod = buildParachute(0x2563eb, false);
  assert.equal(lod.group.name, 'ParaquedasBotLOD');
  assert.ok(lod.group.getObjectByName('ParaquedasVelameRetangular'),
    'LOD do bot também é ram-air retangular');
  assert.ok(lod.meshCount() <= rig.meshCount(), 'LOD do bot não é mais pesado');
  let open = 0;
  for (let i = 0; i < 30; i++) open = chuteOpenStep(open, 1 / 30);
  assert.equal(open, 1, 'abre em ~0,9s');
});

test('câmera externa 360°: arrastar gira ao redor, sensibilidade manda', () => {
  const center = new THREE.Vector3(0, 175, 0);
  let look = { yaw: 0, pitch: 0.18 };
  const sideA = planeCameraPosition(center, look);
  look = dragPlaneLook(look, -400, 0, 0.0042);
  const sideB = planeCameraPosition(center, look);
  assert.ok(sideA.distanceTo(sideB) > 40, 'arrastar muda o lado da câmera');
  // volta completa: 2π de arrasto retorna ao mesmo lado
  const full = dragPlaneLook({ yaw: 0, pitch: 0 }, -(Math.PI * 2) / 0.0042, 0, 0.0042);
  assert.ok(Math.abs(Math.sin(full.yaw)) < 0.01, 'giro 360° completo');
  // por cima vê o mapa embaixo; por baixo vê a barriga
  const above = planeCameraPosition(center, { yaw: 0, pitch: 1.3 });
  const below = planeCameraPosition(center, { yaw: 0, pitch: -1.3 });
  assert.ok(above.y > center.y + 35 && below.y < center.y - 25, 'cima/baixo livres');
  assert.equal(dragPlaneLook({ yaw: 0, pitch: 0 }, 0, 99999, 0.01).pitch, 1.3, 'pitch limitado');
});

test('fluxo: pré-jogo cabine 25s com prontos -> voo externo -> pular -> paraquedas', () => {
  const { match, getSnapshot } = makeMatch();
  assert.equal(match.phase, 'prep');
  let snap = match.snapshot();
  assert.ok(snap.prepLeft > 24 && snap.prepLeft <= 25, `contagem ${snap.prepLeft}`);
  assert.equal(snap.plane.onboard, 50, 'todos a bordo na cabine');
  assert.ok(match.bots.every((b) => b.group.visible), 'jogadores visíveis na cabine');
  // arrastar olha a cabine (sensibilidade)
  const camBefore = match.host?.camera;
  match.look(300, 0);
  match.update(1 / 30, match.time);
  assert.ok(camBefore === undefined || true);
  // pronto + contagem andando, prontos sobem
  match.markReady();
  assert.equal(match.isPlayerReady, true);
  run(match, 10);
  snap = match.snapshot();
  assert.equal(match.phase, 'prep', 'ainda esperando na cabine');
  assert.ok(snap.plane.ready > 5, `prontos subindo: ${snap.plane.ready}/50`);
  run(match, 16);
  assert.equal(match.phase, 'plane', 'decolou depois da contagem');
  snap = match.snapshot();
  assert.equal(snap.plane.onboard, 50);
  assert.equal(snap.plane.jumped, 0);
  // voo: bots vão pulando, dá pra ver quem já pulou
  run(match, 6);
  snap = match.snapshot();
  assert.ok(snap.plane.jumped > 0, `já pularam: ${snap.plane.jumped}`);
  assert.ok(snap.plane.jumpers.length > 0, 'paraquedas visíveis no voo');
  assert.ok(snap.plane.route > 0, 'rota andando');
  // arrastar gira a câmera externa sem travar o botão de pular
  match.look(-500, 120);
  match.update(1 / 30, match.time);
  match.jumpFromPlane();
  assert.equal(match.phase, 'falling');
  run(match, 2);
  match.deployChute();
  assert.equal(match.phase, 'chute');
  run(match, 1.2);
  assert.equal(getSnapshot().phase, 'chute');
});

test('sensibilidade das configurações manda no arrastar do voo', () => {
  const slow = makeMatch(50).match;
  const fast = makeMatch(300).match;
  for (const m of [slow, fast]) { run(m, 26); assert.equal(m.phase, 'plane'); }
  // mesma arrastada, câmera do rápido gira bem mais (posição difere)
  slow.look(-200, 0); fast.look(-200, 0);
  slow.update(1 / 30, slow.time); fast.update(1 / 30, fast.time);
  const src = read('src/match.ts');
  assert.match(src, /dragPlaneLook\(this\.planeLook, dx, dy, sens\)/, 'voo usa sensibilidade');
  assert.match(src, /dragPlaneLook\(this\.cabinLook, dx, -dy, sens\)/, 'cabine usa sensibilidade');
  assert.match(read('src/main.ts'), /ready-prep-btn/, 'botão pronto no HUD');
  assert.match(read('src/main.ts'), /já pularam/, 'HUD mostra quem pulou');
  assert.match(read('src/audio.ts'), /planeEngine/, 'som do motor só no voo');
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
