import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  GOAT_VILLAGE_SITES,
  POI_BY_ID,
  type IInputManager,
  type IWorldContext,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';
import {
  createW02GoatVillageModule,
  type GoatVillageAuditMetadata,
} from '@modules/w02-goat-village/index';

function createHeadlessWorldContext(): IWorldContext {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(68, 16 / 9, 0.2, 1400);
  const hudRoot = document.createElement('div');

  const noopInput: IInputManager = {
    isDown: () => false,
    wasPressed: () => false,
    isMouseDown: () => false,
    wasMousePressed: () => false,
    getMouseDelta: () => ({ x: 0, y: 0 }),
    getWheelDelta: () => 0,
    isPointerLocked: () => false,
    requestPointerLock: () => {},
    endFrame: () => {},
  };

  return {
    scene,
    camera,
    renderer: {} as unknown as THREE.WebGLRenderer,
    hudRoot,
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
      gravityScale: 1,
      timeOfDayHours: 10.5,
      botAutoRespawn: true,
    },
    elapsedTime: 0,
  };
}

describe('W02 Goat Village (羊村) Full 3D Architecture & Gameplay Anchors', () => {
  const bounds = POI_BY_ID.goat_village.reservedBounds;
  const groundY = POI_BY_ID.goat_village.targetElevation;

  it('builds all 10 GOAT_VILLAGE_SITES landmarks inside the scene graph', () => {
    const ctx = createHeadlessWorldContext();
    const mod = createW02GoatVillageModule();
    mod.init(ctx);

    const root = ctx.scene.getObjectByName('w02-goat-village-root');
    expect(root).toBeDefined();

    const expectedKeys = Object.keys(GOAT_VILLAGE_SITES);
    expect(expectedKeys.length).toBe(10);

    for (const key of expectedKeys) {
      const siteGroup = root?.getObjectByName(`w02-site-${key}`);
      expect(siteGroup, `Missing landmark group for site "${key}"`).toBeDefined();
      let meshCount = 0;
      siteGroup?.traverse((obj) => {
        if (obj instanceof THREE.Mesh) meshCount += 1;
      });
      expect(meshCount, `Site "${key}" should contain 3D geometry`).toBeGreaterThan(5);
    }

    mod.dispose?.();
  });

  it('keeps EVERY 3D mesh, InstancedMesh instance, and collider strictly inside goat_village.reservedBounds', () => {
    const ctx = createHeadlessWorldContext();
    const mod = createW02GoatVillageModule();
    mod.init(ctx);
    mod.update(ctx, 0.5);

    const root = ctx.scene.getObjectByName('w02-goat-village-root');
    expect(root).toBeDefined();
    root!.updateMatrixWorld(true);

    // 1. Audit all registered colliders
    const colliders = ctx.collisions.getAll().filter((c) => c.ownerWindow === 'w02');
    expect(colliders.length).toBeGreaterThan(120);

    for (const c of colliders) {
      expect(c.aabb.minX, `Collider ${c.id} minX out of bounds`).toBeGreaterThanOrEqual(bounds.minX);
      expect(c.aabb.maxX, `Collider ${c.id} maxX out of bounds`).toBeLessThanOrEqual(bounds.maxX);
      expect(c.aabb.minZ, `Collider ${c.id} minZ out of bounds`).toBeGreaterThanOrEqual(bounds.minZ);
      expect(c.aabb.maxZ, `Collider ${c.id} maxZ out of bounds`).toBeLessThanOrEqual(bounds.maxZ);
      expect(c.aabb.minY, `Collider ${c.id} sinks below village plateau`).toBeGreaterThanOrEqual(
        groundY - 0.5,
      );
    }

    // 2. Audit all Three.js meshes and InstancedMeshes
    const box = new THREE.Box3();
    const tempMatrix = new THREE.Matrix4();
    const instPos = new THREE.Vector3();
    let totalMeshes = 0;
    let totalInstancedMeshes = 0;

    root!.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        totalInstancedMeshes += 1;
        for (let i = 0; i < obj.count; i++) {
          obj.getMatrixAt(i, tempMatrix);
          instPos.setFromMatrixPosition(tempMatrix).applyMatrix4(obj.matrixWorld);
          expect(instPos.x, `InstancedMesh ${obj.name}[${i}] x out of bounds`).toBeGreaterThanOrEqual(
            bounds.minX,
          );
          expect(instPos.x, `InstancedMesh ${obj.name}[${i}] x out of bounds`).toBeLessThanOrEqual(
            bounds.maxX,
          );
          expect(instPos.z, `InstancedMesh ${obj.name}[${i}] z out of bounds`).toBeGreaterThanOrEqual(
            bounds.minZ,
          );
          expect(instPos.z, `InstancedMesh ${obj.name}[${i}] z out of bounds`).toBeLessThanOrEqual(
            bounds.maxZ,
          );
        }
      } else if (obj instanceof THREE.Mesh) {
        totalMeshes += 1;
        box.setFromObject(obj);
        if (!box.isEmpty()) {
          expect(box.min.x, `Mesh ${obj.name} min.x out of bounds`).toBeGreaterThanOrEqual(bounds.minX);
          expect(box.max.x, `Mesh ${obj.name} max.x out of bounds`).toBeLessThanOrEqual(bounds.maxX);
          expect(box.min.z, `Mesh ${obj.name} min.z out of bounds`).toBeGreaterThanOrEqual(bounds.minZ);
          expect(box.max.z, `Mesh ${obj.name} max.z out of bounds`).toBeLessThanOrEqual(bounds.maxZ);
        }
      }
    });

    expect(totalMeshes).toBeGreaterThan(200);
    expect(totalInstancedMeshes).toBeGreaterThanOrEqual(6);

    mod.dispose?.();
  });

  it('guarantees EVERY building doorway is passable (zero blocking AABBs) and windows allow shooting through', () => {
    const ctx = createHeadlessWorldContext();
    const mod = createW02GoatVillageModule();
    mod.init(ctx);

    const root = ctx.scene.getObjectByName('w02-goat-village-root');
    const audit = root?.userData.w02Audit as GoatVillageAuditMetadata | undefined;
    expect(audit).toBeDefined();
    // Main gate + 2 sally ports + clock tower (2) + slowy lab (3) + slowy wing (2) + school (4) + warehouse (2) + 5 cottages (10) = 26 doorways!
    expect(audit!.doorwayAudits.length).toBeGreaterThanOrEqual(24);

    for (const door of audit!.doorwayAudits) {
      const blockers = ctx.collisions.queryAABB(door.clearBox);
      expect(
        blockers.map((b) => b.id),
        `Doorway "${door.id}" at site "${door.site}" is blocked by collider(s)!`,
      ).toEqual([]);
    }

    // Raycast directly through Main Gate Roadway (-100 -> -116 at y=9.5, z=-110)
    const gateRay = ctx.collisions.raycast(
      { x: -102, y: 9.5, z: -110 },
      { x: -1, y: 0, z: 0 },
      14,
    );
    expect(gateRay).toBeNull();

    // Raycast directly through Slowy Lab front door (-170, y=9.5, z=-150 -> -155)
    const labDoorRay = ctx.collisions.raycast(
      { x: -170, y: 9.5, z: -150 },
      { x: 0, y: 0, z: -1 },
      5.5,
    );
    expect(labDoorRay).toBeNull();

    // Raycast directly through a School East Classroom Window (y=10.1, z=-115.2, from outside x=-208 -> inside x=-212)
    const schoolWinRay = ctx.collisions.raycast(
      { x: -208, y: 10.1, z: -115.2 },
      { x: -1, y: 0, z: 0 },
      4,
    );
    expect(schoolWinRay).toBeNull();

    mod.dispose?.();
  });

  it('registers 25+ loot anchors, 3 ziplines, and 2 launch pads with valid coordinates', () => {
    const ctx = createHeadlessWorldContext();
    const mod = createW02GoatVillageModule();
    mod.init(ctx);

    // Loot Anchors
    const w02Loot = ctx.lootAnchors.filter((a) => a.ownerWindow === 'w02');
    expect(w02Loot.length).toBeGreaterThanOrEqual(25);
    const chests = w02Loot.filter((a) => a.tier === 'chest');
    const floors = w02Loot.filter((a) => a.tier === 'floor');
    const vehicles = w02Loot.filter((a) => a.tier === 'vehicle');
    expect(chests.length).toBeGreaterThanOrEqual(8);
    expect(floors.length).toBeGreaterThanOrEqual(14);
    expect(vehicles.length).toBeGreaterThanOrEqual(1);

    for (const anchor of w02Loot) {
      expect(anchor.poiId).toBe('goat_village');
      expect(anchor.position.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(anchor.position.x).toBeLessThanOrEqual(bounds.maxX);
      expect(anchor.position.z).toBeGreaterThanOrEqual(bounds.minZ);
      expect(anchor.position.z).toBeLessThanOrEqual(bounds.maxZ);
      expect(anchor.position.y).toBeGreaterThanOrEqual(groundY);
    }

    // Zipline Anchors
    const w02Ziplines = ctx.ziplineAnchors.filter((z) => z.ownerWindow === 'w02');
    expect(w02Ziplines.length).toBe(3);
    for (const zl of w02Ziplines) {
      for (const pt of [zl.start, zl.end]) {
        expect(pt.x).toBeGreaterThanOrEqual(bounds.minX);
        expect(pt.x).toBeLessThanOrEqual(bounds.maxX);
        expect(pt.z).toBeGreaterThanOrEqual(bounds.minZ);
        expect(pt.z).toBeLessThanOrEqual(bounds.maxZ);
        expect(pt.y).toBeGreaterThanOrEqual(groundY);
      }
      const dist = Math.hypot(
        zl.end.x - zl.start.x,
        zl.end.y - zl.start.y,
        zl.end.z - zl.start.z,
      );
      expect(dist).toBeGreaterThan(15);
    }

    // Launch Pads
    const w02Pads = ctx.launchPads.filter((p) => p.ownerWindow === 'w02');
    expect(w02Pads.length).toBe(2);
    for (const pad of w02Pads) {
      expect(pad.position.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(pad.position.x).toBeLessThanOrEqual(bounds.maxX);
      expect(pad.position.z).toBeGreaterThanOrEqual(bounds.minZ);
      expect(pad.position.z).toBeLessThanOrEqual(bounds.maxZ);
      expect(pad.position.y).toBeGreaterThanOrEqual(groundY);
      expect(pad.impulse.y).toBeGreaterThan(15);
    }

    mod.dispose?.();
  });

  it('supports destructible props synced with CollisionRegistry, live animations, and clean dispose()', () => {
    const ctx = createHeadlessWorldContext();
    const mod = createW02GoatVillageModule();
    mod.init(ctx);

    const destructibles = ctx.collisions
      .getAll()
      .filter((c) => c.ownerWindow === 'w02' && c.tag === 'destructible_prop');
    expect(destructibles.length).toBeGreaterThanOrEqual(30);

    // Damage first destructible prop to 0 HP and verify scene mesh hides on update
    const target = destructibles[0]!;
    const dmg = ctx.collisions.damageCollider(target.id, (target.hp ?? 100) + 50);
    expect(dmg.destroyed).toBe(true);
    expect(ctx.collisions.get(target.id)).toBeUndefined();

    // Run 60 animation frames without errors
    for (let f = 0; f < 60; f++) {
      mod.update(ctx, 1 / 60);
    }

    // Verify dispose removes scene root and unregisters all w02 colliders
    mod.dispose?.();
    expect(ctx.scene.getObjectByName('w02-goat-village-root')).toBeUndefined();
    const remainingW02 = ctx.collisions.getAll().filter((c) => c.ownerWindow === 'w02');
    expect(remainingW02.length).toBe(0);
  });

  it('gives every named Sheep Cottage >= 2 enterable doorways and connects Slowy Lab to Slowy Wing via breezeway', () => {
    const ctx = createHeadlessWorldContext();
    const mod = createW02GoatVillageModule();
    mod.init(ctx);

    const root = ctx.scene.getObjectByName('w02-goat-village-root');
    const audit = root?.userData.w02Audit as GoatVillageAuditMetadata;

    const cottagePrefixes = ['weslie', 'tibbie', 'paddi', 'sparky', 'jonie'];
    for (const prefix of cottagePrefixes) {
      const doors = audit.doorwayAudits.filter((d) => d.site.startsWith(`${prefix}-`));
      expect(doors.length, `Cottage "${prefix}" should have at least 2 entrances`).toBeGreaterThanOrEqual(2);
    }

    // Raycast through the covered breezeway from Slowy Lab interior (-164.5) straight into Slowy Wing (-159.5)
    const breezewayRay = ctx.collisions.raycast(
      { x: -164.5, y: 9.5, z: -158 },
      { x: 1, y: 0, z: 0 },
      5.0,
    );
    expect(breezewayRay).toBeNull();

    // Verify stepped stair colliders exist for Clock Tower, Slowy Lab, School, Warehouse, and Watchtowers
    const allColliders = ctx.collisions.getAll();
    const stairColliders = allColliders.filter((c) => c.id.includes('-step-'));
    expect(stairColliders.length).toBeGreaterThanOrEqual(60);

    mod.dispose?.();
  });

  it('verifies animated landmarks advance transforms smoothly over time', () => {
    const ctx = createHeadlessWorldContext();
    const mod = createW02GoatVillageModule();
    mod.init(ctx);

    const root = ctx.scene.getObjectByName('w02-goat-village-root')!;
    const warehouseGroup = root.getObjectByName('w02-site-warehouse')!;
    const plazaGroup = root.getObjectByName('w02-site-centralPlaza')!;

    // Capture fountain InstancedMesh matrix at t=0
    let dropletInst: THREE.InstancedMesh | null = null;
    plazaGroup.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) dropletInst = obj;
    });
    expect(dropletInst).not.toBeNull();

    const m0 = new THREE.Matrix4();
    const m1 = new THREE.Matrix4();
    dropletInst!.getMatrixAt(0, m0);

    // Capture windmill rotor children rotations at t=0
    const initialRotX: number[] = [];
    warehouseGroup.traverse((obj) => {
      if (obj instanceof THREE.Group) initialRotX.push(obj.rotation.x);
    });

    mod.update(ctx, 1.0);

    dropletInst!.getMatrixAt(0, m1);
    expect(m0.equals(m1)).toBe(false);

    const afterRotX: number[] = [];
    warehouseGroup.traverse((obj) => {
      if (obj instanceof THREE.Group) afterRotX.push(obj.rotation.x);
    });
    const anyRotated = afterRotX.some((rot, idx) => Math.abs(rot - (initialRotX[idx] ?? 0)) > 0.1);
    expect(anyRotated).toBe(true);

    mod.dispose?.();
  });
});
