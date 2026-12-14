// Regressão da correção 9.1: o app fechava ao abrir em Android 8/9/10
// porque hideSystemBars() chamava WindowInsetsController (API 30) sem
// guarda de versão, com minSdk 26. Estes testes travam a correção e a
// abertura segura (online preguiçoso, tela de erro, perfil antigo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('nativo: API 30 só atrás de guarda de versão, com fallback antigo', () => {
  const java = read('android/src/com/erick/ilhbermuda/parte1/MainActivity.java');
  const manifest = read('android/AndroidManifest.xml');
  assert.match(manifest, /minSdkVersion="26"/);
  const guard = java.indexOf('Build.VERSION.SDK_INT >= Build.VERSION_CODES.R');
  const call = java.indexOf('getWindow().getInsetsController()');
  assert.ok(guard >= 0, 'guarda Build.VERSION.SDK_INT presente');
  assert.ok(call > guard, 'getInsetsController só depois da guarda');
  assert.match(java, /SYSTEM_UI_FLAG_IMMERSIVE_STICKY/, 'fallback Android 8-10 presente');
  assert.match(java, /onRenderProcessGone/, 'recuperação se o renderer da WebView morrer');
  assert.match(java, /if \(webView == null\)/, 'onBackPressed/onPause seguros sem WebView');
  assert.match(java, /showNativeError/, 'erro amigável se a WebView não criar');
});

test('boot JS: tela de erro, online preguiçoso e alvo antigo', () => {
  const html = read('index.html');
  const main = read('src/main.ts');
  const vite = read('vite.config.ts');
  assert.match(html, /boot-error/, 'tela de erro de abertura no HTML');
  assert.match(html, /Tentar de novo/);
  assert.match(html, /confirm\(/, 'limpar dados só com confirmação');
  assert.match(html, /__ilhaBooted/, 'guarda de abertura espera o sinal do jogo');
  assert.match(main, /__ilhaBooted = true/, 'jogo avisa que abriu');
  assert.match(main, /import\('\.\/online'\)/, 'PeerJS/WebRTC só sob demanda');
  assert.doesNotMatch(main, /import \{ OnlineSession/, 'sem import estático do online');
  assert.match(vite, /target: 'es2018'/, 'bundle interpretável em WebView antiga');
});

test('perfil antigo e armazenamento quebrado não impedem a abertura', async () => {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
  };
  const { loadOrCreateProfile, loadSettings } = await import('../src/store.ts');

  // Perfil da Parte 1 (sem campos das partes seguintes).
  store.ilha_bermuda_profile_v2 = JSON.stringify({
    nickname: 'Erick', playerId: '123456789', level: 3, coins: 777,
  });
  const migrated = loadOrCreateProfile('');
  assert.equal(migrated.nickname, 'Erick');
  assert.equal(migrated.coins, 777);
  assert.equal(migrated.onlineMatches, 0);

  // JSON corrompido: cria perfil novo em vez de quebrar.
  store.ilha_bermuda_profile_v2 = '{quebrado';
  const fresh = loadOrCreateProfile('Erick');
  assert.equal(fresh.nickname, 'Erick');

  // localStorage lançando erro (indisponível): segue sem salvar.
  globalThis.localStorage = {
    getItem: () => { throw new Error('sem acesso'); },
    setItem: () => { throw new Error('sem acesso'); },
    removeItem: () => { throw new Error('sem acesso'); },
  };
  assert.ok(loadSettings());
  assert.equal(loadOrCreateProfile('Erick').nickname, 'Erick');
});
