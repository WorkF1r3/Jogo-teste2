// v26 (realidade v34): armas realistas 3D (XM8/MP5/MP40 + Mini Uzi
// inicial fraca), SEM skins, luneta/silenciador encaixados, pegada
// duas mãos e FPS protegido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import {
  STARTING_AMMO_TOTAL, STARTING_WEAPON_ID, WEAPONS, WEAPON_IDS, rollWeapon, makeRng,
  startingWeaponSlot,
} from '../src/matchLogic.ts';
import { buildWeaponMesh, WEAPON_MODEL_SPECS } from '../src/weapons.ts';
import { WEAPON_SKINS, weaponSkinById } from '../src/cosmetics.ts';
import { CS_SHOP, reticleFor } from '../src/modesLogic.ts';
import { ZOMBIE_SHOP } from '../src/zombieLogic.ts';
import { sanitizeWeaponSkins } from '../src/onlineLogic.ts';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

function weaponBox(group) {
  const box = new THREE.Box3();
  group.traverse((o) => {
    if (o.isMesh && !o.name.startsWith('flash-') && o.name !== 'muzzle-flash') box.expandByObject(o);
  });
  return box;
}
function meshStats(group) {
  let meshes = 0; let tris = 0;
  group.traverse((o) => {
    if (o.isMesh && !o.name.startsWith('flash-') && o.name !== 'muzzle-flash') {
      meshes += 1;
      const idx = o.geometry.index;
      tris += (idx ? idx.count : o.geometry.attributes.position.count) / 3;
    }
  });
  return { meshes, tris };
}

test('XM8, MP5 e MP40 existem como armas de verdade no jogo', () => {
  for (const id of ['xm8', 'mp5', 'mp40']) {
    assert.ok(WEAPON_IDS.includes(id), `${id} no catálogo`);
    assert.ok(WEAPONS[id].damage > 0 && WEAPONS[id].magazine >= 30, `${id} com stats`);
    assert.ok(CS_SHOP.some((i) => i.id === id), `${id} na loja do CS`);
    assert.ok(ZOMBIE_SHOP.some((i) => i.id === id), `${id} na loja zumbi`);
    assert.equal(reticleFor(id, []), id === 'xm8' ? 'cross' : 'dot');
  }
  // loot sorteia as novas também (mas nunca a Mini Uzi inicial)
  const rng = makeRng(7);
  const rolled = new Set(Array.from({ length: 400 }, () => rollWeapon(rng)));
  for (const id of ['xm8', 'mp5', 'mp40']) assert.ok(rolled.has(id), `loot sorteia ${id}`);
  assert.ok(!rolled.has('mini-uzi'), 'loot não sorteia a arma inicial');
  // v34: online não aceita skin nenhuma, nem nas novas
  assert.deepEqual(
    sanitizeWeaponSkins({ xm8: 'carbono-tatico', mp5: 'areia-tatica', mp40: 'verde-militar', bomba: 'x' }),
    {}, 'sem skins de arma no online');
  assert.deepEqual(sanitizeWeaponSkins({ xm8: 'padrao' }), {}, 'nem o padrão vira skin equipada');
  // Mini Uzi inicial fraca: dano 9, pente 20, 120 total (20+100)
  assert.equal(STARTING_WEAPON_ID, 'mini-uzi');
  assert.equal(WEAPONS['mini-uzi'].damage, 9, 'Mini Uzi fraca: dano 9');
  assert.equal(WEAPONS['mini-uzi'].magazine, 20, 'pente de 20');
  assert.equal(STARTING_AMMO_TOTAL, 120);
  assert.deepEqual(startingWeaponSlot(),
    { id: 'mini-uzi', ammo: 20, reserve: 100, attachments: [] }, 'cai com 20+100=120');
  assert.ok(WEAPONS['mini-uzi'].damage < WEAPONS.mp5.damage, 'mais fraca que a MP5 do loot');
  assert.ok(CS_SHOP.some((i) => i.id === 'mini-uzi'), 'Mini Uzi na loja do CS');
  assert.equal(reticleFor('mini-uzi', []), 'dot');
});

test('modelos realistas: silhueta, peças e draw calls baixos (FPS)', () => {
  for (const id of WEAPON_IDS) {
    const spec = WEAPON_MODEL_SPECS[id];
    const mesh = buildWeaponMesh(WEAPONS[id]);
    const box = weaponBox(mesh);
    const size = box.getSize(new THREE.Vector3());
    assert.ok(Math.abs(size.z - spec.lengthM) < 0.2, `${id} comprimento ${size.z.toFixed(2)}m ~ ${spec.lengthM}m`);
    assert.ok(size.y > 0.12 && size.y < 0.62, `${id} altura coerente (${size.y.toFixed(2)})`);
    assert.ok(mesh.userData.parts >= 14, `${id} modelada em peças (${mesh.userData.parts})`);
    const { meshes, tris } = meshStats(mesh);
    assert.ok(meshes <= 8, `${id} fundida por material: ${meshes} meshes`);
    assert.ok(tris < 6000, `${id} leve: ${Math.round(tris)} triângulos`);
    assert.ok(mesh.getObjectByName('muzzle-flash'), `${id} tem flash na boca`);
    // punho atrás do guarda-mão, coronha atrás, boca na frente
    assert.ok(spec.grip.z < spec.foregrip.z, `${id} mão direita atrás da esquerda`);
    assert.ok(spec.stockZ < spec.grip.z && spec.muzzleZ > spec.foregrip.z, `${id} coronha/boca coerentes`);
  }
  // XM8 mais longa que MP5; MP40 com carregador reto longo (alto)
  const xm8 = weaponBox(buildWeaponMesh(WEAPONS.xm8)).getSize(new THREE.Vector3());
  const mp5 = weaponBox(buildWeaponMesh(WEAPONS.mp5)).getSize(new THREE.Vector3());
  const mp40 = weaponBox(buildWeaponMesh(WEAPONS.mp40)).getSize(new THREE.Vector3());
  assert.ok(xm8.z > mp5.z, 'XM8 mais longa que MP5');
  assert.ok(mp40.y > mp5.y, 'MP40 mais alta pelo carregador reto');
});

test('luneta 2x/4x/8x, silenciador e carregador encaixam na arma', () => {
  for (const zoom of ['scope2', 'scope4', 'scope8']) {
    const mesh = buildWeaponMesh(WEAPONS.xm8, 'padrao', [zoom]);
    const box = weaponBox(mesh);
    assert.ok(box.max.y > WEAPON_MODEL_SPECS.xm8.railY + 0.05, `${zoom} acima do trilho`);
    assert.ok(meshStats(mesh).meshes <= 9, `${zoom} sem explodir draw calls`);
  }
  const plain = weaponBox(buildWeaponMesh(WEAPONS.mp5)).getSize(new THREE.Vector3());
  const silenced = weaponBox(
    buildWeaponMesh(WEAPONS.mp5, 'padrao', ['silencer'])).getSize(new THREE.Vector3());
  assert.ok(silenced.z > plain.z + 0.05, 'silenciador alonga a MP5');
  const mag = weaponBox(
    buildWeaponMesh(WEAPONS.mp40, 'padrao', ['mag'])).getSize(new THREE.Vector3());
  assert.ok(mag.y > 0.4, 'carregador estendido aparece');
});

test('sem skins v34: só arma original, id antigo cai no padrão e não pinta', () => {
  assert.deepEqual(WEAPON_SKINS.map((s) => s.id), ['padrao'], 'catálogo só padrão');
  for (const id of ['carbono-tatico', 'areia-tatica', 'verde-militar', 'aco-escovado']) {
    const skin = weaponSkinById(id);
    assert.equal(skin.id, 'padrao', `${id} removida -> arma original`);
    const mesh = buildWeaponMesh(WEAPONS.xm8, id);
    const colors = [];
    mesh.traverse((o) => {
      if (o.isMesh && o.material?.color) {
        colors.push(o.material.color.getHex());
        if (o.name === 'arma-body' || o.name === 'arma-accent') {
          assert.equal(o.material.emissiveIntensity, 0, `${id}: sem brilho de skin no corpo`);
          assert.equal(o.material.emissive.getHex(), 0, `${id}: sem emissivo de skin`);
        }
      }
    });
    assert.ok(colors.includes(WEAPONS.xm8.color), `${id}: corpo na cor original da XM8`);
    assert.ok(colors.includes(skin.accent), `${id}: detalhes no padrão`);
  }
  // Mini Uzi também tem modelo realista próprio, sem skin
  const uzi = buildWeaponMesh(WEAPONS['mini-uzi'], 'carbono-tatico');
  assert.ok(uzi.userData.parts >= 14, `Mini Uzi modelada em peças (${uzi.userData.parts})`);
  assert.ok(uzi.getObjectByName('muzzle-flash'), 'Mini Uzi tem flash na boca');
});

test('pegada realista no código: punho na mão direita, recuo e recarga', () => {
  const match = read('src/match.ts');
  const weapons = read('src/weapons.ts');
  assert.match(match, /WEAPON_MODEL_SPECS\[slot\.id\]\.grip/);
  assert.match(match, /punho da arma encaixado na mão direita/);
  assert.match(match, /buildWeaponMesh\(WEAPONS\[slot\.id\][^)]*slot\.attachments/);
  assert.match(match, /rw\.tilt \* 0\.34/); // v63 recarga por fases
  assert.match(weapons, /mergeGeometries/);
  assert.match(weapons, /modelXm8/);
  assert.match(weapons, /modelMp5/);
  assert.match(weapons, /modelMp40/);
  assert.match(weapons, /modelMiniUzi/, 'modelo próprio da Mini Uzi inicial');
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="68"/);
  assert.match(manifest, /63.0-personagem-movimento-combate/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(read('src/main.ts'), /v63\.0 · Personagem, Movimento e Combate/);
});

test('perfil igual ao repo jogo-teste: topo, menu lateral, palco e cartão', () => {
  const main = read('src/main.ts');
  const css = read('src/style.css');
  for (const marker of ['pf-top', 'pf-rail', 'pf-stage',
    'pf-card', 'GALERIA', 'VISÃO GERAL', 'CREDIBILIDADE DA CONTA',
    'LISTA DE DESEJOS', 'data-profile-tab']) {
    assert.ok(main.includes(marker), `perfil sem ${marker}`);
  }
  assert.match(css, /\.pf-body \{ position:relative/);
  assert.match(css, /@media \(max-height:540px\)/);
  // dados atuais e ações existentes continuam ligados
  for (const id of ['profile-nick', 'profile-save-nick', 'profile-character-id',
    'profile-ranked', 'profile-clan', 'profile-characters']) {
    assert.ok(main.includes(id), `perfil sem ação ${id}`);
  }
});

test('barulho do lobby corrigido: sem zumbido contínuo, som respeita config', () => {
  const audio = read('src/audio.ts');
  assert.doesNotMatch(audio, /Pad grave pulsante/);
  assert.doesNotMatch(audio, /\[110, 'sawtooth'\]/);
  assert.match(audio, /sem zumbido contínuo/);
  assert.match(audio, /stopMusic/);
  assert.match(audio, /settings\.muted \|\| this\.settings\.music <= 0/);
  assert.match(audio, /setInterval\(playChord, 3400\)/);
});

test('v26 som de tiro de verdade por arma, distância e limitador', () => {
  const audio = readFileSync(new URL('../src/audio.ts', import.meta.url), 'utf8');
  for (const id of ['mini-uzi','xm8','mp5','mp40','escopeta','sniper','pistola']) assert.ok(audio.includes(`'${id}':`) || audio.includes(`${id}:`), id);
  assert.match(audio, /createDynamicsCompressor/); // não estoura
  assert.match(audio, /distGain/); assert.match(audio, /distCut/);
  assert.match(audio, /settings\?\.muted/); assert.match(audio, /settings\.volume <= 0/);
  assert.match(audio, /silenced \? 0\.3/);
  const match = readFileSync(new URL('../src/match.ts', import.meta.url), 'utf8');
  assert.match(match, /def\.id\}@\$\{Math\.round\(playerDist\)/);
});
