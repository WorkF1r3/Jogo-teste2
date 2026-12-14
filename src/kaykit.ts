// Personagem 3D profissional KayKit (CC0, Kay Lousberg — ver
// CREDITOS-ASSETS.md). Modelos .glb rigados/animados otimizados em
// public/models/ (76 -> 22 animações). Carrega assíncrono: enquanto não
// chega (ou se falhar), o personagem procedural continua na tela.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

/** Escala adulta do modelo (anti-anão): altura final ~1,95m. */
export const KAYKIT_SCALE = { x: 1.04, y: 1.26, z: 1.04 } as const;
export const HERO_HEIGHT_M = 1.95;

export type KayKitModelId = 'rogue-hooded' | 'knight' | 'barbarian';
export type KayKitAction =
  | 'punch' | 'shoot' | 'reload' | 'jump' | 'death' | 'cheer' | 'throw' | 'hit' | 'pickup';

const MODEL_URL: Record<KayKitModelId, string> = {
  'rogue-hooded': 'models/rogue-hooded.glb',
  knight: 'models/knight.glb',
  barbarian: 'models/barbarian.glb',
};

// Armas/medieval do pacote que não combinam com battle royale de tiro.
const HIDE_NODES = /^(Knife|1H_|2H_|Throwable|.*Shield|Mug|Spellbook|.*Wand|.*Staff)/;

interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const cache = new Map<KayKitModelId, Promise<LoadedModel>>();
const loader = new GLTFLoader();

function loadModel(id: KayKitModelId): Promise<LoadedModel> {
  let p = cache.get(id);
  if (!p) {
    p = loader.loadAsync(MODEL_URL[id]).then((gltf) => ({
      scene: gltf.scene as THREE.Group,
      animations: gltf.animations,
    }));
    // falha de rede/arquivo não pode travar o jogo: limpa p/ tentar depois
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return p;
}

export interface KayKitFigure {
  group: THREE.Group;
  ready: boolean;
  /** moving 0..1, aiming 0..1 (duas mãos na arma) */
  update(dt: number, moving: number, aiming: number): void;
  playAction(action: KayKitAction): void;
  setTint(color: number | null, strength?: number): void;
  dispose(): void;
}

const ACTION_CLIP: Record<KayKitAction, string> = {
  punch: 'Unarmed_Melee_Attack_Punch_A',
  shoot: '2H_Ranged_Shooting',
  reload: '2H_Ranged_Reload',
  jump: 'Jump_Start',
  death: 'Death_A',
  cheer: 'Cheer',
  throw: 'Throw',
  hit: 'Hit_A',
  pickup: 'PickUp',
};

export function createKayKitFigure(modelId: KayKitModelId): KayKitFigure {
  const group = new THREE.Group();
  group.name = `kaykit-${modelId}`;
  let mixer: THREE.AnimationMixer | null = null;
  let actions = new Map<string, THREE.AnimationAction>();
  let current: THREE.AnimationAction | null = null;
  let currentName = '';
  let oneShotUntil = 0;
  let elapsed = 0;
  let materials: THREE.MeshStandardMaterial[] = [];
  let disposed = false;
  const figure: KayKitFigure = {
    group,
    ready: false,
    update(dt, moving, aiming) {
      if (!mixer) return;
      elapsed += dt;
      if (elapsed >= oneShotUntil) {
        const name = aiming > 0.5 && moving < 0.25
          ? '2H_Ranged_Aiming'
          : moving > 0.72 ? 'Running_A'
            : moving > 0.12 ? 'Walking_A'
              : 'Idle';
        play(name, 0.18);
        const act = actions.get(name);
        if (act && (name === 'Running_A' || name === 'Walking_A')) {
          act.timeScale = 0.75 + moving * 0.55;
        }
      }
      mixer.update(Math.min(dt, 0.05));
    },
    playAction(action) {
      if (!mixer) return;
      const clip = ACTION_CLIP[action];
      const act = actions.get(clip);
      if (!act) return;
      act.reset();
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = action === 'death';
      play(clip, 0.08, true);
      oneShotUntil = elapsed + Math.min(act.getClip().duration, action === 'death' ? 999 : 1.1);
    },
    setTint(color, strength = 0.32) {
      for (const m of materials) {
        if (color === null) m.color.setHex(0xffffff);
        else m.color.setHex(0xffffff).lerp(new THREE.Color(color), strength);
      }
    },
    dispose() {
      disposed = true;
      mixer?.stopAllAction();
      group.clear();
    },
  };

  function play(name: string, fade: number, force = false): void {
    if (!force && name === currentName) return;
    const next = actions.get(name);
    if (!next) return;
    next.enabled = true;
    if (!force) next.setLoop(THREE.LoopRepeat, Infinity);
    next.fadeIn(fade).play();
    if (current && current !== next) current.fadeOut(fade);
    current = next;
    currentName = name;
  }

  loadModel(modelId)
    .then(({ scene, animations }) => {
      if (disposed) return;
      const model = skeletonClone(scene) as THREE.Group;
      // KayKit é chibi (cabeça grande, perna curta): a 0,92 o herói
      // ficava "anãozinho" perto das portas e dos bots (~2,05m).
      // Escala adulta alongada: ~1,95m, perna/tronco mais longos e
      // cabeça proporcionalmente menor, humanoide estilo BR mobile.
      model.scale.set(KAYKIT_SCALE.x, KAYKIT_SCALE.y, KAYKIT_SCALE.z);
      // Armadura futurista original (colete, ombreiras, visor, núcleo)
      // presa nos ossos do peito/cabeça: acompanha a animação sem
      // custo de draw call relevante (poucas peças, material único).
      const armorMat = new THREE.MeshStandardMaterial({
        color: 0x2b3a4a, roughness: 0.38, metalness: 0.55,
      });
      const glowMat = new THREE.MeshStandardMaterial({
        color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.1, roughness: 0.3,
      });
      const armorPiece = (
        parent: THREE.Object3D, w: number, h: number, d: number,
        x: number, y: number, z: number, m: THREE.Material = armorMat,
      ): void => {
        const piece = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        piece.position.set(x, y, z);
        piece.castShadow = true;
        parent.add(piece);
      };
      const chest = model.getObjectByName('chest');
      if (chest) {
        armorPiece(chest, 0.52, 0.46, 0.1, 0, 0.08, 0.24); // colete frontal
        armorPiece(chest, 0.4, 0.12, 0.11, 0, 0.3, 0.25, glowMat); // faixa de energia
        armorPiece(chest, 0.16, 0.16, 0.11, 0, 0.02, 0.26, glowMat); // núcleo
        armorPiece(chest, 0.3, 0.16, 0.42, -0.42, 0.34, 0); // ombreira E
        armorPiece(chest, 0.3, 0.16, 0.42, 0.42, 0.34, 0); // ombreira D
        armorPiece(chest, 0.46, 0.4, 0.12, 0, 0.1, -0.26); // placa das costas/mochila
      }
      const headBone = model.getObjectByName('head');
      if (headBone) {
        armorPiece(headBone, 0.42, 0.13, 0.06, 0, 0.22, 0.3, glowMat); // visor sci-fi
        armorPiece(headBone, 0.46, 0.1, 0.46, 0, 0.42, 0); // capacete (topo)
      }
      model.traverse((obj) => {
        if (HIDE_NODES.test(obj.name)) obj.visible = false;
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = false;
          mesh.frustumCulled = false; // skinned: bounding sphere do bind pose corta errado
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat && !materials.includes(mat)) {
            const clone = mat.clone();
            clone.roughness = 0.62;
            clone.metalness = 0.04;
            mesh.material = clone;
            materials.push(clone);
          }
        }
      });
      group.add(model);
      mixer = new THREE.AnimationMixer(model);
      actions = new Map(animations.map((clip) => [clip.name, mixer!.clipAction(clip)]));
      figure.ready = true;
      play('Idle', 0);
    })
    .catch(() => {
      // sem modelo: o procedural segue como fallback, jogo não quebra
      figure.ready = false;
    });

  return figure;
}
