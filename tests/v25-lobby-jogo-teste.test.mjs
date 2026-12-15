// v25 (realidade v34): tela inicial, carregamento e lobby portados do
// repo jogo-teste do Erick (layout); sem skins, gerenciador de mochilas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const main = read('src/main.ts');
const css = read('src/style.css');
const manifest = read('android/AndroidManifest.xml');

test('fluxo inicial: splash ERICK STUDIOS, carregamento do repo, login convidado', () => {
  assert.match(main, /ERICK STUDIOS/);
  assert.doesNotMatch(main, /GARENA/);
  assert.match(main, /Verificando recursos do pacote Ilha Bermuda/);
  assert.match(main, /Carregando terreno, telhados e água de Bermuda/);
  assert.match(main, /Edição Battle Royale 3D/);
  assert.match(main, /data-testid="guest-login-btn"/);
  assert.match(main, /showSplash[\s\S]*showLoading[\s\S]*showLogin[\s\S]*enterLobby/);
});

test('lobby do repo: identidade, moedas, BERMUDA MAX, banner, menu esquerdo, amigos, barra inferior, DECOLAR', () => {
  for (const marker of [
    'lobby-repo', 'identity-plate', 'BERMUDA', 'featured-banner',
    'LOJA', 'MENU PREMIUM', 'PASSE DE ELITE', 'MISSÕES', 'EVENTOS',
    'roster', 'chat-strip', 'COFRE', 'ARMAS', 'PREDEFINIÇÃO', 'LAB', 'MAPA',
    'BR RANQUEADO', 'team-cube', 'DECOLAR', 'bonus-ribbon', 'mystery-card',
  ]) assert.ok(main.includes(marker), `lobby sem ${marker}`);
  assert.match(css, /\.lobby-repo/);
  assert.match(css, /@media \(max-height: 400px\)/);
});

test('nenhum botão morto: handlers do lobby ligados aos fluxos existentes', () => {
  for (const handler of [
    "on('rail-shop', openShop)", "on('rail-vault', openVault)",
    "on('rail-character', openCharacters)", "on('rail-missions', openMissions)",
    "on('rail-events', openEvents)", "on('rail-online', showOnline)",
    "on('mode-card-main', openModeSelect)", "on('start-btn', () => void startMatch())",
    "on('lobby-settings-btn', openSettings)", "on('backpacks-manager-btn', openBackpackManager)",
    "on('open-profile-btn', openProfile)", "on('lobby-logout-btn'",
    "on('sound-btn'", "on('team-cube'",
  ]) assert.ok(main.includes(handler), `handler faltando: ${handler}`);
  assert.ok(!main.includes('openSkinsManager'), 'sem gerenciador de skins na v34');
  assert.ok(!main.includes('skins-manager-btn'), 'botão de skins removido do lobby');
  // todos os data-testid do lobby têm handler ou listener próprio
  const lobby = main.slice(main.indexOf('function showLobby'), main.indexOf('/* ================= MODAIS'));
  const testids = [...lobby.matchAll(/data-testid="([a-z0-9-]+)"/g)].map((m) => m[1]);
  const handled = new Set([...lobby.matchAll(/on\('([a-z0-9-]+)'/g)].map((m) => m[1]));
  const passive = new Set(['lobby-screen', 'coins', 'gems', 'featured-icon', 'featured-kicker',
    'featured-title', 'chat-panel', 'chat-msgs', 'chat-form', 'chat-input', 'fps']);
  for (const id of new Set(testids)) {
    assert.ok(handled.has(id) || passive.has(id), `botão sem handler: ${id}`);
  }
});

test('partida/personagem v34 e identidade de instalação preservada', () => {
  assert.match(main, /scene\.hero\.setCharacter\(profile\.character\)/);
  assert.match(main, /applyOutfit\(\)/);
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /51.0-asfalto-controles-marcador-rota/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(main, /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
});
