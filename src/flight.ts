// v32: avião de salto detalhado (visto por fora, sobre o mapa) e
// paraquedas em formato real. Modelos originais gerados por código,
// sem asset/nome de terceiro. Poucos meshes: estático fundido por
// material, só hélices e luzes animam.
import * as THREE from 'three';
import { mergeStaticGroupMeshes } from './map/builders/meshOptimizer.ts';

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function std(color: number, roughness = 0.55, metalness = 0.18): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}
function box(parent: THREE.Object3D, name: string, w: number, h: number, d: number,
  material: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
function cyl(parent: THREE.Object3D, name: string, rTop: number, rBottom: number, len: number,
  material: THREE.Material, x = 0, y = 0, z = 0, rx = Math.PI / 2, seg = 20): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, len, seg), material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.rotation.x = rx;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Letreiro ERICK STUDIOS na fuselagem (textura desenhada, marca própria). */
function liveryTexture(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, 1024, 128);
    ctx.fillStyle = '#b91c1c';
    ctx.font = '900 74px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('ERICK STUDIOS', 512, 66);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  } catch { return null; }
}

export interface JumpPlane {
  group: THREE.Group;
  update(t: number, dt: number): void;
  meshCount(): number;
}

/**
 * Avião cargueiro de salto original, detalhado por fora: fuselagem
 * arredondada com barriga e cauda afilada, cabine de vidro, janelas,
 * asas com pontas levantadas, 4 motores com hélices girando, cauda,
 * rampa traseira aberta (por onde os jogadores pulam), trem recolhido,
 * pintura ERICK STUDIOS e luzes de navegação piscando.
 * Local: +Z é a frente (nariz), asas no eixo X.
 */
export function buildJumpPlane(): JumpPlane {
  const group = new THREE.Group();
  group.name = 'AviaoSalto';
  const paint = std(0xe8edf2, 0.38, 0.22);       // branco perolado
  const belly = std(0x9fb2c3, 0.5, 0.25);        // barriga cinza-azulada
  const accent = std(0xb91c1c, 0.42, 0.2);       // vermelho da marca
  const dark = std(0x27313c, 0.55, 0.35);
  const metal = std(0x6b7a89, 0.35, 0.65);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc, roughness: 0.08, metalness: 0.1,
    transparent: true, opacity: 0.62,
  });

  // fuselagem: cilindro principal + nariz arredondado + cauda afilada
  cyl(group, 'AviaoFuselagem', 2.35, 2.35, 27, paint, 0, 0, 0, Math.PI / 2, 28);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(2.35, 28, 18), paint);
  nose.name = 'AviaoNariz';
  nose.scale.set(1, 0.96, 1.75);
  nose.position.z = 13.4;
  nose.castShadow = true;
  group.add(nose);
  // cauda sobe e afina (formato de cargueiro com rampa)
  const tailCone = cyl(group, 'AviaoCaudaAfilada', 1.15, 2.3, 8.5, paint, 0, 0.85, -16.6, Math.PI / 2 - 0.24, 24);
  tailCone.rotation.x = Math.PI / 2 - 0.24;
  // barriga e faixa da pintura
  box(group, 'AviaoBarriga', 3.4, 1.1, 24, belly, 0, -1.95, 0.5);
  for (const sx of [-1, 1]) {
    box(group, 'AviaoFaixa', 0.14, 0.85, 25.5, accent, sx * 2.32, -0.55, 0.4);
    box(group, 'AviaoFaixaFina', 0.14, 0.22, 25.5, std(0xf59e0b, 0.45, 0.2), sx * 2.33, 0.05, 0.4);
  }
  // letreiro dos dois lados
  const livery = liveryTexture();
  for (const sx of [-1, 1]) {
    if (livery) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(13, 1.6),
        new THREE.MeshStandardMaterial({
          map: livery, transparent: true, roughness: 0.45, metalness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -2,
        }),
      );
      sign.name = 'AviaoLetreiroErickStudios';
      sign.position.set(sx * 2.4, 0.95, 4.6);
      sign.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(sign);
    } else {
      box(group, 'AviaoLetreiroErickStudios', 0.12, 0.9, 11, accent, sx * 2.36, 0.95, 4.6);
    }
  }
  // cabine de vidro (para-brisa em painéis) + janelas redondas da lateral
  for (const sx of [-1, 1]) {
    box(group, 'AviaoCabineVidro', 1.55, 1.15, 0.16, glass, sx * 0.95, 1.35, 16.15, -0.42, sx * 0.5, 0);
    box(group, 'AviaoCabineVidroLateral', 0.16, 1.0, 2.4, glass, sx * 2.05, 1.3, 14.6, 0, 0, sx * -0.18);
  }
  box(group, 'AviaoCabineMoldura', 0.28, 1.3, 0.2, dark, 0, 1.35, 16.35, -0.42);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const win = cyl(group, 'AviaoJanela', 0.34, 0.34, 0.14, glass,
        sx * 2.36, 0.55, 10.5 - i * 2.15, 0, 14);
      win.rotation.z = Math.PI / 2;
    }
    // porta lateral de salto fechada + maçaneta
    box(group, 'AviaoPortaSalto', 0.14, 2.5, 1.5, belly, sx * 2.34, -0.35, -9.8);
    box(group, 'AviaoPortaMoldura', 0.16, 0.18, 1.5, accent, sx * 2.35, 0.95, -9.8);
  }

  // asa alta varrida com pontas levantadas (winglet), flaps e ailerons
  for (const sx of [-1, 1]) {
    const wing = box(group, 'AviaoAsa', 17.5, 0.42, 4.6, paint, sx * 9.6, 1.95, 2.2, 0, sx * -0.1, sx * 0.045);
    wing.castShadow = true;
    box(group, 'AviaoWinglet', 0.3, 2.1, 2.6, accent, sx * 18.2, 2.9, 0.9, 0, sx * -0.1, sx * 0.22);
    box(group, 'AviaoFlap', 7.5, 0.22, 1.15, belly, sx * 5.6, 1.72, -0.55, 0.16, sx * -0.1, sx * 0.045);
    box(group, 'AviaoAileron', 6.4, 0.2, 1.0, belly, sx * 14.4, 2.05, -0.35, -0.1, sx * -0.1, sx * 0.045);
    box(group, 'AviaoFaixaAsa', 16.8, 0.46, 0.8, accent, sx * 9.6, 1.96, 3.9, 0, sx * -0.1, sx * 0.045);
  }
  box(group, 'AviaoCarenagemAsa', 4.6, 1.15, 6.4, paint, 0, 2.25, 2.1);

  // 4 motores turboélice: nacela, entrada de ar, escapamento, hélice
  const props: THREE.Group[] = [];
  for (const sx of [-13.6, -6.4, 6.4, 13.6]) {
    cyl(group, 'AviaoMotor', 0.92, 0.78, 5.6, metal, sx, 1.05, 4.4, Math.PI / 2, 18);
    cyl(group, 'AviaoMotorEntrada', 0.62, 0.62, 0.5, dark, sx, 1.05, 7.35, Math.PI / 2, 16);
    box(group, 'AviaoEscapamento', 0.34, 0.34, 1.7, dark, sx + (sx > 0 ? 0.95 : -0.95), 0.85, 2.6);
    box(group, 'AviaoPilarMotor', 0.7, 1.15, 3.4, paint, sx, 1.75, 3.4);
    const prop = new THREE.Group();
    prop.name = 'AviaoHelice';
    prop.position.set(sx, 1.05, 7.85);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 14), accent);
    spinner.name = 'AviaoHeliceCone';
    spinner.rotation.x = Math.PI / 2;
    prop.add(spinner);
    for (let b = 0; b < 4; b++) {
      const blade = box(prop, 'AviaoHelicePa', 0.34, 3.1, 0.12, dark, 0, 1.85, 0, 0, 0, 0);
      blade.rotation.y = 0.5;
      const holder = new THREE.Group();
      holder.rotation.z = (b / 4) * Math.PI * 2;
      prop.remove(blade);
      holder.add(blade);
      // ponta amarela da pá
      box(holder, 'AviaoHelicePonta', 0.36, 0.55, 0.13, std(0xfacc15, 0.5, 0.15), 0, 3.2, 0);
      prop.add(holder);
    }
    // disco translúcido do giro (borrão da hélice em velocidade)
    const blur = new THREE.Mesh(
      new THREE.CircleGeometry(3.45, 28),
      new THREE.MeshBasicMaterial({
        color: 0x1f2937, transparent: true, opacity: 0.16,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    blur.name = 'AviaoHeliceBorrao';
    blur.position.z = -0.06;
    prop.add(blur);
    group.add(prop);
    props.push(prop);
  }

  // cauda: estabilizador horizontal, leme vertical alto com faixa
  for (const sx of [-1, 1]) {
    box(group, 'AviaoEstabilizador', 6.4, 0.34, 3.0, paint, sx * 3.6, 2.6, -18.6, 0, sx * -0.14, sx * 0.05);
    box(group, 'AviaoProfundor', 5.6, 0.2, 1.0, belly, sx * 3.6, 2.55, -20.2, 0.08, sx * -0.14, sx * 0.05);
  }
  box(group, 'AviaoLeme', 0.42, 6.6, 4.4, accent, 0, 5.2, -18.4, -0.16);
  box(group, 'AviaoLemeFaixa', 0.46, 1.1, 4.0, std(0xfacc15, 0.45, 0.2), 0, 7.4, -18.9, -0.16);
  box(group, 'AviaoLemeSuperficie', 0.3, 5.2, 1.6, belly, 0, 4.9, -20.5, -0.16);

  // rampa traseira aberta: por onde os jogadores pulam (dá pra ver de fora)
  const ramp = box(group, 'AviaoRampaSalto', 3.7, 0.28, 5.6, metal, 0, -2.15, -17.8, 0.5);
  ramp.castShadow = true;
  for (const sx of [-1, 1]) {
    box(group, 'AviaoRampaBorda', 0.22, 0.55, 5.6, accent, sx * 1.85, -2.0, -17.8, 0.5);
    // pistões hidráulicos da rampa
    cyl(group, 'AviaoRampaPistao', 0.13, 0.13, 3.4, dark, sx * 1.95, -0.9, -16.4, Math.PI / 2 - 0.75, 10);
  }
  // interior escuro visível pela rampa + luz verde de salto acesa
  box(group, 'AviaoInteriorRampa', 3.6, 3.4, 0.4, std(0x111827, 0.9, 0), 0, 0.2, -14.2);
  const jumpLightMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.4, roughness: 0.3,
  });
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), jumpLightMat);
    lamp.name = 'AviaoLuzSaltoVerde';
    lamp.position.set(sx * 2.05, 1.15, -14.6);
    group.add(lamp);
  }

  // trem de pouso recolhido: carenagens e portas fechadas
  for (const sx of [-1, 1]) {
    box(group, 'AviaoTremCarenagem', 1.15, 1.5, 7.5, belly, sx * 2.55, -1.75, 0.8);
    box(group, 'AviaoTremPorta', 0.95, 0.22, 4.6, dark, sx * 2.55, -2.55, 0.8);
  }
  box(group, 'AviaoTremNariz', 1.0, 0.24, 3.2, dark, 0, -2.35, 11.5);
  // antenas, tubo de pitot e faróis de pouso
  box(group, 'AviaoAntena', 0.12, 1.0, 0.7, dark, 0, 2.85, 7.5, -0.3);
  box(group, 'AviaoAntena', 0.12, 0.8, 0.6, dark, 0, 2.8, -4.5, -0.3);
  cyl(group, 'AviaoPitot', 0.06, 0.06, 1.6, metal, 1.9, -0.4, 16.8, Math.PI / 2, 8);
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff7cc, emissive: 0xffedb0, emissiveIntensity: 2.0, roughness: 0.25,
  });
  for (const sx of [-6.4, 6.4]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), headlightMat);
    lamp.name = 'AviaoFarol';
    lamp.position.set(sx, 0.55, 7.1);
    group.add(lamp);
  }
  // luzes de navegação: vermelha esquerda, verde direita, branca na cauda
  const navMats: THREE.MeshStandardMaterial[] = [];
  const nav = (name: string, color: number, x: number, y: number, z: number): void => {
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6, roughness: 0.3,
    });
    navMats.push(m);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), m);
    lamp.name = name;
    lamp.position.set(x, y, z);
    group.add(lamp);
  };
  nav('AviaoLuzVermelha', 0xef4444, -18.35, 2.75, 1.6);
  nav('AviaoLuzVerde', 0x22c55e, 18.35, 2.75, 1.6);
  nav('AviaoLuzCauda', 0xffffff, 0, 2.7, -20.9);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3, roughness: 0.3,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), beaconMat);
  beacon.name = 'AviaoBeacon';
  beacon.position.set(0, 2.62, -1.5);
  group.add(beacon);

  // funde o estático; hélices e luzes ficam separados p/ animar
  mergeStaticGroupMeshes(group, (obj) =>
    obj.name === 'AviaoHelice' || obj.name.startsWith('AviaoLuz')
    || obj.name === 'AviaoBeacon' || obj.name === 'AviaoFarol');

  let propAngle = 0;
  return {
    group,
    update(t: number, dt: number): void {
      propAngle += dt * 42; // hélices girando rápido
      for (const prop of props) prop.rotation.z = propAngle;
      // beacon pisca; luzes de navegação firmes com leve pulso
      beaconMat.emissiveIntensity = (t % 1.1) < 0.14 ? 4.2 : 0.25;
      jumpLightMat.emissiveIntensity = 2.1 + Math.sin(t * 6) * 0.7;
      // balanço leve de voo (sem mexer na rota)
      group.rotation.z = Math.sin(t * 0.55) * 0.018;
    },
    meshCount(): number {
      let n = 0;
      group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
      return n;
    },
  };
}

/** Câmera externa do avião: órbita 360° ao redor, arrastar gira. */
export interface PlaneLook { yaw: number; pitch: number }
export function dragPlaneLook(look: PlaneLook, dx: number, dy: number, sens: number): PlaneLook {
  return {
    yaw: look.yaw - dx * sens,
    pitch: clamp(look.pitch + dy * sens, -1.3, 1.3),
  };
}
/**
 * Posição da câmera fora do avião: gira ao redor dele (lados, frente,
 * trás, por cima vendo o mapa embaixo e por baixo vendo a barriga),
 * sempre olhando para o avião com o mapa ao fundo.
 */
export function planeCameraPosition(
  planePos: THREE.Vector3, look: PlaneLook, dist = 46,
): THREE.Vector3 {
  const cp = Math.cos(look.pitch);
  return new THREE.Vector3(
    planePos.x + Math.sin(look.yaw) * cp * dist,
    planePos.y + Math.sin(look.pitch) * dist + 4,
    planePos.z + Math.cos(look.yaw) * cp * dist,
  );
}

export interface ParachuteRig {
  group: THREE.Group;
  /** open01 0=fechado 1=aberto; sway = balanço lateral -1..1 */
  update(t: number, open01: number, sway: number): void;
  meshCount(): number;
}

/**
 * Paraquedas em formato real: velame redondo segmentado em gomos de
 * duas cores com borda (saia) e respiro no topo, 16 cordas até os
 * tirantes, arnês com fivelas e alças de comando. Abre suave
 * (inflando) e balança com o personagem pendurado.
 * detail=false = versão leve dos bots distantes (LOD).
 */
export function buildParachute(color: number, detail = true): ParachuteRig {
  const group = new THREE.Group();
  group.name = detail ? 'ParaquedasRealista' : 'ParaquedasBotLOD';
  const accent = new THREE.Color(color).offsetHSL(0.08, 0.05, 0.22).getHex();
  const gores = detail ? 16 : 10;

  // velame: cúpula com gomos alternados (cores por vértice)
  const canopyGeo = new THREE.SphereGeometry(
    2.55, gores * 2, detail ? 10 : 6, 0, Math.PI * 2, 0.16, Math.PI * 0.5,
  );
  const pos = canopyGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cA = new THREE.Color(color);
  const cB = new THREE.Color(accent);
  const cWhite = new THREE.Color(0xf8fafc);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); const z = pos.getZ(i); const y = pos.getY(i);
    const ang = Math.atan2(z, x);
    const gore = Math.floor(((ang + Math.PI) / (Math.PI * 2)) * gores);
    const c = y > 2.28 ? cWhite : gore % 2 === 0 ? cA : cB;
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  canopyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const canopy = new THREE.Mesh(canopyGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.62, metalness: 0.02, side: THREE.DoubleSide,
  }));
  canopy.name = 'ParaquedasVelameSegmentado';
  canopy.scale.y = 0.62;
  canopy.position.y = 3.35;
  canopy.castShadow = true;
  group.add(canopy);
  // saia/borda reforçada do velame
  const skirt = new THREE.Mesh(
    new THREE.TorusGeometry(2.48, 0.09, 8, gores * 2),
    std(color, 0.6, 0.02),
  );
  skirt.name = 'ParaquedasSaia';
  skirt.rotation.x = Math.PI / 2;
  skirt.position.y = 3.32;
  group.add(skirt);
  // respiro do topo
  const vent = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.08, 8, 16), std(0xf8fafc, 0.6, 0.02),
  );
  vent.name = 'ParaquedasRespiro';
  vent.rotation.x = Math.PI / 2;
  vent.position.y = 4.9;
  group.add(vent);

  // cordas: da borda do velame até os dois tirantes do arnês
  const lineCount = detail ? 16 : 8;
  const pts: number[] = [];
  for (let i = 0; i < lineCount; i++) {
    const a = (i / lineCount) * Math.PI * 2;
    const rx = Math.cos(a) * 2.45;
    const rz = Math.sin(a) * 2.45;
    const side = rx >= 0 ? 0.34 : -0.34; // tirante esquerdo/direito
    pts.push(rx, 3.3, rz, side, 1.62, 0);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(
    lineGeo, new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.85 }),
  );
  lines.name = 'ParaquedasCordas';
  group.add(lines);

  // tirantes + arnês com fivelas + alças de comando nas mãos
  const strap = std(0x1f2937, 0.8, 0.05);
  for (const sx of [-1, 1]) {
    box(group, 'ParaquedasTirante', 0.13, 0.85, 0.06, strap, sx * 0.34, 1.28, 0);
    box(group, 'ParaquedasFivela', 0.2, 0.16, 0.1, std(0xc0c8d2, 0.3, 0.8), sx * 0.34, 0.92, 0.05);
    box(group, 'ParaquedasAlcaComando', 0.09, 0.3, 0.09, std(color, 0.6, 0.02), sx * 0.52, 1.55, 0.12);
    if (detail) {
      // fita do peito e da perna do arnês
      box(group, 'ParaquedasArnesPeito', 0.62, 0.12, 0.06, strap, 0, 1.02, 0.3);
      box(group, 'ParaquedasArnesPerna', 0.14, 0.5, 0.06, strap, sx * 0.24, 0.55, 0.22, 0.25);
    }
  }
  // mochila do paraquedas nas costas (de onde o velame sai)
  box(group, 'ParaquedasMochila', 0.62, 0.78, 0.3, std(color, 0.75, 0.02), 0, 1.25, -0.34);
  group.visible = false;

  return {
    group,
    update(t: number, open01: number, sway: number): void {
      const open = clamp(open01, 0, 1);
      // infla suave: fechado é estreito e alto, aberto é largo e baixo
      const inflate = 0.22 + 0.78 * (1 - Math.pow(1 - open, 2));
      canopy.scale.set(inflate, 0.62 + (1 - open) * 0.55, inflate);
      skirt.scale.set(inflate, inflate, 1);
      vent.scale.setScalar(0.4 + 0.6 * open);
      lines.scale.set(inflate, 1, inflate);
      // balanço do conjunto pendurado + respiração do velame
      const breathe = 1 + Math.sin(t * 2.3) * 0.018 * open;
      group.scale.set(breathe, 1, breathe);
      group.rotation.z = clamp(sway, -1, 1) * 0.16 + Math.sin(t * 1.15) * 0.035 * open;
      group.rotation.x = Math.cos(t * 0.9) * 0.03 * open;
    },
    meshCount(): number {
      let n = 0;
      group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
      return n;
    },
  };
}

/** Suaviza a abertura do paraquedas (0..1) em ~0,9s. */
export function chuteOpenStep(open01: number, dt: number): number {
  return clamp(open01 + dt / 0.9, 0, 1);
}
export { lerp as flightLerp };

export interface PlaneCabin {
  group: THREE.Group;
  /** lugares dos passageiros (local): x lateral, z fileira */
  seats: Array<{ x: number; z: number }>;
  update(t: number, countdown: number): void;
  meshCount(): number;
}

/**
 * Pré-jogo dentro da cabine do avião: corredor central, fileiras de
 * bancos dos dois lados, janelas com céu, compartimentos, luzes do
 * teto, porta da cabine de comando e placa de contagem. Os jogadores
 * ficam sentados/esperando aqui antes do voo sobre o mapa.
 * Local: +Z frente (cabine de comando), corredor no eixo X=0.
 */
export function buildPlaneCabin(): PlaneCabin {
  const group = new THREE.Group();
  group.name = 'CabinePreJogo';
  const wall = std(0xdfe6ee, 0.75, 0.05);
  const wallLow = std(0x8fa5ba, 0.7, 0.08);
  const floorMat = std(0x334155, 0.9, 0.02);
  const carpet = std(0xb91c1c, 0.95, 0);
  const seatMat = std(0x1d4ed8, 0.8, 0.02);
  const seatBack = std(0x172554, 0.85, 0.02);
  const trim = std(0xf59e0b, 0.5, 0.2);
  const skyMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd, emissive: 0x7dd3fc, emissiveIntensity: 0.85, roughness: 0.4,
  });

  // piso + tapete do corredor
  box(group, 'CabinePiso', 7.6, 0.22, 30, floorMat, 0, -0.11, 0);
  box(group, 'CabineTapeteCorredor', 1.7, 0.06, 29, carpet, 0, 0.03, 0);
  box(group, 'CabineTapeteFaixa', 0.16, 0.07, 29, trim, -0.95, 0.03, 0);
  box(group, 'CabineTapeteFaixa', 0.16, 0.07, 29, trim, 0.95, 0.03, 0);
  // paredes curvas aproximadas + teto
  for (const sx of [-1, 1]) {
    box(group, 'CabineParede', 0.28, 3.1, 30, wall, sx * 3.85, 1.55, 0);
    box(group, 'CabineParedeBaixa', 0.3, 1.05, 30, wallLow, sx * 3.82, 0.52, 0);
    box(group, 'CabineParedeCurva', 0.28, 2.2, 30, wall, sx * 3.45, 3.6, 0, 0, 0, sx * 0.5);
    // janelas com céu e moldura
    for (let i = 0; i < 9; i++) {
      const z = 11.5 - i * 2.9;
      box(group, 'CabineJanelaCeu', 0.12, 1.05, 1.55, skyMat, sx * 3.68, 2.15, z);
      box(group, 'CabineJanelaMoldura', 0.14, 0.16, 1.75, trim, sx * 3.67, 2.74, z);
      box(group, 'CabineJanelaMoldura', 0.14, 0.16, 1.75, trim, sx * 3.67, 1.56, z);
    }
    // compartimentos de bagagem sobre os bancos
    box(group, 'CabineBagageiro', 1.7, 0.85, 27, wall, sx * 2.95, 3.85, 0);
    for (let i = 0; i < 7; i++) {
      box(group, 'CabineBagageiroPorta', 0.1, 0.62, 3.4, wallLow, sx * 2.08, 3.82, 10.5 - i * 3.6);
    }
  }
  box(group, 'CabineTeto', 5.6, 0.28, 30, wall, 0, 4.55, 0);
  // luzes do teto + placas de saída
  const lightMat = new THREE.MeshStandardMaterial({
    color: 0xfff7cc, emissive: 0xffedb0, emissiveIntensity: 1.8, roughness: 0.3,
  });
  for (let i = 0; i < 8; i++) {
    box(group, 'CabineLuzTeto', 1.5, 0.1, 0.7, lightMat, 0, 4.38, 12 - i * 3.4);
  }
  const exitMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.6, roughness: 0.4,
  });
  box(group, 'CabinePlacaSaida', 1.7, 0.42, 0.14, exitMat, 0, 3.9, -14.7);
  box(group, 'CabinePlacaSaida', 1.7, 0.42, 0.14, exitMat, 0, 3.9, 14.7);
  // frente: porta da cabine de comando + placa ERICK STUDIOS
  box(group, 'CabineParedeFrente', 7.6, 4.7, 0.3, wall, 0, 2.3, 15);
  box(group, 'CabinePortaComando', 1.5, 3.1, 0.18, wallLow, 0, 1.55, 14.8);
  box(group, 'CabinePortaJanela', 0.7, 0.8, 0.2, skyMat, 0, 2.35, 14.78);
  box(group, 'CabinePlacaMarca', 4.6, 0.8, 0.16, std(0xb91c1c, 0.5, 0.1), 0, 3.95, 14.8);
  // fundo: rampa fechada esperando a hora do salto
  box(group, 'CabineParedeFundo', 7.6, 4.7, 0.3, wall, 0, 2.3, -15);
  box(group, 'CabineRampaFechada', 3.8, 3.4, 0.22, std(0x64748b, 0.55, 0.4), 0, 1.7, -14.78);
  for (let i = 0; i < 4; i++) {
    box(group, 'CabineRampaFresta', 3.8, 0.14, 0.24, trim, 0, 0.7 + i * 0.8, -14.76);
  }

  // bancos: 8 fileiras, 2 de cada lado do corredor
  const seats: Array<{ x: number; z: number }> = [];
  for (let row = 0; row < 8; row++) {
    const z = 10.5 - row * 2.85;
    for (const sx of [-2.75, -1.55, 1.55, 2.75]) {
      seats.push({ x: sx, z });
      box(group, 'CabineBancoAssento', 1.05, 0.28, 1.05, seatMat, sx, 0.62, z);
      box(group, 'CabineBancoEncosto', 1.05, 1.5, 0.28, seatBack, sx, 1.35, z - 0.55, -0.1);
      box(group, 'CabineBancoApoioCabeca', 0.72, 0.42, 0.22, seatMat, sx, 2.2, z - 0.66, -0.1);
      box(group, 'CabineBancoBase', 0.9, 0.55, 0.9, std(0x475569, 0.6, 0.4), sx, 0.28, z);
      box(group, 'CabineBancoCinto', 0.95, 0.1, 0.16, trim, sx, 0.82, z + 0.25);
    }
  }
  mergeStaticGroupMeshes(group);
  return {
    group,
    seats,
    update(t: number, countdown: number): void {
      // luzes da cabine pulsam de leve; placa de saída pisca no fim
      lightMat.emissiveIntensity = 1.65 + Math.sin(t * 2.2) * 0.15;
      exitMat.emissiveIntensity = countdown <= 5
        ? ((t % 0.6) < 0.3 ? 2.6 : 0.5) : 1.6;
    },
    meshCount(): number {
      let n = 0;
      group.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
      return n;
    },
  };
}
