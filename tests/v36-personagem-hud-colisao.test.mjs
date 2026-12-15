// v36: personagem limpo sem bolha, HUD do print, colisão/câmera,
// arma presa na mão, atropelamento, mira central e exploração livre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { parseHumanTemplate, createHumanFigure } from '../src/characters.ts';
import { WEAPON_MODEL_SPECS } from '../src/weapons.ts';
import { backpackById } from '../src/cosmetics.ts';
import {
  generateWorldBlueprint, buildWorldColliders, moveWithWorldCollision,
  cameraClearFraction, sampleSupportHeight, vehicleRunOverDamage,
  vehicleHitsPoint, STRUCTURES,
} from '../src/map/worldData.ts';
import { getTerrainHeight, getRoadInfo } from '../src/map/terrain.ts';
import { Match } from '../src/match.ts';
import { buildHero } from '../src/hero.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
async function figure(gender, opts = {}) {
  const file = gender === 'f' ? 'public/models/aurora.glb' : 'public/models/atlas.glb';
  const data = readFileSync(new URL(`../${file}`, import.meta.url));
  const tpl = await parseHumanTemplate(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  return createHumanFigure(tpl, gender, opts);
}

test('personagem limpo: sem bolha no corpo, capacete só com loot', async () => {
  const src = read('src/characters.ts');
  const outfit = src.slice(src.indexOf('function outfitPieces'), src.indexOf('function hatPieces'));
  const helmet = src.slice(src.indexOf('function helmetPieces'), src.indexOf('function backpackPieces'));
  const backpack = src.slice(src.indexOf('function backpackPieces'), src.indexOf('const garmentMaterial'));
  // v38: elipsoide só em tênis/bolso/ombro da manga — nunca bolha no corpo
  const ellLines = outfit.split('\n').filter((l) => /ell\(/.test(l)
    && !/head:cabelo|tenis|bolso|manga|bone, ell|chapeu|colete|botão|pompom/.test(l));
  assert.deepEqual(ellLines, [], 'roupa sem bolha no corpo (coque é cabelo)');
  assert.doesNotMatch(backpack, /ell\(/, 'mochila sem bolha');
  assert.match(helmet, /if \(level < 1\) return \[\]/, 'sem loot = cabeça limpa');
  assert.match(helmet, /viseira RETA/, 'viseira reta, não bolha');
  for (const g of ['f', 'm']) {
    const clean = await figure(g, {});
    const withHelmet = await figure(g, { helmetLevel: 3 });
    const withPack = await figure(g, { backpack: backpackById('padrao') });
    assert.ok(clean.meshCount() <= 22, `${g} limpo poucas meshes fundidas`);
    assert.ok(withHelmet.meshCount() >= clean.meshCount(), `${g} capacete aparece com loot (fundido)`);
    const verts = (fig) => { let n = 0; fig.group.traverse((o) => { if (o.isMesh) n += o.geometry.attributes.position.count; }); return n; };
    assert.ok(verts(withPack) > verts(clean), `${g} mochila só equipada`);
  }
  assert.match(read('src/main.ts'), /setBackpackById\('nenhuma'\).*lobby limpo/);
});

test('arma presa na mão direita e esquerda no apoio (todas as armas)', async () => {
  for (const g of ['f', 'm']) {
    for (const [id, spec] of Object.entries(WEAPON_MODEL_SPECS)) {
      const fig = await figure(g, {});
      let t = 0;
      for (let i = 0; i < 40; i++) {
        t += 1 / 60;
        fig.pose(t, 0, 1, false, {
          speedMps: 0, pitch: 0, weaponReach: spec.foregrip.z - spec.grip.z,
        });
      }
      const r = fig.handAnchor('R');
      const l = fig.handAnchor('L');
      assert.ok(r && l, `${g} ${id} mãos existem`);
      assert.ok(r.x < -0.15 && r.y > 1.25 && r.y < 1.55 && r.z > 0.15,
        `${g} ${id} mão direita no punho ${r.toArray()}`);
      const fore = {
        x: r.x + spec.foregrip.x - spec.grip.x,
        y: r.y + spec.foregrip.y - spec.grip.y,
        z: r.z + spec.foregrip.z - spec.grip.z,
      };
      const d = Math.hypot(l.x - fore.x, l.y - fore.y, l.z - fore.z);
      assert.ok(d < 0.34, `${g} ${id} mão esquerda perto do apoio: ${d.toFixed(2)}m`);
      assert.ok(l.x < 0.05, `${g} ${id} esquerda cruza o corpo p/ apoio`);
    }
  }
  const match = read('src/match.ts');
  assert.match(match, /handAnchor\('R'\)/, 'arma ancorada na mão real');
  assert.doesNotMatch(match, /playerWeapon\.position\.lerp/, 'sem atraso/flutuação');
});

test('HUD no formato do print: grade direita, equipe, fogo grande, HP centro', () => {
  const css = read('src/style.css');
  const main = read('src/main.ts');
  assert.match(css, /v36: HUD fiel ao FORMATO do print/);
  assert.match(css, /\.weapon-stack \{ right: 0; top: 6\.2vh/);
  assert.match(css, /grid-template-areas: "ammo ammo ammo" "s0 s1 s2"/);
  assert.match(css, /\.item-bar \{ right: 0;/);
  assert.match(css, /fire-btn.*25vh/s);
  assert.match(css, /\.vitals \{ position: absolute; left: 50%/);
  assert.match(main, /hud-side-icons/);
  assert.match(main, /fire-bullet/);
  assert.match(main, /ally-row/);
  assert.match(main, /items-deco/);
});

test('colisão varrida: canto/parede não atravessa em velocidade', () => {
  generateWorldBlueprint(undefined, 'bermuda');
  const cols = buildWorldColliders();
  const wall = cols.walls.find((w) => w.maxY - w.minY > 3 && w.maxX - w.minX > 4);
  assert.ok(wall, 'parede de casa existe');
  const pos = { x: (wall.minX + wall.maxX) / 2, y: wall.minY + 0.1, z: wall.minZ - 2 };
  moveWithWorldCollision(pos, 0, 6, cols); // sprint contra a parede
  assert.ok(pos.z < wall.minZ, `não atravessou: z=${pos.z} parede=${wall.minZ}`);
  assert.ok(pos.z > wall.minZ - 1.2, 'encostou sem prender longe');
});

test('estrada: apoio acompanha asfalto (perna não entra no canto)', () => {
  generateWorldBlueprint(undefined, 'bermuda');
  const cols = buildWorldColliders();
  // ponto sobre a avenida central (nó bimaCross 48,-24)
  const x = 48; const z = -24;
  assert.ok(getRoadInfo(x, z).onRoad, 'ponto é estrada');
  const terrain = getTerrainHeight(x, z);
  const support = sampleSupportHeight(x, terrain + 0.2, z, cols);
  assert.ok(support.y >= terrain + 0.08, `apoio no asfalto: ${support.y} vs ${terrain}`);
});

test('escada de casa sobe/desce e câmera não entra no teto', () => {
  generateWorldBlueprint(undefined, 'bermuda');
  const cols = buildWorldColliders();
  const house = STRUCTURES.find((s) => s.kind.startsWith('house-') && s.rotY === 0);
  assert.ok(house, 'casa de referência');
  const hw = house.width / 2;
  const stairX = house.x + hw - 1.35;
  let y = house.baseY + 0.28;
  let maxY = y;
  for (let z = house.z + 2.0; z >= house.z - 2.7; z -= 0.12) {
    y = sampleSupportHeight(stairX, y, z, cols).y;
    maxY = Math.max(maxY, y);
  }
  assert.ok(maxY > house.baseY + 3.4, `subiu ao 1º andar: ${maxY}`);
  let downY = maxY;
  for (let z = house.z - 2.7; z <= house.z + 2.0; z += 0.12) {
    downY = sampleSupportHeight(stairX, downY, z, cols).y;
  }
  assert.ok(downY < house.baseY + 1.2, `desceu de volta: ${downY}`);
  // câmera dentro da casa olhando p/ fora: segmento cruza parede/laje
  const head = { x: house.x, y: house.baseY + 1.7, z: house.z };
  const desired = { x: house.x, y: house.baseY + 4.5, z: house.z + 9 };
  const frac = cameraClearFraction(head, desired, cols);
  assert.ok(frac < 1 && frac > 0.02, `câmera encurta antes do teto: ${frac}`);
});

test('atropelamento: dano por velocidade e caixa do veículo', () => {
  assert.equal(vehicleRunOverDamage(2, 'jeep'), 0);
  assert.ok(vehicleRunOverDamage(8, 'jeep') > 40);
  assert.ok(vehicleRunOverDamage(20, 'truck') > vehicleRunOverDamage(20, 'moto'));
  const v = { x: 0, y: 5, z: 0, yaw: 0, def: { kind: 'jeep' } };
  assert.ok(vehicleHitsPoint(v, { x: 0.5, y: 5.2, z: 2.2 }));
  assert.ok(!vehicleHitsPoint(v, { x: 4, y: 5.2, z: 0 }));
  assert.match(read('src/match.ts'), /applyVehicleRunOver/);
});

test('mira converge p/ centro da tela (sem sair paralela ao ombro)', () => {
  const src = read('src/match.ts');
  assert.match(src, /private aimRay\(\)/);
  assert.match(src, /aimDirection\(\)/, 'v42: direção imediata do dedo, sem esperar câmera');
  assert.match(src, /const ray = this\.aimRay\(\)/);
  assert.doesNotMatch(src, /const origin = this\.host\.camera\.position\.clone\(\);\n    let baseDir = this\.aimDirection/);
});

function makeExploreMatch() {
  generateWorldBlueprint(undefined, 'bermuda');
  const cols = buildWorldColliders();
  const settings = {
    quality: 'alto', volume: 80, music: 60, muted: false, sensitivity: 100,
    aimAssist: 70, joystickSide: 'left', joystickSize: 100, hudOpacity: 92, showFps: false,
  };
  return new Match({
    scene: new THREE.Scene(),
    camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 2400),
    hero: buildHero(0),
    getSettings: () => settings,
    supportHeight: (x, y, z) => sampleSupportHeight(x, y, z, cols).y,
    collideWalls: () => {}, walls: () => cols.walls, colliders: () => cols,
    onSnapshot: () => {}, onEvent: () => {}, onEnd: () => {}, sfx: () => {},
  }, { nickname: 'ErickTeste', mode: 'solo', seed: 7, explore: true });
}

test('Explorar Bermuda: sem bots, sem zona, veículos livres', () => {
  const match = makeExploreMatch();
  assert.equal(match.explore, true);
  assert.equal(match.phase, 'ground');
  assert.equal(match.bots.length, 0, 'sem inimigos');
  assert.ok(match.vehicles.length > 5, 'veículos no mapa');
  assert.ok(match.vehicles.some((v) => v.def.kind === 'helicopter'), 'helicóptero livre');
  for (let i = 0; i < 120; i++) match.update(1 / 60, match.time);
  assert.equal(match.zone.active, false, 'zona nunca ativa');
  const snap = match.snapshot();
  assert.equal(snap.total, 1);
  assert.match(snap.zone.label, /Exploração livre/);
  assert.match(read('src/main.ts'), /Explorar Bermuda/);
});

test('identidade v36 instala por cima da v35 preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
});
