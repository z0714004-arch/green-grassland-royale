import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  POI_BY_ID,
  POI_ZONES,
  WATER_LEVEL,
  riverCenterZAtX,
  sampleTerrainHeight,
  type IInputManager,
  type IWorldContext,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';
import {
  BRIDGE_SPECS,
  createW01WorldTerrainModule,
  sampleRoadProximity,
} from '@modules/w01-world-terrain/index';

function createHeadlessContext(): IWorldContext {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7cc8ff);
  scene.fog = new THREE.FogExp2(0x9ad8ff, 0.0014);

  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1400);
  camera.position.set(-155, 20, -90);

  const noopInput: IInputManager = {
    isDown: () => false,
    wasPressed: () => false,
    isMouseDown: () => false,
    wasMousePressed: () => false,
    getMouseDelta: () => ({ x: 0, y: 0 }),
    getWheelDelta: () => 0,
    isPointerLocked: () => false,
    requestPointerLock: () => undefined,
    endFrame: () => undefined,
  };

  return {
    scene,
    camera,
    renderer: {} as THREE.WebGLRenderer,
    hudRoot: document.createElement('div'),
    events: new EventBus(),
    collisions: new CollisionRegistry(),
    input: noopInput,
    services: {},
    combatants: new Map(),
    lootAnchors: [],
    ziplineAnchors: [],
    launchPads: [],
    sandboxSettings: {
      infiniteMaterials: false,
      infiniteAmmo: false,
      godMode: false,
      gravityScale: 1.0,
      timeOfDayHours: 10.5,
      botAutoRespawn: true,
    },
    elapsedTime: 0,
  };
}

describe('W01 — World Terrain, River Bridges, Foliage & Atmosphere', () => {
  it('builds 224x224 seamless chunked terrain strictly matching sampleTerrainHeight(x, z)', () => {
    const ctx = createHeadlessContext();
    const mod = createW01WorldTerrainModule();
    mod.init(ctx);

    const diag = mod.getDiagnostics();
    expect(diag.terrain).not.toBeNull();
    expect(diag.terrain!.totalResolution).toBeGreaterThanOrEqual(220);
    expect(diag.terrain!.chunks.length).toBe(4);

    // Verify sampled vertices across all 4 chunks match frozen sampleTerrainHeight within 1e-4
    let checkedVerts = 0;
    for (const chunk of diag.terrain!.chunks) {
      const pos = chunk.geometry.getAttribute('position') as THREE.BufferAttribute;
      const norm = chunk.geometry.getAttribute('normal') as THREE.BufferAttribute;
      const step = Math.max(1, Math.floor(pos.count / 120));
      for (let i = 0; i < pos.count; i += step) {
        const wx = pos.getX(i) + chunk.position.x;
        const wz = pos.getZ(i) + chunk.position.z;
        const wy = pos.getY(i);
        const expectedY = sampleTerrainHeight(wx, wz);
        expect(Math.abs(wy - expectedY)).toBeLessThan(1e-4);

        const nLen = Math.hypot(norm.getX(i), norm.getY(i), norm.getZ(i));
        expect(nLen).toBeCloseTo(1, 3);
        checkedVerts++;
      }
    }
    expect(checkedVerts).toBeGreaterThan(400);

    // ITerrainService.getHeight matches contract
    expect(ctx.services.terrain?.getHeight(-170, -110)).toBeCloseTo(
      POI_BY_ID.goat_village.targetElevation,
      5,
    );
    expect(ctx.services.terrain?.getHeight(210, 165)).toBeCloseTo(
      POI_BY_ID.wolf_castle.targetElevation,
      5,
    );

    mod.dispose?.();
  });

  it('connects POIs via road network and spans Qingqing River with 3 walkable collider bridges', () => {
    const ctx = createHeadlessContext();
    const mod = createW01WorldTerrainModule();
    mod.init(ctx);

    const diag = mod.getDiagnostics();
    expect(diag.roadsAndBridges).not.toBeNull();
    expect(diag.roadsAndBridges!.bridges.length).toBe(3);
    expect(BRIDGE_SPECS.length).toBe(3);

    // Road proximity near main corridor & far off-road
    const onMainRoad = sampleRoadProximity(-55, -55);
    expect(onMainRoad.blend).toBeGreaterThan(0.95);
    const farOffRoad = sampleRoadProximity(-450, -450);
    expect(farOffRoad.blend).toBe(0);

    // Verify each bridge spans Qingqing River above water & responds to raycast + AABB queries
    for (const bridge of diag.roadsAndBridges!.bridges) {
      const riverZ = riverCenterZAtX(bridge.center.x);
      expect(Math.abs(bridge.center.z - riverZ)).toBeLessThan(1.0);
      expect(bridge.deckYAtCenter).toBeGreaterThan(WATER_LEVEL + 1.5);
      expect(bridge.colliderIds.length).toBeGreaterThanOrEqual(8);

      // Raycast straight down onto the bridge center deck
      const hit = ctx.collisions.raycast(
        { x: bridge.center.x, y: bridge.deckYAtCenter + 10, z: bridge.center.z },
        { x: 0, y: -1, z: 0 },
        25,
      );
      expect(hit, `Bridge ${bridge.spec.id} should be hit by downward raycast`).not.toBeNull();
      expect(hit?.collider.tag).toBe('building_static');
      expect(hit?.collider.ownerWindow).toBe('w01');
      expect(hit?.point.y).toBeGreaterThan(WATER_LEVEL);

      // AABB query around bridge deck finds bridge colliders
      const overlaps = ctx.collisions.queryAABB({
        minX: bridge.center.x - 2,
        maxX: bridge.center.x + 2,
        minY: bridge.deckYAtCenter - 2,
        maxY: bridge.deckYAtCenter + 1,
        minZ: bridge.center.z - 2,
        maxZ: bridge.center.z + 2,
      });
      expect(overlaps.some((c) => c.userData?.bridgeId === bridge.spec.id)).toBe(true);
    }

    mod.dispose?.();
  });

  it('places 350+ trees, 200+ boulders, and 1500+ meadow details with ZERO intrusion into any POI flatRadius', () => {
    const ctx = createHeadlessContext();
    const mod = createW01WorldTerrainModule();
    mod.init(ctx);

    const foliage = mod.getDiagnostics().foliage!;
    expect(foliage.treePlacements.length).toBeGreaterThanOrEqual(350);
    expect(foliage.boulderPlacements.length).toBeGreaterThanOrEqual(200);
    expect(
      foliage.grassCount + foliage.flowerCount + foliage.bushCount + foliage.fenceCount,
    ).toBeGreaterThanOrEqual(1500);
    expect(foliage.signpostCount).toBeGreaterThanOrEqual(4);

    // Zero trees or boulders inside ANY POI flatRadius (especially Goat Village & Wolf Castle)
    const allProps = [...foliage.treePlacements, ...foliage.boulderPlacements];
    for (const prop of allProps) {
      for (const poi of POI_ZONES) {
        const dist = Math.hypot(prop.x - poi.center.x, prop.z - poi.center.z);
        expect(
          dist,
          `Prop ${prop.id} intruded into ${poi.id} flatRadius (${dist.toFixed(1)} <= ${poi.flatRadius})`,
        ).toBeGreaterThan(poi.flatRadius);
      }
      // Also verify collider registration
      const col = ctx.collisions.get(prop.id);
      expect(col).toBeDefined();
      expect(col?.tag).toBe('destructible_prop');
      expect(col?.destructible).toBe(true);
      expect(col?.ownerWindow).toBe('w01');
      expect(col?.material).toBe(prop.kind === 'tree' ? 'wood' : 'stone');
    }

    mod.dispose?.();
  });

  it('handles destructible prop wobble on hit, collapse on destroy, and explosion splash damage', () => {
    const ctx = createHeadlessContext();
    const mod = createW01WorldTerrainModule();
    mod.init(ctx);

    const foliage = mod.getDiagnostics().foliage!;
    const tree = foliage.treePlacements[0]!;
    const boulder = foliage.boulderPlacements[0]!;

    // 1. Partial damage via EventBus triggers hit wobble without destroying
    const treeEntryBefore = ctx.collisions.get(tree.id)!;
    const initialHp = treeEntryBefore.hp!;
    ctx.events.emit('combat:damage', {
      sourceId: 'player-local',
      targetId: tree.id,
      amount: 35,
      weaponId: 'harvest_pan',
      isHeadshot: false,
      hitPoint: { x: tree.x + 1, y: tree.y + 1, z: tree.z },
    });
    const treeRt = foliage.getPropRuntime(tree.id)!;
    expect(ctx.collisions.get(tree.id)?.hp).toBe(initialHp - 35);
    expect(treeRt.wobbleTimer).toBeGreaterThan(0);
    expect(treeRt.destroyed).toBe(false);

    // 2. Direct collision damage (simulating W06/W07 harvesting) destroys boulder & animates collapse
    const boulderHp = ctx.collisions.get(boulder.id)!.hp!;
    const dmgRes = ctx.collisions.damageCollider(boulder.id, boulderHp + 50);
    expect(dmgRes.destroyed).toBe(true);
    expect(ctx.collisions.get(boulder.id)).toBeUndefined();

    // Advance update frames to complete collapse animation
    for (let step = 0; step < 30; step++) {
      ctx.elapsedTime += 0.05;
      mod.update(ctx, 0.05);
    }
    const boulderRt = foliage.getPropRuntime(boulder.id)!;
    expect(boulderRt.destroyed).toBe(true);

    // 3. Explosion near another tree destroys it cleanly
    const tree2 = foliage.treePlacements[1]!;
    ctx.events.emit('combat:explosion', {
      sourceId: 'player-local',
      center: { x: tree2.x + 0.5, y: tree2.y + 1, z: tree2.z },
      radius: 8,
      damage: 120,
      buildingDamage: 400,
    });
    expect(ctx.collisions.get(tree2.id)).toBeUndefined();
    for (let step = 0; step < 30; step++) {
      ctx.elapsedTime += 0.05;
      mod.update(ctx, 0.05);
    }
    expect(foliage.getPropRuntime(tree2.id)?.destroyed).toBe(true);

    mod.dispose?.();
  });

  it('updates sky dome, clouds, player-following shadow frustum & lighting across 0..24h time of day', () => {
    const ctx = createHeadlessContext();
    const mod = createW01WorldTerrainModule();
    mod.init(ctx);

    const sky = mod.getDiagnostics().sky!;
    expect(sky.cloudCount).toBeGreaterThanOrEqual(35);

    // Noon vs Midnight lighting contrast
    ctx.services.terrain!.setTimeOfDay(12.0);
    const noonIntensity = sky.sunLight.intensity;
    const noonHemi = sky.hemiLight.intensity;

    ctx.services.terrain!.setTimeOfDay(0.0);
    const midnightIntensity = sky.sunLight.intensity;
    const midnightHemi = sky.hemiLight.intensity;

    expect(noonIntensity).toBeGreaterThan(midnightIntensity + 0.5);
    expect(noonHemi).toBeGreaterThan(midnightHemi + 0.2);

    // Sunset golden hour & wrap-around hours (-2 => 22, 26 => 2)
    ctx.services.terrain!.setTimeOfDay(18.2);
    expect(sky.getTimeOfDay()).toBeCloseTo(18.2, 3);
    ctx.services.terrain!.setTimeOfDay(26.5);
    expect(sky.getTimeOfDay()).toBeCloseTo(2.5, 3);

    // Sandbox command sync
    ctx.events.emit('sandbox:command', {
      type: 'update_settings',
      patch: { timeOfDayHours: 15.0 },
    });
    expect(sky.getTimeOfDay()).toBeCloseTo(15.0, 3);

    // Player-following shadow frustum tracks player-local position
    ctx.combatants.set('player-local', {
      id: 'player-local',
      name: 'Weslie',
      isPlayer: true,
      characterId: 'xiyangyang',
      faction: 'sheep',
      alive: true,
      hp: 100,
      maxHp: 100,
      shield: 50,
      maxShield: 100,
      position: { x: 180, y: 22, z: 140 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0,
      pitch: 0,
      animState: 'idle',
      activeSlot: 0,
      activeWeaponId: 'grassland_ar',
      isAiming: false,
      isGliding: false,
      isBuildingMode: false,
      inVehicleId: null,
      materials: { wood: 100, stone: 100, metal: 50 },
      kills: 0,
    });
    mod.update(ctx, 0.016);
    expect(Math.abs(sky.sunLight.target.position.x - 180)).toBeLessThan(3);
    expect(Math.abs(sky.sunLight.target.position.z - 140)).toBeLessThan(3);

    mod.dispose?.();
  });

  it('registers tactical ziplines & bouncy mushrooms outside POIs, stays under 35 draw calls, and disposes cleanly', () => {
    const ctx = createHeadlessContext();
    const mod = createW01WorldTerrainModule();
    mod.init(ctx);

    const w01Ziplines = ctx.ziplineAnchors.filter((z) => z.ownerWindow === 'w01');
    const w01Pads = ctx.launchPads.filter((p) => p.ownerWindow === 'w01');
    expect(w01Ziplines.length).toBeGreaterThanOrEqual(4);
    expect(w01Pads.length).toBeGreaterThanOrEqual(6);

    for (const z of w01Ziplines) {
      for (const poi of POI_ZONES) {
        expect(Math.hypot(z.start.x - poi.center.x, z.start.z - poi.center.z)).toBeGreaterThan(
          poi.flatRadius,
        );
        expect(Math.hypot(z.end.x - poi.center.x, z.end.z - poi.center.z)).toBeGreaterThan(
          poi.flatRadius,
        );
      }
      expect(z.start.y).toBeGreaterThan(sampleTerrainHeight(z.start.x, z.start.z));
      expect(z.end.y).toBeGreaterThan(sampleTerrainHeight(z.end.x, z.end.z));
    }

    for (const pad of w01Pads) {
      expect(pad.impulse.y).toBeGreaterThan(15);
      for (const poi of POI_ZONES) {
        expect(Math.hypot(pad.position.x - poi.center.x, pad.position.z - poi.center.z)).toBeGreaterThan(
          poi.flatRadius,
        );
      }
    }

    // Count total renderable draw calls in W01 scene
    let drawCalls = 0;
    ctx.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        drawCalls++;
      }
    });
    expect(drawCalls).toBeLessThanOrEqual(35);

    // Run update tick to verify zero runtime exceptions
    ctx.elapsedTime = 1.0;
    mod.update(ctx, 0.016);

    // Dispose removes all W01 scene nodes, colliders, ziplines, and launch pads
    mod.dispose?.();
    expect(ctx.scene.children.length).toBe(0);
    expect(ctx.collisions.getAll().filter((c) => c.ownerWindow === 'w01').length).toBe(0);
    expect(ctx.ziplineAnchors.filter((z) => z.ownerWindow === 'w01').length).toBe(0);
    expect(ctx.launchPads.filter((p) => p.ownerWindow === 'w01').length).toBe(0);
  });
});
