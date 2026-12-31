import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  BUILD_GRID_HEIGHT,
  BUILD_GRID_SIZE,
  type CombatantState,
  type IInputManager,
  type IWorldContext,
} from '@contracts/index';
import { CollisionRegistry, EventBus } from '@core/index';
import {
  BUILD_MATERIAL_COST,
  EDIT_PRESETS,
  FULL_EDIT_MASK,
  MATERIAL_SPECS,
  classifyEditShape,
  createW06BuildingDestructionModule,
  getOccupancyKey,
  maskFromRemoved,
} from '@modules/w06-building-destruction/index';

interface MockInput extends IInputManager {
  pressKey(code: string): void;
  setMouseDown(button: number, down: boolean): void;
  pressMouse(button: number): void;
  setPointerLocked(locked: boolean): void;
}

function createMockInput(): MockInput {
  const downKeys = new Set<string>();
  const pressedKeys = new Set<string>();
  const downButtons = new Set<number>();
  const pressedButtons = new Set<number>();
  let locked = true;

  return {
    pressKey(code: string) {
      pressedKeys.add(code);
      downKeys.add(code);
    },
    setMouseDown(button: number, down: boolean) {
      if (down) downButtons.add(button);
      else downButtons.delete(button);
    },
    pressMouse(button: number) {
      pressedButtons.add(button);
      downButtons.add(button);
    },
    setPointerLocked(v: boolean) {
      locked = v;
    },
    isDown: (code) => downKeys.has(code),
    wasPressed: (code) => pressedKeys.has(code),
    isMouseDown: (button) => downButtons.has(button),
    wasMousePressed: (button) => pressedButtons.has(button),
    getMouseDelta: () => ({ x: 0, y: 0 }),
    getWheelDelta: () => 0,
    isPointerLocked: () => locked,
    requestPointerLock: () => {
      locked = true;
    },
    endFrame() {
      pressedKeys.clear();
      pressedButtons.clear();
    },
  };
}

function createTestContext(flatGroundY = 0): {
  ctx: IWorldContext;
  input: MockInput;
  player: CombatantState;
} {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.1, 1000);
  camera.position.set(0, flatGroundY + 1.65, 0);
  camera.lookAt(0, flatGroundY + 1.65, -10);
  camera.updateMatrixWorld(true);

  const hudRoot = document.createElement('div');
  const input = createMockInput();
  const events = new EventBus();
  const collisions = new CollisionRegistry();
  const combatants = new Map<string, CombatantState>();

  const player: CombatantState = {
    id: 'player-local',
    name: '喜羊羊',
    isPlayer: true,
    characterId: 'xiyangyang',
    faction: 'sheep',
    alive: true,
    hp: 100,
    maxHp: 100,
    shield: 50,
    maxShield: 100,
    position: { x: 0, y: flatGroundY, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    yaw: 0,
    pitch: 0,
    animState: 'idle',
    activeSlot: 0,
    activeWeaponId: 'harvest_pan',
    isAiming: false,
    isGliding: false,
    isBuildingMode: false,
    inVehicleId: null,
    materials: { wood: 300, stone: 200, metal: 100 },
    kills: 0,
  };
  combatants.set(player.id, player);

  const ctx: IWorldContext = {
    scene,
    camera,
    renderer: {} as THREE.WebGLRenderer,
    hudRoot,
    events,
    collisions,
    input,
    services: {
      terrain: {
        getHeight: () => flatGroundY,
        setTimeOfDay: () => {},
      },
      player: {
        getPlayerId: () => player.id,
        teleport: (pos) => {
          player.position = { ...pos };
        },
        setCharacter: () => {},
        spawnVehicle: () => 'v-1',
        applyExternalImpulse: () => {},
      },
    },
    combatants,
    lootAnchors: [],
    ziplineAnchors: [],
    launchPads: [],
    sandboxSettings: {
      infiniteMaterials: false,
      infiniteAmmo: false,
      godMode: false,
      gravityScale: 1,
      timeOfDayHours: 10,
      botAutoRespawn: false,
    },
    elapsedTime: 0,
  };

  return { ctx, input, player };
}

describe('W06 Building & Destruction — M1: Grid Snapping, Hologram & Turbo-Build', () => {
  it('snaps placements to 4m x 3.6m x 4m grid and rejects duplicate cells & shared wall edges', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    // Place wall near (0.4, 0.2, 0.3) -> snaps to grid (0, 0, 0), rot=0 (-Z edge)
    const w1 = b.placePiece(player.id, 'wall', 'wood', { x: 0.4, y: 0.2, z: 0.3 }, 0.05);
    expect(w1).not.toBeNull();
    expect(w1!.gridX).toBe(0);
    expect(w1!.gridY).toBe(0);
    expect(w1!.gridZ).toBe(0);
    expect(w1!.rotationQuarter).toBe(0);
    expect(player.materials.wood).toBe(300 - BUILD_MATERIAL_COST);

    // Exact duplicate in same cell is rejected and does NOT deduct materials
    const dup = b.placePiece(player.id, 'wall', 'wood', { x: 0.1, y: 0.0, z: -0.2 }, 0);
    expect(dup).toBeNull();
    expect(player.materials.wood).toBe(290);

    // Opposite-facing wall from adjacent cell (0,0,-1) facing +Z (rot=2) shares the exact same edge!
    expect(getOccupancyKey('wall', 0, 0, 0, 0)).toBe(getOccupancyKey('wall', 0, 0, -1, 2));
    const sharedEdgeDup = b.placePiece(
      player.id,
      'wall',
      'stone',
      { x: 0, y: 0, z: -BUILD_GRID_SIZE },
      Math.PI,
    );
    expect(sharedEdgeDup).toBeNull();

    // Full 1x1 Fortnite box in the SAME grid cell (4 walls + 1 floor + 1 ramp) all succeed!
    const w2 = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, Math.PI / 2);
    const w3 = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, Math.PI);
    const w4 = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, (3 * Math.PI) / 2);
    const fl = b.placePiece(player.id, 'floor', 'wood', { x: 0, y: 0, z: 0 }, 0);
    const rp = b.placePiece(player.id, 'ramp', 'wood', { x: 0, y: 0, z: 0 }, 0);
    expect([w2, w3, w4, fl, rp].every((p) => p !== null)).toBe(true);

    // Roof shares interior slot with ramp -> rejected in same cell
    const roofBlocked = b.placePiece(player.id, 'roof', 'wood', { x: 0, y: 0, z: 0 }, 0);
    expect(roofBlocked).toBeNull();

    mod.dispose?.();
  });

  it('enforces material cost and honors sandboxSettings.infiniteMaterials', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    player.materials.metal = 5;
    expect(b.placePiece(player.id, 'wall', 'metal', { x: 0, y: 0, z: 0 }, 0)).toBeNull();

    ctx.sandboxSettings.infiniteMaterials = true;
    const placed = b.placePiece(player.id, 'wall', 'metal', { x: 0, y: 0, z: 0 }, 0);
    expect(placed).not.toBeNull();
    expect(player.materials.metal).toBe(5);

    mod.dispose?.();
  });

  it('supports Q/Z/X/C/V/R/T keybinds, hologram visibility, and hold-click turbo-building', () => {
    const { ctx, input, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);

    const holo = ctx.scene.getObjectByName('w06-blueprint-hologram');
    expect(holo).toBeDefined();
    expect(holo!.visible).toBe(false);

    // Toggle build mode via Q
    input.pressKey('KeyQ');
    mod.update(ctx, 0.016);
    input.endFrame();
    expect(player.isBuildingMode).toBe(true);
    expect(holo!.visible).toBe(true);

    // Switch to ramp (C), cycle material (T -> stone), rotate 90 deg (R)
    input.pressKey('KeyC');
    input.pressKey('KeyT');
    input.pressKey('KeyR');
    mod.update(ctx, 0.016);
    input.endFrame();
    expect(player.meta?.buildKind).toBe('ramp');
    expect(player.meta?.buildMaterial).toBe('stone');
    expect(player.meta?.buildRotationQuarter).toBe(1);

    // Hold Left-Click while moving forward -> turbo-build places multiple pieces continuously
    input.pressMouse(0);
    mod.update(ctx, 0.016);
    input.endFrame();
    expect(ctx.services.building!.getAllPieces().length).toBe(1);

    // Move forward 1 grid cell while still holding Left-Click
    player.position.z -= BUILD_GRID_SIZE;
    mod.update(ctx, 0.08);
    input.endFrame();
    expect(ctx.services.building!.getAllPieces().length).toBe(2);
    expect(ctx.services.building!.getAllPieces()[1]!.material).toBe('stone');
    expect(ctx.services.building!.getAllPieces()[1]!.kind).toBe('ramp');

    mod.dispose?.();
  });
});

describe('W06 Building & Destruction — M2: Progressive Build-Up & Damage Tiers', () => {
  it('starts pieces at 30% HP and builds up to 100% over material build duration', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    const wood = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, 0)!;
    const metal = b.placePiece(player.id, 'wall', 'metal', { x: 8, y: 0, z: 0 }, 0)!;

    expect(wood.buildProgress).toBe(0);
    expect(wood.hp).toBe(Math.round(MATERIAL_SPECS.wood.maxHp * 0.3));
    expect(metal.hp).toBe(Math.round(MATERIAL_SPECS.metal.maxHp * 0.3));

    // Advance 0.6s (50% of wood's 1.2s build duration)
    mod.update(ctx, 0.6);
    expect(wood.buildProgress).toBeCloseTo(0.5, 2);
    expect(wood.hp).toBeCloseTo(150 * 0.65, 1);
    expect(metal.buildProgress).toBeLessThan(0.25);

    // Finish wood, metal still building
    mod.update(ctx, 0.7);
    expect(wood.buildProgress).toBe(1);
    expect(wood.hp).toBe(150);
    expect(metal.buildProgress).toBeLessThan(1);

    // Finish metal (3.5s total)
    mod.update(ctx, 2.5);
    expect(metal.buildProgress).toBe(1);
    expect(metal.hp).toBe(500);

    mod.dispose?.();
  });
});

describe('W06 Building & Destruction — M3: Real-Time 3x3 Grid Editing & Passable Collisions', () => {
  it('cuts passable center doorway & window in walls and routes sub-collider damage to parent piece', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    // Place wall at (0,0,0,rot=0) -> wall spans x in [-2,2], y in [0,3.6], z = -2
    const wall = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, 0)!;
    mod.update(ctx, 1.5); // finish build -> 150 HP

    // Before edit: ray through center doorway (0, 1.0, 0) -> (0, 0, -1) hits wall
    const hitBefore = ctx.collisions.raycast({ x: 0, y: 1.0, z: 0 }, { x: 0, y: 0, z: -1 }, 10);
    expect(hitBefore).not.toBeNull();
    expect(hitBefore!.collider.id).toBe(wall.id);

    // Edit into Center Doorway!
    let editedEvents = 0;
    ctx.events.on('build:edited', () => editedEvents++);
    expect(b.editPiece(wall.id, EDIT_PRESETS.WALL_CENTER_DOOR)).toBe(true);
    expect(editedEvents).toBe(1);
    expect(classifyEditShape('wall', wall.editMask)).toBe('center_door');

    // Ray through doorway center (x=0, y=1.0) now PASSES THROUGH!
    const hitThroughDoor = ctx.collisions.raycast({ x: 0, y: 1.0, z: 0 }, { x: 0, y: 0, z: -1 }, 10);
    expect(hitThroughDoor).toBeNull();

    // Ray hitting left pillar (x=-1.5, y=1.0) STILL HITS solid sub-collider!
    const hitLeftPillar = ctx.collisions.raycast({ x: -1.5, y: 1.0, z: 0 }, { x: 0, y: 0, z: -1 }, 10);
    expect(hitLeftPillar).not.toBeNull();
    expect(hitLeftPillar!.collider.id).toContain(`${wall.id}#`);

    // Damaging the sub-collider ID (as W07 weapons do) damages the parent piece!
    expect(b.damagePiece(hitLeftPillar!.collider.id, 60)).toBe(false);
    expect(wall.hp).toBe(90);

    // Edit into Low Half-Wall: ray at y=3.0 passes over, ray at y=1.0 hits!
    expect(b.editPiece(wall.id, EDIT_PRESETS.WALL_LOW_HALF)).toBe(true);
    expect(classifyEditShape('wall', wall.editMask)).toBe('low_half_wall');
    expect(ctx.collisions.raycast({ x: 0, y: 3.0, z: 0 }, { x: 0, y: 0, z: -1 }, 10)).toBeNull();
    expect(ctx.collisions.raycast({ x: 0, y: 1.0, z: 0 }, { x: 0, y: 0, z: -1 }, 10)).not.toBeNull();

    // Invalid empty mask rejected
    expect(b.editPiece(wall.id, 0)).toBe(false);

    mod.dispose?.();
  });

  it('supports F-key interactive 3x3 Edit Mode flow (toggle tile, reset, confirm)', () => {
    const { ctx, input, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    const wall = b.placePiece(player.id, 'wall', 'stone', { x: 0, y: 0, z: 0 }, 0)!;
    // Camera looks straight at center tile (tile 4) of wall at z=-2, y=1.8
    player.position = { x: 0, y: 0.15, z: 1.5 };
    ctx.camera.position.set(0, 1.8, 1.5);
    ctx.camera.lookAt(0, 1.8, -2);
    ctx.camera.updateMatrixWorld(true);

    // Press F to enter Edit Mode
    input.pressKey('KeyF');
    mod.update(ctx, 0.016);
    input.endFrame();
    expect(player.meta?.buildEditing).toBe(true);
    expect(ctx.scene.getObjectByName('w06-edit-overlay')).toBeDefined();

    // Left-click cuts hovered center tile (tile 4 -> center_window!)
    input.pressMouse(0);
    mod.update(ctx, 0.016);
    input.endFrame();
    input.setMouseDown(0, false);

    // Press F again to confirm edit
    input.pressKey('KeyF');
    mod.update(ctx, 0.016);
    input.endFrame();
    expect(player.meta?.buildEditing).toBe(false);
    expect(wall.editMask).toBe(maskFromRemoved(4));
    expect(classifyEditShape('wall', wall.editMask)).toBe('center_window');

    mod.dispose?.();
  });
});

describe('W06 Building & Destruction — M4: BFS Structural Collapse & Explosions', () => {
  it('cascades collapse hop-by-hop when grounded base support is destroyed, while keeping supported branches', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    // Single-support 3-story tower:
    // Grounded Wall (0,0,0) -> Floor (0,1,0) -> Upper Wall (0,1,0) -> Top Floor (0,2,0)
    const baseWall = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, 0)!;
    const midFloor = b.placePiece(player.id, 'floor', 'wood', { x: 0, y: BUILD_GRID_HEIGHT, z: 0 }, 0)!;
    const upperWall = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: BUILD_GRID_HEIGHT, z: 0 }, 0)!;
    const topFloor = b.placePiece(player.id, 'floor', 'wood', { x: 0, y: BUILD_GRID_HEIGHT * 2, z: 0 }, 0)!;

    // Separate grounded pillar nearby at x=12 that MUST NOT collapse
    const safeWall = b.placePiece(player.id, 'wall', 'stone', { x: 12, y: 0, z: 0 }, 0)!;
    const safeFloor = b.placePiece(player.id, 'floor', 'stone', { x: 12, y: BUILD_GRID_HEIGHT, z: 0 }, 0)!;

    expect(baseWall.isGrounded).toBe(true);
    expect(midFloor.isGrounded).toBe(false);
    expect(upperWall.isGrounded).toBe(false);
    expect(topFloor.isGrounded).toBe(false);

    const destroyedIds: string[] = [];
    ctx.events.on('build:destroyed', (e) => destroyedIds.push(e.pieceId));

    // Destroy the sole grounded base wall
    expect(b.damagePiece(baseWall.id, 999)).toBe(true);
    expect(destroyedIds).toEqual([baseWall.id]);

    // Advance 0.13s -> hop 1 pieces (midFloor & upperWall adjacent to baseWall) crumble!
    mod.update(ctx, 0.13);
    expect(destroyedIds).toContain(midFloor.id);
    expect(destroyedIds).toContain(upperWall.id);
    // Hop 2 piece (topFloor) is still pending its 0.24s cascade timer!
    expect(destroyedIds).not.toContain(topFloor.id);

    // Advance another 0.15s -> hop 2 piece (topFloor) crumbles!
    mod.update(ctx, 0.15);
    expect(destroyedIds).toContain(topFloor.id);

    // Independent grounded structure remains 100% intact!
    const remainingIds = b.getAllPieces().map((p) => p.id);
    expect(remainingIds).toContain(safeWall.id);
    expect(remainingIds).toContain(safeFloor.id);
    expect(remainingIds.length).toBe(2);

    mod.dispose?.();
  });

  it('handles combat:explosion radial destruction on player builds and destructible props', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    const nearWall = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, 0)!;
    const farWall = b.placePiece(player.id, 'wall', 'stone', { x: 40, y: 0, z: 0 }, 0)!;
    mod.update(ctx, 3.0); // full HP (wood=150, stone=300)

    // Register a world destructible_prop (e.g., Goat Village wooden fence/tree)
    ctx.collisions.register({
      id: 'prop-tree-1',
      tag: 'destructible_prop',
      destructible: true,
      hp: 120,
      maxHp: 120,
      material: 'wood',
      ownerWindow: 'w01',
      aabb: { minX: 1, maxX: 3, minY: 0, maxY: 4, minZ: -3, maxZ: -1 },
    });

    const destroyed: string[] = [];
    ctx.events.on('build:destroyed', (e) => destroyed.push(e.pieceId));

    ctx.events.emit('combat:explosion', {
      sourceId: player.id,
      center: { x: 0, y: 1.5, z: -2 },
      radius: 8,
      damage: 110,
      buildingDamage: 260,
    });

    expect(destroyed).toContain(nearWall.id);
    expect(destroyed).toContain('prop-tree-1');
    expect(ctx.collisions.get('prop-tree-1')).toBeUndefined();
    expect(b.getAllPieces().map((p) => p.id)).toEqual([farWall.id]);

    mod.dispose?.();
  });
});

describe('W06 Building & Destruction — M5: Harvesting Weak-Spots, Prefabs & Blueprint JSON', () => {
  it('awards Wood/Stone/Metal on harvest_pan hits and doubles yield/damage on blue weak-spot crits', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);

    ctx.collisions.register({
      id: 'prop-boulder-1',
      tag: 'destructible_prop',
      destructible: true,
      hp: 300,
      maxHp: 300,
      material: 'stone',
      ownerWindow: 'w01',
      aabb: { minX: -1.5, maxX: 1.5, minY: 0, maxY: 3, minZ: -3.5, maxZ: -2.5 },
    });

    const harvestEvents: Array<{ material: string; amount: number }> = [];
    ctx.events.on('harvest:gained', (e) =>
      harvestEvents.push({ material: e.material, amount: e.amount }),
    );

    const startStone = player.materials.stone;

    // First swing hits boulder -> base damage (65), base stone yield (12), spawns weak-spot ring!
    ctx.events.emit('weapon:fired', {
      shooterId: player.id,
      weaponId: 'harvest_pan',
      origin: { x: 0, y: 1.5, z: 0 },
      direction: { x: 0, y: 0, z: -1 },
    });

    expect(harvestEvents.length).toBe(1);
    expect(harvestEvents[0]!.material).toBe('stone');
    expect(harvestEvents[0]!.amount).toBe(MATERIAL_SPECS.stone.harvestYieldBase);
    expect(ctx.collisions.get('prop-boulder-1')!.hp).toBe(300 - 65);

    const weakSpotObj = ctx.scene.getObjectByName('w06-harvest-weakspot');
    expect(weakSpotObj).toBeDefined();
    expect(weakSpotObj!.visible).toBe(true);

    // Second swing aimed straight at the floating blue weak-spot ring -> 2x crit damage & 2x yield!
    const wsPos = weakSpotObj!.position;
    const aimOrigin = { x: wsPos.x, y: wsPos.y, z: 0 };
    const aimDir = { x: wsPos.x - aimOrigin.x, y: wsPos.y - aimOrigin.y, z: wsPos.z - aimOrigin.z };

    ctx.events.emit('weapon:fired', {
      shooterId: player.id,
      weaponId: 'harvest_pan',
      origin: aimOrigin,
      direction: aimDir,
    });

    expect(harvestEvents.length).toBe(2);
    expect(harvestEvents[1]!.amount).toBe(MATERIAL_SPECS.stone.harvestYieldBase * 2);
    expect(ctx.collisions.get('prop-boulder-1')!.hp).toBe(300 - 65 - 130);
    expect(player.materials.stone).toBe(startStone + MATERIAL_SPECS.stone.harvestYieldBase * 3);

    mod.dispose?.();
  });

  it('spawns tower_1x1, ramp_rush, and mini_fort prefabs and round-trips blueprints via JSON', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    const towerCount = b.spawnPrefab(player.id, 'tower_1x1', { x: 0, y: 0, z: 0 }, 0);
    expect(towerCount).toBeGreaterThanOrEqual(15);

    // Export tower_1x1 to JSON and import at a fresh origin (+60, 0, +60)
    const json = b.exportBlueprintJson();
    expect(json).toContain('"version": 1');

    const importedCount = b.importBlueprintJson(player.id, json, { x: 60, y: 0, z: 60 });
    expect(importedCount).toBe(towerCount);

    // Verify edited masks (doors, windows, parapets) survived JSON round-trip!
    const importedPieces = b.getAllPieces().filter((p) => p.gridX >= 14);
    expect(importedPieces.length).toBe(towerCount);
    expect(importedPieces.some((p) => p.editMask === EDIT_PRESETS.WALL_CENTER_DOOR)).toBe(true);
    expect(importedPieces.some((p) => p.editMask === EDIT_PRESETS.WALL_LOW_HALF)).toBe(true);
    expect(importedPieces.some((p) => p.editMask === FULL_EDIT_MASK)).toBe(true);

    // Spawn ramp_rush and mini_fort at separate origins
    const rampCount = b.spawnPrefab(player.id, 'ramp_rush', { x: -40, y: 0, z: 0 }, Math.PI / 2);
    expect(rampCount).toBe(12);

    const fortCount = b.spawnPrefab(player.id, 'mini_fort', { x: 0, y: 0, z: -60 }, 0);
    expect(fortCount).toBeGreaterThanOrEqual(18);

    // Malformed JSON safely returns 0
    expect(b.importBlueprintJson(player.id, '{broken json', { x: 100, y: 0, z: 100 })).toBe(0);

    // sandbox:command integration
    const beforeCmd = b.getAllPieces().length;
    player.position = { x: 120, y: 0, z: 120 };
    ctx.events.emit('sandbox:command', { type: 'spawn_prefab', prefabId: 'ramp_rush' });
    expect(b.getAllPieces().length).toBe(beforeCmd + 12);

    // Legacy raw BuildPieceState[] JSON format compatibility
    const legacyJson = JSON.stringify([
      {
        id: 'legacy-1',
        kind: 'floor',
        material: 'wood',
        gridX: 5,
        gridY: 0,
        gridZ: 5,
        rotationQuarter: 0,
        editMask: FULL_EDIT_MASK,
        hp: 150,
        maxHp: 150,
        buildProgress: 1,
        ownerId: 'old',
        isGrounded: true,
      },
      {
        id: 'legacy-2',
        kind: 'wall',
        material: 'stone',
        gridX: 5,
        gridY: 0,
        gridZ: 5,
        rotationQuarter: 0,
        editMask: EDIT_PRESETS.WALL_ARCHWAY,
        hp: 300,
        maxHp: 300,
        buildProgress: 1,
        ownerId: 'old',
        isGrounded: true,
      },
    ]);
    const legacyImported = b.importBlueprintJson(player.id, legacyJson, { x: -120, y: 0, z: -120 });
    expect(legacyImported).toBe(2);

    mod.dispose?.();
  });
});

describe('W06 Building & Destruction — M6: Deep Polish & Edge-Case Stress Tests', () => {
  it('supports Floor, Ramp (Half & U-Turn), Roof (Dorito/Slope), and Wall Archway passable edits', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;
    ctx.sandboxSettings.infiniteMaterials = true;

    // Archway wall at (0,0,0,rot=0): bottom row + center removed -> passable at bottom-left, bottom-center, bottom-right
    const archWall = b.placePiece(player.id, 'wall', 'stone', { x: 0, y: 0, z: 0 }, 0)!;
    expect(b.editPiece(archWall.id, EDIT_PRESETS.WALL_ARCHWAY)).toBe(true);
    expect(classifyEditShape('wall', archWall.editMask)).toBe('archway');
    expect(ctx.collisions.raycast({ x: 0, y: 0.6, z: 0 }, { x: 0, y: 0, z: -1 }, 8)).toBeNull();
    expect(ctx.collisions.raycast({ x: 0, y: 3.1, z: 0 }, { x: 0, y: 0, z: -1 }, 8)).not.toBeNull();

    // Half-Floor at (2, 0, 0) -> center (8, 0, 0), front row (+Z) removed -> downward ray at z=+1.5 passes through!
    const halfFloor = b.placePiece(player.id, 'floor', 'wood', { x: 8, y: 0, z: 0 }, 0)!;
    expect(b.editPiece(halfFloor.id, EDIT_PRESETS.FLOOR_HALF_FRONT)).toBe(true);
    expect(classifyEditShape('floor', halfFloor.editMask)).toBe('half_floor');
    expect(ctx.collisions.raycast({ x: 8, y: 2, z: 1.5 }, { x: 0, y: -1, z: 0 }, 5)).toBeNull();
    expect(ctx.collisions.raycast({ x: 8, y: 2, z: -1.0 }, { x: 0, y: -1, z: 0 }, 5)).not.toBeNull();

    // Half-Ramp Left & U-Turn Ramp
    const ramp = b.placePiece(player.id, 'ramp', 'wood', { x: 16, y: 0, z: 0 }, 0)!;
    expect(b.editPiece(ramp.id, EDIT_PRESETS.RAMP_HALF_LEFT)).toBe(true);
    expect(classifyEditShape('ramp', ramp.editMask)).toBe('half_ramp_left');
    // Right half of ramp (x=17.5) is now open!
    expect(ctx.collisions.raycast({ x: 17.5, y: 1.5, z: 3 }, { x: 0, y: 0, z: -1 }, 8)).toBeNull();
    // Switch to U-turn spiral stair
    expect(b.editPiece(ramp.id, EDIT_PRESETS.RAMP_U_TURN)).toBe(true);
    expect(classifyEditShape('ramp', ramp.editMask)).toBe('u_turn_ramp');

    // Roof Dorito & Sloped edits
    const roof = b.placePiece(player.id, 'roof', 'metal', { x: 24, y: 0, z: 0 }, 0)!;
    expect(b.editPiece(roof.id, EDIT_PRESETS.ROOF_DORITO)).toBe(true);
    expect(classifyEditShape('roof', roof.editMask)).toBe('dorito_roof');
    expect(b.editPiece(roof.id, EDIT_PRESETS.ROOF_SLOPE)).toBe(true);
    expect(classifyEditShape('roof', roof.editMask)).toBe('sloped_roof');

    mod.dispose?.();
  });

  it('supports Right-Click reset in F-key Edit Mode and anchors builds to building_static structures', () => {
    const { ctx, input, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    // Register a static Goat Village wall high off the ground (y=3.6..7.2)
    ctx.collisions.register({
      id: 'static-village-wall',
      tag: 'building_static',
      ownerWindow: 'w02',
      aabb: { minX: 18, maxX: 22, minY: 0, maxY: 7.2, minZ: -2, maxZ: 2 },
    });

    // Floor placed at y=3.6 touching static-village-wall is grounded even though above terrain!
    const anchoredFloor = b.placePiece(player.id, 'floor', 'wood', { x: 24, y: BUILD_GRID_HEIGHT, z: 0 }, 0)!;
    expect(anchoredFloor.isGrounded).toBe(true);

    // Edit Mode Right-Click reset test
    const wall = b.placePiece(player.id, 'wall', 'wood', { x: 0, y: 0, z: 0 }, 0)!;
    b.editPiece(wall.id, EDIT_PRESETS.WALL_CENTER_DOOR);
    expect(wall.editMask).toBe(EDIT_PRESETS.WALL_CENTER_DOOR);

    player.position = { x: -1.4, y: 0.15, z: 1.5 };
    ctx.camera.position.set(-1.4, 1.8, 1.5);
    ctx.camera.lookAt(-1.4, 1.8, -2);
    ctx.camera.updateMatrixWorld(true);

    input.pressKey('KeyF');
    mod.update(ctx, 0.016);
    input.endFrame();
    expect(player.meta?.buildEditing).toBe(true);

    // Right-click resets mask back to FULL_EDIT_MASK
    input.pressMouse(2);
    mod.update(ctx, 0.016);
    input.endFrame();

    input.pressKey('KeyF');
    mod.update(ctx, 0.016);
    input.endFrame();
    expect(wall.editMask).toBe(FULL_EDIT_MASK);

    mod.dispose?.();
  });

  it('collapses a 12-piece skybridge hop-by-hop cleanly with zero leaked colliders', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;
    ctx.sandboxSettings.infiniteMaterials = true;

    // Grounded ramp at (0,0,0) -> 11 horizontal skybridge floors along -Z at y=3.6
    const ramp = b.placePiece(player.id, 'ramp', 'wood', { x: 0, y: 0, z: 0 }, 0)!;
    expect(ramp.isGrounded).toBe(true);

    for (let i = 1; i <= 11; i++) {
      const fl = b.placePiece(
        player.id,
        'floor',
        'wood',
        { x: 0, y: BUILD_GRID_HEIGHT, z: -i * BUILD_GRID_SIZE },
        0,
      )!;
      expect(fl.isGrounded).toBe(false);
    }
    expect(b.getAllPieces().length).toBe(12);

    // Destroy the sole grounded ramp!
    expect(b.damagePiece(ramp.id, 999)).toBe(true);

    // Advance in 0.13s hops -> all 11 skybridge floors collapse sequentially
    for (let step = 0; step < 12; step++) {
      mod.update(ctx, 0.13);
    }

    expect(b.getAllPieces().length).toBe(0);
    const remainingPlayerBuildColliders = ctx.collisions
      .getAll()
      .filter((c) => c.tag === 'building_player');
    expect(remainingPlayerBuildColliders.length).toBe(0);

    mod.dispose?.();
  });

  it('grants harvest materials when hitting building_player with harvest_pan', () => {
    const { ctx, player } = createTestContext(0);
    const mod = createW06BuildingDestructionModule();
    mod.init(ctx);
    const b = ctx.services.building!;

    b.placePiece(player.id, 'wall', 'metal', { x: 0, y: 0, z: 0 }, 0);
    mod.update(ctx, 4.0); // full metal HP

    const startMetal = player.materials.metal;
    let gained = 0;
    ctx.events.on('harvest:gained', (e) => {
      if (e.material === 'metal') gained += e.amount;
    });

    ctx.events.emit('weapon:fired', {
      shooterId: player.id,
      weaponId: 'harvest_pan',
      origin: { x: 0, y: 1.5, z: 0 },
      direction: { x: 0, y: 0, z: -1 },
    });

    expect(gained).toBe(MATERIAL_SPECS.metal.harvestYieldBase);
    expect(player.materials.metal).toBe(startMetal + MATERIAL_SPECS.metal.harvestYieldBase);

    mod.dispose?.();
  });
});
