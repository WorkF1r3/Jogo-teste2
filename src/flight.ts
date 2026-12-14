// v33: avião de salto afilado/enflechado (visto por fora, sobre o mapa) e
// paraquedas ram-air retangular. Modelos originais gerados por código,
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


/**
 * v33: fuselagem por estações (anéis elípticos de raio variável).
 * Nariz em ogiva afilada, meio largo, cauda subindo e afinando —
 * nada de cilindro reto com esfera na ponta nem bloco retangular.
 * stations: [z, raioX, raioY, centroY]
 */
function taperedFuselage(
  stations: Array<[number, number, number, number]>, material: THREE.Material,
  radialSegs = 24,
): THREE.Mesh {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [z, rx, ry, cy] of stations) {
    for (let i = 0; i <= radialSegs; i++) {
      const a = (i / radialSegs) * Math.PI * 2;
      const sin = Math.sin(a);
      // barriga levemente achatada, dorso arredondado
      const yScale = sin < 0 ? 0.88 : 1;
      positions.push(Math.cos(a) * rx, cy + sin * ry * yScale, z);
    }
  }
  const ring = radialSegs + 1;
  for (let sIdx = 0; sIdx < stations.length - 1; sIdx++) {
    for (let i = 0; i < radialSegs; i++) {
      const a = sIdx * ring + i;
      const b = a + ring;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Asa enflechada e afilada de verdade: planta trapezoidal (raiz larga,
 * ponta estreita e recuada), extrudada fina com diedro leve.
 * side=+1 direita, -1 esquerda. Coordenadas locais do avião (+Z frente).
 */
function sweptWing(
  side: 1 | -1, rootX: number, tipX: number,
  rootLeadZ: number, rootTrailZ: number, tipLeadZ: number, tipTrailZ: number,
  thickness: number, y: number, dihedral: number, material: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape();
  // planta no plano X/Z desenhada em (x, z); rotateX(+90°) deita a
  // extrusão mantendo +Z na frente do avião (nariz)
  shape.moveTo(side * rootX, rootLeadZ);
  shape.lineTo(side * tipX, tipLeadZ);
  shape.lineTo(side * tipX, tipTrailZ);
  shape.lineTo(side * rootX, rootTrailZ);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: true, bevelThickness: 0.07,
    bevelSize: 0.09, bevelSegments: 1,
  });
  geo.rotateX(Math.PI / 2); // planta no XZ (z do desenho = z do avião), espessura vira -Y
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y + thickness / 2;
  mesh.rotation.z = side * dihedral;
  mesh.castShadow = true;
  return mesh;
}

/** Leme vertical enflechado: bordo de ataque inclinado, topo afilado. */
function sweptFin(
  baseLeadZ: number, baseTrailZ: number, topLeadZ: number, topTrailZ: number,
  baseY: number, topY: number, thickness: number, material: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(baseLeadZ, baseY);
  shape.lineTo(topLeadZ, topY);
  shape.lineTo(topTrailZ, topY);
  shape.lineTo(baseTrailZ, baseY);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness, bevelEnabled: true, bevelThickness: 0.05,
    bevelSize: 0.06, bevelSegments: 1,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.y = -Math.PI / 2; // plano do desenho (z,y) -> mundo (z,y), espessura em X
  mesh.position.x = thickness / 2;
  mesh.castShadow = true;
  return mesh;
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
  const paint = std(0xe8edf2, 0.38, 0.22);
  const belly = std(0x9fb2c3, 0.5, 0.25);
  const accent = std(0xb91c1c, 0.42, 0.2);
  const dark = std(0x27313c, 0.55, 0.35);
  const metal = std(0x6b7a89, 0.35, 0.65);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc, roughness: 0.08, metalness: 0.1,
    transparent: true, opacity: 0.62,
  });

  // v33: fuselagem alongada e afilada por estações — nariz em ogiva
  // (ponta suave, não esfera), cabine larga no meio, cauda subindo e
  // afinando até a rampa. Sem cilindro reto nem bloco retangular.
  const fuselage = taperedFuselage([
    [19.2, 0.12, 0.14, -0.35],  // ponta do nariz
    [18.4, 0.85, 0.95, -0.28],
    [17.0, 1.55, 1.7, -0.12],
    [15.2, 2.05, 2.12, 0.05],   // cabine de comando
    [12.5, 2.32, 2.34, 0.12],
    [6.0, 2.42, 2.42, 0.14],    // seção larga dos passageiros
    [-2.0, 2.42, 2.42, 0.14],
    [-8.0, 2.34, 2.36, 0.22],
    [-12.5, 2.08, 2.1, 0.55],   // começa a subir p/ a rampa
    [-16.0, 1.62, 1.72, 1.05],
    [-18.6, 1.18, 1.34, 1.5],
    [-20.0, 0.72, 0.95, 1.78],  // cone de cauda afilado
  ], paint, 26);
  fuselage.name = 'AviaoFuselagem';
  group.add(fuselage);
  // dorso/carenagem superior suave sobre a asa (sem caixa)
  const dorsal = taperedFuselage([
    [7.5, 0.5, 0.35, 2.28], [4.5, 1.55, 0.62, 2.42],
    [0.5, 1.7, 0.66, 2.44], [-3.5, 1.2, 0.5, 2.36], [-6.0, 0.45, 0.3, 2.24],
  ], paint, 18);
  dorsal.name = 'AviaoCarenagemAsa';
  group.add(dorsal);
  // barriga afilada (carenagem ventral, não caixa)
  const ventral = taperedFuselage([
    [13.5, 0.7, 0.5, -1.85], [9.0, 1.55, 0.78, -2.02],
    [0.0, 1.7, 0.82, -2.04], [-8.0, 1.35, 0.7, -1.82], [-12.0, 0.7, 0.45, -1.35],
  ], belly, 18);
  ventral.name = 'AviaoBarriga';
  group.add(ventral);
  // faixas da pintura acompanhando a lateral (finas e inclinadas)
  for (const sx of [-1, 1]) {
    box(group, 'AviaoFaixa', 0.1, 0.72, 21, accent, sx * 2.4, -0.62, 1.2, 0, 0, sx * 0.06);
    box(group, 'AviaoFaixaFina', 0.1, 0.2, 21, std(0xf59e0b, 0.45, 0.2), sx * 2.41, -0.08, 1.2, 0, 0, sx * 0.06);
  }
  const livery = liveryTexture();
  for (const sx of [-1, 1]) {
    if (livery) {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 1.5),
        new THREE.MeshStandardMaterial({
          map: livery, transparent: true, roughness: 0.45, metalness: 0.1,
          polygonOffset: true, polygonOffsetFactor: -2,
        }),
      );
      sign.name = 'AviaoLetreiroErickStudios';
      sign.position.set(sx * 2.46, 0.95, 4.8);
      sign.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(sign);
    } else {
      box(group, 'AviaoLetreiroErickStudios', 0.1, 0.85, 10.5, accent, sx * 2.42, 0.95, 4.8);
    }
  }
  // para-brisa inclinado seguindo a ogiva do nariz + janelas laterais
  for (const sx of [-1, 1]) {
    box(group, 'AviaoCabineVidro', 1.35, 1.05, 0.14, glass, sx * 0.82, 1.28, 16.7, -0.58, sx * 0.46, 0);
    box(group, 'AviaoCabineVidroLateral', 0.14, 0.92, 2.2, glass, sx * 1.98, 1.22, 15.0, 0, 0, sx * -0.16);
  }
  box(group, 'AviaoCabineMoldura', 0.24, 1.2, 0.18, dark, 0, 1.3, 17.05, -0.58);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const z = 10.8 - i * 2.05;
      const taper = z < -7 ? 0.22 : 0;
      const win = cyl(group, 'AviaoJanela', 0.32, 0.32, 0.12, glass,
        sx * (2.43 - taper), 0.58, z, 0, 14);
      win.rotation.z = Math.PI / 2;
    }
    box(group, 'AviaoPortaSalto', 0.12, 2.35, 1.4, belly, sx * 2.3, -0.3, -9.6);
    box(group, 'AviaoPortaMoldura', 0.14, 0.16, 1.4, accent, sx * 2.31, 0.92, -9.6);
  }

  // v33: asas enflechadas e afiladas (raiz larga, ponta estreita e
  // recuada, diedro leve, winglet inclinado) — sem tábua retangular.
  for (const sx of [-1, 1] as const) {
    const wing = sweptWing(sx, 1.6, 18.4, 5.6, -1.4, 1.15, -1.55, 0.34, 2.02, 0.055, paint);
    wing.name = 'AviaoAsa';
    group.add(wing);
    const flap = sweptWing(sx, 2.2, 8.6, -1.15, -2.05, -1.45, -2.25, 0.16, 1.94, 0.055, belly);
    flap.name = 'AviaoFlap';
    group.add(flap);
    const aileron = sweptWing(sx, 9.4, 17.9, -1.5, -2.2, -1.62, -2.2, 0.14, 2.16, 0.055, belly);
    aileron.name = 'AviaoAileron';
    group.add(aileron);
    const stripe = sweptWing(sx, 2.0, 17.8, 4.35, 3.55, 0.72, 0.08, 0.38, 2.04, 0.055, accent);
    stripe.name = 'AviaoFaixaAsa';
    group.add(stripe);
    // winglet: ponta virada p/ cima e p/ trás, afilada
    const winglet = sweptFin(0.95, -1.7, -0.15, -1.85, 2.35, 4.35, 0.2, accent);
    winglet.name = 'AviaoWinglet';
    winglet.position.x = sx * 18.25;
    winglet.rotation.z = sx * -0.1;
    group.add(winglet);
  }

  // 4 motores turboélice afilados sob a asa + hélices girando
  const props: THREE.Group[] = [];
  for (const sx of [-13.2, -6.2, 6.2, 13.2]) {
    const nacelle = taperedFuselage([
      [8.15, 0.3, 0.34, 1.02], [7.6, 0.78, 0.84, 1.04],
      [5.2, 0.9, 0.94, 1.06], [2.6, 0.8, 0.84, 1.1],
      [0.6, 0.52, 0.58, 1.18], [-0.6, 0.22, 0.28, 1.26],
    ], metal, 18);
    nacelle.name = 'AviaoMotor';
    nacelle.position.x = sx;
    group.add(nacelle);
    cyl(group, 'AviaoMotorEntrada', 0.58, 0.58, 0.42, dark, sx, 1.03, 7.85, Math.PI / 2, 16);
    box(group, 'AviaoEscapamento', 0.3, 0.3, 1.5, dark, sx + (sx > 0 ? 0.88 : -0.88), 0.82, 3.0);
    const pylon = sweptFin(5.4, 1.2, 4.4, 1.7, 1.55, 2.25, 0.5, paint);
    pylon.name = 'AviaoPilarMotor';
    pylon.position.x = sx;
    group.add(pylon);
    const prop = new THREE.Group();
    prop.name = 'AviaoHelice';
    prop.position.set(sx, 1.03, 8.45);
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.35, 14), accent);
    spinner.name = 'AviaoHeliceCone';
    spinner.rotation.x = Math.PI / 2;
    prop.add(spinner);
    for (let b = 0; b < 4; b++) {
      const holder = new THREE.Group();
      holder.rotation.z = (b / 4) * Math.PI * 2;
      const blade = box(holder, 'AviaoHelicePa', 0.32, 3.0, 0.11, dark, 0, 1.78, 0);
      blade.rotation.y = 0.5;
      box(holder, 'AviaoHelicePonta', 0.34, 0.52, 0.12, std(0xfacc15, 0.5, 0.15), 0, 3.08, 0);
      prop.add(holder);
    }
    const blur = new THREE.Mesh(
      new THREE.CircleGeometry(3.35, 28),
      new THREE.MeshBasicMaterial({
        color: 0x1f2937, transparent: true, opacity: 0.15,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    blur.name = 'AviaoHeliceBorrao';
    blur.position.z = -0.06;
    prop.add(blur);
    group.add(prop);
    props.push(prop);
  }

  // cauda enflechada: estabilizadores afilados + leme alto inclinado
  for (const sx of [-1, 1] as const) {
    const stab = sweptWing(sx, 0.7, 7.4, -16.7, -19.6, -18.15, -20.15, 0.26, 2.55, 0.07, paint);
    stab.name = 'AviaoEstabilizador';
    group.add(stab);
    const elev = sweptWing(sx, 1.0, 7.1, -19.45, -20.35, -20.05, -20.75, 0.15, 2.62, 0.07, belly);
    elev.name = 'AviaoProfundor';
    group.add(elev);
  }
  const fin = sweptFin(-14.9, -20.3, -17.7, -20.15, 2.2, 8.15, 0.4, accent);
  fin.name = 'AviaoLeme';
  group.add(fin);
  const finStripe = sweptFin(-16.55, -20.2, -17.85, -20.12, 6.55, 7.55, 0.44, std(0xfacc15, 0.45, 0.2));
  finStripe.name = 'AviaoLemeFaixa';
  group.add(finStripe);
  const rudder = sweptFin(-19.15, -20.55, -19.55, -20.45, 2.7, 7.7, 0.3, belly);
  rudder.name = 'AviaoLemeSuperficie';
  group.add(rudder);

  // rampa traseira aberta (salto) sob o cone de cauda afilado
  const ramp = box(group, 'AviaoRampaSalto', 3.45, 0.26, 5.4, metal, 0, -1.35, -17.9, 0.52);
  ramp.castShadow = true;
  for (const sx of [-1, 1]) {
    box(group, 'AviaoRampaBorda', 0.2, 0.5, 5.4, accent, sx * 1.72, -1.22, -17.9, 0.52);
    cyl(group, 'AviaoRampaPistao', 0.12, 0.12, 3.2, dark, sx * 1.82, -0.25, -16.6, Math.PI / 2 - 0.72, 10);
  }
  box(group, 'AviaoInteriorRampa', 3.35, 3.1, 0.4, std(0x111827, 0.9, 0), 0, 0.55, -14.7);
  const jumpLightMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2.4, roughness: 0.3,
  });
  for (const sx of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), jumpLightMat);
    lamp.name = 'AviaoLuzSaltoVerde';
    lamp.position.set(sx * 1.9, 1.55, -15.0);
    group.add(lamp);
  }

  // carenagens do trem recolhido afiladas + antenas/pitot/faróis
  for (const sx of [-1, 1]) {
    const gear = taperedFuselage([
      [4.6, 0.28, 0.4, -1.72], [2.2, 0.62, 0.78, -1.8],
      [-1.8, 0.62, 0.78, -1.8], [-4.2, 0.3, 0.42, -1.62],
    ], belly, 14);
    gear.name = 'AviaoTremCarenagem';
    gear.position.x = sx * 2.42;
    group.add(gear);
    box(group, 'AviaoTremPorta', 0.85, 0.18, 4.2, dark, sx * 2.42, -2.52, 0.2);
  }
  box(group, 'AviaoTremNariz', 0.9, 0.2, 2.8, dark, 0, -2.05, 12.4);
  box(group, 'AviaoAntena', 0.11, 0.95, 0.65, dark, 0, 2.82, 7.8, -0.32);
  box(group, 'AviaoAntena', 0.11, 0.75, 0.55, dark, 0, 2.78, -4.8, -0.32);
  cyl(group, 'AviaoPitot', 0.055, 0.055, 1.5, metal, 1.55, -0.55, 17.9, Math.PI / 2, 8);
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff7cc, emissive: 0xffedb0, emissiveIntensity: 2.0, roughness: 0.25,
  });
  for (const sx of [-6.2, 6.2]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), headlightMat);
    lamp.name = 'AviaoFarol';
    lamp.position.set(sx, 0.5, 7.55);
    group.add(lamp);
  }
  const navMats: THREE.MeshStandardMaterial[] = [];
  const nav = (name: string, color: number, x: number, y: number, z: number): void => {
    const m = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 2.6, roughness: 0.3,
    });
    navMats.push(m);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.29, 12, 10), m);
    lamp.name = name;
    lamp.position.set(x, y, z);
    group.add(lamp);
  };
  nav('AviaoLuzVermelha', 0xef4444, -18.45, 3.35, -0.2);
  nav('AviaoLuzVerde', 0x22c55e, 18.45, 3.35, -0.2);
  nav('AviaoLuzCauda', 0xffffff, 0, 2.75, -20.8);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 3, roughness: 0.3,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.33, 12, 10), beaconMat);
  beacon.name = 'AviaoBeacon';
  beacon.position.set(0, 2.72, -1.5);
  group.add(beacon);

  mergeStaticGroupMeshes(group, (obj) =>
    obj.name === 'AviaoHelice' || obj.name.startsWith('AviaoLuz')
    || obj.name === 'AviaoBeacon' || obj.name === 'AviaoFarol');

  let propAngle = 0;
  return {
    group,
    update(t: number, dt: number): void {
      propAngle += dt * 42;
      for (const prop of props) prop.rotation.z = propAngle;
      beaconMat.emissiveIntensity = (t % 1.1) < 0.14 ? 4.2 : 0.25;
      jumpLightMat.emissiveIntensity = 2.1 + Math.sin(t * 6) * 0.7;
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
 * Paraquedas realista de verdade (ram-air): velame RETANGULAR tipo
 * asa de avião, com células lado a lado, bordo de ataque com bocas
 * de entrada de ar, arco (anhedral) nas pontas, linhas dianteiras e
 * traseiras até os tirantes, arnês com fivelas e alças de comando.
 * Abre inflando (a asa se enche e estica) e balança pendurado.
 * detail=false = versão leve dos bots distantes (LOD).
 */
export function buildParachute(color: number, detail = true): ParachuteRig {
  const group = new THREE.Group();
  group.name = detail ? 'ParaquedasRamAirRetangular' : 'ParaquedasBotLOD';
  const accent = new THREE.Color(color).offsetHSL(0.08, 0.05, 0.22).getHex();
  const cells = detail ? 9 : 7;
  const span = detail ? 5.7 : 5.3; // envergadura da asa retangular
  const chord = 1.95; // profundidade (frente-trás) da asa
  const wingY = 3.55;

  // --- velame retangular: grade com perfil de asa (topo e fundo) ---
  const nx = cells * 4;
  const nz = 8;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cA = new THREE.Color(color);
  const cB = new THREE.Color(accent);
  const cWhite = new THREE.Color(0xf8fafc);
  const cDark = new THREE.Color(0x111827);
  const wingPoint = (ix: number, iz: number, top: boolean): [number, number, number] => {
    const u = ix / nx; // 0..1 ao longo da envergadura
    const v = iz / nz; // 0 bordo de ataque, 1 bordo de fuga
    const x = (u - 0.5) * span;
    const taper = 1 - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.16;
    const z = (0.5 - v) * chord * taper;
    const arc = -Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.52; // pontas caídas
    const airfoil = Math.sin(Math.min(1, v * 1.15) * Math.PI) * 0.17;
    const thick = top ? airfoil : -0.035 - airfoil * 0.25;
    return [x, wingY + arc + thick - v * 0.12, z];
  };
  for (const top of [true, false]) {
    const base = positions.length / 3;
    for (let ix = 0; ix <= nx; ix++) {
      for (let iz = 0; iz <= nz; iz++) {
        positions.push(...wingPoint(ix, iz, top));
        const cell = Math.min(cells - 1, Math.floor((ix / nx) * cells));
        const center = cell === Math.floor(cells / 2);
        const c = !top && iz === 0 ? cDark // bocas de entrada de ar
          : center ? cWhite : cell % 2 === 0 ? cA : cB;
        colors.push(c.r, c.g, c.b);
      }
    }
    for (let ix = 0; ix < nx; ix++) {
      for (let iz = 0; iz < nz; iz++) {
        const a = base + ix * (nz + 1) + iz;
        const b = a + nz + 1;
        if (top) indices.push(a, b, a + 1, b, b + 1, a + 1);
        else indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  // fecha as pontas da asa
  const topBase = 0;
  const botBase = (nx + 1) * (nz + 1);
  for (const ix of [0, nx]) {
    for (let iz = 0; iz < nz; iz++) {
      const t0 = topBase + ix * (nz + 1) + iz;
      const b0 = botBase + ix * (nz + 1) + iz;
      indices.push(t0, b0, t0 + 1, b0, b0 + 1, t0 + 1);
    }
  }
  const canopyGeo = new THREE.BufferGeometry();
  canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  canopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  canopyGeo.setIndex(indices);
  canopyGeo.computeVertexNormals();
  const canopy = new THREE.Mesh(canopyGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.58, metalness: 0.02, side: THREE.DoubleSide,
  }));
  canopy.name = 'ParaquedasVelameRetangular';
  canopy.castShadow = true;
  group.add(canopy);
  // costuras entre as células (linhas sobre a asa)
  const seamPts: number[] = [];
  for (let cell = 1; cell < cells; cell++) {
    const ix = Math.round((cell / cells) * nx);
    for (let iz = 0; iz < nz; iz++) {
      seamPts.push(...wingPoint(ix, iz, true), ...wingPoint(ix, iz + 1, true));
    }
  }
  const seamGeo = new THREE.BufferGeometry();
  seamGeo.setAttribute('position', new THREE.Float32BufferAttribute(seamPts, 3));
  const seams = new THREE.LineSegments(seamGeo,
    new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.35 }));
  seams.name = 'ParaquedasCelulas';
  group.add(seams);
  // estabilizadores das pontas (winglets do ram-air)
  const wingTips: THREE.Mesh[] = [];
  for (const sx of [-1, 1]) {
    wingTips.push(box(group, 'ParaquedasPontaAsa', 0.08, 0.42, chord * 0.72, std(color, 0.6, 0.02),
      sx * (span / 2 - 0.03), wingY - 0.62, -0.05));
  }

  // --- linhas: dianteiras (bordo de ataque) e traseiras (fuga) ---
  const pts: number[] = [];
  const attach = detail ? 9 : 7;
  for (let i = 0; i < attach; i++) {
    const u = i / (attach - 1);
    const ix = Math.round(u * nx);
    const side = u < 0.5 ? -0.34 : 0.34;
    const front = wingPoint(ix, 1, false);
    const rear = wingPoint(ix, nz - 1, false);
    pts.push(front[0], front[1], front[2], side, 1.66, 0.1);
    pts.push(rear[0], rear[1], rear[2], side, 1.66, -0.12);
  }
  // linhas de freio das pontas até as alças de comando
  for (const sx of [-1, 1]) {
    const tip = wingPoint(sx < 0 ? 1 : nx - 1, nz, false);
    pts.push(tip[0], tip[1], tip[2], sx * 0.52, 1.55, 0.12);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lines = new THREE.LineSegments(
    lineGeo, new THREE.LineBasicMaterial({ color: 0x111827, transparent: true, opacity: 0.85 }),
  );
  lines.name = 'ParaquedasCordas';
  group.add(lines);
  // slider (peça que desce pelas linhas ao abrir)
  const slider = box(group, 'ParaquedasSlider', 0.85, 0.07, 0.5, std(0x374151, 0.75, 0.02), 0, 2.1, 0);

  // tirantes + arnês com fivelas + alças de comando nas mãos
  const strap = std(0x1f2937, 0.8, 0.05);
  for (const sx of [-1, 1]) {
    box(group, 'ParaquedasTirante', 0.13, 0.85, 0.06, strap, sx * 0.34, 1.28, 0);
    box(group, 'ParaquedasFivela', 0.2, 0.16, 0.1, std(0xc0c8d2, 0.3, 0.8), sx * 0.34, 0.92, 0.05);
    box(group, 'ParaquedasAlcaComando', 0.09, 0.3, 0.09, std(color, 0.6, 0.02), sx * 0.52, 1.55, 0.12);
    if (detail) {
      box(group, 'ParaquedasArnesPeito', 0.62, 0.12, 0.06, strap, 0, 1.02, 0.3);
      box(group, 'ParaquedasArnesPerna', 0.14, 0.5, 0.06, strap, sx * 0.24, 0.55, 0.22, 0.25);
    }
  }
  box(group, 'ParaquedasMochila', 0.62, 0.78, 0.3, std(color, 0.75, 0.02), 0, 1.25, -0.34);
  group.visible = false;

  return {
    group,
    update(t: number, open01: number, sway: number): void {
      const open = clamp(open01, 0, 1);
      // infla: a asa retangular se enche e estica a envergadura
      const inflate = 0.25 + 0.75 * (1 - Math.pow(1 - open, 2));
      canopy.scale.set(inflate, 1, 0.55 + 0.45 * open);
      seams.scale.copy(canopy.scale);
      wingTips.forEach((tip, i) => { tip.position.x = (i === 0 ? -1 : 1) * (span / 2 - 0.03) * inflate; });
      lines.scale.set(inflate, 1, 0.55 + 0.45 * open);
      slider.position.y = 3.0 - open * 1.15; // slider desce ao abrir
      slider.scale.setScalar(0.6 + 0.4 * open);
      const breathe = 1 + Math.sin(t * 2.3) * 0.014 * open;
      group.scale.set(breathe, 1, breathe);
      group.rotation.z = clamp(sway, -1, 1) * 0.2 + Math.sin(t * 1.15) * 0.035 * open;
      group.rotation.x = Math.cos(t * 0.9) * 0.03 * open - 0.04 * open;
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
