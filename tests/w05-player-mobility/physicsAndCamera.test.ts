import { describe, expect, it } from 'vitest';
import {
  WATER_LEVEL,
  riverCenterZAtX,
  sampleTerrainHeight,
} from '@contracts/index';
import {
  FortniteCameraRig,
  createW05PlayerMobilityModule,
} from '@modules/w05-player-mobility/index';
import { createHeadlessWorldContext, stepModule } from './testHelpers';

describe('W05 M1-M3: Capsule Physics, Tactical Movement & Fortnite Camera Rig', () => {
  it('supports standing on player-built floor without falling through and blocks solid walls with smooth sliding', () => {
    const harness = createHeadlessWorldContext();
    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);

    const player = harness.ctx.combatants.get('player-local')!;
    const baseX = -170;
    const baseZ = -110;
    const floorTopY = 14.0;

    // Elevated player-built floor 6m above Goat Village ground (y=8)
    harness.ctx.collisions.register({
      id: 'test-floor-1',
      tag: 'building_player',
      aabb: {
        minX: baseX - 4,
        maxX: baseX + 4,
        minY: floorTopY - 0.3,
        maxY: floorTopY,
        minZ: baseZ - 4,
        maxZ: baseZ + 4,
      },
      material: 'wood',
      ownerWindow: 'w06',
    });

    // Solid wall directly north (-Z) of player
    harness.ctx.collisions.register({
      id: 'test-wall-1',
      tag: 'building_static',
      aabb: {
        minX: baseX - 4,
        maxX: baseX + 4,
        minY: floorTopY,
        maxY: floorTopY + 4,
        minZ: baseZ - 2.6,
        maxZ: baseZ - 2.0,
      },
      ownerWindow: 'w02',
    });

    harness.ctx.services.player!.teleport({ x: baseX, y: floorTopY + 0.5, z: baseZ });
    stepModule(mod, harness, 30);

    // Player settles cleanly on elevated floor (not falling to terrain y=8)
    expect(player.position.y).toBeCloseTo(floorTopY, 2);

    // Push diagonally forward-right against the wall: Z must stay >= -2.0 + capsuleRadius, X slides smoothly!
    player.yaw = 0;
    harness.input.pressKey('KeyW');
    harness.input.pressKey('KeyD');
    stepModule(mod, harness, 35);

    expect(player.position.z).toBeGreaterThanOrEqual(baseZ - 2.0 + 0.38);
    expect(player.position.x).toBeGreaterThan(baseX + 1.0);

    mod.dispose?.();
  });

  it('walks smoothly up player-built ramps and auto steps up curbs <= 0.65m', () => {
    const harness = createHeadlessWorldContext();
    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);
    const player = harness.ctx.combatants.get('player-local')!;

    // Place a 0.5m step platform at x=-170, z=-121..-114 on Goat Village flat plateau (y=8)
    harness.ctx.collisions.register({
      id: 'test-step-curb',
      tag: 'building_static',
      aabb: {
        minX: -173,
        maxX: -167,
        minY: 8,
        maxY: 8.5,
        minZ: -121,
        maxZ: -114,
      },
      ownerWindow: 'w02',
    });

    harness.ctx.services.player!.teleport({ x: -170, y: 8, z: -112.5 });
    player.yaw = 0; // facing -Z
    harness.input.pressKey('KeyW');
    stepModule(mod, harness, 28);

    expect(player.position.z).toBeLessThan(-114.2);
    expect(player.position.y).toBeCloseTo(8.5, 1);

    // Verify a taller 1.2m wall (> 0.65m) does NOT auto step-up when walking normally
    harness.ctx.collisions.register({
      id: 'test-tall-curb',
      tag: 'building_static',
      aabb: {
        minX: -173,
        maxX: -167,
        minY: 8.5,
        maxY: 9.7,
        minZ: -120,
        maxZ: -119,
      },
      ownerWindow: 'w02',
    });
    harness.ctx.services.player!.teleport({ x: -170, y: 8.5, z: -117.5 });
    player.yaw = 0;
    harness.input.pressKey('KeyW');
    stepModule(mod, harness, 30);
    expect(player.position.z).toBeGreaterThanOrEqual(-119 + 0.38);
    expect(player.position.y).toBeCloseTo(8.5, 1);
    harness.input.releaseKey('KeyW');

    // Now test walking smoothly up a ramp ascending toward -Z (rotationQuarter = 2 -> highDirZ = -1)
    harness.ctx.collisions.register({
      id: 'test-ramp-1',
      tag: 'building_player',
      aabb: {
        minX: -172,
        maxX: -168,
        minY: 8.0,
        maxY: 11.6,
        minZ: -130,
        maxZ: -126,
      },
      material: 'wood',
      ownerWindow: 'w06',
      userData: { kind: 'ramp', rotationQuarter: 2 },
    });

    harness.ctx.services.player!.teleport({ x: -170, y: 8.0, z: -125.4 });
    player.yaw = 0;
    harness.input.pressKey('KeyW');
    stepModule(mod, harness, 35);

    expect(player.position.z).toBeLessThan(-127.5);
    expect(player.position.y).toBeGreaterThan(9.5);

    mod.dispose?.();
  });

  it('handles river swimming buoyancy when below WATER_LEVEL', () => {
    const harness = createHeadlessWorldContext();
    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);
    const player = harness.ctx.combatants.get('player-local')!;

    const rx = -130;
    const rz = riverCenterZAtX(rx);
    const riverbedY = sampleTerrainHeight(rx, rz);
    expect(riverbedY).toBeLessThan(WATER_LEVEL - 1.0);

    harness.ctx.services.player!.teleport({ x: rx, y: riverbedY + 0.1, z: rz });
    stepModule(mod, harness, 45);

    expect(player.meta?.['isSwimming']).toBe(true);
    expect(player.position.y).toBeGreaterThan(riverbedY + 0.4);
    expect(player.position.y).toBeLessThanOrEqual(WATER_LEVEL);

    mod.dispose?.();
  });

  it('triggers sprint, crouch/power slide (keeping KeyC free), ledge mantle, and air glider redeploy', () => {
    const harness = createHeadlessWorldContext();
    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);
    const player = harness.ctx.combatants.get('player-local')!;

    // Verify KeyC does NOT crouch or slide (reserved for W06 Ramp)
    harness.ctx.services.player!.teleport({ x: -170, y: 8, z: -100 });
    harness.input.pressKey('KeyC');
    stepModule(mod, harness, 10);
    expect(player.meta?.['isCrouching']).toBe(false);
    expect(player.meta?.['isSliding']).toBe(false);
    harness.input.releaseKey('KeyC');

    // Sprint then trigger tactical power slide with ControlLeft
    player.yaw = 0;
    harness.input.pressKey('KeyW');
    harness.input.pressKey('ShiftLeft');
    stepModule(mod, harness, 25);
    expect(player.animState).toBe('sprint');
    expect(Number(player.meta?.['stamina'])).toBeLessThan(100);

    harness.input.pressKey('ControlLeft');
    stepModule(mod, harness, 5);
    expect(player.animState).toBe('slide');
    expect(player.meta?.['isSliding']).toBe(true);
    harness.input.releaseKey('ControlLeft');
    harness.input.releaseKey('ShiftLeft');
    harness.input.releaseKey('KeyW');

    // Ledge mantle: 1.7m tall block right in front of player
    harness.ctx.collisions.register({
      id: 'test-mantle-ledge',
      tag: 'building_static',
      aabb: {
        minX: -172,
        maxX: -168,
        minY: 8.0,
        maxY: 9.7,
        minZ: -95.0,
        maxZ: -91.0,
      },
      ownerWindow: 'w02',
    });
    harness.ctx.services.player!.teleport({ x: -170, y: 8.0, z: -90.2 });
    player.yaw = 0;
    harness.input.pressKey('KeyW');
    harness.input.pressKey('Space');
    stepModule(mod, harness, 25);
    harness.input.releaseKey('Space');
    harness.input.releaseKey('KeyW');

    expect(player.position.y).toBeCloseTo(9.7, 1);

    // High-freedom Glider Redeploy (> 3.5m above ground)
    const gliderEvents: boolean[] = [];
    harness.ctx.events.on('player:gliderToggled', (e) => gliderEvents.push(e.active));
    harness.ctx.services.player!.teleport({ x: -170, y: 22.0, z: -100 });
    stepModule(mod, harness, 3);
    harness.input.pressKey('Space');
    stepModule(mod, harness, 5);
    harness.input.releaseKey('Space');

    expect(player.isGliding).toBe(true);
    expect(player.animState).toBe('glide');
    expect(gliderEvents).toContain(true);
    expect(player.velocity.y).toBeGreaterThanOrEqual(-4.6);

    mod.dispose?.();
  });

  it('camera rig supports shoulder swap (KeyH), Right-Click ADS zoom (68->44), spring-arm collision, and trauma shake', () => {
    const harness = createHeadlessWorldContext();
    const rig = new FortniteCameraRig();
    const player = {
      id: 'player-local',
      name: 'Test',
      isPlayer: true,
      characterId: 'xiyangyang' as const,
      faction: 'sheep' as const,
      alive: true,
      hp: 100,
      maxHp: 100,
      shield: 0,
      maxShield: 100,
      position: { x: -170, y: 8, z: -110 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      animState: 'idle' as const,
      activeSlot: 0,
      activeWeaponId: 'grassland_ar' as const,
      isAiming: false,
      isGliding: false,
      isBuildingMode: false,
      inVehicleId: null,
      materials: { wood: 0, stone: 0, metal: 0 },
      kills: 0,
    };

    // Baseline unobstructed camera
    for (let i = 0; i < 20; i++) {
      rig.update(harness.ctx, {
        player,
        dt: 1 / 60,
        isSprinting: false,
        isCrouching: false,
        isSliding: false,
        isBoosting: false,
        inVehicle: false,
      });
      harness.input.endFrame();
    }
    const rightShoulderX = harness.ctx.camera.position.x;
    expect(rightShoulderX).toBeGreaterThan(player.position.x + 0.5);
    expect(harness.ctx.camera.fov).toBeCloseTo(68, 0);

    // Shoulder swap KeyH flips to left shoulder
    harness.input.pressKey('KeyH');
    for (let i = 0; i < 35; i++) {
      rig.update(harness.ctx, {
        player,
        dt: 1 / 60,
        isSprinting: false,
        isCrouching: false,
        isSliding: false,
        isBoosting: false,
        inVehicle: false,
      });
      harness.input.endFrame();
    }
    harness.input.releaseKey('KeyH');
    expect(rig.shoulderTarget).toBe(-1);
    expect(harness.ctx.camera.position.x).toBeLessThan(player.position.x - 0.4);

    // Right-click ADS zooms FOV down toward 44 degrees
    harness.input.pressMouse(2);
    for (let i = 0; i < 40; i++) {
      rig.update(harness.ctx, {
        player,
        dt: 1 / 60,
        isSprinting: false,
        isCrouching: false,
        isSliding: false,
        isBoosting: false,
        inVehicle: false,
      });
      harness.input.endFrame();
    }
    expect(player.isAiming).toBe(true);
    expect(harness.ctx.camera.fov).toBeLessThan(47);
    harness.input.releaseMouse(2);

    // Place a solid wall 2.2m behind the player (+Z) -> spring-arm must pull camera in front of wall!
    harness.ctx.collisions.register({
      id: 'cam-blocker-wall',
      tag: 'building_static',
      aabb: {
        minX: -180,
        maxX: -160,
        minY: 6,
        maxY: 16,
        minZ: -107.8,
        maxZ: -107.0,
      },
      ownerWindow: 'w02',
    });

    for (let i = 0; i < 20; i++) {
      rig.update(harness.ctx, {
        player,
        dt: 1 / 60,
        isSprinting: false,
        isCrouching: false,
        isSliding: false,
        isBoosting: false,
        inVehicle: false,
      });
      harness.input.endFrame();
    }
    expect(harness.ctx.camera.position.z).toBeLessThan(-107.8);

    // Trauma shake kicks trauma upward
    rig.addTrauma(0.6);
    expect(rig.trauma).toBeGreaterThanOrEqual(0.6);
    rig.onWeaponFired('radish_rpg');
    expect(rig.trauma).toBeGreaterThan(0.8);

    // Reticle convergence: place a wall 20m directly in front of player (-Z) and check aim ray converges onto it
    harness.ctx.collisions.unregister('cam-blocker-wall');
    harness.ctx.collisions.register({
      id: 'aim-target-wall',
      tag: 'building_static',
      aabb: {
        minX: -180,
        maxX: -160,
        minY: 6,
        maxY: 16,
        minZ: -132,
        maxZ: -130,
      },
      ownerWindow: 'w02',
    });
    for (let i = 0; i < 15; i++) {
      rig.update(harness.ctx, {
        player,
        dt: 1 / 60,
        isSprinting: false,
        isCrouching: false,
        isSliding: false,
        isBoosting: false,
        inVehicle: false,
      });
      harness.input.endFrame();
    }
    const muzzle = { x: player.position.x, y: player.position.y + 1.5, z: player.position.z };
    const aimDir = rig.computeAimDirection(harness.ctx, muzzle);
    const aimHit = harness.ctx.collisions.raycast(muzzle, aimDir, 40);
    expect(aimHit?.collider.id).toBe('aim-target-wall');
  });
});
