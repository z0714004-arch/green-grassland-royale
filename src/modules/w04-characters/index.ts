import {
  CHARACTER_BY_ID,
  type CharacterAnimState,
  type CharacterId,
  type ICharacterRigInstance,
  type ICharacterService,
  type IGameModule,
  type IWorldContext,
} from '@contracts/index';
import { attachCharacterBackBling, attachFactionGlider } from './accessoriesAndGliders';
import {
  ALL_CHARACTER_ANIM_STATES,
  createCharacterAnimationController,
  type CharacterAnimationController,
} from './animationController';
import { createInstanceMaterialTracker } from './resourcePool';
import { createCharacterSkeleton } from './rigSkeleton';
import { buildSheepCharacterModel, isSheepCharacter } from './sheepModels';
import { buildWolfCharacterModel, isWolfCharacter } from './wolfModels';

export { ALL_CHARACTER_ANIM_STATES };

interface InternalCharacterRig extends ICharacterRigInstance {
  readonly controller: CharacterAnimationController;
}

/**
 * Constructs a complete, articulated, showcase-grade 3D character rig for any
 * of the 9 iconic Pleasant Goat & Big Big Wolf characters.
 */
export function createCharacterRig(
  entityId: string,
  characterId: CharacterId,
): InternalCharacterRig {
  const desc = CHARACTER_BY_ID[characterId];
  const materials = createInstanceMaterialTracker();
  const skeleton = createCharacterSkeleton(
    entityId,
    characterId,
    desc.faction,
    desc.scale,
    materials,
  );

  if (isSheepCharacter(characterId)) {
    buildSheepCharacterModel(characterId, skeleton, materials);
  } else if (isWolfCharacter(characterId)) {
    buildWolfCharacterModel(characterId, skeleton, materials);
  }

  const glider = attachFactionGlider(desc.faction, skeleton, materials);
  attachCharacterBackBling(characterId, skeleton);

  const controller = createCharacterAnimationController(skeleton, glider, materials);
  let disposed = false;

  return {
    id: entityId,
    characterId,
    root: skeleton.root,
    rightHandSocket: skeleton.rightHandSocket,
    backSocket: skeleton.backSocket,
    headSocket: skeleton.headSocket,
    controller,
    setAnimState(state: CharacterAnimState, speedRatio?: number) {
      if (disposed) return;
      controller.setAnimState(state, speedRatio);
    },
    setGliderVisible(visible: boolean) {
      if (disposed) return;
      controller.setGliderVisible(visible);
    },
    triggerHitFlash() {
      if (disposed) return;
      controller.triggerHitFlash();
    },
    update(dt: number) {
      if (disposed) return;
      controller.update(dt);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      materials.disposeAll();
      skeleton.root.clear();
    },
  };
}

/**
 * WINDOW 04 — 9 Iconic Characters 3D Models, Rigging & Animations
 * Exclusive write zone: src/modules/w04-characters/**
 */
export function createW04CharactersModule(): IGameModule {
  const rigs = new Map<string, InternalCharacterRig>();
  let unsubDamage: (() => void) | null = null;

  return {
    windowId: 'w04',
    name: 'Characters & Animation Rigs',
    init(ctx: IWorldContext) {
      const service: ICharacterService = {
        createRig(entityId: string, characterId: CharacterId) {
          this.removeRig(entityId);
          const rig = createCharacterRig(entityId, characterId);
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

      // Automatically flash character rigs when combat damage lands
      unsubDamage = ctx.events.on('combat:damage', (payload) => {
        const victimRig = rigs.get(payload.targetId);
        if (victimRig) {
          victimRig.triggerHitFlash();
        }
      });
    },
    update(ctx: IWorldContext, dt: number) {
      for (const [entityId, rig] of rigs) {
        const combatant = ctx.combatants.get(entityId);
        if (combatant) {
          const hpRatio = combatant.maxHp > 0 ? combatant.hp / combatant.maxHp : 1;
          const shieldRatio = combatant.maxShield > 0 ? combatant.shield / combatant.maxShield : 0;
          rig.controller.setCombatFeedback(hpRatio, shieldRatio);
        }
        rig.update(dt);
      }
    },
    dispose() {
      if (unsubDamage) {
        unsubDamage();
        unsubDamage = null;
      }
      for (const rig of rigs.values()) {
        rig.root.parent?.remove(rig.root);
        rig.dispose();
      }
      rigs.clear();
    },
  };
}
