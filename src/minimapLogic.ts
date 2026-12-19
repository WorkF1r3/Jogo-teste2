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

/* ================= v51: marcador + rota (estilo BR mobile) =================
 * O jogador marca qualquer canto do mapa; a rota prefere o asfalto
 * (malha de ruas + pontes), sai da rua só no trecho final e atravessa
 * campo quando é o caminho curto de verdade. Água custa caríssimo:
 * entre ilhas a rota vai pela ponte, não nadando em linha reta. */
export interface RoutePoint { x: number; z: number }
export interface RouteNode extends RoutePoint { id: string }
export interface RouteSegment {
  from?: string; to?: string;
  x1: number; z1: number; x2: number; z2: number;
  isBridge?: boolean;
  /** v55: linha de centro curva real da rua. */
  points?: RoutePoint[];
  curveLength?: number;
}
export interface MarkerRoute {
  /** Polilinha do jogador até o marcador (inclui as duas pontas). */
  points: RoutePoint[];
  /** Distância seguindo a rota (m). */
  routeM: number;
  /** Distância em linha reta (m). */
  straightM: number;
  /** true quando a maior parte do caminho vai pelo asfalto/ponte. */
  mostlyRoad: boolean;
}

function segPolyline(s: RouteSegment): RoutePoint[] {
  return s.points && s.points.length >= 2
    ? s.points : [{ x: s.x1, z: s.z1 }, { x: s.x2, z: s.z2 }];
}
function segProjection(
  p: RoutePoint, s: RouteSegment,
): { point: RoutePoint; arc: number; dist: number } {
  const pts = segPolyline(s);
  let best = { point: pts[0], arc: 0, dist: Infinity };
  let arc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]; const b = pts[i];
    const dx = b.x - a.x; const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const t = len > 0
      ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (len * len)))
      : 0;
    const point = { x: a.x + dx * t, z: a.z + dz * t };
    const dist = Math.hypot(p.x - point.x, p.z - point.z);
    if (dist < best.dist) best = { point, arc: arc + len * t, dist };
    arc += len;
  }
  return best;
}

/** Custo de andar fora do asfalto: campo é mais lento e água é quase proibida. */
function offRoadCost(
  a: RoutePoint, b: RoutePoint,
  heightAt?: (x: number, z: number) => number,
): number {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  if (!heightAt || dist < 1) return dist * 1.55;
  const steps = Math.max(2, Math.min(48, Math.ceil(dist / 10)));
  let water = 0;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (heightAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < 0.35) water++;
  }
  const waterFrac = water / (steps - 1);
  return dist * (1.55 + waterFrac * 14);
}

export function planMarkerRoute(
  start: RoutePoint,
  target: RoutePoint,
  nodes: RouteNode[],
  segments: RouteSegment[],
  heightAt?: (x: number, z: number) => number,
): MarkerRoute {
  const straightM = Math.hypot(target.x - start.x, target.z - start.z);
  if (straightM < 2) {
    return { points: [start, target], routeM: straightM, straightM, mostlyRoad: false };
  }
  interface GNode extends RoutePoint { road: boolean }
  const g: GNode[] = nodes.map((n) => ({ x: n.x, z: n.z, road: true }));
  const indexById = new Map(nodes.map((n, i) => [n.id, i]));
  const startIdx = g.push({ ...start, road: false }) - 1;
  const targetIdx = g.push({ ...target, road: false }) - 1;
  const adj: Array<Array<{ to: number; cost: number; road: boolean }>> = [];
  const ensure = (i: number): void => { while (adj.length <= i) adj.push([]); };
  const link = (a: number, b: number, cost: number, road: boolean): void => {
    ensure(Math.max(a, b));
    adj[a].push({ to: b, cost, road });
    adj[b].push({ to: a, cost, road });
  };
  // v55: grafo sobre a CURVA amostrada (~12 m), não corda nó->nó.
  // A linha amarela acompanha o asfalto que o jogador vê no mundo.
  interface SegGraph { seg: RouteSegment; idxs: number[]; arcs: number[]; length: number }
  const segGraphs: SegGraph[] = [];
  for (const seg of segments) {
    const a = seg.from ? indexById.get(seg.from) : undefined;
    const b = seg.to ? indexById.get(seg.to) : undefined;
    if (a === undefined || b === undefined) continue;
    const pts = segPolyline(seg);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    }
    const length = cum[cum.length - 1] || 1;
    const idxs = [a]; const arcs = [0];
    let nextArc = 12;
    for (let i = 1; i < pts.length - 1; i++) {
      if (cum[i] < nextArc) continue;
      idxs.push(g.push({ ...pts[i], road: true }) - 1);
      arcs.push(cum[i]);
      nextArc = cum[i] + 12;
    }
    idxs.push(b); arcs.push(length);
    for (let i = 1; i < idxs.length; i++) {
      link(idxs[i - 1], idxs[i], (arcs[i] - arcs[i - 1]) * 0.92, true);
    }
    segGraphs.push({ seg, idxs, arcs, length });
  }
  const attach = (fromIdx: number, p: RoutePoint): void => {
    const near = segGraphs
      .map((sg) => ({ sg, ...segProjection(p, sg.seg) }))
      .sort((x, y) => x.dist - y.dist)
      .slice(0, 9);
    for (const { sg, point, arc, dist } of near) {
      const projIdx = g.push({ ...point, road: true }) - 1;
      link(fromIdx, projIdx, offRoadCost(p, point, heightAt) + (dist < 3 ? 0 : 4), dist < 3);
      let j = 1;
      while (j < sg.arcs.length - 1 && sg.arcs[j] < arc) j++;
      link(projIdx, sg.idxs[j - 1], Math.abs(arc - sg.arcs[j - 1]) * 0.92, true);
      link(projIdx, sg.idxs[j], Math.abs(sg.arcs[j] - arc) * 0.92, true);
    }
  };
  attach(startIdx, start);
  attach(targetIdx, target);
  // Direto pelo campo (qualquer canto): entra na conta, mas paga o
  // preço do fora-de-estrada e da água — ponte/asfalto ganham quando
  // o desvio não é absurdo.
  link(startIdx, targetIdx, offRoadCost(start, target, heightAt), false);

  const distArr = new Array(g.length).fill(Infinity) as number[];
  const prev = new Array(g.length).fill(-1) as number[];
  const prevRoad = new Array(g.length).fill(false) as boolean[];
  const done = new Array(g.length).fill(false) as boolean[];
  distArr[startIdx] = 0;
  for (;;) {
    let u = -1; let best = Infinity;
    for (let i = 0; i < g.length; i++) {
      if (!done[i] && distArr[i] < best) { best = distArr[i]; u = i; }
    }
    if (u < 0 || u === targetIdx) break;
    done[u] = true;
    for (const e of adj[u] ?? []) {
      const nd = distArr[u] + e.cost;
      if (nd < distArr[e.to]) {
        distArr[e.to] = nd; prev[e.to] = u; prevRoad[e.to] = e.road;
      }
    }
  }
  const chain: number[] = [];
  for (let cur = targetIdx; cur >= 0; cur = prev[cur]) {
    chain.push(cur);
    if (cur === startIdx) break;
  }
  chain.reverse();
  if (chain[0] !== startIdx) {
    return { points: [start, target], routeM: straightM, straightM, mostlyRoad: false };
  }
  // Limpa pontos colineares/quase duplicados p/ a linha ficar bonita.
  const raw = chain.map((i) => ({ x: g[i].x, z: g[i].z }));
  const points: RoutePoint[] = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) {
    const a = points[points.length - 1]; const b = raw[i]; const c = raw[i + 1];
    const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
    const segLen = Math.hypot(c.x - a.x, c.z - a.z) || 1;
    if (cross / segLen > 1.6 && Math.hypot(b.x - a.x, b.z - a.z) > 3) points.push(b);
  }
  points.push(raw[raw.length - 1]);
  let routeM = 0; let roadM = 0;
  for (let i = 1; i < chain.length; i++) {
    const a = g[chain[i - 1]]; const b = g[chain[i]];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    routeM += d;
    if (prevRoad[chain[i]]) roadM += d;
  }
  return {
    points, routeM, straightM,
    mostlyRoad: routeM > 0 && roadM / routeM > 0.55,
  };
}

/**
 * Ângulo (graus, 0 = frente da câmera, + = direita da tela) da seta
 * do HUD apontando p/ o próximo ponto da rota.
 */
export function markerArrowDeg(
  player: RoutePoint, cameraYaw: number, next: RoutePoint,
): number {
  // Frente da câmera = (-sin yaw, -cos yaw); direita da tela é a
  // frente girada p/ o lado direito de quem olha.
  const fx = -Math.sin(cameraYaw); const fz = -Math.cos(cameraYaw);
  const rx = -fz; const rz = fx;
  const dx = next.x - player.x; const dz = next.z - player.z;
  return Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * 180 / Math.PI;
}

/* ================= v52: toque no mapa grande + squad =================
 * Erick: "abre o mapa, o mapa fica quadrado e você aperta no canto
 * ele não fica marcado". Causa: o arrasto de câmera do HUD capturava
 * o ponteiro (setPointerCapture no HUD) e roubava o pointerup do
 * canvas — a marca, que só era posta ao soltar, nunca acontecia.
 * Agora a conversão toque->mundo é lógica pura testável (cantos,
 * centro, zoom e pan) e a marca entra já no pointerdown. */

/** Tamanho do mundo (m) visível no mapa grande em cada zoom. */
export function bigMapViewSize(zoom: number): { viewW: number; viewH: number } {
  const z = Math.max(1, Math.min(4, zoom));
  return {
    viewW: (BERMUDA_WHOLE_MAP_BOUNDS.maxX - BERMUDA_WHOLE_MAP_BOUNDS.minX) / z,
    viewH: (BERMUDA_WHOLE_MAP_BOUNDS.maxZ - BERMUDA_WHOLE_MAP_BOUNDS.minZ) / z,
  };
}

/**
 * Toque (clientX/Y) no canvas do mapa grande -> ponto do mundo.
 * O canvas é exibido na proporção real da ilha (1145x800, sem
 * deformar nem ficar quadrado), então a fração do retângulo bate
 * com o desenho em qualquer canto, zoom ou pan. O ponto é preso
 * aos limites da ilha: qualquer canto marca, inclusive na água.
 */
export function bigMapTapToWorld(
  rect: { left: number; top: number; width: number; height: number },
  clientX: number, clientY: number,
  center: RoutePoint, zoom: number,
): RoutePoint {
  const { viewW, viewH } = bigMapViewSize(zoom);
  const fx = rect.width > 0 ? (clientX - rect.left) / rect.width : 0.5;
  const fy = rect.height > 0 ? (clientY - rect.top) / rect.height : 0.5;
  const x = center.x + (fx - 0.5) * viewW;
  const z = center.z + (fy - 0.5) * viewH;
  return {
    x: Math.round(Math.max(BERMUDA_WHOLE_MAP_BOUNDS.minX,
      Math.min(BERMUDA_WHOLE_MAP_BOUNDS.maxX, x))),
    z: Math.round(Math.max(BERMUDA_WHOLE_MAP_BOUNDS.minZ,
      Math.min(BERMUDA_WHOLE_MAP_BOUNDS.maxZ, z))),
  };
}

export interface SquadAlly extends RoutePoint {
  name: string; hp: number; downed?: boolean;
}
export interface SquadMarker {
  index: number; name: string; hp: number; downed: boolean;
  distanceM: number;
  /** Seta do HUD: 0 = frente da câmera, + = direita (graus). */
  arrowDeg: number;
  /** Posição horizontal na tela (%), presa às bordas se fora do campo. */
  screenX: number;
  behind: boolean;
}

/**
 * Squad estilo BR mobile: nome + distância (m) de cada companheiro,
 * com direção relativa à câmera e posição na tela (grudado na borda
 * quando está atrás/fora do campo de visão). Vale p/ bots e online,
 * pois os dois alimentam o mesmo snapshot de aliados.
 */
export function squadHudMarkers(
  player: RoutePoint, cameraYaw: number, allies: SquadAlly[],
): SquadMarker[] {
  return allies.map((ally, index) => {
    const distanceM = Math.round(Math.hypot(ally.x - player.x, ally.z - player.z));
    const arrowDeg = markerArrowDeg(player, cameraYaw, ally);
    const rad = arrowDeg * Math.PI / 180;
    // campo horizontal ~100°: tan projeta dentro do campo; fora dele
    // (inclusive atrás, onde o tan viraria) gruda na borda do lado certo
    const projected = Math.abs(arrowDeg) >= 50
      ? (arrowDeg > 0 ? 94 : 6)
      : 50 + (Math.tan(rad) / Math.tan(50 * Math.PI / 180)) * 50;
    return {
      index, name: ally.name, hp: ally.hp, downed: Boolean(ally.downed),
      distanceM, arrowDeg,
      screenX: Math.max(6, Math.min(94, projected)),
      behind: Math.abs(arrowDeg) > 90,
    };
  });
}

/** Cor fixa de cada membro do squad (HUD, tela, minimapa, mapa grande). */
export const SQUAD_COLORS = ['#38bdf8', '#f59e0b', '#ec4899', '#a855f7'] as const;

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
