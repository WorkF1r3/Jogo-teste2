// APK final único completo (v34): identidade e auditoria.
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
  assert.match(m, /android:versionCode="56"/);
  assert.match(m, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(m, /android:label="Ilha Bermuda"/);
  assert.match(m, /android:screenOrientation="sensorLandscape"/);
  assert.match(m, /android:minSdkVersion="26"/);
});

test('auditoria de conteúdo v34: só Ilha Bermuda, sem skins, capacete/mochila/HUD', () => {
  const src = allSrc() + read('index.html');
  for (const needle of [
    'ERICK STUDIOS',           // splash/branding original
    'Ilha Bermuda',            // mapa único
    'v51.0 · Asfalto + Controles de Voo + Marcador com Rota', // versão final
    'ParaquedasRamAirRetangular', // paraquedas ram-air retangular
    'helmet3',                 // capacete loot nível 3
    'mini-uzi',                // arma inicial fraca
    'openBackpackManager',     // gerenciador virou só de mochilas
    'hudPreset',               // HUD 1 / HUD 2
  ]) assert.ok(src.includes(needle), `faltando: ${needle}`);
  // Mapas removidos não voltam: nem nome, nem POIs próprios.
  for (const gone of ['Vale da Brasa', 'Terra Nova', 'Ilha Aurora',
    'VALE_POIS', 'TERRA_POIS', 'data-brmap']) {
    assert.ok(!src.includes(gone), `mapa removido ainda presente: ${gone}`);
  }
  // Modos e sistemas centrais existem nos módulos dedicados.
  for (const f of ['src/online.ts', 'src/onlineLogic.ts', 'src/zombieLogic.ts',
    'src/modesLogic.ts', 'src/cosmetics.ts', 'src/hudLayout.ts',
    'src/perfLogic.ts', 'src/progression.ts', 'src/matchLogic.ts']) {
    assert.ok(read(f).length > 500, `${f} vazio demais`);
  }
});
