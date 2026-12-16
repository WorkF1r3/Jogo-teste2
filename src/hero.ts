// Herói do lobby/partida: modelo humano adulto novo
// (feminina Aurora / masculino Atlas, CC0), roupa padrão atual
// (sem skin): top/camiseta branca, shorts bege ou calça longa
// arredondados seguindo o corpo,
// tênis preto detalhado, capacete nível 1/2/3
// e mochila realista.
// Nenhum personagem quadrado,
// chibi ou procedural visível — enquanto o modelo carrega, o
// grupo fica vazio (nunca aparece boneco feio de reserva).
import * as THREE from 'three';
import { characterById, type CharacterId } from './progression.ts';
import { backpackById, DEFAULT_WARDROBE, type BackpackDef, type WardrobeState } from './cosmetics.ts';
import type { KayKitAction } from './kaykit.ts';
import {
  AURORA_MODEL, ATLAS_MODEL, createHumanFigure, loadHumanTemplate,
  type Gender, type HumanFigure, type PoseOptions,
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
  setOutfitById(id: string): void;
  setOutfitEquipped(equipped: boolean): void;
  setWardrobe(wardrobe: WardrobeState): void;
  setBackpackById(id: string): void;
  setHelmet(level: number): void;
  setVest(level: number): void;
  setCharacter(id: CharacterId): void;
  update(t: number, moving: number, aiming?: number, swimming?: boolean, opts?: PoseOptions): void;
  playAction(action: KayKitAction): boolean;
  handAnchor(side: 'L' | 'R'): import('three').Vector3 | null;
}

export function buildHero(jacketIndex: number, charId: CharacterId = 'nina'): Hero {
  const group = new THREE.Group();
  group.name = 'heroi-humano';
  let jacket = jacketIndex;
  let character: CharacterId = charId;
  let backpack: BackpackDef | null = null; // v36: lobby limpo, sem mochila
  let outfitEquipped = true; // roupa principal; base apropriada sempre
  let wardrobe: WardrobeState = { ...DEFAULT_WARDROBE };
  let helmetLevel = 0;
  let vestLevel = 0;
  const figures = new Map<Gender, HumanFigure>();
  let active: HumanFigure | null = null;

  const loading = new Set<Gender>();
  const ensureGender = (gender: Gender): void => {
    // v53: só carrega o modelo do personagem em uso (antes os dois GLB,
    // 2,7 MB, eram parseados no lobby mesmo usando um só). O outro entra
    // ao trocar de personagem; na partida os bots carregam os dois.
    if (figures.has(gender) || loading.has(gender)) return;
    loading.add(gender);
    loadHumanTemplate(gender).then((template) => {
      loading.delete(gender);
      const fig = createHumanFigure(template, gender, { backpack, helmetLevel, vestLevel, outfitEquipped, wardrobe });
      fig.group.visible = false;
      figures.set(gender, fig);
      group.add(fig.group);
      activate();
    }).catch(() => {
      loading.delete(gender);
      /* sem boneco quadrado de reserva: tenta de novo ao reativar */
    });
  };
  const activate = (): void => {
    const gender = characterById(character).gender;
    ensureGender(gender);
    for (const [g, fig] of figures) fig.group.visible = g === gender;
    active = figures.get(gender) ?? null;
    if (active) {
      active.setOutfit(null);
      active.setOutfitEquipped(outfitEquipped);
      active.setWardrobe(wardrobe);
      active.setBackpack(backpack);
      active.setHelmet(helmetLevel);
      active.setVest(vestLevel);
    }
  };
  activate();

  return {
    group,
    get character() { return character; },
    handAnchor(side: 'L' | 'R') { return active ? active.handAnchor(side) : null; },
    playAction(name: KayKitAction): boolean {
      return active ? active.playAction(name) : false;
    },
    setJacket(index: number): void { jacket = index; void jacket; },
    setOutfitById(_id: string): void { void _id; if (active) active.setOutfit(null); },
    setOutfitEquipped(equipped: boolean): void {
      outfitEquipped = equipped;
      for (const fig of figures.values()) fig.setOutfitEquipped(equipped);
    },
    setHelmet(level: number): void {
      helmetLevel = level;
      if (active) active.setHelmet(level);
    },
    setVest(level: number): void {
      vestLevel = level;
      if (active) active.setVest(level);
    },
    setWardrobe(next: WardrobeState): void {
      wardrobe = next;
      for (const fig of figures.values()) fig.setWardrobe(next);
    },
    setBackpackById(id: string): void {
      backpack = id === 'nenhuma' ? null : backpackById(id);
      if (active) active.setBackpack(backpack);
    },
    setCharacter(id: CharacterId): void {
      character = id;
      activate(); // feminina/masculino selecionável
    },
    update(t: number, moving: number, aiming = 0, swimming = false, opts: PoseOptions = {}): void {
      if (active) active.pose(t, moving, aiming, swimming, opts);
    },
  };
}
