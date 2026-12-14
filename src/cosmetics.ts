// Parte 5: skins (arma/veículo/personagem) + eventos temporários.
// Lógica pura e testável em Node; tudo original, cosmético e sem dinheiro real.
import { dayKey, weekKey } from './progression.ts';
import type { WeaponId } from './matchLogic.ts';

/* ---------------- Skins de arma ---------------- */
export type SkinRarity = 'comum' | 'raro' | 'epico' | 'lendario';
export const RARITY_LABEL: Record<SkinRarity, string> = {
  comum: 'Comum', raro: 'Raro', epico: 'Épico', lendario: 'Lendário',
};
export interface WeaponSkinDef {
  rarity?: SkinRarity;
  sizeKb?: number;
  id: string;
  name: string;
  icon: string;
  desc: string;
  priceCoins: number;
  priceGems: number;
  eventOnly?: boolean;
  body: number;
  accent: number;
  emissive: number;
  emissiveIntensity: number;
  css: string; // gradiente de prévia na loja
}

export const WEAPON_SKINS: WeaponSkinDef[] = [
  {
    id: 'padrao', name: 'Padrão da Ilha', icon: '🔫', desc: 'Visual original da arma.',
    priceCoins: 0, priceGems: 0, body: 0x334155, accent: 0x111827,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#475569,#1e293b)',
  },
  {
    id: 'dourada', name: 'Dourada Real', icon: '👑', desc: 'Banho de ouro com detalhes brilhantes.',
    priceCoins: 2500, priceGems: 0, body: 0xd97706, accent: 0xfacc15,
    emissive: 0x92400e, emissiveIntensity: 0.35, css: 'linear-gradient(135deg,#facc15,#b45309)',
  },
  {
    id: 'neon', name: 'Neon Tempestade', icon: '💜', desc: 'Roxo elétrico com faixa ciano que brilha.',
    priceCoins: 1800, priceGems: 0, body: 0x4c1d95, accent: 0x22d3ee,
    emissive: 0x7c3aed, emissiveIntensity: 0.7, css: 'linear-gradient(135deg,#7c3aed,#22d3ee)',
  },
  {
    id: 'camo', name: 'Camuflagem Selva', icon: '🌿', desc: 'Verdes da mata para sumir na ilha.',
    priceCoins: 1200, priceGems: 0, body: 0x3f6212, accent: 0x1a2e05,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#65a30d,#365314 55%,#1a2e05)',
  },
  {
    id: 'magma', name: 'Magma Vivo', icon: '🌋', desc: 'Rocha negra cortada por lava incandescente.',
    priceCoins: 0, priceGems: 180, body: 0x1c1917, accent: 0xf97316,
    emissive: 0xea580c, emissiveIntensity: 0.9, css: 'linear-gradient(135deg,#292524,#ea580c 70%,#facc15)',
  },
  {
    id: 'gelo', name: 'Gelo Eterno', icon: '❄️', desc: 'Cristal azul da Parede Tempestade.',
    priceCoins: 0, priceGems: 150, body: 0x7dd3fc, accent: 0xe0f2fe,
    emissive: 0x0284c7, emissiveIntensity: 0.55, css: 'linear-gradient(135deg,#e0f2fe,#38bdf8 60%,#0369a1)',
  },
  {
    id: 'galaxia', name: 'Galáxia Bermuda', icon: '🌌', desc: 'Céu noturno com estrelas e nebulosa rosa.',
    priceCoins: 0, priceGems: 260, body: 0x1e1b4b, accent: 0xec4899,
    emissive: 0x6366f1, emissiveIntensity: 0.65, css: 'linear-gradient(135deg,#1e1b4b,#7c3aed 55%,#ec4899)',
  },
  {
    id: 'aurora', name: 'Aurora do Festival', icon: '🎆',
    desc: 'Exclusiva do Festival Contra Squad (evento semanal).',
    priceCoins: 0, priceGems: 0, eventOnly: true, body: 0x134e4a, accent: 0x5eead4,
    emissive: 0x14b8a6, emissiveIntensity: 0.85, css: 'linear-gradient(135deg,#134e4a,#2dd4bf 55%,#a78bfa)',
  },
  {
    id: 'brasa-viva', name: 'Brasa Viva', icon: '🔥', rarity: 'epico', sizeKb: 14,
    desc: 'Cinza do Vale da Brasa com veios de fogo. Skin original da Parte 11.',
    priceCoins: 2400, priceGems: 0, body: 0x292524, accent: 0xf97316,
    emissive: 0xc2410c, emissiveIntensity: 0.75, css: 'linear-gradient(135deg,#1c1917,#ea580c 65%,#fde68a)',
  },
  {
    id: 'sombra-ninja', name: 'Sombra Ninja', icon: '🥷', rarity: 'raro', sizeKb: 11,
    desc: 'Preto fosco com faixa vermelha, feita para o Ninja da Névoa.',
    priceCoins: 1600, priceGems: 0, body: 0x111827, accent: 0xdc2626,
    emissive: 0x7f1d1d, emissiveIntensity: 0.35, css: 'linear-gradient(135deg,#030712,#374151 60%,#dc2626)',
  },
  {
    id: 'tesouro-pirata', name: 'Tesouro Pirata', icon: '🏴‍☠️', rarity: 'lendario', sizeKb: 16,
    desc: 'Madeira escura, latão dourado e mapa do tesouro gravado.',
    priceCoins: 3200, priceGems: 0, body: 0x78350f, accent: 0xfacc15,
    emissive: 0x92400e, emissiveIntensity: 0.4, css: 'linear-gradient(135deg,#451a03,#b45309 55%,#facc15)',
  },
  {
    id: 'orbita-zero', name: 'Órbita Zero', icon: '🛰️', rarity: 'epico', sizeKb: 14,
    desc: 'Branco espacial com painéis solares azuis e luzes de navegação.',
    priceCoins: 0, priceGems: 170, body: 0xe2e8f0, accent: 0x2563eb,
    emissive: 0x38bdf8, emissiveIntensity: 0.6, css: 'linear-gradient(135deg,#f8fafc,#38bdf8 55%,#1e3a8a)',
  },
  {
    id: 'trovao-azul', name: 'Trovão Azul', icon: '⚡', rarity: 'epico', sizeKb: 13,
    desc: 'Azul elétrico cortado por um raio branco que brilha ao atirar.',
    priceCoins: 2300, priceGems: 0, body: 0x1e3a8a, accent: 0xfacc15,
    emissive: 0x2563eb, emissiveIntensity: 0.7, css: 'linear-gradient(135deg,#172554,#2563eb 55%,#facc15)',
  },
  {
    id: 'veneno-verde', name: 'Veneno Verde', icon: '🧪', rarity: 'epico', sizeKb: 13,
    desc: 'Preto fosco com veios verde-ácido que brilham no escuro. Original da Parte 15.',
    priceCoins: 2350, priceGems: 0, body: 0x14532d, accent: 0xa3e635,
    emissive: 0x65a30d, emissiveIntensity: 0.75, css: 'linear-gradient(135deg,#052e16,#16a34a 55%,#d9f99d)',
  },
  {
    id: 'ouro-negro', name: 'Ouro Negro', icon: '🖤', rarity: 'lendario', sizeKb: 16,
    desc: 'Preto ônix com filetes de ouro e brilho quente no cano.',
    priceCoins: 3400, priceGems: 0, body: 0x0c0a09, accent: 0xf59e0b,
    emissive: 0xb45309, emissiveIntensity: 0.55, css: 'linear-gradient(135deg,#000000,#44403c 55%,#f59e0b)',
  },
  {
    id: 'rosa-choque', name: 'Rosa Choque', icon: '🌸', rarity: 'raro', sizeKb: 11,
    desc: 'Rosa neon com detalhes brancos, impossível passar despercebido.',
    priceCoins: 1500, priceGems: 0, body: 0xec4899, accent: 0xffffff,
    emissive: 0xdb2777, emissiveIntensity: 0.5, css: 'linear-gradient(135deg,#fdf2f8,#ec4899 60%,#831843)',
  },
  {
    id: 'sakura-samurai', name: 'Sakura Samurai', icon: '🌸', rarity: 'lendario', sizeKb: 16,
    desc: 'Laca vermelha com flores de cerejeira e fio dourado. Original da Parte 16.',
    priceCoins: 3500, priceGems: 0, body: 0x7f1d1d, accent: 0xfbcfe8,
    emissive: 0xbe185d, emissiveIntensity: 0.5, css: 'linear-gradient(135deg,#450a0a,#dc2626 55%,#fbcfe8)',
  },
  {
    id: 'areia-farao', name: 'Areia do Faraó', icon: '🏺', rarity: 'epico', sizeKb: 14,
    desc: 'Dourado fosco com hieróglifos turquesa gravados no corpo da arma.',
    priceCoins: 2450, priceGems: 0, body: 0xb45309, accent: 0x14b8a6,
    emissive: 0x0f766e, emissiveIntensity: 0.45, css: 'linear-gradient(135deg,#451a03,#f59e0b 55%,#14b8a6)',
  },
  {
    id: 'carbono-tatico', name: 'Carbono Tático', icon: '🖤', rarity: 'epico', sizeKb: 13,
    desc: 'Fibra de carbono fosca com detalhes em aço escovado. Skin realista v26.',
    priceCoins: 2200, priceGems: 0, body: 0x17191c, accent: 0x9ca3af,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#09090b,#3f3f46 55%,#d4d4d8)',
  },
  {
    id: 'areia-tatica', name: 'Areia Tática', icon: '🏜️', rarity: 'raro', sizeKb: 11,
    desc: 'Tan deserto gasto de uso, igual equipamento de verdade.',
    priceCoins: 1400, priceGems: 0, body: 0xb49a6a, accent: 0x6b543a,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#e7d8b7,#b49a6a 55%,#6b543a)',
  },
  {
    id: 'verde-militar', name: 'Verde Militar', icon: '🪖', rarity: 'raro', sizeKb: 11,
    desc: 'Verde oliva fosco com coronha e punho em borracha negra.',
    priceCoins: 1400, priceGems: 0, body: 0x4b5320, accent: 0x23262a,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#808000,#4b5320 55%,#1a1d21)',
  },
  {
    id: 'aco-escovado', name: 'Aço Escovado', icon: '🔩', rarity: 'lendario', sizeKb: 15,
    desc: 'Metal claro escovado com parafusos e trilho em grafite.',
    priceCoins: 0, priceGems: 190, body: 0x9aa3ad, accent: 0x2b3036,
    emissive: 0x111827, emissiveIntensity: 0.12, css: 'linear-gradient(135deg,#f3f4f6,#9aa3ad 55%,#374151)',
  },
];

export function weaponSkinById(id: string | undefined): WeaponSkinDef {
  return WEAPON_SKINS.find((s) => s.id === id) ?? WEAPON_SKINS[0];
}

/* ---------------- Skins de veículo ---------------- */
export interface VehicleSkinDef {
  rarity?: SkinRarity;
  sizeKb?: number;
  id: string;
  name: string;
  icon: string;
  desc: string;
  priceCoins: number;
  priceGems: number;
  body: number;
  accent: number;
  emissive: number;
  emissiveIntensity: number;
  css: string;
}

export const VEHICLE_SKINS: VehicleSkinDef[] = [
  {
    id: 'padrao', name: 'Pintura Original', icon: '🚗', desc: 'Cor de fábrica de cada veículo.',
    priceCoins: 0, priceGems: 0, body: 0x64748b, accent: 0x111827,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#94a3b8,#475569)',
  },
  {
    id: 'chamas', name: 'Chamas da Ilha', icon: '🔥', desc: 'Vermelho e laranja pegando fogo.',
    priceCoins: 2000, priceGems: 0, body: 0xb91c1c, accent: 0xf97316,
    emissive: 0x7c2d12, emissiveIntensity: 0.4, css: 'linear-gradient(135deg,#dc2626,#f97316 65%,#facc15)',
  },
  {
    id: 'neon-roxo', name: 'Neon Roxo', icon: '💜', desc: 'Roxo noturno com brilho ciano.',
    priceCoins: 1600, priceGems: 0, body: 0x5b21b6, accent: 0x22d3ee,
    emissive: 0x6d28d9, emissiveIntensity: 0.55, css: 'linear-gradient(135deg,#6d28d9,#22d3ee)',
  },
  {
    id: 'selva', name: 'Camuflagem Selva', icon: '🌿', desc: 'Verde militar para atravessar a mata.',
    priceCoins: 1300, priceGems: 0, body: 0x3f6212, accent: 0x1a2e05,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#65a30d,#365314 60%,#1a2e05)',
  },
  {
    id: 'dourado', name: 'Dourado Lendário', icon: '👑', desc: 'Para chegar no lobby chamando atenção.',
    priceCoins: 0, priceGems: 200, body: 0xd97706, accent: 0xfff7cc,
    emissive: 0x92400e, emissiveIntensity: 0.35, css: 'linear-gradient(135deg,#fde68a,#d97706)',
  },
  {
    id: 'oceano', name: 'Oceano Profundo', icon: '🌊', desc: 'Azul do mar com espuma branca — perfeito no barco.',
    priceCoins: 0, priceGems: 120, body: 0x0369a1, accent: 0xe0f2fe,
    emissive: 0x075985, emissiveIntensity: 0.3, css: 'linear-gradient(135deg,#38bdf8,#0369a1 65%,#082f49)',
  },
  {
    id: 'cromo-robo', name: 'Cromo Robô', icon: '🤖', rarity: 'epico', sizeKb: 13,
    desc: 'Metal espelhado com faixas ciano do Robô Tempestade.',
    priceCoins: 2100, priceGems: 0, body: 0x94a3b8, accent: 0x22d3ee,
    emissive: 0x0891b2, emissiveIntensity: 0.5, css: 'linear-gradient(135deg,#e2e8f0,#64748b 55%,#22d3ee)',
  },
  {
    id: 'areia-deserto', name: 'Areia do Deserto', icon: '🏜️', rarity: 'raro', sizeKb: 11,
    desc: 'Bege de expedição com detalhes marrom-couro.',
    priceCoins: 1400, priceGems: 0, body: 0xd6b25e, accent: 0x92400e,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#fde68a,#d97706 60%,#78350f)',
  },
  {
    id: 'cavaleiro-aurora-carro', name: 'Aurora do Cavaleiro', icon: '🛡️', rarity: 'lendario', sizeKb: 15,
    desc: 'Prata polida com escudo dourado no capô.',
    priceCoins: 3000, priceGems: 0, body: 0xcbd5e1, accent: 0xf59e0b,
    emissive: 0xb45309, emissiveIntensity: 0.35, css: 'linear-gradient(135deg,#f1f5f9,#94a3b8 55%,#f59e0b)',
  },
  {
    id: 'viatura-neon', name: 'Viatura Neon', icon: '🚓', rarity: 'epico', sizeKb: 13,
    desc: 'Preto e branco com faixa neon azul/vermelha de patrulha da ilha.',
    priceCoins: 2200, priceGems: 0, body: 0xf8fafc, accent: 0x1d4ed8,
    emissive: 0x2563eb, emissiveIntensity: 0.45, css: 'linear-gradient(135deg,#f8fafc,#1e293b 55%,#dc2626)',
  },
  {
    id: 'lava-viva-carro', name: 'Lava Viva', icon: '🌋', rarity: 'lendario', sizeKb: 15,
    desc: 'Basalto negro cortado por lava do Vale da Brasa.',
    priceCoins: 3100, priceGems: 0, body: 0x1c1917, accent: 0xea580c,
    emissive: 0xc2410c, emissiveIntensity: 0.7, css: 'linear-gradient(135deg,#0c0a09,#7c2d12 55%,#f97316)',
  },
  {
    id: 'taxi-ilha', name: 'Táxi da Ilha', icon: '🚕', rarity: 'raro', sizeKb: 11,
    desc: 'Amarelo táxi com faixa preta quadriculada, clássico das ruas da ilha.',
    priceCoins: 1450, priceGems: 0, body: 0xfacc15, accent: 0x111827,
    emissive: 0x000000, emissiveIntensity: 0, css: 'linear-gradient(135deg,#fef08a,#facc15 60%,#111827)',
  },
  {
    id: 'resgate-vermelho', name: 'Resgate Vermelho', icon: '🚒', rarity: 'epico', sizeKb: 13,
    desc: 'Vermelho bombeiro com faixas brancas refletivas.',
    priceCoins: 2150, priceGems: 0, body: 0xb91c1c, accent: 0xffffff,
    emissive: 0x7f1d1d, emissiveIntensity: 0.3, css: 'linear-gradient(135deg,#fee2e2,#dc2626 60%,#7f1d1d)',
  },
  {
    id: 'aviao-caca-carro', name: 'Caça da Ilha', icon: '✈️', rarity: 'epico', sizeKb: 13,
    desc: 'Cinza de caça com faixas azuis e estrela no capô, do Piloto Ás.',
    priceCoins: 2250, priceGems: 0, body: 0x64748b, accent: 0x2563eb,
    emissive: 0x1d4ed8, emissiveIntensity: 0.4, css: 'linear-gradient(135deg,#e2e8f0,#64748b 55%,#2563eb)',
  },
  {
    id: 'floresta-guardiao', name: 'Floresta do Guardião', icon: '🌲', rarity: 'raro', sizeKb: 11,
    desc: 'Verde musgo com folhas douradas, para atravessar a mata sem ser visto.',
    priceCoins: 1500, priceGems: 0, body: 0x365314, accent: 0xfacc15,
    emissive: 0x3f6212, emissiveIntensity: 0.3, css: 'linear-gradient(135deg,#052e16,#65a30d 55%,#facc15)',
  },
];

export function vehicleSkinById(id: string | undefined): VehicleSkinDef {
  return VEHICLE_SKINS.find((s) => s.id === id) ?? VEHICLE_SKINS[0];
}

/* ---------------- Visuais de personagem (roupas) ---------------- */
export interface OutfitDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  priceCoins: number;
  priceGems: number;
  color: number; // jaqueta
  accent: number;
  css: string;
  rarity?: SkinRarity;
  sizeKb?: number;
  style?: OutfitStyle; // peças 3D extras no personagem
}
export type OutfitStyle =
  | 'robo' | 'guerreiro' | 'ninja' | 'astronauta' | 'pirata'
  | 'cavaleiro' | 'dj-neon' | 'deserto'
  | 'bombeiro' | 'mergulhador' | 'cowboy' | 'espiao'
  | 'viking' | 'medico' | 'gladiador' | 'ciborgue'
  | 'samurai' | 'farao' | 'piloto' | 'guardiao'
  | 'capitao' | 'neon' | 'sol';

export const OUTFITS: OutfitDef[] = [
  {
    id: 'padrao', name: 'Visual do Personagem', icon: '🧍', desc: 'A jaqueta escolhida no perfil.',
    priceCoins: 0, priceGems: 0, color: 0x7c3aed, accent: 0x22d3ee,
    css: 'linear-gradient(135deg,#7c3aed,#22d3ee)',
  },
  {
    id: 'capitao-porto', name: 'Capitão do Porto', icon: '⚓',
    desc: 'Casaco azul-marinho com detalhes laranja do Porto Tempestade.',
    priceCoins: 1500, priceGems: 0, color: 0x1e3a5f, accent: 0xf97316, style: 'capitao',
    css: 'linear-gradient(135deg,#1e3a5f,#f97316)',
  },
  {
    id: 'noite-neon', name: 'Noite Neon', icon: '🌃',
    desc: 'Preto absoluto com neon rosa — estilo de quem joga de madrugada.',
    priceCoins: 0, priceGems: 140, color: 0x111827, accent: 0xec4899, style: 'neon',
    css: 'linear-gradient(135deg,#111827,#ec4899)',
  },
  {
    id: 'robo-tempestade', name: 'Robô Tempestade', icon: '🤖',
    desc: 'Capacete metálico com visor ciano, núcleo de energia no peito e ombreiras de aço. Skin original da Ilha.',
    priceCoins: 2200, priceGems: 0, color: 0x334155, accent: 0x22d3ee, style: 'robo',
    css: 'linear-gradient(135deg,#0f172a,#22d3ee 70%,#e0f2fe)',
  },
  {
    id: 'guerreiro-ilha', name: 'Guerreiro da Ilha', icon: '⚔️',
    desc: 'Capuz, ombreiras douradas, faixa de batalha e capa curta. Skin original da Ilha.',
    priceCoins: 2000, priceGems: 0, color: 0x7f1d1d, accent: 0xf59e0b, style: 'guerreiro',
    css: 'linear-gradient(135deg,#450a0a,#b91c1c 55%,#f59e0b)',
  },
  {
    id: 'guarda-sol', name: 'Guarda do Sol', icon: '☀️',
    desc: 'Amarelo e branco de praia, para pousar brilhando.',
    priceCoins: 1100, priceGems: 0, color: 0xf59e0b, accent: 0xffffff, style: 'sol',
    css: 'linear-gradient(135deg,#fbbf24,#fff7ed)',
  },
  {
    id: 'ninja-nevoa', name: 'Ninja da Névoa', icon: '🥷', rarity: 'epico', sizeKb: 22,
    desc: 'Capuz e máscara pretos, faixa vermelha e katana nas costas. Original da Ilha.',
    priceCoins: 2600, priceGems: 0, color: 0x111827, accent: 0xdc2626, style: 'ninja',
    css: 'linear-gradient(135deg,#030712,#1f2937 55%,#dc2626)',
  },
  {
    id: 'astronauta-orbital', name: 'Astronauta Orbital', icon: '👨‍🚀', rarity: 'lendario', sizeKb: 26,
    desc: 'Capacete com viseira dourada, mochila de oxigênio e traje branco espacial.',
    priceCoins: 3400, priceGems: 0, color: 0xe2e8f0, accent: 0x2563eb, style: 'astronauta',
    css: 'linear-gradient(135deg,#f8fafc,#93c5fd 55%,#1e3a8a)',
  },
  {
    id: 'pirata-tempestade', name: 'Pirata da Tempestade', icon: '🏴‍☠️', rarity: 'epico', sizeKb: 23,
    desc: 'Chapéu de capitão, tapa-olho, casaco vinho e cinto de moedas de ouro.',
    priceCoins: 2500, priceGems: 0, color: 0x7f1d1d, accent: 0xfacc15, style: 'pirata',
    css: 'linear-gradient(135deg,#450a0a,#991b1b 55%,#facc15)',
  },
  {
    id: 'cavaleiro-aurora', name: 'Cavaleiro da Aurora', icon: '🛡️', rarity: 'lendario', sizeKb: 25,
    desc: 'Armadura prateada, elmo com pluma azul e escudo dourado nas costas.',
    priceCoins: 3300, priceGems: 0, color: 0x94a3b8, accent: 0xf59e0b, style: 'cavaleiro',
    css: 'linear-gradient(135deg,#e2e8f0,#64748b 55%,#f59e0b)',
  },
  {
    id: 'dj-neon-2', name: 'DJ Neon da Ilha', icon: '🎧', rarity: 'raro', sizeKb: 20,
    desc: 'Jaqueta preta com faixas neon rosa/ciano, fone gigante e óculos espelhados.',
    priceCoins: 1900, priceGems: 0, color: 0x111827, accent: 0xec4899, style: 'dj-neon',
    css: 'linear-gradient(135deg,#111827,#ec4899 55%,#22d3ee)',
  },
  {
    id: 'soldado-deserto', name: 'Soldado do Deserto', icon: '🏜️', rarity: 'raro', sizeKb: 19,
    desc: 'Uniforme areia, lenço no pescoço, óculos de areia e mochila de expedição.',
    priceCoins: 1700, priceGems: 0, color: 0xd6b25e, accent: 0x92400e, style: 'deserto',
    css: 'linear-gradient(135deg,#fde68a,#d97706 60%,#78350f)',
  },
  {
    id: 'bombeiro-ilha', name: 'Bombeiro da Ilha', icon: '🚒', rarity: 'raro', sizeKb: 21,
    desc: 'Capacete vermelho, casaco com faixas refletivas e cilindro nas costas. Original da Ilha.',
    priceCoins: 1800, priceGems: 0, color: 0x991b1b, accent: 0xfacc15, style: 'bombeiro',
    css: 'linear-gradient(135deg,#7f1d1d,#dc2626 55%,#facc15)',
  },
  {
    id: 'mergulhador-abyss', name: 'Mergulhador do Abismo', icon: '🤿', rarity: 'epico', sizeKb: 24,
    desc: 'Roupa de mergulho azul-petróleo, máscara, snorkel e tanque de oxigênio.',
    priceCoins: 2700, priceGems: 0, color: 0x0e3a4a, accent: 0x22d3ee, style: 'mergulhador',
    css: 'linear-gradient(135deg,#082f49,#0e7490 55%,#22d3ee)',
  },
  {
    id: 'cowboy-sertao', name: 'Cowboy do Sertão', icon: '🤠', rarity: 'raro', sizeKb: 20,
    desc: 'Chapéu de couro, lenço vermelho, colete e coldre na cintura.',
    priceCoins: 1750, priceGems: 0, color: 0x92400e, accent: 0xdc2626, style: 'cowboy',
    css: 'linear-gradient(135deg,#451a03,#b45309 55%,#dc2626)',
  },
  {
    id: 'viking-gelo', name: 'Viking do Gelo', icon: '🪓', rarity: 'epico', sizeKb: 24,
    desc: 'Capacete com chifres, pele de urso, barba trançada e machado nas costas. Original da Ilha.',
    priceCoins: 2750, priceGems: 0, color: 0x334155, accent: 0x7dd3fc, style: 'viking',
    css: 'linear-gradient(135deg,#0f172a,#475569 55%,#7dd3fc)',
  },
  {
    id: 'medico-campo', name: 'Médico de Campo', icon: '🩺', rarity: 'raro', sizeKb: 20,
    desc: 'Jaleco branco, cruz vermelha, estetoscópio e mochila de kits. Salva o esquadrão.',
    priceCoins: 1850, priceGems: 0, color: 0xf8fafc, accent: 0xdc2626, style: 'medico',
    css: 'linear-gradient(135deg,#f8fafc,#fecaca 55%,#dc2626)',
  },
  {
    id: 'gladiador-arena', name: 'Gladiador da Arena', icon: '🏛️', rarity: 'lendario', sizeKb: 26,
    desc: 'Elmo dourado com crista vermelha, peitoral de bronze e capa de arena.',
    priceCoins: 3600, priceGems: 0, color: 0x92400e, accent: 0xfacc15, style: 'gladiador',
    css: 'linear-gradient(135deg,#451a03,#b45309 55%,#facc15)',
  },
  {
    id: 'ciborgue-2099', name: 'Ciborgue 2099', icon: '🦾', rarity: 'lendario', sizeKb: 27,
    desc: 'Metade humano, metade máquina: olho cibernético, braço mecânico e circuitos neon.',
    priceCoins: 0, priceGems: 240, color: 0x1e293b, accent: 0x22d3ee, style: 'ciborgue',
    css: 'linear-gradient(135deg,#020617,#164e63 55%,#22d3ee)',
  },
  {
    id: 'espiao-sombra', name: 'Espião Sombra', icon: '🕶️', rarity: 'lendario', sizeKb: 25,
    desc: 'Terno preto sob medida, óculos escuros e gravata vermelha. Elegante e letal.',
    priceCoins: 3500, priceGems: 0, color: 0x111827, accent: 0xdc2626, style: 'espiao',
    css: 'linear-gradient(135deg,#030712,#1f2937 60%,#dc2626)',
  },
  {
    id: 'samurai-sakura', name: 'Samurai Sakura', icon: '⚔️', rarity: 'lendario', sizeKb: 27,
    desc: 'Armadura laca vermelha, elmo com chifres dourados e katana longa nas costas. Original da Ilha.',
    priceCoins: 3700, priceGems: 0, color: 0x7f1d1d, accent: 0xfbcfe8, style: 'samurai',
    css: 'linear-gradient(135deg,#450a0a,#dc2626 55%,#fbcfe8)',
  },
  {
    id: 'farao-areia', name: 'Faraó da Areia', icon: '🏺', rarity: 'lendario', sizeKb: 26,
    desc: 'Cocar listrado azul e ouro, colar turquesa e cajado cerimonial nas costas.',
    priceCoins: 0, priceGems: 250, color: 0xb45309, accent: 0x14b8a6, style: 'farao',
    css: 'linear-gradient(135deg,#451a03,#f59e0b 55%,#14b8a6)',
  },
  {
    id: 'piloto-as', name: 'Piloto Ás', icon: '✈️', rarity: 'epico', sizeKb: 23,
    desc: 'Jaqueta de voo marrom, capacete com óculos de aviador e cachecol branco.',
    priceCoins: 2800, priceGems: 0, color: 0x78350f, accent: 0xf8fafc, style: 'piloto',
    css: 'linear-gradient(135deg,#451a03,#92400e 55%,#f8fafc)',
  },
  {
    id: 'guardiao-floresta', name: 'Guardião da Floresta', icon: '🌲', rarity: 'epico', sizeKb: 24,
    desc: 'Capuz de folhas, arco nas costas, aljava e pintura verde no rosto.',
    priceCoins: 2850, priceGems: 0, color: 0x365314, accent: 0xfacc15, style: 'guardiao',
    css: 'linear-gradient(135deg,#052e16,#65a30d 55%,#facc15)',
  },
];

/* ---------------- Mochilas / bolsas personalizadas ---------------- */
export type BackpackStyle = 'padrao'|'militar'|'neon'|'ouro'|'gelo'|'magma'|'sakura'|'galaxia'|'resgate'|'pirata';
export interface BackpackDef {
  id: string; name: string; icon: string; desc: string;
  priceCoins: number; priceGems: number; color: number; accent: number;
  css: string; rarity?: SkinRarity; sizeKb?: number; style: BackpackStyle; level: 1|2|3;
}
export const BACKPACKS: BackpackDef[] = [
  { id:'padrao', name:'Mochila da Ilha', icon:'🎒', desc:'Mochila padrão nível 1, leve e prática.', priceCoins:0, priceGems:0, color:0x334155, accent:0x22d3ee, style:'padrao', level:1, css:'linear-gradient(135deg,#334155,#22d3ee)' },
  { id:'militar-nv2', name:'Mochila Militar Nv.2', icon:'🪖', desc:'Verde militar com bolsos, cantil e faixas.', priceCoins:1200, priceGems:0, color:0x365314, accent:0xfacc15, style:'militar', level:2, rarity:'raro', sizeKb:14, css:'linear-gradient(135deg,#365314,#facc15)' },
  { id:'neon-nv2', name:'Mochila Neon Nv.2', icon:'💜', desc:'Preta com faixas neon rosa e ciano brilhantes.', priceCoins:1600, priceGems:0, color:0x111827, accent:0xec4899, style:'neon', level:2, rarity:'epico', sizeKb:15, css:'linear-gradient(135deg,#111827,#ec4899,#22d3ee)' },
  { id:'ouro-nv3', name:'Mochila Dourada Nv.3', icon:'👑', desc:'Grande, dourada, com coroa e bolsos de luxo.', priceCoins:3200, priceGems:0, color:0xb45309, accent:0xfacc15, style:'ouro', level:3, rarity:'lendario', sizeKb:18, css:'linear-gradient(135deg,#92400e,#facc15,#fff7cc)' },
  { id:'gelo-nv3', name:'Mochila Gelo Nv.3', icon:'❄️', desc:'Cristal azul translúcido com floco brilhante.', priceCoins:2600, priceGems:0, color:0x155e75, accent:0x7dd3fc, style:'gelo', level:3, rarity:'epico', sizeKb:17, css:'linear-gradient(135deg,#164e63,#7dd3fc,#e0f2fe)' },
  { id:'magma-nv3', name:'Mochila Magma Nv.3', icon:'🌋', desc:'Rocha negra com lava viva e chamas nas laterais.', priceCoins:0, priceGems:180, color:0x1c1917, accent:0xf97316, style:'magma', level:3, rarity:'lendario', sizeKb:18, css:'linear-gradient(135deg,#1c1917,#dc2626,#f97316)' },
  { id:'sakura-nv2', name:'Bolsa Sakura Nv.2', icon:'🌸', desc:'Bolsa rosa com flores de cerejeira e laço.', priceCoins:1500, priceGems:0, color:0x9d174d, accent:0xfbcfe8, style:'sakura', level:2, rarity:'raro', sizeKb:14, css:'linear-gradient(135deg,#9d174d,#f9a8d4,#fdf2f8)' },
  { id:'galaxia-nv3', name:'Mochila Galáxia Nv.3', icon:'🌌', desc:'Céu noturno, estrelas e planeta nas costas.', priceCoins:0, priceGems:220, color:0x1e1b4b, accent:0xa78bfa, style:'galaxia', level:3, rarity:'lendario', sizeKb:19, css:'linear-gradient(135deg,#1e1b4b,#7c3aed,#ec4899)' },
  { id:'resgate-nv2', name:'Mochila Resgate Nv.2', icon:'🚒', desc:'Vermelha de bombeiro, cruz branca e cilindro.', priceCoins:1400, priceGems:0, color:0x991b1b, accent:0xffffff, style:'resgate', level:2, rarity:'raro', sizeKb:15, css:'linear-gradient(135deg,#7f1d1d,#ef4444,#fff)' },
  { id:'pirata-nv3', name:'Baú Pirata Nv.3', icon:'🏴‍☠️', desc:'Baú do tesouro com moedas de ouro nas costas.', priceCoins:3000, priceGems:0, color:0x451a03, accent:0xfacc15, style:'pirata', level:3, rarity:'lendario', sizeKb:19, css:'linear-gradient(135deg,#451a03,#92400e,#facc15)' },
];
export function backpackById(id: string | undefined): BackpackDef {
  return BACKPACKS.find((b) => b.id === id) ?? BACKPACKS[0];
}

export function outfitById(id: string | undefined): OutfitDef {
  return OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
}

/** Preço formatado de um item cosmético (moedas ou gemas). */
export function cosmeticPrice(item: { priceCoins: number; priceGems: number }): string {
  if (item.priceGems > 0) return `${item.priceGems} 💎`;
  if (item.priceCoins > 0) return `${item.priceCoins.toLocaleString('pt-BR')} 🪙`;
  return 'Grátis';
}

export function skinRarity(item: { rarity?: SkinRarity; priceCoins: number; priceGems: number }): SkinRarity {
  if (item.rarity) return item.rarity;
  if (item.priceGems >= 200 || item.priceCoins >= 3000) return 'lendario';
  if (item.priceGems > 0 || item.priceCoins >= 2000) return 'epico';
  if (item.priceCoins >= 1200) return 'raro';
  return 'comum';
}
export function skinSizeKb(item: { sizeKb?: number }): number {
  return item.sizeKb ?? 10;
}

/* -------- Gerenciador de pacotes de skin (Parte 11) --------
   Sem servidor de pacotes: as peças 3D procedurais já vêm no APK.
   "Baixar" ativa o pacote local e "apagar" desativa no aparelho
   (personagem/arma/veículo voltam ao padrão e o jogo fica leve).
   A lógica é pura para o estado salvo ser testável e migrável. */
export type SkinPackKind = 'outfit' | 'weapon' | 'vehicle' | 'backpack';
export interface SkinPackLists {
  disabledOutfits: string[];
  disabledWeaponSkins: string[];
  disabledVehicleSkins: string[];
  disabledBackpacks: string[];
}
export interface SkinPackItem {
  kind: SkinPackKind; id: string; name: string; icon: string;
  rarity: SkinRarity; sizeKb: number; css: string;
}
export function skinPackCatalog(): SkinPackItem[] {
  return [
    ...OUTFITS.map((o) => ({ kind: 'outfit' as const, id: o.id, name: o.name, icon: o.icon, rarity: skinRarity(o), sizeKb: skinSizeKb(o), css: o.css })),
    ...WEAPON_SKINS.map((o) => ({ kind: 'weapon' as const, id: o.id, name: o.name, icon: o.icon, rarity: skinRarity(o), sizeKb: skinSizeKb(o), css: o.css })),
    ...VEHICLE_SKINS.map((o) => ({ kind: 'vehicle' as const, id: o.id, name: o.name, icon: o.icon, rarity: skinRarity(o), sizeKb: skinSizeKb(o), css: o.css })),
    ...BACKPACKS.map((o) => ({ kind: 'backpack' as const, id: o.id, name: o.name, icon: o.icon, rarity: skinRarity(o), sizeKb: skinSizeKb(o), css: o.css })),
  ];
}
function packList(lists: SkinPackLists, kind: SkinPackKind): string[] {
  return kind === 'outfit' ? lists.disabledOutfits
    : kind === 'weapon' ? lists.disabledWeaponSkins
    : kind === 'vehicle' ? lists.disabledVehicleSkins : lists.disabledBackpacks;
}
export function isSkinDownloaded(lists: SkinPackLists, kind: SkinPackKind, id: string): boolean {
  return id === 'padrao' || !packList(lists, kind).includes(id);
}
/** Apaga (desativa) um pacote. Padrão nunca apaga. Retorna se mudou. */
export function deleteSkinPack(lists: SkinPackLists, kind: SkinPackKind, id: string): boolean {
  if (id === 'padrao' || !isSkinDownloaded(lists, kind, id)) return false;
  packList(lists, kind).push(id);
  return true;
}
/** Baixa (ativa) um pacote local. Retorna se mudou. */
export function downloadSkinPack(lists: SkinPackLists, kind: SkinPackKind, id: string): boolean {
  const list = packList(lists, kind);
  const i = list.indexOf(id);
  if (i < 0) return false;
  list.splice(i, 1);
  return true;
}
export function downloadedSkinKb(lists: SkinPackLists): number {
  return skinPackCatalog()
    .filter((i) => i.id !== 'padrao' && isSkinDownloaded(lists, i.kind, i.id))
    .reduce((a, i) => a + i.sizeKb, 0);
}
export function totalSkinKb(): number {
  return skinPackCatalog().filter((i) => i.id !== 'padrao').reduce((a, i) => a + i.sizeKb, 0);
}

/* ---------------- Eventos temporários ---------------- */

export interface EventProgressInput {
  matches: number; // BR + CS
  kills: number;
  headshots: number;
  csRoundsWon: number;
  csWins: number;
  rides: number; // veículo + tirolesa + lançador
  wins: number;
  zombieWaves: number; // Parte 7: ondas sobrevividas
  onlineMatches: number; // Parte 8: partidas online com amigos
}

export const EMPTY_EVENT_INPUT: EventProgressInput = {
  matches: 0, kills: 0, headshots: 0, csRoundsWon: 0, csWins: 0, rides: 0, wins: 0, zombieWaves: 0,
  onlineMatches: 0,
};

export interface EventsState {
  progress: Record<string, number>;
  claimed: string[]; // "festival-cs@2026-W50"
  dailyKey: string;
  weekKey: string;
  weekendKey: string;
  loginStreak: number; // 0..7 dias seguidos já resgatados no ciclo
  lastLoginDay: string;
  wheelLastDay: string;
}

export function emptyEventsState(now = new Date()): EventsState {
  return {
    progress: {}, claimed: [],
    dailyKey: dayKey(now), weekKey: weekKey(now), weekendKey: weekendKey(now),
    loginStreak: 0, lastLoginDay: '', wheelLastDay: '',
  };
}

/** Chave do fim de semana (sábado da semana local). */
export function weekendKey(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = d.getDay(); // 0 dom .. 6 sáb
  const diffToSat = dow === 0 ? -1 : 6 - dow;
  d.setDate(d.getDate() + diffToSat);
  return dayKey(d);
}

export function isWeekend(now = new Date()): boolean {
  const dow = now.getDay();
  return dow === 0 || dow === 6;
}

/** Moedas em dobro nas recompensas de partida durante o fim de semana. */
export function doubleCoinsActive(now = new Date()): boolean {
  return isWeekend(now);
}

export type EventKind = 'daily' | 'weekend' | 'weekly';
export interface EventDef {
  id: string;
  kind: EventKind;
  icon: string;
  name: string;
  desc: string;
  goal: number;
  metric: keyof EventProgressInput;
  rewardCoins: number;
  rewardGems: number;
  rewardWeaponSkin?: string;
  rewardOutfit?: string;
}

/** Desafio do dia: gira entre 3 objetivos conforme o dia do ano. */
const DAILY_ROTATION: EventDef[] = [
  {
    id: 'desafio-dia', kind: 'daily', icon: '🎯', name: 'Desafio do Dia: Caçador de Cabeças',
    desc: 'Acerte 10 headshots hoje (vale Battle Royale, Contra Squad e Treino).',
    goal: 10, metric: 'headshots', rewardCoins: 500, rewardGems: 20,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '⚔️', name: 'Desafio do Dia: Rei dos Rounds',
    desc: 'Vença 6 rounds no Contra Squad hoje.',
    goal: 6, metric: 'csRoundsWon', rewardCoins: 500, rewardGems: 20,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '🚗', name: 'Desafio do Dia: Turista da Ilha',
    desc: 'Use veículo, barco, tirolesa ou lançador 3 vezes hoje.',
    goal: 3, metric: 'rides', rewardCoins: 450, rewardGems: 15,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '🧟', name: 'Desafio do Dia: Caçador da Noite',
    desc: 'Sobreviva a 8 ondas na Noite dos Infectados hoje.',
    goal: 8, metric: 'zombieWaves', rewardCoins: 550, rewardGems: 25,
  },
  {
    id: 'desafio-dia', kind: 'daily', icon: '🌐', name: 'Desafio do Dia: Chama um Amigo',
    desc: 'Jogue 1 partida online com um amigo hoje (sala por código no lobby).',
    goal: 1, metric: 'onlineMatches', rewardCoins: 600, rewardGems: 25,
  },
];

export function dailyEventDef(now = new Date()): EventDef {
  const start = new Date(now.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now.getTime() - start.getTime()) / 86400000);
  return DAILY_ROTATION[dayOfYear % DAILY_ROTATION.length];
}

export function eventDefs(now = new Date()): EventDef[] {
  return [
    dailyEventDef(now),
    {
      id: 'moedas-dobro', kind: 'weekend', icon: '🪙', name: 'Fim de Semana: Moedas em Dobro',
      desc: 'Sábado e domingo as recompensas de partida pagam o dobro de moedas. Jogue 3 partidas no fim de semana e resgate o bônus!',
      goal: 3, metric: 'matches', rewardCoins: 800, rewardGems: 30,
    },
    {
      id: 'noite-infectados', kind: 'weekly', icon: '🧟', name: 'Semana da Noite dos Infectados',
      desc: 'Sobreviva a 20 ondas de infectados nesta semana defendendo o Porto Tempestade.',
      goal: 20, metric: 'zombieWaves', rewardCoins: 800, rewardGems: 50,
    },
    {
      id: 'festival-cs', kind: 'weekly', icon: '🎆', name: 'Festival Contra Squad',
      desc: 'Vença 2 partidas de Contra Squad nesta semana e ganhe a skin exclusiva Aurora do Festival.',
      goal: 2, metric: 'csWins', rewardCoins: 600, rewardGems: 40, rewardWeaponSkin: 'aurora',
    },
    {
      id: 'semana-skins', kind: 'weekly', icon: '🥷', name: 'Semana das Skins',
      desc: 'Jogue 5 partidas nesta semana e ganhe a skin Ninja da Névoa (ou moedas, se já tiver).',
      goal: 5, metric: 'matches', rewardCoins: 700, rewardGems: 40, rewardOutfit: 'ninja-nevoa',
    },
    {
      id: 'semana-online', kind: 'weekly', icon: '🌐', name: 'Semana Online com Amigos',
      desc: 'Jogue 3 partidas online com amigos nesta semana (Contra Squad ou Zumbi Cooperativo, sala por código).',
      goal: 3, metric: 'onlineMatches', rewardCoins: 900, rewardGems: 60,
    },
  ];
}

export function eventPeriodKey(def: EventDef, now = new Date()): string {
  return def.kind === 'daily' ? dayKey(now) : def.kind === 'weekend' ? weekendKey(now) : weekKey(now);
}

export function eventClaimId(def: EventDef, now = new Date()): string {
  return `${def.id}@${eventPeriodKey(def, now)}`;
}

/** O evento está valendo agora? (o de moedas em dobro só no fim de semana) */
export function eventActive(def: EventDef, now = new Date()): boolean {
  return def.kind !== 'weekend' || isWeekend(now);
}

/** Texto de prazo/contagem para a tela de Eventos. */
export function eventDeadlineLabel(def: EventDef, now = new Date()): string {
  if (def.kind === 'daily') return 'Termina hoje à meia-noite';
  if (def.kind === 'weekly') return 'Termina no domingo';
  if (isWeekend(now)) return 'Valendo agora — termina domingo à noite!';
  const days = (6 - now.getDay() + 7) % 7;
  return days === 1 ? 'Começa amanhã (sábado)' : `Começa sábado (em ${days} dias)`;
}

/** Zera progresso/resgates quando o período de cada evento vira. */
export function ensureEventPeriods(s: EventsState, now = new Date()): void {
  const today = dayKey(now);
  const week = weekKey(now);
  const weekend = weekendKey(now);
  if (s.dailyKey !== today) {
    s.dailyKey = today;
    delete s.progress['desafio-dia'];
    s.claimed = s.claimed.filter((id) => !id.startsWith('desafio-dia@'));
  }
  if (s.weekKey !== week) {
    s.weekKey = week;
    delete s.progress['festival-cs'];
    delete s.progress['noite-infectados'];
    delete s.progress['semana-skins'];
    delete s.progress['semana-online'];
    s.claimed = s.claimed.filter((id) => !id.startsWith('festival-cs@') && !id.startsWith('noite-infectados@')
      && !id.startsWith('semana-skins@') && !id.startsWith('semana-online@'));
  }
  if (s.weekendKey !== weekend) {
    s.weekendKey = weekend;
    delete s.progress['moedas-dobro'];
    s.claimed = s.claimed.filter((id) => !id.startsWith('moedas-dobro@'));
  }
}

/** Soma o resultado de partidas ao progresso dos eventos ativos. */
export function applyToEvents(s: EventsState, input: EventProgressInput, now = new Date()): void {
  ensureEventPeriods(s, now);
  for (const def of eventDefs(now)) {
    if (!eventActive(def, now)) continue;
    const amount = Math.max(0, Math.floor(input[def.metric] ?? 0));
    if (amount > 0) s.progress[def.id] = (s.progress[def.id] ?? 0) + amount;
  }
}

export interface EventClaimResult {
  coins: number;
  gems: number;
  weaponSkin?: string;
  outfit?: string;
}

/** Resgata a recompensa do evento (uma vez por período). Null se não pode. */
export function claimEvent(s: EventsState, eventId: string, now = new Date()): EventClaimResult | null {
  ensureEventPeriods(s, now);
  const def = eventDefs(now).find((d) => d.id === eventId);
  if (!def || !eventActive(def, now)) return null;
  if ((s.progress[def.id] ?? 0) < def.goal) return null;
  const claimId = eventClaimId(def, now);
  if (s.claimed.includes(claimId)) return null;
  s.claimed.push(claimId);
  return { coins: def.rewardCoins, gems: def.rewardGems, weaponSkin: def.rewardWeaponSkin, outfit: def.rewardOutfit };
}

/* ---------------- Login diário (7 dias) ---------------- */
export const LOGIN_REWARDS: Array<{ coins: number; gems: number }> = [
  { coins: 200, gems: 0 }, { coins: 0, gems: 20 }, { coins: 400, gems: 0 },
  { coins: 0, gems: 40 }, { coins: 700, gems: 0 }, { coins: 0, gems: 70 },
  { coins: 1200, gems: 100 },
];

function shiftDay(key: string, days: number): string {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

/** Qual dia do ciclo seria resgatado hoje (1..7), ou 0 se já resgatou hoje. */
export function loginDayAvailable(s: EventsState, now = new Date()): number {
  const today = dayKey(now);
  if (s.lastLoginDay === today) return 0;
  if (s.lastLoginDay === shiftDay(today, -1) && s.loginStreak < 7) return s.loginStreak + 1;
  return 1; // quebrou a sequência ou completou o ciclo: recomeça
}

/** Resgata o login do dia. Null se já resgatou hoje (sem farm). */
export function claimDailyLogin(
  s: EventsState, now = new Date(),
): { day: number; coins: number; gems: number } | null {
  const day = loginDayAvailable(s, now);
  if (day <= 0) return null;
  s.loginStreak = day;
  s.lastLoginDay = dayKey(now);
  const reward = LOGIN_REWARDS[day - 1];
  return { day, coins: reward.coins, gems: reward.gems };
}

/* ---------------- Roleta gratuita diária ---------------- */
export const WHEEL_PRIZES: Array<{ label: string; coins: number; gems: number; weight: number }> = [
  { label: '100 🪙', coins: 100, gems: 0, weight: 30 },
  { label: '250 🪙', coins: 250, gems: 0, weight: 25 },
  { label: '20 💎', coins: 0, gems: 20, weight: 18 },
  { label: '500 🪙', coins: 500, gems: 0, weight: 12 },
  { label: '50 💎', coins: 0, gems: 50, weight: 8 },
  { label: '1.000 🪙', coins: 1000, gems: 0, weight: 5 },
  { label: '120 💎', coins: 0, gems: 120, weight: 2 },
];

export function wheelAvailable(s: EventsState, now = new Date()): boolean {
  return s.wheelLastDay !== dayKey(now);
}

/** Gira a roleta (1x por dia, grátis, sem dinheiro real). Null se já girou hoje. */
export function spinWheel(
  s: EventsState, now = new Date(), rng: () => number = Math.random,
): { label: string; coins: number; gems: number; index: number } | null {
  if (!wheelAvailable(s, now)) return null;
  s.wheelLastDay = dayKey(now);
  const total = WHEEL_PRIZES.reduce((a, p) => a + p.weight, 0);
  let roll = rng() * total;
  for (let i = 0; i < WHEEL_PRIZES.length; i++) {
    roll -= WHEEL_PRIZES[i].weight;
    if (roll < 0) {
      const p = WHEEL_PRIZES[i];
      return { label: p.label, coins: p.coins, gems: p.gems, index: i };
    }
  }
  const last = WHEEL_PRIZES[WHEEL_PRIZES.length - 1];
  return { label: last.label, coins: last.coins, gems: last.gems, index: WHEEL_PRIZES.length - 1 };
}

/* ---------------- Mapas do Contra Squad ---------------- */
export type CsMapId = 'vilarejo' | 'porto' | 'relogio';
export type CsMapChoice = CsMapId | 'aleatorio';

export interface CsMapDef {
  id: CsMapId;
  name: string;
  icon: string;
  desc: string;
  axis: 'z' | 'x'; // direção do avanço entre os spawns
  centerX: number;
  centerZ: number;
  spawnUs: number; // coordenada no eixo do time azul
  spawnThem: number;
  laneOffsets: number[]; // deslocamento perpendicular de cada jogador
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export const CS_MAPS: CsMapDef[] = [
  {
    id: 'vilarejo', name: 'Vilarejo Pochinok', icon: '🏘️',
    desc: 'Casas agrupadas e ruas estreitas. Rush de escopeta e SMG!',
    axis: 'z', centerX: 205, centerZ: 112, spawnUs: 58, spawnThem: 166,
    laneOffsets: [-12, -4, 4, 12],
    bounds: { minX: 152, maxX: 258, minZ: 46, maxZ: 178 },
  },
  {
    id: 'relogio', name: 'Torre do Relógio', icon: '🕰️',
    desc: 'Recorte do mapa principal: praça da Clock Tower, torre no meio e ruas ao redor. Domine o alto!',
    axis: 'z', centerX: -206, centerZ: -24, spawnUs: -54, spawnThem: 6,
    laneOffsets: [-12, -4, 4, 12],
    bounds: { minX: -240, maxX: -172, minZ: -62, maxZ: 14 },
  },
  {
    id: 'porto', name: 'Porto Tempestade', icon: '⚓',
    desc: 'Cais com contêineres, caixas e guindaste. Lanes curtas e muita cobertura — mapa original nosso!',
    axis: 'x', centerX: -148, centerZ: 176, spawnUs: -170, spawnThem: -126,
    laneOffsets: [-8, -3, 3, 8],
    bounds: { minX: -174, maxX: -122, minZ: 164, maxZ: 188 },
  },
];

export function csMapById(id: string | undefined): CsMapDef {
  return CS_MAPS.find((m) => m.id === id) ?? CS_MAPS[0];
}

export function resolveCsMap(choice: CsMapChoice | undefined, rng: () => number): CsMapDef {
  if (choice === 'aleatorio') return CS_MAPS[Math.floor(rng() * CS_MAPS.length) % CS_MAPS.length];
  return csMapById(choice);
}

/** Posição de spawn (x,z) de um jogador do time no mapa. */
export function csSpawnXZ(map: CsMapDef, team: 'us' | 'them', index: number): { x: number; z: number } {
  const offset = map.laneOffsets[index % map.laneOffsets.length];
  if (map.axis === 'z') {
    return { x: map.centerX + offset, z: team === 'us' ? map.spawnUs : map.spawnThem };
  }
  return { x: team === 'us' ? map.spawnUs : map.spawnThem, z: map.centerZ + offset };
}

/** Direção (yaw do boneco) olhando para o time rival a partir do spawn. */
export function csFacingYaw(map: CsMapDef, team: 'us' | 'them'): number {
  if (map.axis === 'z') return team === 'us' ? 0 : Math.PI;
  return team === 'us' ? Math.PI / 2 : -Math.PI / 2;
}

/** Skins de arma equipadas por arma (perfil). */
export type EquippedWeaponSkins = Partial<Record<WeaponId, string>>;
