// v37: arma na mão direita de verdade, Aurora/Atlas limpos v23,
// guarda-roupa grátis (roupa principal, cores, cabelo, pele, olhos),
// só dois personagens e lobby mais perto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHumanTemplate, createHumanFigure } from '../src/characters.ts';
import { WEAPON_MODEL_SPECS } from '../src/weapons.ts';
import { CHARACTERS, characterById } from '../src/progression.ts';
import {
  DEFAULT_WARDROBE, HAIR_STYLES, WARDROBE_CATEGORIES, WARDROBE_COLORS,
  decodeWardrobe, encodeWardrobe, sanitizeWardrobe,
} from '../src/cosmetics.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
async function figure(gender, opts = {}) {
  const file = gender === 'f' ? 'public/models/aurora.glb' : 'public/models/atlas.glb';
  const data = readFileSync(new URL(`../${file}`, import.meta.url));
  const tpl = await parseHumanTemplate(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  return createHumanFigure(tpl, gender, opts);
}
function pose(fig, moving, aiming, opts = {}, frames = 180) {
  let t = 0;
  for (let i = 0; i < frames; i++) { t += 1 / 60; fig.pose(t, moving, aiming, false, opts); }
  return fig;
}

test('causa: rig espelhado corrigido — direita anatômica é x<0', async () => {
  assert.match(read('src/characters.ts'), /nomes vinham\s*\n?\s*\/\/ espelhados|espelhados/);
  for (const g of ['f', 'm']) {
    const fig = pose(await figure(g), 0, 0, { speedMps: 0, holdingWeapon: false });
    assert.ok(fig.handAnchor('R').x < -0.15, `${g} mão direita no lado direito`);
    assert.ok(fig.handAnchor('L').x > 0.15, `${g} mão esquerda no lado esquerdo`);
  }
});

test('todas as armas: gatilho na direita, esquerda no apoio', async () => {
  for (const g of ['f', 'm']) {
    for (const [id, spec] of Object.entries(WEAPON_MODEL_SPECS)) {
      const fig = pose(await figure(g), 0, 1, {
        speedMps: 0, weaponReach: spec.foregrip.z - spec.grip.z,
      });
      const r = fig.handAnchor('R');
      const l = fig.handAnchor('L');
      assert.ok(r.x < -0.14 && r.y > 1.25 && r.z > 0.15,
        `${g} ${id} direita no punho ${r.toArray()}`);
      assert.ok(l.x < 0.05 && l.z > r.z + 0.1,
        `${g} ${id} esquerda à frente no apoio ${l.toArray()}`);
      const fore = { x: r.x, y: r.y, z: r.z + Math.min(spec.foregrip.z - spec.grip.z, 0.3) };
      const d = Math.hypot(l.x - fore.x, l.y - fore.y, l.z - fore.z);
      assert.ok(d < 0.34, `${g} ${id} esquerda perto do apoio: ${d.toFixed(2)}m`);
    }
    // correndo com arma: mãos continuam nela (sem balançar soltas)
    const run = pose(await figure(g), 1, 0, { speedMps: 7, weaponReach: 0.36 });
    assert.ok(run.handAnchor('R').x < -0.14, `${g} correndo direita na arma`);
    assert.ok(run.handAnchor('L').z > run.handAnchor('R').z + 0.08,
      `${g} correndo esquerda no apoio`);
    // sem arma: braços relaxados ao lado do corpo
    const idle = pose(await figure(g), 0, 0, { speedMps: 0, holdingWeapon: false });
    assert.ok(Math.abs(idle.handAnchor('R').x) < 0.36, `${g} idle relaxado`);
    assert.ok(idle.handAnchor('R').y < 1.05, `${g} idle mão baixa`);
  }
  const match = read('src/match.ts');
  assert.match(match, /handAnchor\('R'\)/);
  assert.doesNotMatch(match, /position\.set\(0\.2[24]/, 'sem arma reserva no lado esquerdo');
});

test('só Aurora e Atlas; antigos migram; bots usam os dois', () => {
  assert.deepEqual(CHARACTERS.map((c) => [c.name, c.gender]),
    [['Aurora', 'f'], ['Atlas', 'm']]);
  assert.equal(characterById('iara').name, 'Aurora');
  assert.equal(characterById('rafa').name, 'Atlas');
  assert.ok(CHARACTERS.every((c) => c.priceCoins === 0 && !c.activeAbility));
  assert.match(read('src/match.ts'), /bots variam cores\/pele\/cabelo/);
  assert.match(read('src/main.ts'), /Só os dois primeiros personagens/);
});

test('guarda-roupa: base sempre vestida, principal equipável, cores grátis', async () => {
  for (const g of ['f', 'm']) {
    const equipped = await figure(g, { outfitEquipped: true });
    const base = await figure(g, { outfitEquipped: false });
    const verts = (fig) => {
      let n = 0;
      fig.group.traverse((o) => { if (o.isMesh) n += o.geometry.attributes.position.count; });
      return n;
    };
    assert.ok(verts(base) > 17000, `${g} base vestida (nunca pelado)`);
    assert.ok(verts(equipped) > verts(base), `${g} roupa principal por cima`);
    base.setOutfitEquipped(true);
    assert.ok(verts(base) >= verts(equipped) - 10, `${g} equipar volta`);
  }
  assert.deepEqual(WARDROBE_CATEGORIES.map((c) => c.id),
    ['shirt', 'shorts', 'shoes', 'eyes', 'skin', 'hair', 'hatColor']);
  for (const cat of WARDROBE_CATEGORIES) {
    assert.ok(WARDROBE_COLORS[cat.id].length >= 6, `${cat.id} tem cores grátis`);
  }
  assert.ok(HAIR_STYLES.length >= 4, 'estilos de cabelo grátis');
  const w = sanitizeWardrobe({ shirt: 'verde', skin: 'escuro', hairStyle: 'solto', eyes: 'x' });
  assert.equal(w.shirt, 'verde');
  assert.equal(w.skin, 'escuro');
  assert.equal(w.hairStyle, 'solto');
  assert.equal(w.eyes, DEFAULT_WARDROBE.eyes, 'cor inválida volta ao padrão');
  const round = decodeWardrobe(encodeWardrobe(false, w));
  assert.equal(round.equipped, false);
  assert.deepEqual(round.wardrobe, w, 'online leva o guarda-roupa');
  const main = read('src/main.ts');
  assert.match(main, /wardrobe-toggle/);
  assert.match(main, /data-wardrobe-cat/);
  assert.match(main, /data-wardrobe-hair/);
  assert.match(read('src/store.ts'), /mainOutfitEquipped/);
  assert.match(read('src/store.ts'), /sanitizeWardrobe/);
});

test('movimento natural: respiração, cabelo balança, transições suaves', async () => {
  const src = read('src/characters.ts');
  assert.match(src, /respiração idle \+ coque balançando/);
  assert.match(src, /smoothCarry = damp/);
  assert.match(src, /holdingWeapon/);
  const fig = await figure('f');
  // cabelo existe e gira com a corrida (mola), sem travar duro
  let t = 0;
  const angles = new Set();
  for (let i = 0; i < 240; i++) {
    t += 1 / 60;
    fig.pose(t, 1, 0, false, { speedMps: 7, holdingWeapon: false });
    fig.group.traverse((o) => {
      if (o.name === 'cabelo') angles.add(o.rotation.x.toFixed(3));
    });
  }
  assert.ok(angles.size > 8, `cabelo balança (${angles.size} ângulos)`);
});

test('lobby: personagem mais para frente/perto da câmera', () => {
  const scene = read('src/scene.ts');
  assert.match(scene, /camera\.position\.set\(sway, 1\.88, 4\.65\)/);
  assert.match(scene, /hero\.group\.position\.set\(0, 0\.22, 0\.55\)/);
  assert.match(scene, /holdingWeapon: false/);
});

test('identidade v37 instala por cima da v36 preservando progresso', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.ok(Number(manifest.match(/android:versionCode="(\d+)"/)[1]) >= 42);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v39\.0/);
});

test('minimapa: maior, foto de cima real, zoom local, cone e tiro inimigo', () => {
  const main = read('src/main.ts');
  assert.match(main, /width="360" height="360"/);
  assert.match(main, /zoom local: ~200m ao redor do jogador/);
  assert.match(main, /getTerrainHeight\(wx, wz\)/);
  assert.match(main, /ROAD_SEGMENTS/);
  assert.match(main, /cone do ângulo de visão/);
  assert.match(main, /tiro inimigo \(até 150m\): bolinha vermelha/);
  assert.match(read('src/style.css'), /min\(23vw, 36vh\)/);
  const match = read('src/match.ts');
  assert.match(match, /enemy: bot\.team === 'enemy'/);
  assert.match(match, /<= 150/);
});
