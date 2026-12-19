// Cena 3D nova (do zero): palco do lobby + exploração do mapa reaproveitado.
// Do projeto antigo entra SÓ o mapa (src/map/*). Câmera, controles e partida
// completa são das próximas partes; aqui o INICIAR já abre o mapa de verdade.
import * as THREE from 'three';
import { buildHero, type Hero } from './hero';
import type { Settings } from './store';
import { lookSensitivity } from './matchLogic';
import { createProceduralTextures } from './map/textures';
import { buildTerrainAndOcean } from './map/builders/terrainBuilder';
import { buildAllStructures } from './map/builders/structuresBuilder';
import { buildEnvironmentProps } from './map/builders/propsBuilder';
import { buildBermudaBridge } from './map/builders/bridgeBuilder';
import { buildZiplines } from './map/builders/ziplinesBuilder';
import { buildLaunchPads, type LaunchPadVisuals } from './map/builders/launchpadsBuilder';
import { buildAmusementPark, type ParkVisuals } from './map/builders/parkBuilder';
import { buildDamAndBeach, type DamVisuals } from './map/builders/damBuilder';
import { buildMilitaryAirport, type AirportVisuals } from './map/builders/airportBuilder';
import { buildVehicles, type VehiclesVisuals } from './map/builders/vehiclesBuilder';
import { buildWorldColliders, generateWorldBlueprint, resolveWorldCollisions, sampleSupportHeight, DEFAULT_SPAWN, type WorldColliders } from './map/worldData';
import type { BrMapId } from './modesLogic';
import { getTerrainHeight } from './map/terrain';
import { AutoQualityController, FramePacer, detectDeviceProfile, effectiveFrameRateTarget, estimateRefreshHz, maxStepForProfile, qualityStepFor, readDeviceSignals, startStepForProfile, type DeviceProfile } from './perfLogic';

export type SceneMode = 'off' | 'lobby' | 'map' | 'match';

export interface MatchController {
  update(dt: number, t: number): void;
}

// Parte 13: degraus de qualidade em perfLogic (inclui o automático por FPS).

function makeSkyDome(top: number, horizon: number): THREE.Mesh {
  const geo = new THREE.SphereGeometry(900, 24, 12);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(top) }, horizon: { value: new THREE.Color(horizon) } },
    vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vP; uniform vec3 top; uniform vec3 horizon; void main(){ float h=clamp(normalize(vP).y*1.6+0.18,0.0,1.0); gl_FragColor=vec4(mix(horizon,top,pow(h,0.75)),1.0); }',
  });
  const dome = new THREE.Mesh(geo, mat);
  dome.name = 'SkyDome';
  dome.frustumCulled = false;
  return dome;
}

export class GameScene {
  mode: SceneMode = 'off';
  hero: Hero;
  // entrada do jogador (preenchida pela interface)
  moveX = 0;
  moveY = 0;
  sprint = false;
  private jumpQueued = false;

  private renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  private lobbyScene = new THREE.Scene();
  readonly mapScene = new THREE.Scene();
  private clock = new THREE.Clock();
  private raf = 0;
  private settings: Settings;
  private lobbyYaw = 0.5;
  private lobbyBgTex: THREE.Texture | null = null; // v27: fundo exato do jogo-teste
  private lobbyDrag = 0;

  // mapa
  private mapBuilt = false;
  private builtMapId: BrMapId | null = null;
  private mapGroup: THREE.Group | null = null;
  colliders: WorldColliders | null = null;
  vehicleVisuals: VehiclesVisuals | null = null;
  launchPadVisuals: LaunchPadVisuals | null = null;
  private paintedVehicles = new Map<string, Array<{ mesh: THREE.Mesh; original: THREE.Material }>>();
  private matchController: MatchController | null = null;
  private terrainVisuals: ReturnType<typeof buildTerrainAndOcean> | null = null;
  private propsVisuals: ReturnType<typeof buildEnvironmentProps> | null = null;
  private parkVisuals: ParkVisuals | null = null;
  private airportVisuals: AirportVisuals | null = null;
  private damVisuals: DamVisuals | null = null;
  private player = { x: DEFAULT_SPAWN.x, y: 0, z: DEFAULT_SPAWN.z, vy: 0, yaw: DEFAULT_SPAWN.spawnYaw, pitch: 0.32, grounded: true };
  private sun: THREE.DirectionalLight | null = null;
  private mapHemi: THREE.HemisphereLight | null = null;
  private night = false;
  fps = 0;
  readonly deviceProfile: DeviceProfile;
  // v61: controlador sem catraca (sobe de volta com folga sustentada)
  private auto: AutoQualityController;
  private pacer = new FramePacer();
  private workMsEma = 0; // tempo de CPU por frame (update+submit) suavizado
  private ambientFrame = 0;
  private autoTimer = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  refreshHz = 0; // taxa real da tela/WebView detectada (60/90/120)
  private rafIntervals: number[] = [];
  private lastRafAt = 0;
  private vehicleCullTimer = 0;

  constructor(canvas: HTMLCanvasElement, settings: Settings, jacket: number, profile?: DeviceProfile) {
    this.deviceProfile = profile ?? detectDeviceProfile(readDeviceSignals());
    this.auto = new AutoQualityController(startStepForProfile(this.deviceProfile));
    this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.deviceProfile !== 'fraco', powerPreference: 'high-performance' });
    // Cores vivas estilo battle royale mobile 2019, sem custar FPS
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.3, 1600) // v59: near maior = menos z-fighting longe;
    // v54: ambiente IBL gerado do céu/chão da ilha (sem arquivo, sem trocar
    // de motor): metal/vidro/água ganham reflexo coerente com a cena.
    // Trocar Three.js por outro motor exigiria reescrever render de todos
    // os sistemas (personagem, veículos, HUD 3D, online espelho) sem ganho
    // garantido no WebView — o ganho real aqui é luz/material/LOD.
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      envScene.add(makeSkyDome(0x2b6cb0, 0xd9ecf7));
      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(60, 24),
        new THREE.MeshBasicMaterial({ color: 0x3d5a34 }),
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -4;
      envScene.add(ground);
      const envTex = pmrem.fromScene(envScene, 0.04).texture;
      this.mapScene.environment = envTex;
      this.lobbyScene.environment = envTex;
      pmrem.dispose();
    } catch { /* WebView antigo sem PMREM: segue com luz direta */ }
    this.hero = buildHero(jacket);
    this.buildLobbyStage();
    this.applySettings(settings);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    const loop = (): void => {
      this.raf = requestAnimationFrame(loop);
      this.frame();
    };
    loop();
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const q = this.currentQuality();
    // resolução absoluta por degrau: DPR alto não multiplica à toa (era causa de FPS baixo)
    this.renderer.setPixelRatio(Math.min(q.pixelRatio * this.auto.resolutionScale, window.devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.fitLobbyBackground(w, h);
  }

  get currentSettings(): Settings { return this.settings; }

  /** Degrau efetivo já com teto do perfil do aparelho. */
  currentQuality() {
    return qualityStepFor(this.settings.quality, this.auto.step, this.settings.batterySaver, maxStepForProfile(this.deviceProfile));
  }

  applySettings(s: Settings): void {
    this.settings = s;
    const q = qualityStepFor(s.quality, this.auto.step, s.batterySaver, maxStepForProfile(this.deviceProfile));
    this.renderer.shadowMap.enabled = q.shadows;
    this.renderer.shadowMap.type = this.deviceProfile === 'fraco' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.toneMappingExposure = q.id === 'ultra' ? 1.21 : q.id === 'alto' ? 1.15 : q.id === 'medio' ? 1.12 : 1.08;
    // v55: IBL mais presente no alto/ultra (reflexo céu/chão), fraco leve.
    this.mapScene.environmentIntensity = this.night ? 0.12 : q.id === 'ultra' ? 0.92 : q.id === 'alto' ? 0.62 : q.id === 'medio' ? 0.45 : 0.25;
    this.lobbyScene.environmentIntensity = 0.35;
    if (this.sun) {
      this.sun.castShadow = q.shadows;
      const shadowExtent = q.id === 'ultra' ? 135 : 85;
      const sc = this.sun.shadow.camera;
      if (sc.right !== shadowExtent) {
        sc.left = -shadowExtent; sc.right = shadowExtent;
        sc.top = shadowExtent; sc.bottom = -shadowExtent;
        sc.updateProjectionMatrix();
      }
      if (this.sun.shadow.mapSize.x !== q.shadowMapSize) {
        this.sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.terrainVisuals?.setQuality(q.waterRealistic);
    this.propsVisuals?.setDensity(q.density);
    // v40: alcance visual por degrau (fraco desenha menos mundo)
    if (this.mapScene.fog instanceof THREE.Fog && !this.night) {
      this.mapScene.fog.far = q.fogFar;
      this.mapScene.fog.near = Math.round(q.fogFar * 0.22);
    }
    this.camera.far = Math.max(800, q.fogFar + 250); // v59: far justo melhora precisão de profundidade
    this.camera.updateProjectionMatrix();
    this.resize();
  }

  /** Recorte "cover" da arte do lobby (1376x768) para qualquer tela deitada,
   *  igual ao object-cover do repo: sem distorcer a imagem. */
  private fitLobbyBackground(w: number, h: number): void {
    const tex = this.lobbyBgTex;
    if (!tex || h <= 0) return;
    const imgAspect = 1376 / 768;
    const viewAspect = w / h;
    if (viewAspect > imgAspect) {
      const ry = imgAspect / viewAspect;
      tex.repeat.set(1, ry);
      tex.offset.set(0, (1 - ry) / 2);
    } else {
      const rx = viewAspect / imgAspect;
      tex.repeat.set(rx, 1);
      tex.offset.set((1 - rx) / 2, 0);
    }
  }

  // ---------- palco do lobby (novo) ----------
  private buildLobbyStage(): void {
    const scene = this.lobbyScene;
    // v27: fundo EXATO do lobby do repo jogo-teste (arena com portal violeta,
    // o padrão do repo) atrás do personagem. Cor de reserva igual ao fallback
    // do repo enquanto a arte carrega ou se ela falhar.
    scene.background = new THREE.Color(0x090b14);
    scene.fog = new THREE.Fog(0x090b14, 16, 46);
    new THREE.TextureLoader().load('art/lobby.jpg', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.lobbyBgTex = tex;
      scene.background = tex;
      this.fitLobbyBackground(window.innerWidth, window.innerHeight);
    });

    scene.add(new THREE.HemisphereLight(0xbfe3ff, 0x1c2a1e, 1.08)); // Parte 15: lobby mais claro
    const key = new THREE.DirectionalLight(0xfff2d8, 2.4);
    key.position.set(4, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.PointLight(0xa855f7, 30, 18);
    rim.position.set(-4, 3, -3);
    scene.add(rim);
    const rim2 = new THREE.PointLight(0xf59e0b, 22, 18);
    rim2.position.set(4.5, 2.4, -2.5);
    scene.add(rim2);

    // chão invisível que só recebe a sombra (a arte do repo é o chão visual)
    // + plataforma circular sob o personagem
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(16, 48),
      new THREE.ShadowMaterial({ opacity: 0.35 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.75, 0.22, 40),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.35 }),
    );
    platform.position.set(0, 0.11, 0.55);
    platform.receiveShadow = true;
    scene.add(platform);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.58, 0.035, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.9 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.23, 0.55);
    scene.add(ring);

    this.hero.group.position.set(0, 0.22, 0.55);
    scene.add(this.hero.group);
  }

  showLobby(): void {
    this.mode = 'lobby';
    if (this.hero.group.parent !== this.lobbyScene) {
      this.lobbyScene.add(this.hero.group);
      this.hero.group.position.set(0, 0.22, 0.55);
      this.hero.group.rotation.set(0, 0, 0);
      this.hero.group.scale.set(1, 1, 1);
      this.hero.group.visible = true;
    }
  }

  hide(): void {
    this.mode = 'off';
  }

  dragLobby(dx: number): void {
    this.lobbyDrag += dx * 0.008;
  }

  // ---------- mapa reaproveitado ----------
  async buildMap(onProgress: (pct: number, label: string) => void, mapId: BrMapId = 'bermuda'): Promise<void> {
    if (this.mapBuilt && this.builtMapId === mapId) {
      onProgress(100, 'Mapa pronto!');
      return;
    }
    // Troca de mapa: descarta o cenário anterior e gera o blueprint novo
    // (estruturas/veículos/tirolesas/colisores) antes de reconstruir.
    if (this.mapGroup) {
      this.mapScene.remove(this.mapGroup);
      this.mapGroup.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry?.dispose?.();
          const m = mesh.material as THREE.Material | THREE.Material[];
          if (Array.isArray(m)) m.forEach((x) => x.dispose?.()); else m?.dispose?.();
        }
      });
      this.mapGroup = null;
    }
    this.mapBuilt = false;
    this.paintedVehicles.clear();
    generateWorldBlueprint(undefined, 'bermuda');
    const step = async (pct: number, label: string): Promise<void> => {
      onProgress(pct, label);
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 10)));
    };
    const scene = this.mapScene;
    const group = new THREE.Group();
    this.mapGroup = group;
    scene.add(group);
    scene.background = new THREE.Color(0x87bfe8);
    scene.fog = new THREE.Fog(0xbcd9ee, 260, 1350);
    group.add(makeSkyDome(0x2b6cb0, 0xd9ecf7));
    if (this.mapHemi) scene.remove(this.mapHemi);
    if (this.sun) { scene.remove(this.sun); scene.remove(this.sun.target); }
    this.mapHemi = new THREE.HemisphereLight(0xd6ecff, 0x46663c, 1.16);
    scene.add(this.mapHemi);
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.85);
    sun.position.set(180, 260, 120);
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -70;
    sun.shadow.camera.right = 70;
    sun.shadow.camera.top = 70;
    sun.shadow.camera.bottom = -70;
    sun.shadow.camera.far = 700;
    // v55: normalBias menor — sombra cola no pé/piso sem acne (0,6 descolava).
    sun.shadow.bias = -0.00018;
    sun.shadow.normalBias = 0.14;
    sun.shadow.radius = 3;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;

    await step(12, 'Gerando texturas da ilha...');
    const textures = createProceduralTextures(this.renderer, this.deviceProfile === 'fraco' ? 2 : this.deviceProfile === 'medio' ? 8 : 16);
    await step(30, 'Montando terreno e oceano...');
    this.terrainVisuals = buildTerrainAndOcean(textures, false, new THREE.Vector3(0.55, 0.8, 0.35).normalize(), 'bermuda');
    group.add(this.terrainVisuals.group);
    await step(52, 'Levantando casas e prédios...');
    group.add(buildAllStructures(textures).group);
    await step(68, 'Plantando árvores e grama...');
    this.propsVisuals = buildEnvironmentProps(textures);
    group.add(this.propsVisuals.group);
    await step(80, 'Ligando pontes, tirolesas e lançadores...');
    group.add(buildBermudaBridge(textures));
    this.parkVisuals = buildAmusementPark();
    group.add(this.parkVisuals.group);
    this.airportVisuals = buildMilitaryAirport();
    group.add(this.airportVisuals.group);
    this.damVisuals = buildDamAndBeach();
    group.add(this.damVisuals.group);
    group.add(buildZiplines().group);
    this.launchPadVisuals = buildLaunchPads();
    group.add(this.launchPadVisuals.group);
    await step(90, 'Estacionando veículos...');
    this.vehicleVisuals = buildVehicles(textures);
    group.add(this.vehicleVisuals.root);
    this.colliders = buildWorldColliders();
    // troncos/pedras/barris/postes: os colisores nascem no propsBuilder e
    // precisam entrar aqui, senão dá para atravessar árvore e pedra
    if (this.propsVisuals) this.colliders.cylinders.push(...this.propsVisuals.colliders);
    this.applySettings(this.settings);
    if (this.night) this.setNightMode(true);
    this.mapBuilt = true;
    this.builtMapId = 'bermuda';
    await step(100, 'Mapa pronto!');
  }

  /** Parte 7: noite da Noite dos Infectados (fundo, neblina, lua e luz ambiente). */
  setNightMode(on: boolean): void {
    this.night = on;
    const scene = this.mapScene;
    if (on) {
      scene.background = new THREE.Color(0x070d1f);
      scene.fog = new THREE.Fog(0x0a1226, 60, 420);
      if (this.mapHemi) {
        this.mapHemi.color.set(0x3b4a7a);
        this.mapHemi.groundColor.set(0x0d1a12);
        this.mapHemi.intensity = 0.42;
      }
      if (this.sun) {
        this.sun.color.set(0x93b8ff);
        this.sun.intensity = 0.55;
      }
    } else {
      scene.background = new THREE.Color(0x87bfe8);
      scene.fog = new THREE.Fog(0xbcd9ee, 260, 1350);
      if (this.mapHemi) {
        this.mapHemi.color.set(0xcfe8ff);
        this.mapHemi.groundColor.set(0x3d5a34);
        this.mapHemi.intensity = 1.05;
      }
      if (this.sun) {
        this.sun.color.set(0xfff3da);
        this.sun.intensity = 2.6;
      }
    }
  }

  /**
   * Pinta a carroceria do veículo (sem skin na v34: sempre original).
   * Troca só os materiais físicos da carroceria por clones coloridos e
   * guarda os originais para restaurar ao sair. Null restaura.
   */
  paintVehicle(id: string, paint: { body: number; emissive: number; emissiveIntensity: number } | null): void {
    const previous = this.paintedVehicles.get(id);
    if (previous) {
      for (const { mesh, original } of previous) {
        const clone = mesh.material as THREE.Material;
        mesh.material = original;
        if (clone !== original) clone.dispose(); // v53: clone não vaza na GPU
      }
      this.paintedVehicles.delete(id);
    }
    if (!paint || !this.vehicleVisuals) return;
    const rig = this.vehicleVisuals.rigs.get(id);
    if (!rig) return;
    const painted: Array<{ mesh: THREE.Mesh; original: THREE.Material }> = [];
    rig.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as THREE.Material;
      // carroceria usa MeshPhysicalMaterial; vidro/rodas/detalhes usam outros
      if (!(material instanceof THREE.MeshPhysicalMaterial)) return;
      const clone = material.clone();
      clone.color.setHex(paint.body);
      clone.emissive.setHex(paint.emissive);
      clone.emissiveIntensity = paint.emissiveIntensity;
      painted.push({ mesh, original: material });
      mesh.material = clone;
    });
    if (painted.length > 0) this.paintedVehicles.set(id, painted);
  }

  enterMap(): void {
    this.mode = 'map';
    const p = this.player;
    p.x = DEFAULT_SPAWN.x;
    p.z = DEFAULT_SPAWN.z;
    p.yaw = DEFAULT_SPAWN.spawnYaw;
    p.pitch = 0.32;
    p.vy = 0;
    p.y = getTerrainHeight(p.x, p.z);
    this.mapScene.add(this.hero.group);
  }

  enterMatch(controller: MatchController): void {
    this.mode = 'match';
    this.matchController = controller;
  }

  exitMatch(): void {
    this.matchController = null;
    this.moveX = 0;
    this.moveY = 0;
    this.sprint = false;
  }

  /** Altura de apoio (terreno, telhados, pontes) para a partida. */
  supportHeight(x: number, y: number, z: number): number {
    if (!this.colliders) return getTerrainHeight(x, z);
    return sampleSupportHeight(x, y, z, this.colliders).y;
  }

  /** Empurra para fora de paredes, móveis, troncos, pedras e veículos. */
  collideWalls(pos: { x: number; y: number; z: number }, radius = 0.42): void {
    if (!this.colliders) return;
    resolveWorldCollisions(pos, this.colliders, radius);
  }

  queueJump(): void {
    this.jumpQueued = true;
  }

  look(dx: number, dy: number): void {
    const sens = lookSensitivity(this.settings.sensitivity);
    this.player.yaw -= dx * sens;
    this.player.pitch = THREE.MathUtils.clamp(this.player.pitch + dy * sens, -0.25, 1.15);
  }

  /** Sol segue a câmera com alvo preso à grade de texels da sombra:
   *  sem tremulação de borda (shimmer) ao andar, custo zero. */
  private updateSun(x: number, y: number, z: number): void {
    if (!this.sun) return;
    const extent = this.sun.shadow.camera.right || 85;
    const texel = (extent * 2) / Math.max(1, this.sun.shadow.mapSize.x);
    const sx = Math.round(x / texel) * texel;
    const sz = Math.round(z / texel) * texel;
    this.sun.position.set(sx + 180, y + 260, sz + 120);
    this.sun.target.position.set(sx, 0, sz);
  }

  private frame(): void {
    const workStart = performance.now();
    if (this.frameInner(workStart)) {
      // v61: folga de tempo de frame p/ o automático poder subir de volta
      const workMs = performance.now() - workStart;
      this.workMsEma = this.workMsEma === 0 ? workMs : this.workMsEma * 0.9 + workMs * 0.1;
    }
  }

  /** true se renderizou neste tick (pacing pode pular). */
  private frameInner(now: number): boolean {
    if (this.lastRafAt > 0 && this.rafIntervals.length < 240) {
      this.rafIntervals.push(now - this.lastRafAt);
      if (this.rafIntervals.length === 120) this.refreshHz = estimateRefreshHz(this.rafIntervals);
    }
    this.lastRafAt = now;
    // v61: meta efetiva única (saver + tela real) e pacing por deadline:
    // meta 90 em tela 120Hz agora rende ~90 FPS, não 60; tela 60Hz com
    // meta 120 não faz mais o automático despencar p/ o Mínimo.
    const target = effectiveFrameRateTarget(
      this.settings.frameRate, this.settings.batterySaver, this.refreshHz);
    if (!this.pacer.shouldRender(now, target)) return false;
    const rawDt = this.clock.getDelta();
    const dt = Math.min(0.05, rawDt);
    const t = this.clock.elapsedTime;
    this.fpsAcc += rawDt; // FPS real (sem teto que escondia travada)
    this.fpsFrames++;
    if (this.fpsAcc >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      if (this.settings.quality === 'auto' && this.mode === 'match') {
        this.autoTimer += 0.5;
        if (this.autoTimer >= 0.75) {
          this.autoTimer = 0;
          const decision = this.auto.update(
            this.fps, target, this.settings.batterySaver,
            maxStepForProfile(this.deviceProfile),
            this.workMsEma > 0 ? this.workMsEma : undefined,
          );
          if (decision.stepChanged) this.applySettings(this.settings);
          else if (decision.scaleChanged) this.resize();
        }
      }
    }
    if (this.mode === 'off') return false;

    if (this.mode === 'lobby') {
      this.lobbyYaw += dt * 0.25 + this.lobbyDrag;
      this.lobbyDrag *= 0.85;
      this.hero.group.rotation.y = this.lobbyYaw;
      this.hero.update(t, 0, 0, false, { speedMps: 0, holdingWeapon: false });
      const sway = Math.sin(t * 0.4) * 0.25;
      this.camera.position.set(sway, 1.88, 4.65);
      this.camera.lookAt(0, 1.2, 0.55);
      this.renderer.render(this.lobbyScene, this.camera);
      return true;
    }

    if (this.mode === 'match') {
      this.matchController?.update(dt, t);
      this.vehicleCullTimer += dt;
      if (this.vehicleCullTimer > 0.3 && this.vehicleVisuals) {
        this.vehicleCullTimer = 0;
        const cp = this.camera.position;
        for (const rig of this.vehicleVisuals.rigs.values()) {
          const dx = rig.group.position.x - cp.x;
          const dz = rig.group.position.z - cp.z;
          const lod = this.currentQuality().lodDistance + 70; rig.group.visible = dx * dx + dz * dz < lod * lod;
        }
      }
      this.ambientFrame++;
      if (this.ambientFrame % this.currentQuality().ambientAnimEvery === 0) {
        this.terrainVisuals?.updateWater(t);
        this.propsVisuals?.updateFoliage(t);
      }
      this.parkVisuals?.update(t, this.camera.position);
      this.airportVisuals?.update(t, this.camera.position);
      this.damVisuals?.update(t, this.camera.position);
      this.launchPadVisuals?.updatePads(t);
      this.updateSun(this.camera.position.x, this.camera.position.y, this.camera.position.z);
      this.renderer.render(this.mapScene, this.camera);
      return true;
    }

    // --- exploração do mapa (terceira pessoa) ---
    const p = this.player;
    const speed = this.sprint ? 10.5 : 6.8;
    const sin = Math.sin(p.yaw);
    const cos = Math.cos(p.yaw);
    // moveY: frente (+), moveX: direita (+), relativos à câmera
    const vx = (-sin * this.moveY + cos * this.moveX) * speed;
    const vz = (-cos * this.moveY - sin * this.moveX) * speed;
    const moving = Math.min(1, Math.hypot(this.moveX, this.moveY));
    if (moving > 0.05) {
      p.x = THREE.MathUtils.clamp(p.x + vx * dt, -630, 630);
      p.z = THREE.MathUtils.clamp(p.z + vz * dt, -630, 630);
      this.collideWalls(p);
    }
    const support = this.colliders
      ? sampleSupportHeight(p.x, p.y, p.z, this.colliders).y
      : getTerrainHeight(p.x, p.z);
    if (this.jumpQueued && p.grounded) {
      p.vy = 8.6;
      p.grounded = false;
    }
    this.jumpQueued = false;
    const terrainHere = getTerrainHeight(p.x, p.z);
    if (terrainHere < -0.95 && p.y < 0.45 && support <= 0.25) {
      // nadando na exploração: flutua na superfície, não anda no fundo
      p.y += (-1.25 - p.y) * Math.min(1, dt * 3.5);
      p.vy = 0;
      p.grounded = false;
    } else if (!p.grounded || p.y > support + 0.02) {
      p.vy -= 24 * dt;
      p.y += p.vy * dt;
      if (p.y <= support) {
        p.y = support;
        p.vy = 0;
        p.grounded = true;
      }
    } else {
      p.y = support;
      p.grounded = true;
    }

    this.hero.group.position.set(p.x, p.y, p.z);
    if (moving > 0.05) {
      const targetYaw = Math.atan2(vx, vz);
      let d = targetYaw - this.hero.group.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.hero.group.rotation.y += d * Math.min(1, dt * 12);
    }
    this.hero.update(t, moving * (this.sprint ? 1 : 0.75));

    const camDist = 6.2;
    const camY = p.y + 1.7 + Math.sin(p.pitch) * camDist;
    const camX = p.x + Math.sin(p.yaw) * Math.cos(p.pitch) * camDist;
    const camZ = p.z + Math.cos(p.yaw) * Math.cos(p.pitch) * camDist;
    const floorY = getTerrainHeight(camX, camZ) + 0.5;
    this.camera.position.set(camX, Math.max(camY, floorY), camZ);
    this.camera.lookAt(p.x, p.y + 1.55, p.z);
    this.updateSun(p.x, p.y, p.z);
    this.terrainVisuals?.updateWater(t);
    this.propsVisuals?.updateFoliage(t);
    this.parkVisuals?.update(t, this.camera.position);
      this.airportVisuals?.update(t, this.camera.position);
      this.damVisuals?.update(t, this.camera.position);
      this.launchPadVisuals?.updatePads(t);
    this.renderer.render(this.mapScene, this.camera);
    return true;
  }
}
