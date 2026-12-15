// v27: fundos EXATOS do repo jogo-teste (carregamento, login e lobby),
// substituindo a arte SVG recriada da v25. Só fundos: fluxos intactos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const main = read('src/main.ts');
const scene = read('src/scene.ts');
const css = read('src/style.css');
const manifest = read('android/AndroidManifest.xml');

test('artes exatas embutidas em public/art, leves e JPEG válidos', () => {
  for (const name of ['loading', 'login', 'lobby']) {
    const url = new URL(`../public/art/${name}.jpg`, import.meta.url);
    const bytes = readFileSync(url);
    assert.equal(bytes[0], 0xff, `${name}.jpg não é JPEG`);
    assert.equal(bytes[1], 0xd8, `${name}.jpg não é JPEG`);
    const kb = statSync(url).size / 1024;
    assert.ok(kb > 50 && kb < 260, `${name}.jpg com ${kb.toFixed(0)} KB fora do alvo`);
  }
});

test('carregamento usa a arte de loading e login usa a arte de login do repo', () => {
  assert.match(main, /art\/loading\.jpg/);
  assert.match(main, /art\/login\.jpg/);
  assert.match(main, /keyart\('login'\)/);
  assert.match(main, /data-testid="keyart-\$\{kind\}"/);
  // fluxo intacto: splash -> carregamento -> login convidado -> lobby
  assert.match(main, /showSplash[\s\S]*showLoading[\s\S]*showLogin[\s\S]*enterLobby/);
  assert.match(main, /data-testid="guest-login-btn"/);
  assert.doesNotMatch(main, /GARENA|firebase/i);
  // imagem cobre a tela sem distorcer, com gradiente de reserva
  assert.match(css, /\.keyart-img \{[^}]*object-fit: cover/);
  assert.match(css, /\.keyart \{[^}]*background: #0b131b/);
});

test('lobby: arte da arena do repo atrás do personagem, com recorte cover', () => {
  assert.match(scene, /TextureLoader\(\)\.load\('art\/lobby\.jpg'/);
  assert.match(scene, /scene\.background = tex/);
  assert.match(scene, /fitLobbyBackground/);
  assert.match(scene, /ShadowMaterial/); // chão invisível, só sombra
  assert.match(css, /\.lobby-repo \.shade \{ background:radial-gradient/);
  // personagem e palco continuam
  assert.match(scene, /showLobby\(\)/);
  assert.match(main, /scene\.hero\.setCharacter\(profile\.character\)/);
});

test('identidade atual v34 instala por cima da v33 preservando progresso', () => {
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(main, /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
  const vc = Number(manifest.match(/android:versionCode="(\d+)"/)[1]);
  assert.ok(vc > 38, `versionCode ${vc} instala por cima da v33 (38)`);
});
