// v53: auditoria geral — erros corrigidos + otimização sem regredir.
// Erick: "Procure erros e corrija otimize o jogo e deixe ele o melhor possível"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildWorldColliders, generateWorldBlueprint, collidersNear, collidersInBox,
  resolveWorldCollisions, sampleSupportHeight,
} from '../src/map/worldData.ts';
import {
  getTerrainHeight, getSurfaceType, getRoadInfo, getRoadSurfaceHeight,
  getTerrainSample,
} from '../src/map/terrain.ts';
import { sanitizeClanName, createClanState, clanChatMessages } from '../src/meta.ts';
import { dayKey, weekKey } from '../src/progression.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

generateWorldBlueprint(undefined, 'bermuda');
const cols = buildWorldColliders();

// gerador determinístico p/ amostrar o mapa inteiro
function rng(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}

test('v53 índice espacial: vizinhança contém tudo que pode encostar', () => {
  const rand = rng(42);
  for (let i = 0; i < 400; i++) {
    const x = rand() * 1200 - 600;
    const z = rand() * 900 - 450;
    const near = collidersNear(cols, x, z);
    // toda parede a menos de 3m do ponto tem que estar na célula
    for (const w of cols.walls) {
      const cx = Math.max(w.minX, Math.min(x, w.maxX));
      const cz = Math.max(w.minZ, Math.min(z, w.maxZ));
      if (Math.hypot(x - cx, z - cz) < 3) {
        assert.ok(near.walls.includes(w), `parede perto fora do índice em ${x},${z}`);
      }
    }
    for (const s of cols.slabs) {
      if (x >= s.minX - 0.4 && x <= s.maxX + 0.4 && z >= s.minZ - 0.4 && z <= s.maxZ + 0.4) {
        assert.ok(near.slabs.includes(s), `laje sob o ponto fora do índice em ${x},${z}`);
      }
    }
    // e a vizinhança é pequena de verdade (senão não otimizou nada)
    assert.ok(near.walls.length < cols.walls.length / 4,
      `célula com ${near.walls.length} paredes de ${cols.walls.length}`);
  }
});

test('v53 colisão/apoio idênticos com índice (sem regredir estrada/casa)', () => {
  const rand = rng(7);
  for (let i = 0; i < 300; i++) {
    const x = rand() * 1100 - 550;
    const z = rand() * 800 - 400;
    const y = sampleSupportHeight(x, 30, z, cols).y;
    // referência: só colisores num raio largo — resultado tem que ser igual
    const subset = {
      walls: cols.walls.filter((w) => w.maxX > x - 60 && w.minX < x + 60
        && w.maxZ > z - 60 && w.minZ < z + 60),
      cylinders: cols.cylinders.filter((c) => Math.hypot(c.x - x, c.z - z) < 60),
      slabs: cols.slabs.filter((s) => s.maxX > x - 60 && s.minX < x + 60
        && s.maxZ > z - 60 && s.minZ < z + 60),
      ramps: cols.ramps.filter((r) => r.maxX > x - 60 && r.minX < x + 60
        && r.maxZ > z - 60 && r.minZ < z + 60),
      dynamicVehicles: [],
    };
    assert.equal(sampleSupportHeight(x, 30, z, subset).y, y, `apoio diverge em ${x},${z}`);
    const a = { x, y: y + 0.1, z };
    const b = { x, y: y + 0.1, z };
    resolveWorldCollisions(a, cols);
    resolveWorldCollisions(b, subset);
    assert.ok(Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.z - b.z) < 1e-9,
      `colisão diverge em ${x},${z}: ${a.x},${a.z} vs ${b.x},${b.z}`);
  }
  // caixa do raio de tiro: parede cruzando o segmento está na consulta
  const box = collidersInBox(cols, -10, 10, -10, 10);
  assert.ok(box.walls.length > 0 && box.walls.length < cols.walls.length / 4);
});

test('v53 amostragem única de terreno = funções separadas', () => {
  const rand = rng(99);
  for (let i = 0; i < 500; i++) {
    const x = rand() * 1300 - 650;
    const z = rand() * 950 - 475;
    const s = getTerrainSample(x, z);
    assert.equal(s.height, getTerrainHeight(x, z), `altura em ${x},${z}`);
    assert.equal(s.surface, getSurfaceType(x, z), `superfície em ${x},${z}`);
    assert.equal(s.roadWeight, getRoadInfo(x, z).edgeBlend, `peso estrada em ${x},${z}`);
    assert.equal(s.roadSurfaceY, getRoadSurfaceHeight(x, z), `asfalto em ${x},${z}`);
  }
});

test('v53 nome de clã sem HTML (XSS armazenado fechado)', () => {
  assert.equal(sanitizeClanName('<svg onload=alert(1)>'), 'svg onload=alert(1)');
  assert.ok(!sanitizeClanName('"><script>x</script>').includes('<'));
  assert.equal(createClanState('<b>Clã</b>', 'abc').name, 'bClã/b');
  const msgs = clanChatMessages(
    { ...createClanState('Normal', 'ABC'), name: '<img src=x onerror=1>' },
    '<Nick>');
  assert.ok(!msgs.join('').includes('<img'), 'chat escapa nome do clã');
  assert.ok(!msgs.join('').includes('<Nick>'), 'chat escapa apelido');
});

test('v53 missões viram no dia local, não em UTC', () => {
  // 23h30 local ainda é hoje no aparelho do jogador
  assert.equal(dayKey(new Date(2026, 11, 15, 23, 30)), '2026-12-15');
  assert.equal(dayKey(new Date(2026, 11, 16, 0, 30)), '2026-12-16');
  // segunda 2026-12-14 e domingo 2026-12-20 = mesma semana ISO local
  assert.equal(weekKey(new Date(2026, 11, 14, 12)), weekKey(new Date(2026, 11, 20, 12)));
  assert.notEqual(weekKey(new Date(2026, 11, 20, 12)), weekKey(new Date(2026, 11, 21, 12)));
});

test('v53 save corrompido recupera do backup e jacket vira inteiro', async () => {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  const store = await import('../src/store.ts');
  // backup válido + principal truncado: progresso NÃO zera
  mem.set('ilha_bermuda_profile_v2', '{"playerId":"p1","coins":777');
  mem.set('ilha_bermuda_profile_v2_backup', JSON.stringify({
    playerId: 'p1', nickname: 'Erick', coins: 777, gems: 55, jacket: 2.5, level: 9.9,
  }));
  const p = store.loadOrCreateProfile('');
  assert.equal(p.coins, 777, 'moedas recuperadas do backup');
  assert.equal(p.jacket, 2, 'jacket inteiro (2.5 quebrava o lobby)');
  assert.equal(p.level, 9);
  // salvar grava backup da versão anterior
  p.coins = 800;
  store.saveProfile(p);
  const backup = JSON.parse(mem.get('ilha_bermuda_profile_v2_backup'));
  assert.equal(backup.coins, 777, 'backup guarda a versão anterior');
  assert.equal(JSON.parse(mem.get('ilha_bermuda_profile_v2')).coins, 800);
  delete globalThis.localStorage;
});

test('v53 correções de tela/partida presentes no código', () => {
  const main = read('src/main.ts');
  for (const token of [
    'buyPanelSignature = \'\'; lastSnapshot = null; zombieShopOpen = true',
    'audio.setInMatch(true)',
    'o X do editor também volta pra pausa',
    'o X da pausa também continua',
    'stopOnlineTimers(); // v53: não duplicar o emissor',
    "window.onkeydown = null; // v53: teclado da partida não vaza pro lobby",
    'width="512" height="512"', // minimapa quadrado, sem distorcer
    'Não consegui montar o mapa neste aparelho',
    'boot-error"]\')?.remove()',
  ]) assert.ok(main.includes(token), token);
  const audio = read('src/audio.ts');
  for (const token of ['setInMatch', 'activeShots >= 10', 'reusa o buffer de ruído']) {
    assert.ok(audio.includes(token), token);
  }
  const java = read('android/src/com/erick/ilhbermuda/parte1/MainActivity.java');
  assert.ok(java.includes('LOAD_NO_CACHE'), 'WebView sem cache velho após atualizar');
  assert.ok(java.includes('request.deny()'), 'sem conceder câmera/microfone à toa');
  const manifest = read('android/AndroidManifest.xml');
  assert.ok(manifest.includes('android:allowBackup="false"'));
  assert.ok(manifest.includes('fontScale|locale|layoutDirection'));
  const index = read('index.html');
  assert.ok(index.includes("bermuda_profile_"), 'limpar dados limpa tudo');
});

test('v53 identidade: vc58, mesmo package, landscape', () => {
  const manifest = read('android/AndroidManifest.xml');
  assert.ok(manifest.includes('android:versionCode="67"'));
  assert.ok(manifest.includes('package="com.erick.ilhbermuda.parte1"'));
  assert.ok(manifest.includes('sensorLandscape'));
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.version.startsWith('62.0.0'), pkg.version);
});

test('auditoria online: reconexão, snapshot, loja, zumbi, vazamentos', async () => {
  const { CS_BUY_IDS, ZOMBIE_BUY_IDS, ONLINE_MAX_MESSAGE_BYTES } = await import('../src/onlineLogic.ts');
  const { CS_SHOP } = await import('../src/modesLogic.ts');
  const { ZOMBIE_SHOP } = await import('../src/zombieLogic.ts');
  for (const item of CS_SHOP) assert.ok(CS_BUY_IDS.includes(item.id), `CS compra ${item.id}`);
  for (const item of ZOMBIE_SHOP) assert.ok(ZOMBIE_BUY_IDS.includes(item.id), `zumbi compra ${item.id}`);
  assert.ok(ONLINE_MAX_MESSAGE_BYTES >= 48000, 'snapshot de combate não é descartado');
  const match = read('src/match.ts');
  assert.match(match, /bot\.human\.lastSeq = -1/, 'reconexão zera seq');
  assert.match(match, /input\.seq <= human\.lastSeq/, 'pacote duplicado não reexecuta');
  assert.match(match, /prunedRecentShots/, 'recentShots podado');
  assert.match(match, /drawKey/, 'name sprite só redesenha quando muda');
  assert.match(match, /ZOMBIES\[bot\.zombie\]\.scale/, 'chefão/tanque com escala');
  assert.match(match, /tracerPool/, 'v61: tracer reutilizado em pool, sem criar/descartar por tiro');
});
