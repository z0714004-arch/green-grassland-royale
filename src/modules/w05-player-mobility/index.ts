import * as THREE from 'three';
import {
  GOAT_VILLAGE_SITES,
  sampleTerrainHeight,
  type CharacterId,
  type CombatantState,
  type IGameModule,
  type IPlayerService,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';

const PLAYER_ID = 'player-local';

/**
 * WINDOW 05 — Player Controller, 3rd-Person Camera & High-Freedom Mobility
 * Exclusive write zone: src/modules/w05-player-mobility/**
 */
export function createW05PlayerMobilityModule(): IGameModule {
  let playerState: CombatantState | null = null;
  let yaw = 0;
  let pitch = -0.18;
  let grounded = true;

  return {
    windowId: 'w05',
    name: 'Player Controller & Mobility',
    init(ctx: IWorldContext) {
      const spawn = GOAT_VILLAGE_SITES.centralPlaza;
      const groundY = sampleTerrainHeight(spawn.x, spawn.z);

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
        position: { x: spawn.x, y: groundY, z: spawn.z + 12 },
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
      };
      ctx.combatants.set(PLAYER_ID, playerState);
      ctx.services.characters?.createRig(PLAYER_ID, playerState.characterId);

      const service: IPlayerService = {
        getPlayerId: () => PLAYER_ID,
        teleport(position: Vec3) {
          if (!playerState) return;
          playerState.position = { ...position };
          playerState.velocity = { x: 0, y: 0, z: 0 };
        },
        setCharacter(characterId: CharacterId) {
          if (!playerState) return;
          playerState.characterId = characterId;
          ctx.services.characters?.createRig(PLAYER_ID, characterId);
          ctx.events.emit('player:characterChanged', { characterId });
        },
        spawnVehicle(_kind, _position) {
          // W05 Codex agent will implement full drivable Sheep Buggy & Wolf Steam Car
          return 'vehicle-placeholder';
        },
        applyExternalImpulse(impulse: Vec3) {
          if (!playerState) return;
          playerState.velocity.x += impulse.x;
          playerState.velocity.y += impulse.y;
          playerState.velocity.z += impulse.z;
          grounded = false;
        },
      };
      ctx.services.player = service;

      ctx.renderer.domElement.addEventListener('click', () => {
        if (!ctx.input.isPointerLocked()) {
          ctx.input.requestPointerLock();
        }
      });
    },
    update(ctx: IWorldContext, dt: number) {
      if (!playerState || !playerState.alive) return;

      const delta = ctx.input.getMouseDelta();
      yaw -= delta.x * 0.0024;
      pitch = Math.max(-1.15, Math.min(0.85, pitch - delta.y * 0.0022));

      let moveX = 0;
      let moveZ = 0;
      if (ctx.input.isDown('KeyW')) moveZ -= 1;
      if (ctx.input.isDown('KeyS')) moveZ += 1;
      if (ctx.input.isDown('KeyA')) moveX -= 1;
      if (ctx.input.isDown('KeyD')) moveX += 1;

      const len = Math.hypot(moveX, moveZ);
      const sprinting = ctx.input.isDown('ShiftLeft') || ctx.input.isDown('ShiftRight');
      const speed = sprinting ? 14 : 9.2;
      if (len > 0) {
        moveX /= len;
        moveZ /= len;
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        playerState.velocity.x = (moveX * cos + moveZ * sin) * speed;
        playerState.velocity.z = (-moveX * sin + moveZ * cos) * speed;
      } else {
        playerState.velocity.x *= 0.8;
        playerState.velocity.z *= 0.8;
      }

      if (ctx.input.wasPressed('Space')) {
        if (grounded) {
          playerState.velocity.y = 10.2;
          grounded = false;
          ctx.events.emit('audio:play', { id: 'jump' });
        } else {
          playerState.isGliding = !playerState.isGliding;
          ctx.events.emit('player:gliderToggled', { active: playerState.isGliding });
        }
      }

      const gravity = (playerState.isGliding ? -4.5 : -26) * ctx.sandboxSettings.gravityScale;
      playerState.velocity.y = Math.max(playerState.isGliding ? -4.5 : -45, playerState.velocity.y + gravity * dt);

      playerState.position.x = Math.max(-490, Math.min(490, playerState.position.x + playerState.velocity.x * dt));
      playerState.position.z = Math.max(-490, Math.min(490, playerState.position.z + playerState.velocity.z * dt));
      playerState.position.y += playerState.velocity.y * dt;

      const groundY = sampleTerrainHeight(playerState.position.x, playerState.position.z);
      if (playerState.position.y <= groundY) {
        playerState.position.y = groundY;
        playerState.velocity.y = 0;
        grounded = true;
        playerState.isGliding = false;
      }

      playerState.yaw = yaw;
      playerState.pitch = pitch;
      playerState.animState = !grounded
        ? playerState.isGliding
          ? 'glide'
          : 'jump'
        : len > 0
          ? sprinting
            ? 'sprint'
            : 'run'
          : 'idle';

      const rig = ctx.services.characters?.getRig(PLAYER_ID);
      if (rig) {
        rig.root.position.set(playerState.position.x, playerState.position.y, playerState.position.z);
        rig.root.rotation.y = yaw + Math.PI;
        rig.setAnimState(playerState.animState);
        rig.setGliderVisible(playerState.isGliding);
      }

      // Over-the-shoulder 3rd-person Fortnite camera baseline
      const camDist = 6.2;
      const shoulderOffset = 1.15;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);
      const camX = playerState.position.x + sinY * camDist + cosY * shoulderOffset;
      const camY = playerState.position.y + 2.4 - Math.sin(pitch) * camDist * 0.7;
      const camZ = playerState.position.z + cosY * camDist - sinY * shoulderOffset;

      ctx.camera.position.lerp(new THREE.Vector3(camX, Math.max(groundY + 0.8, camY), camZ), Math.min(1, dt * 16));
      ctx.camera.lookAt(
        playerState.position.x - sinY * 14,
        playerState.position.y + 1.85 + Math.sin(pitch) * 14,
        playerState.position.z - cosY * 14,
      );

      // Left click fires weapon when pointer locked and not building
      if (ctx.input.isPointerLocked() && ctx.input.isMouseDown(0) && !playerState.isBuildingMode) {
        const dir = new THREE.Vector3();
        ctx.camera.getWorldDirection(dir);
        ctx.services.weapons?.fireWeapon(
          PLAYER_ID,
          { x: playerState.position.x, y: playerState.position.y + 1.55, z: playerState.position.z },
          { x: dir.x, y: dir.y, z: dir.z },
        );
      }
    },
  };
}
