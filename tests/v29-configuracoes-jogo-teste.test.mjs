// v29: Configurações igual ao SettingsModal do repo jogo-teste do Erick.
// Só configurações: resto v28/FPS/personagens/lobby/perfil intactos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const main = read('src/main.ts');
const css = read('src/style.css');
const store = read('src/store.ts');
const manifest = read('android/AndroidManifest.xml');
const cfg = main.slice(main.indexOf('function openSettings'), main.indexOf('/* ---------- Loja'));

test('formato do repo: cabeçalho, conta, HUD, presets, gráficos, áudio e rodapé', () => {
  for (const label of ['Estilo 2019 · roda em qualquer celular', 'Configurações, HUD e Conta', 'Fechar [Esc]',
    'Conta Local e ID do Personagem', 'Convidado Local', 'HUD Personalizado (Interface da Partida)',
    'Tamanho dos Elementos do HUD', 'Transparência / Opacidade do HUD', 'Ícone de Vida (200 HP)',
    'Vivos &amp; Abates', 'Botões de Controle', 'MINIMAPA · BERMUDA', '200/200 HP',
    'Predefinição de Qualidade', 'Aplicação instantânea sem reiniciar o mapa', 'Máx. FPS',
    'Qualidade Gráfica e Otimização', 'Meta de FPS', 'Economia de bateria', 'Exibir FPS na Tela',
    'Sensibilidade e Mira', 'Áudio, Câmera e Tela', 'Volume Geral (efeitos)', 'SILENCIADO',
    'Restaurar Padrão', 'Concluir']) {
    assert.ok(cfg.includes(label), `faltou ${label}`);
  }
  assert.match(css, /\.cfg-modal \{[^}]*background:#121c25; border:1px solid rgba\(234,179,8,\.5\)/);
  assert.match(css, /\.cfg-head \{ background:#1b2834/);
  assert.match(css, /\.cfg-presets button\.on \{ background:#eab308/);
  assert.match(css, /\.cfg-preview \{ height:112px/);
});

test('todos os ajustes reais ligados, salvos e valendo na hora', () => {
  for (const key of ['quality', 'frameRate', 'batterySaver', 'showFps', 'volume', 'music', 'muted',
    'sensitivity', 'sensitivityAds', 'sensitivityScope2', 'sensitivityScope4', 'sensitivityScope8',
    'aimAssist', 'joystickSide', 'joystickSize', 'hudOpacity', 'hudScale',
    'hudShowHealth', 'hudShowMatchCounter', 'hudShowControls']) {
    assert.ok(cfg.includes(`'${key}'`) || cfg.includes(`"${key}"`) || cfg.includes(key), `ajuste ${key} fora`);
    assert.ok(store.includes(key), `store sem ${key}`);
  }
  assert.match(cfg, /saveSettings\(settings\)/);
  assert.match(cfg, /scene\.applySettings\(settings\)/);
  assert.match(cfg, /audio\.apply\(settings\)/);
  assert.match(cfg, /applyHudPrefs\(\)/);
  assert.match(cfg, /data-testid="hud-editor-btn"/);
  assert.match(cfg, /openHudEditor\(\)/);
  assert.match(store, /hudScale: s\.hudScale === 'compact'/);
  assert.match(store, /hudShowHealth: s\.hudShowHealth !== false/);
});

test('HUD da partida respeita tamanho e visibilidade salvos', () => {
  assert.match(main, /function applyHudPrefs/);
  assert.match(main, /hud\.dataset\.hudScale = settings\.hudScale/);
  assert.match(main, /settings\.hudShowHealth \? '' : 'none'/);
  assert.match(main, /settings\.hudShowMatchCounter \? '' : 'none'/);
  assert.match(main, /settings\.hudShowControls \? '' : 'none'/);
  assert.match(main, /applyHudLayout\(hud\);\s+applyHudPrefs\(hud\);/);
  // v34: editor HUD 1/HUD 2 com Transparência/Tamanho por botão, salvos separados
  assert.match(main, /data-hud-preset="1"[\s\S]*>HUD 1</);
  assert.match(main, /data-hud-preset="2"[\s\S]*>HUD 2</);
  assert.match(main, /data-hud-range="opacity" aria-label="Transparência do botão"/);
  assert.match(main, /data-hud-range="scale" aria-label="Tamanho do botão"/);
  assert.match(main, /Toque num botão e ajuste <b>Transparência<\/b> e <b>Tamanho<\/b>/);
  assert.match(main, /settings\.hudLayouts = \{/);
  assert.match(store, /hudPreset: 1 \| 2/);
  assert.match(store, /hudLayouts: \{ 1: HudLayout; 2: HudLayout \}/);
});

test('conta sem botão morto e landscape sem corte', () => {
  for (const id of ['settings-copy-id', 'settings-profile-btn', 'settings-logout-btn', 'settings-reset']) {
    assert.ok(cfg.includes(`data-testid="${id}"`), `faltou ${id}`);
    assert.ok(cfg.includes(`[data-testid="${id}"]`), `sem handler ${id}`);
  }
  assert.match(cfg, /openProfile\(\)/);
  assert.match(cfg, /showLogin\(\)/);
  assert.match(css, /@media \(max-height:540px\)[\s\S]*\.cfg-modal \{ max-height:97dvh/);
  assert.match(css, /@media \(max-height:400px\)[\s\S]*\.cfg-preview \{ display:none/);
});

test('identidade v34 instala por cima da v33 preservando progresso', () => {
  assert.match(manifest, /package="com\.erick\.ilhbermuda\.parte1"/);
  assert.match(manifest, /android:versionCode="56"/);
  assert.match(manifest, /android:versionName="51.0-asfalto-controles-marcador-rota"/);
  assert.match(manifest, /sensorLandscape/);
  assert.match(main, /v51\.0 · Asfalto \+ Controles de Voo \+ Marcador com Rota/);
  assert.match(read('package.json'), /51.0.0-asfalto-controles-marcador-rota/);
  const vc = Number(manifest.match(/android:versionCode="(\d+)"/)[1]);
  assert.ok(vc > 38, `versionCode ${vc} instala por cima da v33 (38)`);
});
