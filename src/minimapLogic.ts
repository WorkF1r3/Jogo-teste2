// Minimapa da Ilha Bermuda: imagem de cima pegando o mapa TODO.
// Lógica pura (testável): limites oficiais da ilha, encaixe sem cortar
// nada no canvas e cor do terreno por altura real.

export interface MapBounds { minX: number; maxX: number; minZ: number; maxZ: number }

/** Limites oficiais da Ilha Bermuda (mesmos do Battle Royale). */
export const BERMUDA_WHOLE_MAP_BOUNDS: MapBounds = {
  minX: -430, maxX: 545, minZ: -330, maxZ: 470,
};

/** Tiro inimigo marca bolinha vermelha até esta distância (m). */
export const MINIMAP_SHOT_RANGE_M = 150;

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
