import * as THREE from 'three';
import {
  CHARACTER_BY_ID,
  type CharacterAnimState,
  type CharacterId,
  type ICharacterRigInstance,
  type ICharacterService,
  type IGameModule,
  type IWorldContext,
} from '@contracts/index';
import { getStylizedMaterial } from '@core/index';

/**
 * WINDOW 04 — Characters, Procedural 3D Models, Rigging & Animations
 * Exclusive write zone: src/modules/w04-characters/**
 */
function createBaselineRig(entityId: string, characterId: CharacterId): ICharacterRigInstance {
  const desc = CHARACTER_BY_ID[characterId];
  const root = new THREE.Group();
  root.name = `char-${entityId}-${characterId}`;
  root.scale.setScalar(desc.scale);

  const isWolf = desc.faction === 'wolf';
  const bodyColor = isWolf ? 0x64748b : 0xf8fafc;
  const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.7 });
  const accentMat = getStylizedMaterial(`w04-accent-${characterId}`, {
    color: desc.signatureColor,
    roughness: 0.5,
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.55, 6, 12), bodyMat);
  torso.position.y = 0.95;
  torso.castShadow = true;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 12), bodyMat);
  head.position.y = 1.68;
  head.castShadow = true;
  root.add(head);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 16), accentMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.32;
  root.add(collar);

  const rightHandSocket = new THREE.Object3D();
  rightHandSocket.position.set(0.5, 1.0, 0.32);
  root.add(rightHandSocket);

  const backSocket = new THREE.Object3D();
  backSocket.position.set(0, 1.1, -0.45);
  root.add(backSocket);

  const headSocket = new THREE.Object3D();
  headSocket.position.set(0, 2.08, 0);
  root.add(headSocket);

  const glider = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.12, 1.1),
    accentMat,
  );
  glider.position.set(0, 2.55, 0);
  glider.visible = false;
  root.add(glider);

  let animState: CharacterAnimState = 'idle';
  let phase = 0;
  let flashTimer = 0;

  return {
    id: entityId,
    characterId,
    root,
    rightHandSocket,
    backSocket,
    headSocket,
    setAnimState(state: CharacterAnimState) {
      animState = state;
    },
    setGliderVisible(visible: boolean) {
      glider.visible = visible;
    },
    triggerHitFlash() {
      flashTimer = 0.14;
    },
    update(dt: number) {
      phase += dt * (animState === 'sprint' ? 12 : animState === 'run' ? 9 : 2.5);
      const bob = animState === 'run' || animState === 'sprint' ? Math.abs(Math.sin(phase)) * 0.12 : Math.sin(phase) * 0.025;
      torso.position.y = 0.95 + bob;
      head.position.y = 1.68 + bob;

      if (flashTimer > 0) {
        flashTimer = Math.max(0, flashTimer - dt);
        bodyMat.emissive.setHex(flashTimer > 0 ? 0xff4444 : 0x000000);
        bodyMat.emissiveIntensity = flashTimer > 0 ? 0.65 : 0;
      }
    },
    dispose() {
      bodyMat.dispose();
    },
  };
}

export function createW04CharactersModule(): IGameModule {
  const rigs = new Map<string, ICharacterRigInstance>();

  return {
    windowId: 'w04',
    name: 'Characters & Animation Rigs',
    init(ctx: IWorldContext) {
      const service: ICharacterService = {
        createRig(entityId: string, characterId: CharacterId) {
          this.removeRig(entityId);
          const rig = createBaselineRig(entityId, characterId);
          rigs.set(entityId, rig);
          ctx.scene.add(rig.root);
          return rig;
        },
        getRig(entityId: string) {
          return rigs.get(entityId);
        },
        removeRig(entityId: string) {
          const existing = rigs.get(entityId);
          if (existing) {
            ctx.scene.remove(existing.root);
            existing.dispose();
            rigs.delete(entityId);
          }
        },
      };
      ctx.services.characters = service;
    },
    update(_ctx: IWorldContext, dt: number) {
      for (const rig of rigs.values()) {
        rig.update(dt);
      }
    },
    dispose() {
      for (const rig of rigs.values()) {
        rig.dispose();
      }
      rigs.clear();
    },
  };
}
