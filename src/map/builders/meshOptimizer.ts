import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Assinatura visual de um material: materiais diferentes com a MESMA
 * aparência caem no mesmo balde de merge. Antes a chave era o uuid do
 * material e cada caixa criava um material novo — o merge não juntava
 * quase nada (Bermuda tinha ~8.200 meshes = ~8.200 draw calls, causa
 * principal dos 20 FPS no OnePlus Ace 2 Pro do Erick).
 */
export function materialSignature(mat: THREE.Material): string {
  const m = mat as THREE.MeshStandardMaterial;
  const tex = (t: THREE.Texture | null | undefined): string => (t ? t.uuid : '-');
  const col = (c: THREE.Color | undefined): string => (c ? c.getHexString() : '-');
  return [
    mat.type,
    col(m.color),
    col(m.emissive),
    m.emissiveIntensity ?? 0,
    m.roughness ?? 0,
    m.metalness ?? 0,
    tex(m.map),
    tex(m.bumpMap),
    m.bumpScale ?? 0,
    tex(m.emissiveMap),
    tex(m.alphaMap),
    mat.transparent ? 1 : 0,
    mat.opacity,
    mat.side,
    mat.alphaTest,
    m.vertexColors ? 1 : 0,
    m.flatShading ? 1 : 0,
    mat.depthWrite ? 1 : 0,
    // v59: sem isto o merge juntava tinta de faixa (polygonOffset -8)
    // com material comum e a faixa piscava (z-fighting)
    mat.polygonOffset ? mat.polygonOffsetFactor : 0,
    mat.polygonOffset ? mat.polygonOffsetUnits : 0,
    (mat as THREE.MeshPhysicalMaterial).clearcoat ?? 0,
    (mat as THREE.MeshPhysicalMaterial).ior ?? 0,
  ].join('|');
}

/**
 * v61: o material realmente lê UV? (qualquer mapa amostrado por UV).
 * Antes o merge emitia `uv` zerado e `color` branco em TODA geometria:
 * 20 bytes/vértice inúteis (de 44) — dezenas de MB de geometria que a GPU
 * carregava sem nenhum shader ler. Agora atributo só existe se for usado.
 */
export function materialUsesUv(mat: THREE.Material): boolean {
  const m = mat as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
  return Boolean(
    m.map || m.bumpMap || m.normalMap || m.roughnessMap || m.metalnessMap
    || m.emissiveMap || m.alphaMap || m.aoMap || m.lightMap
    || m.clearcoatNormalMap || m.sheenColorMap || m.sheenRoughnessMap
    || m.specularColorMap || m.specularIntensityMap || m.transmissionMap
    || m.thicknessMap || m.iridescenceMap || m.iridescenceThicknessMap
    || m.anisotropyMap,
  );
}

/** v61: idem p/ cor por vértice — só com vertexColors ligado no material. */
export function materialUsesVertexColors(mat: THREE.Material): boolean {
  return Boolean((mat as THREE.MeshStandardMaterial).vertexColors);
}

/**
 * Junta meshes estáticos de `root` em poucas geometrias por
 * (assinatura do material, sombra, célula espacial). A célula mantém o
 * frustum culling funcionando: o mapa inteiro não vira um mesh só que a
 * GPU desenha inteiro todo frame. `cellSize = 0` desliga a célula
 * (estruturas/veículos individuais, já pequenos).
 * Ramos marcados por `shouldKeepSeparate` ficam intocados (vidro
 * quebrável, rodas, etc.). Meshes instanciados nunca são fundidos.
 */
export function mergeStaticGroupMeshes(
  root: THREE.Group,
  shouldKeepSeparate?: (obj: THREE.Object3D) => boolean,
  cellSize = 0,
  // v61: keepUv p/ quem troca o material depois por um texturizado
  // (veículo queimado ganha map+bump em todos os meshes ao explodir).
  options?: { keepUv?: boolean },
): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const worldPos = new THREE.Vector3();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    geos: THREE.BufferGeometry[];
  }

  const buckets = new Map<string, Bucket>();
  const toRemove: THREE.Mesh[] = [];

  const isExcludedBranch = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (shouldKeepSeparate?.(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) return;
    if (!mesh.visible || Array.isArray(mesh.material)) return;
    if ((mesh.material as THREE.ShaderMaterial).isShaderMaterial) return; // shader customizado lê atributos próprios
    if (isExcludedBranch(mesh)) return;

    const srcGeo = mesh.geometry;
    if (!srcGeo || !srcGeo.attributes.position) return;

    const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const count = geo.attributes.position.count;
    // v61: atributo só quando o material lê. O balde é por assinatura
    // (inclui mapas e vertexColors), então todo o balde concorda no uso e
    // o mergeGeometries continua recebendo conjuntos idênticos. Quem usa
    // e não tem o atributo ganha o neutro (uv 0 / cor branca), como antes;
    // quem não usa perde o atributo mesmo se a geometria original tinha.
    const mat = mesh.material;
    const keep = new Set(['position', 'normal']);
    const needUv = materialUsesUv(mat) || Boolean(options?.keepUv);
    const needColor = materialUsesVertexColors(mat);
    if (needUv) {
      keep.add('uv');
      if (!geo.attributes.uv) {
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
    }
    if (needColor) {
      keep.add('color');
      if (!geo.attributes.color) {
        const white = new Float32Array(count * 3).fill(1);
        geo.setAttribute('color', new THREE.BufferAttribute(white, 3));
      }
    }
    for (const attrName of Object.keys(geo.attributes)) {
      if (!keep.has(attrName)) geo.deleteAttribute(attrName);
    }

    relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);
    geo.applyMatrix4(relMatrix);

    let cell = '';
    if (cellSize > 0) {
      mesh.getWorldPosition(worldPos);
      cell = `|${Math.floor(worldPos.x / cellSize)},${Math.floor(worldPos.z / cellSize)}`;
    }
    const key = `${materialSignature(mat)}|uv${needUv ? 1 : 0}c${needColor ? 1 : 0}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|ro${mesh.renderOrder}${cell}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        geos: [],
      };
      buckets.set(key, bucket);
    }
    bucket.geos.push(geo);
    toRemove.push(mesh);
  });

  for (const mesh of toRemove) {
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
  }

  for (const bucket of buckets.values()) {
    if (bucket.geos.length === 0) continue;
    const merged = bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
    if (bucket.geos.length > 1) {
      for (const g of bucket.geos) g.dispose();
    }
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mergedMesh = new THREE.Mesh(merged, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.renderOrder = bucket.renderOrder; // v59: merge não apaga ordem
    mergedMesh.matrixAutoUpdate = false;
    root.add(mergedMesh);
  }
}
