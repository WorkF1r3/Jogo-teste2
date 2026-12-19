// Qualidade gráfica automática + meta de FPS (60/90/120) + economia de
// bateria. Lógica pura e testável: o jogo mede o FPS real do aparelho e
// sobe/desce degraus (resolução, sombras, densidade) mirando a meta
// escolhida, sem o jogador adivinhar configuração.

export interface QualityStep {
  id: string;
  /** Resolução de render absoluta (1 = pixels CSS). Não multiplica DPR. */
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  density: number;
  waterRealistic: boolean;
  lodDistance: number;
  /** v40: neblina/alcance visual (m) — fraco enxerga menos longe, desenha menos. */
  fogFar: number;
  /** v40: escala de partículas/efeitos (0..1). */
  particleScale: number;
  /** v40: anima água/folhagem a cada N frames (1 = todo frame). */
  ambientAnimEvery: number;
  /** v61: distância (m) em que bot longe some do render e pensa 1/3 dos
   *  frames. Antes o match usava tabela própria e 'auto' era sempre 180m,
   *  ignorando o degrau real (fraco no Mínimo ainda desenhava bot a 180m). */
  botLodDistance: number;
}

export const AUTO_QUALITY_STEPS: QualityStep[] = [
  { id: 'minimo', pixelRatio: 0.55, shadows: false, shadowMapSize: 512, density: 0.18, waterRealistic: false, lodDistance: 95, fogFar: 520, particleScale: 0.3, ambientAnimEvery: 4, botLodDistance: 95 },
  { id: 'baixo', pixelRatio: 0.75, shadows: false, shadowMapSize: 512, density: 0.35, waterRealistic: false, lodDistance: 130, fogFar: 700, particleScale: 0.5, ambientAnimEvery: 3, botLodDistance: 120 },
  { id: 'medio', pixelRatio: 1.0, shadows: false, shadowMapSize: 1024, density: 0.65, waterRealistic: false, lodDistance: 175, fogFar: 950, particleScale: 0.75, ambientAnimEvery: 2, botLodDistance: 160 },
  { id: 'alto', pixelRatio: 1.35, shadows: true, shadowMapSize: 1536, density: 1, waterRealistic: true, lodDistance: 230, fogFar: 1250, particleScale: 1, ambientAnimEvery: 1, botLodDistance: 190 },
  { id: 'ultra', pixelRatio: 2.0, shadows: true, shadowMapSize: 2560, density: 1, waterRealistic: true, lodDistance: 330, fogFar: 1600, particleScale: 1.25, ambientAnimEvery: 1, botLodDistance: 240 }, // v60: Ultra pesado de verdade (Ace 2 Pro)
];

export const AUTO_START_STEP = 3; // Alto (Snapdragon 8 Gen 2); desce rápido se cair

export type FrameRateTarget = 30 | 60 | 90 | 120;

export function sanitizeFrameRate(v: unknown): FrameRateTarget {
  return v === 30 || v === 60 || v === 90 || v === 120 ? v : 120;
}

/**
 * Regra antiga de um passo (mantida p/ compatibilidade de teste). A cena
 * usa AutoQualityController (v61): esta regra sozinha tem a catraca de
 * mão única — subir exige FPS acima da meta que o pacing nunca entrega.
 * Próximo degrau mirando a meta de FPS:
 * - abaixo de 70% da meta: desce 2 degraus (emergência, ex.: 20 FPS)
 * - abaixo de 92% da meta: desce 1
 * - acima de 112% da meta (folga real): sobe 1
 * Economia de bateria: teto no degrau Médio e meta efetiva no máximo 90,
 * mantendo FPS alto com menos resolução/efeito.
 */
export function nextAutoQualityStep(
  current: number,
  fps: number,
  targetFps: number = 60,
  batterySaver: boolean = false,
  profileMaxStep: number = AUTO_QUALITY_STEPS.length - 1,
): number {
  const maxStep = Math.min(profileMaxStep, batterySaver ? 2 : AUTO_QUALITY_STEPS.length - 1);
  const step = Math.min(maxStep, Math.max(0, Math.floor(current)));
  if (!Number.isFinite(fps) || fps <= 0) return step;
  const target = batterySaver ? Math.min(targetFps, 90) : targetFps;
  if (fps < target * 0.7) return Math.max(0, step - 2);
  if (fps < target * 0.92) return Math.max(0, step - 1);
  if (fps > target * 1.12) return Math.min(maxStep, step + 1);
  return step;
}

export function qualityStepFor(
  quality: string,
  autoStep: number,
  batterySaver: boolean = false,
  profileMaxStep: number = AUTO_QUALITY_STEPS.length - 1,
): QualityStep {
  if (quality === 'auto') {
    const maxStep = Math.min(profileMaxStep, batterySaver ? 2 : AUTO_QUALITY_STEPS.length - 1);
    return AUTO_QUALITY_STEPS[
      Math.min(maxStep, Math.max(0, Math.floor(autoStep)))
    ];
  }
  const step = AUTO_QUALITY_STEPS.find((s) => s.id === quality)
    ?? AUTO_QUALITY_STEPS[AUTO_START_STEP];
  if (batterySaver && AUTO_QUALITY_STEPS.indexOf(step) > 2) {
    return AUTO_QUALITY_STEPS[2];
  }
  return step;
}

/** Intervalo mínimo entre renders para a meta (frame pacing). */
export function frameIntervalMs(targetFps: number): number {
  return 1000 / Math.max(1, targetFps);
}

/**
 * Taxa de atualização estimada a partir dos intervalos reais de rAF.
 * Retorna 60/90/120 mais próximo do mediano, ou 0 se sem amostras.
 */
export function estimateRefreshHz(intervalsMs: number[]): number {
  const valid = intervalsMs.filter((v) => v > 2 && v < 50).sort((a, b) => a - b);
  if (valid.length < 10) return 0;
  const median = valid[Math.floor(valid.length / 2)];
  const hz = 1000 / median;
  const options = [60, 90, 120, 144];
  return options.reduce((best, o) => (Math.abs(o - hz) < Math.abs(best - hz) ? o : best), 60);
}

// ---------- v40: perfil do aparelho (fraco / médio / forte) ----------
// O jogo precisa rodar em qualquer celular: quem tem aparelho fraco já
// nasce no degrau certo e com meta de FPS alcançável, em vez de começar
// no Alto travando até o automático perceber.

export type DeviceProfile = 'fraco' | 'medio' | 'forte';

export interface DeviceSignals {
  /** navigator.hardwareConcurrency (núcleos). */
  cores?: number;
  /** navigator.deviceMemory em GB (Chrome/Android; pode faltar). */
  memoryGb?: number;
  /** devicePixelRatio da tela. */
  dpr?: number;
  /** Maior lado da tela em pixels CSS. */
  screenLongSide?: number;
  /** Nome da GPU (WEBGL_debug_renderer_info), quando disponível. */
  gpu?: string;
}

const WEAK_GPU = /(mali-t|mali-4|mali-g3|mali-g5[0-9]\b|adreno \(tm\) [0-4]|adreno [0-4]\d\d\b|powervr|sgx|vivante|videocore)/i;
const STRONG_GPU = /(adreno \(tm\) [7-9]|adreno [7-9]\d\d|mali-g7|mali-g8|xclipse|immortalis|apple a1[5-9]|apple m)/i;

export function detectDeviceProfile(sig: DeviceSignals): DeviceProfile {
  let score = 0;
  const cores = sig.cores ?? 0;
  if (cores >= 8) score += 2; else if (cores >= 6) score += 1; else if (cores > 0 && cores <= 4) score -= 2;
  const mem = sig.memoryGb ?? 0;
  if (mem >= 8) score += 2; else if (mem >= 6) score += 1; else if (mem > 0 && mem <= 3) score -= 2; else if (mem > 0 && mem <= 4) score -= 1;
  const gpu = sig.gpu ?? '';
  if (STRONG_GPU.test(gpu)) score += 3;
  if (WEAK_GPU.test(gpu)) score -= 3;
  const pixels = (sig.screenLongSide ?? 0) * (sig.dpr ?? 1);
  if (pixels > 2600) score -= 1; // tela gigante cobra resolução
  if (score >= 4) return 'forte';
  if (score <= -2) return 'fraco';
  return 'medio';
}

/** Degrau inicial do Automático por perfil (fraco já nasce leve). */
export function startStepForProfile(profile: DeviceProfile): number {
  return profile === 'forte' ? 3 : profile === 'medio' ? 2 : 1;
}

/** Teto do Automático por perfil (fraco nunca sobe pra sombra/ultra). */
export function maxStepForProfile(profile: DeviceProfile, batterySaver = false): number {
  const byProfile = profile === 'forte' ? AUTO_QUALITY_STEPS.length - 1 : profile === 'medio' ? 3 : 2;
  return batterySaver ? Math.min(byProfile, 2) : byProfile;
}

/** Meta de FPS sugerida por perfil (o jogador pode trocar nas configurações). */
export function suggestedFrameRate(profile: DeviceProfile): FrameRateTarget {
  return profile === 'forte' ? 120 : profile === 'medio' ? 60 : 30;
}

/**
 * Resolução dinâmica fina: escala 0.7..1 sobre o pixelRatio do degrau,
 * ajustada pelo FPS medido antes de trocar de degrau (sem serrilhar à toa).
 */
export function nextResolutionScale(current: number, fps: number, targetFps: number): number {
  const cur = Math.min(1, Math.max(0.7, current));
  if (!Number.isFinite(fps) || fps <= 0 || targetFps <= 0) return cur;
  if (fps < targetFps * 0.82) return Math.max(0.7, Math.round((cur - 0.1) * 100) / 100);
  if (fps < targetFps * 0.94) return Math.max(0.7, Math.round((cur - 0.05) * 100) / 100);
  // v61: recuperar exige SUSTENTAR a meta, não passar dela — o pacing limita
  // o FPS medido à meta, então ">108% da meta" era inalcançável e a escala
  // ficava presa em 0,7 para sempre depois de uma queda transitória.
  if (fps >= targetFps * 0.97) return Math.min(1, Math.round((cur + 0.05) * 100) / 100);
  return cur;
}

/**
 * v61: meta EFETIVA única — a mesma no pacing, no degrau e na resolução.
 * Antes eram três valores divergentes: pacing capava em 90 no saver mas a
 * escala mirava 120 (despencava p/ 0,7), e tela de 60Hz com meta 120 fazia
 * o automático descer até o Mínimo sem nunca poder voltar.
 */
export function effectiveFrameRateTarget(
  settingsFrameRate: number,
  batterySaver: boolean,
  refreshHz: number,
): number {
  let target = sanitizeFrameRate(settingsFrameRate);
  if (batterySaver) target = Math.min(target, 90) as FrameRateTarget;
  if (refreshHz > 0) target = Math.min(target, refreshHz) as FrameRateTarget;
  return Math.max(30, target);
}

/**
 * v61: frame pacing por deadline acumulador.
 * O pacing antigo (renderiza se passou intervalo-1,5ms desde o último)
 * quebrava combinações tela/meta: meta 90 em tela 120Hz renderizava a
 * 60 FPS reais (tick de 8,33ms sempre "cedo demais", próximo em 16,67ms)
 * e meta 60 em tela 90Hz virava 45 FPS. Com deadline que avança de
 * intervalo em intervalo, a média é a meta (90@120Hz = 3 de cada 4 ticks).
 */
export class FramePacer {
  private deadline = 0;
  private target = 0;

  /** true = pode renderizar neste tick de rAF. */
  shouldRender(nowMs: number, targetFps: number): boolean {
    const interval = frameIntervalMs(targetFps);
    if (targetFps !== this.target || this.deadline === 0) {
      this.target = targetFps;
      this.deadline = nowMs;
    }
    // 1ms de tolerância p/ jitter do rAF sem vazar p/ o tick anterior
    if (nowMs + 1 < this.deadline) return false;
    this.deadline += interval;
    // travada/aba oculta: ressincroniza em vez de renderizar em rajada
    if (this.deadline < nowMs - interval) this.deadline = nowMs + interval;
    return true;
  }

  reset(): void {
    this.deadline = 0;
    this.target = 0;
  }
}

export interface AutoQualityDecision {
  step: number;
  resolutionScale: number;
  stepChanged: boolean;
  scaleChanged: boolean;
}

/**
 * v61: controlador do Automático sem a catraca de mão única.
 *
 * O bug: subir de degrau exigia FPS > 112% da meta, mas o frame pacing
 * limita o FPS medido à própria meta — subir era impossível, descer era
 * permanente. Ultra nunca era alcançado no automático e uma queda
 * transitória condenava o resto da partida ao degrau baixo.
 *
 * Agora: descer continua imediato (emergência <70%, queda <92%, com a
 * resolução dinâmica absorvendo a queda leve antes do degrau); subir é
 * uma SONDA com folga de tempo de frame — sustentar ≥97% da meta com o
 * trabalho de CPU ≤85% do orçamento por 3 janelas seguidas sobe 1 degrau.
 * Se a sonda falhar (descer logo depois de subir), o cooldown p/ sondar
 * de novo dobra (6→12→24 janelas), sem travar a sessão para sempre.
 */
export class AutoQualityController {
  step: number;
  resolutionScale = 1;
  private goodStreak = 0;
  private windowsSinceStepUp = Number.POSITIVE_INFINITY;
  private probeCooldown = 0;
  private probeBackoff = 6;

  constructor(startStep: number) {
    this.step = Math.min(AUTO_QUALITY_STEPS.length - 1, Math.max(0, Math.floor(startStep)));
  }

  /**
   * Uma janela de medição (~1s). `workMs` = tempo médio de trabalho de CPU
   * por frame renderizado (update+submit, sem espera de vsync); opcional.
   */
  update(
    fps: number,
    targetFps: number,
    batterySaver: boolean = false,
    profileMaxStep: number = AUTO_QUALITY_STEPS.length - 1,
    workMs?: number,
  ): AutoQualityDecision {
    const maxStep = Math.min(profileMaxStep, batterySaver ? 2 : AUTO_QUALITY_STEPS.length - 1);
    const prevStep = this.step;
    const prevScale = this.resolutionScale;
    this.step = Math.min(maxStep, Math.max(0, this.step));
    if (this.probeCooldown > 0) this.probeCooldown--;
    this.windowsSinceStepUp++;
    const done = (): AutoQualityDecision => ({
      step: this.step,
      resolutionScale: this.resolutionScale,
      stepChanged: this.step !== prevStep,
      scaleChanged: this.resolutionScale !== prevScale,
    });
    if (!Number.isFinite(fps) || fps <= 0 || targetFps <= 0) return done();

    const ratio = fps / targetFps;
    if (ratio < 0.92) {
      this.goodStreak = 0;
      // sonda que falhou: espera cada vez mais p/ tentar subir de novo
      if (this.windowsSinceStepUp <= 6 && this.step > 0) {
        this.probeCooldown = this.probeBackoff;
        this.probeBackoff = Math.min(24, this.probeBackoff * 2);
      }
      this.windowsSinceStepUp = Number.POSITIVE_INFINITY;
      if (ratio < 0.7) {
        this.step = Math.max(0, this.step - 2); // emergência (ex.: 20 FPS)
      } else if (ratio >= 0.82 && this.resolutionScale > 0.7) {
        // queda leve: resolução dinâmica absorve antes de perder o degrau
        this.resolutionScale = Math.max(0.7, Math.round((this.resolutionScale - 0.05) * 100) / 100);
      } else {
        this.step = Math.max(0, this.step - 1);
      }
      return done();
    }

    if (ratio >= 0.97) {
      const budgetMs = frameIntervalMs(targetFps);
      const workOk = workMs === undefined || !Number.isFinite(workMs) || workMs <= budgetMs * 0.85;
      if (!workOk) {
        this.goodStreak = 0;
        return done();
      }
      this.goodStreak++;
      // primeiro recupera a resolução perdida, depois sonda o degrau acima
      if (this.resolutionScale < 1) {
        this.resolutionScale = Math.min(1, Math.round((this.resolutionScale + 0.05) * 100) / 100);
        return done();
      }
      if (this.step < maxStep && this.goodStreak >= 3 && this.probeCooldown === 0) {
        this.step++;
        this.goodStreak = 0;
        this.windowsSinceStepUp = 0;
      }
      return done();
    }

    // entre 92% e 97%: segura o degrau, zera a sequência boa
    this.goodStreak = 0;
    return done();
  }
}

/** Lê os sinais reais do aparelho (navegador/WebView). */
export function readDeviceSignals(): DeviceSignals {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as Navigator & { deviceMemory?: number };
  let gpu = '';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') as WebGLRenderingContext | null;
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    if (gl && ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
    // v53: solta o contexto de sondagem (contexto WebGL é recurso escasso)
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* sem GPU legível: decide pelos outros sinais */ }
  return {
    cores: nav.hardwareConcurrency,
    memoryGb: nav.deviceMemory,
    dpr: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
    screenLongSide: typeof window !== 'undefined' ? Math.max(window.innerWidth, window.innerHeight) : 0,
    gpu,
  };
}
