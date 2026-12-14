// v28: perfil tela cheia igual ao ProfileModal do repo jogo-teste do Erick.
// Atualizado p/ v34: perfil sem skins (roupa padrão, mochilas realistas,
// capacete loot) e identidade atual; layout do repo continua.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const main = read('src/main.ts');
const css = read('src/style.css');
const manifest = read('android/AndroidManifest.xml');
const profile = main.slice(main.indexOf('Perfil (igual ao diretório'), main.indexOf('/* ---------- Configurações'));

test('perfil é tela cheia sobre o personagem, não modal com palco emoji', () => {
  assert.match(profile, /profile-screen/);
  assert.match(profile, /lobbyEl\.style\.visibility = 'hidden'/);
  assert.doesNotMatch(profile, /modalShell\('Perfil/);
  assert.doesNotMatch(profile, /profile-stage-char/);
  assert.match(css, /\.profile-screen \{ position:absolute; inset:0/);
  assert.match(css, /radial-gradient\(circle at 38% 52%/); // véu do repo
});

test('topo, menu lateral e cartão como no repo', () => {
  for (const label of ['GALERIA', 'VISÃO GERAL', 'FUNÇÃO', 'HISTÓRICO', 'ARMAS', 'ÁLBUM',
    'CREDIBILIDADE DA CONTA', 'LISTA DE DESEJOS', 'PERFIL', 'ILHA BERMUDA', 'SURVIVAL ELITE',
    'CONTRA SQUAD', 'SEQUÊNCIA DE LOGIN', '1ª', 'EDIÇÃO']) {
    assert.ok(profile.includes(label), `faltou ${label}`);
  }
  assert.match(css, /\.pf-rail \{ width:192px/);
  assert.match(css, /\.pf-card \{ width:445px/);
  assert.match(css, /\.pf-tab\.on \{ background:linear-gradient\(90deg,#facc15,#eab308\)/);
});

test('abas trocam o corpo do cartão, nenhuma aba morta', () => {
  assert.match(profile, /tab = \(el as HTMLElement\)\.dataset\.profileTab/);
  assert.doesNotMatch(profile, /scrollIntoView/);
  for (const id of ['galeria', 'visao_geral', 'funcao', 'historico', 'armas', 'album', 'credibilidade', 'desejos']) {
    assert.ok(profile.includes(`tab === '${id}'`) || id === 'galeria', `aba ${id} sem painel`);
  }
  // fluxos reais ligados (v34: sem skins — gerenciador é o de mochilas)
  for (const fn of ['openRanked', 'openClan', 'openCharacters', 'openShop', 'openBackpackManager', 'openVault', 'openSettings']) {
    assert.ok(profile.includes(fn), `fluxo ${fn} não ligado`);
  }
  assert.doesNotMatch(profile, /openSkinsManager/, 'gerenciador de skins removido na v34');
  assert.match(profile, /profile-backpacks/, 'botão de gerenciar mochilas no perfil');
});

test('editável e salvo: apelido, avatar, banner, tema, bio e tags', () => {
  assert.match(profile, /bermuda_profile_\$\{k\}_\$\{p\.playerId\}/);
  for (const k of ["store.set('bio'", "store.set('tags'", "store.set('banner'", "store.set('theme'",
    "store.set('role'", "store.set('weapon'"]) {
    assert.ok(profile.includes(k), `não salva ${k}`);
  }
  assert.match(profile, /data-testid="profile-nick"/);
  assert.match(profile, /p\.nickname = nick; saveProfile\(p\)/);
  assert.match(profile, /data-jacket/); // avatar/jaqueta
  assert.match(profile, /data-pf-banner/);
  assert.match(profile, /data-testid="profile-tags"/);
});

test('ranking, patente e estatísticas reais visíveis como no repo', () => {
  assert.match(profile, /leagueForPoints\(p\.ranked\.points\)/);
  assert.match(profile, /profile-rank-toggle/);
  assert.match(profile, /pf-medals/);
  assert.match(profile, /K\/D/);
  assert.match(profile, /totalWins/);
  assert.match(profile, /data-testid="profile-character-id"/);
  assert.match(profile, /pf-pass/);
});

test('personagem sem skin: roupa padrão, capacete loot e mochilas realistas equipáveis', () => {
  // v34: outfit não é mais equipável — roupa padrão fixa, sem catálogo de skins
  assert.doesNotMatch(profile, /data-profile-outfit/, 'sem seletor de roupa/skin no perfil');
  assert.match(profile, /Roupa padrão atual: top\/camiseta branca, shorts bege, cinto preto e tênis preto/);
  assert.match(profile, /Capacete nível 1\/2\/3 é loot da partida/);
  // mochilas realistas nv1/2/3 continuam equipáveis pelo perfil
  assert.match(profile, /Mochilas realistas — toque para equipar/);
  assert.match(profile, /BACKPACKS\.filter\(\(b\) => p\.unlockedBackpacks\.includes\(b\.id\)\)/);
  assert.match(profile, /data-profile-backpack/);
  assert.match(profile, /applyOutfit\(\)/);
  assert.match(profile, /art\/weapon-mp40\.jpg/);
  for (const name of ['mp40', 'mp5', 'm4a1', 'awm', 'm1887', 'ump']) {
    const url = new URL(`../public/art/weapon-${name}.jpg`, import.meta.url);
    const bytes = readFileSync(url);
    assert.equal(bytes[0], 0xff); assert.equal(bytes[1], 0xd8);
    assert.ok(statSync(url).size < 60 * 1024, `weapon-${name} pesada`);
  }
});

test('landscape sem corte e identidade v34', () => {
  assert.match(css, /@media \(max-height:540px\)[\s\S]*\.pf-card \{ width:400px/);
  assert.match(css, /@media \(max-height:400px\)[\s\S]*\.pf-card \{ width:372px/);
  assert.match(css, /@media \(max-width:900px\) \{ \.pf-stage \{ display:none/);
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="39"/);
  assert.match(manifest, /android:versionName="34\.0-limpeza-capacete-mochila-hud"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(main, /v34\.0 · Limpeza, Capacete e Mochila/);
  assert.match(read('package.json'), /34\.0\.0-limpeza-capacete-mochila-hud/);
  const vc = Number(manifest.match(/android:versionCode="(\d+)"/)[1]);
  assert.ok(vc > 38, `versionCode ${vc} instala por cima da v33 (38)`);
});
