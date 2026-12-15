import * as THREE from 'three';

export interface ProceduralTextures {
  stuccoAlbedo: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  stoneWallAlbedo: THREE.CanvasTexture;
  stoneWallBump: THREE.CanvasTexture;
  concreteAlbedo: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  corrugatedMetalAlbedo: THREE.CanvasTexture;
  corrugatedMetalBump: THREE.CanvasTexture;
  terracottaRoofAlbedo: THREE.CanvasTexture;
  terracottaRoofBump: THREE.CanvasTexture;
  asphaltRoadAlbedo: THREE.CanvasTexture;
  asphaltPadAlbedo: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  woodPlankAlbedo: THREE.CanvasTexture;
  shutterWoodAlbedo: THREE.CanvasTexture;
  interiorTileAlbedo: THREE.CanvasTexture;
  terrainGrassAlbedo: THREE.CanvasTexture;
  terrainDetailBump: THREE.CanvasTexture;
  clockFaceAlbedo: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  /** High-detail botanical alpha-cutout textures for realistic trees, palms & tall upright grass ("mato") */
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  leafClusterAlbedo: THREE.CanvasTexture;
  palmFrondAlbedo: THREE.CanvasTexture;
  grassTuftAlbedo: THREE.CanvasTexture;
  helipadAlbedo: THREE.CanvasTexture;
  cloudPuffTexture: THREE.CanvasTexture;
  vehiclePaintBump: THREE.CanvasTexture;
  charredMetalAlbedo: THREE.CanvasTexture;
  charredMetalBump: THREE.CanvasTexture;
  explosionScorchDecal: THREE.CanvasTexture;
  crackedGlassAlbedo: THREE.CanvasTexture;
  lootCrateAlbedo: THREE.CanvasTexture;
  lootCrateBump: THREE.CanvasTexture;
  dispose: () => void;
}

function createCanvas(size: number, height = size): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer, anisoCap = 8): ProceduralTextures {
  const maxAniso = Math.min(anisoCap, renderer.capabilities.getMaxAnisotropy());
  const all: THREE.Texture[] = [];

  // 1. Rich Troweled Tropical Stucco Plaster (512x512 Albedo + Micro-Bump)
  const [stuccoAlbCanvas, saCtx] = createCanvas(512);
  const [stuccoCanvas, sCtx] = createCanvas(512);
  saCtx.fillStyle = '#f2ede3';
  saCtx.fillRect(0, 0, 512, 512);
  sCtx.fillStyle = '#808080';
  sCtx.fillRect(0, 0, 512, 512);

  // Broad organic plaster trowel patches (keeps tinted accentColor looking handcrafted)
  for (let i = 0; i < 160; i++) {
    const px = (i * 137 + 23) % 512;
    const py = (i * 251 + 61) % 512;
    const r = 18 + (i % 34);
    const shade = 226 + ((i * 13) % 24);
    const grad = saCtx.createRadialGradient(px, py, 2, px, py, r);
    grad.addColorStop(0, `rgba(${shade},${shade - 3},${shade - 7},0.32)`);
    grad.addColorStop(1, 'rgba(242,237,227,0)');
    saCtx.fillStyle = grad;
    saCtx.beginPath();
    saCtx.arc(px, py, r, 0, Math.PI * 2);
    saCtx.fill();

    const bv = 112 + ((i * 29) % 34);
    const bGrad = sCtx.createRadialGradient(px, py, 2, px, py, r * 0.85);
    bGrad.addColorStop(0, `rgba(${bv},${bv},${bv},0.35)`);
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    sCtx.fillStyle = bGrad;
    sCtx.beginPath();
    sCtx.arc(px, py, r * 0.85, 0, Math.PI * 2);
    sCtx.fill();
  }

  // Fine mineral sand-plaster grain + micro-relief
  for (let i = 0; i < 18000; i++) {
    const x = (i * 97 + (i >> 3) * 19) % 512;
    const y = (i * 193 + (i >> 4) * 31) % 512;
    const v = 90 + ((i * 31) % 74);
    sCtx.fillStyle = `rgb(${v},${v},${v})`;
    sCtx.fillRect(x, y, 2, 2);
    const av = 216 + ((i * 23) % 36);
    saCtx.fillStyle = `rgba(${av},${av - 3},${av - 8},0.55)`;
    saCtx.fillRect(x, y, 2, 2);
  }

  // Subtle weathered plaster hairline cracks
  saCtx.strokeStyle = 'rgba(125,112,96,0.22)';
  saCtx.lineWidth = 1.1;
  sCtx.strokeStyle = 'rgba(48,48,48,0.42)';
  sCtx.lineWidth = 1.2;
  for (let c = 0; c < 8; c++) {
    let cx = (c * 131 + 40) % 512;
    let cy = (c * 173 + 30) % 512;
    saCtx.beginPath();
    sCtx.beginPath();
    saCtx.moveTo(cx, cy);
    sCtx.moveTo(cx, cy);
    for (let seg = 0; seg < 6; seg++) {
      cx += (((c * 17 + seg * 31) % 27) - 13);
      cy += 10 + ((c * 11 + seg * 7) % 14);
      saCtx.lineTo(cx, cy);
      sCtx.lineTo(cx, cy);
    }
    saCtx.stroke();
    sCtx.stroke();
  }

  // Top eave shadow & bottom damp ground-splash AO
  const stuccoGrad = saCtx.createLinearGradient(0, 0, 0, 512);
  stuccoGrad.addColorStop(0, 'rgba(68,58,46,0.16)');
  stuccoGrad.addColorStop(0.14, 'rgba(255,255,255,0.06)');
  stuccoGrad.addColorStop(0.8, 'rgba(255,255,255,0.0)');
  stuccoGrad.addColorStop(1, 'rgba(58,48,36,0.24)');
  saCtx.fillStyle = stuccoGrad;
  saCtx.fillRect(0, 0, 512, 512);

  const stuccoAlbedo = finalizeTexture(stuccoAlbCanvas, true, maxAniso, 2, 2);
  const stuccoBump = finalizeTexture(stuccoCanvas, false, maxAniso, 2, 2); // alinhado ao albedo
  all.push(stuccoAlbedo, stuccoBump);

  // 1b. Sculpted Tropical Cobblestone Masonry (House Plinths, Chimneys & Yard Fences)
  const [stoneAlbCanvas, stCtx] = createCanvas(512);
  const [stoneBumpCanvas, stbCtx] = createCanvas(512);
  // Recessed sandy lime mortar bed
  stCtx.fillStyle = '#756f64';
  stCtx.fillRect(0, 0, 512, 512);
  stbCtx.fillStyle = '#363636';
  stbCtx.fillRect(0, 0, 512, 512);

  const stoneRows = 8;
  const stoneCols = 5;
  const stRowH = 512 / stoneRows;
  const stColW = 512 / stoneCols;
  for (let r = 0; r < stoneRows; r++) {
    const offset = (r % 2) * (stColW * 0.5);
    for (let c = -1; c <= stoneCols; c++) {
      const bx = c * stColW + offset + 3;
      const by = r * stRowH + 3;
      const bw = stColW - 6;
      const bh = stRowH - 6;
      const tone = ((r * 13 + (c + 2) * 29) % 7) - 3;
      const baseR = 136 + tone * 9;
      const baseG = 130 + tone * 8;
      const baseB = 118 + tone * 7;

      const sGrad = stCtx.createLinearGradient(bx, by, bx, by + bh);
      sGrad.addColorStop(0, `rgb(${baseR + 18},${baseG + 17},${baseB + 14})`);
      sGrad.addColorStop(0.55, `rgb(${baseR},${baseG},${baseB})`);
      sGrad.addColorStop(1, `rgb(${baseR - 22},${baseG - 22},${baseB - 20})`);
      stCtx.fillStyle = sGrad;

      // Beveled stone block with rounded corners
      stCtx.beginPath();
      stCtx.roundRect(bx, by, bw, bh, 7);
      stCtx.fill();

      // Subtle highlight along top stone bevel
      stCtx.strokeStyle = 'rgba(235,230,218,0.28)';
      stCtx.lineWidth = 1.5;
      stCtx.stroke();

      // Raised stone plateau on bump map
      const bGrad = stbCtx.createRadialGradient(
        bx + bw * 0.5,
        by + bh * 0.48,
        6,
        bx + bw * 0.5,
        by + bh * 0.5,
        bw * 0.65,
      );
      bGrad.addColorStop(0, '#e8e8e8');
      bGrad.addColorStop(0.75, '#b6b6b6');
      bGrad.addColorStop(1, '#585858');
      stbCtx.fillStyle = bGrad;
      stbCtx.beginPath();
      stbCtx.roundRect(bx + 1, by + 1, bw - 2, bh - 2, 7);
      stbCtx.fill();
    }
  }
  // Micro stone pitting & moss flecks
  for (let i = 0; i < 6500; i++) {
    const x = (i * 83) % 512;
    const y = (i * 157) % 512;
    stCtx.fillStyle = i % 19 === 0 ? 'rgba(84,104,62,0.28)' : 'rgba(42,38,32,0.16)';
    stCtx.fillRect(x, y, 2, 2);
  }
  const stoneWallAlbedo = finalizeTexture(stoneAlbCanvas, true, maxAniso, 2, 1.5);
  const stoneWallBump = finalizeTexture(stoneBumpCanvas, false, maxAniso, 2, 1.5);
  all.push(stoneWallAlbedo, stoneWallBump);

  // 2. Weathered Concrete panels
  const [concCanvas, cCtx] = createCanvas(256);
  cCtx.fillStyle = '#bab8b1';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = (i * 59) % 256;
    const y = (i * 97) % 256;
    const v = 158 + ((i * 17) % 38);
    cCtx.fillStyle = `rgba(${v},${v},${v - 4},0.48)`;
    cCtx.fillRect(x, y, 3, 3);
  }
  cCtx.strokeStyle = 'rgba(68,68,64,0.45)';
  cCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(256, y);
    cCtx.stroke();
  }
  for (let x = 0; x < 256; x += 128) {
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x, 256);
    cCtx.stroke();
  }
  const concreteAlbedo = finalizeTexture(concCanvas, true, maxAniso, 2, 2);
  const concreteBump = finalizeTexture(concCanvas, false, maxAniso, 2, 2);
  all.push(concreteAlbedo, concreteBump);

  // 3. Corrugated Industrial Metal
  const [metalCanvas, mCtx] = createCanvas(256);
  const [metalBumpCanvas, mbCtx] = createCanvas(256);
  for (let x = 0; x < 256; x++) {
    const rib = Math.sin((x / 256) * Math.PI * 32) * 0.5 + 0.5;
    const shade = Math.round(115 + rib * 48);
    mCtx.fillStyle = `rgb(${shade - 6},${shade},${shade + 9})`;
    mCtx.fillRect(x, 0, 1, 256);
    const b = Math.round(68 + rib * 155);
    mbCtx.fillStyle = `rgb(${b},${b},${b})`;
    mbCtx.fillRect(x, 0, 1, 256);
  }
  mCtx.fillStyle = 'rgba(56,44,36,0.38)';
  mCtx.fillRect(0, 126, 256, 3);
  mCtx.fillRect(0, 253, 256, 3);
  for (let i = 0; i < 72; i++) {
    const rx = (i * 47) % 256;
    const ry = (i * 83) % 256;
    mCtx.fillStyle = 'rgba(138,74,42,0.24)';
    mCtx.fillRect(rx, ry, 8, 12);
  }
  const corrugatedMetalAlbedo = finalizeTexture(metalCanvas, true, maxAniso, 3, 2);
  const corrugatedMetalBump = finalizeTexture(metalBumpCanvas, false, maxAniso, 3, 2);
  all.push(corrugatedMetalAlbedo, corrugatedMetalBump);

  // 4. Sculpted Overlapping Terracotta Barrel Roof Tiles (512x512 Albedo + Bump)
  const [roofCanvas, rCtx] = createCanvas(512);
  const [roofBumpCanvas, rbCtx] = createCanvas(512);
  rCtx.fillStyle = '#73301c';
  rCtx.fillRect(0, 0, 512, 512);
  rbCtx.fillStyle = '#4a4a4a';
  rbCtx.fillRect(0, 0, 512, 512);
  const rows = 10;
  const cols = 10;
  const rh = 512 / rows;
  const cw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const rowShift = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + rowShift;
      const y = r * rh;
      const tone = ((r * 11 + (c + 3) * 19) % 7) - 3;
      const grad = rCtx.createLinearGradient(x, y, x + cw, y);
      grad.addColorStop(0, `rgb(${112 + tone * 6}, ${46 + tone * 3}, ${26 + tone * 2})`);
      grad.addColorStop(0.28, `rgb(${178 + tone * 7}, ${79 + tone * 4}, ${46 + tone * 3})`);
      grad.addColorStop(0.54, `rgb(${204 + tone * 7}, ${96 + tone * 4}, ${56 + tone * 3})`);
      grad.addColorStop(0.84, `rgb(${144 + tone * 6}, ${61 + tone * 3}, ${35 + tone * 2})`);
      grad.addColorStop(1, `rgb(${94 + tone * 5}, ${38 + tone * 3}, ${22 + tone * 2})`);
      rCtx.fillStyle = grad;
      rCtx.beginPath();
      rCtx.roundRect(x + 1, y, cw - 2, rh - 2, [0, 0, 10, 10]);
      rCtx.fill();

      // Deep overlapping tile lip shadow & sunlit bottom rim
      rCtx.fillStyle = 'rgba(34,12,6,0.58)';
      rCtx.fillRect(x, y + rh - 5, cw, 5);
      rCtx.fillStyle = 'rgba(236,154,114,0.22)';
      rCtx.fillRect(x + 3, y + rh - 8, cw - 6, 2);

      // Sun-baked clay grain + slight dark weathering
      if ((r * 7 + c * 5) % 9 === 0) {
        rCtx.fillStyle = 'rgba(72,78,44,0.24)';
        rCtx.fillRect(x + 6, y + 6, cw * 0.5, rh * 0.35);
      }

      const bGrad = rbCtx.createLinearGradient(x, y, x + cw, y);
      bGrad.addColorStop(0, '#3a3a3a');
      bGrad.addColorStop(0.5, '#ededed');
      bGrad.addColorStop(1, '#363636');
      rbCtx.fillStyle = bGrad;
      rbCtx.fillRect(x + 1, y, cw - 2, rh - 4);
      rbCtx.fillStyle = '#242424';
      rbCtx.fillRect(x, y + rh - 4, cw, 4);
    }
  }
  const terracottaRoofAlbedo = finalizeTexture(roofCanvas, true, maxAniso, 3.5, 2.5);
  const terracottaRoofBump = finalizeTexture(roofBumpCanvas, false, maxAniso, 3.5, 2.5);
  all.push(terracottaRoofAlbedo, terracottaRoofBump);

  // 5. Photorealistic Weathered Tropical Asphalt Road + Seamless Junction Pad (Zero Hard Stripes!)
  const [roadCanvas, rdCtx] = createCanvas(512);
  const [roadPadCanvas, rpCtx] = createCanvas(512);
  const [roadBumpCanvas, rdbCtx] = createCanvas(512);

  rdCtx.fillStyle = '#31353b';
  rdCtx.fillRect(0, 0, 512, 512);
  rpCtx.fillStyle = '#31353b';
  rpCtx.fillRect(0, 0, 512, 512);
  rdbCtx.fillStyle = '#7e7e7e';
  rdbCtx.fillRect(0, 0, 512, 512);

  // Soft feathered tire-wear wheel ruts using smooth radial/linear gradients (no hard bands!)
  const addSoftTireTrack = (centerX: number, width: number, darkAlpha: number) => {
    const tGrad = rdCtx.createLinearGradient(centerX - width, 0, centerX + width, 0);
    tGrad.addColorStop(0, 'rgba(20, 23, 27, 0)');
    tGrad.addColorStop(0.35, `rgba(20, 23, 27, ${darkAlpha * 0.65})`);
    tGrad.addColorStop(0.5, `rgba(18, 21, 25, ${darkAlpha})`);
    tGrad.addColorStop(0.65, `rgba(20, 23, 27, ${darkAlpha * 0.65})`);
    tGrad.addColorStop(1, 'rgba(20, 23, 27, 0)');
    rdCtx.fillStyle = tGrad;
    rdCtx.fillRect(centerX - width, 0, width * 2, 512);
  };
  addSoftTireTrack(126, 36, 0.24);
  addSoftTireTrack(196, 36, 0.22);
  addSoftTireTrack(316, 36, 0.22);
  addSoftTireTrack(386, 36, 0.24);

  // Subtle dusty earth/gravel shoulders along road edges
  const edgeGradL = rdCtx.createLinearGradient(0, 0, 44, 0);
  edgeGradL.addColorStop(0, 'rgba(134, 122, 98, 0.62)');
  edgeGradL.addColorStop(0.55, 'rgba(98, 92, 80, 0.26)');
  edgeGradL.addColorStop(1, 'rgba(49, 53, 59, 0)');
  rdCtx.fillStyle = edgeGradL;
  rdCtx.fillRect(0, 0, 44, 512);
  const edgeGradR = rdCtx.createLinearGradient(512, 0, 468, 0);
  edgeGradR.addColorStop(0, 'rgba(134, 122, 98, 0.62)');
  edgeGradR.addColorStop(0.55, 'rgba(98, 92, 80, 0.26)');
  edgeGradR.addColorStop(1, 'rgba(49, 53, 59, 0)');
  rdCtx.fillStyle = edgeGradR;
  rdCtx.fillRect(468, 0, 44, 512);

  // Subtle weathered tonal blotches across asphalt & junction pad so large avenues look organic
  for (let b = 0; b < 90; b++) {
    const bx = (b * 113 + 31) % 512;
    const by = (b * 199 + 73) % 512;
    const br = 24 + (b % 38);
    const tone = b % 2 === 0 ? 'rgba(66,71,78,0.14)' : 'rgba(28,31,36,0.16)';
    for (const ctx of [rdCtx, rpCtx]) {
      const g = ctx.createRadialGradient(bx, by, 4, bx, by, br);
      g.addColorStop(0, tone);
      g.addColorStop(1, 'rgba(49,53,59,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Multi-scale mineral aggregate (basalt stones + pale quartz micro-flecks + coarse bump grain)
  for (let i = 0; i < 38000; i++) {
    const x = (i * 101 + (i >> 2) * 37) % 512;
    const y = (i * 223 + (i >> 3) * 53) % 512;
    const isQuartz = i % 11 === 0;
    const isCoarse = i % 17 === 0;
    const sz = isCoarse ? 2 : 1;
    const v = isQuartz ? 88 + ((i * 23) % 34) : 34 + ((i * 19) % 28);
    const tint = `rgba(${v},${v + 2},${v + 5},${isQuartz ? 0.45 : 0.62})`;
    rdCtx.fillStyle = tint;
    rdCtx.fillRect(x, y, sz, sz);
    rpCtx.fillStyle = tint;
    rpCtx.fillRect(x, y, sz, sz);

    if (i < 24000) {
      const bv = isQuartz ? 168 + ((i * 29) % 52) : 84 + ((i * 37) % 72);
      rdbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      rdbCtx.fillRect(x, y, sz, sz);
    }
  }

  // Fine hairline asphalt tar-seal cracks (subtle realism!)
  for (const ctx of [rdCtx, rpCtx]) {
    ctx.strokeStyle = 'rgba(18, 20, 24, 0.55)';
    ctx.lineWidth = 1.4;
    for (let c = 0; c < 6; c++) {
      let cx = 60 + ((c * 149) % 390);
      let cy = (c * 191 + 25) % 512;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (((c * 19 + s * 29) % 30) - 15);
        cy += 12 + ((c * 13 + s * 7) % 18);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  }

  // Crisp yet slightly weathered thermoplastic white edge lines + golden dashed centerline
  rdCtx.fillStyle = 'rgba(238, 236, 226, 0.86)';
  rdCtx.fillRect(36, 0, 11, 512);
  rdCtx.fillRect(465, 0, 11, 512);

  rdCtx.fillStyle = 'rgba(234, 179, 46, 0.92)';
  rdCtx.fillRect(250, 22, 12, 184);
  rdCtx.fillRect(250, 278, 12, 184);

  // Subtle asphalt abrasion speckles over road paint so markings look embedded in tarmac
  for (let i = 0; i < 650; i++) {
    const px = i % 2 === 0 ? 36 + (i % 11) : i % 3 === 0 ? 465 + (i % 11) : 250 + (i % 12);
    const py = (i * 173) % 512;
    rdCtx.fillStyle = 'rgba(49, 53, 59, 0.48)';
    rdCtx.fillRect(px, py, 2, 2);
  }

  const asphaltRoadAlbedo = finalizeTexture(roadCanvas, true, maxAniso, 1, 1);
  // v51: mesma escala da rua (antes 2,5x = grão fino e emenda visível
  // no cruzamento, parecendo outro material/rotatória).
  const asphaltPadAlbedo = finalizeTexture(roadPadCanvas, true, maxAniso, 1, 1);
  const asphaltBump = finalizeTexture(roadBumpCanvas, false, maxAniso, 1, 1);
  all.push(asphaltRoadAlbedo, asphaltPadAlbedo, asphaltBump);

  // 6. Warm Wood Planks + Louvered Shutter Wood + Interior Floor Tiles
  const [woodCanvas, wCtx] = createCanvas(512); wCtx.scale(2,2);
  wCtx.fillStyle = '#8b623f';
  wCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 8; p++) {
    const py = p * 32;
    const shade = ((p * 11) % 5) * 6;
    wCtx.fillStyle = `rgb(${128 + shade}, ${88 + shade}, ${54 + shade})`;
    wCtx.fillRect(0, py, 256, 31);
    wCtx.fillStyle = 'rgba(54,32,16,0.55)';
    wCtx.fillRect(0, py + 30, 256, 2);
    // Fine longitudinal grain streaks
    for (let g = 0; g < 18; g++) {
      const gy = py + 3 + ((g * 7) % 24);
      wCtx.fillStyle = 'rgba(72,44,22,0.18)';
      wCtx.fillRect((g * 31) % 200, gy, 42 + (g % 35), 1);
    }
  }
  const woodPlankAlbedo = finalizeTexture(woodCanvas, true, maxAniso, 2, 2);
  all.push(woodPlankAlbedo);

  // 6b. Louvered Wooden Shutters & Door Panels
  const [shutterCanvas, shwCtx] = createCanvas(256);
  shwCtx.fillStyle = '#5c422e';
  shwCtx.fillRect(0, 0, 256, 256);
  // Outer stile & rail wood frame
  shwCtx.fillStyle = '#6b4c35';
  shwCtx.fillRect(0, 0, 256, 24);
  shwCtx.fillRect(0, 232, 256, 24);
  shwCtx.fillRect(0, 0, 24, 256);
  shwCtx.fillRect(232, 0, 24, 256);
  // Angled louvered slats inside frame
  for (let sy = 28; sy < 228; sy += 14) {
    const slatGrad = shwCtx.createLinearGradient(0, sy, 0, sy + 12);
    slatGrad.addColorStop(0, '#78573e');
    slatGrad.addColorStop(0.65, '#543b29');
    slatGrad.addColorStop(1, '#2a1c12');
    shwCtx.fillStyle = slatGrad;
    shwCtx.fillRect(26, sy, 204, 12);
  }
  shwCtx.strokeStyle = 'rgba(30,20,12,0.55)';
  shwCtx.lineWidth = 3;
  shwCtx.strokeRect(24, 24, 208, 208);
  const shutterWoodAlbedo = finalizeTexture(shutterCanvas, true, maxAniso, 1, 1, true);
  all.push(shutterWoodAlbedo);

  // 6c. Interior Ceramic Floor Tiles (4x4 warm clay-sandstone floor)
  const [tileCanvas, tlCtx] = createCanvas(512); tlCtx.scale(2,2);
  tlCtx.fillStyle = '#574f46'; // dark grout
  tlCtx.fillRect(0, 0, 256, 256);
  const tSize = 64;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const tx = c * tSize + 2;
      const ty = r * tSize + 2;
      const tone = ((r * 7 + c * 11) % 5) - 2;
      tlCtx.fillStyle = `rgb(${182 + tone * 6}, ${156 + tone * 5}, ${126 + tone * 4})`;
      tlCtx.fillRect(tx, ty, tSize - 4, tSize - 4);
      tlCtx.strokeStyle = 'rgba(248,236,216,0.22)';
      tlCtx.lineWidth = 1.5;
      tlCtx.strokeRect(tx + 1, ty + 1, tSize - 6, tSize - 6);
    }
  }
  const interiorTileAlbedo = finalizeTexture(tileCanvas, true, maxAniso, 3, 3);
  all.push(interiorTileAlbedo);

  // 7. Rich Organic Grass/Meadow Albedo (real layered blades & soil micro-texture!) + Detailed Micro-Bump
  const [grassCanvas, gCtx] = createCanvas(512);
  const [terrCanvas, tCtx] = createCanvas(512);
  gCtx.fillStyle = '#d8e0cd';
  gCtx.fillRect(0, 0, 512, 512);
  tCtx.fillStyle = '#808080';
  tCtx.fillRect(0, 0, 512, 512);

  // Subtle organic earthy soil & moss patches
  for (let p = 0; p < 95; p++) {
    const px = (p * 97 + 19) % 512;
    const py = (p * 173 + 41) % 512;
    const r = 14 + (p % 26);
    const patchGrad = gCtx.createRadialGradient(px, py, 2, px, py, r);
    if (p % 3 === 0) {
      patchGrad.addColorStop(0, 'rgba(162, 174, 138, 0.34)');
    } else if (p % 3 === 1) {
      patchGrad.addColorStop(0, 'rgba(222, 224, 192, 0.3)');
    } else {
      patchGrad.addColorStop(0, 'rgba(138, 158, 118, 0.28)');
    }
    patchGrad.addColorStop(1, 'rgba(216, 224, 205, 0)');
    gCtx.fillStyle = patchGrad;
    gCtx.beginPath();
    gCtx.arc(px, py, r, 0, Math.PI * 2);
    gCtx.fill();
  }

  // Thousands of tiny angled crisp grass blades painted onto ground turf
  gCtx.lineWidth = 1.4;
  tCtx.lineWidth = 1.6;
  for (let i = 0; i < 16000; i++) {
    const x = (i * 89 + (i >> 3) * 31) % 512;
    const y = (i * 197 + (i >> 4) * 43) % 512;
    const lean = (((i * 13) % 9) - 4) * 0.9;
    const len = 4 + (i % 7);
    const shade = 175 + ((i * 23) % 74);
    gCtx.strokeStyle = `rgb(${shade - 12},${shade + 6},${shade - 22})`;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + lean, y - len);
    gCtx.stroke();

    if (i < 10000) {
      const bv = 72 + ((i * 37) % 120);
      tCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
      tCtx.beginPath();
      tCtx.moveTo(x, y);
      tCtx.lineTo(x + lean, y - len);
      tCtx.stroke();
    }
  }
  const terrainGrassAlbedo = finalizeTexture(grassCanvas, true, maxAniso, 96, 96);
  const terrainDetailBump = finalizeTexture(terrCanvas, false, maxAniso, 64, 64);
  all.push(terrainGrassAlbedo, terrainDetailBump);

  // 8. Clock Tower Dial Face
  const [clockCanvas, clCtx] = createCanvas(256);
  clCtx.fillStyle = '#efe6d2';
  clCtx.beginPath();
  clCtx.arc(128, 128, 122, 0, Math.PI * 2);
  clCtx.fill();
  clCtx.strokeStyle = '#3a2f26';
  clCtx.lineWidth = 12;
  clCtx.stroke();
  clCtx.strokeStyle = '#b0843c';
  clCtx.lineWidth = 4;
  clCtx.beginPath();
  clCtx.arc(128, 128, 108, 0, Math.PI * 2);
  clCtx.stroke();
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
    const r1 = h % 3 === 0 ? 78 : 88;
    const r2 = 104;
    clCtx.strokeStyle = '#241d17';
    clCtx.lineWidth = h % 3 === 0 ? 7 : 4;
    clCtx.beginPath();
    clCtx.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    clCtx.lineTo(128 + Math.cos(a) * r2, 128 + Math.sin(a) * r2);
    clCtx.stroke();
  }
  clCtx.strokeStyle = '#1e1915';
  clCtx.lineCap = 'round';
  clCtx.lineWidth = 9;
  clCtx.beginPath();
  clCtx.moveTo(128, 128);
  clCtx.lineTo(86, 98);
  clCtx.stroke();
  clCtx.lineWidth = 6;
  clCtx.beginPath();
  clCtx.moveTo(128, 128);
  clCtx.lineTo(182, 86);
  clCtx.stroke();
  clCtx.fillStyle = '#b0843c';
  clCtx.beginPath();
  clCtx.arc(128, 128, 10, 0, Math.PI * 2);
  clCtx.fill();
  const clockFaceAlbedo = finalizeTexture(clockCanvas, true, maxAniso, 1, 1, true);
  all.push(clockFaceAlbedo);

  // 9. Soft radial contact shadow
  const [shadowCanvas, shCtx] = createCanvas(128);
  const rad = shCtx.createRadialGradient(64, 64, 12, 64, 64, 62);
  rad.addColorStop(0, 'rgba(0,0,0,0.65)');
  rad.addColorStop(0.65, 'rgba(0,0,0,0.34)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  shCtx.fillStyle = rad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(shadowCanvas, false, 1, 1, 1, true);
  all.push(contactShadow);

  // 10. Realistic Furrowed Tree Bark (Albedo + Bump)
  const [barkCanvas, bkCtx] = createCanvas(256);
  const [barkBumpCanvas, bkbCtx] = createCanvas(256);
  bkCtx.fillStyle = '#5c4632';
  bkCtx.fillRect(0, 0, 256, 256);
  bkbCtx.fillStyle = '#787878';
  bkbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const x = (i * 37) % 256;
    const w = 2 + (i % 5);
    const shade = 55 + ((i * 29) % 52);
    bkCtx.fillStyle = `rgb(${shade + 22},${shade + 6},${shade - 10})`;
    bkCtx.fillRect(x, 0, w, 256);
    const bv = 55 + ((i * 41) % 145);
    bkbCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bkbCtx.fillRect(x, 0, w, 256);
  }
  // Horizontal bark ridges & subtle moss accents
  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % 256;
    const y = (i * 79) % 256;
    bkCtx.fillStyle = i % 9 === 0 ? 'rgba(68,94,46,0.35)' : 'rgba(32,22,14,0.42)';
    bkCtx.fillRect(x, y, 8 + (i % 12), 2);
  }
  const barkAlbedo = finalizeTexture(barkCanvas, true, maxAniso, 1, 3);
  const barkBump = finalizeTexture(barkBumpCanvas, false, maxAniso, 1, 3);
  all.push(barkAlbedo, barkBump);

  // 11. Realistic Tropical Tree Leaf-Bough Alpha Cutout Texture (overlapping leaves + stems!)
  const [leafCanvas, lfCtx] = createCanvas(256);
  lfCtx.clearRect(0, 0, 256, 256);
  // Subtle dark woody twig skeleton in center
  lfCtx.strokeStyle = '#4e3924';
  lfCtx.lineWidth = 5;
  lfCtx.beginPath();
  lfCtx.moveTo(128, 224);
  lfCtx.lineTo(128, 70);
  lfCtx.moveTo(128, 168);
  lfCtx.lineTo(66, 112);
  lfCtx.moveTo(128, 152);
  lfCtx.lineTo(192, 98);
  lfCtx.stroke();

  // Draw 110 layered botanical almond-shaped leaves forming an irregular lush bough silhouette!
  for (let i = 0; i < 110; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2); // golden angle distribution
    const radius = Math.sqrt(i / 110) * 92 + ((i * 17) % 14) - 6;
    const lx = 128 + Math.cos(angle) * radius;
    const ly = 126 + Math.sin(angle) * radius * 0.92;
    const leafLen = 19 + (i % 14);
    const leafW = 9 + (i % 6);
    const rot = angle + ((i % 5) - 2) * 0.25;

    const depthTint = 0.72 + (1 - Math.abs(ly - 108) / 150) * 0.42;
    const gVal = Math.min(255, Math.round((118 + (i % 46)) * depthTint));
    const rVal = Math.min(255, Math.round((54 + (i % 34)) * depthTint));
    const bVal = Math.min(255, Math.round((36 + (i % 18)) * depthTint));

    lfCtx.save();
    lfCtx.translate(lx, ly);
    lfCtx.rotate(rot);
    lfCtx.fillStyle = `rgb(${rVal},${gVal},${bVal})`;
    lfCtx.beginPath();
    lfCtx.moveTo(-leafLen * 0.5, 0);
    lfCtx.quadraticCurveTo(0, -leafW, leafLen * 0.5, 0);
    lfCtx.quadraticCurveTo(0, leafW, -leafLen * 0.5, 0);
    lfCtx.fill();

    // Central sunlit leaf midrib highlight
    lfCtx.strokeStyle = `rgba(${Math.min(255, rVal + 42)},${Math.min(255, gVal + 48)},${Math.min(255, bVal + 20)},0.65)`;
    lfCtx.lineWidth = 1.2;
    lfCtx.beginPath();
    lfCtx.moveTo(-leafLen * 0.42, 0);
    lfCtx.lineTo(leafLen * 0.42, 0);
    lfCtx.stroke();
    lfCtx.restore();
  }
  const leafClusterAlbedo = finalizeTexture(leafCanvas, true, maxAniso, 1, 1, true);
  all.push(leafClusterAlbedo);

  // 12. Realistic Feathered Tropical Palm Frond Alpha Cutout Texture
  const [palmCanvas, pfCtx] = createCanvas(256, 512);
  pfCtx.clearRect(0, 0, 256, 512);
  // Central palm stem (rachis)
  const stemGrad = pfCtx.createLinearGradient(0, 512, 0, 0);
  stemGrad.addColorStop(0, '#6e5832');
  stemGrad.addColorStop(0.25, '#597a32');
  stemGrad.addColorStop(1, '#78a63c');
  pfCtx.strokeStyle = stemGrad;
  pfCtx.lineWidth = 8;
  pfCtx.beginPath();
  pfCtx.moveTo(128, 508);
  pfCtx.lineTo(128, 18);
  pfCtx.stroke();

  // 28 pairs of tapering feathered palm leaflets fanning cleanly outward!
  const pairs = 28;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1); // 0 = base, 1 = tip
    const y = 472 - t * 444;
    const envelope = Math.sin(Math.pow(t, 0.72) * Math.PI);
    const bladeLen = 28 + envelope * 94;
    const droop = 16 + (1 - t) * 26;
    const r = Math.round(52 + t * 44);
    const g = Math.round(126 + t * 52);
    const b = Math.round(36 + t * 18);

    for (const side of [-1, 1]) {
      pfCtx.fillStyle = side === 1 ? `rgb(${r},${g},${b})` : `rgb(${r - 8},${g - 12},${b - 4})`;
      pfCtx.beginPath();
      pfCtx.moveTo(128, y);
      pfCtx.quadraticCurveTo(128 + side * bladeLen * 0.55, y - 14, 128 + side * bladeLen, y - droop);
      pfCtx.quadraticCurveTo(128 + side * bladeLen * 0.55, y + 2, 128, y + 11);
      pfCtx.closePath();
      pfCtx.fill();
    }
  }
  const palmFrondAlbedo = finalizeTexture(palmCanvas, true, maxAniso, 1, 1, true);
  all.push(palmFrondAlbedo);

  // 13. Realistic Upright Tall Wild Grass Blades ("Mato Alto Realista para Cima")
  const [tuftCanvas, gtCtx] = createCanvas(256, 256);
  gtCtx.clearRect(0, 0, 256, 256);

  // Draw 46 dense, curved, tapering upright wild grass blades rising from the bottom edge!
  for (let i = 0; i < 46; i++) {
    const baseX = 18 + (i / 45) * 220 + (((i * 29) % 11) - 5);
    const height = 115 + ((i * 53) % 128);
    const sway = (((i * 37) % 52) - 26) * 1.65;
    const width = 4.2 + (i % 4) * 1.4;
    const isGolden = i % 7 === 0;

    const grad = gtCtx.createLinearGradient(baseX, 256, baseX + sway, 256 - height);
    if (isGolden) {
      grad.addColorStop(0, '#364d20');
      grad.addColorStop(0.45, '#738e34');
      grad.addColorStop(1, '#c4b85c');
    } else {
      const darkShift = (i % 3) * 10;
      grad.addColorStop(0, `rgb(${32 + darkShift}, ${62 + darkShift}, ${22})`);
      grad.addColorStop(0.5, `rgb(${68 + darkShift}, ${124 + darkShift}, ${38})`);
      grad.addColorStop(1, `rgb(${128 + darkShift}, ${178 + darkShift}, ${64})`);
    }

    gtCtx.fillStyle = grad;
    gtCtx.beginPath();
    gtCtx.moveTo(baseX - width * 0.5, 256);
    gtCtx.quadraticCurveTo(baseX + sway * 0.35 - width * 0.3, 256 - height * 0.55, baseX + sway, 256 - height);
    gtCtx.quadraticCurveTo(baseX + sway * 0.35 + width * 0.35, 256 - height * 0.55, baseX + width * 0.5, 256);
    gtCtx.closePath();
    gtCtx.fill();
  }
  // Small wild seed heads on a few tall stalks for photographic realism
  for (let s = 0; s < 7; s++) {
    const sx = 38 + s * 30;
    const sy = 44 + ((s * 23) % 45);
    gtCtx.fillStyle = '#d4c87a';
    gtCtx.beginPath();
    gtCtx.ellipse(sx, sy, 3.2, 8.5, (s - 3) * 0.12, 0, Math.PI * 2);
    gtCtx.fill();
  }
  const grassTuftAlbedo = finalizeTexture(tuftCanvas, true, maxAniso, 1, 1, true);
  all.push(grassTuftAlbedo);

  // 14. Oil Rig Helipad Deck Decal ("H" inside yellow safety circle)
  const [heliCanvas, hCtx] = createCanvas(256);
  hCtx.fillStyle = '#33404a';
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.strokeStyle = '#eab308';
  hCtx.lineWidth = 14;
  hCtx.beginPath();
  hCtx.arc(128, 128, 98, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.strokeStyle = '#f8fafc';
  hCtx.lineWidth = 18;
  hCtx.beginPath();
  hCtx.moveTo(86, 72);
  hCtx.lineTo(86, 184);
  hCtx.moveTo(170, 72);
  hCtx.lineTo(170, 184);
  hCtx.moveTo(86, 128);
  hCtx.lineTo(170, 128);
  hCtx.stroke();
  const helipadAlbedo = finalizeTexture(heliCanvas, true, maxAniso, 1, 1, true);
  all.push(helipadAlbedo);

  // 15. Soft Volumetric Cumulus Cloud Puff Texture (multi-lobe feathered radial alpha for realistic 3D clouds)
  const [cloudCanvas, cldCtx] = createCanvas(256);
  cldCtx.clearRect(0, 0, 256, 256);
  const puffLobes: Array<[number, number, number, number]> = [
    [128, 134, 72, 0.48],
    [92, 138, 56, 0.38],
    [164, 138, 56, 0.38],
    [114, 102, 54, 0.42],
    [146, 106, 50, 0.4],
    [128, 86, 42, 0.32],
    [76, 148, 42, 0.26],
    [180, 148, 42, 0.26],
    [128, 152, 62, 0.32],
  ];
  for (const [cx, cy, r, peakAlpha] of puffLobes) {
    const cg = cldCtx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    cg.addColorStop(0, `rgba(255, 255, 255, ${peakAlpha})`);
    cg.addColorStop(0.45, `rgba(252, 253, 255, ${peakAlpha * 0.65})`);
    cg.addColorStop(0.78, `rgba(244, 248, 255, ${peakAlpha * 0.22})`);
    cg.addColorStop(1, 'rgba(240, 246, 255, 0)');
    cldCtx.fillStyle = cg;
    cldCtx.beginPath();
    cldCtx.arc(cx, cy, r, 0, Math.PI * 2);
    cldCtx.fill();
  }
  const cloudPuffTexture = finalizeTexture(cloudCanvas, true, maxAniso, 1, 1, true);
  all.push(cloudPuffTexture);

  // 16. Vehicle Paint Micro-Seam & Metallic Flake Bump Map
  const [vehBumpCanvas, vbCtx] = createCanvas(256);
  vbCtx.fillStyle = '#808080';
  vbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = (i * 67) % 256;
    const y = (i * 113) % 256;
    const v = 122 + ((i * 19) % 14);
    vbCtx.fillStyle = `rgb(${v},${v},${v})`;
    vbCtx.fillRect(x, y, 1, 1);
  }
  vbCtx.strokeStyle = '#5c5c5c';
  vbCtx.lineWidth = 2;
  vbCtx.strokeRect(2, 2, 252, 252);
  vbCtx.beginPath();
  vbCtx.moveTo(0, 128);
  vbCtx.lineTo(256, 128);
  vbCtx.moveTo(128, 0);
  vbCtx.lineTo(128, 256);
  vbCtx.stroke();
  const vehiclePaintBump = finalizeTexture(vehBumpCanvas, false, maxAniso, 2, 2);
  all.push(vehiclePaintBump);

  // 17. Charred Burnt Vehicle Metal (Soot, Heat-Blistered Paint, Rust Oxidation & Ash Streaks)
  const [charAlbCanvas, chCtx] = createCanvas(256);
  const [charBmpCanvas, chbCtx] = createCanvas(256);
  chCtx.fillStyle = '#191615';
  chCtx.fillRect(0, 0, 256, 256);
  chbCtx.fillStyle = '#707070';
  chbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 120; i++) {
    const cx = (i * 89 + 17) % 256;
    const cy = (i * 151 + 29) % 256;
    const r = 10 + (i % 28);
    const cg = chCtx.createRadialGradient(cx, cy, 1, cx, cy, r);
    if (i % 5 === 0) {
      cg.addColorStop(0, 'rgba(92, 40, 18, 0.52)'); // burnt rust heat scar
    } else if (i % 4 === 0) {
      cg.addColorStop(0, 'rgba(68, 66, 64, 0.36)'); // white-gray ash blister
    } else {
      cg.addColorStop(0, 'rgba(10, 9, 9, 0.65)'); // thick carbon soot
    }
    cg.addColorStop(1, 'rgba(25, 22, 21, 0)');
    chCtx.fillStyle = cg;
    chCtx.beginPath();
    chCtx.arc(cx, cy, r, 0, Math.PI * 2);
    chCtx.fill();

    const bg = chbCtx.createRadialGradient(cx, cy, 1, cx, cy, r * 0.7);
    const bv = i % 2 === 0 ? 195 : 45;
    bg.addColorStop(0, `rgba(${bv},${bv},${bv},0.65)`);
    bg.addColorStop(1, 'rgba(112,112,112,0)');
    chbCtx.fillStyle = bg;
    chbCtx.beginPath();
    chbCtx.arc(cx, cy, r * 0.7, 0, Math.PI * 2);
    chbCtx.fill();
  }
  for (let i = 0; i < 3500; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    chCtx.fillStyle = i % 13 === 0 ? 'rgba(128,54,18,0.35)' : 'rgba(12,10,10,0.45)';
    chCtx.fillRect(x, y, 2, 2);
  }
  const charredMetalAlbedo = finalizeTexture(charAlbCanvas, true, maxAniso, 2, 2);
  const charredMetalBump = finalizeTexture(charBmpCanvas, false, maxAniso, 2, 2);
  all.push(charredMetalAlbedo, charredMetalBump);

  // 18. Explosion Blast Ground Scorch Decal (Radial Soot Ring + Starburst Char Marks)
  const [scorchCanvas, scCtx] = createCanvas(256);
  scCtx.clearRect(0, 0, 256, 256);
  const scGrad = scCtx.createRadialGradient(128, 128, 8, 128, 128, 122);
  scGrad.addColorStop(0, 'rgba(12, 10, 9, 0.94)');
  scGrad.addColorStop(0.42, 'rgba(24, 18, 14, 0.82)');
  scGrad.addColorStop(0.72, 'rgba(42, 30, 20, 0.42)');
  scGrad.addColorStop(1, 'rgba(20, 16, 12, 0)');
  scCtx.fillStyle = scGrad;
  scCtx.beginPath();
  scCtx.arc(128, 128, 122, 0, Math.PI * 2);
  scCtx.fill();
  for (let r = 0; r < 24; r++) {
    const a = (r / 24) * Math.PI * 2 + (r % 3) * 0.08;
    const len = 76 + (r % 5) * 11;
    scCtx.strokeStyle = 'rgba(10, 8, 7, 0.58)';
    scCtx.lineWidth = 4 + (r % 4);
    scCtx.beginPath();
    scCtx.moveTo(128 + Math.cos(a) * 18, 128 + Math.sin(a) * 18);
    scCtx.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len);
    scCtx.stroke();
  }
  const explosionScorchDecal = finalizeTexture(scorchCanvas, true, maxAniso, 1, 1, true);
  all.push(explosionScorchDecal);

  // 19. Cracked Safety Auto Glass Texture (for jagged broken car glass edges)
  const [crkCanvas, ckCtx] = createCanvas(128);
  ckCtx.fillStyle = 'rgba(186, 234, 248, 0.72)';
  ckCtx.fillRect(0, 0, 128, 128);
  ckCtx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ckCtx.lineWidth = 1.6;
  for (let c = 0; c < 14; c++) {
    const a = (c / 14) * Math.PI * 2;
    ckCtx.beginPath();
    ckCtx.moveTo(64, 64);
    ckCtx.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62);
    ckCtx.stroke();
  }
  ckCtx.beginPath();
  ckCtx.arc(64, 64, 26, 0, Math.PI * 2);
  ckCtx.arc(64, 64, 48, 0, Math.PI * 2);
  ckCtx.stroke();
  const crackedGlassAlbedo = finalizeTexture(crkCanvas, true, maxAniso, 1, 1, true);
  all.push(crackedGlassAlbedo);

  // 20. Tactical Military Loot Crate Panel Albedo & Bump (256x256)
  const [crateAlbCanvas, caCtx] = createCanvas(256);
  const [crateBmpCanvas, cbCtx] = createCanvas(256);
  caCtx.fillStyle = '#d4d8dd';
  caCtx.fillRect(0, 0, 256, 256);
  cbCtx.fillStyle = '#808080';
  cbCtx.fillRect(0, 0, 256, 256);

  // Outer recessed steel frame & corner bevels
  caCtx.strokeStyle = 'rgba(30, 38, 46, 0.55)';
  caCtx.lineWidth = 14;
  caCtx.strokeRect(10, 10, 236, 236);
  cbCtx.strokeStyle = '#d0d0d0';
  cbCtx.lineWidth = 14;
  cbCtx.strokeRect(10, 10, 236, 236);

  // Stamped horizontal structural ribs
  for (let r = 0; r < 4; r++) {
    const ry = 44 + r * 44;
    caCtx.fillStyle = 'rgba(22, 28, 34, 0.22)';
    caCtx.fillRect(28, ry, 200, 14);
    caCtx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    caCtx.fillRect(28, ry + 14, 200, 3);
    cbCtx.fillStyle = '#505050';
    cbCtx.fillRect(28, ry, 200, 14);
    cbCtx.fillStyle = '#b4b4b4';
    cbCtx.fillRect(28, ry + 14, 200, 3);
  }

  // Diagonal hazard stripe accent at bottom edge
  caCtx.save();
  caCtx.beginPath();
  caCtx.rect(24, 212, 208, 16);
  caCtx.clip();
  for (let hx = -20; hx < 260; hx += 24) {
    caCtx.fillStyle = 'rgba(245, 158, 11, 0.72)';
    caCtx.beginPath();
    caCtx.moveTo(hx, 228);
    caCtx.lineTo(hx + 12, 228);
    caCtx.lineTo(hx + 24, 212);
    caCtx.lineTo(hx + 12, 212);
    caCtx.closePath();
    caCtx.fill();
  }
  caCtx.restore();

  // Corner rivet studs
  const rivets = [
    [22, 22],
    [234, 22],
    [22, 234],
    [234, 234],
    [128, 22],
    [128, 234],
  ];
  for (const [rx, ry] of rivets) {
    caCtx.fillStyle = 'rgba(32, 38, 46, 0.7)';
    caCtx.beginPath();
    caCtx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    caCtx.fill();
    cbCtx.fillStyle = '#dcdcdc';
    cbCtx.beginPath();
    cbCtx.arc(rx, ry, 4.5, 0, Math.PI * 2);
    cbCtx.fill();
  }

  // Subtle brushed metal surface noise
  for (let i = 0; i < 3200; i++) {
    const nx = (i * 73 + 11) % 256;
    const ny = (i * 139 + 37) % 256;
    const v = 185 + (i % 55);
    caCtx.fillStyle = `rgba(${v},${v},${v},0.16)`;
    caCtx.fillRect(nx, ny, 3, 1);
  }

  const lootCrateAlbedo = finalizeTexture(crateAlbCanvas, true, maxAniso, 1, 1, true);
  const lootCrateBump = finalizeTexture(crateBmpCanvas, false, maxAniso, 1, 1, true);
  all.push(lootCrateAlbedo, lootCrateBump);

  return {
    stuccoAlbedo,
    stuccoBump,
    stoneWallAlbedo,
    stoneWallBump,
    concreteAlbedo,
    concreteBump,
    corrugatedMetalAlbedo,
    corrugatedMetalBump,
    terracottaRoofAlbedo,
    terracottaRoofBump,
    asphaltRoadAlbedo,
    asphaltPadAlbedo,
    asphaltBump,
    woodPlankAlbedo,
    shutterWoodAlbedo,
    interiorTileAlbedo,
    terrainGrassAlbedo,
    terrainDetailBump,
    clockFaceAlbedo,
    contactShadow,
    barkAlbedo,
    barkBump,
    leafClusterAlbedo,
    palmFrondAlbedo,
    grassTuftAlbedo,
    helipadAlbedo,
    cloudPuffTexture,
    vehiclePaintBump,
    charredMetalAlbedo,
    charredMetalBump,
    explosionScorchDecal,
    crackedGlassAlbedo,
    lootCrateAlbedo,
    lootCrateBump,
    dispose: () => {
      for (const tex of all) tex.dispose();
    },
  };
}
