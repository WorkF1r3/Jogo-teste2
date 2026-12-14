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
  const base = stance === 'prone' ? 4.2 : stance === 'crouch' ? 7.5 : 11.5;
  const maxStep = base * (1 - 0.28 * clamp01(speedNorm)) * Math.max(0, dt);
  const d = angleDelta(target, current);
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}

export interface MoveTuning {
  accel: number;
  brake: number;
  airControl: number;
}
export function moveTuning(stance: StanceId, swimming = false): MoveTuning {
  if (swimming) return { accel: 7.5, brake: 5.5, airControl: 0 };
  if (stance === 'prone') return { accel: 7, brake: 11, airControl: 0 };
  if (stance === 'crouch') return { accel: 15, brake: 20, airControl: 0 };
  return { accel: 27, brake: 34, airControl: 7.5 };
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

/** Frequência da passada pela velocidade real, sem patinar os pés. */
export function gaitFrequency(speedMps: number, stance: StanceId = 'stand'): number {
  const speed = Math.max(0, speedMps);
  if (stance === 'prone') return 2.0 + speed * 1.05;
  if (stance === 'crouch') return 4.2 + speed * 0.95;
  // cadência de gente correndo: sobe com a velocidade sem virar
  // passinhos de robô nem passada gigante que patina
  return 4.6 + speed * 0.78;
}
export function strideAmplitude(speedMps: number, stance: StanceId = 'stand'): number {
  const speed = Math.max(0, speedMps);
  if (stance === 'prone') return Math.min(0.46, 0.16 + speed * 0.14);
  if (stance === 'crouch') return Math.min(0.54, 0.18 + speed * 0.1);
  return Math.min(0.78, 0.2 + speed * 0.062);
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
  underwater?: boolean;
  swimSpeed?: number;
  seated?: boolean;
  /** distância punho->apoio da arma (m), p/ mão esquerda alcançar */
  weaponReach?: number;
  /** false = sem arma nas mãos (lobby/idle): braços relaxados balançam */
  holdingWeapon?: boolean;
}
