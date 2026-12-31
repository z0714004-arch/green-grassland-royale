import { describe, expect, it } from 'vitest';
import {
  createVehicleVisual,
  createW05PlayerMobilityModule,
} from '@modules/w05-player-mobility/index';
import { createHeadlessWorldContext, stepModule } from './testHelpers';

describe('W05 M4-M6: Launch Pads, Ziplines, Jetpack, Grapple Hook & Drivable Vehicles', () => {
  it('triggers Launch Pad overlap catapult + auto glider + events', () => {
    const harness = createHeadlessWorldContext();
    harness.ctx.launchPads.push({
      id: 'test-pad-1',
      position: { x: -160, y: 8, z: -110 },
      impulse: { x: 6, y: 26, z: -4 },
      ownerWindow: 'w02',
    });

    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);
    const player = harness.ctx.combatants.get('player-local')!;

    let launched = false;
    let padAudio = false;
    harness.ctx.events.on('launch:triggered', () => {
      launched = true;
    });
    harness.ctx.events.on('audio:play', (p) => {
      if (p.id === 'launch_pad') padAudio = true;
    });

    harness.ctx.services.player!.teleport({ x: -160, y: 8.2, z: -110 });
    stepModule(mod, harness, 5);

    expect(launched).toBe(true);
    expect(padAudio).toBe(true);
    expect(player.isGliding).toBe(true);
    expect(player.velocity.y).toBeGreaterThan(18);
    expect(player.position.y).toBeGreaterThan(9.5);

    mod.dispose?.();
  });

  it('attaches to Zipline on KeyE, renders 3D cable, zips toward endpoint, and detaches on Space', () => {
    const harness = createHeadlessWorldContext();
    harness.ctx.ziplineAnchors.push({
      id: 'test-zip-1',
      start: { x: -150, y: 12, z: -110 },
      end: { x: -100, y: 14, z: -110 },
      ownerWindow: 'w02',
    });

    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);
    const player = harness.ctx.combatants.get('player-local')!;

    // Verify 3D zipline visual exists in scene
    expect(harness.ctx.scene.getObjectByName('w05-zipline-test-zip-1')).toBeTruthy();

    // Move near zipline start and press E
    harness.ctx.services.player!.teleport({ x: -150, y: 10.2, z: -110 });
    harness.input.pressKey('KeyE');
    stepModule(mod, harness, 1);
    harness.input.releaseKey('KeyE');

    expect(player.meta?.['isZiplining']).toBe(true);

    // Ride for 0.5 seconds (30 frames): should advance ~10m along +X!
    stepModule(mod, harness, 30);
    expect(player.position.x).toBeGreaterThan(-141);
    expect(player.meta?.['isZiplining']).toBe(true);

    // Jump off with Space
    harness.input.pressKey('Space');
    stepModule(mod, harness, 2);
    harness.input.releaseKey('Space');
    expect(player.meta?.['isZiplining']).toBe(false);
    expect(player.velocity.y).toBeGreaterThan(7);

    mod.dispose?.();
  });

  it('engages Jetpack on KeyJ with fuel drain/recharge and Grapple Hook swing on weapon:fired', () => {
    const harness = createHeadlessWorldContext();
    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);
    const player = harness.ctx.combatants.get('player-local')!;

    // Jetpack vertical thrust + fuel drain
    harness.ctx.services.player!.teleport({ x: -170, y: 8, z: -110 });
    harness.input.pressKey('KeyJ');
    stepModule(mod, harness, 35);
    harness.input.releaseKey('KeyJ');

    expect(player.position.y).toBeGreaterThan(10.5);
    const fuelAfterBoost = Number(player.meta?.['jetpackFuel']);
    expect(fuelAfterBoost).toBeLessThan(95);

    // Wait for recharge
    stepModule(mod, harness, 90);
    expect(Number(player.meta?.['jetpackFuel'])).toBeGreaterThan(fuelAfterBoost);

    // Grapple Hook swing toward a target tower wall
    harness.ctx.collisions.register({
      id: 'grapple-tower',
      tag: 'building_static',
      aabb: {
        minX: -172,
        maxX: -168,
        minY: 8,
        maxY: 22,
        minZ: -135,
        maxZ: -130,
      },
      ownerWindow: 'w02',
    });

    harness.ctx.services.player!.teleport({ x: -170, y: 8, z: -112 });
    harness.ctx.events.emit('weapon:fired', {
      shooterId: 'player-local',
      weaponId: 'grapple_launcher',
      origin: { x: -170, y: 9.5, z: -112 },
      direction: { x: 0, y: 0.35, z: -1 },
    });

    stepModule(mod, harness, 20);
    expect(player.position.z).toBeLessThan(-117);
    expect(player.position.y).toBeGreaterThan(10.5);

    mod.dispose?.();
  });

  it('builds detailed procedural 3D Sheep Buggy & Wolf Steam Car rigs and supports full driving lifecycle + sandbox spawn', () => {
    const buggyRig = createVehicleVisual('sheep_buggy');
    const wolfRig = createVehicleVisual('wolf_steam_car');
    expect(buggyRig.wheelMeshes.length).toBe(4);
    expect(buggyRig.frontWheelPivots.length).toBe(2);
    expect(buggyRig.boostFlames.length).toBe(2);
    expect(wolfRig.wheelMeshes.length).toBe(4);
    expect(wolfRig.frontWheelPivots.length).toBe(2);
    expect(wolfRig.boostFlames.length).toBe(2);
    buggyRig.dispose();
    wolfRig.dispose();

    const harness = createHeadlessWorldContext();
    const mod = createW05PlayerMobilityModule();
    mod.init(harness.ctx);
    const player = harness.ctx.combatants.get('player-local')!;

    // Spawn a Sheep Buggy right next to player
    const vehId = harness.ctx.services.player!.spawnVehicle('sheep_buggy', {
      x: -170,
      y: 8,
      z: -102,
    });
    expect(harness.ctx.collisions.get(vehId)?.tag).toBe('vehicle');

    let enteredId = '';
    let exitedId = '';
    harness.ctx.events.on('vehicle:entered', (e) => {
      enteredId = e.vehicleId;
    });
    harness.ctx.events.on('vehicle:exited', (e) => {
      exitedId = e.vehicleId;
    });

    // Enter vehicle with KeyE
    harness.ctx.services.player!.teleport({ x: -170, y: 8, z: -100 });
    harness.input.pressKey('KeyE');
    stepModule(mod, harness, 1);
    harness.input.releaseKey('KeyE');

    expect(player.inVehicleId).toBe(vehId);
    expect(enteredId).toBe(vehId);

    // Accelerate with W + Turbo Shift + Steer A
    const startZ = player.position.z;
    const startX = player.position.x;
    harness.input.pressKey('KeyW');
    harness.input.pressKey('ShiftLeft');
    harness.input.pressKey('KeyA');
    stepModule(mod, harness, 45);
    harness.input.releaseKey('KeyW');
    harness.input.releaseKey('ShiftLeft');
    harness.input.releaseKey('KeyA');

    const movedDist = Math.hypot(player.position.x - startX, player.position.z - startZ);
    expect(movedDist).toBeGreaterThan(8);
    expect(Number(player.meta?.['vehicleSpeedKmh'])).toBeGreaterThan(40);
    expect(Number(player.meta?.['vehicleNitro'])).toBeLessThan(100);

    // Exit vehicle with KeyE
    harness.input.pressKey('KeyE');
    stepModule(mod, harness, 1);
    harness.input.releaseKey('KeyE');

    expect(player.inVehicleId).toBeNull();
    expect(exitedId).toBe(vehId);

    // Test sandbox:command spawn_vehicle + external impulse
    const toasts: string[] = [];
    harness.ctx.events.on('hud:toast', (t) => toasts.push(t.text));
    const beforeVehicles = harness.ctx.collisions.getAll().filter((c) => c.tag === 'vehicle').length;
    harness.ctx.events.emit('sandbox:command', {
      type: 'spawn_vehicle',
      kind: 'wolf_steam_car',
    });
    const afterVehicles = harness.ctx.collisions.getAll().filter((c) => c.tag === 'vehicle').length;
    expect(afterVehicles).toBe(beforeVehicles + 1);
    expect(toasts.some((t) => t.includes('灰太狼蒸汽飞车'))).toBe(true);

    // External impulse launches player
    harness.ctx.services.player!.applyExternalImpulse({ x: 4, y: 12, z: -3 });
    expect(player.velocity.y).toBeGreaterThanOrEqual(12);

    // Character switching updates faction & emits player:characterChanged
    let switchedTo = '';
    harness.ctx.events.on('player:characterChanged', (e) => {
      switchedTo = e.characterId;
    });
    harness.ctx.services.player!.setCharacter('huitailang');
    expect(switchedTo).toBe('huitailang');
    expect(player.faction).toBe('wolf');

    // Vehicle destruction ejects driver safely & emits combat:explosion
    const doomVehId = harness.ctx.services.player!.spawnVehicle('wolf_steam_car', {
      x: -170,
      y: 8,
      z: -115,
    });
    harness.ctx.services.player!.teleport({ x: -170, y: 8, z: -114 });
    harness.input.pressKey('KeyE');
    stepModule(mod, harness, 1);
    harness.input.releaseKey('KeyE');
    expect(player.inVehicleId).toBe(doomVehId);

    let exploded = false;
    harness.ctx.events.on('combat:explosion', (e) => {
      if (e.sourceId === doomVehId) exploded = true;
    });
    harness.ctx.collisions.damageCollider(doomVehId, 9999);
    stepModule(mod, harness, 2);
    expect(exploded).toBe(true);
    expect(player.inVehicleId).toBeNull();

    mod.dispose?.();
    // All vehicle colliders unregistered cleanly on dispose
    expect(harness.ctx.collisions.getAll().filter((c) => c.tag === 'vehicle').length).toBe(0);
  });
});
