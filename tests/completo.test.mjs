// APK final único completo (Partes 1-16 num APK só): identidade e auditoria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (p) => readFileSync(join(root, p), 'utf8');
function allSrc(dir = join(root, 'src')) {
  let out = '';
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) out += allSrc(p);
    else if (/\.(ts|css)$/.test(e)) out += readFileSync(p, 'utf8') + '\n';
  }
  return out;
}

test('identidade final: package, versão, nome, landscape, minSdk', () => {
  const m = read('android/AndroidManifest.xml');
  assert.match(m, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(m, /android:versionCode="34"/);
  assert.match(m, /android:versionName="29.0-configuracoes-jogo-teste"/);
  assert.match(m, /android:label="Ilha Bermuda"/);
  assert.match(m, /android:screenOrientation="sensorLandscape"/);
  assert.match(m, /android:minSdkVersion="26"/);
});

test('auditoria de conteúdo: tudo das Partes 1-16 presente', () => {
  const src = allSrc() + read('index.html');
  for (const needle of [
    'ERICK STUDIOS',           // splash/branding original
    'Vale da Brasa',           // mapa Parte 10
    'Terra Nova',              // mapa Parte 12
    'Ilha Bermuda',            // mapa original
    'v29.0 · Configurações do jogo-teste',        // versão final
  ]) assert.ok(src.includes(needle), `faltando: ${needle}`);
  // Modos e sistemas centrais existem nos módulos dedicados.
  for (const f of ['src/online.ts', 'src/onlineLogic.ts', 'src/zombieLogic.ts',
    'src/modesLogic.ts', 'src/cosmetics.ts', 'src/hudLayout.ts',
    'src/perfLogic.ts', 'src/progression.ts', 'src/matchLogic.ts']) {
    assert.ok(read(f).length > 500, `${f} vazio demais`);
  }
});
