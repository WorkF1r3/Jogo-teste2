// v52: marcador do mapa grande que FUNCIONA + squad com nome/distância.
// Erick: "abre o mapa, o mapa fica quadrado e você aperta no canto ele
// não fica marcado... tá há tantos metros" + "em equipe fica o nome da
// equipe e a distância que eles estão igual no Free Fire, em squad".
// Causa do marcador: o arrasto de câmera do HUD capturava o ponteiro
// (setPointerCapture no HUD) e roubava o pointerup do canvas — a marca
// só entrava ao soltar, então nunca entrava. Agora marca no apertar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BERMUDA_WHOLE_MAP_BOUNDS, SQUAD_COLORS, bigMapTapToWorld, bigMapViewSize,
  planMarkerRoute, squadHudMarkers,
} from '../src/minimapLogic.ts';
import { ROAD_NODES, ROAD_SEGMENTS, getTerrainHeight } from '../src/map/terrain.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
// Canvas exibido na proporção real da ilha num celular deitado.
const RECT = { left: 100, top: 60, width: 1145, height: 800 };
const CENTER = { x: -28, z: 70 }; // centro inicial do mapa grande

test('v52 toque nos cantos/centro do mapa grande marca o canto certo', () => {
  const tl = bigMapTapToWorld(RECT, RECT.left, RECT.top, CENTER, 1);
  assert.deepEqual(tl, { x: BERMUDA_WHOLE_MAP_BOUNDS.minX, z: BERMUDA_WHOLE_MAP_BOUNDS.minZ },
    'canto superior esquerdo = noroeste da ilha');
  const br = bigMapTapToWorld(RECT, RECT.left + RECT.width, RECT.top + RECT.height, CENTER, 1);
  assert.deepEqual(br, { x: BERMUDA_WHOLE_MAP_BOUNDS.maxX, z: BERMUDA_WHOLE_MAP_BOUNDS.maxZ },
    'canto inferior direito = sudeste da ilha');
  const mid = bigMapTapToWorld(RECT, RECT.left + RECT.width / 2, RECT.top + RECT.height / 2, CENTER, 1);
  assert.deepEqual(mid, { x: -28, z: 70 }, 'centro da tela = centro do mapa');
  // qualquer canto, inclusive água fora da vista: prende nos limites
  const fora = bigMapTapToWorld(RECT, RECT.left - 400, RECT.top + RECT.height + 400, CENTER, 1);
  assert.deepEqual(fora, { x: BERMUDA_WHOLE_MAP_BOUNDS.minX, z: BERMUDA_WHOLE_MAP_BOUNDS.maxZ });
  // zoom 2x + pan: canto vale metade da vista ao redor do centro arrastado
  const { viewW, viewH } = bigMapViewSize(2);
  assert.equal(viewW, 572.5); assert.equal(viewH, 400);
  const zoomed = bigMapTapToWorld(RECT, RECT.left, RECT.top, { x: 408, z: 346 }, 2);
  assert.deepEqual(zoomed, { x: 122, z: 146 }, 'canto com zoom/pan (parque)');
  // distância da marca: rota/distância calculam p/ qualquer canto
  const route = planMarkerRoute({ x: 48, z: 42 }, tl,
    [...ROAD_NODES, { id: 'oilRigDeck', x: -292, z: 72 }],
    [...ROAD_SEGMENTS,
      { from: 'bridgeNorth', to: 'bridgeSouth', x1: 48, z1: 162, x2: 48, z2: 312, isBridge: true }],
    getTerrainHeight);
  assert.ok(route.straightM > 600 && route.routeM >= route.straightM,
    `canto longe tem distância: ${Math.round(route.straightM)}m`);
});

test('v52 causa do bug fechada: HUD não rouba o toque, marca no apertar', () => {
  const main = read('src/main.ts');
  assert.ok(main.includes("'.big-map'") || main.includes('.big-map'),
    'arrasto de câmera ignora o mapa grande');
  assert.match(main, /closest\('[^']*\.big-map'\)/,
    'look handler exclui .big-map (não captura o ponteiro do canvas)');
  for (const token of [
    'bigMapTapToWorld', 'markedOnDown', 'removeOnUp',
    'a marca entra JÁ no pointerdown', 'era pan, não marca',
    'm de distância · rota', 'fechar o mapa não apaga',
    'width="1145" height="800"',
  ]) assert.ok(main.includes(token), token);
  const css = read('src/style.css');
  assert.ok(css.includes('aspect-ratio: 1145 / 800'),
    'mapa na proporção real da ilha, sem ficar quadrado/esticado');
  assert.ok(css.includes('.squad-marker'), 'marcador do squad na tela');
});

test('v52 squad: nome, distância em metros e direção de cada companheiro', () => {
  // câmera olhando +Z (yaw PI): frente = +Z, direita da tela = -X
  const squad = squadHudMarkers({ x: 0, z: 0 }, Math.PI, [
    { x: 0, z: 100, name: 'Luna', hp: 180 },
    { x: -60, z: 80, name: 'Rafa', hp: 90 },
    { x: 30, z: -40, name: 'Bia', hp: 0, downed: true },
  ]);
  assert.equal(squad.length, 3);
  assert.deepEqual(squad.map((a) => a.name), ['Luna', 'Rafa', 'Bia']);
  assert.deepEqual(squad.map((a) => a.distanceM), [100, 100, 50], 'metros certos');
  assert.ok(Math.abs(squad[0].arrowDeg) < 0.1, 'na frente: seta p/ cima');
  assert.ok(Math.abs(squad[0].screenX - 50) < 0.1, 'na frente: centro da tela');
  assert.ok(squad[1].arrowDeg > 30 && squad[1].screenX > 65,
    `frente-direita: seta ${squad[1].arrowDeg.toFixed(0)}° tela ${squad[1].screenX.toFixed(0)}%`);
  assert.equal(squad[2].behind, true, 'atrás marca behind');
  assert.ok(squad[2].screenX <= 6 || squad[2].screenX >= 94,
    'atrás gruda na borda da tela');
  assert.equal(squad[2].downed, true);
  assert.equal(SQUAD_COLORS.length, 4, 'cor por membro do squad');
  // HUD/tela/minimapa/mapa grande mostram nome + metros; bots e online
  // alimentam o mesmo snapshot de aliados
  const main = read('src/main.ts');
  for (const token of [
    'squadHudMarkers', 'squad-markers', 'a.distanceM}m',
    '`${ally.name} · ${dist}m', '`${ally.name} ${dist}m`',
    'pin grudado na borda com número + metros',
  ]) assert.ok(main.includes(token), token);
  const match = read('src/match.ts');
  assert.ok(match.includes("b.team === 'ally'"), 'bots do squad no snapshot');
  assert.ok(match.includes("e.team === 'ally'"), 'online do squad no snapshot');
});

test('v52 identidade: vc57, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /android:versionCode="57"/);
  assert.match(manifest, /52\.0-marcador-mapa-squad-distancia/);
  assert.match(manifest, /com\.erick\.ilhbermuda\.parte1/);
  assert.match(manifest, /sensorLandscape|landscape/);
  assert.match(read('package.json'), /52\.0\.0-marcador-mapa-squad-distancia/);
});
