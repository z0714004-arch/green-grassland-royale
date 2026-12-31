import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  POI_BY_ID,
  WOLF_CASTLE_SITES,
  type IWorldContext,
  type POIId,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';
import { createW03WolfCastleModule } from '@modules/w03-wolf-castle/index';

const W03_OWNED_POIS: readonly POIId[] = [
  'wolf_castle',
  'windmill_farm',
  'river_market',
  'mushroom_camp',
  'wolf_outpost',
  'cliff_observatory',
];

function createMockWorldContext(): IWorldContext {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1400);
  const hudRoot = document.createElement('div');
  return {
    scene,
    camera,
    renderer: {} as THREE.WebGLRenderer,
    hudRoot,
    events: new EventBus(),
    collisions: new CollisionRegistry(),
    input: {
      isDown: () => false,
      wasPressed: () => false,
      isMouseDown: () => false,
      wasMousePressed: () => false,
      getMouseDelta: () => ({ x: 0, y: 0 }),
      getWheelDelta: () => 0,
      isPointerLocked: () => false,
      requestPointerLock: () => undefined,
      endFrame: () => undefined,
    },
    services: {},
    combatants: new Map(),
    lootAnchors: [],
    ziplineAnchors: [],
    launchPads: [],
    sandboxSettings: {
      infiniteMaterials: false,
      infiniteAmmo: false,
      godMode: false,
      gravityScale: 1,
      timeOfDayHours: 10.5,
      botAutoRespawn: true,
    },
    elapsedTime: 0,
  };
}

function isInsideAnyOwnedPoi(minX: number, maxX: number, minZ: number, maxZ: number): boolean {
  return W03_OWNED_POIS.some((poiId) => {
    const rb = POI_BY_ID[poiId].reservedBounds;
    return minX >= rb.minX && maxX <= rb.maxX && minZ >= rb.minZ && maxZ <= rb.maxZ;
  });
}

describe('W03 — Wolf Castle & 5 Wild Grassland Landmarks', () => {
  it('initializes all 6 owned POIs into the scene and cleans up completely on dispose()', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();

    expect(mod.windowId).toBe('w03');
    mod.init(ctx);

    const root = ctx.scene.getObjectByName('w03-wolf-castle-root');
    expect(root).toBeDefined();

    for (const poiId of W03_OWNED_POIS) {
      const poiGroup = ctx.scene.getObjectByName(`w03-poi-${poiId}`);
      expect(poiGroup, `Missing POI group for ${poiId}`).toBeDefined();
      expect(poiGroup!.children.length, `Empty POI group for ${poiId}`).toBeGreaterThan(5);
    }

    const collidersBefore = ctx.collisions.getAll().filter((c) => c.ownerWindow === 'w03');
    expect(collidersBefore.length).toBeGreaterThan(80);

    mod.dispose?.();
    expect(ctx.scene.getObjectByName('w03-wolf-castle-root')).toBeUndefined();
    expect(ctx.collisions.getAll().filter((c) => c.ownerWindow === 'w03').length).toBe(0);
  });

  it('keeps 100% of 3D mesh geometry for all 6 POIs strictly inside their frozen reservedBounds', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);
    ctx.scene.updateMatrixWorld(true);

    for (const poiId of W03_OWNED_POIS) {
      const poiGroup = ctx.scene.getObjectByName(`w03-poi-${poiId}`);
      expect(poiGroup).toBeDefined();
      const box = new THREE.Box3().setFromObject(poiGroup!);
      const rb = POI_BY_ID[poiId].reservedBounds;

      expect(box.min.x, `${poiId} minX out of bounds (${box.min.x} < ${rb.minX})`).toBeGreaterThanOrEqual(rb.minX);
      expect(box.max.x, `${poiId} maxX out of bounds (${box.max.x} > ${rb.maxX})`).toBeLessThanOrEqual(rb.maxX);
      expect(box.min.z, `${poiId} minZ out of bounds (${box.min.z} < ${rb.minZ})`).toBeGreaterThanOrEqual(rb.minZ);
      expect(box.max.z, `${poiId} maxZ out of bounds (${box.max.z} > ${rb.maxZ})`).toBeLessThanOrEqual(rb.maxZ);
    }

    mod.dispose?.();
  });

  it('keeps 100% of registered colliders strictly inside W03 owned reservedBounds', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);

    const w03Colliders = ctx.collisions.getAll().filter((c) => c.ownerWindow === 'w03');
    expect(w03Colliders.length).toBeGreaterThan(80);

    for (const c of w03Colliders) {
      expect(
        isInsideAnyOwnedPoi(c.aabb.minX, c.aabb.maxX, c.aabb.minZ, c.aabb.maxZ),
        `Collider ${c.id} AABB [${c.aabb.minX},${c.aabb.maxX}] x [${c.aabb.minZ},${c.aabb.maxZ}] escaped W03 reservedBounds`,
      ).toBe(true);
    }

    mod.dispose?.();
  });

  it('verifies Wolf Castle drawbridge collider, enterable Main Keep doorway, rooftop y=40 height, and secret tunnel coordinates', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);

    // 1. Drawbridge walkable deck at WOLF_CASTLE_SITES.drawbridge (162, 22, 146)
    const db = WOLF_CASTLE_SITES.drawbridge;
    const dbHit = ctx.collisions.raycast({ x: db.x, y: db.y + 4, z: db.z }, { x: 0, y: -1, z: 0 }, 10);
    expect(dbHit).not.toBeNull();
    expect(dbHit!.collider.id).toBe('w03-castle-drawbridge-deck');
    expect(dbHit!.point.y).toBeCloseTo(db.y + 0.47, 1);

    // 2. Main Keep West grand entrance (x=201, z=168) is unobstructed at walking height (y=24)
    const keep = WOLF_CASTLE_SITES.mainKeep;
    const doorRay = ctx.collisions.raycast(
      { x: 196, y: keep.y + 2.0, z: keep.z },
      { x: 1, y: 0, z: 0 },
      12,
    );
    expect(doorRay).toBeNull();

    // 3. Main Keep Rooftop Cannon deck sits at WOLF_CASTLE_SITES.rooftopCannon.y (y = 40)
    const rc = WOLF_CASTLE_SITES.rooftopCannon;
    const roofHit = ctx.collisions.raycast({ x: rc.x + 6, y: rc.y + 5, z: rc.z }, { x: 0, y: -1, z: 0 }, 10);
    expect(roofHit).not.toBeNull();
    expect(roofHit!.point.y).toBeCloseTo(rc.y, 1);

    // 4. Secret Escape Tunnel archway & chest at WOLF_CASTLE_SITES.secretTunnelExit (146, 9, 202)
    const exit = WOLF_CASTLE_SITES.secretTunnelExit;
    const tunnelChest = ctx.lootAnchors.find((l) => l.id === 'w03-secret-tunnel-chest');
    expect(tunnelChest).toBeDefined();
    expect(tunnelChest!.position.x).toBeCloseTo(exit.x, 1);
    expect(tunnelChest!.position.z).toBeCloseTo(exit.z, 1);

    const archHit = ctx.collisions.raycast({ x: exit.x, y: exit.y + 10, z: exit.z }, { x: 0, y: -1, z: 0 }, 15);
    expect(archHit).not.toBeNull();
    expect(archHit!.collider.id).toBe('w03-secret-tunnel-arch-top');

    mod.dispose?.();
  });

  it('registers 35+ loot anchors across all 6 POIs, including vehicle pads, ziplines, and launch pads', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);

    const w03Loot = ctx.lootAnchors.filter((l) => l.ownerWindow === 'w03');
    expect(w03Loot.length).toBeGreaterThanOrEqual(35);

    // Every owned POI must have multiple loot anchors strictly inside its reservedBounds
    for (const poiId of W03_OWNED_POIS) {
      const poiLoot = w03Loot.filter((l) => l.poiId === poiId);
      expect(poiLoot.length, `POI ${poiId} needs loot anchors`).toBeGreaterThanOrEqual(4);
      const rb = POI_BY_ID[poiId].reservedBounds;
      for (const anchor of poiLoot) {
        expect(anchor.position.x).toBeGreaterThanOrEqual(rb.minX);
        expect(anchor.position.x).toBeLessThanOrEqual(rb.maxX);
        expect(anchor.position.z).toBeGreaterThanOrEqual(rb.minZ);
        expect(anchor.position.z).toBeLessThanOrEqual(rb.maxZ);
      }
    }

    // Vehicle pads at Wolf Castle, Windmill Farm, and Wolf Outpost
    const vehiclePads = w03Loot.filter((l) => l.tier === 'vehicle');
    expect(vehiclePads.length).toBeGreaterThanOrEqual(3);
    expect(vehiclePads.map((v) => v.poiId)).toEqual(
      expect.arrayContaining(['wolf_castle', 'windmill_farm', 'wolf_outpost']),
    );

    // Tactical ziplines
    const ziplines = ctx.ziplineAnchors.filter((z) => z.ownerWindow === 'w03');
    expect(ziplines.length).toBeGreaterThanOrEqual(3);
    for (const z of ziplines) {
      expect(z.start.y).toBeGreaterThan(z.end.y);
    }

    // Launch pads (Wolf Castle roof, Windmill Farm, Cliff Observatory, Mushroom Camp bounce pads)
    const pads = ctx.launchPads.filter((p) => p.ownerWindow === 'w03');
    expect(pads.length).toBeGreaterThanOrEqual(5);
    for (const pad of pads) {
      expect(pad.impulse.y).toBeGreaterThan(10);
      expect(
        isInsideAnyOwnedPoi(pad.position.x, pad.position.x, pad.position.z, pad.position.z),
        `Launch pad ${pad.id} outside owned POI bounds`,
      ).toBe(true);
    }

    mod.dispose?.();
  });

  it('animates windmill blades, radar mast, telescope dome, rowboat, and hides destroyed destructible props', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);

    const blades = ctx.scene.getObjectByName('w03-windmill-blades-pivot');
    const radar = ctx.scene.getObjectByName('w03-outpost-radar-pivot');
    const dome = ctx.scene.getObjectByName('w03-obs-telescope-dome');
    const boat = ctx.scene.getObjectByName('w03-market-rowboat');

    expect(blades).toBeDefined();
    expect(radar).toBeDefined();
    expect(dome).toBeDefined();
    expect(boat).toBeDefined();

    const bladesRot0 = blades!.rotation.z;
    const radarRot0 = radar!.rotation.y;
    const domeRot0 = dome!.rotation.y;
    const boatY0 = boat!.position.y;

    for (let i = 0; i < 30; i++) {
      mod.update(ctx, 1 / 60);
    }

    expect(blades!.rotation.z).not.toBeCloseTo(bladesRot0, 3);
    expect(radar!.rotation.y).not.toBeCloseTo(radarRot0, 3);
    expect(dome!.rotation.y).not.toBeCloseTo(domeRot0, 3);
    expect(boat!.position.y).not.toBeCloseTo(boatY0, 3);

    // Destroy a destructible prop collider and confirm its 3D mesh becomes hidden on update()
    const targetCollider = ctx.collisions.get('w03-castle-crate-1');
    expect(targetCollider).toBeDefined();
    expect(targetCollider!.destructible).toBe(true);
    const crateMesh = ctx.scene.getObjectByName('w03-castle-crate-1');
    expect(crateMesh).toBeDefined();
    expect(crateMesh!.visible).toBe(true);

    const dmg = ctx.collisions.damageCollider('w03-castle-crate-1', 500);
    expect(dmg.destroyed).toBe(true);
    mod.update(ctx, 0.15);
    expect(crateMesh!.visible).toBe(false);

    mod.dispose?.();
  });

  it('uses InstancedMesh batching for repeated geometry to maintain draw-call efficiency', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);

    let instancedCount = 0;
    const root = ctx.scene.getObjectByName('w03-wolf-castle-root')!;
    root.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        instancedCount++;
      }
    });
    expect(instancedCount).toBeGreaterThanOrEqual(6);

    mod.dispose?.();
  });

  it('guarantees enterable doorways and walkable elevated decks across all secondary POIs', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);

    // 1. Wolf Lab Wing West doorway (x=229, z=142) is enterable
    const lab = WOLF_CASTLE_SITES.wolfLabWing;
    expect(
      ctx.collisions.raycast({ x: lab.x - 12, y: lab.y + 1.8, z: lab.z }, { x: 1, y: 0, z: 0 }, 8),
    ).toBeNull();

    // 2. Windmill Farm Red Barn South doorway (-210, 12, 175.5) is enterable
    expect(
      ctx.collisions.raycast({ x: -210, y: 13.8, z: 180 }, { x: 0, y: 0, z: -1 }, 10),
    ).toBeNull();

    // 3. River Market Arched Bridge is solid & walkable right above the river center (x=28, z=2.5)
    const bridgeHit = ctx.collisions.raycast({ x: 28, y: 10, z: 2.5 }, { x: 0, y: -1, z: 0 }, 12);
    expect(bridgeHit).not.toBeNull();
    expect(bridgeHit!.collider.id).toContain('w03-market-bridge-deck');
    expect(bridgeHit!.point.y).toBeGreaterThan(4.0);

    // 4. Mushroom Camp tallest North Purple Mushroom deck (186, y~20.2, -207) is solid & walkable
    const mushHit = ctx.collisions.raycast({ x: 186, y: 26, z: -207 }, { x: 0, y: -1, z: 0 }, 12);
    expect(mushHit).not.toBeNull();
    expect(mushHit!.collider.id).toBe('w03-mush-deck-north');
    expect(mushHit!.point.y).toBeGreaterThan(19.5);

    // 5. Wolf Outpost Fortified Bunker North doorway (x=50, z=258) is enterable
    expect(
      ctx.collisions.raycast({ x: 50, y: 15.8, z: 254 }, { x: 0, y: 0, z: 1 }, 6),
    ).toBeNull();

    // 6. Cliff Observatory Cantilevered Glass Skywalk (x=-30, z=-265, y=30) is solid & walkable
    const skywalkHit = ctx.collisions.raycast({ x: -30, y: 34, z: -265 }, { x: 0, y: -1, z: 0 }, 8);
    expect(skywalkHit).not.toBeNull();
    expect(skywalkHit!.collider.id).toBe('w03-obs-skywalk-glass');
    expect(skywalkHit!.point.y).toBeCloseTo(30.15, 1);

    mod.dispose?.();
  });

  it('registers abundant destructible props and remains numerically stable under extreme dt values', () => {
    const ctx = createMockWorldContext();
    const mod = createW03WolfCastleModule();
    mod.init(ctx);

    const destructibles = ctx.collisions
      .getAll()
      .filter((c) => c.ownerWindow === 'w03' && c.destructible === true);
    expect(destructibles.length).toBeGreaterThanOrEqual(35);
    for (const d of destructibles) {
      expect(d.hp).toBeGreaterThan(0);
      expect(d.material).toBeDefined();
    }

    // Extreme dt values must never produce NaN/Infinity transforms
    mod.update(ctx, 0);
    mod.update(ctx, -0.5);
    mod.update(ctx, 10.0);
    const blades = ctx.scene.getObjectByName('w03-windmill-blades-pivot')!;
    expect(Number.isFinite(blades.rotation.z)).toBe(true);

    mod.dispose?.();
  });
});
