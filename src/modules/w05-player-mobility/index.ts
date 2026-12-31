import {
  CHARACTER_BY_ID,
  GOAT_VILLAGE_SITES,
  sampleTerrainHeight,
  type CharacterId,
  type CombatantState,
  type IGameModule,
  type IPlayerService,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import { FortniteCameraRig } from './cameraRig';
import { CharacterPhysicsController } from './characterPhysics';
import { MobilityGadgetsSystem } from './mobilityGadgets';
import { VehicleSystem } from './vehicleSystem';

export { FortniteCameraRig } from './cameraRig';
export { CharacterPhysicsController, sampleRampHeight } from './characterPhysics';
export { MobilityGadgetsSystem } from './mobilityGadgets';
export { VehicleSystem } from './vehicleSystem';
export { createSheepBuggyModel, createWolfSteamCarModel, createVehicleVisual } from './vehicleModels';

const PLAYER_ID = 'player-local';

/**
 * WINDOW 05 — Player Controller, 3rd-Person Camera & High-Freedom Mobility
 * Exclusive write zone: src/modules/w05-player-mobility/**
 */
export function createW05PlayerMobilityModule(): IGameModule {
  let worldCtx: IWorldContext | null = null;
  let playerState: CombatantState | null = null;
  const physics = new CharacterPhysicsController();
  const cameraRig = new FortniteCameraRig();
  const mobility = new MobilityGadgetsSystem();
  const vehicles = new VehicleSystem();
  const unsubscribers: Array<() => void> = [];
  const vehicleIgnoreSet = new Set<string>();
  let pointerClickHandler: (() => void) | null = null;

  return {
    windowId: 'w05',
    name: 'Player Controller & Mobility',
    init(ctx: IWorldContext) {
      worldCtx = ctx;
      const spawn = GOAT_VILLAGE_SITES.centralPlaza;
      const spawnX = spawn.x;
      const spawnZ = spawn.z + 12;
      const groundY = sampleTerrainHeight(spawnX, spawnZ);

      playerState = {
        id: PLAYER_ID,
        name: '喜羊羊 (玩家)',
        isPlayer: true,
        characterId: 'xiyangyang',
        faction: 'sheep',
        alive: true,
        hp: 100,
        maxHp: 100,
        shield: 50,
        maxShield: 100,
        position: { x: spawnX, y: groundY, z: spawnZ },
        velocity: { x: 0, y: 0, z: 0 },
        yaw: 0,
        pitch: -0.18,
        animState: 'idle',
        activeSlot: 0,
        activeWeaponId: 'grassland_ar',
        isAiming: false,
        isGliding: false,
        isBuildingMode: false,
        inVehicleId: null,
        materials: { wood: 300, stone: 200, metal: 100 },
        kills: 0,
        meta: {},
      };
      ctx.combatants.set(PLAYER_ID, playerState);
      ctx.services.characters?.createRig(PLAYER_ID, playerState.characterId);

      physics.initVisuals(ctx);
      mobility.init(ctx);
      vehicles.init(ctx);

      const service: IPlayerService = {
        getPlayerId: () => PLAYER_ID,
        teleport(position: Vec3) {
          if (!playerState) return;
          if (playerState.inVehicleId) {
            vehicles.exitVehicle(ctx, playerState);
          }
          mobility.resetState();
          physics.resetState();
          playerState.position = { ...position };
          playerState.velocity = { x: 0, y: 0, z: 0 };
          playerState.isGliding = false;
          const rig = ctx.services.characters?.getRig(PLAYER_ID);
          if (rig) {
            rig.root.position.set(position.x, position.y, position.z);
            rig.setGliderVisible(false);
          }
        },
        setCharacter(characterId: CharacterId) {
          if (!playerState) return;
          const desc = CHARACTER_BY_ID[characterId];
          playerState.characterId = characterId;
          if (desc) {
            playerState.faction = desc.faction;
            playerState.name = `${desc.nameZh} (玩家)`;
          }
          ctx.services.characters?.createRig(PLAYER_ID, characterId);
          ctx.events.emit('player:characterChanged', { characterId });
        },
        spawnVehicle(kind, position) {
          return vehicles.spawnVehicle(ctx, kind, position);
        },
        applyExternalImpulse(impulse: Vec3) {
          if (!playerState) return;
          if (playerState.inVehicleId) {
            vehicles.applyImpulseToVehicle(playerState.inVehicleId, impulse);
            return;
          }
          mobility.detachZipline(ctx, playerState, false);
          playerState.velocity.x += impulse.x;
          playerState.velocity.y += impulse.y;
          playerState.velocity.z += impulse.z;
          physics.grounded = false;
          physics.isSliding = false;
        },
      };
      ctx.services.player = service;

      // Subscribe to gameplay & sandbox events
      unsubscribers.push(
        ctx.events.on('camera:shake', (payload) => {
          cameraRig.addTrauma(payload.intensity);
        }),
        ctx.events.on('weapon:fired', (payload) => {
          if (!playerState || payload.shooterId !== PLAYER_ID) return;
          cameraRig.onWeaponFired(payload.weaponId);
          if (payload.weaponId === 'grapple_launcher' && !playerState.inVehicleId) {
            const attached = mobility.triggerGrapple(
              ctx,
              playerState,
              payload.origin,
              payload.direction,
            );
            if (attached) {
              physics.grounded = false;
              physics.isSliding = false;
            }
          }
        }),
        ctx.events.on('combat:damage', (payload) => {
          if (!playerState || payload.targetId !== PLAYER_ID) return;
          if (payload.knockback) {
            service.applyExternalImpulse(payload.knockback);
          }
          cameraRig.addTrauma(Math.min(0.45, payload.amount * 0.008));
        }),
        ctx.events.on('combat:explosion', (payload) => {
          if (!playerState || !playerState.alive) return;
          const dx = playerState.position.x - payload.center.x;
          const dy = playerState.position.y + 0.9 - payload.center.y;
          const dz = playerState.position.z - payload.center.z;
          const dist = Math.hypot(dx, dy, dz);
          const shakeRadius = Math.max(12, payload.radius * 3.4);
          if (dist < shakeRadius) {
            const falloff = 1 - dist / shakeRadius;
            cameraRig.addTrauma(0.68 * falloff * falloff);
          }
          if (dist < payload.radius * 1.15 && dist > 0.01) {
            const ratio = 1 - dist / (payload.radius * 1.15);
            const horizMag = 14 * ratio;
            service.applyExternalImpulse({
              x: (dx / dist) * horizMag,
              y: 8.5 * ratio + 3.5,
              z: (dz / dist) * horizMag,
            });
          }
        }),
        ctx.events.on('sandbox:command', (cmd) => {
          if (ctx.services.modes) return;
          if (!playerState || cmd.type !== 'spawn_vehicle') return;
          const fwdX = -Math.sin(playerState.yaw);
          const fwdZ = -Math.cos(playerState.yaw);
          const sx = playerState.position.x + fwdX * 6.5;
          const sz = playerState.position.z + fwdZ * 6.5;
          const sy = sampleTerrainHeight(sx, sz) + 0.2;
          const vid = vehicles.spawnVehicle(ctx, cmd.kind, { x: sx, y: sy, z: sz });
          const v = vehicles.getVehicle(vid);
          if (v) {
            v.yaw = playerState.yaw;
          }
          ctx.events.emit('hud:toast', {
            text: `已召唤 ${cmd.kind === 'wolf_steam_car' ? '灰太狼蒸汽飞车' : '羊村装甲越野车'} — 按 E 上车`,
            tone: 'success',
          });
        }),
        ctx.events.on('match:start', () => {
          if (!playerState) return;
          if (playerState.inVehicleId) {
            vehicles.exitVehicle(ctx, playerState);
          }
          mobility.resetState();
          physics.resetState();
          playerState.isGliding = false;
          playerState.isAiming = false;
          playerState.velocity = { x: 0, y: 0, z: 0 };
        }),
      );

      if (ctx.renderer?.domElement?.addEventListener) {
        pointerClickHandler = () => {
          if (!ctx.input.isPointerLocked()) {
            ctx.input.requestPointerLock();
          }
        };
        ctx.renderer.domElement.addEventListener('click', pointerClickHandler);
      }
    },

    update(ctx: IWorldContext, dt: number) {
      if (!playerState) return;

      if (!playerState.alive) {
        if (playerState.inVehicleId) {
          vehicles.exitVehicle(ctx, playerState);
        }
        return;
      }

      // 1. KeyE interact dispatch: exit vehicle / exit zipline / enter closest vehicle or zipline
      if (ctx.input.wasPressed('KeyE')) {
        if (playerState.inVehicleId) {
          vehicles.exitVehicle(ctx, playerState);
          physics.grounded = false;
        } else if (mobility.zipline.active) {
          mobility.detachZipline(ctx, playerState, false);
          physics.grounded = false;
        } else {
          const nearVeh = vehicles.findNearestVehicle(playerState.position);
          const nearZip = mobility.findNearestZipline(ctx, playerState.position);
          if (nearVeh && (!nearZip || nearVeh.distance <= nearZip.distance)) {
            vehicles.enterVehicle(ctx, playerState, nearVeh.vehicle.id);
            mobility.resetState();
            physics.resetState();
          } else if (nearZip) {
            mobility.tryAttachZipline(ctx, playerState);
            physics.grounded = false;
          }
        }
      }

      // 2. Step vehicle simulation (both driven & unmanned vehicles)
      vehicles.update(ctx, playerState, dt);

      const drivenVehicle = playerState.inVehicleId
        ? vehicles.getVehicle(playerState.inVehicleId)
        : undefined;

      // 3. Step on-foot mobility, launch pads, zipline, grapple, jetpack, & capsule physics
      if (!drivenVehicle) {
        mobility.checkLaunchPads(ctx, playerState, dt, () => {
          physics.grounded = false;
          physics.isSliding = false;
        });

        if (mobility.zipline.active) {
          const stillOnZip = mobility.updateZiplineRide(ctx, playerState, dt);
          if (!stillOnZip) {
            physics.grounded = false;
          }
        } else {
          mobility.updateGrappleAndJetpack(ctx, playerState, dt, physics.grounded, () => {
            physics.grounded = false;
            physics.isSliding = false;
          });
          physics.update(ctx, playerState, dt, {
            jetpackActive: mobility.jetpackActive,
            grappleActive: mobility.grapple.active,
          });
        }
      } else {
        mobility.syncAnchorVisuals(ctx);
      }

      // 4. Sync character rig transform, animation & glider
      const rig = ctx.services.characters?.getRig(PLAYER_ID);
      if (rig) {
        rig.root.position.set(playerState.position.x, playerState.position.y, playerState.position.z);
        rig.root.rotation.y = (drivenVehicle ? drivenVehicle.yaw : playerState.yaw) + Math.PI;
        rig.setAnimState(
          playerState.animState,
          Math.min(1.5, Math.hypot(playerState.velocity.x, playerState.velocity.z) / 10),
        );
        rig.setGliderVisible(playerState.isGliding);
      }

      // 5. Update Fortnite 3rd-person camera rig
      vehicleIgnoreSet.clear();
      if (drivenVehicle) {
        vehicleIgnoreSet.add(drivenVehicle.id);
      }

      cameraRig.update(ctx, {
        player: playerState,
        dt,
        isSprinting: physics.isSprinting,
        isCrouching: physics.isCrouching,
        isSliding: physics.isSliding,
        isBoosting: mobility.jetpackActive || mobility.grapple.active || mobility.zipline.active,
        inVehicle: Boolean(drivenVehicle),
        vehicleSpeedRatio: drivenVehicle
          ? Math.min(1, Math.abs(drivenVehicle.forwardSpeed) / drivenVehicle.spec.maxSpeed)
          : 0,
        vehicleTurbo: drivenVehicle?.isBoosting ?? false,
        ignoreColliderIds: vehicleIgnoreSet.size > 0 ? vehicleIgnoreSet : undefined,
      });

      // 6. Populate live mobility metadata for HUD/QA consumers
      const speed = Math.hypot(playerState.velocity.x, playerState.velocity.z);
      const nearVeh = !drivenVehicle ? vehicles.findNearestVehicle(playerState.position) : null;
      const nearZip = !drivenVehicle && !mobility.zipline.active
        ? mobility.findNearestZipline(ctx, playerState.position)
        : null;

      playerState.meta = {
        ...playerState.meta,
        stamina: Math.round(physics.stamina),
        jetpackFuel: Math.round(mobility.jetpackFuel),
        isSprinting: physics.isSprinting,
        isCrouching: physics.isCrouching,
        isSliding: physics.isSliding,
        isInWater: physics.isInWater,
        isSwimming: physics.isSwimming,
        isZiplining: mobility.zipline.active,
        isGrappling: mobility.grapple.active,
        shoulderSide: cameraRig.shoulderTarget,
        vehicleKind: drivenVehicle?.kind ?? null,
        vehicleSpeedKmh: drivenVehicle ? Math.round(Math.abs(drivenVehicle.forwardSpeed) * 3.6) : 0,
        vehicleNitro: drivenVehicle ? Math.round(drivenVehicle.nitro) : 0,
        interactPrompt: drivenVehicle
          ? '按 E 下车'
          : mobility.zipline.active
            ? '按 Space 跳离滑索 / E 松手'
            : nearVeh
              ? `按 E 驾驶 ${nearVeh.vehicle.spec.labelZh}`
              : nearZip
                ? '按 E 搭乘高空滑索'
                : null,
      };

      ctx.events.emit('player:moved', {
        position: { ...playerState.position },
        yaw: playerState.yaw,
        pitch: playerState.pitch,
        speed,
      });

      // 7. Weapon firing with crosshair-converged aim direction
      if (
        ctx.input.isPointerLocked() &&
        ctx.input.isMouseDown(0) &&
        !playerState.isBuildingMode &&
        !drivenVehicle &&
        !mobility.zipline.active
      ) {
        const muzzleOrigin: Vec3 = {
          x: playerState.position.x,
          y: playerState.position.y + (physics.isCrouching ? 1.02 : 1.54),
          z: playerState.position.z,
        };
        const aimDir = cameraRig.computeAimDirection(ctx, muzzleOrigin);
        ctx.services.weapons?.fireWeapon(PLAYER_ID, muzzleOrigin, aimDir);
      }
    },

    dispose() {
      for (const off of unsubscribers) {
        off();
      }
      unsubscribers.length = 0;

      if (worldCtx) {
        if (pointerClickHandler && worldCtx.renderer?.domElement?.removeEventListener) {
          worldCtx.renderer.domElement.removeEventListener('click', pointerClickHandler);
        }
        physics.dispose(worldCtx);
        mobility.dispose(worldCtx);
        vehicles.dispose(worldCtx);
        worldCtx = null;
      }
      pointerClickHandler = null;
    },
  };
}
