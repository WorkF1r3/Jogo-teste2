// Layout personalizável do HUD da partida (posição/tamanho/opacidade dos
// botões principais), salvo no aparelho nas Configurações. Lógica pura.
// dx/dy são deslocamentos em % da largura/altura da tela a partir da
// posição padrão de cada botão; scale e opacity são % (100 = padrão).
export type HudButtonId =
  | 'fire' | 'scope' | 'jump' | 'crouch' | 'prone' | 'sprint' | 'reload'
  | 'joystick' | 'minimap' | 'weapons' | 'punch' | 'grenade' | 'wall'
  | 'heal' | 'killfeed' | 'mic' | 'team' | 'counter';

export interface HudButtonLayout {
  dx: number; // -45..45 (% da largura da tela)
  dy: number; // -45..45 (% da altura da tela)
  scale: number; // 60..160 (%)
  opacity: number; // 30..100 (%)
}

export type HudLayout = Record<HudButtonId, HudButtonLayout>;

export const HUD_BUTTONS: Array<{
  id: HudButtonId; testid: string; label: string; icon: string;
  /** Posição padrão aproximada no editor (% da tela, centro do botão). */
  x: number; y: number;
}> = [
  { id: 'minimap', testid: 'minimap', label: 'Minimapa', icon: '🗺️', x: 9, y: 18 },
  { id: 'joystick', testid: 'joystick', label: 'Joystick', icon: '🕹️', x: 12, y: 76 },
  { id: 'reload', testid: 'reload-btn', label: 'Recarregar', icon: '↻', x: 64, y: 62 },
  { id: 'scope', testid: 'scope-btn', label: 'Mirar', icon: '🔭', x: 73, y: 62 },
  { id: 'crouch', testid: 'crouch-btn', label: 'Agachar', icon: '⬇', x: 68, y: 84 },
  { id: 'jump', testid: 'jump-btn', label: 'Pular', icon: '⬆', x: 79, y: 84 },
  { id: 'fire', testid: 'fire-btn', label: 'Atirar', icon: '🎯', x: 91, y: 74 },
  { id: 'weapons', testid: 'weapon-stack', label: 'Armas (3 slots em cima)', icon: '🔫', x: 78, y: 14 },
  { id: 'punch', testid: 'punch-btn', label: 'Soco', icon: '👊', x: 58, y: 84 },
  { id: 'prone', testid: 'prone-btn', label: 'Deitar', icon: '🧎', x: 62, y: 66 },
  { id: 'sprint', testid: 'sprint-btn', label: 'Correr', icon: '🏃', x: 22, y: 58 },
  { id: 'grenade', testid: 'grenade-btn', label: 'Granada', icon: '💣', x: 8, y: 52 },
  { id: 'wall', testid: 'wall-btn', label: 'Parede de gel', icon: '🧊', x: 86, y: 34 },
  { id: 'heal', testid: 'heal-btn', label: 'Kit médico', icon: '🩹', x: 70, y: 46 },
  { id: 'killfeed', testid: 'kill-feed', label: 'Aviso de abate', icon: '💀', x: 50, y: 10 },
  { id: 'mic', testid: 'mic-btn', label: 'Microfone', icon: '🎙️', x: 20, y: 10 },
  { id: 'team', testid: 'allies', label: 'Equipe/amigos', icon: '👥', x: 10, y: 42 },
  { id: 'counter', testid: 'counter-box', label: 'Vivos/abates', icon: '🏆', x: 88, y: 6 },
];

export const HUD_BUTTON_IDS = HUD_BUTTONS.map((b) => b.id);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function defaultHudLayout(): HudLayout {
  const out = {} as HudLayout;
  for (const id of HUD_BUTTON_IDS) out[id] = { dx: 0, dy: 0, scale: 100, opacity: 100 };
  return out;
}

/** Aceita qualquer coisa salva (versão antiga/quebrada) e devolve layout válido. */
export function sanitizeHudLayout(raw: unknown): HudLayout {
  const out = defaultHudLayout();
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, Partial<HudButtonLayout> | undefined>;
  for (const id of HUD_BUTTON_IDS) {
    const b = src[id];
    if (!b || typeof b !== 'object') continue;
    out[id] = {
      dx: clampNum(b.dx, -45, 45, 0),
      dy: clampNum(b.dy, -45, 45, 0),
      scale: clampNum(b.scale, 40, 160, 100),
      opacity: clampNum(b.opacity, 30, 100, 100),
    };
  }
  return out;
}

export function isDefaultHudLayout(layout: HudLayout): boolean {
  return HUD_BUTTON_IDS.every((id) => {
    const b = layout[id];
    return b.dx === 0 && b.dy === 0 && b.scale === 100 && b.opacity === 100;
  });
}

/** Transform CSS aplicado ao botão real do HUD da partida. */
export function hudButtonTransform(b: HudButtonLayout): string {
  return `translate(${b.dx}vw, ${b.dy}vh) scale(${b.scale / 100})`;
}
