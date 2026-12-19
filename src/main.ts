// Ilha Bermuda — Android/APK, código novo do zero:
// splash → carregamento → login convidado → lobby → Battle Royale, Contra Squad,
// Treino de Mira, eventos, equipamentos (capacete/mochila) e Porto,
// Ranqueada/clã/Iara (Parte 6), Noite dos Infectados (Parte 7)
// e online com amigos por código de sala (Parte 8).
// Só o mapa (src/map) veio do projeto antigo.
import './style.css';
import { GameScene } from './scene';
import { Match, type MatchEvent, type MatchHost, type MatchSnapshot } from './match';
import { WEAPON_IDS, WEAPONS, matchRewards, type MatchResult, type WeaponId } from './matchLogic';
import {
  ATTACHMENTS, ATTACHMENT_IDS, CS_SHOP, GAME_MODES, brMapById, resolveBrMap,
  csRewards, type CsResult, type GameModeId, type TrainingResult,
} from './modesLogic';
import { POIS, STRUCTURES } from './map/worldData';
import {
  BERMUDA_WHOLE_MAP_BOUNDS, SQUAD_COLORS, bigMapTapToWorld, bigMapViewSize,
  fitWholeMap, localMinimapBounds,
  markerArrowDeg, planMarkerRoute, squadHudMarkers,
  structureTopColor, terrainTopColor, worldToMinimap,
  type MapBounds, type MarkerRoute,
} from './minimapLogic';
import {
  getTerrainHeight, getRoadCenterline, getRoadJunctions, PARK_CENTER, PARK_LAYOUT, DAM_LAYOUT,
  ROAD_NODES, ROAD_SEGMENTS, AIRPORT_CENTER, AIRPORT_LAYOUT,
} from './map/terrain';
// Online carregado de forma preguiçosa: PeerJS/WebRTC só entra quando o
// jogador abre a tela Online. Se o aparelho não suportar, o jogo offline
// abre normalmente (antes o import quebrava a abertura inteira).
import type { OnlineSession, OnlineCallbacks, OnlineIdentity } from './online';
import type { OnlineConfig, OnlineHumanSetup, OnlinePlayerInfo } from './onlineLogic';
import { audio } from './audio';
import { detectDeviceProfile, readDeviceSignals, suggestedFrameRate } from './perfLogic';
import {
  HUD_BUTTONS, defaultHudLayout, hudButtonTransform, sanitizeHudLayout,
  type HudButtonId,
} from './hudLayout';
import {
  CHARACTERS, ZOMBIE_DIFFICULTIES, ZOMBIE_SHOP, applyZombieResult,
  zombieDifficultyById, zombieRewards, type ZombieResult, CLAN_MAX_LEVEL, CLAN_MISSIONS, CLAN_PRESETS, JACKETS, LEAGUES,
  BACKPACKS, LOGIN_REWARDS, MISSIONS, PASS_LEVEL_XP,
  PASS_REWARDS, WHEEL_PRIZES,
  applyCsResult, applyMatchResult, applyOnlineResult, applyTrainingResult, botDifficultyForPoints,
  characterById, claimClanMission, claimDailyLogin, clanChatMessages, clanLevel,
  clanMembers, createClanState, ensureClanWeek, ensureSeason, joinPresetClan,
  leagueForPoints, seasonDaysLeft,
  claimEvent, cosmeticPrice, doubleCoinsActive, ensureEventPeriods,
  ensurePassPeriods, eventActive, eventClaimId, eventDeadlineLabel, eventDefs,
  backpackById, BOTTOM_STYLES, encodeWardrobe, HAIR_STYLES, HAT_STYLES, loginDayAvailable, sanitizeWardrobe, spinWheel, WARDROBE_CATEGORIES, WARDROBE_COLORS,
  wheelAvailable, deleteSkinPack, downloadSkinPack, downloadedSkinKb,
  isSkinDownloaded, skinPackCatalog, totalSkinKb,
  loadOrCreateProfile, loadSettings, DEFAULT_SETTINGS,
  missionClaimId, passLevel, peekNickname, sanitizeNickname,
  saveProfile, saveSettings, setTermsAccepted, termsAccepted,
  type Profile, type Settings,
} from './store';

const VERSION = 'v63.0 · Personagem, Movimento e Combate';
const app = document.getElementById('app') as HTMLDivElement;
const canvas = document.getElementById('gl') as HTMLCanvasElement;

const deviceProfile = detectDeviceProfile(readDeviceSignals());
let settings: Settings = loadSettings(deviceProfile);
let profile: Profile | null = null;
const scene = new GameScene(canvas, settings, 0, deviceProfile);
audio.apply(settings);

const esc = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const fmt = (n: number): string => n.toLocaleString('pt-BR');

function toast(msg: string): void {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  app.appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

/** Fundo exato do repo jogo-teste do Erick (v27): arte de carregamento ou
 *  de login, comprimida em public/art/. Se a imagem falhar, fica o gradiente
 *  de reserva da classe .keyart e o fluxo continua. */
function keyart(kind: 'loading' | 'login' = 'loading'): string {
  const src = kind === 'login' ? 'art/login.jpg' : 'art/loading.jpg';
  const alt = kind === 'login'
    ? 'Esquadrão Ilha Bermuda pronto para o combate'
    : 'Sobreviventes saltando de paraquedas sobre a Ilha Bermuda';
  return `<div class="keyart keyart-${kind}" data-testid="keyart-${kind}" aria-hidden="true">
  <img class="keyart-img" src="${src}" alt="${alt}" />
  <div class="shade"></div></div>`;
}

function emblem(size: string): string {
  return `<svg class="emblem" style="width:${size};height:${size}" viewBox="0 0 120 120" aria-hidden="true">
    <defs><linearGradient id="esg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ef4444"/><stop offset="1" stop-color="#991b1b"/></linearGradient></defs>
    <path d="M60 6 L106 26 L98 78 L60 114 L22 78 L14 26 Z" fill="url(#esg)"/>
    <path d="M38 34 h44 v12 H52 v9 h26 v12 H52 v10 h30 v12 H38 Z" fill="#fff"/>
    <path d="M84 78 l-14 20 4-16-10 2 16-18-2 12z" fill="#facc15"/>
  </svg>`;
}

/* ================= SPLASH ================= */
function showSplash(): void {
  scene.hide();
  app.innerHTML = `<div class="splash" data-testid="splash-screen" role="button" aria-label="Pular abertura">
    ${emblem('min(26vh,150px)')}
    <h1 class="font-display">ERICK STUDIOS</h1>
    <p>Apresenta</p>
    <span class="skip">Toque para pular</span>
  </div>`;
  const el = app.querySelector('.splash') as HTMLDivElement;
  let done = false;
  const go = (): void => {
    if (done) return;
    done = true;
    el.classList.add('fade');
    setTimeout(showLoading, 330);
  };
  el.addEventListener('pointerdown', go);
  setTimeout(go, 1900);
}

/* ================= CARREGAMENTO ================= */
const LOAD_STEPS: Array<[number, string]> = [
  [0, 'Verificando recursos do pacote Ilha Bermuda...'],
  [22, 'Carregando terreno, telhados e água de Bermuda...'],
  [45, 'Carregando arsenal tático e personagens...'],
  [68, 'Inicializando veículos, tirolesas e Airdrop...'],
  [86, 'Sincronizando zona segura e lobby...'],
  [97, 'Tudo pronto! Entrando na tela de acesso...'],
];
const TIPS = [
  'Dica: arraste o personagem no lobby para girar e ver o visual.',
  'Dica: a mira que gruda pode ser ajustada em Configurações.',
  'Dica: entre como convidado — seu progresso fica salvo no aparelho.',
  'Dica: chegue perto de um carro, barco, tirolesa ou lançador e toque no botão que aparece.',
  'Dica: segure o botão 💣 para ver o arco da granada e solte para arremessar.',
  'Dica: a 🧊 Parede Tempestade bloqueia tiros — coloque antes de curar!',
  'Dica: no Contra Squad, quem sobrevive ao round mantém a arma comprada!',
  'Dica: calibre a mira que gruda no Treino de Mira e sinta a diferença.',
  'Dica: você cai com a Mini Uzi e 120 munições — ache capacete e arma melhor no loot! 🪖',
  'Dica: a parede de gel 🧊 produz 1 a cada 50 segundos, até o limite de 4.',
  'Dica: no fim de semana as moedas das partidas vêm em dobro! 🪙🪙',
  'Dica: Contra Squad, zumbis e treino acontecem em locais da própria Ilha Bermuda!',
  'Dica: ligue a Ranqueada 🏆 no card do modo e suba de Bronze até Lenda da Ilha!',
  'Dica: Aurora e Atlas são os dois primeiros personagens — troque a roupa principal no guarda-roupa!',
  'Dica: entre num clã 🛡️ e complete as missões semanais com os membros.',
  'Dica: na Noite dos Infectados 🧟, segure o botão de reparo perto da barricada para reconstruir!',
  'Dica: caiu na Noite dos Infectados? Seus aliados vêm te resgatar — e você resgata eles segurando 🆘.',
  'Dica: o Chefão do Cais 👹 vem nas ondas 5 e 10 — guarde granada e Parede Tempestade!',
  'Dica: pontos da noite compram armas nas estações do Porto — a Caixa Surpresa 🎁 pode virar sniper!',
  'Dica: 🌐 Online com amigos: crie uma sala no lobby e mande o código de 6 letras para o seu amigo!',
  'Dica: no online, todos precisam do mesmo APK e de internet — o anfitrião precisa ficar até o fim.',
  'Dica: Battle Royale, Contra Squad e Zumbi já são online — crie a sala e mande o código!',
];

function showLoading(): void {
  scene.hide();
  app.innerHTML = `${keyart()}
  <div class="loading" data-testid="loading-screen">
    <div class="top">
      <div class="brand"><span class="bar"></span>ILHA BERMUDA</div>
      <div class="region">América do Sul</div>
    </div>
    <div class="bottom">
      <div class="load-row"><span data-testid="loading-label">Verificando recursos...</span>
      <span class="pct" data-testid="loading-pct">0%</span></div>
      <div class="load-track"><div class="load-fill" data-testid="loading-fill"></div></div>
      <div class="load-meta"><span>${TIPS[Math.floor(Math.random() * TIPS.length)]}</span><span>50 jogadores · Zona 20min · ${VERSION}</span></div>
    </div>
  </div>`;
  const fill = app.querySelector('[data-testid="loading-fill"]') as HTMLDivElement;
  const pctEl = app.querySelector('[data-testid="loading-pct"]') as HTMLSpanElement;
  const labelEl = app.querySelector('[data-testid="loading-label"]') as HTMLSpanElement;
  const start = performance.now();
  const total = 1850;
  const tick = (now: number): void => {
    const t = Math.min(1, (now - start) / total);
    const eased = t < 0.8 ? (t / 0.8) * 0.9 : 0.9 + ((t - 0.8) / 0.2) * 0.1;
    const pct = Math.max(0, Math.min(100, Math.round(eased * 100)));
    fill.style.width = `${pct}%`;
    pctEl.textContent = `${pct}%`;
    labelEl.textContent = [...LOAD_STEPS].reverse().find(([th]) => pct >= th)?.[1] ?? LOAD_STEPS[0][1];
    if (t < 1) requestAnimationFrame(tick);
    else setTimeout(showLogin, 260);
  };
  requestAnimationFrame(tick);
}

/* ================= LOGIN CONVIDADO ================= */
const NICK_IDEAS = ['AuroraIlha', 'CapitaoBermuda', 'DJdaIlha', 'LoboSolitario', 'FenixBR', 'TrovãoAzul', 'ReiDoPochinok', 'SombraVeloz'];

function showLogin(): void {
  scene.hide();
  let accepted = termsAccepted();
  app.innerHTML = `${keyart('login')}
  <div class="login" data-testid="login-screen">
    <header>
      <div class="studio-chip"><span class="mini">E</span>ERICK STUDIOS · AMÉRICA DO SUL</div>
      <button class="icon-btn" data-testid="login-settings-btn" aria-label="Configurações">⚙️</button>
    </header>
    <div class="center">
      <div class="game-title">
        <small>Edição Battle Royale 3D</small>
        <h1 class="font-display">ILHA <span>BERMUDA</span></h1>
      </div>
      <div class="login-card">
        <h2>Entrar e Jogar</h2>
        <p class="sub">Modo convidado: sem cadastro. Apelido, moedas e progresso ficam salvos neste aparelho.</p>
        <div class="nick-row">
          <input data-testid="nickname-input" maxlength="16" placeholder="Seu apelido de sobrevivente"
            value="${esc(peekNickname())}" autocomplete="off" />
          <button class="dice" data-testid="nickname-dice" aria-label="Sortear apelido">🎲</button>
        </div>
        <button class="btn-guest font-display" data-testid="guest-login-btn">▶ Entrar como Convidado</button>
        <div class="terms-row">
          <button class="check ${accepted ? 'on' : ''}" data-testid="terms-check" role="checkbox" aria-checked="${accepted}">${accepted ? '✓' : ''}</button>
          <span>Li e concordo com os <button class="link" data-testid="terms-open">Termos de Serviço</button>
          e a <button class="link" data-testid="privacy-open">Política de Privacidade</button> da Ilha Bermuda.</span>
        </div>
      </div>
    </div>
    <footer>Sem login · Progresso salvo neste aparelho · ${VERSION}</footer>
  </div>`;

  const input = app.querySelector('[data-testid="nickname-input"]') as HTMLInputElement;
  const check = app.querySelector('[data-testid="terms-check"]') as HTMLButtonElement;
  const setAccepted = (v: boolean): void => {
    accepted = v;
    setTermsAccepted(v);
    check.classList.toggle('on', v);
    check.textContent = v ? '✓' : '';
    check.setAttribute('aria-checked', String(v));
  };
  check.addEventListener('click', () => setAccepted(!accepted));
  (app.querySelector('[data-testid="nickname-dice"]') as HTMLButtonElement).addEventListener('click', () => {
    input.value = NICK_IDEAS[Math.floor(Math.random() * NICK_IDEAS.length)];
    audio.unlock(); audio.click();
  });
  (app.querySelector('[data-testid="login-settings-btn"]') as HTMLButtonElement)
    .addEventListener('click', () => openSettings());
  const openTerms = (): void => openTermsModal(() => setAccepted(true));
  (app.querySelector('[data-testid="terms-open"]') as HTMLButtonElement).addEventListener('click', openTerms);
  (app.querySelector('[data-testid="privacy-open"]') as HTMLButtonElement).addEventListener('click', openTerms);

  (app.querySelector('[data-testid="guest-login-btn"]') as HTMLButtonElement).addEventListener('click', () => {
    audio.unlock();
    if (!accepted) {
      openTermsModal(() => { setAccepted(true); enterLobby(input.value); });
      return;
    }
    enterLobby(input.value);
  });
}

function applyOutfit(): void {
  if (!profile) return;
  // v37 guarda-roupa: roupa principal equipável/desequipável; a base
  // apropriada (top/regata + shorts) fica sempre por baixo.
  profile.mainOutfitEquipped = profile.mainOutfitEquipped !== false;
  scene.hero.setOutfitById('padrao');
  scene.hero.setOutfitEquipped(profile.mainOutfitEquipped);
  profile.wardrobe = sanitizeWardrobe(profile.wardrobe);
  scene.hero.setWardrobe(profile.wardrobe);
  scene.hero.setBackpackById('nenhuma'); // v36: lobby limpo igual à referência
  scene.hero.setJacket(profile.jacket);
}

function backpackLists() {
  const p = profile!;
  p.disabledBackpacks = p.disabledBackpacks ?? [];
  p.unlockedBackpacks = p.unlockedBackpacks ?? ['padrao'];
  p.backpack = p.backpack ?? 'padrao';
  return p;
}
function activeBackpackId(): string {
  const p = backpackLists();
  return isSkinDownloaded(p, 'backpack', p.backpack) ? p.backpack : 'padrao';
}

function enterLobby(nickname: string): void {
  profile = loadOrCreateProfile(nickname);
  ensureEventPeriods(profile.events);
  ensureSeason(profile.ranked);
  if (profile.clan) ensureClanWeek(profile.clan);
  saveProfile(profile);
  scene.hero.setCharacter(profile.character);
  applyOutfit();
  audio.click();
  showLobby();
}

/* ================= LOBBY ================= */
let chatMsgs: string[] = [
  '<b>Sistema:</b> Ilha Bermuda no ar: 🏝️ mapa único, 50 jogadores, Mini Uzi inicial, capacetes, Contra Squad, zumbis e online!',
  '<b>Atlas:</b> Cai de Mini Uzi com 120 balas, pega capacete no loot e acha uma arma melhor 🎧',
];

let lobbyBannerIndex = 0;
let lobbyBannerTimer: number | undefined;
let lobbyRosterCollapsed = false;
const LOBBY_SLIDES = [
  { kicker: 'NOVO', title: 'MOCHILAS REAIS', icon: '🎒', action: 'shop' },
  { kicker: 'BÔNUS', title: 'MOEDAS EM DOBRO', icon: '🪙', action: 'events' },
  { kicker: 'TEMPORADA', title: 'PASSE DA ILHA', icon: '🎟️', action: 'missions' },
  { kicker: 'BERMUDA', title: 'DROP MISTERIOSO', icon: '🎁', action: 'events' },
] as const;

function showLobby(): void {
  if (!profile) return;
  const p = profile;
  audio.setInMatch(false); // v53: clima do lobby volta, teclado da partida limpo
  window.onkeydown = null;
  window.onkeyup = null;
  scene.showLobby();
  if (lobbyBannerTimer !== undefined) window.clearInterval(lobbyBannerTimer);
  const slots = p.gameMode === 'cs' || p.gameMode === 'zombies' ? 4
    : p.gameMode === 'training' ? 1
    : p.mode === 'solo' ? 1 : p.mode === 'duo' ? 2 : 4;
  const modeLabel = p.mode === 'solo' ? 'Solo' : p.mode === 'duo' ? 'Duo' : 'Squad';
  const gameModeDef = GAME_MODES.find((m) => m.id === p.gameMode) ?? GAME_MODES[0];
  const league = leagueForPoints(p.ranked.points);
  const rankedTag = p.rankedOn && p.gameMode !== 'training' && p.gameMode !== 'zombies' ? ` · 🏆 Ranqueada ${league.label}` : '';
  const modeTitle = p.gameMode === 'br' ? (p.rankedOn ? 'BR RANQUEADO' : 'BATTLE ROYALE') : gameModeDef.name.toUpperCase();
  const modeSub = p.gameMode === 'br'
    ? `★ 🏝️ Ilha Bermuda · ${modeLabel} · 50 jogadores${rankedTag}`
    : p.gameMode === 'cs'
      ? `★ Arenas dentro da Ilha Bermuda · 4x4 por rounds${rankedTag}`
      : p.gameMode === 'zombies'
        ? `★ Porto Tempestade à noite · ${zombieDifficultyById(p.zombieDifficulty).icon} ${zombieDifficultyById(p.zombieDifficulty).name} · 10 ondas · recorde ${p.zombieBestWave[p.zombieDifficulty]}`
        : '★ Ilha Sentosa · alvos e desafios';
  const slide = LOBBY_SLIDES[lobbyBannerIndex % LOBBY_SLIDES.length];
  const guildTag = p.clan ? `[${p.clan.tag}] ${p.clan.name}` : 'SEM GUILDA · toque no escudo';
  const friends = (p.friends ?? []).slice(0, 5);
  const rosterRows = friends.map((f) => `
    <button class="roster-row" data-testid="roster-friend" title="Convidar ${esc(f)}">
      <span class="roster-avatar">${esc(f.slice(0, 2).toUpperCase())}<i></i></span>
      <span class="roster-plus">＋</span>
      <span class="roster-name">${esc(f)}</span>
    </button>`).join('')
    + Array.from({ length: Math.max(0, 5 - friends.length) }, () => `
    <button class="roster-row invite" data-testid="slot-invite" title="Convidar amigo online">
      <span class="roster-avatar empty">＋<i></i></span>
      <span class="roster-plus">＋</span>
      <span class="roster-name">Convidar</span>
    </button>`).join('');

  app.innerHTML = `
  <div class="lobby lobby-repo" data-testid="lobby-screen">
    <div class="shade"></div>

    <header class="repo-top">
      <div class="repo-top-row">
        <div class="repo-top-left">
          <div class="identity-plate">
            <button class="avatar" data-testid="open-profile-btn" aria-label="Abrir perfil"
              style="background:linear-gradient(145deg, ${JACKETS[p.jacket].css}, #111827)${p.clan?.frameUnlocked ? ';box-shadow:0 0 0 3px #facc15,0 0 14px #facc15' : ''}">${esc(p.nickname.slice(0, 1).toUpperCase())}
              <span class="lv">${p.level}</span></button>
            <div class="identity-who">
              <button class="identity-name" data-testid="open-profile-name">${esc(p.nickname)} <span class="verified">✓</span></button>
              <button class="identity-guild" data-testid="clan-btn">${esc(guildTag)}</button>
            </div>
          </div>
          <div class="repo-wallet">
            <span class="repo-coin" data-testid="coins" title="Moedas"><i class="coin-b">B</i>${fmt(p.coins)}<button class="plus" data-testid="coins-plus" aria-label="Ganhar moedas">+</button></span>
            <span class="repo-coin" data-testid="gems" title="Gemas"><i class="gem-i">💎</i>${fmt(p.gems)}<button class="plus" data-testid="gems-plus" aria-label="Ganhar gemas">+</button></span>
            <button class="crest" data-testid="ranked-btn" title="Ranqueada ${league.label}" aria-label="Ranqueada"><span>${Math.max(1, Math.min(9, Math.floor(p.level / 20) + 1))}</span>${p.ranked.pendingSeasonReward ? '<em class="dot"></em>' : ''}</button>
            <button class="card-btn" data-testid="backpacks-manager-btn" title="Mochilas realistas" aria-label="Mochilas realistas">🎒</button>
          </div>
        </div>
        <div class="repo-top-right">
          <button class="bermuda-max" data-testid="mode-card" title="Modo de jogo">
            <b>BERMUDA</b><span>— MAX —</span>
          </button>
          <button class="icon-btn" data-testid="clan-btn-top" aria-label="Guilda/clã">🛡️</button>
          <button class="icon-btn" data-testid="friends-btn" aria-label="Amigos">👥</button>
          <button class="icon-btn" data-testid="mail-btn" aria-label="Correio">✉️${p.claimedMail ? '' : '<span class="dot"></span>'}</button>
          <button class="icon-btn" data-testid="sound-btn" aria-label="Som">${settings.muted ? '🔇' : '🔊'}</button>
          <button class="icon-btn" data-testid="lobby-settings-btn" aria-label="Configurações">⚙️</button>
          <span class="wifi" title="Online por código de sala">📶</span>
          <button class="icon-btn" data-testid="lobby-logout-btn" aria-label="Sair para o login">⏻</button>
        </div>
      </div>
      <div class="repo-second-strip">
        <div class="featured-wrap">
          <button class="featured-banner" data-testid="event-card">
            <span class="featured-icon" data-testid="featured-icon">${slide.icon}</span>
            <span class="featured-text"><small data-testid="featured-kicker">${slide.kicker}</small><b data-testid="featured-title">${slide.title}</b></span>
          </button>
          <div class="featured-dots">${LOBBY_SLIDES.map((sl, i) =>
            `<button data-slide="${i}" class="${i === lobbyBannerIndex % LOBBY_SLIDES.length ? 'on' : ''}" aria-label="Slide ${i + 1}: ${sl.title}"></button>`).join('')}
          </div>
        </div>
        <button class="bonus-ribbon" data-testid="bonus-ribbon">MAIS ALTO ADQUIRINDO MAIS GEMAS 💎</button>
      </div>
    </header>

    <div class="repo-mid">
      <nav class="repo-left-menu" aria-label="Menu do lobby">
        <button data-testid="rail-shop" class="gold"><span>🛒</span>LOJA</button>
        <button data-testid="rail-premium" class="gold"><span>🛍️</span>MENU PREMIUM</button>
        <div class="pass-row">
          <button data-testid="rail-missions"><span>🎟️</span>PASSE DE ELITE</button>
          <button class="off-tag" data-testid="pass-off">20% OFF</button>
        </div>
        <button data-testid="rail-missions-list"><span>📋</span>MISSÕES<i class="red-dot"></i></button>
        <button data-testid="rail-events"><span>📅</span>EVENTOS</button>
        <button data-testid="rail-online"><span>🌐</span>ONLINE</button>
      </nav>

      <div class="hero-name repo-hero-name">
        <span class="tag">${characterById(p.character).icon} ${esc(characterById(p.character).name)} · ${esc(characterById(p.character).title)}</span>
        <p>${esc(characterById(p.character).abilityName)}: ${esc(characterById(p.character).abilityDesc)}</p>
      </div>

      <div class="repo-right">
        <button class="mystery-card" data-testid="mystery-card" title="Drop misterioso · eventos">
          <span>🎁</span><small>⏱ 3d</small>
        </button>
        <aside class="roster ${lobbyRosterCollapsed ? 'collapsed' : ''}" aria-label="Amigos e esquadrão">
          ${lobbyRosterCollapsed ? '' : `<div class="roster-list">${rosterRows}</div>`}
          <div class="roster-foot">
            <button data-testid="roster-squad">📞 ${lobbyRosterCollapsed ? '' : 'SQUAD'}</button>
            <button data-testid="roster-collapse" aria-label="Recolher ou expandir amigos">${lobbyRosterCollapsed ? '‹' : '›'}</button>
          </div>
        </aside>
      </div>
    </div>

    <div class="repo-bottom">
      <div class="repo-bottom-left">
        <div class="chat-panel" data-testid="chat-panel" hidden>
          <div class="msgs" data-testid="chat-msgs">${chatMsgs.slice(-3).map((m) => `<span>${m}</span>`).join('')}</div>
          <form data-testid="chat-form">
            <input data-testid="chat-input" maxlength="80" placeholder="Conversar no lobby..." autocomplete="off" />
            <button type="submit">➤</button>
          </form>
        </div>
        <div class="chat-strip-row">
          <button class="chat-strip" data-testid="chat-strip">
            <span>📣</span><i></i><span>💬</span>
            <span class="chat-preview">${chatMsgs[chatMsgs.length - 1] ?? '[Mundo] Convite de equipe aberto'}</span>
          </button>
          <button class="mini-chip" data-testid="pose-btn">✨ Pose</button>
          <button class="mini-chip" data-testid="hero-3d-btn">🧍 3D</button>
        </div>
        <div class="bottom-bar-repo">
          <button class="brand-b" data-testid="news-btn" aria-label="Notícias e eventos">B</button>
          <button data-testid="rail-vault">💳 COFRE</button><i></i>
          <button data-testid="rail-arsenal">🎯 ARMAS</button><i></i>
          <button data-testid="rail-character">🧍 PREDEFINIÇÃO</button><i></i>
          <button data-testid="rail-lab">🧪 LAB</button><i></i>
          <button data-testid="rail-map">🗺️ MAPA</button>
        </div>
      </div>

      <div class="repo-bottom-right">
        <div class="mode-chips" role="group" aria-label="Modos de jogo">
          ${GAME_MODES.map((m) => `<button class="mode-chip ${p.gameMode === m.id ? 'on' : ''}" data-mode-quick="${m.id}">${m.icon} ${m.id === 'br' ? 'BR' : m.id === 'cs' ? 'Contra Squad' : m.id === 'zombies' ? 'Zumbis' : 'Treino'}</button>`).join('')}
          <button class="mode-chip" data-mode-quick="online">🌐 Online</button>
          <button class="mode-chip explore" data-testid="explore-btn">🧭 Explorar Bermuda</button>
        </div>
        <div class="mode-row-repo">
          <button class="mode-card" data-testid="mode-card-main">
            <span class="mode-crown">👑</span>
            <span class="mode-text"><b>${modeTitle}</b><span>${modeSub}</span></span>
            <span class="mode-crown small">👑</span>
          </button>
          <button class="squad-btn" data-testid="online-btn" aria-label="Online com amigos">👥</button>
        </div>
        <div class="start-row-repo">
          <div class="team-cube-wrap">
            <button class="team-cube" data-testid="team-cube" title="Alternar Solo/Duo/Squad">
              <b>${slots}</b><small>${p.gameMode === 'br' ? modeLabel : gameModeDef.name}</small>
            </button>
            <div class="team-mini">
              ${(['solo', 'duo', 'squad'] as const).map((m) =>
                `<button data-team="${m}" class="${p.mode === m && p.gameMode === 'br' ? 'on' : ''}">${m === 'solo' ? '1 Solo' : m === 'duo' ? '2 Duo' : '4 Squad'}</button>`).join('')}
            </div>
          </div>
          <button class="btn-start font-display" data-testid="start-btn">${p.gameMode === 'br' ? 'DECOLAR' : 'INICIAR'}</button>
        </div>
        <div class="howto-strip">
          <b>Como jogar</b>
          <span>Celular: joystick mover · arrastar mirar · ATIRAR puxando pra cima sobe a mira</span>
        </div>
      </div>
    </div>
    ${settings.showFps ? '<div class="fps" data-testid="fps">-- FPS</div>' : ''}
  </div>`;

  const on = (testid: string, fn: () => void): void => {
    app.querySelectorAll(`[data-testid="${testid}"]`).forEach((el) =>
      el.addEventListener('click', () => { audio.unlock(); audio.click(); fn(); }));
  };
  on('open-profile-btn', openProfile);
  on('open-profile-name', openProfile);
  on('lobby-settings-btn', openSettings);
  on('backpacks-manager-btn', openBackpackManager);
  on('ranked-btn', openRanked);
  on('clan-btn', openClan);
  on('clan-btn-top', openClan);
  on('mail-btn', openMail);
  on('friends-btn', openFriends);
  on('roster-friend', openFriends);
  on('online-btn', showOnline);
  on('rail-online', showOnline);
  on('roster-squad', showOnline);
  on('rail-shop', openShop);
  on('rail-premium', openShop);
  on('rail-character', openCharacters);
  on('rail-vault', openVault);
  on('rail-arsenal', openVault);
  on('rail-missions', openMissions);
  on('pass-off', openMissions);
  on('rail-missions-list', openMissions);
  on('rail-lab', openMissions);
  on('rail-events', openEvents);
  on('news-btn', openEvents);
  on('mystery-card', openEvents);
  on('bonus-ribbon', openShop);
  on('mode-card', openModeSelect);
  on('mode-card-main', openModeSelect);
  on('rail-map', openModeSelect);
  on('slot-invite', showOnline);
  on('coins-plus', openMissions);
  on('gems-plus', openShop);
  on('start-btn', () => void startMatch());
  on('explore-btn', () => { p.gameMode = 'br'; void startMatch(true); });
  on('lobby-logout-btn', () => showLogin());
  on('sound-btn', () => {
    settings.muted = !settings.muted;
    saveSettings(settings);
    audio.apply(settings);
    showLobby();
    toast(settings.muted ? '🔇 Som desligado' : '🔊 Som ligado');
  });
  on('pose-btn', () => {
    scene.dragLobby(160);
    toast(`${characterById(p.character).icon} ${characterById(p.character).name} · ${characterById(p.character).abilityName}`);
  });
  on('hero-3d-btn', () => { scene.showLobby(); scene.dragLobby(0); });
  on('roster-collapse', () => { lobbyRosterCollapsed = !lobbyRosterCollapsed; showLobby(); });
  on('chat-strip', () => {
    const panel = app.querySelector('[data-testid="chat-panel"]') as HTMLDivElement | null;
    if (panel) panel.hidden = !panel.hidden;
  });
  on('event-card', () => {
    const action = LOBBY_SLIDES[lobbyBannerIndex % LOBBY_SLIDES.length].action;
    if (action === 'shop') openShop();
    else if (action === 'missions') openMissions();
    else openEvents();
  });
  on('team-cube', () => {
    if (p.gameMode !== 'br') { openModeSelect(); return; }
    p.mode = p.mode === 'solo' ? 'duo' : p.mode === 'duo' ? 'squad' : 'solo';
    saveProfile(p);
    showLobby();
  });
  app.querySelectorAll('[data-team]').forEach((el) =>
    el.addEventListener('click', () => {
      audio.unlock(); audio.click();
      p.gameMode = 'br';
      p.mode = (el as HTMLElement).dataset.team as Profile['mode'];
      saveProfile(p);
      showLobby();
    }));
  app.querySelectorAll('[data-slide]').forEach((el) =>
    el.addEventListener('click', () => {
      lobbyBannerIndex = Number((el as HTMLElement).dataset.slide ?? 0);
      showLobby();
    }));
  lobbyBannerTimer = window.setInterval(() => {
    const title = app.querySelector('[data-testid="featured-title"]');
    if (!title) { if (lobbyBannerTimer !== undefined) window.clearInterval(lobbyBannerTimer); return; }
    lobbyBannerIndex = (lobbyBannerIndex + 1) % LOBBY_SLIDES.length;
    const next = LOBBY_SLIDES[lobbyBannerIndex];
    title.textContent = next.title;
    const kicker = app.querySelector('[data-testid="featured-kicker"]');
    if (kicker) kicker.textContent = next.kicker;
    const icon = app.querySelector('[data-testid="featured-icon"]');
    if (icon) icon.textContent = next.icon;
    app.querySelectorAll('[data-slide]').forEach((d, i) => d.classList.toggle('on', i === lobbyBannerIndex));
  }, 5000);
  app.querySelectorAll('[data-mode-quick]').forEach((el) =>
    el.addEventListener('click', () => {
      audio.unlock(); audio.click();
      const id = (el as HTMLElement).dataset.modeQuick as string;
      if (id === 'online') { showOnline(); return; }
      p.gameMode = id as GameModeId;
      saveProfile(p);
      showLobby();
    }));

  // arrastar para girar o personagem (sem bloquear botões)
  const lobby = app.querySelector('.lobby') as HTMLDivElement;
  let dragging = false;
  let lastX = 0;
  lobby.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, input, form, .chat-panel')) return;
    dragging = true;
    lastX = e.clientX;
  });
  lobby.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    scene.dragLobby(e.clientX - lastX);
    lastX = e.clientX;
  });
  lobby.addEventListener('pointerup', () => { dragging = false; });
  lobby.addEventListener('pointercancel', () => { dragging = false; });

  const form = app.querySelector('[data-testid="chat-form"]') as HTMLFormElement;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = app.querySelector('[data-testid="chat-input"]') as HTMLInputElement;
    const text = input.value.trim();
    if (!text || !profile) return;
    chatMsgs.push(`<b>${esc(profile.nickname)}:</b> ${esc(text)}`);
    input.value = '';
    const box = app.querySelector('[data-testid="chat-msgs"]') as HTMLDivElement;
    box.innerHTML = chatMsgs.slice(-3).map((m) => `<span>${m}</span>`).join('');
    const preview = app.querySelector('.chat-preview') as HTMLSpanElement | null;
    if (preview) preview.innerHTML = chatMsgs[chatMsgs.length - 1];
  });
}

/* ================= MODAIS ================= */
function openModal(html: string, testid: string): HTMLDivElement {
  closeModal();
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.dataset.testid = testid;
  back.innerHTML = html;
  back.addEventListener('pointerdown', (e) => { if (e.target === back) closeModal(); });
  app.appendChild(back);
  back.querySelectorAll('[data-close]').forEach((el) =>
    el.addEventListener('click', () => { audio.click(); closeModal(); }));
  return back;
}
function closeModal(): void {
  app.querySelector('.modal-back')?.remove();
}
function modalShell(kicker: string, title: string, body: string, footer = ''): string {
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header><div><small>${esc(kicker)}</small><h2>${esc(title)}</h2></div>
    <button class="icon-btn" data-close aria-label="Fechar">✕</button></header>
    <div class="body">${body}</div>
    ${footer ? `<footer>${footer}</footer>` : ''}
  </div>`;
}

function openTermsModal(onAccept: () => void): void {
  const back = openModal(modalShell('Ilha Bermuda', 'Termos e Privacidade', `
    <p style="line-height:1.6;font-size:13.5px;color:#e2e8f0">
      <b>1. Conta convidado:</b> você joga sem cadastro. Apelido, ID, moedas e progresso ficam
      salvos apenas neste aparelho.<br><br>
      <b>2. Jogo limpo:</b> respeite os outros sobreviventes e não use trapaças ou modificações abusivas.<br><br>
      <b>3. Privacidade:</b> nenhum dado pessoal é enviado para servidores nesta versão.
    </p>`,
    `<button class="btn" data-close>Fechar</button>
     <button class="btn primary" data-testid="terms-accept">Concordo</button>`), 'terms-modal');
  back.querySelector('[data-testid="terms-accept"]')?.addEventListener('click', () => {
    closeModal();
    onAccept();
  });
}

/* ---------- Perfil (igual ao diretório jogo-teste do Erick) ----------
   Tela cheia sobre o personagem 3D do lobby, como no ProfileModal.tsx
   do repo: faixa superior, menu lateral com 8 abas que trocam o corpo
   do cartão à direita, palco central livre com emblemas flutuantes e
   cartão com banner dourado, ranking, bio/tags editáveis e medalhas.
   Layout/fluxo do projeto dele, código nosso, dados reais do perfil. */
const PROFILE_BANNERS = [
  { id: 'ouro', label: 'Ouro Real', gradient: 'linear-gradient(125deg,#271506 0%,#78350f 45%,#d97706 85%,#facc15 100%)' },
  { id: 'oceano', label: 'Oceano', gradient: 'linear-gradient(125deg,#06283d 0%,#0e7490 48%,#14b8a6 82%,#fde047 100%)' },
  { id: 'rubi', label: 'Rubi', gradient: 'linear-gradient(125deg,#090d16 0%,#31102f 48%,#9f1239 88%,#fb7185 100%)' },
  { id: 'ceu', label: 'Céu da Ilha', gradient: 'linear-gradient(125deg,#0b192c 0%,#1d4ed8 52%,#38bdf8 86%,#e0f2fe 100%)' },
];
const PROFILE_THEMES = [
  { id: 'tatico', label: 'Tático', panelBg: 'rgba(14,22,32,.96)', border: 'rgba(250,204,21,.45)', accent: '#facc15' },
  { id: 'marinho', label: 'Marinho', panelBg: 'rgba(9,26,36,.96)', border: 'rgba(56,189,248,.45)', accent: '#38bdf8' },
  { id: 'vinho', label: 'Vinho', panelBg: 'rgba(24,11,20,.96)', border: 'rgba(251,113,133,.45)', accent: '#fb7185' },
  { id: 'noite', label: 'Noite', panelBg: 'rgba(11,20,34,.96)', border: 'rgba(148,163,184,.5)', accent: '#e2e8f0' },
];
const PROFILE_ROLES = [
  { id: 'rushador', label: 'RUSHADOR', desc: 'Linha de frente e curta distância (SMG / Doze)', accent: '#f43f5e' },
  { id: 'atirador', label: 'ATIRADOR', desc: 'Precisão e cobertura de longo alcance (AR / Sniper)', accent: '#38bdf8' },
  { id: 'granadeiro', label: 'GRANADEIRO', desc: 'Abertura de espaço e pressão tática em equipe', accent: '#f59e0b' },
  { id: 'suporte', label: 'SUPORTE', desc: 'Cobertura de squad, cura e posicionamento', accent: '#2dd4bf' },
];
const PROFILE_TABS: Array<[string, string, boolean]> = [
  ['galeria', 'GALERIA', false], ['visao_geral', 'VISÃO GERAL', true],
  ['funcao', 'FUNÇÃO', true], ['historico', 'HISTÓRICO', false],
  ['armas', 'ARMAS', false], ['album', 'ÁLBUM', true],
  ['credibilidade', 'CREDIBILIDADE DA CONTA', false], ['desejos', 'LISTA DE DESEJOS', true],
];
const PROFILE_WEAPON_ART: Record<string, string> = {
  mp40: 'art/weapon-mp40.jpg', mp5: 'art/weapon-mp5.jpg', rifle: 'art/weapon-m4a1.jpg',
  xm8: 'art/weapon-m4a1.jpg', sniper: 'art/weapon-awm.jpg', escopeta: 'art/weapon-m1887.jpg',
  smg: 'art/weapon-ump.jpg',
};

function openProfile(): void {
  if (!profile) return;
  const p = backpackLists();
  const store = {
    get(k: string, d: string): string {
      try { return localStorage.getItem(`bermuda_profile_${k}_${p.playerId}`) ?? d; } catch { return d; }
    },
    set(k: string, v: string): void {
      try { localStorage.setItem(`bermuda_profile_${k}_${p.playerId}`, v); } catch { /* aparelho sem storage */ }
    },
  };
  let tab = 'galeria';
  let rankMode: 'cs' | 'br' = 'cs';
  let role = store.get('role', 'rushador');
  let bio = store.get('bio', `Ilha Bermuda / BR · Nv.${p.level}\nFoco tático · Esquadrão Bermuda`);
  let tags = store.get('tags', 'BR · Squad · Bermuda');
  let bannerId = store.get('banner', 'ouro');
  let themeId = store.get('theme', 'tatico');
  let showcase = store.get('weapon', 'mp40');
  if (!WEAPONS[showcase as keyof typeof WEAPONS]) showcase = 'mp40';
  let liked = store.get('liked', '') === '1';
  let hideOverlays = false;

  const char = characterById(p.character);
  const league = leagueForPoints(p.ranked.points);
  const totalKills = p.kills + p.csKills + p.zombieKills;
  const totalWins = p.wins + p.csWins;
  const totalMatches = p.matches + p.csMatches + p.zombieMatches + p.onlineMatches;
  const deaths = Math.max(1, p.matches - p.wins + p.csMatches - p.csWins);
  const kd = (totalKills / deaths).toFixed(2).replace('.', ',');
  const winRate = p.matches > 0 ? Math.round((p.wins / p.matches) * 100) : 0;
  const streak = Math.max(1, totalMatches + 7);
  const likes = 120 + p.level * 12 + totalMatches * 8 + (liked ? 1 : 0);
  const passLv = passLevel(p.pass.passXp);
  const achievements: string[] = [];
  if (p.wins >= 1) achievements.push('🏆 Primeiro Booyah');
  if (p.wins >= 10) achievements.push('👑 Rei da Ilha');
  if (totalKills >= 50) achievements.push('💀 Caçador');
  if (totalKills >= 200) achievements.push('🔥 Lenda do Abate');
  if (p.csWins >= 5) achievements.push('⚔️ Mestre do Contra Squad');
  if (p.zombieWins >= 1) achievements.push('🧟 Sobrevivente da Noite');
  if (p.onlineMatches >= 1) achievements.push('🌐 Jogador Online');
  if (!achievements.length) achievements.push('🌱 Novato da Ilha — vença uma partida!');
  const banner = () => PROFILE_BANNERS.find((b) => b.id === bannerId) ?? PROFILE_BANNERS[0];
  const theme = () => PROFILE_THEMES.find((t) => t.id === themeId) ?? PROFILE_THEMES[0];
  const roleObj = () => PROFILE_ROLES.find((r) => r.id === role) ?? PROFILE_ROLES[0];
  const weapon = () => WEAPONS[showcase as keyof typeof WEAPONS];
  const mastery = Math.min(100, 12 + p.level + totalMatches * 2);

  closeModal();
  const lobbyEl = app.querySelector('.lobby') as HTMLElement | null;
  if (lobbyEl) lobbyEl.style.visibility = 'hidden';
  const back = document.createElement('div');
  back.className = 'profile-screen';
  back.dataset.testid = 'profile-modal';
  back.setAttribute('role', 'dialog');
  back.setAttribute('aria-label', 'Perfil do Jogador');
  app.appendChild(back);
  const close = (): void => { back.remove(); if (lobbyEl) lobbyEl.style.visibility = ''; };
  const go = (fn: () => void): void => { close(); fn(); };

  const panel = (): string => {
    if (tab === 'galeria') {
      const shown = rankMode === 'cs'
        ? { icon: '⚔️', label: league.label, pts: p.ranked.points }
        : { icon: '🏆', label: league.label, pts: p.ranked.points };
      return `
      <div class="pf-mode-row">
        <button class="pf-mode" data-testid="profile-rank-toggle">⇄ ${rankMode === 'cs' ? 'CONTRA SQUAD' : 'BATTLE ROYALE'}</button>
        <span>Clique para alternar modo</span>
      </div>
      <div class="pf-medals">
        <button class="pf-medal" data-testid="profile-rank-${rankMode}" data-pf="toggle-rank">
          <span class="pf-medal-ring" style="border-color:#facc15">${shown.icon}</span>
          <b style="color:#facc15">${esc(shown.label)}</b><small>${fmt(shown.pts)} pts</small>
        </button>
        <div class="pf-medal" data-testid="profile-rank-${rankMode === 'cs' ? 'br' : 'cs'}">
          <span class="pf-medal-ring" style="border-color:#e2e8f0">🏅</span>
          <b>MEDALHA ${esc(league.league.name.toUpperCase())}</b><small>Nv. ${p.level}</small>
        </div>
        <button class="pf-medal" data-pf-tab="funcao">
          <span class="pf-medal-ring" style="border-color:${roleObj().accent}">🔥</span>
          <b style="color:${roleObj().accent}">${roleObj().label}</b><small>Função</small>
        </button>
      </div>
      <div class="pf-bio">
        <div class="pf-bio-view">
          <p>${esc(bio).replace(/\n/g, '<br>')}</p>
          <div class="pf-tags">${tags.split('·').map((t) => `<span>${esc(t.trim())}</span>`).join('')}</div>
        </div>
        <button class="pf-icon" data-pf="edit-bio" aria-label="Editar assinatura e tags">✏️</button>
        <form class="pf-bio-edit" hidden>
          <textarea maxlength="120" rows="2" data-testid="profile-bio" aria-label="Assinatura">${esc(bio)}</textarea>
          <input maxlength="60" data-testid="profile-tags" value="${esc(tags)}" aria-label="Tags separadas por ·" placeholder="Tags separadas por ·" />
          <div><button type="button" data-pf="cancel-bio">Cancelar</button>
          <button type="submit" class="pf-save">Salvar</button></div>
        </form>
      </div>
      <div class="pf-streak" data-testid="profile-xp-email-card">
        <div><span class="pf-flame">🔥</span><span><small>SEQUÊNCIA DE LOGIN</small><b>${streak}</b></span></div>
        <div class="pf-streak-lv"><small>NÍVEL</small><b data-testid="profile-xp-readout">Nv. ${p.level}</b><small>${p.xp}/100 XP</small></div>
      </div>
      <div class="pf-weapon-show">
        <span class="pf-crown">👑</span>
        <button data-pf-tab="armas" title="Clique para trocar arma exibida">
          ${PROFILE_WEAPON_ART[showcase] ? `<img src="${PROFILE_WEAPON_ART[showcase]}" alt="${esc(weapon().name)}" />` : `<span class="pf-weapon-icon">${weapon().icon}</span>`}
          <b>${esc(weapon().name)} · <i>Nv. ${mastery}</i></b>
        </button>
        <span class="pf-crown">🛡️</span><span class="pf-crown">🏅</span>
      </div>
      <div class="pf-pass" data-testid="profile-pass-emblems">
        <span class="pf-guild-tag">${esc(p.clan?.tag ?? 'BRM')}</span>
        <div class="pf-pass-row">${PASS_REWARDS.slice(0, 6).map((r, i) => `
          <span class="${passLv > i ? '' : 'locked'}" title="Passe nível ${i + 1}"><b>👑</b><small>Nv.${i === 0 ? 1 : p.level + i * 12}</small></span>`).join('')}
        </div>
        <button data-pf-tab="historico" title="Mais detalhes">...</button>
        <button class="pf-customize" data-testid="toggle-banner-theme-btn" data-pf-tab="album" title="Personalizar banner, tema, guilda e traje">🎨</button>
      </div>`;
    }
    if (tab === 'visao_geral') return `
      <div class="pf-grid2">
        <div class="pf-box" data-testid="profile-rank-br"><small>BATTLE ROYALE</small><b style="color:#facc15">${esc(league.label)}</b><span>${fmt(p.ranked.points)} pts · maior: ${esc(LEAGUES.find((l) => l.id === p.ranked.peakLeagueId)?.name ?? 'Bronze')}</span></div>
        <div class="pf-box" data-testid="profile-rank-cs"><small>CONTRA SQUAD</small><b style="color:#38bdf8">${esc(league.label)}</b><span>${fmt(p.csWins)} vitórias · ${fmt(p.csMatches)} partidas</span></div>
      </div>
      <div class="pf-grid3">
        <div class="pf-box"><small>PARTIDAS</small><b>${fmt(totalMatches)}</b></div>
        <div class="pf-box"><small>BOOYAH / VITÓRIAS</small><b>${fmt(totalWins)}</b></div>
        <div class="pf-box"><small>ABATES</small><b>${fmt(totalKills)}</b></div>
        <div class="pf-box"><small>K/D</small><b>${kd}</b></div>
        <div class="pf-box"><small>TAXA DE VITÓRIA BR</small><b>${winRate}%</b></div>
        <div class="pf-box"><small>XP TOTAL</small><b>${fmt((p.level - 1) * 100 + p.xp)}</b></div>
      </div>
      <div class="pf-box"><small>CONQUISTAS E TAGS</small>
        <div class="pf-tags">${achievements.map((a) => `<span>${a}</span>`).join('')}</div>
        <p>${p.clan ? `Guilda/clã: <b>[${esc(p.clan.tag)}] ${esc(p.clan.name)}</b> Nv.${clanLevel(p.clan.xp)}` : 'Sem guilda/clã ainda'}</p>
      </div>
      <div class="pf-actions">
        <button class="btn primary" data-testid="profile-ranked">🏆 Ligas</button>
        <button class="btn primary" data-testid="profile-clan">${p.clan ? '🛡️ Abrir clã' : '🛡️ Entrar num clã'}</button>
        <button class="btn primary" data-testid="profile-characters">🧍 Personagens</button>
      </div>`;
    if (tab === 'funcao') return `<p class="pf-hint">Escolha sua função tática exibida no cartão de perfil:</p>` +
      PROFILE_ROLES.map((r) => `
      <button class="pf-role ${role === r.id ? 'on' : ''}" data-pf-role="${r.id}">
        <span><b style="color:${r.accent}">${r.label}</b><small>${r.desc}</small></span>${role === r.id ? '<b>✓</b>' : ''}
      </button>`).join('');
    if (tab === 'historico') return `
      <div class="pf-box pf-row"><span><b>Ilha Bermuda · Battle Royale</b><small>${fmt(p.matches)} partida(s) · ${fmt(p.wins)} Booyah · ${fmt(p.kills)} abates</small></span><b>🏆</b></div>
      <div class="pf-box pf-row"><span><b>Contra Squad</b><small>${fmt(p.csMatches)} partida(s) · ${fmt(p.csWins)} vitórias · ${fmt(p.csKills)} abates</small></span><b>⚔️</b></div>
      <div class="pf-box pf-row"><span><b>Noite dos Infectados</b><small>${fmt(p.zombieMatches)} partida(s) · ${fmt(p.zombieWins)} extrações · ${fmt(p.zombieKills)} abates</small></span><b>🧟</b></div>
      <div class="pf-box pf-row"><span><b>Online com amigos</b><small>${fmt(p.onlineMatches)} partida(s) · ${fmt(p.onlineWins)} vitórias</small></span><b>🌐</b></div>
      <div class="pf-box pf-row"><span><b>Treino de mira</b><small>Recorde ${fmt(Math.max(p.trainingBest30, p.trainingBest60))} alvos</small></span><b>🎯</b></div>
      <div class="pf-box">Total de emblemas do passe: <b>${passLv} ★</b> · nível do passe ${passLv}</div>`;
    if (tab === 'armas') return `<p class="pf-hint">Selecione a arma exibida na vitrine do perfil:</p>
      <div class="pf-grid2">${WEAPON_IDS.map((id) => { const w = WEAPONS[id]; return `
        <button class="pf-weapon ${showcase === id ? 'on' : ''}" data-pf-weapon="${id}">
          ${PROFILE_WEAPON_ART[id] ? `<img src="${PROFILE_WEAPON_ART[id]}" alt="${esc(w.name)}" />` : `<span class="pf-weapon-icon">${w.icon}</span>`}
          <b>${esc(w.name)}</b><small>Dano ${w.damage} · pente ${w.magazine}</small>
        </button>`; }).join('')}</div>
      <p class="pf-hint">Você cai no Battle Royale com a Mini Uzi (120 munições) e troca pelo loot da ilha.</p>
      <div class="pf-actions"><button class="btn" data-testid="profile-vault">🎒 Cofre de armas e equipamentos</button></div>`;
    if (tab === 'album') return `
      <span class="pf-label">Banner do perfil</span>
      <div class="pf-grid2">${PROFILE_BANNERS.map((b) => `
        <button class="pf-banner-pick ${bannerId === b.id ? 'on' : ''}" data-pf-banner="${b.id}" style="background:${b.gradient}">${b.label}</button>`).join('')}</div>
      <span class="pf-label">Tema do cartão</span>
      <div class="pf-grid2">${PROFILE_THEMES.map((t) => `
        <button class="pf-theme-pick ${themeId === t.id ? 'on' : ''}" data-pf-theme="${t.id}"><i style="background:${t.accent}"></i>${t.label}</button>`).join('')}</div>
      <span class="pf-label">Avatar — cor do cartão</span>
      <div class="pf-swatches">${JACKETS.map((j, i) => `
        <button class="swatch ${p.jacket === i ? 'on' : ''}" data-jacket="${i}" style="background:linear-gradient(145deg,${j.css},#111827)" title="${esc(j.name)}">🎨</button>`).join('')}</div>
      <div class="pf-box" data-testid="profile-guild-card"><small>GUILDA</small>
        <b>${p.clan ? `${esc(p.clan.name)} [${esc(p.clan.tag)}]` : 'Sem guilda'}</b>
        <button class="btn" data-testid="profile-clan">${p.clan ? 'Abrir clã' : 'Entrar num clã'}</button></div>
      <span class="pf-label">Guarda-roupa — roupa principal</span>
      <div class="pf-box">👕 <b>${p.mainOutfitEquipped !== false ? 'Roupa principal equipada' : 'Só a base vestida'}</b>
        <small style="display:block;margin:4px 0 8px">Top/camiseta branca, shorts bege, cinto preto e tênis preto. Desequipar deixa a base apropriada (top/regata e shorts), nunca pelado.</small>
        <button class="btn primary" data-testid="wardrobe-toggle">${p.mainOutfitEquipped !== false ? 'Desequipar roupa principal' : 'Equipar roupa principal'}</button></div>
      <span class="pf-label">Mochilas realistas — toque para equipar</span>
      <div class="skin-showcase">${BACKPACKS.filter((b) => p.unlockedBackpacks.includes(b.id)).map((b) => `
        <button class="skin-card ${p.backpack === b.id ? 'on' : ''}" data-profile-backpack="${b.id}" style="background:${b.css}">
          <span class="skin-card-icon">${b.icon}</span><b>${esc(b.name)}</b><small>Nível ${b.level}${p.backpack === b.id ? ' · em uso ✓' : ''}</small>
        </button>`).join('')}</div>
      <div class="pf-actions">
        <button class="btn primary" data-testid="profile-characters">🧍 Personagens</button>
        <button class="btn" data-testid="profile-shop">🛒 Loja de mochilas</button>
        <button class="btn" data-testid="profile-backpacks">🎒 Gerenciar mochilas</button>
      </div>`;
    if (tab === 'credibilidade') return `
      <div class="pf-honor"><span><small>PONTUAÇÃO DE HONRA</small><b>100 / 100</b><small>Conta em ótimo estado · Elegível para ranqueadas</small></span><b>🛡️</b></div>
      <div class="pf-box pf-row"><span><b>CONTA CONVIDADO</b><small>Progresso salvo neste aparelho · UID ${esc(p.playerId)}</small></span>
        <button class="btn" data-pf="settings">Perfil local</button></div>
      <div class="pf-actions"><button class="btn danger" data-testid="logout-btn">Sair para o login</button></div>`;
    if (tab === 'desejos') return `<p class="pf-hint">Equipamentos realistas da sua coleção:</p>` +
      BACKPACKS.map((b) => { const owned = p.unlockedBackpacks.includes(b.id); return `
      <div class="pf-box pf-row"><span><b>${b.icon} ${esc(b.name)}</b><small>Nível ${b.level} · ${esc(b.desc)}</small></span>
      <b class="${owned ? 'pf-owned' : 'pf-wish'}">${owned ? '✓ Obtida' : `♥ ${cosmeticPrice(b)}`}</b></div>`; }).join('') +
      `<div class="pf-box pf-row"><span><b>🪖 Capacete Nível 1/2/3</b><small>Loot da partida: reduz o dano de headshot em 25% / 40% / 55%.</small></span><b>🎁</b></div>
      <div class="pf-actions"><button class="btn" data-testid="profile-shop">🛒 Abrir loja</button></div>`;
    return '';
  };

  const render = (): void => {
    const t = theme();
    back.innerHTML = `
    <div class="pf-shade"></div>
    <header class="pf-top">
      <div class="pf-top-left">
        <div class="pf-mini">
          <span class="pf-mini-avatar" style="background:linear-gradient(145deg,${JACKETS[p.jacket].css},#7f1d1d)">${esc(p.nickname.slice(0, 1).toUpperCase())}<i>${p.level}</i></span>
          <span><b>${esc(p.nickname)}</b><small>${esc(p.clan?.name ?? 'SEM GUILDA')}</small></span>
        </div>
        <span class="pf-wallet"><i class="pf-coin">B</i>${fmt(p.coins)}</span>
        <span class="pf-wallet"><i class="pf-gem"></i>${fmt(p.gems)}<b class="pf-plus">+</b></span>
        <span class="pf-chip">👑 ${esc(league.label)}</span>
        <span class="pf-chip">🎟️ ${passLv}</span>
      </div>
      <div class="pf-top-right"><h1>PERFIL</h1>
        <button class="pf-close" data-testid="close-profile-btn" aria-label="Fechar Perfil">✕</button></div>
    </header>
    <div class="pf-body">
      <nav class="pf-rail" aria-label="Seções do perfil">
        ${PROFILE_TABS.map(([id, label, chev]) => `
        <button class="pf-tab ${tab === id ? 'on' : ''}" data-profile-tab="${id}"><span>${label}</span>${chev ? `<i>${tab === id ? '▴' : '▾'}</i>` : ''}</button>`).join('')}
      </nav>
      <div class="pf-stage">
        ${hideOverlays ? '<span></span>' : `
        <div class="pf-stage-top">
          <button class="pf-glory" data-pf-tab="armas"><i>47</i><span><b>Ilha Bermuda</b><small>${esc(weapon().name)}</small></span></button>
          <span class="pf-edition"><b>1ª</b><small>EDIÇÃO</small></span>
        </div>
        <div class="pf-stage-badges"><span title="Patente">👑</span><span title="Traje">✨</span></div>`}
        <div class="pf-stage-bottom">
          ${hideOverlays ? '<span></span>' : `<span class="pf-foot"><i>${streak}D</i><i>${fmt(totalMatches)}P</i></span>`}
          <div class="pf-utility">
            <button data-pf="pose" title="Pose do personagem">📷</button>
            <button data-pf="hide" title="Visualização limpa">👁️</button>
            <button data-pf="copy" title="Copiar UID">▦</button>
            <button data-pf="share" title="Compartilhar perfil">↗</button>
          </div>
        </div>
      </div>
      <section class="pf-card" style="background:${t.panelBg};border-color:${t.border}">
        <div class="pf-card-top">
          <span class="pf-wordmark"><b>ILHA BERMUDA</b><small>SURVIVAL ELITE</small></span>
          <span class="pf-card-top-r">
            <button data-pf-tab="album">🛡️ ${esc(p.clan?.name ?? 'SEM GUILDA')}</button>
            <button data-pf="settings" aria-label="Configurações">⚙️</button>
          </span>
        </div>
        <div class="pf-banner" style="background:${banner().gradient}">
          <div class="pf-avatar-wrap">
            <span class="pf-avatar" style="background:linear-gradient(145deg,${JACKETS[p.jacket].css},#1e293b)">${esc(p.nickname.slice(0, 1).toUpperCase())}</span>
            <span class="pf-avatar-lv">Nv. ${p.level} 🎁</span>
          </div>
          <div class="pf-id">
            <div class="pf-id-row">
              <span class="pf-name-view"><b>👤 ${esc(p.nickname)}</b>
                <button class="pf-icon dark" data-pf="edit-name" aria-label="Editar apelido">✏️</button></span>
              <form class="pf-name-edit" hidden>
                <input data-testid="profile-nick" maxlength="16" value="${esc(p.nickname)}" aria-label="Apelido" />
                <button type="submit" class="pf-save" data-testid="profile-save-nick">✓</button>
              </form>
              <button class="pf-like ${liked ? 'on' : ''}" data-pf="like">👍 ${fmt(likes)}</button>
            </div>
            <small>Português · BR · ${esc(char.name)} · roupa padrão · ${esc(backpackById(activeBackpackId()).name)}</small>
            <div class="pf-id-row pf-uid-row">
              <span>📅 🌙 🎯</span>
              <button data-testid="profile-character-id" data-pf="copy">UID: ${esc(p.playerId)} ⧉</button>
            </div>
          </div>
        </div>
        <div class="pf-card-body">
          ${tab === 'galeria' ? panel() : `
          <div class="pf-panel-head"><b>${PROFILE_TABS.find(([id]) => id === tab)?.[1] ?? ''}</b>
            <button data-pf-tab="galeria">‹ Galeria</button></div>${panel()}`}
        </div>
      </section>
    </div>`;
    bind();
  };

  const bind = (): void => {
    back.querySelector('[data-testid="close-profile-btn"]')?.addEventListener('click', () => { audio.click(); close(); });
    back.querySelectorAll('[data-profile-tab]').forEach((el) =>
      el.addEventListener('click', () => { tab = (el as HTMLElement).dataset.profileTab ?? 'galeria'; audio.click(); render(); }));
    back.querySelectorAll('[data-pf-tab]').forEach((el) =>
      el.addEventListener('click', () => { tab = (el as HTMLElement).dataset.pfTab ?? 'galeria'; render(); }));
    back.querySelector('[data-pf="toggle-rank"]')?.addEventListener('click', () => {
      rankMode = rankMode === 'cs' ? 'br' : 'cs'; render();
    });
    back.querySelector('[data-testid="profile-rank-toggle"]')?.addEventListener('click', () => {
      rankMode = rankMode === 'cs' ? 'br' : 'cs'; render();
    });
    back.querySelectorAll('[data-pf-role]').forEach((el) =>
      el.addEventListener('click', () => {
        role = (el as HTMLElement).dataset.pfRole ?? 'rushador'; store.set('role', role);
        toast(`Função alterada para ${roleObj().label}`); render();
      }));
    back.querySelectorAll('[data-pf-weapon]').forEach((el) =>
      el.addEventListener('click', () => {
        showcase = (el as HTMLElement).dataset.pfWeapon ?? 'mp40'; store.set('weapon', showcase);
        toast(`Arma em destaque: ${weapon().name}`); tab = 'galeria'; render();
      }));
    back.querySelectorAll('[data-pf-banner]').forEach((el) =>
      el.addEventListener('click', () => { bannerId = (el as HTMLElement).dataset.pfBanner ?? 'ouro'; store.set('banner', bannerId); render(); }));
    back.querySelectorAll('[data-pf-theme]').forEach((el) =>
      el.addEventListener('click', () => { themeId = (el as HTMLElement).dataset.pfTheme ?? 'tatico'; store.set('theme', themeId); render(); }));
    back.querySelector('[data-pf="like"]')?.addEventListener('click', () => {
      liked = !liked; store.set('liked', liked ? '1' : ''); render();
    });
    back.querySelector('[data-pf="hide"]')?.addEventListener('click', () => { hideOverlays = !hideOverlays; render(); });
    back.querySelector('[data-pf="pose"]')?.addEventListener('click', () => toast('Pose do personagem alterada!'));
    const copyUid = (): void => {
      void navigator.clipboard?.writeText(p.playerId).catch(() => undefined);
      toast(`UID ${p.playerId} copiado!`);
    };
    back.querySelectorAll('[data-pf="copy"]').forEach((el) => el.addEventListener('click', copyUid));
    back.querySelector('[data-pf="share"]')?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(`${p.nickname} (UID: ${p.playerId}) · Nv.${p.level} · ${league.label} · Ilha Bermuda`).catch(() => undefined);
      toast('Resumo do perfil copiado!');
    });
    back.querySelectorAll('[data-pf="settings"]').forEach((el) =>
      el.addEventListener('click', () => go(openSettings)));
    back.querySelector('[data-pf="edit-name"]')?.addEventListener('click', () => {
      (back.querySelector('.pf-name-view') as HTMLElement).hidden = true;
      const form = back.querySelector('.pf-name-edit') as HTMLFormElement;
      form.hidden = false;
      (form.querySelector('input') as HTMLInputElement).focus();
    });
    back.querySelector('.pf-name-edit')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = back.querySelector('[data-testid="profile-nick"]') as HTMLInputElement;
      const nick = sanitizeNickname(input.value);
      if (!nick) { toast('Apelido precisa de pelo menos 2 letras/números.'); return; }
      p.nickname = nick; saveProfile(p); toast('Apelido atualizado!'); render();
    });
    back.querySelector('[data-pf="edit-bio"]')?.addEventListener('click', () => {
      (back.querySelector('.pf-bio-view') as HTMLElement).hidden = true;
      (back.querySelector('[data-pf="edit-bio"]') as HTMLElement).hidden = true;
      (back.querySelector('.pf-bio-edit') as HTMLFormElement).hidden = false;
    });
    back.querySelector('[data-pf="cancel-bio"]')?.addEventListener('click', render);
    back.querySelector('.pf-bio-edit')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const bioInput = back.querySelector('[data-testid="profile-bio"]') as HTMLTextAreaElement;
      const tagsInput = back.querySelector('[data-testid="profile-tags"]') as HTMLInputElement;
      bio = bioInput.value.trim().slice(0, 120) || bio;
      tags = tagsInput.value.trim().slice(0, 60) || tags;
      store.set('bio', bio); store.set('tags', tags);
      toast('Assinatura e tags salvas!'); render();
    });
    back.querySelectorAll('[data-jacket]').forEach((el) =>
      el.addEventListener('click', () => {
        const i = Number((el as HTMLElement).dataset.jacket);
        p.jacket = i; saveProfile(p); scene.hero.setJacket(i);
        toast(`Avatar equipado: ${JACKETS[i].name}`); render();
      }));
    back.querySelectorAll('[data-profile-backpack]').forEach((el) =>
      el.addEventListener('click', () => {
        const bp = backpackById((el as HTMLElement).dataset.profileBackpack);
        downloadSkinPack(p, 'backpack', bp.id); p.backpack = bp.id; saveProfile(p); applyOutfit();
        toast(`${bp.icon} Mochila ${bp.name} equipada!`); render();
      }));
    back.querySelector('[data-testid="wardrobe-toggle"]')?.addEventListener('click', () => {
      p.mainOutfitEquipped = p.mainOutfitEquipped === false;
      saveProfile(p); applyOutfit();
      toast(p.mainOutfitEquipped ? '👕 Roupa principal equipada!' : '🧍 Roupa principal desequipada (base vestida)');
      render();
    });
    const flows: Array<[string, () => void]> = [
      ['profile-ranked', openRanked], ['profile-clan', openClan],
      ['profile-characters', openCharacters], ['profile-shop', openShop],
      ['profile-backpacks', openBackpackManager], ['profile-vault', openVault],
    ];
    for (const [testid, fn] of flows) {
      back.querySelectorAll(`[data-testid="${testid}"]`).forEach((el) =>
        el.addEventListener('click', () => go(fn)));
    }
    back.querySelector('[data-testid="logout-btn"]')?.addEventListener('click', () => {
      close(); profile = null; showLogin();
    });
  };
  render();
}


/* ---------- Configurações ---------- */
function slider(label: string, key: keyof Settings, min: number, max: number, unit: string, hint = ''): string {
  const v = settings[key] as number;
  return `<div class="slider-row">
    <div class="lab"><span>${label}</span><span class="val" data-val="${key}">${v}${unit}</span></div>
    <input type="range" min="${min}" max="${max}" step="1" value="${v}" data-setting="${key}" aria-label="${label}" />
    ${hint ? `<p>${hint}</p>` : ''}
  </div>`;
}


/* ---------- Personalizar HUD (arrastar botões da partida) ---------- */
function openHudEditor(): void {
  // Editor no formato do print do Erick (original): HUD 1 / HUD 2 no topo,
  // selecionar botão, Transparência %, Tamanho %, arrastar para onde quiser,
  // salvar/aplicar e resetar. Tudo salvo no aparelho, por preset.
  let preset: 1 | 2 = settings.hudPreset === 2 ? 2 : 1;
  let layout = sanitizeHudLayout(settings.hudLayouts?.[preset] ?? settings.hudLayout);
  let selected: HudButtonId = 'fire';
  const back = openModal(modalShell('Controles', 'Personalizar HUD', `
    <div class="hud-preset-tabs" role="tablist" aria-label="Escolher HUD">
      <button data-hud-preset="1" class="${preset === 1 ? 'on' : ''}">HUD 1</button>
      <button data-hud-preset="2" class="${preset === 2 ? 'on' : ''}">HUD 2</button>
    </div>
    <p style="margin:8px 0;font-size:12.5px;color:#cbd5e1;line-height:1.5">
      <b>Arraste</b> qualquer botão para onde quiser: atirar, gelo, granada, mapa,
      equipe, microfone, aviso de abate, vivos/abates e todos os outros.
      Toque num botão e ajuste <b>Transparência</b> e <b>Tamanho</b>. Salva por HUD.</p>
    <div class="hud-stage" data-testid="hud-stage">
      <span class="hud-stage-deco minimap-deco">🗺️<small>BERMUDA</small></span>
      <span class="hud-stage-deco team-deco">1 PLAYER1<br>2 PLAYER2<br>3 PLAYER3<br>4 PLAYER4</span>
      <span class="hud-stage-deco counter-deco">VIVOS 50 · ABATES 0</span>
      <span class="hud-stage-deco weapons-deco" data-testid="hud-weapons-deco" aria-hidden="true">
        <span class="weapon-selector-top"><b><i>20</i><small>/100</small></b><em class="weapon-selector-meta">AUTO<br>Rifle Tempestade</em><span class="weapon-selector-active">${weaponSilhouette('rifle')}</span><span class="weapon-selector-bar"><i style="width:67%"></i></span></span>
        <span class="weapon-selector-slot on">${weaponSilhouette('rifle')}<b>80</b><span class="weapon-selector-bar"><i style="width:67%"></i></span></span>
        <span class="weapon-selector-slot">${weaponSilhouette('mp5')}<b>64</b><span class="weapon-selector-bar"><i style="width:100%"></i></span></span>
        <span class="weapon-selector-slot">${weaponSilhouette('pistola')}<b>50</b><span class="weapon-selector-bar"><i style="width:100%"></i></span></span>
      </span>
      <span class="hud-stage-deco items-deco"><span>Item</span><span>Item</span><span>🔒 Item</span><span>Item</span></span>
      <span class="hud-stage-deco hp-deco">HP 200/200</span>
      <span class="hud-stage-cross">＋</span>
      ${HUD_BUTTONS.map((b) => `
        <button class="hud-stage-btn ${b.id === 'fire' ? 'fire' : ''} ${b.id === 'weapons' ? 'weapons-stage-btn' : ''}" data-hud-btn="${b.id}"
          aria-label="${b.label}" title="${b.label}">${b.id === 'weapons' ? '<span class="sr-only">Armas</span>' : `${b.icon}<small>${b.label}</small>`}</button>`).join('')}
    </div>
    <div class="hud-editor-panel">
      <b data-testid="hud-selected-label">🎯 Atirar</b>
      <label>Transparência <span data-hud-val="opacity">100%</span>
        <input type="range" min="30" max="100" step="1" value="100" data-hud-range="opacity" aria-label="Transparência do botão" /></label>
      <label>Tamanho <span data-hud-val="scale">100%</span>
        <input type="range" min="40" max="160" step="1" value="100" data-hud-range="scale" aria-label="Tamanho do botão" /></label>
    </div>`,
    `<button class="btn" data-testid="hud-reset">↺ Resetar</button>
     <button class="btn" data-testid="hud-back">Voltar</button>
     <button class="btn primary" data-testid="hud-save">Salvar e aplicar</button>`), 'hud-editor-modal');

  const stage = back.querySelector('[data-testid="hud-stage"]') as HTMLDivElement;
  const paint = (): void => {
    back.querySelectorAll('[data-hud-preset]').forEach((el) =>
      el.classList.toggle('on', Number((el as HTMLElement).dataset.hudPreset) === preset));
    for (const btn of HUD_BUTTONS) {
      const el = back.querySelector(`[data-hud-btn="${btn.id}"]`) as HTMLButtonElement;
      const b = layout[btn.id];
      el.style.left = `${btn.x + b.dx}%`;
      el.style.top = `${btn.y + b.dy}%`;
      el.style.transform = `translate(-50%,-50%) scale(${b.scale / 100})`;
      el.style.opacity = String(b.opacity / 100);
      el.classList.toggle('on', btn.id === selected);
    }
    const def = HUD_BUTTONS.find((b) => b.id === selected);
    const label = back.querySelector('[data-testid="hud-selected-label"]');
    if (label && def) label.textContent = `${def.icon} ${def.label}`;
    back.querySelectorAll('[data-hud-range]').forEach((el) => {
      const input = el as HTMLInputElement;
      const key = input.dataset.hudRange as 'scale' | 'opacity';
      input.value = String(layout[selected][key]);
      const val = back.querySelector(`[data-hud-val="${key}"]`);
      if (val) val.textContent = `${layout[selected][key]}%`;
    });
  };
  const persist = (): void => {
    settings.hudPreset = preset;
    settings.hudLayouts = {
      1: sanitizeHudLayout(preset === 1 ? layout : settings.hudLayouts?.[1]),
      2: sanitizeHudLayout(preset === 2 ? layout : settings.hudLayouts?.[2]),
    };
    settings.hudLayout = sanitizeHudLayout(layout);
    saveSettings(settings);
    applyHudLayout(); // se estiver em partida (pausa), já muda atrás do menu
  };
  back.querySelectorAll('[data-hud-preset]').forEach((el) =>
    el.addEventListener('click', () => {
      persist();
      preset = Number((el as HTMLElement).dataset.hudPreset) === 2 ? 2 : 1;
      layout = sanitizeHudLayout(settings.hudLayouts[preset]);
      persist();
      paint();
      toast(`HUD ${preset} aplicado — arraste os botões do seu jeito.`);
    }));
  back.querySelectorAll('[data-hud-btn]').forEach((el) => {
    const btnEl = el as HTMLButtonElement;
    const id = btnEl.dataset.hudBtn as HudButtonId;
    const def = HUD_BUTTONS.find((b) => b.id === id);
    if (!def) return;
    let dragId: number | null = null;
    btnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      selected = id;
      dragId = e.pointerId;
      try { btnEl.setPointerCapture(e.pointerId); } catch { /* WebView antiga */ }
      paint();
    });
    btnEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== dragId) return;
      const r = stage.getBoundingClientRect();
      const xPct = ((e.clientX - r.left) / r.width) * 100;
      const yPct = ((e.clientY - r.top) / r.height) * 100;
      layout[id].dx = Math.max(-45, Math.min(45, Math.round(xPct - def.x)));
      layout[id].dy = Math.max(-45, Math.min(45, Math.round(yPct - def.y)));
      paint();
    });
    const end = (e: PointerEvent): void => { if (e.pointerId === dragId) { dragId = null; persist(); } };
    btnEl.addEventListener('pointerup', end);
    btnEl.addEventListener('pointercancel', end);
  });
  back.querySelectorAll('[data-hud-range]').forEach((el) =>
    el.addEventListener('input', () => {
      const input = el as HTMLInputElement;
      const key = input.dataset.hudRange as 'scale' | 'opacity';
      layout[selected][key] = Number(input.value);
      persist();
      paint();
    }));
  back.addEventListener('pointerdown', (e) => {
    if (e.target === back && settingsReturnToPause && currentMatch) {
      settingsReturnToPause = false;
      setTimeout(openPause, 0);
    }
  });
  // v53: o X do editor também volta pra pausa (antes ficava pausado sem menu)
  back.querySelectorAll('[data-close]').forEach((el) =>
    el.addEventListener('click', () => {
      if (settingsReturnToPause && currentMatch) {
        settingsReturnToPause = false;
        openPause();
      }
    }));
  back.querySelector('[data-testid="hud-reset"]')?.addEventListener('click', () => {
    layout = defaultHudLayout();
    persist();
    paint();
    toast(`HUD ${preset} resetado para o padrão.`);
  });
  back.querySelector('[data-testid="hud-back"]')?.addEventListener('click', () => {
    persist();
    audio.click();
    openSettings();
  });
  back.querySelector('[data-testid="hud-save"]')?.addEventListener('click', () => {
    persist();
    audio.click();
    toast(`🎛️ HUD ${preset} salvo e aplicado!`);
    openSettings();
  });
  paint();
}

/** Gerenciador de mochilas realistas: baixar/ativar ou apagar p/ jogo leve. */
function openBackpackManager(): void {
  if (!profile) return;
  const p = backpackLists();
  const rows = skinPackCatalog().map((i) => {
    const bp = backpackById(i.id);
    const downloaded = isSkinDownloaded(p, 'backpack', i.id);
    const owned = p.unlockedBackpacks.includes(i.id);
    return `<div class="shop-row">
      <span class="shop-icon">${i.icon}</span>
      <div class="shop-info"><b>${esc(bp.name)}</b> <small>· Nível ${bp.level}</small>
      <small>${esc(bp.desc)}${i.id === 'padrao' ? ' · sempre no jogo' : ` · ~${i.sizeKb} KB${owned ? '' : ' · desbloqueie na Loja'}${downloaded ? ' · baixada ✓' : ' · apagada (jogo leve)'}`}</small></div>
      ${i.id === 'padrao'
        ? '<span class="shop-owned">Padrão</span>'
        : downloaded
          ? `<button class="btn" data-backpack-delete="${i.id}">🗑️ Apagar</button>`
          : `<button class="btn btn-primary" data-backpack-download="${i.id}">⬇️ Baixar</button>`}
    </div>`;
  }).join('');
  openModal(modalShell('Ilha Bermuda', '🎒 Mochilas Realistas', `
    <p class="muted">Só mochilas de verdade: nível 1 pequena, nível 2 média e nível 3 grande,
    com alças, bolso e fecho. Baixadas: <b>~${downloadedSkinKb(p)} KB</b> de ~${totalSkinKb()} KB.
    Apagar volta para a mochila nível 1 sem perder o desbloqueio.
    Sendo honesto: sem servidor de pacotes, as peças 3D leves já vêm no APK;
    baixar ativa o pacote local e apagar desativa no aparelho.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn btn-primary" data-testid="backpacks-download-all">⬇️ Baixar todas</button>
      <button class="btn" data-testid="backpacks-delete-all">🗑️ Apagar extras (jogo leve)</button>
    </div>
    <h3 style="margin:14px 0 4px;font-size:14px;letter-spacing:.08em">🎒 MOCHILAS NÍVEL 1 / 2 / 3</h3>${rows}`), 'backpacks-manager');
  app.querySelectorAll('[data-backpack-delete]').forEach((b) => b.addEventListener('click', () => {
    const id = (b as HTMLElement).dataset.backpackDelete!;
    if (deleteSkinPack(p, 'backpack', id) && p.backpack === id) p.backpack = 'padrao';
    saveProfile(p); applyOutfit(); openBackpackManager();
  }));
  app.querySelectorAll('[data-backpack-download]').forEach((b) => b.addEventListener('click', () => {
    downloadSkinPack(p, 'backpack', (b as HTMLElement).dataset.backpackDownload!);
    saveProfile(p); applyOutfit(); openBackpackManager();
  }));
  app.querySelector('[data-testid="backpacks-download-all"]')?.addEventListener('click', () => {
    for (const i of skinPackCatalog()) downloadSkinPack(p, 'backpack', i.id);
    saveProfile(p); applyOutfit(); openBackpackManager();
    toast('⬇️ Mochilas baixadas/ativadas!');
  });
  app.querySelector('[data-testid="backpacks-delete-all"]')?.addEventListener('click', () => {
    for (const i of skinPackCatalog()) {
      if (deleteSkinPack(p, 'backpack', i.id) && p.backpack === i.id) p.backpack = 'padrao';
    }
    saveProfile(p); applyOutfit(); openBackpackManager();
    toast('🗑️ Mochilas extras apagadas — nível 1 no padrão.');
  });
}

function openSettings(): void {
  const s = settings;
  const qualityLabel: Record<Settings['quality'], string> = {
    auto: 'Automático', baixo: 'Baixo (Máx. FPS)', medio: 'Médio', alto: 'Alto', ultra: 'Ultra',
  };
  const seg = (key: string, options: Array<[string, string]>): string =>
    `<div class="seg cfg-seg" data-seg="${key}">${options.map(([v, label]) =>
      `<button data-value="${v}" class="${String(s[key as keyof Settings]) === v ? 'on' : ''}">${label}</button>`).join('')}</div>`;
  const segRow = (label: string, key: string, options: Array<[string, string]>): string =>
    `<div class="cfg-box"><span class="cfg-lab">${label}</span>${seg(key, options)}</div>`;
  const hudToggle = (key: 'hudShowHealth' | 'hudShowMatchCounter' | 'hudShowControls', icon: string, label: string): string =>
    `<button class="cfg-hud-toggle ${s[key] ? 'on' : ''}" data-testid="toggle-${key}" data-hud-toggle="${key}">
       <span>${icon} ${label}</span><b>${s[key] ? 'Ativo' : 'Oculto'}</b></button>`;
  const account = profile ? `
    <section class="cfg-section cfg-account">
      <span class="cfg-title">Conta Local e ID do Personagem</span>
      <div class="cfg-account-row">
        <b>${esc(profile.nickname)}</b>
        <button class="cfg-id" data-testid="settings-copy-id">ID: ${esc(profile.playerId)} ⧉</button>
        <span class="cfg-guest">Convidado Local</span>
        <span class="cfg-guest alt">Nv. ${profile.level}</span>
      </div>
      <p>Seu ID (${esc(profile.playerId)}), nível, moedas e trajes ficam salvos neste aparelho.</p>
      <div class="cfg-account-actions">
        <button class="btn" data-testid="settings-profile-btn">👤 Abrir perfil</button>
        <button class="btn" data-testid="settings-logout-btn">Sair da conta</button>
      </div>
    </section>` : `
    <section class="cfg-section cfg-account">
      <span class="cfg-title">Conta Local e ID do Personagem</span>
      <p>Entre como convidado para ver seu ID, nível, moedas e trajes salvos neste aparelho.</p>
    </section>`;
  const back = openModal(`
  <div class="modal cfg-modal" role="dialog" aria-modal="true" aria-label="Configurações Gráficas, Conta, HUD e Controles">
    <header class="cfg-head">
      <div><small>Estilo 2019 · roda em qualquer celular · aparelho ${scene.deviceProfile} · qualidade ${qualityLabel[s.quality]}</small>
      <h2>Configurações, HUD e Conta</h2></div>
      <button class="cfg-close" data-close aria-label="Fechar Configurações">Fechar [Esc]</button>
    </header>
    <div class="body cfg-body">
      ${account}

      <section class="cfg-section" data-testid="settings-hud-section">
        <div class="cfg-sec-head"><span class="cfg-title">▦ HUD Personalizado (Interface da Partida)</span>
        <small>Vida, Contador Vivos/Abates e Controles</small></div>
        <div class="cfg-grid2">
          ${segRow('Tamanho dos Elementos do HUD', 'hudScale',
            [['compact', 'Compacto'], ['standard', 'Padrão'], ['large', 'Grande']])}
          <div class="cfg-box">
            <div class="lab"><span>Transparência / Opacidade do HUD</span>
            <span class="val" data-val="hudOpacity">${s.hudOpacity}%</span></div>
            <input type="range" min="50" max="100" step="5" value="${s.hudOpacity}"
              data-setting="hudOpacity" aria-label="Opacidade do HUD" />
          </div>
        </div>
        <div class="cfg-grid3">
          ${hudToggle('hudShowHealth', '❤️', 'Ícone de Vida (200 HP)')}
          ${hudToggle('hudShowMatchCounter', '💀', 'Vivos &amp; Abates')}
          ${hudToggle('hudShowControls', '🕹️', 'Botões de Controle')}
        </div>
        <div class="cfg-preview" data-testid="settings-hud-preview" style="opacity:${s.hudOpacity / 100}">
          <div class="cfg-preview-top">
            <span class="cfg-chip">MINIMAPA · BERMUDA</span>
            ${s.hudShowMatchCounter ? '<span class="cfg-chip">VIVOS: <b>12</b> | ABATES: <b class="red">3</b></span>' : ''}
          </div>
          <div class="cfg-preview-bottom">
            ${s.hudShowHealth
              ? '<span class="cfg-chip">❤️ <i class="cfg-hp"><u></u></i> 200/200 HP</span>'
              : '<span class="cfg-chip dim">Barra de Vida Oculta</span>'}
            ${s.hudShowControls ? `<span class="cfg-chip">CONTROLES &amp; ARMAS (${s.hudScale.toUpperCase()})</span>` : ''}
          </div>
        </div>
        <button class="btn primary" data-testid="hud-editor-btn" style="width:100%">🎛️ Personalizar HUD — arrastar botões</button>
        <p class="cfg-note">HUD 1 e HUD 2: arraste atirar, gelo, granada, mapa, equipe, microfone, aviso de abate e todos os botões para onde quiser, com transparência e tamanho salvos.</p>
      </section>

      <section>
        <div class="cfg-sec-head"><span class="cfg-title">Predefinição de Qualidade</span>
        <small>Aplicação instantânea sem reiniciar o mapa</small></div>
        <div class="cfg-presets" data-seg="quality">
          ${([['baixo', 'Baixo', 'Máx. FPS'], ['medio', 'Médio', 'Equilibrado'],
             ['alto', 'Alto', 'Recomendado'], ['ultra', 'Ultra', 'Máx. Detalhe'],
             ['auto', 'Automático', 'Mira a meta de FPS']] as Array<[string, string, string]>)
            .map(([v, label, hint]) =>
              `<button data-value="${v}" class="${s.quality === v ? 'on' : ''}"><b>${label}</b><small>${hint}</small></button>`).join('')}
        </div>
      </section>

      <section>
        <span class="cfg-title">Qualidade Gráfica e Otimização</span>
        <div class="cfg-grid2" style="margin-top:8px">
          ${segRow('Meta de FPS', 'frameRate', [['30', '30 FPS'], ['60', '60 FPS'], ['90', '90 FPS'], ['120', '120 FPS']])}
          <div class="cfg-box"><span class="cfg-lab">Economia de bateria</span>
            <div class="cfg-toggle-row"><span>FPS alto com menos resolução/efeito</span>
            <button class="toggle ${s.batterySaver ? 'on' : ''}" data-toggle="batterySaver">${s.batterySaver ? 'Ligada' : 'Desligada'}</button></div>
          </div>
          <div class="cfg-box"><span class="cfg-lab">Exibir FPS na Tela</span>
            <div class="cfg-toggle-row"><span>Contador FPS · tela Hz · meta</span>
            <button class="toggle ${s.showFps ? 'on' : ''}" data-toggle="showFps" role="switch" aria-checked="${s.showFps}">${s.showFps ? 'Ligado' : 'Desligado'}</button></div>
          </div>
          <div class="cfg-box"><span class="cfg-lab">Sombras, Água, Vegetação e Distância</span>
            <p class="cfg-note">Vêm da predefinição acima: Alto/Ultra ligam sombras suaves, água realista e vegetação densa; Baixo/Médio cortam para o FPS subir. Automático reconhece aparelho fraco/médio/forte, ajusta resolução dinâmica, distância, vegetação e sombras sozinho mirando sua meta — 30 FPS estável no fraco, até 120 no forte.</p>
          </div>
        </div>
      </section>

      <section>
        <span class="cfg-title">Sensibilidade e Mira</span>
        <div class="cfg-grid2" style="margin-top:8px">
          <div class="cfg-box">
            ${slider('Sensibilidade geral (câmera livre)', 'sensitivity', 10, 300, '%',
              '10% gira bem devagar, 100% é o padrão e 300% gira bem rápido. Vale na hora, sem reiniciar.')}
            ${slider('Sensibilidade mira de ferro / red dot', 'sensitivityAds', 10, 300, '%')}
          </div>
          <div class="cfg-box">
            ${slider('Sensibilidade luneta 2x', 'sensitivityScope2', 10, 300, '%')}
            ${slider('Sensibilidade luneta 4x', 'sensitivityScope4', 10, 300, '%')}
            ${slider('Sensibilidade luneta 8x', 'sensitivityScope8', 10, 300, '%',
              'Cada mira tem seu ajuste, como no FF: luneta maior já gira mais fina sozinha.')}
          </div>
          <div class="cfg-box">
            ${slider('Assistência de mira (mira que gruda)', 'aimAssist', 0, 100, '%',
              'Quanto maior, mais a mira gruda no rival. 0% desliga.')}
          </div>
          <div class="cfg-box">
            <span class="cfg-lab">Controles</span>
            ${seg('joystickSide', [['left', 'Joystick esquerdo'], ['right', 'Joystick direito']])}
            <div style="height:8px"></div>
            ${slider('Tamanho do joystick', 'joystickSize', 80, 140, '%')}
          </div>
        </div>
      </section>

      <section>
        <span class="cfg-title">Áudio, Câmera e Tela</span>
        <div class="cfg-grid2" style="margin-top:8px">
          <div class="cfg-box">
            <div class="lab"><span>Volume Geral (efeitos)</span>
            <span class="val" data-val="volume">${s.muted ? 'SILENCIADO' : `${s.volume}%`}</span></div>
            <div class="cfg-volume">
              <input type="range" min="0" max="100" step="5" value="${s.volume}"
                data-setting="volume" aria-label="Volume Geral" />
              <button class="toggle ${s.muted ? 'on' : ''}" data-toggle="muted">${s.muted ? 'Mudo' : 'Som ativo'}</button>
            </div>
            ${slider('Música / ambiente', 'music', 0, 100, '%')}
          </div>
          <div class="cfg-box">
            <span class="cfg-lab">Idioma</span>
            <div class="cfg-toggle-row"><span>Português (Brasil)</span><b class="cfg-lang">PT-BR</b></div>
            <p class="cfg-note">O jogo é em português. Na partida: joystick move, arrastar gira a câmera/mira, botão de atirar arrasta pra cima pra subir capa e mirar dá zoom.</p>
          </div>
        </div>
      </section>
    </div>
    <footer class="cfg-foot">
      <button class="btn" data-testid="settings-reset">Restaurar Padrão</button>
      <button class="btn primary cfg-done" data-close>Concluir</button>
    </footer>
  </div>`, 'settings-modal');

  const apply = (): void => {
    saveSettings(settings);
    scene.applySettings(settings);
    audio.apply(settings);
    applyHudPrefs();
  };
  back.querySelector('[data-testid="hud-editor-btn"]')?.addEventListener('click', () => {
    audio.click();
    openHudEditor();
  });
  back.querySelector('[data-testid="settings-copy-id"]')?.addEventListener('click', () => {
    if (!profile) return;
    void navigator.clipboard?.writeText(profile.playerId).catch(() => undefined);
    toast(`ID ${profile.playerId} copiado!`);
  });
  back.querySelector('[data-testid="settings-profile-btn"]')?.addEventListener('click', () => {
    audio.click();
    closeModal();
    openProfile();
  });
  back.querySelector('[data-testid="settings-logout-btn"]')?.addEventListener('click', () => {
    audio.click();
    closeModal();
    profile = null;
    showLogin();
  });
  // fechar tocando fora não pode deixar a partida pausada sem menu
  back.addEventListener('pointerdown', (e) => {
    if (e.target === back && settingsReturnToPause && currentMatch) {
      settingsReturnToPause = false;
      setTimeout(openPause, 0);
    }
  });
  back.querySelectorAll('[data-setting]').forEach((el) =>
    el.addEventListener('input', () => {
      const input = el as HTMLInputElement;
      const key = input.dataset.setting as keyof Settings;
      (settings as unknown as Record<string, number>)[key] = Number(input.value);
      const val = back.querySelector(`[data-val="${key}"]`);
      if (val) val.textContent = `${input.value}%`;
      if (key === 'hudOpacity') {
        const preview = back.querySelector('[data-testid="settings-hud-preview"]') as HTMLElement | null;
        if (preview) preview.style.opacity = String(Number(input.value) / 100);
      }
      apply();
    }));
  back.querySelectorAll('[data-seg]').forEach((group) => {
    const key = (group as HTMLElement).dataset.seg as keyof Settings;
    group.querySelectorAll('button').forEach((btn) =>
      btn.addEventListener('click', () => {
        (settings as unknown as Record<string, unknown>)[key] =
          key === 'frameRate' ? Number(btn.dataset.value) : btn.dataset.value;
        group.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === btn));
        audio.click();
        apply();
        if (key === 'quality' || key === 'frameRate' || key === 'hudScale') {
          toast(`${key === 'quality' ? 'Qualidade' : key === 'frameRate' ? 'Taxa de quadros' : 'Tamanho do HUD'}: ${btn.textContent?.trim()}`);
          if (key === 'hudScale') openSettings();
        }
      }));
  });
  back.querySelectorAll('[data-hud-toggle]').forEach((el) =>
    el.addEventListener('click', () => {
      const key = (el as HTMLElement).dataset.hudToggle as
        'hudShowHealth' | 'hudShowMatchCounter' | 'hudShowControls';
      settings[key] = !settings[key];
      apply();
      audio.click();
      openSettings(); // prévia ao vivo igual à do repo
    }));
  back.querySelectorAll('[data-toggle]').forEach((el) =>
    el.addEventListener('click', () => {
      const key = (el as HTMLElement).dataset.toggle as 'muted' | 'showFps' | 'batterySaver';
      settings[key] = !settings[key];
      el.classList.toggle('on', settings[key]);
      el.textContent = key === 'muted'
        ? (settings.muted ? 'Mudo' : 'Som ativo')
        : settings[key]
          ? (key === 'batterySaver' ? 'Ligada' : 'Ligado')
          : (key === 'batterySaver' ? 'Desligada' : 'Desligado');
      if (key === 'muted') {
        const val = back.querySelector('[data-val="volume"]');
        if (val) val.textContent = settings.muted ? 'SILENCIADO' : `${settings.volume}%`;
      }
      apply();
      audio.click();
    }));
  back.querySelector('[data-testid="settings-reset"]')?.addEventListener('click', () => {
    settings = { ...DEFAULT_SETTINGS, frameRate: suggestedFrameRate(deviceProfile), hudLayout: defaultHudLayout(), hudPreset: 1, hudLayouts: { 1: defaultHudLayout(), 2: defaultHudLayout() } };
    apply();
    closeModal();
    openSettings();
    toast('Configurações restauradas.');
  });
  // fechar atualiza o lobby (FPS etc.) se estiver nele
  back.querySelectorAll('[data-close]').forEach((el) =>
    el.addEventListener('click', () => {
      if (settingsReturnToPause && currentMatch) {
        settingsReturnToPause = false;
        openPause();
      } else if (profile && scene.mode === 'lobby') showLobby();
    }));
}

/** Aplica tamanho/visibilidade do HUD salvos nas configurações à partida. */
function applyHudPrefs(root: ParentNode = app): void {
  const hud = root.querySelector('[data-testid="match-hud"]') as HTMLElement | null;
  if (!hud) return;
  hud.style.setProperty('--hud-opacity', String(settings.hudOpacity / 100));
  hud.dataset.hudScale = settings.hudScale;
  const vitals = hud.querySelector('.vitals') as HTMLElement | null;
  if (vitals) vitals.style.display = settings.hudShowHealth ? '' : 'none';
  for (const id of ['alive-chip', 'kills-chip']) {
    const el = hud.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    if (el) el.style.display = settings.hudShowMatchCounter ? '' : 'none';
  }
  for (const sel of ['.weapon-stack', '.weapon-bar', '.hud-actions']) {
    hud.querySelectorAll(sel).forEach((el) => {
      (el as HTMLElement).style.display = settings.hudShowControls ? '' : 'none';
    });
  }
}

/* ---------- Loja / Missões / Correio / Amigos / Eventos / Cofre / Modo ---------- */
function itemPreview(css: string, icon: string): string {
  return `<span style="width:52px;height:52px;flex:0 0 auto;border-radius:14px;display:grid;place-items:center;font-size:26px;background:${css};border:1px solid rgba(255,255,255,.25)">${icon}</span>`;
}

function openShop(): void {
  if (!profile) return;
  const p = backpackLists();
  ensureEventPeriods(p.events);
  const back = openModal(modalShell('Loja da Ilha', 'Loja', `
    <p style="margin:0 0 12px;font-size:13px;color:#cbd5e1">Saldo: 🪙 <b>${fmt(p.coins)}</b> · 💎 <b>${fmt(p.gems)}</b>
    — moedas e gemas são só do jogo, sem dinheiro real. <b>Sem skins: só equipamento realista.</b></p>
    <div class="list-row"><div><b>🪖 Capacete Nível 1 / 2 / 3</b>
      <p>Não vende aqui: é loot da partida, encaixado na cabeça feminina/masculina.
      Reduz o dano de headshot em 25% / 40% / 55%. Pegue um melhor e o antigo cai no chão.</p></div><span>🎁</span></div>
    <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">🎒 MOCHILAS REALISTAS</h3>
    ${BACKPACKS.map((bp) => {
      const owned = p.unlockedBackpacks.includes(bp.id);
      const equipped = p.backpack === bp.id;
      return `<div class="list-row"><div style="display:flex;gap:12px;align-items:center;min-width:0">
        ${itemPreview(bp.css, bp.icon)}
        <div><b>${bp.icon} ${esc(bp.name)}</b> <small>· Nível ${bp.level}</small><p>${esc(bp.desc)}</p></div></div>
        <button class="btn ${equipped ? '' : 'primary'}" data-shop-backpack="${bp.id}" ${equipped ? 'disabled' : ''}>
        ${equipped ? 'Em uso ✓' : owned ? 'Usar' : cosmeticPrice(bp)}</button></div>`;
    }).join('')}
    <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">🧍 PERSONAGENS E PACOTES</h3>
    ${CHARACTERS.filter((c) => c.priceCoins > 0).map((c) => `
    <div class="list-row"><div><b>${c.icon} ${esc(c.name)} · ${esc(c.title)}</b>
      <p>${esc(c.abilityName)} — ${esc(c.abilityDesc)}</p></div>
      <button class="btn ${p.unlockedCharacters.includes(c.id) ? '' : 'primary'}" data-shop-character="${c.id}">
      ${p.unlockedCharacters.includes(c.id) ? 'Desbloqueado ✓' : `${fmt(c.priceCoins)} 🪙`}</button></div>`).join('')}
    <div class="list-row"><div><b>💎 Pacote de gemas</b><p>Troque 500 moedas por 100 gemas</p></div>
      <button class="btn primary" data-testid="buy-gems">500 🪙</button></div>
    <div class="list-row"><div><b>🪙 Pacote de moedas</b><p>Troque 50 gemas por 600 moedas</p></div>
      <button class="btn primary" data-testid="buy-coins">50 💎</button></div>`,
    `<button class="btn primary" data-close>Voltar</button>`), 'shop-modal');
  const rerender = (msg: string): void => { saveProfile(p); closeModal(); showLobby(); toast(msg); };
  const reopen = (msg: string): void => { saveProfile(p); closeModal(); openShop(); toast(msg); };
  const pay = (item: { priceCoins: number; priceGems: number }): boolean => {
    if (item.priceGems > 0) {
      if (p.gems < item.priceGems) { toast('Gemas insuficientes — eventos e login diário pagam gemas! 🎉'); return false; }
      p.gems -= item.priceGems;
    } else if (item.priceCoins > 0) {
      if (p.coins < item.priceCoins) { toast('Moedas insuficientes — faça missões e eventos! 🎟️'); return false; }
      p.coins -= item.priceCoins;
    }
    return true;
  };
  back.querySelectorAll('[data-shop-backpack]').forEach((el) =>
    el.addEventListener('click', () => {
      const bp = backpackById((el as HTMLElement).dataset.shopBackpack);
      if (!p.unlockedBackpacks.includes(bp.id)) {
        if (!pay(bp)) return;
        p.unlockedBackpacks.push(bp.id);
      }
      downloadSkinPack(p, 'backpack', bp.id);
      p.backpack = bp.id;
      applyOutfit();
      reopen(`${bp.icon} ${bp.name} nas costas!`);
    }));
  back.querySelectorAll('[data-shop-character]').forEach((el) =>
    el.addEventListener('click', () => {
      const def = characterById((el as HTMLElement).dataset.shopCharacter);
      if (p.unlockedCharacters.includes(def.id)) { closeModal(); openCharacters(); return; }
      if (p.coins < def.priceCoins) { toast('Moedas insuficientes — faça missões do Passe! 🎟️'); return; }
      p.coins -= def.priceCoins;
      p.unlockedCharacters.push(def.id);
      p.character = def.id;
      scene.hero.setCharacter(def.id);
      applyOutfit();
      rerender(`${def.icon} ${def.name} desbloqueado e equipado!`);
    }));
  back.querySelector('[data-testid="buy-gems"]')?.addEventListener('click', () => {
    if (p.coins < 500) { toast('Moedas insuficientes.'); return; }
    p.coins -= 500; p.gems += 100; reopen('+100 💎 gemas!');
  });
  back.querySelector('[data-testid="buy-coins"]')?.addEventListener('click', () => {
    if (p.gems < 50) { toast('Gemas insuficientes.'); return; }
    p.gems -= 50; p.coins += 600; reopen('+600 🪙 moedas!');
  });
}

function openCharacters(): void {
  if (!profile) return;
  const p = profile;
  const back = openModal(modalShell('Personagens', 'Escolha seu sobrevivente', `
    <p style="margin:0 0 10px;font-size:13px;color:#cbd5e1">Só os dois primeiros personagens por enquanto: Aurora (feminina) e Atlas (masculino), corpo-base para trocar a roupa. Mais personagens vêm depois.</p>
    <div class="list-row"><div><b>👕 Guarda-roupa</b>
      <p>${p.mainOutfitEquipped !== false ? 'Roupa principal equipada' : 'Só a base apropriada vestida'} — desequipar nunca deixa pelado.</p></div>
      <button class="btn primary" data-testid="wardrobe-toggle">${p.mainOutfitEquipped !== false ? 'Desequipar' : 'Equipar'}</button></div>
    <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">🎨 CORES GRÁTIS — PARA NÃO FICAR TODO MUNDO IGUAL</h3>
    ${WARDROBE_CATEGORIES.map((cat) => `
      <div class="list-row"><div style="flex:1;min-width:0"><b>${cat.icon} ${cat.name}</b>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
        ${WARDROBE_COLORS[cat.id].map((c) => `
          <button class="btn ${sanitizeWardrobe(p.wardrobe)[cat.id] === c.id ? 'primary' : ''}"
            data-wardrobe-cat="${cat.id}" data-wardrobe-color="${c.id}"
            title="${esc(c.name)}" style="min-width:44px">
            <span style="display:inline-block;width:16px;height:16px;border-radius:50%;background:${c.css};border:2px solid #fff3;vertical-align:-3px"></span>
            ${esc(c.name)}${sanitizeWardrobe(p.wardrobe)[cat.id] === c.id ? ' ✓' : ''}</button>`).join('')}
        </div></div></div>`).join('')}
    <div class="list-row"><div style="flex:1;min-width:0"><b>💇 Estilo de cabelo</b>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
      ${HAIR_STYLES.map((h) => `
        <button class="btn ${sanitizeWardrobe(p.wardrobe).hairStyle === h.id ? 'primary' : ''}"
          data-wardrobe-hair="${h.id}">${h.icon} ${esc(h.name)}${sanitizeWardrobe(p.wardrobe).hairStyle === h.id ? ' ✓' : ''}</button>`).join('')}
      </div></div></div>
    <div class="list-row"><div style="flex:1;min-width:0"><b>👖 Parte de baixo</b>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
      ${BOTTOM_STYLES.map((b) => `
        <button class="btn ${sanitizeWardrobe(p.wardrobe).bottom === b.id ? 'primary' : ''}"
          data-wardrobe-bottom="${b.id}">${b.icon} ${esc(b.name)}${sanitizeWardrobe(p.wardrobe).bottom === b.id ? ' ✓' : ''}</button>`).join('')}
      </div></div></div>
    <div class="list-row"><div style="flex:1;min-width:0"><b>🧢 Chapéu grátis</b>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
      ${HAT_STYLES.map((h) => `
        <button class="btn ${sanitizeWardrobe(p.wardrobe).hat === h.id ? 'primary' : ''}"
          data-wardrobe-hat="${h.id}">${h.icon} ${esc(h.name)}${sanitizeWardrobe(p.wardrobe).hat === h.id ? ' ✓' : ''}</button>`).join('')}
      </div></div></div>
    ${CHARACTERS.map((c) => {
      const owned = p.unlockedCharacters.includes(c.id);
      const active = p.character === c.id;
      return `<div class="list-row">
        <div style="display:flex;gap:12px;align-items:center">
          <span style="width:52px;height:52px;border-radius:14px;display:grid;place-items:center;font-size:27px;background:linear-gradient(145deg, ${c.css}, #111827)">${c.icon}</span>
          <div><b>${esc(c.name)} · ${esc(c.title)}</b>
          <p>⚡ ${esc(c.abilityName)} — ${esc(c.abilityDesc)}</p></div>
        </div>
        <button class="btn ${active ? '' : 'primary'}" data-character="${c.id}" ${active ? 'disabled' : ''}>
          ${active ? 'Em uso ✓' : owned ? 'Usar' : `Desbloquear · ${fmt(c.priceCoins)} 🪙`}</button>
      </div>`;
    }).join('')}`,
    `<button class="btn primary" data-close>Voltar</button>`), 'characters-modal');
  back.querySelector('[data-testid="wardrobe-toggle"]')?.addEventListener('click', () => {
    p.mainOutfitEquipped = p.mainOutfitEquipped === false;
    saveProfile(p); applyOutfit(); closeModal(); openCharacters();
    toast(p.mainOutfitEquipped ? '👕 Roupa principal equipada!' : '🧍 Base vestida');
  });
  back.querySelectorAll('[data-wardrobe-cat]').forEach((el) => el.addEventListener('click', () => {
    const cat = (el as HTMLElement).dataset.wardrobeCat as keyof typeof p.wardrobe;
    p.wardrobe = sanitizeWardrobe(p.wardrobe);
    (p.wardrobe as unknown as Record<string, string>)[cat] =
      (el as HTMLElement).dataset.wardrobeColor ?? '';
    saveProfile(p); applyOutfit(); closeModal(); openCharacters();
    toast('🎨 Cor equipada — grátis!');
  }));
  back.querySelectorAll('[data-wardrobe-hair]').forEach((el) => el.addEventListener('click', () => {
    p.wardrobe = sanitizeWardrobe(p.wardrobe);
    p.wardrobe.hairStyle = (el as HTMLElement).dataset.wardrobeHair ?? 'preso';
    saveProfile(p); applyOutfit(); closeModal(); openCharacters();
    toast('💇 Cabelo trocado — grátis!');
  }));
  back.querySelectorAll('[data-wardrobe-bottom]').forEach((el) => el.addEventListener('click', () => {
    p.wardrobe = sanitizeWardrobe(p.wardrobe);
    p.wardrobe.bottom = (el as HTMLElement).dataset.wardrobeBottom ?? 'shorts';
    saveProfile(p); applyOutfit(); closeModal(); openCharacters();
    toast(p.wardrobe.bottom === 'calca' ? '👖 Calça longa equipada — grátis!' : '🩳 Bermuda equipada — grátis!');
  }));
  back.querySelectorAll('[data-wardrobe-hat]').forEach((el) => el.addEventListener('click', () => {
    p.wardrobe = sanitizeWardrobe(p.wardrobe);
    p.wardrobe.hat = (el as HTMLElement).dataset.wardrobeHat ?? 'nenhum';
    saveProfile(p); applyOutfit(); closeModal(); openCharacters();
    toast(p.wardrobe.hat === 'nenhum' ? '🧢 Sem chapéu' : '🧢 Chapéu equipado — grátis!');
  }));
  back.querySelectorAll('[data-character]').forEach((el) =>
    el.addEventListener('click', () => {
      const def = characterById((el as HTMLElement).dataset.character);
      if (!p.unlockedCharacters.includes(def.id)) {
        if (p.coins < def.priceCoins) {
          toast(`Moedas insuficientes para ${def.name} — faça missões do Passe! 🎟️`);
          return;
        }
        p.coins -= def.priceCoins;
        p.unlockedCharacters.push(def.id);
        toast(`${def.icon} ${def.name} desbloqueado!`);
      }
      p.character = def.id;
      saveProfile(p);
      scene.hero.setCharacter(def.id);
      applyOutfit();
      closeModal();
      showLobby();
      toast(`Personagem: ${def.name} — ${def.abilityName}`);
    }));
}

function openMissions(): void {
  if (!profile) return;
  const p = profile;
  ensurePassPeriods(p.pass);
  saveProfile(p);
  const level = passLevel(p.pass.passXp);
  const levelProgress = Math.min(100, ((p.pass.passXp % PASS_LEVEL_XP) / PASS_LEVEL_XP) * 100);
  const missionRow = (m: (typeof MISSIONS)[number]): string => {
    const progress = Math.min(m.goal, p.pass.missionProgress[m.id] ?? 0);
    const done = progress >= m.goal;
    const claimed = p.pass.claimedPassMissions.includes(missionClaimId(m, p.pass));
    const reward = [
      m.rewardCoins ? `${fmt(m.rewardCoins)} 🪙` : '',
      m.rewardGems ? `${m.rewardGems} 💎` : '',
      `+${m.passXp} XP do passe`,
    ].filter(Boolean).join(' · ');
    return `<div class="list-row"><div style="flex:1;min-width:0">
      <b>${m.icon} ${esc(m.title)}</b>
      <p>${fmt(progress)}/${fmt(m.goal)} · recompensa: ${reward}</p>
      <div class="xp-track" style="width:100%;height:7px;margin-top:5px"><div class="xp-fill" style="width:${(progress / m.goal) * 100}%"></div></div>
      </div>
      <button class="btn ${done && !claimed ? 'primary' : ''}" data-pass-mission="${m.id}" ${done && !claimed ? '' : 'disabled'}>
      ${claimed ? 'Resgatado ✓' : done ? 'Resgatar' : 'Em andamento'}</button></div>`;
  };
  const back = openModal(modalShell('Passe da Ilha', `Passe · Nível ${level}`, `
    <div class="card" style="margin-bottom:12px">
      <h3>🎟️ Progresso do passe</h3>
      <div class="xp-track" style="width:100%;height:11px"><div class="xp-fill" style="width:${levelProgress}%"></div></div>
      <p style="margin:7px 0 0;font-size:12.5px;color:#cbd5e1">
        ${fmt(p.pass.passXp)} XP do passe · nível ${level} de ${PASS_REWARDS.length}
        ${level < PASS_REWARDS.length ? `· faltam ${PASS_LEVEL_XP - (p.pass.passXp % PASS_LEVEL_XP)} XP para o nível ${level + 1}` : '· passe completo! 🏆'}
        Jogar partidas e resgatar missões sobe o passe.</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
        ${PASS_REWARDS.map((r, i) => {
          const lv = i + 1;
          const unlocked = level >= lv;
          const claimed = p.pass.claimedPassLevels.includes(lv);
          return `<button class="btn ${unlocked && !claimed ? 'primary' : ''}" data-pass-level="${lv}"
            ${unlocked && !claimed ? '' : 'disabled'} title="Nível ${lv}">
            Nv.${lv} ${claimed ? '✓' : `${r.coins ? `${fmt(r.coins)}🪙` : ''}${r.gems ? ` ${r.gems}💎` : ''}`}</button>`;
        }).join('')}
      </div>
    </div>
    <h3 style="margin:4px 0 2px;font-size:14px;letter-spacing:.08em">📅 MISSÕES DIÁRIAS</h3>
    ${MISSIONS.filter((m) => m.period === 'daily').map(missionRow).join('')}
    <h3 style="margin:14px 0 2px;font-size:14px;letter-spacing:.08em">🗓️ MISSÕES SEMANAIS</h3>
    ${MISSIONS.filter((m) => m.period === 'weekly').map(missionRow).join('')}`,
    `<button class="btn primary" data-close>Voltar</button>`), 'missions-modal');
  back.querySelectorAll('[data-pass-mission]').forEach((el) =>
    el.addEventListener('click', () => {
      const m = MISSIONS.find((x) => x.id === (el as HTMLElement).dataset.passMission);
      if (!m) return;
      const claimId = missionClaimId(m, p.pass);
      if (p.pass.claimedPassMissions.includes(claimId)) return;
      if ((p.pass.missionProgress[m.id] ?? 0) < m.goal) return;
      p.pass.claimedPassMissions.push(claimId);
      p.coins += m.rewardCoins;
      p.gems += m.rewardGems;
      p.pass.passXp += m.passXp;
      saveProfile(p);
      closeModal();
      showLobby();
      toast(`Missão resgatada: +${fmt(m.rewardCoins)} 🪙${m.rewardGems ? ` +${m.rewardGems} 💎` : ''} +${m.passXp} XP do passe!`);
    }));
  back.querySelectorAll('[data-pass-level]').forEach((el) =>
    el.addEventListener('click', () => {
      const lv = Number((el as HTMLElement).dataset.passLevel);
      const reward = PASS_REWARDS[lv - 1];
      if (!reward || passLevel(p.pass.passXp) < lv || p.pass.claimedPassLevels.includes(lv)) return;
      p.pass.claimedPassLevels.push(lv);
      p.coins += reward.coins;
      p.gems += reward.gems;
      saveProfile(p);
      closeModal();
      showLobby();
      toast(`Passe nível ${lv}: +${fmt(reward.coins)} 🪙${reward.gems ? ` +${reward.gems} 💎` : ''}! 🎟️`);
    }));
}

function openMail(): void {
  if (!profile) return;
  const p = profile;
  const back = openModal(modalShell('Correio', 'Correio', `
    <div class="list-row"><div><b>🎁 Pacote de Boas-Vindas</b>
      <p>Da Erick Studios para você: 300 🪙 + 50 💎 para começar bem na ilha.</p></div>
      <button class="btn ${p.claimedMail ? '' : 'primary'}" data-testid="claim-mail" ${p.claimedMail ? 'disabled' : ''}>
      ${p.claimedMail ? 'Resgatado ✓' : 'Resgatar'}</button></div>
    <div class="list-row"><div><b>📢 Parte 8 no ar: ONLINE COM AMIGOS! 🌐</b>
      <p>Toque em 🌐 no lobby, crie uma sala e mande o código de 6 letras para um amigo com o mesmo APK. Battle Royale na Ilha Bermuda (esquadrão de amigos + bots até 50, caindo de Mini Uzi), Contra Squad (humanos nos dois times + bots) e Zumbi Cooperativo (todo mundo junto + bots) jogáveis online de verdade, direto entre os celulares, sem conta e sem servidor pago. Precisa de internet nos aparelhos e o anfitrião precisa ficar na partida.</p></div></div>
    <div class="list-row"><div><b>📢 Parte 7: Noite dos Infectados 🧟</b>
      <p>Modo zumbi cooperativo offline: você + 3 aliados defendendo o Porto Tempestade à noite por 10 ondas (e modo infinito depois!). Barricadas reparáveis, estações de compra com pontos, Caixa Surpresa, resgate de aliados caídos e o Chefão do Cais 👹 nas ondas 5 e 10. Escolha Fácil, Normal ou Pesadelo no card do modo — Ranqueada não vale aqui. Sobreviva até a extração! 🚁</p></div></div>
    <div class="list-row"><div><b>📢 Parte 6</b>
      <p>Ranqueada 🏆 com ligas de Bronze a Lenda da Ilha e temporada de 30 dias; clã local 🛡️ com missões semanais; e Aurora/Atlas, os dois primeiros personagens com guarda-roupa.</p></div></div>`,
    `<button class="btn primary" data-close>Voltar</button>`), 'mail-modal');
  back.querySelector('[data-testid="claim-mail"]')?.addEventListener('click', () => {
    if (p.claimedMail) return;
    p.claimedMail = true; p.coins += 300; p.gems += 50;
    saveProfile(p); closeModal(); showLobby();
    toast('Recompensa resgatada: +300 🪙 +50 💎');
  });
}

function openFriends(): void {
  if (!profile) return;
  const p = profile;
  const back = openModal(modalShell('Social', 'Amigos', `
    <div class="nick-row">
      <input data-testid="friend-input" maxlength="16" placeholder="Apelido do amigo" autocomplete="off" />
      <button class="btn primary" data-testid="friend-add">Adicionar</button>
    </div>
    <div data-testid="friend-list">
    ${p.friends.length === 0
      ? '<p style="color:#94a3b8;font-size:13px">Nenhum amigo ainda. Adicione pelo apelido — a lista fica salva neste aparelho.</p>'
      : p.friends.map((f) => `<div class="list-row"><div><b>👤 ${esc(f)}</b><p>Para jogar junto: 🌐 Online no lobby → crie a sala e mande o código</p></div>
          <button class="btn" data-remove-friend="${esc(f)}">Remover</button></div>`).join('')}
    </div>`,
    `<button class="btn primary" data-close>Voltar</button>`), 'friends-modal');
  back.querySelector('[data-testid="friend-add"]')?.addEventListener('click', () => {
    const input = back.querySelector('[data-testid="friend-input"]') as HTMLInputElement;
    const name = sanitizeNickname(input.value);
    if (!name) { toast('Digite um apelido válido.'); return; }
    if (p.friends.includes(name)) { toast('Esse amigo já está na lista.'); return; }
    p.friends.push(name);
    saveProfile(p); closeModal(); openFriends();
    toast(`${name} adicionado aos amigos!`);
  });
  back.querySelectorAll('[data-remove-friend]').forEach((el) =>
    el.addEventListener('click', () => {
      p.friends = p.friends.filter((f) => f !== (el as HTMLElement).dataset.removeFriend);
      saveProfile(p); closeModal(); openFriends();
    }));
}

function openEvents(): void {
  if (!profile) return;
  const p = profile;
  ensureEventPeriods(p.events);
  saveProfile(p);
  const loginDay = loginDayAvailable(p.events);
  const canWheel = wheelAvailable(p.events);
  const eventRow = (def: ReturnType<typeof eventDefs>[number]): string => {
    const progress = Math.min(def.goal, p.events.progress[def.id] ?? 0);
    const active = eventActive(def);
    const done = progress >= def.goal;
    const claimed = p.events.claimed.includes(eventClaimId(def));
    const reward = [
      def.rewardCoins ? `${fmt(def.rewardCoins)} 🪙` : '',
      def.rewardGems ? `${def.rewardGems} 💎` : '',
    ].filter(Boolean).join(' · ');
    return `<div class="list-row"><div style="flex:1;min-width:0">
      <b>${def.icon} ${esc(def.name)}</b>
      <p>${esc(def.desc)}</p>
      <p>${active ? `${fmt(progress)}/${fmt(def.goal)}` : 'Ainda não começou'} · ${eventDeadlineLabel(def)} · recompensa: ${reward}</p>
      <div class="xp-track" style="width:100%;height:7px;margin-top:5px"><div class="xp-fill" style="width:${(progress / def.goal) * 100}%"></div></div>
      </div>
      <button class="btn ${done && active && !claimed ? 'primary' : ''}" data-event-claim="${def.id}"
        ${done && active && !claimed ? '' : 'disabled'}>
      ${claimed ? 'Resgatado ✓' : !active ? 'Em breve' : done ? 'Resgatar' : 'Em andamento'}</button></div>`;
  };
  const back = openModal(modalShell('Eventos', 'Eventos da Ilha', `
    <p style="margin:0 0 12px;font-size:13px;color:#cbd5e1">Saldo: 🪙 <b>${fmt(p.coins)}</b> · 💎 <b>${fmt(p.gems)}</b>
    ${doubleCoinsActive() ? '· <b style="color:#facc15">🪙🪙 Moedas em dobro valendo agora!</b>' : ''}</p>
    <div class="card" style="margin-bottom:12px">
      <h3>🎁 Login diário — 7 dias</h3>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
        ${LOGIN_REWARDS.map((r, i) => {
          const day = i + 1;
          const claimedDay = p.events.loginStreak >= day && (loginDay === 0 || day < loginDay);
          const isToday = loginDay === day;
          return `<span class="btn ${isToday ? 'primary' : ''}" style="cursor:default;opacity:${claimedDay ? 0.55 : 1}">
            Dia ${day} ${claimedDay ? '✓' : r.coins ? `${fmt(r.coins)}🪙` : `${r.gems}💎`}</span>`;
        }).join('')}
      </div>
      <p style="margin:9px 0 0;font-size:12.5px;color:#cbd5e1">
        ${loginDay > 0
          ? `Hoje é o <b>dia ${loginDay}</b> da sequência. Entre todo dia para não quebrar!`
          : 'Recompensa de hoje já resgatada. Volte amanhã para o próximo dia!'}
      </p>
      <button class="btn primary" data-testid="claim-login" ${loginDay > 0 ? '' : 'disabled'} style="margin-top:9px">
        ${loginDay > 0 ? `Resgatar dia ${loginDay}` : 'Resgatado hoje ✓'}</button>
    </div>
    <div class="card" style="margin-bottom:12px">
      <h3>🎡 Roleta da Ilha — grátis 1x por dia</h3>
      <p style="margin:6px 0 0;font-size:12.5px;color:#cbd5e1">
        Prêmios possíveis: ${WHEEL_PRIZES.map((w) => w.label).join(' · ')}. Sem dinheiro real, prêmio entregue na hora.</p>
      <button class="btn primary" data-testid="spin-wheel" ${canWheel ? '' : 'disabled'} style="margin-top:9px">
        ${canWheel ? '🎡 Girar a roleta' : 'Já girou hoje — volte amanhã'}</button>
      <span data-testid="wheel-result" style="margin-left:10px;font-weight:800;color:#facc15"></span>
    </div>
    <h3 style="margin:4px 0 2px;font-size:14px;letter-spacing:.08em">🎉 EVENTOS ATIVOS E ROTATIVOS</h3>
    ${eventDefs().map(eventRow).join('')}
    <div class="list-row"><div><b>🎟️ Passe da Ilha</b><p>Missões diárias e semanais pagando moedas, gemas e XP do passe.</p></div>
      <button class="btn primary" data-testid="events-missions">Abrir Passe</button></div>
    <div class="list-row"><div><b>🏝️ Só Ilha Bermuda</b><p>Battle Royale, Contra Squad, zumbis e treino acontecem em locais da mesma ilha, incluindo o Parque Estrela do Sul 🎡.</p></div></div>`,
    `<button class="btn primary" data-close>Voltar</button>`), 'events-modal');
  back.querySelector('[data-testid="events-missions"]')
    ?.addEventListener('click', () => { closeModal(); openMissions(); });
  back.querySelector('[data-testid="claim-login"]')?.addEventListener('click', () => {
    const res = claimDailyLogin(p.events);
    if (!res) { toast('Login de hoje já resgatado.'); return; }
    p.coins += res.coins;
    p.gems += res.gems;
    saveProfile(p);
    closeModal();
    showLobby();
    toast(`🎁 Login dia ${res.day}: +${fmt(res.coins)} 🪙${res.gems ? ` +${res.gems} 💎` : ''}!`);
  });
  back.querySelector('[data-testid="spin-wheel"]')?.addEventListener('click', (e) => {
    const res = spinWheel(p.events);
    if (!res) { toast('Roleta já usada hoje — volte amanhã!'); return; }
    p.coins += res.coins;
    p.gems += res.gems;
    saveProfile(p);
    const btn = e.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = 'Já girou hoje — volte amanhã';
    const label = back.querySelector('[data-testid="wheel-result"]') as HTMLSpanElement;
    label.textContent = `🎉 Caiu: ${res.label}!`;
    audio.victory();
    toast(`🎡 Roleta da Ilha: +${res.label}! Saldo: 🪙 ${fmt(p.coins)} · 💎 ${fmt(p.gems)}`);
  });
  back.querySelectorAll('[data-event-claim]').forEach((el) =>
    el.addEventListener('click', () => {
      const res = claimEvent(p.events, (el as HTMLElement).dataset.eventClaim ?? '');
      if (!res) { toast('Evento ainda não concluído.'); return; }
      p.coins += res.coins;
      p.gems += res.gems;
      saveProfile(p);
      closeModal();
      showLobby();
      toast(`🎉 Evento resgatado: +${fmt(res.coins)} 🪙 +${res.gems} 💎`);
    }));
}

function openVault(): void {
  if (!profile) return;
  const p = backpackLists();
  const bp = backpackById(activeBackpackId());
  const back = openModal(modalShell('Cofre', 'Cofre', `
    <p style="margin:0 0 10px;font-size:13px;color:#cbd5e1">Seus equipamentos salvos neste aparelho. Sem skins: armas originais, roupa padrão, mochila realista e capacete de loot.</p>
    <h3 style="margin:4px 0 2px;font-size:14px;letter-spacing:.08em">🔫 ARMAS</h3>
    ${WEAPON_IDS.map((w) => `<div class="list-row"><div>
      <b>${WEAPONS[w].icon} ${esc(WEAPONS[w].name)}</b>
      <p>${w === 'mini-uzi' ? 'Arma inicial do Battle Royale: cai com 20 no pente + 100 de reserva = 120 munições.' : `Dano ${WEAPONS[w].damage} · pente ${WEAPONS[w].magazine} · ache no loot, no Contra Squad ou no treino.`}</p></div>
      <span>${WEAPONS[w].icon}</span></div>`).join('')}
    <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">🎒 MOCHILA EQUIPADA</h3>
    <div class="list-row"><div style="display:flex;gap:12px;align-items:center;min-width:0">
      ${itemPreview(bp.css, bp.icon)}
      <div><b>${bp.icon} ${esc(bp.name)}</b><p>${esc(bp.desc)} Troque na Loja ou no gerenciador de mochilas.</p></div></div>
      <button class="btn primary" data-testid="vault-shop">Loja</button></div>
    <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">🪖 CAPACETE DE LOOT</h3>
    <div class="list-row"><div><b>Capacete Nível 1 / 2 / 3</b>
      <p>Encaixa na cabeça feminina/masculina e reduz o dano de headshot em 25% / 40% / 55%. É loot da partida, não item da loja.</p></div><span>🪖</span></div>
    <div class="list-row"><div><b>🦺 Colete de loot Nível 1 / 2 / 3</b>
      <p>Rente ao torso, com placas, alças e bolsos: 50 / 75 / 100 de escudo e dano no corpo 10% / 18% / 28% menor. Loot da partida e da caixa especial.</p></div><span>🦺</span></div>
    <div class="list-row"><div><b>👕 Guarda-roupa — roupa principal</b>
      <p>${p.mainOutfitEquipped !== false ? 'Equipada' : 'Desequipada (base apropriada vestida)'}: top/camiseta branca, shorts bege, cinto preto e tênis preto.</p></div>
      <button class="btn primary" data-testid="wardrobe-toggle">${p.mainOutfitEquipped !== false ? 'Desequipar' : 'Equipar'}</button></div>
    <div class="list-row"><div><b>💣 Granada e 🧊 Parede de Gel</b><p>Explosão em área e parede que bloqueia tiros. O gelo produz 1 a cada 50 segundos, até 4.</p></div><span>🧊</span></div>
    <div class="list-row"><div><b>🔭 Acessórios</b><p>Mira telescópica, silenciador e carregador estendido — compre no Contra Squad e teste grátis no Treino de Mira.</p></div><span>🔭</span></div>
    <div class="list-row"><div><b>⚔️ Contra Squad</b><p>${fmt(p.csMatches)} partidas · ${fmt(p.csWins)} vitórias · ${fmt(p.csKills)} abates, em arenas dentro da Ilha Bermuda. Recorde do treino: ${fmt(Math.max(p.trainingBest30, p.trainingBest60))} pontos.</p></div><span>🏆</span></div>
    ${CHARACTERS.map((c) => `<div class="list-row"><div><b>${c.icon} ${esc(c.name)}</b>
      <p>${p.unlockedCharacters.includes(c.id) ? (p.character === c.id ? 'Em uso agora' : 'Desbloqueado') : `Bloqueado — ${fmt(c.priceCoins)} 🪙 na Loja`} · ${esc(c.abilityName)}</p></div>
      <span style="width:26px;height:26px;border-radius:7px;background:${c.css};display:inline-block"></span></div>`).join('')}`,
    `<button class="btn primary" data-close>Voltar</button>`), 'vault-modal');
  back.querySelector('[data-testid="vault-shop"]')
    ?.addEventListener('click', () => { closeModal(); openShop(); });
  back.querySelectorAll('[data-wardrobe-cat]').forEach((el) => el.addEventListener('click', () => {
    const cat = (el as HTMLElement).dataset.wardrobeCat as keyof typeof p.wardrobe;
    p.wardrobe = sanitizeWardrobe(p.wardrobe);
    (p.wardrobe as unknown as Record<string, string>)[cat] =
      (el as HTMLElement).dataset.wardrobeColor ?? '';
    saveProfile(p); applyOutfit(); closeModal(); openVault();
    toast('🎨 Cor equipada — grátis!');
  }));
  back.querySelectorAll('[data-wardrobe-hair]').forEach((el) => el.addEventListener('click', () => {
    p.wardrobe = sanitizeWardrobe(p.wardrobe);
    p.wardrobe.hairStyle = (el as HTMLElement).dataset.wardrobeHair ?? 'preso';
    saveProfile(p); applyOutfit(); closeModal(); openVault();
    toast('💇 Cabelo trocado — grátis!');
  }));
  back.querySelector('[data-testid="wardrobe-toggle"]')?.addEventListener('click', () => {
    p.mainOutfitEquipped = p.mainOutfitEquipped === false;
    saveProfile(p); applyOutfit(); closeModal(); openVault();
    toast(p.mainOutfitEquipped ? '👕 Roupa principal equipada!' : '🧍 Base vestida');
  });
}

/* ================= PARTE 6: RANQUEADA + CLÃ ================= */
function openRanked(): void {
  if (!profile) return;
  const p = profile;
  ensureSeason(p.ranked);
  saveProfile(p);
  const info = leagueForPoints(p.ranked.points);
  const diff = botDifficultyForPoints(p.ranked.points);
  const pending = p.ranked.pendingSeasonReward;
  const back = openModal(modalShell('Ranqueada local', `🏆 ${info.label} · ${fmt(p.ranked.points)} pontos`, `
    <div class="card" style="margin-bottom:12px;text-align:center">
      <div style="font-size:44px;line-height:1">${info.league.icon}</div>
      <b style="font-size:18px;color:${info.league.color}">${info.label}</b>
      <div class="xp-track" style="width:100%;height:11px;margin-top:8px"><div class="xp-fill" style="width:${Math.round(info.progress * 100)}%"></div></div>
      <p style="margin:7px 0 0;font-size:12.5px;color:#cbd5e1">
        ${info.nextLabel ? `Faltam <b>${fmt(info.pointsToNext)} pts</b> para ${info.nextLabel}` : 'Você está no topo da ilha! 🏆'}
        · temporada acaba em <b>${seasonDaysLeft()} dias</b> (30 dias, pela data do aparelho)</p>
      <p style="margin:5px 0 0;font-size:12px;color:#94a3b8">
        ${fmt(p.ranked.matches)} partidas ranqueadas · ${fmt(p.ranked.wins)} vitórias · ${fmt(p.ranked.kills)} abates ·
        maior liga da temporada: <b>${esc(LEAGUES.find((l) => l.id === p.ranked.peakLeagueId)?.name ?? 'Bronze')}</b></p>
      <button class="btn ${p.rankedOn ? '' : 'primary'}" data-testid="ranked-toggle-2" style="margin-top:10px">
        ${p.rankedOn ? 'Ranqueada LIGADA — desligar' : '🏆 Ligar a Ranqueada'}</button>
    </div>
    ${pending ? `<div class="list-row"><div><b>🎁 Recompensa da temporada ${esc(pending.seasonId)}</b>
      <p>Maior liga: ${esc(LEAGUES.find((l) => l.id === pending.leagueId)?.name ?? 'Bronze')} — resgate ${fmt(pending.coins)} 🪙${pending.gems ? ` + ${pending.gems} 💎` : ''}</p></div>
      <button class="btn primary" data-testid="claim-season">Resgatar</button></div>` : ''}
    <h3 style="margin:14px 0 2px;font-size:14px;letter-spacing:.08em">🏅 LIGAS</h3>
    ${LEAGUES.map((l) => `<div class="list-row" style="${l.id === info.league.id ? 'border-color:#facc15' : ''}">
      <div><b style="color:${l.color}">${l.icon} ${l.name}</b>
      <p>A partir de ${fmt(l.minPoints)} pts · divisões III → II → I${l.rewardCoins ? ` · ao alcançar: +${fmt(l.rewardCoins)} 🪙${l.rewardGems ? ` +${l.rewardGems} 💎` : ''}` : ''} · fim de temporada: ${fmt(l.seasonCoins)} 🪙${l.seasonGems ? ` + ${l.seasonGems} 💎` : ''}</p></div>
      ${l.id === info.league.id ? '<span style="font-weight:900;color:#facc15">VOCÊ</span>' : ''}</div>`).join('')}
    <div class="card" style="margin-top:12px">
      <h3>Como funciona</h3>
      <p style="font-size:12.5px;line-height:1.6;color:#cbd5e1;margin:0">
        Vale para <b>Battle Royale</b> e <b>Contra Squad</b> (mesma escada de pontos), com a Ranqueada ligada no card do modo.
        Pontos por colocação, abates e vitória; colocação ruim nas ligas altas tira pontos.
        <b>Bronze e Prata têm proteção: nunca perdem ponto.</b><br>
        🤖 Dificuldade atual dos bots: <b>${diff.label}</b> — eles ficam mais rápidos e precisos conforme sua liga sobe, sem aimbot.<br>
        📅 Ao virar a temporada, você resgata a recompensa da maior liga e os pontos resetam parcialmente (40%, no máximo 1.000).<br>
        📴 É ranqueada <b>local contra bots</b>, salva neste aparelho — online é uma etapa futura.</p>
    </div>
    ${p.ranked.history.length ? `<h3 style="margin:14px 0 2px;font-size:14px;letter-spacing:.08em">📜 TEMPORADAS PASSADAS</h3>
      ${p.ranked.history.map((h) => `<div class="list-row"><div><b>${esc(h.seasonId)}</b><p>Maior liga: ${esc(LEAGUES.find((l) => l.id === h.leagueId)?.name ?? 'Bronze')} · pico de ${fmt(h.points)} pts</p></div></div>`).join('')}` : ''}`,
    `<button class="btn primary" data-close>Voltar</button>`), 'ranked-modal');
  back.querySelector('[data-testid="ranked-toggle-2"]')?.addEventListener('click', () => {
    p.rankedOn = !p.rankedOn;
    saveProfile(p); closeModal(); showLobby();
    toast(p.rankedOn ? '🏆 Ranqueada ligada! INICIAR agora vale pontos.' : 'Ranqueada desligada (casual)');
  });
  back.querySelector('[data-testid="claim-season"]')?.addEventListener('click', () => {
    const reward = p.ranked.pendingSeasonReward;
    if (!reward) return;
    p.coins += reward.coins;
    p.gems += reward.gems;
    p.ranked.pendingSeasonReward = null;
    saveProfile(p); closeModal(); showLobby();
    toast(`🎁 Temporada resgatada: +${fmt(reward.coins)} 🪙${reward.gems ? ` +${reward.gems} 💎` : ''}!`);
  });
}

function openClan(): void {
  if (!profile) return;
  const p = profile;
  if (p.clan) ensureClanWeek(p.clan);
  saveProfile(p);
  if (!p.clan) {
    const back = openModal(modalShell('Clã local', '🛡️ Entre num clã', `
      <p style="margin:0 0 12px;font-size:13px;color:#cbd5e1">
        Clã <b>local e offline</b> nesta etapa: membros são bots nomeados, mas as missões semanais
        contam o seu progresso de verdade e pagam recompensas. A tag do clã aparece no seu nome.</p>
      <h3 style="margin:4px 0 2px;font-size:14px;letter-spacing:.08em">CLÃS DA ILHA</h3>
      ${CLAN_PRESETS.map((c) => `<div class="list-row"><div>
        <b>${c.icon} [${c.tag}] ${esc(c.name)}</b>
        <p>“${esc(c.motto)}” · ${c.members.length + 1} membros · líder ${esc(c.members[0])}</p></div>
        <button class="btn primary" data-join-clan="${c.id}">Entrar</button></div>`).join('')}
      <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">CRIAR MEU CLÃ</h3>
      <div class="nick-row">
        <input data-testid="clan-name" maxlength="24" placeholder="Nome do clã" autocomplete="off" />
        <input data-testid="clan-tag" maxlength="4" placeholder="TAG" autocomplete="off" style="max-width:90px;text-transform:uppercase" />
        <button class="btn primary" data-testid="create-clan">Criar 🛡️</button>
      </div>`,
      `<button class="btn primary" data-close>Voltar</button>`), 'clan-modal');
    back.querySelectorAll('[data-join-clan]').forEach((el) =>
      el.addEventListener('click', () => {
        p.clan = joinPresetClan((el as HTMLElement).dataset.joinClan ?? '');
        saveProfile(p); closeModal(); showLobby();
        toast(`🛡️ Você entrou no [${p.clan.tag}] ${p.clan.name}!`);
      }));
    back.querySelector('[data-testid="create-clan"]')?.addEventListener('click', () => {
      const name = (back.querySelector('[data-testid="clan-name"]') as HTMLInputElement).value;
      const tag = (back.querySelector('[data-testid="clan-tag"]') as HTMLInputElement).value;
      if (name.trim().length < 3) { toast('Dê um nome ao clã (pelo menos 3 letras).'); return; }
      p.clan = createClanState(name, tag);
      saveProfile(p); closeModal(); showLobby();
      toast(`🛡️ Clã [${p.clan.tag}] ${p.clan.name} criado! Você é o líder.`);
    });
    return;
  }

  const clan = p.clan;
  const level = clanLevel(clan.xp);
  const levelProgress = level >= CLAN_MAX_LEVEL ? 100 : ((clan.xp % 150) / 150) * 100;
  const missionRow = (m: (typeof CLAN_MISSIONS)[number]): string => {
    const progress = Math.min(m.goal, clan.progress[m.id] ?? 0);
    const done = progress >= m.goal;
    const claimed = clan.claimed.includes(m.id);
    return `<div class="list-row"><div style="flex:1;min-width:0">
      <b>${m.icon} ${esc(m.title)}</b>
      <p>${fmt(progress)}/${fmt(m.goal)} · recompensa: ${fmt(m.rewardCoins)} 🪙${m.rewardGems ? ` + ${m.rewardGems} 💎` : ''} · +${m.clanXp} XP do clã</p>
      <div class="xp-track" style="width:100%;height:7px;margin-top:5px"><div class="xp-fill" style="width:${(progress / m.goal) * 100}%"></div></div></div>
      <button class="btn ${done && !claimed ? 'primary' : ''}" data-clan-mission="${m.id}" ${done && !claimed ? '' : 'disabled'}>
      ${claimed ? 'Resgatado ✓' : done ? 'Resgatar' : 'Em andamento'}</button></div>`;
  };
  const back = openModal(modalShell('Clã local · offline', `${clan.icon} [${clan.tag}] ${clan.name}`, `
    <div class="card" style="margin-bottom:12px">
      <h3>🛡️ Nível ${level} do clã ${clan.frameUnlocked ? '· moldura de avatar ativa ✨' : '· moldura no nível 3'}</h3>
      <div class="xp-track" style="width:100%;height:11px"><div class="xp-fill" style="width:${levelProgress}%"></div></div>
      <p style="margin:7px 0 0;font-size:12.5px;color:#cbd5e1">${fmt(clan.xp)} XP do clã ·
        resgatar missões semanais sobe o nível. Sua tag <b>[${esc(clan.tag)}]</b> aparece no lobby e na partida.</p>
    </div>
    <h3 style="margin:4px 0 2px;font-size:14px;letter-spacing:.08em">🗓️ MISSÕES DO CLÃ (SEMANA)</h3>
    <p style="font-size:12px;color:#94a3b8;margin:4px 0 8px">Seu progresso real + contribuição dos membros bots enquanto você joga.</p>
    ${CLAN_MISSIONS.map(missionRow).join('')}
    <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">👥 MEMBROS</h3>
    ${clanMembers(clan, p.nickname).map((m) => `<div class="list-row">
      <div><b>${m.you ? '⭐ ' : ''}${esc(m.name)}</b><p>${esc(m.role)}${m.you ? ' · você' : ' · bot do clã'}</p></div>
      <span style="font-weight:900;color:#facc15">${fmt(m.points)} pts</span></div>`).join('')}
    <h3 style="margin:16px 0 2px;font-size:14px;letter-spacing:.08em">💬 CHAT DO CLÃ</h3>
    <div class="card">${clanChatMessages(clan, p.nickname).map((m) => `<p style="margin:4px 0;font-size:13px;color:#e2e8f0">${m}</p>`).join('')}
      <form data-testid="clan-chat-form" style="display:flex;gap:6px;margin-top:8px">
        <input data-testid="clan-chat-input" maxlength="80" placeholder="Mensagem para o clã..." autocomplete="off"
          style="flex:1;min-width:0;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.25);border-radius:6px;color:#fff;padding:8px 10px;font-size:13px;outline:none" />
        <button class="btn primary" type="submit">Enviar</button>
      </form>
      <div data-testid="clan-chat-extra"></div>
    </div>`,
    `<button class="btn danger" data-testid="leave-clan">Sair do clã</button>
     <button class="btn primary" data-close>Voltar</button>`), 'clan-modal');
  back.querySelectorAll('[data-clan-mission]').forEach((el) =>
    el.addEventListener('click', () => {
      const result = claimClanMission(clan, (el as HTMLElement).dataset.clanMission ?? '');
      if (!result) return;
      p.coins += result.coins;
      p.gems += result.gems;
      saveProfile(p); closeModal(); openClan();
      toast(result.frameJustUnlocked
        ? '✨ Clã nível 3: moldura de avatar desbloqueada!'
        : `🛡️ Missão do clã: +${fmt(result.coins)} 🪙${result.gems ? ` +${result.gems} 💎` : ''}${result.levelAfter > result.levelBefore ? ` · clã subiu para o nível ${result.levelAfter}!` : ''}`);
    }));
  back.querySelector('[data-testid="clan-chat-form"]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = back.querySelector('[data-testid="clan-chat-input"]') as HTMLInputElement;
    const text = input.value.trim();
    if (!text) return;
    const extra = back.querySelector('[data-testid="clan-chat-extra"]') as HTMLDivElement;
    const members = clanMembers(clan, p.nickname).filter((m) => !m.you);
    const replies = ['Bora! 🛡️', 'Fechado, te vejo na partida!', 'Boa! Eu cubro você no Porto ⚓', 'Isso aí, rumo ao nível ' + (level + 1) + '!'];
    extra.innerHTML += `<p style="margin:4px 0;font-size:13px;color:#e2e8f0"><b>${esc(p.nickname)}:</b> ${esc(text)}</p>
      <p style="margin:4px 0;font-size:13px;color:#e2e8f0"><b>${esc(members[0]?.name ?? 'CapitãRita')}:</b> ${replies[Math.floor(Math.random() * replies.length)]}</p>`;
    input.value = '';
  });
  back.querySelector('[data-testid="leave-clan"]')?.addEventListener('click', () => {
    p.clan = null;
    saveProfile(p); closeModal(); showLobby();
    toast('Você saiu do clã. Seu progresso pessoal continua salvo. 🛡️');
  });
}

function openModeSelect(): void {
  if (!profile) return;
  const p = profile;
  const brModes: Array<[Profile['mode'], string, string]> = [
    ['solo', '👤 Solo', 'Você contra a ilha inteira'],
    ['duo', '👥 Duo', 'Você + 1 parceiro'],
    ['squad', '🛡️ Esquadrão', 'Time de 4 sobreviventes'],
  ];
  const back = openModal(modalShell('Modo de jogo', 'Escolha como jogar',
    GAME_MODES.map((m) => `<div class="list-row"><div><b>${m.icon} ${m.name}</b><p>${m.desc}</p></div>
      <button class="btn ${p.gameMode === m.id ? 'primary' : ''}" data-gamemode="${m.id}">${p.gameMode === m.id ? 'Selecionado ✓' : 'Escolher'}</button></div>`).join('') +
    `<div class="list-row"><div><b>🏆 Ranqueada ${p.rankedOn ? 'LIGADA' : 'desligada'}</b>
      <p>Vale para Battle Royale e Contra Squad (não vale para Treino nem Noite dos Infectados 🧟): pontos por colocação/abates/vitória, ligas ${leagueForPoints(p.ranked.points).label} (${fmt(p.ranked.points)} pts) e bots mais fortes conforme a liga. Local contra bots.</p></div>
      <button class="btn ${p.rankedOn ? 'primary' : ''}" data-testid="ranked-toggle">${p.rankedOn ? 'Desligar' : 'Ligar 🏆'}</button></div>
     <div class="list-row"><div><b>🏆 Ligas e temporada</b><p>Bronze → Lenda da Ilha · temporada acaba em ${seasonDaysLeft()} dias</p></div>
      <button class="btn" data-testid="mode-ranked-open">Ver</button></div>` +
    '<h3 style="margin:14px 0 4px;font-size:13px;color:#f5b82e;letter-spacing:.1em">🧟 NOITE DOS INFECTADOS — DIFICULDADE</h3>' +
    ZOMBIE_DIFFICULTIES.map((d) => `<div class="list-row"><div><b>${d.icon} ${d.name}</b><p>${d.desc} Recorde: onda ${p.zombieBestWave[d.id]}.</p></div>
      <button class="btn ${p.gameMode === 'zombies' && p.zombieDifficulty === d.id ? 'primary' : ''}" data-zombiediff="${d.id}">${p.gameMode === 'zombies' && p.zombieDifficulty === d.id ? 'Selecionado ✓' : 'Jogar'}</button></div>`).join('') +
    '<p style="font-size:12px;color:#94a3b8;margin:2px 0 0">Cooperativo offline: você + 3 aliados bots, 10 ondas no Porto Tempestade à noite, barricadas, compras com pontos e extração. Ranqueada não se aplica a este modo.</p>' +
    '<h3 style="margin:14px 0 4px;font-size:13px;color:#f5b82e;letter-spacing:.1em">🏝️ MAPA ÚNICO: ILHA BERMUDA</h3>' +
    `<div class="list-row"><div><b>🏝️ Ilha Bermuda</b><p>Battle Royale no mapa principal, com Parque Estrela do Sul 🎡. Contra Squad, zumbis e treino usam locais e arenas dentro da própria ilha — sem mapa separado para escolher.</p></div>
      <span>✓</span></div>` +
    '<h3 style="margin:14px 0 4px;font-size:13px;color:#f5b82e;letter-spacing:.1em">BATTLE ROYALE — EQUIPE</h3>' +
    brModes.map(([id, label, desc]) => `<div class="list-row"><div><b>${label}</b><p>${desc}</p></div>
      <button class="btn ${p.mode === id ? 'primary' : ''}" data-mode="${id}">${p.mode === id ? 'Selecionado ✓' : 'Escolher'}</button></div>`).join('') +
    '<p style="font-size:12px;color:#94a3b8;margin:10px 0 0">Parceiros e rivais são controlados pelo jogo (offline). O modo escolhido fica salvo e o botão INICIAR leva direto para ele.</p>',
    `<button class="btn primary" data-close>Voltar</button>`), 'mode-modal');
  back.querySelectorAll('[data-gamemode]').forEach((el) =>
    el.addEventListener('click', () => {
      p.gameMode = (el as HTMLElement).dataset.gamemode as GameModeId;
      saveProfile(p); closeModal(); showLobby();
      const def = GAME_MODES.find((m) => m.id === p.gameMode);
      toast(`Modo: ${def?.icon ?? ''} ${def?.name ?? ''}`);
    }));
  back.querySelector('[data-testid="ranked-toggle"]')?.addEventListener('click', () => {
    p.rankedOn = !p.rankedOn;
    saveProfile(p); closeModal(); showLobby();
    toast(p.rankedOn ? `🏆 Ranqueada ligada — ${leagueForPoints(p.ranked.points).label}!` : 'Ranqueada desligada (casual)');
  });
  back.querySelector('[data-testid="mode-ranked-open"]')?.addEventListener('click', () => {
    closeModal(); openRanked();
  });
  back.querySelectorAll('[data-zombiediff]').forEach((el) =>
    el.addEventListener('click', () => {
      p.zombieDifficulty = (el as HTMLElement).dataset.zombiediff as Profile['zombieDifficulty'];
      p.gameMode = 'zombies';
      saveProfile(p); closeModal(); showLobby();
      const d = zombieDifficultyById(p.zombieDifficulty);
      toast(`🧟 Noite dos Infectados: ${d.icon} ${d.name}`);
    }));
  back.querySelectorAll('[data-mode]').forEach((el) =>
    el.addEventListener('click', () => {
      p.mode = (el as HTMLElement).dataset.mode as Profile['mode'];
      p.gameMode = 'br';
      saveProfile(p); closeModal(); showLobby();
      toast(`Battle Royale: ${p.mode === 'solo' ? 'Solo' : p.mode === 'duo' ? 'Duo' : 'Esquadrão'}`);
    }));
}

/* ================= PARTIDA COMPLETA (INICIAR) ================= */
let currentMatch: Match | null = null;
let lastSnapshot: MatchSnapshot | null = null;
// Mapa grande (v34): marcação do jogador, zoom e centro de arrastar.
// A marca FICA marcada: fechar o mapa não apaga; só toque nela/botão remove.
let mapMarker: { x: number; z: number } | null = null;
// v51: rota do marcador (asfalto/pontes primeiro, campo no fim).
// Pontes que não são segmentos de rua entram como arestas da rota.
const MARKER_ROUTE_NODES = [
  ...ROAD_NODES,
  { id: 'oilRigDeck', x: -292, z: 72 },
];
const MARKER_ROUTE_SEGMENTS = [
  ...ROAD_SEGMENTS,
  { from: 'bridgeNorth', to: 'bridgeSouth', x1: 48, z1: 162, x2: 48, z2: 312, isBridge: true },
  { from: 'renanEast', to: 'renanEastBank', x1: -46, z1: 72, x2: -8, z2: 72, isBridge: true },
  { from: 'renanNorth', to: 'renanNorthBank', x1: -84, z1: 36, x2: -84, z2: 12, isBridge: true },
  { from: 'renanWest', to: 'oilRigDeck', x1: -122, z1: 72, x2: -292, z2: 72, isBridge: true },
];
let markerRouteCache: { key: string; route: MarkerRoute } | null = null;
function currentMarkerRoute(s: MatchSnapshot): MarkerRoute | null {
  if (!mapMarker) return null;
  // Recalcula ao trocar a marca ou andar ~10 m: rota sempre fresca
  // sem pesar no FPS/celular fraco.
  const key = `${mapMarker.x},${mapMarker.z}|${Math.round(s.player.x / 10)},${Math.round(s.player.z / 10)}`;
  if (markerRouteCache?.key === key) return markerRouteCache.route;
  const route = planMarkerRoute(
    { x: s.player.x, z: s.player.z }, mapMarker,
    MARKER_ROUTE_NODES, MARKER_ROUTE_SEGMENTS, getTerrainHeight,
  );
  markerRouteCache = { key, route };
  return route;
}
let bigMapZoom = 1;
let bigMapCenter = { x: -28, z: 70 }; // centro real da ilha (-600..545): zoom 1 mostra tudo, incl. base aérea
let matchRewardApplied = false;
let settingsReturnToPause = false;

function makeMatchHost(): MatchHost {
  return {
    scene: scene.mapScene,
    camera: scene.camera,
    hero: scene.hero,
    getSettings: () => settings,
    supportHeight: (x, y, z) => scene.supportHeight(x, y, z),
    collideWalls: (pos, radius) => scene.collideWalls(pos, radius),
    walls: () => scene.colliders?.walls ?? [],
    colliders: () => scene.colliders,
    vehicleVisuals: () => scene.vehicleVisuals,
    launchPadVisuals: () => scene.launchPadVisuals,
    paintVehicle: (id, paint) => scene.paintVehicle(id, paint),
    particleScale: () => scene.currentQuality().particleScale,
    botLodDistance: () => scene.currentQuality().botLodDistance,
    onSnapshot: (s) => {
      lastSnapshot = s;
      updateMatchHud(s);
    },
    onEvent: handleMatchEvent,
    onEnd: handleMatchEnd,
    onCsEnd: handleCsEnd,
    onTrainingEnd: handleTrainingEnd,
    onZombieEnd: handleZombieEnd,
    onQuit: () => leaveMatchToLobby(),
    sfx: (name, arg) => {
      if (name === 'shot') audio.shot(String(arg ?? 'rifle'));
      else if (name === 'hit') audio.hit(Boolean(arg));
      else if (name === 'hurt') audio.hurt();
      else if (name === 'pickup') audio.pickup();
      else if (name === 'reload') audio.reload();
      else if (name === 'warning') audio.warning();
      else if (name === 'victory') audio.victory();
      else if (name === 'defeat') audio.defeat();
      else if (name === 'click') audio.click();
      else if (name === 'plane-engine') audio.planeEngine(Boolean(arg));
      else if (name === 'heli-rotor') audio.helicopterRotor(Boolean(arg));
      else if (name === 'heli-rotor-level') audio.helicopterRotor(true, Number(arg ?? 100) / 100);
      else if (name === 'chute-open') audio.chuteOpen();
      else if (name === 'explosion') audio.explosion();
      else if (name === 'zombie') audio.zombie();
      else if (name === 'wave') audio.wave();
      else if (name === 'boss') audio.boss();
      else if (name === 'revive') audio.revive();
      else if (name === 'buy') audio.buy();
      else if (name === 'tone') {
        const freq = arg === 'empty' ? 240 : arg === 'punch' ? 150 : arg === 'engine' ? 90
          : arg === 'crash' ? 70 : arg === 'zip' ? 1400 : arg === 'launch' ? 300
          : arg === 'wall' ? 980 : arg === 'throw' ? 640 : 520;
        audio.tone(freq, arg === 'launch' ? 0.45 : 0.14, arg === 'engine' || arg === 'crash' ? 'sawtooth' : 'triangle', 0.32);
        if (arg === 'launch') audio.tone(880, 0.4, 'triangle', 0.25, 0.12);
      }
    },
  };
}

async function startMatch(explore = false): Promise<void> {
  if (!profile) return;
  // v53: nada da partida anterior vaza pra nova (loja vazia/HUD velho)
  buyPanelSignature = ''; lastSnapshot = null; zombieShopOpen = true;
  audio.setInMatch(true);
  if (currentMatch) {
    currentMatch.dispose();
    currentMatch = null;
  }
  scene.exitMatch();
  const gm = profile.gameMode;
  const brMap = gm === 'br' ? resolveBrMap(profile.brMap) : brMapById('bermuda');
  const rankedNow = profile.rankedOn && gm !== 'training' && gm !== 'zombies';
  const region = gm === 'cs'
    ? `Contra Squad${rankedNow ? ' Ranqueado 🏆' : ''} · arenas da Ilha Bermuda · 4x4`
    : gm === 'training' ? 'Treino de Mira · Ilha Sentosa'
    : gm === 'zombies'
      ? `🧟 Noite dos Infectados · ${zombieDifficultyById(profile.zombieDifficulty).icon} ${zombieDifficultyById(profile.zombieDifficulty).name} · cooperativo`
      : `Battle Royale${rankedNow ? ' Ranqueado 🏆' : ''} · ${brMap.icon} ${brMap.name} · ${profile.mode === 'solo' ? 'Solo' : profile.mode === 'duo' ? 'Duo' : 'Esquadrão'} · 50 jogadores`;
  const meta = gm === 'cs' ? 'Primeiro a vencer 4 rounds ⚔️'
    : gm === 'training' ? 'Alvos, desafios e calibração 🎯'
    : gm === 'zombies' ? 'Defenda as barricadas por 10 ondas e seja extraído 🚁'
    : rankedNow ? `${leagueForPoints(profile.ranked.points).label} · valendo pontos de liga 🏆` : '50 sobreviventes · um campeão 👑';
  app.innerHTML = `${keyart()}
  <div class="loading" data-testid="map-loading">
    <div class="top"><div class="brand"><span class="bar"></span>ILHA BERMUDA</div>
    <div class="region">${region}</div></div>
    <div class="bottom">
      <div class="load-row"><span data-testid="map-load-label">Preparando a partida...</span>
      <span class="pct" data-testid="map-load-pct">0%</span></div>
      <div class="load-track"><div class="load-fill" data-testid="map-load-fill"></div></div>
      <div class="load-meta"><span>${meta}</span><span>50 jogadores · Zona 20min · ${VERSION}</span></div>
    </div>
  </div>`;
  const fill = app.querySelector('[data-testid="map-load-fill"]') as HTMLDivElement;
  const pctEl = app.querySelector('[data-testid="map-load-pct"]') as HTMLSpanElement;
  const labelEl = app.querySelector('[data-testid="map-load-label"]') as HTMLSpanElement;
  scene.hide();
  scene.setNightMode(gm === 'zombies');
  try {
    await scene.buildMap((pct, label) => {
      const clamped = Math.max(0, Math.min(100, pct));
      fill.style.width = `${clamped}%`;
      pctEl.textContent = `${clamped}%`;
      labelEl.textContent = label;
    }, brMap.id);
  } catch {
    // v53: mapa falhou (memória/GPU) — volta ao lobby em vez de travar no loading
    scene.setNightMode(false);
    audio.setInMatch(false);
    showLobby();
    toast('😢 Não consegui montar o mapa neste aparelho. Tente de novo ou baixe a qualidade.');
    return;
  }

  matchRewardApplied = false;
  mapMarker = null; markerRouteCache = null; // marca nova a cada partida
  scene.hero.setBackpackById(activeBackpackId()); // mochila só na partida
  const match = new Match(makeMatchHost(), {
    nickname: profile.nickname, mode: profile.mode, character: profile.character,
    gameMode: profile.gameMode, brMap: brMap.id,
    trainingBest30: profile.trainingBest30, trainingBest60: profile.trainingBest60,
    csMap: 'aleatorio',
    rankedPoints: rankedNow ? profile.ranked.points : null,
    clanTag: profile.clan?.tag ?? '',
    zombieDifficulty: profile.zombieDifficulty,
    explore,
    mainOutfitEquipped: profile.mainOutfitEquipped !== false,
  });
  currentMatch = match;
  scene.enterMatch(match);
  showMatchHud();
}

/* ================= Parte 8: ONLINE COM AMIGOS =================
   Sala privada por código, WebRTC ponto a ponto, anfitrião autoritativo.
   Modos online: Battle Royale, Contra Squad e Zumbi Cooperativo. */
let onlineSession: OnlineSession | null = null;
let onlineModulePromise: Promise<typeof import('./online')> | null = null;
function onlineSupported(): boolean {
  return typeof RTCPeerConnection !== 'undefined'
    && typeof RTCDataChannel !== 'undefined';
}
async function loadOnlineSessionClass(): Promise<typeof OnlineSession> {
  if (!onlineSupported()) {
    throw new Error('Este aparelho não suporta WebRTC, necessário para o online. Os modos offline continuam funcionando.');
  }
  if (!onlineModulePromise) onlineModulePromise = import('./online');
  const mod = await onlineModulePromise;
  return mod.OnlineSession;
}
let onlineMatchId = '';
let onlineTimers: number[] = [];
let onlineChat: Array<{ from: string; text: string }> = [];
let onlineStatus = '';
let onlineEndModalOpen = false;
let pendingGuestZombieEnd: { matchId: string; result: ZombieResult } | null = null;
let hostPausedNotified = false;

function onlineIdentity(): OnlineIdentity {
  const p = profile!;
  return {
    name: p.nickname,
    character: p.character,
    jacket: p.jacket,
    outfit: encodeWardrobe(p.mainOutfitEquipped !== false, sanitizeWardrobe(p.wardrobe)),
    backpack: activeBackpackId(),
    clanTag: p.clan?.tag ?? '',
    weaponSkins: {},
  };
}

function onlineCallbacks(): OnlineCallbacks {
  return {
    onStatus: (text) => {
      onlineStatus = text;
      renderOnlineDynamic();
      if (currentMatch && onlineSession?.inMatch) toast(text);
    },
    onRoom: () => renderOnlineDynamic(),
    onChat: (from, text) => {
      onlineChat.push({ from, text });
      if (onlineChat.length > 40) onlineChat = onlineChat.slice(-40);
      renderOnlineChat();
    },
    onStart: (matchId, config, humans, seed) => {
      void startOnlineMatch(matchId, config, humans, seed);
    },
    onSnap: (snap) => {
      if (!currentMatch || currentMatch.netRole !== 'guest') return;
      const events = currentMatch.applyNetSnapshot(
        snap as Parameters<Match['applyNetSnapshot']>[0]);
      for (const e of events) {
        if (e.type === 'sfx') {
          if (e.name === 'hit') audio.hit(Boolean(e.headshot));
          else if (e.name === 'warning') audio.warning();
          else if (e.name === 'pickup') audio.pickup();
          else if (e.name === 'reload') audio.reload();
          else if (e.name === 'buy') audio.buy();
          else if (e.name === 'revive') audio.revive();
          else if (e.name === 'wall') audio.tone(980, 0.14, 'triangle', 0.32);
          continue;
        }
        const ev = currentMatch.projectNetEvent(e);
        if (ev) handleMatchEvent(ev);
      }
      const paused = Boolean((snap as { hostPaused?: boolean }).hostPaused);
      if (paused && !hostPausedNotified) {
        hostPausedNotified = true;
        toast('⏸ O anfitrião pausou a partida...');
      } else if (!paused) {
        hostPausedNotified = false;
      }
      // anfitrião continuou no infinito: fecha a tela de fim do convidado
      const zombiePhase = (snap as { zombie?: { phase?: string } | null }).zombie?.phase;
      if (onlineEndModalOpen && pendingGuestZombieEnd
        && zombiePhase && zombiePhase !== 'ended') {
        pendingGuestZombieEnd = null;
        onlineEndModalOpen = false;
        closeModal();
        toast('♾️ O anfitrião continuou no modo infinito!');
      }
    },
    onEnd: (matchId, mode, result) => {
      stopOnlineTimers();
      if (mode === 'br') handleOnlineBrEnd(matchId, result as MatchResult);
      else if (mode === 'cs') handleOnlineCsEnd(matchId, result as CsResult);
      else handleOnlineZombieEnd(matchId, result as ZombieResult);
    },
    onHostLeft: (reason) => {
      stopOnlineTimers();
      onlineSession = null;
      onlineEndModalOpen = false;
      pendingGuestZombieEnd = null;
      closeModal();
      if (currentMatch) {
        currentMatch.dispose();
        currentMatch = null;
      }
      scene.setNightMode(false);
      scene.exitMatch();
      showLobby();
      toast(`🌐 ${reason}`);
    },
    onError: (message) => {
      onlineStatus = message;
      renderOnlineDynamic();
      toast(message);
    },
    onGuestInput: (id, input) => currentMatch?.applyRemoteInput(id, input),
    onGuestBuy: (id, itemId) => currentMatch?.applyRemoteBuy(id, itemId),
    onGuestConnection: (id, connected) => {
      currentMatch?.setHumanConnected(id, connected);
      syncOnlineNetInfo();
    },
    onPing: () => syncOnlineNetInfo(),
  };
}

function syncOnlineNetInfo(): void {
  if (!currentMatch || !onlineSession) return;
  currentMatch.netInfo = {
    role: onlineSession.role,
    code: onlineSession.code,
    pingMs: onlineSession.role === 'guest' ? onlineSession.pingMs : null,
    players: onlineSession.players.map((p) => ({
      name: p.name, host: p.host, connected: p.connected,
    })),
    hostPaused: false,
  };
}

function stopOnlineTimers(): void {
  for (const timer of onlineTimers) window.clearInterval(timer);
  onlineTimers = [];
}

function showOnline(): void {
  if (!profile) return;
  scene.showLobby();
  const supported = onlineSupported();
  app.innerHTML = `
  <div class="lobby online-screen" data-testid="online-screen">
    <div class="shade"></div>
    <div class="online-wrap">
      <header class="online-head">
        <button class="icon-btn" data-testid="online-back" aria-label="Voltar ao lobby">⬅</button>
        <div>
          <h2 class="font-display">🌐 Online com Amigos</h2>
          <p>Sala privada por código · até 4 jogadores · sem conta, direto entre os celulares</p>
        </div>
        <span class="online-version">${VERSION}</span>
      </header>
      <div class="online-grid">
        <section class="online-card">
          <div data-testid="online-home">
            <h3>Criar ou entrar numa sala</h3>
            <button class="btn primary online-big" data-testid="online-create" ${supported ? '' : 'disabled'}>
              🏠 Criar sala (eu sou o anfitrião)</button>
            <div class="online-join-row">
              <input data-testid="online-code-input" maxlength="6" placeholder="CÓDIGO"
                autocomplete="off" autocapitalize="characters" ${supported ? '' : 'disabled'} />
              <button class="btn primary" data-testid="online-join" ${supported ? '' : 'disabled'}>
                Entrar com código</button>
            </div>
            ${supported ? '' : '<p class="online-warn">⚠️ Este aparelho não suporta WebRTC, necessário para o online. Os modos offline continuam funcionando.</p>'}
            <ul class="online-rules">
              <li>📶 Precisa de <b>internet</b> nos dois aparelhos.</li>
              <li>📱 Todos com o <b>mesmo APK</b> (Parte 8).</li>
              <li>🏠 O <b>anfitrião</b> roda a partida e precisa ficar até o fim — se ele sair, a partida encerra.</li>
              <li>🔒 Compartilhe o código <b>só com amigos</b>. Só apelido, personagem e mochila trafegam — nenhuma senha.</li>
              <li>👑 Online agora: <b>Battle Royale</b> (esquadrão + bots até 50), <b>Contra Squad</b> e <b>Zumbi Cooperativo</b>.</li>
              <li>📡 Algumas redes (escola, empresa, certas operadoras) podem bloquear a conexão direta entre celulares.</li>
            </ul>
          </div>
          <div data-testid="online-room" style="display:none">
            <div class="online-code-box">
              <span>Código da sala</span>
              <b data-testid="online-code">------</b>
              <div>
                <button class="btn" data-testid="online-copy">📋 Copiar</button>
                <button class="btn primary" data-testid="online-share">📤 Compartilhar</button>
              </div>
            </div>
            <div data-testid="online-config"></div>
            <h3>Jogadores na sala</h3>
            <div data-testid="online-players"></div>
            <div class="online-actions" data-testid="online-actions"></div>
          </div>
          <p class="online-status" data-testid="online-status">${esc(onlineStatus)}</p>
        </section>
        <section class="online-card online-chat-card">
          <h3>💬 Chat da sala</h3>
          <div class="online-chat" data-testid="online-chat"></div>
          <form data-testid="online-chat-form">
            <input data-testid="online-chat-input" maxlength="120"
              placeholder="Mensagem para a sala..." autocomplete="off" />
            <button class="btn primary" type="submit">➤</button>
          </form>
        </section>
      </div>
    </div>
  </div>`;

  const back = app.querySelector('[data-testid="online-back"]') as HTMLButtonElement;
  back.addEventListener('click', () => {
    audio.click();
    if (onlineSession && !onlineSession.inMatch) {
      onlineSession.leave('O anfitrião fechou a sala.');
      onlineSession = null;
    }
    showLobby();
  });
  const createBtn = app.querySelector('[data-testid="online-create"]') as HTMLButtonElement;
  createBtn.addEventListener('click', () => void createOnlineRoom());
  const joinBtn = app.querySelector('[data-testid="online-join"]') as HTMLButtonElement;
  joinBtn.addEventListener('click', () => void joinOnlineRoom());
  const codeInput = app.querySelector('[data-testid="online-code-input"]') as HTMLInputElement;
  codeInput.addEventListener('input', () => {
    codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  });
  codeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void joinOnlineRoom();
  });
  const chatForm = app.querySelector('[data-testid="online-chat-form"]') as HTMLFormElement;
  chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = app.querySelector('[data-testid="online-chat-input"]') as HTMLInputElement;
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    if (onlineSession) onlineSession.sendChat(text);
    else toast('Crie ou entre numa sala para conversar.');
  });
  renderOnlineDynamic();
  renderOnlineChat();
}

function defaultOnlineConfig(): OnlineConfig {
  const p = profile!;
  return {
    mode: p.gameMode === 'zombies' ? 'zombies' : p.gameMode === 'cs' ? 'cs' : 'br',
    csMap: 'vilarejo',
    zombieDifficulty: p.zombieDifficulty,
    brMap: 'bermuda',
  };
}

async function createOnlineRoom(): Promise<void> {
  if (!profile) return;
  audio.unlock();
  onlineStatus = 'Criando sala...';
  renderOnlineDynamic();
  let session: OnlineSession;
  try {
    const SessionClass = await loadOnlineSessionClass();
    session = new SessionClass();
  } catch (err) {
    onlineStatus = err instanceof Error ? err.message : 'Online indisponível neste aparelho.';
    renderOnlineDynamic();
    toast(onlineStatus);
    return;
  }
  onlineSession = session;
  onlineChat = [];
  try {
    await session.createRoom(onlineIdentity(), defaultOnlineConfig(), onlineCallbacks());
    onlineChat.push({
      from: 'Sistema',
      text: `Sala criada! Mande o código ${session.code} para seus amigos (mesmo APK + internet).`,
    });
    renderOnlineDynamic();
    renderOnlineChat();
  } catch (err) {
    onlineSession = null;
    onlineStatus = err instanceof Error ? err.message : 'Não consegui criar a sala.';
    renderOnlineDynamic();
    toast(onlineStatus);
  }
}

async function joinOnlineRoom(): Promise<void> {
  if (!profile) return;
  audio.unlock();
  const input = app.querySelector('[data-testid="online-code-input"]') as HTMLInputElement | null;
  const code = input?.value.trim().toUpperCase() ?? '';
  if (code.length !== 6) {
    toast('Digite o código de 6 letras/números da sala.');
    return;
  }
  onlineStatus = `Entrando na sala ${code}...`;
  renderOnlineDynamic();
  let session: OnlineSession;
  try {
    const SessionClass = await loadOnlineSessionClass();
    session = new SessionClass();
  } catch (err) {
    onlineStatus = err instanceof Error ? err.message : 'Online indisponível neste aparelho.';
    renderOnlineDynamic();
    toast(onlineStatus);
    return;
  }
  onlineSession = session;
  onlineChat = [];
  try {
    await session.joinRoom(code, onlineIdentity(), onlineCallbacks());
    renderOnlineDynamic();
  } catch (err) {
    onlineSession = null;
    onlineStatus = err instanceof Error ? err.message : 'Não consegui entrar na sala.';
    renderOnlineDynamic();
    toast(onlineStatus);
  }
}

function leaveOnlineRoom(): void {
  if (onlineSession) {
    onlineSession.leave('O anfitrião fechou a sala.');
    onlineSession = null;
  }
  onlineChat = [];
  onlineStatus = '';
  showLobby();
}

function renderOnlineChat(): void {
  const box = app.querySelector('[data-testid="online-chat"]');
  if (!box) return;
  box.innerHTML = onlineChat.length === 0
    ? '<p class="online-empty">As mensagens da sala aparecem aqui.</p>'
    : onlineChat.map((m) => `<div><b>${esc(m.from)}:</b> ${esc(m.text)}</div>`).join('');
  box.scrollTop = box.scrollHeight;
}

function renderOnlineDynamic(): void {
  const statusEl = app.querySelector('[data-testid="online-status"]');
  if (statusEl) statusEl.textContent = onlineStatus;
  const home = app.querySelector('[data-testid="online-home"]') as HTMLDivElement | null;
  const room = app.querySelector('[data-testid="online-room"]') as HTMLDivElement | null;
  if (!home || !room) return;
  const session = onlineSession;
  home.style.display = session ? 'none' : 'block';
  room.style.display = session ? 'block' : 'none';
  if (!session || !profile) return;

  const codeEl = app.querySelector('[data-testid="online-code"]');
  if (codeEl) codeEl.textContent = session.code || '------';
  const copyBtn = app.querySelector('[data-testid="online-copy"]') as HTMLButtonElement | null;
  if (copyBtn && !copyBtn.dataset.bound) {
    copyBtn.dataset.bound = '1';
    copyBtn.addEventListener('click', () => void copyOnlineCode(false));
  }
  const shareBtn = app.querySelector('[data-testid="online-share"]') as HTMLButtonElement | null;
  if (shareBtn && !shareBtn.dataset.bound) {
    shareBtn.dataset.bound = '1';
    shareBtn.addEventListener('click', () => void copyOnlineCode(true));
  }

  const isHost = session.role === 'host';
  const cfg = session.config;
  const configEl = app.querySelector('[data-testid="online-config"]') as HTMLDivElement;
  const modeName = cfg.mode === 'br' ? '👑 Battle Royale online'
    : cfg.mode === 'cs' ? '⚔️ Contra Squad 4x4' : '🧟 Zumbi Cooperativo';
  const detail = cfg.mode === 'br'
    ? '🏝️ Ilha Bermuda · esquadrão de amigos + bots até 50 jogadores · todos caem de Mini Uzi'
    : cfg.mode === 'cs'
      ? 'Arenas dentro da Ilha Bermuda · humanos nos dois times + bots'
      : `Porto Tempestade à noite · ${zombieDifficultyById(cfg.zombieDifficulty).icon} ${zombieDifficultyById(cfg.zombieDifficulty).name} · todos juntos + bots`;
  configEl.innerHTML = isHost ? `
    <h3>Modo da sala (você escolhe)</h3>
    <div class="chip-row">
      <button class="chip-btn ${cfg.mode === 'br' ? 'on' : ''}" data-online-mode="br">👑 Battle Royale</button>
      <button class="chip-btn ${cfg.mode === 'cs' ? 'on' : ''}" data-online-mode="cs">⚔️ Contra Squad</button>
      <button class="chip-btn ${cfg.mode === 'zombies' ? 'on' : ''}" data-online-mode="zombies">🧟 Zumbi Cooperativo</button>
    </div>
    ${cfg.mode === 'zombies' ? `<div class="chip-row">
      ${ZOMBIE_DIFFICULTIES.map((d) => `<button class="chip-btn ${cfg.zombieDifficulty === d.id ? 'on' : ''}" data-online-diff="${d.id}">${d.icon} ${d.name}</button>`).join('')}
    </div>` : ''}
    <p class="online-note">${detail}.</p>`
    : `<h3>Modo da sala</h3>
       <p class="online-note"><b>${modeName}</b><br>${detail}<br>O anfitrião escolhe o modo e começa a partida.</p>`;
  configEl.querySelectorAll('[data-online-mode]').forEach((el) =>
    el.addEventListener('click', () => {
      session.setConfig({
        ...session.config,
        mode: (el as HTMLElement).dataset.onlineMode as OnlineConfig['mode'],
      });
    }));
  configEl.querySelectorAll('[data-online-diff]').forEach((el) =>
    el.addEventListener('click', () => {
      session.setConfig({
        ...session.config,
        zombieDifficulty: (el as HTMLElement).dataset.onlineDiff as OnlineConfig['zombieDifficulty'],
      });
    }));

  const playersEl = app.querySelector('[data-testid="online-players"]') as HTMLDivElement;
  const teamLabel = (p: OnlinePlayerInfo): string => cfg.mode !== 'cs'
    ? '🟢 mesmo esquadrão'
    : p.team === 'us' ? '🔵 time do anfitrião' : '🔴 time rival';
  playersEl.innerHTML = session.players.map((p) => `
    <div class="list-row online-player">
      <div>
        <b>${p.host ? '🏠' : '👤'} ${p.clanTag ? `<span style="color:#7dd3fc">[${esc(p.clanTag)}]</span> ` : ''}${esc(p.name)}${p.id === session.selfId ? ' (você)' : ''}</b>
        <p>${characterById(p.character).icon} ${esc(characterById(p.character).name)} · ${teamLabel(p)}${p.connected ? '' : ' · 📴 caiu'}</p>
      </div>
      <span class="online-ready ${p.ready ? 'on' : ''}">${p.host ? 'ANFITRIÃO' : p.ready ? '✅ PRONTO' : '⏳ aguardando'}</span>
    </div>`).join('')
    + Array.from({ length: Math.max(0, 4 - session.players.length) }, () =>
      '<div class="list-row online-player empty"><div><b>＋ Vaga livre</b><p>Esperando amigo entrar com o código...</p></div></div>').join('');

  const actionsEl = app.querySelector('[data-testid="online-actions"]') as HTMLDivElement;
  const guests = session.players.filter((p) => !p.host && p.connected);
  const allReady = guests.length > 0 && guests.every((p) => p.ready);
  if (isHost) {
    actionsEl.innerHTML = `
      <button class="btn primary online-big" data-testid="online-start" ${allReady ? '' : 'disabled'}>
        ▶ Começar partida online</button>
      <p class="online-note">${guests.length === 0
        ? 'Esperando pelo menos 1 amigo entrar e ficar ✅ PRONTO.'
        : allReady
          ? 'Todo mundo pronto! Bots completam os times.'
          : 'Esperando todos ficarem ✅ PRONTO.'}</p>
      <button class="btn" data-testid="online-start-bots">Começar mesmo assim (com bots)</button>
      <button class="btn danger" data-testid="online-leave">Fechar sala</button>`;
    actionsEl.querySelector('[data-testid="online-start"]')?.addEventListener('click', () => {
      audio.unlock(); audio.click();
      hostStartOnlineMatch();
    });
    actionsEl.querySelector('[data-testid="online-start-bots"]')?.addEventListener('click', () => {
      audio.unlock(); audio.click();
      hostStartOnlineMatch();
    });
  } else {
    const me = session.players.find((p) => p.id === session.selfId);
    actionsEl.innerHTML = `
      <button class="btn primary online-big" data-testid="online-ready">
        ${me?.ready ? '⏳ Cancelar pronto' : '✅ Estou pronto!'}</button>
      <p class="online-note">O anfitrião começa quando todo mundo estiver pronto. Fique nesta tela.</p>
      <button class="btn danger" data-testid="online-leave">Sair da sala</button>`;
    actionsEl.querySelector('[data-testid="online-ready"]')?.addEventListener('click', () => {
      audio.unlock(); audio.click();
      session.setReady(!(me?.ready));
    });
  }
  actionsEl.querySelector('[data-testid="online-leave"]')?.addEventListener('click', () => {
    audio.click();
    leaveOnlineRoom();
  });
}

async function copyOnlineCode(share: boolean): Promise<void> {
  if (!onlineSession) return;
  const code = onlineSession.code;
  const text = `🌐 Ilha Bermuda — online com amigos!\n`
    + `Abre o jogo (Completo), toca em 🌐 Online → Entrar com código: ${code}\n`
    + `Precisa de internet e do mesmo APK. Te espero na sala!`;
  if (share && navigator.share) {
    try {
      await navigator.share({ title: 'Ilha Bermuda — sala online', text });
      return;
    } catch { /* usuário cancelou ou sem suporte: copia */ }
  }
  try {
    await navigator.clipboard.writeText(share ? text : code);
    toast(share ? '📋 Convite copiado — cole no WhatsApp!' : `📋 Código ${code} copiado!`);
  } catch {
    toast(`Código da sala: ${code} (anote e mande para o amigo)`);
  }
}

function hostStartOnlineMatch(): void {
  if (!onlineSession || onlineSession.role !== 'host') return;
  const { matchId, humans, seed } = onlineSession.startMatch();
  void startOnlineMatch(matchId, onlineSession.config, humans, seed);
}

async function startOnlineMatch(
  matchId: string, config: OnlineConfig, humans: OnlineHumanSetup[], seed: number,
): Promise<void> {
  if (!profile || !onlineSession) return;
  buyPanelSignature = ''; lastSnapshot = null; zombieShopOpen = true; // v53
  audio.setInMatch(true);
  const session = onlineSession;
  const isResume = onlineMatchId === matchId && currentMatch !== null;
  onlineMatchId = matchId;
  stopOnlineTimers();
  if (currentMatch) {
    currentMatch.dispose();
    currentMatch = null;
  }
  scene.exitMatch();
  const modeLabel = config.mode === 'br'
    ? '👑 Battle Royale online · 🏝️ Ilha Bermuda · 50 jogadores'
    : config.mode === 'cs'
      ? '⚔️ Contra Squad online · arenas da Ilha Bermuda'
      : `🧟 Zumbi Cooperativo online · ${zombieDifficultyById(config.zombieDifficulty).name}`;
  app.innerHTML = `${keyart()}
  <div class="loading" data-testid="map-loading">
    <div class="top"><div class="brand"><span class="bar"></span>ILHA BERMUDA</div>
    <div class="region">${modeLabel} · sala ${session.code}</div></div>
    <div class="bottom">
      <div class="load-row"><span data-testid="map-load-label">${isResume ? 'Voltando para a partida...' : 'Preparando a partida online...'}</span>
      <span class="pct" data-testid="map-load-pct">0%</span></div>
      <div class="load-track"><div class="load-fill" data-testid="map-load-fill"></div></div>
      <div class="load-meta"><span>${session.role === 'host'
        ? 'Você é o anfitrião: fique até o fim da partida 🏠'
        : 'Conectado ao anfitrião — boa partida! 🌐'}</span><span>50 jogadores · Zona 20min · ${VERSION}</span></div>
    </div>
  </div>`;
  const fill = app.querySelector('[data-testid="map-load-fill"]') as HTMLDivElement;
  const pctEl = app.querySelector('[data-testid="map-load-pct"]') as HTMLSpanElement;
  const labelEl = app.querySelector('[data-testid="map-load-label"]') as HTMLSpanElement;
  scene.hide();
  scene.setNightMode(config.mode === 'zombies');
  try {
    await scene.buildMap((pct, label) => {
      const clamped = Math.max(0, Math.min(100, pct));
      fill.style.width = `${clamped}%`;
      pctEl.textContent = `${clamped}%`;
      labelEl.textContent = label;
    }, config.mode === 'br' ? config.brMap : 'bermuda');
  } catch {
    scene.setNightMode(false);
    audio.setInMatch(false);
    showLobby();
    toast('😢 Não consegui montar o mapa neste aparelho. Tente de novo ou baixe a qualidade.');
    return;
  }
  if (onlineSession !== session) return; // saiu durante o carregamento

  matchRewardApplied = false;
  mapMarker = null; markerRouteCache = null;
  onlineEndModalOpen = false;
  pendingGuestZombieEnd = null;
  hostPausedNotified = false;
  profile.gameMode = config.mode;
  const match = new Match(makeMatchHost(), {
    nickname: profile.nickname,
    mode: 'squad',
    seed,
    character: profile.character,
    gameMode: config.mode,
    brMap: config.brMap,
    csMap: config.csMap,
    rankedPoints: null, // online não conta na Ranqueada local
    clanTag: profile.clan?.tag ?? '',
    zombieDifficulty: config.zombieDifficulty,
    online: { role: session.role, selfId: session.selfId, humans },
  });
  currentMatch = match;
  syncOnlineNetInfo();
  scene.enterMatch(match);
  showMatchHud();
  toast(session.role === 'host'
    ? `🌐 Partida online valendo! Você é o anfitrião da sala ${session.code}.`
    : `🌐 Partida online valendo! Sala ${session.code}.`);

  if (session.role === 'host') {
    // snapshots ~12x/s para cada convidado conectado
    onlineTimers.push(window.setInterval(() => {
      if (!currentMatch || onlineSession !== session) return;
      const tracers = currentMatch.takeNetTracers();
      for (const player of session.players) {
        if (player.host || !player.connected) continue;
        const snap = currentMatch.netSnapshotFor(player.id, tracers);
        if (snap) session.sendSnap(player.id, snap);
      }
    }, 83));
  } else {
    // entradas ~20x/s para o anfitrião validar e simular
    onlineTimers.push(window.setInterval(() => {
      if (!currentMatch || onlineSession !== session) return;
      const { input, buys } = currentMatch.drainNetInput(settings.aimAssist);
      session.sendInput(input);
      for (const buy of buys) session.sendBuy(buy);
    }, 50));
  }
}

function onlineEndButtons(): string {
  return `<button class="btn" data-testid="online-end-leave">Sair da sala</button>
    <button class="btn primary" data-testid="online-end-room">Voltar à sala 🌐</button>`;
}

function bindOnlineEndButtons(back: HTMLDivElement): void {
  back.querySelector('[data-testid="online-end-room"]')?.addEventListener('click', () => {
    closeModal();
    onlineEndModalOpen = false;
    backToOnlineRoom();
  });
  back.querySelector('[data-testid="online-end-leave"]')?.addEventListener('click', () => {
    closeModal();
    onlineEndModalOpen = false;
    leaveOnlineMatchToLobby();
  });
}

function backToOnlineRoom(): void {
  stopOnlineTimers();
  if (currentMatch) {
    currentMatch.dispose();
    currentMatch = null;
  }
  scene.setNightMode(false);
  scene.exitMatch();
  if (onlineSession?.role === 'host') onlineSession.finishMatchToRoom();
  if (onlineSession) showOnline();
  else showLobby();
}

function leaveOnlineMatchToLobby(): void {
  stopOnlineTimers();
  if (onlineSession) {
    onlineSession.leave('O anfitrião saiu da sala. A partida encerrou.');
    onlineSession = null;
  }
  onlineChat = [];
  if (currentMatch) {
    currentMatch.dispose();
    currentMatch = null;
  }
  scene.setNightMode(false);
  scene.exitMatch();
  showLobby();
}

function handleOnlineBrEnd(matchId: string, result: MatchResult): void {
  if (!profile || matchRewardApplied) return;
  matchRewardApplied = true;
  onlineEndModalOpen = true;
  const rewards = applyOnlineResult(profile, matchId, 'br', result, matchRewards(result));
  const title = result.won
    ? '👑 BOOYAH! Esquadrão campeão online!'
    : result.quit
      ? 'Você saiu do Battle Royale online'
      : `Esquadrão ficou em #${result.placement} online`;
  const back = openModal(modalShell('Battle Royale online · fim da partida', title, `
    <div style="text-align:center;padding:4px 0 10px">
      <div style="font-size:52px;line-height:1">${result.won ? '🏆' : result.placement <= 5 ? '🎖️' : '💀'}</div>
      <p style="margin:8px 0 0;font-size:15px;color:#e2e8f0">
        Colocação <b style="color:#facc15;font-size:20px">#${result.placement}</b> de ${result.totalPlayers}
        · <b>${result.kills}</b> abate${result.kills === 1 ? '' : 's'} seus</p>
    </div>
    <div class="stat-grid">
      <div class="stat"><b>+${fmt(rewards?.coins ?? 0)}</b><span>Moedas 🪙</span></div>
      <div class="stat"><b>+${rewards?.xp ?? 0}</b><span>XP</span></div>
      <div class="stat"><b>${fmt(profile.onlineMatches)}</b><span>Partidas online 🌐</span></div>
      <div class="stat"><b>${fmt(profile.onlineWins)}</b><span>Vitórias online</span></div>
    </div>
    <p style="text-align:center;font-size:12px;color:#94a3b8;margin:12px 0 0">
      ${rewards?.doubled ? '🪙🪙 Moedas em dobro aplicadas! ' : ''}Recompensa salva neste aparelho (sem duplicar) · Ranqueada local não vale no online · Saldo: 🪙 ${fmt(profile.coins)}</p>`,
    onlineEndButtons()), 'match-end-modal');
  bindOnlineEndButtons(back);
}

function handleOnlineCsEnd(matchId: string, result: CsResult): void {
  if (!profile || matchRewardApplied) return;
  matchRewardApplied = true;
  onlineEndModalOpen = true;
  const rewards = applyOnlineResult(profile, matchId, 'cs', result, csRewards(result));
  const title = result.won ? '🏆 VITÓRIA ONLINE!' : '💀 Derrota no Contra Squad online';
  const back = openModal(modalShell('Contra Squad online · fim da partida', title, `
    <div style="text-align:center;padding:4px 0 10px">
      <div style="font-size:52px;line-height:1">${result.won ? '🏆' : '⚔️'}</div>
      <p style="margin:8px 0 0;font-size:16px;color:#e2e8f0">
        Placar <b style="color:#4ade80;font-size:24px">${result.scoreUs}</b>
        x <b style="color:#f87171;font-size:24px">${result.scoreThem}</b>
        · <b>${result.kills}</b> abates · <b>${result.deaths}</b> mortes</p>
      <p style="margin:6px 0 0;font-size:13px;color:#facc15">⭐ MVP: ${esc(result.mvpName)} (${result.mvpKills} abates)</p>
    </div>
    <div class="stat-grid">
      <div class="stat"><b>+${fmt(rewards?.coins ?? 0)}</b><span>Moedas 🪙</span></div>
      <div class="stat"><b>+${rewards?.xp ?? 0}</b><span>XP</span></div>
      <div class="stat"><b>${fmt(profile.onlineMatches)}</b><span>Partidas online 🌐</span></div>
      <div class="stat"><b>${fmt(profile.onlineWins)}</b><span>Vitórias online</span></div>
    </div>
    <p style="text-align:center;font-size:12px;color:#94a3b8;margin:12px 0 0">
      ${rewards?.doubled ? '🪙🪙 Moedas em dobro aplicadas! ' : ''}Recompensa salva neste aparelho (sem duplicar) · missões online do passe/clã/eventos atualizadas · Ranqueada local não vale no online · Saldo: 🪙 ${fmt(profile.coins)}</p>`,
    onlineEndButtons()), 'match-end-modal');
  bindOnlineEndButtons(back);
}

function handleOnlineZombieEnd(matchId: string, result: ZombieResult): void {
  if (!profile || matchRewardApplied) return;
  const diff = zombieDifficultyById(result.difficulty);
  const isHost = onlineSession?.role === 'host';
  const canContinue = result.won && !result.quit && !result.endless
    && currentMatch !== null && onlineSession !== null;
  // Convidado: recompensa só ao sair da tela (se o anfitrião continuar no
  // infinito, a recompensa final vem maior e sem duplicar).
  if (!isHost && canContinue) pendingGuestZombieEnd = { matchId, result };
  const rewards = canContinue
    ? null
    : applyOnlineResult(profile, matchId, 'zombies', result, zombieRewards(result));
  if (!canContinue) matchRewardApplied = true;
  onlineEndModalOpen = true;
  const title = result.won
    ? result.endless ? '♾️ Lenda da noite infinita!' : '🚁 EXTRAÇÃO ONLINE COMPLETA!'
    : '🧟 A horda venceu...';
  const back = openModal(modalShell(
    `Zumbi Cooperativo online · ${diff.icon} ${diff.name}${result.endless ? ' · infinito' : ''}`,
    title, `
    <div style="text-align:center;padding:4px 0 10px">
      <div style="font-size:52px;line-height:1">${result.won ? '🚁' : '🧟'}</div>
      <p style="margin:8px 0 0;font-size:16px;color:#e2e8f0">
        ${result.won && !result.endless
          ? 'Vocês sobreviveram às <b style="color:#4ade80">10 ondas</b> juntos e foram extraídos!'
          : `Onda alcançada <b style="color:#facc15;font-size:22px">${result.waveReached}</b>`
            + ` · <b>${result.wavesCleared}</b> ondas sobrevividas`}
        · <b>${result.kills}</b> infectados · <b>${result.headshots}</b> headshots
        · <b>${result.revives}</b> resgates</p>
      <p style="margin:6px 0 0;font-size:13px;color:#a3e635">⭐ ${fmt(result.pointsEarned)} pontos ganhos na noite · recorde ${diff.name}: onda ${profile.zombieBestWave[result.difficulty]}</p>
    </div>
    ${rewards ? `<div class="stat-grid">
      <div class="stat"><b>+${fmt(rewards.coins)}</b><span>Moedas 🪙</span></div>
      <div class="stat"><b>+${rewards.xp}</b><span>XP</span></div>
      <div class="stat"><b>${fmt(profile.onlineMatches)}</b><span>Partidas online 🌐</span></div>
      <div class="stat"><b>${fmt(profile.onlineWins)}</b><span>Vitórias online</span></div>
    </div>
    <p style="text-align:center;font-size:12px;color:#94a3b8;margin:12px 0 0">
      ${rewards.doubled ? '🪙🪙 Moedas em dobro aplicadas! ' : ''}Recompensa salva neste aparelho (sem duplicar) · Saldo: 🪙 ${fmt(profile.coins)}</p>`
      : `<p style="text-align:center;font-size:13px;color:#facc15;margin:10px 0 0">
        ${isHost
          ? 'Quer continuar no <b>modo infinito ♾️</b> com a sala? As ondas seguem cada vez piores e a recompensa vem maior no fim.'
          : 'O <b>anfitrião</b> pode continuar no modo infinito ♾️ — se ele continuar, você volta para a luta automaticamente.'}</p>`}`,
    canContinue && isHost
      ? `<button class="btn" data-testid="online-end-leave">Sair da sala</button>
         <button class="btn" data-testid="online-end-room">Voltar à sala 🌐</button>
         <button class="btn primary" data-testid="online-endless-btn">♾️ Continuar infinito</button>`
      : onlineEndButtons()),
    'match-end-modal');
  const finishGuestRewards = (): void => {
    if (!profile || matchRewardApplied || !pendingGuestZombieEnd) return;
    matchRewardApplied = true;
    const pending = pendingGuestZombieEnd;
    pendingGuestZombieEnd = null;
    const r = applyOnlineResult(
      profile, pending.matchId, 'zombies', pending.result, zombieRewards(pending.result));
    if (r) toast(`🚁 Vitória online salva: +${fmt(r.coins)} 🪙 +${r.xp} XP`);
  };
  const finishHostRewards = (): void => {
    if (!profile || matchRewardApplied || !isHost) return;
    matchRewardApplied = true;
    const r = applyOnlineResult(profile, matchId, 'zombies', result, zombieRewards(result));
    if (r) toast(`🚁 Vitória online salva: +${fmt(r.coins)} 🪙 +${r.xp} XP`);
  };
  back.querySelector('[data-testid="online-end-room"]')?.addEventListener('click', () => {
    finishGuestRewards();
    finishHostRewards();
    closeModal();
    onlineEndModalOpen = false;
    backToOnlineRoom();
  });
  back.querySelector('[data-testid="online-end-leave"]')?.addEventListener('click', () => {
    finishGuestRewards();
    finishHostRewards();
    closeModal();
    onlineEndModalOpen = false;
    leaveOnlineMatchToLobby();
  });
  back.querySelector('[data-testid="online-endless-btn"]')?.addEventListener('click', () => {
    closeModal();
    onlineEndModalOpen = false;
    audio.click();
    if (currentMatch?.continueZombieInfinite()) {
      // retoma os snapshots para os convidados
      if (onlineSession?.role === 'host') {
        const session = onlineSession;
        stopOnlineTimers(); // v53: não duplicar o emissor a cada infinito
        onlineTimers.push(window.setInterval(() => {
          if (!currentMatch || onlineSession !== session) return;
          const tracers = currentMatch.takeNetTracers();
          for (const player of session.players) {
            if (player.host || !player.connected) continue;
            const snap = currentMatch.netSnapshotFor(player.id, tracers);
            if (snap) session.sendSnap(player.id, snap);
          }
        }, 83));
      }
      toast('♾️ Modo infinito online: sobreviva o máximo que conseguir!');
    } else {
      finishHostRewards();
      backToOnlineRoom();
    }
  });
}

function handleMatchEvent(e: MatchEvent): void {
  if (e.type === 'toast') {
    toast(e.text);
    return;
  }
  if (e.type === 'banner') {
    const el = app.querySelector('[data-testid="match-banner"]') as HTMLDivElement | null;
    if (el) {
      el.innerHTML = `<b>${esc(e.title)}</b><span>${esc(e.sub)}</span>`;
      el.classList.add('show');
      window.setTimeout(() => el.classList.remove('show'), 2700);
    }
    return;
  }
  if (e.type === 'feed') {
    const feed = app.querySelector('[data-testid="kill-feed"]') as HTMLDivElement | null;
    if (feed) {
      const item = document.createElement('div');
      item.textContent = e.text;
      feed.prepend(item);
      while (feed.children.length > 4) feed.lastChild?.remove();
      window.setTimeout(() => item.remove(), 5200);
    }
    return;
  }
  if (e.type === 'hit') {
    const marker = app.querySelector('[data-testid="hitmarker"]') as HTMLDivElement | null;
    if (marker) {
      marker.className = `hitmarker show${e.headshot ? ' head' : ''}${e.killed ? ' kill' : ''}`;
      window.setTimeout(() => marker.classList.remove('show'), 180);
    }
    const layer = app.querySelector('[data-testid="damage-layer"]') as HTMLDivElement | null;
    if (layer) {
      const num = document.createElement('span');
      num.className = `damage-num${e.headshot ? ' head' : ''}`;
      num.textContent = e.headshot ? `${e.damage} HEADSHOT` : String(e.damage);
      num.style.left = `${e.x}%`;
      num.style.top = `${e.y}%`;
      layer.appendChild(num);
      window.setTimeout(() => num.remove(), 850);
    }
    return;
  }
  if (e.type === 'hurt') {
    const vignette = app.querySelector('[data-testid="hurt-vignette"]') as HTMLDivElement | null;
    if (vignette) {
      vignette.classList.add('show');
      window.setTimeout(() => vignette.classList.remove('show'), 260);
    }
    const dir = app.querySelector('[data-testid="hurt-dir"]') as HTMLDivElement | null;
    if (dir) {
      dir.style.transform = `translate(-50%,-50%) rotate(${e.fromAngle}rad)`;
      dir.classList.add('show');
      window.setTimeout(() => dir.classList.remove('show'), 650);
    }
  }
}

function rankedEndLine(ranked: { delta: number; after: number; promotedLeague: boolean; leagueAfter: { label: string }; rewardCoins: number; rewardGems: number } | null): string {
  if (!ranked) return '';
  return `<p style="text-align:center;font-size:14px;margin:10px 0 0;color:${ranked.delta >= 0 ? '#4ade80' : '#f87171'}">
    🏆 Ranqueada: <b>${ranked.delta >= 0 ? '+' : ''}${ranked.delta} pontos</b> · ${ranked.leagueAfter.label} (${fmt(ranked.after)} pts)
    ${ranked.promotedLeague ? `<br><b style="color:#facc15;font-size:16px">🎉 SUBIU DE LIGA! ${ranked.leagueAfter.label}</b>` : ''}
    ${ranked.rewardCoins || ranked.rewardGems ? `<br>Recompensa de liga: +${fmt(ranked.rewardCoins)} 🪙${ranked.rewardGems ? ` +${ranked.rewardGems} 💎` : ''}` : ''}</p>`;
}

function handleMatchEnd(result: MatchResult): void {
  if (!profile || matchRewardApplied) return;
  if (onlineSession && currentMatch?.netRole === 'host'
    && currentMatch.gameMode === 'br') {
    stopOnlineTimers();
    for (const [guestId, guestResult] of currentMatch.netEndResults) {
      onlineSession.sendEnd(guestId, 'br', guestResult);
    }
    handleOnlineBrEnd(onlineMatchId, result);
    return;
  }
  matchRewardApplied = true;
  const rewards = applyMatchResult(profile, result, matchRewards(result), result.stats);
  const title = result.won
    ? '👑 CAMPEÃO DA ILHA!'
    : result.quit
      ? 'Você saiu da partida'
      : `Você ficou em #${result.placement}`;
  const back = openModal(modalShell('Fim da partida', title, `
    <div style="text-align:center;padding:4px 0 10px">
      <div style="font-size:52px;line-height:1">${result.won ? '🏆' : result.placement <= 5 ? '🎖️' : '💀'}</div>
      <p style="margin:8px 0 0;font-size:15px;color:#e2e8f0">
        Colocação <b style="color:#facc15;font-size:20px">#${result.placement}</b> de ${result.totalPlayers}
        · <b>${result.kills}</b> abate${result.kills === 1 ? '' : 's'}</p>
    </div>
    <div class="stat-grid">
      <div class="stat"><b>+${fmt(rewards.coins)}</b><span>Moedas 🪙</span></div>
      <div class="stat"><b>+${rewards.xp}</b><span>XP</span></div>
      <div class="stat"><b>${fmt(profile.matches)}</b><span>Partidas</span></div>
      <div class="stat"><b>${fmt(profile.wins)}</b><span>Vitórias</span></div>
    </div>
    ${rankedEndLine(rewards.ranked)}
    <p style="text-align:center;font-size:12px;color:#94a3b8;margin:12px 0 0">
      ${rewards.doubled ? '🪙🪙 Moedas em dobro do fim de semana aplicadas! ' : ''}Recompensas salvas · Passe nível ${passLevel(profile.pass.passXp)} (${fmt(profile.pass.passXp)} XP) — resgate no lobby! Saldo: 🪙 ${fmt(profile.coins)}</p>`,
    `<button class="btn" data-testid="end-lobby-btn">Voltar ao lobby</button>
     <button class="btn primary" data-testid="end-again-btn">Jogar de novo</button>`), 'match-end-modal');
  back.querySelector('[data-testid="end-lobby-btn"]')?.addEventListener('click', () => {
    closeModal();
    leaveMatchToLobby();
  });
  back.querySelector('[data-testid="end-again-btn"]')?.addEventListener('click', () => {
    closeModal();
    audio.click();
    void startMatch();
  });
}

function handleCsEnd(result: CsResult): void {
  if (!profile || matchRewardApplied) return;
  if (onlineSession && currentMatch?.netRole === 'host') {
    stopOnlineTimers();
    for (const [guestId, guestResult] of currentMatch.netEndResults) {
      onlineSession.sendEnd(guestId, 'cs', guestResult);
    }
    handleOnlineCsEnd(onlineMatchId, result);
    return;
  }
  matchRewardApplied = true;
  const rewards = applyCsResult(profile, result, csRewards(result));
  const title = result.quit
    ? 'Você saiu do Contra Squad'
    : result.won ? '🏆 VITÓRIA NO CONTRA SQUAD!' : '💀 Derrota no Contra Squad';
  const back = openModal(modalShell('Contra Squad · fim da partida', title, `
    <div style="text-align:center;padding:4px 0 10px">
      <div style="font-size:52px;line-height:1">${result.won ? '🏆' : '⚔️'}</div>
      <p style="margin:8px 0 0;font-size:16px;color:#e2e8f0">
        Placar <b style="color:#4ade80;font-size:24px">${result.scoreUs}</b>
        x <b style="color:#f87171;font-size:24px">${result.scoreThem}</b>
        · <b>${result.kills}</b> abates · <b>${result.deaths}</b> mortes</p>
      <p style="margin:6px 0 0;font-size:13px;color:#facc15">⭐ MVP: ${esc(result.mvpName)} (${result.mvpKills} abates)</p>
    </div>
    <div class="stat-grid">
      <div class="stat"><b>+${fmt(rewards.coins)}</b><span>Moedas 🪙</span></div>
      <div class="stat"><b>+${rewards.xp}</b><span>XP</span></div>
      <div class="stat"><b>${fmt(profile.csMatches)}</b><span>Partidas CS</span></div>
      <div class="stat"><b>${fmt(profile.csWins)}</b><span>Vitórias CS</span></div>
    </div>
    ${rankedEndLine(rewards.ranked)}
    <p style="text-align:center;font-size:12px;color:#94a3b8;margin:12px 0 0">
      ${rewards.doubled ? '🪙🪙 Moedas em dobro aplicadas! ' : ''}Recompensas e missões do passe salvas · Passe nível ${passLevel(profile.pass.passXp)} · Saldo: 🪙 ${fmt(profile.coins)}</p>`,
    `<button class="btn" data-testid="end-lobby-btn">Voltar ao lobby</button>
     <button class="btn primary" data-testid="end-again-btn">Jogar de novo</button>`), 'match-end-modal');
  back.querySelector('[data-testid="end-lobby-btn"]')?.addEventListener('click', () => {
    closeModal();
    leaveMatchToLobby();
  });
  back.querySelector('[data-testid="end-again-btn"]')?.addEventListener('click', () => {
    closeModal();
    audio.click();
    void startMatch();
  });
}

function handleTrainingEnd(result: TrainingResult): void {
  if (!profile) return;
  applyTrainingResult(profile, result);
  const back = openModal(modalShell(`Treino de Mira · desafio de ${result.duration}s`,
    result.newRecord ? '🏆 Novo recorde!' : '⏱️ Desafio concluído', `
    <div style="text-align:center;padding:4px 0 10px">
      <div style="font-size:52px;line-height:1">🎯</div>
      <p style="margin:8px 0 0;font-size:16px;color:#e2e8f0">
        <b style="color:#facc15;font-size:26px">${fmt(result.score)}</b> pontos
        · precisão <b>${result.accuracy}%</b> (${result.hits}/${result.shots} tiros)
        · <b>${result.headshots}</b> headshots</p>
    </div>
    <div class="stat-grid">
      <div class="stat"><b>+${fmt(result.rewards.coins)}</b><span>Moedas 🪙</span></div>
      <div class="stat"><b>+${result.rewards.xp}</b><span>XP</span></div>
      <div class="stat"><b>${fmt(profile.trainingBest30)}</b><span>Recorde 30s</span></div>
      <div class="stat"><b>${fmt(profile.trainingBest60)}</b><span>Recorde 60s</span></div>
    </div>
    <p style="text-align:center;font-size:12px;color:#94a3b8;margin:12px 0 0">
      ${result.newRecord ? 'Recorde salvo! Recompensa maior por bater o recorde.' : 'Bata seu recorde para ganhar mais moedas — sem farm infinito.'}
      Saldo: 🪙 ${fmt(profile.coins)}</p>`,
    `<button class="btn" data-testid="training-lobby-btn">Voltar ao lobby</button>
     <button class="btn primary" data-testid="training-again-btn">Treinar mais</button>`), 'training-end-modal');
  back.querySelector('[data-testid="training-lobby-btn"]')?.addEventListener('click', () => {
    closeModal();
    leaveMatchToLobby();
  });
  back.querySelector('[data-testid="training-again-btn"]')?.addEventListener('click', () => {
    closeModal();
    audio.click();
  });
}

function handleZombieEnd(result: ZombieResult): void {
  if (!profile || matchRewardApplied) return;
  if (onlineSession && currentMatch?.netRole === 'host') {
    stopOnlineTimers();
    for (const [guestId, guestResult] of currentMatch.netEndResults) {
      onlineSession.sendEnd(guestId, 'zombies', guestResult);
    }
    handleOnlineZombieEnd(onlineMatchId, result);
    return;
  }
  const diff = zombieDifficultyById(result.difficulty);
  const canContinue = result.won && !result.quit && !result.endless && currentMatch !== null;
  // Se continuar no infinito, recompensa só no fim definitivo (sem farm duplicado).
  const rewards = canContinue ? null : applyZombieResult(profile, result, zombieRewards(result));
  if (!canContinue) matchRewardApplied = true;
  const title = result.quit
    ? 'Você abandonou a noite'
    : result.won
      ? result.endless ? '♾️ Lenda da noite infinita!' : '🚁 EXTRAÇÃO COMPLETA!'
      : '🧟 A horda venceu...';
  const back = openModal(modalShell(
    `Noite dos Infectados · ${diff.icon} ${diff.name}${result.endless ? ' · infinito' : ''}`,
    title, `
    <div style="text-align:center;padding:4px 0 10px">
      <div style="font-size:52px;line-height:1">${result.won ? '🚁' : '🧟'}</div>
      <p style="margin:8px 0 0;font-size:16px;color:#e2e8f0">
        ${result.won && !result.endless
          ? 'Vocês sobreviveram às <b style="color:#4ade80">10 ondas</b> e foram extraídos!'
          : `Onda alcançada <b style="color:#facc15;font-size:22px">${result.waveReached}</b>`
            + ` · <b>${result.wavesCleared}</b> onda${result.wavesCleared === 1 ? '' : 's'} sobrevivida${result.wavesCleared === 1 ? '' : 's'}`}
        · <b>${result.kills}</b> infectados · <b>${result.headshots}</b> headshots
        · <b>${result.revives}</b> resgate${result.revives === 1 ? '' : 's'}</p>
      <p style="margin:6px 0 0;font-size:13px;color:#a3e635">⭐ ${fmt(result.pointsEarned)} pontos ganhos na noite · recorde ${diff.name}: onda ${profile.zombieBestWave[result.difficulty]}${rewards?.newRecord ? ' · 🏆 NOVO RECORDE!' : ''}</p>
    </div>
    ${rewards ? `<div class="stat-grid">
      <div class="stat"><b>+${fmt(rewards.coins)}</b><span>Moedas 🪙</span></div>
      <div class="stat"><b>+${rewards.xp}</b><span>XP</span></div>
      <div class="stat"><b>${fmt(profile.zombieMatches)}</b><span>Noites 🧟</span></div>
      <div class="stat"><b>${fmt(profile.zombieWins)}</b><span>Extrações 🚁</span></div>
    </div>
    <p style="text-align:center;font-size:12px;color:#94a3b8;margin:12px 0 0">
      ${rewards.doubled ? '🪙🪙 Moedas em dobro do fim de semana aplicadas! ' : ''}Recompensas, missões do passe/clã/eventos e recorde salvos · Passe nível ${passLevel(profile.pass.passXp)} · Saldo: 🪙 ${fmt(profile.coins)}</p>`
      : `<p style="text-align:center;font-size:13px;color:#facc15;margin:10px 0 0">
        Quer continuar no <b>modo infinito ♾️</b>? As ondas seguem cada vez piores e a recompensa vem maior no fim. Se voltar ao lobby agora, recebe a recompensa da vitória.</p>`}`,
    canContinue
      ? `<button class="btn" data-testid="zombie-lobby-btn">Voltar ao lobby</button>
         <button class="btn" data-testid="zombie-again-btn">Jogar de novo</button>
         <button class="btn primary" data-testid="zombie-endless-btn">♾️ Continuar infinito</button>`
      : `<button class="btn" data-testid="zombie-lobby-btn">Voltar ao lobby</button>
         <button class="btn primary" data-testid="zombie-again-btn">Jogar de novo</button>`),
    'match-end-modal');
  const finishWithRewards = (): void => {
    if (!profile || matchRewardApplied) return;
    matchRewardApplied = true;
    const r = applyZombieResult(profile, result, zombieRewards(result));
    toast(`🚁 Vitória salva: +${fmt(r.coins)} 🪙 +${r.xp} XP${r.newRecord ? ' · novo recorde!' : ''}`);
  };
  back.querySelector('[data-testid="zombie-lobby-btn"]')?.addEventListener('click', () => {
    finishWithRewards();
    closeModal();
    leaveMatchToLobby();
  });
  back.querySelector('[data-testid="zombie-again-btn"]')?.addEventListener('click', () => {
    finishWithRewards();
    closeModal();
    audio.click();
    void startMatch();
  });
  back.querySelector('[data-testid="zombie-endless-btn"]')?.addEventListener('click', () => {
    closeModal();
    audio.click();
    if (currentMatch?.continueZombieInfinite()) {
      toast('♾️ Modo infinito: sobreviva o máximo que conseguir!');
    } else {
      finishWithRewards();
      leaveMatchToLobby();
    }
  });
}

function leaveMatchToLobby(): void {
  stopOnlineTimers();
  window.onkeydown = null; // v53: teclado da partida não vaza pro lobby
  window.onkeyup = null;
  audio.setInMatch(false);
  if (currentMatch) {
    currentMatch.dispose();
    currentMatch = null;
  }
  scene.setNightMode(false);
  scene.exitMatch();
  showLobby();
}

function openPause(): void {
  if (!currentMatch) return;
  const isOnline = Boolean(onlineSession && currentMatch.netRole !== 'offline');
  if (isOnline && currentMatch.netRole === 'guest') {
    // convidado não pausa a partida dos outros: só abre o menu
    const back = openModal(modalShell('Partida online 🌐', 'Pausa', `
      <p style="margin:0;font-size:13.5px;color:#cbd5e1;line-height:1.6">
        No online a partida <b>continua</b> enquanto este menu está aberto — só o anfitrião pausa para todos.
        Sala <b>${esc(onlineSession!.code)}</b>${onlineSession!.pingMs !== null ? ` · ping ${onlineSession!.pingMs}ms` : ''}.</p>`,
      `<button class="btn danger" data-testid="pause-quit-btn">Sair da partida e da sala</button>
       <button class="btn" data-testid="pause-settings-btn">⚙️ Configurações</button>
       <button class="btn" data-testid="pause-hud-btn">🎛️ HUD</button>
       <button class="btn primary" data-testid="pause-resume-btn">▶ Continuar</button>`), 'pause-modal');
    back.querySelector('[data-testid="pause-resume-btn"]')?.addEventListener('click', () => closeModal());
    back.querySelector('[data-testid="pause-settings-btn"]')?.addEventListener('click', () => {
      settingsReturnToPause = true;
      openSettings();
    });
    back.querySelector('[data-testid="pause-hud-btn"]')?.addEventListener('click', () => {
      settingsReturnToPause = true;
      openHudEditor();
    });
    back.querySelector('[data-testid="pause-quit-btn"]')?.addEventListener('click', () => {
      closeModal();
      leaveOnlineMatchToLobby();
      toast('Você saiu da partida online. Seu personagem virou bot para os outros.');
    });
    return;
  }
  currentMatch.setPaused(true);
  const isTraining = profile?.gameMode === 'training';
  const isZombies = profile?.gameMode === 'zombies';
  const back = openModal(modalShell(isTraining ? 'Treino pausado' : isZombies ? 'Noite pausada 🧟' : 'Partida pausada', 'Pausa', `
    <p style="margin:0;font-size:13.5px;color:#cbd5e1;line-height:1.6">
      ${isOnline
        ? `Você é o <b>anfitrião</b> da sala <b>${esc(onlineSession!.code)}</b>: a partida está pausada para todos. Se sair, a partida encerra para os convidados.`
        : isTraining ? 'O treino está pausado.' : isZombies ? 'A horda está pausada neste aparelho — respire.' : 'A partida está pausada neste aparelho.'}
      Ajuste a mira que gruda, a sensibilidade ou os gráficos em Configurações e volte para a ação.</p>`,
    `<button class="btn danger" data-testid="pause-quit-btn">${isOnline ? 'Encerrar p/ todos e sair' : isTraining ? 'Sair do treino' : isZombies ? 'Abandonar a noite' : 'Sair da partida'}</button>
     <button class="btn" data-testid="pause-settings-btn">⚙️ Configurações</button>
       <button class="btn" data-testid="pause-hud-btn">🎛️ HUD</button>
     <button class="btn primary" data-testid="pause-resume-btn">▶ Continuar</button>`), 'pause-modal');
  back.querySelector('[data-testid="pause-resume-btn"]')?.addEventListener('click', () => {
    closeModal();
    currentMatch?.setPaused(false);
  });
  back.querySelector('[data-testid="pause-settings-btn"]')?.addEventListener('click', () => {
    settingsReturnToPause = true;
    openSettings();
  });
  back.querySelector('[data-testid="pause-hud-btn"]')?.addEventListener('click', () => {
    settingsReturnToPause = true;
    openHudEditor();
  });
  // tocar fora da pausa = continuar (nunca deixar pausado sem menu)
  back.addEventListener('pointerdown', (e) => {
    if (e.target === back) currentMatch?.setPaused(false);
  });
  // v53: o X da pausa também continua (antes ficava pausado sem menu)
  back.querySelectorAll('[data-close]').forEach((el) =>
    el.addEventListener('click', () => currentMatch?.setPaused(false)));
  back.querySelector('[data-testid="pause-quit-btn"]')?.addEventListener('click', () => {
    closeModal();
    if (isOnline) {
      leaveOnlineMatchToLobby();
      toast('Partida online encerrada para todos.');
      return;
    }
    currentMatch?.setPaused(false);
    currentMatch?.quit();
  });
}

/** Aplica posição/tamanho/opacidade salvos aos botões reais do HUD. */
function applyHudLayout(root: ParentNode = app): void {
  const layout = sanitizeHudLayout(settings.hudLayout);
  for (const btn of HUD_BUTTONS) {
    const el = root.querySelector(`[data-testid="${btn.testid}"]`) as HTMLElement | null;
    if (!el) continue;
    const b = layout[btn.id];
    el.style.transform = hudButtonTransform(b);
    el.style.opacity = String(b.opacity / 100);
  }
}


/** Silhueta original da arma p/ barrinha do HUD (formato do print, sem asset copiado). */
function weaponSilhouette(id: WeaponId | 'melee' | null): string {
  const paths: Record<string, string> = {
    rifle: 'M4 24 L34 21 L48 12 L54 16 L46 23 L78 20 L96 17 L97 22 L76 26 L68 38 L61 39 L63 27 L48 29 L42 40 L35 38 L38 29 L18 31 L8 36 L4 31 Z',
    xm8: 'M5 25 L30 20 L42 10 L55 12 L52 20 L82 18 L96 20 L95 26 L70 28 L64 40 L56 40 L58 29 L42 31 L36 41 L29 39 L32 30 L14 32 L6 35 Z',
    smg: 'M8 25 L38 21 L50 14 L56 19 L48 24 L76 22 L92 24 L91 29 L66 30 L61 43 L53 42 L54 31 L40 32 L34 41 L28 38 L31 31 L14 32 L8 30 Z',
    mp5: 'M7 24 L36 20 L47 12 L54 17 L46 23 L74 21 L93 23 L92 28 L65 29 L59 42 L51 41 L53 30 L39 31 L33 40 L27 37 L30 30 L13 31 L7 29 Z',
    mp40: 'M5 25 L34 22 L44 15 L50 20 L43 25 L78 23 L95 25 L94 30 L62 31 L57 44 L49 43 L50 32 L36 33 L30 41 L24 38 L27 32 L10 32 L5 29 Z',
    'mini-uzi': 'M18 22 L52 19 L70 21 L84 24 L83 29 L58 30 L54 44 L46 43 L45 31 L34 32 L29 40 L23 37 L26 30 L17 28 Z',
    pistola: 'M22 18 L72 16 L84 20 L82 27 L52 28 L48 43 L38 44 L34 29 L24 28 Z',
    escopeta: 'M3 24 L36 21 L52 16 L58 21 L50 26 L82 24 L97 26 L96 31 L66 32 L58 39 L51 36 L54 32 L38 33 L30 39 L22 35 L26 30 L8 31 L3 28 Z',
    sniper: 'M2 26 L34 23 L44 14 L58 14 L60 20 L50 24 L84 22 L98 24 L98 28 L68 29 L62 40 L55 39 L57 30 L42 31 L36 40 L29 37 L33 30 L12 31 L3 31 Z',
    melee: 'M28 38 C24 28 30 16 42 13 L44 20 C50 14 60 15 66 21 C74 20 80 27 77 35 C74 44 62 48 50 47 L34 46 C30 44 29 42 28 38 Z',
  };
  const d = paths[id ?? ''] ?? 'M18 24 L82 24 L82 30 L18 30 Z';
  return `<svg class="weapon-silhouette" viewBox="0 0 100 54" aria-hidden="true"><path d="${d}"></path></svg>`;
}

function showMatchHud(): void {
  if (!profile || !currentMatch) return;
  const match = currentMatch;
  const joySide = settings.joystickSide;
  const joySize = Math.round(126 * (settings.joystickSize / 100));
  app.innerHTML = `
  <div class="match-hud ${joySide === 'right' ? 'mirror' : ''}" data-testid="match-hud"
       style="--hud-opacity:${settings.hudOpacity / 100}">
    <div class="hurt-vignette" data-testid="hurt-vignette"></div>
    <div class="hurt-dir" data-testid="hurt-dir">▲</div>
    <div class="crosshair" data-testid="crosshair" aria-hidden="true"></div>
    <div class="scope-overlay" data-testid="scope-overlay" aria-hidden="true" style="display:none">
      <div class="scope-reticle" data-testid="scope-reticle"><i></i><b></b><span></span></div>
      <div class="scope-zoom-label" data-testid="scope-zoom-label">🔭 4x</div>
    </div>
    <div class="scope-chip" data-testid="scope-chip">🎯 Mira de ferro</div>
    <div class="hitmarker" data-testid="hitmarker" aria-hidden="true">✕</div>
    <div class="damage-layer" data-testid="damage-layer"></div>
    <div class="squad-markers" data-testid="squad-markers" aria-hidden="true"></div>
    <div class="match-banner" data-testid="match-banner"></div>

    <div class="hud-top-left">
      <canvas class="minimap" data-testid="minimap" width="512" height="512" title="Sua região vista de cima — toque para abrir o mapa grande com a ilha inteira"></canvas>
      <div class="hud-side-icons">
        <button class="mic-btn" data-testid="mic-btn" aria-label="Microfone">🎙️</button>
        <button class="side-icon" data-testid="hud-sound-btn" aria-label="Som">🔊</button>
        <button class="side-icon" data-testid="hud-marker-btn" aria-label="Marcar no mapa">📍</button>
        <button class="side-icon" data-testid="hud-chat-btn" aria-label="Chat rápido">💬</button>
      </div>
      <div class="marker-chip" data-testid="marker-chip" style="display:none"></div>
      <div class="zone-label" data-testid="zone-label">Zona em breve</div>
      <div class="allies" data-testid="allies"></div>
    </div>

    <div class="compass" data-testid="compass"><span data-testid="compass-text">N · 0°</span></div>
    <div class="cs-score" data-testid="cs-score" style="display:none"></div>
    <div class="boss-bar" data-testid="boss-bar" style="display:none">
      <b data-testid="boss-name">👹 Chefão do Cais</b>
      <div class="boss-track"><div data-testid="boss-fill"></div></div>
      <span data-testid="boss-hp"></span>
    </div>
    <div class="downed-banner" data-testid="downed-banner" style="display:none"></div>
    <div class="mode-panel buy-panel" data-testid="buy-panel" style="display:none"></div>
    ${profile.gameMode === 'training' ? `
    <div class="mode-panel training-panel" data-testid="training-panel">
      <div class="panel-head"><b>🎯 Bancada de armas</b><span>munição infinita</span></div>
      <div class="chip-row">
        ${WEAPON_IDS.map((id) => `<button class="chip-btn" data-train-weapon="${id}">${WEAPONS[id].icon} ${WEAPONS[id].name.replace(' Tempestade', '').replace(' Trovão', '').replace(' Falcão', '').replace(' Vespa', '')}</button>`).join('')}
      </div>
      <div class="panel-head"><b>🔭 Acessórios</b><span>grátis no treino</span></div>
      <div class="chip-row">
        ${ATTACHMENT_IDS.map((id) => `<button class="chip-btn" data-train-attachment="${id}">${ATTACHMENTS[id].icon} ${ATTACHMENTS[id].name}</button>`).join('')}
      </div>
      <div class="panel-head"><b>⏱️ Desafio</b><span>recordes: 30s ${fmt(profile.trainingBest30)} · 60s ${fmt(profile.trainingBest60)}</span></div>
      <div class="chip-row">
        <button class="chip-btn primary" data-train-challenge="30">▶ 30 segundos</button>
        <button class="chip-btn primary" data-train-challenge="60">▶ 60 segundos</button>
      </div>
      <div class="panel-head"><b>🎛️ Calibração da mira</b><span>salva nas configurações</span></div>
      <label class="cal-row"><span>Mira que gruda <b data-cal-val="aimAssist">${settings.aimAssist}%</b></span>
        <input type="range" min="0" max="100" value="${settings.aimAssist}" data-cal="aimAssist" aria-label="Assistência de mira" /></label>
      <label class="cal-row"><span>Sensibilidade geral <b data-cal-val="sensitivity">${settings.sensitivity}%</b></span>
        <input type="range" min="10" max="300" value="${settings.sensitivity}" data-cal="sensitivity" aria-label="Sensibilidade geral" /></label>
      <label class="cal-row"><span>Mira de ferro <b data-cal-val="sensitivityAds">${settings.sensitivityAds}%</b></span>
        <input type="range" min="10" max="300" value="${settings.sensitivityAds}" data-cal="sensitivityAds" aria-label="Sensibilidade mira de ferro" /></label>
      <label class="cal-row"><span>Luneta 2x <b data-cal-val="sensitivityScope2">${settings.sensitivityScope2}%</b></span>
        <input type="range" min="10" max="300" value="${settings.sensitivityScope2}" data-cal="sensitivityScope2" aria-label="Sensibilidade luneta 2x" /></label>
      <label class="cal-row"><span>Luneta 4x <b data-cal-val="sensitivityScope4">${settings.sensitivityScope4}%</b></span>
        <input type="range" min="10" max="300" value="${settings.sensitivityScope4}" data-cal="sensitivityScope4" aria-label="Sensibilidade luneta 4x" /></label>
      <label class="cal-row"><span>Luneta 8x <b data-cal-val="sensitivityScope8">${settings.sensitivityScope8}%</b></span>
        <input type="range" min="10" max="300" value="${settings.sensitivityScope8}" data-cal="sensitivityScope8" aria-label="Sensibilidade luneta 8x" /></label>
      <p class="panel-note">Teste 0% e depois 100%: com a mira perto do alvo, o tiro é puxado e a câmera desacelera grudando.</p>
    </div>` : ''}

    <div class="hud-top-right">
      <div class="counter-box" data-testid="counter-box">
        <span data-testid="alive-chip">VIVOS <b>50</b></span>
        <span class="kills" data-testid="kills-chip">ABATES <b>0</b></span>
        <span data-testid="online-chip" style="display:none">🌐</span>
      </div>
      ${settings.showFps ? '<span class="hud-chip" data-testid="fps">-- FPS</span>' : ''}
      ${profile.gameMode === 'training' ? '<button class="icon-btn" data-testid="training-toggle" aria-label="Painel do treino">🎯</button>' : ''}
      <button class="icon-btn" data-testid="pause-btn" aria-label="Pausar">⏸</button>
    </div>

    <div class="kill-feed" data-testid="kill-feed"></div>
    <div class="big-map" data-testid="big-map" style="display:none">
      <div class="big-map-head">
        <b>🗺️ ILHA BERMUDA</b>
        <span>Toque em qualquer canto para marcar e traçar a rota · toque na marca para remover · arraste para mover</span>
        <div class="big-map-actions">
          <button data-testid="big-map-zoom-out" aria-label="Diminuir zoom">−</button>
          <button data-testid="big-map-zoom-in" aria-label="Aumentar zoom">＋</button>
          <button data-testid="big-map-clear">Remover marca</button>
          <button data-testid="big-map-close">Fechar ✕</button>
        </div>
      </div>
      <canvas data-testid="big-map-canvas" width="1145" height="800"></canvas>
      <div class="big-map-foot" data-testid="big-map-foot">Equipe verde · zona azul/amarela · rota do avião tracejada · sua marca amarela</div>
    </div>

    <div class="phase-overlay" data-testid="phase-overlay">
      <div class="phase-card">
        <b data-testid="phase-title">Preparando a partida...</b>
        <span data-testid="phase-sub">50 sobreviventes entrando na partida</span>
        <div class="plane-stats" data-testid="plane-stats"></div>
        <div class="plane-route"><div data-testid="plane-route-fill"></div></div>
        <button class="btn-jump-plane ready font-display" data-testid="ready-prep-btn">✅ Estou pronto</button>
        <button class="btn-jump-plane font-display" data-testid="jump-plane-btn">🪂 Pular</button>
        <button class="btn-jump-plane chute font-display" data-testid="chute-btn">Abrir paraquedas</button>
      </div>
    </div>

    <button class="pickup-btn" data-testid="pickup-btn"></button>
    <button class="context-btn" data-testid="context-btn"></button>
    <div class="launcher-aim-chip" data-testid="launcher-aim-chip" style="display:none"></div>
    <button class="context-btn launcher-cancel" data-testid="launcher-cancel-btn" style="display:none">✕ Cancelar</button>
    <button class="context-btn zombie-action" data-testid="revive-btn" style="display:none">🆘 Segure para resgatar</button>
    <button class="context-btn zombie-action repair" data-testid="repair-btn" style="display:none">🔨 Segure para reparar</button>
    <button class="context-btn zombie-action shop" data-testid="zombie-shop-btn" style="display:none">🛒 Estação de compra</button>
    <div class="vehicle-chip" data-testid="vehicle-chip"></div>

    <div class="hud-bottom-left">
      <div class="vitals">
        <div class="helmet-chip" data-testid="helmet-chip">🪖 Sem capacete</div>
        <div class="shield-bar"><div data-testid="shield-fill"></div></div>
        <div class="hp-bar"><div data-testid="hp-fill"></div><span data-testid="hp-text">200</span></div>
      </div>
      <div class="joy ${joySide}" data-testid="joystick" style="width:${joySize}px;height:${joySize}px">
        <div class="nub" data-testid="joystick-nub"></div>
      </div>
    </div>

    <!-- HUD: 2 armas principais AR/SMG + último slot pistola/Mini Uzi; soco é botão separado -->
    <div class="weapon-stack" data-testid="weapon-stack" aria-label="Selecionador de armas">
      <div class="ammo-box" data-testid="ammo-box">
        <b data-testid="ammo-text"><i data-testid="ammo-mag">20</i><small data-testid="ammo-reserve">/100</small></b>
        <span class="weapon-selector-meta"><span class="fire-mode" data-testid="fire-mode">AUTO</span><span data-testid="weapon-name">Mini Uzi</span></span>
        <span class="ammo-weapon" data-testid="ammo-weapon"></span>
        <span class="weapon-selector-bar" aria-hidden="true"><i data-testid="ammo-bar-fill"></i></span>
      </div>
      <button class="weapon-slot stacked" data-testid="slot-0" aria-label="Arma principal 1: AR ou SMG"></button>
      <button class="weapon-slot stacked" data-testid="slot-1" aria-label="Arma principal 2: AR ou SMG"></button>
      <button class="weapon-slot stacked sidearm" data-testid="slot-2" aria-label="Último slot: pistola ou Mini Uzi"></button>
    </div>
    <div class="weapon-bar item-bar">
      <button class="weapon-slot item" data-testid="grenade-btn" aria-label="Granada: segure para mirar o arco, solte para arremessar">💣<span data-testid="grenade-count">0</span><em>Item</em></button>
      <button class="weapon-slot item" data-testid="wall-btn" aria-label="Colocar parede de gel">🧊<span data-testid="wall-count">1</span><small class="wall-timer" data-testid="wall-timer"></small><em>Item</em></button>
      <button class="weapon-slot item locked" aria-label="Item bloqueado">🔒<em>Item</em></button>
      <button class="weapon-slot item empty-item" aria-label="Item vazio"><em>Item</em></button>
    </div>

    <div class="heli-controls" data-testid="heli-controls" style="display:none">
      <button class="act heli-btn up" data-testid="heli-up-btn" aria-label="Subir helicóptero">⬆<small>Subir</small></button>
      <button class="act heli-btn down" data-testid="heli-down-btn" aria-label="Descer helicóptero">⬇<small>Descer</small></button>
      <div class="heli-alt" data-testid="heli-alt">🚁 0m</div>
    </div>

    <div class="swim-controls" data-testid="swim-controls" style="display:none">
      <button class="act swim-btn" data-testid="swim-up-btn" aria-label="Subir à superfície">⬆<small>Subir</small></button>
      <button class="act swim-btn" data-testid="swim-down-btn" aria-label="Mergulhar">⬇<small>Mergulhar</small></button>
      <div class="oxygen-bar" data-testid="oxygen-bar"><div data-testid="oxygen-fill"></div><span>🫧</span></div>
    </div>

    <div class="hud-actions">
      <button class="act small" data-testid="ability-btn" aria-label="Habilidade ativa" style="display:none">📡<span data-testid="ability-cd"></span></button>
      <button class="act small" data-testid="heal-btn" aria-label="Usar kit médico">🩹<span data-testid="medkit-count">0</span></button>
      <button class="act small" data-testid="reload-btn" aria-label="Recarregar">↻</button>
      <button class="act small" data-testid="scope-btn" aria-label="Mirar">🔭</button>
      <button class="act small" data-testid="prone-btn" aria-label="Deitar">🧎</button>
      <button class="act small" data-testid="crouch-btn" aria-label="Agachar">⬇</button>
      <button class="act small" data-testid="sprint-btn" aria-label="Corrida automática: toque para ligar ou desligar" aria-pressed="false">🏃<small>AUTO</small></button>
      <button class="act medium" data-testid="punch-btn" aria-label="Dar soco">👊</button>
      <button class="act medium" data-testid="jump-btn" aria-label="Pular">⬆</button>
      <button class="act fire" data-testid="fire-btn" aria-label="Atirar"><span class="fire-bullet" aria-hidden="true"></span></button>
    </div>
  </div>`;

  const hud = app.querySelector('.match-hud') as HTMLDivElement;
  applyHudLayout(hud);
  applyHudPrefs(hud);
  const bindPress = (testid: string, down: () => void, up?: () => void): void => {
    const el = app.querySelector(`[data-testid="${testid}"]`) as HTMLButtonElement | null;
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); audio.unlock(); down(); });
    if (up) {
      el.addEventListener('pointerup', up);
      el.addEventListener('pointerleave', up);
      el.addEventListener('pointercancel', up);
    }
  };
  bindPress('pause-btn', () => { audio.click(); openPause(); });
  // Mapa grande: toque no minimapa abre; toque marca; arrastar move; zoom +/-
  const bigMap = app.querySelector('[data-testid="big-map"]') as HTMLDivElement | null;
  const bigCanvas = app.querySelector('[data-testid="big-map-canvas"]') as HTMLCanvasElement | null;
  const openBigMap = (): void => {
    if (!bigMap) return;
    bigMap.style.display = 'flex';
    if (lastSnapshot) drawBigMap(lastSnapshot);
  };
  app.querySelector('[data-testid="minimap"]')?.addEventListener('pointerdown', (e) => {
    e.preventDefault(); audio.unlock(); audio.click(); openBigMap();
  });
  bindPress('big-map-close', () => { if (bigMap) bigMap.style.display = 'none'; });
  bindPress('big-map-zoom-in', () => {
    bigMapZoom = Math.min(4, bigMapZoom * 1.4);
    if (lastSnapshot) drawBigMap(lastSnapshot);
  });
  bindPress('big-map-zoom-out', () => {
    bigMapZoom = Math.max(1, bigMapZoom / 1.4);
    if (lastSnapshot) drawBigMap(lastSnapshot);
  });
  bindPress('big-map-clear', () => {
    mapMarker = null; markerRouteCache = null;
    toast('📍 Marca removida do mapa.');
    if (lastSnapshot) { drawBigMap(lastSnapshot); updateMatchHud(lastSnapshot); }
  });
  if (bigCanvas) {
    // v52: a marca entra JÁ no pointerdown (antes só no pointerup, e o
    // arrasto de câmera do HUD capturava o ponteiro e roubava esse
    // pointerup — apertar no canto não marcava nada). Arrastar de
    // verdade (>12px) desfaz a marca do toque e vira pan do mapa.
    // Toque em cima da marca existente remove ao soltar.
    let drag: {
      id: number; x: number; y: number; moved: boolean;
      prevMarker: { x: number; z: number } | null;
      markedOnDown: boolean; removeOnUp: boolean;
    } | null = null;
    const tapWorld = (e: PointerEvent): { x: number; z: number } =>
      bigMapTapToWorld(bigCanvas.getBoundingClientRect(),
        e.clientX, e.clientY, bigMapCenter, bigMapZoom);
    const announceMarker = (): void => {
      const route = lastSnapshot ? currentMarkerRoute(lastSnapshot) : null;
      toast(route
        ? `📍 Marcado! ${Math.round(route.straightM)}m de distância · rota ${Math.round(route.routeM)}m${route.mostlyRoad ? ' pelo asfalto' : ''}`
        : '📍 Ponto marcado no mapa!');
    };
    bigCanvas.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const point = tapWorld(e);
      const onMarker = Boolean(mapMarker
        && Math.hypot(mapMarker.x - point.x, mapMarker.z - point.z) < 22 / bigMapZoom);
      drag = {
        id: e.pointerId, x: e.clientX, y: e.clientY, moved: false,
        prevMarker: mapMarker, markedOnDown: !onMarker, removeOnUp: onMarker,
      };
      if (!onMarker) {
        mapMarker = point; markerRouteCache = null;
        if (lastSnapshot) { drawBigMap(lastSnapshot); updateMatchHud(lastSnapshot); }
      }
      try { bigCanvas.setPointerCapture(e.pointerId); } catch { /* WebView antiga */ }
    });
    bigCanvas.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault(); e.stopPropagation();
      const dx = e.clientX - drag.x; const dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 12) {
        drag.moved = true;
        if (drag.markedOnDown) { // era pan, não marca: volta a anterior
          mapMarker = drag.prevMarker; markerRouteCache = null;
        }
        drag.removeOnUp = false;
      }
      if (drag.moved) {
        const r = bigCanvas.getBoundingClientRect();
        const { viewW, viewH } = bigMapViewSize(bigMapZoom);
        bigMapCenter.x -= (dx / r.width) * viewW;
        bigMapCenter.z -= (dy / r.height) * viewH;
        drag.x = e.clientX; drag.y = e.clientY;
        if (lastSnapshot) drawBigMap(lastSnapshot);
      }
    });
    const finishTap = (e: PointerEvent): void => {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault(); e.stopPropagation();
      const wasDrag = drag.moved;
      const remove = drag.removeOnUp && !wasDrag;
      const marked = drag.markedOnDown && !wasDrag;
      drag = null;
      if (remove) {
        mapMarker = null; markerRouteCache = null;
        toast('📍 Marca removida do mapa.');
      } else if (marked) {
        announceMarker(); // já marcado no pointerdown; aqui só avisa
      }
      if (lastSnapshot) { drawBigMap(lastSnapshot); updateMatchHud(lastSnapshot); }
    };
    bigCanvas.addEventListener('pointerup', finishTap);
    bigCanvas.addEventListener('pointercancel', finishTap);
  }
  // Microfone: botão movimentável no editor; voz online ainda não existe,
  // então ele só alterna o estado visual e avisa com honestidade.
  bindPress('mic-btn', () => {
    const el = app.querySelector('[data-testid="mic-btn"]') as HTMLButtonElement | null;
    const on = el?.classList.toggle('on');
    if (el) el.textContent = on ? '🎙️' : '🔇';
    toast(on ? '🎙️ Microfone ligado (voz online ainda não implementada)' : '🔇 Microfone desligado');
  });
  bindPress('hud-sound-btn', () => {
    settings.muted = !settings.muted; saveSettings(settings); audio.apply(settings);
    toast(settings.muted ? '🔇 Som desligado' : '🔊 Som ligado');
  });
  bindPress('hud-marker-btn', () => openBigMap());
  bindPress('hud-chat-btn', () => toast('💬 Chat rápido: use o microfone/equipe no online'));
  bindPress('ready-prep-btn', () => match.markReady());
  bindPress('jump-plane-btn', () => match.jumpFromPlane());
  bindPress('chute-btn', () => match.deployChute());
  bindPress('pickup-btn', () => match.pickup());
  bindPress('context-btn', () => match.interact());
  bindPress('launcher-cancel-btn', () => match.cancelLauncherAim());
  bindPress('revive-btn', () => match.setReviving(true), () => match.setReviving(false));
  bindPress('repair-btn', () => match.setRepairing(true), () => match.setRepairing(false));
  bindPress('zombie-shop-btn', () => {
    zombieShopOpen = !zombieShopOpen;
    buyPanelSignature = '';
    if (lastSnapshot) updateMatchHud(lastSnapshot);
  });
  bindPress('wall-btn', () => match.placeWall());
  const grenadeBtn = app.querySelector('[data-testid="grenade-btn"]') as HTMLButtonElement;
  grenadeBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    match.setGrenadeAim(true);
  });
  const grenadeRelease = (): void => { match.throwGrenade(); };
  grenadeBtn.addEventListener('pointerup', grenadeRelease);
  grenadeBtn.addEventListener('pointercancel', () => match.setGrenadeAim(false));
  // Botão de atirar FIXO: aperta e arrasta pra cima pra subir a mira
  // pra capa (headshot), sem o botão sair do lugar nem soltar o tiro.
  const fireBtnEl = app.querySelector('[data-testid="fire-btn"]') as HTMLButtonElement | null;
  if (fireBtnEl) {
    let fireId: number | null = null; let fx = 0; let fy = 0;
    fireBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault(); audio.unlock();
      fireId = e.pointerId; fx = e.clientX; fy = e.clientY;
      try { fireBtnEl.setPointerCapture(e.pointerId); } catch { /* WebView antiga */ }
      fireBtnEl.classList.add('firing');
      match.setFiring(true);
    });
    fireBtnEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== fireId) return;
      e.preventDefault();
      // v42: eventos coalescidos do toque a 120Hz, sem perder caminho
      const evs = typeof e.getCoalescedEvents === 'function'
        ? e.getCoalescedEvents() : [e];
      for (const ev of evs.length ? evs : [e]) {
        // arrastar pra cima (dy negativo) sobe a mira; botão fica parado
        match.look(ev.clientX - fx, ev.clientY - fy, { fireDrag: true });
        fx = ev.clientX; fy = ev.clientY;
      }
    });
    const fireEnd = (e: PointerEvent): void => {
      if (e.pointerId !== fireId) return;
      fireId = null;
      fireBtnEl.classList.remove('firing');
      match.setFiring(false);
    };
    fireBtnEl.addEventListener('pointerup', fireEnd);
    fireBtnEl.addEventListener('pointercancel', fireEnd);
    fireBtnEl.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  bindPress('scope-btn', () => match.toggleScope());
  bindPress('reload-btn', () => match.reload());
  bindPress('heal-btn', () => match.heal());
  bindPress('ability-btn', () => match.useAbility());
  bindPress('crouch-btn', () => match.toggleCrouch());
  bindPress('prone-btn', () => match.toggleProne());
  bindPress('jump-btn', () => match.queueJump());
  bindPress('punch-btn', () => match.punch());
  bindPress('heli-up-btn', () => match.setHeliVert(1), () => match.setHeliVert(0));
  bindPress('heli-down-btn', () => match.setHeliVert(-1), () => match.setHeliVert(0));
  bindPress('swim-up-btn', () => match.setSwimVert(1), () => match.setSwimVert(0));
  bindPress('swim-down-btn', () => match.setSwimVert(-1), () => match.setSwimVert(0));
  bindPress('slot-0', () => match.switchWeapon(0));
  bindPress('slot-1', () => match.switchWeapon(1));
  bindPress('slot-2', () => match.switchWeapon(2));
  hud.addEventListener('wheel', (e) => {
    if (!lastSnapshot || lastSnapshot.phase !== 'ground') return;
    const dir = e.deltaY > 0 ? 1 : -1;
    for (let step = 1; step <= 4; step++) {
      const idx = (lastSnapshot.activeSlot + dir * step + 8) % 4;
      if (idx === 3 || lastSnapshot.slots[idx]) { match.switchWeapon(idx); break; }
    }
  }, { passive: true });
  const sprintBtn = app.querySelector('[data-testid="sprint-btn"]') as HTMLButtonElement;
  sprintBtn.addEventListener('click', () => {
    // v46: toque liga a corrida automática; toque de novo desliga.
    match.toggleAutoSprint();
  });

  // painéis Parte 4: bancada/calibração do treino
  hud.querySelectorAll('[data-train-weapon]').forEach((el) =>
    el.addEventListener('click', () => {
      audio.unlock(); audio.click();
      match.trainingGiveWeapon((el as HTMLElement).dataset.trainWeapon as typeof WEAPON_IDS[number]);
    }));
  hud.querySelectorAll('[data-train-attachment]').forEach((el) =>
    el.addEventListener('click', () => {
      audio.unlock();
      match.trainingToggleAttachment((el as HTMLElement).dataset.trainAttachment as typeof ATTACHMENT_IDS[number]);
    }));
  hud.querySelectorAll('[data-train-challenge]').forEach((el) =>
    el.addEventListener('click', () => {
      audio.unlock(); audio.click();
      match.startTrainingChallenge(Number((el as HTMLElement).dataset.trainChallenge));
    }));
  hud.querySelectorAll('[data-cal]').forEach((el) =>
    el.addEventListener('input', () => {
      const input = el as HTMLInputElement;
      const key = input.dataset.cal as 'aimAssist' | 'sensitivity' | 'sensitivityAds' | 'sensitivityScope2' | 'sensitivityScope4' | 'sensitivityScope8';
      settings[key] = Number(input.value);
      saveSettings(settings);
      const val = hud.querySelector(`[data-cal-val="${key}"]`);
      if (val) val.textContent = `${input.value}%`;
    }));
  const trainingToggle = hud.querySelector('[data-testid="training-toggle"]');
  trainingToggle?.addEventListener('click', () => {
    const panel = hud.querySelector('[data-testid="training-panel"]') as HTMLDivElement | null;
    if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });

  // joystick
  const joy = app.querySelector('[data-testid="joystick"]') as HTMLDivElement;
  const nub = app.querySelector('[data-testid="joystick-nub"]') as HTMLDivElement;
  let joyId: number | null = null;
  const joyMove = (e: PointerEvent): void => {
    const r = joy.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    match.setMove(dx, -dy);
    nub.style.transform = `translate(calc(-50% + ${dx * r.width * 0.32}px), calc(-50% + ${dy * r.height * 0.32}px))`;
  };
  joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); joyMove(e); });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) joyMove(e); });
  const joyEnd = (): void => {
    joyId = null;
    match.setMove(0, 0);
    nub.style.transform = 'translate(-50%,-50%)';
  };
  joy.addEventListener('pointerup', joyEnd);
  joy.addEventListener('pointercancel', joyEnd);

  // arrastar gira a câmera/mira
  let lookId: number | null = null;
  let lx = 0; let ly = 0;
  hud.addEventListener('pointerdown', (e) => {
    if (lookId !== null) return;
    if ((e.target as HTMLElement).closest('button, input, select, textarea, a, form, .joy, .minimap, .mode-panel, .weapon-bar, .big-map')) return; // v52: mapa grande tem o próprio toque; capturar aqui roubava o pointerup e a marca nunca entrava
    lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
    try { hud.setPointerCapture(e.pointerId); } catch { /* WebView antiga */ }
  });
  hud.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    const evs = typeof e.getCoalescedEvents === 'function'
      ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) {
      match.look(ev.clientX - lx, ev.clientY - ly);
      lx = ev.clientX; ly = ev.clientY;
    }
  });
  const lookEnd = (e: PointerEvent): void => { if (e.pointerId === lookId) lookId = null; };
  hud.addEventListener('pointerup', lookEnd);
  hud.addEventListener('pointercancel', lookEnd);

  // teclado (testes no PC; no celular é toque)
  const keys = new Set<string>();
  const applyKeys = (): void => {
    if (!currentMatch) return;
    match.setMove(
      (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
      (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
    );
    match.setSprint(keys.has('ShiftLeft') || keys.has('ShiftRight'));
  };
  window.onkeydown = (e) => {
    const tgt = e.target as HTMLElement | null; // v53
    if (currentMatch !== match || tgt?.closest('input, textarea, select')) return;
    keys.add(e.code);
    if (e.code === 'Space') {
      if ((lastSnapshot?.driving?.kind === 'helicopter' || lastSnapshot?.driving?.kind === 'fighter')) match.setHeliVert(1);
      else { match.queueJump(); match.jumpFromPlane(); }
    }
    if (e.code === 'KeyC' && (lastSnapshot?.driving?.kind === 'helicopter' || lastSnapshot?.driving?.kind === 'fighter')) match.setHeliVert(-1);
    if (e.code === 'KeyF') match.setFiring(true);
    if (e.code === 'KeyE') {
      if (lastSnapshot?.zombie?.nearStation) {
        zombieShopOpen = !zombieShopOpen;
        buyPanelSignature = '';
        if (lastSnapshot) updateMatchHud(lastSnapshot);
      } else if (lastSnapshot?.context) match.interact();
      else match.pickup();
    }
    if (e.code === 'KeyV') { match.setReviving(true); match.setRepairing(true); }
    if (e.code === 'KeyG') match.throwGrenade();
    if (e.code === 'KeyB') match.placeWall();
    if (e.code === 'KeyR') match.reload();
    if (e.code === 'KeyH') match.heal();
    if (e.code === 'KeyQ') match.useAbility();
    if (e.code === 'KeyC') match.toggleCrouch();
    if (e.code === 'ControlLeft') { match.setSwimVert(-1); match.setHeliVert(-1); }
    if (e.code === 'KeyX') match.punch();
    if (e.code === 'Digit1') match.switchWeapon(0);
    if (e.code === 'Digit2') match.switchWeapon(1);
    if (e.code === 'Digit3') match.switchWeapon(2);
    if (e.code === 'Digit4') match.switchWeapon(3);
    applyKeys();
  };
  window.onkeyup = (e) => {
    if (currentMatch !== match) return; // v53
    keys.delete(e.code);
    if (e.code === 'KeyF') match.setFiring(false);
    if (e.code === 'KeyV') { match.setReviving(false); match.setRepairing(false); }
    if (e.code === 'Space' || e.code === 'KeyC' || e.code === 'ControlLeft') {
      match.setHeliVert(0); match.setSwimVert(0);
    }
    applyKeys();
  };
}

const hudHtmlCache = new WeakMap<Element, string>();
function setHudHtml(el: Element | null, html: string): void {
  if (!el || hudHtmlCache.get(el) === html) return; // sem reflow à toa (perf)
  hudHtmlCache.set(el, html);
  (el as HTMLElement).innerHTML = html;
}

function updateMatchHud(s: MatchSnapshot): void {
  const hud = app.querySelector('[data-testid="match-hud"]');
  if (!hud) return;
  const setText = (testid: string, text: string): void => {
    const el = hud.querySelector(`[data-testid="${testid}"]`);
    if (el && el.textContent !== text) el.textContent = text;
  };
  if (s.gameMode === 'cs' && s.cs) {
    setText('alive-chip', `⚔️ ${s.cs.aliveUs} x ${s.cs.aliveThem} vivos`);
    setText('kills-chip', `💀 ${s.kills} · 🪙 ${fmt(s.cs.coins)}`);
    setText('zone-label', s.cs.phase === 'buy'
      ? `🛒 Compra: ${Math.ceil(s.cs.timer)}s`
      : s.cs.phase === 'fight' ? `⏱️ Round ${s.cs.round}: ${Math.ceil(s.cs.timer)}s`
      : s.cs.phase === 'roundEnd' ? '🏁 Fim do round' : '⚔️ Contra Squad');
  } else if (s.gameMode === 'zombies' && s.zombie) {
    const z = s.zombie;
    setText('alive-chip', `🧟 Onda ${z.wave}${z.endless ? ' ♾️' : '/10'} · ${z.remaining} restantes`);
    setText('kills-chip', `💀 ${s.kills} · ⭐ ${fmt(z.points)} pts`);
    setText('zone-label', z.phase === 'break'
      ? `🌙 Pausa: onda ${z.wave + (z.wave === 1 && z.remaining === 0 ? 0 : 1)} em ${Math.ceil(z.timer)}s — compre/repare/cure`
      : z.phase === 'wave'
        ? `🧟 ${z.difficultyName} · barricadas 🪵O ${z.barricades[0]?.hp ?? 0} · 🪵L ${z.barricades[1]?.hp ?? 0}`
        : '🚁 Fim da noite');
  } else if (s.gameMode === 'training' && s.training) {
    setText('alive-chip', `🎯 ${fmt(s.training.score)} pontos`);
    setText('kills-chip', `✔ ${s.training.hits}/${s.training.shots} · ${s.training.accuracy}%`);
    setText('zone-label', s.training.challengeActive
      ? `⏱️ Desafio: ${Math.ceil(s.training.challengeLeft)}s`
      : '🎯 Treino livre — painel à direita');
  } else {
    setText('alive-chip', `VIVOS ${s.alive}`);
    setText('kills-chip', `ABATES ${s.kills}`);
    setText('zone-label', s.zone.outside ? '⚠️ FORA DA ZONA!' : s.zone.label);
  }
  updateModePanels(s, hud);
  const onlineChip = hud.querySelector('[data-testid="online-chip"]') as HTMLSpanElement | null;
  if (onlineChip) {
    if (s.online) {
      onlineChip.style.display = '';
      const connected = s.online.players.filter((pl) => pl.connected).length;
      onlineChip.textContent = s.online.role === 'host'
        ? `🌐 ${s.online.code} · anfitrião · ${connected} online`
        : `🌐 ${s.online.code} · ${s.online.pingMs !== null ? `${s.online.pingMs}ms` : 'conectando'} · ${connected} online`;
    } else {
      onlineChip.style.display = 'none';
    }
  }
  setText('hp-text', String(s.hp));
  setText('medkit-count', String(s.medkits));
  const abilityBtn = hud.querySelector('[data-testid="ability-btn"]') as HTMLButtonElement | null;
  if (abilityBtn) {
    abilityBtn.style.display = s.ability ? 'grid' : 'none';
    if (s.ability) {
      abilityBtn.classList.toggle('on', s.ability.activeLeft > 0);
      setText('ability-cd', s.ability.activeLeft > 0 ? `${s.ability.activeLeft}s` : s.ability.cooldownLeft > 0 ? `${s.ability.cooldownLeft}` : 'PRONTO');
    }
  }
  setText('grenade-count', String(s.grenades));
  setText('wall-count', `${s.walls}/4`);
  const swimControls = hud.querySelector('[data-testid="swim-controls"]') as HTMLDivElement | null;
  if (swimControls) swimControls.style.display = s.swimming ? 'flex' : 'none';
  const oxygenFill = hud.querySelector('[data-testid="oxygen-fill"]') as HTMLDivElement | null;
  if (oxygenFill) {
    oxygenFill.style.width = `${s.oxygen}%`;
    oxygenFill.style.background = s.oxygen > 35 ? '#38bdf8' : '#ef4444';
  }
  setText('wall-timer', s.wallRechargeLeft > 0 ? `🧊 +1 em ${s.wallRechargeLeft}s` : '🧊 cheio');
  setText('helmet-chip', `${s.helmetLevel > 0 ? `🪖 Capacete Nv.${s.helmetLevel}` : '🪖 Sem capacete'} · ${s.vestLevel > 0 ? `🦺 Colete Nv.${s.vestLevel}` : '🦺 Sem colete'}`);
  setText('scope-chip', s.scopeLabel);
  const scopeOverlay = hud.querySelector('[data-testid="scope-overlay"]') as HTMLDivElement | null;
  if (scopeOverlay) {
    scopeOverlay.style.display = s.scoped ? 'block' : 'none';
    scopeOverlay.dataset.zoom = String(s.scopeZoom);
    scopeOverlay.dataset.reticle = s.reticle;
    const zl = scopeOverlay.querySelector('[data-testid="scope-zoom-label"]');
    if (zl) zl.textContent = s.scopeZoom > 0 ? `🔭 ${s.scopeZoom}x` : '🎯 Mira de ferro';
  }
  const hpFill = hud.querySelector('[data-testid="hp-fill"]') as HTMLDivElement | null;
  if (hpFill) {
    hpFill.style.width = `${(s.hp / 200) * 100}%`;
    hpFill.style.background = s.hp > 90 ? '#4ade80' : s.hp > 40 ? '#facc15' : '#ef4444';
  }
  const shieldFill = hud.querySelector('[data-testid="shield-fill"]') as HTMLDivElement | null;
  if (shieldFill) shieldFill.style.width = `${s.shield}%`;

  const active = s.slots[s.activeSlot];
  const melee = s.activeSlot === 3;
  // Barrinha no formato do print: munição grande, AUTO/SEMI, silhueta
  // da arma ativa; 2 principais + pistola/Mini Uzi; soco separado.
  setText('ammo-mag', melee ? '∞' : active ? String(active.ammo) : '—');
  setText('ammo-reserve', melee ? '' : active ? `/${active.reserve}` : '');
  const ammoBar = hud.querySelector('[data-testid="ammo-bar-fill"]') as HTMLElement | null;
  if (ammoBar) {
    const cap = active ? Math.max(1, WEAPONS[active.id].magazine) : 1;
    ammoBar.style.width = melee ? '100%' : active ? `${Math.max(0, Math.min(100, active.ammo / cap * 100))}%` : '0%';
  }
  const ammoBox = hud.querySelector('[data-testid="ammo-box"]') as HTMLElement | null;
  if (ammoBox) ammoBox.setAttribute('aria-label', melee
    ? 'Corpo a corpo, munição infinita'
    : active ? `${active.name}, ${active.ammo} no pente, ${active.reserve} de reserva` : 'Sem arma');
  setText('fire-mode', s.drawing ? 'SACANDO' : s.reloading ? 'RECARREGANDO'
    : melee ? 'CORPO A CORPO' : active ? (active.auto ? 'AUTO' : 'SEMI') : '—');
  const ammoWeapon = hud.querySelector('[data-testid="ammo-weapon"]') as HTMLSpanElement | null;
  if (ammoWeapon) {
    const silhouette = weaponSilhouette(melee ? 'melee' : active?.id ?? null);
    if (ammoWeapon.innerHTML !== silhouette) ammoWeapon.innerHTML = silhouette;
  }
  setText('weapon-name', s.healing ? 'Usando kit...' : melee ? 'Soco' : active ? active.name : 'Sem arma · ache loot');
  hud.querySelector('[data-testid="weapon-stack"]')?.classList.toggle('drawing', s.drawing);
  const sprintHudBtn = hud.querySelector('[data-testid="sprint-btn"]') as HTMLButtonElement | null;
  if (sprintHudBtn) {
    sprintHudBtn.classList.toggle('on', s.autoSprint);
    sprintHudBtn.setAttribute('aria-pressed', String(s.autoSprint));
    sprintHudBtn.title = s.autoSprint
      ? 'Corrida automática ligada — toque para parar'
      : 'Corrida automática — toque para correr';
  }
  for (let i = 0; i < 3; i++) {
    const slotEl = hud.querySelector(`[data-testid="slot-${i}"]`) as HTMLButtonElement | null;
    if (!slotEl) continue;
    const slot = s.slots[i];
    const magPct = slot ? Math.max(0, Math.min(100, slot.ammo / Math.max(1, WEAPONS[slot.id].magazine) * 100)) : 0;
    setHudHtml(slotEl, slot
      ? `${weaponSilhouette(slot.id)}<span class="slot-reserve">${slot.reserve}</span><span class="weapon-selector-bar" aria-hidden="true"><i style="width:${magPct}%"></i></span>`
      : `<span class="slot-reserve empty">—</span><span class="weapon-selector-bar" aria-hidden="true"><i style="width:0%"></i></span>`);
    slotEl.classList.toggle('on', s.activeSlot === i && Boolean(slot));
    slotEl.classList.toggle('empty', !slot);
    slotEl.setAttribute('aria-pressed', String(s.activeSlot === i && Boolean(slot)));
    const slotLabel = i === 2 ? 'Último slot, pistola ou Mini Uzi' : `Arma principal ${i + 1}, AR ou SMG`;
    slotEl.setAttribute('aria-label', slot
      ? `${slotLabel}: ${slot.name}, ${slot.ammo} no pente, ${slot.reserve} de reserva. Toque para trocar`
      : `${slotLabel} vazio`);
  }
  const fireBtn = hud.querySelector('[data-testid="fire-btn"]') as HTMLButtonElement | null;
  if (fireBtn) {
    // Não trocar textContent: isso apagava a bala desenhada do botão.
    fireBtn.classList.toggle('melee', melee);
    fireBtn.setAttribute('aria-label', melee ? 'Socar' : 'Atirar');
  }
  const scopeBtn = hud.querySelector('[data-testid="scope-btn"]');
  scopeBtn?.classList.toggle('on', s.scoped);
  hud.querySelector('[data-testid="crouch-btn"]')?.classList.toggle('on', s.stance === 'crouch');
  hud.querySelector('[data-testid="prone-btn"]')?.classList.toggle('on', s.stance === 'prone');
  const crosshair = hud.querySelector('[data-testid="crosshair"]') as HTMLDivElement | null;
  if (crosshair) {
    crosshair.style.display = s.phase === 'ground' && !s.driving && !s.ziplining && !s.scoped ? 'block' : 'none';
    crosshair.classList.toggle('scoped', s.scoped);
    // Mira dinâmica: abre correndo/atirando, fecha parado/agachado.
    const crossPx = Math.max(16, Math.min(58, 16 + s.aimSpread * 850 + (s.sprinting ? 8 : 0)));
    crosshair.style.width = `${crossPx}px`;
    crosshair.style.height = `${crossPx}px`;
  }

  const pickupBtn = hud.querySelector('[data-testid="pickup-btn"]') as HTMLButtonElement | null;
  if (pickupBtn) {
    pickupBtn.style.display = s.prompt ? 'block' : 'none';
    if (s.prompt) pickupBtn.textContent = `✋ Pegar ${s.prompt}`;
  }

  const contextBtn = hud.querySelector('[data-testid="context-btn"]') as HTMLButtonElement | null;
  if (contextBtn) {
    contextBtn.style.display = s.context ? 'block' : 'none';
    contextBtn.classList.toggle('launcher-launch', s.context?.kind === 'launcherLaunch');
    if (s.context) contextBtn.textContent = s.context.label;
  }
  const launcherChip = hud.querySelector('[data-testid="launcher-aim-chip"]') as HTMLDivElement | null;
  if (launcherChip) {
    launcherChip.style.display = s.launcherAim ? 'block' : 'none';
    if (s.launcherAim) {
      launcherChip.textContent =
        `🎯 Apontando · ${s.launcherAim.angleDeg}° · pouso a ${s.launcherAim.distance}m · arraste para mirar`;
    }
  }
  const launcherCancel = hud.querySelector('[data-testid="launcher-cancel-btn"]') as HTMLButtonElement | null;
  if (launcherCancel) launcherCancel.style.display = s.launcherAim ? 'block' : 'none';
  const vehicleChip = hud.querySelector('[data-testid="vehicle-chip"]') as HTMLDivElement | null;
  if (vehicleChip) {
    vehicleChip.style.display = s.driving ? 'block' : 'none';
    if (s.driving) {
      vehicleChip.textContent = s.driving.kind === 'fighter'
        ? `✈️ ${s.driving.name} · ${s.driving.speedKmh} km/h · altitude ${s.driving.altitude ?? 0}m · canhão no botão de atirar · ❤️ ${s.driving.hp}/${s.driving.maxHp}`
        : s.driving.kind === 'helicopter'
        ? `🚁 ${s.driving.name} · ${s.driving.speedKmh} km/h · altitude ${s.driving.altitude ?? 0}m · rotor ${s.driving.rotor ?? 0}% · ❤️ ${s.driving.hp}/${s.driving.maxHp}`
        : `${s.driving.kind === 'boat' ? '🚤' : s.driving.kind === 'moto' ? '🏍️' : '🚗'} ${s.driving.name} · ${s.driving.speedKmh} km/h · ❤️ ${s.driving.hp}/${s.driving.maxHp}`;
    }
  }
  const heliControls = hud.querySelector('[data-testid="heli-controls"]') as HTMLDivElement | null;
  if (heliControls) {
    const flying = s.driving?.kind === 'helicopter' || s.driving?.kind === 'fighter';
    heliControls.style.display = flying ? 'flex' : 'none';
    if (flying) {
      const alt = hud.querySelector('[data-testid="heli-alt"]');
      if (alt) alt.textContent = s.driving?.kind === 'fighter' ? `✈️ ${s.driving?.altitude ?? 0}m · ${s.driving?.speedKmh ?? 0} km/h` : `🚁 ${s.driving?.altitude ?? 0}m · rotor ${s.driving?.rotor ?? 0}%`;
    }
  }

  const overlay = hud.querySelector('[data-testid="phase-overlay"]') as HTMLDivElement | null;
  if (overlay) {
    const show = s.phase === 'prep' || s.phase === 'plane' || s.phase === 'falling';
    overlay.style.display = show ? 'flex' : 'none';
    if (show) {
      const pl = s.plane;
      const title = s.phase === 'prep'
        ? `🛫 Pré-jogo na cabine · ${Math.ceil(s.prepLeft)}s`
        : s.phase === 'plane'
          ? `✈️ Sobrevoando ${s.brMap.name}`
          : `Queda livre · ${s.altitude}m`;
      const sub = s.phase === 'prep'
        ? `Procurando jogadores... ${pl?.ready ?? 0}/50 prontos · arraste para olhar a cabine`
        : s.phase === 'plane'
          ? 'Arraste para olhar ao redor do avião e ver o mapa · escolha onde cair!'
          : 'Arraste para olhar · o paraquedas abre sozinho perto do chão';
      setText('phase-title', title);
      setText('phase-sub', sub);
      setText('plane-stats', pl
        ? s.phase === 'prep'
          ? `👥 ${pl.ready}/50 prontos · ⏱️ decola em ${Math.ceil(s.prepLeft)}s`
          : `👥 ${pl.onboard} a bordo · 🪂 ${pl.jumped} já pularam · ${pl.altitude}m · ${pl.speedKmh} km/h`
        : '');
      const routeFill = hud.querySelector('[data-testid="plane-route-fill"]') as HTMLDivElement | null;
      if (routeFill) routeFill.style.width = `${Math.round((pl?.route ?? 0) * 100)}%`;
      const readyBtn = hud.querySelector('[data-testid="ready-prep-btn"]') as HTMLButtonElement | null;
      if (readyBtn) {
        readyBtn.style.display = s.phase === 'prep' ? 'block' : 'none';
        readyBtn.textContent = pl?.playerReady ? '✅ Você está pronto!' : '✅ Estou pronto';
        readyBtn.disabled = Boolean(pl?.playerReady);
      }
      const jumpBtn = hud.querySelector('[data-testid="jump-plane-btn"]') as HTMLButtonElement | null;
      const chuteBtn = hud.querySelector('[data-testid="chute-btn"]') as HTMLButtonElement | null;
      if (jumpBtn) jumpBtn.style.display = s.phase === 'plane' ? 'block' : 'none';
      if (chuteBtn) chuteBtn.style.display = s.phase === 'falling' ? 'block' : 'none';
    }
  }

  const squad = squadHudMarkers(s.player, s.player.yaw, s.allies);
  const alliesEl = hud.querySelector('[data-testid="allies"]') as HTMLDivElement | null;
  if (alliesEl) {
    // v52 squad igual BR mobile: nome, HP, distância em metros e
    // seta girando p/ onde o companheiro está (bots e online).
    setHudHtml(alliesEl, squad
      .map((a) => `<span class="ally-row${a.downed ? ' downed' : ''}" style="border-left-color:${SQUAD_COLORS[a.index % SQUAD_COLORS.length]}">`
        + `<b>${a.index + 1}</b>${esc(a.name)}${a.downed ? ' CAÍDO' : ''}`
        + `<small>❤${a.hp} · ${a.distanceM}m</small>`
        + `<i style="transform:rotate(${Math.round(a.arrowDeg / 6) * 6}deg)">⬆</i></span>`)
      .join(''));
  }
  const squadEl = hud.querySelector('[data-testid="squad-markers"]') as HTMLDivElement | null;
  if (squadEl) {
    // Marcador na tela sobre a direção do companheiro: número, nome
    // e metros; atrás/fora do campo gruda na borda com a seta.
    setHudHtml(squadEl, s.phase === 'prep' ? '' : squad
      .filter((a) => a.distanceM >= 4)
      .map((a) => `<span class="squad-marker${a.downed ? ' downed' : ''}" `
        + `style="left:${Math.round(a.screenX)}%;top:${(30 + a.index * 5.5).toFixed(1)}%;border-color:${SQUAD_COLORS[a.index % SQUAD_COLORS.length]}">`
        + `<b style="background:${SQUAD_COLORS[a.index % SQUAD_COLORS.length]}">${a.index + 1}</b>`
        + `${esc(a.name)} · ${a.distanceM}m${a.downed ? ' 🆘' : ''}`
        + `<i style="transform:rotate(${Math.round(a.arrowDeg / 6) * 6}deg)">⬆</i></span>`)
      .join(''));
  }
  // Parte 7: chefão, derrubado e botões de ação da noite
  const bossBar = hud.querySelector('[data-testid="boss-bar"]') as HTMLDivElement | null;
  if (bossBar) {
    const boss = s.zombie?.boss;
    bossBar.style.display = boss ? 'block' : 'none';
    if (boss) {
      setText('boss-name', `👹 ${boss.name}`);
      setText('boss-hp', `${fmt(boss.hp)} / ${fmt(boss.maxHp)}`);
      const fill = hud.querySelector('[data-testid="boss-fill"]') as HTMLDivElement | null;
      if (fill) fill.style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
    }
  }
  const downedBanner = hud.querySelector('[data-testid="downed-banner"]') as HTMLDivElement | null;
  if (downedBanner) {
    const z = s.zombie;
    downedBanner.style.display = z?.playerDowned ? 'block' : 'none';
    if (z?.playerDowned) {
      downedBanner.innerHTML = `🆘 VOCÊ CAIU · ${Math.ceil(z.downTimer)}s`
        + `<span>${z.reviveProgress > 0
          ? `Resgatando... ${Math.round(z.reviveProgress * 100)}%`
          : 'Um aliado vem te levantar — aguente!'}</span>`;
    }
  }
  const reviveBtn = hud.querySelector('[data-testid="revive-btn"]') as HTMLButtonElement | null;
  if (reviveBtn) {
    const target = s.zombie?.reviveTarget;
    reviveBtn.style.display = target && !s.zombie?.playerDowned ? 'block' : 'none';
    if (target) {
      reviveBtn.textContent = `🆘 Segure para resgatar ${target}`
        + (s.zombie!.reviveProgress > 0 ? ` · ${Math.round(s.zombie!.reviveProgress * 100)}%` : '');
    }
  }
  const repairBtn = hud.querySelector('[data-testid="repair-btn"]') as HTMLButtonElement | null;
  if (repairBtn) {
    const side = s.zombie?.nearBarricade;
    repairBtn.style.display = side && !s.zombie?.reviveTarget ? 'block' : 'none';
    if (side) {
      const bar = s.zombie!.barricades.find((b) => b.side === side);
      repairBtn.textContent = `🔨 Segure para reparar a barricada ${side} (${bar?.hp ?? 0}/${bar?.maxHp ?? 0})`;
    }
  }
  const shopBtn = hud.querySelector('[data-testid="zombie-shop-btn"]') as HTMLButtonElement | null;
  if (shopBtn) {
    const station = s.zombie?.nearStation;
    shopBtn.style.display = station ? 'block' : 'none';
    if (station) {
      const label = s.zombie!.stations.find((st) => st.id === station)?.label ?? 'Estação';
      shopBtn.textContent = `${zombieShopOpen ? '✖ Fechar' : '🛒 Abrir'} ${label} · ⭐ ${fmt(s.zombie!.points)} pts`;
    }
  }

  // bússola
  const heading = ((Math.atan2(-Math.sin(s.player.yaw), Math.cos(s.player.yaw)) * 180) / Math.PI + 360) % 360;
  const cardinals = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
  setText('compass-text', `${cardinals[Math.round(heading / 45) % 8]} · ${Math.round(heading)}°`);

  drawMinimap(s);
  const bigMapEl = hud.querySelector('[data-testid="big-map"]') as HTMLDivElement | null;
  if (bigMapEl && bigMapEl.style.display !== 'none') drawBigMap(s);
  const markerChip = hud.querySelector('[data-testid="marker-chip"]') as HTMLDivElement | null;
  if (markerChip) {
    const route = currentMarkerRoute(s);
    if (mapMarker && route) {
      // Seta do HUD: aponta p/ o próximo trecho da rota, girando com
      // a câmera (0° = frente da tela, + = direita).
      const next = route.points.find((p) => Math.hypot(p.x - s.player.x, p.z - s.player.z) > 14)
        ?? mapMarker;
      const deg = markerArrowDeg(s.player, s.player.yaw, next);
      markerChip.style.display = '';
      setHudHtml(markerChip, `<span class="marker-arrow" style="transform:rotate(${Math.round(deg / 6) * 6}deg)">⬆</span>`
        + `📍 ${Math.round(route.straightM)}m · rota ${Math.round(route.routeM)}m`);
    } else markerChip.style.display = 'none';
  }
}

let buyPanelSignature = '';
let zombieShopOpen = true;
function updateModePanels(s: MatchSnapshot, hud: Element): void {
  const score = hud.querySelector('[data-testid="cs-score"]') as HTMLDivElement | null;
  if (score) {
    if (s.gameMode === 'cs' && s.cs) {
      score.style.display = 'block';
      score.innerHTML = `<span class="us">SEU TIME ${s.cs.scoreUs}</span>
        <span class="mid">Round ${s.cs.round} · primeiro a 4</span>
        <span class="them">${s.cs.scoreThem} RIVAL</span>`;
    } else if (s.gameMode === 'zombies' && s.zombie) {
      score.style.display = 'block';
      score.innerHTML = `<span class="us">🟢 ${s.alive} em pé</span>
        <span class="mid">🧟 ${s.zombie.phase === 'break' ? `pausa ${Math.ceil(s.zombie.timer)}s` : `onda ${s.zombie.wave}${s.zombie.endless ? ' ♾️' : '/10'}`} · ${s.zombie.difficultyName}</span>
        <span class="them">⭐ ${fmt(s.zombie.points)} pts</span>`;
    } else if (s.gameMode === 'training' && s.training) {
      score.style.display = 'block';
      score.innerHTML = `<span class="us">🎯 ${fmt(s.training.score)} pts</span>
        <span class="mid">${s.training.challengeActive ? `desafio ${Math.ceil(s.training.challengeLeft)}s` : 'treino livre'} · headshots ${s.training.headshots}</span>
        <span class="them">${s.training.accuracy}%</span>`;
    } else {
      score.style.display = 'none';
    }
  }

  // lojas: round do Contra Squad e estações da Noite dos Infectados
  const panel = hud.querySelector('[data-testid="buy-panel"]') as HTMLDivElement | null;
  if (panel && s.gameMode === 'zombies' && s.zombie) {
    const z = s.zombie;
    const showShop = zombieShopOpen && z.nearStation !== null && !z.playerDowned && z.phase !== 'ended';
    panel.style.display = showShop ? 'block' : 'none';
    if (showShop) {
      const station = z.stations.find((st) => st.id === z.nearStation);
      const items = ZOMBIE_SHOP.filter((item) => item.station === z.nearStation);
      const ownedKey = s.slots.filter(Boolean)
        .map((sl) => `${sl!.name}:${sl!.attachments.join('+')}`).join(',');
      const signature = ['z', z.nearStation, z.points, s.medkits, s.grenades, s.walls,
        s.shield, ownedKey].join('|');
      if (signature !== buyPanelSignature) {
        buyPanelSignature = signature;
        panel.innerHTML = `
          <div class="panel-head"><b>${station?.label ?? 'Estação'}</b>
            <span>⭐ <b>${fmt(z.points)}</b> pts</span></div>
          <p class="panel-note">Pontos por acerto, abate e reparo. Toque para comprar — vale já!</p>
          <div class="buy-grid">
            ${items.map((item) => {
              const afford = z.points >= item.price;
              return `<button class="buy-item" data-zbuy="${item.id}" ${afford ? '' : 'disabled'}>
                <span class="bi-icon">${item.icon}</span>
                <span class="bi-name">${esc(item.name)}</span>
                <span class="bi-price">${fmt(item.price)} ⭐</span>
              </button>`;
            }).join('')}
          </div>`;
        panel.querySelectorAll('[data-zbuy]').forEach((el) =>
          el.addEventListener('click', () => {
            audio.unlock();
            currentMatch?.zombieBuy((el as HTMLElement).dataset.zbuy as typeof ZOMBIE_SHOP[number]['id']);
          }));
      }
    } else {
      buyPanelSignature = '';
    }
  } else if (panel) {
    const showBuy = s.gameMode === 'cs' && s.cs?.phase === 'buy';
    panel.style.display = showBuy ? 'block' : 'none';
    if (showBuy && s.cs) {
      const ownedWeapons = s.slots.filter(Boolean).map((sl) => sl!.name).join(',');
      const signature = [s.cs.round, s.cs.coins, s.cs.vest, s.medkits, s.grenades, s.walls,
        ownedWeapons, s.cs.ownedAttachments.join(',')].join('|');
      if (signature !== buyPanelSignature) {
        buyPanelSignature = signature;
        const ownedIds = new Set<string>([
          ...s.slots.filter(Boolean).map((sl) => sl!.name),
          ...s.cs.ownedAttachments,
        ]);
        panel.innerHTML = `
          <div class="panel-head"><b>🛒 Loja do round ${s.cs.round}</b>
            <span>🪙 <b data-testid="buy-coins">${fmt(s.cs.coins)}</b> · <span data-testid="buy-timer">${Math.ceil(s.cs.timer)}s</span></span></div>
          <p class="panel-note">Quem sobrevive mantém o equipamento; quem morre volta de pistola. Abate = +300 🪙.</p>
          <div class="buy-grid">
            ${CS_SHOP.map((item) => {
              const owned = item.kind === 'attachment'
                ? s.cs!.ownedAttachments.includes(item.id as typeof ATTACHMENT_IDS[number])
                : item.kind === 'weapon' && ownedIds.has(item.name);
              const afford = s.cs!.coins >= item.price;
              return `<button class="buy-item ${owned ? 'owned' : ''}" data-buy="${item.id}" ${!afford && !owned ? 'disabled' : ''}>
                <span class="bi-icon">${item.icon}</span>
                <span class="bi-name">${esc(item.name)}</span>
                <span class="bi-price">${owned ? '✓ seu' : `${fmt(item.price)} 🪙`}</span>
              </button>`;
            }).join('')}
          </div>
          <button class="btn primary buy-ready" data-testid="buy-ready">▶ PRONTO — começar o round</button>`;
        panel.querySelectorAll('[data-buy]').forEach((el) =>
          el.addEventListener('click', () => {
            audio.unlock();
            currentMatch?.csBuy((el as HTMLElement).dataset.buy as typeof CS_SHOP[number]['id']);
          }));
        panel.querySelector('[data-testid="buy-ready"]')?.addEventListener('click', () => {
          audio.unlock(); audio.click();
          currentMatch?.csReady();
        });
      } else {
        const timer = panel.querySelector('[data-testid="buy-timer"]');
        if (timer) timer.textContent = `${Math.ceil(s.cs.timer)}s`;
      }
    } else {
      buyPanelSignature = '';
    }
  }

  // treino: marca arma/acessórios ativos e trava desafio em andamento
  if (s.gameMode === 'training' && s.training) {
    const activeName = s.slots[s.activeSlot]?.name;
    hud.querySelectorAll('[data-train-weapon]').forEach((el) => {
      const id = (el as HTMLElement).dataset.trainWeapon as typeof WEAPON_IDS[number];
      el.classList.toggle('on', WEAPONS[id].name === activeName);
    });
    hud.querySelectorAll('[data-train-attachment]').forEach((el) => {
      const id = (el as HTMLElement).dataset.trainAttachment as typeof ATTACHMENT_IDS[number];
      el.classList.toggle('on', s.training!.attachments.includes(id));
    });
    hud.querySelectorAll('[data-train-challenge]').forEach((el) => {
      (el as HTMLButtonElement).disabled = s.training!.challengeActive;
    });
  }
}

/* Parque Estrela do Sul na vista de cima (minimapa local + mapa grande):
   praça, brinquedos e barracas em amarelo/areia — vermelho é só tiro. */
function drawParkTop(
  octx: CanvasRenderingContext2D,
  px: (x: number) => number, pz: (z: number) => number, scale: number,
): void {
  const cx = PARK_CENTER.x; const cz = PARK_CENTER.z; const L = PARK_LAYOUT;
  const disc = (lx: number, lz: number, r: number, fill: string): void => {
    octx.fillStyle = fill;
    octx.beginPath();
    octx.arc(px(cx + lx), pz(cz + lz), Math.max(2, r * scale), 0, Math.PI * 2);
    octx.fill();
  };
  const rect = (lx: number, lz: number, w: number, d: number, fill: string): void => {
    octx.fillStyle = fill;
    octx.fillRect(px(cx + lx - w / 2), pz(cz + lz - d / 2),
      Math.max(2, w * scale), Math.max(2, d * scale));
  };
  disc(0, 0, PARK_CENTER.radius, 'rgba(222,194,122,.35)'); // chão do parque
  octx.strokeStyle = 'rgba(120,90,40,.8)';
  octx.lineWidth = Math.max(1.5, 1.2 * scale);
  octx.beginPath();
  octx.arc(px(cx), pz(cz), PARK_CENTER.radius * scale, 0, Math.PI * 2);
  octx.stroke(); // cerca
  disc(L.plaza.x, 0, 30, '#e2cfa0'); // praça
  disc(L.plaza.x, 0, 12.9, '#2e8bb8'); // fonte
  rect(L.gate.x + 3.5, -11.5, 5, 4, '#dec27a'); // bilheterias
  rect(L.gate.x + 3.5, 11.5, 5, 4, '#dec27a');
  rect(L.ferris.x, L.ferris.z, 10, 26, '#e8cf8a'); // roda-gigante (vista de cima)
  disc(L.carousel.x, L.carousel.z, 12, '#e8cf8a'); // carrossel
  disc(L.carousel.x, L.carousel.z, 4, '#d6b96f');
  octx.strokeStyle = '#8a6d2f'; // trilho da montanha-russa
  octx.lineWidth = Math.max(2, 2.4 * scale);
  octx.beginPath();
  octx.ellipse(px(cx + L.coaster.x), pz(cz + L.coaster.z),
    38 * scale, 17 * scale, 0, 0, Math.PI * 2);
  octx.stroke();
  rect(L.coaster.x - 34, L.coaster.z + 6.5, 16, 7, '#dec27a'); // estação
  rect(L.bumper.x, L.bumper.z, 32, 22, '#e2cfa0'); // bate-bate
  disc(L.dropTower.x, L.dropTower.z, 6, '#d6b96f'); // torre de queda
  rect(L.pirateShip.x, L.pirateShip.z, 15, 9, '#dec27a'); // barco viking
  for (let i = 0; i < 5; i++) rect(-26 + i * 15, L.stallsZ, 9, 5, '#e8cf8a'); // barracas
}

/* v49: Base Aérea Águia do Sul de cima — pista, pátio, hangares amarelos,
   torre e aviões; vermelho continua só tiro/dano. */
function drawAirportTop(
  octx: CanvasRenderingContext2D,
  px: (x: number) => number, pz: (z: number) => number, scale: number,
): void {
  const cx = AIRPORT_CENTER.x; const cz = AIRPORT_CENTER.z; const L = AIRPORT_LAYOUT;
  const rect = (lx: number, lz: number, w: number, d: number, fill: string): void => {
    octx.fillStyle = fill;
    octx.fillRect(px(cx + lx - w / 2), pz(cz + lz - d / 2),
      Math.max(2, w * scale), Math.max(2, d * scale));
  };
  rect(12, 0, 190, 286, 'rgba(190,198,178,.42)'); // chão da base
  rect(L.apron.x, 0, L.apron.width, L.apron.length, '#8b949a'); // pátio
  rect(-8, 0, 15, 242, '#3a4148'); // taxiway
  rect(L.runway.x, 0, L.runway.width, L.runway.length, '#2e3338'); // pista
  octx.strokeStyle = '#f8fafc'; octx.lineWidth = Math.max(1.4, 1.1 * scale);
  octx.setLineDash([Math.max(4, 7 * scale), Math.max(4, 7 * scale)]);
  octx.beginPath(); octx.moveTo(px(cx + L.runway.x), pz(cz - 122));
  octx.lineTo(px(cx + L.runway.x), pz(cz + 122)); octx.stroke(); octx.setLineDash([]);
  for (const h of L.hangars) rect(h.x, h.z, h.w, h.d, '#e8cf8a'); // hangares enormes
  for (const b of L.barracks) rect(b.x, b.z, 30, 15, '#dec27a');
  octx.fillStyle = '#e8cf8a';
  octx.beginPath(); octx.arc(px(cx + L.tower.x), pz(cz + L.tower.z), Math.max(3, 7 * scale), 0, Math.PI * 2); octx.fill();
  for (let i = 0; i < 3; i++) {
    octx.fillStyle = '#cfd6dc';
    octx.beginPath(); octx.arc(px(cx + L.fuel.x), pz(cz + L.fuel.z + i * 13), Math.max(2, 5.2 * scale), 0, Math.PI * 2); octx.fill();
  }
  // silhuetas dos aviões parados + tanque
  const plane = (lx: number, lz: number, len: number, wing: number): void => {
    rect(lx, lz, len, Math.max(2.4, len * 0.16), '#e5e7eb');
    rect(lx, lz, Math.max(2.4, len * 0.18), wing, '#d1d5db');
  };
  plane(8, -88, 34, 34); plane(18, 58, 17, 18); plane(2, 104, 17, 15);
  rect(82, 24, 10, 5.5, '#5d6b4a'); rect(76, -24, 10, 5.5, '#5d6b4a');
  octx.strokeStyle = 'rgba(63,74,58,.95)'; octx.lineWidth = Math.max(1.6, 1.4 * scale);
  octx.strokeRect(px(cx + L.fence.minX), pz(cz + L.fence.minZ),
    (L.fence.maxX - L.fence.minX) * scale, (L.fence.maxZ - L.fence.minZ) * scale);
}

/* v54: Barragem da Lagoa de cima — parede, crista-ponte, torres e o
   vertedouro azul descendo para a baía (oeste). */
function drawDamTop(
  octx: CanvasRenderingContext2D,
  px: (x: number) => number, pz: (z: number) => number, scale: number,
): void {
  const { x, zNorth, zSouth, width, spillwayZ } = DAM_LAYOUT;
  octx.fillStyle = '#c9ced3'; // parede
  octx.fillRect(px(x - 5), pz(zNorth), Math.max(3, 10 * scale), (zSouth - zNorth) * scale);
  octx.fillStyle = '#2e3338'; // crista-asfalto
  octx.fillRect(px(x - width / 2), pz(zNorth), Math.max(3, width * scale), (zSouth - zNorth) * scale);
  octx.strokeStyle = '#f5c518'; octx.lineWidth = Math.max(1.4, 1.2 * scale);
  for (const side of [-1, 1]) {
    octx.beginPath();
    octx.moveTo(px(x + side * (width / 2 - 0.8)), pz(zNorth));
    octx.lineTo(px(x + side * (width / 2 - 0.8)), pz(zSouth));
    octx.stroke();
  }
  for (const sz of spillwayZ) { // vertedouro descendo p/ oeste
    octx.fillStyle = 'rgba(125,211,252,.9)';
    octx.fillRect(px(x - 14), pz(sz - 3.2), Math.max(3, 9 * scale), Math.max(2, 6.4 * scale));
  }
  for (const tz of [22, 75, 128]) { // torres de comporta (amarelo/areia)
    octx.fillStyle = '#e8cf8a';
    octx.beginPath();
    octx.arc(px(x + width / 2 + 1.6), pz(tz), Math.max(2.5, 3 * scale), 0, Math.PI * 2);
    octx.fill();
  }
}

/** v51: rota do marcador — linha amarela com contorno escuro seguindo
 *  as ruas/pontes até o pin, com a distância escrita no destino. */

/** v55: traça a rua pela linha de centro curva real (não corda reta). */
function strokeRoadCurve(
  ctx: CanvasRenderingContext2D,
  road: (typeof ROAD_SEGMENTS)[number],
  px: (x: number) => number,
  pz: (z: number) => number,
): void {
  const pts = getRoadCenterline(road);
  ctx.beginPath();
  ctx.moveTo(px(pts[0].x), pz(pts[0].z));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i].x), pz(pts[i].z));
  ctx.stroke();
}

function drawMarkerRoute(
  ctx: CanvasRenderingContext2D,
  s: MatchSnapshot,
  px: (x: number) => number, pz: (z: number) => number,
  pinPx: number,
): void {
  if (!mapMarker) return;
  const route = currentMarkerRoute(s);
  if (!route) return;
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(px(s.player.x), pz(s.player.z));
    for (const p of route.points.slice(1)) ctx.lineTo(px(p.x), pz(p.z));
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(17,24,39,.9)'; ctx.lineWidth = 7; trace(); ctx.stroke();
  ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; trace(); ctx.stroke();
  // bolinhas nas viradas da rota
  ctx.fillStyle = '#fff7cc'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 1.6;
  for (const p of route.points.slice(1, -1)) {
    ctx.beginPath(); ctx.arc(px(p.x), pz(p.z), 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.font = `${pinPx}px sans-serif`;
  ctx.fillText('📍', px(mapMarker.x), pz(mapMarker.z) + pinPx * 0.36);
  const label = `${Math.round(route.straightM)}m · rota ${Math.round(route.routeM)}m`;
  ctx.font = '800 17px sans-serif';
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.8)';
  ctx.strokeText(label, px(mapMarker.x), pz(mapMarker.z) - pinPx * 0.72);
  ctx.fillStyle = '#fef9c3';
  ctx.fillText(label, px(mapMarker.x), pz(mapMarker.z) - pinPx * 0.72);
}

function drawBigMap(s: MatchSnapshot): void {
  const canvas = app.querySelector('[data-testid="big-map-canvas"]') as HTMLCanvasElement | null;
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const W = canvas.width; const H = canvas.height;
  const { viewW, viewH } = bigMapViewSize(bigMapZoom);
  const minX = bigMapCenter.x - viewW / 2; const maxX = bigMapCenter.x + viewW / 2;
  const minZ = bigMapCenter.z - viewH / 2; const maxZ = bigMapCenter.z + viewH / 2;
  const px = (x: number): number => ((x - minX) / (maxX - minX)) * W;
  const pz = (z: number): number => ((z - minZ) / (maxZ - minZ)) * H;
  const scaleX = W / (maxX - minX);
  ctx.clearRect(0, 0, W, H);
  // vista de cima tipo foto do mapa real: terreno (água/areia/grama/
  // pedra pela altura real), estradas reais e locais. Cache por área
  // p/ não pesar no FPS.
  {
    const cacheKey = `${s.gameMode}:${Math.round(minX / 8)}:${Math.round(minZ / 8)}:${Math.round(maxX - minX)}`;
    const holder = drawMinimap as unknown as { cache?: HTMLCanvasElement; key?: string };
    if (holder.key !== cacheKey || !holder.cache) {
      const off = document.createElement('canvas');
      off.width = W; off.height = H;
      const octx = off.getContext('2d')!;
      const cells = 60;
      const cw = W / cells; const ch = H / cells;
      for (let gy = 0; gy < cells; gy++) {
        for (let gx = 0; gx < cells; gx++) {
          const wx = minX + ((gx + 0.5) / cells) * (maxX - minX);
          const wz = minZ + ((gy + 0.5) / cells) * (maxZ - minZ);
          const h = getTerrainHeight(wx, wz);
          octx.fillStyle = h < -1.2 ? '#1d6f9f' : h < 0.15 ? '#2e8bb8'
            : h < 1.1 ? '#d9c08a' : h < 6 ? '#5d9c4a' : h < 11 ? '#4c8a44'
            : h < 17 ? '#7d8f57' : '#8a8378';
          octx.fillRect(gx * cw, gy * ch, cw + 1, ch + 1);
        }
      }
      // estradas reais do mapa
      octx.strokeStyle = 'rgba(52,58,66,.92)';
      octx.lineCap = 'round';
      for (const road of ROAD_SEGMENTS) {
        octx.lineWidth = Math.max(2, road.halfWidth * 2 * scaleX);
        strokeRoadCurve(octx, road, px, pz);
      }
      octx.strokeStyle = 'rgba(255,255,255,.35)';
      octx.lineWidth = 1;
      octx.setLineDash([5, 5]);
      for (const road of ROAD_SEGMENTS) {
        strokeRoadCurve(octx, road, px, pz);
      }
      octx.setLineDash([]);
      // v45: Ponte do Parque destacada com bordas amarelas sobre o estreito
      for (const road of ROAD_SEGMENTS) {
        if (!road.isBridge) continue;
        octx.strokeStyle = 'rgba(250,204,21,.95)';
        octx.lineWidth = Math.max(2, road.halfWidth * 2 * scaleX + 3);
        strokeRoadCurve(octx, road, px, pz);
        octx.strokeStyle = 'rgba(52,58,66,.98)';
        octx.lineWidth = Math.max(2, road.halfWidth * 2 * scaleX);
        strokeRoadCurve(octx, road, px, pz);
      }
      // v50: cruzamentos de asfalto contínuo no mapa grande (sem ilha)
      for (const junction of getRoadJunctions()) {
        if (junction.degree < 3) continue;
        octx.fillStyle = 'rgba(52,58,66,.98)';
        octx.beginPath(); octx.arc(px(junction.x), pz(junction.z), junction.radius * scaleX, 0, Math.PI * 2); octx.fill();
      }
      // telhados/estruturas amarelo/areia também no mapa grande (v44):
      // vermelho só para tiro inimigo/dano, nunca na base do mapa
      for (const st of STRUCTURES) {
        if (st.x < minX || st.x > maxX || st.z < minZ || st.z > maxZ) continue;
        octx.save();
        octx.translate(px(st.x), pz(st.z));
        octx.rotate(-st.rotY);
        octx.fillStyle = structureTopColor(st.roofColor, st.width, st.depth);
        octx.strokeStyle = 'rgba(0,0,0,.35)';
        octx.lineWidth = 1;
        const w = Math.max(3, st.width * scaleX);
        const d = Math.max(3, st.depth * scaleX);
        octx.fillRect(-w / 2, -d / 2, w, d);
        octx.strokeRect(-w / 2, -d / 2, w, d);
        octx.restore();
      }
      drawParkTop(octx, px, pz, scaleX);
      drawAirportTop(octx, px, pz, scaleX);
      drawDamTop(octx, px, pz, scaleX);
      holder.cache = off; holder.key = cacheKey;
    }
    ctx.drawImage(holder.cache, 0, 0);
  }
  // locais nomeados
  ctx.textAlign = 'center';
  for (const poi of s.brMap.pois) {
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.beginPath(); ctx.arc(px(poi.x), pz(poi.z), 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = '700 13px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 3;
    ctx.strokeText(poi.name, px(poi.x), pz(poi.z) - 9);
    ctx.fillText(poi.name, px(poi.x), pz(poi.z) - 9);
  }
  ctx.font = '22px sans-serif'; ctx.fillText('🎡', px(408), pz(346) + 7);
  // zona atual e próxima
  if (s.gameMode === 'br') {
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px(s.zone.x), pz(s.zone.z), s.zone.radius * scaleX, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px(s.zone.tx), pz(s.zone.tz), s.zone.tradius * scaleX, 0, Math.PI * 2); ctx.stroke();
  }
  // rota do avião
  if (s.plane) {
    const pl = s.plane;
    ctx.strokeStyle = 'rgba(250,204,21,.9)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(px(pl.x - pl.dirX * 560), pz(pl.z - pl.dirZ * 560));
    ctx.lineTo(px(pl.x + pl.dirX * 560), pz(pl.z + pl.dirZ * 560));
    ctx.stroke(); ctx.setLineDash([]);
    ctx.font = '26px sans-serif'; ctx.fillText('✈️', px(pl.x), pz(pl.z) + 9);
    ctx.font = '18px sans-serif';
    for (const j of pl.jumpers) ctx.fillText('🪂', px(j.x), pz(j.z) + 6);
  }
  // equipe: número colorido + nome + distância em metros (v52)
  s.allies.forEach((ally, i) => {
    const dist = Math.round(Math.hypot(ally.x - s.player.x, ally.z - s.player.z));
    ctx.fillStyle = ally.downed ? '#fb923c' : SQUAD_COLORS[i % SQUAD_COLORS.length];
    ctx.strokeStyle = '#052e12'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px(ally.x), pz(ally.z), 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = '900 13px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), px(ally.x), pz(ally.z) + 4.5);
    const label = `${ally.name} · ${dist}m${ally.downed ? ' CAÍDO' : ''}`;
    ctx.font = '800 15px sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 4;
    ctx.strokeText(label, px(ally.x), pz(ally.z) - 17);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, px(ally.x), pz(ally.z) - 17);
  });
  if (s.airdrop) { ctx.font = '24px sans-serif'; ctx.fillText('📦', px(s.airdrop.x), pz(s.airdrop.z) + 8); }
  // marca + rota pelo asfalto/pontes até qualquer canto
  drawMarkerRoute(ctx, s, px, pz, 36);
  // jogador
  const cx = px(s.player.x); const cy = pz(s.player.z);
  const ang = Math.atan2(-Math.cos(s.player.yaw), -Math.sin(s.player.yaw));
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-11, -9); ctx.lineTo(-11, 9); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  const foot = app.querySelector('[data-testid="big-map-foot"]');
  if (foot) {
    const route = currentMarkerRoute(s);
    const dist = route
      ? ` · 📍 ${Math.round(route.straightM)}m · rota ${Math.round(route.routeM)}m${route.mostlyRoad ? ' pelo asfalto' : ' pelo campo'} · toque na marca p/ remover` : '';
    foot.textContent = `Zoom ${bigMapZoom.toFixed(1)}x · equipe verde · zona azul/amarela · linha amarela = rota até a marca${dist}`;
  }
}

/* v43: imagem de cima do mapa (tipo foto), gerada do terreno real:
   água/areia/grama/pedra pela altura, estradas reais e telhados das
   construções. Fica em cache — desenhar por frame é só colar a imagem
   e os marcadores, sem pesar no FPS nem no celular fraco. */
const minimapBaseCache = new Map<string, HTMLCanvasElement>();
function minimapBaseImage(bounds: MapBounds, W: number, H: number): HTMLCanvasElement {
  const key = `${bounds.minX},${bounds.maxX},${bounds.minZ},${bounds.maxZ}|${W}x${H}|${STRUCTURES.length}`;
  const hit = minimapBaseCache.get(key);
  if (hit) return hit;
  const fit = fitWholeMap(bounds, W, H);
  const px = (x: number): number => worldToMinimap(bounds, fit, x, bounds.minZ).x;
  const pz = (z: number): number => worldToMinimap(bounds, fit, bounds.minX, z).y;
  const off = document.createElement('canvas');
  off.width = W; off.height = H;
  const octx = off.getContext('2d')!;
  octx.fillStyle = '#14557f';
  octx.fillRect(0, 0, W, H);
  // terreno em células de ~5m numa imagem menor, ampliada suave (foto)
  const cellM = 5;
  const cellsX = Math.ceil((bounds.maxX - bounds.minX) / cellM);
  const cellsZ = Math.ceil((bounds.maxZ - bounds.minZ) / cellM);
  const small = document.createElement('canvas');
  small.width = cellsX; small.height = cellsZ;
  const sctx = small.getContext('2d')!;
  for (let gz = 0; gz < cellsZ; gz++) {
    for (let gx = 0; gx < cellsX; gx++) {
      const wx = bounds.minX + (gx + 0.5) * cellM;
      const wz = bounds.minZ + (gz + 0.5) * cellM;
      sctx.fillStyle = terrainTopColor(getTerrainHeight(wx, wz));
      sctx.fillRect(gx, gz, 1, 1);
    }
  }
  octx.imageSmoothingEnabled = true;
  octx.drawImage(small, fit.offsetX, fit.offsetY, fit.width, fit.height);
  // estradas reais do mapa
  octx.lineCap = 'round';
  octx.strokeStyle = 'rgba(52,58,66,.92)';
  for (const road of ROAD_SEGMENTS) {
    octx.lineWidth = Math.max(2, road.halfWidth * 2 * fit.scale);
    strokeRoadCurve(octx, road, px, pz);
  }
  octx.strokeStyle = 'rgba(255,255,255,.4)';
  octx.lineWidth = 1.4;
  octx.setLineDash([6, 6]);
  for (const road of ROAD_SEGMENTS) {
    strokeRoadCurve(octx, road, px, pz);
  }
  octx.setLineDash([]);
  // v45: Ponte do Parque com bordas amarelas também no minimapa local
  for (const road of ROAD_SEGMENTS) {
    if (!road.isBridge) continue;
    octx.strokeStyle = 'rgba(250,204,21,.95)';
    octx.lineWidth = Math.max(2, road.halfWidth * 2 * fit.scale + 3);
    strokeRoadCurve(octx, road, px, pz);
    octx.strokeStyle = 'rgba(52,58,66,.98)';
    octx.lineWidth = Math.max(2, road.halfWidth * 2 * fit.scale);
    strokeRoadCurve(octx, road, px, pz);
  }
  // v50: cruzamentos de asfalto contínuo no minimapa local (sem ilha)
  for (const junction of getRoadJunctions()) {
    if (junction.degree < 3) continue;
    octx.fillStyle = 'rgba(52,58,66,.98)';
    octx.beginPath(); octx.arc(px(junction.x), pz(junction.z), junction.radius * fit.scale, 0, Math.PI * 2); octx.fill();
  }
  // telhados das construções (vista de cima de verdade)
  for (const st of STRUCTURES) {
    if (st.x < bounds.minX || st.x > bounds.maxX || st.z < bounds.minZ || st.z > bounds.maxZ) continue;
    octx.save();
    octx.translate(px(st.x), pz(st.z));
    octx.rotate(-st.rotY);
    // v44: telhado/estrutura sempre amarelo/areia na vista de cima.
    // Vermelho no mapa é só tiro inimigo/dano — nada de telhado vermelho.
    octx.fillStyle = structureTopColor(st.roofColor, st.width, st.depth);
    octx.strokeStyle = 'rgba(0,0,0,.35)';
    octx.lineWidth = 1;
    const w = Math.max(3, st.width * fit.scale);
    const d = Math.max(3, st.depth * fit.scale);
    octx.fillRect(-w / 2, -d / 2, w, d);
    octx.strokeRect(-w / 2, -d / 2, w, d);
    octx.restore();
  }
  drawParkTop(octx, px, pz, fit.scale);
  drawAirportTop(octx, px, pz, fit.scale);
  drawDamTop(octx, px, pz, fit.scale);
  if (minimapBaseCache.size > 6) minimapBaseCache.clear();
  minimapBaseCache.set(key, off);
  return off;
}

function drawMinimap(s: MatchSnapshot): void {
  const canvas = app.querySelector('[data-testid="minimap"]') as HTMLCanvasElement | null;
  const ctx = canvas?.getContext('2d');
  if (!canvas || !ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  // v44: minimapa com zoom focado na região onde o jogador está
  // (~200 m), acompanhando ele andando — no parque, só o parque.
  // Apertar no minimapa abre o mapa grande com a ilha inteira.
  // Nos modos de arena, mostra a arena inteira do mesmo jeito.
  const bounds: MapBounds = s.gameMode === 'zombies'
    ? { minX: -186, maxX: -110, minZ: 156, maxZ: 196 }
    : s.gameMode === 'cs'
    ? (s.cs?.mapId === 'porto'
      ? { minX: -186, maxX: -110, minZ: 156, maxZ: 196 }
      : s.cs?.mapId === 'relogio'
        ? { minX: -252, maxX: -160, minZ: -74, maxZ: 26 }
        : { minX: 140, maxX: 270, minZ: 36, maxZ: 188 })
    : s.gameMode === 'training'
      ? { minX: 0, maxX: 100, minZ: 264, maxZ: 380 }
      : localMinimapBounds(s.player.x, s.player.z, W, H);
  const fit = fitWholeMap(bounds, W, H);
  const px = (x: number): number => worldToMinimap(bounds, fit, x, bounds.minZ).x;
  const pz = (z: number): number => worldToMinimap(bounds, fit, bounds.minX, z).y;
  const scaleX = fit.scale;
  const inside = (x: number, z: number): boolean =>
    x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;

  ctx.clearRect(0, 0, W, H);
  if (s.gameMode === 'br') {
    // recorta a região do jogador da imagem em cache da ilha inteira
    // (com margem de mar ao redor), sem redesenhar o terreno por frame
    const margin = 130;
    const whole: MapBounds = {
      minX: BERMUDA_WHOLE_MAP_BOUNDS.minX - margin,
      maxX: BERMUDA_WHOLE_MAP_BOUNDS.maxX + margin,
      minZ: BERMUDA_WHOLE_MAP_BOUNDS.minZ - margin,
      maxZ: BERMUDA_WHOLE_MAP_BOUNDS.maxZ + margin,
    };
    const pxPerM = 2;
    const base = minimapBaseImage(
      whole,
      Math.round((whole.maxX - whole.minX) * pxPerM),
      Math.round((whole.maxZ - whole.minZ) * pxPerM),
    );
    ctx.fillStyle = '#14557f';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(
      base,
      (bounds.minX - whole.minX) * pxPerM,
      (bounds.minZ - whole.minZ) * pxPerM,
      (bounds.maxX - bounds.minX) * pxPerM,
      (bounds.maxZ - bounds.minZ) * pxPerM,
      fit.offsetX, fit.offsetY, fit.width, fit.height,
    );
  } else {
    ctx.drawImage(minimapBaseImage(bounds, W, H), 0, 0);
  }
  // locais nomeados (nome curto legível no tamanho do HUD)
  const shortName = (name: string): string => name
    .replace('Parque Estrela do Sul', 'PARQUE')
    .replace('Plataforma de Petróleo', 'PLATAFORMA')
    .replace('Vilarejo ', '').replace('Vila ', '').replace('Ilha ', '')
    .replace('Mercado da Ilha', 'MERCADO').replace('Do Farol', 'FAROL')
    .replace('Cidadezinha do Cabo', 'CIDADEZINHA').replace('Barragem da Lagoa', 'BARRAGEM')
    .replace('Porto de Bermuda', 'PORTO').replace('Praia Azul', 'PRAIA').toUpperCase();
  ctx.textAlign = 'center';
  for (const poi of (s.gameMode === 'br' ? s.brMap.pois : POIS)) {
    if (!inside(poi.x, poi.z)) continue;
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.beginPath();
    ctx.arc(px(poi.x), pz(poi.z), 4.5, 0, Math.PI * 2);
    ctx.fill();
    const label = shortName((poi as { name?: string }).name ?? '');
    if (label && s.gameMode === 'br') {
      ctx.font = '800 19px sans-serif';
      ctx.strokeStyle = 'rgba(0,0,0,.8)';
      ctx.lineWidth = 5;
      const half = ctx.measureText(label).width / 2;
      const lx = Math.max(half + 4, Math.min(W - half - 4, px(poi.x)));
      ctx.strokeText(label, lx, pz(poi.z) - 10);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, lx, pz(poi.z) - 10);
    }
  }
  if (s.gameMode === 'br' && inside(408, 346)) {
    ctx.font = '30px sans-serif';
    ctx.fillText('🎡', px(408), pz(346) + 10);
  }
  // zona atual e próxima (só Battle Royale); arena nos modos novos
  if (s.gameMode !== 'br') {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.strokeRect(px(bounds.minX + 6), pz(bounds.minZ + 5),
      (bounds.maxX - bounds.minX - 12) * scaleX, (bounds.maxZ - bounds.minZ - 10) * scaleX);
  } else {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(px(s.zone.x), pz(s.zone.z), s.zone.radius * scaleX, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(px(s.zone.tx), pz(s.zone.tz), s.zone.tradius * scaleX, 0, Math.PI * 2);
    ctx.stroke();
  }
  // tiro inimigo (até 150m): bolinha vermelha por alguns segundos
  for (const shot of s.shots) {
    if (!inside(shot.x, shot.z)) continue;
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px(shot.x), pz(shot.z), 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // veículos: ponto pequeno; helicóptero/barco com ícone
  ctx.textAlign = 'center';
  for (const v of s.vehicles) {
    if (v.destroyed || !inside(v.x, v.z)) continue;
    if (v.kind === 'helicopter' || v.kind === 'fighter' || v.kind === 'boat') {
      ctx.font = '24px sans-serif';
      ctx.fillText(v.kind === 'fighter' ? '✈️' : v.kind === 'helicopter' ? '🚁' : '🚤', px(v.x), pz(v.z) + 8);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.strokeStyle = 'rgba(0,0,0,.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px(v.x), pz(v.z), 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  // rota do avião + quem já pulou (paraquedas no minimapa)
  if (s.plane && (s.phase === 'plane' || s.phase === 'falling' || s.phase === 'chute')) {
    const pl = s.plane;
    ctx.strokeStyle = 'rgba(250,204,21,.85)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([9, 7]);
    ctx.beginPath();
    ctx.moveTo(px(pl.x - pl.dirX * 560), pz(pl.z - pl.dirZ * 560));
    ctx.lineTo(px(pl.x + pl.dirX * 560), pz(pl.z + pl.dirZ * 560));
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '28px sans-serif';
    ctx.fillText('✈️', px(pl.x), pz(pl.z) + 9);
    ctx.font = '20px sans-serif';
    for (const j of pl.jumpers) ctx.fillText('🪂', px(j.x), pz(j.z) + 7);
  }
  // equipe (v52): dentro do zoom, número + nome + metros; fora do
  // zoom local, pin grudado na borda com número + metros (rumo certo).
  s.allies.forEach((ally, i) => {
    const dist = Math.round(Math.hypot(ally.x - s.player.x, ally.z - s.player.z));
    const color = ally.downed ? '#fb923c' : SQUAD_COLORS[i % SQUAD_COLORS.length];
    const ax = Math.max(30, Math.min(W - 30, px(ally.x)));
    const ay = Math.max(34, Math.min(H - 26, pz(ally.z)));
    ctx.fillStyle = color;
    ctx.strokeStyle = '#052e12';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(ax, ay, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 15px sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), ax, ay + 5);
    const label = inside(ally.x, ally.z) ? `${ally.name} ${dist}m` : `${dist}m`;
    ctx.font = '800 17px sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)';
    const half = ctx.measureText(label).width / 2;
    const lx = Math.max(half + 3, Math.min(W - half - 3, ax));
    ctx.strokeText(label, lx, ay - 17);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, lx, ay - 17);
  });
  if (s.airdrop && inside(s.airdrop.x, s.airdrop.z)) {
    ctx.font = '30px sans-serif';
    ctx.fillText('📦', px(s.airdrop.x), pz(s.airdrop.z) + 10);
  }
  // Noite dos Infectados: barricadas, estações e infectados
  if (s.gameMode === 'zombies' && s.zombie) {
    for (const bar of s.zombie.barricades) {
      const bx = bar.side === 'oeste' ? -162 : -134;
      ctx.strokeStyle = bar.alive ? '#d97706' : '#ef4444';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(px(bx), pz(166));
      ctx.lineTo(px(bx), pz(186));
      ctx.stroke();
    }
    ctx.font = '26px sans-serif';
    for (const st of s.zombie.stations) {
      ctx.fillText(st.id === 'armas' ? '🔫' : st.id === 'itens' ? '🩹' : '🎁', px(st.x), pz(st.z) + 9);
    }
    for (const z of s.zombie.zombies) {
      ctx.fillStyle = z.boss ? '#ef4444' : '#a3e635';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px(z.x), pz(z.z), z.boss ? 13 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (z.boss) ctx.fillText('👹', px(z.x), pz(z.z) - 14);
    }
  }
  // rivais revelados pelo Pulso Sonda da Iara
  for (const r of s.revealed) {
    if (!inside(r.x, r.z)) continue;
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px(r.x), pz(r.z), 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // marca do jogador + rota (linha amarela seguindo o asfalto).
  // Destino fora do zoom local: pin grudado na borda do minimapa
  // apontando o rumo, com a distância — igual BR mobile.
  if (mapMarker && inside(mapMarker.x, mapMarker.z)) {
    drawMarkerRoute(ctx, s, px, pz, 34);
  } else if (mapMarker) {
    const route = currentMarkerRoute(s);
    if (route) {
      const trace = (): void => {
        ctx.beginPath();
        ctx.moveTo(px(s.player.x), pz(s.player.z));
        for (const p of route.points.slice(1)) ctx.lineTo(px(p.x), pz(p.z));
      };
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(17,24,39,.9)'; ctx.lineWidth = 7; trace(); ctx.stroke();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; trace(); ctx.stroke();
      const ex = Math.max(26, Math.min(W - 26, px(mapMarker.x)));
      const ey = Math.max(30, Math.min(H - 22, pz(mapMarker.z)));
      ctx.textAlign = 'center';
      ctx.font = '34px sans-serif';
      ctx.fillText('📍', ex, ey + 12);
      ctx.font = '800 18px sans-serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.85)';
      const label = `${Math.round(route.straightM)}m`;
      ctx.strokeText(label, ex, ey - 22);
      ctx.fillStyle = '#fef9c3';
      ctx.fillText(label, ex, ey - 22);
    }
  }
  // jogador (setinha na direção da mira + cone do ângulo de visão)
  const cx = px(s.player.x);
  const cy = pz(s.player.z);
  const fx = -Math.sin(s.player.yaw);
  const fz = -Math.cos(s.player.yaw);
  const ang = Math.atan2(fz, fx);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(250,204,21,.30)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 64, -0.62, 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-14, -12);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-14, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/* FPS + dica de girar o celular */
setInterval(() => {
  const el = app.querySelector('[data-testid="fps"]');
  if (el) el.textContent = `${scene.fps} FPS${scene.refreshHz ? ` · tela ${scene.refreshHz}Hz` : ''} · meta ${settings.frameRate}`;
}, 500);

const rotate = document.createElement('div');
rotate.className = 'rotate-hint';
rotate.innerHTML = `<div><div class="phone">📱</div>
  <h2 class="font-display">GIRE O CELULAR</h2>
  <p>Ilha Bermuda é jogado na horizontal, como os battle royales mobile.</p></div>`;
document.body.appendChild(rotate);

// Botão voltar do Android: fecha modal ou volta do mapa para o lobby.
window.addEventListener('android-back', () => {
  if (app.querySelector('[data-testid="online-screen"]')) {
    if (onlineSession && !onlineSession.inMatch) {
      onlineSession.leave('O anfitrião fechou a sala.');
      onlineSession = null;
    }
    showLobby();
  } else if (app.querySelector('[data-testid="match-end-modal"]') && onlineSession) {
    closeModal();
    onlineEndModalOpen = false;
    backToOnlineRoom();
  } else if (app.querySelector('[data-testid="match-end-modal"]')) {
    closeModal();
    leaveMatchToLobby();
  } else if (app.querySelector('.profile-screen')) {
    // v53: voltar fecha o perfil (antes não fazia nada)
    (app.querySelector('[data-testid="close-profile-btn"]') as HTMLButtonElement | null)?.click();
  } else if (app.querySelector('.modal-back')) {
    closeModal();
    settingsReturnToPause = false;
    if (currentMatch && scene.mode === 'match') currentMatch.setPaused(false);
  } else if (scene.mode === 'match' && currentMatch && currentMatch.phase !== 'ended') {
    openPause();
  }
});

showSplash();
// Avisa a guarda de abertura (index.html) que o jogo abriu de verdade.
(window as unknown as { __ilhaBooted?: boolean }).__ilhaBooted = true;
// v53: aparelho lento pode abrir depois do timeout da guarda — tira o
// overlay de erro da frente do jogo que abriu.
document.querySelector('[data-testid="boot-error"]')?.remove();
