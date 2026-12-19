// v35: mobilidade e animação realistas, lógica pura e testável.
// O personagem não teleporta entre velocidades/posturas: acelera,
// freia, vira com limite angular e mistura andar/correr/agachar/
// deitar/nadar/no ar. Sem alocação por frame no caminho quente.

export type StanceId = 'stand' | 'crouch' | 'prone';

export interface PlanarVelocity { x: number; z: number }

export const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
export const smooth01 = (v: number): number => {
  const x = clamp01(v);
  return x * x * (3 - 2 * x);
};
/** Aproximação exponencial independente de FPS (60/90/120 igual). */
export function damp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-Math.max(0, rate) * Math.max(0, dt)));
}
export function angleDelta(target: number, current: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
/** Vira sem girar instantaneamente; correndo/agachado/deitado vira mais devagar. */
export function turnToward(
  current: number, target: number, dt: number, speedNorm = 0, stance: StanceId = 'stand',
): number {
  const base = stance === 'prone' ? 4.8 : stance === 'crouch' ? 8.5 : 13;
  const maxStep = base * (1 - 0.22 * clamp01(speedNorm)) * Math.max(0, dt);
  const d = angleDelta(target, current);
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}

export interface MoveTuning {
  accel: number;
  brake: number;
  airControl: number;
}
export function moveTuning(stance: StanceId, swimming = false): MoveTuning {
  if (swimming) return { accel: 5.5, brake: 5, airControl: 0 };
  if (stance === 'prone') return { accel: 8, brake: 12, airControl: 0 };
  if (stance === 'crouch') return { accel: 17, brake: 22, airControl: 0 };
  return { accel: 21, brake: 30, airControl: 7 };
}

export interface MoveInput { x: number; y: number; magnitude: number; forwardK: number }

/**
 * Entrada analógica do joystick/teclado: zona morta pequena, diagonal
 * limitada a 1 (antes W+D andava 41% mais rápido) e curva suave para
 * inclinar pouco = andar devagar, empurrar tudo = correr.
 */
export function normalizeMoveInput(x: number, y: number): MoveInput {
  const rawX = Number.isFinite(x) ? x : 0;
  const rawY = Number.isFinite(y) ? y : 0;
  const rawMag = Math.hypot(rawX, rawY);
  const deadzone = 0.07;
  if (rawMag <= deadzone) return { x: 0, y: 0, magnitude: 0, forwardK: 0 };
  const clampedMag = Math.min(1, rawMag);
  const scaled = Math.pow((clampedMag - deadzone) / (1 - deadzone), 1.12);
  const nx = rawX / rawMag;
  const ny = rawY / rawMag;
  return {
    x: nx * scaled,
    y: ny * scaled,
    magnitude: scaled,
    forwardK: ny,
  };
}

export interface GroundMoveOptions {
  stance: StanceId;
  sprintHeld?: boolean;
  scoped?: boolean;
  scopeZoom?: number;
  firing?: boolean;
  reloading?: boolean;
  healing?: boolean;
  swimming?: boolean;
  speedMult?: number;
}

/**
 * Velocidade-alvo no estilo BR mobile: empurrar o joystick todo para
 * frente corre (sem depender só do botão), lateral/trás são mais
 * lentos e mirar/atirar/curar seguram o corpo. A mesma regra vale
 * para jogador local, convidado no anfitrião e previsão do convidado.
 */
export function groundMoveSpeed(input: MoveInput, opts: GroundMoveOptions): number {
  if (opts.swimming) return opts.sprintHeld || input.magnitude > 0.92 ? 6.3 : 4.7;
  const mult = Number.isFinite(opts.speedMult) ? Math.max(0.5, Math.min(1.5, opts.speedMult ?? 1)) : 1;
  const autoSprint = input.magnitude >= 0.92 && input.forwardK >= 0.82;
  const sprinting = opts.stance === 'stand' && !opts.scoped && !opts.firing
    && !opts.reloading && !opts.healing
    && (autoSprint || (opts.sprintHeld && input.forwardK > 0.45));
  let speed = (sprinting ? 6.9 : 4.7) * mult; // v48: rápido porém controlado
  if (opts.stance === 'crouch') speed = 2.9 * mult;
  if (opts.stance === 'prone') speed = 1.7 * mult;
  // v59: direção vale também agachado/deitado (antes rastejar p/
  // trás/lado era tão rápido quanto p/ frente = anda torto)
  if (input.forwardK < -0.2) speed *= opts.stance === 'prone' ? 0.55 : 0.74;
  else if (Math.abs(input.x) > Math.abs(input.y)) {
    speed *= opts.stance === 'prone' ? 0.62 : opts.stance === 'crouch' ? 0.8 : 0.88;
  }
  if (opts.scoped) speed = Math.min(speed, (opts.scopeZoom ?? 0) >= 4 ? 2.7 : 3.5);
  else if (opts.firing) speed = Math.min(speed, 4.5);
  if (opts.reloading) speed = Math.min(speed, 4.3);
  if (opts.healing) speed = Math.min(speed, 3.2);
  return speed;
}

export function isSprinting(input: MoveInput, opts: GroundMoveOptions): boolean {
  return opts.stance === 'stand' && !opts.scoped && !opts.firing
    && !opts.reloading && !opts.healing && !opts.swimming
    && ((input.magnitude >= 0.92 && input.forwardK >= 0.82)
      || (Boolean(opts.sprintHeld) && input.forwardK > 0.45));
}

/**
 * Aceleração/freio no plano. `wish` já é a velocidade desejada (m/s).
 * No ar só corrige parte da trajetória, preservando o impulso do pulo.
 */
export function stepPlanarVelocity(
  vel: PlanarVelocity, wishX: number, wishZ: number, dt: number,
  stance: StanceId = 'stand', grounded = true, swimming = false,
): PlanarVelocity {
  const tuning = moveTuning(stance, swimming);
  const dx = wishX - vel.x;
  const dz = wishZ - vel.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.0001 || dt <= 0) return vel;
  const wishSpeed = Math.hypot(wishX, wishZ);
  const currentSpeed = Math.hypot(vel.x, vel.z);
  const braking = wishSpeed < currentSpeed * 0.82
    || (currentSpeed > 0.1 && wishSpeed > 0.1
      && (vel.x * wishX + vel.z * wishZ) / (currentSpeed * wishSpeed) < 0.25);
  const rate = !grounded && !swimming
    ? tuning.airControl
    : braking ? tuning.brake : tuning.accel;
  const step = Math.min(dist, rate * dt);
  vel.x += (dx / dist) * step;
  vel.z += (dz / dist) * step;
  if (wishSpeed === 0 && Math.hypot(vel.x, vel.z) < 0.035) {
    vel.x = 0;
    vel.z = 0;
  }
  return vel;
}

export interface StanceBlend { crouch: number; prone: number }
export function stepStanceBlend(
  blend: StanceBlend, stance: StanceId, dt: number,
): StanceBlend {
  // Levantar do chão é um pouco mais lento que deitar/agachar.
  blend.crouch = damp(blend.crouch, stance === 'crouch' ? 1 : 0,
    stance === 'crouch' ? 10 : 8, dt);
  blend.prone = damp(blend.prone, stance === 'prone' ? 1 : 0,
    stance === 'prone' ? 7.5 : 5.8, dt);
  if (blend.crouch < 0.001) blend.crouch = 0;
  if (blend.prone < 0.001) blend.prone = 0;
  return blend;
}

/**
 * Frequência angular da passada (rad/s) pela velocidade real.
 * v63: a conta antiga fazia o pé "andar" a ~1,6 m/s enquanto o corpo
 * ia a 4,7 m/s (e ~3,1 contra 6,9 correndo): patinação de mais de
 * 2×, a causa principal do boneco deslizando/robô. Cadência e
 * amplitude agora fecham com o comprimento do ciclo da passada:
 * velocidade ≈ comprimento do ciclo × ciclos por segundo.
 */
export function gaitFrequency(speedMps: number, stance: StanceId = 'stand'): number {
  const speed = Math.max(0, speedMps);
  if (stance === 'prone') return 2.6 + speed * 1.65;
  if (stance === 'crouch') return 4.4 + speed * 1.45;
  return 3.1 + speed * 1.58;
}
export function strideAmplitude(speedMps: number, stance: StanceId = 'stand'): number {
  const speed = Math.max(0, speedMps);
  if (stance === 'prone') return Math.min(0.5, 0.18 + speed * 0.16);
  if (stance === 'crouch') return Math.min(0.62, 0.24 + speed * 0.12);
  return Math.min(0.88, 0.32 + speed * 0.078);
}
/** Comprimento aproximado de um ciclo completo (2 passos), em metros. */
export function gaitCycleLength(speedMps: number, stance: StanceId = 'stand'): number {
  const legM = stance === 'prone' ? 0.72 : stance === 'crouch' ? 0.8 : 0.92;
  return 4 * legM * Math.sin(strideAmplitude(speedMps, stance));
}
/** Velocidade que os pés "enxergam": perto da velocidade do corpo. */
export function gaitFootSpeed(speedMps: number, stance: StanceId = 'stand'): number {
  return gaitCycleLength(speedMps, stance)
    * gaitFrequency(speedMps, stance) / (Math.PI * 2);
}

/**
 * Curvas de uma passada (fase 0..2π, contato do pé esquerdo em 0):
 * apoio firme com joelho quase reto, balanço com joelho dobrado e
 * pé levantado, calcanhar primeiro e ponta por último. É o que tira
 * o andar de "tesoura simétrica" de boneco procedural.
 */
export interface GaitCurves {
  thigh: number; knee: number; ankle: number; lift: number; contact: number;
}
export function gaitCurves(phase: number, amplitude: number): GaitCurves {
  const s = Math.sin(phase);
  const c = Math.cos(phase);
  // balanço = metade do ciclo em que a perna vem para frente
  const swing = Math.max(0, -c);
  const stancePhase = Math.max(0, c);
  return {
    // coxa com leve assimetria: empurrão atrás dura mais que o avanço
    thigh: (s + 0.12 * Math.sin(phase * 2)) * amplitude,
    knee: 0.06 + swing * swing * (0.55 + amplitude * 0.75)
      + stancePhase * 0.1,
    ankle: -s * amplitude * 0.55 + swing * 0.28 - stancePhase * 0.12,
    lift: swing * swing,
    contact: stancePhase,
  };
}

/** Envelope do tranco de um tiro: sobe em ~30 ms e volta em ~180 ms. */
export function recoilKick(ageSeconds: number, strength = 1): number {
  if (!Number.isFinite(ageSeconds) || ageSeconds < 0 || ageSeconds > 0.3) return 0;
  const attack = Math.min(1, ageSeconds / 0.03);
  const decay = Math.exp(-ageSeconds * 11);
  return attack * decay * Math.max(0, Math.min(2, strength));
}

/**
 * Fases da recarga (0..1): mão esquerda sai do apoio, tira o
 * carregador, busca outro embaixo, encaixa e dá o tapa/ferrolho.
 * Pesos separados p/ a pose e a arma acompanharem a mesma história.
 */
export interface ReloadWeights {
  handDrop: number; magOut: number; magIn: number; charge: number; tilt: number;
}
export function reloadWeights(progress: number): ReloadWeights {
  const p = clamp01(progress);
  const bell = (a: number, b: number): number => {
    if (p <= a || p >= b) return 0;
    return Math.sin(((p - a) / (b - a)) * Math.PI);
  };
  return {
    handDrop: bell(0.04, 0.86),
    magOut: bell(0.08, 0.42),
    magIn: bell(0.42, 0.78),
    charge: bell(0.74, 0.99),
    tilt: bell(0.05, 0.92),
  };
}

/** Saque da arma (0..1): nasce baixa/inclinada e assenta no ombro. */
export function drawWeights(progress: number): { raise: number; tilt: number; settle: number } {
  const p = clamp01(progress);
  const raise = smooth01(p);
  return {
    raise,
    tilt: (1 - raise) * 0.55,
    // pequeno excesso no fim (a arma "encaixa", não para seca)
    settle: Math.sin(Math.min(1, Math.max(0, (p - 0.72) / 0.28)) * Math.PI) * 0.35,
  };
}

/**
 * Balanço da câmera sincronizado com a passada: dois apoios por
 * ciclo, amplitude contida e quase zero mirando (sem enjoo).
 */
export function cameraBobOffset(
  gaitPhase: number, speedMps: number, scoped = false, stance: StanceId = 'stand',
): { y: number; roll: number } {
  const speedK = clamp01(speedMps / 6.9);
  const stanceK = stance === 'prone' ? 0.25 : stance === 'crouch' ? 0.55 : 1;
  const amp = (0.012 + speedK * 0.026) * stanceK * (scoped ? 0.18 : 1);
  return {
    y: -Math.abs(Math.cos(gaitPhase)) * amp + amp * 0.55,
    roll: Math.sin(gaitPhase) * amp * 0.16,
  };
}

/** Inclinação lateral ao virar/andar de lado e para frente ao correr. */
export function bodyLean(
  turnRate: number, strafe: number, speedNorm: number,
): { roll: number; pitch: number } {
  return {
    roll: Math.max(-0.22, Math.min(0.22, -turnRate * 0.035 - strafe * 0.1 * clamp01(speedNorm))),
    pitch: 0.035 + clamp01(speedNorm) * 0.13,
  };
}

/** Absorção de pouso: 1 no impacto, volta a 0 em ~0,38s. */
export function landingAbsorb(secondsSinceLand: number, impactSpeed = 8): number {
  if (!Number.isFinite(secondsSinceLand) || secondsSinceLand < 0 || secondsSinceLand > 0.42) return 0;
  const strength = Math.max(0.35, Math.min(1, impactSpeed / 13));
  return Math.sin((secondsSinceLand / 0.42) * Math.PI) * strength;
}

export interface PoseOptions {
  stance?: StanceId;
  crouchBlend?: number;
  proneBlend?: number;
  speedMps?: number;
  strafe?: number; // -1 esquerda, +1 direita (relativo ao corpo)
  turnRate?: number; // rad/s
  pitch?: number; // mira para cima/baixo
  airborne?: boolean;
  verticalVelocity?: number;
  landing?: number; // 0..1 absorção
  reload?: number; // 0..1 progresso, -1 sem recarregar
  recoil?: number;
  /** v63: progresso do saque 0..1 (-1 = arma já assentada) */
  draw?: number;
  /** v63: tranco instantâneo do tiro 0..1 (envelope curto) */
  kick?: number;
  /** v63: direção do movimento relativa ao corpo (-1..1) */
  velocityForward?: number;
  velocityStrafe?: number;
  /** v63: mirando de verdade (ADS), não só carregando a arma */
  ads?: boolean;
  firing?: boolean;
  underwater?: boolean;
  swimSpeed?: number;
  seated?: boolean;
  /** v60: reclinação do encosto (rad) e braços no volante do motorista */
  seatedLean?: number;
  seatedDriver?: boolean;
  /** distância punho->apoio da arma (m), p/ mão esquerda alcançar */
  weaponReach?: number;
  /** false = sem arma nas mãos (lobby/idle): braços relaxados balançam */
  holdingWeapon?: boolean;
}
