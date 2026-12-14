// Herói do lobby/partida (v24): modelo humano adulto novo
// (feminina Aurora / masculino Atlas, CC0), roupa completa por
// skin e mochila personalizada. Nenhum personagem quadrado,
// chibi ou procedural visível — enquanto o modelo carrega, o
// grupo fica vazio (nunca aparece boneco feio de reserva).
import * as THREE from 'three';
import { JACKETS } from './store.ts';
import { characterById, type CharacterId } from './progression.ts';
import { backpackById, outfitById, type BackpackDef, type OutfitDef } from './cosmetics.ts';
import type { KayKitAction } from './kaykit.ts';
import {
  AURORA_MODEL, ATLAS_MODEL, createHumanFigure, loadHumanTemplate,
  type Gender, type HumanFigure,
} from './characters.ts';

export { AURORA_MODEL, ATLAS_MODEL };
export const HERO_PROPORTIONS = {
  heightM: 1.79, headHeightM: 0.26, headsTall: 6.88,
  shoulderWidthM: 0.42, legLengthM: 1.06, hipHeightM: 1.06,
} as const;

export interface Hero {
  group: THREE.Group;
  character: CharacterId;
  setJacket(index: number): void;
  setOutfit(colors: { color: number; accent: number; style?: OutfitDef['style'] } | null): void;
  setOutfitById(id: string): void;
  setBackpackById(id: string): void;
  setCharacter(id: CharacterId): void;
  update(t: number, moving: number, aiming?: number, swimming?: boolean): void;
  playAction(action: KayKitAction): boolean;
}

export function buildHero(jacketIndex: number, charId: CharacterId = 'vex'): Hero {
  const group = new THREE.Group();
  group.name = 'heroi-humano';
  let jacket = jacketIndex;
  let character: CharacterId = charId;
  let outfit: OutfitDef | null = null;
  let backpack: BackpackDef = backpackById('padrao');
  const figures = new Map<Gender, HumanFigure>();
  let active: HumanFigure | null = null;

  const outfitFromColors = (
    colors: { color: number; accent: number; style?: OutfitDef['style'] } | null,
  ): OutfitDef | null => {
    if (!colors) return null;
    // acha a skin pelo estilo/cores para roupa completa coerente
    return outfit && outfit.color === colors.color && outfit.accent === colors.accent
      ? outfit
      : { ...outfitById('padrao'), color: colors.color, accent: colors.accent, style: colors.style };
  };
  const activate = (): void => {
    const gender = characterById(character).gender;
    for (const [g, fig] of figures) fig.group.visible = g === gender;
    active = figures.get(gender) ?? null;
    if (active) {
      active.setOutfit(outfit);
      active.setBackpack(backpack);
    }
  };
  for (const gender of ['f', 'm'] as Gender[]) {
    loadHumanTemplate(gender).then((template) => {
      const fig = createHumanFigure(template, gender, { outfit, backpack });
      fig.group.visible = false;
      figures.set(gender, fig);
      group.add(fig.group);
      activate();
    }).catch(() => { /* sem boneco quadrado de reserva: tenta de novo no próximo build */ });
  }

  return {
    group,
    get character() { return character; },
    playAction(name: KayKitAction): boolean {
      return active ? active.playAction(name) : false;
    },
    setJacket(index: number): void {
      jacket = index;
      if (!outfit && active) {
        const j = JACKETS[jacket] ?? JACKETS[0];
        active.setOutfit({ ...outfitById('padrao'), color: j.color, accent: j.accent, style: undefined });
      }
    },
    setOutfit(colors): void {
      outfit = outfitFromColors(colors);
      if (active) active.setOutfit(outfit);
    },
    setOutfitById(id: string): void {
      outfit = id === 'padrao' ? null : outfitById(id);
      if (active) active.setOutfit(outfit);
    },
    setBackpackById(id: string): void {
      backpack = backpackById(id);
      if (active) active.setBackpack(backpack);
    },
    setCharacter(id: CharacterId): void {
      character = id;
      activate(); // feminina/masculino selecionável
    },
    update(t: number, moving: number, aiming = 0, swimming = false): void {
      if (active) active.pose(t, moving, aiming, swimming);
    },
  };
}
