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
}

export const AUTO_QUALITY_STEPS: QualityStep[] = [
  { id: 'minimo', pixelRatio: 0.6, shadows: false, shadowMapSize: 512, density: 0.25, waterRealistic: false, lodDistance: 120 },
  { id: 'baixo', pixelRatio: 0.8, shadows: false, shadowMapSize: 512, density: 0.4, waterRealistic: false, lodDistance: 150 },
  { id: 'medio', pixelRatio: 1.0, shadows: false, shadowMapSize: 1024, density: 0.7, waterRealistic: false, lodDistance: 190 },
  { id: 'alto', pixelRatio: 1.35, shadows: true, shadowMapSize: 1536, density: 1, waterRealistic: true, lodDistance: 230 },
  { id: 'ultra', pixelRatio: 1.75, shadows: true, shadowMapSize: 2048, density: 1, waterRealistic: true, lodDistance: 280 },
];

export const AUTO_START_STEP = 3; // Alto (Snapdragon 8 Gen 2); desce rápido se cair

export type FrameRateTarget = 60 | 90 | 120;

export function sanitizeFrameRate(v: unknown): FrameRateTarget {
  return v === 60 || v === 90 || v === 120 ? v : 120;
}

/**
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
): number {
  const maxStep = batterySaver ? 2 : AUTO_QUALITY_STEPS.length - 1;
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
): QualityStep {
  if (quality === 'auto') {
    const maxStep = batterySaver ? 2 : AUTO_QUALITY_STEPS.length - 1;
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
