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
    (mat as THREE.MeshPhysicalMaterial).clearcoat ?? 0,
    (mat as THREE.MeshPhysicalMaterial).ior ?? 0,
  ].join('|');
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
): void {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const relMatrix = new THREE.Matrix4();
  const worldPos = new THREE.Vector3();

  interface Bucket {
    material: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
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
    if (isExcludedBranch(mesh)) return;

    const srcGeo = mesh.geometry;
    if (!srcGeo || !srcGeo.attributes.position) return;

    const geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const count = geo.attributes.position.count;
    if (!geo.attributes.uv) {
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    if (!geo.attributes.color) {
      const white = new Float32Array(count * 3).fill(1);
      geo.setAttribute('color', new THREE.BufferAttribute(white, 3));
    }
    for (const attrName of Object.keys(geo.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv' && attrName !== 'color') {
        geo.deleteAttribute(attrName);
      }
    }

    relMatrix.multiplyMatrices(invRoot, mesh.matrixWorld);
    geo.applyMatrix4(relMatrix);

    let cell = '';
    if (cellSize > 0) {
      mesh.getWorldPosition(worldPos);
      cell = `|${Math.floor(worldPos.x / cellSize)},${Math.floor(worldPos.z / cellSize)}`;
    }
    const mat = mesh.material;
    const key = `${materialSignature(mat)}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}${cell}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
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
    mergedMesh.matrixAutoUpdate = false;
    root.add(mergedMesh);
  }
}
