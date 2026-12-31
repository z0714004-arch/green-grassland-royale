import * as THREE from 'three';
import {
  sampleTerrainHeight,
  type IGameModule,
  type IWeaponService,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { BallisticsSystem } from './ballistics';
import { CombatVfxSystem } from './combatVfx';
import { HOTBAR_SIZE, InventoryManager } from './inventoryManager';
import { LootChestManager } from './lootChests';
import {
  WEAPON_CATALOG,
  getRaritySpec,
  getWeaponDefById,
} from './weaponCatalog';
import { WeaponRigAttachmentManager } from './weaponModels';

export * from './weaponCatalog';
export * from './inventoryManager';
export * from './weaponModels';
export * from './combatVfx';
export * from './ballistics';
export * from './lootChests';

const _camDir = new THREE.Vector3();

function getAimDirection(ctx: IWorldContext, yaw: number, pitch: number): Vec3 {
  if (ctx.camera) {
    ctx.camera.getWorldDirection(_camDir);
    if (_camDir.lengthSq() > 0.001) {
      return { x: _camDir.x, y: _camDir.y, z: _camDir.z };
    }
  }
  const cosP = Math.cos(pitch);
  return {
    x: -Math.sin(yaw) * cosP,
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * cosP,
  };
}

/**
 * WINDOW 07 — 14+ Weapons, IP Gadgets, Ballistics, Combat VFX & Loot System
 * Exclusive write zone: src/modules/w07-weapons-combat/**
 */
export function createW07WeaponsCombatModule(): IGameModule {
  let inventory: InventoryManager | null = null;
  let rigModels: WeaponRigAttachmentManager | null = null;
  let vfx: CombatVfxSystem | null = null;
  let ballistics: BallisticsSystem | null = null;
  let lootChests: LootChestManager | null = null;
  let boundCtx: IWorldContext | null = null;
  const unsubscribers: Array<() => void> = [];

  return {
    windowId: 'w07',
    name: 'Weapons & Combat',
    init(ctx: IWorldContext) {
      boundCtx = ctx;
      inventory = new InventoryManager();
      rigModels = new WeaponRigAttachmentManager();
      vfx = new CombatVfxSystem(ctx);
      ballistics = new BallisticsSystem(ctx, inventory, rigModels, vfx);
      lootChests = new LootChestManager(ctx, inventory, vfx);

      const service: IWeaponService = {
        getWeaponDef(id) {
          return getWeaponDefById(id);
        },
        getAllWeaponDefs() {
          return WEAPON_CATALOG;
        },
        giveWeapon(combatantId, weaponId, rarity) {
          const combatant = ctx.combatants.get(combatantId);
          if (!combatant || !inventory) return false;
          inventory.giveWeapon(combatant, weaponId, rarity, true);
          return true;
        },
        fireWeapon(combatantId, origin, direction) {
          if (!ballistics) return false;
          return ballistics.fireWeapon(ctx, combatantId, origin, direction);
        },
        spawnWorldLoot(weaponId, rarity, position) {
          if (!lootChests) return `loot-${Date.now()}`;
          return lootChests.spawnWorldLoot(weaponId, rarity, position);
        },
      };
      ctx.services.weapons = service;

      // Supply Drop integration (from W09)
      unsubscribers.push(
        ctx.events.on('supply:drop', ({ id, position }) => {
          lootChests?.spawnSupplyCrate(id, position, true);
          ctx.events.emit('hud:toast', {
            text: `传说空投补给箱正在降落 (${Math.round(position.x)}, ${Math.round(position.z)})！`,
            tone: 'info',
          });
        }),
      );

      // Sandbox Command integration (spawn_weapon from W09/W10)
      unsubscribers.push(
        ctx.events.on('sandbox:command', (cmd) => {
          if (ctx.services.modes) return;
          if (cmd.type !== 'spawn_weapon') return;
          const playerId = ctx.services.player?.getPlayerId();
          const def = getWeaponDefById(cmd.weaponId);
          const rarity = cmd.rarity ?? def.rarity;
          const raritySpec = getRaritySpec(rarity);

          if (playerId && ctx.combatants.has(playerId)) {
            service.giveWeapon(playerId, cmd.weaponId, rarity);
            ctx.events.emit('hud:toast', {
              text: `沙盒发放：[${raritySpec.labelZh}] ${def.nameZh}`,
              tone: 'success',
            });
          } else {
            const y = sampleTerrainHeight(0, 0) + 0.6;
            service.spawnWorldLoot(cmd.weaponId, rarity, { x: 0, y, z: 0 });
          }
        }),
      );

      // Re-mount weapon immediately whenever player swaps character rig
      unsubscribers.push(
        ctx.events.on('player:characterChanged', () => {
          const playerId = ctx.services.player?.getPlayerId();
          if (playerId) {
            rigModels?.detach(playerId);
          }
        }),
      );

      // Reset projectiles & chests on fresh match start
      unsubscribers.push(
        ctx.events.on('match:start', () => {
          ballistics?.clearAll();
          lootChests?.resetChests(ctx);
        }),
      );
    },

    update(ctx: IWorldContext, dt: number) {
      if (!inventory || !rigModels || !vfx || !ballistics || !lootChests) return;

      const playerId = ctx.services.player?.getPlayerId();
      const player = playerId ? ctx.combatants.get(playerId) : undefined;

      if (player && player.alive) {
        inventory.ensureInventory(player);

        // 1–6 Hotbar slot selection
        for (let slotIdx = 0; slotIdx < HOTBAR_SIZE; slotIdx++) {
          if (ctx.input.wasPressed(`Digit${slotIdx + 1}`)) {
            inventory.selectSlot(player, slotIdx);
          }
        }

        // Mouse wheel hotbar cycling (when not in building mode)
        if (!player.isBuildingMode) {
          const wheel = ctx.input.getWheelDelta();
          if (wheel > 0.5) {
            inventory.cycleSlot(player, 1);
          } else if (wheel < -0.5) {
            inventory.cycleSlot(player, -1);
          }
        }

        // R: Reload in combat mode only (W06 owns R in build mode)
        if (!player.isBuildingMode && ctx.input.wasPressed('KeyR')) {
          inventory.startReload(ctx, player);
        }

        // G: Quick Gadget throw/fire in combat mode
        if (!player.isBuildingMode && ctx.input.wasPressed('KeyG')) {
          const gadgetIdx = inventory.findQuickGadgetSlot(player);
          if (gadgetIdx >= 0) {
            const prevSlot = player.activeSlot;
            if (inventory.selectSlot(player, gadgetIdx)) {
              const aimDir = getAimDirection(ctx, player.yaw, player.pitch);
              const origin: Vec3 = {
                x: player.position.x,
                y: player.position.y + 1.55,
                z: player.position.z,
              };
              ballistics.fireWeapon(ctx, player.id, origin, aimDir);
              // Switch back if gadget wasn't grapple_launcher and previous slot still exists
              if (player.activeWeaponId !== 'grapple_launcher' && prevSlot !== gadgetIdx) {
                inventory.selectSlot(player, prevSlot);
              }
            }
          }
        }

        // Right-click timed bullet deflect when holding harvest_pan in combat mode
        if (
          !player.isBuildingMode &&
          player.activeWeaponId === 'harvest_pan' &&
          ctx.input.wasMousePressed(2)
        ) {
          inventory.triggerPanDeflect(ctx, player);
        }

        // E: Open nearby Treasure Chest / Supply Crate or pick up floor loot
        if (ctx.input.wasPressed('KeyE')) {
          lootChests.interactNearest(ctx, player);
        }
      }

      // Step inventory reloads & channeled consumables
      const completedConsumables = inventory.update(ctx, dt);
      for (const done of completedConsumables) {
        ballistics.emitConsumableVfx(ctx, done.position, done.healedHp, done.healedShield);
      }

      // Step ballistic projectiles, gravity vortex domes, and freeze effects
      ballistics.update(ctx, dt);

      // Step 3D weapon socket attachments, kickback recoil & minigun barrel spin
      rigModels.update(ctx, inventory, dt);

      // Step pooled combat VFX & floating damage numbers
      vfx.update(ctx, dt);

      // Step world chests, supply crate parachutes, floor loot beacons & [E] prompt
      lootChests.update(ctx, dt);
    },

    dispose() {
      for (const off of unsubscribers) off();
      unsubscribers.length = 0;

      if (boundCtx) {
        ballistics?.dispose(boundCtx);
        vfx?.dispose(boundCtx);
        lootChests?.dispose(boundCtx);
      }
      rigModels?.dispose();
      inventory?.clearAll();

      ballistics = null;
      rigModels = null;
      vfx = null;
      lootChests = null;
      inventory = null;
      boundCtx = null;
    },
  };
}
