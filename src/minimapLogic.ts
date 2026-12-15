// Minimapa da Ilha Bermuda: imagem de cima pegando o mapa TODO.
// Lógica pura (testável): limites oficiais da ilha, encaixe sem cortar
// nada no canvas e cor do terreno por altura real.

export interface MapBounds { minX: number; maxX: number; minZ: number; maxZ: number }

/** Limites oficiais da Ilha Bermuda (mesmos do Battle Royale). */
export const BERMUDA_WHOLE_MAP_BOUNDS: MapBounds = {
  minX: -600, maxX: 545, minZ: -330, maxZ: 470,
};

/** Tiro inimigo marca bolinha vermelha até esta distância (m). */
export const MINIMAP_SHOT_RANGE_M = 150;

/** Minimapa: zoom focado na região do jogador (~200 m de largura). */
export const MINIMAP_LOCAL_VIEW_M = 200;

/**
 * Região do minimapa centrada no jogador, acompanhando ele andando
 * (ex.: no parque, mostra só o quadradinho do parque). O mapa todo
 * só aparece no mapa grande, ao apertar no minimapa.
 */
export function localMinimapBounds(
  playerX: number, playerZ: number, canvasW: number, canvasH: number,
  viewM = MINIMAP_LOCAL_VIEW_M,
): MapBounds {
  const viewH = viewM * (canvasH / canvasW);
  return {
    minX: playerX - viewM / 2,
    maxX: playerX + viewM / 2,
    minZ: playerZ - viewH / 2,
    maxZ: playerZ + viewH / 2,
  };
}

export interface WholeMapFit {
  scale: number; // px por metro
  offsetX: number; offsetY: number; // canto da imagem no canvas
  width: number; height: number; // tamanho da imagem no canvas
}

/**
 * Encaixa o mapa inteiro dentro do canvas sem cortar costa, parque ou
 * plataforma: escala única (sem deformar) e centraliza o que sobrar.
 */
export function fitWholeMap(
  bounds: MapBounds, canvasW: number, canvasH: number, pad = 0,
): WholeMapFit {
  const worldW = bounds.maxX - bounds.minX;
  const worldH = bounds.maxZ - bounds.minZ;
  const scale = Math.min((canvasW - pad * 2) / worldW, (canvasH - pad * 2) / worldH);
  const width = worldW * scale;
  const height = worldH * scale;
  return {
    scale,
    width,
    height,
    offsetX: (canvasW - width) / 2,
    offsetY: (canvasH - height) / 2,
  };
}

export function worldToMinimap(
  bounds: MapBounds, fit: WholeMapFit, x: number, z: number,
): { x: number; y: number } {
  return {
    x: fit.offsetX + (x - bounds.minX) * fit.scale,
    y: fit.offsetY + (z - bounds.minZ) * fit.scale,
  };
}

/**
 * Telhados/estruturas na vista de cima: sempre amarelo/areia.
 * Vermelho no mapa é só aviso (tiro inimigo/dano), nunca a base —
 * a cor real do telhado (terracota) NÃO entra no minimapa.
 */
export const STRUCTURE_TOP_PALETTE = [
  '#e8cf8a', '#dec27a', '#d6b96f', '#e2cfa0', '#cdb26e',
] as const;

export function structureTopColor(
  roofColor: number, width = 0, depth = 0,
): string {
  // estruturas enormes (porto/navio/plataforma): areia clara, sem blocão
  if (width * depth > 900) return '#d8c690';
  const idx = Math.abs((roofColor >>> 0) % STRUCTURE_TOP_PALETTE.length);
  return STRUCTURE_TOP_PALETTE[idx];
}

/** Cor de cima (tipo foto) pela altura real do terreno. */
export function terrainTopColor(height: number): string {
  if (height < -6) return '#14557f'; // mar fundo
  if (height < -1.2) return '#1d6f9f'; // mar
  if (height < 0.15) return '#2e8bb8'; // raso
  if (height < 1.1) return '#d9c08a'; // areia
  if (height < 3.5) return '#6cab52'; // grama clara
  if (height < 6) return '#5d9c4a';
  if (height < 11) return '#4c8a44'; // grama escura
  if (height < 17) return '#7d8f57'; // colina
  return '#8a8378'; // pedra
}
